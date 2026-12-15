use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::{Store, StoreError, digital::Context};

const CONSENT_VERSION: &str = "1.0.0";
pub(super) const MAX_BYTES: usize = 4096;

#[derive(Serialize)]
struct Activity {
    id: &'static str,
    version: &'static str,
    category: &'static str,
    name: &'static str,
    prompt: &'static str,
}

const ACTIVITIES: [Activity; 3] = [
    Activity {
        id: "diario",
        version: "1.0.0",
        category: "autorrelato",
        name: "Diário de pesquisa",
        prompt: "Descreva um episódio que você observou hoje. Onde aconteceu e o que você fez?",
    },
    Activity {
        id: "trajetoria",
        version: "1.0.0",
        category: "autorrelato",
        name: "Entrevista autobiográfica",
        prompt: "Escolha uma transição de sua trajetória. O que mudou na rotina e quais recursos estavam disponíveis?",
    },
    Activity {
        id: "contextos",
        version: "1.0.0",
        category: "autorreflexao",
        name: "Autorreflexão sobre contextos",
        prompt: "Compare duas situações em que você fez a mesma atividade. Quais diferenças concretas você percebeu?",
    },
];

pub(super) fn known_notebook_activity(id: &str, edition: &str) -> bool {
    ACTIVITIES
        .iter()
        .any(|activity| activity.id == id && activity.version == edition)
}

