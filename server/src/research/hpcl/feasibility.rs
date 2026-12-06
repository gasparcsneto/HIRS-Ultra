//! Paired hypothetical independent-axis 2PL designs and exact capacity checks.
use std::array;

use serde::Serialize;

use super::{SyntheticRandom, logistic, shadow_item};

const ITEMS: usize = 48;
const AXES: usize = 2;
const GRID: usize = 41;
const COHORT: usize = 128;
const LENGTHS: [usize; 4] = [4, 8, 12, 20];
const EXPOSURE: f64 = 0.30;
const TARGET_SD: f64 = 0.45;

#[derive(Clone, Copy)]
struct Item {
    a: f64,
    b: f64,
}

impl Item {
    fn p(self, ability: f64) -> f64 {
        logistic(self.a * (ability - self.b))
    }

    fn information(self, ability: f64) -> f64 {
        let p = self.p(ability);
        self.a * self.a * p * (1.0 - p)
    }
}

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "snake_case")]
enum Design {
    Referencia,
    DificuldadesCentradas,
    DiscriminacaoBaixa,
    PriorRestrito,
    IncertezaNosItens,
    EixoComPoucosItens,
}

impl Design {
    fn bank(self) -> ([Item; ITEMS], [bool; ITEMS]) {
        let items = array::from_fn(|i| {
            let group = i % AXES;
            let scale = if matches!(self, Self::DiscriminacaoBaixa) && group == 1 {
                0.55
            } else {
                1.0
            };
            let spread = if matches!(self, Self::DificuldadesCentradas) {
                1.05
            } else {
                3.0
            };
            Item {
                a: scale * (1.05 + (i % 5) as f64 * 0.22),
                b: spread * ((i / AXES) as f64 / 23.0 * 2.0 - 1.0),
            }
        });
        (
            items,
            array::from_fn(|i| {
                !matches!(self, Self::EixoComPoucosItens) || i % AXES == 0 || i < 14
            }),
        )
    }

    fn prior_sd(self) -> f64 {
        if matches!(self, Self::PriorRestrito) {
            0.65
        } else {
            1.0
        }
    }

    fn draw_items(self, nominal: [Item; ITEMS], rng: &mut SyntheticRandom) -> [Item; ITEMS] {
        if matches!(self, Self::IncertezaNosItens) {
            nominal.map(|item| Item {
                a: item.a * (0.20 * rng.normal()).exp(),
                b: item.b + 0.40 * rng.normal(),
            })
        } else {
            nominal
        }
    }
}

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "snake_case")]
enum Policy {
    Fixa,
    Fisher,
    SombraComTeto,
}

fn point(index: usize) -> f64 {
    (index as f64 - 20.0) / 4.0
}

fn distribution(sd: f64) -> [f64; GRID] {
    array::from_fn(|i| (-0.5 * (point(i) / sd).powi(2)).exp())
}

fn estimate(weights: &[f64; GRID]) -> (f64, [f64; 2]) {
    let total = weights.iter().sum::<f64>();
    let mean = weights
        .iter()
        .enumerate()
        .map(|(i, p)| point(i) * p)
        .sum::<f64>()
        / total;
    let interval = [0.05, 0.95].map(|bound| {
        let mut sum = 0.0;
        let i = weights.iter().position(|p| {
            sum += p;
            sum >= total * bound
        });
        point(i.unwrap_or(GRID - 1))
    });
    (mean, interval)
}

type Likelihoods = [[f64; GRID]; ITEMS];

struct Person {
    theta: [f64; AXES],
    responses: [bool; ITEMS],
}

struct TrialBank {
    items: [Item; ITEMS],
    available: [bool; ITEMS],
    likelihood: Likelihoods,
    prior: [f64; GRID],
}

#[derive(Default)]
struct Scores {
    hits: [usize; AXES],
    squared_errors: [f64; AXES],
    tail_hits: usize,
    tail_cases: usize,
    completed: usize,
}

#[derive(Serialize)]
struct Outcome {
    policy: Policy,
    completed: usize,
    incomplete: usize,
    marginal_coverage: Option<[f64; AXES]>,
    tail_coverage: Option<f64>,
    tail_axes: usize,
    rmse: Option<[f64; AXES]>,
    maximum_exposure: f64,
}

