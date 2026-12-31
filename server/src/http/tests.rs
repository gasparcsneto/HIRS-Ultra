use std::{fs, os::unix::fs::PermissionsExt, sync::Barrier, thread};

use axum::{
    body::{Body, to_bytes},
    http::Request,
};
use serde_json::Value;
use tempfile::TempDir;
use tower::ServiceExt;

use super::*;
use crate::{
    maintenance::{create_private_directory, private_test_root},
    storage::open_keyed_connection,
};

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
        Access::fixture(false),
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
        .header(header::HOST, host)
        .header(
            header::COOKIE,
            format!(
                "{}hirs_session={}",
                if host == HOST { "" } else { "__Host-" },
                auth::test_token()
            ),
        );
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
    let root = private_test_root();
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
    let root = private_test_root();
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
    create_private_directory(&backup).unwrap();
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
    let root = private_test_root();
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
    let root = private_test_root();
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

#[tokio::test]
async fn dpe_requires_source_consent_and_never_exports_raw_text() {
    let root = private_test_root();
    let directory = root.path().join("data");
    let router = app(Store::open(&directory, &key()).unwrap(), &root);
    let id = "32543c15-0634-47c7-bd8d-85fa896ac661";
    let raw = "Café café, estrela-azul.";
    let mut request = json!({
        "id": id, "channel": "arquivo_txt", "context": "estudo",
        "consent_version": "1.0.0", "accepted": false,
        "content": {"kind":"texto","text":raw}
    });
    assert_eq!(
        local(&router, Method::POST, "/api/dpe/import", request.clone())
            .await
            .0,
        StatusCode::FORBIDDEN
    );
    request["accepted"] = json!(true);
    assert_eq!(
        call(
            &router,
            Method::POST,
            "/api/dpe/import",
            HOST,
            Some("https://fora.example"),
            request.clone()
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
    let (status, entry) = local(&router, Method::POST, "/api/dpe/import", request.clone()).await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(entry["characters"], raw.chars().count());
    assert_eq!(entry["words"], 4);
    assert_eq!(entry["distinct_words"], 4);
    assert_eq!(entry["nonempty_lines"], 1);
    assert_eq!(entry["evidence_type"], "observacao");
    assert!(entry["recorded_at"].as_str().unwrap().ends_with('Z'));
    assert_eq!(
        local(&router, Method::POST, "/api/dpe/import", request)
            .await
            .0,
        StatusCode::CONFLICT
    );
    let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(export["digital_sources"][0]["id"], id);
    assert!(!export.to_string().contains(raw));
    drop(router);

    let router = app(Store::open(&directory, &key()).unwrap(), &root);
    let base = format!("/api/dpe/sources/{id}");
    assert_eq!(
        local(&router, Method::POST, &format!("{base}/revoke"), json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, after) = local(&router, Method::GET, "/api/dpe/sources", Value::Null).await;
    assert!(!after[0]["revoked_at"].is_null());
    assert!(after[0]["context"].is_null() && after[0]["words"].is_null());
    assert_eq!(
        local(&router, Method::DELETE, &base, Value::Null).await.0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::GET, "/api/dpe/sources", Value::Null)
            .await
            .1,
        json!([])
    );
}

#[tokio::test]
async fn digital_import_preserves_absence_without_treating_it_as_zero() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    let mut request = json!({
        "id": "32543c15-0634-47c7-bd8d-85fa896ac661",
        "channel": "texto_colado", "context":null,
        "consent_version": "1.0.0", "accepted": true,
        "content": {"kind":"texto","text":"abc ".repeat(1500)}
    });
    assert_eq!(
        local(&router, Method::POST, "/api/dpe/import", request.clone())
            .await
            .0,
        StatusCode::CREATED
    );
    request["id"] = json!("32543c15-0634-47c7-bd8d-85fa896ac662");
    request["content"] = json!({"kind":"texto","text":"é".repeat(8193)});
    assert_eq!(
        local(&router, Method::POST, "/api/dpe/import", request.clone())
            .await
            .0,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    request["content"] = json!({"kind":"indisponivel"});
    let (status, missing) = local(&router, Method::POST, "/api/dpe/import", request).await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(missing["missing_reason"], "indisponivel");
    assert!(missing["characters"].is_null() && missing["words"].is_null());
    assert_eq!(
        local(&router, Method::DELETE, "/api/data", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::GET, "/api/dpe/sources", Value::Null)
            .await
            .1,
        json!([])
    );
}

#[test]
fn concurrent_keyed_store_startup() {
    let root = private_test_root();
    let start = Barrier::new(8);
    thread::scope(|scope| {
        for index in 0..8 {
            let directory = root.path().join(format!("database-{index}"));
            let start = &start;
            scope.spawn(move || {
                start.wait();
                drop(Store::open(&directory, &key()).unwrap());
                let path = directory.join("hirs.sqlite3");
                assert_ne!(&fs::read(path).unwrap()[..16], b"SQLite format 3\0");
            });
        }
    });
}

#[tokio::test]
async fn database_upgrade_preserves_original_consent() {
    use std::{fs::OpenOptions, os::unix::fs::OpenOptionsExt};

    let root = private_test_root();
    let directory = root.path().join("private");
    create_private_directory(&directory).unwrap();
    let path = directory.join("hirs.sqlite3");
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(&path)
        .unwrap();
    let connection = open_keyed_connection(&path, &key(), rusqlite::OpenFlags::default()).unwrap();
    connection
        .execute_batch(include_str!("../../migrations/0001_foundation.sql"))
        .unwrap();
    connection
        .execute(
            "INSERT INTO consent_events(protocol_version, action) VALUES (?1, 'aceito')",
            [PROTOCOL_VERSION],
        )
        .unwrap();
    connection.pragma_update(None, "user_version", 1).unwrap();
    drop(connection);

    let router = app(Store::open(&directory, &key()).unwrap(), &root);
    let (_, session) = local(&router, Method::GET, "/api/session", Value::Null).await;
    assert_eq!(session["consent_active"], true);
    let (status, sources) = local(&router, Method::GET, "/api/dpe/sources", Value::Null).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(sources, json!([]));
}

#[tokio::test]
async fn personal_records_require_separate_consent_and_are_locally_erasable() {
    let root = private_test_root();
    let directory = root.path().join("data");
    let router = app(Store::open(&directory, &key()).unwrap(), &root);
    let reflection = json!({
        "id": "32543c15-0634-47c7-bd8d-85fa896ac699", "activity_id":"trajetoria",
        "activity_version":"1.0.0", "context":"estudo",
        "narrative":"Registro sintético de uma transição fictícia."
    });
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            reflection.clone()
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    let consent =
        json!({"accepted":true,"consent_version":"1.0.0","alias":"Participante fictício"});
    assert_eq!(
        local(&router, Method::POST, "/api/personal/profile", consent)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, entry) = local(
        &router,
        Method::POST,
        "/api/personal/entries",
        reflection.clone(),
    )
    .await;
    assert_eq!(entry["narrative"], reflection["narrative"]);
    assert_eq!(entry["activity_version"], "1.0.0");
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            reflection.clone()
        )
        .await
        .1,
        entry
    );
    let mut invalid = reflection.clone();
    invalid["activity_id"] = json!("instrumento-nao-habilitado");
    assert_eq!(
        local(&router, Method::POST, "/api/personal/entries", invalid)
            .await
            .0,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    let (_, diary) = local(&router, Method::GET, "/api/personal", Value::Null).await;
    assert_eq!(diary["entries"].as_array().unwrap().len(), 1);

    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::POST, "/api/personal/entries", reflection)
            .await
            .0,
        StatusCode::FORBIDDEN
    );
    let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(export["personal_research"]["entries"][0], entry);
    assert_eq!(export["personal_research"]["profile"]["active"], false);
    let (status, review) = local(
        &router,
        Method::GET,
        "/api/research/curation-review",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let records = review["records"].as_array().unwrap();
    assert!(!records.is_empty());
    assert!(
        records
            .iter()
            .all(|record| record["decision"] == "bloqueado")
    );
    assert!(!review.to_string().contains("Participante fictício"));
    assert!(!review.to_string().contains("transição fictícia"));
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/research/curation-review",
            json!({"private":true})
        )
        .await
        .0,
        StatusCode::METHOD_NOT_ALLOWED
    );

    drop(router);
    let router = app(Store::open(&directory, &key()).unwrap(), &root);
    let (_, restored) = local(&router, Method::GET, "/api/personal", Value::Null).await;
    assert_eq!(restored["entries"][0], entry);
    assert_eq!(
        local(&router, Method::DELETE, "/api/personal", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::GET, "/api/personal", Value::Null)
            .await
            .1,
        json!({"profile":null,"entries":[],"sessions":[]})
    );
}

#[tokio::test]
async fn structured_sources_keep_only_counts_and_declared_theme() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    for (id, format, text) in [
        (
            "5fe33d47-201f-4b49-8386-29e51419c991",
            "arquivo_csv",
            "texto\n\"azul, mar\"\nazul",
        ),
        (
            "5fe33d47-201f-4b49-8386-29e51419c992",
            "arquivo_json",
            r#"[{"texto":"azul, mar"},{"texto":"azul"}]"#,
        ),
    ] {
        let (status, observation) = local(&router, Method::POST, "/api/dpe/import", json!({
            "id":id, "channel":format,"context":"estudo","accepted":true,"consent_version":"1.0.0",
            "content":{"kind":"texto","text":text},"theme":"aprendizagem"
        })).await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(observation["words"], 3);
        assert_eq!(observation["distinct_words"], 2);
        assert_eq!(observation["document_units"], 2);
        assert_eq!(observation["theme"], "aprendizagem");
        assert!(observation.get("text").is_none());
        assert_eq!(
            local(
                &router,
                Method::POST,
                &format!("/api/dpe/sources/{id}/revoke"),
                json!({})
            )
            .await
            .0,
            StatusCode::NO_CONTENT
        );
    }
    let (_, data) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert!(!data.to_string().contains("azul"));
    for source in data["digital_sources"].as_array().unwrap() {
        assert!(source["theme"].is_null() && source["document_units"].is_null());
    }
    let (status, _) = local(&router, Method::POST, "/api/dpe/import", json!({
        "id":"5fe33d47-201f-4b49-8386-29e51419c993","channel":"arquivo_json","accepted":true,"consent_version":"1.0.0",
        "content":{"kind":"texto","text":"[{\"texto\":\"simulado\",\"outro\":true}]"}
    })).await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn investigation_plans_keep_authorization_and_consent_separate() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    let mut plan = json!({
        "id":"b92244e5-d5a2-4edf-82f0-d896db16c06b","kind":"avaliacao",
        "title":"Plano sintético","planned_for":"2026-12-06"
    });
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/sessions",
            plan.clone()
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
    local(
        &router,
        Method::POST,
        "/api/personal/profile",
        json!({
            "alias":"Participante sintético","accepted":true,"consent_version":"1.0.0"
        }),
    )
    .await;
    let (status, approval) = local(
        &router,
        Method::POST,
        "/api/personal/sessions",
        plan.clone(),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(approval["status"], "aguarda_autorizacao");
    let approval_close = "/api/personal/sessions/b92244e5-d5a2-4edf-82f0-d896db16c06b/close";
    assert_eq!(
        local(&router, Method::POST, approval_close, json!({}))
            .await
            .0,
        StatusCode::CONFLICT
    );
    plan["id"] = json!("b92244e5-d5a2-4edf-82f0-d896db16c06c");
    plan["kind"] = json!("observacao");
    let (status, _) = local(&router, Method::POST, "/api/personal/sessions", plan).await;
    assert_eq!(status, StatusCode::OK);
    let observation_close = "/api/personal/sessions/b92244e5-d5a2-4edf-82f0-d896db16c06c/close";
    assert_eq!(
        local(&router, Method::POST, observation_close, json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, data) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(
        data["personal_research"]["sessions"]
            .as_array()
            .unwrap()
            .len(),
        2
    );
    assert_eq!(
        local(&router, Method::DELETE, "/api/personal", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::GET, "/api/personal", Value::Null)
            .await
            .1["sessions"],
        json!([])
    );
}

#[test]
fn restore_preserves_existing_destination_and_rejects_wrong_key() {
    let root = private_test_root();
    let source = root.path().join("data");
    let target = root.path().join("restore");
    let copies = root.path().join("copies");
    for dir in [&target, &copies] {
        create_private_directory(dir).unwrap();
    }
    let mut store = Store::open(&source, &key()).unwrap();
    store.consent(true).unwrap();
    assert!(store.session().unwrap().consent_active);
    assert!(Store::check(&source, &key()).is_err(), "banco em uso");
    drop(store);
    assert_eq!(Store::check(&source, &key()).unwrap(), 12);
    assert!(Store::check(&source, &"f1".repeat(32)).is_err());
    let backup = copies.join("verified.sqlite3");
    Store::backup(&source, &key(), &backup).unwrap();
    assert!(Store::restore(&target, &"f1".repeat(32), &backup).is_err());
    assert!(!target.join("hirs.sqlite3").exists());
    Store::restore(&target, &key(), &backup).unwrap();
    assert!(Store::restore(&target, &key(), &backup).is_err());
    assert_eq!(Store::check(&target, &key()).unwrap(), 12);
    let store = Store::open(&target, &key()).unwrap();
    assert!(store.session().unwrap().consent_active);
}

#[test]
fn upgrade_from_version_three_keeps_observations_and_measurement_metadata() {
    use std::{fs::OpenOptions, os::unix::fs::OpenOptionsExt};

    let root = private_test_root();
    let directory = root.path().join("v3");
    create_private_directory(&directory).unwrap();
    let path = directory.join("hirs.sqlite3");
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(&path)
        .unwrap();
    let old = open_keyed_connection(&path, &key(), rusqlite::OpenFlags::default()).unwrap();
    for migration in [
        include_str!("../../migrations/0001_foundation.sql"),
        include_str!("../../migrations/0002_digital_sources.sql"),
        include_str!("../../migrations/0003_personal_research.sql"),
    ] {
        old.execute_batch(migration).unwrap();
    }
    old.execute(
        "INSERT INTO digital_sources(id,channel,consent_version,extractor_version,characters,words,distinct_words,nonempty_lines)
        VALUES ('sintetico','arquivo_txt','1.0.0','1.1.0',9,2,2,1)", [],
    ).unwrap();
    old.pragma_update(None, "user_version", 3).unwrap();
    drop(old);

    let store = Store::open(&directory, &key()).unwrap();
    let entries = serde_json::to_value(store.digital_sources().unwrap()).unwrap();
    assert_eq!(entries[0]["id"], "sintetico");
    assert_eq!(entries[0]["extractor_version"], "1.1.0");
    assert_eq!(entries[0]["nonempty_lines"], 1);
    assert!(entries[0]["document_units"].is_null() && entries[0]["theme"].is_null());
}

#[tokio::test]
async fn foundation_remains_static_and_requires_authentication_after_warmup() {
    let root = private_test_root();
    let store = Store::open(&root.path().join("data"), &key()).unwrap();
    let router = app(store, &root);
    let (status, initial) = local(&router, Method::GET, "/api/foundation", Value::Null).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(initial["ontology"]["release"], catalog::ONTOLOGY["release"]);

    let (status, _) = local(
        &router,
        Method::POST,
        "/api/personal/profile",
        json!({"alias": "perfil sintetico apos aquecimento", "accepted": true, "consent_version": "1.0.0"}),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (status, after) = local(&router, Method::GET, "/api/foundation", Value::Null).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(initial, after);

    let response = router
        .oneshot(
            Request::builder()
                .uri("/api/foundation")
                .header(header::HOST, HOST)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
}

#[tokio::test]
async fn negotiates_gzip_only_for_the_authenticated_static_catalog() {
    let root = private_test_root();
    let store = Store::open(&root.path().join("data"), &key()).unwrap();
    let router = app(store, &root);
    let request = |path, encoding, authenticated| {
        let mut builder = Request::builder()
            .uri(path)
            .header(header::HOST, HOST)
            .header(header::ACCEPT_ENCODING, encoding);
        if authenticated {
            builder = builder.header(
                header::COOKIE,
                format!("hirs_session={}", auth::test_token()),
            );
        }
        builder.body(Body::empty()).unwrap()
    };
    let gzip = router
        .clone()
        .oneshot(request("/api/foundation", "gzip", true))
        .await
        .unwrap();
    assert_eq!(gzip.status(), StatusCode::OK);
    assert_eq!(gzip.headers()[header::CONTENT_ENCODING], "gzip");
    assert_eq!(gzip.headers()[header::CACHE_CONTROL], "no-store");
    assert_eq!(gzip.headers()[header::VARY], "accept-encoding");
    let encoded = to_bytes(gzip.into_body(), usize::MAX).await.unwrap();
    assert!(encoded.starts_with(&[0x1f, 0x8b]));
    assert_eq!(FOUNDATION_GZIP.get(), Some(&encoded));

    let mut head = request("/api/foundation", "gzip", true);
    *head.method_mut() = Method::HEAD;
    let head = router.clone().oneshot(head).await.unwrap();
    assert_eq!(head.status(), StatusCode::OK);
    assert_eq!(head.headers()[header::CACHE_CONTROL], "no-store");
    assert!(
        to_bytes(head.into_body(), usize::MAX)
            .await
            .unwrap()
            .is_empty()
    );

    let identity = router
        .clone()
        .oneshot(request("/api/foundation", "gzip;q=0, identity;q=1", true))
        .await
        .unwrap();
    assert_eq!(identity.status(), StatusCode::OK);
    assert!(!identity.headers().contains_key(header::CONTENT_ENCODING));
    assert_eq!(identity.headers()[header::CACHE_CONTROL], "no-store");
    assert_eq!(
        to_bytes(identity.into_body(), usize::MAX).await.unwrap(),
        *FOUNDATION_JSON
    );

    let (status, _) = local(
        &router,
        Method::POST,
        "/api/personal/profile",
        json!({"alias": "perfil sintetico", "accepted": true, "consent_version": "1.0.0"}),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (status, _) = local(
        &router,
        Method::POST,
        "/api/personal/entries",
        json!({"id": "96166ac2-66ea-4ef6-a132-07278738a8b5", "activity_id": "trajetoria",
               "activity_version": "1.0.0", "context": "estudo", "narrative": "Texto sintético. ".repeat(96)}),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let cached = router
        .clone()
        .oneshot(request("/api/foundation", "gzip", true))
        .await
        .unwrap();
    assert_eq!(cached.headers()[header::CONTENT_ENCODING], "gzip");
    assert_eq!(
        to_bytes(cached.into_body(), usize::MAX).await.unwrap(),
        encoded
    );

    for (path, authenticated, status) in [
        ("/api/foundation", false, StatusCode::UNAUTHORIZED),
        ("/api/personal", true, StatusCode::OK),
        ("/api/export", true, StatusCode::OK),
    ] {
        let response = router
            .clone()
            .oneshot(request(path, "gzip", authenticated))
            .await
            .unwrap();
        assert_eq!(response.status(), status);
        assert!(!response.headers().contains_key(header::CONTENT_ENCODING));
        assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
        if authenticated {
            assert!(
                to_bytes(response.into_body(), usize::MAX)
                    .await
                    .unwrap()
                    .len()
                    > 1024
            );
        }
    }
}

#[tokio::test]
async fn private_https_origin_preserves_host_and_rejects_wrong_origin_on_writes() {
    let root = private_test_root();
    let store = Store::open(&root.path().join("data"), &key()).unwrap();
    let router = router(
        Arc::new(store.into()),
        Origin::parse(Some("https://laboratorio.example"), 3000).unwrap(),
        root.path().join("web"),
        Access::fixture(true),
    );
    assert_eq!(
        call(
            &router,
            Method::GET,
            "/api/foundation",
            "laboratorio.example",
            None,
            Value::Null
        )
        .await
        .0,
        StatusCode::OK
    );
    assert_eq!(
        call(
            &router,
            Method::DELETE,
            "/api/data",
            "laboratorio.example",
            Some(ORIGIN),
            Value::Null
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        call(
            &router,
            Method::DELETE,
            "/api/data",
            "laboratorio.example",
            Some("https://laboratorio.example"),
            Value::Null
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
}

#[tokio::test]
async fn owner_login_requires_origin_and_clears_server_session_on_logout() {
    let root = private_test_root();
    let store = Store::open(&root.path().join("data"), &key()).unwrap();
    let origin = "https://laboratorio.example";
    let app = router(
        Arc::new(store.into()),
        Origin::parse(Some(origin), 3000).unwrap(),
        root.path().join("web"),
        Access::new(zeroize::Zeroizing::new("23".repeat(32)), true),
    );
    let request = |method: Method,
                   path: &'static str,
                   body: Value,
                   site: &'static str,
                   cookie: Option<String>| {
        let mut request = Request::builder()
            .method(method)
            .uri(path)
            .header(header::HOST, "laboratorio.example")
            .header(header::ORIGIN, site)
            .header(header::CONTENT_TYPE, "application/json");
        if let Some(cookie) = cookie {
            request = request.header(header::COOKIE, cookie);
        }
        app.clone()
            .oneshot(request.body(Body::from(body.to_string())).unwrap())
    };
    assert_eq!(
        request(Method::GET, "/api/export", Value::Null, origin, None)
            .await
            .unwrap()
            .status(),
        StatusCode::UNAUTHORIZED
    );
    let credentials = json!({"secret": "23".repeat(32)});
    assert_eq!(
        request(
            Method::POST,
            "/api/auth/login",
            credentials.clone(),
            "https://outro.example",
            None
        )
        .await
        .unwrap()
        .status(),
        StatusCode::FORBIDDEN
    );
    let logged = request(Method::POST, "/api/auth/login", credentials, origin, None)
        .await
        .unwrap();
    assert_eq!(logged.status(), StatusCode::NO_CONTENT);
    let set_cookie = logged.headers()[header::SET_COOKIE].to_str().unwrap();
    assert!(set_cookie.starts_with("__Host-hirs_session="));
    for attribute in ["; Secure", "; HttpOnly", "; SameSite=Strict", "; Path=/"] {
        assert!(set_cookie.contains(attribute));
    }
    let cookie = Some(set_cookie.split(';').next().unwrap().to_string());
    assert_eq!(
        request(
            Method::GET,
            "/api/export",
            Value::Null,
            origin,
            cookie.clone()
        )
        .await
        .unwrap()
        .status(),
        StatusCode::OK
    );
    assert_eq!(
        request(
            Method::POST,
            "/api/auth/logout",
            json!({}),
            origin,
            cookie.clone()
        )
        .await
        .unwrap()
        .status(),
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        request(Method::DELETE, "/api/data", Value::Null, origin, cookie)
            .await
            .unwrap()
            .status(),
        StatusCode::UNAUTHORIZED
    );
}

#[tokio::test]
async fn external_scores_require_personal_and_source_consent_and_follow_export_and_deletion() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    let endpoint = "/api/personal/assessments";
    let result = json!({"id":"43cab411-1872-4b58-a2a2-c72559a91f98","accepted":true,"consent_version":"1.0.0",
        "result":{"instrument":"Instrumento sintético","edition":"teste","measure":"Contagem",
        "reported_value":3.0,"unit":"unidades","assessed_on":"2026-01-30",
        "professional_reference":"referência sintética"}});
    assert_eq!(
        local(&router, Method::POST, endpoint, result.clone())
            .await
            .0,
        StatusCode::FORBIDDEN
    );
    let profile = json!({"alias":"Sintético","accepted":true,"consent_version":"1.0.0"});
    assert_eq!(
        local(&router, Method::POST, "/api/personal/profile", profile)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let mut no_permission = result.clone();
    no_permission["accepted"] = json!(false);
    assert_eq!(
        local(&router, Method::POST, endpoint, no_permission)
            .await
            .0,
        StatusCode::FORBIDDEN
    );
    let mut restricted_fields = result.clone();
    restricted_fields["result"]["items"] = json!(["sintético"]);
    assert_eq!(
        local(&router, Method::POST, endpoint, restricted_fields)
            .await
            .0,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    let (status, imported) = local(&router, Method::POST, endpoint, result.clone()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(imported["provenance"], "resultado_externo_declarado");
    let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(export["professional_results"], json!([imported]));
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::POST, endpoint, result).await.0,
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        local(&router, Method::DELETE, "/api/personal", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::GET, endpoint, Value::Null).await.1,
        json!([])
    );
}

#[test]
fn recovery_rotates_only_the_access_secret_with_database_lock() {
    let root = private_test_root();
    let dir = root.path().join("data");
    let key_dir = root.path().join("keys");
    create_private_directory(&key_dir).unwrap();
    let access = key_dir.join("access.key");
    let store = Store::open(&dir, &key()).unwrap();
    assert!(Store::recover_access(&dir, &key(), &access).is_err());
    drop(store);
    assert!(Store::recover_access(&dir, &"f2".repeat(32), &access).is_err());
    assert!(Store::recover_access(&dir, &key(), &dir.join("hirs.sqlite3")).is_err());
    Store::recover_access(&dir, &key(), &access).unwrap();
    let previous = crate::auth::load_access(&access, &key()).unwrap();
    Store::recover_access(&dir, &key(), &access).unwrap();
    let current = crate::auth::load_access(&access, &key()).unwrap();
    assert_ne!(*current, *previous);
    assert_eq!(Store::check(&dir, &key()).unwrap(), 12);
}

#[tokio::test]
async fn local_planner_uses_authorized_counts_and_keeps_stopped_sessions_out() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    let endpoint = "/api/personal/planning";
    let preferences = json!({"priority":"observacao","minutes":12,"effort":3});
    assert_eq!(
        local(&router, Method::POST, endpoint, preferences.clone())
            .await
            .0,
        StatusCode::FORBIDDEN
    );
    let profile = json!({"alias":"Sintético","accepted":true,"consent_version":"1.0.0"});
    assert_eq!(
        local(&router, Method::POST, "/api/personal/profile", profile)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, plan) = local(&router, Method::POST, endpoint, preferences.clone()).await;
    assert_eq!(plan["proposal"]["kind"], "observacao");
    let id = "d4783050-9d08-4d43-9cd4-47db5b68304f";
    let data =
        json!({"id":id,"kind":"observacao","title":"observação sintética","planned_for":null});
    assert_eq!(
        local(&router, Method::POST, "/api/personal/sessions", data)
            .await
            .0,
        StatusCode::OK
    );
    let (_, plan) = local(&router, Method::POST, endpoint, preferences.clone()).await;
    assert_ne!(plan["proposal"]["kind"], "observacao");
    let stop = format!("/api/personal/sessions/{id}/stop");
    assert_eq!(
        local(&router, Method::POST, &stop, json!("interrompida"))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let close = format!("/api/personal/sessions/{id}/close");
    assert_eq!(
        local(&router, Method::POST, &close, json!({})).await.0,
        StatusCode::CONFLICT
    );
    let (_, plan) = local(&router, Method::POST, endpoint, preferences).await;
    assert_eq!(plan["coverage"][1]["stopped"], 1);
    assert_eq!(plan["coverage"][1]["planned"], 0);
    assert!(!plan.to_string().contains("observação sintética"));
    let (_, limited) = local(
        &router,
        Method::POST,
        endpoint,
        json!({"minutes":1,"effort":1}),
    )
    .await;
    assert!(limited["proposal"].is_null());
}

#[tokio::test]
async fn local_planner_counts_notebook_methods_in_the_current_consent_only() {
    let root = private_test_root();
    let dir = root.path().join("data");
    let router = app(Store::open(&dir, &key()).unwrap(), &root);
    let profile = json!({"alias":"Sintético","accepted":true,"consent_version":"1.0.0"});
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            profile.clone()
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    let current = "2026-01-02T00:00:00.000Z";
    let previous = "2026-01-01T00:00:00.000Z";
    let db = open_keyed_connection(
        &dir.join("hirs.sqlite3"),
        &key(),
        rusqlite::OpenFlags::default(),
    )
    .unwrap();
    db.execute(
        "UPDATE personal_profile SET accepted_at=?1 WHERE id=1",
        [current],
    )
    .unwrap();
    let records = [
        (
            "d62862a7-b202-401a-a76c-ad12d6448fb1",
            "trajetoria",
            "1.0.0",
            None,
            current,
        ),
        (
            "15fc84a3-92c3-4c1f-bd87-594da83b3709",
            "tempo_de_estudo",
            "1.0.0",
            Some("1.0.0"),
            current,
        ),
        (
            "3764ed24-603c-4ed7-bd6e-f6175210fa8b",
            "reconstituir_ordem_palavras",
            "1.0.0",
            Some("1.0.0"),
            current,
        ),
        (
            "ab2898b7-72c8-4d93-994a-73e93cf5234d",
            "tempo_de_estudo",
            "0.1.0",
            Some("0.1.0"),
            current,
        ),
        (
            "05ca638d-cb3c-4848-a68e-764c5c16a321",
            "tempo_de_estudo",
            "1.0.0",
            Some("1.0.0"),
            previous,
        ),
    ];
    let private_content = "Conteúdo sintético reservado.";
    for (id, activity, edition, guide, accepted_at) in records {
        db.execute(
            "INSERT INTO personal_entries(id,profile_id,activity_id,activity_version,protocol_guide_version,
             consent_version,consent_accepted_at,context,narrative) VALUES (?1,1,?2,?3,?4,'1.0.0',?5,'estudo',?6)",
            rusqlite::params![id, activity, edition, guide, accepted_at, private_content],
        ).unwrap();
    }
    let preferences = json!({"minutes":12,"effort":3});
    let endpoint = "/api/personal/planning";
    let (status, report) = local(&router, Method::POST, endpoint, preferences.clone()).await;
    assert_eq!(status, StatusCode::OK);
    let counts = |report: &Value| {
        report["coverage"]
            .as_array()
            .unwrap()
            .iter()
            .map(|row| row["notebook_entries"].as_u64().unwrap())
            .collect::<Vec<_>>()
    };
    assert_eq!(counts(&report), [1, 1, 1]);
    assert_eq!(report["other_notebook_entries"], 1);
    assert!(report["expected_information_gain"].is_null());
    assert!(!report.to_string().contains(private_content));

    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::POST, endpoint, preferences.clone())
            .await
            .0,
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        local(&router, Method::POST, "/api/personal/profile", profile)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, report) = local(&router, Method::POST, endpoint, preferences).await;
    assert_eq!(counts(&report), [0, 0, 0]);
    assert_eq!(report["other_notebook_entries"], 0);
    let retained: u32 = db
        .query_row("SELECT count(*) FROM personal_entries", [], |row| {
            row.get(0)
        })
        .unwrap();
    assert_eq!(retained, 5);
}

#[tokio::test]
async fn professional_batch_rolls_back_when_one_record_has_invalid_fields() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    let profile = json!({"alias":"Sintético","accepted":true,"consent_version":"1.0.0"});
    assert_eq!(
        local(&router, Method::POST, "/api/personal/profile", profile)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let first = json!({"id":"43cab411-1872-4b58-a2a2-c72559a91f98","accepted":true,"consent_version":"1.0.0",
        "result":{"instrument":"Instrumento sintético","edition":"teste","measure":"Contagem",
        "reported_value":3.0,"unit":"unidades","assessed_on":"2026-01-30",
        "professional_reference":"referência sintética"}});
    let mut second = first.clone();
    second["id"] = json!("d4783050-9d08-4d43-9cd4-47db5b68304f");
    second["result"]["assessed_on"] = json!("2026-02-30");
    let endpoint = "/api/personal/assessments/batch";
    assert_eq!(
        local(&router, Method::POST, endpoint, json!([first, second]))
            .await
            .0,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/assessments",
            Value::Null
        )
        .await
        .1,
        json!([])
    );
    second["result"]["assessed_on"] = json!("2026-02-28");
    let batch = json!([first, second]);
    assert_eq!(
        local(&router, Method::POST, endpoint, batch.clone())
            .await
            .0,
        StatusCode::OK
    );
    assert_eq!(
        local(&router, Method::POST, endpoint, batch)
            .await
            .1
            .as_array()
            .unwrap()
            .len(),
        2
    );
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/assessments",
            Value::Null
        )
        .await
        .1
        .as_array()
        .unwrap()
        .len(),
        2
    );
}

#[tokio::test]
async fn candidate_equivalence_does_not_transfer_personal_evidence_between_nodes() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    let profile = json!({"alias":"Sintético","accepted":true,"consent_version":"1.0.0"});
    assert_eq!(
        local(&router, Method::POST, "/api/personal/profile", profile)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let id = "568086b2-5b62-415a-9f84-b19f61ecbfff";
    let digital = json!({"id":id,"channel":"texto_colado","context":"cotidiano","accepted":true,
        "consent_version":"1.0.0","content":{"kind":"texto","text":"Cena sintética com final diferente do esperado."}});
    assert_eq!(
        local(&router, Method::POST, "/api/dpe/import", digital)
            .await
            .0,
        StatusCode::CREATED
    );
    let record = json!({"node_id":"narrativa-identidade-contaminacao","node_version":1,"source_id":id,
        "method":"dpe","direction":"inconclusiva","accepted":true});
    assert_eq!(
        local(&router, Method::POST, "/api/personal/evidence", record)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, dossier) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/ni-contaminacao",
        Value::Null,
    )
    .await;
    assert!(
        dossier["study"]["related"]
            .as_array()
            .unwrap()
            .iter()
            .any(|relation| {
                relation["predicate"] == "equivalencia_candidata"
                    && relation["node"]["id"] == "narrativa-identidade-contaminacao"
            })
    );
    assert_eq!(dossier["links"], json!([]));
    assert!(
        !dossier["graph"]["coverage"]
            .as_array()
            .unwrap()
            .contains(&json!("observada"))
    );
    let (_, original) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/narrativa-identidade-contaminacao",
        Value::Null,
    )
    .await;
    assert_eq!(original["links"].as_array().unwrap().len(), 1);
    assert_eq!(original["links"][0]["observation"]["id"], id);
}