pub fn protocol() -> serde_json::Value {
    serde_json::json!({
        "version": CONSENT_VERSION,
        "assessment_import_consent_version": super::professional::IMPORT_CONSENT,
        "max_bytes": MAX_BYTES,
        "text": "Autorizo o armazenamento local cifrado do meu apelido e dos registros que eu decidir escrever. Posso parar, revogar, exportar ou excluir. As atividades são de autorrelato e autorreflexão, sem escore psicométrico ou diagnóstico.",
        "activities": ACTIVITIES
    })
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Register {
    pub alias: String,
    pub consent_version: String,
    pub accepted: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreateEntry {
    pub id: Uuid,
    pub activity_id: String,
    pub activity_version: String,
    pub context: Option<Context>,
    pub narrative: String,
}

#[derive(Serialize)]
pub struct Profile {
    alias: String,
    pub(super) consent_version: String,
    pub(super) accepted_at: String,
    revoked_at: Option<String>,
    pub(super) active: bool,
}

#[derive(Serialize)]
pub struct Entry {
    id: String,
    activity_id: String,
    activity_label: Option<&'static str>,
    protocol_guide_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    experiment: Option<crate::research::hmaa::cognitive::Report>,
    activity_version: String,
    consent_version: String,
    consent_accepted_at: String,
    context: Option<String>,
    narrative: String,
    recorded_at: String,
}

#[derive(Serialize)]
pub struct Notebook {
    profile: Option<Profile>,
    entries: Vec<Entry>,
    sessions: Vec<SessionPlan>,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum PlanKind {
    Autorreflexao,
    Observacao,
    Experimento,
    Avaliacao,
    Hipotese,
}

impl PlanKind {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Autorreflexao => "autorreflexao",
            Self::Observacao => "observacao",
            Self::Experimento => "experimento",
            Self::Avaliacao => "avaliacao",
            Self::Hipotese => "hipotese",
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Schedule {
    id: Uuid,
    kind: PlanKind,
    title: String,
    planned_for: Option<String>,
}

#[derive(Serialize, PartialEq)]
pub struct SessionPlan {
    id: String,
    kind: String,
    title: String,
    planned_for: Option<String>,
    status: String,
    created_at: String,
    closed_at: Option<String>,
    stopped: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Stop {
    Recusada,
    Interrompida,
}

const PLAN_SELECT: &str =
    "SELECT id,kind,title,planned_for,status,created_at,closed_at,stopped FROM research_sessions";

fn read_plan(row: &rusqlite::Row<'_>) -> rusqlite::Result<SessionPlan> {
    Ok(SessionPlan {
        id: row.get(0)?,
        kind: row.get(1)?,
        title: row.get(2)?,
        planned_for: row.get(3)?,
        status: row.get(4)?,
        created_at: row.get(5)?,
        closed_at: row.get(6)?,
        stopped: row.get(7)?,
    })
}

const SELECT: &str = "SELECT id,activity_id,activity_version,consent_version,consent_accepted_at,
                       context,narrative,recorded_at,protocol_guide_version FROM personal_entries";

fn read_entry(row: &rusqlite::Row<'_>) -> rusqlite::Result<Entry> {
    let activity_id = row.get::<_, String>(1)?;
    let activity_version = row.get::<_, String>(2)?;
    let guide_version: Option<String> = row.get(8)?;
    let activity_label = ACTIVITIES
        .iter()
        .find(|activity| activity.id == activity_id && activity.version == activity_version)
        .map(|activity| activity.name)
        .or_else(|| {
            let activity = crate::research::hmaa::activity(&activity_id)?;
            let protocol = activity.protocol.as_ref()?;
            (activity.edition == activity_version
                && guide_version.as_deref() == Some(protocol.execution.version))
            .then_some(activity.title)
        });
    let narrative = row.get::<_, String>(6)?;
    // The stored report carries the procedure; catalogue changes should not change its type.
    let experiment = guide_version
        .as_ref()
        .and_then(|_| serde_json::from_str(&narrative).ok());
    Ok(Entry {
        id: row.get(0)?,
        activity_id,
        activity_label,
        activity_version,
        consent_version: row.get(3)?,
        consent_accepted_at: row.get(4)?,
        context: row.get(5)?,
        narrative: if experiment.is_some() {
            "Observação estruturada da tarefa original.".into()
        } else {
            narrative
        },
        experiment,
        recorded_at: row.get(7)?,
        protocol_guide_version: guide_version,
    })
}

pub(super) fn profile(conn: &Connection) -> rusqlite::Result<Option<Profile>> {
    conn.query_row(
        "SELECT alias,consent_version,accepted_at,revoked_at FROM personal_profile WHERE id=1",
        [],
        |row| {
            let consent_version: String = row.get(1)?;
            let revoked_at: Option<String> = row.get(3)?;
            let active = consent_version == CONSENT_VERSION && revoked_at.is_none();
            Ok(Profile {
                alias: row.get(0)?,
                consent_version,
                accepted_at: row.get(2)?,
                revoked_at,
                active,
            })
        },
    )
    .optional()
}

pub fn notebook(conn: &Connection) -> rusqlite::Result<Notebook> {
    let entries = conn
        .prepare(&format!("{SELECT} ORDER BY recorded_at DESC, rowid DESC"))?
        .query_map([], read_entry)?
        .collect::<rusqlite::Result<_>>()?;
    let sessions = conn
        .prepare(&format!(
            "{PLAN_SELECT} ORDER BY created_at DESC, rowid DESC"
        ))?
        .query_map([], read_plan)?
        .collect::<rusqlite::Result<_>>()?;
    Ok(Notebook {
        profile: profile(conn)?,
        entries,
        sessions,
    })
}

impl Store {
    pub fn notebook(&self) -> rusqlite::Result<Notebook> {
        notebook(&self.conn)
    }

    pub fn register_personal(&mut self, request: Register) -> Result<(), StoreError> {
        if !request.accepted || request.consent_version != CONSENT_VERSION {
            return Err(StoreError::ConsentRequired);
        }
        let alias = request.alias.trim();
        if alias.is_empty() || alias.chars().count() > 60 || alias.chars().any(char::is_control) {
            return Err(StoreError::InvalidSubmission);
        }
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        if let Some(existing) = profile(&tx)?.filter(|profile| profile.active) {
            if existing.alias != alias {
                return Err(StoreError::Conflict);
            }
        } else {
            let changed = tx.execute(
                "INSERT INTO personal_profile(id,alias,consent_version,accepted_at)
                 VALUES (1,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                 ON CONFLICT(id) DO UPDATE SET alias=excluded.alias,
                    consent_version=excluded.consent_version,accepted_at=excluded.accepted_at,revoked_at=NULL
                 WHERE julianday(excluded.accepted_at) > julianday(personal_profile.accepted_at)",
                params![alias, CONSENT_VERSION],
            )?;
            if changed == 0 {
                return Err(StoreError::ConsentTimeUnavailable);
            }
        }
        tx.commit()?;
        Ok(())
    }

    pub fn add_personal_entry(&mut self, request: CreateEntry) -> Result<Entry, StoreError> {
        let narrative = request.narrative.trim();
        if request.id.get_version_num() != 4
            || narrative.is_empty()
            || narrative.contains('\0')
            || narrative.len() > MAX_BYTES
            || !known_notebook_activity(&request.activity_id, &request.activity_version)
        {
            return Err(StoreError::InvalidSubmission);
        }
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let active = profile(&tx)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;
        let id = request.id.to_string();
        let context = request.context.as_ref().map(Context::as_str);
        tx.execute(
            "INSERT INTO personal_entries(id,profile_id,activity_id,activity_version,consent_version,
                consent_accepted_at,context,narrative) VALUES (?,1,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
            params![id, request.activity_id, request.activity_version, active.consent_version, active.accepted_at,
                context, narrative],
        )?;
        let entry = tx.query_row(&format!("{SELECT} WHERE id=?"), [id], read_entry)?;
        if entry.narrative != narrative
            || entry.activity_id != request.activity_id
            || entry.activity_version != request.activity_version
            || entry.context.as_deref() != context
        {
            return Err(StoreError::Conflict);
        }
        tx.commit()?;
        Ok(entry)
    }

    pub fn schedule(&mut self, request: Schedule) -> Result<SessionPlan, StoreError> {
        let title = request.title.trim();
        if request.id.get_version_num() != 4
            || title.is_empty()
            || title.chars().count() > 120
            || title.chars().any(char::is_control)
        {
            return Err(StoreError::InvalidSubmission);
        }
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let active = profile(&tx)?
            .filter(|entry| entry.active)
            .ok_or(StoreError::ConsentRequired)?;
        if let Some(date) = request.planned_for.as_deref() {
            let valid: bool =
                tx.query_row("SELECT length(?1)=10 AND date(?1) IS ?1", [date], |row| {
                    row.get(0)
                })?;
            if !valid {
                return Err(StoreError::InvalidSubmission);
            }
        }
        let status = if matches!(request.kind, PlanKind::Avaliacao) {
            "aguarda_autorizacao"
        } else {
            "planejada"
        };
        let kind = request.kind.as_str();
        let id = request.id.to_string();
        tx.execute(
            "INSERT INTO research_sessions(id,profile_id,kind,title,planned_for,status,consent_version,consent_accepted_at)
             VALUES (?,1,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
            params![id, kind, title, request.planned_for, status, active.consent_version, active.accepted_at],
        )?;
        let plan = tx.query_row(&format!("{PLAN_SELECT} WHERE id=?"), [id], read_plan)?;
        if plan.kind != kind || plan.title != title || plan.planned_for != request.planned_for {
            return Err(StoreError::Conflict);
        }
        tx.commit()?;
        Ok(plan)
    }

    pub fn close_session(&mut self, id: Uuid) -> Result<(), StoreError> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        profile(&tx)?
            .filter(|entry| entry.active)
            .ok_or(StoreError::ConsentRequired)?;
        let id = id.to_string();
        let state = tx
            .query_row(
                "SELECT status FROM research_sessions WHERE id=? AND stopped IS NULL",
                [&id],
                |row| row.get::<_, String>(0),
            )
            .optional()?;
        match state.as_deref() {
            Some("planejada") => {
                tx.execute(
                    "UPDATE research_sessions SET status='encerrada',closed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",
                    [id],
                )?;
            }
            Some("encerrada") => (),
            _ => return Err(StoreError::Conflict),
        }
        tx.commit()?;
        Ok(())
    }

    pub fn delete_session_plan(&mut self, id: Uuid) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM research_sessions WHERE id=?", [id.to_string()])?;
        Ok(())
    }

    pub fn stop_session(&mut self, id: Uuid, decision: Stop) -> Result<(), StoreError> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        profile(&tx)?
            .filter(|entry| entry.active)
            .ok_or(StoreError::ConsentRequired)?;
        let decision = match decision {
            Stop::Recusada => "recusada",
            Stop::Interrompida => "interrompida",
        };
        let changed = tx.execute(
            "UPDATE research_sessions SET stopped=?1 WHERE id=?2 AND status IN ('planejada','aguarda_autorizacao')
                AND (stopped IS NULL OR stopped=?1)",
            params![decision, id.to_string()],
        )?;
        if changed != 1 {
            return Err(StoreError::Conflict);
        }
        tx.commit()?;
        Ok(())
    }

    pub fn revoke_personal(&mut self) -> rusqlite::Result<()> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.execute("DELETE FROM hmaa_drafts", [])?;
        tx.execute(
            "UPDATE personal_profile SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1 AND revoked_at IS NULL",
            [],
        )?;
        tx.commit()
    }

    pub fn delete_personal(&mut self) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM personal_profile WHERE id=1", [])?;
        Ok(())
    }

    pub fn delete_personal_entry(&mut self, id: Uuid) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM personal_entries WHERE id=?", [id.to_string()])?;
        Ok(())
    }
}
