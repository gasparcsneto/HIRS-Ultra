pub mod assessment;
pub mod digital;
pub mod evidence;
pub mod personal;
pub mod planning;
pub mod professional;

use std::{
    error::Error,
    fs::File,
    io::{self, ErrorKind},
    path::{Path, PathBuf},
    sync::Mutex,
};

use rusqlite::{Connection, OpenFlags, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    catalog::{self, Answer, PROTOCOL_VERSION},
    maintenance::{
        check_private_directory, check_private_file, create_private_directory,
        private_open_options, validate_key,
    },
};

pub type StartupResult<T> = Result<T, Box<dyn Error + Send + Sync>>;

pub struct Store {
    conn: Connection,
    path: PathBuf,
    _process_lock: File,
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
    pub exact_count: u32,
    pub item_count: u32,
    pub source: String,
    pub uncertainty: String,
    pub evidence_type: &'static str,
    pub item_results: Option<Vec<catalog::ItemResult>>,
}

#[derive(Serialize)]
pub struct Export {
    schema_version: &'static str,
    consent_events: Vec<ConsentEvent>,
    runs: Vec<Report>,
    digital_sources: Vec<digital::Observation>,
    personal_research: personal::Notebook,
    professional_results: Vec<professional::ExternalResult>,
    evidence_links: Vec<evidence::Link>,
    assessment: assessment::Export,
}

#[derive(Debug)]
pub enum StoreError {
    Database,
    InvalidSubmission,
    ConsentRequired,
    ConsentTimeUnavailable,
    Conflict,
}

impl From<rusqlite::Error> for StoreError {
    fn from(_: rusqlite::Error) -> Self {
        Self::Database
    }
}

impl Store {
    pub fn open(directory: &Path, key: &str) -> StartupResult<Self> {
        Self::open_internal(directory, key, true)
    }

    pub fn check(directory: &Path, key: &str) -> StartupResult<i64> {
        validate_key(key)?;
        check_private_directory(directory)?;
        let _process_lock = lock_directory(directory)?;
        let path = directory.join("hirs.sqlite3");
        check_private_file(&private_open_options().read(true).open(&path)?)?;
        inspect_database(&path, key)
    }

    pub fn recover_access(directory: &Path, key: &str, access_path: &Path) -> StartupResult<()> {
        let store = Self::open_internal(directory, key, false)?;
        verify_integrity(&store.conn)?;
        verify_schema(&store.conn)?;
        crate::auth::replace_access(access_path, key)
    }

    pub fn backup(directory: &Path, key: &str, destination: &Path) -> StartupResult<()> {
        let parent = destination
            .parent()
            .ok_or("indique o arquivo de backup em uma pasta privada")?;
        check_private_directory(parent)?;
        let store = Self::open_internal(directory, key, false)?;
        store.backup_to(destination, parent)
    }

    pub fn restore(directory: &Path, key: &str, backup: &Path) -> StartupResult<()> {
        validate_key(key)?;
        check_private_directory(directory)?;
        check_private_directory(
            backup
                .parent()
                .ok_or("indique uma cópia em pasta privada")?,
        )?;
        let _process_lock = lock_directory(directory)?;
        let destination = directory.join("hirs.sqlite3");
        if destination.symlink_metadata().is_ok() {
            return Err("o banco de destino já existe".into());
        }
        let mut source = private_open_options().read(true).open(backup)?;
        check_private_file(&source)?;
        let mut temporary = tempfile::NamedTempFile::new_in(directory)?;
        io::copy(&mut source, &mut temporary)?;
        temporary.as_file().sync_all()?;
        inspect_database(temporary.path(), key)?;
        temporary
            .persist_noclobber(destination)
            .map_err(|error| error.error)?;
        File::open(directory)?.sync_all()?;
        Ok(())
    }

