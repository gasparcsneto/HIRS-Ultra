use std::{
    path::PathBuf,
    sync::{Arc, LazyLock, Mutex},
};

use axum::{
    Json, Router,
    body::{Body, Bytes, to_bytes},
    extract::{DefaultBodyLimit, Path, Query, Request, State, rejection::JsonRejection},
    http::{HeaderValue, Method, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{delete, get, post},
};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::OnceCell;
use tower_http::{
    compression::{CompressionLayer, CompressionLevel},
    services::ServeDir,
};
use url::Url;
use uuid::Uuid;

use crate::{
    auth::{self, Access},
    catalog::{self, CONSENT_TEXT, PROTOCOL_VERSION, QUESTIONNAIRE},
    storage::{
        Report, Session, StartupResult, Store, StoreError, Submission, assessment, digital,
        evidence, personal, planning, professional,
    },
};

type Database = Arc<Mutex<Store>>;

#[derive(Clone)]
pub struct Origin {
    pub url: String,
    authority: String,
}

impl Origin {
    pub fn parse(configured: Option<&str>, port: u16) -> StartupResult<Self> {
        let local = format!("http://127.0.0.1:{port}");
        let candidate = configured.unwrap_or(&local);
        let url = Url::parse(candidate)?;
        if (candidate != local && url.scheme() != "https")
            || url.host().is_none()
            || candidate != url.origin().ascii_serialization()
        {
            return Err("HIRS_ORIGIN deve ser a origem canônica HTTPS, sem caminho, ou a origem local padrão".into());
        }
        let (_, authority) = candidate.split_once("://").ok_or("origem inválida")?;
        Ok(Self {
            url: candidate.into(),
            authority: authority.into(),
        })
    }
}

pub fn router(db: Database, origin: Origin, web_dir: PathBuf, access: Access) -> Router {
    let api = Router::new()
        .route(
            "/foundation",
            get(foundation)
                .layer(CompressionLayer::new().quality(CompressionLevel::Fastest))
                .layer(middleware::from_fn(cache_compressed_foundation)),
        )
        .route("/research/dchim-demo", get(dchim_demo))
        .route("/research/calibration-demo", get(calibration_demo))
        .route(
            "/research/context-transition-demo",
            get(context_transition_demo),
        )
        .route("/research/asie-demo", get(asie_demo))
        .route("/research/integrated-demo", get(integrated_demo))
        .route("/research/hpcl-demo", get(hpcl_demo))
        .route(
            "/research/multidimensional-psychometrics-demo",
            get(multidimensional_psychometrics_demo),
        )
        .route("/research/polytomous-demo", get(polytomous_demo))
        .route("/research/context-loading-demo", get(context_loading_demo))
        .route("/research/multivariate-demo", get(multivariate_demo))
        .route("/research/multilevel-demo", get(multilevel_demo))
        .route("/research/curation-review", get(curation_review))
        .route("/research/identity-graph", get(identity_graph))
        .route("/research/state-space-demo", get(state_space_demo))
        .route("/research/estimated-state-demo", get(estimated_state_demo))
        .route("/session", get(session))
        .route("/personal", get(notebook).delete(delete_personal))
        .route("/personal/profile", post(register_personal))
        .route("/personal/sessions", post(schedule))
        .route("/personal/sessions/{id}/close", post(close_session))
        .route("/personal/sessions/{id}/stop", post(stop_session))
        .route("/personal/planning", post(individual_planning))
        .route(
            "/personal/hmaa",
            get(assessment_snapshot)
                .post(assessment_configure)
                .layer(DefaultBodyLimit::max(16 * 1024)),
        )
        .route("/personal/hmaa/operate", post(assessment_operate))
        .route("/personal/evidence/coverage", get(evidence_coverage))
        .route("/personal/evidence/timeline", get(evidence_timeline))
        .route(
            "/personal/evidence/provenance-audit",
            get(evidence_provenance_audit),
        )
        .route(
            "/personal/evidence/readiness-audit",
            get(evidence_readiness_audit),
        )
        .route(
            "/personal/evidence/operational-coverage",
            get(evidence_operational_coverage),
        )
        .route(
            "/personal/evidence/multimethod-calibration",
            get(evidence_multimethod_calibration),
        )
        .route(
            "/personal/evidence/external-assessments-audit",
            get(evidence_external_assessments_audit),
        )
        .route(
            "/personal/evidence/investigation-plans-audit",
            get(evidence_investigation_plans_audit),
        )
        .route(
            "/personal/evidence/digital-sources-audit",
            get(evidence_digital_sources_audit),
        )
        .route(
            "/personal/evidence/personal-entries-audit",
            get(evidence_personal_entries_audit),
        )
        .route(
            "/personal/evidence/consolidated-dossier",
            get(evidence_consolidated_dossier),
        )
        .route(
            "/personal/evidence/consolidated-dossier/verify",
            post(verify_consolidated_dossier).layer(DefaultBodyLimit::max(64 * 1024)),
        )
        .route(
            "/personal/evidence/consent-governance-audit",
            get(evidence_consent_governance_audit),
        )
        .route(
            "/personal/evidence/structural-integrity-audit",
            get(evidence_structural_integrity_audit),
        )
        .route(
            "/personal/evidence/atlas-domain-coverage",
            get(evidence_atlas_domain_coverage),
        )
        .route(
            "/personal/evidence/archival-dossier-manifest",
            get(evidence_archival_dossier_manifest),
        )
        .route(
            "/personal/evidence/reproducibility-bundle",
            get(evidence_reproducibility_bundle),
        )
        .route(
            "/personal/evidence/compliance-attestation",
            get(evidence_compliance_attestation),
        )
        .route(
            "/personal/evidence/custody-ledger",
            get(evidence_custody_ledger),
        )
        .route("/personal/evidence/{node_id}", get(evidence_dossier))
        .route("/personal/evidence", post(link_evidence))
        .route("/personal/evidence/links/{id}", delete(unlink_evidence))
        .route("/personal/sessions/{id}", delete(delete_session_plan))
        .route(
            "/personal/assessments",
            get(professional_results).post(import_assessment),
        )
        .route("/personal/assessments/{id}", delete(delete_assessment))
        .route(
            "/personal/assessments/batch",
            post(import_assessment_batch).layer(DefaultBodyLimit::max(24 * 1024)),
        )
        .route("/personal/revoke", post(revoke_personal))
        .route(
            "/personal/entries",
            post(add_personal_entry).layer(DefaultBodyLimit::max(28 * 1024)),
        )
        .route("/personal/entries/{id}", delete(delete_personal_entry))
        .route("/dpe/sources", get(digital_sources))
        .route("/dpe/sources/{id}", delete(delete_source))
        .route("/dpe/sources/{id}/revoke", post(revoke_source))
        .route(
            "/dpe/import",
            post(import_text).layer(DefaultBodyLimit::max(100 * 1024)),
        )
        .route("/consent", post(consent))
        .route("/questionnaire", get(questionnaire))
        .route("/runs", post(submit))
        .route("/export", get(export))
        .route("/data", delete(delete_data))
        .fallback(|| async { ApiError(StatusCode::NOT_FOUND, "Recurso indisponível.") })
        .layer(DefaultBodyLimit::max(4096))
        .layer(middleware::from_fn_with_state(
            access.clone(),
            auth::require,
        ))
        .with_state(db)
        .merge(auth::routes(access));
    Router::new()
        .nest("/api", api)
        .fallback_service(ServeDir::new(web_dir))
        .layer(middleware::from_fn_with_state(origin, enforce_origin))
}

async fn enforce_origin(State(origin): State<Origin>, request: Request, next: Next) -> Response {
    let headers = request.headers();
    let host_matches = headers
        .get(header::HOST)
        .is_some_and(|host| host == origin.authority.as_str());
    let origin_matches = headers
        .get(header::ORIGIN)
        .is_some_and(|value| value == origin.url.as_str());
    let cross_site = headers
        .get("sec-fetch-site")
        .is_some_and(|value| value == "cross-site");
    let read = matches!(*request.method(), Method::GET | Method::HEAD);
    let mut response = if !host_matches || cross_site || (!read && !origin_matches) {
        ApiError(StatusCode::FORBIDDEN, "Origem da solicitação recusada.").into_response()
    } else {
        next.run(request).await
    };
    let headers = response.headers_mut();
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert(header::CONTENT_SECURITY_POLICY, HeaderValue::from_static(
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    ));
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    headers.insert(
        "cross-origin-resource-policy",
        HeaderValue::from_static("same-origin"),
    );
    response
}

struct ApiError(StatusCode, &'static str);

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({ "error": self.1 }))).into_response()
    }
}

