//! Scope and scientific eligibility for the local assessment planner.
use std::{
    collections::{BTreeMap, BTreeSet, VecDeque},
    sync::LazyLock,
};

pub mod cognitive;

use serde::{Deserialize, Serialize};

use crate::catalog::ONTOLOGY;

pub const LEVELS: [Level; 5] = [
    Level {
        id: 1,
        name: "HIRS Essential",
        description: "Objetivo e visão geral da investigação.",
        minutes: 15,
        effort: 3,
    },
    Level {
        id: 2,
        name: "HIRS Standard",
        description: "Registro contextual e cobertura por método.",
        minutes: 25,
        effort: 4,
    },
    Level {
        id: 3,
        name: "HIRS Advanced",
        description: "Métodos de mensuração e proveniência das atividades.",
        minutes: 35,
        effort: 5,
    },
    Level {
        id: 4,
        name: "HIRS Deep",
        description: "Métodos, contextos e observações no tempo.",
        minutes: 50,
        effort: 6,
    },
    Level {
        id: 5,
        name: "HIRS Ultra",
        description: "Auditoria de fontes, elegibilidade e lacunas científicas.",
        minutes: 65,
        effort: 8,
    },
];

#[derive(Clone, Copy, Serialize)]
pub struct Level {
    pub id: u8,
    pub name: &'static str,
    pub description: &'static str,
    pub minutes: u16,
    pub effort: u16,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, Ord, PartialEq, PartialOrd, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Method {
    Reflexao,
    Observacao,
    Estudo,
}

impl Method {
    pub const ALL: [Self; 3] = [Self::Reflexao, Self::Observacao, Self::Estudo];
}

#[derive(Deserialize, Serialize)]
pub struct GuideStep {
    pub id: &'static str,
    pub prompt: &'static str,
    pub observable: &'static str,
}

#[derive(Deserialize, Serialize)]
pub struct Execution {
    pub version: &'static str,
    pub mode: &'static str,
    pub reason: &'static str,
    pub steps: Vec<GuideStep>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub experiment: Option<cognitive::Kind>,
}

#[derive(Deserialize, Serialize)]
pub struct ProtocolOutput {
    pub indicator: &'static str,
    pub revision: i64,
    pub field: &'static str,
}

#[derive(Deserialize, Serialize)]
pub struct Protocol {
    pub atlas_node: &'static str,
    pub purpose: &'static str,
    pub completion: &'static str,
    pub limitation: &'static str,
    pub consent: &'static str,
    pub execution: Execution,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub observed_outputs: Vec<ProtocolOutput>,
    #[serde(default, skip_serializing)]
    pub require_diary: bool,
}

impl Protocol {
    pub fn current_outputs(&self) -> impl Iterator<Item = &ProtocolOutput> {
        let primary_is_current = INDEX.revision(self.atlas_node).is_some();
        self.observed_outputs.iter().filter(move |output| {
            primary_is_current
                && INDEX.is_indicator(output.indicator)
                && INDEX.revision(output.indicator) == Some(output.revision)
        })
    }
}

#[derive(Deserialize, Serialize)]
pub struct Activity {
    pub id: &'static str,
    pub title: &'static str,
    pub level: u8,
    pub minutes: u16,
    pub effort: u16,
    pub route: &'static str,
    pub instruction: &'static str,
    pub eligibility: &'static str,
    pub edition: &'static str,
    pub reuse_days: u16,
    pub method: Method,
    pub needs_observation: bool,
    #[serde(default, skip_serializing)]
    pub common_study: bool,
    pub scope: Option<&'static str>,
    pub protocol: Option<Protocol>,
}

const GENERAL_ACTIVITIES: [Activity; 5] = [
    Activity {
        id: "delimitar_objetivo",
        title: "Delimitar objetivo",
        level: 1,
        minutes: 5,
        effort: 1,
        route: "#pesquisa-pessoal",
        instruction: "Formule uma pergunta que possa investigar neste escopo e registre por que ela importa.",
        eligibility: "autorreflexao_autorizada",
        edition: "1.0.0",
        reuse_days: 90,
        method: Method::Reflexao,
        needs_observation: false,
        common_study: false,
        scope: None,
        protocol: None,
    },
    Activity {
        id: "registrar_contexto",
        title: "Revisar observação contextual",
        level: 2,
        minutes: 8,
        effort: 2,
        route: "#atlas",
        instruction: "Vincule no Atlas uma observação do diário ou uma fonte digital consentida com contexto declarado.",
        eligibility: "observacao_descritiva_autorizada",
        edition: "1.0.0",
        reuse_days: 30,
        method: Method::Observacao,
        needs_observation: true,
        common_study: false,
        scope: None,
        protocol: None,
    },
    Activity {
        id: "estudar_precisao",
        title: "Estudar precisão e identificação",
        level: 3,
        minutes: 10,
        effort: 2,
        route: "#modelos",
        instruction: "Compare os resultados de treino e avaliação no ensaio sintético do HPCL.",
        eligibility: "estudo_sintetico_autorizado",
        edition: "1.0.0",
        reuse_days: 90,
        method: Method::Estudo,
        needs_observation: false,
        common_study: true,
        scope: None,
        protocol: None,
    },
    Activity {
        id: "revisar_temporalidade",
        title: "Revisar contexto e mudança no tempo",
        level: 4,
        minutes: 12,
        effort: 3,
        route: "#modelos",
        instruction: "Use o ensaio sintético do DCHIM para formular uma hipótese de seguimento. Confira no Atlas se os registros locais têm contexto e datas suficientes.",
        eligibility: "estudo_sintetico_e_observacao_autorizados",
        edition: "1.0.0",
        reuse_days: 90,
        method: Method::Estudo,
        needs_observation: false,
        common_study: false,
        scope: None,
        protocol: None,
    },
    Activity {
        id: "auditar_elegibilidade",
        title: "Auditar fontes e condições de uso",
        level: 5,
        minutes: 15,
        effort: 3,
        route: "#catalogo",
        instruction: "Compare a edição, as permissões e as pendências dos registros SIRE, SKAE e TPAE antes de formular uma nova pergunta.",
        eligibility: "revisao_bibliografica_autorizada",
        edition: "1.0.0",
        reuse_days: 90,
        method: Method::Estudo,
        needs_observation: false,
        common_study: true,
        scope: None,
        protocol: None,
    },
];

#[derive(Deserialize)]
struct Library {
    #[serde(rename = "version")]
    _version: &'static str,
    activities: Vec<Activity>,
}

pub static ACTIVITIES: LazyLock<Vec<Activity>> = LazyLock::new(|| {
    let library: Library =
        serde_json::from_str(include_str!("../../../catalog/hmaa-protocols.json"))
            .expect("biblioteca de protocolos HMAA");
    GENERAL_ACTIVITIES
        .into_iter()
        .chain(library.activities)
        .collect()
});

pub fn activity(id: &str) -> Option<&'static Activity> {
    ACTIVITIES.iter().find(|activity| activity.id == id)
}

