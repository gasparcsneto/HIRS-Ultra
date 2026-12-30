use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

const APPLICATION_REQUIREMENTS: [(&str, &str); 10] = [
    ("pt_br", "edicao_brasileira_pendente"),
    ("reproduction", "reproducao_pendente"),
    ("validity", "validade_documental_pendente"),
    ("reliability", "confiabilidade_pendente"),
    ("population_norms", "normas_ou_justificativa_pendente"),
    ("scoring", "regra_documental_de_pontuacao_pendente"),
    ("application", "aplicacao_pendente"),
    ("brazilian_regulation", "situacao_regulatoria_pendente"),
    ("digital_equivalence", "equivalencia_digital_pendente"),
    ("psychologist", "escopo_profissional_pendente"),
];

#[derive(Deserialize)]
pub(super) struct Catalog {
    pub version: String,
    pub reviewed_on: String,
    pub dossiers: Vec<Dossier>,
}

#[derive(Deserialize, Serialize)]
pub(super) struct Dossier {
    pub id: String,
    edition: String,
    pub references: Vec<Reference>,
    pub fields: BTreeMap<String, Evidence>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub assessment_planning: Option<AssessmentPlanning>,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct AssessmentPlanning {
    minimum_level: u8,
    estimated_minutes: u16,
    construct_ids: Vec<String>,
    method: AssessmentMethod,
    source: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum AssessmentMethod {
    Autorrelato,
    Desempenho,
    ObservacaoEstruturada,
    Entrevista,
}

impl AssessmentPlanning {
    pub(super) fn is_classified(&self) -> bool {
        let atlas = &super::hmaa::INDEX;
        (1..=5).contains(&self.minimum_level)
            && self.estimated_minutes > 0
            && !self.construct_ids.is_empty()
            && self
                .construct_ids
                .iter()
                .all(|id| atlas.is_characteristic(id))
            && has_https_link_syntax(&self.source)
    }
}

#[derive(Deserialize, Serialize)]
pub(super) struct Reference {
    title: String,
    pub url: String,
    pub doi: Option<String>,
}

#[derive(Deserialize, Serialize)]
pub(super) struct Evidence {
    status: Status,
    detail: String,
    source: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    no_norms: Option<NoNorms>,
}

#[derive(Deserialize, Serialize)]
struct NoNorms {
    purpose: String,
    scientific_rationale: String,
    professional_review: String,
}

#[derive(Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "snake_case")]
enum Status {
    Confirmado,
    Pendente,
    Restrito,
    NaoAplicavel,
}

impl Dossier {
    pub(super) fn documents_validity(&self) -> bool {
        self.fields.get("validity").is_some_and(|record| {
            record.status == Status::Confirmado
                && record.source.as_deref().is_some_and(has_https_link_syntax)
        })
    }
}

pub(super) fn findings(dossier: Option<&Dossier>) -> Vec<&'static str> {
    let Some(dossier) = dossier else {
        return vec!["dossie_ausente"];
    };
    let mut findings = Vec::new();
    if dossier.references.is_empty() {
        findings.push("artigo_primario_pendente");
    }
    if dossier.references.iter().any(|article| {
        !has_https_link_syntax(&article.url)
            || article
                .doi
                .as_ref()
                .is_some_and(|doi| !doi.starts_with("10.") || !doi.contains('/'))
    }) || dossier.fields.values().any(|evidence| {
        evidence
            .source
            .as_ref()
            .is_some_and(|source| !has_https_link_syntax(source))
            || (evidence.status == Status::Confirmado && evidence.source.is_none())
    }) {
        findings.push("referencia_documental_invalida");
    }
    for (field, finding) in APPLICATION_REQUIREMENTS {
        if !dossier.fields.get(field).is_some_and(|evidence| {
            evidence.status == Status::Confirmado
                || (field == "population_norms"
                    && evidence.status == Status::NaoAplicavel
                    && evidence.no_norms.as_ref().is_some_and(|entry| {
                        [
                            &entry.purpose,
                            &entry.scientific_rationale,
                            &entry.professional_review,
                        ]
                        .iter()
                        .all(|value| !value.trim().is_empty())
                    }))
        }) {
            findings.push(finding);
        }
    }
    findings
}

pub(super) fn has_https_link_syntax(value: &str) -> bool {
    url::Url::parse(value).is_ok_and(|url| {
        url.scheme() == "https"
            && url.host().is_some()
            && url.username().is_empty()
            && url.password().is_none()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn planning_classification_requires_an_atlas_node_and_does_not_approve_application() {
        let proposed = serde_json::json!({
            "id":"sintetico", "edition":"didatica", "references":[], "fields":{},
            "assessment_planning": {"minimum_level":3,"estimated_minutes":12,
                "construct_ids":["rdoc-ritmos-circadianos"],"method":"observacao_estruturada",
                "source":"https://example.invalid/protocolo-sintetico"}
        });
        let mut dossier: Dossier = serde_json::from_value(proposed).unwrap();
        assert!(
            dossier
                .assessment_planning
                .as_ref()
                .unwrap()
                .is_classified()
        );
        assert!(findings(Some(&dossier)).contains(&"aplicacao_pendente"));
        let mut classification = dossier.assessment_planning.take().unwrap();
        classification.construct_ids.push("outro-sintetico".into());
        assert!(!classification.is_classified());
    }

    #[test]
    fn non_normative_purpose_requires_rationale_and_professional_review() {
        let mut dossier: Dossier = serde_json::from_value(serde_json::json!({
            "id": "sintetico", "edition": "sintetica", "references": [], "fields": {
                "population_norms": {"status": "nao_aplicavel", "detail": "teste", "source": null}
            }
        }))
        .unwrap();
        assert!(findings(Some(&dossier)).contains(&"normas_ou_justificativa_pendente"));
        dossier.fields.get_mut("population_norms").unwrap().no_norms = Some(NoNorms {
            purpose: "observação descritiva".into(),
            scientific_rationale: "sem referência populacional".into(),
            professional_review: "identificador-sintetico".into(),
        });
        assert!(!findings(Some(&dossier)).contains(&"normas_ou_justificativa_pendente"));
        assert!(findings(Some(&dossier)).contains(&"validade_documental_pendente"));
        assert!(has_https_link_syntax("https://example.invalid/ausente"));
    }
}