    fn open_internal(directory: &Path, key: &str, create: bool) -> StartupResult<Self> {
        validate_key(key)?;
        if !directory.is_absolute() {
            return Err("HIRS_DATA_DIR deve ser um caminho absoluto".into());
        }
        if create {
            create_private_directory(directory)?;
        } else {
            check_private_directory(directory)?;
        }
        let process_lock = lock_directory(directory)?;
        let path = directory.join("hirs.sqlite3");
        if create {
            match private_open_options()
                .write(true)
                .create_new(true)
                .open(&path)
            {
                Ok(_) => (),
                Err(error) if error.kind() == ErrorKind::AlreadyExists => (),
                Err(error) => return Err(error.into()),
            }
        }
        check_private_file(&private_open_options().read(true).open(&path)?)?;
        let flags = OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NOFOLLOW;
        let mut conn = open_keyed_connection(&path, key, flags)?;
        let cipher: String = conn.pragma_query_value(None, "cipher_version", |row| row.get(0))?;
        if cipher.is_empty() {
            return Err("SQLCipher indisponível".into());
        }
        conn.query_row("SELECT count(*) FROM sqlite_master", [], |_| Ok(()))?;
        let journal: String =
            conn.query_row("PRAGMA journal_mode = DELETE", [], |row| row.get(0))?;
        if journal != "delete" {
            return Err("modo de journal incompatível com a operação local".into());
        }
        conn.execute_batch(
            "PRAGMA foreign_keys = ON;
             PRAGMA temp_store = MEMORY;
             PRAGMA secure_delete = ON;",
        )?;
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let version = tx.pragma_query_value(None, "user_version", |row| row.get::<_, i64>(0))?;
        if !((1..=SCHEMA_VERSION).contains(&version) || create && version == 0) {
            return Err("versão de banco incompatível".into());
        }
        if create && version < SCHEMA_VERSION {
            for migration in &MIGRATIONS[version as usize..] {
                tx.execute_batch(migration)?;
            }
            tx.pragma_update(None, "user_version", SCHEMA_VERSION)?;
        }
        tx.commit()?;
        Ok(Self {
            conn,
            path,
            _process_lock: process_lock,
        })
    }

    fn backup_to(&self, destination: &Path, parent: &Path) -> StartupResult<()> {
        verify_integrity(&self.conn)?;
        verify_schema(&self.conn)?;
        let mut source = private_open_options().read(true).open(&self.path)?;
        let mut temporary = tempfile::NamedTempFile::new_in(parent)?;
        io::copy(&mut source, &mut temporary)?;
        temporary.as_file().sync_all()?;
        temporary
            .persist_noclobber(destination)
            .map_err(|error| error.error)?;
        File::open(parent)?.sync_all()?;
        Ok(())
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
                u32::try_from(exact_count).map_err(|_| StoreError::Database)?,
                u32::try_from(item_count).map_err(|_| StoreError::Database)?,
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
        let digital_sources = digital::all(&tx)?;
        let personal_research = personal::notebook(&tx)?;
        let professional_results = professional::all(&tx)?;
        let evidence_links = evidence::links(&tx, None)?;
        let assessment = assessment::export(&tx)?;
        tx.commit()?;
        Ok(Export {
            schema_version: "1.15.0",
            consent_events,
            runs,
            digital_sources,
            personal_research,
            professional_results,
            evidence_links,
            assessment,
        })
    }

    pub fn delete_all(&mut self) -> rusqlite::Result<()> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.execute_batch(
            "DELETE FROM runs; DELETE FROM consent_events; DELETE FROM digital_sources; DELETE FROM personal_profile;",
        )?;
        tx.commit()
    }
}

pub(crate) const MIGRATIONS: [&str; 12] = [
    include_str!("../migrations/0001_foundation.sql"),
    include_str!("../migrations/0002_digital_sources.sql"),
    include_str!("../migrations/0003_personal_research.sql"),
    include_str!("../migrations/0004_operations.sql"),
    include_str!("../migrations/0005_external_results.sql"),
    include_str!("../migrations/0006_planning_and_text.sql"),
    include_str!("../migrations/0007_evidence_and_text.sql"),
    include_str!("../migrations/0008_hmaa.sql"),
    include_str!("../migrations/0009_assessment_sessions.sql"),
    include_str!("../migrations/0010_assessment_time.sql"),
    include_str!("../migrations/0011_guided_assessment.sql"),
    include_str!("../migrations/0012_research_session_consent.sql"),
];
const SCHEMA_VERSION: i64 = MIGRATIONS.len() as i64;

fn inspect_database(path: &Path, key: &str) -> StartupResult<i64> {
    let flags = OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NOFOLLOW;
    let conn = open_keyed_connection(path, key, flags)?;
    verify_integrity(&conn)?;
    verify_schema(&conn)
}

pub(crate) fn open_keyed_connection(
    path: &Path,
    key: &str,
    flags: OpenFlags,
) -> StartupResult<Connection> {
    // SQLite can report its initialization before SQLCipher finishes its extra init.
    static OPEN_LOCK: Mutex<()> = Mutex::new(());
    let _guard = OPEN_LOCK
        .lock()
        .map_err(|_| "inicialização de conexão cifrada interrompida")?;
    let conn = Connection::open_with_flags(path, flags)?;
    conn.pragma_update(None, "key", key)?;
    Ok(conn)
}

