//! Explicit, local connections between ontology revisions and authorized observations.
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::sync::LazyLock;

use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

use super::{Store, StoreError, personal};
use crate::catalog::{
    CURATION, INSTRUMENT_LINEAGE, OBSERVATION_GUIDES, ONTOLOGY, REGISTRY, SCIENTIFIC_CLASSES, SKAE,
    SKAE_EXPANSION, SKAE_OTA, TPAE,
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

#[derive(Serialize)]
pub struct ProvenanceAuditSummary {
    total_consented_links: usize,
    active_revision_links: usize,
    superseded_revision_links: usize,
    missing_catalog_node_links: usize,
    distinct_sources: usize,
    exclusive_sources: usize,
    shared_sources: usize,
    links_in_shared_sources: usize,
    links_with_protocol_version: usize,
    links_matching_current_protocol: usize,
    links_with_protocol_drift: usize,
    links_missing_context: usize,
}

#[derive(Serialize)]
pub struct RevisionAuditEntry {
    node_id: String,
    linked_revision: i64,
    current_revision: Option<i64>,
    status: &'static str,
    link_count: usize,
    methods: Vec<String>,
    first_observed: String,
    last_observed: String,
}

#[derive(Serialize)]
pub struct SharedSourceEntry {
    method: String,
    source_id: String,
    result_kind: &'static str,
    observed_at: String,
    context: Option<String>,
    link_count: usize,
    distinct_nodes: usize,
    node_ids: Vec<String>,
    directions: Vec<String>,
    note: &'static str,
}

#[derive(Serialize)]
pub struct ProtocolProvenanceEntry {
    activity_id: String,
    recorded_activity_version: Option<String>,
    recorded_guide_version: Option<String>,
    current_activity_version: Option<&'static str>,
    current_guide_version: Option<&'static str>,
    status: &'static str,
    link_count: usize,
    node_ids: Vec<String>,
}

#[derive(Serialize)]
pub struct ReadinessAuditSummary {
    active_atlas_elements: usize,
    observed_elements: usize,
    elements_single_method: usize,
    elements_multi_method: usize,
    elements_with_catalog_protocols: usize,
    elements_without_catalog_protocols: usize,
    elements_with_blockers: usize,
    total_documented_blockers: usize,
    distinct_method_pairs: usize,
}

#[derive(Serialize)]
pub struct ReadinessCatalogProtocol {
    activity_id: &'static str,
    title: &'static str,
    method: crate::research::hmaa::Method,
    eligibility: &'static str,
    edition: &'static str,
    guide_version: &'static str,
    execution_mode: &'static str,
    atlas_node: &'static str,
}

#[derive(Serialize)]
pub struct ReadinessElementEntry {
    node_id: String,
    revision: i64,
    observed_methods: Vec<String>,
    distinct_observed_methods: usize,
    distinct_sources: usize,
    shared_source_links: usize,
    catalog_protocols: Vec<ReadinessCatalogProtocol>,
    documented_blockers: Vec<&'static str>,
}

#[derive(Serialize)]
pub struct MethodCooccurrenceEntry {
    method_a: String,
    method_b: String,
    element_count: usize,
    note: &'static str,
}

#[derive(Serialize)]
pub struct ReadinessAudit {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    consent_version: String,
    consent_accepted_at: String,
    inference: &'static str,
    independence: &'static str,
    readiness_policy: &'static str,
    summary: ReadinessAuditSummary,
    elements: Vec<ReadinessElementEntry>,
    method_pairs: Vec<MethodCooccurrenceEntry>,
}

#[derive(Serialize)]
pub struct OperationalCoverageSummary {
    active_atlas_elements: usize,
    elements_with_catalog_protocols: usize,
    elements_without_catalog_protocols: usize,
    observed_elements: usize,
    observed_single_method_elements: usize,
    observed_multi_method_elements: usize,
    unobserved_investigable_elements: usize,
    single_method_elements: usize,
    unmapped_catalog_elements: usize,
}

#[derive(Serialize)]
pub struct MacrodomainOperationalCoverage {
    macrodomain_id: String,
    label: String,
    total_elements: usize,
    investigable_elements: usize,
    observed_elements: usize,
    multimethod_elements: usize,
    unobserved_investigable_elements: usize,
    unmapped_elements: usize,
}

#[derive(Serialize)]
pub struct ScientificClassOperationalCoverage {
    scientific_class: String,
    label: String,
    total_elements: usize,
    investigable_elements: usize,
    observed_elements: usize,
    multimethod_elements: usize,
    unobserved_investigable_elements: usize,
    unmapped_elements: usize,
}

#[derive(Serialize)]
pub struct OperationalGapEntry {
    node_id: String,
    label: String,
    revision: i64,
    macrodomains: Vec<String>,
    scientific_class: String,
    gap_category: &'static str,
    observed_methods: Vec<String>,
    catalog_protocol_count: usize,
}

#[derive(Serialize)]
pub struct OperationalCoverageAudit {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    consent_version: String,
    consent_accepted_at: String,
    inference: &'static str,
    independence: &'static str,
    gap_policy: &'static str,
    summary: OperationalCoverageSummary,
    by_macrodomain: Vec<MacrodomainOperationalCoverage>,
    by_scientific_class: Vec<ScientificClassOperationalCoverage>,
    investigable_gaps: Vec<OperationalGapEntry>,
}

struct CatalogActiveElement {
    node_id: String,
    label: String,
    revision: i64,
    macrodomains: Vec<String>,
    scientific_class: String,
    catalog_protocol_count: usize,
}

struct OperationalCatalogIndex {
    active_elements: Vec<CatalogActiveElement>,
    macrodomain_labels: BTreeMap<String, String>,
    scientific_class_labels: BTreeMap<String, String>,
}

static OPERATIONAL_CATALOG_INDEX: LazyLock<OperationalCatalogIndex> = LazyLock::new(|| {
    let mut latest_nodes: BTreeMap<&str, (i64, &Value)> = BTreeMap::new();
    if let Some(nodes) = ONTOLOGY["nodes"].as_array() {
        for entry in nodes {
            let Some(id) = entry["id"].as_str() else {
                continue;
            };
            let revision = entry["version"].as_i64().unwrap_or(1);
            if latest_nodes
                .get(id)
                .is_none_or(|(current, _)| revision > *current)
            {
                latest_nodes.insert(id, (revision, entry));
            }
        }
    }
    latest_nodes.retain(|_, (_, entry)| entry["status"] != "descontinuado");

    let mut macrodomain_labels: BTreeMap<String, String> = BTreeMap::new();
    for (&id, &(_, entry)) in &latest_nodes {
        if entry["kind"].as_str() == Some("macrodominio") {
            let label = entry["label"].as_str().unwrap_or(id).to_string();
            macrodomain_labels.insert(id.to_string(), label);
        }
    }

    let mut parents: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    if let Some(relations) = ONTOLOGY["relations"].as_array() {
        for edge in relations {
            if !matches!(
                edge["predicate"].as_str(),
                Some("parte_de" | "operacionaliza")
            ) {
                continue;
            }
            let (Some(from), Some(to)) = (edge["from"]["id"].as_str(), edge["to"]["id"].as_str())
            else {
                continue;
            };
            let from_ver = edge["from"]["version"].as_i64();
            let to_ver = edge["to"]["version"].as_i64();
            if latest_nodes
                .get(from)
                .is_some_and(|(ver, _)| Some(*ver) == from_ver)
                && latest_nodes
                    .get(to)
                    .is_some_and(|(ver, _)| Some(*ver) == to_ver)
            {
                parents.entry(from).or_default().push(to);
            }
        }
    }

    let mut protocol_counts: BTreeMap<&str, BTreeSet<&str>> = BTreeMap::new();
    for activity in ACTIVITIES.iter() {
        let Some(protocol) = activity.protocol.as_ref() else {
            continue;
        };
        protocol_counts
            .entry(protocol.atlas_node)
            .or_default()
            .insert(activity.id);
        for output in protocol.current_outputs() {
            protocol_counts
                .entry(output.indicator)
                .or_default()
                .insert(activity.id);
        }
    }

    let mut scientific_class_labels: BTreeMap<String, String> = BTreeMap::new();
    if let Some(labels) = SCIENTIFIC_CLASSES["labels"].as_object() {
        for (k, v) in labels {
            if let Some(label) = v.as_str() {
                scientific_class_labels.insert(k.clone(), label.to_string());
            }
        }
    }

    let mut active_elements = Vec::new();
    for (&id, &(revision, entry)) in &latest_nodes {
        if entry["kind"].as_str() == Some("macrodominio") {
            continue;
        }
        let label = entry["label"].as_str().unwrap_or(id).to_string();
        let mut seen = BTreeSet::new();
        let mut queue = VecDeque::from([id]);
        let mut macros = BTreeSet::new();
        while let Some(curr) = queue.pop_front() {
            if !seen.insert(curr) {
                continue;
            }
            if macrodomain_labels.contains_key(curr) {
                macros.insert(curr.to_string());
                continue;
            }
            if let Some(next_parents) = parents.get(curr) {
                for &parent in next_parents {
                    queue.push_back(parent);
                }
            }
        }
        let scientific_class = crate::catalog::scientific_class(id, revision)
            .and_then(|v| v["class"].as_str())
            .unwrap_or("indeterminado")
            .to_string();
        let catalog_protocol_count = protocol_counts.get(id).map_or(0, BTreeSet::len);
        active_elements.push(CatalogActiveElement {
            node_id: id.to_string(),
            label,
            revision,
            macrodomains: macros.into_iter().collect(),
            scientific_class,
            catalog_protocol_count,
        });
    }
    active_elements.sort_by(|a, b| a.node_id.cmp(&b.node_id));

    OperationalCatalogIndex {
        active_elements,
        macrodomain_labels,
        scientific_class_labels,
    }
});

#[derive(Serialize)]
pub struct MultimethodCalibrationSummary {
    observed_elements: usize,
    multimethod_elements: usize,
    total_method_pair_overlaps: usize,
    distinct_method_pairs: usize,
    dated_method_pair_overlaps: usize,
    undated_method_pair_overlaps: usize,
    shared_source_pair_overlaps: usize,
    pairs_with_catalog_protocols: usize,
    pairs_without_catalog_protocols: usize,
    calibration_estimates_computed: usize,
}

#[derive(Serialize)]
pub struct MethodPairOverlapEntry {
    node_id: String,
    label: String,
    revision: i64,
    method_a: String,
    method_b: String,
    links_method_a: usize,
    links_method_b: usize,
    earliest_date_a: Option<String>,
    latest_date_a: Option<String>,
    earliest_date_b: Option<String>,
    latest_date_b: Option<String>,
    temporal_overlap_days: Option<i64>,
    date_completeness: &'static str,
    shared_source_present: bool,
    catalog_protocols_count: usize,
    abstention_reason: &'static str,
}

#[derive(Serialize)]
pub struct MethodPairAggregateEntry {
    method_a: String,
    method_b: String,
    elements_with_overlap: usize,
    dated_elements: usize,
    shared_source_elements: usize,
    note: &'static str,
}

#[derive(Serialize)]
pub struct MultimethodCalibrationAudit {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    consent_version: String,
    consent_accepted_at: String,
    inference: &'static str,
    independence: &'static str,
    calibration_policy: &'static str,
    summary: MultimethodCalibrationSummary,
    method_pair_overlaps: Vec<MethodPairOverlapEntry>,
    by_method_pair: Vec<MethodPairAggregateEntry>,
}

fn parse_iso_date_days(observed_at: &str) -> Option<(String, i64)> {
    let prefix = observed_at.get(..10)?;
    let bytes = prefix.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return None;
    }
    let year: i64 = prefix.get(0..4)?.parse().ok()?;
    let month: u32 = prefix.get(5..7)?.parse().ok()?;
    let day: u32 = prefix.get(8..10)?.parse().ok()?;
    if !(1..=12).contains(&month) {
        return None;
    }
    let is_leap = (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0);
    let max_day = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if is_leap {
                29
            } else {
                28
            }
        }
        _ => return None,
    };
    if day == 0 || day > max_day {
        return None;
    }
    // Howard Hinnant's civil-from-days conversion (days since 1970-01-01).
    let y = if month <= 2 { year - 1 } else { year };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = (y - era * 400) as u64;
    let m = month as u64;
    let d = day as u64;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + doe as i64 - 719_468;
    Some((prefix.to_string(), days))
}

fn date_window_gap_days(a_min: i64, a_max: i64, b_min: i64, b_max: i64) -> i64 {
    if a_max < b_min {
        b_min - a_max
    } else if b_max < a_min {
        a_min - b_max
    } else {
        0
    }
}

#[derive(Serialize)]
pub struct ProvenanceAudit {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    consent_version: String,
    consent_accepted_at: String,
    inference: &'static str,
    independence: &'static str,
    canonical_sha256: String,
    summary: ProvenanceAuditSummary,
    revision_audit: Vec<RevisionAuditEntry>,
    shared_sources: Vec<SharedSourceEntry>,
    protocol_provenance: Vec<ProtocolProvenanceEntry>,
}

/// Pure safe Rust FIPS 180-4 SHA-256 hex digest for deterministic audit bundles.
#[cfg(test)]
pub(crate) fn sha256_hex_for_test(data: &[u8]) -> String {
    sha256_hex(data)
}

