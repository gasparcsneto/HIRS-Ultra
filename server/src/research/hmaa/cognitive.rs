//! Original descriptive browser tasks. Timings are client observations.
use serde::{Deserialize, Serialize};

pub const REACTION_LIMIT_MS: u32 = 2_000;
pub const REACTION_TRIALS: usize = 8;
pub const MEMORY_TRIALS: usize = 4;

#[derive(Clone, Copy, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    EscolhaVisual,
    MemoriaEspacial,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum Device {
    Computador,
    Celular,
    Tablet,
    Indefinido,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum Input {
    Teclado,
    Mouse,
    Toque,
    Outro,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Reaction {
    target: u8,
    choice: Option<u8>,
    latency_ms: Option<u32>,
    frame_ms: u16,
    input: Option<Input>,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Memory {
    target: [u8; 3],
    choice: [u8; 3],
    presentation_ms: u32,
    input: Input,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Block {
    EscolhaVisual { trials: Vec<Reaction> },
    MemoriaEspacial { trials: Vec<Memory> },
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Submission {
    device: Device,
    interruptions: u16,
    duration_ms: u32,
    block: Block,
}

#[derive(Deserialize, Serialize)]
pub struct Report {
    pub draft: Submission,
    summary: Summary,
}

#[derive(Deserialize, Serialize)]
struct Summary {
    trials: usize,
    exact: usize,
    omissions: usize,
    early: usize,
    long_frames: usize,
    misplaced: usize,
    median_correct_latency_ms: Option<f64>,
    interpretation: String,
}

fn unique_cells(cells: &[u8; 3]) -> bool {
    cells.iter().all(|&x| x < 9)
        && cells[0] != cells[1]
        && cells[0] != cells[2]
        && cells[1] != cells[2]
}

impl Submission {
    pub fn valid(&self, kind: Kind, complete: bool) -> bool {
        if self.interruptions > 200 || self.duration_ms > 3_600_000 {
            return false;
        }
        let length = |observed: usize, target: usize| {
            observed <= target && (!complete || observed == target)
        };
        match &self.block {
            Block::EscolhaVisual { trials } if kind == Kind::EscolhaVisual => {
                length(trials.len(), REACTION_TRIALS)
                    && trials.iter().all(|trial| {
                        trial.target < 2
                            && (1..=2_000).contains(&trial.frame_ms)
                            && match (trial.choice, trial.latency_ms, trial.input) {
                                (None, None, None) => true,
                                (Some(side), Some(latency), Some(_)) => {
                                    side < 2 && (1..=REACTION_LIMIT_MS).contains(&latency)
                                }
                                _ => false,
                            }
                    })
            }
            Block::MemoriaEspacial { trials } if kind == Kind::MemoriaEspacial => {
                length(trials.len(), MEMORY_TRIALS)
                    && trials.iter().all(|trial| {
                        unique_cells(&trial.target)
                            && unique_cells(&trial.choice)
                            && (1_500..=15_000).contains(&trial.presentation_ms)
                    })
            }
            _ => false,
        }
    }

    pub fn report(self) -> Report {
        let mut summary = Summary {
            trials: 0, exact: 0, omissions: 0, early: 0, long_frames: 0, misplaced: 0,
            median_correct_latency_ms: None,
            interpretation: "Observação descritiva nesta execução. O relógio do navegador não mede a emissão física do estímulo nem o atraso do dispositivo de entrada.".into(),
        };
        match &self.block {
            Block::EscolhaVisual { trials } => {
                let mut latencies = Vec::new();
                summary.trials = trials.len();
                for trial in trials {
                    summary.long_frames += usize::from(trial.frame_ms > 50);
                    let Some(latency) = trial.latency_ms else {
                        summary.omissions += 1;
                        continue;
                    };
                    if latency < 100 {
                        summary.early += 1;
                    } else if trial.choice == Some(trial.target) {
                        summary.exact += 1;
                        if trial.frame_ms <= 50 {
                            latencies.push(latency);
                        }
                    }
                }
                latencies.sort_unstable();
                let count = latencies.len();
                if count > 0 {
                    summary.median_correct_latency_ms = Some(
                        (f64::from(latencies[(count - 1) / 2]) + f64::from(latencies[count / 2]))
                            / 2.0,
                    );
                }
            }
            Block::MemoriaEspacial { trials } => {
                summary.trials = trials.len();
                for trial in trials {
                    for (index, choice) in trial.choice.iter().enumerate() {
                        summary.exact += usize::from(*choice == trial.target[index]);
                        summary.misplaced += usize::from(
                            *choice != trial.target[index] && trial.target.contains(choice),
                        );
                    }
                }
            }
        }
        Report {
            draft: self,
            summary,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn describes_omissions_early_replies_and_frame_quality_separately() {
        let payload = json!({"device":"computador","interruptions":2,"duration_ms":6000,
        "block":{"kind":"escolha_visual","trials":[
            {"target":0,"choice":0,"latency_ms":180,"frame_ms":16,"input":"teclado"},
            {"target":0,"choice":0,"latency_ms":200,"frame_ms":20,"input":"teclado"},
            {"target":1,"choice":1,"latency_ms":400,"frame_ms":80,"input":"mouse"},
            {"target":1,"choice":1,"latency_ms":65,"frame_ms":16,"input":"toque"},
            {"target":0,"choice":null,"latency_ms":null,"frame_ms":16,"input":null},
        ]}});
        let import: Submission = serde_json::from_value(payload).unwrap();
        assert!(import.valid(Kind::EscolhaVisual, false));
        assert!(!import.valid(Kind::EscolhaVisual, true));
        let result = import.report().summary;
        assert_eq!(
            (
                result.exact,
                result.early,
                result.omissions,
                result.long_frames
            ),
            (3, 1, 1, 1)
        );
        assert_eq!(result.median_correct_latency_ms, Some(190.0));
    }

    #[test]
    fn rejects_invalid_positions_and_reports_recalled_elements_out_of_order() {
        let payload = json!({"device":"tablet","interruptions":0,"duration_ms":5000,
            "block":{"kind":"memoria_espacial","trials":[{"target":[0,1,2],"choice":[0,2,1],"presentation_ms":1820,"input":"toque"}]}});
        let import: Submission = serde_json::from_value(payload).unwrap();
        assert!(import.valid(Kind::MemoriaEspacial, false));
        assert!(!import.valid(Kind::EscolhaVisual, false));
        assert!(!unique_cells(&[1, 1, 2]));
        let summary = import.report().summary;
        assert_eq!((summary.exact, summary.misplaced), (1, 2));
    }
}
