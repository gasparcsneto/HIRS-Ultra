//! Transcribes an externally reported result with declared provenance.
use rusqlite::{Connection, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::{Store, StoreError, personal};

pub const IMPORT_CONSENT: &str = "1.0.0";

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Import {
    id: Uuid,
    accepted: bool,
    consent_version: String,
    result: Fields,
}

#[derive(Deserialize, Serialize, PartialEq)]
#[serde(deny_unknown_fields)]
struct Fields {
    instrument: String,
    edition: String,
    measure: String,
    reported_value: f64,
    unit: String,
    assessed_on: String,
    professional_reference: String,
    document_sha256: Option<String>,
}

#[derive(Serialize)]
pub struct ExternalResult {
    id: String,
    #[serde(flatten)]
    result: Fields,
    imported_at: String,
    profile_consent_version: String,
    profile_accepted_at: String,
    import_consent_version: String,
    provenance: &'static str,
}

const SELECT: &str = "SELECT id,instrument,edition,measure,reported_value,unit,assessed_on,
    professional_reference,document_sha256,imported_at,profile_consent_version,profile_accepted_at,
    import_consent_version FROM professional_results";

fn read(row: &rusqlite::Row<'_>) -> rusqlite::Result<ExternalResult> {
    Ok(ExternalResult {
        id: row.get(0)?,
        result: Fields {
            instrument: row.get(1)?,
            edition: row.get(2)?,
            measure: row.get(3)?,
            reported_value: row.get(4)?,
            unit: row.get(5)?,
            assessed_on: row.get(6)?,
            professional_reference: row.get(7)?,
            document_sha256: row.get(8)?,
        },
        imported_at: row.get(9)?,
        profile_consent_version: row.get(10)?,
        profile_accepted_at: row.get(11)?,
        import_consent_version: row.get(12)?,
        provenance: "resultado_externo_declarado",
    })
}

pub fn all(conn: &Connection) -> rusqlite::Result<Vec<ExternalResult>> {
    conn.prepare(&format!("{SELECT} ORDER BY imported_at DESC, rowid DESC"))?
        .query_map([], read)?
        .collect()
}

impl Store {
    pub fn professional_results(&self) -> rusqlite::Result<Vec<ExternalResult>> {
        all(&self.conn)
    }

    pub fn import_professional(&mut self, request: Import) -> Result<ExternalResult, StoreError> {
        self.import_professional_batch(vec![request])?
            .pop()
            .ok_or(StoreError::Database)
    }

    pub fn import_professional_batch(
        &mut self,
        requests: Vec<Import>,
    ) -> Result<Vec<ExternalResult>, StoreError> {
        let mut ids = std::collections::HashSet::new();
        if !(1..=12).contains(&requests.len())
            || !requests.iter().all(|request| ids.insert(request.id))
        {
            return Err(StoreError::InvalidSubmission);
        }
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let consent = personal::profile(&tx)?
            .filter(|p| p.active)
            .ok_or(StoreError::ConsentRequired)?;
        let results = requests
            .into_iter()
            .map(|request| import_one(&tx, &consent, request))
            .collect::<Result<_, _>>()?;
        tx.commit()?;
        Ok(results)
    }

    pub fn delete_professional(&mut self, id: Uuid) -> rusqlite::Result<()> {
        self.conn.execute(
            "DELETE FROM professional_results WHERE id=?",
            [id.to_string()],
        )?;
        Ok(())
    }
}

fn import_one(
    tx: &Connection,
    consent: &personal::Profile,
    request: Import,
) -> Result<ExternalResult, StoreError> {
    if !request.accepted || request.consent_version != IMPORT_CONSENT {
        return Err(StoreError::ConsentRequired);
    }
    let mut r = request.result;
    if request.id.get_version_num() != 4
        || !r.reported_value.is_finite()
        || [
            (&r.instrument, 110),
            (&r.edition, 60),
            (&r.measure, 110),
            (&r.unit, 40),
            (&r.professional_reference, 100),
        ]
        .iter()
        .any(|(text, limit)| {
            text.trim().is_empty()
                || text.chars().count() > *limit
                || text.chars().any(char::is_control)
        })
        || r.document_sha256.as_ref().is_some_and(|hash| {
            hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit())
        })
    {
        return Err(StoreError::InvalidSubmission);
    }
    let valid_date = tx.query_row(
        "SELECT length(?1)=10 AND date(?1, '+0 days') IS ?1",
        [&r.assessed_on],
        |row| row.get::<_, bool>(0),
    )?;
    if !valid_date {
        return Err(StoreError::InvalidSubmission);
    }
    for value in [
        &mut r.instrument,
        &mut r.edition,
        &mut r.measure,
        &mut r.unit,
        &mut r.professional_reference,
    ] {
        *value = value.trim().to_owned();
    }
    if let Some(hash) = &mut r.document_sha256 {
        hash.make_ascii_lowercase();
    }
    let id = request.id.to_string();
    let changed = tx.execute(
            "INSERT INTO professional_results(id,profile_id,instrument,edition,measure,reported_value,unit,
                assessed_on,professional_reference,document_sha256,profile_consent_version,profile_accepted_at,import_consent_version)
             VALUES (?1,1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12) ON CONFLICT(id) DO NOTHING",
            params![id, r.instrument, r.edition, r.measure, r.reported_value,
                r.unit, r.assessed_on, r.professional_reference,
                r.document_sha256,
                consent.consent_version, consent.accepted_at, IMPORT_CONSENT],
        )?;
    let result = tx.query_row(&format!("{SELECT} WHERE id=?"), [&id], read)?;
    if changed == 0 && result.result != r {
        return Err(StoreError::Conflict);
    }
    Ok(result)
}
