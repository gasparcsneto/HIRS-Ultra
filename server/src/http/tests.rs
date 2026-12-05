use std::{
    fs,
    os::unix::fs::{DirBuilderExt, PermissionsExt},
};

use axum::{
    body::{Body, to_bytes},
    http::Request,
};
use serde_json::Value;
use tempfile::TempDir;
use tower::ServiceExt;

use super::*;

const HOST: &str = "127.0.0.1:3000";
const ORIGIN: &str = "http://127.0.0.1:3000";

fn key() -> String {
    "01".repeat(32)
}

fn app(store: Store, dir: &TempDir) -> Router {
    router(
        Arc::new(store.into()),
        Origin::parse(None, 3000).unwrap(),
        dir.path().join("web"),
    )
}

async fn call(
    router: &Router,
    method: Method,
    path: &str,
    host: &str,
    origin: Option<&str>,
    body: Value,
) -> (StatusCode, Value) {
    let mut request = Request::builder()
        .method(method)
        .uri(path)
        .header(header::HOST, host);
    if let Some(origin) = origin {
        request = request.header(header::ORIGIN, origin);
    }
    let response = router
        .clone()
        .oneshot(
            request
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
    assert_eq!(
        response.headers()["cross-origin-resource-policy"],
        "same-origin"
    );
    let status = response.status();
    let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
    let body = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap()
    };
    (status, body)
}

async fn local(router: &Router, method: Method, path: &str, body: Value) -> (StatusCode, Value) {
    call(router, method, path, HOST, Some(ORIGIN), body).await
}

fn consent(accepted: bool) -> Value {
    json!({"accepted": accepted, "protocol_version": PROTOCOL_VERSION})
}

fn sample() -> Value {
    json!({
        "id": "928afb48-0a43-4ac2-a192-344e87e35cf5",
        "fixture_version": "1.0.0",
        "answers": [
            {"item_id": "q4", "value": 4},
            {"item_id": "q2", "value": 3},
            {"item_id": "q3", "value": 2},
            {"item_id": "q1", "value": 2}
        ]
    })
}

#[tokio::test]
async fn rejects_untrusted_requests_and_enforces_consent_version() {
    let root = TempDir::new().unwrap();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    for (host, origin) in [
        (HOST, None),
        (HOST, Some("https://outro.example")),
        ("outro.example", Some(ORIGIN)),
    ] {
        assert_eq!(
            call(
                &router,
                Method::POST,
                "/api/consent",
                host,
                origin,
                consent(true)
            )
            .await
            .0,
            StatusCode::FORBIDDEN
        );
    }
    assert_eq!(
        call(
            &router,
            Method::GET,
            "/api/export",
            "outro.example",
            None,
            Value::Null
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/consent",
            json!({"accepted": true, "protocol_version": "0"})
        )
        .await
        .0,
        StatusCode::CONFLICT
    );
    assert_eq!(
        local(&router, Method::GET, "/api/questionnaire", Value::Null)
            .await
            .0,
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        local(&router, Method::POST, "/api/runs", sample()).await.0,
        StatusCode::FORBIDDEN
    );
}

#[test]
fn accepts_only_canonical_https_origin_for_private_proxy() {
    assert_eq!(
        Origin::parse(Some("https://laboratorio.example"), 3000)
            .unwrap()
            .authority,
        "laboratorio.example"
    );
    for invalid in [
        "http://laboratorio.example",
        "https://laboratorio.example/",
        "https://user@laboratorio.example",
    ] {
        assert!(Origin::parse(Some(invalid), 3000).is_err());
    }
}

