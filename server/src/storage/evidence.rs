//! Explicit, local connections between ontology revisions and authorized observations.
use std::collections::{BTreeMap, BTreeSet};

use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

use super::{Store, StoreError, personal};
use crate::catalog::{
    CURATION, INSTRUMENT_LINEAGE, OBSERVATION_GUIDES, ONTOLOGY, REGISTRY, SKAE, SKAE_EXPANSION,
    SKAE_OTA, TPAE,
};
use crate::research::hmaa::ACTIVITIES;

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
    #[serde(skip)]
    pub(super) saved_versions: SavedProtocolVersions,
    #[serde(skip)]
    saved_experiment: bool,
}

#[derive(Clone, Default, Serialize)]
pub(super) struct SavedProtocolVersions {
    activity_version: Option<String>,
    protocol_guide_version: Option<String>,
}

impl Observation {
    pub(super) fn result_kind(&self) -> &'static str {
        match self.method.as_str() {
            "avaliacao_externa" => "resultado_externo_declarado",
            "caderno"
                if self.saved_experiment
                    || self.recorded_activity().is_some_and(|activity| {
                        activity.eligibility == "experimento_original_descritivo"
                    }) =>
            {
                "experimento_original"
            }
            _ => "observacao_descritiva",
        }
    }

    fn recorded_activity(&self) -> Option<&'static crate::research::hmaa::Activity> {
        if self.method != "caderno" {
            return None;
        }
        let activity = crate::research::hmaa::activity(&self.evidence)?;
        let guide = &activity.protocol.as_ref()?.execution;
        self.matches_recorded_protocol(activity.id, activity.edition, guide.version)
            .then_some(activity)
    }

    pub(super) fn matches_recorded_protocol(
        &self,
        activity: &str,
        edition: &str,
        guide_version: &str,
    ) -> bool {
        self.method == "caderno"
            && self.evidence == activity
            && self.saved_versions.activity_version.as_deref() == Some(edition)
            && self.saved_versions.protocol_guide_version.as_deref() == Some(guide_version)
    }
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
    lineage: Option<&'static Value>,
}

#[derive(Serialize)]
pub(super) struct StudyNode {
    id: &'static str,
    label: &'static Value,
    version: &'static Value,
    kind: &'static Value,
    scientific_class: Option<&'static Value>,
    operation: Option<&'static Value>,
    guide: Option<&'static Value>,
}

impl StudyNode {
    fn from_node(entry: &'static Value) -> Self {
        let id = entry["id"].as_str().expect("identificador do Atlas");
        Self {
            id,
            label: &entry["label"],
            version: &entry["version"],
            kind: &entry["kind"],
            scientific_class: entry["version"]
                .as_i64()
                .and_then(|v| crate::catalog::scientific_class(id, v)),
            operation: entry.get("operationalization"),
            guide: OBSERVATION_GUIDES["indicators"].get(id),
        }
    }
}

#[derive(Serialize)]
struct StudyRelation {
    predicate: &'static Value,
    direction: &'static str,
    node: StudyNode,
    source_ids: &'static Value,
}

#[derive(Serialize)]
struct ProtocolOutputReference {
    indicator: &'static str,
    revision: i64,
    field: &'static str,
    label: &'static Value,
}

#[derive(Serialize)]
struct ProtocolReference {
    id: &'static str,
    title: &'static str,
    level: u8,
    minutes: u16,
    scope: &'static str,
    edition: &'static str,
    method: crate::research::hmaa::Method,
    result_kind: &'static str,
    atlas_node: &'static str,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    matched_outputs: Vec<ProtocolOutputReference>,
}

#[derive(Serialize)]
struct Study {
    status: &'static str,
    related: Vec<StudyRelation>,
    indicators: Vec<StudyNode>,
    protocols: Vec<ProtocolReference>,
}

