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
    SombraComReserva,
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
    broad_prior: [f64; GRID],
    heavy_tail_prior: [f64; GRID],
    uncertain_likelihood: Option<Likelihoods>,
}

#[derive(Default)]
struct Region {
    count: usize,
    information: f64,
    results: [RegionalFit; 4],
}

#[derive(Default)]
struct RegionalFit {
    hits: usize,
    error: f64,
    squared_error: f64,
    width: f64,
}

#[derive(Serialize)]
struct RegionalSummary {
    cases: usize,
    mean_information: f64,
    fits: [FitSummary; 4],
}

#[derive(Serialize)]
struct FitSummary {
    coverage: f64,
    bias: f64,
    rmse: f64,
    mean_interval_width: f64,
}

fn regional_summary(region: Region) -> Option<RegionalSummary> {
    let n = region.count as f64;
    (n > 0.0).then(|| RegionalSummary {
        cases: region.count,
        mean_information: region.information / n,
        fits: region.results.map(|fit| FitSummary {
            coverage: fit.hits as f64 / n,
            bias: fit.error / n,
            rmse: (fit.squared_error / n).sqrt(),
            mean_interval_width: fit.width / n,
        }),
    })
}

#[derive(Serialize)]
struct ConditionalCoverage {
    estimators: [&'static str; 4],
    regions: [&'static str; 3],
    by_axis: [[Option<RegionalSummary>; 3]; AXES],
    item_uncertainty_available: bool,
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
    #[serde(skip_serializing_if = "Option::is_none")]
    conditional: Option<ConditionalCoverage>,
}

fn score_region(
    region: &mut Region,
    ability: f64,
    observed: &[bool; ITEMS],
    used: &[bool; ITEMS],
    axis: usize,
    baseline: (f64, [f64; 2]),
    bank: &TrialBank,
) {
    let mut alternatives = [bank.broad_prior, bank.heavy_tail_prior, bank.prior];
    for i in (axis..ITEMS).step_by(AXES).filter(|&i| used[i]) {
        region.information += bank.items[i].information(ability);
        let uncertain = bank
            .uncertain_likelihood
            .as_ref()
            .unwrap_or(&bank.likelihood);
        for (weights, likelihood) in
            alternatives
                .iter_mut()
                .zip([bank.likelihood[i], bank.likelihood[i], uncertain[i]])
        {
            for (weight, p) in weights.iter_mut().zip(likelihood) {
                *weight *= if observed[i] { p } else { 1.0 - p };
            }
        }
    }
    region.count += 1;
    for (fit, (mean, [low, high])) in region
        .results
        .iter_mut()
        .zip(std::iter::once(baseline).chain(alternatives.map(|weights| estimate(&weights))))
    {
        let error = mean - ability;
        fit.hits += usize::from((low..=high).contains(&ability));
        fit.error += error;
        fit.squared_error += error.powi(2);
        fit.width += high - low;
    }
}

fn run(policy: Policy, length: usize, bank: &TrialBank, people: &[Person], cap: usize) -> Outcome {
    let mut exposed = [0; ITEMS];
    let mut scores = Scores::default();
    let mut by_axis: [[Region; 3]; AXES] = Default::default();
    for (index, person) in people.iter().enumerate() {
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
                Policy::SombraComReserva => {
                    let residual = array::from_fn(|i| {
                        if bank.available[i] {
                            cap.saturating_sub(exposed[i])
                        } else {
                            0
                        }
                    });
                    let remaining = length / AXES - step / AXES;
                    (group..ITEMS)
                        .step_by(AXES)
                        .filter(|&item| {
                            preserves_completion(
                                &residual,
                                &used,
                                item,
                                people.len() - index - 1,
                                remaining,
                            )
                        })
                        .max_by(|&a, &b| {
                            priority(a).total_cmp(&priority(b)).then_with(|| b.cmp(&a))
                        })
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
            if matches!(policy, Policy::SombraComReserva) {
                let band = usize::from(ability >= -1.5) + usize::from(ability > 1.5);
                score_region(
                    &mut by_axis[i][band],
                    ability,
                    &person.responses,
                    &used,
                    i,
                    (mean, [low, high]),
                    bank,
                );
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
        conditional: matches!(policy, Policy::SombraComReserva).then(|| ConditionalCoverage {
            estimators: [
                "normal_nominal",
                "normal_ampliada",
                "student_t3",
                "itens_integrados",
            ],
            regions: ["theta_menor_que_menos_1_5", "centro", "theta_maior_que_1_5"],
            by_axis: by_axis.map(|axis| axis.map(regional_summary)),
            item_uncertainty_available: bank.uncertain_likelihood.is_some(),
        }),
    }
}

// The cohort has identical quotas, complete compatibility within each axis, and at
// most one use of an item per person. A feasible current subset must leave enough
// capped capacity for the future symmetric bipartite assignment.
fn preserves_completion(
    residual: &[usize; ITEMS],
    used: &[bool; ITEMS],
    item: usize,
    future: usize,
    remaining: usize,
) -> bool {
    if used[item] || residual[item] == 0 {
        return false;
    }
    let quota = used
        .iter()
        .enumerate()
        .filter(|&(i, selected)| *selected && i % AXES == item % AXES)
        .count()
        + remaining;
    let capacity: usize = (item % AXES..ITEMS)
        .step_by(AXES)
        .map(|i| (residual[i] - usize::from(i == item)).min(future))
        .sum();
    if capacity < future * quota {
        return false;
    }
    let mut free = 0;
    let mut candidates = 0;
    for i in (item % AXES..ITEMS).step_by(AXES) {
        if i != item && !used[i] && residual[i] > 0 {
            candidates += 1;
            free += usize::from(residual[i] > future);
        }
    }
    candidates >= remaining - 1 && capacity - future * quota >= (remaining - 1).saturating_sub(free)
}

#[derive(Serialize)]
pub(super) struct Optimization {
    seed: u64,
    design: Design,
    longest_combinatorial: usize,
    shortest_pointwise_information: Option<usize>,
    shortest_robust_witness: Option<usize>,
    shortest_observed_marginal_coverage: Option<usize>,
    nominal_coverage: f64,
    required_information: f64,
    alternatives: Vec<Alternative>,
    evaluated: Vec<OptimizationLength>,
    pareto_lengths: Vec<usize>,
}

#[derive(Serialize)]
struct Alternative {
    items: usize,
    minimum_bank_per_axis_at_current_cap: usize,
    minimum_cap_at_current_bank: Option<usize>,
}

#[derive(Serialize)]
struct OptimizationLength {
    items: usize,
    allocation_possible: bool,
    pointwise_information_possible: bool,
    robust_witness: bool,
    reserved_policy: Option<Outcome>,
}

const ANCHORS: [f64; 3] = [-2., 0., 2.];

fn robust_witness(bank: &TrialBank, quota: usize, required: f64) -> bool {
    (0..AXES).all(|axis| {
        let mut values: Vec<_> = (axis..ITEMS)
            .step_by(AXES)
            .filter(|&i| bank.available[i])
            .map(|i| {
                ANCHORS
                    .map(|theta| bank.items[i].information(theta))
                    .into_iter()
                    .fold(f64::INFINITY, f64::min)
            })
            .collect();
        values.sort_by(|a, b| b.total_cmp(a));
        values
            .get(..quota)
            .is_some_and(|v| v.iter().sum::<f64>() >= required)
    })
}

fn optimization(
    seed: u64,
    design: Design,
    bank: &TrialBank,
    people: &[Person],
    cap: usize,
    bank_per_axis: [usize; AXES],
    required: f64,
) -> Optimization {
    const NOMINAL: f64 = 0.90;
    let fewest = *bank_per_axis.iter().min().unwrap();
    let longest = AXES * fewest.min(fewest * cap / people.len());
    let alternatives = LENGTHS
        .into_iter()
        .filter(|&length| length > longest)
        .map(|items| {
            let quota = items / AXES;
            let requests = quota * people.len();
            Alternative {
                items,
                minimum_bank_per_axis_at_current_cap: quota.max(requests.div_ceil(cap)),
                minimum_cap_at_current_bank: (fewest >= quota).then(|| requests.div_ceil(fewest)),
            }
        })
        .collect();
    let mut evaluated: Vec<_> = (AXES..=AXES * fewest)
        .step_by(AXES)
        .map(|items| {
            let quota = items / AXES;
            OptimizationLength {
                items,
                allocation_possible: items <= longest,
                pointwise_information_possible: ANCHORS.into_iter().all(|theta| {
                    information_bound(bank, theta, quota, required).fisher_target_possible
                }),
                robust_witness: robust_witness(bank, quota, required),
                reserved_policy: None,
            }
        })
        .collect();
    let shortest_pointwise_information = evaluated
        .iter()
        .find(|row| row.allocation_possible && row.pointwise_information_possible)
        .map(|row| row.items);
    let shortest_robust_witness = evaluated
        .iter()
        .find(|row| row.allocation_possible && row.robust_witness)
        .map(|row| row.items);
    for row in &mut evaluated {
        if row.allocation_possible {
            row.reserved_policy = Some(run(Policy::SombraComReserva, row.items, bank, people, cap));
        }
    }
    let shortest_observed_marginal_coverage = evaluated
        .iter()
        .find(|row| {
            row.reserved_policy.as_ref().is_some_and(|fit| {
                fit.completed == people.len()
                    && fit
                        .marginal_coverage
                        .is_some_and(|values| values.into_iter().all(|value| value >= NOMINAL))
            })
        })
        .map(|row| row.items);
    let objectives = |row: &OptimizationLength| {
        let fit = row.reserved_policy.as_ref()?;
        if fit.completed != people.len() {
            return None;
        }
        let coverage = fit.marginal_coverage?.into_iter().fold(1.0, f64::min);
        let rmse = fit.rmse?.into_iter().sum::<f64>() / AXES as f64;
        Some([
            row.items as f64,
            rmse,
            (NOMINAL - coverage).max(0.0),
            fit.maximum_exposure,
        ])
    };
    let pareto_lengths = evaluated
        .iter()
        .filter_map(|row| {
            let values = objectives(row)?;
            let dominated = evaluated.iter().filter_map(objectives).any(|candidate| {
                candidate.iter().zip(values).all(|(a, b)| *a <= b)
                    && candidate.iter().zip(values).any(|(a, b)| *a < b)
            });
            (!dominated).then_some(row.items)
        })
        .collect();
    Optimization {
        seed,
        design,
        longest_combinatorial: longest,
        shortest_pointwise_information,
        shortest_robust_witness,
        shortest_observed_marginal_coverage,
        nominal_coverage: NOMINAL,
        required_information: required,
        alternatives,
        evaluated,
        pareto_lengths,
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

fn analyze(seed: u64, design: Design, optimize: bool) -> (Case, Option<Optimization>) {
    let (items, available) = design.bank();
    let sd = design.prior_sd();
    let bank = TrialBank {
        items,
        available,
        prior: distribution(sd),
        broad_prior: distribution(3.0_f64.sqrt() * sd),
        heavy_tail_prior: array::from_fn(|i| (1.0 + (point(i) / sd).powi(2) / 3.0).powi(-2)),
        likelihood: items.map(|item| array::from_fn(|i| item.p(point(i)))),
        uncertain_likelihood: matches!(design, Design::IncertezaNosItens).then(|| {
            items.map(|item| {
                // Three-point Gauss–Hermite for each independent standardized error.
                let nodes = [-3.0_f64.sqrt(), 0.0, 3.0_f64.sqrt()];
                let quadrature = [1.0 / 6.0, 2.0 / 3.0, 1.0 / 6.0];
                array::from_fn(|index| {
                    nodes
                        .into_iter()
                        .zip(quadrature)
                        .map(|(a, wa)| {
                            nodes
                                .into_iter()
                                .zip(quadrature)
                                .map(|(b, wb)| {
                                    wa * wb
                                        * Item {
                                            a: item.a * (0.20 * a).exp(),
                                            b: item.b + 0.40 * b,
                                        }
                                        .p(point(index))
                                })
                                .sum::<f64>()
                        })
                        .sum()
                })
            })
        }),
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
    let optimized = optimize.then(|| {
        optimization(
            seed,
            design,
            &bank,
            &people,
            cap,
            bank_per_axis,
            information,
        )
    });
    (
        Case {
            seed,
            design,
            cohort: COHORT,
            bank_per_axis,
            prior_sd: sd,
            cap_per_item: cap,
            target_local_information: information,
            curve,
        },
        optimized,
    )
}

pub(super) fn cases() -> (Vec<Case>, Vec<Optimization>) {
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
            .map(|design| analyze(seed, design, true))
        })
        .map(|(case, optimization)| (case, optimization.expect("otimização solicitada")))
        .unzip()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exposes_exact_capacity_impossibility_and_preserves_caps() {
        let failed = analyze(37, Design::Referencia, false).0;
        assert!(failed.curve[1].exposure_content_possible);
        let impossible = &failed.curve[3];
        assert!(impossible.content_possible);
        assert!(!impossible.exposure_content_possible);
        assert!(impossible.strategies[2].incomplete > 0);
        assert!(impossible.strategies[2].maximum_exposure <= EXPOSURE);
        assert_eq!(impossible.strategies[0].completed, COHORT);
        let sparse = analyze(37, Design::EixoComPoucosItens, false).0;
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
        let reference = analyze(37, Design::Referencia, false).0;
        let weak = analyze(37, Design::DiscriminacaoBaixa, false).0;
        let center = reference.curve[2].local_information[1]
            .information_by_axis
            .unwrap();
        let other = weak.curve[2].local_information[1]
            .information_by_axis
            .unwrap();
        assert_eq!(center[0], other[0]);
        assert!(other[1] < 0.45 * center[1]);
    }
    #[test]
    fn exact_reserve_completes_entire_cohort_without_weakening_constraints() {
        for design in [Design::Referencia, Design::EixoComPoucosItens] {
            let (historical, study) = analyze(37, design, true);
            let study = study.unwrap();
            assert_eq!(
                study.longest_combinatorial,
                if historical.bank_per_axis[1] < 24 {
                    4
                } else {
                    14
                }
            );
            for row in study.evaluated {
                if let Some(fit) = row.reserved_policy {
                    assert_eq!(fit.completed, COHORT);
                    assert!(fit.maximum_exposure <= EXPOSURE);
                    let conditional = fit.conditional.unwrap();
                    let mut tail_cases = 0;
                    let mut tail_hits = 0.0;
                    for (axis, regions) in conditional.by_axis.iter().enumerate() {
                        let cases = regions
                            .iter()
                            .flatten()
                            .map(|region| region.cases)
                            .sum::<usize>();
                        let hits = regions
                            .iter()
                            .flatten()
                            .map(|region| region.cases as f64 * region.fits[0].coverage)
                            .sum::<f64>();
                        assert_eq!(cases, COHORT);
                        assert!(
                            (fit.marginal_coverage.unwrap()[axis] - hits / cases as f64).abs()
                                < 1e-12
                        );
                        for region in [&regions[0], &regions[2]].into_iter().flatten() {
                            tail_cases += region.cases;
                            tail_hits += region.cases as f64 * region.fits[0].coverage;
                        }
                    }
                    assert_eq!(tail_cases, fit.tail_axes);
                    assert!(
                        (fit.tail_coverage.unwrap() - tail_hits / tail_cases as f64).abs() < 1e-12
                    );
                } else {
                    assert!(!row.allocation_possible);
                }
            }
            assert!(!study.pareto_lengths.is_empty());
        }
    }
}
