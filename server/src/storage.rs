use std::{
    error::Error,
    fs::{DirBuilder, OpenOptions},
    io::ErrorKind,
    os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt},
    path::Path,
};

use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::catalog::{self, Answer, PROTOCOL_VERSION};

pub type StartupResult<T> = Result<T, Box<dyn Error + Send + Sync>>;

pub struct Store {
    conn: Connection,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct ConsentEvent {
    id: i64,
    protocol_version: String,
    action: String,
    occurred_at: String,
}

impl ConsentEvent {
    fn active(&self) -> bool {
        self.protocol_version == PROTOCOL_VERSION && self.action == "aceito"
    }
}

#[derive(Serialize)]
pub struct Session {
    pub consent_active: bool,
    pub runs: Vec<Report>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Submission {
    pub id: Uuid,
    pub fixture_version: String,
    pub answers: Vec<Answer>,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Report {
    pub id: String,
    pub consent_event_id: i64,
    pub protocol_version: String,
    pub fixture_id: String,
    pub fixture_version: String,
    pub scoring_version: String,
    pub recorded_at: String,
    pub context: String,
    pub answers: Vec<Answer>,
    pub exact_count: usize,
    pub item_count: usize,
    pub source: String,
    pub uncertainty: String,
    pub evidence_type: &'static str,
}

#[derive(Serialize)]
pub struct Export {
    schema_version: &'static str,
    consent_events: Vec<ConsentEvent>,
    runs: Vec<Report>,
}

#[derive(Debug)]
pub enum StoreError {
    Database,
    InvalidSubmission,
    ConsentRequired,
    Conflict,
}

impl From<rusqlite::Error> for StoreError {
    fn from(_: rusqlite::Error) -> Self {
        Self::Database
    }
}

impl Store {
    pub fn open(directory: &Path, key: &str) -> StartupResult<Self> {
        if key.len() != 64 || !key.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err("HIRS_DB_KEY requer 64 dígitos hexadecimais aleatórios".into());
        }
        if !directory.is_absolute() {
            return Err("HIRS_DATA_DIR deve ser um caminho absoluto".into());
        }
        match DirBuilder::new().mode(0o700).create(directory) {
            Ok(()) => (),
            Err(error) if error.kind() == ErrorKind::AlreadyExists => (),
            Err(error) => return Err(error.into()),
        }
        let metadata = directory.symlink_metadata()?;
        if !metadata.is_dir() || metadata.permissions().mode() & 0o077 != 0 {
            return Err("HIRS_DATA_DIR deve ser um diretório privado (modo 0700)".into());
        }
        let path = directory.join("hirs.sqlite3");
        match OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(&path)
        {
            Ok(_) => (),
            Err(error) if error.kind() == ErrorKind::AlreadyExists => (),
            Err(error) => return Err(error.into()),
        }
        let metadata = path.symlink_metadata()?;
        if !metadata.is_file() || metadata.permissions().mode() & 0o077 != 0 {
            return Err("hirs.sqlite3 deve ser um arquivo privado (modo 0600)".into());
        }
        let mut conn = Connection::open(&path)?;
        conn.pragma_update(None, "key", key)?;
        let cipher: String = conn.pragma_query_value(None, "cipher_version", |row| row.get(0))?;
        if cipher.is_empty() {
            return Err("SQLCipher indisponível".into());
        }
        conn.query_row("SELECT count(*) FROM sqlite_master", [], |_| Ok(()))?;
        conn.execute_batch(
            "PRAGMA foreign_keys = ON;
             PRAGMA journal_mode = DELETE;
             PRAGMA temp_store = MEMORY;
             PRAGMA secure_delete = ON;",
        )?;
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        match tx.pragma_query_value(None, "user_version", |row| row.get::<_, i64>(0))? {
            0 => {
                tx.execute_batch(include_str!("../migrations/0001_foundation.sql"))?;
                tx.pragma_update(None, "user_version", 1)?;
            }
            1 => (),
            _ => return Err("versão de banco incompatível".into()),
        }
        tx.commit()?;
        Ok(Self { conn })
    }

    pub fn session(&self) -> rusqlite::Result<Session> {
        Ok(Session {
            consent_active: latest_consent(&self.conn)?.is_some_and(|event| event.active()),
            runs: all_runs(&self.conn)?,
        })
    }

    pub fn consent(&mut self, accepted: bool) -> rusqlite::Result<()> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let active = latest_consent(&tx)?.is_some_and(|event| event.active());
        if accepted != active {
            let action = if accepted { "aceito" } else { "revogado" };
            tx.execute(
                "INSERT INTO consent_events(protocol_version, action) VALUES (?, ?)",
                params![PROTOCOL_VERSION, action],
            )?;
        }
        tx.commit()
    }