#[derive(Serialize)]
pub struct Scope {
    pub id: &'static str,
    pub label: &'static str,
    pub revision: i64,
    pub kind: &'static str,
    pub parents: Vec<&'static str>,
}

pub struct Index {
    pub scopes: Vec<Scope>,
    // Distances to all ancestor scopes, including an eligible node's own scope.
    ancestry: BTreeMap<&'static str, BTreeMap<&'static str, usize>>,
    revisions: BTreeMap<&'static str, i64>,
    labels: BTreeMap<&'static str, &'static str>,
    characteristics: BTreeSet<&'static str>,
    characteristics_by_scope: BTreeMap<&'static str, Vec<&'static str>>,
    indicators: BTreeSet<&'static str>,
}

#[derive(Default, Serialize)]
struct ScientificCounts {
    catalogued: usize,
    operationalized: usize,
    with_activity: usize,
    with_experiment: usize,
    with_automated_experiment: usize,
    documented_psychometrics: usize,
}

fn method_indicators() -> BTreeMap<Method, BTreeSet<&'static str>> {
    let mut methods = BTreeMap::<_, BTreeSet<_>>::new();
    for item in ACTIVITIES.iter() {
        let Some(protocol) = &item.protocol else {
            continue;
        };
        let indicators = methods.entry(item.method).or_default();
        indicators.insert(protocol.atlas_node);
        indicators.extend(protocol.current_outputs().map(|output| output.indicator));
    }
    methods
}