impl From<StoreError> for ApiError {
    fn from(error: StoreError) -> Self {
        match error {
            StoreError::Database => Self(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Falha no armazenamento local.",
            ),
            StoreError::ConsentRequired => {
                Self(StatusCode::FORBIDDEN, "É necessário consentimento ativo.")
            }
            StoreError::ConsentTimeUnavailable => Self(
                StatusCode::CONFLICT,
                "O relógio local ainda não distingue a nova confirmação de consentimento. Confira a data e a hora do laboratório e tente novamente.",
            ),
            StoreError::InvalidSubmission => Self(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Respostas ou versão da tarefa inválidas.",
            ),
            StoreError::Conflict => Self(
                StatusCode::CONFLICT,
                "Este envio foi registrado com outras respostas.",
            ),
        }
    }
}

impl From<rusqlite::Error> for ApiError {
    fn from(_: rusqlite::Error) -> Self {
        StoreError::Database.into()
    }
}

async fn database<T: Send + 'static>(
    db: Database,
    operation: impl FnOnce(&mut Store) -> Result<T, ApiError> + Send + 'static,
) -> Result<T, ApiError> {
    tokio::task::spawn_blocking(move || {
        let mut store = db.lock().map_err(|_| StoreError::Database)?;
        operation(&mut store)
    })
    .await
    .map_err(|_| StoreError::Database)?
}