    pub fn questionnaire_allowed(&self) -> rusqlite::Result<bool> {
        Ok(latest_consent(&self.conn)?.is_some_and(|event| event.active()))
    }

    pub fn submit(&mut self, mut submission: Submission) -> Result<Report, StoreError> {
        let registered = catalog::fixture().ok_or(StoreError::InvalidSubmission)?;
        if submission.fixture_version != registered.version || submission.id.get_version_num() != 4
        {
            return Err(StoreError::InvalidSubmission);
        }
        let (exact_count, item_count) =
            catalog::score(&mut submission.answers).ok_or(StoreError::InvalidSubmission)?;
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let consent = latest_consent(&tx)?
            .filter(ConsentEvent::active)
            .ok_or(StoreError::ConsentRequired)?;
        let id = submission.id.to_string();
        if let Some(previous) = find_run(&tx, &id)? {
            if previous.answers != submission.answers
                || previous.fixture_version != registered.version
            {
                return Err(StoreError::Conflict);
            }
            return Ok(previous);
        }
        let answers =
            serde_json::to_string(&submission.answers).map_err(|_| StoreError::Database)?;
        tx.execute(
            "INSERT INTO runs (id, consent_event_id, protocol_version, fixture_id,
                fixture_version, scoring_version, context, answers_json, exact_count,
                item_count, source, uncertainty)
             VALUES (?, ?, ?, ?, ?, ?, 'demonstracao_sintetica', ?, ?, ?, ?, ?)",
            params![
                id,
                consent.id,
                consent.protocol_version,
                registered.id,
                registered.version,
                registered.scoring.version,
                answers,
                exact_count,
                item_count,
                registered.source,
                registered.scoring.uncertainty,
            ],
        )?;
        let report = find_run(&tx, &id)?.ok_or(StoreError::Database)?;
        tx.commit()?;
        Ok(report)
    }

    pub fn export(&mut self) -> rusqlite::Result<Export> {
        let tx = self.conn.transaction()?;
        let consent_events = tx
            .prepare(
                "SELECT id, protocol_version, action, occurred_at FROM consent_events ORDER BY id",
            )?
            .query_map([], read_consent)?
            .collect::<rusqlite::Result<_>>()?;
        let runs = all_runs(&tx)?;
        tx.commit()?;
        Ok(Export {
            schema_version: "1.0.0",
            consent_events,
            runs,
        })
    }

    pub fn delete_all(&mut self) -> rusqlite::Result<()> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.execute_batch("DELETE FROM runs; DELETE FROM consent_events;")?;
        tx.commit()
    }
}

fn read_consent(row: &rusqlite::Row<'_>) -> rusqlite::Result<ConsentEvent> {
    Ok(ConsentEvent {
        id: row.get(0)?,
        protocol_version: row.get(1)?,
        action: row.get(2)?,
        occurred_at: row.get(3)?,
    })
}

fn latest_consent(conn: &Connection) -> rusqlite::Result<Option<ConsentEvent>> {
    conn.query_row(
        "SELECT id, protocol_version, action, occurred_at FROM consent_events ORDER BY id DESC LIMIT 1",
        [],
        read_consent,
    ).optional()
}

const REPORT_SELECT: &str = "SELECT id, consent_event_id, protocol_version, fixture_id,
    fixture_version, scoring_version, recorded_at, context, answers_json, exact_count, item_count,
    source, uncertainty FROM runs";

fn all_runs(conn: &Connection) -> rusqlite::Result<Vec<Report>> {
    conn.prepare(&format!(
        "{REPORT_SELECT} ORDER BY recorded_at DESC, rowid DESC"
    ))?
    .query_map([], read_report)?
    .collect()
}

fn find_run(conn: &Connection, id: &str) -> rusqlite::Result<Option<Report>> {
    conn.query_row(&format!("{REPORT_SELECT} WHERE id = ?"), [id], read_report)
        .optional()
}

fn read_report(row: &rusqlite::Row<'_>) -> rusqlite::Result<Report> {
    let answers_json: String = row.get(8)?;
    let answers = serde_json::from_str(&answers_json).map_err(|error| {
        rusqlite::Error::FromSqlConversionFailure(8, rusqlite::types::Type::Text, Box::new(error))
    })?;
    Ok(Report {
        id: row.get(0)?,
        consent_event_id: row.get(1)?,
        protocol_version: row.get(2)?,
        fixture_id: row.get(3)?,
        fixture_version: row.get(4)?,
        scoring_version: row.get(5)?,
        recorded_at: row.get(6)?,
        context: row.get(7)?,
        answers,
        exact_count: row.get(9)?,
        item_count: row.get(10)?,
        source: row.get(11)?,
        uncertainty: row.get(12)?,
        evidence_type: "observacao",
    })
}