fn study_neighbors(selected: &'static Value) -> impl Iterator<Item = StudyRelation> {
    ONTOLOGY["relations"]
        .as_array()
        .expect("relações no Atlas")
        .iter()
        .filter_map(move |edge| {
            let is_selected = |side: &Value| {
                side["id"] == selected["id"] && side["version"] == selected["version"]
            };
            let (direction, endpoint) = if is_selected(&edge["from"]) {
                ("saida", &edge["to"])
            } else if is_selected(&edge["to"]) {
                ("entrada", &edge["from"])
            } else {
                return None;
            };
            let target = latest_node(endpoint["id"].as_str()?, None)?;
            (target["version"] == endpoint["version"]).then(|| StudyRelation {
                predicate: &edge["predicate"],
                direction,
                node: StudyNode::from_node(target),
                source_ids: &edge["source_ids"],
            })
        })
}

pub(super) fn observable_candidates(selected: &'static Value) -> Vec<StudyNode> {
    if selected["kind"] == "indicador" {
        return vec![StudyNode::from_node(selected)];
    }
    study_neighbors(selected)
        .filter(|edge| edge.direction == "entrada" && edge.predicate == "operacionaliza")
        .map(|edge| edge.node)
        .collect()
}

fn study(selected: &'static Value) -> Study {
    let indicators = observable_candidates(selected);
    let protocols = ACTIVITIES
        .iter()
        .filter_map(|item| {
            let protocol = item.protocol.as_ref()?;
            let contains = |id| id == selected["id"] || indicators.iter().any(|node| node.id == id);
            let matched_outputs = protocol
                .current_outputs()
                .filter(|output| contains(output.indicator))
                .filter_map(|output| {
                    let node = latest_node(output.indicator, Some(output.revision))?;
                    Some(ProtocolOutputReference {
                        indicator: output.indicator,
                        revision: output.revision,
                        field: output.field,
                        label: &node["label"],
                    })
                })
                .collect::<Vec<_>>();
            (contains(protocol.atlas_node) || !matched_outputs.is_empty()).then(|| {
                ProtocolReference {
                    id: item.id,
                    title: item.title,
                    level: item.level,
                    minutes: item.minutes,
                    scope: item.scope.expect("área de protocolo"),
                    edition: item.edition,
                    method: item.method,
                    result_kind: if item.eligibility == "experimento_original_descritivo" {
                        "experimento_original"
                    } else {
                        "observacao_descritiva"
                    },
                    atlas_node: protocol.atlas_node,
                    matched_outputs,
                }
            })
        })
        .collect();
    Study {
        status: if indicators.is_empty() {
            "operacionalizacao_pendente"
        } else {
            "indicadores_candidatos"
        },
        related: study_neighbors(selected).collect(),
        indicators,
        protocols,
    }
}

#[derive(Serialize)]
struct Vertex {
    kind: String,
    scientific_class: Option<String>,
    label: String,
    revision: String,
    reference: Option<String>,
}

#[derive(Serialize)]
struct Edge {
    from: String,
    to: String,
    relation: String,
    provenance: Vec<String>,
    scientific_class: &'static str,
    assertion: &'static str,
}

#[derive(Serialize)]
struct Graph {
    version: &'static str,
    ontology_release: &'static Value,
    root: String,
    nodes: BTreeMap<String, Vertex>,
    edges: Vec<Edge>,
    coverage: Vec<&'static str>,
    inference: &'static str,
    evaluated_psychometrically: bool,
}

impl Graph {
    fn attach(
        &mut self,
        from: &str,
        to: &str,
        relation: &str,
        provenance: Vec<String>,
        assertion: &'static str,
    ) {
        self.edges.push(Edge {
            from: from.into(),
            to: to.into(),
            relation: relation.into(),
            provenance,
            scientific_class: "relacao",
            assertion,
        });
    }

    fn ontology_node(&mut self, value: &Value) -> String {
        let id = value_string(&value["id"]);
        let revision = value_string(&value["version"]);
        let vertex = self.vertex(
            "hio",
            &id,
            &revision,
            value_string(&value["kind"]),
            value_string(&value["label"]),
            Some(id.clone()),
        );
        if let Some(entry) = self.nodes.get_mut(&vertex) {
            entry.scientific_class = value["version"]
                .as_i64()
                .and_then(|revision| crate::catalog::scientific_class(&id, revision))
                .and_then(|record| record["class"].as_str())
                .map(str::to_owned);
        }
        vertex
    }