fn payload<T>(body: Result<Json<T>, JsonRejection>) -> Result<T, ApiError> {
    body.map(|Json(value)| value)
        .map_err(|error| ApiError(error.status(), "O corpo da solicitação é inválido."))
}

// The catalog is fixed for a running build and contains no participant records.
static FOUNDATION_JSON: LazyLock<Bytes> = LazyLock::new(|| {
    let snapshot = json!({
        "app_version": env!("CARGO_PKG_VERSION"),
        "protocol": {"version": PROTOCOL_VERSION, "text": CONSENT_TEXT},
        "registry": &*catalog::REGISTRY,
        "ontology": &*catalog::ONTOLOGY,
        "scientific_coverage": &*crate::research::hmaa::SCIENTIFIC_COVERAGE,
        "skae": &*catalog::SKAE,
        "skae_ota": &*catalog::SKAE_OTA,
        "skae_expansion": &*catalog::SKAE_EXPANSION,
        "skae_lineage": &*catalog::INSTRUMENT_LINEAGE,
        "tpae": &*catalog::TPAE,
        "scientific_roles": &*catalog::SCIENTIFIC_ROLES,
        "modules": &*catalog::MODULES,
        "curriculum": &*catalog::CURRICULUM,
        "reading": &*catalog::READING,
        "hmaa_library": {
            "levels": crate::research::hmaa::LEVELS,
            "protocols": crate::research::hmaa::ACTIVITIES.iter()
                .filter(|activity| activity.protocol.is_some()).collect::<Vec<_>>()
        },
        "digital_consent": &*digital::CONSENT,
        "personal_research": personal::protocol()
    });
    Bytes::from(serde_json::to_vec(&snapshot).expect("O catálogo da edição é serializável"))
});

static FOUNDATION_GZIP: OnceCell<Bytes> = OnceCell::const_new();

