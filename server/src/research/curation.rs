use std::{collections::BTreeMap, sync::LazyLock};

use serde::{Deserialize, Serialize};

use super::sire;

pub static REVIEW: LazyLock<Report> = LazyLock::new(|| {
    let manifest = serde_json::from_str(include_str!("../../../catalog/curation.json"))
        .expect("manifesto de curadoria inválido");
    let evidence = serde_json::from_str(include_str!("../../../catalog/sire.json"))
        .expect("manifesto SIRE inválido");
    review(manifest, evidence)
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
    sire_version: String,
    reviewed_on: String,
    source_checks: SourceChecks,
}

#[derive(Serialize)]
struct SourceChecks {
    link_syntax: &'static str,
    availability: &'static str,
    content: &'static str,
}

#[derive(Serialize)]
struct Review {
    candidate: Candidate,
    steps: [AgentRecord; 4],
    dossier: Option<sire::Dossier>,
    decision: &'static str,
}

#[derive(Serialize)]
struct AgentRecord {
    role: &'static str,
    rule_version: &'static str,
    findings: Vec<&'static str>,
}

#[derive(Serialize)]
pub struct InstrumentPlanning {
    id: &'static str,
    name: &'static str,
    decision: &'static str,
    classification: &'static str,
    findings: Vec<&'static str>,
}

pub(super) fn studied_constructs() -> impl Iterator<Item = &'static str> {
    REVIEW
        .records
        .iter()
        .filter(|record| {
            record
                .dossier
                .as_ref()
                .is_some_and(sire::Dossier::documents_validity)
        })
        .flat_map(|record| record.candidate.construct_ids.iter().map(String::as_str))
}

pub fn assessment_planning() -> Vec<InstrumentPlanning> {
    REVIEW
        .records
        .iter()
        .map(|record| {
            let metadata = record
                .dossier
                .as_ref()
                .and_then(|dossier| dossier.assessment_planning.as_ref());
            InstrumentPlanning {
                id: &record.candidate.id,
                name: &record.candidate.name,
                decision: record.decision,
                classification: match metadata {
                    Some(fields) if fields.is_classified() => "classificacao_documentada",
                    Some(_) => "classificacao_inconsistente",
                    None => "classificacao_pendente",
                },
                findings: record
                    .steps
                    .iter()
                    .flat_map(|step| step.findings.iter().copied())
                    .collect(),
            }
        })
        .collect()
}

fn source_agent(candidate: &Candidate) -> AgentRecord {
    let mut findings = Vec::new();
    for (url, missing) in [
        (&candidate.source, "fonte_invalida"),
        (&candidate.rights_source, "fonte_de_direitos_invalida"),
    ] {
        if !sire::has_https_link_syntax(url) {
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

fn critical_agent(ready: bool) -> AgentRecord {
    let findings = if ready {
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

fn review(manifest: Manifest, evidence: sire::Catalog) -> Report {
    let mut dossiers: BTreeMap<_, _> = evidence
        .dossiers
        .into_iter()
        .map(|dossier| (dossier.id.clone(), dossier))
        .collect();
    let records = manifest
        .candidates
        .into_iter()
        .map(|candidate| {
            let source = source_agent(&candidate);
            let methods = methods_agent(&candidate);
            let dossier = dossiers.remove(&candidate.id);
            let compliance = AgentRecord {
                role: "conformidade",
                rule_version: "1.1.0",
                findings: sire::findings(dossier.as_ref()),
            };
            let ready = [&source, &methods, &compliance]
                .iter()
                .all(|stage| stage.findings.is_empty());
            let critical = critical_agent(ready);
            let decision = if ready {
                "aguarda_revisao_humana"
            } else {
                "bloqueado"
            };
            Review {
                candidate,
                steps: [source, methods, compliance, critical],
                dossier,
                decision,
            }
        })
        .collect();
    Report {
        version: manifest.version,
        input: "catalog/curation.json",
        records,
        sire_version: evidence.version,
        reviewed_on: evidence.reviewed_on,
        source_checks: SourceChecks {
            link_syntax: "validacao_sintatica_https",
            availability: "consulta_bibliografica_separada",
            content: "revisao_humana_por_edicao",
        },
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use super::*;

    #[test]
    fn every_public_candidate_requires_review_and_no_agent_enables_application() {
        let manifest: Manifest =
            serde_json::from_str(include_str!("../../../catalog/curation.json")).unwrap();
        let expected: BTreeSet<_> = manifest.candidates.iter().map(|item| &item.id).collect();
        let actual: BTreeSet<_> = REVIEW
            .records
            .iter()
            .map(|item| &item.candidate.id)
            .collect();
        assert!(!expected.is_empty());
        assert_eq!(expected.len(), manifest.candidates.len());
        assert_eq!(actual.len(), REVIEW.records.len());
        assert_eq!(actual, expected);
        assert!(REVIEW.records.iter().all(|item| item.dossier.is_some()));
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
        let evidence =
            serde_json::from_str(r#"{"version":"1","reviewed_on":"2026-12-05","dossiers":[]}"#)
                .unwrap();
        assert_eq!(review(fixture, evidence).records[0].decision, "bloqueado");
        assert_eq!(
            critical_agent(true).findings,
            vec!["decisao_humana_obrigatoria"]
        );
    }
}
