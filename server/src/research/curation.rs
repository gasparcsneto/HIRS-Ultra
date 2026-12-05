use std::sync::LazyLock;

use serde::{Deserialize, Serialize};

pub static REVIEW: LazyLock<Report> = LazyLock::new(|| {
    let manifest = serde_json::from_str(include_str!("../../../catalog/curation.json"))
        .expect("manifesto de curadoria inválido");
    review(manifest)
});

#[derive(Deserialize)]
struct Manifest {
    version: String,
    candidates: Vec<Candidate>,
}

#[derive(Deserialize, Serialize)]
struct Candidate {
    id: String,
    name: String,
    source: String,
    rights_source: String,
    construct_ids: Vec<String>,
    rights: Status,
    edition_match: Status,
    scoring: Status,
    validation: Status,
    regulatory: Status,
    note: String,
}

#[derive(Clone, Copy, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum Status {
    Confirmado,
    Pendente,
    Restrito,
}

#[derive(Serialize)]
pub struct Report {
    version: String,
    input: &'static str,
    records: Vec<Review>,
}

#[derive(Serialize)]
struct Review {
    candidate: Candidate,
    steps: [AgentRecord; 3],
    decision: &'static str,
}

#[derive(Serialize)]
struct AgentRecord {
    role: &'static str,
    rule_version: &'static str,
    findings: Vec<&'static str>,
}

fn source_agent(candidate: &Candidate) -> AgentRecord {
    let mut findings = Vec::new();
    for (url, missing) in [
        (&candidate.source, "fonte_invalida"),
        (&candidate.rights_source, "fonte_de_direitos_invalida"),
    ] {
        if url::Url::parse(url).is_err() || !url.starts_with("https://") {
            findings.push(missing);
        }
    }
    if candidate.rights != Status::Confirmado {
        findings.push("direitos_nao_confirmados_para_a_finalidade");
    }
    AgentRecord {
        role: "proveniencia",
        rule_version: "1.0.0",
        findings,
    }
}

fn methods_agent(candidate: &Candidate) -> AgentRecord {
    let requirements = [
        (
            candidate.edition_match,
            "edicao_sem_correspondencia_verificada",
        ),
        (candidate.scoring, "pontuacao_pendente"),
        (candidate.validation, "validade_pendente"),
        (candidate.regulatory, "revisao_regulatoria_pendente"),
    ];
    AgentRecord {
        role: "metodologia",
        rule_version: "1.0.0",
        findings: requirements
            .into_iter()
            .filter_map(|(status, code)| (status != Status::Confirmado).then_some(code))
            .collect(),
    }
}

fn critical_agent(source: &AgentRecord, methods: &AgentRecord) -> AgentRecord {
    let findings = if source.findings.is_empty() && methods.findings.is_empty() {
        vec!["decisao_humana_obrigatoria"]
    } else {
        vec!["abster_se_de_aplicacao"]
    };
    AgentRecord {
        role: "revisao_critica",
        rule_version: "1.0.0",
        findings,
    }
}

fn review(manifest: Manifest) -> Report {
    let records = manifest
        .candidates
        .into_iter()
        .map(|candidate| {
            let source = source_agent(&candidate);
            let methods = methods_agent(&candidate);
            let critical = critical_agent(&source, &methods);
            let decision = if source.findings.is_empty() && methods.findings.is_empty() {
                "aguarda_revisao_humana"
            } else {
                "bloqueado"
            };
            Review {
                candidate,
                steps: [source, methods, critical],
                decision,
            }
        })
        .collect();
    Report {
        version: manifest.version,
        input: "catalog/curation.json",
        records,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_public_candidate_requires_review_and_no_agent_enables_application() {
        assert_eq!(REVIEW.records.len(), 5);
        assert!(
            REVIEW
                .records
                .iter()
                .all(|item| item.decision == "bloqueado")
        );
        let fixture = serde_json::from_str(r#"{"version":"1.0.0","candidates":[
            {"id":"x","name":"sintético","source":"https://example.org/source","rights_source":"https://example.org/rights","construct_ids":[],
            "rights":"confirmado","edition_match":"confirmado","scoring":"confirmado","validation":"confirmado",
            "regulatory":"confirmado","note":"registro de teste"}]}"#).unwrap();
        assert_eq!(
            review(fixture).records[0].decision,
            "aguarda_revisao_humana"
        );
    }
}
