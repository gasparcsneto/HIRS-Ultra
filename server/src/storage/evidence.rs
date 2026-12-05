//! Explicit, local connections between ontology revisions and authorized observations.
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

use super::{Store, StoreError, personal};
use crate::catalog::{CURATION, ONTOLOGY, REGISTRY, SKAE, SKAE_EXPANSION, SKAE_OTA};

#[derive(Deserialize, Serialize, Clone, Copy)]
#[serde(rename_all = "snake_case")]
enum Method {
    Dpe,
    Caderno,
    AvaliacaoExterna,
    Sessao,
}

impl Method {
    fn as_str(self) -> &'static str {
        match self {
            Self::Dpe => "dpe",
            Self::Caderno => "caderno",
            Self::AvaliacaoExterna => "avaliacao_externa",
            Self::Sessao => "sessao",
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum Direction {
    Relacionada,
    Contraria,
    Inconclusiva,
}

impl Direction {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Relacionada => "relacionada",
            Self::Contraria => "contraria",
            Self::Inconclusiva => "inconclusiva",
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LinkRequest {
    node_id: String,
    node_version: i64,
    source_id: Uuid,
    method: Method,
    direction: Direction,
    accepted: bool,
}

#[derive(Serialize)]
pub(super) struct Observation {
    pub(super) method: String,
    id: String,
    pub(super) context: Option<String>,
    pub(super) observed_at: String,
    evidence: String,
}

#[derive(Serialize)]
pub struct Link {
    pub(super) id: String,
    pub(super) node_id: String,
    pub(super) node_version: i64,
    pub(super) direction: String,
    linked_at: String,
    pub(super) consent_version: String,
    pub(super) consent_accepted_at: String,
    pub(super) observation: Observation,
}

#[derive(Serialize)]
struct Instrument<'a> {
    id: &'a Value,
    source: &'a Value,
    name: &'a Value,
    status: &'static str,
}

#[derive(Serialize)]
pub struct Dossier {
    version: &'static str,
    node: &'static Value,
    sources: Vec<&'static Value>,
    instruments: Vec<Instrument<'static>>,
    links: Vec<Link>,
    available: Vec<Observation>,
    judgment: &'static str,
    uncertainty: &'static str,
    next_activity: &'static str,
}

fn node(id: &str, revision: Option<i64>) -> Option<&'static Value> {
    ONTOLOGY["nodes"]
        .as_array()?
        .iter()
        .filter(|entry| {
            entry["id"] == id
                && entry["kind"] != "macrodominio"
                && entry["status"] != "descontinuado"
                && revision.is_none_or(|r| entry["version"] == r)
        })
        .max_by_key(|entry| entry["version"].as_i64())
}

fn instrument_matches(id: &Value) -> Vec<Instrument<'static>> {
    let discovery = [&*SKAE, &*SKAE_OTA, &*SKAE_EXPANSION, &*CURATION]
        .into_iter()
        .filter_map(|listing| listing["candidates"].as_array())
        .flatten();
    REGISTRY
        .instruments
        .iter()
        .chain(discovery)
        .filter(|entry| {
            entry["construct_ids"]
                .as_array()
                .is_some_and(|ids| ids.contains(id))
        })
        .map(|entry| Instrument {
            id: &entry["id"],
            source: &entry["source"],
            name: entry.get("name").unwrap_or(&entry["title"]),
            status: "uso_dependente_de_revisao",
        })
        .collect()
}

fn observation(row: &rusqlite::Row<'_>, first: usize) -> rusqlite::Result<Observation> {
    Ok(Observation {
        method: row.get(first)?,
        id: row.get(first + 1)?,
        context: row.get(first + 2)?,
        observed_at: row.get(first + 3)?,
        evidence: row.get(first + 4)?,
    })
}

