use std::{collections::HashSet, sync::LazyLock};

use rusqlite::{OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use zeroize::Zeroizing;

use super::{Store, StoreError};

pub const CONSENT_VERSION: &str = "1.0.0";
const EXTRACTOR_VERSION: &str = "1.5.0";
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
    ArquivoJson,
    ArquivoCsv,
    TextoColado,
}

impl Channel {
    fn as_str(&self) -> &'static str {
        match self {
            Self::ArquivoTxt => "arquivo_txt",
            Self::ArquivoJson => "arquivo_json",
            Self::ArquivoCsv => "arquivo_csv",
            Self::TextoColado => "texto_colado",
        }
    }
}

#[derive(Clone, Copy, Deserialize, PartialEq, Serialize)]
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
#[serde(rename_all = "snake_case")]
enum Theme {
    Aprendizagem,
    Projeto,
    Rotina,
    Comunicacao,
}

impl Theme {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Aprendizagem => "aprendizagem",
            Self::Projeto => "projeto",
            Self::Rotina => "rotina",
            Self::Comunicacao => "comunicacao",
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
    theme: Option<Theme>,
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
    characters: Option<u32>,
    words: Option<u32>,
    distinct_words: Option<u32>,
    nonempty_lines: Option<u32>,
    document_units: Option<u32>,
    theme: Option<String>,
    punctuation_marks: Option<u32>,
    paragraph_blocks: Option<u32>,
    mattr20: Option<f64>,
    evidence_type: &'static str,
}

const SELECT: &str = "SELECT id, channel, context, consent_version, extractor_version,
                       recorded_at, revoked_at, missing_reason, characters, words, distinct_words, nonempty_lines, document_units, theme, punctuation_marks, paragraph_blocks, mattr20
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
        document_units: row.get(12)?,
        theme: row.get(13)?,
        punctuation_marks: row.get(14)?,
        paragraph_blocks: row.get(15)?,
        mattr20: row.get(16)?,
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
        let (
            missing,
            characters,
            words,
            distinct_words,
            nonempty_lines,
            document_units,
            punctuation_marks,
            paragraph_blocks,
            mattr20,
        ) = match import.content {
            Content::Indisponivel => (
                Some("indisponivel"),
                None,
                None,
                None,
                None,
                None,
                None,
                None,
                None,
            ),
            Content::Texto { text } => {
                let text = Zeroizing::new(text);
                if text.len() > MAX_TEXT_BYTES || text.trim().is_empty() || text.contains('\0') {
                    return Err(StoreError::InvalidSubmission);
                }
                let normalized = parse_text(&import.channel, &text)?;
                let (document, units) = normalized
                    .as_ref()
                    .map_or((&text[..], 1), |(value, units)| (&value[..], *units));
                let (words, distinct) = count_words(document);
                (
                    None,
                    Some(document.chars().count() as u32),
                    Some(words as u32),
                    Some(distinct as u32),
                    Some(
                        document
                            .lines()
                            .filter(|line| !line.trim().is_empty())
                            .count() as u32,
                    ),
                    Some(units as u32),
                    Some(document.chars().filter(|c| ".,:;!?…".contains(*c)).count() as u32),
                    Some(count_blocks(document)),
                    mattr(document),
                )
            }
        };
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let id = import.id.to_string();
        let changed = tx.execute(
            "INSERT INTO digital_sources(id, channel, context, consent_version, extractor_version,
              missing_reason, characters, words, distinct_words, nonempty_lines, document_units, theme, punctuation_marks, paragraph_blocks, mattr20)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING",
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
                nonempty_lines,
                document_units,
                import.theme.as_ref().map(Theme::as_str),
                punctuation_marks,
                paragraph_blocks,
                mattr20,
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
             context=NULL, missing_reason=NULL, characters=NULL, words=NULL, distinct_words=NULL, nonempty_lines=NULL, document_units=NULL, theme=NULL, punctuation_marks=NULL, paragraph_blocks=NULL, mattr20=NULL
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

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct TextRow {
    texto: String,
}

