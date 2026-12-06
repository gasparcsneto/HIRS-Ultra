use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::LazyLock;

pub const PROTOCOL_VERSION: &str = "1.0.0";
pub const CONSENT_TEXT: &str = "Autorizo o armazenamento local das respostas desta demonstração sintética e das respectivas contagens. Posso revogar o consentimento, exportar ou excluir os registros a qualquer momento. A atividade é voluntária e o resultado descreve somente esta tarefa.";

pub static MODULES: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/modules.json")).expect("módulos inválidos")
});
pub static READING: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/reading.json")).expect("biblioteca inválida")
});
pub static CURRICULUM: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/curriculum.json")).expect("currículo inválido")
});
pub static ONTOLOGY: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/ontology.json")).expect("ontologia inválida")
});
pub static SCIENTIFIC_CLASSES: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../catalog/ontology-scientific-classes.json"
    ))
    .expect("classes do Atlas inválidas")
});

pub fn scientific_class(id: &str, revision: i64) -> Option<&'static Value> {
    SCIENTIFIC_CLASSES["nodes"]
        .get(id)
        .filter(|node| node["revision"] == revision)
}

pub static OBSERVATION_GUIDES: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../catalog/ontology-observation-guides.json"
    ))
    .expect("guias de observação inválidos")
});
pub static INSTRUMENT_LINEAGE: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/skae-lineage.json"))
        .expect("linhagem instrumental inválida")
});
pub static SKAE: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/skae-instruments.json"))
        .expect("catálogo SKAE inválido")
});
pub static SKAE_OTA: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/skae-ota.json"))
        .expect("catálogo DOI inválido")
});
pub static SKAE_EXPANSION: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/skae-expansion.json"))
        .expect("expansão SKAE inválida")
});
pub static SCIENTIFIC_ROLES: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/scientific-roles.json"))
        .expect("papéis científicos inválidos")
});
pub static TPAE: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/tpae.json")).expect("protocolo TPAE inválido")
});
pub static CURATION: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/curation.json")).expect("curadoria inválida")
});
pub static REGISTRY: LazyLock<Registry> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/registry.json")).expect("registro inválido")
});
pub static QUESTIONNAIRE: LazyLock<Questionnaire> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../catalog/questionnaire.json"))
        .expect("questionário inválido")
});

#[derive(Serialize, Deserialize)]
pub struct Registry {
    pub schema_version: String,
    pub instruments: Vec<Value>,
    pub development_fixtures: Vec<Fixture>,
}

#[derive(Serialize, Deserialize)]
pub struct Fixture {
    pub id: String,
    pub version: String,
    pub name: String,
    pub source: String,
    pub construct_ids: Vec<String>,
    pub language: String,
    pub population: Option<String>,
    pub license: String,
    pub brazilian_validation: Value,
    pub satepsi: Value,
    pub administration: Administration,
    pub scoring: Scoring,
}

#[derive(Serialize, Deserialize)]
pub struct Administration {
    pub status: String,
    pub restrictions: String,
}

#[derive(Serialize, Deserialize)]
pub struct Scoring {
    pub method: String,
    pub version: String,
    pub uncertainty: String,
}

#[derive(Serialize, Deserialize)]
pub struct Questionnaire {
    pub id: String,
    pub version: String,
    pub instruction: String,
    pub items: Vec<Item>,
}

#[derive(Serialize, Deserialize)]
pub struct Item {
    pub id: String,
    pub shapes: Vec<Shape>,
    pub options: Vec<u8>,
}

#[derive(PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Shape {
    Circulo,
    Triangulo,
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Answer {
    pub item_id: String,
    pub value: u8,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct ItemResult {
    pub item_id: &'static str,
    pub submitted: u8,
    pub expected: u8,
    pub correct: bool,
}

pub fn fixture() -> Option<&'static Fixture> {
    REGISTRY.development_fixtures.iter().find(|entry| {
        entry.id == QUESTIONNAIRE.id
            && entry.version == QUESTIONNAIRE.version
            && entry.administration.status == "somente_desenvolvimento"
            && entry.scoring.method == "contagem_exata"
    })
}

// Canonicalize by item ID before saving so retries are order-independent.
pub fn score(answers: &mut [Answer]) -> Option<(usize, usize)> {
    answers.sort_unstable_by(|left, right| left.item_id.cmp(&right.item_id));
    let items = item_results(answers)?;
    Some((
        items.iter().filter(|item| item.correct).count(),
        items.len(),
    ))
}

pub fn item_results(answers: &[Answer]) -> Option<Vec<ItemResult>> {
    if answers.len() != QUESTIONNAIRE.items.len() {
        return None;
    }
    QUESTIONNAIRE
        .items
        .iter()
        .zip(answers)
        .map(|(item, answer)| {
            if item.id != answer.item_id || !item.options.contains(&answer.value) {
                return None;
            }
            let expected = u8::try_from(
                item.shapes
                    .iter()
                    .filter(|shape| **shape == Shape::Circulo)
                    .count(),
            )
            .ok()?;
            Some(ItemResult {
                item_id: &item.id,
                submitted: answer.value,
                expected,
                correct: expected == answer.value,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scores_only_observed_exact_counts() {
        let mut answers = ["q1", "q2", "q3", "q4"]
            .into_iter()
            .zip([2, 3, 1, 4])
            .map(|(item_id, value)| Answer {
                item_id: item_id.into(),
                value,
            })
            .rev()
            .collect::<Vec<_>>();
        assert_eq!(score(&mut answers), Some((4, 4)));
        answers[0].value = 1;
        assert_eq!(score(&mut answers), Some((3, 4)));
        for (answer, value) in answers.iter_mut().zip([1, 2, 3, 1]) {
            answer.value = value;
        }
        assert_eq!(score(&mut answers), Some((0, 4)));
        answers[0].value = 0;
        assert_eq!(score(&mut answers), None);
        answers[0].value = 2;
        answers[0].item_id = "q2".into();
        assert_eq!(score(&mut answers), None);
        assert_eq!(score(&mut answers[..3]), None);
    }
}