pub fn links(conn: &Connection, id: Option<&str>) -> rusqlite::Result<Vec<Link>> {
    conn.prepare(
        "SELECT e.id, e.node_id, e.node_version, e.direction, e.linked_at, e.consent_version,
                e.consent_accepted_at, s.method, s.id, s.context, s.observed_at, s.evidence
         FROM evidence_links e JOIN hiie_sources s ON e.method=s.method AND e.source_id=s.id
         WHERE ?1 IS NULL OR e.node_id=?1 ORDER BY s.observed_at DESC, e.id",
    )?
    .query_map([id], |row| {
        Ok(Link {
            id: row.get(0)?,
            node_id: row.get(1)?,
            node_version: row.get(2)?,
            direction: row.get(3)?,
            linked_at: row.get(4)?,
            consent_version: row.get(5)?,
            consent_accepted_at: row.get(6)?,
            observation: observation(row, 7)?,
        })
    })?
    .collect()
}

#[derive(Serialize)]
pub struct Focus {
    pub node_id: String,
    pub links: u32,
    pub methods: u32,
    pub contexts: u32,
    pub contrary: u32,
    pub inconclusive: u32,
}

pub(super) fn focus(
    conn: &Connection,
    id: String,
    grant: &personal::Profile,
) -> Result<Focus, StoreError> {
    let selected = node(&id, None).ok_or(StoreError::InvalidSubmission)?;
    Ok(conn.query_row(
        "SELECT count(*), count(DISTINCT s.method), count(DISTINCT s.context),
                count(*) FILTER (WHERE e.direction='contraria'),
                count(*) FILTER (WHERE e.direction='inconclusiva')
         FROM evidence_links e JOIN hiie_sources s ON e.method=s.method AND e.source_id=s.id
         WHERE e.node_id=? AND e.node_version=? AND e.consent_version=? AND e.consent_accepted_at=?",
        params![id, selected["version"].as_i64(), grant.consent_version, grant.accepted_at],
        |row| {
            Ok(Focus {
                node_id: id.clone(),
                links: row.get(0)?,
                methods: row.get(1)?,
                contexts: row.get(2)?,
                contrary: row.get(3)?,
                inconclusive: row.get(4)?,
            })
        },
    )?)
}

#[derive(Serialize)]
pub struct CoverageRow {
    node_id: String,
    revision: i64,
    active_revision: bool,
    links: u32,
    contrary: u32,
    inconclusive: u32,
    methods: Vec<String>,
    contexts: Vec<String>,
    first_observed: String,
    last_observed: String,
}