async fn cache_compressed_foundation(request: Request, next: Next) -> Response {
    let catalog_get = request.method() == Method::GET;
    let response = next.run(request).await;
    // Keep negotiation in tower-http. Only a complete gzip body from this static route is shared.
    if !catalog_get
        || response.status() != StatusCode::OK
        || response.headers().get(header::CONTENT_ENCODING)
            != Some(&HeaderValue::from_static("gzip"))
    {
        return response;
    }
    let (mut parts, body) = response.into_parts();
    match FOUNDATION_GZIP
        .get_or_try_init(|| to_bytes(body, usize::MAX))
        .await
    {
        Ok(encoded) => Response::from_parts(parts, Body::from(encoded.clone())),
        Err(_) => {
            parts.headers.remove(header::CONTENT_ENCODING);
            parts.headers.remove(header::CONTENT_LENGTH);
            Response::from_parts(parts, Body::from(FOUNDATION_JSON.clone()))
        }
    }
}

async fn foundation() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "application/json")],
        FOUNDATION_JSON.clone(),
    )
}

async fn notebook(State(db): State<Database>) -> Result<Json<personal::Notebook>, ApiError> {
    database(db, |store| Ok(Json(store.notebook()?))).await
}

async fn professional_results(
    State(db): State<Database>,
) -> Result<Json<Vec<professional::ExternalResult>>, ApiError> {
    database(db, |store| Ok(Json(store.professional_results()?))).await
}

async fn evidence_coverage(
    State(db): State<Database>,
) -> Result<Json<Vec<evidence::CoverageRow>>, ApiError> {
    database(db, |store| {
        Ok(Json(store.evidence_coverage().map_err(personal_error)?))
    })
    .await
}

async fn evidence_timeline(
    State(db): State<Database>,
) -> Result<Json<evidence::EvidenceTimeline>, ApiError> {
    database(db, |store| {
        Ok(Json(store.evidence_timeline().map_err(personal_error)?))
    })
    .await
}