    fn vertex(
        &mut self,
        namespace: &str,
        id: &str,
        revision: &str,
        kind: String,
        label: String,
        reference: Option<String>,
    ) -> String {
        let key = format!("{namespace}:{id}@{revision}");
        self.nodes.entry(key.clone()).or_insert(Vertex {
            scientific_class: match kind.as_str() {
                "evidencia_individual" => Some("evidencia".into()),
                "contexto" => Some("contexto".into()),
                _ => None,
            },
            kind,
            label,
            revision: revision.into(),
            reference,
        });
        key
    }

    fn catalogue_source(&mut self, id: &str) -> Option<String> {
        let source = ONTOLOGY["sources"]
            .as_array()?
            .iter()
            .find(|row| row["id"] == id)?;
        Some(self.vertex(
            "fonte",
            id,
            &value_string(&source["accessed_on"]),
            "referencia".into(),
            value_string(&source["citation"]),
            source["locator"].as_str().map(str::to_owned),
        ))
    }
}

fn value_string(value: &Value) -> String {
    value
        .as_str()
        .map_or_else(|| value.to_string(), str::to_owned)
}

fn current_links<'a>(
    selected: &'a Value,
    study: &'a Study,
    consent: &'a personal::Profile,
    links: &'a [Link],
) -> impl Iterator<Item = &'a Link> {
    links.iter().filter(move |link| {
        link.consent_accepted_at == consent.accepted_at
            && link.consent_version == consent.consent_version
            && ((selected["id"] == link.node_id && selected["version"] == link.node_version)
                || study
                    .indicators
                    .iter()
                    .any(|node| node.id == link.node_id && *node.version == link.node_version))
    })
}

#[derive(Serialize)]
struct RecordedProtocol {
    id: &'static str,
    title: &'static str,
    method: crate::research::hmaa::Method,
}

#[derive(Serialize)]
struct AtlasObservation {
    link_id: String,
    node: String,
    revision: i64,
    method: String,
    direction: String,
    context: Option<String>,
    observed_at: String,
    result_kind: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    recorded_protocol: Option<RecordedProtocol>,
    #[serde(flatten)]
    saved_versions: SavedProtocolVersions,
}

#[derive(Serialize)]
struct AtlasConvergence {
    node: String,
    revision: i64,
    distinct_sources: usize,
    methods: usize,
    contexts: BTreeSet<String>,
    missing_context: usize,
}

#[derive(Serialize)]
struct AtlasDisagreement {
    node: String,
    revision: i64,
    related: DirectionSummary,
    contrary: DirectionSummary,
}

#[derive(Serialize)]
struct DirectionSummary {
    records: usize,
    methods: BTreeSet<String>,
    contexts: BTreeSet<String>,
    missing_context: usize,
}

type DirectionRecords<'a> = BTreeMap<(&'a str, &'a str), Option<&'a str>>;

#[derive(Default)]
struct EvidenceDirections<'a> {
    related: DirectionRecords<'a>,
    contrary: DirectionRecords<'a>,
}

fn summarize_direction(records: &DirectionRecords<'_>) -> DirectionSummary {
    DirectionSummary {
        records: records.len(),
        methods: records.keys().map(|(method, _)| (*method).into()).collect(),
        contexts: records
            .values()
            .filter_map(|context| context.map(str::to_owned))
            .collect(),
        missing_context: records.values().filter(|context| context.is_none()).count(),
    }
}

#[derive(Serialize)]
struct AtlasMethodGroup {
    method: String,
    records: usize,
    result_kinds: BTreeMap<&'static str, usize>,
}

#[derive(Serialize)]
struct AtlasEvidence {
    observations: Vec<AtlasObservation>,
    declared_agreement: Vec<AtlasConvergence>,
    declared_disagreement: Vec<AtlasDisagreement>,
    supporting: usize,
    contrary: usize,
    inconclusive: usize,
    missing_context: usize,
    source_groups: Vec<AtlasMethodGroup>,
    independence: &'static str,
}