pub static SCIENTIFIC_COVERAGE: LazyLock<serde_json::Value> = LazyLock::new(|| {
    let classification = &*crate::catalog::SCIENTIFIC_CLASSES;
    let records = classification["nodes"]
        .as_object()
        .expect("fichas de classificação");
    let operational_edges: Vec<_> = ONTOLOGY["relations"]
        .as_array()
        .expect("relações no Atlas")
        .iter()
        .filter(|edge| {
            edge["predicate"] == "operacionaliza"
                && ["from", "to"].into_iter().all(|side| {
                    let pointer = &edge[side];
                    pointer["id"].as_str().and_then(|id| INDEX.revision(id))
                        == pointer["version"].as_i64()
                })
        })
        .filter_map(|edge| Some((edge["from"]["id"].as_str()?, edge["to"]["id"].as_str()?)))
        .collect();
    let operationalized: BTreeSet<_> = operational_edges
        .iter()
        .map(|&(_, construct)| construct)
        .collect();
    let protocol_coverage = |eligible: fn(&Activity, &Protocol) -> bool| {
        let mut targets = BTreeSet::new();
        for activity in ACTIVITIES.iter() {
            let Some(protocol) = activity.protocol.as_ref() else {
                continue;
            };
            if eligible(activity, protocol) && INDEX.revision(protocol.atlas_node).is_some() {
                targets.insert(protocol.atlas_node);
                targets.extend(protocol.current_outputs().map(|output| output.indicator));
            }
        }
        operational_edges
            .iter()
            .filter(|(indicator, _)| targets.contains(indicator))
            .map(|&(_, construct)| construct)
            .chain(targets.iter().copied())
            .collect::<BTreeSet<_>>()
    };
    let covered = protocol_coverage(|_, _| true);
    let experiments =
        protocol_coverage(|activity, _| activity.eligibility == "experimento_original_descritivo");
    let automated = protocol_coverage(|_, protocol| protocol.execution.experiment.is_some());
    let studied: BTreeSet<_> = super::curation::studied_constructs().collect();
    let count = |scope: Option<&str>| {
        let mut summary = BTreeMap::<&str, ScientificCounts>::new();
        for (id, record) in records {
            if scope.is_some_and(|scope| !INDEX.belongs(id, scope)) {
                continue;
            }
            let class = record["class"].as_str().expect("classe científica");
            let cell = summary.entry(class).or_default();
            cell.catalogued += 1;
            cell.operationalized += usize::from(operationalized.contains(id.as_str()));
            cell.with_activity += usize::from(covered.contains(id.as_str()));
            cell.with_experiment += usize::from(experiments.contains(id.as_str()));
            cell.with_automated_experiment += usize::from(automated.contains(id.as_str()));
            cell.documented_psychometrics += usize::from(studied.contains(id.as_str()));
        }
        summary
    };
    let macros: BTreeMap<_, _> = INDEX
        .scopes
        .iter()
        .filter(|scope| scope.kind == "macrodominio")
        .map(|scope| (scope.id, count(Some(scope.id))))
        .collect();
    let methods = method_indicators();
    let methods_in = |scope: Option<&str>| {
        methods
            .iter()
            .filter_map(|(&method, indicators)| {
                let count = indicators
                    .iter()
                    .filter(|id| scope.is_none_or(|scope| INDEX.belongs(id, scope)))
                    .count();
                (count > 0).then_some((method, count))
            })
            .collect::<BTreeMap<_, _>>()
    };
    let method_macros: BTreeMap<_, _> = macros
        .keys()
        .map(|&scope| (scope, methods_in(Some(scope))))
        .collect();
    let mut methods_by_target = BTreeMap::<_, BTreeSet<_>>::new();
    for (&method, indicators) in methods
        .iter()
        .filter(|(method, _)| **method != Method::Estudo)
    {
        for &(_, target) in operational_edges
            .iter()
            .filter(|(indicator, _)| indicators.contains(indicator))
        {
            methods_by_target.entry(target).or_default().insert(method);
        }
    }
    let multi_method_targets: BTreeSet<_> = methods_by_target
        .into_iter()
        .filter_map(|(target, available)| (available.len() > 1).then_some(target))
        .collect();
    let multi_method_macros: BTreeMap<_, _> = macros
        .keys()
        .map(|&scope| {
            (
                scope,
                multi_method_targets
                    .iter()
                    .filter(|node| INDEX.belongs(node, scope))
                    .count(),
            )
        })
        .collect();
    serde_json::json!({
        "method_coverage": {"all": methods_in(None), "macros": method_macros,
                            "multi_method_targets": {"all": multi_method_targets.len(), "macros": multi_method_macros}},
        "version": classification["version"], "ontology_release": classification["ontology_release"],
        "labels": classification["labels"], "all": count(None), "macros": macros,
    })
});