fn sha256_hex(data: &[u8]) -> String {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
        0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
        0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
        0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
        0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
        0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
        0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
        0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
        0xc67178f2,
    ];
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
        0x5be0cd19,
    ];
    let bit_len = (data.len() as u64).wrapping_mul(8);
    let mut padded = Vec::with_capacity((data.len() + 9).div_ceil(64) * 64);
    padded.extend_from_slice(data);
    padded.push(0x80);
    while padded.len() % 64 != 56 {
        padded.push(0);
    }
    padded.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in padded.chunks_exact(64) {
        let mut w = [0u32; 64];
        for (i, word) in chunk.chunks_exact(4).enumerate() {
            w[i] = u32::from_be_bytes([word[0], word[1], word[2], word[3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = hh
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }
        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(hh);
    }

    let mut out = String::with_capacity(64);
    for word in h {
        use std::fmt::Write;
        let _ = write!(&mut out, "{word:08x}");
    }
    out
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

    pub fn evidence_provenance_audit(&self) -> Result<ProvenanceAudit, StoreError> {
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

        let mut active_revision_links = 0usize;
        let mut superseded_revision_links = 0usize;
        let mut missing_catalog_node_links = 0usize;
        let mut links_missing_context = 0usize;
        let mut links_with_protocol_version = 0usize;
        let mut links_matching_current_protocol = 0usize;
        let mut links_with_protocol_drift = 0usize;

        struct RevAcc {
            current_revision: Option<i64>,
            status: &'static str,
            link_count: usize,
            methods: BTreeSet<String>,
            first_observed: String,
            last_observed: String,
        }
        let mut rev_map: BTreeMap<(String, i64), RevAcc> = BTreeMap::new();

        struct SourceAcc {
            result_kind: &'static str,
            observed_at: String,
            context: Option<String>,
            link_count: usize,
            node_ids: BTreeSet<String>,
            directions: BTreeSet<String>,
        }
        let mut source_map: BTreeMap<(String, String), SourceAcc> = BTreeMap::new();

        struct ProtoAcc {
            current_activity_version: Option<&'static str>,
            current_guide_version: Option<&'static str>,
            status: &'static str,
            link_count: usize,
            node_ids: BTreeSet<String>,
        }
        let mut proto_map: BTreeMap<(String, Option<String>, Option<String>), ProtoAcc> =
            BTreeMap::new();

        for link in &consented {
            if link.observation.context.is_none() {
                links_missing_context += 1;
            }

            let latest = latest_node(&link.node_id, None);
            let current_revision = latest.and_then(|entry| entry["version"].as_i64());
            let rev_status = match current_revision {
                Some(curr) if curr == link.node_version => {
                    active_revision_links += 1;
                    "vigente"
                }
                Some(_) => {
                    superseded_revision_links += 1;
                    "revisao_anterior"
                }
                None => {
                    missing_catalog_node_links += 1;
                    "no_ausente_no_catalogo"
                }
            };

            let rev_entry = rev_map
                .entry((link.node_id.clone(), link.node_version))
                .or_insert_with(|| RevAcc {
                    current_revision,
                    status: rev_status,
                    link_count: 0,
                    methods: BTreeSet::new(),
                    first_observed: link.observation.observed_at.clone(),
                    last_observed: link.observation.observed_at.clone(),
                });
            rev_entry.link_count += 1;
            rev_entry.methods.insert(link.observation.method.clone());
            if link.observation.observed_at < rev_entry.first_observed {
                rev_entry.first_observed = link.observation.observed_at.clone();
            }
            if link.observation.observed_at > rev_entry.last_observed {
                rev_entry.last_observed = link.observation.observed_at.clone();
            }

            let result_kind = link.observation.result_kind();
            let src_entry = source_map
                .entry((link.observation.method.clone(), link.observation.id.clone()))
                .or_insert_with(|| SourceAcc {
                    result_kind,
                    observed_at: link.observation.observed_at.clone(),
                    context: link.observation.context.clone(),
                    link_count: 0,
                    node_ids: BTreeSet::new(),
                    directions: BTreeSet::new(),
                });
            src_entry.link_count += 1;
            src_entry.node_ids.insert(link.node_id.clone());
            src_entry.directions.insert(link.direction.clone());

            if link.observation.method == "caderno" {
                let recorded_act = link.observation.saved_versions.activity_version.clone();
                let recorded_guide = link
                    .observation
                    .saved_versions
                    .protocol_guide_version
                    .clone();
                let catalog_activity = crate::research::hmaa::activity(&link.observation.evidence);
                if recorded_act.is_some() || recorded_guide.is_some() || catalog_activity.is_some()
                {
                    let current_act = catalog_activity.map(|a| a.edition);
                    let current_guide = catalog_activity
                        .and_then(|a| a.protocol.as_ref().map(|p| p.execution.version));
                    let has_recorded = recorded_act.is_some() || recorded_guide.is_some();
                    if has_recorded {
                        links_with_protocol_version += 1;
                    }
                    let proto_status = match (current_act, current_guide) {
                        (Some(ca), Some(cg))
                            if recorded_act.as_deref() == Some(ca)
                                && recorded_guide.as_deref() == Some(cg) =>
                        {
                            links_matching_current_protocol += 1;
                            "vigente"
                        }
                        (Some(_), _) => {
                            if has_recorded {
                                links_with_protocol_drift += 1;
                            }
                            "edicao_anterior"
                        }
                        (None, _) => "sem_protocolo_catalogado",
                    };
                    let p_entry = proto_map
                        .entry((
                            link.observation.evidence.clone(),
                            recorded_act,
                            recorded_guide,
                        ))
                        .or_insert_with(|| ProtoAcc {
                            current_activity_version: current_act,
                            current_guide_version: current_guide,
                            status: proto_status,
                            link_count: 0,
                            node_ids: BTreeSet::new(),
                        });
                    p_entry.link_count += 1;
                    p_entry.node_ids.insert(link.node_id.clone());
                }
            }
        }

        let revision_audit: Vec<RevisionAuditEntry> = rev_map
            .into_iter()
            .map(|((node_id, linked_revision), acc)| RevisionAuditEntry {
                node_id,
                linked_revision,
                current_revision: acc.current_revision,
                status: acc.status,
                link_count: acc.link_count,
                methods: acc.methods.into_iter().collect(),
                first_observed: acc.first_observed,
                last_observed: acc.last_observed,
            })
            .collect();

        let distinct_sources = source_map.len();
        let mut shared_sources = Vec::new();
        let mut links_in_shared_sources = 0usize;
        for ((method, source_id), acc) in source_map {
            if acc.node_ids.len() >= 2 {
                links_in_shared_sources += acc.link_count;
                let distinct_nodes = acc.node_ids.len();
                shared_sources.push(SharedSourceEntry {
                    method,
                    source_id,
                    result_kind: acc.result_kind,
                    observed_at: acc.observed_at,
                    context: acc.context,
                    link_count: acc.link_count,
                    distinct_nodes,
                    node_ids: acc.node_ids.into_iter().collect(),
                    directions: acc.directions.into_iter().collect(),
                    note: "origem_comum_nao_independente",
                });
            }
        }
        let shared_sources_count = shared_sources.len();
        let exclusive_sources = distinct_sources.saturating_sub(shared_sources_count);

        let protocol_provenance: Vec<ProtocolProvenanceEntry> = proto_map
            .into_iter()
            .map(
                |((activity_id, recorded_activity_version, recorded_guide_version), acc)| {
                    ProtocolProvenanceEntry {
                        activity_id,
                        recorded_activity_version,
                        recorded_guide_version,
                        current_activity_version: acc.current_activity_version,
                        current_guide_version: acc.current_guide_version,
                        status: acc.status,
                        link_count: acc.link_count,
                        node_ids: acc.node_ids.into_iter().collect(),
                    }
                },
            )
            .collect();

        let summary = ProvenanceAuditSummary {
            total_consented_links: consented.len(),
            active_revision_links,
            superseded_revision_links,
            missing_catalog_node_links,
            distinct_sources,
            exclusive_sources,
            shared_sources: shared_sources_count,
            links_in_shared_sources,
            links_with_protocol_version,
            links_matching_current_protocol,
            links_with_protocol_drift,
            links_missing_context,
        };

        let version = "1.0.0";
        let schema = "hirs-ultra.evidence.provenance-audit/v1";
        let ontology_release = &ONTOLOGY["release"];
        let inference = "abstencao_sem_modelo_de_medicao_autorizado";
        let independence = "nao_estabelecida_pela_proveniencia";

        #[derive(Serialize)]
        struct CanonicalPayload<'a> {
            version: &'static str,
            schema: &'static str,
            ontology_release: &'static Value,
            consent_version: &'a str,
            consent_accepted_at: &'a str,
            inference: &'static str,
            independence: &'static str,
            summary: &'a ProvenanceAuditSummary,
            revision_audit: &'a [RevisionAuditEntry],
            shared_sources: &'a [SharedSourceEntry],
            protocol_provenance: &'a [ProtocolProvenanceEntry],
        }
        let canonical_bytes = serde_json::to_vec(&CanonicalPayload {
            version,
            schema,
            ontology_release,
            consent_version: &profile.consent_version,
            consent_accepted_at: &profile.accepted_at,
            inference,
            independence,
            summary: &summary,
            revision_audit: &revision_audit,
            shared_sources: &shared_sources,
            protocol_provenance: &protocol_provenance,
        })
        .map_err(|_| StoreError::Database)?;
        let canonical_sha256 = sha256_hex(&canonical_bytes);

        Ok(ProvenanceAudit {
            version,
            schema,
            ontology_release,
            consent_version: profile.consent_version,
            consent_accepted_at: profile.accepted_at,
            inference,
            independence,
            canonical_sha256,
            summary,
            revision_audit,
            shared_sources,
            protocol_provenance,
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

    pub fn evidence_readiness_audit(&self) -> Result<ReadinessAudit, StoreError> {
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

        let active_atlas_elements = ONTOLOGY["nodes"]
            .as_array()
            .map(|nodes| {
                nodes
                    .iter()
                    .filter(|entry| {
                        entry["status"] != "descontinuado" && entry["kind"] != "macrodominio"
                    })
                    .filter_map(|entry| entry["id"].as_str())
                    .collect::<BTreeSet<_>>()
                    .len()
            })
            .unwrap_or(0);

        let mut source_nodes: BTreeMap<(String, String), BTreeSet<String>> = BTreeMap::new();
        for link in &consented {
            source_nodes
                .entry((link.observation.method.clone(), link.observation.id.clone()))
                .or_default()
                .insert(link.node_id.clone());
        }

        struct ElementAcc {
            revision: i64,
            methods: BTreeSet<String>,
            sources: BTreeSet<(String, String)>,
            shared_source_links: usize,
            has_missing_context: bool,
            has_previous_revision: bool,
        }

        let mut element_map: BTreeMap<String, ElementAcc> = BTreeMap::new();
        for link in &consented {
            let Some(active_node) = node(&link.node_id, None) else {
                continue;
            };
            let current_revision = active_node["version"].as_i64().unwrap_or(link.node_version);
            let acc = element_map
                .entry(link.node_id.clone())
                .or_insert_with(|| ElementAcc {
                    revision: current_revision,
                    methods: BTreeSet::new(),
                    sources: BTreeSet::new(),
                    shared_source_links: 0,
                    has_missing_context: false,
                    has_previous_revision: false,
                });
            acc.methods.insert(link.observation.method.clone());
            let source_key = (link.observation.method.clone(), link.observation.id.clone());
            if source_nodes
                .get(&source_key)
                .is_some_and(|nodes| nodes.len() > 1)
            {
                acc.shared_source_links += 1;
            }
            acc.sources.insert(source_key);
            if link.observation.context.is_none() {
                acc.has_missing_context = true;
            }
            if link.node_version != current_revision {
                acc.has_previous_revision = true;
            }
        }

        let mut pair_counts: BTreeMap<(String, String), usize> = BTreeMap::new();
        let mut elements_single_method = 0usize;
        let mut elements_multi_method = 0usize;
        let mut elements_with_catalog_protocols = 0usize;
        let mut elements_without_catalog_protocols = 0usize;
        let mut elements_with_blockers = 0usize;
        let mut total_documented_blockers = 0usize;

        let mut elements = Vec::with_capacity(element_map.len());
        for (node_id, acc) in element_map {
            let observed_methods: Vec<String> = acc.methods.into_iter().collect();
            let distinct_observed_methods = observed_methods.len();
            if distinct_observed_methods <= 1 {
                elements_single_method += 1;
            } else {
                elements_multi_method += 1;
                for i in 0..observed_methods.len() {
                    for j in (i + 1)..observed_methods.len() {
                        *pair_counts
                            .entry((observed_methods[i].clone(), observed_methods[j].clone()))
                            .or_insert(0) += 1;
                    }
                }
            }

            let mut catalog_protocols: Vec<ReadinessCatalogProtocol> =
                crate::research::hmaa::ACTIVITIES
                    .iter()
                    .filter_map(|activity| {
                        let protocol = activity.protocol.as_ref()?;
                        let matches_node = protocol.atlas_node == node_id
                            || protocol
                                .current_outputs()
                                .any(|output| output.indicator == node_id);
                        matches_node.then_some(ReadinessCatalogProtocol {
                            activity_id: activity.id,
                            title: activity.title,
                            method: activity.method,
                            eligibility: activity.eligibility,
                            edition: activity.edition,
                            guide_version: protocol.execution.version,
                            execution_mode: protocol.execution.mode,
                            atlas_node: protocol.atlas_node,
                        })
                    })
                    .collect();
            catalog_protocols.sort_by(|a, b| a.activity_id.cmp(b.activity_id));
            catalog_protocols.dedup_by(|a, b| a.activity_id == b.activity_id);

            if catalog_protocols.is_empty() {
                elements_without_catalog_protocols += 1;
            } else {
                elements_with_catalog_protocols += 1;
            }

            let mut documented_blockers = Vec::new();
            if distinct_observed_methods < 2 {
                documented_blockers.push("metodo_unico_observado");
            }
            if acc.shared_source_links > 0 {
                documented_blockers.push("origem_comum_nao_independente");
            }
            if !catalog_protocols
                .iter()
                .any(|protocol| protocol.eligibility == "protocolo_calibrado_autorizado")
            {
                documented_blockers.push("sem_protocolo_calibrado_autorizado");
            }
            if catalog_protocols.is_empty() {
                documented_blockers.push("sem_protocolo_catalogado_hmaa");
            }
            if acc.has_missing_context {
                documented_blockers.push("sem_contexto_declarado");
            }
            if acc.has_previous_revision {
                documented_blockers.push("revisao_anterior_presente");
            }

            if !documented_blockers.is_empty() {
                elements_with_blockers += 1;
                total_documented_blockers += documented_blockers.len();
            }

            elements.push(ReadinessElementEntry {
                node_id,
                revision: acc.revision,
                observed_methods,
                distinct_observed_methods,
                distinct_sources: acc.sources.len(),
                shared_source_links: acc.shared_source_links,
                catalog_protocols,
                documented_blockers,
            });
        }

        let method_pairs: Vec<MethodCooccurrenceEntry> = pair_counts
            .into_iter()
            .map(
                |((method_a, method_b), element_count)| MethodCooccurrenceEntry {
                    method_a,
                    method_b,
                    element_count,
                    note: "coocorrencia_descritiva_sem_inferencia_de_concordancia",
                },
            )
            .collect();

        Ok(ReadinessAudit {
            version: "1.0.0",
            schema: "hirs-ultra.evidence.readiness-audit/v1",
            ontology_release: &ONTOLOGY["release"],
            consent_version: profile.consent_version,
            consent_accepted_at: profile.accepted_at,
            inference: "abstencao_sem_modelo_de_medicao_autorizado",
            independence: "nao_estabelecida_pela_proveniencia",
            readiness_policy: "descritivo_sem_indice_ou_autorizacao_inferencial",
            summary: ReadinessAuditSummary {
                active_atlas_elements,
                observed_elements: elements.len(),
                elements_single_method,
                elements_multi_method,
                elements_with_catalog_protocols,
                elements_without_catalog_protocols,
                elements_with_blockers,
                total_documented_blockers,
                distinct_method_pairs: method_pairs.len(),
            },
            elements,
            method_pairs,
        })
    }

    pub fn evidence_operational_coverage(&self) -> Result<OperationalCoverageAudit, StoreError> {
        let profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;
        let all_links = links(&self.conn, None)?;
        let mut observed_by_node: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
        for link in all_links {
            if link.consent_version == profile.consent_version
                && link.consent_accepted_at == profile.accepted_at
            {
                observed_by_node
                    .entry(link.node_id)
                    .or_default()
                    .insert(link.observation.method);
            }
        }

        let catalog = &*OPERATIONAL_CATALOG_INDEX;
        let mut macro_acc: BTreeMap<String, MacrodomainOperationalCoverage> = catalog
            .macrodomain_labels
            .iter()
            .map(|(id, label)| {
                (
                    id.clone(),
                    MacrodomainOperationalCoverage {
                        macrodomain_id: id.clone(),
                        label: label.clone(),
                        total_elements: 0,
                        investigable_elements: 0,
                        observed_elements: 0,
                        multimethod_elements: 0,
                        unobserved_investigable_elements: 0,
                        unmapped_elements: 0,
                    },
                )
            })
            .collect();

        let mut class_acc: BTreeMap<String, ScientificClassOperationalCoverage> = BTreeMap::new();

        let mut elements_with_catalog_protocols = 0usize;
        let mut elements_without_catalog_protocols = 0usize;
        let mut observed_elements = 0usize;
        let mut observed_single_method_elements = 0usize;
        let mut observed_multi_method_elements = 0usize;
        let mut unobserved_investigable_elements = 0usize;
        let mut single_method_elements = 0usize;
        let mut unmapped_catalog_elements = 0usize;
        let mut investigable_gaps = Vec::new();

        for element in &catalog.active_elements {
            let observed_methods: Vec<String> = observed_by_node
                .get(&element.node_id)
                .map(|methods| methods.iter().cloned().collect())
                .unwrap_or_default();
            let observed_count = observed_methods.len();
            let is_investigable = element.catalog_protocol_count > 0;
            let is_observed = observed_count > 0;
            let is_multimethod = observed_count >= 2;
            let is_unobserved_investigable = !is_observed && is_investigable;
            let is_unmapped = !is_investigable;

            if is_investigable {
                elements_with_catalog_protocols += 1;
            } else {
                elements_without_catalog_protocols += 1;
            }
            if is_observed {
                observed_elements += 1;
                if is_multimethod {
                    observed_multi_method_elements += 1;
                } else {
                    observed_single_method_elements += 1;
                }
            }

            for macro_id in &element.macrodomains {
                if let Some(entry) = macro_acc.get_mut(macro_id) {
                    entry.total_elements += 1;
                    if is_investigable {
                        entry.investigable_elements += 1;
                    }
                    if is_observed {
                        entry.observed_elements += 1;
                    }
                    if is_multimethod {
                        entry.multimethod_elements += 1;
                    }
                    if is_unobserved_investigable {
                        entry.unobserved_investigable_elements += 1;
                    }
                    if is_unmapped {
                        entry.unmapped_elements += 1;
                    }
                }
            }

            let class_label = catalog
                .scientific_class_labels
                .get(&element.scientific_class)
                .cloned()
                .unwrap_or_else(|| element.scientific_class.clone());
            let class_entry = class_acc
                .entry(element.scientific_class.clone())
                .or_insert_with(|| ScientificClassOperationalCoverage {
                    scientific_class: element.scientific_class.clone(),
                    label: class_label,
                    total_elements: 0,
                    investigable_elements: 0,
                    observed_elements: 0,
                    multimethod_elements: 0,
                    unobserved_investigable_elements: 0,
                    unmapped_elements: 0,
                });
            class_entry.total_elements += 1;
            if is_investigable {
                class_entry.investigable_elements += 1;
            }
            if is_observed {
                class_entry.observed_elements += 1;
            }
            if is_multimethod {
                class_entry.multimethod_elements += 1;
            }
            if is_unobserved_investigable {
                class_entry.unobserved_investigable_elements += 1;
            }
            if is_unmapped {
                class_entry.unmapped_elements += 1;
            }

            let gap_category = if observed_count == 1 {
                single_method_elements += 1;
                Some("cobertura_metodo_unico")
            } else if observed_count == 0 && is_investigable {
                unobserved_investigable_elements += 1;
                Some("lacuna_sem_observacao_com_protocolo")
            } else if observed_count == 0 && !is_investigable {
                unmapped_catalog_elements += 1;
                Some("sem_indicador_catalogado_hmaa")
            } else {
                None
            };

            if let Some(gap_category) = gap_category {
                investigable_gaps.push(OperationalGapEntry {
                    node_id: element.node_id.clone(),
                    label: element.label.clone(),
                    revision: element.revision,
                    macrodomains: element.macrodomains.clone(),
                    scientific_class: element.scientific_class.clone(),
                    gap_category,
                    observed_methods,
                    catalog_protocol_count: element.catalog_protocol_count,
                });
            }
        }

        let by_macrodomain: Vec<MacrodomainOperationalCoverage> = macro_acc
            .into_values()
            .filter(|entry| entry.total_elements > 0)
            .collect();
        let by_scientific_class: Vec<ScientificClassOperationalCoverage> =
            class_acc.into_values().collect();

        Ok(OperationalCoverageAudit {
            version: "1.0.0",
            schema: "hirs-ultra.evidence.operational-coverage/v1",
            ontology_release: &ONTOLOGY["release"],
            consent_version: profile.consent_version,
            consent_accepted_at: profile.accepted_at,
            inference: "abstencao_sem_modelo_de_medicao_autorizado",
            independence: "nao_estabelecida_pela_proveniencia",
            gap_policy: "ausencia_de_vinculo_nao_indica_ausencia_de_caracteristica",
            summary: OperationalCoverageSummary {
                active_atlas_elements: catalog.active_elements.len(),
                elements_with_catalog_protocols,
                elements_without_catalog_protocols,
                observed_elements,
                observed_single_method_elements,
                observed_multi_method_elements,
                unobserved_investigable_elements,
                single_method_elements,
                unmapped_catalog_elements,
            },
            by_macrodomain,
            by_scientific_class,
            investigable_gaps,
        })
    }

    pub fn evidence_multimethod_calibration(
        &self,
    ) -> Result<MultimethodCalibrationAudit, StoreError> {
        let profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;
        let all_links = links(&self.conn, None)?;

        #[derive(Default)]
        struct MethodObsAcc {
            links: usize,
            sources: BTreeSet<String>,
            earliest: Option<(String, i64)>,
            latest: Option<(String, i64)>,
        }

        #[derive(Default)]
        struct NodeObsAcc {
            max_revision: i64,
            methods: BTreeMap<String, MethodObsAcc>,
        }

        let mut observed_by_node: BTreeMap<String, NodeObsAcc> = BTreeMap::new();
        for link in all_links {
            if link.consent_version != profile.consent_version
                || link.consent_accepted_at != profile.accepted_at
            {
                continue;
            }
            let node_entry = observed_by_node.entry(link.node_id).or_default();
            if link.node_version > node_entry.max_revision {
                node_entry.max_revision = link.node_version;
            }
            let method_entry = node_entry
                .methods
                .entry(link.observation.method)
                .or_default();
            method_entry.links += 1;
            method_entry.sources.insert(link.observation.id);
            if let Some((date_str, days)) = parse_iso_date_days(&link.observation.observed_at) {
                match &method_entry.earliest {
                    Some((_, current)) if days >= *current => {}
                    _ => method_entry.earliest = Some((date_str.clone(), days)),
                }
                match &method_entry.latest {
                    Some((_, current)) if days <= *current => {}
                    _ => method_entry.latest = Some((date_str, days)),
                }
            }
        }

        let catalog = &*OPERATIONAL_CATALOG_INDEX;
        let catalog_by_id: BTreeMap<&str, &CatalogActiveElement> = catalog
            .active_elements
            .iter()
            .map(|el| (el.node_id.as_str(), el))
            .collect();

        let observed_elements = observed_by_node.len();
        let mut multimethod_elements = 0usize;
        let mut dated_method_pair_overlaps = 0usize;
        let mut undated_method_pair_overlaps = 0usize;
        let mut shared_source_pair_overlaps = 0usize;
        let mut pairs_with_catalog_protocols = 0usize;
        let mut pairs_without_catalog_protocols = 0usize;

        let mut method_pair_overlaps = Vec::new();
        let mut pair_agg: BTreeMap<(String, String), MethodPairAggregateEntry> = BTreeMap::new();

        for (node_id, node_acc) in observed_by_node {
            if node_acc.methods.len() < 2 {
                continue;
            }
            multimethod_elements += 1;
            let catalog_entry = catalog_by_id.get(node_id.as_str()).copied();
            let label = catalog_entry
                .map(|c| c.label.clone())
                .unwrap_or_else(|| node_id.clone());
            let revision = catalog_entry
                .map(|c| c.revision)
                .unwrap_or(node_acc.max_revision);
            let catalog_protocols_count = catalog_entry.map_or(0, |c| c.catalog_protocol_count);

            let method_list: Vec<(&String, &MethodObsAcc)> = node_acc.methods.iter().collect();
            for i in 0..method_list.len() {
                for j in (i + 1)..method_list.len() {
                    let (method_a, acc_a) = method_list[i];
                    let (method_b, acc_b) = method_list[j];

                    let temporal_overlap_days = match (
                        &acc_a.earliest,
                        &acc_a.latest,
                        &acc_b.earliest,
                        &acc_b.latest,
                    ) {
                        (
                            Some((_, a_min)),
                            Some((_, a_max)),
                            Some((_, b_min)),
                            Some((_, b_max)),
                        ) => Some(date_window_gap_days(*a_min, *a_max, *b_min, *b_max)),
                        _ => None,
                    };

                    let date_completeness = if temporal_overlap_days.is_some() {
                        dated_method_pair_overlaps += 1;
                        "ambos_datados"
                    } else {
                        undated_method_pair_overlaps += 1;
                        "data_ausente_em_um_ou_ambos"
                    };

                    let shared_source_present = !acc_a.sources.is_disjoint(&acc_b.sources);
                    if shared_source_present {
                        shared_source_pair_overlaps += 1;
                    }
                    if catalog_protocols_count > 0 {
                        pairs_with_catalog_protocols += 1;
                    } else {
                        pairs_without_catalog_protocols += 1;
                    }

                    let agg_entry = pair_agg
                        .entry((method_a.clone(), method_b.clone()))
                        .or_insert_with(|| MethodPairAggregateEntry {
                            method_a: method_a.clone(),
                            method_b: method_b.clone(),
                            elements_with_overlap: 0,
                            dated_elements: 0,
                            shared_source_elements: 0,
                            note: "sobreposicao_descritiva_sem_coeficiente_de_confiabilidade",
                        });
                    agg_entry.elements_with_overlap += 1;
                    if temporal_overlap_days.is_some() {
                        agg_entry.dated_elements += 1;
                    }
                    if shared_source_present {
                        agg_entry.shared_source_elements += 1;
                    }

                    method_pair_overlaps.push(MethodPairOverlapEntry {
                        node_id: node_id.clone(),
                        label: label.clone(),
                        revision,
                        method_a: method_a.clone(),
                        method_b: method_b.clone(),
                        links_method_a: acc_a.links,
                        links_method_b: acc_b.links,
                        earliest_date_a: acc_a.earliest.as_ref().map(|(d, _)| d.clone()),
                        latest_date_a: acc_a.latest.as_ref().map(|(d, _)| d.clone()),
                        earliest_date_b: acc_b.earliest.as_ref().map(|(d, _)| d.clone()),
                        latest_date_b: acc_b.latest.as_ref().map(|(d, _)| d.clone()),
                        temporal_overlap_days,
                        date_completeness,
                        shared_source_present,
                        catalog_protocols_count,
                        abstention_reason:
                            "sem_modelo_de_calibracao_autorizado_para_registro_individual",
                    });
                }
            }
        }

        let by_method_pair: Vec<MethodPairAggregateEntry> = pair_agg.into_values().collect();
        let total_method_pair_overlaps = method_pair_overlaps.len();
        let distinct_method_pairs = by_method_pair.len();

        Ok(MultimethodCalibrationAudit {
            version: "1.0.0",
            schema: "hirs-ultra.evidence.multimethod-calibration/v1",
            ontology_release: &ONTOLOGY["release"],
            consent_version: profile.consent_version,
            consent_accepted_at: profile.accepted_at,
            inference: "abstencao_sem_modelo_de_medicao_autorizado",
            independence: "nao_estabelecida_pela_proveniencia",
            calibration_policy: "auditoria_descritiva_sem_estimativa_de_confiabilidade_ou_calibracao",
            summary: MultimethodCalibrationSummary {
                observed_elements,
                multimethod_elements,
                total_method_pair_overlaps,
                distinct_method_pairs,
                dated_method_pair_overlaps,
                undated_method_pair_overlaps,
                shared_source_pair_overlaps,
                pairs_with_catalog_protocols,
                pairs_without_catalog_protocols,
                calibration_estimates_computed: 0,
            },
            method_pair_overlaps,
            by_method_pair,
        })
    }

    pub fn evidence_external_assessments_audit(
        &self,
    ) -> Result<ExternalAssessmentsAudit, StoreError> {
        let profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;
        let catalog = &*OPERATIONAL_CATALOG_INDEX;
        let label_by_id: BTreeMap<&str, &str> = catalog
            .active_elements
            .iter()
            .map(|element| (element.node_id.as_str(), element.label.as_str()))
            .collect();

        // Collect active consented external evidence links keyed by source_id (professional_results.id).
        let all_links = links(&self.conn, None)?;
        let mut linked_nodes_by_source: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
        let mut total_external_evidence_links = 0usize;
        for link in all_links {
            if link.consent_version != profile.consent_version
                || link.consent_accepted_at != profile.accepted_at
                || link.observation.method != "avaliacao_externa"
            {
                continue;
            }
            total_external_evidence_links += 1;
            linked_nodes_by_source
                .entry(link.observation.id)
                .or_default()
                .insert(link.node_id);
        }

        struct RawExternalRow {
            id: String,
            instrument: String,
            edition: String,
            measure: String,
            reported_value: f64,
            unit: String,
            assessed_on: String,
            professional_reference: String,
            document_sha256: Option<String>,
            imported_at: String,
            profile_consent_version: String,
            profile_accepted_at: String,
        }

        let mut stmt = self.conn.prepare(
            "SELECT id, instrument, edition, measure, reported_value, unit, assessed_on,
                    professional_reference, document_sha256, imported_at,
                    profile_consent_version, profile_accepted_at
               FROM professional_results",
        )?;
        let raw_rows: Vec<RawExternalRow> = stmt
            .query_map([], |row| {
                Ok(RawExternalRow {
                    id: row.get(0)?,
                    instrument: row.get(1)?,
                    edition: row.get(2)?,
                    measure: row.get(3)?,
                    reported_value: row.get(4)?,
                    unit: row.get(5)?,
                    assessed_on: row.get(6)?,
                    professional_reference: row.get(7)?,
                    document_sha256: row.get(8)?,
                    imported_at: row.get(9)?,
                    profile_consent_version: row.get(10)?,
                    profile_accepted_at: row.get(11)?,
                })
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;

        #[derive(Default)]
        struct InstrumentAcc {
            records_count: usize,
            dated_records: usize,
            linked_records: usize,
            distinct_nodes: BTreeSet<String>,
            earliest_date: Option<String>,
            latest_date: Option<String>,
        }

        let mut instrument_acc: BTreeMap<String, InstrumentAcc> = BTreeMap::new();
        let mut recorded_assessments: Vec<RecordedExternalAssessmentEntry> = Vec::new();
        let mut dated_assessments = 0usize;
        let mut undated_assessments = 0usize;
        let mut linked_assessments = 0usize;
        let mut unlinked_assessments = 0usize;
        let mut assessments_with_reference = 0usize;
        let mut assessments_with_document_hash = 0usize;

        for row in raw_rows {
            if row.profile_consent_version != profile.consent_version
                || row.profile_accepted_at != profile.accepted_at
            {
                continue;
            }

            let parsed_date = parse_iso_date_days(&row.assessed_on);
            let date_status = if parsed_date.is_some() {
                dated_assessments += 1;
                "datada"
            } else {
                undated_assessments += 1;
                "sem_data"
            };

            let linked_node_ids = linked_nodes_by_source.remove(&row.id).unwrap_or_default();
            let linked_nodes: Vec<ExternalAssessmentLinkedNode> = linked_node_ids
                .iter()
                .map(|node_id| ExternalAssessmentLinkedNode {
                    label: label_by_id
                        .get(node_id.as_str())
                        .copied()
                        .unwrap_or(node_id.as_str())
                        .to_owned(),
                    node_id: node_id.clone(),
                })
                .collect();

            let linkage_status = if !linked_nodes.is_empty() {
                linked_assessments += 1;
                "vinculada_ao_atlas"
            } else {
                unlinked_assessments += 1;
                "sem_vinculo_no_atlas"
            };

            if !row.professional_reference.trim().is_empty() {
                assessments_with_reference += 1;
            }
            if row.document_sha256.is_some() {
                assessments_with_document_hash += 1;
            }

            let acc = instrument_acc.entry(row.instrument.clone()).or_default();
            acc.records_count += 1;
            if parsed_date.is_some() {
                acc.dated_records += 1;
                let date_str = row.assessed_on.clone();
                if acc
                    .earliest_date
                    .as_ref()
                    .is_none_or(|current| date_str < *current)
                {
                    acc.earliest_date = Some(date_str.clone());
                }
                if acc
                    .latest_date
                    .as_ref()
                    .is_none_or(|current| date_str > *current)
                {
                    acc.latest_date = Some(date_str);
                }
            }
            if !linked_nodes.is_empty() {
                acc.linked_records += 1;
                for node in &linked_nodes {
                    acc.distinct_nodes.insert(node.node_id.clone());
                }
            }

            recorded_assessments.push(RecordedExternalAssessmentEntry {
                id: row.id,
                instrument: row.instrument,
                edition: row.edition,
                measure: row.measure,
                reported_value: row.reported_value,
                unit: row.unit,
                assessed_on: row.assessed_on,
                professional_reference: row.professional_reference,
                document_sha256: row.document_sha256,
                imported_at: row.imported_at,
                provenance: "resultado_externo_declarado",
                linked_nodes,
                date_status,
                linkage_status,
            });
        }

        // Strict deterministic alphabetical ordering by (instrument, assessed_on, id).
        recorded_assessments.sort_by(|a, b| {
            a.instrument
                .cmp(&b.instrument)
                .then_with(|| a.assessed_on.cmp(&b.assessed_on))
                .then_with(|| a.id.cmp(&b.id))
        });

        let by_instrument: Vec<ExternalInstrumentAggregateEntry> = instrument_acc
            .into_iter()
            .map(|(instrument, acc)| ExternalInstrumentAggregateEntry {
                instrument,
                records_count: acc.records_count,
                dated_records: acc.dated_records,
                linked_records: acc.linked_records,
                distinct_nodes_linked: acc.distinct_nodes.len(),
                earliest_date: acc.earliest_date,
                latest_date: acc.latest_date,
                note: "contagem_descritiva_sem_conversao_normativa",
            })
            .collect();

        // Factual catalog curation & lineage inventory from static CURATION and INSTRUMENT_LINEAGE.
        let mut catalog_curation: Vec<CatalogCurationAuditEntry> = CURATION["candidates"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|entry| {
                let instrument_id = entry["id"].as_str()?.to_owned();
                let name = entry["name"].as_str().unwrap_or(&instrument_id).to_owned();
                let rights = entry["rights"].as_str().unwrap_or("pendente").to_owned();
                let edition_match = entry["edition_match"]
                    .as_str()
                    .unwrap_or("pendente")
                    .to_owned();
                let scoring = entry["scoring"].as_str().unwrap_or("pendente").to_owned();
                let validation = entry["validation"]
                    .as_str()
                    .unwrap_or("pendente")
                    .to_owned();
                let regulatory = entry["regulatory"]
                    .as_str()
                    .unwrap_or("pendente")
                    .to_owned();
                let linked_construct_count = entry["construct_ids"]
                    .as_array()
                    .map_or(0, std::vec::Vec::len);
                let lineage_record = INSTRUMENT_LINEAGE["records"].get(&instrument_id);
                let lineage_canonical_id = lineage_record
                    .and_then(|rec| rec["canonical_id"].as_str())
                    .map(str::to_owned);
                let lineage_relation = lineage_record
                    .and_then(|rec| rec["relation"].as_str())
                    .map(str::to_owned);
                Some(CatalogCurationAuditEntry {
                    instrument_id,
                    name,
                    rights,
                    edition_match,
                    scoring,
                    validation,
                    regulatory,
                    linked_construct_count,
                    lineage_canonical_id,
                    lineage_relation,
                    curation_status: "revisao_humana_pendente",
                })
            })
            .collect();
        catalog_curation.sort_by(|a, b| a.instrument_id.cmp(&b.instrument_id));

        let catalog_lineage_identities = INSTRUMENT_LINEAGE["identities"]
            .as_object()
            .map_or(0, serde_json::Map::len);
        let catalog_lineage_records = INSTRUMENT_LINEAGE["records"]
            .as_object()
            .map_or(0, serde_json::Map::len);

        Ok(ExternalAssessmentsAudit {
            version: "1.0.0",
            schema: "hirs-ultra.evidence.external-assessments-audit/v1",
            ontology_release: &ONTOLOGY["release"],
            curation_version: &CURATION["version"],
            lineage_version: &INSTRUMENT_LINEAGE["version"],
            consent_version: profile.consent_version,
            consent_accepted_at: profile.accepted_at,
            inference: "abstencao_sem_modelo_de_medicao_autorizado",
            independence: "nao_estabelecida_pela_proveniencia",
            normative_policy: "inventario_descritivo_sem_conversao_normativa_ou_diagnostico",
            summary: ExternalAssessmentsAuditSummary {
                recorded_assessments: recorded_assessments.len(),
                distinct_instruments: by_instrument.len(),
                dated_assessments,
                undated_assessments,
                linked_assessments,
                unlinked_assessments,
                assessments_with_reference,
                assessments_with_document_hash,
                total_external_evidence_links,
                catalog_curation_candidates: catalog_curation.len(),
                catalog_lineage_identities,
                catalog_lineage_records,
                normative_conversions_computed: 0,
            },
            by_instrument,
            recorded_assessments,
            catalog_curation,
        })
    }

    pub fn evidence_investigation_plans_audit(
        &self,
    ) -> Result<InvestigationPlansAudit, StoreError> {
        let profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;
        let catalog = &*OPERATIONAL_CATALOG_INDEX;
        let label_by_id: BTreeMap<&str, &str> = catalog
            .active_elements
            .iter()
            .map(|element| (element.node_id.as_str(), element.label.as_str()))
            .collect();

        // Collect active consented evidence links.
        let all_links = links(&self.conn, None)?;
        let mut active_link_ids: BTreeSet<String> = BTreeSet::new();
        let mut session_link_counts: BTreeMap<String, usize> = BTreeMap::new();
        let mut node_link_counts: BTreeMap<String, usize> = BTreeMap::new();
        for link in all_links {
            if link.consent_version != profile.consent_version
                || link.consent_accepted_at != profile.accepted_at
            {
                continue;
            }
            active_link_ids.insert(link.id);
            *node_link_counts.entry(link.node_id).or_default() += 1;
            if link.observation.method == "sessao" {
                *session_link_counts.entry(link.observation.id).or_default() += 1;
            }
        }

        // Read HMAA drafts metadata only (never reading answers_json free-text).
        let mut draft_context_by_start: BTreeMap<i64, String> = BTreeMap::new();
        {
            let mut stmt = self
                .conn
                .prepare("SELECT start_id, context FROM hmaa_drafts")?;
            let rows = stmt.query_map([], |row| {
                Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?))
            })?;
            for row in rows {
                let (start_id, context) = row?;
                draft_context_by_start.insert(start_id, context);
            }
        }

        // Read HMAA sessions opened timestamps.
        let mut hmaa_session_timestamps: Vec<String> = Vec::new();
        {
            let mut stmt = self.conn.prepare(
                "SELECT opened_at FROM hmaa_sessions WHERE profile_id = 1 ORDER BY revision ASC",
            )?;
            let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
            for row in rows {
                hmaa_session_timestamps.push(row?);
            }
        }

        // Read HMAA plan if present and matching active consent.
        struct RawHmaaPlan {
            revision: i64,
            status: String,
            settings_json: String,
            consent_version: String,
            consent_accepted_at: String,
        }
        let raw_hmaa_plan: Option<RawHmaaPlan> = self
            .conn
            .query_row(
                "SELECT revision, status, settings_json, consent_version, consent_accepted_at
                   FROM hmaa_plan WHERE profile_id = 1",
                [],
                |row| {
                    Ok(RawHmaaPlan {
                        revision: row.get(0)?,
                        status: row.get(1)?,
                        settings_json: row.get(2)?,
                        consent_version: row.get(3)?,
                        consent_accepted_at: row.get(4)?,
                    })
                },
            )
            .optional()?
            .filter(|plan| {
                plan.consent_version == profile.consent_version
                    && plan.consent_accepted_at == profile.accepted_at
            });

        let plan_declared_context: Option<String> = raw_hmaa_plan.as_ref().and_then(|plan| {
            serde_json::from_str::<Value>(&plan.settings_json)
                .ok()
                .and_then(|v| v["context"].as_str().map(str::to_owned))
        });

        // Read HMAA events matching active consent in chronological order.
        struct RawHmaaEvent {
            id: i64,
            event: String,
            scope_id: Option<String>,
            activity_id: Option<String>,
            evidence_id: Option<String>,
            happened_at: String,
            consent_version: String,
            consent_accepted_at: String,
        }
        let mut hmaa_events: Vec<RawHmaaEvent> = Vec::new();
        {
            let mut stmt = self.conn.prepare(
                "SELECT id, event, scope_id, activity_id, evidence_id, happened_at,
                        consent_version, consent_accepted_at
                   FROM hmaa_events WHERE profile_id = 1 ORDER BY id ASC",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok(RawHmaaEvent {
                    id: row.get(0)?,
                    event: row.get(1)?,
                    scope_id: row.get(2)?,
                    activity_id: row.get(3)?,
                    evidence_id: row.get(4)?,
                    happened_at: row.get(5)?,
                    consent_version: row.get(6)?,
                    consent_accepted_at: row.get(7)?,
                })
            })?;
            for row in rows {
                let evt = row?;
                if evt.consent_version == profile.consent_version
                    && evt.consent_accepted_at == profile.accepted_at
                {
                    hmaa_events.push(evt);
                }
            }
        }

        let mut sessions: Vec<RecordedGuidedSessionEntry> = Vec::new();
        let mut hmaa_protocols_referenced: BTreeSet<String> = BTreeSet::new();
        let mut open_starts: Vec<usize> = Vec::new();
        let mut last_completed_day: BTreeMap<(Option<String>, String), i64> = BTreeMap::new();
        let mut hmaa_earliest: Option<String> = None;
        let mut hmaa_latest: Option<String> = None;

        for ts in &hmaa_session_timestamps {
            if hmaa_earliest.as_ref().is_none_or(|cur| ts < cur) {
                hmaa_earliest = Some(ts.clone());
            }
            if hmaa_latest.as_ref().is_none_or(|cur| ts > cur) {
                hmaa_latest = Some(ts.clone());
            }
        }

        for evt in &hmaa_events {
            if hmaa_earliest
                .as_ref()
                .is_none_or(|cur| &evt.happened_at < cur)
            {
                hmaa_earliest = Some(evt.happened_at.clone());
            }
            if hmaa_latest
                .as_ref()
                .is_none_or(|cur| &evt.happened_at > cur)
            {
                hmaa_latest = Some(evt.happened_at.clone());
            }
            if let Some(act_id) = &evt.activity_id {
                hmaa_protocols_referenced.insert(act_id.clone());
            }

            match evt.event.as_str() {
                "iniciada" => {
                    if let Some(act_id) = &evt.activity_id {
                        let task = crate::research::hmaa::activity(act_id);
                        let protocol_label = task
                            .map(|item| item.title.to_string())
                            .unwrap_or_else(|| act_id.clone());
                        let declared_context = draft_context_by_start
                            .get(&evt.id)
                            .cloned()
                            .or_else(|| plan_declared_context.clone());
                        let idx = sessions.len();
                        sessions.push(RecordedGuidedSessionEntry {
                            id: format!("hmaa-evt-{}", evt.id),
                            session_source: "hmaa_guided",
                            protocol_id: act_id.clone(),
                            protocol_label,
                            scope_id: evt.scope_id.clone(),
                            status: "ativa",
                            authorization_state: "autorizado_em_escopo_descritivo",
                            contextual_reuse: false,
                            has_draft: draft_context_by_start.contains_key(&evt.id),
                            evidence_links_count: 0,
                            started_at: evt.happened_at.clone(),
                            ended_at: None,
                            declared_context,
                        });
                        open_starts.push(idx);
                    }
                }
                "concluida" => {
                    if let Some(act_id) = &evt.activity_id {
                        let reuse_days = crate::research::hmaa::activity(act_id)
                            .map_or(0i64, |item| i64::from(item.reuse_days));
                        let cur_day =
                            parse_iso_date_days(&evt.happened_at[..evt.happened_at.len().min(10)])
                                .map(|(_, days)| days);
                        let reuse_key = (evt.scope_id.clone(), act_id.clone());
                        let is_reused = match (last_completed_day.get(&reuse_key), cur_day) {
                            (Some(&prev), Some(cur)) => (cur - prev).abs() <= reuse_days,
                            _ => false,
                        };
                        if let Some(day) = cur_day {
                            last_completed_day.insert(reuse_key, day);
                        }
                        let ev_count = usize::from(
                            evt.evidence_id
                                .as_ref()
                                .is_some_and(|eid| active_link_ids.contains(eid)),
                        );

                        if let Some(pos) = open_starts.iter().rposition(|&idx| {
                            sessions[idx].protocol_id == *act_id
                                && sessions[idx].scope_id == evt.scope_id
                                && sessions[idx].status == "ativa"
                        }) {
                            let idx = open_starts.remove(pos);
                            sessions[idx].status = "concluida";
                            sessions[idx].ended_at = Some(evt.happened_at.clone());
                            sessions[idx].contextual_reuse = is_reused;
                            sessions[idx].evidence_links_count = ev_count;
                        } else {
                            let protocol_label = crate::research::hmaa::activity(act_id)
                                .map(|item| item.title.to_string())
                                .unwrap_or_else(|| act_id.clone());
                            sessions.push(RecordedGuidedSessionEntry {
                                id: format!("hmaa-evt-{}", evt.id),
                                session_source: "hmaa_guided",
                                protocol_id: act_id.clone(),
                                protocol_label,
                                scope_id: evt.scope_id.clone(),
                                status: "concluida",
                                authorization_state: "autorizado_em_escopo_descritivo",
                                contextual_reuse: is_reused,
                                has_draft: false,
                                evidence_links_count: ev_count,
                                started_at: evt.happened_at.clone(),
                                ended_at: Some(evt.happened_at.clone()),
                                declared_context: plan_declared_context.clone(),
                            });
                        }
                    }
                }
                "atividade_interrompida" | "recusada" => {
                    if let Some(act_id) = &evt.activity_id
                        && let Some(pos) = open_starts.iter().rposition(|&idx| {
                            sessions[idx].protocol_id == *act_id
                                && sessions[idx].scope_id == evt.scope_id
                                && sessions[idx].status == "ativa"
                        })
                    {
                        let idx = open_starts.remove(pos);
                        sessions[idx].status = "interrompida";
                        sessions[idx].ended_at = Some(evt.happened_at.clone());
                    }
                }
                "interrompida" => {
                    for idx in open_starts.drain(..) {
                        if sessions[idx].status == "ativa" {
                            sessions[idx].status = "interrompida";
                            sessions[idx].ended_at = Some(evt.happened_at.clone());
                        }
                    }
                }
                _ => {}
            }
        }

        let hmaa_guided_count = sessions.len();
        let mut plans: Vec<RecordedInvestigationPlanEntry> = Vec::new();
        let mut documented_indicator_gaps = 0usize;

        if let Some(plan) = raw_hmaa_plan {
            let settings: Value = serde_json::from_str(&plan.settings_json).unwrap_or(Value::Null);
            let level = settings["level"]
                .as_u64()
                .and_then(|v| u8::try_from(v).ok())
                .unwrap_or(1);
            let level_name = crate::research::hmaa::LEVELS
                .iter()
                .find(|item| item.id == level)
                .map_or("HIRS", |item| item.name);
            let minutes = settings["minutes"]
                .as_u64()
                .and_then(|v| u16::try_from(v).ok());
            let effort = settings["effort"]
                .as_u64()
                .and_then(|v| u16::try_from(v).ok());
            let focus = settings["focus"].as_str().map(str::to_owned);
            let temporality_mode = settings["temporality"]["mode"].as_str().map(str::to_owned);
            let declared_context = settings["context"].as_str().map(str::to_owned);
            let objective_declared = settings["objective"]
                .as_str()
                .is_some_and(|text| !text.trim().is_empty());

            if let Some(ref node_id) = focus
                && node_link_counts.get(node_id).copied().unwrap_or(0) == 0
            {
                documented_indicator_gaps += 1;
            }

            let protocol_id = focus.clone().unwrap_or_else(|| "hmaa-geral".to_string());
            let protocol_label = focus
                .as_deref()
                .and_then(|id| label_by_id.get(id).copied())
                .map(str::to_owned)
                .unwrap_or_else(|| "Escopo HMAA geral".to_string());

            plans.push(RecordedInvestigationPlanEntry {
                id: format!("hmaa-plan-rev-{}", plan.revision),
                plan_source: "hmaa_plan",
                title: format!("Plano HMAA · Nível {level} ({level_name})"),
                protocol_id,
                protocol_label,
                authorization_state: "autorizado_em_escopo_descritivo",
                consent_active: true,
                status: plan.status,
                protocol_count: hmaa_protocols_referenced.len(),
                session_count: hmaa_guided_count + hmaa_session_timestamps.len(),
                budget_minutes: minutes,
                budget_effort: effort,
                depth_level: Some(level),
                temporality_mode,
                declared_context,
                objective_declared,
                created_at: hmaa_earliest.unwrap_or_else(|| profile.accepted_at.clone()),
                updated_at: hmaa_latest.unwrap_or_else(|| profile.accepted_at.clone()),
            });
        }

        // Read research_sessions matching active consent.
        struct RawResearchSession {
            id: String,
            kind: String,
            title: String,
            status: String,
            created_at: String,
            closed_at: Option<String>,
            stopped: Option<String>,
            consent_version: Option<String>,
            consent_accepted_at: Option<String>,
        }
        let mut raw_sessions: Vec<RawResearchSession> = Vec::new();
        {
            let mut stmt = self.conn.prepare(
                "SELECT id, kind, title, status, created_at, closed_at, stopped,
                        consent_version, consent_accepted_at
                   FROM research_sessions WHERE profile_id = 1",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok(RawResearchSession {
                    id: row.get(0)?,
                    kind: row.get(1)?,
                    title: row.get(2)?,
                    status: row.get(3)?,
                    created_at: row.get(4)?,
                    closed_at: row.get(5)?,
                    stopped: row.get(6)?,
                    consent_version: row.get(7)?,
                    consent_accepted_at: row.get(8)?,
                })
            })?;
            for row in rows {
                let item = row?;
                if item.consent_version.as_deref() == Some(profile.consent_version.as_str())
                    && item.consent_accepted_at.as_deref() == Some(profile.accepted_at.as_str())
                {
                    raw_sessions.push(item);
                }
            }
        }

        for row in raw_sessions {
            let protocol_id = format!("sessao:{}", row.kind);
            let protocol_label = match row.kind.as_str() {
                "autorreflexao" => "Sessão · Autorreflexão",
                "observacao" => "Sessão · Observação",
                "experimento" => "Sessão · Experimento",
                "avaliacao" => "Sessão · Avaliação (aguarda autorização)",
                "hipotese" => "Sessão · Hipótese",
                _ => "Sessão de pesquisa",
            }
            .to_string();

            let authorization_state = if row.status == "aguarda_autorizacao" {
                documented_indicator_gaps += 1;
                "aguarda_autorizacao"
            } else {
                "autorizado_em_escopo_descritivo"
            };

            let session_status = if row.stopped.is_some() {
                "interrompida"
            } else if row.status == "encerrada" {
                "concluida"
            } else {
                "ativa"
            };

            let plan_status = if row.stopped.is_some() {
                "interrompida".to_string()
            } else if row.status == "encerrada" {
                "concluida".to_string()
            } else if row.status == "aguarda_autorizacao" {
                "aguarda_autorizacao".to_string()
            } else {
                "ativa".to_string()
            };

            let ev_count = session_link_counts.get(&row.id).copied().unwrap_or(0);
            let updated_at = row
                .closed_at
                .clone()
                .unwrap_or_else(|| row.created_at.clone());

            plans.push(RecordedInvestigationPlanEntry {
                id: row.id.clone(),
                plan_source: "research_session",
                title: row.title,
                protocol_id: protocol_id.clone(),
                protocol_label: protocol_label.clone(),
                authorization_state,
                consent_active: true,
                status: plan_status,
                protocol_count: 1,
                session_count: 1,
                budget_minutes: None,
                budget_effort: None,
                depth_level: None,
                temporality_mode: None,
                declared_context: None,
                objective_declared: false,
                created_at: row.created_at.clone(),
                updated_at,
            });

            sessions.push(RecordedGuidedSessionEntry {
                id: row.id,
                session_source: "research_session",
                protocol_id,
                protocol_label,
                scope_id: None,
                status: session_status,
                authorization_state,
                contextual_reuse: false,
                has_draft: false,
                evidence_links_count: ev_count,
                started_at: row.created_at,
                ended_at: row.closed_at,
                declared_context: None,
            });
        }

        // Strict alphabetical ordering.
        plans.sort_by(|a, b| {
            a.protocol_id
                .cmp(&b.protocol_id)
                .then_with(|| a.title.cmp(&b.title))
                .then_with(|| a.id.cmp(&b.id))
        });
        sessions.sort_by(|a, b| {
            a.protocol_id
                .cmp(&b.protocol_id)
                .then_with(|| a.started_at.cmp(&b.started_at))
                .then_with(|| a.id.cmp(&b.id))
        });

        // Aggregate strictly alphabetically by protocol_id.
        #[derive(Default)]
        struct ProtocolAcc {
            protocol_label: String,
            plans_count: usize,
            sessions_count: usize,
            active_sessions: usize,
            completed_sessions: usize,
            stopped_sessions: usize,
            contextual_reuse_count: usize,
            evidence_links_count: usize,
            earliest_date: Option<String>,
            latest_date: Option<String>,
        }

        let mut acc_map: BTreeMap<String, ProtocolAcc> = BTreeMap::new();
        let update_dates = |acc: &mut ProtocolAcc, iso: &str| {
            let day = &iso[..iso.len().min(10)];
            if parse_iso_date_days(day).is_some() {
                if acc.earliest_date.as_deref().is_none_or(|cur| day < cur) {
                    acc.earliest_date = Some(day.to_string());
                }
                if acc.latest_date.as_deref().is_none_or(|cur| day > cur) {
                    acc.latest_date = Some(day.to_string());
                }
            }
        };

        let mut authorized_plans = 0usize;
        let mut awaiting_authorization_plans = 0usize;
        for plan in &plans {
            if plan.authorization_state == "aguarda_autorizacao" {
                awaiting_authorization_plans += 1;
            } else {
                authorized_plans += 1;
            }
            let acc = acc_map.entry(plan.protocol_id.clone()).or_default();
            if acc.protocol_label.is_empty() {
                acc.protocol_label = plan.protocol_label.clone();
            }
            acc.plans_count += 1;
            update_dates(acc, &plan.created_at);
            update_dates(acc, &plan.updated_at);
        }

        let mut active_sessions = 0usize;
        let mut completed_sessions = 0usize;
        let mut stopped_sessions = 0usize;
        let mut contextual_reuse_count = 0usize;
        let mut evidence_links_total = 0usize;

        for session in &sessions {
            match session.status {
                "ativa" => active_sessions += 1,
                "concluida" => completed_sessions += 1,
                "interrompida" => stopped_sessions += 1,
                _ => {}
            }
            if session.contextual_reuse {
                contextual_reuse_count += 1;
            }
            evidence_links_total += session.evidence_links_count;
            if session.status != "ativa" && session.evidence_links_count == 0 {
                documented_indicator_gaps += 1;
            }

            let acc = acc_map.entry(session.protocol_id.clone()).or_default();
            if acc.protocol_label.is_empty() {
                acc.protocol_label = session.protocol_label.clone();
            }
            acc.sessions_count += 1;
            match session.status {
                "ativa" => acc.active_sessions += 1,
                "concluida" => acc.completed_sessions += 1,
                "interrompida" => acc.stopped_sessions += 1,
                _ => {}
            }
            if session.contextual_reuse {
                acc.contextual_reuse_count += 1;
            }
            acc.evidence_links_count += session.evidence_links_count;
            update_dates(acc, &session.started_at);
            if let Some(ref ended) = session.ended_at {
                update_dates(acc, ended);
            }
        }

        let by_protocol: Vec<InvestigationProtocolSummary> = acc_map
            .into_iter()
            .map(|(protocol_id, acc)| InvestigationProtocolSummary {
                protocol_id,
                protocol_label: acc.protocol_label,
                plans_count: acc.plans_count,
                sessions_count: acc.sessions_count,
                active_sessions: acc.active_sessions,
                completed_sessions: acc.completed_sessions,
                stopped_sessions: acc.stopped_sessions,
                contextual_reuse_count: acc.contextual_reuse_count,
                evidence_links_count: acc.evidence_links_count,
                earliest_date: acc.earliest_date,
                latest_date: acc.latest_date,
            })
            .collect();

        Ok(InvestigationPlansAudit {
            version: "1.0.0",
            schema: "hirs-ultra.evidence.investigation-plans-audit/v1",
            ontology_release: &ONTOLOGY["release"],
            consent_version: profile.consent_version,
            consent_accepted_at: profile.accepted_at,
            inference: "abstencao_sem_modelo_de_medicao_autorizado",
            independence: "nao_estabelecida_pela_proveniencia",
            stopping_policy: "auditoria_descritiva_sem_parada_adaptativa_ou_recomendacao_clinica",
            summary: InvestigationPlansAuditSummary {
                recorded_plans: plans.len(),
                authorized_plans,
                awaiting_authorization_plans,
                guided_sessions_total: sessions.len(),
                active_sessions,
                completed_sessions,
                stopped_sessions,
                distinct_protocols: by_protocol.len(),
                contextual_reuse_count,
                evidence_links_total,
                documented_indicator_gaps,
                adaptive_stopping_computed: 0,
                clinical_recommendations_computed: 0,
                abstention_reason: "Auditoria estritamente descritiva de planos de investigação, sessões guiadas e reaproveitamento contextual sob consentimento ativo; mantém autorização e consentimento rigorosamente separados, computa 0 regras de parada adaptativa, 0 estimativas de precisão/confiabilidade e 0 recomendações clínicas, e não expõe narrativas privadas.",
            },
            by_protocol,
            plans,
            sessions,
        })
    }

    pub fn evidence_digital_sources_audit(&self) -> Result<DigitalSourcesAudit, StoreError> {
        let profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;

        let generated_at: String =
            self.conn
                .query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now')", [], |row| {
                    row.get(0)
                })?;

        // Collect active consented evidence links referencing digital sources (method = 'dpe').
        let all_links = links(&self.conn, None)?;
        let mut links_by_source: BTreeMap<String, (usize, BTreeSet<String>)> = BTreeMap::new();
        for link in all_links {
            if link.consent_version != profile.consent_version
                || link.consent_accepted_at != profile.accepted_at
            {
                continue;
            }
            if link.observation.method == "dpe" {
                let entry = links_by_source
                    .entry(link.observation.id)
                    .or_insert_with(|| (0, BTreeSet::new()));
                entry.0 += 1;
                entry.1.insert(link.node_id);
            }
        }

        // Fixed canonical breakdowns (strictly alphabetical by code and label).
        let mut status_counts: BTreeMap<&'static str, usize> =
            BTreeMap::from([("ativa", 0), ("indisponivel", 0), ("revogada", 0)]);
        let mut channel_counts: BTreeMap<String, usize> = BTreeMap::from([
            ("arquivo_csv".to_string(), 0),
            ("arquivo_json".to_string(), 0),
            ("arquivo_txt".to_string(), 0),
            ("texto_colado".to_string(), 0),
        ]);
        let mut context_counts: BTreeMap<String, usize> = BTreeMap::from([
            ("cotidiano".to_string(), 0),
            ("estudo".to_string(), 0),
            ("sem_contexto".to_string(), 0),
            ("trabalho".to_string(), 0),
        ]);
        let mut theme_counts: BTreeMap<String, usize> = BTreeMap::from([
            ("aprendizagem".to_string(), 0),
            ("comunicacao".to_string(), 0),
            ("projeto".to_string(), 0),
            ("rotina".to_string(), 0),
            ("sem_tema".to_string(), 0),
        ]);
        let mut extractor_counts: BTreeMap<String, usize> = BTreeMap::new();
        let mut consent_counts: BTreeMap<String, usize> = BTreeMap::new();
        let mut seen_channels: BTreeSet<String> = BTreeSet::new();

        let mut active_sources: usize = 0;
        let mut unavailable_sources: usize = 0;
        let mut revoked_sources: usize = 0;
        let mut linked_sources: usize = 0;
        let mut total_evidence_links: usize = 0;
        let mut total_characters: i64 = 0;
        let mut total_words: i64 = 0;
        let mut total_distinct_words: i64 = 0;
        let mut total_nonempty_lines: i64 = 0;
        let mut total_document_units: i64 = 0;

        let mut inventory: Vec<DigitalSourceAuditEntry> = Vec::new();
        {
            let mut stmt = self.conn.prepare(
                "SELECT id, channel, context, consent_version, extractor_version,
                        recorded_at, revoked_at, missing_reason,
                        characters, words, distinct_words, nonempty_lines, document_units, theme
                 FROM digital_sources
                 ORDER BY recorded_at DESC, id ASC",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, Option<String>>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, String>(5)?,
                    row.get::<_, Option<String>>(6)?,
                    row.get::<_, Option<String>>(7)?,
                    row.get::<_, Option<i64>>(8)?,
                    row.get::<_, Option<i64>>(9)?,
                    row.get::<_, Option<i64>>(10)?,
                    row.get::<_, Option<i64>>(11)?,
                    row.get::<_, Option<i64>>(12)?,
                    row.get::<_, Option<String>>(13)?,
                ))
            })?;

            for row in rows {
                let (
                    id,
                    channel,
                    context,
                    consent_version,
                    extractor_version,
                    recorded_at,
                    revoked_at,
                    missing_reason,
                    characters,
                    words,
                    distinct_words,
                    nonempty_lines,
                    document_units,
                    theme,
                ) = row?;

                let status: &'static str = if revoked_at.is_some() {
                    revoked_sources += 1;
                    "revogada"
                } else if missing_reason.is_some() {
                    unavailable_sources += 1;
                    "indisponivel"
                } else {
                    active_sources += 1;
                    total_characters += characters.unwrap_or(0);
                    total_words += words.unwrap_or(0);
                    total_distinct_words += distinct_words.unwrap_or(0);
                    total_nonempty_lines += nonempty_lines.unwrap_or(0);
                    total_document_units += document_units.unwrap_or(0);
                    "ativa"
                };

                *status_counts.entry(status).or_default() += 1;
                seen_channels.insert(channel.clone());
                *channel_counts.entry(channel.clone()).or_default() += 1;

                let context_key = context.as_deref().unwrap_or("sem_contexto").to_string();
                *context_counts.entry(context_key).or_default() += 1;

                let theme_key = theme.as_deref().unwrap_or("sem_tema").to_string();
                *theme_counts.entry(theme_key).or_default() += 1;

                *extractor_counts
                    .entry(extractor_version.clone())
                    .or_default() += 1;
                *consent_counts.entry(consent_version.clone()).or_default() += 1;

                let (linked_evidence_count, linked_targets) = links_by_source
                    .get(&id)
                    .map(|(count, targets)| (*count, targets.iter().cloned().collect::<Vec<_>>()))
                    .unwrap_or_else(|| (0, Vec::new()));

                if linked_evidence_count > 0 {
                    linked_sources += 1;
                    total_evidence_links += linked_evidence_count;
                }

                inventory.push(DigitalSourceAuditEntry {
                    id,
                    status,
                    channel,
                    context,
                    theme,
                    consent_version,
                    extractor_version,
                    recorded_at,
                    revoked_at,
                    missing_reason,
                    characters,
                    words,
                    distinct_words,
                    nonempty_lines,
                    document_units,
                    linked_evidence_count,
                    linked_targets,
                });
            }
        }

        let total_sources = inventory.len();
        let unlinked_sources = total_sources.saturating_sub(linked_sources);

        let by_status = status_counts
            .into_iter()
            .map(|(code, count)| DigitalSourcesBreakdownEntry {
                code: code.to_string(),
                label: digital_source_status_label(code).to_string(),
                count,
            })
            .collect();

        let by_channel = channel_counts
            .into_iter()
            .map(|(code, count)| DigitalSourcesBreakdownEntry {
                label: digital_source_channel_label(&code).to_string(),
                code,
                count,
            })
            .collect();

        let by_context = context_counts
            .into_iter()
            .map(|(code, count)| DigitalSourcesBreakdownEntry {
                label: digital_source_context_label(&code).to_string(),
                code,
                count,
            })
            .collect();

        let by_theme = theme_counts
            .into_iter()
            .map(|(code, count)| DigitalSourcesBreakdownEntry {
                label: digital_source_theme_label(&code).to_string(),
                code,
                count,
            })
            .collect();

        let by_extractor_version: Vec<DigitalSourcesBreakdownEntry> = extractor_counts
            .into_iter()
            .map(|(version, count)| DigitalSourcesBreakdownEntry {
                code: version.clone(),
                label: version,
                count,
            })
            .collect();

        let by_consent_version: Vec<DigitalSourcesBreakdownEntry> = consent_counts
            .into_iter()
            .map(|(version, count)| DigitalSourcesBreakdownEntry {
                code: version.clone(),
                label: version,
                count,
            })
            .collect();

        Ok(DigitalSourcesAudit {
            version: "1.0.0",
            schema: "hirs-ultra.evidence.digital-sources-audit/v1",
            ontology_release: &ONTOLOGY["release"],
            consent_version: profile.consent_version,
            consent_accepted_at: profile.accepted_at,
            generated_at,
            inference: "abstencao_sem_modelo_de_medicao_autorizado",
            independence: "nao_estabelecida_pela_proveniencia",
            epistemic_limits: DigitalSourcesEpistemicLimits {
                abstention_statement: "Auditoria estritamente descritiva de fontes digitais, proveniência de extratores, versões de consentimento e revogação sob consentimento ativo; mantém abstenção explícita de inferência conjunta, computa 0 inferências de personalidade, 0 inferências de sentimento ou afeto, 0 escores lexicais ou psicométricos, 0 rankings e nunca expõe texto bruto ou conteúdo privado.",
                personality_inference_computed: 0,
                sentiment_inference_computed: 0,
                lexical_scores_computed: 0,
                raw_text_exposed: 0,
                ranking_computed: 0,
            },
            summary: DigitalSourcesAuditSummary {
                total_sources,
                active_sources,
                unavailable_sources,
                revoked_sources,
                linked_sources,
                unlinked_sources,
                total_evidence_links,
                distinct_channels: seen_channels.len(),
                distinct_extractors: by_extractor_version.len(),
                distinct_consent_versions: by_consent_version.len(),
                total_characters,
                total_words,
                total_distinct_words,
                total_nonempty_lines,
                total_document_units,
            },
            by_status,
            by_channel,
            by_context,
            by_theme,
            by_extractor_version,
            by_consent_version,
            inventory,
        })
    }

    pub fn evidence_personal_entries_audit(&self) -> Result<PersonalEntriesAudit, StoreError> {
        let profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;

        let generated_at: String =
            self.conn
                .query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now')", [], |row| {
                    row.get(0)
                })?;

        // Collect active consented evidence links referencing personal entries (method = 'caderno').
        let all_links = links(&self.conn, None)?;
        let mut links_by_entry: BTreeMap<String, (usize, BTreeSet<String>)> = BTreeMap::new();
        for link in all_links {
            if link.consent_version != profile.consent_version
                || link.consent_accepted_at != profile.accepted_at
            {
                continue;
            }
            if link.observation.method == "caderno" {
                let entry = links_by_entry
                    .entry(link.observation.id)
                    .or_insert_with(|| (0, BTreeSet::new()));
                entry.0 += 1;
                entry.1.insert(link.node_id);
            }
        }

        // Fixed canonical breakdowns (strictly alphabetical by code and label).
        let mut alignment_counts: BTreeMap<&'static str, usize> =
            BTreeMap::from([("consentimento_anterior", 0), ("consentimento_vigente", 0)]);
        let mut context_counts: BTreeMap<String, usize> = BTreeMap::from([
            ("cotidiano".to_string(), 0),
            ("estudo".to_string(), 0),
            ("sem_contexto".to_string(), 0),
            ("trabalho".to_string(), 0),
        ]);
        let mut activity_counts: BTreeMap<String, usize> = BTreeMap::new();
        let mut activity_version_counts: BTreeMap<(String, String), usize> = BTreeMap::new();
        let mut consent_counts: BTreeMap<String, usize> = BTreeMap::new();
        let mut seen_contexts: BTreeSet<String> = BTreeSet::new();

        let mut active_consent_entries: usize = 0;
        let mut prior_consent_entries: usize = 0;
        let mut linked_entries: usize = 0;
        let mut total_evidence_links: usize = 0;

        let mut inventory: Vec<PersonalEntryAuditItem> = Vec::new();
        {
            // Never select narrative or alias; only structured metadata and provenance.
            let mut stmt = self.conn.prepare(
                "SELECT id, activity_id, activity_version, context,
                        consent_version, consent_accepted_at, recorded_at
                 FROM personal_entries
                 WHERE profile_id = 1
                 ORDER BY recorded_at DESC, id ASC",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, Option<String>>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, String>(5)?,
                    row.get::<_, String>(6)?,
                ))
            })?;

            for row in rows {
                let (
                    id,
                    activity_id,
                    activity_version,
                    context,
                    consent_version,
                    consent_accepted_at,
                    recorded_at,
                ) = row?;

                let consent_alignment = if consent_version == profile.consent_version
                    && consent_accepted_at == profile.accepted_at
                {
                    active_consent_entries += 1;
                    "consentimento_vigente"
                } else {
                    prior_consent_entries += 1;
                    "consentimento_anterior"
                };

                *alignment_counts.entry(consent_alignment).or_default() += 1;
                *activity_counts.entry(activity_id.clone()).or_default() += 1;
                *activity_version_counts
                    .entry((activity_id.clone(), activity_version.clone()))
                    .or_default() += 1;

                let context_key = context.as_deref().unwrap_or("sem_contexto").to_string();
                seen_contexts.insert(context_key.clone());
                *context_counts.entry(context_key).or_default() += 1;

                *consent_counts.entry(consent_version.clone()).or_default() += 1;

                let (linked_evidence_count, linked_targets) = links_by_entry
                    .get(&id)
                    .map(|(count, targets)| (*count, targets.iter().cloned().collect::<Vec<_>>()))
                    .unwrap_or_else(|| (0, Vec::new()));

                if linked_evidence_count > 0 {
                    linked_entries += 1;
                    total_evidence_links += linked_evidence_count;
                }

                inventory.push(PersonalEntryAuditItem {
                    id,
                    activity_id,
                    activity_version,
                    context,
                    consent_version,
                    consent_accepted_at,
                    consent_alignment,
                    recorded_at,
                    linked_evidence_count,
                    linked_targets,
                });
            }
        }

        let total_entries = inventory.len();
        let unlinked_entries = total_entries.saturating_sub(linked_entries);

        let by_consent_alignment: Vec<PersonalEntriesBreakdownEntry> = alignment_counts
            .into_iter()
            .map(|(code, count)| PersonalEntriesBreakdownEntry {
                code: code.to_string(),
                label: personal_entry_alignment_label(code).to_string(),
                count,
            })
            .collect();

        let mut by_activity: Vec<PersonalEntriesBreakdownEntry> = activity_counts
            .into_iter()
            .map(|(code, count)| PersonalEntriesBreakdownEntry {
                label: personal_entry_activity_label(&code).to_string(),
                code,
                count,
            })
            .collect();
        by_activity.sort_by(|a, b| {
            a.label
                .to_lowercase()
                .cmp(&b.label.to_lowercase())
                .then_with(|| a.code.cmp(&b.code))
        });

        let mut by_activity_version: Vec<PersonalEntriesBreakdownEntry> = activity_version_counts
            .into_iter()
            .map(|((activity_id, version), count)| {
                let code = format!("{activity_id}@{version}");
                let label = format!(
                    "{} (v{version})",
                    personal_entry_activity_label(&activity_id)
                );
                PersonalEntriesBreakdownEntry { code, label, count }
            })
            .collect();
        by_activity_version.sort_by(|a, b| {
            a.label
                .to_lowercase()
                .cmp(&b.label.to_lowercase())
                .then_with(|| a.code.cmp(&b.code))
        });

        let by_context: Vec<PersonalEntriesBreakdownEntry> = context_counts
            .into_iter()
            .map(|(code, count)| PersonalEntriesBreakdownEntry {
                label: digital_source_context_label(&code).to_string(),
                code,
                count,
            })
            .collect();

        let by_consent_version: Vec<PersonalEntriesBreakdownEntry> = consent_counts
            .into_iter()
            .map(|(version, count)| PersonalEntriesBreakdownEntry {
                code: version.clone(),
                label: version,
                count,
            })
            .collect();

        Ok(PersonalEntriesAudit {
            version: "1.0.0",
            schema: "hirs-ultra.evidence.personal-entries-audit/v1",
            ontology_release: &ONTOLOGY["release"],
            generated_at,
            inference: "abstencao_sem_modelo_de_medicao_autorizado",
            independence: "nao_estabelecida_pela_proveniencia",
            epistemic_limits: PersonalEntriesEpistemicLimits {
                abstention_statement: "Auditoria estritamente descritiva de registros pessoais, versões de atividade, alinhamento de consentimento e vínculos de evidência sob consentimento ativo; mantém abstenção explícita de inferência conjunta, computa 0 inferências de personalidade, 0 inferências de sentimento ou afeto, 0 inferências clínicas, 0 rankings e nunca expõe texto narrativo nem apelido do perfil.",
                narrative_text_exposed: 0,
                alias_exposed: 0,
                personality_inference_computed: 0,
                sentiment_inference_computed: 0,
                clinical_inference_computed: 0,
                ranking_computed: 0,
            },
            profile_state: PersonalEntriesProfileState {
                active_consent_version: profile.consent_version,
                active_consent_accepted_at: profile.accepted_at,
                consent_active: true,
            },
            summary: PersonalEntriesAuditSummary {
                total_entries,
                active_consent_entries,
                prior_consent_entries,
                linked_entries,
                unlinked_entries,
                total_evidence_links,
                distinct_activities: by_activity.len(),
                distinct_activity_versions: by_activity_version.len(),
                distinct_contexts: seen_contexts.len(),
                distinct_consent_versions: by_consent_version.len(),
            },
            by_consent_alignment,
            by_activity,
            by_activity_version,
            by_context,
            by_consent_version,
            inventory,
        })
    }

    #[allow(clippy::too_many_arguments)]
    fn build_consolidated_domain(
        domain_key: &'static str,
        phase_code: &'static str,
        label: &'static str,
        section_anchor: &'static str,
        mut tables: Vec<&'static str>,
        record_count: usize,
        evidence_link_count: usize,
        revoked_or_inactive_count: usize,
        bounds: (Option<String>, Option<String>),
        mut redacted_fields: Vec<&'static str>,
        source_audit_sha256: Option<String>,
    ) -> Result<ConsolidatedDomainManifest, StoreError> {
        tables.sort_unstable();
        redacted_fields.sort_unstable();
        let has_records = record_count > 0;
        let payload = ConsolidatedDomainHashPayload {
            domain_key,
            phase_code,
            label,
            section_anchor,
            tables: &tables,
            record_count,
            evidence_link_count,
            revoked_or_inactive_count,
            earliest_recorded_at: bounds.0.as_deref(),
            latest_recorded_at: bounds.1.as_deref(),
            has_records,
            redacted_fields: &redacted_fields,
            source_audit_sha256: source_audit_sha256.as_deref(),
        };
        let canonical_bytes = serde_json::to_vec(&payload).map_err(|_| StoreError::Database)?;
        let domain_sha256 = sha256_hex(&canonical_bytes);
        Ok(ConsolidatedDomainManifest {
            domain_key,
            phase_code,
            label,
            section_anchor,
            tables,
            record_count,
            evidence_link_count,
            revoked_or_inactive_count,
            earliest_recorded_at: bounds.0,
            latest_recorded_at: bounds.1,
            has_records,
            redacted_fields,
            source_audit_sha256,
            domain_sha256,
        })
    }

    /// Builds the 12 core data/structural consolidated domains (HIAV..HISI) without HIAC,
    /// avoiding circular recursion when HIAC bridges the 12 core domains to the Atlas ontology.
    fn build_core_consolidated_domains(&self) -> Result<CoreConsolidatedDossierData, StoreError> {
        let generated_at: String =
            self.conn
                .query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now')", [], |row| {
                    row.get(0)
                })?;

        let count_query = |sql: &str| -> Result<usize, StoreError> {
            let n: i64 = self.conn.query_row(sql, [], |row| row.get(0))?;
            Ok(usize::try_from(n).unwrap_or(0))
        };
        let min_max_query = |sql: &str| -> Result<(Option<String>, Option<String>), StoreError> {
            let (earliest, latest): (Option<String>, Option<String>) =
                self.conn
                    .query_row(sql, [], |row| Ok((row.get(0)?, row.get(1)?)))?;
            Ok((earliest, latest))
        };
        let combine_bounds =
            |bounds: &[(Option<String>, Option<String>)]| -> (Option<String>, Option<String>) {
                let earliest = bounds
                    .iter()
                    .filter_map(|(lo, _)| lo.as_ref())
                    .min()
                    .cloned();
                let latest = bounds
                    .iter()
                    .filter_map(|(_, hi)| hi.as_ref())
                    .max()
                    .cloned();
                (earliest, latest)
            };

        // Exact row counts across all 12 SQLCipher tables (strictly alphabetical).
        let consent_events_rows = count_query("SELECT COUNT(*) FROM consent_events")?;
        let digital_sources_rows = count_query("SELECT COUNT(*) FROM digital_sources")?;
        let evidence_links_rows = count_query("SELECT COUNT(*) FROM evidence_links")?;
        let hmaa_drafts_rows = count_query("SELECT COUNT(*) FROM hmaa_drafts")?;
        let hmaa_events_rows = count_query("SELECT COUNT(*) FROM hmaa_events")?;
        let hmaa_plan_rows = count_query("SELECT COUNT(*) FROM hmaa_plan")?;
        let hmaa_sessions_rows = count_query("SELECT COUNT(*) FROM hmaa_sessions")?;
        let personal_entries_rows = count_query("SELECT COUNT(*) FROM personal_entries")?;
        let personal_profile_rows = count_query("SELECT COUNT(*) FROM personal_profile")?;
        let professional_results_rows = count_query("SELECT COUNT(*) FROM professional_results")?;
        let research_sessions_rows = count_query("SELECT COUNT(*) FROM research_sessions")?;
        let runs_rows = count_query("SELECT COUNT(*) FROM runs")?;

        let table_counts = vec![
            ConsolidatedTableCount {
                table_name: "consent_events",
                row_count: consent_events_rows,
            },
            ConsolidatedTableCount {
                table_name: "digital_sources",
                row_count: digital_sources_rows,
            },
            ConsolidatedTableCount {
                table_name: "evidence_links",
                row_count: evidence_links_rows,
            },
            ConsolidatedTableCount {
                table_name: "hmaa_drafts",
                row_count: hmaa_drafts_rows,
            },
            ConsolidatedTableCount {
                table_name: "hmaa_events",
                row_count: hmaa_events_rows,
            },
            ConsolidatedTableCount {
                table_name: "hmaa_plan",
                row_count: hmaa_plan_rows,
            },
            ConsolidatedTableCount {
                table_name: "hmaa_sessions",
                row_count: hmaa_sessions_rows,
            },
            ConsolidatedTableCount {
                table_name: "personal_entries",
                row_count: personal_entries_rows,
            },
            ConsolidatedTableCount {
                table_name: "personal_profile",
                row_count: personal_profile_rows,
            },
            ConsolidatedTableCount {
                table_name: "professional_results",
                row_count: professional_results_rows,
            },
            ConsolidatedTableCount {
                table_name: "research_sessions",
                row_count: research_sessions_rows,
            },
            ConsolidatedTableCount {
                table_name: "runs",
                row_count: runs_rows,
            },
        ];
        let total_table_rows: usize = table_counts.iter().map(|t| t.row_count).sum();

        // Method-specific evidence link counts (using exact evidence_links.method values).
        let links_dpe = count_query("SELECT COUNT(*) FROM evidence_links WHERE method = 'dpe'")?;
        let links_caderno =
            count_query("SELECT COUNT(*) FROM evidence_links WHERE method = 'caderno'")?;
        let links_avaliacao_externa =
            count_query("SELECT COUNT(*) FROM evidence_links WHERE method = 'avaliacao_externa'")?;
        let links_sessao =
            count_query("SELECT COUNT(*) FROM evidence_links WHERE method = 'sessao'")?;

        // Revoked / inactive descriptive counts.
        let digital_sources_inactive = count_query(
            "SELECT COUNT(*) FROM digital_sources WHERE revoked_at IS NOT NULL OR missing_reason IS NOT NULL",
        )?;
        let hmaa_plan_inactive =
            count_query("SELECT COUNT(*) FROM hmaa_plan WHERE status != 'ativo'")?;
        let research_sessions_stopped =
            count_query("SELECT COUNT(*) FROM research_sessions WHERE stopped IS NOT NULL")?;
        let personal_profile_revoked =
            count_query("SELECT COUNT(*) FROM personal_profile WHERE revoked_at IS NOT NULL")?;

        // Temporal bounds across tables (metadata timestamps only; never narrative or alias).
        let evidence_links_bounds =
            min_max_query("SELECT MIN(linked_at), MAX(linked_at) FROM evidence_links")?;
        let runs_bounds = min_max_query("SELECT MIN(recorded_at), MAX(recorded_at) FROM runs")?;
        let hmaa_sessions_bounds =
            min_max_query("SELECT MIN(opened_at), MAX(opened_at) FROM hmaa_sessions")?;
        let personal_entries_bounds =
            min_max_query("SELECT MIN(recorded_at), MAX(recorded_at) FROM personal_entries")?;
        let professional_results_bounds =
            min_max_query("SELECT MIN(imported_at), MAX(imported_at) FROM professional_results")?;
        let hmaa_plan_bounds = min_max_query(
            "SELECT MIN(consent_accepted_at), MAX(consent_accepted_at) FROM hmaa_plan",
        )?;
        let hmaa_events_bounds =
            min_max_query("SELECT MIN(happened_at), MAX(happened_at) FROM hmaa_events")?;
        let hmaa_drafts_bounds =
            min_max_query("SELECT MIN(updated_at), MAX(updated_at) FROM hmaa_drafts")?;
        let research_sessions_bounds =
            min_max_query("SELECT MIN(created_at), MAX(created_at) FROM research_sessions")?;
        let digital_sources_bounds =
            min_max_query("SELECT MIN(recorded_at), MAX(recorded_at) FROM digital_sources")?;

        // Integrity & consent hygiene counts.
        let active_consent_events =
            count_query("SELECT COUNT(*) FROM consent_events WHERE action = 'aceito'")?;
        let revoked_consent_events =
            count_query("SELECT COUNT(*) FROM consent_events WHERE action = 'revogado'")?;
        let orphan_evidence_links_count = count_query(
            "SELECT COUNT(*) FROM evidence_links el
             WHERE NOT EXISTS (
                 SELECT 1 FROM hiie_sources hs
                 WHERE hs.method = el.method AND hs.id = el.source_id
             )",
        )?;

        let integrity_hygiene = ConsolidatedIntegrityHygiene {
            active_consent_events,
            revoked_consent_events,
            evidence_links_total: evidence_links_rows,
            orphan_evidence_links_count,
            personal_entries_narrative_exposed: false,
            personal_profile_alias_exposed: false,
        };

        // HICG source audit: descriptive governance trail and its canonical governance_sha256.
        let consent_governance = self.evidence_consent_governance_audit()?;
        // HISI source audit: cross-domain structural integrity, referential provenance and temporal coherence.
        let structural_integrity = self.evidence_structural_integrity_audit()?;

        let mut domains = vec![
            Self::build_consolidated_domain(
                "cobertura",
                "HIAV",
                "Cobertura descritiva de evidências",
                "cobertura",
                vec!["evidence_links"],
                evidence_links_rows,
                evidence_links_rows,
                0,
                evidence_links_bounds.clone(),
                vec![],
                None,
            )?,
            Self::build_consolidated_domain(
                "trajetoria",
                "HILT",
                "Auditoria longitudinal e trajetórias",
                "auditoria-longitudinal",
                vec![
                    "hmaa_sessions",
                    "personal_entries",
                    "professional_results",
                    "runs",
                ],
                runs_rows + hmaa_sessions_rows + personal_entries_rows + professional_results_rows,
                evidence_links_rows,
                0,
                combine_bounds(&[
                    runs_bounds.clone(),
                    hmaa_sessions_bounds.clone(),
                    personal_entries_bounds.clone(),
                    professional_results_bounds.clone(),
                ]),
                vec!["personal_entries.narrative", "runs.answers_json"],
                None,
            )?,
            Self::build_consolidated_domain(
                "proveniencia",
                "HIPA",
                "Proveniência e reprodutibilidade",
                "auditoria-proveniencia",
                vec!["evidence_links", "runs"],
                evidence_links_rows + runs_rows,
                evidence_links_rows,
                0,
                combine_bounds(&[evidence_links_bounds.clone(), runs_bounds.clone()]),
                vec!["runs.answers_json"],
                None,
            )?,
            Self::build_consolidated_domain(
                "prontidao",
                "HIMC",
                "Prontidão multimétodo",
                "prontidao-multimetodo",
                vec!["evidence_links", "runs"],
                runs_rows + evidence_links_rows,
                evidence_links_rows,
                0,
                combine_bounds(&[runs_bounds.clone(), evidence_links_bounds.clone()]),
                vec!["runs.answers_json"],
                None,
            )?,
            Self::build_consolidated_domain(
                "cobertura-operacional",
                "HICO",
                "Cobertura operacional de protocolos",
                "cobertura-operacional",
                vec!["evidence_links", "hmaa_plan"],
                evidence_links_rows + hmaa_plan_rows,
                evidence_links_rows,
                hmaa_plan_inactive,
                combine_bounds(&[evidence_links_bounds.clone(), hmaa_plan_bounds.clone()]),
                vec!["hmaa_plan.settings_json"],
                None,
            )?,
            Self::build_consolidated_domain(
                "calibracao",
                "HICA",
                "Calibração multimétodo",
                "calibracao-multimetodo",
                vec!["evidence_links", "runs"],
                runs_rows + evidence_links_rows,
                evidence_links_rows,
                0,
                combine_bounds(&[runs_bounds, evidence_links_bounds.clone()]),
                vec!["runs.answers_json"],
                None,
            )?,
            Self::build_consolidated_domain(
                "avaliacoes-externas",
                "HIEA",
                "Avaliações externas e curadoria",
                "avaliacoes-externas",
                vec!["evidence_links", "professional_results"],
                professional_results_rows,
                links_avaliacao_externa,
                0,
                professional_results_bounds,
                vec![],
                None,
            )?,
            Self::build_consolidated_domain(
                "planos-investigacao",
                "HISP",
                "Planos de investigação e sessões guiadas",
                "planos-investigacao",
                vec![
                    "hmaa_drafts",
                    "hmaa_events",
                    "hmaa_plan",
                    "hmaa_sessions",
                    "research_sessions",
                ],
                hmaa_plan_rows
                    + hmaa_events_rows
                    + hmaa_sessions_rows
                    + hmaa_drafts_rows
                    + research_sessions_rows,
                links_sessao,
                hmaa_plan_inactive + research_sessions_stopped,
                combine_bounds(&[
                    hmaa_plan_bounds,
                    hmaa_events_bounds,
                    hmaa_sessions_bounds,
                    hmaa_drafts_bounds,
                    research_sessions_bounds,
                ]),
                vec!["hmaa_drafts.answers_json", "hmaa_plan.settings_json"],
                None,
            )?,
            Self::build_consolidated_domain(
                "fontes-digitais",
                "HIDS",
                "Fontes digitais e extração",
                "fontes-digitais",
                vec!["digital_sources", "evidence_links"],
                digital_sources_rows,
                links_dpe,
                digital_sources_inactive,
                digital_sources_bounds,
                vec![],
                None,
            )?,
            Self::build_consolidated_domain(
                "registros-pessoais",
                "HIPN",
                "Registros pessoais e versões de atividade",
                "registros-pessoais",
                vec!["evidence_links", "personal_entries", "personal_profile"],
                personal_entries_rows,
                links_caderno,
                personal_profile_revoked,
                personal_entries_bounds,
                vec!["personal_entries.narrative", "personal_profile.alias"],
                None,
            )?,
            Self::build_consolidated_domain(
                "governanca-consentimento",
                "HICG",
                "Governança de consentimento, versões de termos e trilha de revogações",
                "governanca-consentimento",
                vec!["consent_events", "personal_profile"],
                consent_governance.total_events,
                0,
                consent_governance.revoked_events,
                (
                    consent_governance.earliest_event_at.clone(),
                    consent_governance.latest_event_at.clone(),
                ),
                vec!["personal_profile.alias"],
                Some(consent_governance.governance_sha256.clone()),
            )?,
            Self::build_consolidated_domain(
                "integridade-estrutural",
                "HISI",
                "Integridade estrutural, proveniência referencial e coerência temporal",
                "integridade-estrutural",
                structural_integrity.tables_covered.clone(),
                structural_integrity.total_checks,
                evidence_links_rows,
                0,
                (None, None),
                vec!["personal_entries.narrative", "personal_profile.alias"],
                Some(structural_integrity.structural_integrity_sha256.clone()),
            )?,
        ];
        domains.sort_by(|a, b| a.domain_key.cmp(b.domain_key));

        Ok(CoreConsolidatedDossierData {
            generated_at,
            total_table_rows,
            table_counts,
            integrity_hygiene,
            core_domains: domains,
            evidence_links_bounds,
        })
    }

    /// Builds the 13-domain consolidated dossier (12 core domains HIAV..HISI + HIAC) without the HIAT
    /// attestation domain, so the HIAT domain projection can be derived from non-HIAT sources only.
    fn build_thirteen_domain_consolidated_dossier(
        &self,
    ) -> Result<ConsolidatedDossier, StoreError> {
        let profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;

        let core = self.build_core_consolidated_domains()?;
        let atlas_coverage = self.evidence_atlas_domain_coverage_from_core(
            profile.consent_version,
            profile.accepted_at,
            core.generated_at.clone(),
            &core.core_domains,
        )?;

        let mut domains = core.core_domains;
        domains.push(Self::build_consolidated_domain(
            "cobertura-atlas-dominios",
            "HIAC",
            "Mapa descritivo de cobertura ontológica Atlas ↔ 12 domínios",
            "cobertura-atlas-dominios",
            vec!["evidence_links"],
            atlas_coverage.summary.total_atlas_nodes,
            atlas_coverage.summary.total_evidence_links,
            0,
            core.evidence_links_bounds,
            vec!["personal_entries.narrative", "personal_profile.alias"],
            Some(atlas_coverage.atlas_coverage_sha256.clone()),
        )?);
        domains.sort_by(|a, b| a.domain_key.cmp(b.domain_key));

        let total_domains = domains.len();
        let populated_domains = domains.iter().filter(|d| d.has_records).count();
        let empty_domains = total_domains.saturating_sub(populated_domains);

        let domain_digests: Vec<ConsolidatedDomainDigestRef<'_>> = domains
            .iter()
            .map(|d| ConsolidatedDomainDigestRef {
                domain_key: d.domain_key,
                domain_sha256: &d.domain_sha256,
            })
            .collect();

        // Master canonical digest strictly excludes generated_at so repeated reads on unchanged DB state match.
        let table_count_refs: Vec<ConsolidatedTableCountRef<'_>> = core
            .table_counts
            .iter()
            .map(|t| ConsolidatedTableCountRef {
                table_name: t.table_name,
                row_count: t.row_count,
            })
            .collect();
        let master_payload = ConsolidatedMasterHashPayload {
            schema: "hirs-ultra.evidence.consolidated-dossier/v1",
            domains: &domain_digests,
            table_counts: &table_count_refs,
            integrity_hygiene: &core.integrity_hygiene,
        };
        let master_bytes = serde_json::to_vec(&master_payload).map_err(|_| StoreError::Database)?;
        let master_sha256 = sha256_hex(&master_bytes);

        Ok(ConsolidatedDossier {
            version: "1.0.0",
            schema: "hirs-ultra.evidence.consolidated-dossier/v1",
            ontology_release: &ONTOLOGY["release"],
            generated_at: core.generated_at,
            total_domains,
            populated_domains,
            empty_domains,
            total_table_rows: core.total_table_rows,
            table_counts: core.table_counts,
            integrity_hygiene: core.integrity_hygiene,
            domains,
            master_sha256,
            abstention: "Consolidação estritamente descritiva de manifestos de domínio, contagens estruturais das 12 tabelas SQLCipher e resumos SHA-256 para fins exclusivos de auditoria e reprodutibilidade. Este dossiê mantém abstenção explícita de inferência conjunta entre métodos e nunca representa escore composto, índice global, nota de completude ou prontidão, estimativa de confiabilidade, ranking ou diagnóstico.",
        })
    }

    /// HICP 14th domain: consolidated descriptive dossier including the HIAT compliance attestation domain.
    ///
    /// Non-circular derivation: the HIAT attestation (`hirs-ultra.analysis.compliance-attestation/v1`)
    /// records `source_digests.master_sha256` of this dossier, so the HIAT domain must never embed
    /// `attestation_sha256` nor any digest that depends on the 14-domain `master_sha256`.
    /// Instead, the domain is derived from the 13-domain dossier (12 core domains + HIAC) and carries
    /// only the descriptive invariant statuses and observed counts of the 7 HIAT invariants, projected
    /// onto the 14-domain view, sealed by `source_audit_sha256` = SHA-256 of that projection.
    pub fn evidence_consolidated_dossier(&self) -> Result<ConsolidatedDossier, StoreError> {
        let thirteen = self.build_thirteen_domain_consolidated_dossier()?;
        let hiat_domain = self.build_hiat_consolidated_domain(&thirteen)?;
        Self::append_hiat_domain_to_dossier(thirteen, hiat_domain)
    }

    fn build_hiat_consolidated_domain(
        &self,
        thirteen: &ConsolidatedDossier,
    ) -> Result<ConsolidatedDomainManifest, StoreError> {
        let manifest = Self::build_archival_dossier_manifest_from_dossier(thirteen.clone())?;
        let governance = self.evidence_consent_governance_audit()?;
        let structural = self.evidence_structural_integrity_audit()?;
        let atlas_coverage = self.evidence_atlas_domain_coverage()?;
        let source_attestation = Self::build_compliance_attestation_from_sources(
            thirteen,
            &manifest,
            &governance,
            &structural,
            &atlas_coverage,
            thirteen.generated_at.clone(),
        )?;

        let record_count = source_attestation.summary.total_invariants;
        let hiat_has_records = record_count > 0;
        // Project the completeness counts onto the 14-domain dossier that will contain this domain.
        let projected_total = thirteen.domains.len() + 1;
        let projected_populated = thirteen.populated_domains + usize::from(hiat_has_records);
        let projected_empty = projected_total.saturating_sub(projected_populated);
        let projection = Self::compliance_domain_projection(
            &source_attestation,
            Some((projected_total, projected_populated, projected_empty)),
        );
        let projection_value =
            serde_json::to_value(&projection).map_err(|_| StoreError::Database)?;
        let projection_bytes =
            serde_json::to_vec(&projection_value).map_err(|_| StoreError::Database)?;
        let projection_sha256 = sha256_hex(&projection_bytes);

        let tables = thirteen
            .table_counts
            .iter()
            .map(|t| t.table_name)
            .collect::<Vec<&'static str>>();
        Self::build_consolidated_domain(
            "conformidade-cientifica",
            "HIAT",
            "Atestado descritivo de conformidade científica",
            "conformidade-cientifica",
            tables,
            record_count,
            source_attestation.summary.met_count,
            source_attestation.summary.pending_count,
            (None, None),
            vec!["personal_entries.narrative", "personal_profile.alias"],
            Some(projection_sha256),
        )
    }

    /// Canonical, non-circular projection of the HIAT invariants: only `invariant_id`, `status`,
    /// `required` and `observed_counts` (plus the descriptive summary). It excludes `generated_at`,
    /// `source_digests` (which contain the dossier `master_sha256`) and `attestation_sha256`.
    /// `completeness_override` rewrites the `multidomain_cryptographic_completeness` domain counts
    /// (`domains_total`, `domains_populated`, `domains_empty`) to the projected 14-domain view.
    fn compliance_domain_projection(
        attestation: &ComplianceAttestation,
        completeness_override: Option<(usize, usize, usize)>,
    ) -> Value {
        let mut invariants = Vec::with_capacity(attestation.invariants.len());
        for item in &attestation.invariants {
            let mut counts = item.observed_counts.clone();
            if item.invariant_id == "multidomain_cryptographic_completeness"
                && let Some((total, populated, empty)) = completeness_override
            {
                counts.insert("domains_total".to_string(), total);
                counts.insert("domains_populated".to_string(), populated);
                counts.insert("domains_empty".to_string(), empty);
            }
            invariants.push(serde_json::json!({
                "invariant_id": item.invariant_id,
                "status": item.status,
                "required": item.required,
                "observed_counts": counts,
            }));
        }
        serde_json::json!({
            "schema": "hirs-ultra.evidence.compliance-attestation-domain-projection/v1",
            "summary": {
                "total_invariants": attestation.summary.total_invariants,
                "met_count": attestation.summary.met_count,
                "pending_count": attestation.summary.pending_count,
                "descriptive_observation_count": attestation.summary.descriptive_observation_count,
                "all_required_invariants_met": attestation.summary.all_required_invariants_met,
            },
            "invariants": invariants,
        })
    }

    fn append_hiat_domain_to_dossier(
        mut dossier: ConsolidatedDossier,
        hiat_domain: ConsolidatedDomainManifest,
    ) -> Result<ConsolidatedDossier, StoreError> {
        dossier.domains.push(hiat_domain);
        dossier
            .domains
            .sort_by(|a, b| a.domain_key.cmp(b.domain_key));
        dossier.total_domains = dossier.domains.len();
        dossier.populated_domains = dossier.domains.iter().filter(|d| d.has_records).count();
        dossier.empty_domains = dossier
            .total_domains
            .saturating_sub(dossier.populated_domains);
        let domain_digests: Vec<ConsolidatedDomainDigestRef<'_>> = dossier
            .domains
            .iter()
            .map(|d| ConsolidatedDomainDigestRef {
                domain_key: d.domain_key,
                domain_sha256: &d.domain_sha256,
            })
            .collect();
        let table_count_refs: Vec<ConsolidatedTableCountRef<'_>> = dossier
            .table_counts
            .iter()
            .map(|t| ConsolidatedTableCountRef {
                table_name: t.table_name,
                row_count: t.row_count,
            })
            .collect();
        let master_payload = ConsolidatedMasterHashPayload {
            schema: "hirs-ultra.evidence.consolidated-dossier/v1",
            domains: &domain_digests,
            table_counts: &table_count_refs,
            integrity_hygiene: &dossier.integrity_hygiene,
        };
        let master_bytes = serde_json::to_vec(&master_payload).map_err(|_| StoreError::Database)?;
        dossier.master_sha256 = sha256_hex(&master_bytes);
        Ok(dossier)
    }

    pub fn evidence_archival_dossier_manifest(
        &self,
    ) -> Result<ArchivalDossierManifest, StoreError> {
        let dossier = self.evidence_consolidated_dossier()?;
        Self::build_archival_dossier_manifest_from_dossier(dossier)
    }

    fn build_archival_dossier_manifest_from_dossier(
        dossier: ConsolidatedDossier,
    ) -> Result<ArchivalDossierManifest, StoreError> {
        let hicg_sha = dossier
            .domains
            .iter()
            .find(|d| d.domain_key == "governanca-consentimento")
            .and_then(|d| d.source_audit_sha256.clone())
            .ok_or(StoreError::Database)?;
        let hisi_sha = dossier
            .domains
            .iter()
            .find(|d| d.domain_key == "integridade-estrutural")
            .and_then(|d| d.source_audit_sha256.clone())
            .ok_or(StoreError::Database)?;
        let hiac_sha = dossier
            .domains
            .iter()
            .find(|d| d.domain_key == "cobertura-atlas-dominios")
            .and_then(|d| d.source_audit_sha256.clone())
            .ok_or(StoreError::Database)?;

        let component_digests = vec![
            ArchivalComponentDigest {
                component_key: "consolidated_dossier_master",
                phase_code: "HICP",
                sha256: dossier.master_sha256.clone(),
            },
            ArchivalComponentDigest {
                component_key: "hicg_governance",
                phase_code: "HICG",
                sha256: hicg_sha,
            },
            ArchivalComponentDigest {
                component_key: "hisi_structural_integrity",
                phase_code: "HISI",
                sha256: hisi_sha,
            },
            ArchivalComponentDigest {
                component_key: "hiac_atlas_coverage",
                phase_code: "HIAC",
                sha256: hiac_sha,
            },
        ];

        let privacy_guarantees = ArchivalPrivacyGuarantees {
            personal_entries_narrative_read: false,
            personal_profile_alias_read: false,
            redacted_fields: vec!["personal_entries.narrative", "personal_profile.alias"],
        };

        let total_tables = dossier.table_counts.len();
        let table_count_refs: Vec<ConsolidatedTableCountRef<'_>> = dossier
            .table_counts
            .iter()
            .map(|t| ConsolidatedTableCountRef {
                table_name: t.table_name,
                row_count: t.row_count,
            })
            .collect();
        let domain_digests: Vec<ConsolidatedDomainDigestRef<'_>> = dossier
            .domains
            .iter()
            .map(|d| ConsolidatedDomainDigestRef {
                domain_key: d.domain_key,
                domain_sha256: &d.domain_sha256,
            })
            .collect();

        // Canonical manifest digest strictly excludes generated_at so repeated reads on unchanged DB state match.
        let hash_payload = ArchivalManifestHashPayload {
            schema: "hirs-ultra.evidence.archival-dossier-manifest/v1",
            version: "1.0.0",
            total_domains: dossier.total_domains,
            populated_domains: dossier.populated_domains,
            empty_domains: dossier.empty_domains,
            total_tables,
            master_sha256: &dossier.master_sha256,
            component_digests: &component_digests,
            table_counts: &table_count_refs,
            domains: &domain_digests,
            privacy_guarantees: &privacy_guarantees,
        };
        let manifest_bytes = serde_json::to_vec(&hash_payload).map_err(|_| StoreError::Database)?;
        let manifest_sha256 = sha256_hex(&manifest_bytes);

        Ok(ArchivalDossierManifest {
            version: "1.0.0",
            schema: "hirs-ultra.evidence.archival-dossier-manifest/v1",
            ontology_release: dossier.ontology_release,
            generated_at: dossier.generated_at,
            total_domains: dossier.total_domains,
            populated_domains: dossier.populated_domains,
            empty_domains: dossier.empty_domains,
            total_tables,
            master_sha256: dossier.master_sha256,
            component_digests,
            table_counts: dossier.table_counts,
            integrity_hygiene: dossier.integrity_hygiene,
            domains: dossier.domains,
            privacy_guarantees,
            manifest_sha256,
            abstention: "Manifesto arquivável estritamente descritivo que certifica exclusivamente a integridade estrutural e criptográfica (SHA-256) do snapshot local dos 14 domínios e das 12 tabelas SQLCipher no momento da exportação. Mantém abstenção explícita de inferência conjunta e nunca implica escore psicométrico, validade, confiabilidade, ranking ou interpretação clínica.",
        })
    }

    pub fn evidence_reproducibility_bundle(&self) -> Result<ReproducibilityBundle, StoreError> {
        let consolidated_dossier = self.evidence_consolidated_dossier()?;
        let manifest =
            Self::build_archival_dossier_manifest_from_dossier(consolidated_dossier.clone())?;
        let generated_at = consolidated_dossier.generated_at.clone();

        // HIAR: atestado HIAT embutido, derivado do mesmo dossiê/manifesto e das auditorias HICG/HISI/HIAC vivas.
        let governance = self.evidence_consent_governance_audit()?;
        let structural = self.evidence_structural_integrity_audit()?;
        let atlas_coverage = self.evidence_atlas_domain_coverage()?;
        let compliance_attestation = Self::build_compliance_attestation_from_sources(
            &consolidated_dossier,
            &manifest,
            &governance,
            &structural,
            &atlas_coverage,
            generated_at.clone(),
        )?;

        let schema = "hirs-ultra.analysis.reproducibility-bundle/v1";
        let scope_notice = "Pacote portátil de reprodutibilidade científica estritamente descritivo e local (zero PII). Reúne o manifesto arquivável (HIAE), o dossiê consolidado dos 14 domínios (HICP), o catálogo de esquemas analíticos e checksums SHA-256 canônicos para verificação independente offline.";
        let abstention_statement = "Abstenção explícita de inferência conjunta ou clínica: este pacote contém exclusivamente contagens descritivas, metadados de proveniência e somas de verificação estruturais (SHA-256). Nunca produz ou implica escore psicométrico, índice composto, estimativa de precisão ou confiabilidade, conversão normativa, tendência longitudinal, progressão/melhora/piora clínica, ranking ou diagnóstico.";

        let schema_registry = vec![
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.analysis.reproducibility-bundle/v1",
                category: "bundle",
                canonical_hash_field: Some("integrity.bundle_sha256"),
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Pacote portátil de reprodutibilidade científica (HIAB) unificando manifesto arquivável, dossiê consolidado dos 14 domínios, catálogo de esquemas e verificação cruzada SHA-256.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.analysis.archival-dossier-manifest/v1",
                category: "manifest",
                canonical_hash_field: Some("manifest_sha256"),
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Manifesto arquivável descritivo (HIAE) com digests de componentes (HICP, HICG, HISI, HIAC), contagens das 12 tabelas SQLCipher e garantias explícitas de privacidade.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.analysis.consolidated-dossier/v1",
                category: "dossier",
                canonical_hash_field: Some("master_sha256"),
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Dossiê consolidado dos 14 domínios analíticos (HICP) com hashes individuais por domínio, contagens de tabelas e higiene referencial.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.analysis.snapshot-diff-report/v1",
                category: "comparator",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Relatório descritivo de comparação entre dois snapshots locais (HIDE) verificados por SHA-256, reportando apenas deltas estruturais e de contagens.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.analysis.snapshot-series-audit/v1",
                category: "series",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Auditoria descritiva de série multi-snapshot local (HIAS) ordenada cronologicamente, reportando transições de hashes e deltas de linhas sem inferência de tendência.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.coverage/v1",
                category: "domain",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HIAV — cobertura descritiva de vínculos de evidência por elemento do Atlas, método e direção declarada.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.timeline/v1",
                category: "domain",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HILT — auditoria longitudinal descritiva de registros datados e trajetórias estruturais sem inferência clínica.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.provenance-audit/v1",
                category: "domain",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HIPA — auditoria de proveniência, versões de atividade/protocolo e rastreabilidade de execuções.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.readiness-audit/v1",
                category: "domain",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HIMC — inventário descritivo de prontidão multimétodo por combinação de fontes observacionais.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.operational-coverage/v1",
                category: "domain",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HICO — cobertura operacional descritiva de protocolos catalogados e lacunas sem observação.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.multimethod-calibration/v1",
                category: "domain",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HICA — auditoria descritiva de pares multimétodo e completude temporal, sem coeficientes de concordância ou calibração.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.external-assessments-audit/v1",
                category: "domain",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HIEA — inventário descritivo de avaliações externas e curadoria sem conversão normativa ou diagnóstica.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.investigation-plans-audit/v1",
                category: "domain",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HISP — auditoria descritiva de planos de investigação, sessões guiadas e reaproveitamento contextual.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.digital-sources-audit/v1",
                category: "domain",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HIDS — inventário descritivo de fontes digitais, canais e metadados de extração.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.personal-entries-audit/v1",
                category: "domain",
                canonical_hash_field: None,
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HIPN — auditoria descritiva de registros pessoais e versões de atividade com exclusão estrita de personal_entries.narrative e personal_profile.alias.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.consent-governance-audit/v1",
                category: "domain",
                canonical_hash_field: Some("governance_sha256"),
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HICG — auditoria descritiva da governança de consentimento, versões de termos e trilha de revogações.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.structural-integrity-audit/v1",
                category: "domain",
                canonical_hash_field: Some("structural_integrity_sha256"),
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HISI — verificação estrutural, proveniência referencial e coerência temporal entre as 12 tabelas SQLCipher.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.evidence.atlas-domain-coverage/v1",
                category: "domain",
                canonical_hash_field: Some("atlas_coverage_sha256"),
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Domínio HIAC — mapa descritivo de cobertura ontológica entre nós do Human Identity Atlas e os 12 domínios centrais.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.analysis.compliance-attestation/v1",
                category: "attestation",
                canonical_hash_field: Some("integrity.attestation_sha256"),
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Atestado descritivo de conformidade científica (HIAT) embutido no pacote HIAB, com 7 invariantes factuais e 5 digests de origem (HICP, HIAE, HICG, HISI, HIAC) verificáveis de forma cruzada.",
            },
            ReproducibilitySchemaEntry {
                schema_id: "hirs-ultra.analysis.custody-ledger/v1",
                category: "custody",
                canonical_hash_field: Some("ledger_sha256"),
                pii_policy: "zero_pii_descriptive_only",
                description_pt: "Livro-razão criptográfico encadeado por SHA-256 (HIAG/HIAL) para auditoria em lote, snapshot vivo e continuidade incremental offline de artefatos HIRS Ultra.",
            },
        ];

        let manifest_matches_dossier_sha256 = manifest.master_sha256
            == consolidated_dossier.master_sha256
            && manifest.domains.len() == consolidated_dossier.domains.len()
            && manifest
                .domains
                .iter()
                .zip(consolidated_dossier.domains.iter())
                .all(|(m, d)| m.domain_key == d.domain_key && m.domain_sha256 == d.domain_sha256);

        let integrity_cross_check = ReproducibilityIntegrityCrossCheck {
            manifest_matches_dossier_sha256,
            domain_count: consolidated_dossier.domains.len(),
            table_count: consolidated_dossier.table_counts.len(),
            schema_registry_count: schema_registry.len(),
            private_fields_excluded: vec!["personal_entries.narrative", "personal_profile.alias"],
        };

        let hash_payload = ReproducibilityBundleHashPayload {
            schema,
            generated_at: &generated_at,
            scope_notice,
            abstention_statement,
            manifest: &manifest,
            consolidated_dossier: &consolidated_dossier,
            schema_registry: &schema_registry,
            integrity_cross_check: &integrity_cross_check,
            compliance_attestation: &compliance_attestation,
        };
        let canonical_value =
            serde_json::to_value(&hash_payload).map_err(|_| StoreError::Database)?;
        let canonical_bytes =
            serde_json::to_vec(&canonical_value).map_err(|_| StoreError::Database)?;
        let bundle_sha256 = sha256_hex(&canonical_bytes);

        let integrity = ReproducibilityBundleIntegrity {
            hash_algorithm: "sha256",
            canonicalization: "rfc8785_sorted_keys_utf8",
            bundle_sha256,
            manifest_sha256: manifest.manifest_sha256.clone(),
            dossier_sha256: consolidated_dossier.master_sha256.clone(),
        };

        Ok(ReproducibilityBundle {
            schema,
            generated_at,
            scope_notice,
            abstention_statement,
            manifest,
            consolidated_dossier,
            schema_registry,
            integrity_cross_check,
            compliance_attestation,
            integrity,
        })
    }

    /// HIAL: gera atomicamente um livro-razão criptográfico vivo (gênesis de 4 artefatos canônicos)
    /// a partir de um único snapshot consistente do banco SQLCipher (HICP → HIAE → HIAB → HIAT).
    pub fn evidence_custody_ledger(&self) -> Result<CustodyLedger, StoreError> {
        const CUSTODY_LEDGER_SCHEMA: &str = "hirs-ultra.analysis.custody-ledger/v1";
        const CUSTODY_GENESIS_SHA256: &str =
            "0000000000000000000000000000000000000000000000000000000000000000";
        const CUSTODY_ABSTENTION_TEXT: &str = "Livro-razão criptográfico estritamente descritivo de cadeia de custódia para auditoria e reprodutibilidade offline de artefatos HIRS Ultra. Registra exclusivamente hashes SHA-256 encadeados, esquemas declarados e status de verificação estrutural, mantendo abstenção explícita de inferência conjunta ou clínica e nunca representando escore composto, tendência, progressão clínica, confiabilidade, ranking ou diagnóstico.";

        let bundle = self.evidence_reproducibility_bundle()?;
        let generated_at = bundle.generated_at.clone();

        let specs: [(&'static str, &'static str, &'static str, String); 4] = [
            (
                "hirs-dossie-consolidado.json",
                "consolidated_dossier",
                bundle.consolidated_dossier.schema,
                bundle.consolidated_dossier.master_sha256.clone(),
            ),
            (
                "hirs-manifesto-arquivavel.json",
                "archival_manifest",
                bundle.manifest.schema,
                bundle.manifest.manifest_sha256.clone(),
            ),
            (
                "hirs-pacote-reprodutibilidade.json",
                "reproducibility_bundle",
                bundle.schema,
                bundle.integrity.bundle_sha256.clone(),
            ),
            (
                "hirs-atestado-conformidade.json",
                "compliance_attestation",
                bundle.compliance_attestation.schema,
                bundle
                    .compliance_attestation
                    .integrity
                    .attestation_sha256
                    .clone(),
            ),
        ];

        let mut entries = Vec::with_capacity(specs.len());
        let mut prev_hash = CUSTODY_GENESIS_SHA256.to_string();

        for (idx, (artifact_label, artifact_kind, detected_schema, canonical_sha256)) in
            specs.into_iter().enumerate()
        {
            let sequence_index = idx + 1;
            let entry_generated_at = Some(generated_at.clone());
            let valid = true;

            let hash_payload = CustodyEntryHashPayload {
                sequence_index,
                artifact_label,
                artifact_kind,
                detected_schema,
                generated_at: entry_generated_at.as_deref(),
                canonical_sha256: &canonical_sha256,
                valid,
                prev_entry_sha256: &prev_hash,
            };
            let canonical_val =
                serde_json::to_value(&hash_payload).map_err(|_| StoreError::Database)?;
            let canonical_bytes =
                serde_json::to_vec(&canonical_val).map_err(|_| StoreError::Database)?;
            let entry_sha256 = sha256_hex(&canonical_bytes);

            entries.push(CustodyLedgerEntry {
                sequence_index,
                artifact_label,
                artifact_kind,
                detected_schema,
                generated_at: entry_generated_at,
                canonical_sha256,
                raw_file_sha256: None,
                valid,
                errors: Vec::new(),
                prev_entry_sha256: prev_hash,
                entry_sha256: entry_sha256.clone(),
            });
            prev_hash = entry_sha256;
        }

        let total_artifacts = entries.len();
        let valid_artifacts = entries.iter().filter(|e| e.valid).count();
        let invalid_artifacts = total_artifacts - valid_artifacts;
        let summary = CustodyLedgerSummary {
            total_artifacts,
            valid_artifacts,
            invalid_artifacts,
            all_artifacts_valid: invalid_artifacts == 0 && total_artifacts > 0,
        };

        let canonical_entries: Vec<CustodyLedgerCanonicalEntry<'_>> = entries
            .iter()
            .map(|e| CustodyLedgerCanonicalEntry {
                sequence_index: e.sequence_index,
                artifact_label: e.artifact_label,
                artifact_kind: e.artifact_kind,
                detected_schema: e.detected_schema,
                generated_at: e.generated_at.as_deref(),
                canonical_sha256: &e.canonical_sha256,
                valid: e.valid,
                prev_entry_sha256: &e.prev_entry_sha256,
                entry_sha256: &e.entry_sha256,
            })
            .collect();

        let ledger_payload = CustodyLedgerHashPayload {
            schema: CUSTODY_LEDGER_SCHEMA,
            version: 1,
            abstention_statement: CUSTODY_ABSTENTION_TEXT,
            summary: &summary,
            entries: &canonical_entries,
        };
        let ledger_val = serde_json::to_value(&ledger_payload).map_err(|_| StoreError::Database)?;
        let ledger_bytes = serde_json::to_vec(&ledger_val).map_err(|_| StoreError::Database)?;
        let ledger_sha256 = sha256_hex(&ledger_bytes);

        Ok(CustodyLedger {
            schema: CUSTODY_LEDGER_SCHEMA,
            version: 1,
            hash_algorithm: "sha256",
            canonicalization: "rfc8785_sorted_keys_utf8",
            genesis_sha256: CUSTODY_GENESIS_SHA256,
            abstention_statement: CUSTODY_ABSTENTION_TEXT,
            summary,
            entries,
            ledger_sha256,
        })
    }

    pub fn evidence_compliance_attestation(&self) -> Result<ComplianceAttestation, StoreError> {
        let consolidated_dossier = self.evidence_consolidated_dossier()?;
        let manifest =
            Self::build_archival_dossier_manifest_from_dossier(consolidated_dossier.clone())?;
        let governance = self.evidence_consent_governance_audit()?;
        let structural = self.evidence_structural_integrity_audit()?;
        let atlas_coverage = self.evidence_atlas_domain_coverage()?;
        let generated_at = consolidated_dossier.generated_at.clone();
        Self::build_compliance_attestation_from_sources(
            &consolidated_dossier,
            &manifest,
            &governance,
            &structural,
            &atlas_coverage,
            generated_at,
        )
    }

    /// HIAR: constrói o atestado HIAT a partir de artefatos já materializados, permitindo que o
    /// pacote HIAB embuta um atestado derivado exatamente do mesmo estado vivo (mesmos 5 digests de origem).
    fn build_compliance_attestation_from_sources(
        consolidated_dossier: &ConsolidatedDossier,
        manifest: &ArchivalDossierManifest,
        governance: &ConsentGovernanceAudit,
        structural: &StructuralIntegrityAudit,
        atlas_coverage: &AtlasDomainCoverage,
        generated_at: String,
    ) -> Result<ComplianceAttestation, StoreError> {
        let schema = "hirs-ultra.analysis.compliance-attestation/v1";
        let version = "1.0.0";
        let scope_notice = "Atestado descritivo e estrutural de conformidade científica (HIAT) gerado localmente a partir do banco SQLCipher sem exposição de PII. Verifica exclusivamente invariantes factuais de consentimento, privacidade, integridade referencial, completude criptográfica e reprodutibilidade offline — nunca atribui nota, percentual de conformidade ou aprovação clínica.";
        let abstention_statement = "Abstenção explícita de inferência conjunta ou clínica: este atestado registra somente contagens inteiras, checksums SHA-256 canônicos e estados factuais de verificação estrutural. Nunca produz ou implica escore psicométrico, percentual ou nota de conformidade, estimativa de confiabilidade, conversão normativa, tendência longitudinal, melhora ou piora clínica, ranking ou diagnóstico.";

        let source_digests = ComplianceAttestationSourceDigests {
            master_sha256: consolidated_dossier.master_sha256.clone(),
            manifest_sha256: manifest.manifest_sha256.clone(),
            governance_sha256: governance.governance_sha256.clone(),
            structural_integrity_sha256: structural.structural_integrity_sha256.clone(),
            atlas_coverage_sha256: atlas_coverage.atlas_coverage_sha256.clone(),
        };

        // 1) consent_governance_active
        let consent_ok = governance.active_scopes_count > 0
            && consolidated_dossier.integrity_hygiene.active_consent_events > 0;
        let mut consent_counts = BTreeMap::new();
        consent_counts.insert(
            "active_consent_events".to_string(),
            consolidated_dossier.integrity_hygiene.active_consent_events,
        );
        consent_counts.insert(
            "active_scopes_count".to_string(),
            governance.active_scopes_count,
        );
        consent_counts.insert(
            "distinct_versions".to_string(),
            governance.distinct_versions,
        );
        consent_counts.insert(
            "revoked_consent_events".to_string(),
            consolidated_dossier
                .integrity_hygiene
                .revoked_consent_events,
        );
        consent_counts.insert("total_events".to_string(), governance.total_events);

        // 2) zero_pii_exposure_contract
        let narrative_exposed = consolidated_dossier
            .integrity_hygiene
            .personal_entries_narrative_exposed
            || manifest.privacy_guarantees.personal_entries_narrative_read
            || structural.personal_entries_narrative_read
            || atlas_coverage
                .privacy_hygiene
                .personal_entries_narrative_read;
        let alias_exposed = consolidated_dossier
            .integrity_hygiene
            .personal_profile_alias_exposed
            || manifest.privacy_guarantees.personal_profile_alias_read
            || structural.personal_profile_alias_read
            || atlas_coverage.privacy_hygiene.personal_profile_alias_read;
        let zero_pii_ok = !narrative_exposed && !alias_exposed;
        let mut pii_counts = BTreeMap::new();
        pii_counts.insert(
            "alias_exposed_count".to_string(),
            usize::from(alias_exposed),
        );
        pii_counts.insert("excluded_private_fields_count".to_string(), 2);
        pii_counts.insert(
            "narrative_exposed_count".to_string(),
            usize::from(narrative_exposed),
        );

        // 3) structural_referential_integrity
        let orphan_links = consolidated_dossier
            .integrity_hygiene
            .orphan_evidence_links_count;
        let structural_ok = orphan_links == 0
            && structural.tables_covered_count == 12
            && structural.total_findings_count == 0;
        let mut structural_counts = BTreeMap::new();
        structural_counts.insert(
            "evidence_links_total".to_string(),
            consolidated_dossier.integrity_hygiene.evidence_links_total,
        );
        structural_counts.insert("orphan_evidence_links_count".to_string(), orphan_links);
        structural_counts.insert("structural_checks_ok".to_string(), structural.checks_ok);
        structural_counts.insert(
            "structural_checks_total".to_string(),
            structural.total_checks,
        );
        structural_counts.insert(
            "structural_findings_count".to_string(),
            structural.total_findings_count,
        );
        structural_counts.insert(
            "tables_audited_count".to_string(),
            structural.tables_covered_count,
        );

        // 4) ontology_atlas_coverage (empirical observation, required = false)
        let atlas_covered = atlas_coverage.summary.nodes_with_links;
        let atlas_uncovered = atlas_coverage.summary.nodes_without_links;
        let atlas_total = atlas_coverage.summary.total_atlas_nodes;
        let atlas_status = if atlas_covered > 0 {
            "atendido"
        } else {
            "observacao_descritiva"
        };
        let mut atlas_counts = BTreeMap::new();
        atlas_counts.insert("atlas_covered_nodes".to_string(), atlas_covered);
        atlas_counts.insert(
            "atlas_covered_perspectives".to_string(),
            atlas_coverage.summary.perspectives_with_links,
        );
        atlas_counts.insert("atlas_total_nodes".to_string(), atlas_total);
        atlas_counts.insert(
            "atlas_total_perspectives".to_string(),
            atlas_coverage.summary.total_atlas_perspectives,
        );
        atlas_counts.insert("atlas_uncovered_nodes".to_string(), atlas_uncovered);
        atlas_counts.insert(
            "total_evidence_links".to_string(),
            atlas_coverage.summary.total_evidence_links,
        );

        // 5) multidomain_cryptographic_completeness
        let manifest_matches_dossier = manifest.master_sha256 == consolidated_dossier.master_sha256
            && manifest.domains.len() == consolidated_dossier.domains.len()
            && manifest
                .domains
                .iter()
                .zip(consolidated_dossier.domains.iter())
                .all(|(m, d)| m.domain_key == d.domain_key && m.domain_sha256 == d.domain_sha256);
        // 13 domínios (artefatos legados) ou 14 domínios (com o domínio HIAT integrado).
        let completeness_ok = matches!(consolidated_dossier.domains.len(), 13 | 14)
            && manifest.component_digests.len() == 4
            && manifest_matches_dossier;
        let mut completeness_counts = BTreeMap::new();
        completeness_counts.insert(
            "component_digests_count".to_string(),
            manifest.component_digests.len(),
        );
        completeness_counts.insert(
            "domains_empty".to_string(),
            consolidated_dossier.empty_domains,
        );
        completeness_counts.insert(
            "domains_populated".to_string(),
            consolidated_dossier.populated_domains,
        );
        completeness_counts.insert(
            "domains_total".to_string(),
            consolidated_dossier.domains.len(),
        );
        completeness_counts.insert(
            "manifest_dossier_hash_match".to_string(),
            usize::from(manifest_matches_dossier),
        );

        // 6) non_inferential_abstention_present
        let abstention_sources = [
            consolidated_dossier.abstention,
            manifest.abstention,
            governance.abstention,
            structural.abstention,
            atlas_coverage.abstention,
            abstention_statement,
        ];
        let abstention_present_count = abstention_sources
            .iter()
            .filter(|s| !s.trim().is_empty())
            .count();
        let abstention_ok = abstention_present_count == abstention_sources.len();
        let mut abstention_counts = BTreeMap::new();
        abstention_counts.insert(
            "abstention_statements_present".to_string(),
            abstention_present_count,
        );
        abstention_counts.insert(
            "audited_modules_count".to_string(),
            abstention_sources.len(),
        );

        // 7) reproducibility_offline_verifiable
        let is_sha256_hex = |s: &str| {
            s.len() == 64
                && s.bytes()
                    .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
        };
        let digest_values = [
            source_digests.master_sha256.as_str(),
            source_digests.manifest_sha256.as_str(),
            source_digests.governance_sha256.as_str(),
            source_digests.structural_integrity_sha256.as_str(),
            source_digests.atlas_coverage_sha256.as_str(),
        ];
        let valid_digests_count = digest_values.iter().filter(|d| is_sha256_hex(d)).count();
        let repro_ok = valid_digests_count == digest_values.len();
        let mut repro_counts = BTreeMap::new();
        repro_counts.insert(
            "canonical_source_digests_count".to_string(),
            valid_digests_count,
        );
        repro_counts.insert(
            "expected_source_digests_count".to_string(),
            digest_values.len(),
        );

        let invariants = vec![
            ComplianceInvariantItem {
                invariant_id: "consent_governance_active",
                title_pt: "Governança de consentimento ativa",
                status: if consent_ok { "atendido" } else { "pendente" },
                required: true,
                evidence_summary_pt: format!(
                    "Registrados {} evento(s) ativo(s) em {} escopo(s) ativo(s), {} evento(s) revogado(s) e {} versão(ões) distinta(s) de protocolo/consentimento.",
                    consolidated_dossier.integrity_hygiene.active_consent_events,
                    governance.active_scopes_count,
                    consolidated_dossier.integrity_hygiene.revoked_consent_events,
                    governance.distinct_versions
                ),
                observed_counts: consent_counts,
            },
            ComplianceInvariantItem {
                invariant_id: "zero_pii_exposure_contract",
                title_pt: "Contrato estrutural de exclusão de PII",
                status: if zero_pii_ok { "atendido" } else { "pendente" },
                required: true,
                evidence_summary_pt: "Os 2 campos privados sensíveis (personal_entries.narrative e personal_profile.alias) permanecem estruturalmente excluídos da leitura e da exportação analítica.".to_string(),
                observed_counts: pii_counts,
            },
            ComplianceInvariantItem {
                invariant_id: "structural_referential_integrity",
                title_pt: "Integridade referencial e estrutural SQLCipher",
                status: if structural_ok { "atendido" } else { "pendente" },
                required: true,
                evidence_summary_pt: format!(
                    "{} tabelas SQLCipher auditadas, {} vínculo(s) órfão(s) de evidência, {}/{} checagens estruturais sem achados ({} achado(s) no total).",
                    structural.tables_covered_count,
                    orphan_links,
                    structural.checks_ok,
                    structural.total_checks,
                    structural.total_findings_count
                ),
                observed_counts: structural_counts,
            },
            ComplianceInvariantItem {
                invariant_id: "ontology_atlas_coverage",
                title_pt: "Cobertura descritiva da ontologia do Atlas",
                status: atlas_status,
                required: false,
                evidence_summary_pt: format!(
                    "{} de {} elementos do Atlas possuem vínculos de evidência ({} sem vínculos), abrangendo {}/{} perspectivas e {} vínculo(s) totais.",
                    atlas_covered,
                    atlas_total,
                    atlas_uncovered,
                    atlas_coverage.summary.perspectives_with_links,
                    atlas_coverage.summary.total_atlas_perspectives,
                    atlas_coverage.summary.total_evidence_links
                ),
                observed_counts: atlas_counts,
            },
            ComplianceInvariantItem {
                invariant_id: "multidomain_cryptographic_completeness",
                title_pt: "Completude criptográfica multidomínio (HICP/HIAE)",
                status: if completeness_ok { "atendido" } else { "pendente" },
                required: true,
                evidence_summary_pt: format!(
                    "{} domínios HICP ({} populado(s), {} vazio(s)), {} digests de componentes HIAE e correspondência exata manifest.master_sha256 == dossier.master_sha256: {}.",
                    consolidated_dossier.domains.len(),
                    consolidated_dossier.populated_domains,
                    consolidated_dossier.empty_domains,
                    manifest.component_digests.len(),
                    if manifest_matches_dossier { "sim" } else { "não" }
                ),
                observed_counts: completeness_counts,
            },
            ComplianceInvariantItem {
                invariant_id: "non_inferential_abstention_present",
                title_pt: "Abstenção não inferencial explícita",
                status: if abstention_ok { "atendido" } else { "pendente" },
                required: true,
                evidence_summary_pt: format!(
                    "{}/{} módulos auditados (HICP, HIAE, HICG, HISI, HIAC e HIAT) carregam declarações explícitas de abstenção descritiva e não clínica.",
                    abstention_present_count,
                    abstention_sources.len()
                ),
                observed_counts: abstention_counts,
            },
            ComplianceInvariantItem {
                invariant_id: "reproducibility_offline_verifiable",
                title_pt: "Reprodutibilidade verificável offline (SHA-256 + CLI)",
                status: if repro_ok { "atendido" } else { "pendente" },
                required: true,
                evidence_summary_pt: format!(
                    "{}/{} digests SHA-256 canônicos presentes para verificação offline via CLI Python stdlib (--verify-attestation).",
                    valid_digests_count,
                    digest_values.len()
                ),
                observed_counts: repro_counts,
            },
        ];

        let met_count = invariants.iter().filter(|i| i.status == "atendido").count();
        let pending_count = invariants.iter().filter(|i| i.status == "pendente").count();
        let descriptive_observation_count = invariants
            .iter()
            .filter(|i| i.status == "observacao_descritiva")
            .count();
        let all_required_invariants_met = invariants
            .iter()
            .filter(|i| i.required)
            .all(|i| i.status == "atendido");

        let summary = ComplianceAttestationSummary {
            total_invariants: invariants.len(),
            met_count,
            pending_count,
            descriptive_observation_count,
            all_required_invariants_met,
        };

        let private_fields_excluded = vec!["personal_entries.narrative", "personal_profile.alias"];

        let hash_payload = ComplianceAttestationHashPayload {
            schema,
            version,
            generated_at: &generated_at,
            scope_notice,
            abstention_statement,
            source_digests: &source_digests,
            summary: &summary,
            invariants: &invariants,
            private_fields_excluded: &private_fields_excluded,
        };
        let canonical_value =
            serde_json::to_value(&hash_payload).map_err(|_| StoreError::Database)?;
        let canonical_bytes =
            serde_json::to_vec(&canonical_value).map_err(|_| StoreError::Database)?;
        let attestation_sha256 = sha256_hex(&canonical_bytes);

        let integrity = ComplianceAttestationIntegrity {
            hash_algorithm: "sha256",
            canonicalization: "rfc8785_sorted_keys_utf8",
            attestation_sha256,
        };

        Ok(ComplianceAttestation {
            schema,
            version,
            generated_at,
            scope_notice,
            abstention_statement,
            source_digests,
            summary,
            invariants,
            private_fields_excluded,
            integrity,
        })
    }

    pub fn verify_consolidated_dossier(
        &self,
        snapshot: ConsolidatedDossierSnapshotInput,
    ) -> Result<ConsolidatedDossierVerification, StoreError> {
        let live = self.evidence_consolidated_dossier()?;

        match snapshot.schema.as_str() {
            "hirs-ultra.evidence.consolidated-dossier/v1" => {}
            "hirs-ultra.analysis.consolidated-dossier/v1" => {
                if let Some(source_schema) = snapshot
                    .provenance
                    .as_ref()
                    .and_then(|p| p.source_schema.as_deref())
                    && source_schema != "hirs-ultra.evidence.consolidated-dossier/v1"
                {
                    return Err(StoreError::InvalidSubmission);
                }
            }
            _ => return Err(StoreError::InvalidSubmission),
        }

        let claimed_master_sha256 = snapshot
            .master_sha256
            .as_deref()
            .or_else(|| {
                snapshot
                    .provenance
                    .as_ref()
                    .and_then(|p| p.master_sha256.as_deref())
            })
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or(StoreError::InvalidSubmission)?
            .to_string();

        let snapshot_generated_at = snapshot.generated_at.clone().or_else(|| {
            snapshot
                .provenance
                .as_ref()
                .and_then(|p| p.generated_at.clone())
        });

        let mut seen_domains = BTreeSet::new();
        let mut duplicate_domain_keys = Vec::new();
        let mut recomputed_domains: Vec<(String, String, bool)> =
            Vec::with_capacity(snapshot.domains.len());

        for domain in &snapshot.domains {
            if !seen_domains.insert(domain.domain_key.clone()) {
                duplicate_domain_keys.push(domain.domain_key.clone());
            }
            let table_refs: Vec<&str> = domain.tables.iter().map(String::as_str).collect();
            let redacted_refs: Vec<&str> =
                domain.redacted_fields.iter().map(String::as_str).collect();
            let payload = ConsolidatedDomainHashPayload {
                domain_key: domain.domain_key.as_str(),
                phase_code: domain.phase_code.as_str(),
                label: domain.label.as_str(),
                section_anchor: domain.section_anchor.as_str(),
                tables: &table_refs,
                record_count: domain.record_count,
                evidence_link_count: domain.evidence_link_count,
                revoked_or_inactive_count: domain.revoked_or_inactive_count,
                earliest_recorded_at: domain.earliest_recorded_at.as_deref(),
                latest_recorded_at: domain.latest_recorded_at.as_deref(),
                has_records: domain.has_records,
                redacted_fields: &redacted_refs,
                source_audit_sha256: domain.source_audit_sha256.as_deref(),
            };
            let canonical_bytes = serde_json::to_vec(&payload).map_err(|_| StoreError::Database)?;
            let recomputed = sha256_hex(&canonical_bytes);
            let valid = recomputed == domain.domain_sha256;
            recomputed_domains.push((domain.domain_key.clone(), recomputed, valid));
        }

        let mut seen_tables = BTreeSet::new();
        let mut duplicate_table_names = Vec::new();
        for tc in &snapshot.table_counts {
            if !seen_tables.insert(tc.table_name.clone()) {
                duplicate_table_names.push(tc.table_name.clone());
            }
        }

        let domain_digests: Vec<ConsolidatedDomainDigestRef<'_>> = recomputed_domains
            .iter()
            .map(
                |(domain_key, recomputed_sha, _)| ConsolidatedDomainDigestRef {
                    domain_key: domain_key.as_str(),
                    domain_sha256: recomputed_sha.as_str(),
                },
            )
            .collect();
        let snap_table_refs: Vec<ConsolidatedTableCountRef<'_>> = snapshot
            .table_counts
            .iter()
            .map(|t| ConsolidatedTableCountRef {
                table_name: t.table_name.as_str(),
                row_count: t.row_count,
            })
            .collect();

        let master_payload = ConsolidatedMasterHashPayload {
            schema: "hirs-ultra.evidence.consolidated-dossier/v1",
            domains: &domain_digests,
            table_counts: &snap_table_refs,
            integrity_hygiene: &snapshot.integrity_hygiene,
        };
        let master_bytes = serde_json::to_vec(&master_payload).map_err(|_| StoreError::Database)?;
        let recomputed_master_sha256 = sha256_hex(&master_bytes);

        let all_domain_hashes_valid = !snapshot.domains.is_empty()
            && duplicate_domain_keys.is_empty()
            && recomputed_domains.iter().all(|(_, _, valid)| *valid);
        let master_sha256_valid = recomputed_master_sha256 == claimed_master_sha256;
        let snapshot_privacy_guards_intact = !snapshot
            .integrity_hygiene
            .personal_entries_narrative_exposed
            && !snapshot.integrity_hygiene.personal_profile_alias_exposed;
        let live_privacy_guards_intact = !live.integrity_hygiene.personal_entries_narrative_exposed
            && !live.integrity_hygiene.personal_profile_alias_exposed;
        let self_integrity_valid = all_domain_hashes_valid
            && master_sha256_valid
            && snapshot_privacy_guards_intact
            && duplicate_domain_keys.is_empty()
            && duplicate_table_names.is_empty();
        let matches_live_master_sha256 = self_integrity_valid
            && claimed_master_sha256 == live.master_sha256
            && recomputed_master_sha256 == live.master_sha256;

        let live_domain_map: BTreeMap<&str, &ConsolidatedDomainManifest> =
            live.domains.iter().map(|d| (d.domain_key, d)).collect();
        let mut snap_domain_map: BTreeMap<&str, (&ConsolidatedDomainManifestInput, &str, bool)> =
            BTreeMap::new();
        for (domain, (_, recomputed_sha, valid)) in
            snapshot.domains.iter().zip(recomputed_domains.iter())
        {
            snap_domain_map
                .entry(domain.domain_key.as_str())
                .or_insert((domain, recomputed_sha.as_str(), *valid));
        }

        let all_domain_keys: BTreeSet<&str> = live_domain_map
            .keys()
            .copied()
            .chain(snap_domain_map.keys().copied())
            .collect();

        let mut domain_diffs = Vec::with_capacity(all_domain_keys.len());
        let mut domains_unchanged_count = 0usize;
        let mut domains_modified_count = 0usize;
        let mut domains_added_in_live_count = 0usize;
        let mut domains_missing_from_live_count = 0usize;

        for key in all_domain_keys {
            match (snap_domain_map.get(key), live_domain_map.get(key)) {
                (Some((snap_d, recomputed_sha, valid)), Some(live_d)) => {
                    let domain_sha256_matches_live = snap_d.domain_sha256 == live_d.domain_sha256
                        && *recomputed_sha == live_d.domain_sha256;
                    let source_audit_sha256_changed =
                        snap_d.source_audit_sha256 != live_d.source_audit_sha256;
                    let record_count_delta =
                        live_d.record_count as i64 - snap_d.record_count as i64;
                    let evidence_link_count_delta =
                        live_d.evidence_link_count as i64 - snap_d.evidence_link_count as i64;
                    let revoked_or_inactive_count_delta = live_d.revoked_or_inactive_count as i64
                        - snap_d.revoked_or_inactive_count as i64;
                    let status = if domain_sha256_matches_live && *valid {
                        domains_unchanged_count += 1;
                        "unchanged"
                    } else {
                        domains_modified_count += 1;
                        "modified"
                    };
                    domain_diffs.push(ConsolidatedDomainVerificationDiff {
                        domain_key: key.to_string(),
                        phase_code: live_d.phase_code.to_string(),
                        label: live_d.label.to_string(),
                        section_anchor: live_d.section_anchor.to_string(),
                        status,
                        snapshot_present: true,
                        live_present: true,
                        claimed_domain_sha256: Some(snap_d.domain_sha256.clone()),
                        recomputed_domain_sha256: Some((*recomputed_sha).to_string()),
                        live_domain_sha256: Some(live_d.domain_sha256.clone()),
                        domain_sha256_valid: Some(*valid),
                        domain_sha256_matches_live,
                        source_audit_sha256_changed,
                        snapshot_record_count: Some(snap_d.record_count),
                        live_record_count: Some(live_d.record_count),
                        record_count_delta,
                        snapshot_evidence_link_count: Some(snap_d.evidence_link_count),
                        live_evidence_link_count: Some(live_d.evidence_link_count),
                        evidence_link_count_delta,
                        snapshot_revoked_or_inactive_count: Some(snap_d.revoked_or_inactive_count),
                        live_revoked_or_inactive_count: Some(live_d.revoked_or_inactive_count),
                        revoked_or_inactive_count_delta,
                    });
                }
                (None, Some(live_d)) => {
                    domains_added_in_live_count += 1;
                    domain_diffs.push(ConsolidatedDomainVerificationDiff {
                        domain_key: key.to_string(),
                        phase_code: live_d.phase_code.to_string(),
                        label: live_d.label.to_string(),
                        section_anchor: live_d.section_anchor.to_string(),
                        status: "added_in_live",
                        snapshot_present: false,
                        live_present: true,
                        claimed_domain_sha256: None,
                        recomputed_domain_sha256: None,
                        live_domain_sha256: Some(live_d.domain_sha256.clone()),
                        domain_sha256_valid: None,
                        domain_sha256_matches_live: false,
                        source_audit_sha256_changed: live_d.source_audit_sha256.is_some(),
                        snapshot_record_count: None,
                        live_record_count: Some(live_d.record_count),
                        record_count_delta: live_d.record_count as i64,
                        snapshot_evidence_link_count: None,
                        live_evidence_link_count: Some(live_d.evidence_link_count),
                        evidence_link_count_delta: live_d.evidence_link_count as i64,
                        snapshot_revoked_or_inactive_count: None,
                        live_revoked_or_inactive_count: Some(live_d.revoked_or_inactive_count),
                        revoked_or_inactive_count_delta: live_d.revoked_or_inactive_count as i64,
                    });
                }
                (Some((snap_d, recomputed_sha, valid)), None) => {
                    domains_missing_from_live_count += 1;
                    domain_diffs.push(ConsolidatedDomainVerificationDiff {
                        domain_key: key.to_string(),
                        phase_code: snap_d.phase_code.clone(),
                        label: snap_d.label.clone(),
                        section_anchor: snap_d.section_anchor.clone(),
                        status: "removed_in_live",
                        snapshot_present: true,
                        live_present: false,
                        claimed_domain_sha256: Some(snap_d.domain_sha256.clone()),
                        recomputed_domain_sha256: Some((*recomputed_sha).to_string()),
                        live_domain_sha256: None,
                        domain_sha256_valid: Some(*valid),
                        domain_sha256_matches_live: false,
                        source_audit_sha256_changed: snap_d.source_audit_sha256.is_some(),
                        snapshot_record_count: Some(snap_d.record_count),
                        live_record_count: None,
                        record_count_delta: -(snap_d.record_count as i64),
                        snapshot_evidence_link_count: Some(snap_d.evidence_link_count),
                        live_evidence_link_count: None,
                        evidence_link_count_delta: -(snap_d.evidence_link_count as i64),
                        snapshot_revoked_or_inactive_count: Some(snap_d.revoked_or_inactive_count),
                        live_revoked_or_inactive_count: None,
                        revoked_or_inactive_count_delta: -(snap_d.revoked_or_inactive_count as i64),
                    });
                }
                (None, None) => {}
            }
        }

        let live_table_map: BTreeMap<&str, usize> = live
            .table_counts
            .iter()
            .map(|t| (t.table_name, t.row_count))
            .collect();
        let mut snap_table_map: BTreeMap<&str, usize> = BTreeMap::new();
        for t in &snapshot.table_counts {
            snap_table_map
                .entry(t.table_name.as_str())
                .or_insert(t.row_count);
        }
        let all_table_names: BTreeSet<&str> = live_table_map
            .keys()
            .copied()
            .chain(snap_table_map.keys().copied())
            .collect();

        let mut table_diffs = Vec::with_capacity(all_table_names.len());
        let mut tables_unchanged_count = 0usize;
        let mut tables_modified_count = 0usize;

        for table_name in all_table_names {
            let snap_count = snap_table_map.get(table_name).copied();
            let live_count = live_table_map.get(table_name).copied();
            let row_delta = live_count.unwrap_or(0) as i64 - snap_count.unwrap_or(0) as i64;
            let changed = snap_count != live_count;
            if changed {
                tables_modified_count += 1;
            } else {
                tables_unchanged_count += 1;
            }
            table_diffs.push(ConsolidatedTableVerificationDiff {
                table_name: table_name.to_string(),
                snapshot_row_count: snap_count,
                live_row_count: live_count,
                row_delta,
                changed,
            });
        }

        let active_consent_events_delta = live.integrity_hygiene.active_consent_events as i64
            - snapshot.integrity_hygiene.active_consent_events as i64;
        let revoked_consent_events_delta = live.integrity_hygiene.revoked_consent_events as i64
            - snapshot.integrity_hygiene.revoked_consent_events as i64;
        let evidence_links_total_delta = live.integrity_hygiene.evidence_links_total as i64
            - snapshot.integrity_hygiene.evidence_links_total as i64;
        let orphan_evidence_links_delta = live.integrity_hygiene.orphan_evidence_links_count as i64
            - snapshot.integrity_hygiene.orphan_evidence_links_count as i64;
        let hygiene_changed = active_consent_events_delta != 0
            || revoked_consent_events_delta != 0
            || evidence_links_total_delta != 0
            || orphan_evidence_links_delta != 0
            || snapshot_privacy_guards_intact != live_privacy_guards_intact;

        let hygiene_diff = ConsolidatedHygieneVerificationDiff {
            active_consent_events_delta,
            revoked_consent_events_delta,
            evidence_links_total_delta,
            orphan_evidence_links_delta,
            snapshot_privacy_guards_intact,
            live_privacy_guards_intact,
            changed: hygiene_changed,
        };

        Ok(ConsolidatedDossierVerification {
            version: "1.0.0",
            schema: "hirs-ultra.evidence.consolidated-dossier-verification/v1",
            ontology_release: &ONTOLOGY["release"],
            verified_at: live.generated_at,
            snapshot_schema: snapshot.schema,
            snapshot_generated_at,
            claimed_master_sha256,
            recomputed_master_sha256,
            live_master_sha256: live.master_sha256,
            master_sha256_valid,
            all_domain_hashes_valid,
            privacy_guards_intact: snapshot_privacy_guards_intact && live_privacy_guards_intact,
            self_integrity_valid,
            matches_live_master_sha256,
            duplicate_domain_keys,
            duplicate_table_names,
            snapshot_domain_count: snapshot.domains.len(),
            live_domain_count: live.domains.len(),
            snapshot_table_count: snapshot.table_counts.len(),
            live_table_count: live.table_counts.len(),
            domains_unchanged_count,
            domains_modified_count,
            domains_added_in_live_count,
            domains_missing_from_live_count,
            tables_unchanged_count,
            tables_modified_count,
            domain_diffs,
            table_diffs,
            hygiene_diff,
            abstention: "Verificação criptográfica SHA-256 e comparação estrutural estritamente descritiva entre metadados de snapshots do dossiê consolidado. Divergências de hash ou variações de contagem atestam exclusivamente integridade estrutural e diferenças quantitativas entre estados do banco local, mantendo abstenção explícita de inferência conjunta e nunca implicando evolução clínica, confiabilidade, validade, escore composto, ranking ou diagnóstico.",
        })
    }

    pub fn evidence_consent_governance_audit(&self) -> Result<ConsentGovernanceAudit, StoreError> {
        let _profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;

        let generated_at: String =
            self.conn
                .query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now')", [], |row| {
                    row.get(0)
                })?;

        let mut events: Vec<ConsentGovernanceEventItem> = Vec::new();

        // 1) All recorded rows from consent_events (protocolo_laboratorio scope) with linked runs count.
        let mut stmt = self.conn.prepare(
            "SELECT ce.id, ce.protocol_version, ce.action, ce.occurred_at,
                    (SELECT COUNT(*) FROM runs r WHERE r.consent_event_id = ce.id) AS linked_runs_count
             FROM consent_events ce
             ORDER BY ce.occurred_at ASC, ce.id ASC",
        )?;
        let consent_event_rows = stmt.query_map([], |row| {
            let id: i64 = row.get(0)?;
            let version: String = row.get(1)?;
            let action: String = row.get(2)?;
            let recorded_at: String = row.get(3)?;
            let linked_runs: i64 = row.get(4)?;
            Ok(ConsentGovernanceEventItem {
                event_id: format!("consent_events:{id}"),
                source_table: "consent_events",
                scope: "protocolo_laboratorio",
                action,
                version,
                recorded_at,
                linked_runs_count: usize::try_from(linked_runs).unwrap_or(0),
            })
        })?;
        let mut consent_events_table_rows: usize = 0;
        for row in consent_event_rows {
            events.push(row?);
            consent_events_table_rows += 1;
        }

        // 2) Active/revoked personal research consent metadata from personal_profile (NEVER reading alias).
        let profile_consent: Option<(String, String, Option<String>)> = self
            .conn
            .query_row(
                "SELECT consent_version, accepted_at, revoked_at FROM personal_profile WHERE id = 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()?;
        if let Some((consent_version, accepted_at, revoked_at)) = profile_consent {
            events.push(ConsentGovernanceEventItem {
                event_id: "personal_profile:accepted".to_string(),
                source_table: "personal_profile",
                scope: "pesquisa_pessoal",
                action: "aceito".to_string(),
                version: consent_version.clone(),
                recorded_at: accepted_at,
                linked_runs_count: 0,
            });
            if let Some(revoked) = revoked_at {
                events.push(ConsentGovernanceEventItem {
                    event_id: "personal_profile:revoked".to_string(),
                    source_table: "personal_profile",
                    scope: "pesquisa_pessoal",
                    action: "revogado".to_string(),
                    version: consent_version,
                    recorded_at: revoked,
                    linked_runs_count: 0,
                });
            }
        }

        // Deterministic chronological ordering by (recorded_at, event_id).
        events.sort_by(|a, b| {
            a.recorded_at
                .cmp(&b.recorded_at)
                .then_with(|| a.event_id.cmp(&b.event_id))
        });

        let total_events = events.len();
        let granted_events = events.iter().filter(|e| e.action == "aceito").count();
        let revoked_events = events.iter().filter(|e| e.action == "revogado").count();
        let earliest_event_at = events.first().map(|e| e.recorded_at.clone());
        let latest_event_at = events.last().map(|e| e.recorded_at.clone());

        // Aggregate per scope (sorted alphabetically by scope).
        let mut scope_map: BTreeMap<&'static str, Vec<&ConsentGovernanceEventItem>> =
            BTreeMap::new();
        for ev in &events {
            scope_map.entry(ev.scope).or_default().push(ev);
        }

        let mut by_scope: Vec<ConsentGovernanceScopeSummary> = Vec::with_capacity(scope_map.len());
        let mut active_scopes_count: usize = 0;
        let mut revoked_scopes_count: usize = 0;
        for (scope, list) in scope_map {
            let granted_count = list.iter().filter(|e| e.action == "aceito").count();
            let revoked_count = list.iter().filter(|e| e.action == "revogado").count();
            let latest = list.last().expect("scope group is non-empty");
            let first = list.first().expect("scope group is non-empty");
            let current_status = if latest.action == "aceito" {
                active_scopes_count += 1;
                "ativo"
            } else {
                revoked_scopes_count += 1;
                "revogado"
            };
            let mut versions_seen: Vec<String> = list
                .iter()
                .map(|e| e.version.clone())
                .collect::<BTreeSet<_>>()
                .into_iter()
                .collect();
            versions_seen.sort();
            by_scope.push(ConsentGovernanceScopeSummary {
                scope,
                current_status,
                total_events: list.len(),
                granted_count,
                revoked_count,
                latest_version: latest.version.clone(),
                versions_seen,
                first_event_at: first.recorded_at.clone(),
                last_event_at: latest.recorded_at.clone(),
            });
        }

        // Aggregate per version (sorted alphabetically by version).
        let mut version_map: BTreeMap<String, Vec<&ConsentGovernanceEventItem>> = BTreeMap::new();
        for ev in &events {
            version_map.entry(ev.version.clone()).or_default().push(ev);
        }

        let mut by_version: Vec<ConsentGovernanceVersionSummary> =
            Vec::with_capacity(version_map.len());
        for (version, list) in version_map {
            let granted_count = list.iter().filter(|e| e.action == "aceito").count();
            let revoked_count = list.iter().filter(|e| e.action == "revogado").count();
            let scopes: Vec<&'static str> = list
                .iter()
                .map(|e| e.scope)
                .collect::<BTreeSet<_>>()
                .into_iter()
                .collect();
            by_version.push(ConsentGovernanceVersionSummary {
                version,
                total_events: list.len(),
                granted_count,
                revoked_count,
                scopes,
            });
        }

        let distinct_scopes = by_scope.len();
        let distinct_versions = by_version.len();
        let schema = "hirs-ultra.evidence.consent-governance-audit/v1";

        let hash_payload = ConsentGovernanceHashPayload {
            schema,
            consent_events_table_rows,
            total_events,
            distinct_scopes,
            distinct_versions,
            granted_events,
            revoked_events,
            active_scopes_count,
            revoked_scopes_count,
            earliest_event_at: earliest_event_at.as_deref(),
            latest_event_at: latest_event_at.as_deref(),
            by_scope: &by_scope,
            by_version: &by_version,
            events: &events,
        };
        let canonical_bytes =
            serde_json::to_vec(&hash_payload).map_err(|_| StoreError::Database)?;
        let governance_sha256 = sha256_hex(&canonical_bytes);

        Ok(ConsentGovernanceAudit {
            version: "1.0.0",
            schema,
            ontology_release: &ONTOLOGY["release"],
            generated_at,
            consent_events_table_rows,
            total_events,
            distinct_scopes,
            distinct_versions,
            granted_events,
            revoked_events,
            active_scopes_count,
            revoked_scopes_count,
            earliest_event_at,
            latest_event_at,
            by_scope,
            by_version,
            events,
            governance_sha256,
            abstention: "Abstenção explícita de inferência conjunta: a trilha de governança de consentimento é exclusivamente um registro descritivo de eventos de aceitação/revogação e versões de termos armazenados localmente. Este relatório não implica certificação jurídica, nota de conformidade ou privacidade, escore de confiança, ranking nem inferência sobre intenções ou traços do participante.",
        })
    }

    pub fn evidence_structural_integrity_audit(
        &self,
    ) -> Result<StructuralIntegrityAudit, StoreError> {
        let _profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;

        let generated_at: String =
            self.conn
                .query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now')", [], |row| {
                    row.get(0)
                })?;

        let count_query = |sql: &str| -> Result<usize, StoreError> {
            let n: i64 = self.conn.query_row(sql, [], |row| row.get(0))?;
            Ok(usize::try_from(n).unwrap_or(0))
        };

        let status_for = |inspected: usize, findings: usize| -> &'static str {
            if inspected == 0 {
                "not_applicable"
            } else if findings == 0 {
                "ok"
            } else {
                "finding"
            }
        };

        let mut checks: Vec<StructuralIntegrityCheck> = Vec::with_capacity(12);

        // 1) Referential: evidence_links -> hiie_sources targets
        let links_total = count_query("SELECT COUNT(*) FROM evidence_links")?;
        let orphan_links = count_query(
            "SELECT COUNT(*) FROM evidence_links el
             WHERE NOT EXISTS (
                 SELECT 1 FROM hiie_sources hs
                 WHERE hs.method = el.method AND hs.id = el.source_id
             )",
        )?;
        checks.push(StructuralIntegrityCheck {
            check_key: "ref_evidence_links_targets",
            category: "referential",
            label: "Vínculos de evidência apontando para observações existentes",
            tables_inspected: vec![
                "evidence_links",
                "digital_sources",
                "personal_entries",
                "professional_results",
                "research_sessions",
            ],
            status: status_for(links_total, orphan_links),
            inspected_count: links_total,
            finding_count: orphan_links,
            detail: if links_total == 0 {
                "Nenhum vínculo registrado em evidence_links para verificação referencial.".to_string()
            } else if orphan_links == 0 {
                format!("Todos os {links_total} vínculos em evidence_links referenciam observações válidas na visão hiie_sources.")
            } else {
                format!("{orphan_links} de {links_total} vínculos em evidence_links não correspondem a observações ativas em hiie_sources.")
            },
        });

        // 2) Referential: evidence_links -> known ontology nodes (id, version)
        let known_nodes: BTreeSet<(String, i64)> = ONTOLOGY["nodes"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|entry| {
                let id = entry["id"].as_str()?.to_string();
                let ver = entry["version"].as_i64()?;
                Some((id, ver))
            })
            .collect();
        let mut unknown_ontology_links: usize = 0;
        {
            let mut stmt = self
                .conn
                .prepare("SELECT node_id, node_version FROM evidence_links")?;
            let rows = stmt.query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
            })?;
            for row in rows {
                let pair = row?;
                if !known_nodes.contains(&pair) {
                    unknown_ontology_links += 1;
                }
            }
        }
        checks.push(StructuralIntegrityCheck {
            check_key: "ref_evidence_links_ontology_nodes",
            category: "referential",
            label: "Vínculos de evidência referenciando nós conhecidos da ontologia",
            tables_inspected: vec!["evidence_links"],
            status: status_for(links_total, unknown_ontology_links),
            inspected_count: links_total,
            finding_count: unknown_ontology_links,
            detail: if links_total == 0 {
                "Nenhum vínculo registrado em evidence_links para validação ontológica.".to_string()
            } else if unknown_ontology_links == 0 {
                format!("Todos os {links_total} vínculos correspondem a pares (node_id, node_version) conhecidos na ontologia ativa.")
            } else {
                format!("{unknown_ontology_links} de {links_total} vínculos apontam para pares (node_id, node_version) ausentes na ontologia carregada.")
            },
        });

        // 3) Referential: runs -> consent_events
        let runs_total = count_query("SELECT COUNT(*) FROM runs")?;
        let orphan_runs = count_query(
            "SELECT COUNT(*) FROM runs r
             LEFT JOIN consent_events ce ON ce.id = r.consent_event_id
             WHERE ce.id IS NULL",
        )?;
        checks.push(StructuralIntegrityCheck {
            check_key: "ref_runs_consent_events",
            category: "referential",
            label: "Execuções laboratoriais vinculadas a evento de consentimento existente",
            tables_inspected: vec!["runs", "consent_events"],
            status: status_for(runs_total, orphan_runs),
            inspected_count: runs_total,
            finding_count: orphan_runs,
            detail: if runs_total == 0 {
                "Nenhuma execução registrada em runs para verificação de chave estrangeira.".to_string()
            } else if orphan_runs == 0 {
                format!("Todas as {runs_total} execuções em runs apontam para eventos existentes em consent_events.")
            } else {
                format!("{orphan_runs} de {runs_total} execuções em runs referenciam consent_event_id ausente em consent_events.")
            },
        });

        // 4) Referential: hmaa_drafts -> hmaa_events
        let drafts_total = count_query("SELECT COUNT(*) FROM hmaa_drafts")?;
        let orphan_drafts = count_query(
            "SELECT COUNT(*) FROM hmaa_drafts d
             LEFT JOIN hmaa_events e ON e.id = d.start_id
             WHERE e.id IS NULL",
        )?;
        checks.push(StructuralIntegrityCheck {
            check_key: "ref_hmaa_drafts_events",
            category: "referential",
            label: "Rascunhos HMAA vinculados a evento de início existente",
            tables_inspected: vec!["hmaa_drafts", "hmaa_events"],
            status: status_for(drafts_total, orphan_drafts),
            inspected_count: drafts_total,
            finding_count: orphan_drafts,
            detail: if drafts_total == 0 {
                "Nenhum rascunho registrado em hmaa_drafts para verificação referencial.".to_string()
            } else if orphan_drafts == 0 {
                format!("Todos os {drafts_total} rascunhos em hmaa_drafts referenciam eventos existentes em hmaa_events.")
            } else {
                format!("{orphan_drafts} de {drafts_total} rascunhos em hmaa_drafts referenciam start_id ausente em hmaa_events.")
            },
        });

        // 5) Referential: hmaa_sessions -> hmaa_plan
        let hmaa_sessions_total = count_query("SELECT COUNT(*) FROM hmaa_sessions")?;
        let orphan_hmaa_sessions = count_query(
            "SELECT COUNT(*) FROM hmaa_sessions s
             LEFT JOIN hmaa_plan p ON p.profile_id = s.profile_id
             WHERE p.profile_id IS NULL",
        )?;
        checks.push(StructuralIntegrityCheck {
            check_key: "ref_hmaa_sessions_plan",
            category: "referential",
            label: "Sessões HMAA vinculadas a plano existente",
            tables_inspected: vec!["hmaa_sessions", "hmaa_plan"],
            status: status_for(hmaa_sessions_total, orphan_hmaa_sessions),
            inspected_count: hmaa_sessions_total,
            finding_count: orphan_hmaa_sessions,
            detail: if hmaa_sessions_total == 0 {
                "Nenhuma sessão registrada em hmaa_sessions para verificação referencial.".to_string()
            } else if orphan_hmaa_sessions == 0 {
                format!("Todas as {hmaa_sessions_total} sessões em hmaa_sessions correspondem a um plano em hmaa_plan.")
            } else {
                format!("{orphan_hmaa_sessions} de {hmaa_sessions_total} sessões em hmaa_sessions não possuem plano correspondente em hmaa_plan.")
            },
        });

        // 6) Referential: hmaa_events.evidence_id -> evidence_links.id
        let hmaa_events_with_evidence =
            count_query("SELECT COUNT(*) FROM hmaa_events WHERE evidence_id IS NOT NULL")?;
        let orphan_hmaa_events_evidence = count_query(
            "SELECT COUNT(*) FROM hmaa_events e
             LEFT JOIN evidence_links el ON el.id = e.evidence_id
             WHERE e.evidence_id IS NOT NULL AND el.id IS NULL",
        )?;
        checks.push(StructuralIntegrityCheck {
            check_key: "ref_hmaa_events_evidence_links",
            category: "referential",
            label: "Eventos HMAA com evidência vinculada apontando para link existente",
            tables_inspected: vec!["hmaa_events", "evidence_links"],
            status: status_for(hmaa_events_with_evidence, orphan_hmaa_events_evidence),
            inspected_count: hmaa_events_with_evidence,
            finding_count: orphan_hmaa_events_evidence,
            detail: if hmaa_events_with_evidence == 0 {
                "Nenhum evento em hmaa_events possui evidence_id preenchido para verificação referencial.".to_string()
            } else if orphan_hmaa_events_evidence == 0 {
                format!("Todos os {hmaa_events_with_evidence} eventos HMAA com evidence_id apontam para registros existentes em evidence_links.")
            } else {
                format!("{orphan_hmaa_events_evidence} de {hmaa_events_with_evidence} eventos HMAA referenciam evidence_id ausente em evidence_links.")
            },
        });

        // 7) Temporal: inverted timestamp pairs across research_sessions, digital_sources, personal_profile
        let rs_closed_total =
            count_query("SELECT COUNT(*) FROM research_sessions WHERE closed_at IS NOT NULL")?;
        let rs_inverted = count_query(
            "SELECT COUNT(*) FROM research_sessions WHERE closed_at IS NOT NULL AND closed_at < created_at",
        )?;
        let ds_revoked_total =
            count_query("SELECT COUNT(*) FROM digital_sources WHERE revoked_at IS NOT NULL")?;
        let ds_inverted = count_query(
            "SELECT COUNT(*) FROM digital_sources WHERE revoked_at IS NOT NULL AND revoked_at < recorded_at",
        )?;
        let pp_revoked_total =
            count_query("SELECT COUNT(*) FROM personal_profile WHERE revoked_at IS NOT NULL")?;
        let pp_inverted = count_query(
            "SELECT COUNT(*) FROM personal_profile WHERE revoked_at IS NOT NULL AND revoked_at < accepted_at",
        )?;
        let pair_inspected = rs_closed_total + ds_revoked_total + pp_revoked_total;
        let pair_inverted = rs_inverted + ds_inverted + pp_inverted;
        checks.push(StructuralIntegrityCheck {
            check_key: "temp_inverted_timestamps",
            category: "temporal",
            label: "Ordem cronológica entre pares de carimbos temporais",
            tables_inspected: vec!["research_sessions", "digital_sources", "personal_profile"],
            status: status_for(pair_inspected, pair_inverted),
            inspected_count: pair_inspected,
            finding_count: pair_inverted,
            detail: if pair_inspected == 0 {
                "Nenhum par de carimbos de encerramento/revogação presente para verificação de ordem cronológica.".to_string()
            } else if pair_inverted == 0 {
                format!("Todos os {pair_inspected} pares temporais inspecionados (closed_at>=created_at e revoked_at>=recorded_at/accepted_at) preservam ordem cronológica.")
            } else {
                format!("{pair_inverted} de {pair_inspected} pares temporais apresentam inversão cronológica (research_sessions: {rs_inverted}, digital_sources: {ds_inverted}, personal_profile: {pp_inverted}).")
            },
        });

        // 8) Temporal: non-empty mandatory timestamps across all 11 timestamped tables
        let timestamp_tables: [(&str, &str); 11] = [
            ("consent_events", "occurred_at"),
            ("runs", "recorded_at"),
            ("digital_sources", "recorded_at"),
            ("personal_profile", "accepted_at"),
            ("personal_entries", "recorded_at"),
            ("research_sessions", "created_at"),
            ("professional_results", "imported_at"),
            ("evidence_links", "linked_at"),
            ("hmaa_events", "happened_at"),
            ("hmaa_sessions", "opened_at"),
            ("hmaa_drafts", "updated_at"),
        ];
        let mut ts_inspected: usize = 0;
        let mut ts_missing: usize = 0;
        for (table, col) in timestamp_tables {
            let total = count_query(&format!("SELECT COUNT(*) FROM {table}"))?;
            let empty = count_query(&format!(
                "SELECT COUNT(*) FROM {table} WHERE {col} IS NULL OR TRIM({col}) = ''"
            ))?;
            ts_inspected += total;
            ts_missing += empty;
        }
        checks.push(StructuralIntegrityCheck {
            check_key: "temp_missing_timestamps",
            category: "temporal",
            label: "Presença de carimbos temporais obrigatórios nas tabelas temporais",
            tables_inspected: vec![
                "consent_events",
                "runs",
                "digital_sources",
                "personal_profile",
                "personal_entries",
                "research_sessions",
                "professional_results",
                "evidence_links",
                "hmaa_events",
                "hmaa_sessions",
                "hmaa_drafts",
            ],
            status: status_for(ts_inspected, ts_missing),
            inspected_count: ts_inspected,
            finding_count: ts_missing,
            detail: if ts_inspected == 0 {
                "Nenhum registro temporal presente nas 11 tabelas temporais auditadas.".to_string()
            } else if ts_missing == 0 {
                format!("Todos os {ts_inspected} registros nas 11 tabelas temporais possuem carimbo temporal preenchido.")
            } else {
                format!("{ts_missing} de {ts_inspected} registros apresentam carimbo temporal nulo ou vazio.")
            },
        });

        // 9) Temporal: observations recorded earlier than earliest consent event
        let earliest_consent_at: Option<String> = self
            .conn
            .query_row(
                "SELECT MIN(ts) FROM (
                    SELECT occurred_at AS ts FROM consent_events WHERE TRIM(occurred_at) != ''
                    UNION ALL
                    SELECT accepted_at AS ts FROM personal_profile WHERE TRIM(accepted_at) != ''
                )",
                [],
                |row| row.get(0),
            )
            .optional()?
            .flatten();
        let obs_tables: [(&str, &str); 5] = [
            ("digital_sources", "recorded_at"),
            ("personal_entries", "recorded_at"),
            ("professional_results", "imported_at"),
            ("research_sessions", "created_at"),
            ("evidence_links", "linked_at"),
        ];
        let mut obs_inspected: usize = 0;
        let mut obs_before_consent: usize = 0;
        if let Some(ref earliest) = earliest_consent_at {
            for (table, col) in obs_tables {
                let total = count_query(&format!("SELECT COUNT(*) FROM {table}"))?;
                let before: i64 = self.conn.query_row(
                    &format!("SELECT COUNT(*) FROM {table} WHERE TRIM({col}) != '' AND {col} < ?1"),
                    [earliest],
                    |row| row.get(0),
                )?;
                obs_inspected += total;
                obs_before_consent += usize::try_from(before).unwrap_or(0);
            }
        }
        checks.push(StructuralIntegrityCheck {
            check_key: "temp_observations_before_earliest_consent",
            category: "temporal",
            label: "Observações registradas antes do primeiro evento de consentimento",
            tables_inspected: vec![
                "consent_events",
                "personal_profile",
                "digital_sources",
                "personal_entries",
                "professional_results",
                "research_sessions",
                "evidence_links",
            ],
            status: if earliest_consent_at.is_none() || obs_inspected == 0 {
                "not_applicable"
            } else if obs_before_consent == 0 {
                "ok"
            } else {
                "finding"
            },
            inspected_count: obs_inspected,
            finding_count: obs_before_consent,
            detail: match earliest_consent_at {
                None => "Nenhum evento de consentimento encontrado como referência cronológica.".to_string(),
                Some(ref earliest) if obs_inspected == 0 => {
                    format!("Nenhuma observação registrada para comparação com o primeiro consentimento ({earliest}).")
                }
                Some(ref earliest) if obs_before_consent == 0 => {
                    format!("Todas as {obs_inspected} observações têm carimbo igual ou posterior ao primeiro consentimento registrado ({earliest}).")
                }
                Some(ref earliest) => {
                    format!("{obs_before_consent} de {obs_inspected} observações apresentam carimbo anterior ao primeiro consentimento registrado ({earliest}); contagem estritamente factual sem inferência causal.")
                }
            },
        });

        // Helper for descriptive version diversity
        let collect_versions = |table: &'static str,
                                column: &'static str|
         -> Result<(VersionDiversitySummary, usize), StoreError> {
            let row_count = count_query(&format!("SELECT COUNT(*) FROM {table}"))?;
            let blank_count = count_query(&format!(
                "SELECT COUNT(*) FROM {table} WHERE {column} IS NULL OR TRIM({column}) = ''"
            ))?;
            let mut stmt = self.conn.prepare(&format!(
                "SELECT DISTINCT {column} FROM {table} WHERE {column} IS NOT NULL AND TRIM({column}) != '' ORDER BY {column} ASC"
            ))?;
            let versions: Vec<String> = stmt
                .query_map([], |row| row.get(0))?
                .collect::<Result<Vec<_>, _>>()?;
            let distinct_versions_count = versions.len();
            Ok((
                VersionDiversitySummary {
                    table_name: table,
                    column_name: column,
                    row_count,
                    distinct_versions_count,
                    versions,
                },
                blank_count,
            ))
        };

        let (v_ce, blank_ce) = collect_versions("consent_events", "protocol_version")?;
        let (v_pp, blank_pp) = collect_versions("personal_profile", "consent_version")?;
        let (v_pe, blank_pe) = collect_versions("personal_entries", "activity_version")?;
        let (v_ds, blank_ds) = collect_versions("digital_sources", "extractor_version")?;
        let (v_runs, blank_runs) = collect_versions("runs", "scoring_version")?;
        let (v_pr, blank_pr) = collect_versions("professional_results", "import_consent_version")?;
        let (v_hd, blank_hd) = collect_versions("hmaa_drafts", "guide_version")?;

        // 10) Schema version: consent versions diversity
        let consent_ver_inspected = v_ce.row_count + v_pp.row_count;
        let consent_ver_blank = blank_ce + blank_pp;
        let consent_distinct_union: BTreeSet<&str> = v_ce
            .versions
            .iter()
            .chain(v_pp.versions.iter())
            .map(String::as_str)
            .collect();
        checks.push(StructuralIntegrityCheck {
            check_key: "ver_consent_versions_diversity",
            category: "schema_version",
            label: "Diversidade de versões de consentimento registradas",
            tables_inspected: vec!["consent_events", "personal_profile"],
            status: status_for(consent_ver_inspected, consent_ver_blank),
            inspected_count: consent_ver_inspected,
            finding_count: consent_ver_blank,
            detail: if consent_ver_inspected == 0 {
                "Nenhum registro de versão de consentimento disponível.".to_string()
            } else if consent_ver_blank == 0 {
                format!("{} versões distintas de consentimento observadas em {} registros (consent_events: {}, personal_profile: {}).", consent_distinct_union.len(), consent_ver_inspected, v_ce.distinct_versions_count, v_pp.distinct_versions_count)
            } else {
                format!("{consent_ver_blank} de {consent_ver_inspected} registros apresentam versão de consentimento vazia.")
            },
        });

        // 11) Schema version: activity, extractor, scoring, import & guide versions
        let schema_ver_inspected =
            v_pe.row_count + v_ds.row_count + v_runs.row_count + v_pr.row_count + v_hd.row_count;
        let schema_ver_blank = blank_pe + blank_ds + blank_runs + blank_pr + blank_hd;
        checks.push(StructuralIntegrityCheck {
            check_key: "ver_activity_and_extractor_versions",
            category: "schema_version",
            label: "Diversidade de versões de atividades, extratores e protocolos",
            tables_inspected: vec![
                "personal_entries",
                "digital_sources",
                "runs",
                "professional_results",
                "hmaa_drafts",
            ],
            status: status_for(schema_ver_inspected, schema_ver_blank),
            inspected_count: schema_ver_inspected,
            finding_count: schema_ver_blank,
            detail: if schema_ver_inspected == 0 {
                "Nenhum registro de atividade, extrator, execução, avaliação externa ou rascunho para inventário de versões.".to_string()
            } else if schema_ver_blank == 0 {
                format!("Versões válidas em todos os {schema_ver_inspected} registros (atividades: {}, extratores: {}, runs: {}, avaliações: {}, guias: {}).", v_pe.distinct_versions_count, v_ds.distinct_versions_count, v_runs.distinct_versions_count, v_pr.distinct_versions_count, v_hd.distinct_versions_count)
            } else {
                format!("{schema_ver_blank} de {schema_ver_inspected} registros possuem versão de atividade/extrator/protocolo vazia.")
            },
        });

        // 12) Privacy hygiene: explicit structural guarantee that alias and narrative were never queried
        let personal_entries_narrative_read = false;
        let personal_profile_alias_read = false;
        checks.push(StructuralIntegrityCheck {
            check_key: "priv_no_narrative_or_alias_queried",
            category: "privacy_hygiene",
            label: "Isolamento estrutural de campos sensíveis (alias e narrative não consultados)",
            tables_inspected: vec!["personal_profile", "personal_entries"],
            status: "ok",
            inspected_count: 2,
            finding_count: 0,
            detail: "Nenhuma coluna textual privada (personal_profile.alias ou personal_entries.narrative) foi consultada ou serializada nesta auditoria estrutural.".to_string(),
        });

        let version_diversity = vec![v_ce, v_pp, v_pe, v_ds, v_runs, v_pr, v_hd];
        let tables_covered = vec![
            "consent_events",
            "runs",
            "digital_sources",
            "personal_profile",
            "personal_entries",
            "research_sessions",
            "professional_results",
            "evidence_links",
            "hmaa_plan",
            "hmaa_events",
            "hmaa_sessions",
            "hmaa_drafts",
        ];
        let tables_covered_count = tables_covered.len();
        let total_checks = checks.len();
        let checks_ok = checks.iter().filter(|c| c.status == "ok").count();
        let checks_with_findings = checks.iter().filter(|c| c.status == "finding").count();
        let checks_not_applicable = checks
            .iter()
            .filter(|c| c.status == "not_applicable")
            .count();
        let total_findings_count: usize = checks.iter().map(|c| c.finding_count).sum();

        let schema = "hirs-ultra.evidence.structural-integrity-audit/v1";
        let hash_payload = StructuralIntegrityHashPayload {
            schema,
            tables_covered_count,
            tables_covered: &tables_covered,
            total_checks,
            checks_ok,
            checks_with_findings,
            checks_not_applicable,
            total_findings_count,
            personal_entries_narrative_read,
            personal_profile_alias_read,
            checks: &checks,
            version_diversity: &version_diversity,
        };
        let canonical_bytes =
            serde_json::to_vec(&hash_payload).map_err(|_| StoreError::Database)?;
        let structural_integrity_sha256 = sha256_hex(&canonical_bytes);

        Ok(StructuralIntegrityAudit {
            version: "1.0.0",
            schema,
            ontology_release: &ONTOLOGY["release"],
            generated_at,
            tables_covered_count,
            tables_covered,
            total_checks,
            checks_ok,
            checks_with_findings,
            checks_not_applicable,
            total_findings_count,
            personal_entries_narrative_read,
            personal_profile_alias_read,
            checks,
            version_diversity,
            structural_integrity_sha256,
            abstention: "Abstenção explícita de inferência conjunta: as verificações estruturais, referenciais, temporais e de diversidade de versões auditam exclusivamente a consistência técnica do banco local SQLCipher. Nenhum resultado desta auditoria implica confiabilidade psicométrica, validade clínica, índice composto de qualidade ou saúde, ranking, diagnóstico ou inferência conjunta entre domínios.",
        })
    }

    /// HIAC: purely descriptive ontological coverage map bridging the active Atlas
    /// perspectives (macrodomains) and nodes with evidence_links and the 12 consolidated domains.
    /// Never reads personal_entries.narrative or personal_profile.alias, and abstains from
    /// any psychometric score, trait inference, ranking, or clinical interpretation.
    pub fn evidence_atlas_domain_coverage(&self) -> Result<AtlasDomainCoverage, StoreError> {
        let profile = personal::profile(&self.conn)?
            .filter(|profile| profile.active)
            .ok_or(StoreError::ConsentRequired)?;
        let core = self.build_core_consolidated_domains()?;
        self.evidence_atlas_domain_coverage_from_core(
            profile.consent_version,
            profile.accepted_at,
            core.generated_at,
            &core.core_domains,
        )
    }

    fn evidence_atlas_domain_coverage_from_core(
        &self,
        consent_version: String,
        consent_accepted_at: String,
        generated_at: String,
        core_domains: &[ConsolidatedDomainManifest],
    ) -> Result<AtlasDomainCoverage, StoreError> {
        // Read metadata-only link pairs (node_id, method) from evidence_links.
        // Never touches personal_entries.narrative or personal_profile.alias.
        let mut links_by_node: BTreeMap<String, (usize, BTreeSet<String>)> = BTreeMap::new();
        let mut all_methods: BTreeSet<String> = BTreeSet::new();
        let mut total_evidence_links = 0usize;
        {
            let mut stmt = self
                .conn
                .prepare("SELECT node_id, method FROM evidence_links ORDER BY node_id, method")?;
            let rows = stmt.query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })?;
            for row in rows {
                let (node_id, method) = row?;
                total_evidence_links += 1;
                all_methods.insert(method.clone());
                let entry = links_by_node.entry(node_id).or_default();
                entry.0 += 1;
                entry.1.insert(method);
            }
        }

        let catalog = &*OPERATIONAL_CATALOG_INDEX;
        struct PerspAcc {
            label: String,
            total_nodes: usize,
            nodes_with_links: usize,
            nodes_without_links: usize,
            evidence_link_count: usize,
            distinct_methods: BTreeSet<String>,
        }
        let mut persp_acc: BTreeMap<String, PerspAcc> = catalog
            .macrodomain_labels
            .iter()
            .map(|(key, label)| {
                (
                    key.clone(),
                    PerspAcc {
                        label: label.clone(),
                        total_nodes: 0,
                        nodes_with_links: 0,
                        nodes_without_links: 0,
                        evidence_link_count: 0,
                        distinct_methods: BTreeSet::new(),
                    },
                )
            })
            .collect();

        let mut nodes: Vec<AtlasNodeCoverage> = Vec::with_capacity(catalog.active_elements.len());
        let mut nodes_with_links = 0usize;
        let mut nodes_without_links = 0usize;
        let mut perspectives_by_method: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
        let mut all_linked_perspectives: BTreeSet<String> = BTreeSet::new();

        for element in &catalog.active_elements {
            let perspective_key = element
                .macrodomains
                .first()
                .cloned()
                .unwrap_or_else(|| "sem_macrodominio".to_string());
            let (link_count, methods_vec) = match links_by_node.get(&element.node_id) {
                Some((count, methods)) => (*count, methods.iter().cloned().collect::<Vec<_>>()),
                None => (0, Vec::new()),
            };
            let has_links = link_count > 0;
            if has_links {
                nodes_with_links += 1;
                all_linked_perspectives.insert(perspective_key.clone());
                for m in &methods_vec {
                    perspectives_by_method
                        .entry(m.clone())
                        .or_default()
                        .insert(perspective_key.clone());
                }
            } else {
                nodes_without_links += 1;
            }

            let acc = persp_acc
                .entry(perspective_key.clone())
                .or_insert_with(|| PerspAcc {
                    label: perspective_key.clone(),
                    total_nodes: 0,
                    nodes_with_links: 0,
                    nodes_without_links: 0,
                    evidence_link_count: 0,
                    distinct_methods: BTreeSet::new(),
                });
            acc.total_nodes += 1;
            if has_links {
                acc.nodes_with_links += 1;
                acc.evidence_link_count += link_count;
                for m in &methods_vec {
                    acc.distinct_methods.insert(m.clone());
                }
            } else {
                acc.nodes_without_links += 1;
            }

            nodes.push(AtlasNodeCoverage {
                node_id: element.node_id.clone(),
                node_label: element.label.clone(),
                perspective_key,
                evidence_link_count: link_count,
                distinct_methods: methods_vec,
                has_links,
                coverage_status: if has_links {
                    "com_vinculos"
                } else {
                    "sem_vinculos"
                },
            });
        }

        // Build domain_bridge over all 12 core consolidated audit domains (sorted by domain_key).
        let mut domain_bridge: Vec<AtlasDomainBridgeEntry> = Vec::with_capacity(core_domains.len());
        let mut domains_by_perspective: BTreeMap<String, BTreeSet<&'static str>> = BTreeMap::new();

        for dom in core_domains {
            let covered_set: BTreeSet<String> = match dom.phase_code {
                "HIDS" => perspectives_by_method
                    .get("dpe")
                    .cloned()
                    .unwrap_or_default(),
                "HIPN" => perspectives_by_method
                    .get("caderno")
                    .cloned()
                    .unwrap_or_default(),
                "HIEA" => perspectives_by_method
                    .get("avaliacao_externa")
                    .cloned()
                    .unwrap_or_default(),
                "HISP" => perspectives_by_method
                    .get("sessao")
                    .cloned()
                    .unwrap_or_default(),
                "HICG" => BTreeSet::new(),
                _ => all_linked_perspectives.clone(),
            };
            for pkey in &covered_set {
                domains_by_perspective
                    .entry(pkey.clone())
                    .or_default()
                    .insert(dom.phase_code);
            }
            domain_bridge.push(AtlasDomainBridgeEntry {
                phase_code: dom.phase_code,
                domain_key: dom.domain_key,
                section_anchor: dom.section_anchor,
                record_count: dom.record_count,
                evidence_link_count: dom.evidence_link_count,
                covered_perspectives: covered_set.into_iter().collect(),
            });
        }

        let perspectives: Vec<AtlasPerspectiveCoverage> = persp_acc
            .into_iter()
            .filter(|(_, acc)| acc.total_nodes > 0)
            .map(|(key, acc)| {
                let related_domain_codes = domains_by_perspective
                    .get(&key)
                    .map(|set| set.iter().copied().collect())
                    .unwrap_or_default();
                AtlasPerspectiveCoverage {
                    perspective_key: key,
                    perspective_label: acc.label,
                    total_nodes: acc.total_nodes,
                    nodes_with_links: acc.nodes_with_links,
                    nodes_without_links: acc.nodes_without_links,
                    evidence_link_count: acc.evidence_link_count,
                    distinct_methods: acc.distinct_methods.into_iter().collect(),
                    related_domain_codes,
                }
            })
            .collect();

        let total_atlas_perspectives = perspectives.len();
        let perspectives_with_links = perspectives
            .iter()
            .filter(|p| p.nodes_with_links > 0)
            .count();
        let perspectives_without_links =
            total_atlas_perspectives.saturating_sub(perspectives_with_links);

        let summary = AtlasDomainCoverageSummary {
            total_atlas_perspectives,
            perspectives_with_links,
            perspectives_without_links,
            total_atlas_nodes: nodes.len(),
            nodes_with_links,
            nodes_without_links,
            total_evidence_links,
            distinct_source_methods_linked: all_methods.len(),
            consolidated_domains_total: core_domains.len(),
            consolidated_domains_with_records: core_domains
                .iter()
                .filter(|d| d.has_records)
                .count(),
        };

        let privacy_hygiene = AtlasCoveragePrivacyHygiene {
            personal_entries_narrative_read: false,
            personal_profile_alias_read: false,
        };

        let schema = "hirs-ultra.evidence.atlas-domain-coverage/v1";
        let abstention = "Abstenção explícita de inferência conjunta: as contagens de vínculos por perspectiva (macrodomínio), nós ontológicos vinculados ou sem vínculos e pontes entre os 12 domínios consolidados refletem exclusivamente a cobertura atual dos registros locais. Nenhum número neste mapa indica presença ou ausência de traço psicológico, intensidade, confiabilidade psicométrica, índice composto, ranking ou interpretação clínica.";

        let hash_payload = AtlasDomainCoverageHashPayload {
            schema,
            ontology_release: &ONTOLOGY["release"],
            summary: &summary,
            perspectives: &perspectives,
            nodes: &nodes,
            domain_bridge: &domain_bridge,
            privacy_hygiene: &privacy_hygiene,
            abstention,
        };
        let canonical_bytes =
            serde_json::to_vec(&hash_payload).map_err(|_| StoreError::Database)?;
        let atlas_coverage_sha256 = sha256_hex(&canonical_bytes);

        Ok(AtlasDomainCoverage {
            version: "1.0.0",
            schema,
            ontology_release: &ONTOLOGY["release"],
            generated_at,
            consent_version,
            consent_accepted_at,
            summary,
            perspectives,
            nodes,
            domain_bridge,
            privacy_hygiene,
            atlas_coverage_sha256,
            abstention,
        })
    }
}

