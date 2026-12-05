use std::{collections::HashSet, sync::LazyLock};

use rusqlite::{OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use zeroize::Zeroizing;

use super::{Store, StoreError};

pub const CONSENT_VERSION: &str = "1.0.0";
const EXTRACTOR_VERSION: &str = "1.1.0";
const MAX_TEXT_BYTES: usize = 16_384;

pub static CONSENT: LazyLock<serde_json::Value> = LazyLock::new(|| {
    serde_json::json!({
        "version": CONSENT_VERSION,
        "max_bytes": MAX_TEXT_BYTES,
        "text": "Autorizo o processamento local desta fonte para registrar somente contagens e metadados. Posso revogar o consentimento ou excluir o registro. O texto não será armazenado e as contagens não constituem pontuação psicológica."
    })
});

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Channel {
    ArquivoTxt,
    TextoColado,
}

impl Channel {
    fn as_str(&self) -> &'static str {
        match self {
            Self::ArquivoTxt => "arquivo_txt",
            Self::TextoColado => "texto_colado",
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Context {
    Estudo,
    Trabalho,
    Cotidiano,
}

impl Context {
    pub(super) fn as_str(&self) -> &'static str {
        match self {
            Self::Estudo => "estudo",
            Self::Trabalho => "trabalho",
            Self::Cotidiano => "cotidiano",
        }
    }
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Content {
    Texto { text: String },
    Indisponivel,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Import {
    id: Uuid,
    channel: Channel,
    context: Option<Context>,
    accepted: bool,
    consent_version: String,
    content: Content,
}

#[derive(Serialize)]
pub struct Observation {
    id: String,
    channel: String,
    context: Option<String>,
    consent_version: String,
    extractor_version: String,
    recorded_at: String,
    revoked_at: Option<String>,
    missing_reason: Option<String>,
    characters: Option<usize>,
    words: Option<usize>,
    distinct_words: Option<usize>,
    nonempty_lines: Option<usize>,
    evidence_type: &'static str,
}

const SELECT: &str = "SELECT id, channel, context, consent_version, extractor_version,
                       recorded_at, revoked_at, missing_reason, characters, words, distinct_words, nonempty_lines
                       FROM digital_sources";

fn read(row: &rusqlite::Row<'_>) -> rusqlite::Result<Observation> {
    Ok(Observation {
        id: row.get(0)?,
        channel: row.get(1)?,
        context: row.get(2)?,
        consent_version: row.get(3)?,
        extractor_version: row.get(4)?,
        recorded_at: row.get(5)?,
        revoked_at: row.get(6)?,
        missing_reason: row.get(7)?,
        characters: row.get(8)?,
        words: row.get(9)?,
        distinct_words: row.get(10)?,
        nonempty_lines: row.get(11)?,
        evidence_type: "observacao",
    })
}

pub fn all(conn: &rusqlite::Connection) -> rusqlite::Result<Vec<Observation>> {
    conn.prepare(&format!("{SELECT} ORDER BY recorded_at DESC, rowid DESC"))?
        .query_map([], read)?
        .collect()
}

impl Store {
    pub fn digital_sources(&self) -> rusqlite::Result<Vec<Observation>> {
        all(&self.conn)
    }

    pub fn import_text(&mut self, import: Import) -> Result<Observation, StoreError> {
        if !import.accepted || import.consent_version != CONSENT_VERSION {
            return Err(StoreError::ConsentRequired);
        }
        if import.id.get_version_num() != 4 {
            return Err(StoreError::InvalidSubmission);
        }
        let (missing, characters, words, distinct_words, nonempty_lines) = match import.content {
            Content::Indisponivel => (Some("indisponivel"), None, None, None, None),
            Content::Texto { text } => {
                let text = Zeroizing::new(text);
                if text.len() > MAX_TEXT_BYTES || text.trim().is_empty() {
                    return Err(StoreError::InvalidSubmission);
                }
                let (words, distinct) = count_words(&text);
                (
                    None,
                    Some(text.chars().count()),
                    Some(words),
                    Some(distinct),
                    Some(text.lines().filter(|line| !line.trim().is_empty()).count()),
                )
            }
        };
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let id = import.id.to_string();
        let changed = tx.execute(
            "INSERT INTO digital_sources(id, channel, context, consent_version, extractor_version,
              missing_reason, characters, words, distinct_words, nonempty_lines)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING",
            params![
                id,
                import.channel.as_str(),
                import.context.as_ref().map(Context::as_str),
                CONSENT_VERSION,
                EXTRACTOR_VERSION,
                missing,
                characters,
                words,
                distinct_words,
                nonempty_lines
            ],
        )?;
        if changed != 1 {
            return Err(StoreError::Conflict);
        }
        let result = tx.query_row(&format!("{SELECT} WHERE id = ?"), [&id], read)?;
        tx.commit()?;
        Ok(result)
    }

    pub fn revoke_source(&mut self, id: Uuid) -> rusqlite::Result<bool> {
        let changed = self.conn.execute(
            "UPDATE digital_sources SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
             context=NULL, missing_reason=NULL, characters=NULL, words=NULL, distinct_words=NULL, nonempty_lines=NULL
             WHERE id=? AND revoked_at IS NULL",
            [id.to_string()],
        )?;
        Ok(changed != 0
            || self
                .conn
                .query_row(
                    "SELECT 1 FROM digital_sources WHERE id=?",
                    [id.to_string()],
                    |_| Ok(()),
                )
                .optional()?
                .is_some())
    }

    pub fn delete_source(&mut self, id: Uuid) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM digital_sources WHERE id=?", [id.to_string()])?;
        Ok(())
    }
}

fn count_words(input: &str) -> (usize, usize) {
    let mut words = 0;
    let mut distinct = HashSet::new();
    for token in input
        .split(|character: char| !character.is_alphanumeric())
        .filter(|token| !token.is_empty())
    {
        words += 1;
        distinct.insert(token);
    }
    (words, distinct.len())
}
