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
}

#[derive(Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "snake_case")]
enum Status {
    Confirmado,
    Pendente,
    Restrito,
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
        !verified_link(&article.url)
            || article
                .doi
                .as_ref()
                .is_some_and(|doi| !doi.starts_with("10.") || !doi.contains('/'))
    }) || dossier.fields.values().any(|evidence| {
        evidence
            .source
            .as_ref()
            .is_some_and(|source| !verified_link(source))
            || (evidence.status == Status::Confirmado && evidence.source.is_none())
    }) {
        findings.push("referencia_documental_invalida");
    }
    for (field, finding) in APPLICATION_REQUIREMENTS {
        if !dossier
            .fields
            .get(field)
            .is_some_and(|evidence| evidence.status == Status::Confirmado)
        {
            findings.push(finding);
        }
    }
    findings
}

fn verified_link(value: &str) -> bool {
    url::Url::parse(value).is_ok_and(|url| {
        url.scheme() == "https"
            && url.host().is_some()
            && url.username().is_empty()
            && url.password().is_none()
    })
}