struct CoreConsolidatedDossierData {
    generated_at: String,
    total_table_rows: usize,
    table_counts: Vec<ConsolidatedTableCount>,
    integrity_hygiene: ConsolidatedIntegrityHygiene,
    core_domains: Vec<ConsolidatedDomainManifest>,
    evidence_links_bounds: (Option<String>, Option<String>),
}

#[derive(Serialize)]
pub struct AtlasDomainCoverageSummary {
    total_atlas_perspectives: usize,
    perspectives_with_links: usize,
    perspectives_without_links: usize,
    total_atlas_nodes: usize,
    nodes_with_links: usize,
    nodes_without_links: usize,
    total_evidence_links: usize,
    distinct_source_methods_linked: usize,
    consolidated_domains_total: usize,
    consolidated_domains_with_records: usize,
}

#[derive(Serialize)]
pub struct AtlasPerspectiveCoverage {
    perspective_key: String,
    perspective_label: String,
    total_nodes: usize,
    nodes_with_links: usize,
    nodes_without_links: usize,
    evidence_link_count: usize,
    distinct_methods: Vec<String>,
    related_domain_codes: Vec<&'static str>,
}

#[derive(Serialize)]
pub struct AtlasNodeCoverage {
    node_id: String,
    node_label: String,
    perspective_key: String,
    evidence_link_count: usize,
    distinct_methods: Vec<String>,
    has_links: bool,
    coverage_status: &'static str,
}