pub static INDEX: LazyLock<Index> = LazyLock::new(|| {
    let mut nodes = BTreeMap::new();
    for node in ONTOLOGY["nodes"].as_array().expect("nós do Atlas") {
        let id = node["id"].as_str().expect("identificador");
        let revision = node["version"].as_i64().expect("revisão");
        if nodes.get(id).is_none_or(|(current, _)| revision > *current) {
            nodes.insert(id, (revision, node));
        }
    }
    nodes.retain(|_, (_, node)| node["status"] != "descontinuado");
    let scoped: BTreeSet<_> = nodes
        .iter()
        .filter(|(_, (_, node))| {
            matches!(node["kind"].as_str(), Some("macrodominio" | "subdominio"))
        })
        .map(|(id, _)| *id)
        .collect();
    let mut parents: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    for edge in ONTOLOGY["relations"].as_array().expect("relações do Atlas") {
        if !matches!(
            edge["predicate"].as_str(),
            Some("parte_de" | "operacionaliza")
        ) {
            continue;
        }
        let from = edge["from"]["id"].as_str().expect("origem da relação");
        let to = edge["to"]["id"].as_str().expect("destino da relação");
        if nodes
            .get(from)
            .is_some_and(|entry| edge["from"]["version"] == entry.0)
            && nodes
                .get(to)
                .is_some_and(|entry| edge["to"]["version"] == entry.0)
        {
            parents.entry(from).or_default().push(to);
        }
    }
    let ancestry: BTreeMap<_, _> = nodes
        .keys()
        .map(|id| {
            let mut visit = VecDeque::from([(*id, 0)]);
            let mut seen = BTreeSet::new();
            let mut member = BTreeMap::new();
            while let Some((node, distance)) = visit.pop_front() {
                if seen.insert(node) {
                    if scoped.contains(node) {
                        member.insert(node, distance);
                    }
                    if let Some(entries) = parents.get(node) {
                        visit.extend(entries.iter().map(|p| (*p, distance + 1)));
                    }
                }
            }
            (*id, member)
        })
        .collect();
    let scopes = scoped
        .into_iter()
        .map(|id| {
            let (revision, node) = nodes[id];
            let ancestors = &ancestry[id];
            let closest = ancestors
                .values()
                .copied()
                .filter(|distance| *distance > 0)
                .min();
            let parents = ancestors
                .iter()
                .filter(|(_, distance)| Some(**distance) == closest)
                .map(|(parent, _)| *parent)
                .collect();
            Scope {
                id,
                label: node["label"].as_str().expect("rótulo"),
                revision,
                kind: node["kind"].as_str().expect("categoria"),
                parents,
            }
        })
        .collect();
    let characteristics: BTreeSet<_> = nodes
        .iter()
        .filter(|(_, (_, node))| {
            matches!(
                node["kind"].as_str(),
                Some("construto" | "faceta" | "nuance" | "indicador")
            )
        })
        .map(|(id, _)| *id)
        .collect();
    let mut characteristics_by_scope = BTreeMap::<_, Vec<_>>::new();
    for &id in &characteristics {
        for &scope in ancestry[id].keys() {
            characteristics_by_scope.entry(scope).or_default().push(id);
        }
    }
    Index {
        scopes,
        ancestry,
        labels: nodes
            .iter()
            .map(|(id, (_, node))| (*id, node["label"].as_str().expect("rótulo")))
            .collect(),
        characteristics,
        characteristics_by_scope,
        indicators: nodes
            .iter()
            .filter(|(_, (_, node))| node["kind"] == "indicador")
            .map(|(id, _)| *id)
            .collect(),
        revisions: nodes.into_iter().map(|(id, (rev, _))| (id, rev)).collect(),
    }
});