fn atlas_evidence(
    selected: &Value,
    study: &Study,
    consent: &personal::Profile,
    links: &[Link],
) -> AtlasEvidence {
    let current: Vec<_> = current_links(selected, study, consent, links).collect();
    let mut directions_by_node = BTreeMap::<_, EvidenceDirections<'_>>::new();
    let mut records_by_method = BTreeMap::<&str, BTreeMap<&'static str, BTreeSet<&str>>>::new();
    let observations: Vec<_> = current
        .iter()
        .map(|link| {
            let observation = &link.observation;
            if matches!(link.direction.as_str(), "relacionada" | "contraria") {
                let directions = directions_by_node
                    .entry((link.node_id.as_str(), link.node_version))
                    .or_default();
                let records = if link.direction == "relacionada" {
                    &mut directions.related
                } else {
                    &mut directions.contrary
                };
                records.insert(
                    (observation.method.as_str(), observation.id.as_str()),
                    observation.context.as_deref(),
                );
            }
            let result_kind = observation.result_kind();
            records_by_method
                .entry(&observation.method)
                .or_default()
                .entry(result_kind)
                .or_default()
                .insert(&observation.id);
            let recorded_protocol =
                observation
                    .recorded_activity()
                    .map(|activity| RecordedProtocol {
                        id: activity.id,
                        title: activity.title,
                        method: activity.method,
                    });
            AtlasObservation {
                link_id: link.id.clone(),
                node: link.node_id.clone(),
                revision: link.node_version,
                method: observation.method.clone(),
                direction: link.direction.clone(),
                context: observation.context.clone(),
                observed_at: observation.observed_at.clone(),
                result_kind,
                recorded_protocol,
                saved_versions: observation.saved_versions.clone(),
            }
        })
        .collect();
    let mut declared_agreement = Vec::new();
    let mut declared_disagreement = Vec::new();
    for ((node, revision), directions) in directions_by_node {
        let related = &directions.related;
        if related.len() >= 2 {
            let summary = summarize_direction(related);
            declared_agreement.push(AtlasConvergence {
                node: node.into(),
                revision,
                distinct_sources: summary.records,
                methods: summary.methods.len(),
                contexts: summary.contexts,
                missing_context: summary.missing_context,
            });
        }
        if !related.is_empty() && !directions.contrary.is_empty() {
            declared_disagreement.push(AtlasDisagreement {
                node: node.into(),
                revision,
                related: summarize_direction(related),
                contrary: summarize_direction(&directions.contrary),
            });
        }
    }
    AtlasEvidence {
        independence: "nao_estabelecida_pela_proveniencia",
        source_groups: records_by_method
            .into_iter()
            .map(|(method, by_kind)| AtlasMethodGroup {
                method: method.into(),
                records: by_kind.values().map(BTreeSet::len).sum(),
                result_kinds: by_kind
                    .into_iter()
                    .map(|(kind, ids)| (kind, ids.len()))
                    .collect(),
            })
            .collect(),
        supporting: observations
            .iter()
            .filter(|row| row.direction == "relacionada")
            .count(),
        contrary: observations
            .iter()
            .filter(|row| row.direction == "contraria")
            .count(),
        inconclusive: observations
            .iter()
            .filter(|row| row.direction == "inconclusiva")
            .count(),
        missing_context: observations
            .iter()
            .filter(|row| row.context.is_none())
            .count(),
        observations,
        declared_agreement,
        declared_disagreement,
    }
}