#[derive(Serialize)]
pub struct AtlasDomainBridgeEntry {
    phase_code: &'static str,
    domain_key: &'static str,
    section_anchor: &'static str,
    record_count: usize,
    evidence_link_count: usize,
    covered_perspectives: Vec<String>,
}

#[derive(Serialize)]
pub struct AtlasCoveragePrivacyHygiene {
    personal_entries_narrative_read: bool,
    personal_profile_alias_read: bool,
}

#[derive(Serialize)]
struct AtlasDomainCoverageHashPayload<'a> {
    schema: &'static str,
    ontology_release: &'static Value,
    summary: &'a AtlasDomainCoverageSummary,
    perspectives: &'a [AtlasPerspectiveCoverage],
    nodes: &'a [AtlasNodeCoverage],
    domain_bridge: &'a [AtlasDomainBridgeEntry],
    privacy_hygiene: &'a AtlasCoveragePrivacyHygiene,
    abstention: &'static str,
}

#[derive(Serialize)]
pub struct AtlasDomainCoverage {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    generated_at: String,
    consent_version: String,
    consent_accepted_at: String,
    summary: AtlasDomainCoverageSummary,
    perspectives: Vec<AtlasPerspectiveCoverage>,
    nodes: Vec<AtlasNodeCoverage>,
    domain_bridge: Vec<AtlasDomainBridgeEntry>,
    privacy_hygiene: AtlasCoveragePrivacyHygiene,
    atlas_coverage_sha256: String,
    abstention: &'static str,
}