async fn evidence_provenance_audit(
    State(db): State<Database>,
) -> Result<Json<evidence::ProvenanceAudit>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store.evidence_provenance_audit().map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_readiness_audit(
    State(db): State<Database>,
) -> Result<Json<evidence::ReadinessAudit>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store.evidence_readiness_audit().map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_operational_coverage(
    State(db): State<Database>,
) -> Result<Json<evidence::OperationalCoverageAudit>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_operational_coverage()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_multimethod_calibration(
    State(db): State<Database>,
) -> Result<Json<evidence::MultimethodCalibrationAudit>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_multimethod_calibration()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_external_assessments_audit(
    State(db): State<Database>,
) -> Result<Json<evidence::ExternalAssessmentsAudit>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_external_assessments_audit()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_investigation_plans_audit(
    State(db): State<Database>,
) -> Result<Json<evidence::InvestigationPlansAudit>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_investigation_plans_audit()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_digital_sources_audit(
    State(db): State<Database>,
) -> Result<Json<evidence::DigitalSourcesAudit>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_digital_sources_audit()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_personal_entries_audit(
    State(db): State<Database>,
) -> Result<Json<evidence::PersonalEntriesAudit>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_personal_entries_audit()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_consolidated_dossier(
    State(db): State<Database>,
) -> Result<Json<evidence::ConsolidatedDossier>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_consolidated_dossier()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn verify_consolidated_dossier(
    State(db): State<Database>,
    Json(snapshot): Json<evidence::ConsolidatedDossierSnapshotInput>,
) -> Result<Json<evidence::ConsolidatedDossierVerification>, ApiError> {
    database(db, move |store| {
        Ok(Json(
            store
                .verify_consolidated_dossier(snapshot)
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_consent_governance_audit(
    State(db): State<Database>,
) -> Result<Json<evidence::ConsentGovernanceAudit>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_consent_governance_audit()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_structural_integrity_audit(
    State(db): State<Database>,
) -> Result<Json<evidence::StructuralIntegrityAudit>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_structural_integrity_audit()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_atlas_domain_coverage(
    State(db): State<Database>,
) -> Result<Json<evidence::AtlasDomainCoverage>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_atlas_domain_coverage()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_archival_dossier_manifest(
    State(db): State<Database>,
) -> Result<Json<evidence::ArchivalDossierManifest>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_archival_dossier_manifest()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_reproducibility_bundle(
    State(db): State<Database>,
) -> Result<Json<evidence::ReproducibilityBundle>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_reproducibility_bundle()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_compliance_attestation(
    State(db): State<Database>,
) -> Result<Json<evidence::ComplianceAttestation>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store
                .evidence_compliance_attestation()
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_custody_ledger(
    State(db): State<Database>,
) -> Result<Json<evidence::CustodyLedger>, ApiError> {
    database(db, |store| {
        Ok(Json(
            store.evidence_custody_ledger().map_err(personal_error)?,
        ))
    })
    .await
}

async fn evidence_dossier(
    State(db): State<Database>,
    Path(id): Path<String>,
) -> Result<Json<evidence::Dossier>, ApiError> {
    database(db, move |store| {
        Ok(Json(store.evidence_dossier(id).map_err(personal_error)?))
    })
    .await
}

async fn link_evidence(
    State(db): State<Database>,
    body: Result<Json<evidence::LinkRequest>, JsonRejection>,
) -> Result<StatusCode, ApiError> {
    let request = payload(body)?;
    database(db, move |store| {
        store.link_evidence(request).map_err(personal_error)?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn unlink_evidence(
    State(db): State<Database>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    database(db, move |store| {
        store.unlink_evidence(id)?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn individual_planning(
    State(db): State<Database>,
    body: Result<Json<planning::Preferences>, JsonRejection>,
) -> Result<Json<planning::Report>, ApiError> {
    let preferences = payload(body)?;
    database(db, move |store| {
        Ok(Json(
            store
                .plan_from_history(preferences)
                .map_err(personal_error)?,
        ))
    })
    .await
}

#[derive(Deserialize)]
struct AssessmentQuery {
    scope: Option<String>,
    activity: Option<String>,
}

async fn assessment_snapshot(
    State(db): State<Database>,
    Query(query): Query<AssessmentQuery>,
) -> Result<Json<Value>, ApiError> {
    database(db, move |store| {
        Ok(Json(
            store
                .assessment(query.scope, query.activity)
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn assessment_configure(
    State(db): State<Database>,
    body: Result<Json<assessment::Configure>, JsonRejection>,
) -> Result<StatusCode, ApiError> {
    let request = payload(body)?;
    database(db, move |store| {
        store
            .configure_assessment(request)
            .map_err(personal_error)?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn assessment_operate(
    State(db): State<Database>,
    body: Result<Json<assessment::Operation>, JsonRejection>,
) -> Result<StatusCode, ApiError> {
    let request = payload(body)?;
    database(db, move |store| {
        store.operate_assessment(request).map_err(personal_error)?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn stop_session(
    State(db): State<Database>,
    Path(id): Path<Uuid>,
    body: Result<Json<personal::Stop>, JsonRejection>,
) -> Result<StatusCode, ApiError> {
    let decision = payload(body)?;
    database(db, move |store| {
        store.stop_session(id, decision).map_err(personal_error)?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn import_assessment(
    State(db): State<Database>,
    body: Result<Json<professional::Import>, JsonRejection>,
) -> Result<Json<professional::ExternalResult>, ApiError> {
    let request = payload(body)?;
    database(db, move |store| {
        Ok(Json(
            store.import_professional(request).map_err(personal_error)?,
        ))
    })
    .await
}

async fn import_assessment_batch(
    State(db): State<Database>,
    body: Result<Json<Vec<professional::Import>>, JsonRejection>,
) -> Result<Json<Vec<professional::ExternalResult>>, ApiError> {
    let requests = payload(body)?;
    database(db, move |store| {
        Ok(Json(
            store
                .import_professional_batch(requests)
                .map_err(personal_error)?,
        ))
    })
    .await
}

async fn delete_assessment(
    State(db): State<Database>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    database(db, move |store| {
        store.delete_professional(id)?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn register_personal(
    State(db): State<Database>,
    body: Result<Json<personal::Register>, JsonRejection>,
) -> Result<StatusCode, ApiError> {
    let request = payload(body)?;
    database(db, move |store| {
        store.register_personal(request).map_err(personal_error)?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn add_personal_entry(
    State(db): State<Database>,
    body: Result<Json<personal::CreateEntry>, JsonRejection>,
) -> Result<Json<personal::Entry>, ApiError> {
    let request = payload(body)?;
    database(db, move |store| {
        Ok(Json(
            store.add_personal_entry(request).map_err(personal_error)?,
        ))
    })
    .await
}

async fn schedule(
    State(db): State<Database>,
    body: Result<Json<personal::Schedule>, JsonRejection>,
) -> Result<Json<personal::SessionPlan>, ApiError> {
    let request = payload(body)?;
    database(db, move |store| {
        Ok(Json(store.schedule(request).map_err(personal_error)?))
    })
    .await
}

async fn close_session(
    State(db): State<Database>,
    Path(id): Path<uuid::Uuid>,
) -> Result<StatusCode, ApiError> {
    database(db, move |store| {
        store.close_session(id).map_err(|error| match error {
            StoreError::Conflict => ApiError(
                StatusCode::CONFLICT,
                "Sessão ausente ou aguardando autorização.",
            ),
            other => personal_error(other),
        })?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn delete_session_plan(
    State(db): State<Database>,
    Path(id): Path<uuid::Uuid>,
) -> Result<StatusCode, ApiError> {
    database(db, move |store| {
        store.delete_session_plan(id)?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

fn personal_error(error: StoreError) -> ApiError {
    match error {
        StoreError::InvalidSubmission => ApiError(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Dados de pesquisa inválidos ou acima do limite.",
        ),
        StoreError::Conflict => ApiError(
            StatusCode::CONFLICT,
            "Os dados divergem do registro anterior.",
        ),
        other => other.into(),
    }
}

async fn revoke_personal(State(db): State<Database>) -> Result<StatusCode, ApiError> {
    database(db, |store| {
        store.revoke_personal()?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn delete_personal(State(db): State<Database>) -> Result<StatusCode, ApiError> {
    database(db, |store| {
        store.delete_personal()?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn delete_personal_entry(
    State(db): State<Database>,
    Path(id): Path<uuid::Uuid>,
) -> Result<StatusCode, ApiError> {
    database(db, move |store| {
        store.delete_personal_entry(id)?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn digital_sources(
    State(db): State<Database>,
) -> Result<Json<Vec<digital::Observation>>, ApiError> {
    database(db, |store| Ok(Json(store.digital_sources()?))).await
}

async fn import_text(
    State(db): State<Database>,
    body: Result<Json<digital::Import>, JsonRejection>,
) -> Result<(StatusCode, Json<digital::Observation>), ApiError> {
    let request = payload(body)?;
    database(db, move |store| match store.import_text(request) {
        Ok(observation) => Ok((StatusCode::CREATED, Json(observation))),
        Err(StoreError::InvalidSubmission) => Err(ApiError(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Fonte ou tamanho do texto inválido.",
        )),
        Err(StoreError::Conflict) => Err(ApiError(
            StatusCode::CONFLICT,
            "A fonte já foi registrada. Consulte o histórico.",
        )),
        Err(other) => Err(other.into()),
    })
    .await
}

async fn revoke_source(
    State(db): State<Database>,
    Path(id): Path<uuid::Uuid>,
) -> Result<StatusCode, ApiError> {
    database(db, move |store| {
        if !store.revoke_source(id)? {
            return Err(ApiError(StatusCode::NOT_FOUND, "Fonte não encontrada."));
        }
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn delete_source(
    State(db): State<Database>,
    Path(id): Path<uuid::Uuid>,
) -> Result<StatusCode, ApiError> {
    database(db, move |store| {
        store.delete_source(id)?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn multilevel_demo() -> Json<&'static crate::research::multilevel::Report> {
    Json(&crate::research::multilevel::DEMO)
}

async fn multivariate_demo()
-> Result<Json<&'static crate::research::multivariate::Report>, ApiError> {
    tokio::task::spawn_blocking(|| Json(&*crate::research::multivariate::DEMO))
        .await
        .map_err(|_| {
            ApiError(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Falha no experimento sintético.",
            )
        })
}

async fn curation_review() -> Json<&'static crate::research::curation::Report> {
    Json(&crate::research::curation::REVIEW)
}

async fn dchim_demo() -> Json<&'static crate::research::ComparisonReport> {
    Json(&crate::research::DEMO)
}

async fn calibration_demo() -> Json<&'static crate::research::calibration::Report> {
    Json(&crate::research::calibration::REPORT)
}

async fn context_transition_demo() -> Json<&'static crate::research::context_transition::Report> {
    Json(&crate::research::context_transition::REPORT)
}

async fn context_loading_demo() -> Json<&'static crate::research::integrated::LoadingReport> {
    Json(&crate::research::integrated::LOADING_REPORT)
}

async fn hpcl_demo() -> Json<&'static crate::research::hpcl::Report> {
    Json(&crate::research::hpcl::REPORT)
}

async fn polytomous_demo() -> Json<&'static crate::research::hpcl::polytomous::Report> {
    Json(&crate::research::hpcl::polytomous::REPORT)
}

async fn integrated_demo() -> Json<&'static crate::research::integrated::Report> {
    Json(&crate::research::integrated::REPORT)
}

async fn asie_demo() -> Json<&'static crate::research::asie::Report> {
    Json(&crate::research::asie::REPORT)
}

async fn estimated_state_demo() -> Json<&'static crate::research::estimated::Report> {
    Json(&crate::research::estimated::DEMO)
}

async fn state_space_demo() -> Json<&'static crate::research::state_space::Report> {
    Json(&crate::research::state_space::DEMO)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct TemporalCut {
    at: u32,
    known_at: u32,
}

async fn identity_graph(
    Query(cut): Query<TemporalCut>,
) -> Result<Json<crate::research::graph::Snapshot>, ApiError> {
    crate::research::graph::snapshot(cut.at, cut.known_at)
        .map(Json)
        .ok_or(ApiError(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Use instantes entre 0 e 359, com vigência anterior ou igual à data de conhecimento.",
        ))
}

async fn session(State(db): State<Database>) -> Result<Json<Session>, ApiError> {
    database(db, |store| Ok(Json(store.session()?))).await
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Consent {
    accepted: bool,
    protocol_version: String,
}

async fn consent(
    State(db): State<Database>,
    body: Result<Json<Consent>, JsonRejection>,
) -> Result<StatusCode, ApiError> {
    let consent = payload(body)?;
    if consent.protocol_version != PROTOCOL_VERSION {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Versão do consentimento desatualizada.",
        ));
    }
    database(db, move |store| {
        store.consent(consent.accepted)?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

async fn questionnaire(
    State(db): State<Database>,
) -> Result<Json<&'static catalog::Questionnaire>, ApiError> {
    if catalog::fixture().is_none() {
        return Err(ApiError(StatusCode::NOT_FOUND, "Tarefa indisponível."));
    }
    database(db, |store| {
        if !store.questionnaire_allowed()? {
            return Err(StoreError::ConsentRequired.into());
        }
        Ok(Json(&*QUESTIONNAIRE))
    })
    .await
}

async fn submit(
    State(db): State<Database>,
    body: Result<Json<Submission>, JsonRejection>,
) -> Result<Json<Report>, ApiError> {
    let submission = payload(body)?;
    database(db, move |store| Ok(Json(store.submit(submission)?))).await
}

async fn export(State(db): State<Database>) -> Result<impl IntoResponse, ApiError> {
    database(db, |store| {
        Ok((
            [(
                header::CONTENT_DISPOSITION,
                "attachment; filename=hirs-export.json",
            )],
            Json(store.export()?),
        ))
    })
    .await
}

async fn delete_data(State(db): State<Database>) -> Result<StatusCode, ApiError> {
    database(db, |store| {
        store.delete_all()?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

#[cfg(test)]
mod tests;

async fn multidimensional_psychometrics_demo()
-> Json<&'static crate::research::hpcl::multidimensional::Report> {
    Json(&crate::research::hpcl::multidimensional::REPORT)
}