fn scientific_graph(
    selected: &'static Value,
    study: &Study,
    instruments: &[Instrument<'_>],
    consent: &personal::Profile,
    links: &[Link],
    atlas_evidence: &AtlasEvidence,
) -> Graph {
    let mut graph = Graph {
        version: "1.1.1",
        evaluated_psychometrically: false,
        ontology_release: &ONTOLOGY["release"],
        root: String::new(),
        nodes: BTreeMap::new(),
        edges: vec![],
        coverage: vec!["catalogada"],
        inference: "abstencao_sem_modelo_de_medicao_autorizado",
    };
    let root = graph.ontology_node(selected);
    graph.root.clone_from(&root);
    let sources = |ids: &Value| {
        ids.as_array()
            .into_iter()
            .flatten()
            .map(value_string)
            .collect::<Vec<_>>()
    };
    for source in sources(&selected["source_ids"]) {
        if let Some(vertex) = graph.catalogue_source(&source) {
            graph.attach(&root, &vertex, "cita", vec![source], "catalogo");
        }
    }
    for edge in &study.related {
        let Some(target) = latest_node(edge.node.id, edge.node.version.as_i64()) else {
            continue;
        };
        let other = graph.ontology_node(target);
        let (from, to) = if edge.direction == "entrada" {
            (&other, &root)
        } else {
            (&root, &other)
        };
        let source_ids = sources(edge.source_ids);
        for source in &source_ids {
            graph.catalogue_source(source);
        }
        graph.attach(
            from,
            to,
            &value_string(edge.predicate),
            source_ids,
            "catalogo",
        );
    }
    for indicator in &study.indicators {
        let Some(guide) = indicator.guide else {
            continue;
        };
        let version = value_string(&OBSERVATION_GUIDES["version"]);
        let Some(node) = latest_node(indicator.id, indicator.version.as_i64()) else {
            continue;
        };
        let subject = graph.ontology_node(node);
        for (attribute, relation) in [
            ("method", "propoe_metodo"),
            ("context", "propoe_contexto"),
            ("window", "propoe_janela"),
        ] {
            let label = value_string(&guide[attribute]);
            let descriptor = graph.vertex(
                "guia",
                &format!("{}:{attribute}", indicator.id),
                &version,
                attribute.into(),
                label,
                None,
            );
            graph.attach(
                &subject,
                &descriptor,
                relation,
                vec!["ontology-observation-guides".into()],
                "candidato",
            );
        }
    }
    for item in instruments {
        let id = value_string(item.id);
        let source = value_string(item.source);
        let vertex = graph.vertex(
            "sire-skae",
            &id,
            "registro",
            "instrumento".into(),
            value_string(item.name),
            item.source.as_str().map(str::to_owned),
        );
        graph.attach(
            &root,
            &vertex,
            "instrumento_candidato",
            vec![source],
            "candidato",
        );
        if let Some(adaptation) = TPAE["examples"]
            .as_array()
            .into_iter()
            .flatten()
            .find(|entry| entry["id"] == id)
        {
            let revision = value_string(&TPAE["version"]);
            let adaptation_node = graph.vertex(
                "tpae",
                &id,
                &revision,
                "adaptacao".into(),
                value_string(&adaptation["edition"]),
                None,
            );
            graph.attach(
                &vertex,
                &adaptation_node,
                "adaptacao_em_curadoria",
                vec![value_string(&TPAE["source"])],
                "catalogo",
            );
        }
    }
    for item in &study.protocols {
        let vertex = graph.vertex(
            "hmaa",
            item.id,
            item.edition,
            "protocolo".into(),
            item.title.into(),
            Some(item.id.into()),
        );
        let Some(node) = latest_node(item.atlas_node, None) else {
            continue;
        };
        let target = graph.ontology_node(node);
        let method = serde_json::to_value(item.method).unwrap_or(Value::Null);
        let method = value_string(&method);
        let method = graph.vertex(
            "hmaa-metodo",
            &method,
            "1",
            "metodo".into(),
            method.clone(),
            None,
        );
        graph.attach(
            &vertex,
            &target,
            "protocolo_observa",
            vec![item.id.into()],
            "protocolo_original",
        );
        for output in &item.matched_outputs {
            let Some(node) = latest_node(output.indicator, Some(output.revision)) else {
                continue;
            };
            let target = graph.ontology_node(node);
            graph.attach(
                &vertex,
                &target,
                "protocolo_campo_descritivo",
                vec![item.id.into(), output.field.into()],
                "catalogo",
            );
        }
        graph.attach(
            &vertex,
            &method,
            "usa_metodo",
            vec![item.id.into()],
            "protocolo_original",
        );
    }
    let mut observed = false;
    for link in current_links(selected, study, consent, links) {
        let Some(target) = latest_node(&link.node_id, Some(link.node_version)) else {
            continue;
        };
        observed = true;
        let observation = &link.observation;
        let label = format!(
            "Registro local · {}",
            observation
                .observed_at
                .get(..10)
                .unwrap_or(&observation.observed_at)
        );
        let node = graph.vertex(
            "hiie",
            &link.id,
            "1",
            "evidencia_individual".into(),
            label,
            None,
        );
        let target = graph.ontology_node(target);
        graph.attach(
            &node,
            &target,
            &link.direction,
            vec![link.id.clone()],
            "declaracao_local",
        );
        let method = graph.vertex(
            "hiie-metodo",
            &observation.method,
            "1",
            "metodo".into(),
            observation.method.clone(),
            None,
        );
        graph.attach(
            &node,
            &method,
            "registrada_por",
            vec![link.id.clone()],
            "metadado_local",
        );
        let time = graph.vertex(
            "hiie-tempo",
            &observation.observed_at,
            "1",
            "temporalidade".into(),
            observation.observed_at.clone(),
            None,
        );
        graph.attach(
            &node,
            &time,
            "registrada_em",
            vec![link.id.clone()],
            "metadado_local",
        );
        if let Some(context) = &observation.context {
            let vertex = graph.vertex(
                "hiie-contexto",
                context,
                "1",
                "contexto".into(),
                context.clone(),
                None,
            );
            graph.attach(
                &node,
                &vertex,
                "contexto_declarado",
                vec![link.id.clone()],
                "metadado_local",
            );
        }
    }
    if !study.indicators.is_empty() {
        graph.coverage.push("operacionalizada");
    }
    if observed {
        graph.coverage.push("observada");
    }
    if !atlas_evidence.declared_disagreement.is_empty() {
        graph.coverage.push("evidencias_contraditorias");
    }
    graph
        .coverage
        .push("evidencia_insuficiente_para_inferencia");
    graph
}

#[derive(Serialize)]
pub struct Dossier {
    version: &'static str,
    node: &'static Value,
    sources: Vec<&'static Value>,
    instruments: Vec<Instrument<'static>>,
    study: Study,
    graph: Graph,
    atlas_evidence: AtlasEvidence,
    links: Vec<Link>,
    available: Vec<Observation>,
    judgment: &'static str,
    uncertainty: &'static str,
    next_activity: &'static str,
}

pub(super) fn node(id: &str, revision: Option<i64>) -> Option<&'static Value> {
    latest_node(id, revision).filter(|entry| entry["kind"] != "macrodominio")
}