fn personal_entry_alignment_label(code: &str) -> &'static str {
    match code {
        "consentimento_anterior" => "Consentimento anterior",
        "consentimento_vigente" => "Consentimento vigente",
        _ => "Outro alinhamento",
    }
}

fn personal_entry_activity_label(activity_id: &str) -> &str {
    match activity_id {
        "contextos" => "Autorreflexão sobre contextos",
        "diario" => "Diário de pesquisa",
        "trajetoria" => "Entrevista autobiográfica",
        other => other,
    }
}

#[derive(Serialize)]
pub struct InvestigationPlansAudit {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    consent_version: String,
    consent_accepted_at: String,
    inference: &'static str,
    independence: &'static str,
    stopping_policy: &'static str,
    summary: InvestigationPlansAuditSummary,
    by_protocol: Vec<InvestigationProtocolSummary>,
    plans: Vec<RecordedInvestigationPlanEntry>,
    sessions: Vec<RecordedGuidedSessionEntry>,
}

#[derive(Serialize)]
struct InvestigationPlansAuditSummary {
    recorded_plans: usize,
    authorized_plans: usize,
    awaiting_authorization_plans: usize,
    guided_sessions_total: usize,
    active_sessions: usize,
    completed_sessions: usize,
    stopped_sessions: usize,
    distinct_protocols: usize,
    contextual_reuse_count: usize,
    evidence_links_total: usize,
    documented_indicator_gaps: usize,
    adaptive_stopping_computed: usize,
    clinical_recommendations_computed: usize,
    abstention_reason: &'static str,
}

