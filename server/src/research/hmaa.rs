//! Scope and scientific eligibility for the local assessment planner.
use std::{
    collections::{BTreeMap, BTreeSet, VecDeque},
    sync::LazyLock,
};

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

#[derive(Serialize)]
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
    #[serde(skip)]
    pub common_study: bool,
    #[serde(skip)]
    pub scope: Option<&'static str>,
}

pub const ACTIVITIES: [Activity; 10] = [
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
    },
    Activity {
        id: "diario_episodio_relevante",
        title: "Descrever um episódio e uma pergunta",
        level: 1,
        minutes: 7,
        effort: 1,
        route: "#pesquisa-pessoal",
        instruction: "Anote no diário um episódio relevante: o que aconteceu, em que contexto e qual pergunta gostaria de investigar. Distinga lembrança de observação direta.",
        eligibility: "protocolo_descritivo_original",
        edition: "1.0.0",
        reuse_days: 7,
        method: Method::Reflexao,
        needs_observation: false,
        common_study: false,
        scope: Some("atus-diario-episodios"),
    },
    Activity {
        id: "observar_condicoes_do_local",
        title: "Registrar luz ou som em uma atividade",
        level: 2,
        minutes: 8,
        effort: 2,
        route: "#atlas",
        instruction: "Durante uma atividade comum, descreva a luz ou o som percebido e o local. Registre a ocasião no diário, vincule a fonte ao indicador no Atlas e selecione o vínculo ao encerrar.",
        eligibility: "protocolo_descritivo_original",
        edition: "1.0.0",
        reuse_days: 14,
        method: Method::Observacao,
        needs_observation: true,
        common_study: false,
        scope: Some("cif-e2-fisico"),
    },
    Activity {
        id: "entrevista_sobre_interacao",
        title: "Responder a uma entrevista de autorreflexão",
        level: 3,
        minutes: 10,
        effort: 2,
        route: "#pesquisa-pessoal",
        instruction: "Responda no diário: qual era a situação, o que eu fiz e o que observei como consequência? Registre uma explicação alternativa e deixe em branco o que não recorda.",
        eligibility: "protocolo_descritivo_original",
        edition: "1.0.0",
        reuse_days: 30,
        method: Method::Reflexao,
        needs_observation: false,
        common_study: false,
        scope: Some("cif-d7-interacao"),
    },
    Activity {
        id: "comparar_execucao_com_e_sem_alternancia",
        title: "Comparar duas ordens de execução",
        level: 4,
        minutes: 14,
        effort: 3,
        route: "#pesquisa-pessoal",
        instruction: "Escolha duas ações simples e seguras. Faça quatro repetições de cada uma, primeiro em blocos e depois alternadas. Em outro momento inverta a ordem dos blocos. Registre duração e desvios observados no diário, sem atribuir um escore.",
        eligibility: "experimento_original_descritivo",
        edition: "1.0.0",
        reuse_days: 7,
        method: Method::Observacao,
        needs_observation: true,
        common_study: false,
        scope: Some("cif-d2-tarefas"),
    },
    Activity {
        id: "revisar_evidencias_de_apoio",
        title: "Revisar evidências de apoio em dois contextos",
        level: 5,
        minutes: 15,
        effort: 3,
        route: "#atlas",
        instruction: "Compare dois registros locais sobre apoio. Confira data, fonte e contexto. Anote no diário quais observações se contradizem, que lacunas permanecem e o que poderia esclarecê-las.",
        eligibility: "protocolo_descritivo_original",
        edition: "1.0.0",
        reuse_days: 14,
        method: Method::Observacao,
        needs_observation: true,
        common_study: false,
        scope: Some("cif-e3-apoio"),
    },
];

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
}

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
    Index {
        scopes,
        ancestry,
        labels: nodes
            .iter()
            .map(|(id, (_, node))| (*id, node["label"].as_str().expect("rótulo")))
            .collect(),
        characteristics: nodes
            .iter()
            .filter(|(_, (_, node))| {
                matches!(
                    node["kind"].as_str(),
                    Some("construto" | "faceta" | "nuance" | "indicador")
                )
            })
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
        self.characteristics
            .iter()
            .copied()
            .filter(move |id| self.belongs(id, scope))
    }

    pub fn is_characteristic(&self, id: &str) -> bool {
        self.characteristics.contains(id)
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