fn latest_node(id: &str, revision: Option<i64>) -> Option<&'static Value> {
    ONTOLOGY["nodes"]
        .as_array()?
        .iter()
        .filter(|entry| {
            entry["id"] == id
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
    let mut unique = BTreeSet::new();
    REGISTRY
        .instruments
        .iter()
        .chain(discovery)
        .filter(|entry| {
            entry["construct_ids"]
                .as_array()
                .is_some_and(|ids| ids.contains(id))
        })
        .filter(|entry| entry["id"].as_str().is_some_and(|id| unique.insert(id)))
        .map(|entry| Instrument {
            lineage: entry["id"]
                .as_str()
                .and_then(|id| INSTRUMENT_LINEAGE["records"].get(id)),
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
        saved_versions: SavedProtocolVersions::default(),
        saved_experiment: false,
    })
}

pub fn links(conn: &Connection, node_ids: Option<&[&str]>) -> rusqlite::Result<Vec<Link>> {
    let bind = node_ids
        .map(serde_json::to_string)
        .transpose()
        .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?;
    let filter = if bind.is_some() {
        "WHERE e.node_id IN (SELECT value FROM json_each(?1))"
    } else {
        ""
    };
    let sql = format!(
        "SELECT e.id, e.node_id, e.node_version, e.direction, e.linked_at, e.consent_version,
                e.consent_accepted_at, s.method, s.id, s.context, s.observed_at, s.evidence,
                p.activity_version, p.protocol_guide_version,
                CASE WHEN json_valid(p.narrative) THEN
                    COALESCE(json_type(p.narrative,'$.draft.block.kind')='text'
                        AND json_type(p.narrative,'$.summary.trials')='integer',0)
                ELSE 0 END
         FROM evidence_links e JOIN hiie_sources s ON e.method=s.method AND e.source_id=s.id
         LEFT JOIN personal_entries p ON s.method='caderno' AND s.id=p.id AND p.profile_id=e.profile_id
            AND p.protocol_guide_version IS NOT NULL
         {filter} ORDER BY s.observed_at DESC, e.id",
    );
    let mut statement = conn.prepare(&sql)?;
    let rows = statement.query_map(rusqlite::params_from_iter(bind), |row| {
        let mut observation = observation(row, 7)?;
        observation.saved_versions = SavedProtocolVersions {
            activity_version: row.get(12)?,
            protocol_guide_version: row.get(13)?,
        };
        observation.saved_experiment = row.get(14)?;
        Ok(Link {
            id: row.get(0)?,
            node_id: row.get(1)?,
            node_version: row.get(2)?,
            direction: row.get(3)?,
            linked_at: row.get(4)?,
            consent_version: row.get(5)?,
            consent_accepted_at: row.get(6)?,
            observation,
        })
    })?;
    rows.collect()
}

#[derive(Serialize)]
pub struct Focus {
    pub node_id: String,
    pub links: u32,
    pub distinct_records: u32,
    pub methods: u32,
    pub contexts: u32,
    pub contrary: u32,
    pub inconclusive: u32,
    pub indicator_candidates: usize,
}

pub(super) fn focus(
    conn: &Connection,
    id: String,
    grant: &personal::Profile,
) -> Result<Focus, StoreError> {
    let selected = node(&id, None).ok_or(StoreError::InvalidSubmission)?;
    let indicators = observable_candidates(selected);
    let mut refs = BTreeMap::from([(id.as_str(), &selected["version"])]);
    refs.extend(indicators.iter().map(|item| (item.id, item.version)));
    let refs = serde_json::to_string(&refs).map_err(|_| StoreError::Database)?;
    Ok(conn.query_row(
        "SELECT count(*), count(DISTINCT s.method), count(DISTINCT s.context),
                count(*) FILTER (WHERE e.direction='contraria'),
                count(*) FILTER (WHERE e.direction='inconclusiva'),
                count(DISTINCT json_array(s.method, s.id))
         FROM evidence_links e JOIN hiie_sources s ON e.method=s.method AND e.source_id=s.id
         WHERE e.consent_version=?1 AND e.consent_accepted_at=?2
         AND EXISTS (SELECT 1 FROM json_each(?3) AS pointer
              WHERE pointer.key=e.node_id AND pointer.value=e.node_version)",
        params![grant.consent_version, grant.accepted_at, refs],
        |row| {
            Ok(Focus {
                node_id: id.clone(),
                links: row.get(0)?,
                distinct_records: row.get(5)?,
                methods: row.get(1)?,
                contexts: row.get(2)?,
                contrary: row.get(3)?,
                inconclusive: row.get(4)?,
                indicator_candidates: indicators.len(),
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

#[derive(Serialize)]
pub struct TimelineEntry {
    link_id: String,
    node_id: String,
    node_revision: i64,
    direction: String,
    method: String,
    result_kind: &'static str,
    source_id: String,
    context: Option<String>,
    observed_at: String,
    linked_at: String,
    evidence: String,
}

#[derive(Serialize)]
pub struct EvidenceTimeline {
    version: &'static str,
    ontology_release: &'static Value,
    inference: &'static str,
    independence: &'static str,
    total_links: usize,
    active_revision_links: usize,
    omitted_previous_revisions: usize,
    distinct_sources: usize,
    distinct_observation_dates: usize,
    missing_context_links: usize,
    result_kinds: BTreeMap<String, usize>,
    entries: Vec<TimelineEntry>,
}

pub(super) fn new_id() -> Result<String, StoreError> {
    let mut bytes = [0; 16];
    getrandom::fill(&mut bytes).map_err(|_| StoreError::Database)?;
    Ok(uuid::Builder::from_random_bytes(bytes)
        .into_uuid()
        .to_string())
}

impl Store {
    pub fn evidence_coverage(&self) -> Result<Vec<CoverageRow>, StoreError> {
        let profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;
        let mut query = self.conn.prepare(
            "SELECT e.node_id, e.node_version, count(*),
                    count(*) FILTER (WHERE e.direction='contraria'),
                    count(*) FILTER (WHERE e.direction='inconclusiva'),
                    group_concat(DISTINCT s.method), group_concat(DISTINCT s.context),
                    min(s.observed_at), max(s.observed_at)
             FROM evidence_links e JOIN hiie_sources s ON e.method=s.method AND e.source_id=s.id
             WHERE e.consent_version=?1 AND e.consent_accepted_at=?2
             GROUP BY e.node_id, e.node_version ORDER BY max(s.observed_at) DESC, e.node_id, e.node_version DESC",
        )?;
        let rows = query.query_map(
            params![profile.consent_version, profile.accepted_at],
            |row| {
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
            },
        )?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn evidence_timeline(&self) -> Result<EvidenceTimeline, StoreError> {
        let profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;
        let all_links = links(&self.conn, None)?;
        let consented: Vec<_> = all_links
            .into_iter()
            .filter(|link| {
                link.consent_version == profile.consent_version
                    && link.consent_accepted_at == profile.accepted_at
            })
            .collect();
        let total_links = consented.len();
        let mut entries = Vec::new();
        let mut omitted_previous_revisions = 0usize;
        let mut sources = BTreeSet::new();
        let mut dates = BTreeSet::new();
        let mut missing_context_links = 0usize;
        let mut result_kinds: BTreeMap<String, usize> = BTreeMap::new();

        for link in consented {
            let active = node(&link.node_id, None)
                .is_some_and(|entry| entry["version"] == link.node_version);
            if !active {
                omitted_previous_revisions += 1;
                continue;
            }
            let result_kind = link.observation.result_kind();
            *result_kinds.entry(result_kind.to_owned()).or_insert(0) += 1;
            sources.insert((link.observation.method.clone(), link.observation.id.clone()));
            if link.observation.observed_at.len() >= 10 {
                dates.insert(link.observation.observed_at[..10].to_owned());
            }
            if link.observation.context.is_none() {
                missing_context_links += 1;
            }
            entries.push(TimelineEntry {
                link_id: link.id,
                node_id: link.node_id,
                node_revision: link.node_version,
                direction: link.direction,
                method: link.observation.method,
                result_kind,
                source_id: link.observation.id,
                context: link.observation.context,
                observed_at: link.observation.observed_at,
                linked_at: link.linked_at,
                evidence: link.observation.evidence,
            });
        }

        Ok(EvidenceTimeline {
            version: "1.0.0",
            ontology_release: &ONTOLOGY["release"],
            inference: "abstencao_sem_modelo_de_medicao_autorizado",
            independence: "nao_estabelecida_pela_proveniencia",
            total_links,
            active_revision_links: entries.len(),
            omitted_previous_revisions,
            distinct_sources: sources.len(),
            distinct_observation_dates: dates.len(),
            missing_context_links,
            result_kinds,
            entries,
        })
    }

    pub fn evidence_dossier(&self, id: String) -> Result<Dossier, StoreError> {
        let node = latest_node(&id, None).ok_or(StoreError::InvalidSubmission)?;
        let consent = personal::profile(&self.conn)?
            .filter(|p| p.active)
            .ok_or(StoreError::ConsentRequired)?;
        let study = study(node);
        // Keep all revisions of the requested node in the dossier history.
        let nodes: Vec<_> = std::iter::once(id.as_str())
            .chain(study.indicators.iter().map(|indicator| indicator.id))
            .collect();
        let dossier_links = links(&self.conn, Some(&nodes))?;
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
        let instruments = instrument_matches(&node["id"]);
        let atlas_evidence = atlas_evidence(node, &study, &consent, &dossier_links);
        let graph = scientific_graph(
            node,
            &study,
            &instruments,
            &consent,
            &dossier_links,
            &atlas_evidence,
        );
        let linked: Vec<_> = dossier_links
            .into_iter()
            .filter(|link| link.node_id == id)
            .collect();
        let next_activity = if graph.coverage.contains(&"evidencias_contraditorias") {
            "Descreva as diferenças de contexto e método dos registros com direções opostas no mesmo nó e revisão. Se desejar, faça uma nova observação."
        } else if atlas_evidence.contrary > 0 {
            "Há uma observação declarada contrária. Confira a qual nó ela se refere e em que contexto e método foi registrada."
        } else if !graph.coverage.contains(&"observada") {
            "Se desejar, planeje uma observação com contexto declarado ou vincule um registro existente que considere pertinente."
        } else {
            "Confira a redundância. Uma observação em outra ocasião ou por outro método pode ampliar a cobertura."
        };
        Ok(Dossier {
            version: "1.3.2",
            node,
            sources,
            instruments,
            study,
            graph,
            atlas_evidence,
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
        let link_id = new_id()?;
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
                link_id, request.node_id, request.node_version, method, id,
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