#[derive(Serialize)]
struct InvestigationProtocolSummary {
    protocol_id: String,
    protocol_label: String,
    plans_count: usize,
    sessions_count: usize,
    active_sessions: usize,
    completed_sessions: usize,
    stopped_sessions: usize,
    contextual_reuse_count: usize,
    evidence_links_count: usize,
    earliest_date: Option<String>,
    latest_date: Option<String>,
}

#[derive(Serialize)]
struct RecordedInvestigationPlanEntry {
    id: String,
    plan_source: &'static str,
    title: String,
    protocol_id: String,
    protocol_label: String,
    authorization_state: &'static str,
    consent_active: bool,
    status: String,
    protocol_count: usize,
    session_count: usize,
    budget_minutes: Option<u16>,
    budget_effort: Option<u16>,
    depth_level: Option<u8>,
    temporality_mode: Option<String>,
    declared_context: Option<String>,
    objective_declared: bool,
    created_at: String,
    updated_at: String,
}

#[derive(Serialize)]
struct RecordedGuidedSessionEntry {
    id: String,
    session_source: &'static str,
    protocol_id: String,
    protocol_label: String,
    scope_id: Option<String>,
    status: &'static str,
    authorization_state: &'static str,
    contextual_reuse: bool,
    has_draft: bool,
    evidence_links_count: usize,
    started_at: String,
    ended_at: Option<String>,
    declared_context: Option<String>,
}