fn run(policy: Policy, length: usize, bank: &TrialBank, people: &[Person], cap: usize) -> Outcome {
    let mut exposed = [0; ITEMS];
    let mut scores = Scores::default();
    for person in people {
        let mut used = [false; ITEMS];
        let mut posterior = [bank.prior; AXES];
        let mut completed = true;
        for step in 0..length {
            let mean: [_; AXES] = array::from_fn(|group| estimate(&posterior[group]).0);
            let priority = |i: usize| bank.items[i].information(mean[i % AXES]);
            // The same exact balanced-content blueprint applies to each policy.
            let group = step % AXES;
            let candidate = match policy {
                Policy::SombraComTeto => {
                    let available = array::from_fn(|i| bank.available[i] && exposed[i] < cap);
                    shadow_item(
                        &used,
                        &available,
                        AXES,
                        length / AXES,
                        length / AXES,
                        priority,
                    )
                }
                Policy::Fixa | Policy::Fisher => (group..ITEMS)
                    .step_by(AXES)
                    .filter(|&i| bank.available[i] && !used[i])
                    .max_by(|&a, &b| {
                        match policy {
                            Policy::Fixa => bank.items[b].b.abs().total_cmp(&bank.items[a].b.abs()),
                            _ => priority(a).total_cmp(&priority(b)),
                        }
                        .then_with(|| b.cmp(&a))
                    }),
            };
            let Some(item) = candidate else {
                completed = false;
                break;
            };
            used[item] = true;
            exposed[item] += 1;
            posterior[item % AXES]
                .iter_mut()
                .zip(bank.likelihood[item])
                .for_each(|(weight, p)| {
                    *weight *= if person.responses[item] { p } else { 1.0 - p };
                });
        }
        if !completed {
            continue;
        }
        scores.completed += 1;
        for (i, weights) in posterior.iter().enumerate() {
            let ability = person.theta[i];
            let (mean, [low, high]) = estimate(weights);
            let contains = usize::from((low..=high).contains(&ability));
            scores.hits[i] += contains;
            scores.squared_errors[i] += (mean - ability).powi(2);
            if ability.abs() > 1.5 {
                scores.tail_cases += 1;
                scores.tail_hits += contains;
            }
        }
    }
    let n = scores.completed as f64;
    Outcome {
        policy,
        completed: scores.completed,
        incomplete: people.len() - scores.completed,
        marginal_coverage: (n > 0.0).then(|| scores.hits.map(|x| x as f64 / n)),
        tail_coverage: (scores.tail_cases > 0)
            .then(|| scores.tail_hits as f64 / scores.tail_cases as f64),
        tail_axes: scores.tail_cases,
        rmse: (n > 0.0).then(|| scores.squared_errors.map(|x| (x / n).sqrt())),
        maximum_exposure: *exposed.iter().max().unwrap() as f64 / people.len() as f64,
    }
}

#[derive(Serialize)]
struct Bound {
    theta: f64,
    information_by_axis: Option<[f64; AXES]>,
    fisher_target_possible: bool,
}

fn information_bound(bank: &TrialBank, theta: f64, quota: usize, required: f64) -> Bound {
    let information_by_axis: Option<Vec<_>> = (0..AXES)
        .map(|axis| {
            let mut values: Vec<_> = (axis..ITEMS)
                .step_by(AXES)
                .filter(|&i| bank.available[i])
                .map(|i| bank.items[i].information(theta))
                .collect();
            values.sort_by(|a, b| b.total_cmp(a));
            values.get(..quota).map(|best| best.iter().sum::<f64>())
        })
        .collect();
    let array = information_by_axis.and_then(|values| values.try_into().ok());
    Bound {
        theta,
        information_by_axis: array,
        fisher_target_possible: array
            .is_some_and(|information| information.into_iter().all(|v| v >= required)),
    }
}

#[derive(Serialize)]
struct Length {
    items: usize,
    capacity_needed_per_axis: usize,
    coverage_capacity_per_axis: [usize; AXES],
    exposure_capacity_per_axis: [usize; AXES],
    content_possible: bool,
    exposure_content_possible: bool,
    local_information: Vec<Bound>,
    strategies: [Outcome; 3],
}