fn verify_schema(conn: &Connection) -> StartupResult<i64> {
    let version = conn.pragma_query_value(None, "user_version", |row| row.get::<_, i64>(0))?;
    if !(1..=SCHEMA_VERSION).contains(&version) {
        return Err("versão de banco incompatível".into());
    }
    for (since, query) in [
        (1, "SELECT id, protocol_version FROM consent_events WHERE 0"),
        (1, "SELECT id, exact_count FROM runs WHERE 0"),
        (2, "SELECT id, channel FROM digital_sources WHERE 0"),
        (
            3,
            "SELECT id, consent_version FROM personal_profile WHERE 0",
        ),
        (
            3,
            "SELECT id, activity_version FROM personal_entries WHERE 0",
        ),
        (
            4,
            "SELECT id, theme, document_units FROM digital_sources WHERE 0",
        ),
        (
            4,
            "SELECT id, profile_id, status FROM research_sessions WHERE 0",
        ),
        (
            5,
            "SELECT id, reported_value, professional_reference FROM professional_results WHERE 0",
        ),
        (5, "SELECT punctuation_marks FROM digital_sources WHERE 0"),
        (6, "SELECT paragraph_blocks FROM digital_sources WHERE 0"),
        (6, "SELECT stopped FROM research_sessions WHERE 0"),
        (
            7,
            "SELECT id, node_id, node_version, consent_accepted_at FROM evidence_links WHERE 0",
        ),
        (
            7,
            "SELECT method, context, observed_at FROM hiie_sources WHERE 0",
        ),
        (
            8,
            "SELECT revision, objective_revision, settings_json FROM hmaa_plan WHERE 0",
        ),
        (
            8,
            "SELECT id, activity_edition, evidence_id FROM hmaa_events WHERE 0",
        ),
        (9, "SELECT revision, opened_at FROM hmaa_sessions WHERE 0"),
        (10, "SELECT actual_minutes FROM hmaa_events WHERE 0"),
        (
            11,
            "SELECT protocol_guide_version FROM personal_entries WHERE 0",
        ),
        (
            11,
            "SELECT start_id, guide_version, answers_json FROM hmaa_drafts WHERE 0",
        ),
    ] {
        if version >= since {
            conn.prepare(query)?;
        }
    }
    Ok(version)
}

fn lock_directory(directory: &Path) -> StartupResult<File> {
    let lock = private_open_options()
        .read(true)
        .write(true)
        .create(true)
        .open(directory.join("hirs.lock"))?;
    check_private_file(&lock)?;
    lock.try_lock()
        .map_err(|_| "outro processo HIRS usa este banco ou o bloqueio está indisponível")?;
    Ok(lock)
}

fn verify_integrity(conn: &Connection) -> StartupResult<()> {
    let mut cipher_check = conn.prepare("PRAGMA cipher_integrity_check")?;
    if cipher_check.query([])?.next()?.is_some() {
        return Err("verificação de integridade do SQLCipher falhou".into());
    }
    let result: String = conn.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
    if result != "ok" {
        return Err("verificação de integridade do SQLite falhou".into());
    }
    if conn
        .prepare("PRAGMA foreign_key_check")?
        .query([])?
        .next()?
        .is_some()
    {
        return Err("verificação da integridade referencial falhou".into());
    }
    Ok(())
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
    let answers: Vec<Answer> = serde_json::from_str(&answers_json).map_err(|error| {
        rusqlite::Error::FromSqlConversionFailure(8, rusqlite::types::Type::Text, Box::new(error))
    })?;
    let fixture_id: String = row.get(3)?;
    let fixture_version: String = row.get(4)?;
    let scoring_version: String = row.get(5)?;
    let item_results = catalog::fixture()
        .filter(|fixture| {
            fixture.id == fixture_id
                && fixture.version == fixture_version
                && fixture.scoring.version == scoring_version
        })
        .and_then(|_| catalog::item_results(&answers));
    Ok(Report {
        id: row.get(0)?,
        consent_event_id: row.get(1)?,
        protocol_version: row.get(2)?,
        fixture_id,
        fixture_version,
        scoring_version,
        recorded_at: row.get(6)?,
        context: row.get(7)?,
        answers,
        exact_count: row.get(9)?,
        item_count: row.get(10)?,
        source: row.get(11)?,
        uncertainty: row.get(12)?,
        evidence_type: "observacao",
        item_results,
    })
}