#[derive(Serialize)]
pub struct ExternalAssessmentsAudit {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    curation_version: &'static Value,
    lineage_version: &'static Value,
    consent_version: String,
    consent_accepted_at: String,
    inference: &'static str,
    independence: &'static str,
    normative_policy: &'static str,
    summary: ExternalAssessmentsAuditSummary,
    by_instrument: Vec<ExternalInstrumentAggregateEntry>,
    recorded_assessments: Vec<RecordedExternalAssessmentEntry>,
    catalog_curation: Vec<CatalogCurationAuditEntry>,
}

#[derive(Serialize)]
struct ExternalAssessmentsAuditSummary {
    recorded_assessments: usize,
    distinct_instruments: usize,
    dated_assessments: usize,
    undated_assessments: usize,
    linked_assessments: usize,
    unlinked_assessments: usize,
    assessments_with_reference: usize,
    assessments_with_document_hash: usize,
    total_external_evidence_links: usize,
    catalog_curation_candidates: usize,
    catalog_lineage_identities: usize,
    catalog_lineage_records: usize,
    normative_conversions_computed: usize,
}

#[derive(Serialize)]
struct ExternalAssessmentLinkedNode {
    node_id: String,
    label: String,
}

#[derive(Serialize)]
struct RecordedExternalAssessmentEntry {
    id: String,
    instrument: String,
    edition: String,
    measure: String,
    reported_value: f64,
    unit: String,
    assessed_on: String,
    professional_reference: String,
    document_sha256: Option<String>,
    imported_at: String,
    provenance: &'static str,
    linked_nodes: Vec<ExternalAssessmentLinkedNode>,
    date_status: &'static str,
    linkage_status: &'static str,
}

#[derive(Serialize)]
struct ExternalInstrumentAggregateEntry {
    instrument: String,
    records_count: usize,
    dated_records: usize,
    linked_records: usize,
    distinct_nodes_linked: usize,
    earliest_date: Option<String>,
    latest_date: Option<String>,
    note: &'static str,
}

#[derive(Serialize)]
struct CatalogCurationAuditEntry {
    instrument_id: String,
    name: String,
    rights: String,
    edition_match: String,
    scoring: String,
    validation: String,
    regulatory: String,
    linked_construct_count: usize,
    lineage_canonical_id: Option<String>,
    lineage_relation: Option<String>,
    curation_status: &'static str,
}

#[cfg(test)]
mod provenance_hash_tests {
    use super::{
        ArchivalComponentDigest, ArchivalManifestHashPayload, ArchivalPrivacyGuarantees,
        ConsolidatedDomainDigestRef, ConsolidatedDomainHashPayload, ConsolidatedIntegrityHygiene,
        ConsolidatedMasterHashPayload, ConsolidatedTableCountRef, sha256_hex,
    };