#[derive(Serialize)]
pub(super) struct Case {
    seed: u64,
    design: Design,
    cohort: usize,
    bank_per_axis: [usize; AXES],
    prior_sd: f64,
    cap_per_item: usize,
    target_local_information: f64,
    curve: Vec<Length>,
}

fn analyze(seed: u64, design: Design) -> Case {
    let (items, available) = design.bank();
    let sd = design.prior_sd();
    let bank = TrialBank {
        items,
        available,
        prior: distribution(sd),
        likelihood: items.map(|item| array::from_fn(|i| item.p(point(i)))),
    };
    let mut rng = SyntheticRandom(seed);
    let simulated_items = design.draw_items(items, &mut SyntheticRandom(seed + 41_000));
    let people: Vec<_> = (0..COHORT)
        .map(|_| {
            let theta = [rng.normal(), rng.normal()];
            Person {
                theta,
                responses: array::from_fn(|i| {
                    rng.uniform() < simulated_items[i].p(theta[i % AXES])
                }),
            }
        })
        .collect();
    let cap = (EXPOSURE * COHORT as f64).floor() as usize;
    let bank_per_axis: [usize; AXES] = array::from_fn(|axis| {
        (axis..ITEMS)
            .step_by(AXES)
            .filter(|&i| available[i])
            .count()
    });
    let information = TARGET_SD.recip().powi(2) - sd.recip().powi(2);
    let curve = LENGTHS
        .into_iter()
        .map(|length| {
            let quota = length / AXES;
            let exposure_capacity = bank_per_axis.map(|n| n * cap);
            let needed = quota * COHORT;
            Length {
                items: length,
                capacity_needed_per_axis: needed,
                coverage_capacity_per_axis: bank_per_axis,
                exposure_capacity_per_axis: exposure_capacity,
                content_possible: bank_per_axis.iter().all(|&n| n >= quota),
                exposure_content_possible: exposure_capacity.iter().all(|&n| n >= needed),
                local_information: [-2.0, 0.0, 2.0]
                    .map(|theta| information_bound(&bank, theta, quota, information))
                    .into(),
                strategies: [Policy::Fixa, Policy::Fisher, Policy::SombraComTeto]
                    .map(|policy| run(policy, length, &bank, &people, cap)),
            }
        })
        .collect();
    Case {
        seed,
        design,
        cohort: COHORT,
        bank_per_axis,
        prior_sd: sd,
        cap_per_item: cap,
        target_local_information: information,
        curve,
    }
}

pub(super) fn cases() -> Vec<Case> {
    [37, 91]
        .into_iter()
        .flat_map(|seed| {
            [
                Design::Referencia,
                Design::DificuldadesCentradas,
                Design::DiscriminacaoBaixa,
                Design::PriorRestrito,
                Design::IncertezaNosItens,
                Design::EixoComPoucosItens,
            ]
            .map(|design| analyze(seed, design))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exposes_exact_capacity_impossibility_and_preserves_caps() {
        let failed = analyze(37, Design::Referencia);
        assert!(failed.curve[1].exposure_content_possible);
        let impossible = &failed.curve[3];
        assert!(impossible.content_possible);
        assert!(!impossible.exposure_content_possible);
        assert!(impossible.strategies[2].incomplete > 0);
        assert!(impossible.strategies[2].maximum_exposure <= EXPOSURE);
        assert_eq!(impossible.strategies[0].completed, COHORT);
        let sparse = analyze(37, Design::EixoComPoucosItens);
        assert!(!sparse.curve[3].content_possible);
        assert!(
            sparse.curve[3]
                .local_information
                .iter()
                .all(|b| b.information_by_axis.is_none())
        );
    }

    #[test]
    fn low_discrimination_reduces_the_exact_local_information_envelope() {
        let reference = analyze(37, Design::Referencia);
        let weak = analyze(37, Design::DiscriminacaoBaixa);
        let center = reference.curve[2].local_information[1]
            .information_by_axis
            .unwrap();
        let other = weak.curve[2].local_information[1]
            .information_by_axis
            .unwrap();
        assert_eq!(center[0], other[0]);
        assert!(other[1] < 0.45 * center[1]);
    }
}