impl Index {
    pub fn scope(&self, id: &str) -> Option<&Scope> {
        self.scopes.iter().find(|scope| scope.id == id)
    }

    pub fn revision(&self, id: &str) -> Option<i64> {
        self.revisions.get(id).copied()
    }

    pub fn label(&self, id: &str) -> Option<&'static str> {
        self.labels.get(id).copied()
    }

    pub fn characteristics(&self, scope: &str) -> impl Iterator<Item = &'static str> {
        self.characteristics_by_scope
            .get(scope)
            .into_iter()
            .flatten()
            .copied()
    }

    pub fn is_characteristic(&self, id: &str) -> bool {
        self.characteristics.contains(id)
    }

    pub fn is_indicator(&self, id: &str) -> bool {
        self.indicators.contains(id)
    }

    pub fn belongs(&self, node: &str, scope: &str) -> bool {
        self.ancestry
            .get(node)
            .is_some_and(|scopes| scopes.contains_key(scope))
    }

    pub fn level(&self, node: &str, default: u8, overrides: &BTreeMap<String, u8>) -> u8 {
        let Some(ancestors) = self.ancestry.get(node) else {
            return 0;
        };
        if ancestors.keys().any(|id| overrides.get(*id) == Some(&0)) {
            return 0;
        }
        ancestors
            .iter()
            .filter_map(|(id, distance)| overrides.get(*id).map(|level| (*distance, *level)))
            .min()
            .map_or(default, |(_, level)| level)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reverse_characteristic_index_preserves_membership_and_order_for_every_scope() {
        for scope in &INDEX.scopes {
            let scanned: Vec<_> = INDEX
                .characteristics
                .iter()
                .copied()
                .filter(|id| INDEX.belongs(id, scope.id))
                .collect();
            assert_eq!(
                INDEX.characteristics(scope.id).collect::<Vec<_>>(),
                scanned,
                "{}",
                scope.id
            );
        }
        assert_eq!(INDEX.characteristics("escopo-inexistente").count(), 0);
    }

    #[test]
    fn all_catalogued_scopes_support_inheritance_and_voluntary_exclusion() {
        assert_eq!(
            INDEX
                .scopes
                .iter()
                .filter(|s| s.kind == "macrodominio")
                .count(),
            50
        );
        let nested = INDEX.scopes.iter().find(|s| !s.parents.is_empty()).unwrap();
        let parent = nested.parents[0];
        let overrides = BTreeMap::from([(parent.to_string(), 4), (nested.id.to_string(), 2)]);
        assert_eq!(INDEX.level(nested.id, 1, &overrides), 2);
        assert_eq!(
            INDEX.level(nested.id, 1, &BTreeMap::from([(parent.to_string(), 4)])),
            4
        );
        assert_eq!(
            INDEX.level(
                nested.id,
                5,
                &BTreeMap::from([(parent.to_string(), 0), (nested.id.to_string(), 5)])
            ),
            0
        );
        assert!(INDEX.belongs(nested.id, parent));
        assert!(activity("instrumento_restrito").is_none());
    }
}