impl Store {
    pub fn evidence_coverage(&self) -> Result<Vec<CoverageRow>, StoreError> {
        personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;
        let mut query = self.conn.prepare(
            "SELECT e.node_id, e.node_version, count(*),
                    count(*) FILTER (WHERE e.direction='contraria'),
                    count(*) FILTER (WHERE e.direction='inconclusiva'),
                    group_concat(DISTINCT s.method), group_concat(DISTINCT s.context),
                    min(s.observed_at), max(s.observed_at)
             FROM evidence_links e JOIN hiie_sources s ON e.method=s.method AND e.source_id=s.id
             GROUP BY e.node_id, e.node_version ORDER BY max(s.observed_at) DESC, e.node_id, e.node_version DESC",
        )?;
        let rows = query.query_map([], |row| {
            let node_id: String = row.get(0)?;
            let revision = row.get(1)?;
            let split = |i| -> rusqlite::Result<Vec<String>> {
                let grouped: Option<String> = row.get(i)?;
                let mut labels: Vec<_> = grouped
                    .unwrap_or_default()
                    .split(',')
                    .filter(|label| !label.is_empty())
                    .map(str::to_owned)
                    .collect();
                labels.sort_unstable();
                Ok(labels)
            };
            Ok(CoverageRow {
                active_revision: node(&node_id, None)
                    .is_some_and(|entry| entry["version"] == revision),
                node_id,
                revision,
                links: row.get(2)?,
                contrary: row.get(3)?,
                inconclusive: row.get(4)?,
                methods: split(5)?,
                contexts: split(6)?,
                first_observed: row.get(7)?,
                last_observed: row.get(8)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn evidence_dossier(&self, id: String) -> Result<Dossier, StoreError> {
        let node = node(&id, None).ok_or(StoreError::InvalidSubmission)?;
        personal::profile(&self.conn)?
            .filter(|p| p.active)
            .ok_or(StoreError::ConsentRequired)?;
        let linked = links(&self.conn, Some(&id))?;
        let available = self
            .conn
            .prepare(
                "SELECT method, id, context, observed_at, evidence FROM hiie_sources
                 WHERE NOT EXISTS (SELECT 1 FROM evidence_links e
                    WHERE e.node_id=?1 AND e.node_version=?2
                    AND e.method=hiie_sources.method AND e.source_id=hiie_sources.id)
                 ORDER BY observed_at DESC, method, id LIMIT 60",
            )?
            .query_map(params![id, node["version"].as_i64()], |row| {
                observation(row, 0)
            })?
            .collect::<rusqlite::Result<_>>()?;
        let evidence_sources = node["source_ids"].as_array().expect("fontes da ontologia");
        let sources = ONTOLOGY["sources"]
            .as_array()
            .expect("catálogo de fontes")
            .iter()
            .filter(|entry| evidence_sources.contains(&entry["id"]))
            .collect();
        let next_activity = if linked.iter().any(|link| link.direction == "contraria") {
            "Descreva as diferenças de contexto e método. Se desejar, faça uma nova observação antes de interpretar a divergência."
        } else if linked.is_empty() {
            "Se desejar, planeje uma observação com contexto declarado ou vincule um registro existente que considere pertinente."
        } else {
            "Confira a redundância. Uma observação em outra ocasião ou por outro método pode ampliar a cobertura."
        };
        Ok(Dossier {
            version: "1.0.0",
            node,
            sources,
            instruments: instrument_matches(&node["id"]),
            links: linked,
            available,
            judgment: "abstencao_sem_modelo_de_medicao_autorizado",
            uncertainty: "Incerteza de medida conjunta indisponível. Os vínculos expressam julgamentos declarados.",
            next_activity,
        })
    }

    pub fn link_evidence(&mut self, request: LinkRequest) -> Result<(), StoreError> {
        if !request.accepted || node(&request.node_id, Some(request.node_version)).is_none() {
            return Err(StoreError::InvalidSubmission);
        }
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let consent = personal::profile(&tx)?
            .filter(|p| p.active)
            .ok_or(StoreError::ConsentRequired)?;
        let method = request.method.as_str();
        let id = request.source_id.to_string();
        tx.query_row(
            "SELECT 1 FROM hiie_sources WHERE method=? AND id=?",
            params![method, id],
            |_| Ok(()),
        )
        .optional()?
        .ok_or(StoreError::InvalidSubmission)?;
        let mut bytes = [0; 16];
        getrandom::fill(&mut bytes).map_err(|_| StoreError::Database)?;
        let link_id = uuid::Builder::from_random_bytes(bytes).into_uuid();
        tx.execute(
            "INSERT INTO evidence_links(id, profile_id, node_id, node_version, method, source_id,
             direction, consent_version, consent_accepted_at)
             VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(node_id, node_version, method, source_id) DO UPDATE
             SET direction=excluded.direction, consent_version=excluded.consent_version,
                 consent_accepted_at=excluded.consent_accepted_at,
                 linked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
             WHERE direction<>excluded.direction OR consent_accepted_at<>excluded.consent_accepted_at",
            params![
                link_id.to_string(), request.node_id, request.node_version, method, id,
                request.direction.as_str(), consent.consent_version, consent.accepted_at,
            ],
        )?;
        tx.commit()?;
        Ok(())
    }

    pub fn unlink_evidence(&mut self, id: Uuid) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM evidence_links WHERE id=?", [id.to_string()])?;
        Ok(())
    }
}