    #[test]
    fn sha256_matches_standard_nist_vectors() {
        assert_eq!(
            sha256_hex(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn consolidated_dossier_canonical_hash_vector_matches_python_verifier() {
        let d1 = ConsolidatedDomainHashPayload {
            domain_key: "registros-pessoais",
            phase_code: "HIPN",
            label: "Registros pessoais e autorreflexões",
            section_anchor: "#registros-pessoais",
            tables: &["personal_entries"],
            record_count: 2,
            evidence_link_count: 1,
            revoked_or_inactive_count: 0,
            earliest_recorded_at: Some("2026-12-20T10:00:00Z"),
            latest_recorded_at: Some("2026-12-21T15:30:00Z"),
            has_records: true,
            redacted_fields: &["personal_entries.narrative", "personal_profile.alias"],
            source_audit_sha256: None,
        };
        let h1 = sha256_hex(&serde_json::to_vec(&d1).expect("serialize d1"));
        assert_eq!(
            h1,
            "29cda10167d344e21653529f64d82f252f582ea6a9d425c171bb092b6abff447"
        );

        let audit_sha = "a".repeat(64);
        let d2 = ConsolidatedDomainHashPayload {
            domain_key: "governanca-consentimento",
            phase_code: "HICG",
            label: "Governança de consentimento e revogações",
            section_anchor: "#governanca-consentimento",
            tables: &["consent_events"],
            record_count: 1,
            evidence_link_count: 0,
            revoked_or_inactive_count: 0,
            earliest_recorded_at: Some("2026-12-20T09:00:00Z"),
            latest_recorded_at: None,
            has_records: true,
            redacted_fields: &["personal_profile.alias"],
            source_audit_sha256: Some(audit_sha.as_str()),
        };
        let h2 = sha256_hex(&serde_json::to_vec(&d2).expect("serialize d2"));
        assert_eq!(
            h2,
            "3a27f705970c8af517efb61713ce32763bd5c515bf4aa47be674e3493f556297"
        );

        let hisi_sha = "b".repeat(64);
        let d3 = ConsolidatedDomainHashPayload {
            domain_key: "integridade-estrutural",
            phase_code: "HISI",
            label: "Integridade estrutural, proveniência referencial e coerência temporal",
            section_anchor: "integridade-estrutural",
            tables: &[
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
            ],
            record_count: 12,
            evidence_link_count: 1,
            revoked_or_inactive_count: 0,
            earliest_recorded_at: None,
            latest_recorded_at: None,
            has_records: true,
            redacted_fields: &["personal_entries.narrative", "personal_profile.alias"],
            source_audit_sha256: Some(hisi_sha.as_str()),
        };
        let h3 = sha256_hex(&serde_json::to_vec(&d3).expect("serialize d3"));
        assert_eq!(
            h3,
            "66ff883be940cd0193f2e321d5638e67a88e182370b3daebcc089bd00450dd91"
        );

        let hiac_sha = "c".repeat(64);
        let d4 = ConsolidatedDomainHashPayload {
            domain_key: "cobertura-atlas-dominios",
            phase_code: "HIAC",
            label: "Mapa descritivo de cobertura ontológica Atlas ↔ 12 domínios",
            section_anchor: "cobertura-atlas-dominios",
            tables: &["evidence_links"],
            record_count: 4509,
            evidence_link_count: 1,
            revoked_or_inactive_count: 0,
            earliest_recorded_at: Some("2026-12-20T10:00:00Z"),
            latest_recorded_at: Some("2026-12-21T15:30:00Z"),
            has_records: true,
            redacted_fields: &["personal_entries.narrative", "personal_profile.alias"],
            source_audit_sha256: Some(hiac_sha.as_str()),
        };
        let h4 = sha256_hex(&serde_json::to_vec(&d4).expect("serialize d4"));
        assert_eq!(
            h4,
            "c0d98a4845660a6bae42cfcb9a930dedace612e4568518038dabda991d35b443"
        );

        let hiat_projection_sha = "d".repeat(64);
        let d5 = ConsolidatedDomainHashPayload {
            domain_key: "conformidade-cientifica",
            phase_code: "HIAT",
            label: "Atestado descritivo de conformidade científica",
            section_anchor: "conformidade-cientifica",
            tables: &[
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
            ],
            record_count: 7,
            evidence_link_count: 6,
            revoked_or_inactive_count: 0,
            earliest_recorded_at: None,
            latest_recorded_at: None,
            has_records: true,
            redacted_fields: &["personal_entries.narrative", "personal_profile.alias"],
            source_audit_sha256: Some(hiat_projection_sha.as_str()),
        };
        let h5 = sha256_hex(&serde_json::to_vec(&d5).expect("serialize d5"));
        assert_eq!(
            h5,
            "297044ad7eafdd46ac37a135182e79880b6cb3fc6cafacc943c6be951fcbb108"
        );
        let domain_refs = [
            ConsolidatedDomainDigestRef {
                domain_key: "registros-pessoais",
                domain_sha256: h1.as_str(),
            },
            ConsolidatedDomainDigestRef {
                domain_key: "governanca-consentimento",
                domain_sha256: h2.as_str(),
            },
            ConsolidatedDomainDigestRef {
                domain_key: "integridade-estrutural",
                domain_sha256: h3.as_str(),
            },
            ConsolidatedDomainDigestRef {
                domain_key: "cobertura-atlas-dominios",
                domain_sha256: h4.as_str(),
            },
            ConsolidatedDomainDigestRef {
                domain_key: "conformidade-cientifica",
                domain_sha256: h5.as_str(),
            },
        ];
        let table_refs = [
            ConsolidatedTableCountRef {
                table_name: "consent_events",
                row_count: 1,
            },
            ConsolidatedTableCountRef {
                table_name: "personal_entries",
                row_count: 2,
            },
        ];
        let hygiene = ConsolidatedIntegrityHygiene {
            active_consent_events: 1,
            revoked_consent_events: 0,
            evidence_links_total: 1,
            orphan_evidence_links_count: 0,
            personal_entries_narrative_exposed: false,
            personal_profile_alias_exposed: false,
        };
        let master = ConsolidatedMasterHashPayload {
            schema: "hirs-ultra.evidence.consolidated-dossier/v1",
            domains: &domain_refs,
            table_counts: &table_refs,
            integrity_hygiene: &hygiene,
        };
        let hm = sha256_hex(&serde_json::to_vec(&master).expect("serialize master"));
        assert_eq!(
            hm,
            "bae66db77ba2171b6fc588dd16ee5f931e0dc127de97f6861472a45a160ea9bc"
        );
    }

    #[test]
    fn archival_dossier_manifest_canonical_hash_vector_matches_python_verifier() {
        let master_sha = "bae66db77ba2171b6fc588dd16ee5f931e0dc127de97f6861472a45a160ea9bc";
        let component_digests = vec![
            ArchivalComponentDigest {
                component_key: "consolidated_dossier_master",
                phase_code: "HICP",
                sha256: master_sha.to_string(),
            },
            ArchivalComponentDigest {
                component_key: "hicg_governance",
                phase_code: "HICG",
                sha256: "a".repeat(64),
            },
            ArchivalComponentDigest {
                component_key: "hisi_structural_integrity",
                phase_code: "HISI",
                sha256: "b".repeat(64),
            },
            ArchivalComponentDigest {
                component_key: "hiac_atlas_coverage",
                phase_code: "HIAC",
                sha256: "c".repeat(64),
            },
        ];
        let table_refs = [
            ConsolidatedTableCountRef {
                table_name: "consent_events",
                row_count: 1,
            },
            ConsolidatedTableCountRef {
                table_name: "personal_entries",
                row_count: 2,
            },
        ];
        let domain_refs = [
            ConsolidatedDomainDigestRef {
                domain_key: "registros-pessoais",
                domain_sha256: "29cda10167d344e21653529f64d82f252f582ea6a9d425c171bb092b6abff447",
            },
            ConsolidatedDomainDigestRef {
                domain_key: "governanca-consentimento",
                domain_sha256: "3a27f705970c8af517efb61713ce32763bd5c515bf4aa47be674e3493f556297",
            },
            ConsolidatedDomainDigestRef {
                domain_key: "integridade-estrutural",
                domain_sha256: "66ff883be940cd0193f2e321d5638e67a88e182370b3daebcc089bd00450dd91",
            },
            ConsolidatedDomainDigestRef {
                domain_key: "cobertura-atlas-dominios",
                domain_sha256: "c0d98a4845660a6bae42cfcb9a930dedace612e4568518038dabda991d35b443",
            },
            ConsolidatedDomainDigestRef {
                domain_key: "conformidade-cientifica",
                domain_sha256: "297044ad7eafdd46ac37a135182e79880b6cb3fc6cafacc943c6be951fcbb108",
            },
        ];
        let privacy = ArchivalPrivacyGuarantees {
            personal_entries_narrative_read: false,
            personal_profile_alias_read: false,
            redacted_fields: vec!["personal_entries.narrative", "personal_profile.alias"],
        };
        let payload = ArchivalManifestHashPayload {
            schema: "hirs-ultra.evidence.archival-dossier-manifest/v1",
            version: "1.0.0",
            total_domains: 5,
            populated_domains: 5,
            empty_domains: 0,
            total_tables: 2,
            master_sha256: master_sha,
            component_digests: &component_digests,
            table_counts: &table_refs,
            domains: &domain_refs,
            privacy_guarantees: &privacy,
        };
        let digest =
            sha256_hex(&serde_json::to_vec(&payload).expect("serialize archival manifest"));
        assert_eq!(
            digest,
            "fa7c440577f807ce4a3b8cd231340a3ee78a348de242dd50730bf9c4792b5cbd"
        );
    }

    #[test]
    fn hiat_domain_projection_canonical_vector_matches_python_verifier_and_is_non_circular() {
        let mut counts = std::collections::BTreeMap::new();
        counts.insert("component_digests_count".to_string(), 4usize);
        counts.insert("domains_total".to_string(), 13usize);
        counts.insert("domains_populated".to_string(), 13usize);
        counts.insert("domains_empty".to_string(), 0usize);
        counts.insert("manifest_dossier_hash_match".to_string(), 1usize);
        let attestation = super::ComplianceAttestation {
            schema: "hirs-ultra.analysis.compliance-attestation/v1",
            version: "1.0.0",
            generated_at: "2026-12-28T00:00:00Z".to_string(),
            scope_notice: "escopo",
            abstention_statement: "abstenção",
            source_digests: super::ComplianceAttestationSourceDigests {
                master_sha256: "f".repeat(64),
                manifest_sha256: "e".repeat(64),
                governance_sha256: "a".repeat(64),
                structural_integrity_sha256: "b".repeat(64),
                atlas_coverage_sha256: "c".repeat(64),
            },
            summary: super::ComplianceAttestationSummary {
                total_invariants: 7,
                met_count: 6,
                pending_count: 0,
                descriptive_observation_count: 1,
                all_required_invariants_met: true,
            },
            invariants: vec![super::ComplianceInvariantItem {
                invariant_id: "multidomain_cryptographic_completeness",
                title_pt: "Completude criptográfica multidomínio (HICP/HIAE)",
                status: "atendido",
                required: true,
                evidence_summary_pt: "13 domínios.".to_string(),
                observed_counts: counts,
            }],
            private_fields_excluded: vec!["personal_entries.narrative", "personal_profile.alias"],
            integrity: super::ComplianceAttestationIntegrity {
                hash_algorithm: "sha256",
                canonicalization: "rfc8785_sorted_keys_utf8",
                attestation_sha256: "d".repeat(64),
            },
        };
        // Projeção da visão de 13 domínios reescrita para a visão de 14 domínios.
        let projection =
            super::Store::compliance_domain_projection(&attestation, Some((14, 14, 0)));
        let value = serde_json::to_value(&projection).expect("to_value");
        let bytes = serde_json::to_vec(&value).expect("to_vec");
        assert_eq!(
            sha256_hex(&bytes),
            "4c51b92dce1ed236c83c4a6289016b0174f5019d866e6ef7dd7efc589f80e0ef"
        );
        let text = String::from_utf8(bytes).expect("utf8");
        assert!(!text.contains(&"f".repeat(64)));
        assert!(!text.contains("source_digests"));
        assert!(!text.contains("generated_at"));
        assert!(!text.contains("attestation_sha256"));

        // A mesma projeção obtida de um atestado já na visão de 14 domínios (sem reescrita) é idêntica.
        let mut live = attestation.clone();
        live.invariants[0]
            .observed_counts
            .insert("domains_total".to_string(), 14);
        live.invariants[0]
            .observed_counts
            .insert("domains_populated".to_string(), 14);
        live.source_digests.master_sha256 = "1".repeat(64);
        let live_projection = super::Store::compliance_domain_projection(&live, None);
        let live_bytes =
            serde_json::to_vec(&serde_json::to_value(&live_projection).expect("to_value"))
                .expect("to_vec");
        assert_eq!(
            sha256_hex(&live_bytes),
            "4c51b92dce1ed236c83c4a6289016b0174f5019d866e6ef7dd7efc589f80e0ef"
        );
    }

    #[test]
    fn compliance_attestation_canonical_sorted_keys_vector_is_deterministic() {
        let mut counts = std::collections::BTreeMap::new();
        counts.insert("z_count".to_string(), 2usize);
        counts.insert("a_count".to_string(), 1usize);
        let item = super::ComplianceInvariantItem {
            invariant_id: "zero_pii_exposure_contract",
            title_pt: "Contrato estrutural de exclusão de PII",
            status: "atendido",
            required: true,
            evidence_summary_pt: "Sem exposição de PII.".to_string(),
            observed_counts: counts,
        };
        let canonical_value = serde_json::to_value(&item).expect("to_value");
        let canonical_bytes = serde_json::to_vec(&canonical_value).expect("to_vec");
        let canonical_str = String::from_utf8(canonical_bytes.clone()).expect("utf8");
        assert_eq!(
            canonical_str,
            r#"{"evidence_summary_pt":"Sem exposição de PII.","invariant_id":"zero_pii_exposure_contract","observed_counts":{"a_count":1,"z_count":2},"required":true,"status":"atendido","title_pt":"Contrato estrutural de exclusão de PII"}"#
        );
        let digest = sha256_hex(&canonical_bytes);
        assert_eq!(digest.len(), 64);
        assert_eq!(digest, sha256_hex(canonical_str.as_bytes()));
    }

    #[test]
    fn reproducibility_bundle_canonical_sorted_keys_vector_is_deterministic() {
        let entry = super::ReproducibilitySchemaEntry {
            schema_id: "hirs-ultra.analysis.reproducibility-bundle/v1",
            category: "bundle",
            canonical_hash_field: Some("integrity.bundle_sha256"),
            pii_policy: "zero_pii_descriptive_only",
            description_pt: "Pacote portátil de reprodutibilidade científica.",
        };
        let canonical = serde_json::to_value(&entry).expect("to_value");
        let bytes = serde_json::to_vec(&canonical).expect("to_vec");
        let text = String::from_utf8(bytes.clone()).expect("utf8");
        assert_eq!(
            text,
            r#"{"canonical_hash_field":"integrity.bundle_sha256","category":"bundle","description_pt":"Pacote portátil de reprodutibilidade científica.","pii_policy":"zero_pii_descriptive_only","schema_id":"hirs-ultra.analysis.reproducibility-bundle/v1"}"#
        );
        assert_eq!(sha256_hex(&bytes).len(), 64);
    }
}

fn digital_source_status_label(code: &str) -> &str {
    match code {
        "ativa" => "Ativa",
        "indisponivel" => "Indisponível",
        "revogada" => "Revogada",
        other => other,
    }
}

fn digital_source_channel_label(code: &str) -> &str {
    match code {
        "arquivo_csv" => "Arquivo CSV",
        "arquivo_json" => "Arquivo JSON",
        "arquivo_txt" => "Arquivo TXT",
        "texto_colado" => "Texto colado",
        other => other,
    }
}

fn digital_source_context_label(code: &str) -> &str {
    match code {
        "cotidiano" => "Cotidiano",
        "estudo" => "Estudo",
        "sem_contexto" => "Sem contexto declarado",
        "trabalho" => "Trabalho",
        other => other,
    }
}

fn digital_source_theme_label(code: &str) -> &str {
    match code {
        "aprendizagem" => "Aprendizagem",
        "comunicacao" => "Comunicação",
        "projeto" => "Projeto",
        "rotina" => "Rotina",
        "sem_tema" => "Sem tema declarado",
        other => other,
    }
}

#[derive(Serialize)]
pub struct DigitalSourcesAudit {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    consent_version: String,
    consent_accepted_at: String,
    generated_at: String,
    inference: &'static str,
    independence: &'static str,
    epistemic_limits: DigitalSourcesEpistemicLimits,
    summary: DigitalSourcesAuditSummary,
    by_status: Vec<DigitalSourcesBreakdownEntry>,
    by_channel: Vec<DigitalSourcesBreakdownEntry>,
    by_context: Vec<DigitalSourcesBreakdownEntry>,
    by_theme: Vec<DigitalSourcesBreakdownEntry>,
    by_extractor_version: Vec<DigitalSourcesBreakdownEntry>,
    by_consent_version: Vec<DigitalSourcesBreakdownEntry>,
    inventory: Vec<DigitalSourceAuditEntry>,
}

#[derive(Serialize)]
struct DigitalSourcesEpistemicLimits {
    abstention_statement: &'static str,
    personality_inference_computed: usize,
    sentiment_inference_computed: usize,
    lexical_scores_computed: usize,
    raw_text_exposed: usize,
    ranking_computed: usize,
}

#[derive(Serialize)]
struct DigitalSourcesAuditSummary {
    total_sources: usize,
    active_sources: usize,
    unavailable_sources: usize,
    revoked_sources: usize,
    linked_sources: usize,
    unlinked_sources: usize,
    total_evidence_links: usize,
    distinct_channels: usize,
    distinct_extractors: usize,
    distinct_consent_versions: usize,
    total_characters: i64,
    total_words: i64,
    total_distinct_words: i64,
    total_nonempty_lines: i64,
    total_document_units: i64,
}

#[derive(Serialize)]
struct DigitalSourcesBreakdownEntry {
    code: String,
    label: String,
    count: usize,
}

#[derive(Serialize)]
struct DigitalSourceAuditEntry {
    id: String,
    status: &'static str,
    channel: String,
    context: Option<String>,
    theme: Option<String>,
    consent_version: String,
    extractor_version: String,
    recorded_at: String,
    revoked_at: Option<String>,
    missing_reason: Option<String>,
    characters: Option<i64>,
    words: Option<i64>,
    distinct_words: Option<i64>,
    nonempty_lines: Option<i64>,
    document_units: Option<i64>,
    linked_evidence_count: usize,
    linked_targets: Vec<String>,
}

#[derive(Serialize)]
pub struct PersonalEntriesAudit {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    generated_at: String,
    inference: &'static str,
    independence: &'static str,
    epistemic_limits: PersonalEntriesEpistemicLimits,
    profile_state: PersonalEntriesProfileState,
    summary: PersonalEntriesAuditSummary,
    by_consent_alignment: Vec<PersonalEntriesBreakdownEntry>,
    by_activity: Vec<PersonalEntriesBreakdownEntry>,
    by_activity_version: Vec<PersonalEntriesBreakdownEntry>,
    by_context: Vec<PersonalEntriesBreakdownEntry>,
    by_consent_version: Vec<PersonalEntriesBreakdownEntry>,
    inventory: Vec<PersonalEntryAuditItem>,
}

#[derive(Serialize)]
struct PersonalEntriesEpistemicLimits {
    abstention_statement: &'static str,
    narrative_text_exposed: usize,
    alias_exposed: usize,
    personality_inference_computed: usize,
    sentiment_inference_computed: usize,
    clinical_inference_computed: usize,
    ranking_computed: usize,
}

#[derive(Serialize)]
struct PersonalEntriesProfileState {
    active_consent_version: String,
    active_consent_accepted_at: String,
    consent_active: bool,
}

#[derive(Serialize)]
struct PersonalEntriesAuditSummary {
    total_entries: usize,
    active_consent_entries: usize,
    prior_consent_entries: usize,
    linked_entries: usize,
    unlinked_entries: usize,
    total_evidence_links: usize,
    distinct_activities: usize,
    distinct_activity_versions: usize,
    distinct_contexts: usize,
    distinct_consent_versions: usize,
}

#[derive(Serialize)]
struct PersonalEntriesBreakdownEntry {
    code: String,
    label: String,
    count: usize,
}

#[derive(Serialize)]
struct PersonalEntryAuditItem {
    id: String,
    activity_id: String,
    activity_version: String,
    context: Option<String>,
    consent_version: String,
    consent_accepted_at: String,
    consent_alignment: &'static str,
    recorded_at: String,
    linked_evidence_count: usize,
    linked_targets: Vec<String>,
}

#[derive(Serialize)]
struct ConsolidatedDomainHashPayload<'a> {
    domain_key: &'a str,
    phase_code: &'a str,
    label: &'a str,
    section_anchor: &'a str,
    tables: &'a [&'a str],
    record_count: usize,
    evidence_link_count: usize,
    revoked_or_inactive_count: usize,
    earliest_recorded_at: Option<&'a str>,
    latest_recorded_at: Option<&'a str>,
    has_records: bool,
    redacted_fields: &'a [&'a str],
    source_audit_sha256: Option<&'a str>,
}

#[derive(Serialize)]
struct ConsolidatedDomainDigestRef<'a> {
    domain_key: &'a str,
    domain_sha256: &'a str,
}

#[derive(Serialize)]
struct ConsolidatedTableCountRef<'a> {
    table_name: &'a str,
    row_count: usize,
}

#[derive(Serialize)]
struct ConsolidatedMasterHashPayload<'a> {
    schema: &'static str,
    domains: &'a [ConsolidatedDomainDigestRef<'a>],
    table_counts: &'a [ConsolidatedTableCountRef<'a>],
    integrity_hygiene: &'a ConsolidatedIntegrityHygiene,
}

#[derive(Clone, Serialize)]
pub struct ConsolidatedTableCount {
    table_name: &'static str,
    row_count: usize,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct ConsolidatedIntegrityHygiene {
    active_consent_events: usize,
    revoked_consent_events: usize,
    evidence_links_total: usize,
    orphan_evidence_links_count: usize,
    personal_entries_narrative_exposed: bool,
    personal_profile_alias_exposed: bool,
}

#[derive(Deserialize)]
pub struct ConsolidatedDossierProvenanceInput {
    source_schema: Option<String>,
    master_sha256: Option<String>,
    generated_at: Option<String>,
}

#[derive(Deserialize)]
pub struct ConsolidatedTableCountInput {
    table_name: String,
    row_count: usize,
}

#[derive(Deserialize)]
pub struct ConsolidatedDomainManifestInput {
    domain_key: String,
    phase_code: String,
    label: String,
    section_anchor: String,
    tables: Vec<String>,
    record_count: usize,
    evidence_link_count: usize,
    revoked_or_inactive_count: usize,
    earliest_recorded_at: Option<String>,
    latest_recorded_at: Option<String>,
    has_records: bool,
    redacted_fields: Vec<String>,
    #[serde(default)]
    source_audit_sha256: Option<String>,
    domain_sha256: String,
}

#[derive(Deserialize)]
pub struct ConsolidatedDossierSnapshotInput {
    schema: String,
    #[serde(default)]
    generated_at: Option<String>,
    #[serde(default)]
    master_sha256: Option<String>,
    #[serde(default)]
    provenance: Option<ConsolidatedDossierProvenanceInput>,
    table_counts: Vec<ConsolidatedTableCountInput>,
    integrity_hygiene: ConsolidatedIntegrityHygiene,
    domains: Vec<ConsolidatedDomainManifestInput>,
}

#[derive(Serialize)]
pub struct ConsolidatedDomainVerificationDiff {
    domain_key: String,
    phase_code: String,
    label: String,
    section_anchor: String,
    status: &'static str,
    snapshot_present: bool,
    live_present: bool,
    claimed_domain_sha256: Option<String>,
    recomputed_domain_sha256: Option<String>,
    live_domain_sha256: Option<String>,
    domain_sha256_valid: Option<bool>,
    domain_sha256_matches_live: bool,
    source_audit_sha256_changed: bool,
    snapshot_record_count: Option<usize>,
    live_record_count: Option<usize>,
    record_count_delta: i64,
    snapshot_evidence_link_count: Option<usize>,
    live_evidence_link_count: Option<usize>,
    evidence_link_count_delta: i64,
    snapshot_revoked_or_inactive_count: Option<usize>,
    live_revoked_or_inactive_count: Option<usize>,
    revoked_or_inactive_count_delta: i64,
}

#[derive(Serialize)]
pub struct ConsolidatedTableVerificationDiff {
    table_name: String,
    snapshot_row_count: Option<usize>,
    live_row_count: Option<usize>,
    row_delta: i64,
    changed: bool,
}

#[derive(Serialize)]
pub struct ConsolidatedHygieneVerificationDiff {
    active_consent_events_delta: i64,
    revoked_consent_events_delta: i64,
    evidence_links_total_delta: i64,
    orphan_evidence_links_delta: i64,
    snapshot_privacy_guards_intact: bool,
    live_privacy_guards_intact: bool,
    changed: bool,
}

#[derive(Serialize)]
pub struct ConsolidatedDossierVerification {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    verified_at: String,
    snapshot_schema: String,
    snapshot_generated_at: Option<String>,
    claimed_master_sha256: String,
    recomputed_master_sha256: String,
    live_master_sha256: String,
    master_sha256_valid: bool,
    all_domain_hashes_valid: bool,
    privacy_guards_intact: bool,
    self_integrity_valid: bool,
    matches_live_master_sha256: bool,
    duplicate_domain_keys: Vec<String>,
    duplicate_table_names: Vec<String>,
    snapshot_domain_count: usize,
    live_domain_count: usize,
    snapshot_table_count: usize,
    live_table_count: usize,
    domains_unchanged_count: usize,
    domains_modified_count: usize,
    domains_added_in_live_count: usize,
    domains_missing_from_live_count: usize,
    tables_unchanged_count: usize,
    tables_modified_count: usize,
    domain_diffs: Vec<ConsolidatedDomainVerificationDiff>,
    table_diffs: Vec<ConsolidatedTableVerificationDiff>,
    hygiene_diff: ConsolidatedHygieneVerificationDiff,
    abstention: &'static str,
}

#[derive(Clone, Serialize)]
pub struct ConsolidatedDomainManifest {
    domain_key: &'static str,
    phase_code: &'static str,
    label: &'static str,
    section_anchor: &'static str,
    tables: Vec<&'static str>,
    record_count: usize,
    evidence_link_count: usize,
    revoked_or_inactive_count: usize,
    earliest_recorded_at: Option<String>,
    latest_recorded_at: Option<String>,
    has_records: bool,
    redacted_fields: Vec<&'static str>,
    source_audit_sha256: Option<String>,
    domain_sha256: String,
}

#[derive(Clone, Serialize)]
pub struct ConsolidatedDossier {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    generated_at: String,
    total_domains: usize,
    populated_domains: usize,
    empty_domains: usize,
    total_table_rows: usize,
    table_counts: Vec<ConsolidatedTableCount>,
    integrity_hygiene: ConsolidatedIntegrityHygiene,
    domains: Vec<ConsolidatedDomainManifest>,
    master_sha256: String,
    abstention: &'static str,
}

#[derive(Clone, Serialize)]
pub struct ArchivalComponentDigest {
    component_key: &'static str,
    phase_code: &'static str,
    sha256: String,
}

#[derive(Clone, Serialize)]
pub struct ArchivalPrivacyGuarantees {
    personal_entries_narrative_read: bool,
    personal_profile_alias_read: bool,
    redacted_fields: Vec<&'static str>,
}

#[derive(Serialize)]
struct ArchivalManifestHashPayload<'a> {
    schema: &'static str,
    version: &'static str,
    total_domains: usize,
    populated_domains: usize,
    empty_domains: usize,
    total_tables: usize,
    master_sha256: &'a str,
    component_digests: &'a [ArchivalComponentDigest],
    table_counts: &'a [ConsolidatedTableCountRef<'a>],
    domains: &'a [ConsolidatedDomainDigestRef<'a>],
    privacy_guarantees: &'a ArchivalPrivacyGuarantees,
}

#[derive(Clone, Serialize)]
pub struct ArchivalDossierManifest {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    generated_at: String,
    total_domains: usize,
    populated_domains: usize,
    empty_domains: usize,
    total_tables: usize,
    master_sha256: String,
    component_digests: Vec<ArchivalComponentDigest>,
    table_counts: Vec<ConsolidatedTableCount>,
    integrity_hygiene: ConsolidatedIntegrityHygiene,
    domains: Vec<ConsolidatedDomainManifest>,
    privacy_guarantees: ArchivalPrivacyGuarantees,
    manifest_sha256: String,
    abstention: &'static str,
}

#[derive(Clone, Serialize)]
pub struct ReproducibilitySchemaEntry {
    schema_id: &'static str,
    category: &'static str,
    canonical_hash_field: Option<&'static str>,
    pii_policy: &'static str,
    description_pt: &'static str,
}

#[derive(Clone, Serialize)]
pub struct ReproducibilityIntegrityCrossCheck {
    manifest_matches_dossier_sha256: bool,
    domain_count: usize,
    table_count: usize,
    schema_registry_count: usize,
    private_fields_excluded: Vec<&'static str>,
}

#[derive(Clone, Serialize)]
pub struct ReproducibilityBundleIntegrity {
    hash_algorithm: &'static str,
    canonicalization: &'static str,
    bundle_sha256: String,
    manifest_sha256: String,
    dossier_sha256: String,
}

#[derive(Serialize)]
struct ReproducibilityBundleHashPayload<'a> {
    schema: &'static str,
    generated_at: &'a str,
    scope_notice: &'static str,
    abstention_statement: &'static str,
    manifest: &'a ArchivalDossierManifest,
    consolidated_dossier: &'a ConsolidatedDossier,
    schema_registry: &'a [ReproducibilitySchemaEntry],
    integrity_cross_check: &'a ReproducibilityIntegrityCrossCheck,
    compliance_attestation: &'a ComplianceAttestation,
}

#[derive(Serialize)]
pub struct ReproducibilityBundle {
    schema: &'static str,
    generated_at: String,
    scope_notice: &'static str,
    abstention_statement: &'static str,
    manifest: ArchivalDossierManifest,
    consolidated_dossier: ConsolidatedDossier,
    schema_registry: Vec<ReproducibilitySchemaEntry>,
    integrity_cross_check: ReproducibilityIntegrityCrossCheck,
    compliance_attestation: ComplianceAttestation,
    integrity: ReproducibilityBundleIntegrity,
}

#[derive(Clone, Serialize)]
pub struct ComplianceAttestationSourceDigests {
    master_sha256: String,
    manifest_sha256: String,
    governance_sha256: String,
    structural_integrity_sha256: String,
    atlas_coverage_sha256: String,
}

#[derive(Clone, Serialize)]
pub struct ComplianceAttestationSummary {
    total_invariants: usize,
    met_count: usize,
    pending_count: usize,
    descriptive_observation_count: usize,
    all_required_invariants_met: bool,
}

#[derive(Clone, Serialize)]
pub struct ComplianceInvariantItem {
    invariant_id: &'static str,
    title_pt: &'static str,
    status: &'static str,
    required: bool,
    evidence_summary_pt: String,
    observed_counts: BTreeMap<String, usize>,
}

#[derive(Clone, Serialize)]
pub struct ComplianceAttestationIntegrity {
    hash_algorithm: &'static str,
    canonicalization: &'static str,
    attestation_sha256: String,
}

#[derive(Serialize)]
struct ComplianceAttestationHashPayload<'a> {
    schema: &'static str,
    version: &'static str,
    generated_at: &'a str,
    scope_notice: &'static str,
    abstention_statement: &'static str,
    source_digests: &'a ComplianceAttestationSourceDigests,
    summary: &'a ComplianceAttestationSummary,
    invariants: &'a [ComplianceInvariantItem],
    private_fields_excluded: &'a [&'static str],
}

#[derive(Clone, Serialize)]
pub struct ComplianceAttestation {
    schema: &'static str,
    version: &'static str,
    generated_at: String,
    scope_notice: &'static str,
    abstention_statement: &'static str,
    source_digests: ComplianceAttestationSourceDigests,
    summary: ComplianceAttestationSummary,
    invariants: Vec<ComplianceInvariantItem>,
    private_fields_excluded: Vec<&'static str>,
    integrity: ComplianceAttestationIntegrity,
}

#[derive(Serialize)]
struct CustodyEntryHashPayload<'a> {
    sequence_index: usize,
    artifact_label: &'static str,
    artifact_kind: &'static str,
    detected_schema: &'static str,
    generated_at: Option<&'a str>,
    canonical_sha256: &'a str,
    valid: bool,
    prev_entry_sha256: &'a str,
}

#[derive(Serialize)]
struct CustodyLedgerCanonicalEntry<'a> {
    sequence_index: usize,
    artifact_label: &'static str,
    artifact_kind: &'static str,
    detected_schema: &'static str,
    generated_at: Option<&'a str>,
    canonical_sha256: &'a str,
    valid: bool,
    prev_entry_sha256: &'a str,
    entry_sha256: &'a str,
}

#[derive(Clone, Serialize)]
pub struct CustodyLedgerEntry {
    sequence_index: usize,
    artifact_label: &'static str,
    artifact_kind: &'static str,
    detected_schema: &'static str,
    generated_at: Option<String>,
    canonical_sha256: String,
    raw_file_sha256: Option<String>,
    valid: bool,
    errors: Vec<String>,
    prev_entry_sha256: String,
    entry_sha256: String,
}

#[derive(Clone, Serialize)]
pub struct CustodyLedgerSummary {
    total_artifacts: usize,
    valid_artifacts: usize,
    invalid_artifacts: usize,
    all_artifacts_valid: bool,
}

#[derive(Serialize)]
struct CustodyLedgerHashPayload<'a> {
    schema: &'static str,
    version: usize,
    abstention_statement: &'static str,
    summary: &'a CustodyLedgerSummary,
    entries: &'a [CustodyLedgerCanonicalEntry<'a>],
}

#[derive(Clone, Serialize)]
pub struct CustodyLedger {
    schema: &'static str,
    version: usize,
    hash_algorithm: &'static str,
    canonicalization: &'static str,
    genesis_sha256: &'static str,
    abstention_statement: &'static str,
    summary: CustodyLedgerSummary,
    entries: Vec<CustodyLedgerEntry>,
    ledger_sha256: String,
}

#[derive(Serialize)]
struct ConsentGovernanceHashPayload<'a> {
    schema: &'static str,
    consent_events_table_rows: usize,
    total_events: usize,
    distinct_scopes: usize,
    distinct_versions: usize,
    granted_events: usize,
    revoked_events: usize,
    active_scopes_count: usize,
    revoked_scopes_count: usize,
    earliest_event_at: Option<&'a str>,
    latest_event_at: Option<&'a str>,
    by_scope: &'a [ConsentGovernanceScopeSummary],
    by_version: &'a [ConsentGovernanceVersionSummary],
    events: &'a [ConsentGovernanceEventItem],
}

#[derive(Serialize)]
pub struct ConsentGovernanceScopeSummary {
    scope: &'static str,
    current_status: &'static str,
    total_events: usize,
    granted_count: usize,
    revoked_count: usize,
    latest_version: String,
    versions_seen: Vec<String>,
    first_event_at: String,
    last_event_at: String,
}

#[derive(Serialize)]
pub struct ConsentGovernanceVersionSummary {
    version: String,
    total_events: usize,
    granted_count: usize,
    revoked_count: usize,
    scopes: Vec<&'static str>,
}

#[derive(Serialize)]
pub struct ConsentGovernanceEventItem {
    event_id: String,
    source_table: &'static str,
    scope: &'static str,
    action: String,
    version: String,
    recorded_at: String,
    linked_runs_count: usize,
}

#[derive(Serialize)]
pub struct ConsentGovernanceAudit {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    generated_at: String,
    consent_events_table_rows: usize,
    total_events: usize,
    distinct_scopes: usize,
    distinct_versions: usize,
    granted_events: usize,
    revoked_events: usize,
    active_scopes_count: usize,
    revoked_scopes_count: usize,
    earliest_event_at: Option<String>,
    latest_event_at: Option<String>,
    by_scope: Vec<ConsentGovernanceScopeSummary>,
    by_version: Vec<ConsentGovernanceVersionSummary>,
    events: Vec<ConsentGovernanceEventItem>,
    governance_sha256: String,
    abstention: &'static str,
}

#[derive(Serialize)]
struct StructuralIntegrityHashPayload<'a> {
    schema: &'static str,
    tables_covered_count: usize,
    tables_covered: &'a [&'static str],
    total_checks: usize,
    checks_ok: usize,
    checks_with_findings: usize,
    checks_not_applicable: usize,
    total_findings_count: usize,
    personal_entries_narrative_read: bool,
    personal_profile_alias_read: bool,
    checks: &'a [StructuralIntegrityCheck],
    version_diversity: &'a [VersionDiversitySummary],
}

#[derive(Serialize)]
pub struct StructuralIntegrityCheck {
    check_key: &'static str,
    category: &'static str,
    label: &'static str,
    tables_inspected: Vec<&'static str>,
    status: &'static str,
    inspected_count: usize,
    finding_count: usize,
    detail: String,
}

#[derive(Serialize)]
pub struct VersionDiversitySummary {
    table_name: &'static str,
    column_name: &'static str,
    row_count: usize,
    distinct_versions_count: usize,
    versions: Vec<String>,
}

#[derive(Serialize)]
pub struct StructuralIntegrityAudit {
    version: &'static str,
    schema: &'static str,
    ontology_release: &'static Value,
    generated_at: String,
    tables_covered_count: usize,
    tables_covered: Vec<&'static str>,
    total_checks: usize,
    checks_ok: usize,
    checks_with_findings: usize,
    checks_not_applicable: usize,
    total_findings_count: usize,
    personal_entries_narrative_read: bool,
    personal_profile_alias_read: bool,
    checks: Vec<StructuralIntegrityCheck>,
    version_diversity: Vec<VersionDiversitySummary>,
    structural_integrity_sha256: String,
    abstention: &'static str,
}