#[tokio::test]
async fn evidence_links_are_consent_bound_and_retracted_when_a_digital_source_is_revoked() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    let node = "/api/personal/evidence/rdoc-inibicao-resposta";
    assert_eq!(
        local(&router, Method::GET, node, Value::Null).await.0,
        StatusCode::FORBIDDEN
    );
    let profile = json!({"alias":"Sintético","accepted":true,"consent_version":"1.0.0"});
    assert_eq!(
        local(&router, Method::POST, "/api/personal/profile", profile)
            .await
            .0,
        StatusCode::NO_CONTENT,
    );
    let id = "43cab411-1872-4b58-a2a2-c72559a91f98";
    let digital = json!({"id":id,"channel":"texto_colado","context":"estudo","accepted":true,
        "consent_version":"1.0.0","content":{"kind":"texto","text":"Marca privada sintética ".repeat(10)}});
    let (status, metrics) = local(&router, Method::POST, "/api/dpe/import", digital).await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(metrics["mattr20"], 0.15);
    let body = json!({"node_id":"rdoc-inibicao-resposta","node_version":1,"source_id":id,
        "method":"dpe","direction":"contraria","accepted":true});
    let mut unaccepted = body.clone();
    unaccepted["accepted"] = json!(false);
    assert_eq!(
        local(&router, Method::POST, "/api/personal/evidence", unaccepted)
            .await
            .0,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    for _ in 0..2 {
        assert_eq!(
            local(
                &router,
                Method::POST,
                "/api/personal/evidence",
                body.clone()
            )
            .await
            .0,
            StatusCode::NO_CONTENT
        );
    }
    let (_, dossier) = local(&router, Method::GET, node, Value::Null).await;
    assert_eq!(dossier["links"].as_array().unwrap().len(), 1);
    assert_eq!(dossier["links"][0]["direction"], "contraria");
    assert_eq!(dossier["atlas_evidence"]["contrary"], 1);
    assert_eq!(
        dossier["atlas_evidence"]["source_groups"],
        json!([{"method":"dpe","records":1,"result_kinds":{"observacao_descritiva":1}}])
    );
    assert_eq!(
        dossier["atlas_evidence"]["independence"],
        "nao_estabelecida_pela_proveniencia"
    );
    assert_eq!(
        dossier["atlas_evidence"]["observations"][0]["result_kind"],
        "observacao_descritiva"
    );
    assert_eq!(
        dossier["atlas_evidence"]["observations"][0]["context"],
        "estudo"
    );
    let (_, coverage) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/coverage",
        Value::Null,
    )
    .await;
    assert_eq!(coverage[0]["node_id"], "rdoc-inibicao-resposta");
    assert_eq!(coverage[0]["contrary"], 1);
    assert_eq!(coverage[0]["contexts"], json!(["estudo"]));
    assert_eq!(coverage[0]["methods"], json!(["dpe"]));
    assert!(coverage[0]["active_revision"].as_bool().unwrap());

    let (timeline_status, timeline) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/timeline",
        Value::Null,
    )
    .await;
    assert_eq!(timeline_status, StatusCode::OK);
    assert_eq!(timeline["version"], "1.0.0");
    assert_eq!(
        timeline["inference"],
        "abstencao_sem_modelo_de_medicao_autorizado"
    );
    assert_eq!(
        timeline["independence"],
        "nao_estabelecida_pela_proveniencia"
    );
    assert_eq!(timeline["total_links"], 1);
    assert_eq!(timeline["active_revision_links"], 1);
    assert_eq!(timeline["omitted_previous_revisions"], 0);
    assert_eq!(timeline["distinct_sources"], 1);
    assert_eq!(timeline["distinct_observation_dates"], 1);
    assert_eq!(timeline["missing_context_links"], 0);
    assert_eq!(timeline["result_kinds"]["observacao_descritiva"], 1);
    assert_eq!(timeline["entries"][0]["node_id"], "rdoc-inibicao-resposta");
    assert_eq!(timeline["entries"][0]["direction"], "contraria");
    assert_eq!(timeline["entries"][0]["method"], "dpe");
    assert_eq!(
        timeline["entries"][0]["result_kind"],
        "observacao_descritiva"
    );
    assert_eq!(timeline["entries"][0]["context"], "estudo");

    assert_eq!(dossier["links"][0]["observation"]["context"], "estudo");
    assert_eq!(
        dossier["judgment"],
        "abstencao_sem_modelo_de_medicao_autorizado"
    );
    assert!(!dossier.to_string().contains("Marca privada"));
    let (_, plan) = local(
        &router,
        Method::POST,
        "/api/personal/planning",
        json!({"minutes":12,"effort":3,"node_id":"rdoc-inibicao-resposta"}),
    )
    .await;
    assert_eq!(plan["focus"]["contrary"], 1);
    assert_eq!(plan["focus"]["distinct_records"], 1);
    assert_eq!(plan["proposal"]["kind"], "observacao");
    let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(export["evidence_links"].as_array().unwrap().len(), 1);
    assert_eq!(
        local(
            &router,
            Method::POST,
            &format!("/api/dpe/sources/{id}/revoke"),
            json!({})
        )
        .await
        .0,
        StatusCode::NO_CONTENT,
    );
    let (_, dossier) = local(&router, Method::GET, node, Value::Null).await;
    assert_eq!(dossier["links"], json!([]));
    assert_eq!(dossier["available"], json!([]));
    assert_eq!(dossier["atlas_evidence"]["observations"], json!([]));
    assert_eq!(dossier["atlas_evidence"]["source_groups"], json!([]));
    let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(export["evidence_links"], json!([]));
    assert!(export["digital_sources"][0]["mattr20"].is_null());
}

#[tokio::test]
async fn bffm_dossier_keeps_historical_links_separate_from_current_evidence() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    hmaa_profile(&router).await;
    let node = "bffm-extroversao";
    let path = format!("/api/personal/evidence/{node}");
    for (revision, source) in [
        (1, "d0dd1ab3-5bf8-4f87-a486-1b02db401685"),
        (2, "ccdb26d5-2f71-4e49-a0e7-ed568474baa4"),
    ] {
        let record = json!({"id":source,"channel":"texto_colado","context":"estudo",
            "accepted":true,"consent_version":"1.0.0",
            "content":{"kind":"texto","text":"Observação inteiramente sintética."}});
        assert_eq!(
            local(&router, Method::POST, "/api/dpe/import", record)
                .await
                .0,
            StatusCode::CREATED
        );
        let link = json!({"node_id":node,"node_version":revision,"source_id":source,
            "method":"dpe","direction":"inconclusiva","accepted":true});
        assert_eq!(
            local(&router, Method::POST, "/api/personal/evidence", link)
                .await
                .0,
            StatusCode::NO_CONTENT
        );
        let (_, dossier) = local(&router, Method::GET, &path, Value::Null).await;
        assert_eq!(dossier["node"]["version"], 2);
        let mut revisions: Vec<_> = dossier["links"]
            .as_array()
            .unwrap()
            .iter()
            .map(|record| record["node_version"].as_i64().unwrap())
            .collect();
        revisions.sort_unstable();
        assert_eq!(revisions, (1..=revision).collect::<Vec<_>>());
        let current = dossier["atlas_evidence"]["observations"]
            .as_array()
            .unwrap();
        assert_eq!(current.len(), usize::from(revision == 2));
        assert!(current.iter().all(|row| row["revision"] == 2));
        assert_eq!(
            dossier["judgment"],
            "abstencao_sem_modelo_de_medicao_autorizado"
        );
    }
}

async fn hmaa_profile(router: &Router) {
    assert_eq!(
        local(
            router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias":"Sintético","accepted":true,"consent_version":"1.0.0"})
        )
        .await
        .0,
        StatusCode::NO_CONTENT,
    );
}

const HMAA: &str = "/api/personal/hmaa";
const HMAA_ACTION: &str = "/api/personal/hmaa/operate";
const HMAA_SCOPE: &str = "rdoc-controle-cognitivo";

async fn hmaa_get(router: &Router) -> Value {
    let (status, body) = local(
        router,
        Method::GET,
        &format!("{HMAA}?scope={HMAA_SCOPE}"),
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    body
}

async fn hmaa_config(router: &Router, revision: u64, settings: Value) -> StatusCode {
    local(
        router,
        Method::POST,
        HMAA,
        json!({"revision":revision,"settings":settings}),
    )
    .await
    .0
}

async fn hmaa_action(
    router: &Router,
    revision: u64,
    action: &str,
    task: Option<&str>,
) -> StatusCode {
    let mut body = json!({"revision":revision,"action":action});
    if let Some(task) = task {
        body["activity"] = json!(task);
        body["scope"] = json!(HMAA_SCOPE);
    }
    local(router, Method::POST, HMAA_ACTION, body).await.0
}

#[tokio::test]
async fn hmaa_original_protocols_require_their_area_and_level() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    hmaa_profile(&router).await;
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["minutes"] = json!(95);
    settings["effort"] = json!(10);
    settings["methods"] = json!(["reflexao", "observacao"]);
    let protocols = [
        ("atus-diario-episodios", "diario_episodio_relevante", 1),
        ("cif-e2-fisico", "observar_condicoes_do_local", 2),
        ("cif-d7-interacao", "entrevista_sobre_interacao", 3),
        (
            "cif-d2-tarefas",
            "comparar_execucao_com_e_sem_alternancia",
            4,
        ),
        ("cif-e3-apoio", "revisar_evidencias_de_apoio", 5),
    ];
    for (revision, (scope, protocol, level)) in protocols.into_iter().enumerate() {
        settings["level"] = json!(level);
        settings["focus"] = json!(scope);
        assert_eq!(
            hmaa_config(&router, revision as u64, settings.clone()).await,
            StatusCode::NO_CONTENT
        );
        let snapshot = |area| format!("{HMAA}?scope={area}");
        let (status, focused) = local(&router, Method::GET, &snapshot(scope), Value::Null).await;
        assert_eq!(status, StatusCode::OK);
        assert!(
            focused["candidates"]
                .as_array()
                .unwrap()
                .iter()
                .any(|entry| entry["activity"]["id"] == protocol),
            "protocolo {protocol} ausente",
        );
        assert_eq!(
            focused["eligibility"]["psychometric_stopping"],
            "indisponivel_sem_banco_calibrado_e_autorizado"
        );
        assert_eq!(
            local(
                &router,
                Method::POST,
                HMAA_ACTION,
                json!({"revision":revision + 1,
                "action":"iniciar","scope":HMAA_SCOPE,"activity":protocol})
            )
            .await
            .0,
            StatusCode::UNPROCESSABLE_ENTITY,
        );
    }
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"revision":5,
            "action":"iniciar","scope":"cif-e3-apoio","activity":"revisar_evidencias_de_apoio"})
        )
        .await
        .0,
        StatusCode::NO_CONTENT,
    );
    assert_eq!(
        hmaa_action(&router, 6, "concluir", None).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
}

#[tokio::test]
async fn authored_protocol_requires_the_atlas_indicator_and_keeps_reuse_local() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    hmaa_profile(&router).await;
    let scope = "reese-coerencia";
    let target = "reese21-tempo-e-lugar";
    let protocol = "entrevista_identidade";
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["level"] = json!(3);
    settings["focus"] = json!(scope);
    settings["minutes"] = json!(75);
    settings["effort"] = json!(10);
    assert_eq!(
        hmaa_config(&router, 0, settings).await,
        StatusCode::NO_CONTENT
    );
    let (status, snapshot) = local(
        &router,
        Method::GET,
        &format!("{HMAA}?scope={scope}"),
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let mut delivered: Vec<_> = snapshot["protocols"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["id"].as_str().unwrap())
        .collect();
    let mut registered: Vec<_> = crate::research::hmaa::ACTIVITIES
        .iter()
        .filter(|row| row.protocol.is_some())
        .map(|row| row.id)
        .collect();
    delivered.sort_unstable();
    registered.sort_unstable();
    assert_eq!(delivered, registered);
    assert!(
        snapshot["candidates"]
            .as_array()
            .unwrap()
            .iter()
            .any(|row| row["activity"]["id"] == protocol)
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"revision":1,"action":"iniciar","scope":scope,"activity":protocol})
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    let diary = "9d7caaeb-fdf8-4b88-aed3-164b9167e4f0";
    assert_eq!(local(&router, Method::POST, "/api/personal/entries",
        json!({"id":diary,"activity_id":"trajetoria","activity_version":"1.0.0","context":"cotidiano",
               "narrative":"Narrativa sintética de teste com tempo e lugar."})).await.0, StatusCode::OK);
    let mut ids = Vec::new();
    for node in ["reese21-ordem-relato", target] {
        assert_eq!(
            local(
                &router,
                Method::POST,
                "/api/personal/evidence",
                json!({"node_id":node,"node_version":1,"method":"caderno","source_id":diary,
                   "direction":"relacionada","accepted":true})
            )
            .await
            .0,
            StatusCode::NO_CONTENT
        );
        let (_, dossier) = local(
            &router,
            Method::GET,
            &format!("/api/personal/evidence/{node}"),
            Value::Null,
        )
        .await;
        assert!(dossier["study"]["indicators"][0]["guide"]["window"].is_string());
        ids.push(dossier["links"][0]["id"].clone());
    }
    let (_, current) = local(
        &router,
        Method::GET,
        &format!("{HMAA}?scope={scope}"),
        Value::Null,
    )
    .await;
    assert_eq!(
        current["running"]["evidence_options"]
            .as_array()
            .unwrap()
            .len(),
        1
    );
    assert_eq!(current["running"]["evidence_options"][0]["node"], target);
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"revision":2,"action":"concluir","evidence_id":ids[0]})
        )
        .await
        .0,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"revision":2,"action":"concluir","evidence_id":ids[1]})
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    let (_, report) = local(
        &router,
        Method::GET,
        &format!("{HMAA}?scope={scope}"),
        Value::Null,
    )
    .await;
    assert!(
        report["report"]["reused"]
            .as_array()
            .unwrap()
            .iter()
            .any(|receipt| receipt["activity"]["id"] == protocol)
    );
    let (_, asie) = local(
        &router,
        Method::POST,
        "/api/personal/planning",
        json!({"minutes":12,"effort":3,"node_id":"reese21-contexto"}),
    )
    .await;
    assert_eq!(asie["candidate_indicators"][0]["id"], target);
    assert!(asie["expected_information_gain"].is_null());
    let unlink = format!("/api/personal/evidence/links/{}", ids[1].as_str().unwrap());
    assert_eq!(
        local(&router, Method::DELETE, &unlink, Value::Null).await.0,
        StatusCode::NO_CONTENT
    );
    let (_, report) = local(
        &router,
        Method::GET,
        &format!("{HMAA}?scope={scope}"),
        Value::Null,
    )
    .await;
    assert!(
        !report["report"]["reused"]
            .as_array()
            .unwrap()
            .iter()
            .any(|receipt| receipt["activity"]["id"] == protocol)
    );
}

#[tokio::test]
async fn hmaa_explains_indicator_gap_in_the_plans_context_and_after_revocation() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    hmaa_profile(&router).await;
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["level"] = json!(3);
    settings["focus"] = json!("reese-coerencia");
    settings["context"] = json!("estudo");
    settings["minutes"] = json!(95);
    settings["effort"] = json!(10);
    assert_eq!(
        hmaa_config(&router, 0, settings).await,
        StatusCode::NO_CONTENT
    );

    let has_gap = || async {
        let snapshot = hmaa_get(&router).await;
        let candidate = snapshot["candidates"]
            .as_array()
            .unwrap()
            .iter()
            .find(|entry| entry["activity"]["id"] == "entrevista_identidade")
            .unwrap();
        assert_eq!(
            snapshot["eligibility"]["expected_information_gain"],
            Value::Null
        );
        candidate["reasons"]
            .as_array()
            .unwrap()
            .contains(&json!("indicador_sem_vinculo_no_plano"))
    };
    assert!(has_gap().await);
    let correct = "6f21b39b-41ae-453d-ad5f-9f5fda46764a";
    for (id, node, context, gap) in [
        (
            "45f24ead-f6cf-44db-a2c1-fc669cd80a80",
            "reese21-ordem-relato",
            "estudo",
            true,
        ),
        (
            "59fd9dfd-25fb-49c8-8689-d1f58fba6ce9",
            "reese21-tempo-e-lugar",
            "trabalho",
            true,
        ),
        (correct, "reese21-tempo-e-lugar", "estudo", false),
    ] {
        assert_eq!(local(&router, Method::POST, "/api/dpe/import",
            json!({"id":id,"context":context,"channel":"texto_colado","accepted":true,"consent_version":"1.0.0",
                   "content":{"kind":"texto","text":"Fonte contextual sintética para verificar lacunas."}})).await.0, StatusCode::CREATED);
        assert_eq!(
            local(
                &router,
                Method::POST,
                "/api/personal/evidence",
                json!({"node_id":node,"node_version":1,"method":"dpe","source_id":id,
                   "direction":"inconclusiva","accepted":true})
            )
            .await
            .0,
            StatusCode::NO_CONTENT
        );
        assert_eq!(has_gap().await, gap);
    }
    let route = format!("/api/dpe/sources/{correct}/revoke");
    assert_eq!(
        local(&router, Method::POST, &route, json!({})).await.0,
        StatusCode::NO_CONTENT
    );
    assert!(has_gap().await);
}