type Document = Option<(Zeroizing<String>, usize)>;

fn parse_text(channel: &Channel, input: &str) -> Result<Document, StoreError> {
    let mut normalized = Zeroizing::new(String::new());
    let mut units = 0;
    let mut append = |value: &str| {
        let value = value.trim();
        if value.is_empty() || value.contains('\0') {
            return Err(StoreError::InvalidSubmission);
        }
        if units > 0 {
            normalized.push('\n');
        }
        normalized.push_str(value);
        units += 1;
        Ok(())
    };
    let input = input.strip_prefix('\u{feff}').unwrap_or(input);
    match channel {
        Channel::ArquivoTxt | Channel::TextoColado => return Ok(None),
        Channel::ArquivoJson => {
            let rows: Vec<TextRow> =
                serde_json::from_str(input).map_err(|_| StoreError::InvalidSubmission)?;
            for row in rows {
                append(&Zeroizing::new(row.texto))?;
            }
        }
        Channel::ArquivoCsv => {
            let mut reader = csv::Reader::from_reader(input.as_bytes());
            let header = reader
                .headers()
                .map_err(|_| StoreError::InvalidSubmission)?;
            if header.len() != 1 || header.get(0) != Some("texto") {
                return Err(StoreError::InvalidSubmission);
            }
            for row in reader.records() {
                let row = row.map_err(|_| StoreError::InvalidSubmission)?;
                append(row.get(0).ok_or(StoreError::InvalidSubmission)?)?;
            }
        }
    }
    if units == 0 {
        return Err(StoreError::InvalidSubmission);
    }
    Ok(Some((normalized, units)))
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

fn mattr(document: &str) -> Option<f64> {
    const WIDTH: usize = 20;
    let normalized = Zeroizing::new(document.to_lowercase());
    let tokens: Vec<_> = normalized
        .split(|character: char| !character.is_alphanumeric())
        .filter(|token| !token.is_empty())
        .collect();
    if tokens.len() < WIDTH {
        return None;
    }
    let windows = tokens.windows(WIDTH);
    let denominator = windows.len() * WIDTH;
    let unique: usize = windows
        .map(|window| window.iter().collect::<HashSet<_>>().len())
        .sum();
    Some(unique as f64 / denominator as f64)
}

fn count_blocks(document: &str) -> u32 {
    let mut previous = false;
    let mut count = 0;
    for line in document.lines() {
        let occupied = !line.trim().is_empty();
        count += u32::from(occupied && !previous);
        previous = occupied;
    }
    count
}

#[cfg(test)]
mod block_tests {
    use super::{count_blocks, mattr};

    #[test]
    fn atlas_field_catalogue_matches_the_versioned_extractor() {
        let catalogue: serde_json::Value =
            serde_json::from_str(include_str!("../../../catalog/dpe-indicator-fields.json"))
                .unwrap();
        assert_eq!(catalogue["extractor_version"], super::EXTRACTOR_VERSION);
        let fields = catalogue["fields"].as_object().unwrap();
        assert_eq!(fields.len(), 8);
        for field in [
            "characters",
            "words",
            "distinct_words",
            "nonempty_lines",
            "document_units",
            "punctuation_marks",
            "paragraph_blocks",
            "mattr20",
        ] {
            assert!(fields[field].is_string(), "{field}");
        }
    }

    #[test]
    fn lexical_window_handles_short_and_repeated_forms() {
        assert_eq!(mattr("curto"), None);
        assert_eq!(mattr(&"Lua LUA lua ".repeat(7)), Some(0.05));
        assert_eq!(
            mattr(&(0..21).map(|i| i.to_string()).collect::<Vec<_>>().join(" ")),
            Some(1.0)
        );
    }

    #[test]
    fn separates_blocks_only_at_blank_lines() {
        assert_eq!(count_blocks("\r\nα\r\nbeta\r\n \t\r\ngama\n\n"), 2);
        assert_eq!(count_blocks("um\ndois"), 1);
    }
}