#[tokio::test]
async fn synthetic_lifecycle_survives_restart_and_supports_export_and_erasure() {
    let root = TempDir::new().unwrap();
    let directory = root.path().join("data");
    let router = app(Store::open(&directory, &key()).unwrap(), &root);
    assert_eq!(
        local(&router, Method::POST, "/api/consent", consent(true))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::POST, "/api/consent", consent(true))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::GET, "/api/questionnaire", Value::Null)
            .await
            .0,
        StatusCode::OK
    );

    let (status, report) = local(&router, Method::POST, "/api/runs", sample()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(report["exact_count"], 3);
    assert_eq!(report["item_count"], 4);
    assert_eq!(report["evidence_type"], "observacao");
    let (_, retried) = local(&router, Method::POST, "/api/runs", sample()).await;
    assert_eq!(retried, report);

    let mut different = sample();
    different["answers"][0]["value"] = json!(1);
    assert_eq!(
        local(&router, Method::POST, "/api/runs", different).await.0,
        StatusCode::CONFLICT
    );
    let mut different_version = sample();
    different_version["fixture_version"] = json!("0");
    assert_eq!(
        local(&router, Method::POST, "/api/runs", different_version)
            .await
            .0,
        StatusCode::UNPROCESSABLE_ENTITY
    );

    assert_eq!(
        local(&router, Method::POST, "/api/consent", consent(false))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::POST, "/api/runs", sample()).await.0,
        StatusCode::FORBIDDEN
    );
    let backup = root.path().join("backup");
    fs::DirBuilder::new().mode(0o700).create(&backup).unwrap();
    let backup_path = backup.join("hirs.sqlite3");
    assert!(Store::backup(&directory, &key(), &backup_path).is_err());
    assert!(!backup_path.exists());
    drop(router);

    let db_path = directory.join("hirs.sqlite3");
    let encrypted = fs::read(&db_path).unwrap();
    assert!(!encrypted.starts_with(b"SQLite format 3\0"));
    assert!(
        !encrypted
            .windows(36)
            .any(|slice| slice == sample()["id"].as_str().unwrap().as_bytes())
    );
    assert!(Store::open(&directory, &"02".repeat(32)).is_err());

    assert!(Store::backup(&directory, &"02".repeat(32), &backup_path).is_err());
    assert!(!backup_path.exists());
    Store::backup(&directory, &key(), &backup_path).unwrap();
    assert_eq!(fs::read(&backup_path).unwrap(), encrypted);
    assert_eq!(
        fs::metadata(&backup_path).unwrap().permissions().mode() & 0o777,
        0o600
    );
    assert!(Store::backup(&directory, &key(), &backup_path).is_err());
    assert_eq!(fs::read(&backup_path).unwrap(), encrypted);
    let restored = app(Store::open(&backup, &key()).unwrap(), &root);
    let (_, restored_data) = local(&restored, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(restored_data["runs"], json!([report]));

    let restarted = app(Store::open(&directory, &key()).unwrap(), &root);
    let (_, exported) = local(&restarted, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(exported, restored_data);
    assert_eq!(exported["consent_events"].as_array().unwrap().len(), 2);
    assert_eq!(
        exported["consent_events"][0]["id"],
        report["consent_event_id"]
    );
    assert_eq!(
        local(&restarted, Method::DELETE, "/api/data", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, after) = local(&restarted, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(after["runs"], json!([]));
    assert_eq!(after["consent_events"], json!([]));
    assert_eq!(
        local(&restarted, Method::POST, "/api/runs", sample())
            .await
            .0,
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn dchim_comparison_only_reads_synthetic_data() {
    let root = TempDir::new().unwrap();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    let (_, before) = local(&router, Method::GET, "/api/export", Value::Null).await;
    let path = "/api/research/dchim-demo";
    let (status, report) = local(&router, Method::GET, path, Value::Null).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(report["evidence_type"], "simulacao");
    assert_eq!(report["models"].as_array().unwrap().len(), 3);
    assert_eq!(report["models"][2]["status"], "avaliado");
    assert_eq!(
        report["models"][2]["fit"]["diagnostics"]["kind"],
        "gaussian_linear"
    );
    assert_eq!(
        report["holdout"]["start"],
        report["training"]["end_exclusive"]
    );
    assert_eq!(report["provenance"]["fixture_version"], "1.0.0");
    assert_eq!(
        local(&router, Method::POST, path, json!({"signal": 123}))
            .await
            .0,
        StatusCode::METHOD_NOT_ALLOWED
    );
    let mut previous_end = 0;
    for window in report["stability"].as_array().unwrap() {
        let start = window["holdout"]["start"].as_u64().unwrap();
        let end = window["holdout"]["end_exclusive"].as_u64().unwrap();
        let final_start = report["holdout"]["start"].as_u64().unwrap();
        assert_eq!(window["training"]["end_exclusive"], start);
        assert!(previous_end <= start && start < end && end <= final_start);
        assert_eq!(window["models"].as_array().unwrap().len(), 3);
        previous_end = end;
    }
    assert_eq!(report["stability"].as_array().unwrap().len(), 3);
    let (_, after) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(before, after);
}

#[tokio::test]
async fn atlas_graph_api_resolves_as_of_cut_and_refuses_invalid_windows() {
    let root = TempDir::new().unwrap();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    let path = "/api/research/identity-graph?at=140&known_at=160";
    let (status, snapshot) = local(&router, Method::GET, path, Value::Null).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(snapshot["edges"], json!([]));
    assert_eq!(snapshot["evidence_type"], "simulacao");
    let invalid = "/api/research/identity-graph?at=140&known_at=139";
    assert_eq!(
        local(&router, Method::GET, invalid, Value::Null).await.0,
        StatusCode::UNPROCESSABLE_ENTITY
    );
}