#[tokio::test]
async fn hmaa_composes_a_budgeted_plan_with_inheritance_progression_and_participant_control() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    assert_eq!(
        local(&router, Method::GET, HMAA, Value::Null).await.0,
        StatusCode::FORBIDDEN
    );
    hmaa_profile(&router).await;
    let initial = hmaa_get(&router).await;
    assert_eq!(initial["levels"].as_array().unwrap().len(), 5);
    assert_eq!(
        initial["scopes"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|item| item["kind"] == "macrodominio")
            .count(),
        50
    );
    assert_eq!(initial["stop_reason"], "salve_configuracao");
    let mut settings = initial["settings"].clone();
    settings["overrides"] = json!({"macro-19":0,(HMAA_SCOPE):5});
    assert_eq!(
        hmaa_config(&router, 0, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(hmaa_get(&router).await["report"]["level"], 0);
    settings["focus"] = json!(HMAA_SCOPE);
    assert_eq!(
        hmaa_config(&router, 1, settings.clone()).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    settings["overrides"] = json!({});
    assert_eq!(
        hmaa_config(&router, 1, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        hmaa_config(&router, 1, settings.clone()).await,
        StatusCode::CONFLICT
    );
    assert_eq!(
        hmaa_action(&router, 2, "iniciar", Some("hexaco-pi-r")).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        hmaa_action(&router, 2, "iniciar", Some("delimitar_objetivo")).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        hmaa_action(&router, 3, "pausar", None).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        hmaa_action(&router, 4, "concluir", None).await,
        StatusCode::CONFLICT
    );
    assert_eq!(
        hmaa_action(&router, 4, "retomar", None).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        hmaa_action(&router, 5, "concluir", None).await,
        StatusCode::NO_CONTENT
    );
    settings["level"] = json!(5);
    settings["minutes"] = json!(65);
    settings["effort"] = json!(9);
    assert_eq!(
        hmaa_config(&router, 6, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    let upgraded = hmaa_get(&router).await;
    assert_eq!(upgraded["report"]["sections"].as_array().unwrap().len(), 5);
    assert_eq!(
        upgraded["report"]["reused"][0]["activity"]["id"],
        "delimitar_objetivo"
    );
    let activities = upgraded["candidates"].as_array().unwrap();
    assert!(
        activities
            .iter()
            .any(|item| item["activity"]["id"] == "auditar_elegibilidade")
    );
    assert!(
        activities
            .iter()
            .all(|item| item["activity"]["id"] != "delimitar_objetivo")
    );
    for (field, remaining) in [
        ("minutes", "remaining_minutes"),
        ("effort", "remaining_effort"),
    ] {
        assert!(
            activities
                .iter()
                .map(|item| item["activity"][field].as_u64().unwrap())
                .sum::<u64>()
                <= upgraded["budget"][remaining].as_u64().unwrap()
        );
    }
    assert_eq!(upgraded["eligibility"]["instruments_allowed"], 0);
    assert!(upgraded["eligibility"]["expected_information_gain"].is_null());
    assert_eq!(
        hmaa_action(&router, 7, "recusar", Some("estudar_precisao")).await,
        StatusCode::NO_CONTENT
    );
    assert!(
        hmaa_get(&router).await["candidates"]
            .as_array()
            .unwrap()
            .iter()
            .all(|item| item["activity"]["id"] != "estudar_precisao")
    );
    assert_eq!(
        hmaa_action(&router, 8, "interromper", None).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(hmaa_get(&router).await["candidates"], json!([]));
    assert_eq!(
        hmaa_action(&router, 9, "retomar", None).await,
        StatusCode::NO_CONTENT
    );
    settings["objective"] = json!("Objetivo alternativo sintético");
    settings["fatigue"] = json!(3);
    assert_eq!(
        hmaa_config(&router, 10, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    let revised = hmaa_get(&router).await;
    assert_eq!(revised["stop_reason"], "fadiga_alta");
    assert_eq!(revised["report"]["reused"], json!([]));
    settings["fatigue"] = json!(0);
    settings["minutes"] = json!(5);
    assert_eq!(
        hmaa_config(&router, 11, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        hmaa_get(&router).await["stop_reason"],
        "orcamento_insuficiente"
    );
}

#[tokio::test]
async fn hmaa_contextual_reuse_checks_live_evidence_and_preserves_local_deletion() {
    let root = private_test_root();
    let db = Arc::new(Mutex::new(
        Store::open(&root.path().join("data"), &key()).unwrap(),
    ));
    let router = router(
        db.clone(),
        Origin::parse(None, 3000).unwrap(),
        root.path().join("web"),
        Access::fixture(false),
    );
    hmaa_profile(&router).await;
    let id = "ea51d1cf-d4ed-4fa4-bf1a-dff695599733";
    let digital = json!({"id":id,"channel":"texto_colado","context":"estudo","accepted":true,
        "consent_version":"1.0.0","content":{"kind":"texto","text":"Contexto sintético exclusivo do teste."}});
    assert_eq!(
        local(&router, Method::POST, "/api/dpe/import", digital)
            .await
            .0,
        StatusCode::CREATED
    );
    let body = json!({"node_id":"rdoc-inibicao-resposta","node_version":1,"source_id":id,
        "method":"dpe","direction":"contraria","accepted":true});
    assert_eq!(
        local(&router, Method::POST, "/api/personal/evidence", body)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["focus"] = json!(HMAA_SCOPE);
    settings["level"] = json!(4);
    settings["purpose"] = json!("acompanhar");
    settings["minutes"] = json!(60);
    settings["effort"] = json!(9);
    assert_eq!(
        hmaa_config(&router, 0, settings).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        hmaa_action(&router, 1, "iniciar", Some("registrar_contexto")).await,
        StatusCode::NO_CONTENT
    );
    let running = hmaa_get(&router).await;
    let link_id = running["running"]["evidence_options"][0]["id"].clone();
    assert!(link_id.is_string());
    assert_eq!(
        hmaa_action(&router, 2, "concluir", None).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"action":"concluir","revision":2,"evidence_id":link_id})
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    let report = hmaa_get(&router).await["report"].clone();
    assert_eq!(report["observed_nodes"], 1);
    assert_eq!(report["timing"]["contrary"], 1);
    assert_eq!(report["provenance"][0]["link_id"], link_id);
    assert_eq!(report["reused"][0]["evidence_id"], link_id);
    assert!(!report.to_string().contains("Contexto sintético"));
    db.lock().unwrap().set_completed_assessment_age(31);
    assert_eq!(hmaa_get(&router).await["report"]["reused"], json!([]));
    db.lock().unwrap().set_completed_assessment_age(0);
    assert_eq!(
        hmaa_get(&router).await["report"]["reused"][0]["evidence_id"],
        link_id
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            &format!("/api/dpe/sources/{id}/revoke"),
            json!({})
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    let revoked = hmaa_get(&router).await;
    assert_eq!(revoked["report"]["observed_nodes"], 0);
    assert_eq!(revoked["report"]["reused"], json!([]));
    let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(export["schema_version"], "1.15.0");
    assert!(
        !export["assessment"]
            .to_string()
            .contains(link_id.as_str().unwrap())
    );
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::GET, HMAA, Value::Null).await.0,
        StatusCode::FORBIDDEN
    );
    hmaa_profile(&router).await;
    assert_eq!(
        hmaa_get(&router).await["status"],
        "consentimento_atualizado"
    );
    assert_eq!(
        hmaa_action(&router, 3, "pausar", None).await,
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        local(&router, Method::DELETE, "/api/personal", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(
        export["assessment"],
        json!({"plan":null,"events":[],"sessions":[],"drafts":[]})
    );
}

#[tokio::test]
async fn hmaa_keeps_methods_and_session_time_independent_from_depth_across_restart() {
    let root = private_test_root();
    let mut router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    hmaa_profile(&router).await;
    let legacy = json!({"level":1,"overrides":{},"minutes":40,"effort":9,
                        "fatigue":0,"purpose":"explorar","focus":HMAA_SCOPE});
    assert_eq!(
        hmaa_config(&router, 0, legacy).await,
        StatusCode::NO_CONTENT
    );
    let mut settings = hmaa_get(&router).await["settings"].clone();
    assert_eq!(
        settings["methods"],
        json!(["reflexao", "observacao", "estudo"])
    );
    assert_eq!(settings["temporality"]["mode"], "pontual");
    settings["methods"] = json!(["estudo"]);
    settings["session_minutes"] = json!(12);
    settings["utc_offset_minutes"] = json!(841);
    assert_eq!(
        hmaa_config(&router, 1, settings.clone()).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    settings["utc_offset_minutes"] = json!(-180);
    assert!(settings["time_zone"].is_null());
    settings["time_zone"] = json!("America/Desconhecida");
    assert_eq!(
        hmaa_config(&router, 1, settings.clone()).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    settings["time_zone"] = json!("America/Sao_Paulo");
    assert!(settings["target_standard_error"].is_null());
    assert!(settings["max_questions"].is_null());
    settings["max_questions"] = json!(301);
    assert_eq!(
        hmaa_config(&router, 1, settings.clone()).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    settings["max_questions"] = json!(24);
    settings["target_standard_error"] = json!(0.08);
    assert_eq!(
        hmaa_config(&router, 1, settings.clone()).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    settings["target_standard_error"] = json!(0.4);
    assert_eq!(
        hmaa_config(&router, 1, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    let saved = hmaa_get(&router).await;
    assert_eq!(saved["settings"]["target_standard_error"], json!(0.4));
    assert_eq!(saved["settings"]["max_questions"], json!(24));
    assert_eq!(
        saved["eligibility"]["psychometric_stopping"],
        "indisponivel_sem_banco_calibrado_e_autorizado"
    );
    assert_eq!(saved["candidates"], json!([]));
    assert_eq!(
        hmaa_action(&router, 2, "iniciar", Some("delimitar_objetivo")).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        hmaa_action(&router, 2, "nova_sessao", None).await,
        StatusCode::CONFLICT
    );
    settings["level"] = json!(4);
    assert_eq!(
        hmaa_config(&router, 2, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(hmaa_get(&router).await["estimated_minutes"], 10);
    assert_eq!(
        hmaa_action(&router, 3, "iniciar", Some("estudar_precisao")).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        hmaa_action(&router, 4, "nova_sessao", None).await,
        StatusCode::CONFLICT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"action":"concluir","revision":4,"actual_minutes":14})
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    let spent = hmaa_get(&router).await;
    assert_eq!(spent["budget"]["measured_activities"], 1);
    assert_eq!(spent["budget"]["measured_estimate_minutes"], 10);
    assert_eq!(spent["budget"]["measured_actual_minutes"], 14);
    assert_eq!(spent["budget"]["remaining_session_minutes"], 0);
    assert_eq!(spent["budget"]["remaining_daily_minutes"], 26);
    assert_eq!(spent["budget"]["remaining_effort"], 7);
    assert_eq!(spent["stop_reason"], "orcamento_insuficiente");
    assert_eq!(
        hmaa_action(&router, 5, "nova_sessao", None).await,
        StatusCode::NO_CONTENT
    );
    drop(router);
    router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    let restored = hmaa_get(&router).await;
    assert_eq!(restored["settings"], settings);
    assert_eq!(restored["session"]["revision"], 6);
    assert_eq!(restored["budget"]["remaining_session_minutes"], 12);
    assert_eq!(restored["budget"]["remaining_daily_minutes"], 26);
    assert_eq!(restored["budget"]["remaining_effort"], 7);
    assert_eq!(restored["estimated_minutes"], 12);
    assert_eq!(
        restored["candidates"][0]["activity"]["id"],
        "revisar_temporalidade"
    );
    let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(export["assessment"]["sessions"][0]["revision"], 6);
    assert_eq!(
        local(&router, Method::DELETE, "/api/personal", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(export["assessment"]["sessions"], json!([]));
}

async fn hmaa_link_digital(router: &Router, id: &str, context: &str) -> Value {
    assert_eq!(local(router, Method::POST, "/api/dpe/import",
        json!({"id":id,"context":context,"channel":"texto_colado","accepted":true,"consent_version":"1.0.0",
               "content":{"kind":"texto","text":"Observação longitudinal sintética."}})).await.0, StatusCode::CREATED);
    assert_eq!(local(router, Method::POST, "/api/personal/evidence",
        json!({"node_id":"rdoc-inibicao-resposta","node_version":1,"method":"dpe","source_id":id,
               "direction":"relacionada","accepted":true})).await.0, StatusCode::NO_CONTENT);
    let (status, dossier) = local(
        router,
        Method::GET,
        "/api/personal/evidence/rdoc-inibicao-resposta",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    dossier["links"]
        .as_array()
        .unwrap()
        .iter()
        .find(|link| link["observation"]["id"] == id)
        .unwrap()["id"]
        .clone()
}

#[tokio::test]
async fn hmaa_longitudinal_return_requires_cadence_and_comparable_fresh_provenance() {
    let root = private_test_root();
    let db = Arc::new(Mutex::new(
        Store::open(&root.path().join("data"), &key()).unwrap(),
    ));
    let router = router(
        db.clone(),
        Origin::parse(None, 3000).unwrap(),
        root.path().join("web"),
        Access::fixture(false),
    );
    hmaa_profile(&router).await;
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["focus"] = json!(HMAA_SCOPE);
    settings["level"] = json!(2);
    settings["methods"] = json!(["observacao"]);
    settings["minutes"] = json!(30);
    settings["effort"] = json!(6);
    settings["context"] = json!("estudo");
    settings["temporality"] = json!({"mode":"longitudinal","interval_days":0});
    assert_eq!(
        hmaa_config(&router, 0, settings.clone()).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    settings["temporality"]["interval_days"] = json!(7);
    assert_eq!(
        hmaa_config(&router, 0, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        hmaa_get(&router).await["report"]["contextual_follow_up"],
        json!({"state":"sem_referencia"})
    );
    let initial = "15a9e737-fd14-43fb-b1aa-2ff924bd70cb";
    let baseline = hmaa_link_digital(&router, initial, "estudo").await;
    db.lock().unwrap().set_assessment_source_age(initial, 8);
    assert_eq!(
        hmaa_action(&router, 1, "iniciar", Some("registrar_contexto")).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"action":"concluir","revision":2,"evidence_id":baseline})
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    let wrong =
        hmaa_link_digital(&router, "21c2cd03-8f6e-4366-ab22-b6ef06f42f97", "trabalho").await;
    let pending = hmaa_get(&router).await;
    assert_eq!(pending["report"]["follow_up_wait_days"], 7);
    assert_eq!(
        pending["report"]["contextual_follow_up"],
        json!({"state":"aguardando_intervalo","days":7})
    );
    assert_eq!(pending["candidates"], json!([]));
    db.lock().unwrap().set_completed_assessment_age(7);
    let no_counterpart = hmaa_get(&router).await;
    assert_eq!(no_counterpart["report"]["follow_up_wait_days"], 0);
    assert_eq!(no_counterpart["candidates"], json!([]));
    assert_eq!(
        no_counterpart["report"]["contextual_follow_up"],
        json!({"state":"sem_contraparte"})
    );
    let next = hmaa_link_digital(&router, "930cb800-b85e-4317-9cfb-aab1548b36d4", "estudo").await;
    let ready = hmaa_get(&router).await;
    assert_eq!(ready["report"]["follow_up_wait_days"], 0);
    assert_eq!(
        ready["report"]["contextual_follow_up"],
        json!({"state":"contraparte_disponivel"})
    );
    assert!(ready["eligibility"]["expected_information_gain"].is_null());
    assert_eq!(
        ready["eligibility"]["psychometric_stopping"],
        "indisponivel_sem_banco_calibrado_e_autorizado"
    );
    let reasons = ready["candidates"][0]["reasons"].as_array().unwrap();
    assert!(reasons.contains(&json!("retorno_longitudinal")));
    assert!(reasons.contains(&json!("observacao_contextual_disponivel")));
    assert!(!reasons.contains(&json!("coletar_retorno_longitudinal")));
    assert_eq!(
        hmaa_action(&router, 3, "iniciar", Some("registrar_contexto")).await,
        StatusCode::NO_CONTENT
    );
    let options = hmaa_get(&router).await["running"]["evidence_options"].clone();
    assert_eq!(options.as_array().unwrap().len(), 1);
    assert_eq!(options[0]["id"], next);
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"action":"concluir","revision":4,"evidence_id":wrong})
        )
        .await
        .0,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"action":"concluir","revision":4,"evidence_id":next})
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(hmaa_get(&router).await["report"]["follow_up_wait_days"], 7);
    settings["methods"] = json!(["reflexao"]);
    assert_eq!(
        hmaa_config(&router, 5, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    assert!(hmaa_get(&router).await["report"]["contextual_follow_up"].is_null());
    settings["methods"] = json!(["observacao"]);
    settings["focus"] = json!("baddeley-manutencao-verbal");
    assert_eq!(
        hmaa_config(&router, 6, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    assert!(hmaa_get(&router).await["report"]["contextual_follow_up"].is_null());
    settings["focus"] = Value::Null;
    settings["overrides"][HMAA_SCOPE] = json!(0);
    assert_eq!(
        hmaa_config(&router, 7, settings).await,
        StatusCode::NO_CONTENT
    );
    assert!(hmaa_get(&router).await["report"]["contextual_follow_up"].is_null());
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::GET, HMAA, Value::Null).await.0,
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn hmaa_longitudinal_guides_check_recorded_protocol_and_editions() {
    let root = private_test_root();
    let directory = root.path().join("data");
    let router = app(Store::open(&directory, &key()).unwrap(), &root);
    hmaa_profile(&router).await;
    let scope = "reese-coerencia";
    let activity = "entrevista_identidade";
    let node = "reese21-tempo-e-lugar";
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["level"] = json!(3);
    settings["focus"] = json!(scope);
    settings["minutes"] = json!(95);
    settings["effort"] = json!(10);
    settings["temporality"] = json!({"mode":"longitudinal","interval_days":7});
    assert_eq!(
        hmaa_config(&router, 0, settings).await,
        StatusCode::NO_CONTENT
    );
    let post = |body| async { local(&router, Method::POST, HMAA_ACTION, body).await.0 };
    let start = |revision| json!({"action":"iniciar","revision":revision,"scope":scope,"activity":activity});
    let save = |revision, context| {
        json!({"action":"salvar_roteiro","revision":revision,
        "accepted":true,"context":context,"answers":{
            "etapa-1":"Situação sintética.","etapa-2":"Ação sintética.","etapa-3":"Relato sintético."
        }})
    };
    let finish =
        |revision| json!({"action":"concluir_roteiro","revision":revision,"accepted":true});
    let route = format!("/api/personal/evidence/{node}");
    let dossier = || async { local(&router, Method::GET, &route, Value::Null).await.1 };
    let connect = || {
        open_keyed_connection(
            &directory.join("hirs.sqlite3"),
            &key(),
            rusqlite::OpenFlags::default(),
        )
        .unwrap()
    };

    assert_eq!(post(start(1)).await, StatusCode::NO_CONTENT);
    assert_eq!(post(save(2, "cotidiano")).await, StatusCode::NO_CONTENT);
    assert_eq!(post(finish(3)).await, StatusCode::NO_CONTENT);
    let old = dossier().await;
    let old_source = old["links"][0]["observation"]["id"].as_str().unwrap();
    connect()
        .execute(
            "UPDATE personal_entries SET activity_version='0.9.0', protocol_guide_version='0.8.0'
             WHERE id=?",
            [old_source],
        )
        .unwrap();
    assert_eq!(
        dossier().await["atlas_evidence"]["observations"][0]["activity_version"],
        "0.9.0"
    );
    assert_eq!(post(start(4)).await, StatusCode::NO_CONTENT);
    assert_eq!(post(save(5, "cotidiano")).await, StatusCode::NO_CONTENT);
    assert_eq!(post(finish(6)).await, StatusCode::NO_CONTENT);
    assert_eq!(post(start(7)).await, StatusCode::UNPROCESSABLE_ENTITY);

    let state = dossier().await;
    let baseline = state["links"]
        .as_array()
        .unwrap()
        .iter()
        .find(|link| link["observation"]["id"] != old_source)
        .unwrap();
    let baseline_source = baseline["observation"]["id"].as_str().unwrap();
    {
        let db = connect();
        db.execute(
            "UPDATE hmaa_events SET happened_at=datetime('now','-8 days')
                    WHERE event='concluida' AND evidence_id=?",
            [baseline["id"].as_str().unwrap()],
        )
        .unwrap();
        db.execute(
            "UPDATE personal_entries SET recorded_at=datetime('now','-8 days') WHERE id=?",
            [baseline_source],
        )
        .unwrap();
    }
    let mut incorrect = Vec::new();
    for (index, (recorded_activity, edition, guide_version, context)) in [
        ("trajetoria", "1.0.0", None, "cotidiano"),
        (
            "relatar_reciprocidade_em_ocasiao",
            "1.0.0",
            Some("1.0.0"),
            "cotidiano",
        ),
        (activity, "1.0.0", Some("0.7.0"), "cotidiano"),
        (activity, "0.7.0", Some("1.0.0"), "cotidiano"),
        (activity, "1.0.0", Some("1.0.0"), "estudo"),
    ]
    .into_iter()
    .enumerate()
    {
        let id = format!("9af0ea62-3bd7-46df-841a-{:012}", index + 1);
        connect().execute(
            "INSERT INTO personal_entries(id,profile_id,activity_id,activity_version,consent_version,
                 consent_accepted_at,context,narrative,protocol_guide_version)
             SELECT ?,profile_id,?,?,consent_version,consent_accepted_at,?,narrative,?
             FROM personal_entries WHERE id=?",
            rusqlite::params![id,recorded_activity,edition,context,guide_version,baseline_source],
        ).unwrap();
        assert_eq!(
            local(
                &router,
                Method::POST,
                "/api/personal/evidence",
                json!({
                    "node_id":node,"node_version":1,"source_id":id,"method":"caderno",
                    "direction":"inconclusiva","accepted":true
                })
            )
            .await
            .0,
            StatusCode::NO_CONTENT
        );
        let current = dossier().await;
        incorrect.push(
            current["links"]
                .as_array()
                .unwrap()
                .iter()
                .find(|link| link["observation"]["id"] == id)
                .unwrap()["id"]
                .clone(),
        );
    }
    let ready = hmaa_get(&router).await;
    let return_candidate = ready["candidates"]
        .as_array()
        .unwrap()
        .iter()
        .find(|candidate| candidate["activity"]["id"] == activity)
        .unwrap();
    let reasons = return_candidate["reasons"].as_array().unwrap();
    assert!(reasons.contains(&json!("coletar_retorno_longitudinal")));
    assert!(!reasons.contains(&json!("retorno_longitudinal")));
    assert!(!reasons.contains(&json!("observacao_contextual_disponivel")));
    assert!(!reasons.contains(&json!("coletar_primeira_observacao")));
    assert_eq!(post(start(7)).await, StatusCode::NO_CONTENT);
    assert_eq!(
        hmaa_get(&router).await["running"]["evidence_options"],
        json!([])
    );
    for id in incorrect {
        assert_eq!(
            post(json!({"action":"concluir","revision":8,"evidence_id":id})).await,
            StatusCode::UNPROCESSABLE_ENTITY
        );
    }
    assert_eq!(post(save(8, "estudo")).await, StatusCode::NO_CONTENT);
    assert_eq!(post(finish(9)).await, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(post(save(9, "cotidiano")).await, StatusCode::NO_CONTENT);
    assert_eq!(post(finish(10)).await, StatusCode::NO_CONTENT);
    assert_eq!(post(start(11)).await, StatusCode::UNPROCESSABLE_ENTITY);
    let stored = dossier().await;
    let observations = stored["atlas_evidence"]["observations"].as_array().unwrap();
    assert_eq!(observations.len(), 8);
    assert!(
        observations
            .iter()
            .any(|row| row["activity_version"] == "0.9.0")
    );
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::GET, &route, Value::Null).await.0,
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn hmaa_only_allows_different_context_or_method_with_separate_live_links() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    hmaa_profile(&router).await;
    let study = hmaa_link_digital(&router, "e85f7484-c143-4bc3-82de-ea2563687776", "estudo").await;
    let work = hmaa_link_digital(&router, "39824873-d697-4b1d-bbbb-ce64f367eb45", "trabalho").await;
    let diary_id = "9d7caaeb-fdf8-4b88-aed3-164b9167e4f0";
    assert_eq!(local(&router, Method::POST, "/api/personal/entries",
        json!({"id":diary_id,"activity_id":"trajetoria","activity_version":"1.0.0","context":"trabalho",
               "narrative":"Contexto de trabalho inteiramente sintético."})).await.0, StatusCode::OK);
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["level"] = json!(4);
    settings["methods"] = json!(["observacao"]);
    settings["focus"] = json!(HMAA_SCOPE);
    settings["minutes"] = json!(60);
    settings["effort"] = json!(10);
    settings["temporality"] = json!({"mode":"transcontextual"});
    settings["context"] = json!("estudo");
    assert_eq!(
        hmaa_config(&router, 0, settings.clone()).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    settings["context"] = Value::Null;
    assert_eq!(
        hmaa_config(&router, 0, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    assert!(hmaa_get(&router).await["report"]["contextual_follow_up"].is_null());
    assert_eq!(
        hmaa_action(&router, 1, "iniciar", Some("registrar_contexto")).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"action":"concluir","revision":2,"evidence_id":study})
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        hmaa_action(&router, 3, "iniciar", Some("registrar_contexto")).await,
        StatusCode::NO_CONTENT
    );
    let options = hmaa_get(&router).await["running"]["evidence_options"].clone();
    assert_eq!(options.as_array().unwrap().len(), 1);
    assert_eq!(options[0]["id"], work);
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"action":"concluir","revision":4,"evidence_id":work})
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(hmaa_get(&router).await["candidates"], json!([]));

    settings["temporality"] = json!({"mode":"multimetodo"});
    assert_eq!(
        hmaa_config(&router, 5, settings).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(local(&router, Method::POST, "/api/personal/evidence",
        json!({"node_id":"rdoc-operacoes-de-controle-da-meta","node_version":1,"method":"caderno","source_id":diary_id,
               "direction":"inconclusiva","accepted":true})).await.0, StatusCode::NO_CONTENT);
    let wrong_context_id = "bf7ac035-bacd-4339-8bb2-5427136ed378";
    assert_eq!(local(&router, Method::POST, "/api/personal/entries",
        json!({"id":wrong_context_id,"activity_id":"trajetoria","activity_version":"1.0.0","context":"estudo",
               "narrative":"Contexto de estudo inteiramente sintético."})).await.0, StatusCode::OK);
    for source in [wrong_context_id, diary_id] {
        assert_eq!(local(&router, Method::POST, "/api/personal/evidence",
            json!({"node_id":"rdoc-inibicao-resposta","node_version":1,"method":"caderno","source_id":source,
                   "direction":"inconclusiva","accepted":true})).await.0, StatusCode::NO_CONTENT);
        let plan = hmaa_get(&router).await;
        let expected_state = if source == wrong_context_id {
            "sem_contraparte"
        } else {
            "contraparte_disponivel"
        };
        assert_eq!(
            plan["report"]["contextual_follow_up"],
            json!({"state":expected_state})
        );
        assert!(plan["report"]["follow_up_wait_days"].is_null());
    }
    let (_, dossier) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/rdoc-inibicao-resposta",
        Value::Null,
    )
    .await;
    let diary = dossier["links"]
        .as_array()
        .unwrap()
        .iter()
        .find(|link| link["observation"]["id"] == diary_id)
        .unwrap()["id"]
        .clone();
    assert_eq!(
        hmaa_action(&router, 6, "iniciar", Some("registrar_contexto")).await,
        StatusCode::NO_CONTENT
    );
    let options = hmaa_get(&router).await["running"]["evidence_options"].clone();
    assert_eq!(options.as_array().unwrap().len(), 1);
    assert_eq!(options[0]["id"], diary);
    assert_eq!(
        local(
            &router,
            Method::POST,
            HMAA_ACTION,
            json!({"action":"concluir","revision":7,"evidence_id":diary})
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    let report = hmaa_get(&router).await["report"].clone();
    assert_eq!(report["provenance"].as_array().unwrap().len(), 5);
    assert_eq!(
        report["contextual_follow_up"],
        json!({"state":"sem_contraparte"})
    );
    assert_eq!(hmaa_get(&router).await["candidates"], json!([]));
    assert_eq!(report["timing"]["methods"], json!(["caderno", "dpe"]));
    assert_eq!(report["timing"]["contexts"], json!(["estudo", "trabalho"]));
    for row in report["provenance"].as_array().unwrap() {
        assert!(row["context"].as_str().is_some());
        assert_eq!(row.get("activity_version"), Some(&Value::Null));
        assert_eq!(row.get("protocol_guide_version"), Some(&Value::Null));
    }
    assert!(report.get("score").is_none());
}

#[tokio::test]
async fn guided_protocol_persists_resumes_records_descriptive_evidence_and_respects_revocation() {
    let root = private_test_root();
    let router = || {
        app(
            Store::open(&root.path().join("data"), &key()).unwrap(),
            &root,
        )
    };
    let initial = router();
    hmaa_profile(&initial).await;
    let scope = "reese-coerencia";
    let activity = "entrevista_identidade";
    let configure = |mut settings: Value| {
        settings["level"] = json!(3);
        settings["focus"] = json!(scope);
        settings["minutes"] = json!(95);
        settings["effort"] = json!(10);
        settings
    };
    assert_eq!(
        hmaa_config(
            &initial,
            0,
            configure(hmaa_get(&initial).await["settings"].clone())
        )
        .await,
        StatusCode::NO_CONTENT
    );
    let post = |state: Router, body: Value| async move {
        local(&state, Method::POST, HMAA_ACTION, body).await.0
    };
    let start = |revision| json!({"revision": revision,"action":"iniciar","scope":scope,"activity":activity});
    let save = |revision, answers, accepted| {
        json!({
            "revision":revision,"action":"salvar_roteiro","context":"cotidiano","answers":answers,"accepted":accepted
        })
    };
    let finish = |revision| json!({"revision":revision,"action":"concluir_roteiro","accepted":true,"actual_minutes":9});
    let one = json!({"etapa-1":"Registro sintético de um episódio."});
    let complete = json!({"etapa-1":"Registro sintético de um episódio.",
        "etapa-2":"A ação sintética ocorreu no segundo momento.","etapa-3":"Interpretação sintética declarada."});

    assert_eq!(
        post(initial.clone(), start(1)).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        post(initial.clone(), save(2, one.clone(), false)).await,
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        post(
            initial.clone(),
            save(2, json!({"etapa-temporaria":"A"}), true)
        )
        .await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        post(initial.clone(), save(2, one.clone(), true)).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        post(initial.clone(), finish(3)).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        hmaa_action(&initial, 3, "pausar", None).await,
        StatusCode::NO_CONTENT
    );
    drop(initial);

    let app = router();
    let state = hmaa_get(&app).await;
    assert_eq!(state["running"]["draft"]["answers"], one);
    assert_eq!(state["status"], "pausado");
    assert_ne!(
        post(app.clone(), save(4, complete.clone(), true)).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        hmaa_action(&app, 4, "retomar", None).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        post(app.clone(), save(5, complete.clone(), true)).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(post(app.clone(), finish(6)).await, StatusCode::NO_CONTENT);

    let route = "/api/personal/evidence/reese21-tempo-e-lugar";
    let (_, dossier) = local(&app, Method::GET, route, Value::Null).await;
    assert!(
        dossier["graph"]["coverage"]
            .as_array()
            .unwrap()
            .contains(&json!("observada"))
    );
    let edges = dossier["graph"]["edges"].as_array().unwrap();
    assert!(
        edges
            .iter()
            .any(|edge| edge["relation"] == "protocolo_observa")
    );
    assert!(edges.iter().any(|edge| edge["relation"] == "inconclusiva"));
    assert!(edges.iter().all(|edge| {
        dossier["graph"]["nodes"]
            .get(edge["from"].as_str().unwrap())
            .is_some()
            && dossier["graph"]["nodes"]
                .get(edge["to"].as_str().unwrap())
                .is_some()
    }));
    assert!(!dossier.to_string().contains("A ação sintética"));
    assert_eq!(dossier["links"][0]["observation"]["evidence"], activity);
    let evidence_id = dossier["links"][0]["id"].as_str().unwrap();
    let entry_id = dossier["links"][0]["observation"]["id"].as_str().unwrap();
    let observed = &dossier["atlas_evidence"]["observations"][0];
    assert_eq!(observed["activity_version"], "1.0.0");
    assert_eq!(observed["protocol_guide_version"], "1.0.0");
    assert_eq!(
        observed["recorded_protocol"],
        json!({
            "id": activity,
            "title":"Contrastar ação e interpretação de um episódio",
            "method":"reflexao"
        })
    );
    let report_path = format!("{HMAA}?scope={scope}");
    let report_in_scope = || async {
        let (status, data) = local(&app, Method::GET, &report_path, Value::Null).await;
        assert_eq!(status, StatusCode::OK);
        data
    };
    let advanced = report_in_scope().await["report"]["provenance"][0].clone();
    assert_eq!(advanced["link_id"], evidence_id);
    assert!(advanced.get("context").is_none());
    assert!(advanced.get("activity_version").is_none());
    let (_, exported) = local(&app, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(exported["assessment"]["drafts"], json!([]));
    assert!(exported.to_string().contains("A ação sintética"));
    {
        let path = root.path().join("data/hirs.sqlite3");
        let db = open_keyed_connection(&path, &key(), rusqlite::OpenFlags::default()).unwrap();
        assert_eq!(
            db.execute(
                "UPDATE personal_entries SET activity_version='0.9.0', protocol_guide_version='0.8.0'
                 WHERE id=?",
                [entry_id],
            )
            .unwrap(),
            1
        );
    }
    let mut settings = configure(hmaa_get(&app).await["settings"].clone());
    settings["level"] = json!(4);
    assert_eq!(hmaa_config(&app, 7, settings).await, StatusCode::NO_CONTENT);
    let (_, historical) = local(&app, Method::GET, route, Value::Null).await;
    let observed = &historical["atlas_evidence"]["observations"][0];
    assert!(observed.get("recorded_protocol").is_none());
    let report = report_in_scope().await["report"]["provenance"][0].clone();
    for row in [observed, &report] {
        assert_eq!(row["link_id"], evidence_id);
        assert_eq!(row["context"], "cotidiano");
        assert_eq!(row["activity_version"], "0.9.0");
        assert_eq!(row["protocol_guide_version"], "0.8.0");
        assert!(!row.to_string().contains(entry_id));
        assert!(!row.to_string().contains("A ação sintética"));
    }
    assert_eq!(
        local(
            &app,
            Method::DELETE,
            &format!("/api/personal/evidence/links/{evidence_id}"),
            Value::Null
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(report_in_scope().await["report"]["provenance"], json!([]));
    assert_eq!(post(app.clone(), start(8)).await, StatusCode::NO_CONTENT);
    assert_eq!(
        post(app.clone(), save(9, complete, true)).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&app, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, exported) = local(&app, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(exported["assessment"]["drafts"], json!([]));
    assert_eq!(
        local(&app, Method::GET, route, Value::Null).await.0,
        StatusCode::FORBIDDEN
    );
}

#[test]
fn database_upgrade_preserves_original_consent_from_schema_ten_and_adds_empty_drafts() {
    use std::{fs::OpenOptions, os::unix::fs::OpenOptionsExt};

    let root = private_test_root();
    let directory = root.path().join("v10");
    create_private_directory(&directory).unwrap();
    let path = directory.join("hirs.sqlite3");
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(&path)
        .unwrap();
    let old = open_keyed_connection(&path, &key(), rusqlite::OpenFlags::default()).unwrap();
    for migration in &crate::storage::MIGRATIONS[..10] {
        old.execute_batch(migration).unwrap();
    }
    old.execute(
        "INSERT INTO personal_profile(id,alias,consent_version,accepted_at) VALUES (1,'Sintético','1.0.0','2026-01-01T12:00:00Z')",
        [],
    )
    .unwrap();
    old.execute(
        "INSERT INTO personal_entries(id,profile_id,activity_id,activity_version,consent_version,consent_accepted_at,narrative)
         SELECT 'sintetico',id,'diario','1.0.0',consent_version,accepted_at,'Apenas sintético.' FROM personal_profile",
        [],
    ).unwrap();
    old.pragma_update(None, "user_version", 10).unwrap();
    drop(old);

    assert_eq!(Store::check(&directory, &key()).unwrap(), 10);
    let mut store = Store::open(&directory, &key()).unwrap();
    let notebook = serde_json::to_value(store.notebook().unwrap()).unwrap();
    assert_eq!(notebook["entries"][0]["narrative"], "Apenas sintético.");
    assert_eq!(
        notebook["entries"][0]["protocol_guide_version"],
        Value::Null
    );
    let exported = serde_json::to_value(store.export().unwrap()).unwrap();
    assert_eq!(exported["assessment"]["drafts"], json!([]));
    drop(store);
    assert_eq!(Store::check(&directory, &key()).unwrap(), 12);
}

#[tokio::test]
async fn renewal_keeps_old_grant_revoked_if_the_clock_goes_back() {
    let root = private_test_root();
    let directory = root.path().join("data");
    drop(Store::open(&directory, &key()).unwrap());
    let path = directory.join("hirs.sqlite3");
    let fixture = open_keyed_connection(&path, &key(), rusqlite::OpenFlags::default()).unwrap();
    fixture
        .execute_batch(
            "INSERT INTO personal_profile(id,alias,consent_version,accepted_at,revoked_at)
        VALUES (1,'Sintético','1.0.0','2199-01-01T12:00:00.000Z','2199-01-01T12:00:00.001Z');",
        )
        .unwrap();
    drop(fixture);

    let profile = json!({"alias":"Sintético","accepted":true,"consent_version":"1.0.0"});
    let router = app(Store::open(&directory, &key()).unwrap(), &root);
    let (status, error) = local(
        &router,
        Method::POST,
        "/api/personal/profile",
        profile.clone(),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert!(error["error"].as_str().unwrap().contains("relógio local"));
    let (_, notebook) = local(&router, Method::GET, "/api/personal", Value::Null).await;
    assert_eq!(notebook["profile"]["active"], false);
    assert_eq!(
        notebook["profile"]["accepted_at"],
        "2199-01-01T12:00:00.000Z"
    );
    assert_eq!(
        notebook["profile"]["revoked_at"],
        "2199-01-01T12:00:00.001Z"
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/planning",
            json!({"priority":"observacao","minutes":12,"effort":3})
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
    drop(router);

    let fixture = open_keyed_connection(&path, &key(), rusqlite::OpenFlags::default()).unwrap();
    fixture
        .execute_batch(
            "UPDATE personal_profile SET accepted_at='2000-01-01T12:00:00Z',
        revoked_at='2000-01-01T12:00:01Z' WHERE id=1;",
        )
        .unwrap();
    drop(fixture);
    let router = app(Store::open(&directory, &key()).unwrap(), &root);
    for _ in 0..2 {
        assert_eq!(
            local(
                &router,
                Method::POST,
                "/api/personal/profile",
                profile.clone()
            )
            .await
            .0,
            StatusCode::NO_CONTENT
        );
    }
    let (_, notebook) = local(&router, Method::GET, "/api/personal", Value::Null).await;
    assert_eq!(notebook["profile"]["active"], true);
    assert_ne!(notebook["profile"]["accepted_at"], "2000-01-01T12:00:00Z");
    assert!(notebook["profile"]["revoked_at"].is_null());
}

#[tokio::test]
async fn database_upgrade_preserves_legacy_sessions_without_reusing_consent() {
    use std::{fs::OpenOptions, os::unix::fs::OpenOptionsExt};

    let root = private_test_root();
    let directory = root.path().join("v11");
    create_private_directory(&directory).unwrap();
    let path = directory.join("hirs.sqlite3");
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(&path)
        .unwrap();
    let old = open_keyed_connection(&path, &key(), rusqlite::OpenFlags::default()).unwrap();
    for migration in &crate::storage::MIGRATIONS[..11] {
        old.execute_batch(migration).unwrap();
    }
    old.execute_batch("INSERT INTO personal_profile(id,alias,consent_version,accepted_at)
         VALUES (1,'Sintético','1.0.0','2026-01-01T12:00:00Z');
         INSERT INTO research_sessions(id,profile_id,kind,title,status)
         VALUES ('3dab7391-9f30-4a1a-a928-ff521189149b',1,'observacao','Sessão sintética anterior','planejada');")
        .unwrap();
    old.pragma_update(None, "user_version", 11).unwrap();
    drop(old);
    assert_eq!(Store::check(&directory, &key()).unwrap(), 11);

    let router = app(Store::open(&directory, &key()).unwrap(), &root);
    let profile = json!({"alias":"Sintético","accepted":true,"consent_version":"1.0.0"});
    let endpoint = "/api/personal/planning";
    let preferences = json!({"priority":"observacao","minutes":12,"effort":3});
    let (_, report) = local(&router, Method::POST, endpoint, preferences.clone()).await;
    assert_eq!(report["coverage"][1]["planned"], 0);
    assert_eq!(report["proposal"]["kind"], "observacao");
    let current = json!({"id":"e7d44701-bdb7-488d-b263-8c98c23e81bd","kind":"observacao",
        "title":"Sessão sintética posterior","planned_for":null});
    assert_eq!(
        local(&router, Method::POST, "/api/personal/sessions", current)
            .await
            .0,
        StatusCode::OK
    );
    let (_, report) = local(&router, Method::POST, endpoint, preferences.clone()).await;
    assert_eq!(report["coverage"][1]["planned"], 1);
    assert_ne!(report["proposal"]["kind"], "observacao");

    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::POST, endpoint, preferences.clone())
            .await
            .0,
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        local(&router, Method::POST, "/api/personal/profile", profile)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, report) = local(&router, Method::POST, endpoint, preferences.clone()).await;
    assert_eq!(report["coverage"][1]["planned"], 0);
    assert_eq!(report["proposal"]["kind"], "observacao");
    let (_, exported) = local(&router, Method::GET, "/api/export", Value::Null).await;
    let sessions = exported["personal_research"]["sessions"]
        .as_array()
        .unwrap();
    assert_eq!(sessions.len(), 2);
    assert!(
        sessions
            .iter()
            .all(|session| session["status"] == "planejada")
    );
    drop(router);

    let restored = root.path().join("restore");
    create_private_directory(&restored).unwrap();
    let backup = root.path().join("sintetico.sqlite3");
    Store::backup(&directory, &key(), &backup).unwrap();
    Store::restore(&restored, &key(), &backup).unwrap();
    assert_eq!(Store::check(&restored, &key()).unwrap(), 12);
    let restored = app(Store::open(&restored, &key()).unwrap(), &root);
    let (_, report) = local(&restored, Method::POST, endpoint, preferences).await;
    assert_eq!(report["coverage"][1]["planned"], 0);
    let (_, exported_copy) = local(&restored, Method::GET, "/api/export", Value::Null).await;
    assert_eq!(
        exported_copy["personal_research"]["sessions"],
        json!(sessions)
    );
}

#[tokio::test]
async fn original_experiment_requires_complete_typed_observations_and_erases_local_evidence() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    hmaa_profile(&router).await;
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["level"] = json!(3);
    settings["focus"] = json!("rdoc23-espacial");
    assert_eq!(
        hmaa_config(&router, 0, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    let post = |body: Value| async { local(&router, Method::POST, HMAA_ACTION, body).await.0 };
    assert_eq!(
        post(json!({"revision":1,"action":"iniciar",
        "scope":"rdoc23-espacial","activity":"retencao_espacial_original"}))
        .await,
        StatusCode::NO_CONTENT
    );
    let trial = json!({"target":[0,1,2],"choice":[0,2,1],"presentation_ms":1960,"input":"teclado"});
    let save = |revision, trials, accepted| {
        json!({
            "revision":revision,"action":"salvar_experimento","context":"estudo","accepted":accepted,
            "observation":{"device":"computador","duration_ms":8000,"interruptions":1,
            "block":{"kind":"memoria_espacial","trials":trials}}
        })
    };
    let finish =
        |revision| json!({"revision":revision,"action":"concluir_roteiro","accepted":true});
    assert_eq!(
        post(save(2, vec![trial.clone()], false)).await,
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        post(save(2, vec![trial.clone()], true)).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(post(finish(3)).await, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(
        post(save(3, vec![trial; 4], true)).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(post(finish(4)).await, StatusCode::NO_CONTENT);

    let route = "/api/personal/evidence/hirs23-memoria-ordem";
    let (_, dossier) = local(&router, Method::GET, route, Value::Null).await;
    assert_eq!(dossier["links"][0]["direction"], "inconclusiva");
    assert_eq!(
        dossier["atlas_evidence"]["observations"][0]["result_kind"],
        "experimento_original"
    );
    assert_eq!(dossier["atlas_evidence"]["inconclusive"], 1);
    assert!(!dossier.to_string().contains("presentation_ms"));
    let (_, exported) = local(&router, Method::GET, "/api/export", Value::Null).await;
    let entry = &exported["personal_research"]["entries"][0];
    assert_eq!(entry["experiment"]["summary"]["exact"], 4);
    assert_eq!(entry["experiment"]["summary"]["misplaced"], 8);
    assert_eq!(entry["experiment"]["draft"]["interruptions"], 1);
    assert_eq!(exported["assessment"]["drafts"], json!([]));
    let entry_route = format!("/api/personal/entries/{}", entry["id"].as_str().unwrap());

    settings["level"] = json!(4);
    assert_eq!(
        hmaa_config(&router, 5, settings.clone()).await,
        StatusCode::NO_CONTENT
    );
    let (_, snapshot) = local(
        &router,
        Method::GET,
        "/api/personal/hmaa?scope=rdoc23-espacial",
        Value::Null,
    )
    .await;
    assert_eq!(
        snapshot["report"]["reused"][0]["activity"]["id"],
        "retencao_espacial_original"
    );
    assert_eq!(
        snapshot["report"]["provenance"][0]["result_kind"],
        "experimento_original"
    );
    let note = "5bd25ef5-8980-4459-b720-8efdd11e2554";
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({"id":note,"activity_id":"trajetoria","activity_version":"1.0.0",
                   "context":"estudo","narrative":entry["experiment"].to_string()}),
        )
        .await
        .0,
        StatusCode::OK
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({"node_id":dossier["node"]["id"],"node_version":dossier["node"]["version"],
                   "source_id":note,"method":"caderno","direction":"inconclusiva","accepted":true}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    {
        let path = root.path().join("data/hirs.sqlite3");
        let db = open_keyed_connection(&path, &key(), rusqlite::OpenFlags::default()).unwrap();
        assert_eq!(
            db.execute(
                "UPDATE personal_entries SET activity_id='experimento_historico',
                 activity_version='0.9.0', protocol_guide_version='0.8.0' WHERE id=?",
                [entry["id"].as_str().unwrap()],
            )
            .unwrap(),
            1
        );
    }
    let (_, historical) = local(&router, Method::GET, route, Value::Null).await;
    assert_eq!(
        historical["atlas_evidence"]["source_groups"],
        json!([{"method":"caderno","records":2,
                "result_kinds":{"experimento_original":1,"observacao_descritiva":1}}])
    );
    let historical_records = &historical["atlas_evidence"]["observations"];
    let experiment = historical_records
        .as_array()
        .unwrap()
        .iter()
        .find(|observation| observation["result_kind"] == "experimento_original")
        .unwrap();
    assert_eq!(experiment["activity_version"], "0.9.0");
    assert!(experiment.get("recorded_protocol").is_none());
    assert!(!historical.to_string().contains("presentation_ms"));
    let (_, historical_export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    let entries = historical_export["personal_research"]["entries"]
        .as_array()
        .unwrap();
    let archived = entries.iter().find(|row| row["id"] == entry["id"]).unwrap();
    assert!(archived["activity_label"].is_null());
    assert_eq!(archived["experiment"], entry["experiment"]);
    assert!(
        entries
            .iter()
            .find(|row| row["id"] == note)
            .unwrap()
            .get("experiment")
            .is_none()
    );
    assert_eq!(
        local(
            &router,
            Method::DELETE,
            &format!("/api/personal/entries/{note}"),
            Value::Null
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::DELETE, &entry_route, Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, dossier) = local(&router, Method::GET, route, Value::Null).await;
    assert_eq!(dossier["links"], json!([]));
    settings["temporality"] = json!({"mode":"multimetodo"});
    assert_eq!(
        hmaa_config(&router, 6, settings).await,
        StatusCode::NO_CONTENT
    );
    let (_, snapshot) = local(
        &router,
        Method::GET,
        "/api/personal/hmaa?scope=rdoc23-espacial",
        Value::Null,
    )
    .await;
    assert!(
        !snapshot["candidates"]
            .to_string()
            .contains("retencao_espacial_original")
    );
}

#[tokio::test]
async fn numerical_pattern_requires_edition_key_and_preserves_omissions() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    hmaa_profile(&router).await;
    let scope = "chc21-gf";
    let node = "chs-inducao-acertos";
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["level"] = json!(3);
    settings["focus"] = json!(scope);
    assert_eq!(
        hmaa_config(&router, 0, settings).await,
        StatusCode::NO_CONTENT
    );
    let post = |body: Value| async { local(&router, Method::POST, HMAA_ACTION, body).await.0 };
    assert_eq!(
        post(json!({"revision":1,"action":"iniciar","scope":scope,
        "activity":"conferir_continuacao_numerica"}))
        .await,
        StatusCode::NO_CONTENT
    );
    let trials: Vec<_> = [true, false, true, false, true, false, true, false]
        .into_iter()
        .enumerate()
        .map(|(i, expected)| {
            let response = (i != 3).then_some(expected);
            json!({"signal_present":expected,"response":response,"onset_ms":550,
                "response_ms":response.map(|_|4000),"frame_ms":17,
                "input":response.map(|_|"teclado"),"confidence":response.map(|_|2)})
        })
        .collect();
    let mut draft = json!({"revision":2,"action":"salvar_experimento","context":"estudo","accepted":true,
        "observation":{"device":"computador","duration_ms":35000,"interruptions":0,
        "block":{"kind":"padrao_numerico","trials":trials}}});
    draft["observation"]["block"]["trials"][0]["signal_present"] = json!(false);
    assert_eq!(post(draft.clone()).await, StatusCode::UNPROCESSABLE_ENTITY);
    draft["observation"]["block"]["trials"][0]["signal_present"] = json!(true);
    assert_eq!(post(draft).await, StatusCode::NO_CONTENT);
    assert_eq!(
        post(json!({"revision":3,"action":"concluir_roteiro","accepted":true})).await,
        StatusCode::NO_CONTENT
    );
    let (_, exported) = local(&router, Method::GET, "/api/export", Value::Null).await;
    let result = &exported["personal_research"]["entries"][0]["experiment"]["summary"];
    assert_eq!(result["exact"], 7);
    assert_eq!(result["conditions"][0]["counts"]["omissions"], 1);
    let (_, dossier) = local(
        &router,
        Method::GET,
        &format!("/api/personal/evidence/{node}"),
        Value::Null,
    )
    .await;
    assert_eq!(
        dossier["atlas_evidence"]["observations"][0]["result_kind"],
        "experimento_original"
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn guided_library_runs_every_protocol_at_its_minimum_level() {
    use std::collections::BTreeSet;

    use crate::research::hmaa::ACTIVITIES;

    let guided: Vec<_> = ACTIVITIES
        .iter()
        .filter_map(|activity| {
            let protocol = activity.protocol.as_ref()?;
            (!protocol.execution.steps.is_empty()).then_some((activity, protocol))
        })
        .collect();
    let catalogue: Value =
        serde_json::from_str(include_str!("../../../catalog/hmaa-protocols.json")).unwrap();
    let expected: BTreeSet<_> = catalogue["activities"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|item| item["protocol"]["execution"]["mode"] == "orientado")
        .map(|item| item["id"].as_str().unwrap())
        .collect();
    assert!(!expected.is_empty());
    assert_eq!(guided.len(), expected.len());
    assert_eq!(
        guided
            .iter()
            .map(|(activity, _)| activity.id)
            .collect::<BTreeSet<_>>(),
        expected
    );
    // Read the common defaults once without rebuilding the full Atlas coverage
    // report before each protocol. The cases still use separate encrypted stores.
    let defaults = {
        let root = private_test_root();
        let router = app(
            Store::open(&root.path().join("data"), &key()).unwrap(),
            &root,
        );
        hmaa_profile(&router).await;
        hmaa_get(&router).await["settings"].clone()
    };
    let mut groups = tokio::task::JoinSet::new();
    for group in guided.chunks(guided.len().div_ceil(2)) {
        let group = group.to_vec();
        let defaults = defaults.clone();
        groups.spawn(async move {
            for (activity, protocol) in group {
                let root = private_test_root();
                let router = app(
                    Store::open(&root.path().join("data"), &key()).unwrap(),
                    &root,
                );
                let scope = activity.scope.unwrap();
                let status = |request| async { local(&router, Method::POST, HMAA_ACTION, request).await.0 };
                hmaa_profile(&router).await;
                let mut settings = defaults.clone();
                settings["level"] = json!(activity.level);
                settings["focus"] = json!(scope);
                settings["minutes"] = json!(95);
                settings["effort"] = json!(10);
                assert_eq!(
                    hmaa_config(&router, 0, settings).await,
                    StatusCode::NO_CONTENT,
                    "{}",
                    activity.id
                );
                assert_eq!(
                    status(json!({"action":"iniciar","revision":1,"scope":scope,"activity":activity.id}))
                        .await,
                    StatusCode::NO_CONTENT,
                    "{}",
                    activity.id
                );
                let answers: serde_json::Map<String, Value> = protocol
                    .execution
                    .steps
                    .iter()
                    .map(|step| {
                        (
                            step.id.to_owned(),
                            json!("Observação sintética de verificação."),
                        )
                    })
                    .collect();
                assert_eq!(status(json!({"action":"salvar_roteiro","revision":2,"accepted":true,"context":"cotidiano","answers":answers})).await,
                    StatusCode::NO_CONTENT, "{}", activity.id);
                assert_eq!(
                    status(json!({"action":"pausar","revision":3})).await,
                    StatusCode::NO_CONTENT
                );
                assert_eq!(
                    hmaa_get(&router).await["running"]["draft"]["answers"],
                    json!(answers)
                );
                assert_eq!(
                    status(json!({"action":"retomar","revision":4})).await,
                    StatusCode::NO_CONTENT
                );
                assert_eq!(status(json!({"action":"concluir_roteiro","revision":5,"accepted":true,"actual_minutes":activity.minutes})).await,
                    StatusCode::NO_CONTENT, "{}", activity.id);
                let route = format!("/api/personal/evidence/{}", protocol.atlas_node);
                let (_, dossier) = local(&router, Method::GET, &route, Value::Null).await;
                assert_eq!(dossier["links"][0]["observation"]["evidence"], activity.id);
                let result_kind = if activity.eligibility == "experimento_original_descritivo" {
                    "experimento_original"
                } else {
                    "observacao_descritiva"
                };
                let record = &dossier["atlas_evidence"]["observations"][0];
                assert_eq!(record["activity_version"], activity.edition, "{}", activity.id);
                assert_eq!(record["protocol_guide_version"], protocol.execution.version, "{}", activity.id);
                assert_eq!(record["context"], "cotidiano", "{}", activity.id);
                assert_eq!(
                    record["result_kind"], result_kind,
                    "{}",
                    activity.id
                );
                assert!(
                    !dossier
                        .to_string()
                        .contains("Observação sintética de verificação.")
                );
            }
        });
    }
    while let Some(result) = groups.join_next().await {
        result.expect("cada grupo deve verificar os seus roteiros em bancos isolados");
    }
}

#[tokio::test]
async fn new_cognitive_tasks_preserve_consent_supporting_records_and_exports() {
    fn contains_report_path(value: &Value, path: &[&str]) -> bool {
        let Some((key, rest)) = path.split_first() else {
            return true;
        };
        if let Some(array) = key.strip_suffix("[]") {
            return value
                .get(array)
                .and_then(Value::as_array)
                .is_some_and(|rows| {
                    !rows.is_empty() && rows.iter().all(|row| contains_report_path(row, rest))
                });
        }
        value
            .get(*key)
            .is_some_and(|field| contains_report_path(field, rest))
    }

    fn paired_trial_key(kind: &str, stimulus: &Value) -> Vec<u64> {
        if kind == "comparar_medidas_de_regua" {
            return ["ruler", "space"]
                .map(|name| {
                    let measure = &stimulus["length_fit"][name];
                    let factor = match measure["unit"].as_str().unwrap() {
                        "cm" => 1,
                        "m" => 100,
                        unit => panic!("unidade sem conversão na fixture pareada: {unit}"),
                    };
                    factor * measure["value"].as_u64().unwrap()
                })
                .to_vec();
        }
        let search = &stimulus["document_search"];
        std::iter::once(&search["target"])
            .chain(search["first"].as_array().unwrap())
            .chain(search["second"].as_array().unwrap())
            .map(|field| field.as_u64().unwrap())
            .collect()
    }

    fn assert_exported_pairs(
        activity: &crate::research::hmaa::Activity,
        fixture: &Value,
        submitted: &Value,
        entry: &Value,
    ) {
        let stimuli = fixture["trials"].as_array().unwrap();
        let block = &entry["experiment"]["draft"]["block"];
        let exported = block["trials"].as_array().unwrap();
        let submitted = submitted.as_array().unwrap();
        assert_eq!(entry["activity_id"], activity.id);
        assert_eq!(entry["activity_version"], activity.edition);
        assert_eq!(
            entry["protocol_guide_version"],
            activity.protocol.as_ref().unwrap().execution.version
        );
        assert_eq!(block["kind"], activity.id);
        assert_eq!(
            (stimuli.len(), submitted.len(), exported.len()),
            (12, 12, 12)
        );

        let mut pairs = std::collections::BTreeMap::<Vec<u64>, [Option<usize>; 2]>::new();
        for (index, ((stimulus, expected), actual)) in
            stimuli.iter().zip(submitted).zip(exported).enumerate()
        {
            let positions = pairs
                .entry(paired_trial_key(activity.id, stimulus))
                .or_default();
            let condition = usize::try_from(stimulus["condition"].as_u64().unwrap()).unwrap();
            assert!(
                positions[condition].replace(index).is_none(),
                "membro repetido na condição"
            );
            assert_eq!(actual["signal_present"], stimulus["expected"]);
            for key in [
                "response",
                "confidence",
                "onset_ms",
                "response_ms",
                "frame_ms",
                "input",
            ] {
                assert_eq!(
                    actual.get(key),
                    expected.get(key),
                    "ordem ou campo {key} alterado no membro {index}"
                );
            }
        }

        assert_eq!(pairs.len(), 6);
        let mut incomplete_pairs = 0;
        for positions in pairs.values() {
            let [first, second] =
                positions.map(|index| index.expect("condição ausente na fixture"));
            if exported[first]["response"].is_null() {
                assert_eq!(first, 0);
                assert!(exported[first]["confidence"].is_null());
                assert!(exported[first]["response_ms"].is_null());
                assert!(exported[second]["response"].is_boolean());
                assert!(exported[second]["response_ms"].is_u64());
                incomplete_pairs += 1;
            } else {
                assert!(exported[second]["response"].is_boolean());
                assert_ne!(
                    exported[first]["response_ms"],
                    exported[second]["response_ms"]
                );
            }
        }
        assert_eq!(incomplete_pairs, 1);
        assert!(exported[1]["response"].is_boolean() && exported[1]["confidence"].is_null());
    }

    let fixtures: Value =
        serde_json::from_str(include_str!("../../../catalog/hmaa-binary-stimuli.json")).unwrap();
    for (scope, kind) in [
        ("miyake-funcoes", "conflito_simbolico"),
        ("miyake-funcoes", "troca_regra"),
        ("aprendizagem-retorno-sequencial", "previsao_com_retorno"),
        ("fleming-calibracao", "confianca_logica"),
        ("wason-condicional", "contraexemplo_condicional"),
        ("rdoc-processos-sociais", "direcao_olhar_esquematico"),
        (
            "schraw-moshman-formas-teoria",
            "classificacao_dado_e_explicacao",
        ),
        ("chc21-gv", "reconhecimento_arranjos"),
        ("chc21-gs", "comparar_padroes_pareados"),
        ("chc21-gwm", "detectar_alvo_com_distrator"),
        ("rdoc21-atencao", "detectar_alvo_em_duas_series"),
        (
            "rdoc20-memoria-declarativa",
            "reconhecer_arranjo_apos_exposicoes",
        ),
        (
            "rdoc-percepcao-modalidades",
            "localizar_alvo_em_duas_linhas",
        ),
        ("rdoc-percepcao-modalidades", "classificar_contorno_sonoro"),
        (
            "rdoc-percepcao-modalidades",
            "comparar_direcao_com_final_pareado",
        ),
        (
            "rdoc-percepcao-modalidades",
            "comparar_se_a_altura_sonora_mudou",
        ),
        ("rdoc-valencia-positiva", "prever_simbolos_em_tres_trechos"),
        ("rdoc20-memoria-trabalho", "conferir_ordem_de_formas"),
        ("piaac-c2-numeracia", "comparar_medidas_de_regua"),
        ("piaac-c2-metacognicao", "julgar_rota_apos_aviso"),
        ("piaac-c2-numeracia", "comparar_frequencia_por_condicao"),
        ("piaac-c2-leitura", "detectar_conflito_entre_avisos"),
        (
            "rdoc20-memoria-trabalho",
            "identificar_ultimo_simbolo_de_um_grupo",
        ),
        ("piaac-c2-leitura", "escolher_documento_que_contem_um_dado"),
        (
            "grondin2010-percepcao-temporal",
            "comparar_duracao_de_formas",
        ),
        ("piaac-c2-problema", "verificar_meta_com_acoes_limitadas"),
        ("atencao-redes", "pista_espacial"),
        ("atencao-redes", "aviso_temporal"),
        ("chc21-gv", "integracao_regioes_visuais"),
        ("baddeley-sistemas", "pares_figura_palavra"),
        ("chc21-gc", "concordancia_gramatical"),
        ("johnson-monitoramento-fonte", "atribuicao_fonte_externa"),
        ("chc21-gv", "contorno_embutido"),
        ("chc21-gv", "transformacao_visual"),
        ("chc21-gv", "rastreamento_espacial"),
        ("chc21-gf", "proporcoes_cartoes"),
        ("rdoc21-processos-outros", "acesso_informacao_personagem"),
        (
            "einstein-prospectiva-evento",
            "classificacao_com_acao_adiada",
        ),
        ("chc21-gv", "comparacao_segmentos_em_contexto"),
    ] {
        let activity_id = if kind == "troca_regra" {
            "responder_com_regra_variavel"
        } else {
            kind
        };
        let root = private_test_root();
        let router = app(
            Store::open(&root.path().join("data"), &key()).unwrap(),
            &root,
        );
        hmaa_profile(&router).await;
        let mut settings = hmaa_get(&router).await["settings"].clone();
        settings["level"] = json!(4);
        settings["minutes"] = json!(60);
        settings["focus"] = json!(scope);
        assert_eq!(
            hmaa_config(&router, 0, settings).await,
            StatusCode::NO_CONTENT
        );
        let post = |body| async { local(&router, Method::POST, HMAA_ACTION, body).await.0 };
        assert_eq!(
            post(json!({"revision":1,"action":"iniciar","scope":scope,"activity":activity_id}))
                .await,
            StatusCode::NO_CONTENT,
            "iniciar {kind} em {scope}"
        );
        let deferred = kind == "classificacao_com_acao_adiada";
        let length_comparison = kind == "comparacao_segmentos_em_contexto";
        let shape_order = kind == "conferir_ordem_de_formas";
        let paired_export = matches!(
            kind,
            "comparar_medidas_de_regua" | "escolher_documento_que_contem_um_dado"
        );
        let trials: Vec<_> = fixtures[kind]["trials"]
            .as_array()
            .unwrap()
            .iter()
            .enumerate()
            .map(|(index, stimulus)| {
                let expected = stimulus["expected"].as_bool().unwrap();
                let information = kind == "acesso_informacao_personagem";
                let answered = index > 0 && !(information && index == 1)
                    && !(length_comparison && index < 3);
                let recognition = kind == "reconhecimento_arranjos";
                let slots = stimulus["planned_slots_ms"].as_array();
                let preview = fixtures[kind]["preview_step_ms"].as_u64().map(|step| {
                    let frames = stimulus["preview"].as_array().or_else(|| stimulus["audio_frequencies"].as_array())
                        .unwrap().len();
                    step * frames as u64
                }).or_else(|| slots.map(|times| times.iter().map(|value| value.as_u64().unwrap()).sum()));
                let onset = preview.unwrap_or_default() + 600
                    + fixtures[kind]["post_preview_ms"].as_u64().unwrap_or_default();
                let intentional_error = (recognition && [1, 3].contains(&index))
                    || (matches!(kind, "pares_figura_palavra" | "atribuicao_fonte_externa" | "contorno_embutido" | "transformacao_visual" | "rastreamento_espacial" | "contraexemplo_condicional") && index == 1)
                    || (kind == "proporcoes_cartoes" && [1, 5].contains(&index));
                let mut response = expected ^ intentional_error;
                let mut trial = json!({"signal_present":expected,"response":answered.then_some(response),
                    "onset_ms":onset,"response_ms":answered.then_some(onset+400),"frame_ms":16,
                    "input":answered.then_some("toque"),"confidence":(index>1).then_some(2)});
                if paired_export && answered {
                    // Use distinguishable marks even when both paired responses have the same key.
                    trial["response_ms"] = json!(onset + 400 + 17 * index as u64);
                    trial["confidence"] = json!((index > 1).then_some(index % 3 + 1));
                }
                if deferred {
                    let classified = ![0, 4, 5].contains(&index);
                    let end = match index {
                        4 => "pulada",
                        5 => "interrompida",
                        _ => "completa",
                    };
                    trial["response"] = json!(classified.then_some(expected ^ (index == 2)));
                    trial["response_ms"] = json!(classified.then_some(onset + 400));
                    trial["input"] = json!(classified.then_some("toque"));
                    trial["confidence"] = Value::Null;
                    trial["prospective_window"] = json!({
                        "end": end, "ended_ms": onset + if index == 4 || index == 5 { 600 } else { 5000 },
                        "action": match index {
                            0 | 5 => Some(json!({"at_ms":onset+500,"input":"toque"})),
                            2 => Some(json!({"at_ms":onset+200,"input":"teclado"})),
                            _ => None,
                        }
                    });
                }
                if let Some(preview) = preview {
                    trial["preview_ms"] = json!(preview);
                }
                if let Some(slots) = slots {
                    trial["preview_slots_ms"] = json!(slots);
                }
                if answered && !stimulus["object_key"].is_null() {
                    trial["object_choice"] = stimulus["object_key"].clone();
                }
                if length_comparison {
                    trial["confidence"] = Value::Null;
                    match index {
                        1 => trial["length_disposition"] = json!("indeterminacao"),
                        2 => trial["length_disposition"] = json!("recusa"),
                        3 => {
                            let key = stimulus["object_key"].as_u64().unwrap();
                            trial["object_choice"] = json!((key + 1) % 3);
                            trial["response"] = json!(false);
                        }
                        _ => {}
                    }
                }
                if information && index == 1 {
                    trial["information_detail"] = json!({"kind":"abstention"});
                }
                if information && index == 2 {
                    trial["information_detail"] = json!({"kind":"reason","basis":"outro"});
                }
                if information && index == 3 {
                    let key = stimulus["object_key"].as_u64().unwrap();
                    let options = stimulus["information_case"]["options"].as_array().unwrap();
                    let undecided = options.iter().position(|option| option == "informacao_insuficiente").unwrap() as u64;
                    trial["object_choice"] = json!(undecided);
                    response = undecided == key;
                    trial["response"] = json!(response);
                }
                if kind == "proporcoes_cartoes" {
                    let work = match index {
                        1 => {
                            let case = &stimulus["proportion"];
                            let reference = &case["reference"];
                            let selected = &case["options"][usize::from(!response)];
                            let left = selected["marked"].as_u64().unwrap() * reference["total"].as_u64().unwrap();
                            let right = reference["marked"].as_u64().unwrap() * selected["total"].as_u64().unwrap();
                            Some(json!({"method":"produtos","pair":[left,right]}))
                        }
                        2 => Some(json!({"method":"somente_marcados"})),
                        3 => Some(json!({"method":"produtos","pair":[0,0]})),
                        4 => Some(json!({"method":"produtos"})),
                        6 => Some(json!({"method":"somente_totais"})),
                        _ => None,
                    };
                    if let Some(work) = work {
                        trial["proportion_procedure"] = work;
                    }
                }
                trial
            })
            .collect();
        let mut save = json!({"revision":2,"action":"salvar_experimento","context":"estudo",
            "accepted":false,"observation":{"device":"celular","duration_ms":if shape_order { 120000 } else if deferred { 80000 } else { 30000 },
            "interruptions":0,"block":{"kind":kind,"trials":trials}}});
        if deferred {
            save["observation"]["interruptions"] = json!(2);
            save["observation"]["interruption_events"] = json!([
                {"reason":"manual","elapsed_ms":100},
                {"reason":"pagina_oculta","elapsed_ms":28750}
            ]);
        }
        if shape_order {
            save["observation"]["interruptions"] = json!(12);
            save["observation"]["interruption_events"] = json!(
                (100000..100012)
                    .map(|elapsed_ms| json!({"reason":"pagina_oculta","elapsed_ms":elapsed_ms}))
                    .collect::<Vec<_>>()
            );
        }
        assert_eq!(post(save.clone()).await, StatusCode::FORBIDDEN);
        save["accepted"] = json!(true);
        if matches!(
            kind,
            "contorno_embutido"
                | "transformacao_visual"
                | "rastreamento_espacial"
                | "proporcoes_cartoes"
                | "contraexemplo_condicional"
                | "direcao_olhar_esquematico"
                | "classificacao_dado_e_explicacao"
                | "comparar_padroes_pareados"
                | "detectar_alvo_com_distrator"
                | "detectar_alvo_em_duas_series"
                | "reconhecer_arranjo_apos_exposicoes"
                | "localizar_alvo_em_duas_linhas"
                | "classificar_contorno_sonoro"
                | "comparar_direcao_com_final_pareado"
                | "comparar_se_a_altura_sonora_mudou"
                | "prever_simbolos_em_tres_trechos"
                | "conferir_ordem_de_formas"
                | "comparar_medidas_de_regua"
                | "julgar_rota_apos_aviso"
                | "comparar_frequencia_por_condicao"
                | "detectar_conflito_entre_avisos"
                | "identificar_ultimo_simbolo_de_um_grupo"
                | "escolher_documento_que_contem_um_dado"
                | "comparar_duracao_de_formas"
                | "verificar_meta_com_acoes_limitadas"
        ) {
            let mut forged = save.clone();
            let trial = &mut forged["observation"]["block"]["trials"][0];
            trial["signal_present"] = json!(!trial["signal_present"].as_bool().unwrap());
            assert_eq!(post(forged).await, StatusCode::UNPROCESSABLE_ENTITY);
        }
        if kind == "comparar_duracao_de_formas" {
            let mut phase_missing = save.clone();
            phase_missing["observation"]["block"]["trials"][0]["preview_slots_ms"] = Value::Null;
            assert_eq!(post(phase_missing).await, StatusCode::UNPROCESSABLE_ENTITY);
            let mut late_frame = save.clone();
            late_frame["observation"]["block"]["trials"][0]["preview_slots_ms"] = json!([970, 350]);
            assert_eq!(post(late_frame).await, StatusCode::UNPROCESSABLE_ENTITY);
        }
        if kind == "proporcoes_cartoes" {
            let mut omitted = save.clone();
            omitted["observation"]["block"]["trials"][0]["proportion_procedure"] =
                json!({"method":"somente_totais"});
            assert_eq!(post(omitted).await, StatusCode::UNPROCESSABLE_ENTITY);
            let mut out_of_bounds = save.clone();
            out_of_bounds["observation"]["block"]["trials"][1]["proportion_procedure"] =
                json!({"method":"produtos","pair":[7057,0]});
            assert_eq!(post(out_of_bounds).await, StatusCode::UNPROCESSABLE_ENTITY);
        }
        if kind == "rastreamento_espacial" {
            let mut misplaced_work = save.clone();
            misplaced_work["observation"]["block"]["trials"][1]["proportion_procedure"] =
                json!({"method":"indeterminado"});
            assert_eq!(post(misplaced_work).await, StatusCode::UNPROCESSABLE_ENTITY);
        }
        if kind == "acesso_informacao_personagem" {
            let mut bad_index = save.clone();
            bad_index["observation"]["block"]["trials"][2]["object_choice"] = json!(3);
            assert_eq!(post(bad_index).await, StatusCode::UNPROCESSABLE_ENTITY);
            let mut forged_key = save.clone();
            forged_key["observation"]["block"]["trials"][2]["response"] = json!(false);
            assert_eq!(post(forged_key).await, StatusCode::UNPROCESSABLE_ENTITY);
            let mut unrecorded_choice = save.clone();
            unrecorded_choice["observation"]["block"]["trials"][0]["information_detail"] =
                json!({"kind":"reason","basis":"aviso_atualizado"});
            assert_eq!(
                post(unrecorded_choice).await,
                StatusCode::UNPROCESSABLE_ENTITY
            );
        }
        if length_comparison {
            let mut absent_and_answered = save.clone();
            absent_and_answered["observation"]["block"]["trials"][3]["length_disposition"] =
                json!("recusa");
            assert_eq!(
                post(absent_and_answered).await,
                StatusCode::UNPROCESSABLE_ENTITY
            );
            let mut wrong_key = save.clone();
            wrong_key["observation"]["block"]["trials"][3]["response"] = json!(true);
            assert_eq!(post(wrong_key).await, StatusCode::UNPROCESSABLE_ENTITY);
            let mut outside_options = save.clone();
            outside_options["observation"]["block"]["trials"][3]["object_choice"] = json!(3);
            assert_eq!(
                post(outside_options).await,
                StatusCode::UNPROCESSABLE_ENTITY
            );
        }
        if deferred {
            let mut after_skip = save.clone();
            after_skip["observation"]["block"]["trials"][4]["prospective_window"]["action"] =
                json!({"at_ms":2000,"input":"mouse"});
            assert_eq!(post(after_skip).await, StatusCode::UNPROCESSABLE_ENTITY);
            let mut fabricated_condition = save.clone();
            fabricated_condition["observation"]["block"]["trials"][2]["signal_present"] =
                json!(false);
            assert_eq!(
                post(fabricated_condition).await,
                StatusCode::UNPROCESSABLE_ENTITY
            );
            let mut early_finish = save.clone();
            early_finish["observation"]["block"]["trials"][0]["prospective_window"]["ended_ms"] =
                json!(3000);
            assert_eq!(post(early_finish).await, StatusCode::UNPROCESSABLE_ENTITY);
            let mut unreported_interruption = save.clone();
            unreported_interruption["observation"]["interruptions"] = json!(0);
            unreported_interruption["observation"]["interruption_events"] = json!([]);
            assert_eq!(
                post(unreported_interruption).await,
                StatusCode::UNPROCESSABLE_ENTITY
            );
        } else if kind == "acesso_informacao_personagem" {
            let mut misplaced = save.clone();
            misplaced["observation"]["block"]["trials"][0]["prospective_window"] =
                json!({"end":"pulada","ended_ms":2100,"action":null});
            assert_eq!(post(misplaced).await, StatusCode::UNPROCESSABLE_ENTITY);
            let mut misplaced_length = save.clone();
            misplaced_length["observation"]["block"]["trials"][0]["length_disposition"] =
                json!("indeterminacao");
            assert_eq!(
                post(misplaced_length).await,
                StatusCode::UNPROCESSABLE_ENTITY
            );
        }
        let paired_submission =
            paired_export.then(|| save["observation"]["block"]["trials"].clone());
        assert_eq!(post(save).await, StatusCode::NO_CONTENT);
        assert_eq!(
            post(json!({"revision":3,"action":"pausar"})).await,
            StatusCode::NO_CONTENT
        );
        assert_eq!(
            post(json!({"revision":4,"action":"retomar"})).await,
            StatusCode::NO_CONTENT
        );
        assert_eq!(
            post(json!({"revision":5,"action":"concluir_roteiro","accepted":true})).await,
            StatusCode::NO_CONTENT
        );
        let indicator = fixtures[kind]["indicator"].as_str().unwrap();
        let route = format!("/api/personal/evidence/{indicator}");
        let (_, dossier) = local(&router, Method::GET, &route, Value::Null).await;
        assert_eq!(
            dossier["atlas_evidence"]["source_groups"],
            json!([{"method":"caderno","records":1,"result_kinds":{"experimento_original":1}}])
        );
        assert_eq!(dossier["atlas_evidence"]["inconclusive"], 1);
        let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
        let entry = &export["personal_research"]["entries"][0];
        let activity = crate::research::hmaa::activity(activity_id).unwrap();
        let protocol = activity.protocol.as_ref().unwrap();
        if let Some(submitted) = &paired_submission {
            assert_exported_pairs(activity, &fixtures[kind], submitted, entry);
        }
        for output in protocol.current_outputs() {
            assert!(
                contains_report_path(
                    &entry["experiment"],
                    &output.field.split('.').collect::<Vec<_>>()
                ),
                "{kind} deve exportar o campo catalogado {}",
                output.field
            );
        }
        if let Some(output) = protocol
            .current_outputs()
            .find(|output| output.indicator.starts_with("hirs197-"))
        {
            let field_route = format!("/api/personal/evidence/{}", output.indicator);
            let (status, output_dossier) =
                local(&router, Method::GET, &field_route, Value::Null).await;
            assert_eq!(status, StatusCode::OK);
            assert_eq!(output_dossier["study"]["protocols"][0]["id"], activity_id);
            assert_eq!(
                output_dossier["study"]["protocols"][0]["matched_outputs"][0]["field"],
                output.field
            );
            assert_eq!(output_dossier["atlas_evidence"]["observations"], json!([]));
        }
        let summary = &entry["experiment"]["summary"];
        assert_eq!(summary["omissions"], 1);
        if kind == "prever_simbolos_em_tres_trechos" {
            assert_eq!(summary["trials"], 24);
            assert_eq!(summary["exact"], 23);
            assert_eq!(summary["conditions"][0]["counts"]["omissions"], 1);
            assert_eq!(summary["conditions"][1]["counts"]["trials"], 8);
            assert_eq!(summary["conditions"][2]["counts"]["trials"], 8);
        }
        if shape_order {
            assert_eq!(summary["trials"], 12);
            assert_eq!(summary["exact"], 11);
            let conditions = summary["conditions"].as_array().unwrap();
            assert_eq!(conditions.len(), 6);
            assert_eq!(conditions[0]["counts"]["omissions"], 1);
            assert!(
                conditions
                    .iter()
                    .all(|group| group["counts"]["trials"] == 2)
            );
            assert_eq!(
                entry["experiment"]["draft"]["block"]["trials"][0]["preview_ms"],
                1500
            );
        }
        if matches!(
            kind,
            "comparar_medidas_de_regua"
                | "julgar_rota_apos_aviso"
                | "comparar_frequencia_por_condicao"
                | "detectar_conflito_entre_avisos"
                | "identificar_ultimo_simbolo_de_um_grupo"
                | "escolher_documento_que_contem_um_dado"
                | "comparar_duracao_de_formas"
                | "verificar_meta_com_acoes_limitadas"
        ) {
            assert_eq!(summary["trials"], 12);
            assert_eq!(summary["exact"], 11);
            assert_eq!(summary["conditions"][0]["counts"]["omissions"], 1);
            assert_eq!(summary["conditions"][0]["counts"]["trials"], 6);
            assert_eq!(summary["conditions"][1]["counts"]["trials"], 6);
        }
        if kind == "reconhecer_arranjo_apos_exposicoes" {
            assert_eq!(summary["trials"], 8);
            assert_eq!(summary["exact"], 7);
            assert_eq!(summary["conditions"][0]["counts"]["omissions"], 1);
            assert_eq!(summary["conditions"][0]["recognition"]["misses"], 0);
            assert_eq!(summary["conditions"][1]["recognition"]["hits"], 2);
        }
        if kind == "localizar_alvo_em_duas_linhas" {
            assert_eq!(summary["trials"], 8);
            assert_eq!(summary["exact"], 7);
            assert_eq!(summary["conditions"][0]["counts"]["omissions"], 1);
            assert_eq!(summary["conditions"][1]["counts"]["correct"], 4);
        }
        if length_comparison {
            assert_eq!(summary["trials"], 12);
            assert_eq!(summary["exact"], 8);
            let conditions = summary["conditions"].as_array().unwrap();
            let count = |key: &str| {
                conditions
                    .iter()
                    .map(|row| row["length_dispositions"][key].as_u64().unwrap())
                    .sum::<u64>()
            };
            assert_eq!(count("indeterminate"), 1);
            assert_eq!(count("refused"), 1);
            let trials = &entry["experiment"]["draft"]["block"]["trials"];
            assert!(trials[0]["length_disposition"].is_null());
            assert!(trials[1]["response_ms"].is_null());
            assert_eq!(trials[2]["length_disposition"], "recusa");
        }
        if deferred {
            assert_eq!(summary["trials"], 12);
            assert_eq!(summary["conditions"][0]["counts"]["errors"], 1);
            assert_eq!(
                summary["conditions"][0]["prospective"]["complete_marked"],
                1
            );
            assert_eq!(
                summary["conditions"][0]["prospective"]["complete_unmarked"],
                2
            );
            assert_eq!(summary["conditions"][0]["prospective"]["skipped"], 1);
            assert_eq!(summary["conditions"][1]["prospective"]["partial_marked"], 1);
            assert_eq!(summary["conditions"][1]["prospective"]["interrupted"], 1);
            assert_eq!(
                summary["conditions"][1]["prospective"]["full_classification_omissions"],
                1
            );
            let trials = &entry["experiment"]["draft"]["block"]["trials"];
            assert!(trials[0]["response"].is_null());
            assert_eq!(trials[0]["prospective_window"]["action"]["input"], "toque");
            assert_eq!(
                entry["experiment"]["draft"]["interruption_events"][0]["elapsed_ms"],
                100
            );
        }
        if kind == "acesso_informacao_personagem" {
            assert_eq!(summary["trials"], 18);
            let conditions = summary["conditions"].as_array().unwrap();
            let sum = |field: &str| {
                conditions
                    .iter()
                    .map(|row| row["information"][field].as_u64().unwrap())
                    .sum::<u64>()
            };
            assert_eq!(sum("voluntary_abstentions"), 1);
            assert_eq!(sum("timed_omissions"), 1);
            assert_eq!(sum("justifications"), 1);
            assert!(sum("insufficient_information") >= 5);
            let trials = entry["experiment"]["draft"]["block"]["trials"]
                .as_array()
                .unwrap();
            assert!(trials[0]["information_detail"].is_null());
            assert_eq!(
                trials[1]["information_detail"],
                json!({"kind":"abstention"})
            );
            assert!(!entry.to_string().contains("guia da mostra de cartazes"));
        }
        if kind == "confianca_logica" {
            let confidence = &summary["confidence_accuracy"];
            assert_eq!(confidence["missing_among_answers"], 1);
            assert_eq!(confidence["stated"], 6);
            assert!((confidence["brier"].as_f64().unwrap() - 0.09).abs() < 1e-12);
            let (status, field) = local(
                &router,
                Method::GET,
                "/api/personal/evidence/hirs182-erro-quadratico-probabilistico",
                Value::Null,
            )
            .await;
            assert_eq!(status, StatusCode::OK);
            assert_eq!(field["study"]["protocols"][0]["id"], "confianca_logica");
            assert_eq!(
                field["study"]["protocols"][0]["matched_outputs"][0]["field"],
                "summary.confidence_accuracy.brier"
            );
            assert_eq!(field["atlas_evidence"]["observations"], json!([]));
            let note = "32383d14-fb12-40cf-b416-65fb0d29a6aa";
            let (status, _) = local(
                &router,
                Method::POST,
                "/api/personal/entries",
                json!({"id":note,"activity_id":"trajetoria","activity_version":"1.0.0",
                       "context":"estudo","narrative":"Relato sintético com localização protegida."}),
            )
            .await;
            assert_eq!(status, StatusCode::OK);
            let (status, _) = local(
                &router,
                Method::POST,
                "/api/personal/evidence",
                json!({"node_id":indicator,"node_version":dossier["node"]["version"],
                       "source_id":note,"method":"caderno","direction":"inconclusiva","accepted":true}),
            )
            .await;
            assert_eq!(status, StatusCode::NO_CONTENT);
            let (_, mixed) = local(&router, Method::GET, &route, Value::Null).await;
            assert_eq!(
                mixed["atlas_evidence"]["source_groups"],
                json!([{"method":"caderno","records":2,
                        "result_kinds":{"experimento_original":1,"observacao_descritiva":1}}])
            );
            assert!(!mixed["atlas_evidence"].to_string().contains(note));
            assert_eq!(
                local(
                    &router,
                    Method::DELETE,
                    &format!("/api/personal/entries/{note}"),
                    Value::Null
                )
                .await
                .0,
                StatusCode::NO_CONTENT
            );
        } else {
            assert!(summary.get("confidence_accuracy").is_none());
        }
        if kind == "contraexemplo_condicional" {
            let conditions = summary["conditions"].as_array().unwrap();
            assert_eq!(conditions.len(), 4);
            assert!(conditions.iter().all(|row| row["counts"]["trials"] == 2));
            assert_eq!(conditions[0]["counts"]["omissions"], 1);
            assert_eq!(conditions[2]["counts"]["errors"], 1);
        }
        if kind == "direcao_olhar_esquematico" {
            let conditions = summary["conditions"].as_array().unwrap();
            assert_eq!(conditions.len(), 2);
            assert_eq!(conditions[0]["counts"]["trials"], 4);
            assert_eq!(conditions[0]["counts"]["omissions"], 1);
            assert_eq!(conditions[1]["counts"]["correct"], 4);
        }
        if kind == "reconhecimento_arranjos" {
            let conditions = &summary["conditions"];
            assert_eq!(conditions[0]["counts"]["omissions"], 1);
            assert_eq!(
                conditions[0]["recognition"],
                json!({"hits":1,"false_alarms":0,"misses":0,"correct_rejections":2,"confidence_responses":3})
            );
            assert_eq!(
                conditions[1]["recognition"],
                json!({"hits":1,"false_alarms":1,"misses":1,"correct_rejections":1,"confidence_responses":3})
            );
        }
        if kind == "pista_espacial" {
            let conditions = &summary["conditions"];
            assert_eq!(conditions[0]["counts"]["trials"], 8);
            assert_eq!(conditions[0]["counts"]["omissions"], 1);
            assert_eq!(conditions[1]["counts"]["correct"], 8);
            let trials = entry["experiment"]["draft"]["block"]["trials"]
                .as_array()
                .unwrap();
            assert_eq!(trials.len(), 16);
            assert_eq!(trials[1]["preview_ms"], 800);
            assert_eq!(trials[1]["onset_ms"], 1400);
        }
        if kind == "aviso_temporal" {
            let conditions = &summary["conditions"];
            assert_eq!(conditions[0]["counts"]["omissions"], 1);
            assert_eq!(conditions[1]["counts"]["correct"], 8);
            let trials = entry["experiment"]["draft"]["block"]["trials"]
                .as_array()
                .unwrap();
            assert_eq!(trials[0]["preview_ms"], 900);
            assert_eq!(trials[1]["preview_ms"], 900);
        }
        if kind == "integracao_regioes_visuais" {
            let conditions = summary["conditions"].as_array().unwrap();
            assert_eq!(conditions.len(), 4);
            assert!(
                conditions
                    .iter()
                    .all(|condition| condition["counts"]["trials"] == 4)
            );
            let trials = entry["experiment"]["draft"]["block"]["trials"]
                .as_array()
                .unwrap();
            assert_eq!(trials.len(), 16);
            assert!(trials.iter().all(|trial| trial["preview_ms"] == 1300));
            assert!(trials[0].get("object_choice").is_none());
            assert_eq!(
                trials[1]["object_choice"],
                fixtures[kind]["trials"][1]["object_key"]
            );
        }
        if kind == "pares_figura_palavra" {
            let conditions = &summary["conditions"];
            assert_eq!(conditions[0]["recognition"]["false_alarms"], 1);
            assert_eq!(conditions[0]["recognition"]["hits"], 4);
            assert_eq!(conditions[1]["counts"]["omissions"], 1);
            assert_eq!(conditions[1]["recognition"]["hits"], 3);
            let trials = entry["experiment"]["draft"]["block"]["trials"]
                .as_array()
                .unwrap();
            assert_eq!(trials[0]["preview_ms"], 1800);
            assert_eq!(trials[1]["preview_ms"], 1800);
        }
        if kind == "concordancia_gramatical" {
            let conditions = &summary["conditions"];
            assert_eq!(conditions[0]["counts"]["trials"], 8);
            assert_eq!(conditions[0]["counts"]["omissions"], 1);
            assert_eq!(conditions[1]["counts"]["correct"], 8);
            assert!(conditions[0].get("recognition").is_none());
        }
        if kind == "atribuicao_fonte_externa" {
            let conditions = summary["conditions"].as_array().unwrap();
            assert_eq!(conditions.len(), 4);
            assert!(
                conditions
                    .iter()
                    .all(|condition| condition["counts"]["trials"] == 4)
            );
            assert_eq!(conditions[0]["counts"]["omissions"], 1);
            assert_eq!(conditions[1]["counts"]["errors"], 1);
            assert_eq!(summary["exact"], 14);
        }
        if matches!(
            kind,
            "contorno_embutido" | "transformacao_visual" | "rastreamento_espacial"
        ) {
            let conditions = summary["conditions"].as_array().unwrap();
            assert_eq!(conditions.len(), 8);
            assert!(conditions.iter().all(|cell| cell["counts"]["trials"] == 2));
            assert_eq!(conditions[0]["counts"]["omissions"], 1);
            assert_eq!(conditions[6]["counts"]["errors"], 1);
            assert_eq!(summary["exact"], 14);
        }
        if kind == "proporcoes_cartoes" {
            assert_eq!(summary["omissions"], 1);
            assert_eq!(summary["exact"], 13);
            assert_eq!(
                summary["proportion_procedure"],
                json!({
                    "raw_count_only":2, "arithmetic_discrepancy":1,"verified_products":1,
                    "incorrect_choice_with_verified_products":1,"undetermined":11
                })
            );
        } else {
            assert!(summary.get("proportion_procedure").is_none());
        }
        let entry_route = format!("/api/personal/entries/{}", entry["id"].as_str().unwrap());
        assert_eq!(
            local(&router, Method::DELETE, &entry_route, Value::Null)
                .await
                .0,
            StatusCode::NO_CONTENT
        );
        let (_, dossier) = local(&router, Method::GET, &route, Value::Null).await;
        assert_eq!(dossier["atlas_evidence"]["source_groups"], json!([]));
    }
}

#[tokio::test]
async fn spatial_reordering_preserves_rule_prefix_and_missing_opportunities() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    hmaa_profile(&router).await;
    let scope = "chc21-gwm";
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["level"] = json!(4);
    settings["minutes"] = json!(60);
    settings["focus"] = json!(scope);
    assert_eq!(
        hmaa_config(&router, 0, settings).await,
        StatusCode::NO_CONTENT
    );
    let kind = "reordenacao_espacial";
    let post = |body| async { local(&router, Method::POST, HMAA_ACTION, body).await.0 };
    assert_eq!(
        post(json!({"revision":1,"action":"iniciar","scope":scope,"activity":kind})).await,
        StatusCode::NO_CONTENT
    );
    let design: Value = serde_json::from_str(include_str!(
        "../../../catalog/hmaa-spatial-reordering.json"
    ))
    .unwrap();
    let trials: Vec<_> = design["trials"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
        .map(|(index, row)| {
            let mut expected = row["positions"].as_array().unwrap().clone();
            if row["condition"] == "inversa" && index != 2 {
                expected.reverse();
            }
            let mut trial = json!({"shown_cells":3,"presentation_ms":1950,"rule_delay_ms":500,
            "recall_ms":900,"choice":expected,"input":"teclado","end":"completa"});
            match index {
                3 => {
                    trial["choice"] = json!([6]);
                    trial["end"] = json!("recusa");
                }
                4 => {
                    trial = json!({"shown_cells":2,"presentation_ms":850,"rule_delay_ms":null,
                    "recall_ms":null,"choice":[],"input":null,"end":"interrompida"});
                }
                5 => {
                    trial["choice"] = json!([]);
                    trial["input"] = Value::Null;
                    trial["recall_ms"] = json!(10000);
                    trial["end"] = json!("tempo");
                }
                6 => {
                    trial["choice"] = json!([4]);
                    trial["recall_ms"] = json!(10000);
                    trial["end"] = json!("tempo");
                }
                7 => {
                    trial["choice"] = json!([8]);
                    trial["end"] = json!("interrompida");
                }
                _ => {}
            }
            trial
        })
        .collect();
    let mut save = json!({"revision":2,"action":"salvar_experimento","context":"estudo",
        "accepted":false,"observation":{"device":"celular","duration_ms":70000,"interruptions":3,
            "interruption_events":[{"reason":"manual","elapsed_ms":100},
                {"reason":"pagina_oculta","elapsed_ms":15400},
                {"reason":"manual","elapsed_ms":44500}],
            "block":{"kind":kind,"trials":trials}}});
    assert_eq!(post(save.clone()).await, StatusCode::FORBIDDEN);
    save["accepted"] = json!(true);
    let mut duplicate = save.clone();
    duplicate["observation"]["block"]["trials"][0]["choice"] = json!([0, 0, 4]);
    assert_eq!(post(duplicate).await, StatusCode::UNPROCESSABLE_ENTITY);
    let mut premature = save.clone();
    premature["observation"]["block"]["trials"][4]["choice"] = json!([3]);
    premature["observation"]["block"]["trials"][4]["input"] = json!("toque");
    assert_eq!(post(premature).await, StatusCode::UNPROCESSABLE_ENTITY);
    let mut rule_overwritten = save.clone();
    rule_overwritten["observation"]["block"]["trials"][1]["condition"] = json!("direta");
    assert_eq!(
        post(rule_overwritten).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    let mut no_interruptions = save.clone();
    no_interruptions["observation"]["interruptions"] = json!(0);
    no_interruptions["observation"]["interruption_events"] = json!([]);
    assert_eq!(
        post(no_interruptions).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(post(save).await, StatusCode::NO_CONTENT);
    assert_eq!(
        post(json!({"revision":3,"action":"pausar"})).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        post(json!({"revision":4,"action":"retomar"})).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        post(json!({"revision":5,"action":"concluir_roteiro","accepted":true})).await,
        StatusCode::NO_CONTENT
    );
    let route = "/api/personal/evidence/chs-manipulacao-ordem";
    let (_, dossier) = local(&router, Method::GET, route, Value::Null).await;
    assert_eq!(dossier["atlas_evidence"]["inconclusive"], 1);
    let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    let entry = &export["personal_research"]["entries"][0];
    let summary = &entry["experiment"]["summary"];
    assert_eq!(summary["trials"], 12);
    let direct = &summary["spatial_order"][0];
    let inverse = &summary["spatial_order"][1];
    assert_eq!(direct["refused"], 1);
    assert_eq!(direct["interrupted"], 2);
    assert_eq!(inverse["positions"]["misplaced"], 2);
    assert_eq!(inverse["positions"]["intrusions"], 1);
    assert_eq!(inverse["positions"]["omissions"], 5);
    assert_eq!(inverse["timed_out"], 2);
    let trials = &entry["experiment"]["draft"]["block"]["trials"];
    assert_eq!(trials[3]["choice"], json!([6]));
    assert!(trials[4]["recall_ms"].is_null());
    assert_eq!(trials[7]["choice"], json!([8]));
    let entry_route = format!("/api/personal/entries/{}", entry["id"].as_str().unwrap());
    assert_eq!(
        local(&router, Method::DELETE, &entry_route, Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, dossier) = local(&router, Method::GET, route, Value::Null).await;
    assert_eq!(dossier["atlas_evidence"]["source_groups"], json!([]));
}

#[tokio::test]
async fn prior_list_reconstruction_preserves_origin_and_consent_in_exports() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    hmaa_profile(&router).await;
    let scope = "cogatlas-origem-e-interferencia-na-memoria";
    let kind = "reconstrucao_lista_recente";
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["level"] = json!(3);
    settings["focus"] = json!(scope);
    assert_eq!(
        hmaa_config(&router, 0, settings).await,
        StatusCode::NO_CONTENT
    );
    let post = |body| async { local(&router, Method::POST, HMAA_ACTION, body).await.0 };
    assert_eq!(
        post(json!({"revision":1,"action":"iniciar","scope":scope,"activity":kind})).await,
        StatusCode::NO_CONTENT
    );

    // In form zero, the earlier group is 9–11 in trial 0 and 0–2 in trial 1.
    let mut trials = vec![
        json!({"earlier_ms":1950,"gap_ms":650,"recent_ms":1950,
        "recall_ms":8000,"choice":[null,null,null],"input":null,"end":"tempo"});
        12
    ];
    trials[0] = json!({"earlier_ms":1950,"gap_ms":650,"recent_ms":1950,"recall_ms":400,
        "choice":[9,0,3],"input":"teclado","end":"completa"});
    trials[1] = json!({"earlier_ms":1950,"gap_ms":650,"recent_ms":1950,"recall_ms":300,
        "choice":[3,null,6],"input":"toque","end":"completa"});
    trials[2]["end"] = json!("recusa");
    trials[2]["recall_ms"] = json!(500);
    trials[3] = json!({"earlier_ms":1950,"gap_ms":null,"recent_ms":null,"recall_ms":null,
        "choice":[null,null,null],"input":null,"end":"interrompida"});
    let events: Vec<_> = (140_000..140_012)
        .map(|elapsed| json!({"reason":"perda_de_foco","elapsed_ms":elapsed}))
        .collect();
    let mut save = json!({"revision":2,"action":"salvar_experimento","accepted":false,"context":"estudo",
        "observation":{"device":"celular","duration_ms":145000,"interruptions":12,"interruption_events":events,
            "block":{"kind":kind,"form":0,"fixture_version":1,"trials":trials}}});
    assert_eq!(post(save.clone()).await, StatusCode::FORBIDDEN);
    save["accepted"] = json!(true);
    for (field, value) in [("form", json!(648)), ("fixture_version", json!(2))] {
        let mut invalid = save.clone();
        invalid["observation"]["block"][field] = value;
        assert_eq!(post(invalid).await, StatusCode::UNPROCESSABLE_ENTITY);
    }
    for (field, value) in [
        ("choice", json!([6, 0, 3])),
        ("choice", json!([9, 9, 3])),
        ("recall_ms", json!(8000)),
        ("recent_ms", Value::Null),
    ] {
        let mut invalid = save.clone();
        invalid["observation"]["block"]["trials"][0][field] = value;
        assert_eq!(post(invalid).await, StatusCode::UNPROCESSABLE_ENTITY);
    }

    let mut prefix = save.clone();
    prefix["observation"]["block"]["trials"] = json!(trials[..1]);
    assert_eq!(post(prefix.clone()).await, StatusCode::NO_CONTENT);
    let plan_route = format!("{HMAA}?scope={scope}");
    let current_plan = || async {
        local(&router, Method::GET, &plan_route, Value::Null)
            .await
            .1
    };
    let snapshot = current_plan().await;
    assert_eq!(snapshot["revision"], 3);
    assert!(snapshot["running"]["draft"]["answers"].is_object());
    assert_eq!(
        post(json!({"revision":3,"action":"concluir_roteiro","accepted":true})).await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        current_plan().await["running"]["draft"],
        snapshot["running"]["draft"]
    );
    save["revision"] = json!(3);
    let mut change_form = save.clone();
    // The alternate orientation preserves the response options across these synthetic rows.
    change_form["observation"]["block"]["form"] = json!(4);
    let mut rewrite = save.clone();
    rewrite["observation"]["block"]["trials"][0]["choice"] = json!([9, 1, 3]);
    let mut truncate = save.clone();
    truncate["observation"]["block"]["trials"] = json!([]);
    for invalid in [change_form, rewrite, truncate] {
        assert_eq!(post(invalid).await, StatusCode::UNPROCESSABLE_ENTITY);
        let current = current_plan().await;
        assert_eq!(current["revision"], 3);
        assert_eq!(current["running"]["draft"], snapshot["running"]["draft"]);
    }
    prefix["revision"] = json!(3);
    assert_eq!(post(prefix).await, StatusCode::NO_CONTENT);
    save["revision"] = json!(4);
    assert_eq!(post(save.clone()).await, StatusCode::NO_CONTENT);
    assert_eq!(
        post(json!({"revision":5,"action":"pausar"})).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        post(json!({"revision":6,"action":"retomar"})).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        post(json!({"revision":7,"action":"concluir_roteiro","accepted":true})).await,
        StatusCode::NO_CONTENT
    );
    let (_, export) = local(&router, Method::GET, "/api/export", Value::Null).await;
    let entry = &export["personal_research"]["entries"][0];
    let experiment = &entry["experiment"];
    assert_eq!(entry["activity_id"], kind);
    assert_eq!(entry["activity_version"], "1.0.0");
    assert_eq!(entry["protocol_guide_version"], "1.0.0");
    assert_eq!(experiment["draft"]["block"], save["observation"]["block"]);
    let serialized = serde_json::to_vec(experiment).unwrap();
    assert!(serialized.len() <= 4096);
    assert!(!String::from_utf8(serialized).unwrap().contains("befati"));
    let expected = |refused, interrupted, exact, misplaced, earlier_choices, omissions| {
        json!({
            "planned":6,"valid":5,"timed_out":4,"refused":refused,"interrupted":interrupted,"positions":15,
            "exact":exact,"misplaced":misplaced,"earlier_choices":earlier_choices,"unseen_choices":1,"omissions":omissions
        })
    };
    assert_eq!(
        experiment["summary"]["prior_list"],
        json!([expected(0, 1, 0, 1, 1, 12), expected(1, 0, 1, 0, 0, 13)])
    );
    let route = "/api/personal/evidence/hirs144-intrusao-de-material-anterior-na-recordacao";
    let (_, dossier) = local(&router, Method::GET, route, Value::Null).await;
    assert_eq!(dossier["atlas_evidence"]["inconclusive"], 1);
    assert_eq!(
        dossier["atlas_evidence"]["observations"][0]["result_kind"],
        "experimento_original"
    );
    let entry_route = format!("/api/personal/entries/{}", entry["id"].as_str().unwrap());
    assert_eq!(
        local(&router, Method::DELETE, &entry_route, Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (_, cleared) = local(&router, Method::GET, route, Value::Null).await;
    assert_eq!(cleared["atlas_evidence"]["observations"], json!([]));
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(&router, Method::GET, route, Value::Null).await.0,
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn declared_agreement_groups_distinct_records_without_inferring_independence() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );
    hmaa_profile(&router).await;
    let node = "rdoc-inibicao-resposta";
    let inputs = [
        "43cab411-1872-4b58-a2a2-c72559a91f98",
        "43cab411-1872-4b58-a2a2-c72559a91f99",
    ];
    for (id, context) in inputs.into_iter().zip([Some("estudo"), None]) {
        let content = json!({"id":id,"channel":"texto_colado","context":context,"accepted":true,
            "consent_version":"1.0.0","content":{"kind":"texto","text":"Registro sintético nesta sessão."}});
        assert_eq!(
            local(&router, Method::POST, "/api/dpe/import", content)
                .await
                .0,
            StatusCode::CREATED
        );
        let entry = json!({"node_id":node,"node_version":1,"source_id":id,"method":"dpe",
            "direction":"relacionada","accepted":true});
        assert_eq!(
            local(&router, Method::POST, "/api/personal/evidence", entry)
                .await
                .0,
            StatusCode::NO_CONTENT
        );
    }
    let route = format!("/api/personal/evidence/{node}");
    let (_, dossier) = local(&router, Method::GET, &route, Value::Null).await;
    assert_eq!(
        dossier["atlas_evidence"]["source_groups"],
        json!([{"method":"dpe","records":2,"result_kinds":{"observacao_descritiva":2}}])
    );
    assert_eq!(
        dossier["atlas_evidence"]["declared_agreement"],
        json!([{"node":node,"revision":1,"distinct_sources":2,"methods":1,
                "contexts":["estudo"],"missing_context":1}])
    );
    assert_eq!(
        dossier["atlas_evidence"]["independence"],
        "nao_estabelecida_pela_proveniencia"
    );
    assert_eq!(
        dossier["judgment"],
        "abstencao_sem_modelo_de_medicao_autorizado"
    );
    let indicator = "rdoc-respostas-interrompidas";
    let link_indicator = |source: &str, direction: &str| {
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({"node_id":indicator,"node_version":1,"source_id":source,"method":"dpe",
                "direction":direction,"accepted":true}),
        )
    };
    let marker = json!("evidencias_contraditorias");
    assert_eq!(
        link_indicator(inputs[1], "contraria").await.0,
        StatusCode::NO_CONTENT
    );
    let (_, dossier) = local(&router, Method::GET, &route, Value::Null).await;
    assert_eq!(dossier["atlas_evidence"]["contrary"], 1);
    assert_eq!(
        dossier["atlas_evidence"]["declared_disagreement"],
        json!([])
    );
    assert!(
        !dossier["graph"]["coverage"]
            .as_array()
            .unwrap()
            .contains(&marker)
    );
    assert!(
        dossier["next_activity"]
            .as_str()
            .unwrap()
            .contains("a qual nó")
    );
    assert_eq!(
        link_indicator(inputs[0], "relacionada").await.0,
        StatusCode::NO_CONTENT
    );
    let (_, dossier) = local(&router, Method::GET, &route, Value::Null).await;
    assert!(
        dossier["graph"]["coverage"]
            .as_array()
            .unwrap()
            .contains(&marker)
    );
    assert!(
        dossier["next_activity"]
            .as_str()
            .unwrap()
            .contains("mesmo nó e revisão")
    );
    assert_eq!(
        dossier["atlas_evidence"]["declared_disagreement"],
        json!([{"node":indicator,"revision":1,
            "related":{"records":1,"methods":["dpe"],"contexts":["estudo"],"missing_context":0},
            "contrary":{"records":1,"methods":["dpe"],"contexts":[],"missing_context":1}}])
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({"node_id":"rdoc-agencia","node_version":1,"source_id":inputs[1],"method":"dpe",
                "direction":"inconclusiva","accepted":true}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    let (_, after_unrelated_link) = local(&router, Method::GET, &route, Value::Null).await;
    assert_eq!(after_unrelated_link, dossier);
    let revoke = format!("/api/dpe/sources/{}/revoke", inputs[0]);
    assert_eq!(
        local(&router, Method::POST, &revoke, json!({})).await.0,
        StatusCode::NO_CONTENT
    );
    let (_, dossier) = local(&router, Method::GET, &route, Value::Null).await;
    assert_eq!(
        dossier["atlas_evidence"]["source_groups"],
        json!([{"method":"dpe","records":1,"result_kinds":{"observacao_descritiva":1}}])
    );
    assert_eq!(dossier["atlas_evidence"]["declared_agreement"], json!([]));
    assert_eq!(
        dossier["atlas_evidence"]["declared_disagreement"],
        json!([])
    );
    assert_eq!(dossier["atlas_evidence"]["supporting"], 1);
    assert_eq!(dossier["atlas_evidence"]["contrary"], 1);
    assert!(
        !dossier["graph"]["coverage"]
            .as_array()
            .unwrap()
            .contains(&marker)
    );
}

#[tokio::test]
async fn evidence_provenance_audit_reports_revisions_shared_sources_and_deterministic_sha256() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );

    // Requires active personal consent.
    let (status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/provenance-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": "Auditoria sintética HIPA", "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    let shared_dpe = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    let exclusive_diary = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/dpe/import",
            json!({
                "id": shared_dpe,
                "channel": "texto_colado",
                "context": "estudo",
                "accepted": true,
                "consent_version": "1.0.0",
                "content": {
                    "kind": "texto",
                    "text": "Observação sintética de foco e planejamento para auditoria de proveniência."
                }
            }),
        )
        .await
        .0,
        StatusCode::CREATED
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": exclusive_diary,
                "activity_id": "trajetoria",
                "activity_version": "1.0.0",
                "context": "trabalho",
                "narrative": "Registro sintético exclusivo para auditoria de proveniência."
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    // Link the same DPE observation to two distinct ontology elements (shared origin -> non-independent).
    for (node_id, direction) in [
        ("rdoc-agencia", "relacionada"),
        ("rdoc-respostas-interrompidas", "inconclusiva"),
    ] {
        assert_eq!(
            local(
                &router,
                Method::POST,
                "/api/personal/evidence",
                json!({
                    "node_id": node_id,
                    "node_version": 1,
                    "source_id": shared_dpe,
                    "method": "dpe",
                    "direction": direction,
                    "accepted": true
                }),
            )
            .await
            .0,
            StatusCode::NO_CONTENT
        );
    }
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({
                "node_id": "rdoc-agencia",
                "node_version": 1,
                "source_id": exclusive_diary,
                "method": "caderno",
                "direction": "relacionada",
                "accepted": true
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    let (status1, audit1) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/provenance-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status1, StatusCode::OK);
    let (status2, audit2) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/provenance-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status2, StatusCode::OK);

    assert_eq!(audit1, audit2);
    assert_eq!(audit1["schema"], "hirs-ultra.evidence.provenance-audit/v1");
    assert_eq!(
        audit1["inference"],
        "abstencao_sem_modelo_de_medicao_autorizado"
    );
    assert_eq!(audit1["independence"], "nao_estabelecida_pela_proveniencia");

    let sha = audit1["canonical_sha256"].as_str().unwrap();
    assert_eq!(sha.len(), 64);
    assert!(
        sha.chars()
            .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
    );

    assert_eq!(audit1["summary"]["total_consented_links"], 3);
    assert_eq!(audit1["summary"]["active_revision_links"], 3);
    assert_eq!(audit1["summary"]["superseded_revision_links"], 0);
    assert_eq!(audit1["summary"]["distinct_sources"], 2);
    assert_eq!(audit1["summary"]["exclusive_sources"], 1);
    assert_eq!(audit1["summary"]["shared_sources"], 1);
    assert_eq!(audit1["summary"]["links_in_shared_sources"], 2);

    let shared = audit1["shared_sources"].as_array().unwrap();
    assert_eq!(shared.len(), 1);
    assert_eq!(shared[0]["source_id"], shared_dpe);
    assert_eq!(shared[0]["method"], "dpe");
    assert_eq!(shared[0]["distinct_nodes"], 2);
    assert_eq!(shared[0]["note"], "origem_comum_nao_independente");
    assert_eq!(
        shared[0]["node_ids"],
        json!(["rdoc-agencia", "rdoc-respostas-interrompidas"])
    );

    let revisions = audit1["revision_audit"].as_array().unwrap();
    assert_eq!(revisions.len(), 2);
    assert_eq!(revisions[0]["node_id"], "rdoc-agencia");
    assert_eq!(revisions[0]["status"], "vigente");
    assert_eq!(revisions[0]["link_count"], 2);
    assert_eq!(revisions[1]["node_id"], "rdoc-respostas-interrompidas");
    assert_eq!(revisions[1]["status"], "vigente");

    // Revoking consent immediately blocks provenance audit access.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (revoked_status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/provenance-audit",
        Value::Null,
    )
    .await;
    assert_eq!(revoked_status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn evidence_readiness_audit_reports_descriptive_multimethod_coverage_and_blockers() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );

    // Requires active personal consent.
    let (status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/readiness-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": "Auditoria sintética HIMC", "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    let shared_dpe = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    let exclusive_diary = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/dpe/import",
            json!({
                "id": shared_dpe,
                "channel": "texto_colado",
                "context": "estudo",
                "accepted": true,
                "consent_version": "1.0.0",
                "content": {
                    "kind": "texto",
                    "text": "Observação digital sintética compartilhada para auditoria HIMC."
                }
            }),
        )
        .await
        .0,
        StatusCode::CREATED
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": exclusive_diary,
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "narrative": "Registro sintético de caderno sem contexto para auditoria HIMC."
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    // Link shared DPE + diary (missing context) to atus-episodio-categoria (has HMAA protocol).
    for (source_id, method) in [(shared_dpe, "dpe"), (exclusive_diary, "caderno")] {
        assert_eq!(
            local(
                &router,
                Method::POST,
                "/api/personal/evidence",
                json!({
                    "node_id": "atus-episodio-categoria",
                    "node_version": 1,
                    "source_id": source_id,
                    "method": method,
                    "direction": "relacionada",
                    "accepted": true
                }),
            )
            .await
            .0,
            StatusCode::NO_CONTENT
        );
    }

    // Link shared DPE (single method) to hirs-condicao-luminosa (has HMAA protocol).
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({
                "node_id": "hirs-condicao-luminosa",
                "node_version": 1,
                "source_id": shared_dpe,
                "method": "dpe",
                "direction": "relacionada",
                "accepted": true
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    let (status1, audit1) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/readiness-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status1, StatusCode::OK);
    let (status2, audit2) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/readiness-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status2, StatusCode::OK);
    assert_eq!(audit1, audit2);

    assert_eq!(audit1["version"], "1.0.0");
    assert_eq!(audit1["schema"], "hirs-ultra.evidence.readiness-audit/v1");
    assert_eq!(
        audit1["inference"],
        "abstencao_sem_modelo_de_medicao_autorizado"
    );
    assert_eq!(audit1["independence"], "nao_estabelecida_pela_proveniencia");
    assert_eq!(
        audit1["readiness_policy"],
        "descritivo_sem_indice_ou_autorizacao_inferencial"
    );

    let summary = &audit1["summary"];
    assert!(summary["active_atlas_elements"].as_u64().unwrap() > 100);
    assert_eq!(summary["observed_elements"], 2);
    assert_eq!(summary["elements_single_method"], 1);
    assert_eq!(summary["elements_multi_method"], 1);
    assert_eq!(summary["elements_with_catalog_protocols"], 2);
    assert_eq!(summary["elements_without_catalog_protocols"], 0);
    assert_eq!(summary["elements_with_blockers"], 2);
    assert_eq!(summary["total_documented_blockers"], 6);
    assert_eq!(summary["distinct_method_pairs"], 1);

    let elements = audit1["elements"].as_array().unwrap();
    assert_eq!(elements.len(), 2);
    assert_eq!(elements[0]["node_id"], "atus-episodio-categoria");
    assert_eq!(elements[0]["observed_methods"], json!(["caderno", "dpe"]));
    assert_eq!(elements[0]["distinct_observed_methods"], 2);
    assert_eq!(elements[0]["distinct_sources"], 2);
    assert_eq!(elements[0]["shared_source_links"], 1);
    assert!(
        elements[0]["catalog_protocols"]
            .as_array()
            .unwrap()
            .iter()
            .any(|p| p["activity_id"] == "diario_episodio_relevante")
    );
    assert_eq!(
        elements[0]["documented_blockers"],
        json!([
            "origem_comum_nao_independente",
            "sem_protocolo_calibrado_autorizado",
            "sem_contexto_declarado"
        ])
    );

    assert_eq!(elements[1]["node_id"], "hirs-condicao-luminosa");
    assert_eq!(elements[1]["observed_methods"], json!(["dpe"]));
    assert_eq!(elements[1]["distinct_observed_methods"], 1);
    assert_eq!(elements[1]["distinct_sources"], 1);
    assert_eq!(elements[1]["shared_source_links"], 1);
    assert!(
        elements[1]["catalog_protocols"]
            .as_array()
            .unwrap()
            .iter()
            .any(|p| p["activity_id"] == "observar_condicoes_do_local")
    );
    assert_eq!(
        elements[1]["documented_blockers"],
        json!([
            "metodo_unico_observado",
            "origem_comum_nao_independente",
            "sem_protocolo_calibrado_autorizado"
        ])
    );

    let pairs = audit1["method_pairs"].as_array().unwrap();
    assert_eq!(pairs.len(), 1);
    assert_eq!(
        pairs[0],
        json!({
            "method_a": "caderno",
            "method_b": "dpe",
            "element_count": 1,
            "note": "coocorrencia_descritiva_sem_inferencia_de_concordancia"
        })
    );

    // Revoking consent immediately blocks readiness audit access.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (revoked_status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/readiness-audit",
        Value::Null,
    )
    .await;
    assert_eq!(revoked_status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn evidence_operational_coverage_reports_macrodomains_scientific_classes_and_gaps() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );

    // Without active consent, operational coverage must return 403.
    let (denied_status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/operational-coverage",
        Value::Null,
    )
    .await;
    assert_eq!(denied_status, StatusCode::FORBIDDEN);

    // Grant active consent.
    let (consent_status, _) = local(
        &router,
        Method::POST,
        "/api/personal/profile",
        json!({
            "alias": "Perfil sintético HICO",
            "accepted": true,
            "consent_version": "1.0.0"
        }),
    )
    .await;
    assert_eq!(consent_status, StatusCode::NO_CONTENT);

    // Baseline operational coverage before any evidence link.
    let (base_status, base_body) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/operational-coverage",
        Value::Null,
    )
    .await;
    assert_eq!(base_status, StatusCode::OK);
    assert_eq!(
        base_body["schema"],
        "hirs-ultra.evidence.operational-coverage/v1"
    );
    assert_eq!(base_body["version"], "1.0.0");
    assert_eq!(
        base_body["inference"],
        "abstencao_sem_modelo_de_medicao_autorizado"
    );
    assert_eq!(
        base_body["independence"],
        "nao_estabelecida_pela_proveniencia"
    );
    assert_eq!(
        base_body["gap_policy"],
        "ausencia_de_vinculo_nao_indica_ausencia_de_caracteristica"
    );

    let total_active = base_body["summary"]["active_atlas_elements"]
        .as_u64()
        .unwrap();
    let with_protocols = base_body["summary"]["elements_with_catalog_protocols"]
        .as_u64()
        .unwrap();
    let without_protocols = base_body["summary"]["elements_without_catalog_protocols"]
        .as_u64()
        .unwrap();
    assert!(total_active > 0);
    assert!(with_protocols > 0);
    assert_eq!(with_protocols + without_protocols, total_active);
    assert_eq!(base_body["summary"]["observed_elements"], 0);
    assert_eq!(
        base_body["summary"]["unobserved_investigable_elements"],
        with_protocols
    );
    assert_eq!(
        base_body["summary"]["unmapped_catalog_elements"],
        without_protocols
    );
    assert_eq!(base_body["summary"]["single_method_elements"], 0);

    // Verify alphabetical sorting of by_macrodomain, by_scientific_class, and investigable_gaps.
    let macros = base_body["by_macrodomain"].as_array().unwrap();
    assert!(!macros.is_empty());
    let macro_ids: Vec<&str> = macros
        .iter()
        .map(|m| m["macrodomain_id"].as_str().unwrap())
        .collect();
    let mut sorted_macro_ids = macro_ids.clone();
    sorted_macro_ids.sort();
    assert_eq!(macro_ids, sorted_macro_ids);

    let classes = base_body["by_scientific_class"].as_array().unwrap();
    assert!(!classes.is_empty());
    let class_ids: Vec<&str> = classes
        .iter()
        .map(|c| c["scientific_class"].as_str().unwrap())
        .collect();
    let mut sorted_class_ids = class_ids.clone();
    sorted_class_ids.sort();
    assert_eq!(class_ids, sorted_class_ids);

    let base_gaps = base_body["investigable_gaps"].as_array().unwrap();
    assert_eq!(base_gaps.len() as u64, total_active);
    let gap_ids: Vec<&str> = base_gaps
        .iter()
        .map(|g| g["node_id"].as_str().unwrap())
        .collect();
    let mut sorted_gap_ids = gap_ids.clone();
    sorted_gap_ids.sort();
    assert_eq!(gap_ids, sorted_gap_ids);

    // Add 2 methods to a cataloged node (atus-episodio-categoria -> multimethod, leaves gap queue)
    // and 1 method to an unmapped node (bem-estar-mental -> cobertura_metodo_unico).
    let dpe_id = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    let entry_id = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    let (dpe_status, _) = local(
        &router,
        Method::POST,
        "/api/dpe/import",
        json!({
            "id": dpe_id,
            "channel": "texto_colado",
            "context": "estudo",
            "accepted": true,
            "consent_version": "1.0.0",
            "content": {
                "kind": "texto",
                "text": "Registro digital sintético para verificação HICO."
            }
        }),
    )
    .await;
    assert_eq!(dpe_status, StatusCode::CREATED);

    let (entry_status, _) = local(
        &router,
        Method::POST,
        "/api/personal/entries",
        json!({
            "id": entry_id,
            "activity_id": "diario",
            "activity_version": "1.0.0",
            "narrative": "Registro narrativo sintético para verificação HICO."
        }),
    )
    .await;
    assert_eq!(entry_status, StatusCode::OK);

    for (node_id, method, source_id) in [
        ("atus-episodio-categoria", "dpe", dpe_id),
        ("atus-episodio-categoria", "caderno", entry_id),
        ("bem-estar-mental", "dpe", dpe_id),
    ] {
        let (link_status, _) = local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({
                "node_id": node_id,
                "node_version": 1,
                "source_id": source_id,
                "method": method,
                "direction": "relacionada",
                "accepted": true
            }),
        )
        .await;
        assert_eq!(link_status, StatusCode::NO_CONTENT);
    }

    let (after_status, after_body) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/operational-coverage",
        Value::Null,
    )
    .await;
    assert_eq!(after_status, StatusCode::OK);
    assert_eq!(after_body["summary"]["observed_elements"], 2);
    assert_eq!(after_body["summary"]["observed_single_method_elements"], 1);
    assert_eq!(after_body["summary"]["observed_multi_method_elements"], 1);
    assert_eq!(after_body["summary"]["single_method_elements"], 1);
    assert_eq!(
        after_body["summary"]["unobserved_investigable_elements"],
        with_protocols - 1
    );
    assert_eq!(
        after_body["summary"]["unmapped_catalog_elements"],
        without_protocols - 1
    );

    let after_gaps = after_body["investigable_gaps"].as_array().unwrap();
    assert_eq!(after_gaps.len() as u64, total_active - 1);
    assert!(
        !after_gaps
            .iter()
            .any(|g| g["node_id"] == "atus-episodio-categoria"),
        "elemento multimétodo sai da fila de lacunas"
    );
    let bem_estar_gap = after_gaps
        .iter()
        .find(|g| g["node_id"] == "bem-estar-mental")
        .expect("bem-estar-mental deve aparecer como cobertura_metodo_unico");
    assert_eq!(bem_estar_gap["gap_category"], "cobertura_metodo_unico");
    assert_eq!(bem_estar_gap["observed_methods"], json!(["dpe"]));

    // Revoking consent immediately blocks operational coverage access.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (revoked_status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/operational-coverage",
        Value::Null,
    )
    .await;
    assert_eq!(revoked_status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn evidence_multimethod_calibration_reports_descriptive_overlaps_temporal_spans_and_enforces_consent()
 {
    let root = private_test_root();
    let db_path = root.path().join("data/hirs.sqlite3");
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );

    // Blocked before active personal consent.
    let (before_status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/multimethod-calibration",
        Value::Null,
    )
    .await;
    assert_eq!(before_status, StatusCode::FORBIDDEN);

    // Grant active consent.
    let (consent_status, _) = local(
        &router,
        Method::POST,
        "/api/personal/profile",
        json!({
            "alias": "Perfil sintético HICA",
            "accepted": true,
            "consent_version": "1.0.0"
        }),
    )
    .await;
    assert_eq!(consent_status, StatusCode::NO_CONTENT);

    // Empty baseline under active consent.
    let (empty_status, empty_body) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/multimethod-calibration",
        Value::Null,
    )
    .await;
    assert_eq!(empty_status, StatusCode::OK);
    assert_eq!(empty_body["version"], "1.0.0");
    assert_eq!(
        empty_body["schema"],
        "hirs-ultra.evidence.multimethod-calibration/v1"
    );
    assert_eq!(
        empty_body["inference"],
        "abstencao_sem_modelo_de_medicao_autorizado"
    );
    assert_eq!(
        empty_body["independence"],
        "nao_estabelecida_pela_proveniencia"
    );
    assert_eq!(
        empty_body["calibration_policy"],
        "auditoria_descritiva_sem_estimativa_de_confiabilidade_ou_calibracao"
    );
    assert_eq!(empty_body["summary"]["observed_elements"], 0);
    assert_eq!(empty_body["summary"]["multimethod_elements"], 0);
    assert_eq!(empty_body["summary"]["total_method_pair_overlaps"], 0);
    assert_eq!(empty_body["summary"]["calibration_estimates_computed"], 0);
    assert_eq!(empty_body["method_pair_overlaps"], json!([]));
    assert_eq!(empty_body["by_method_pair"], json!([]));

    // Seed synthetic multi-method evidence across 2 elements:
    // 1) atus-episodio-categoria (has catalog protocols): dpe + caderno + avaliacao_externa
    // 2) bem-estar-mental (no catalog protocols): dpe + caderno (with shared source_id and missing dpe date)
    let dpe_id = "61111111-1111-4111-8111-111111111111";
    let entry_id = "62222222-2222-4222-8222-222222222222";
    let assess_id = "63333333-3333-4333-8333-333333333333";
    let shared_id = "64444444-4444-4444-8444-444444444444";

    for (id, text) in [
        (dpe_id, "Registro digital sintético HICA 1."),
        (shared_id, "Registro digital sintético compartilhado HICA."),
    ] {
        let (dpe_status, _) = local(
            &router,
            Method::POST,
            "/api/dpe/import",
            json!({
                "id": id,
                "channel": "texto_colado",
                "context": "estudo",
                "accepted": true,
                "consent_version": "1.0.0",
                "content": {
                    "kind": "texto",
                    "text": text
                }
            }),
        )
        .await;
        assert_eq!(dpe_status, StatusCode::CREATED);
    }

    for (id, narrative) in [
        (
            entry_id,
            "Registro narrativo sintético para verificação HICA.",
        ),
        (
            shared_id,
            "Registro narrativo sintético com origem compartilhada HICA.",
        ),
    ] {
        let (entry_status, _) = local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": id,
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "narrative": narrative
            }),
        )
        .await;
        assert_eq!(entry_status, StatusCode::OK);
    }

    let (assess_status, _) = local(
        &router,
        Method::POST,
        "/api/personal/assessments",
        json!({
            "id": assess_id,
            "accepted": true,
            "consent_version": "1.0.0",
            "result": {
                "instrument": "Instrumento sintético HICA",
                "edition": "teste",
                "measure": "Contagem",
                "reported_value": 3.0,
                "unit": "unidades",
                "assessed_on": "2026-12-10",
                "professional_reference": "referência sintética HICA"
            }
        }),
    )
    .await;
    assert_eq!(assess_status, StatusCode::OK);

    // Normalize deterministic dates in SQLite so temporal_overlap_days and undated branch are exact.
    {
        let db = open_keyed_connection(&db_path, &key(), rusqlite::OpenFlags::default()).unwrap();
        db.execute(
            "UPDATE digital_sources SET recorded_at = '2026-12-20T12:00:00Z' WHERE id = ?",
            [dpe_id],
        )
        .unwrap();
        db.execute(
            "UPDATE personal_entries SET recorded_at = '2026-12-20T14:00:00Z' WHERE id = ?",
            [entry_id],
        )
        .unwrap();
        db.execute(
            "UPDATE digital_sources SET recorded_at = '' WHERE id = ?",
            [shared_id],
        )
        .unwrap();
        db.execute(
            "UPDATE personal_entries SET recorded_at = '2026-12-21T10:00:00Z' WHERE id = ?",
            [shared_id],
        )
        .unwrap();
    }

    for (node_id, method, source_id) in [
        ("atus-episodio-categoria", "dpe", dpe_id),
        ("atus-episodio-categoria", "caderno", entry_id),
        ("atus-episodio-categoria", "avaliacao_externa", assess_id),
        ("bem-estar-mental", "dpe", shared_id),
        ("bem-estar-mental", "caderno", shared_id),
    ] {
        let (link_status, _) = local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({
                "node_id": node_id,
                "node_version": 1,
                "source_id": source_id,
                "method": method,
                "direction": "relacionada",
                "accepted": true
            }),
        )
        .await;
        assert_eq!(link_status, StatusCode::NO_CONTENT);
    }

    let (after_status, after_body) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/multimethod-calibration",
        Value::Null,
    )
    .await;
    assert_eq!(after_status, StatusCode::OK);
    assert_eq!(after_body["summary"]["observed_elements"], 2);
    assert_eq!(after_body["summary"]["multimethod_elements"], 2);
    assert_eq!(after_body["summary"]["total_method_pair_overlaps"], 4);
    assert_eq!(after_body["summary"]["distinct_method_pairs"], 3);
    assert_eq!(after_body["summary"]["dated_method_pair_overlaps"], 3);
    assert_eq!(after_body["summary"]["undated_method_pair_overlaps"], 1);
    assert_eq!(after_body["summary"]["shared_source_pair_overlaps"], 1);
    assert_eq!(after_body["summary"]["pairs_with_catalog_protocols"], 3);
    assert_eq!(after_body["summary"]["pairs_without_catalog_protocols"], 1);
    assert_eq!(after_body["summary"]["calibration_estimates_computed"], 0);

    let overlaps = after_body["method_pair_overlaps"].as_array().unwrap();
    assert_eq!(overlaps.len(), 4);
    let keys: Vec<(&str, &str, &str)> = overlaps
        .iter()
        .map(|row| {
            (
                row["node_id"].as_str().unwrap(),
                row["method_a"].as_str().unwrap(),
                row["method_b"].as_str().unwrap(),
            )
        })
        .collect();
    assert_eq!(
        keys,
        vec![
            ("atus-episodio-categoria", "avaliacao_externa", "caderno"),
            ("atus-episodio-categoria", "avaliacao_externa", "dpe"),
            ("atus-episodio-categoria", "caderno", "dpe"),
            ("bem-estar-mental", "caderno", "dpe"),
        ]
    );

    // 2026-12-10 vs 2026-12-20 => 10 calendar days
    assert_eq!(overlaps[0]["temporal_overlap_days"], 10);
    assert_eq!(overlaps[0]["date_completeness"], "ambos_datados");
    assert_eq!(overlaps[0]["shared_source_present"], false);
    assert!(overlaps[0]["catalog_protocols_count"].as_u64().unwrap() > 0);
    assert_eq!(
        overlaps[0]["abstention_reason"],
        "sem_modelo_de_calibracao_autorizado_para_registro_individual"
    );

    // Same day 2026-12-20 vs 2026-12-20 => 0 calendar days
    assert_eq!(overlaps[2]["temporal_overlap_days"], 0);
    assert_eq!(overlaps[2]["date_completeness"], "ambos_datados");
    assert_eq!(overlaps[2]["shared_source_present"], false);

    // Shared source + missing dpe date => None + data_ausente_em_um_ou_ambos + shared_source_present: true
    assert!(overlaps[3]["temporal_overlap_days"].is_null());
    assert_eq!(
        overlaps[3]["date_completeness"],
        "data_ausente_em_um_ou_ambos"
    );
    assert_eq!(overlaps[3]["shared_source_present"], true);
    assert_eq!(overlaps[3]["catalog_protocols_count"], 0);

    let by_pair = after_body["by_method_pair"].as_array().unwrap();
    assert_eq!(by_pair.len(), 3);
    assert_eq!(by_pair[0]["method_a"], "avaliacao_externa");
    assert_eq!(by_pair[0]["method_b"], "caderno");
    assert_eq!(by_pair[0]["elements_with_overlap"], 1);
    assert_eq!(by_pair[0]["dated_elements"], 1);
    assert_eq!(by_pair[0]["shared_source_elements"], 0);
    assert_eq!(
        by_pair[0]["note"],
        "sobreposicao_descritiva_sem_coeficiente_de_confiabilidade"
    );
    assert_eq!(by_pair[2]["method_a"], "caderno");
    assert_eq!(by_pair[2]["method_b"], "dpe");
    assert_eq!(by_pair[2]["elements_with_overlap"], 2);
    assert_eq!(by_pair[2]["dated_elements"], 1);
    assert_eq!(by_pair[2]["shared_source_elements"], 1);

    // Revoking consent immediately blocks multimethod calibration access.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (revoked_status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/multimethod-calibration",
        Value::Null,
    )
    .await;
    assert_eq!(revoked_status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn evidence_external_assessments_audit_reports_factual_inventory_and_curation() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );

    // 403 before active personal consent
    let (before_status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/external-assessments-audit",
        Value::Null,
    )
    .await;
    assert_eq!(before_status, StatusCode::FORBIDDEN);

    // Grant active personal consent
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": "Sintético HIEA", "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // Baseline empty recorded assessments, non-empty static catalog curation
    let (empty_status, empty_body) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/external-assessments-audit",
        Value::Null,
    )
    .await;
    assert_eq!(empty_status, StatusCode::OK);
    assert_eq!(empty_body["version"], "1.0.0");
    assert_eq!(
        empty_body["schema"],
        "hirs-ultra.evidence.external-assessments-audit/v1"
    );
    assert_eq!(
        empty_body["inference"],
        "abstencao_sem_modelo_de_medicao_autorizado"
    );
    assert_eq!(
        empty_body["independence"],
        "nao_estabelecida_pela_proveniencia"
    );
    assert_eq!(
        empty_body["normative_policy"],
        "inventario_descritivo_sem_conversao_normativa_ou_diagnostico"
    );
    assert_eq!(empty_body["summary"]["recorded_assessments"], 0);
    assert_eq!(empty_body["summary"]["distinct_instruments"], 0);
    assert_eq!(empty_body["summary"]["normative_conversions_computed"], 0);
    assert!(
        empty_body["summary"]["catalog_curation_candidates"]
            .as_u64()
            .unwrap()
            >= 40
    );
    assert!(
        empty_body["summary"]["catalog_lineage_identities"]
            .as_u64()
            .unwrap()
            > 0
    );
    assert!(
        empty_body["summary"]["catalog_lineage_records"]
            .as_u64()
            .unwrap()
            > 0
    );
    let curation_rows = empty_body["catalog_curation"].as_array().unwrap();
    assert_eq!(
        curation_rows.len(),
        empty_body["summary"]["catalog_curation_candidates"]
            .as_u64()
            .unwrap() as usize
    );
    // Strict alphabetical sorting of catalog_curation by instrument_id
    for pair in curation_rows.windows(2) {
        assert!(
            pair[0]["instrument_id"].as_str().unwrap() < pair[1]["instrument_id"].as_str().unwrap()
        );
    }

    // Seed three synthetic external assessments across two instruments (out of alphabetical order)
    let id_z = "2a4d5c6e-7f80-41b2-9c3d-4e5f60718293";
    let id_a_late = "3b5e6d7f-8091-42c3-ad4e-5f60718293a4";
    let id_a_early = "4c6f7e80-91a2-43d4-be5f-60718293a4b5";
    let fake_hash = "a".repeat(64);

    for (id, instrument, assessed_on, hash) in [
        (id_z, "Instrumento Beta Sintético", "2026-11-15", None),
        (
            id_a_late,
            "Instrumento Alfa Sintético",
            "2026-12-10",
            Some(fake_hash.as_str()),
        ),
        (id_a_early, "Instrumento Alfa Sintético", "2026-10-01", None),
    ] {
        let mut res_obj = json!({
            "instrument": instrument,
            "edition": "edição sintética 1.0",
            "measure": "Contagem descritiva",
            "reported_value": 12.5,
            "unit": "pontos",
            "assessed_on": assessed_on,
            "professional_reference": "Referência sintética HIEA"
        });
        if let Some(h) = hash {
            res_obj["document_sha256"] = json!(h);
        }
        assert_eq!(
            local(
                &router,
                Method::POST,
                "/api/personal/assessments",
                json!({
                    "id": id,
                    "accepted": true,
                    "consent_version": "1.0.0",
                    "result": res_obj
                }),
            )
            .await
            .0,
            StatusCode::OK
        );
    }

    // Link id_a_late to two Atlas elements (out of alphabetical order to verify sorting)
    for node_id in ["bem-estar-mental", "atus-episodio-categoria"] {
        assert_eq!(
            local(
                &router,
                Method::POST,
                "/api/personal/evidence",
                json!({
                    "node_id": node_id,
                    "node_version": 1,
                    "source_id": id_a_late,
                    "method": "avaliacao_externa",
                    "direction": "relacionada",
                    "accepted": true
                }),
            )
            .await
            .0,
            StatusCode::NO_CONTENT
        );
    }

    let (after_status, after_body) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/external-assessments-audit",
        Value::Null,
    )
    .await;
    assert_eq!(after_status, StatusCode::OK);
    assert_eq!(after_body["summary"]["recorded_assessments"], 3);
    assert_eq!(after_body["summary"]["distinct_instruments"], 2);
    assert_eq!(after_body["summary"]["dated_assessments"], 3);
    assert_eq!(after_body["summary"]["undated_assessments"], 0);
    assert_eq!(after_body["summary"]["linked_assessments"], 1);
    assert_eq!(after_body["summary"]["unlinked_assessments"], 2);
    assert_eq!(after_body["summary"]["assessments_with_reference"], 3);
    assert_eq!(after_body["summary"]["assessments_with_document_hash"], 1);
    assert_eq!(after_body["summary"]["total_external_evidence_links"], 2);
    assert_eq!(after_body["summary"]["normative_conversions_computed"], 0);

    // Strict alphabetical sorting of recorded_assessments by (instrument, assessed_on, id)
    let recorded = after_body["recorded_assessments"].as_array().unwrap();
    assert_eq!(recorded.len(), 3);
    assert_eq!(recorded[0]["id"], id_a_early);
    assert_eq!(recorded[0]["linkage_status"], "sem_vinculo_no_atlas");
    assert_eq!(recorded[0]["date_status"], "datada");
    assert_eq!(recorded[1]["id"], id_a_late);
    assert_eq!(recorded[1]["linkage_status"], "vinculada_ao_atlas");
    assert_eq!(recorded[1]["document_sha256"], fake_hash);
    let linked_nodes = recorded[1]["linked_nodes"].as_array().unwrap();
    assert_eq!(linked_nodes.len(), 2);
    assert_eq!(linked_nodes[0]["node_id"], "atus-episodio-categoria");
    assert_eq!(linked_nodes[1]["node_id"], "bem-estar-mental");
    assert_eq!(recorded[2]["id"], id_z);
    assert_eq!(recorded[2]["instrument"], "Instrumento Beta Sintético");

    // Strict alphabetical sorting of by_instrument
    let by_inst = after_body["by_instrument"].as_array().unwrap();
    assert_eq!(by_inst.len(), 2);
    assert_eq!(by_inst[0]["instrument"], "Instrumento Alfa Sintético");
    assert_eq!(by_inst[0]["records_count"], 2);
    assert_eq!(by_inst[0]["dated_records"], 2);
    assert_eq!(by_inst[0]["linked_records"], 1);
    assert_eq!(by_inst[0]["distinct_nodes_linked"], 2);
    assert_eq!(by_inst[0]["earliest_date"], "2026-10-01");
    assert_eq!(by_inst[0]["latest_date"], "2026-12-10");
    assert_eq!(by_inst[1]["instrument"], "Instrumento Beta Sintético");
    assert_eq!(by_inst[1]["records_count"], 1);
    assert_eq!(by_inst[1]["linked_records"], 0);

    // Revoking consent immediately blocks access
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (revoked_status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/external-assessments-audit",
        Value::Null,
    )
    .await;
    assert_eq!(revoked_status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn evidence_investigation_plans_audit_reports_plans_sessions_and_abstention() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );

    // 403 without active personal consent
    let (status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/investigation-plans-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Grant active consent
    let (profile_status, _) = local(
        &router,
        Method::POST,
        "/api/personal/profile",
        json!({
            "alias": "Participante sintético HISP",
            "accepted": true,
            "consent_version": "1.0.0"
        }),
    )
    .await;
    assert_eq!(profile_status, StatusCode::NO_CONTENT);

    // Empty state under active consent
    let (empty_status, empty_body) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/investigation-plans-audit",
        Value::Null,
    )
    .await;
    assert_eq!(empty_status, StatusCode::OK);
    assert_eq!(
        empty_body["schema"],
        "hirs-ultra.evidence.investigation-plans-audit/v1"
    );
    assert_eq!(
        empty_body["inference"],
        "abstencao_sem_modelo_de_medicao_autorizado"
    );
    assert_eq!(empty_body["summary"]["recorded_plans"], 0);
    assert_eq!(empty_body["summary"]["guided_sessions_total"], 0);
    assert_eq!(empty_body["summary"]["adaptive_stopping_computed"], 0);
    assert_eq!(
        empty_body["summary"]["clinical_recommendations_computed"],
        0
    );

    // Configure an HMAA plan with a private objective narrative (which MUST NOT be leaked)
    let mut settings = hmaa_get(&router).await["settings"].clone();
    settings["level"] = json!(2);
    settings["minutes"] = json!(35);
    settings["effort"] = json!(5);
    settings["objective"] =
        json!("Narrativa privada secreta que nunca deve vazar na auditoria HISP");
    settings["focus"] = json!("rdoc-controle-cognitivo");
    settings["context"] = json!("estudo");
    assert_eq!(
        hmaa_config(&router, 0, settings).await,
        StatusCode::NO_CONTENT
    );

    // Start and complete a guided HMAA activity (delimitar_objetivo)
    let rev = hmaa_get(&router).await["revision"].as_u64().unwrap();
    assert_eq!(
        hmaa_action(&router, rev, "iniciar", Some("delimitar_objetivo")).await,
        StatusCode::NO_CONTENT
    );
    let rev2 = hmaa_get(&router).await["revision"].as_u64().unwrap();
    assert_eq!(
        hmaa_action(&router, rev2, "concluir", None).await,
        StatusCode::NO_CONTENT
    );

    // Create two synthetic research sessions: one authorized observation (closed + linked) and one awaiting authorization
    let obs_id = "f21044e5-d5a2-4edf-82f0-d896db16c101";
    let eval_id = "f21044e5-d5a2-4edf-82f0-d896db16c102";

    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/sessions",
            json!({
                "id": obs_id,
                "kind": "observacao",
                "title": "Sessão sintética de observação HISP",
                "planned_for": "2026-12-20"
            })
        )
        .await
        .0,
        StatusCode::OK
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            &format!("/api/personal/sessions/{obs_id}/close"),
            json!({})
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({
                "node_id": "atus-episodio-categoria",
                "node_version": 1,
                "source_id": obs_id,
                "method": "sessao",
                "direction": "relacionada",
                "accepted": true
            })
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/sessions",
            json!({
                "id": eval_id,
                "kind": "avaliacao",
                "title": "Sessão sintética de avaliação HISP",
                "planned_for": "2026-12-22"
            })
        )
        .await
        .0,
        StatusCode::OK
    );

    // Fetch populated HISP audit
    let (pop_status, body) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/investigation-plans-audit",
        Value::Null,
    )
    .await;
    assert_eq!(pop_status, StatusCode::OK);
    let raw_json = serde_json::to_string(&body).unwrap();
    assert!(!raw_json.contains("Narrativa privada secreta"));

    // Verify factual counts and separation of authorization vs consent
    assert_eq!(body["summary"]["recorded_plans"], 3);
    assert_eq!(body["summary"]["authorized_plans"], 2);
    assert_eq!(body["summary"]["awaiting_authorization_plans"], 1);
    assert_eq!(body["summary"]["guided_sessions_total"], 3);
    assert_eq!(body["summary"]["completed_sessions"], 2);
    assert_eq!(body["summary"]["active_sessions"], 1);
    assert_eq!(body["summary"]["stopped_sessions"], 0);
    assert_eq!(body["summary"]["evidence_links_total"], 1);
    assert_eq!(body["summary"]["adaptive_stopping_computed"], 0);
    assert_eq!(body["summary"]["clinical_recommendations_computed"], 0);

    // Verify strict alphabetical ordering of by_protocol, plans, and sessions
    let by_protocol = body["by_protocol"].as_array().unwrap();
    let proto_ids: Vec<&str> = by_protocol
        .iter()
        .map(|entry| entry["protocol_id"].as_str().unwrap())
        .collect();
    let mut sorted_proto_ids = proto_ids.clone();
    sorted_proto_ids.sort();
    assert_eq!(proto_ids, sorted_proto_ids);
    assert!(proto_ids.contains(&"delimitar_objetivo"));
    assert!(proto_ids.contains(&"sessao:avaliacao"));
    assert!(proto_ids.contains(&"sessao:observacao"));

    let plans = body["plans"].as_array().unwrap();
    let plan_keys: Vec<(&str, &str)> = plans
        .iter()
        .map(|entry| {
            (
                entry["protocol_id"].as_str().unwrap(),
                entry["title"].as_str().unwrap(),
            )
        })
        .collect();
    let mut sorted_plan_keys = plan_keys.clone();
    sorted_plan_keys.sort();
    assert_eq!(plan_keys, sorted_plan_keys);

    let sessions = body["sessions"].as_array().unwrap();
    let session_keys: Vec<(&str, &str)> = sessions
        .iter()
        .map(|entry| {
            (
                entry["protocol_id"].as_str().unwrap(),
                entry["started_at"].as_str().unwrap(),
            )
        })
        .collect();
    let mut sorted_session_keys = session_keys.clone();
    sorted_session_keys.sort();
    assert_eq!(session_keys, sorted_session_keys);

    // Verify authorization_state vs consent_active separation on the evaluation plan
    let eval_plan = plans
        .iter()
        .find(|entry| entry["id"] == eval_id)
        .expect("evaluation plan present");
    assert_eq!(eval_plan["authorization_state"], "aguarda_autorizacao");
    assert_eq!(eval_plan["consent_active"], true);

    // Revoking consent immediately blocks access
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    let (revoked_status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/investigation-plans-audit",
        Value::Null,
    )
    .await;
    assert_eq!(revoked_status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn evidence_digital_sources_audit_reports_provenance_revocation_links_and_abstention() {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );

    // Without active personal consent, endpoint must return 403 Forbidden.
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/digital-sources-audit",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    // Activate personal consent.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias":"Sintético HIDS","accepted":true,"consent_version":"1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // 1) Active texto_colado source with synthetic private sentinel (must never appear in audit output).
    let active_id = "11111111-1111-4111-8111-111111111111";
    let sentinel = "SentinelaPrivadaHIDS999";
    let active_payload = json!({
        "id": active_id,
        "channel": "texto_colado",
        "context": "estudo",
        "theme": "aprendizagem",
        "accepted": true,
        "consent_version": "1.0.0",
        "content": { "kind": "texto", "text": format!("{sentinel} registro descritivo de estudo\nsegunda linha sintetica") }
    });
    assert_eq!(
        local(&router, Method::POST, "/api/dpe/import", active_payload)
            .await
            .0,
        StatusCode::CREATED
    );

    // 2) Unavailable arquivo_txt source (missing_reason = 'indisponivel').
    let unavailable_id = "22222222-2222-4222-8222-222222222222";
    let unavailable_payload = json!({
        "id": unavailable_id,
        "channel": "arquivo_txt",
        "context": "trabalho",
        "theme": "projeto",
        "accepted": true,
        "consent_version": "1.0.0",
        "content": { "kind": "indisponivel" }
    });
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/dpe/import",
            unavailable_payload
        )
        .await
        .0,
        StatusCode::CREATED
    );

    // 3) Active arquivo_csv source that will be revoked.
    let revoked_id = "33333333-3333-4333-8333-333333333333";
    let revoked_payload = json!({
        "id": revoked_id,
        "channel": "arquivo_csv",
        "context": "cotidiano",
        "theme": "rotina",
        "accepted": true,
        "consent_version": "1.0.0",
        "content": { "kind": "texto", "text": "texto\n\"registro sintetico um\"\nregistro dois" }
    });
    assert_eq!(
        local(&router, Method::POST, "/api/dpe/import", revoked_payload)
            .await
            .0,
        StatusCode::CREATED
    );

    // Link active_id to two distinct Atlas nodes to verify deduplicated, alphabetical linked_targets.
    for node_id in ["rdoc-inibicao-resposta", "rdoc-controle-cognitivo"] {
        assert_eq!(
            local(
                &router,
                Method::POST,
                "/api/personal/evidence",
                json!({
                    "node_id": node_id,
                    "node_version": 1,
                    "source_id": active_id,
                    "method": "dpe",
                    "direction": "relacionada",
                    "accepted": true
                }),
            )
            .await
            .0,
            StatusCode::NO_CONTENT
        );
    }

    // Link revoked_id before revoking, then revoke it (trigger must retract its evidence link).
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({
                "node_id": "rdoc-inibicao-resposta",
                "node_version": 1,
                "source_id": revoked_id,
                "method": "dpe",
                "direction": "inconclusiva",
                "accepted": true
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            &format!("/api/dpe/sources/{revoked_id}/revoke"),
            json!({}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // Fetch HIDS audit endpoint.
    let (status, body) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/digital-sources-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["schema"],
        "hirs-ultra.evidence.digital-sources-audit/v1"
    );
    assert_eq!(
        body["inference"],
        "abstencao_sem_modelo_de_medicao_autorizado"
    );
    assert_eq!(body["independence"], "nao_estabelecida_pela_proveniencia");
    assert!(body["generated_at"].as_str().is_some_and(|s| !s.is_empty()));

    // Verify epistemic limits (zero inference / zero raw text exposure / zero ranking).
    assert_eq!(
        body["epistemic_limits"]["personality_inference_computed"],
        0
    );
    assert_eq!(body["epistemic_limits"]["sentiment_inference_computed"], 0);
    assert_eq!(body["epistemic_limits"]["lexical_scores_computed"], 0);
    assert_eq!(body["epistemic_limits"]["raw_text_exposed"], 0);
    assert_eq!(body["epistemic_limits"]["ranking_computed"], 0);
    assert!(!body.to_string().contains(sentinel));

    // Verify summary counts.
    let summary = &body["summary"];
    assert_eq!(summary["total_sources"], 3);
    assert_eq!(summary["active_sources"], 1);
    assert_eq!(summary["unavailable_sources"], 1);
    assert_eq!(summary["revoked_sources"], 1);
    assert_eq!(summary["linked_sources"], 1);
    assert_eq!(summary["unlinked_sources"], 2);
    assert_eq!(summary["total_evidence_links"], 2);
    assert_eq!(summary["distinct_channels"], 3);
    assert_eq!(summary["distinct_extractors"], 1);
    assert_eq!(summary["distinct_consent_versions"], 1);
    assert!(summary["total_characters"].as_i64().unwrap() > 0);
    assert!(summary["total_words"].as_i64().unwrap() > 0);
    assert!(summary["total_distinct_words"].as_i64().unwrap() > 0);
    assert_eq!(summary["total_nonempty_lines"], 2);

    // Verify strict alphabetical ordering of all breakdown arrays.
    for key in [
        "by_status",
        "by_channel",
        "by_context",
        "by_theme",
        "by_extractor_version",
        "by_consent_version",
    ] {
        let codes: Vec<&str> = body[key]
            .as_array()
            .unwrap()
            .iter()
            .map(|item| item["code"].as_str().unwrap())
            .collect();
        let mut sorted = codes.clone();
        sorted.sort();
        assert_eq!(
            codes, sorted,
            "breakdown {key} must be strictly alphabetical"
        );
    }

    // Verify inventory entries and cross-linkage.
    let inventory = body["inventory"].as_array().unwrap();
    assert_eq!(inventory.len(), 3);
    let active_entry = inventory.iter().find(|e| e["id"] == active_id).unwrap();
    assert_eq!(active_entry["status"], "ativa");
    assert_eq!(active_entry["channel"], "texto_colado");
    assert_eq!(active_entry["context"], "estudo");
    assert_eq!(active_entry["theme"], "aprendizagem");
    assert_eq!(active_entry["linked_evidence_count"], 2);
    assert_eq!(
        active_entry["linked_targets"],
        json!(["rdoc-controle-cognitivo", "rdoc-inibicao-resposta"])
    );

    let unavailable_entry = inventory
        .iter()
        .find(|e| e["id"] == unavailable_id)
        .unwrap();
    assert_eq!(unavailable_entry["status"], "indisponivel");
    assert_eq!(unavailable_entry["missing_reason"], "indisponivel");
    assert!(unavailable_entry["characters"].is_null());
    assert_eq!(unavailable_entry["linked_evidence_count"], 0);

    let revoked_entry = inventory.iter().find(|e| e["id"] == revoked_id).unwrap();
    assert_eq!(revoked_entry["status"], "revogada");
    assert!(revoked_entry["revoked_at"].as_str().is_some());
    assert!(revoked_entry["characters"].is_null());
    assert_eq!(revoked_entry["linked_evidence_count"], 0);
    assert_eq!(revoked_entry["linked_targets"], json!([]));
}

#[tokio::test]
async fn evidence_personal_entries_audit_reports_activity_versions_consent_alignment_links_and_abstention()
 {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );

    // Without active personal consent, endpoint must return 403 Forbidden.
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/personal-entries-audit",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    let alias_sentinel = "ApelidoPrivadoSinteticoHIPN999";
    let prior_narrative_sentinel = "NarrativaAnteriorPrivadaHIPN888";
    let active_narrative_sentinel_1 = "NarrativaVigentePrivadaHIPN777";
    let active_narrative_sentinel_2 = "NarrativaContextosPrivadaHIPN666";

    // Activate initial personal consent.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": alias_sentinel, "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // 1) Entry recorded under prior consent session (before revoke + re-accept).
    let prior_entry_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": prior_entry_id,
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "context": "estudo",
                "narrative": format!("{prior_narrative_sentinel} relato descritivo de estudo")
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    // Revoke consent and verify 403 while revoked.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/personal-entries-audit",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    // Wait briefly so SQLite's strftime('%Y-%m-%dT%H:%M:%fZ','now') strictly advances accepted_at.
    tokio::time::sleep(std::time::Duration::from_millis(25)).await;

    // Re-activate consent.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": alias_sentinel, "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // 2) Active consent entry linked to two distinct Atlas nodes.
    let active_linked_id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": active_linked_id,
                "activity_id": "trajetoria",
                "activity_version": "1.0.0",
                "context": "trabalho",
                "narrative": format!("{active_narrative_sentinel_1} relato de transicao profissional")
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    // 3) Active consent entry without declared context and unlinked.
    let active_unlinked_id = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": active_unlinked_id,
                "activity_id": "contextos",
                "activity_version": "1.0.0",
                "context": null,
                "narrative": format!("{active_narrative_sentinel_2} comparacao sintetica de contextos")
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    // Link active_linked_id (method = "caderno") to two Atlas nodes (inserted out of alphabetical order).
    for node_id in ["rdoc-inibicao-resposta", "rdoc-controle-cognitivo"] {
        assert_eq!(
            local(
                &router,
                Method::POST,
                "/api/personal/evidence",
                json!({
                    "node_id": node_id,
                    "node_version": 1,
                    "source_id": active_linked_id,
                    "method": "caderno",
                    "direction": "relacionada",
                    "accepted": true
                }),
            )
            .await
            .0,
            StatusCode::NO_CONTENT
        );
    }

    // Fetch HIPN audit endpoint.
    let (status, body) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/personal-entries-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["schema"],
        "hirs-ultra.evidence.personal-entries-audit/v1"
    );
    assert_eq!(
        body["inference"],
        "abstencao_sem_modelo_de_medicao_autorizado"
    );
    assert_eq!(body["independence"], "nao_estabelecida_pela_proveniencia");
    assert!(body["generated_at"].as_str().is_some_and(|s| !s.is_empty()));

    // Verify epistemic limits & zero exposure guardrails.
    assert_eq!(body["epistemic_limits"]["narrative_text_exposed"], 0);
    assert_eq!(body["epistemic_limits"]["alias_exposed"], 0);
    assert_eq!(
        body["epistemic_limits"]["personality_inference_computed"],
        0
    );
    assert_eq!(body["epistemic_limits"]["sentiment_inference_computed"], 0);
    assert_eq!(body["epistemic_limits"]["clinical_inference_computed"], 0);
    assert_eq!(body["epistemic_limits"]["ranking_computed"], 0);

    // Verify profile_state (never includes alias).
    assert_eq!(body["profile_state"]["active_consent_version"], "1.0.0");
    assert!(
        body["profile_state"]["active_consent_accepted_at"]
            .as_str()
            .is_some_and(|s| !s.is_empty())
    );
    assert_eq!(body["profile_state"]["consent_active"], true);
    assert!(body["profile_state"].get("alias").is_none());

    // Strict privacy check: neither narrative text nor profile alias may appear anywhere in JSON.
    let serialized = serde_json::to_string(&body).unwrap();
    assert!(!serialized.contains(alias_sentinel));
    assert!(!serialized.contains(prior_narrative_sentinel));
    assert!(!serialized.contains(active_narrative_sentinel_1));
    assert!(!serialized.contains(active_narrative_sentinel_2));
    assert!(!serialized.contains("\"narrative\""));
    assert!(!serialized.contains("\"alias\""));

    // Verify summary counts.
    assert_eq!(body["summary"]["total_entries"], 3);
    assert_eq!(body["summary"]["active_consent_entries"], 2);
    assert_eq!(body["summary"]["prior_consent_entries"], 1);
    assert_eq!(body["summary"]["linked_entries"], 1);
    assert_eq!(body["summary"]["unlinked_entries"], 2);
    assert_eq!(body["summary"]["total_evidence_links"], 2);
    assert_eq!(body["summary"]["distinct_activities"], 3);
    assert_eq!(body["summary"]["distinct_activity_versions"], 3);
    assert_eq!(body["summary"]["distinct_contexts"], 3);
    assert_eq!(body["summary"]["distinct_consent_versions"], 1);

    // Verify strict alphabetical ordering of all breakdown arrays.
    let alignment_codes: Vec<&str> = body["by_consent_alignment"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["code"].as_str().unwrap())
        .collect();
    assert_eq!(
        alignment_codes,
        vec!["consentimento_anterior", "consentimento_vigente"]
    );
    assert_eq!(body["by_consent_alignment"][0]["count"], 1);
    assert_eq!(body["by_consent_alignment"][1]["count"], 2);

    let activity_labels: Vec<&str> = body["by_activity"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["label"].as_str().unwrap())
        .collect();
    assert_eq!(
        activity_labels,
        vec![
            "Autorreflexão sobre contextos",
            "Diário de pesquisa",
            "Entrevista autobiográfica",
        ]
    );

    let activity_version_codes: Vec<&str> = body["by_activity_version"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["code"].as_str().unwrap())
        .collect();
    assert_eq!(
        activity_version_codes,
        vec!["contextos@1.0.0", "diario@1.0.0", "trajetoria@1.0.0"]
    );

    let context_codes: Vec<&str> = body["by_context"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["code"].as_str().unwrap())
        .collect();
    assert_eq!(
        context_codes,
        vec!["cotidiano", "estudo", "sem_contexto", "trabalho"]
    );
    assert_eq!(body["by_context"][0]["count"], 0);
    assert_eq!(body["by_context"][1]["count"], 1);
    assert_eq!(body["by_context"][2]["count"], 1);
    assert_eq!(body["by_context"][3]["count"], 1);

    // Verify inventory entries and deduplicated alphabetical linked_targets.
    let inventory = body["inventory"].as_array().unwrap();
    assert_eq!(inventory.len(), 3);

    let linked_item = inventory
        .iter()
        .find(|item| item["id"] == active_linked_id)
        .unwrap();
    assert_eq!(linked_item["activity_id"], "trajetoria");
    assert_eq!(linked_item["activity_version"], "1.0.0");
    assert_eq!(linked_item["context"], "trabalho");
    assert_eq!(linked_item["consent_alignment"], "consentimento_vigente");
    assert_eq!(linked_item["linked_evidence_count"], 2);
    assert_eq!(
        linked_item["linked_targets"],
        json!(["rdoc-controle-cognitivo", "rdoc-inibicao-resposta"])
    );
    assert!(linked_item.get("narrative").is_none());

    let prior_item = inventory
        .iter()
        .find(|item| item["id"] == prior_entry_id)
        .unwrap();
    assert_eq!(prior_item["consent_alignment"], "consentimento_anterior");
    assert_eq!(prior_item["linked_evidence_count"], 0);

    let unlinked_item = inventory
        .iter()
        .find(|item| item["id"] == active_unlinked_id)
        .unwrap();
    assert_eq!(unlinked_item["consent_alignment"], "consentimento_vigente");
    assert!(unlinked_item["context"].is_null());
    assert_eq!(unlinked_item["linked_evidence_count"], 0);
}

#[tokio::test]
async fn evidence_consolidated_dossier_requires_consent_and_reports_deterministic_sha256_without_pii()
 {
    let root = private_test_root();
    let router = app(
        Store::open(&root.path().join("data"), &key()).unwrap(),
        &root,
    );

    // Absent consent => 403 Forbidden.
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/consolidated-dossier",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    let alias_sentinel = "SENTINELA_HICP_APELIDO_PRIVADO_9842";
    let narrative_sentinel = "SENTINELA_HICP_NARRATIVA_PRIVADA_7719";

    // Activate profile consent.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": alias_sentinel, "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // Empty database (aside from personal_profile) => 200 OK with 12 domains & 12 tables.
    let (status_empty, body_empty) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consolidated-dossier",
        Value::Null,
    )
    .await;
    assert_eq!(status_empty, StatusCode::OK);
    assert_eq!(
        body_empty["schema"],
        "hirs-ultra.evidence.consolidated-dossier/v1"
    );
    assert_eq!(body_empty["total_domains"], 14);
    // HICG counts active consent acceptance, HISI always evaluates its 12 structural invariants,
    // HIAC always inventories the active Atlas ontology nodes, and HIAT always evaluates its 7 invariants.
    assert_eq!(body_empty["populated_domains"], 4);
    assert_eq!(body_empty["empty_domains"], 10);
    assert_eq!(body_empty["domains"].as_array().unwrap().len(), 14);
    assert_eq!(body_empty["table_counts"].as_array().unwrap().len(), 12);
    assert_eq!(body_empty["total_table_rows"], 1);
    let empty_master_sha = body_empty["master_sha256"].as_str().unwrap().to_string();
    assert_eq!(empty_master_sha.len(), 64);

    // Revoke consent => 403 Forbidden.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/consolidated-dossier",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    // Re-activate consent and populate synthetic records across multiple tables.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": alias_sentinel, "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // Personal entry with sentinel narrative.
    let entry_id = "11111111-1111-4111-8111-111111111111";
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": entry_id,
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "context": "estudo",
                "narrative": format!("{narrative_sentinel} texto confidencial nao exposivel")
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    // Link evidence to an Atlas node.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({
                "node_id": "rdoc-controle-cognitivo",
                "node_version": 1,
                "method": "caderno",
                "source_id": entry_id,
                "direction": "relacionada",
                "accepted": true
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // Digital source (HIDS).
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/dpe/import",
            json!({
                "id": "22222222-2222-4222-8222-222222222222",
                "channel": "texto_colado",
                "accepted": true,
                "context": "estudo",
                "consent_version": "1.0.0",
                "content": {
                    "kind": "texto",
                    "text": "Texto sintetico para auditoria consolidada de fontes digitais."
                }
            }),
        )
        .await
        .0,
        StatusCode::CREATED
    );

    // Two consecutive GET requests on unchanged DB state must yield identical master_sha256.
    let (status1, body1) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consolidated-dossier",
        Value::Null,
    )
    .await;
    assert_eq!(status1, StatusCode::OK);

    tokio::time::sleep(std::time::Duration::from_millis(20)).await;

    let (status2, body2) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consolidated-dossier",
        Value::Null,
    )
    .await;
    assert_eq!(status2, StatusCode::OK);

    let sha1 = body1["master_sha256"].as_str().unwrap();
    let sha2 = body2["master_sha256"].as_str().unwrap();
    assert_eq!(sha1.len(), 64);
    assert_eq!(sha1, sha2);
    assert_ne!(sha1, empty_master_sha);

    // Verify 14 sorted domains & 12 sorted table_counts.
    let domains = body1["domains"].as_array().unwrap();
    assert_eq!(domains.len(), 14);
    assert_eq!(body1["total_domains"], 14);
    let domain_keys: Vec<&str> = domains
        .iter()
        .map(|d| d["domain_key"].as_str().unwrap())
        .collect();
    assert_eq!(
        domain_keys,
        vec![
            "avaliacoes-externas",
            "calibracao",
            "cobertura",
            "cobertura-atlas-dominios",
            "cobertura-operacional",
            "conformidade-cientifica",
            "fontes-digitais",
            "governanca-consentimento",
            "integridade-estrutural",
            "planos-investigacao",
            "prontidao",
            "proveniencia",
            "registros-pessoais",
            "trajetoria",
        ]
    );

    let tables = body1["table_counts"].as_array().unwrap();
    assert_eq!(tables.len(), 12);
    let table_names: Vec<&str> = tables
        .iter()
        .map(|t| t["table_name"].as_str().unwrap())
        .collect();
    assert_eq!(
        table_names,
        vec![
            "consent_events",
            "digital_sources",
            "evidence_links",
            "hmaa_drafts",
            "hmaa_events",
            "hmaa_plan",
            "hmaa_sessions",
            "personal_entries",
            "personal_profile",
            "professional_results",
            "research_sessions",
            "runs",
        ]
    );

    let table_sum: u64 = tables
        .iter()
        .map(|t| t["row_count"].as_u64().unwrap())
        .sum();
    assert_eq!(body1["total_table_rows"].as_u64().unwrap(), table_sum);
    assert_eq!(table_sum, 4); // personal_profile + personal_entries + evidence_links + digital_sources

    // Verify specific domain counts.
    let hipn = domains
        .iter()
        .find(|d| d["domain_key"] == "registros-pessoais")
        .unwrap();
    assert_eq!(hipn["phase_code"], "HIPN");
    assert_eq!(hipn["record_count"], 1);
    assert_eq!(hipn["evidence_link_count"], 1);
    assert_eq!(hipn["has_records"], true);
    assert_eq!(hipn["domain_sha256"].as_str().unwrap().len(), 64);

    let hids = domains
        .iter()
        .find(|d| d["domain_key"] == "fontes-digitais")
        .unwrap();
    assert_eq!(hids["phase_code"], "HIDS");
    assert_eq!(hids["record_count"], 1);
    assert_eq!(hids["has_records"], true);

    // Verify integrity hygiene & zero PII leakage.
    assert_eq!(body1["integrity_hygiene"]["evidence_links_total"], 1);
    assert_eq!(body1["integrity_hygiene"]["orphan_evidence_links_count"], 0);
    assert_eq!(
        body1["integrity_hygiene"]["personal_entries_narrative_exposed"],
        false
    );
    assert_eq!(
        body1["integrity_hygiene"]["personal_profile_alias_exposed"],
        false
    );

    // HICG as the 11th domain: metadata, consent_events linkage and governance_sha256 provenance.
    let hicg = domains
        .iter()
        .find(|d| d["domain_key"] == "governanca-consentimento")
        .unwrap();
    assert_eq!(hicg["phase_code"], "HICG");
    assert_eq!(hicg["section_anchor"], "governanca-consentimento");
    assert_eq!(
        hicg["tables"],
        json!(["consent_events", "personal_profile"])
    );
    assert_eq!(hicg["evidence_link_count"], 0);
    assert_eq!(hicg["domain_sha256"].as_str().unwrap().len(), 64);
    let (_, governance) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consent-governance-audit",
        Value::Null,
    )
    .await;
    assert_eq!(hicg["source_audit_sha256"], governance["governance_sha256"]);
    assert_eq!(hicg["record_count"], governance["total_events"]);
    assert_eq!(
        hicg["revoked_or_inactive_count"],
        governance["revoked_events"]
    );
    assert_eq!(hicg["has_records"], true);
    // HISI as the 12th domain: 12 SQLCipher tables, 12 checks and structural_integrity_sha256 provenance.
    let hisi = domains
        .iter()
        .find(|d| d["domain_key"] == "integridade-estrutural")
        .unwrap();
    assert_eq!(hisi["phase_code"], "HISI");
    assert_eq!(hisi["section_anchor"], "integridade-estrutural");
    assert_eq!(hisi["tables"].as_array().unwrap().len(), 12);
    assert_eq!(hisi["evidence_link_count"], 1);
    assert_eq!(hisi["revoked_or_inactive_count"], 0);
    assert_eq!(hisi["has_records"], true);
    assert_eq!(hisi["domain_sha256"].as_str().unwrap().len(), 64);
    let (_, structural) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/structural-integrity-audit",
        Value::Null,
    )
    .await;
    assert_eq!(
        hisi["source_audit_sha256"],
        structural["structural_integrity_sha256"]
    );
    assert_eq!(hisi["record_count"], structural["total_checks"]);

    // HIAC as the 13th domain: Atlas ontological coverage map & atlas_coverage_sha256 provenance.
    let hiac = domains
        .iter()
        .find(|d| d["domain_key"] == "cobertura-atlas-dominios")
        .unwrap();
    assert_eq!(hiac["phase_code"], "HIAC");
    assert_eq!(hiac["section_anchor"], "cobertura-atlas-dominios");
    assert_eq!(hiac["tables"], json!(["evidence_links"]));
    assert_eq!(hiac["evidence_link_count"], 1);
    assert_eq!(hiac["revoked_or_inactive_count"], 0);
    assert_eq!(hiac["has_records"], true);
    assert_eq!(hiac["domain_sha256"].as_str().unwrap().len(), 64);
    let (_, atlas_cov) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/atlas-domain-coverage",
        Value::Null,
    )
    .await;
    assert_eq!(
        hiac["source_audit_sha256"],
        atlas_cov["atlas_coverage_sha256"]
    );
    assert_eq!(
        hiac["record_count"],
        atlas_cov["summary"]["total_atlas_nodes"]
    );
    assert_eq!(atlas_cov["summary"]["consolidated_domains_total"], 12);

    // HIAT as the 14th domain: descriptive invariant statuses/counts of the compliance attestation,
    // sealed by a non-circular projection digest (never attestation_sha256, which depends on master_sha256).
    let hiat = domains
        .iter()
        .find(|d| d["domain_key"] == "conformidade-cientifica")
        .unwrap();
    assert_eq!(hiat["phase_code"], "HIAT");
    assert_eq!(hiat["section_anchor"], "conformidade-cientifica");
    assert_eq!(hiat["tables"].as_array().unwrap().len(), 12);
    assert_eq!(hiat["has_records"], true);
    assert_eq!(
        hiat["redacted_fields"],
        json!(["personal_entries.narrative", "personal_profile.alias"])
    );
    assert!(hiat["earliest_recorded_at"].is_null());
    assert!(hiat["latest_recorded_at"].is_null());
    let (_, attestation) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/compliance-attestation",
        Value::Null,
    )
    .await;
    assert_eq!(
        attestation["source_digests"]["master_sha256"],
        body1["master_sha256"]
    );
    assert_eq!(
        hiat["record_count"],
        attestation["summary"]["total_invariants"]
    );
    assert_eq!(hiat["record_count"], 7);
    assert_eq!(
        hiat["evidence_link_count"],
        attestation["summary"]["met_count"]
    );
    assert_eq!(
        hiat["revoked_or_inactive_count"],
        attestation["summary"]["pending_count"]
    );
    let hiat_source = hiat["source_audit_sha256"].as_str().unwrap().to_string();
    assert_eq!(hiat_source.len(), 64);
    assert_ne!(
        hiat_source,
        attestation["integrity"]["attestation_sha256"]
            .as_str()
            .unwrap()
    );
    // The projection recomputed from the live attestation (already on the 14-domain view) must match.
    let projection = compliance_domain_projection_for_test(&attestation);
    assert_eq!(
        hiat_source,
        crate::storage::evidence::sha256_hex_for_test(&serde_json::to_vec(&projection).unwrap())
    );
    let completeness = projection["invariants"]
        .as_array()
        .unwrap()
        .iter()
        .find(|i| i["invariant_id"] == "multidomain_cryptographic_completeness")
        .unwrap();
    assert_eq!(completeness["observed_counts"]["domains_total"], 14);
    assert_eq!(completeness["status"], "atendido");
    // The projection never carries source digests, generated_at or attestation_sha256.
    let projection_text = serde_json::to_string(&projection).unwrap();
    assert!(!projection_text.contains(body1["master_sha256"].as_str().unwrap()));
    assert!(projection.get("source_digests").is_none());
    assert!(projection.get("integrity").is_none());
    assert!(!projection_text.contains("generated_at"));

    for domain in domains {
        if domain["phase_code"] != "HICG"
            && domain["phase_code"] != "HISI"
            && domain["phase_code"] != "HIAC"
            && domain["phase_code"] != "HIAT"
        {
            assert!(domain["source_audit_sha256"].is_null());
        }
    }
    let master_before_consent_change = body1["master_sha256"].as_str().unwrap().to_string();
    let hicg_sha_before = hicg["domain_sha256"].as_str().unwrap().to_string();
    let hisi_sha_before = hisi["domain_sha256"].as_str().unwrap().to_string();
    let hiac_sha_before = hiac["domain_sha256"].as_str().unwrap().to_string();

    // Recording a laboratory protocol consent event changes governance_sha256,
    // the HICG domain digest and, deterministically, the master digest.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/consent",
            json!({"accepted": true, "protocol_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    let (_, body_after) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consolidated-dossier",
        Value::Null,
    )
    .await;
    let (_, governance_after) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consent-governance-audit",
        Value::Null,
    )
    .await;
    let hicg_after = body_after["domains"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["domain_key"] == "governanca-consentimento")
        .unwrap()
        .clone();
    assert_ne!(
        governance_after["governance_sha256"],
        governance["governance_sha256"]
    );
    assert_eq!(
        hicg_after["source_audit_sha256"],
        governance_after["governance_sha256"]
    );
    assert_ne!(
        hicg_after["domain_sha256"].as_str().unwrap(),
        hicg_sha_before
    );
    assert_ne!(
        body_after["master_sha256"].as_str().unwrap(),
        master_before_consent_change
    );
    let (_, body_after_repeat) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consolidated-dossier",
        Value::Null,
    )
    .await;
    let (_, structural_after) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/structural-integrity-audit",
        Value::Null,
    )
    .await;
    let hisi_after = body_after["domains"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["domain_key"] == "integridade-estrutural")
        .unwrap()
        .clone();
    assert_eq!(
        hisi_after["source_audit_sha256"],
        structural_after["structural_integrity_sha256"]
    );
    assert_ne!(
        hisi_after["domain_sha256"].as_str().unwrap(),
        hisi_sha_before
    );
    let (_, atlas_after) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/atlas-domain-coverage",
        Value::Null,
    )
    .await;
    let hiac_after = body_after["domains"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["domain_key"] == "cobertura-atlas-dominios")
        .unwrap()
        .clone();
    assert_eq!(
        hiac_after["source_audit_sha256"],
        atlas_after["atlas_coverage_sha256"]
    );
    assert_ne!(
        hiac_after["domain_sha256"].as_str().unwrap(),
        hiac_sha_before
    );
    assert_eq!(
        body_after_repeat["master_sha256"],
        body_after["master_sha256"]
    );
    assert_eq!(body_after_repeat["domains"].as_array().unwrap().len(), 14);

    let raw_json = serde_json::to_string(&body1).unwrap();
    assert!(!raw_json.contains(alias_sentinel));
    assert!(!raw_json.contains(narrative_sentinel));
    let raw_after = serde_json::to_string(&body_after).unwrap();
    assert!(!raw_after.contains(alias_sentinel));
    assert!(!raw_after.contains(narrative_sentinel));

    // Verify explicit abstention notice.
    let abstention = body1["abstention"].as_str().unwrap();
    assert!(abstention.contains("abstenção explícita de inferência conjunta"));
    assert!(abstention.contains("nunca representa escore composto"));
}

#[tokio::test]
async fn evidence_consent_governance_audit_requires_consent_and_tracks_versions_and_revocations() {
    let root = private_test_root();
    let data_dir = root.path().join("data");
    let router = app(Store::open(&data_dir, &key()).unwrap(), &root);

    // 1) Without personal consent => 403 Forbidden.
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/consent-governance-audit",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    let sentinel_alias = "SENTINELA_HICG_APELIDO_987654";
    let sentinel_narrative = "SENTINELA_HICG_NARRATIVA_123456";

    // 2) Activate personal consent and add an entry with secret narrative to verify zero PII leakage.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": sentinel_alias, "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": "44444444-4444-4444-8444-444444444444",
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "narrative": sentinel_narrative
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    // Record protocol consent grant, then revocation via /api/consent.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/consent",
            json!({"protocol_version": PROTOCOL_VERSION, "accepted": true}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/consent",
            json!({"protocol_version": PROTOCOL_VERSION, "accepted": false}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // Insert an historical version grant directly in consent_events to exercise multi-version aggregation.
    {
        let conn = open_keyed_connection(
            &data_dir.join("hirs.sqlite3"),
            &key(),
            rusqlite::OpenFlags::default(),
        )
        .unwrap();
        conn.execute(
            "INSERT INTO consent_events(protocol_version, action, occurred_at) VALUES ('0.9.0-historico', 'aceito', '2026-01-01T00:00:00.000Z')",
            [],
        )
        .unwrap();
    }

    // 3) First GET => 200 OK.
    let (status1, body1) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consent-governance-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status1, StatusCode::OK);
    let raw1 = body1.to_string();
    assert!(!raw1.contains(sentinel_alias));
    assert!(!raw1.contains(sentinel_narrative));

    // 4) Second consecutive GET => exact same deterministic governance_sha256.
    let (status2, body2) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consent-governance-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status2, StatusCode::OK);

    assert_eq!(
        body1["schema"],
        "hirs-ultra.evidence.consent-governance-audit/v1"
    );
    assert_eq!(body1["governance_sha256"].as_str().unwrap().len(), 64);
    assert_eq!(body1["governance_sha256"], body2["governance_sha256"]);

    // Verify exact counts across consent_events (3 rows) + personal_profile (1 active event) = 4 total events.
    assert_eq!(body1["consent_events_table_rows"], 3);
    assert_eq!(body1["total_events"], 4);
    assert_eq!(body1["distinct_scopes"], 2);
    assert_eq!(body1["distinct_versions"], 2);
    assert_eq!(body1["granted_events"], 3);
    assert_eq!(body1["revoked_events"], 1);
    assert_eq!(body1["active_scopes_count"], 1);
    assert_eq!(body1["revoked_scopes_count"], 1);
    assert_eq!(body1["earliest_event_at"], "2026-01-01T00:00:00.000Z");
    assert!(body1["latest_event_at"].as_str().is_some());

    // Verify by_scope breakdown.
    let by_scope = body1["by_scope"].as_array().unwrap();
    assert_eq!(by_scope.len(), 2);
    let pessoal = by_scope
        .iter()
        .find(|s| s["scope"] == "pesquisa_pessoal")
        .unwrap();
    assert_eq!(pessoal["current_status"], "ativo");
    assert_eq!(pessoal["total_events"], 1);
    assert_eq!(pessoal["granted_count"], 1);
    assert_eq!(pessoal["revoked_count"], 0);
    assert_eq!(pessoal["latest_version"], "1.0.0");

    let protocolo = by_scope
        .iter()
        .find(|s| s["scope"] == "protocolo_laboratorio")
        .unwrap();
    assert_eq!(protocolo["current_status"], "revogado");
    assert_eq!(protocolo["total_events"], 3);
    assert_eq!(protocolo["granted_count"], 2);
    assert_eq!(protocolo["revoked_count"], 1);
    assert_eq!(protocolo["latest_version"], PROTOCOL_VERSION);
    assert_eq!(protocolo["versions_seen"].as_array().unwrap().len(), 2);

    // Verify by_version breakdown.
    let by_version = body1["by_version"].as_array().unwrap();
    assert_eq!(by_version.len(), 2);
    let hist = by_version
        .iter()
        .find(|v| v["version"] == "0.9.0-historico")
        .unwrap();
    assert_eq!(hist["total_events"], 1);
    assert_eq!(hist["granted_count"], 1);
    assert_eq!(hist["revoked_count"], 0);

    // Verify chronological events list & explicit abstention.
    let events = body1["events"].as_array().unwrap();
    assert_eq!(events.len(), 4);
    assert_eq!(events[0]["version"], "0.9.0-historico");
    assert_eq!(events[0]["action"], "aceito");
    assert!(
        body1["abstention"]
            .as_str()
            .unwrap()
            .contains("Abstenção explícita")
    );

    // 5) Revoking personal consent => 403 Forbidden again.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", json!({}))
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/consent-governance-audit",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn evidence_consolidated_dossier_verify_enforces_consent_detects_tampering_and_diffs_live_state()
 {
    let root = private_test_root();
    let data_dir = root.path().join("data");
    let router = app(Store::open(&data_dir, &key()).unwrap(), &root);

    let minimal_payload = json!({
        "schema": "hirs-ultra.evidence.consolidated-dossier/v1",
        "master_sha256": "0000000000000000000000000000000000000000000000000000000000000000",
        "table_counts": [],
        "integrity_hygiene": {
            "active_consent_events": 0,
            "revoked_consent_events": 0,
            "evidence_links_total": 0,
            "orphan_evidence_links_count": 0,
            "personal_entries_narrative_exposed": false,
            "personal_profile_alias_exposed": false
        },
        "domains": []
    });

    // 1) Without personal consent => 403 Forbidden.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence/consolidated-dossier/verify",
            minimal_payload.clone(),
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    let sentinel_alias = "SENTINELA_HIVC_APELIDO_771122";
    let sentinel_narrative = "SENTINELA_HIVC_NARRATIVA_882233";

    // 2) Activate personal consent and add an entry with sentinel values to verify zero PII leakage.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": sentinel_alias, "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": "55555555-5555-4555-8555-555555555555",
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "narrative": sentinel_narrative
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    // 3) Fetch live consolidated dossier and self-verify it.
    let (status, snapshot) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consolidated-dossier",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (verify_status, verify_body) = local(
        &router,
        Method::POST,
        "/api/personal/evidence/consolidated-dossier/verify",
        snapshot.clone(),
    )
    .await;
    assert_eq!(verify_status, StatusCode::OK);
    assert_eq!(
        verify_body["schema"],
        "hirs-ultra.evidence.consolidated-dossier-verification/v1"
    );
    assert_eq!(verify_body["self_integrity_valid"], true);
    assert_eq!(verify_body["master_sha256_valid"], true);
    assert_eq!(verify_body["all_domain_hashes_valid"], true);
    assert_eq!(verify_body["privacy_guards_intact"], true);
    assert_eq!(verify_body["matches_live_master_sha256"], true);
    assert_eq!(verify_body["domains_unchanged_count"], 14);
    assert_eq!(verify_body["domains_modified_count"], 0);
    assert_eq!(verify_body["tables_unchanged_count"], 12);
    assert_eq!(verify_body["tables_modified_count"], 0);
    assert_eq!(verify_body["hygiene_diff"]["changed"], false);

    let raw_verify = verify_body.to_string();
    assert!(!raw_verify.contains(sentinel_alias));
    assert!(!raw_verify.contains(sentinel_narrative));
    let abstention = verify_body["abstention"].as_str().unwrap();
    assert!(abstention.contains("abstenção explícita de inferência conjunta"));
    assert!(abstention.contains("escore composto"));

    // 4) UI-exported bundle shape (hirs-ultra.analysis.consolidated-dossier/v1) is also verified cleanly.
    let ui_bundle = json!({
        "schema": "hirs-ultra.analysis.consolidated-dossier/v1",
        "exported_at": "2026-12-27T16:00:00Z",
        "provenance": {
            "source_schema": snapshot["schema"],
            "master_sha256": snapshot["master_sha256"],
            "generated_at": snapshot["generated_at"]
        },
        "table_counts": snapshot["table_counts"],
        "integrity_hygiene": snapshot["integrity_hygiene"],
        "domains": snapshot["domains"]
    });
    let (ui_status, ui_verify) = local(
        &router,
        Method::POST,
        "/api/personal/evidence/consolidated-dossier/verify",
        ui_bundle,
    )
    .await;
    assert_eq!(ui_status, StatusCode::OK);
    assert_eq!(ui_verify["self_integrity_valid"], true);
    assert_eq!(ui_verify["matches_live_master_sha256"], true);

    // 5) Tamper detection: alter record_count of registros-pessoais without updating hashes.
    let mut tampered = snapshot.clone();
    let domains_mut = tampered["domains"].as_array_mut().unwrap();
    let hipn_domain = domains_mut
        .iter_mut()
        .find(|d| d["domain_key"] == "registros-pessoais")
        .unwrap();
    hipn_domain["record_count"] = json!(99);

    let (tamper_status, tamper_body) = local(
        &router,
        Method::POST,
        "/api/personal/evidence/consolidated-dossier/verify",
        tampered,
    )
    .await;
    assert_eq!(tamper_status, StatusCode::OK);
    assert_eq!(tamper_body["self_integrity_valid"], false);
    assert_eq!(tamper_body["all_domain_hashes_valid"], false);
    assert_eq!(tamper_body["master_sha256_valid"], false);
    assert_eq!(tamper_body["matches_live_master_sha256"], false);
    let hipn_diff = tamper_body["domain_diffs"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["domain_key"] == "registros-pessoais")
        .unwrap();
    assert_eq!(hipn_diff["domain_sha256_valid"], false);
    assert_eq!(hipn_diff["status"], "modified");

    // 5b) Tamper detection on HISI source_audit_sha256 without updating hashes.
    let mut tampered_hisi = snapshot.clone();
    let hisi_mut = tampered_hisi["domains"]
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|d| d["domain_key"] == "integridade-estrutural")
        .unwrap();
    hisi_mut["source_audit_sha256"] = json!("0".repeat(64));
    let (hisi_tamper_status, hisi_tamper_body) = local(
        &router,
        Method::POST,
        "/api/personal/evidence/consolidated-dossier/verify",
        tampered_hisi,
    )
    .await;
    assert_eq!(hisi_tamper_status, StatusCode::OK);
    assert_eq!(hisi_tamper_body["self_integrity_valid"], false);
    assert_eq!(hisi_tamper_body["all_domain_hashes_valid"], false);
    assert_eq!(hisi_tamper_body["master_sha256_valid"], false);
    let hisi_tamper_diff = hisi_tamper_body["domain_diffs"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["domain_key"] == "integridade-estrutural")
        .unwrap();
    assert_eq!(hisi_tamper_diff["domain_sha256_valid"], false);
    assert_eq!(hisi_tamper_diff["source_audit_sha256_changed"], true);

    // 5c) Tamper detection on HIAC source_audit_sha256 without updating hashes.
    let mut tampered_hiac = snapshot.clone();
    let hiac_mut = tampered_hiac["domains"]
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|d| d["domain_key"] == "cobertura-atlas-dominios")
        .unwrap();
    hiac_mut["source_audit_sha256"] = json!("0".repeat(64));
    let (hiac_tamper_status, hiac_tamper_body) = local(
        &router,
        Method::POST,
        "/api/personal/evidence/consolidated-dossier/verify",
        tampered_hiac,
    )
    .await;
    assert_eq!(hiac_tamper_status, StatusCode::OK);
    assert_eq!(hiac_tamper_body["self_integrity_valid"], false);
    assert_eq!(hiac_tamper_body["all_domain_hashes_valid"], false);
    assert_eq!(hiac_tamper_body["master_sha256_valid"], false);
    let hiac_tamper_diff = hiac_tamper_body["domain_diffs"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["domain_key"] == "cobertura-atlas-dominios")
        .unwrap();
    assert_eq!(hiac_tamper_diff["domain_sha256_valid"], false);
    assert_eq!(hiac_tamper_diff["source_audit_sha256_changed"], true);

    // 6) Live structural diff: add a second personal entry, then verify the earlier valid snapshot.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": "66666666-6666-4666-8666-666666666666",
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "narrative": "Segundo registro descritivo para teste de diff estrutural."
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    let (diff_status, diff_body) = local(
        &router,
        Method::POST,
        "/api/personal/evidence/consolidated-dossier/verify",
        snapshot.clone(),
    )
    .await;
    assert_eq!(diff_status, StatusCode::OK);
    assert_eq!(diff_body["self_integrity_valid"], true);
    assert_eq!(diff_body["master_sha256_valid"], true);
    assert_eq!(diff_body["all_domain_hashes_valid"], true);
    assert_eq!(diff_body["matches_live_master_sha256"], false);
    assert!(diff_body["domains_modified_count"].as_u64().unwrap() >= 1);
    let live_hipn_diff = diff_body["domain_diffs"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["domain_key"] == "registros-pessoais")
        .unwrap();
    assert_eq!(live_hipn_diff["status"], "modified");
    assert_eq!(live_hipn_diff["record_count_delta"], 1);
    let live_hisi_diff = diff_body["domain_diffs"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["domain_key"] == "integridade-estrutural")
        .unwrap();
    assert_eq!(live_hisi_diff["status"], "modified");
    assert_eq!(live_hisi_diff["source_audit_sha256_changed"], true);
    let live_hiac_diff = diff_body["domain_diffs"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["domain_key"] == "cobertura-atlas-dominios")
        .unwrap();
    assert_eq!(live_hiac_diff["status"], "modified");
    assert_eq!(live_hiac_diff["source_audit_sha256_changed"], true);
    let personal_table_diff = diff_body["table_diffs"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["table_name"] == "personal_entries")
        .unwrap();
    assert_eq!(personal_table_diff["row_delta"], 1);
    assert_eq!(personal_table_diff["changed"], true);

    // 7) Unsupported schema => 422 Unprocessable Entity.
    let mut bad_schema = snapshot.clone();
    bad_schema["schema"] = json!("hirs-ultra.unknown/v99");
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence/consolidated-dossier/verify",
            bad_schema,
        )
        .await
        .0,
        StatusCode::UNPROCESSABLE_ENTITY
    );

    // 8) Post-revocation => 403 Forbidden.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", Value::Null,)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence/consolidated-dossier/verify",
            snapshot,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn evidence_structural_integrity_audit_checks_invariants_findings_privacy_and_revocation() {
    let root = private_test_root();
    let data_dir = root.path().join("data");
    let router = app(Store::open(&data_dir, &key()).unwrap(), &root);

    // 1) Pre-consent => 403 Forbidden.
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/structural-integrity-audit",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    let sentinel_alias = "SENTINELA_HISI_APELIDO_771122";
    let sentinel_narrative = "SENTINELA_HISI_NARRATIVA_883344";

    // 2) Activate personal consent and populate clean records.
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": sentinel_alias, "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/consent",
            json!({"protocol_version": PROTOCOL_VERSION, "accepted": true}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": "55555555-5555-4555-8555-555555555555",
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "narrative": sentinel_narrative
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    // 3) Clean state GET => 200 OK, zero findings, deterministic SHA-256, zero PII leakage.
    let (status1, body1) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/structural-integrity-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status1, StatusCode::OK);
    let raw1 = body1.to_string();
    assert!(!raw1.contains(sentinel_alias));
    assert!(!raw1.contains(sentinel_narrative));
    assert_eq!(
        body1["schema"],
        "hirs-ultra.evidence.structural-integrity-audit/v1"
    );
    assert_eq!(body1["tables_covered_count"], 12);
    assert_eq!(body1["personal_entries_narrative_read"], false);
    assert_eq!(body1["personal_profile_alias_read"], false);
    assert_eq!(body1["checks_with_findings"], 0);
    assert_eq!(body1["total_findings_count"], 0);

    let sha1 = body1["structural_integrity_sha256"]
        .as_str()
        .expect("sha256 string");
    assert_eq!(sha1.len(), 64);

    let (status2, body2) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/structural-integrity-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status2, StatusCode::OK);
    assert_eq!(body2["structural_integrity_sha256"], sha1);

    let abstention = body1["abstention"].as_str().unwrap();
    assert!(abstention.contains("Abstenção explícita de inferência conjunta"));
    assert!(abstention.contains("nunca") || abstention.contains("Nenhum resultado"));

    // 4) Inject synthetic structural anomalies directly via SQLCipher to verify detection:
    //    (a) orphan evidence_link with unknown ontology node_id and missing source_id
    //    (b) research_session with inverted closed_at < created_at
    //    (c) personal_entry timestamped before earliest consent event
    {
        let conn = open_keyed_connection(
            &data_dir.join("hirs.sqlite3"),
            &key(),
            rusqlite::OpenFlags::default(),
        )
        .unwrap();
        conn.execute(
            "INSERT INTO evidence_links(id, profile_id, node_id, node_version, method, source_id, direction, linked_at, consent_version, consent_accepted_at)
             VALUES ('66666666-6666-4666-8666-666666666666', 1, 'no_inexistente_hisi', 99, 'caderno', 'fonte-inexistente-hisi', 'relacionada', '2026-06-01T12:00:00.000Z', '1.0.0', '2026-06-01T12:00:00.000Z')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO research_sessions(id, profile_id, kind, title, status, created_at, closed_at)
             VALUES ('77777777-7777-4777-8777-777777777777', 1, 'observacao', 'Sessao invertida sintetica', 'encerrada', '2026-06-02T12:00:00.000Z', '2026-06-01T12:00:00.000Z')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO personal_entries(id, profile_id, activity_id, activity_version, consent_version, consent_accepted_at, narrative, recorded_at)
             VALUES ('88888888-8888-4888-8888-888888888888', 1, 'diario', '1.0.0', '1.0.0', '2026-06-01T12:00:00.000Z', 'Texto sintetico pre-consentimento', '2020-01-01T00:00:00.000Z')",
            [],
        )
        .unwrap();
    }

    let (status3, body3) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/structural-integrity-audit",
        Value::Null,
    )
    .await;
    assert_eq!(status3, StatusCode::OK);
    let raw3 = body3.to_string();
    assert!(!raw3.contains(sentinel_alias));
    assert!(!raw3.contains(sentinel_narrative));
    assert!(!raw3.contains("Texto sintetico pre-consentimento"));

    let sha3 = body3["structural_integrity_sha256"].as_str().unwrap();
    assert_ne!(sha3, sha1);
    assert!(body3["checks_with_findings"].as_u64().unwrap() >= 4);
    assert!(body3["total_findings_count"].as_u64().unwrap() >= 4);

    let checks = body3["checks"].as_array().unwrap();
    let find_check = |key: &str| {
        checks
            .iter()
            .find(|c| c["check_key"] == key)
            .unwrap_or_else(|| panic!("missing check {key}"))
    };
    assert_eq!(
        find_check("ref_evidence_links_targets")["status"],
        "finding"
    );
    assert_eq!(find_check("ref_evidence_links_targets")["finding_count"], 1);
    assert_eq!(
        find_check("ref_evidence_links_ontology_nodes")["status"],
        "finding"
    );
    assert_eq!(
        find_check("ref_evidence_links_ontology_nodes")["finding_count"],
        1
    );
    assert_eq!(find_check("temp_inverted_timestamps")["status"], "finding");
    assert_eq!(find_check("temp_inverted_timestamps")["finding_count"], 1);
    assert_eq!(
        find_check("temp_observations_before_earliest_consent")["status"],
        "finding"
    );
    assert!(
        find_check("temp_observations_before_earliest_consent")["finding_count"]
            .as_u64()
            .unwrap()
            >= 1
    );
    assert_eq!(
        find_check("priv_no_narrative_or_alias_queried")["status"],
        "ok"
    );

    // 5) Post-revocation => 403 Forbidden.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/structural-integrity-audit",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn evidence_atlas_domain_coverage_reports_perspectives_nodes_domain_bridge_sha256_and_privacy()
 {
    let root = private_test_root();
    let data_dir = root.path().join("data");
    let router = app(Store::open(&data_dir, &key()).unwrap(), &root);

    // 1) Pre-consent => 403 Forbidden.
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/atlas-domain-coverage",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    let sentinel_alias = "SENTINELA_HIAC_APELIDO_992211";
    let sentinel_narrative = "SENTINELA_HIAC_NARRATIVA_664433";
    let entry_id = "66666666-6666-4666-8666-666666666666";

    // 2) Activate personal consent and create one personal entry (no links yet).
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": sentinel_alias, "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": entry_id,
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "narrative": sentinel_narrative
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    // 3) Empty-links state => 200 OK, 50 perspectives, 0 linked nodes, 12 domains, deterministic SHA-256, zero PII.
    let (status1, body1) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/atlas-domain-coverage",
        Value::Null,
    )
    .await;
    assert_eq!(status1, StatusCode::OK);
    let raw1 = body1.to_string();
    assert!(!raw1.contains(sentinel_alias));
    assert!(!raw1.contains(sentinel_narrative));
    assert_eq!(
        body1["schema"],
        "hirs-ultra.evidence.atlas-domain-coverage/v1"
    );
    assert_eq!(
        body1["privacy_hygiene"]["personal_entries_narrative_read"],
        false
    );
    assert_eq!(
        body1["privacy_hygiene"]["personal_profile_alias_read"],
        false
    );

    let total_persp = body1["summary"]["total_atlas_perspectives"]
        .as_u64()
        .unwrap();
    let total_nodes = body1["summary"]["total_atlas_nodes"].as_u64().unwrap();
    assert_eq!(total_persp, 50);
    assert!(total_nodes > 4000);
    assert_eq!(body1["summary"]["perspectives_with_links"], 0);
    assert_eq!(body1["summary"]["perspectives_without_links"], total_persp);
    assert_eq!(body1["summary"]["nodes_with_links"], 0);
    assert_eq!(body1["summary"]["nodes_without_links"], total_nodes);
    assert_eq!(body1["summary"]["total_evidence_links"], 0);
    assert_eq!(body1["summary"]["distinct_source_methods_linked"], 0);
    assert_eq!(body1["summary"]["consolidated_domains_total"], 12);
    assert_eq!(body1["perspectives"].as_array().unwrap().len(), 50);
    assert_eq!(body1["nodes"].as_array().unwrap().len() as u64, total_nodes);
    assert_eq!(body1["domain_bridge"].as_array().unwrap().len(), 12);

    let sha1 = body1["atlas_coverage_sha256"].as_str().expect("sha256");
    assert_eq!(sha1.len(), 64);
    let (status2, body2) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/atlas-domain-coverage",
        Value::Null,
    )
    .await;
    assert_eq!(status2, StatusCode::OK);
    assert_eq!(body2["atlas_coverage_sha256"], sha1);

    // 4) Link the personal entry to a live Atlas node ("bem-estar-mental" in macro-45).
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({
                "node_id": "bem-estar-mental",
                "node_version": 1,
                "method": "caderno",
                "source_id": entry_id,
                "direction": "relacionada",
                "accepted": true
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    let (status3, body3) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/atlas-domain-coverage",
        Value::Null,
    )
    .await;
    assert_eq!(status3, StatusCode::OK);
    let raw3 = body3.to_string();
    assert!(!raw3.contains(sentinel_alias));
    assert!(!raw3.contains(sentinel_narrative));
    assert_eq!(body3["summary"]["perspectives_with_links"], 1);
    assert_eq!(
        body3["summary"]["perspectives_without_links"],
        total_persp - 1
    );
    assert_eq!(body3["summary"]["nodes_with_links"], 1);
    assert_eq!(body3["summary"]["nodes_without_links"], total_nodes - 1);
    assert_eq!(body3["summary"]["total_evidence_links"], 1);
    assert_eq!(body3["summary"]["distinct_source_methods_linked"], 1);

    let linked_node = body3["nodes"]
        .as_array()
        .unwrap()
        .iter()
        .find(|n| n["node_id"] == "bem-estar-mental")
        .expect("bem-estar-mental node");
    assert_eq!(linked_node["perspective_key"], "macro-45");
    assert_eq!(linked_node["evidence_link_count"], 1);
    assert_eq!(linked_node["has_links"], true);
    assert_eq!(linked_node["coverage_status"], "com_vinculos");
    assert_eq!(linked_node["distinct_methods"], json!(["caderno"]));

    let macro45 = body3["perspectives"]
        .as_array()
        .unwrap()
        .iter()
        .find(|p| p["perspective_key"] == "macro-45")
        .expect("macro-45 perspective");
    assert_eq!(macro45["nodes_with_links"], 1);
    assert_eq!(macro45["evidence_link_count"], 1);
    assert_eq!(macro45["distinct_methods"], json!(["caderno"]));
    let related = macro45["related_domain_codes"].as_array().unwrap();
    assert!(related.iter().any(|c| c == "HIPN"));
    assert!(related.iter().any(|c| c == "HIAV"));
    assert!(!related.iter().any(|c| c == "HICG"));

    let hipn_bridge = body3["domain_bridge"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["phase_code"] == "HIPN")
        .expect("HIPN bridge");
    assert_eq!(hipn_bridge["covered_perspectives"], json!(["macro-45"]));
    let hicg_bridge = body3["domain_bridge"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["phase_code"] == "HICG")
        .expect("HICG bridge");
    assert_eq!(hicg_bridge["covered_perspectives"], json!([]));

    let sha3 = body3["atlas_coverage_sha256"].as_str().expect("sha3");
    assert_ne!(sha3, sha1);

    // 5) Post-revocation => 403 Forbidden.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/atlas-domain-coverage",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn evidence_archival_dossier_manifest_requires_consent_computes_deterministic_manifest_sha256_and_protects_pii()
 {
    let root = private_test_root();
    let data_dir = root.path().join("data");
    let router = app(Store::open(&data_dir, &key()).unwrap(), &root);

    // 1) Pre-consent => 403 Forbidden.
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/archival-dossier-manifest",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    // 2) Active consent with PII sentinels (alias & narrative must never appear in manifest).
    let alias_sentinel = "SENTINELA_HIAE_HTTP_APELIDO_7171";
    let narrative_sentinel = "SENTINELA_HIAE_HTTP_NARRATIVA_8282";
    let entry_id = "88888888-8888-4888-8888-888888888888";
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({"alias": alias_sentinel, "accepted": true, "consent_version": "1.0.0"}),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": entry_id,
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "narrative": narrative_sentinel
            }),
        )
        .await
        .0,
        StatusCode::OK
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({
                "node_id": "bem-estar-mental",
                "node_version": 1,
                "method": "caderno",
                "source_id": entry_id,
                "direction": "relacionada",
                "accepted": true
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // 3) Fetch archival manifest twice => deterministic manifest_sha256, 14 domains, 12 tables, 4 component digests.
    let (s1, m1) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/archival-dossier-manifest",
        Value::Null,
    )
    .await;
    assert_eq!(s1, StatusCode::OK);
    let (s2, m2) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/archival-dossier-manifest",
        Value::Null,
    )
    .await;
    assert_eq!(s2, StatusCode::OK);

    assert_eq!(m1["version"], "1.0.0");
    assert_eq!(
        m1["schema"],
        "hirs-ultra.evidence.archival-dossier-manifest/v1"
    );
    assert_eq!(m1["total_domains"], 14);
    assert_eq!(m1["total_tables"], 12);
    assert_eq!(m1["domains"].as_array().unwrap().len(), 14);
    assert_eq!(m1["table_counts"].as_array().unwrap().len(), 12);
    assert_eq!(
        m1["privacy_guarantees"]["personal_entries_narrative_read"],
        false
    );
    assert_eq!(
        m1["privacy_guarantees"]["personal_profile_alias_read"],
        false
    );
    assert_eq!(
        m1["privacy_guarantees"]["redacted_fields"],
        json!(["personal_entries.narrative", "personal_profile.alias"])
    );

    let manifest_sha_1 = m1["manifest_sha256"].as_str().expect("manifest_sha256");
    let manifest_sha_2 = m2["manifest_sha256"].as_str().expect("manifest_sha256 2");
    assert_eq!(manifest_sha_1.len(), 64);
    assert_eq!(manifest_sha_1, manifest_sha_2);

    // Cross-check 4 component digests against live endpoints.
    let (_, dossier) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consolidated-dossier",
        Value::Null,
    )
    .await;
    let (_, gov) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/consent-governance-audit",
        Value::Null,
    )
    .await;
    let (_, hisi) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/structural-integrity-audit",
        Value::Null,
    )
    .await;
    let (_, hiac) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/atlas-domain-coverage",
        Value::Null,
    )
    .await;

    let components = m1["component_digests"]
        .as_array()
        .expect("component_digests");
    assert_eq!(components.len(), 4);
    assert_eq!(
        components[0]["component_key"],
        "consolidated_dossier_master"
    );
    assert_eq!(components[0]["phase_code"], "HICP");
    assert_eq!(components[0]["sha256"], dossier["master_sha256"]);
    assert_eq!(components[1]["component_key"], "hicg_governance");
    assert_eq!(components[1]["phase_code"], "HICG");
    assert_eq!(components[1]["sha256"], gov["governance_sha256"]);
    assert_eq!(components[2]["component_key"], "hisi_structural_integrity");
    assert_eq!(components[2]["phase_code"], "HISI");
    assert_eq!(components[2]["sha256"], hisi["structural_integrity_sha256"]);
    assert_eq!(components[3]["component_key"], "hiac_atlas_coverage");
    assert_eq!(components[3]["phase_code"], "HIAC");
    assert_eq!(components[3]["sha256"], hiac["atlas_coverage_sha256"]);

    let serialized = serde_json::to_string(&m1).expect("serialize m1");
    assert!(!serialized.contains(alias_sentinel));
    assert!(!serialized.contains(narrative_sentinel));
    assert!(m1["abstention"].as_str().unwrap().contains("abstenção"));

    // 4) Post-revocation => 403 Forbidden.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/archival-dossier-manifest",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn evidence_reproducibility_bundle_requires_consent_computes_canonical_bundle_sha256_and_protects_pii()
 {
    let root = private_test_root();
    let data_dir = root.path().join("data");
    let router = app(Store::open(&data_dir, &key()).unwrap(), &root);

    // 1) Sem consentimento => 403 Forbidden.
    let (status, _) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/reproducibility-bundle",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // 2) Consentimento + dados sintéticos com sentinelas PII.
    let alias_sentinel = "SENTINELA_HIAB_APELIDO_7101";
    let narrative_sentinel = "SENTINELA_HIAB_NARRATIVA_PRIVADA_7102";
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({
                "alias": alias_sentinel,
                "accepted": true,
                "consent_version": "1.0.0"
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/consent",
            json!({
                "protocol_version": "1.0.0",
                "accepted": true
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    let entry_id = "77777777-7777-4777-8777-777777777701";
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": entry_id,
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "narrative": narrative_sentinel
            }),
        )
        .await
        .0,
        StatusCode::OK
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({
                "node_id": "bem-estar-mental",
                "node_version": 1,
                "method": "caderno",
                "source_id": entry_id,
                "direction": "relacionada",
                "accepted": true
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // 3) GET /api/personal/evidence/reproducibility-bundle => 200 OK com integridade canônica e zero PII.
    let (status, bundle) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/reproducibility-bundle",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        bundle["schema"],
        "hirs-ultra.analysis.reproducibility-bundle/v1"
    );
    assert!(
        bundle["generated_at"]
            .as_str()
            .is_some_and(|s| !s.is_empty())
    );
    assert_eq!(
        bundle["manifest"]["generated_at"],
        bundle["consolidated_dossier"]["generated_at"]
    );
    assert_eq!(bundle["generated_at"], bundle["manifest"]["generated_at"]);

    let cross = &bundle["integrity_cross_check"];
    assert_eq!(cross["manifest_matches_dossier_sha256"], true);
    assert_eq!(cross["domain_count"], 14);
    assert_eq!(cross["table_count"], 12);
    assert_eq!(cross["schema_registry_count"], 20);
    assert_eq!(
        cross["private_fields_excluded"],
        json!(["personal_entries.narrative", "personal_profile.alias"])
    );

    let registry = bundle["schema_registry"]
        .as_array()
        .expect("schema_registry");
    assert_eq!(registry.len(), 20);
    assert!(registry.iter().any(
        |e| e["schema_id"] == "hirs-ultra.analysis.custody-ledger/v1"
            && e["canonical_hash_field"] == "ledger_sha256"
    ));
    assert!(
        registry
            .iter()
            .any(|e| e["schema_id"] == "hirs-ultra.analysis.reproducibility-bundle/v1")
    );
    assert!(registry.iter().any(|e| e["schema_id"]
        == "hirs-ultra.analysis.compliance-attestation/v1"
        && e["canonical_hash_field"] == "integrity.attestation_sha256"));

    // HIAR: atestado HIAT embutido, com 7 invariantes e 5 digests de origem idênticos aos artefatos do pacote.
    let embedded = &bundle["compliance_attestation"];
    assert_eq!(
        embedded["schema"],
        "hirs-ultra.analysis.compliance-attestation/v1"
    );
    assert_eq!(embedded["generated_at"], bundle["generated_at"]);
    assert_eq!(embedded["summary"]["total_invariants"], 7);
    assert_eq!(
        embedded["invariants"].as_array().expect("invariants").len(),
        7
    );
    let source = &embedded["source_digests"];
    assert_eq!(
        source["master_sha256"],
        bundle["consolidated_dossier"]["master_sha256"]
    );
    assert_eq!(
        source["manifest_sha256"],
        bundle["manifest"]["manifest_sha256"]
    );
    let component = |key: &str| -> Value {
        bundle["manifest"]["component_digests"]
            .as_array()
            .expect("component_digests")
            .iter()
            .find(|c| c["component_key"] == key)
            .expect("component")["sha256"]
            .clone()
    };
    assert_eq!(source["governance_sha256"], component("hicg_governance"));
    assert_eq!(
        source["structural_integrity_sha256"],
        component("hisi_structural_integrity")
    );
    assert_eq!(
        source["atlas_coverage_sha256"],
        component("hiac_atlas_coverage")
    );
    let embedded_canonical = json!({
        "schema": embedded["schema"],
        "version": embedded["version"],
        "generated_at": embedded["generated_at"],
        "scope_notice": embedded["scope_notice"],
        "abstention_statement": embedded["abstention_statement"],
        "source_digests": embedded["source_digests"],
        "summary": embedded["summary"],
        "invariants": embedded["invariants"],
        "private_fields_excluded": embedded["private_fields_excluded"],
    });
    assert_eq!(
        crate::storage::evidence::sha256_hex_for_test(
            &serde_json::to_vec(&embedded_canonical).expect("embedded canonical")
        ),
        embedded["integrity"]["attestation_sha256"]
            .as_str()
            .expect("attestation_sha256")
    );
    // O atestado embutido coincide com o endpoint dedicado HIAT (mesmo estado vivo).
    let (att_status, standalone) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/compliance-attestation",
        Value::Null,
    )
    .await;
    assert_eq!(att_status, StatusCode::OK);
    assert_eq!(standalone["source_digests"], embedded["source_digests"]);
    assert_eq!(standalone["invariants"], embedded["invariants"]);
    assert!(
        registry
            .iter()
            .all(|e| e["pii_policy"] == "zero_pii_descriptive_only")
    );

    let integrity = &bundle["integrity"];
    assert_eq!(integrity["hash_algorithm"], "sha256");
    assert_eq!(integrity["canonicalization"], "rfc8785_sorted_keys_utf8");
    let bundle_sha = integrity["bundle_sha256"].as_str().expect("bundle_sha256");
    assert_eq!(bundle_sha.len(), 64);
    assert_eq!(
        integrity["manifest_sha256"],
        bundle["manifest"]["manifest_sha256"]
    );
    assert_eq!(
        integrity["dossier_sha256"],
        bundle["consolidated_dossier"]["master_sha256"]
    );
    assert_eq!(
        bundle["manifest"]["master_sha256"],
        bundle["consolidated_dossier"]["master_sha256"]
    );

    // Recomputa canonical SHA-256 sobre os 9 campos do payload, incluindo o atestado HIAT embutido
    // (serde_json::Value ordena todas as chaves via BTreeMap).
    let canonical_payload = json!({
        "schema": bundle["schema"],
        "generated_at": bundle["generated_at"],
        "scope_notice": bundle["scope_notice"],
        "abstention_statement": bundle["abstention_statement"],
        "manifest": bundle["manifest"],
        "consolidated_dossier": bundle["consolidated_dossier"],
        "schema_registry": bundle["schema_registry"],
        "integrity_cross_check": bundle["integrity_cross_check"],
        "compliance_attestation": bundle["compliance_attestation"],
    });
    let canonical_bytes = serde_json::to_vec(&canonical_payload).expect("canonical bytes");
    let recomputed = crate::storage::evidence::sha256_hex_for_test(&canonical_bytes);
    assert_eq!(recomputed, bundle_sha);

    let serialized = serde_json::to_string(&bundle).expect("serialize bundle");
    assert!(!serialized.contains(alias_sentinel));
    assert!(!serialized.contains(narrative_sentinel));
    assert!(
        bundle["abstention_statement"]
            .as_str()
            .unwrap()
            .contains("Abstenção")
    );

    // 4) Pós-revogação => 403 Forbidden.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/reproducibility-bundle",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn evidence_compliance_attestation_requires_consent_computes_canonical_sha256_and_protects_pii()
 {
    let root = private_test_root();
    let data_dir = root.path().join("data");
    let router = app(Store::open(&data_dir, &key()).unwrap(), &root);

    // 1) Sem consentimento => 403 Forbidden.
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/compliance-attestation",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    // 2) Consentimento + dados sintéticos com sentinelas de PII.
    let alias_sentinel = "SENTINELA_HIAT_HTTP_APELIDO_7101";
    let narrative_sentinel = "SENTINELA_HIAT_HTTP_NARRATIVA_7102";
    let entry_id = "88888888-8888-4888-8888-888888888801";

    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({
                "alias": alias_sentinel,
                "accepted": true,
                "consent_version": "1.0.0"
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/consent",
            json!({
                "protocol_version": "1.0.0",
                "accepted": true
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": entry_id,
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "narrative": narrative_sentinel
            }),
        )
        .await
        .0,
        StatusCode::OK
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/evidence",
            json!({
                "node_id": "bem-estar-mental",
                "node_version": 1,
                "method": "caderno",
                "source_id": entry_id,
                "direction": "relacionada",
                "accepted": true
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );

    // 3) GET /api/personal/evidence/compliance-attestation => 200 OK com 7 invariantes, hash canônico e zero PII.
    let (status, attestation) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/compliance-attestation",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        attestation["schema"],
        "hirs-ultra.analysis.compliance-attestation/v1"
    );
    assert_eq!(attestation["version"], "1.0.0");
    assert!(
        attestation["generated_at"]
            .as_str()
            .is_some_and(|s| !s.is_empty())
    );
    assert_eq!(
        attestation["private_fields_excluded"],
        json!(["personal_entries.narrative", "personal_profile.alias"])
    );

    let summary = &attestation["summary"];
    assert_eq!(summary["total_invariants"], 7);
    assert_eq!(summary["met_count"], 7);
    assert_eq!(summary["pending_count"], 0);
    assert_eq!(summary["descriptive_observation_count"], 0);
    assert_eq!(summary["all_required_invariants_met"], true);

    let invariants = attestation["invariants"].as_array().expect("invariants");
    assert_eq!(invariants.len(), 7);
    let ids: Vec<&str> = invariants
        .iter()
        .map(|i| i["invariant_id"].as_str().expect("invariant_id"))
        .collect();
    assert_eq!(
        ids,
        vec![
            "consent_governance_active",
            "zero_pii_exposure_contract",
            "structural_referential_integrity",
            "ontology_atlas_coverage",
            "multidomain_cryptographic_completeness",
            "non_inferential_abstention_present",
            "reproducibility_offline_verifiable",
        ]
    );

    let digests = &attestation["source_digests"];
    for key in [
        "master_sha256",
        "manifest_sha256",
        "governance_sha256",
        "structural_integrity_sha256",
        "atlas_coverage_sha256",
    ] {
        assert_eq!(
            digests[key].as_str().expect(key).len(),
            64,
            "digest {key} deve ter 64 caracteres hex"
        );
    }

    let integrity = &attestation["integrity"];
    assert_eq!(integrity["hash_algorithm"], "sha256");
    assert_eq!(integrity["canonicalization"], "rfc8785_sorted_keys_utf8");
    let att_sha = integrity["attestation_sha256"]
        .as_str()
        .expect("attestation_sha256");
    assert_eq!(att_sha.len(), 64);

    // Recomputa canonical SHA-256 sobre os 9 campos do payload.
    let canonical_payload = json!({
        "schema": attestation["schema"],
        "version": attestation["version"],
        "generated_at": attestation["generated_at"],
        "scope_notice": attestation["scope_notice"],
        "abstention_statement": attestation["abstention_statement"],
        "source_digests": attestation["source_digests"],
        "summary": attestation["summary"],
        "invariants": attestation["invariants"],
        "private_fields_excluded": attestation["private_fields_excluded"],
    });
    let canonical_bytes = serde_json::to_vec(&canonical_payload).expect("canonical bytes");
    let recomputed = crate::storage::evidence::sha256_hex_for_test(&canonical_bytes);
    assert_eq!(recomputed, att_sha);

    let serialized = serde_json::to_string(&attestation).expect("serialize attestation");
    assert!(!serialized.contains(alias_sentinel));
    assert!(!serialized.contains(narrative_sentinel));
    assert!(
        attestation["abstention_statement"]
            .as_str()
            .unwrap()
            .contains("Abstenção")
    );

    // 4) Pós-revogação => 403 Forbidden.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/compliance-attestation",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
}

/// Test-side recomputation of the non-circular HIAT domain projection from a live attestation JSON.
fn compliance_domain_projection_for_test(attestation: &Value) -> Value {
    let invariants: Vec<Value> = attestation["invariants"]
        .as_array()
        .unwrap()
        .iter()
        .map(|item| {
            json!({
                "invariant_id": item["invariant_id"],
                "status": item["status"],
                "required": item["required"],
                "observed_counts": item["observed_counts"],
            })
        })
        .collect();
    json!({
        "schema": "hirs-ultra.evidence.compliance-attestation-domain-projection/v1",
        "summary": {
            "total_invariants": attestation["summary"]["total_invariants"],
            "met_count": attestation["summary"]["met_count"],
            "pending_count": attestation["summary"]["pending_count"],
            "descriptive_observation_count": attestation["summary"]["descriptive_observation_count"],
            "all_required_invariants_met": attestation["summary"]["all_required_invariants_met"],
        },
        "invariants": invariants,
    })
}

#[tokio::test]
async fn evidence_custody_ledger_chains_four_canonical_artifacts_with_consent_and_zero_pii() {
    let dir = TempDir::new().expect("tempdir");
    let store = Store::open(&dir.path().join("data"), &key()).expect("store");
    let router = app(store, &dir);

    // 1) Sem consentimento => 403 Forbidden.
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/custody-ledger",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    // 2) Concede consentimento e insere sentinelas PII (alias + narrative).
    let alias_sentinel = "ALIAS-SENTINELA-HIAL-NAO-VAZAR";
    let narrative_sentinel = "NARRATIVA-SENTINELA-HIAL-PRIVADA";
    let entry_id = "88888888-8888-4888-8888-888888888811";
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/profile",
            json!({
                "alias": alias_sentinel,
                "accepted": true,
                "consent_version": "1.0.0"
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/consent",
            json!({
                "protocol_version": "1.0.0",
                "accepted": true
            }),
        )
        .await
        .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::POST,
            "/api/personal/entries",
            json!({
                "id": entry_id,
                "activity_id": "diario",
                "activity_version": "1.0.0",
                "narrative": narrative_sentinel
            }),
        )
        .await
        .0,
        StatusCode::OK
    );

    // 3) Consulta livro-razão vivo de custódia => 200 OK com 4 entradas canônicas encadeadas.
    let (status, ledger) = local(
        &router,
        Method::GET,
        "/api/personal/evidence/custody-ledger",
        Value::Null,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(ledger["schema"], "hirs-ultra.analysis.custody-ledger/v1");
    assert_eq!(ledger["version"], 1);
    assert_eq!(ledger["hash_algorithm"], "sha256");
    assert_eq!(ledger["canonicalization"], "rfc8785_sorted_keys_utf8");
    let genesis = "0".repeat(64);
    assert_eq!(ledger["genesis_sha256"], genesis);
    assert_eq!(ledger["summary"]["total_artifacts"], 4);
    assert_eq!(ledger["summary"]["valid_artifacts"], 4);
    assert_eq!(ledger["summary"]["invalid_artifacts"], 0);
    assert_eq!(ledger["summary"]["all_artifacts_valid"], true);

    let entries = ledger["entries"].as_array().expect("entries array");
    assert_eq!(entries.len(), 4);
    let expected_kinds = [
        "consolidated_dossier",
        "archival_manifest",
        "reproducibility_bundle",
        "compliance_attestation",
    ];
    let mut prev = genesis.clone();
    let mut canonical_entries = Vec::new();
    for (idx, entry) in entries.iter().enumerate() {
        assert_eq!(entry["sequence_index"], (idx + 1) as u64);
        assert_eq!(entry["artifact_kind"], expected_kinds[idx]);
        assert_eq!(entry["valid"], true);
        assert_eq!(entry["prev_entry_sha256"], prev);
        let entry_payload = json!({
            "sequence_index": entry["sequence_index"],
            "artifact_label": entry["artifact_label"],
            "artifact_kind": entry["artifact_kind"],
            "detected_schema": entry["detected_schema"],
            "generated_at": entry["generated_at"],
            "canonical_sha256": entry["canonical_sha256"],
            "valid": entry["valid"],
            "prev_entry_sha256": entry["prev_entry_sha256"],
        });
        let entry_bytes = serde_json::to_vec(&entry_payload).expect("entry canonical bytes");
        let recomputed_entry = crate::storage::evidence::sha256_hex_for_test(&entry_bytes);
        assert_eq!(entry["entry_sha256"], recomputed_entry);
        prev = recomputed_entry.clone();
        canonical_entries.push(json!({
            "sequence_index": entry["sequence_index"],
            "artifact_label": entry["artifact_label"],
            "artifact_kind": entry["artifact_kind"],
            "detected_schema": entry["detected_schema"],
            "generated_at": entry["generated_at"],
            "canonical_sha256": entry["canonical_sha256"],
            "valid": entry["valid"],
            "prev_entry_sha256": entry["prev_entry_sha256"],
            "entry_sha256": recomputed_entry,
        }));
    }

    let ledger_payload = json!({
        "schema": ledger["schema"],
        "version": ledger["version"],
        "abstention_statement": ledger["abstention_statement"],
        "summary": ledger["summary"],
        "entries": canonical_entries,
    });
    let ledger_bytes = serde_json::to_vec(&ledger_payload).expect("ledger canonical bytes");
    let recomputed_ledger = crate::storage::evidence::sha256_hex_for_test(&ledger_bytes);
    assert_eq!(ledger["ledger_sha256"], recomputed_ledger);

    // Zero PII e abstenção explícita.
    let serialized = serde_json::to_string(&ledger).expect("serialize ledger");
    assert!(!serialized.contains(alias_sentinel));
    assert!(!serialized.contains(narrative_sentinel));
    assert!(
        ledger["abstention_statement"]
            .as_str()
            .unwrap()
            .contains("abstenção explícita")
    );

    // 4) Pós-revogação => 403 Forbidden.
    assert_eq!(
        local(&router, Method::POST, "/api/personal/revoke", Value::Null)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        local(
            &router,
            Method::GET,
            "/api/personal/evidence/custody-ledger",
            Value::Null,
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn foundation_exposes_skae_lineage_catalog() {
    let dir = private_test_root();
    let store = Store::open(dir.path(), &key()).expect("banco local");
    let router = app(store, &dir);
    let (status, body) = local(&router, Method::GET, "/api/foundation", Value::Null).await;
    assert_eq!(status, StatusCode::OK);
    let lineage = &body["skae_lineage"];
    assert_eq!(
        lineage["version"].as_str(),
        crate::catalog::INSTRUMENT_LINEAGE["version"].as_str()
    );
    let identities = lineage["identities"]
        .as_object()
        .expect("identidades de linhagem SKAE");
    let records = lineage["records"]
        .as_object()
        .expect("registros de linhagem SKAE");
    assert_eq!(
        identities.len(),
        crate::catalog::INSTRUMENT_LINEAGE["identities"]
            .as_object()
            .unwrap()
            .len()
    );
    assert_eq!(
        records.len(),
        crate::catalog::INSTRUMENT_LINEAGE["records"]
            .as_object()
            .unwrap()
            .len()
    );
    assert!(identities.contains_key("inst-ipip-bffm"));
    assert!(records.contains_key("ipip-bffm-50-en"));
}
