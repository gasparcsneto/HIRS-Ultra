use std::array;

use serde::Serialize;

use crate::research::hpcl::{
    adaptive_comparison::{Frontier, Outcome, Paired, compare, frontier},
    exposure_mask, shadow_item,
};

use super::{RHO, SyntheticRandom, dot, factors, logistic};

const BANK: usize = 16;
const CAP: usize = 12;
const PEOPLE: usize = 128;
const POINTS: usize = 19;
const TARGET: f64 = 0.70;

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "snake_case")]
enum Strategy {
    FixedShort,
    FixedFull,
    Fisher,
    Variance,
    Information,
    VarianceRobust,
    VarianceRobustRandomesque,
    Shadow,
}

#[derive(Clone, Copy)]
struct Item {
    a: [f64; 2],
    b: f64,
}

impl Item {
    fn prob(self, theta: [f64; 2]) -> f64 {
        logistic(dot(self.a, theta) + self.b)
    }
}

struct Point {
    theta: [f64; 2],
    weight: f64,
    heavy_share: f64,
    probability: [f64; BANK],
}

fn grid(bank: &[Item; BANK], points: usize, heavy_prior: f64) -> Vec<Point> {
    let radius = 5.4;
    let axis = |i| -radius + 2.0 * radius * i as f64 / (points - 1) as f64;
    let mut grid: Vec<_> = (0..points)
        .flat_map(|i| {
            (0..points).map(move |j| {
                let theta = [axis(i), axis(j)];
                let energy = (theta[0].powi(2) + theta[1].powi(2)
                    - 2.0 * RHO * theta[0] * theta[1])
                    / (1.0 - RHO.powi(2));
                // In two dimensions the t4 and Gaussian share the same
                // normalizing constant before truncation on this grid.
                let gaussian = (1.0 - heavy_prior) * (-0.5 * energy).exp();
                let heavy = heavy_prior * (1.0 + energy / 4.0).powf(-3.0);
                let mass = gaussian + heavy;
                Point {
                    theta,
                    weight: mass,
                    heavy_share: heavy / mass,
                    probability: bank.map(|item| item.prob(theta)),
                }
            })
        })
        .collect();
    let total: f64 = grid.iter().map(|p| p.weight).sum();
    grid.iter_mut().for_each(|point| point.weight /= total);
    grid
}

fn moments(grid: &[Point], posterior: &[f64]) -> ([f64; 2], [f64; 2], f64) {
    let mut mean = [0.0; 2];
    let mut second = [0.0; 2];
    let mut cross = 0.0;
    for (point, &weight) in grid.iter().zip(posterior) {
        for i in 0..2 {
            mean[i] += weight * point.theta[i];
            second[i] += weight * point.theta[i].powi(2);
        }
        cross += weight * point.theta[0] * point.theta[1];
    }
    (
        mean,
        array::from_fn(|i| (second[i] - mean[i].powi(2)).max(0.0)),
        cross - mean[0] * mean[1],
    )
}

fn entropy(p: f64) -> f64 {
    let term = |x: f64| if x > 0.0 { -x * x.ln() } else { 0.0 };
    term(p) + term(1.0 - p)
}

fn quantile(grid: &[Point], posterior: &[f64], axis: usize, q: f64, points: usize) -> f64 {
    let mut marginal = vec![0.0; points];
    for (i, p) in posterior.iter().enumerate() {
        marginal[if axis == 0 { i / points } else { i % points }] += p;
    }
    let step = grid[1].theta[1] - grid[0].theta[1];
    let mut total = 0.0;
    for (i, p) in marginal.into_iter().enumerate() {
        if total + p >= q {
            // Linear interpolation inside a quadrature cell aids interpretation
            // at a finite resolution. The scenario sweep checks that choice.
            return grid[0].theta[axis] + step * (i as f64 - 0.5 + (q - total) / p);
        }
        total += p;
    }
    grid[grid.len() - 1].theta[axis]
}

struct Estimate {
    used: Vec<usize>,
    mean: [f64; 2],
    sd: [f64; 2],
    intervals: [[f64; 2]; 2],
    simultaneous: [[f64; 2]; 2],
    stopped_by_precision: bool,
    infeasible: bool,
    exclusions: usize,
    heavy_posterior: f64,
}

fn assess(
    strategy: Strategy,
    bank: &[Item; BANK],
    grid: &[Point],
    points: usize,
    responses: [bool; BANK],
    random: &mut SyntheticRandom,
) -> Estimate {
    let mut posterior: Vec<_> = grid.iter().map(|x| x.weight).collect();
    let mut used = Vec::new();
    let mut seen = [false; BANK];
    let mut per_content = [0; 2];
    let mut stopped_by_precision = false;
    let mut infeasible = false;
    let allowed = if matches!(strategy, Strategy::Shadow) {
        exposure_mask(
            bank.map(|item| {
                if item.a.iter().map(|a| a * a).sum::<f64>() > 2.0 {
                    0.72
                } else {
                    0.91
                }
            }),
            2,
            CAP / 2,
            random,
        )
    } else {
        [true; BANK]
    };
    let limit = match strategy {
        Strategy::FixedShort => 8,
        Strategy::FixedFull => BANK,
        _ => CAP,
    };
    while used.len() < limit {
        let (mean, variance, covariance) = moments(grid, &posterior);
        let next = match strategy {
            Strategy::FixedShort | Strategy::FixedFull => used.len(),
            criterion => {
                if per_content.iter().all(|n| *n >= 2)
                    && variance.iter().all(|v| v.sqrt() <= TARGET)
                {
                    stopped_by_precision = true;
                    break;
                }
                let priority = |item: usize| {
                    if matches!(criterion, Strategy::Fisher) {
                        let [a, b] = bank[item].a;
                        let pa = variance[0] * a + covariance * b;
                        let pb = covariance * a + variance[1] * b;
                        let p = bank[item].prob(mean);
                        let odds = p * (1.0 - p);
                        return odds * (pa * pa + pb * pb) / (1.0 + odds * (pa * a + pb * b));
                    }
                    let information = matches!(criterion, Strategy::Information);
                    let mut expected_positive = 0.0;
                    let mut expected_entropy = 0.0;
                    let mut cross = [0.0; 2];
                    for (point, &weight) in grid.iter().zip(&posterior) {
                        let p = point.probability[item];
                        expected_positive += weight * p;
                        if information {
                            expected_entropy += weight * entropy(p);
                        } else {
                            for i in 0..2 {
                                cross[i] += weight * p * (point.theta[i] - mean[i]);
                            }
                        }
                    }
                    if information {
                        entropy(expected_positive) - expected_entropy
                    } else {
                        dot(cross, cross)
                            / (expected_positive * (1.0 - expected_positive)).max(1e-12)
                    }
                };
                let under_covered = per_content.iter().any(|n| *n < 2);
                let ranking = (0..BANK)
                    .filter(|&i| !seen[i] && (!under_covered || per_content[i % 2] < 2))
                    .map(|i| (i, priority(i)));
                if matches!(criterion, Strategy::Shadow) {
                    let Some(item) = shadow_item(&seen, &allowed, 2, CAP / 2, 2, priority) else {
                        infeasible = true;
                        break;
                    };
                    item
                } else if matches!(criterion, Strategy::VarianceRobustRandomesque) {
                    let mut candidates: Vec<_> = ranking.collect();
                    candidates.sort_by(|a, b| b.1.total_cmp(&a.1).then_with(|| b.0.cmp(&a.0)));
                    let length = candidates.len().min(3);
                    candidates[(random.uniform() * length as f64) as usize].0
                } else {
                    ranking
                        .max_by(|a, b| a.1.total_cmp(&b.1))
                        .expect("itens suficientes para cobertura")
                        .0
                }
            }
        };
        used.push(next);
        seen[next] = true;
        per_content[next % 2] += 1;
        let mut sum = 0.0;
        for (point, p) in grid.iter().zip(&mut posterior) {
            let likelihood = point.probability[next];
            *p *= if responses[next] {
                likelihood
            } else {
                1.0 - likelihood
            };
            sum += *p;
        }
        posterior.iter_mut().for_each(|p| *p /= sum);
    }
    let (mean, variance, _) = moments(grid, &posterior);
    let interval = |axis, tail| {
        [
            quantile(grid, &posterior, axis, tail, points),
            quantile(grid, &posterior, axis, 1.0 - tail, points),
        ]
    };
    Estimate {
        used,
        mean,
        sd: variance.map(f64::sqrt),
        intervals: array::from_fn(|i| interval(i, 0.05)),
        simultaneous: array::from_fn(|i| interval(i, 0.025)),
        stopped_by_precision,
        infeasible,
        exclusions: allowed.iter().filter(|&&x| !x).count(),
        heavy_posterior: grid
            .iter()
            .zip(&posterior)
            .map(|(p, w)| p.heavy_share * w)
            .sum(),
    }
}

#[derive(Default)]
struct Totals {
    n: usize,
    length: usize,
    bias: [f64; 2],
    squared: [f64; 2],
    hits: [usize; 2],
    simultaneous_hits: usize,
    sd: [f64; 2],
}

impl Totals {
    fn add(&mut self, theta: [f64; 2], fitted: &Estimate) {
        self.n += 1;
        self.length += fitted.used.len();
        let contains = |range: [f64; 2], i: usize| (range[0]..=range[1]).contains(&theta[i]);
        self.simultaneous_hits += usize::from((0..2).all(|i| contains(fitted.simultaneous[i], i)));
        for (i, true_ability) in theta.into_iter().enumerate() {
            let error = fitted.mean[i] - true_ability;
            self.bias[i] += error;
            self.squared[i] += error.powi(2);
            self.hits[i] += usize::from(contains(fitted.intervals[i], i));
            self.sd[i] += fitted.sd[i];
        }
    }

    fn report(self) -> Metrics {
        let n = self.n as f64;
        Metrics {
            people: self.n,
            mean_items: self.length as f64 / n,
            bias: self.bias.map(|x| x / n),
            rmse: self.squared.map(|x| (x / n).sqrt()),
            coverage90: self.hits.map(|x| x as f64 / n),
            joint_bonferroni: self.simultaneous_hits as f64 / n,
            mean_sd: self.sd.map(|x| x / n),
        }
    }
}

#[derive(Serialize)]
struct Metrics {
    people: usize,
    mean_items: f64,
    bias: [f64; 2],
    rmse: [f64; 2],
    coverage90: [f64; 2],
    joint_bonferroni: f64,
    mean_sd: [f64; 2],
}

#[derive(Serialize)]
struct Comparison {
    policy: Strategy,
    all: Metrics,
    central: Option<Metrics>,
    tails: Option<Metrics>,
    precision_stops: usize,
    shadow_infeasible: usize,
    mean_excluded_items: f64,
    max_item_exposure: f64,
    content_coverage: f64,
    coverage_mc_se: [f64; 2],
    posterior_heavy_component: Option<f64>,
}

#[derive(Serialize)]
pub(super) struct Scenario {
    seed: u64,
    distribution: &'static str,
    bank: &'static str,
    points_per_axis: usize,
    target_sd_each_axis: f64,
    strategies: Vec<Comparison>,
    paired: Vec<Paired<Strategy, 2>>,
    tradeoffs: Frontier<Strategy>,
}

fn scenario(
    seed: u64,
    distribution: &'static str,
    bank_kind: &'static str,
    points: usize,
    participants: usize,
    robust: bool,
) -> Scenario {
    let bank = array::from_fn(|i| {
        let axis = i % 2;
        let mut a = [0.0; 2];
        a[axis] = 1.25 + 0.14 * ((i * 7) % 5) as f64;
        a[1 - axis] = if i > 7 {
            if axis == 0 { 0.43 } else { -0.36 }
        } else {
            0.0
        };
        let b = (i / 2) as f64 * 0.55 - 1.93;
        match bank_kind {
            "baixa_discriminacao" => a = a.map(|loading| loading * 0.48),
            "banco_heterogeneo" if i % 3 == 0 => a = a.map(|loading| loading * 0.55),
            _ => (),
        }
        Item {
            a,
            b: if bank_kind == "centrado" { b * 0.35 } else { b },
        }
    });
    let normal = grid(&bank, points, 0.0);
    let mixture = robust.then(|| grid(&bank, points, 0.35));
    let mut rng = SyntheticRandom(seed);
    let people: Vec<_> = (0..participants)
        .map(|i| {
            let mut theta = factors([rng.normal(), rng.normal()], RHO);
            match distribution {
                "caudas_ampliadas" => {
                    theta = theta.map(|x| x * if i % 3 == 0 { 1.85 } else { 0.85 })
                }
                "media_deslocada" => {
                    theta[0] += 0.85;
                    theta[1] -= 0.6;
                }
                _ => (),
            }
            (theta, bank.map(|item| rng.uniform() < item.prob(theta)))
        })
        .collect();
    let evaluated: Vec<_> = [
        Strategy::FixedShort,
        Strategy::FixedFull,
        Strategy::Fisher,
        Strategy::Variance,
        Strategy::Information,
    ]
    .into_iter()
    .chain(
        robust
            .then_some([
                Strategy::VarianceRobust,
                Strategy::VarianceRobustRandomesque,
                Strategy::Shadow,
            ])
            .into_iter()
            .flatten(),
    )
    .map(|policy| {
        let heavy = matches!(
            policy,
            Strategy::VarianceRobust | Strategy::VarianceRobustRandomesque | Strategy::Shadow
        );
        let grid = if heavy {
            mixture.as_ref().expect("grade de mistura")
        } else {
            &normal
        };
        let mut random = SyntheticRandom(seed + 711_000);
        let mut heavy_posterior = 0.0;
        let mut all = Totals::default();
        let mut central = Totals::default();
        let mut tails = Totals::default();
        let mut exposures = [0; BANK];
        let mut outcomes = Vec::with_capacity(participants);
        let mut precision_stops = 0;
        let mut covered = 0;
        let mut infeasible = 0;
        let mut excluded = 0;
        for &(theta, responses) in &people {
            let run = assess(policy, &bank, grid, points, responses, &mut random);
            heavy_posterior += run.heavy_posterior;
            infeasible += usize::from(run.infeasible);
            excluded += run.exclusions;
            all.add(theta, &run);
            let tail = theta.iter().any(|x| x.abs() >= 1.5);
            if tail {
                tails.add(theta, &run);
            } else {
                central.add(theta, &run);
            }
            let even = run.used.iter().filter(|&&i| i % 2 == 0).count();
            let content = even >= 2 && run.used.len() - even >= 2;
            covered += usize::from(content);
            outcomes.push(Outcome {
                covered: array::from_fn(|axis| {
                    (run.intervals[axis][0]..=run.intervals[axis][1]).contains(&theta[axis])
                }),
                squared_error: array::from_fn(|axis| (run.mean[axis] - theta[axis]).powi(2)),
                posterior_sd: run.sd,
                items: run.used.len(),
                content,
                tail,
            });
            precision_stops += usize::from(run.stopped_by_precision);
            for item in run.used {
                exposures[item] += 1;
            }
        }
        let all = all.report();
        let coverage_mc_se = all
            .coverage90
            .map(|p| (p * (1.0 - p) / participants as f64).sqrt());
        (
            Comparison {
                policy,
                all,
                central: (central.n > 0).then(|| central.report()),
                tails: (tails.n > 0).then(|| tails.report()),
                precision_stops,
                shadow_infeasible: infeasible,
                mean_excluded_items: excluded as f64 / participants as f64,
                max_item_exposure: *exposures.iter().max().unwrap() as f64 / participants as f64,
                content_coverage: covered as f64 / participants as f64,
                coverage_mc_se,
                posterior_heavy_component: heavy.then_some(heavy_posterior / participants as f64),
            },
            outcomes,
        )
    })
    .collect();
    let contrasts = if robust {
        &[(5, 3), (6, 5), (7, 5), (7, 6), (7, 0)][..]
    } else {
        &[(2, 0), (3, 0), (4, 3)][..]
    };
    let paired = contrasts
        .iter()
        .map(|&(a, b)| {
            let (new, people) = &evaluated[a];
            let (reference, paired_people) = &evaluated[b];
            compare(
                new.policy,
                reference.policy,
                people,
                paired_people,
                new.max_item_exposure - reference.max_item_exposure,
            )
        })
        .collect();
    let tradeoffs =
        frontier(evaluated.iter().map(|(summary, sample)| {
            (summary.policy, sample.as_slice(), summary.max_item_exposure)
        }));
    Scenario {
        seed,
        distribution,
        bank: bank_kind,
        points_per_axis: points,
        target_sd_each_axis: TARGET,
        strategies: evaluated.into_iter().map(|(summary, _)| summary).collect(),
        paired,
        tradeoffs,
    }
}

pub(super) fn scenarios() -> Vec<Scenario> {
    let mut trials: Vec<_> = [
        "normal_correlacionada",
        "caudas_ampliadas",
        "media_deslocada",
    ]
    .into_iter()
    .enumerate()
    .flat_map(|(i, distribution)| {
        [15, 27, 44].map(|seed| {
            scenario(
                seed + 80_000,
                distribution,
                if (seed + i as u64).is_multiple_of(2) {
                    "centrado"
                } else {
                    "distribuido"
                },
                POINTS,
                PEOPLE,
                false,
            )
        })
    })
    .collect();
    trials.push(scenario(
        80_015,
        "normal_correlacionada",
        "distribuido",
        29,
        PEOPLE,
        false,
    ));
    trials.push(scenario(
        80_015,
        "normal_correlacionada",
        "baixa_discriminacao",
        POINTS,
        PEOPLE,
        false,
    ));
    // Paired outcomes isolate the prior change, then the selection change.
    for (seed, distribution, bank, people) in [
        (81_109, "caudas_ampliadas", "distribuido", 256),
        (81_110, "media_deslocada", "distribuido", 256),
        (81_111, "normal_correlacionada", "centrado", 256),
        (81_112, "caudas_ampliadas", "baixa_discriminacao", 360),
        (81_213, "normal_correlacionada", "banco_heterogeneo", 384),
        (81_214, "media_deslocada", "banco_heterogeneo", 384),
    ] {
        trials.push(scenario(seed, distribution, bank, POINTS, people, true));
    }
    trials
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn robust_prior_and_randomesque_are_reproducible_without_losing_coverage() {
        let result = scenario(81_109, "caudas_ampliadas", "distribuido", POINTS, 96, true);
        let paired = scenario(81_109, "caudas_ampliadas", "distribuido", POINTS, 96, true);
        let varied = &result.strategies[6];
        assert_eq!(varied.content_coverage, 1.0);
        assert!(varied.all.mean_items <= CAP as f64);
        assert!(varied.max_item_exposure < 1.0);
        assert_eq!(varied.all.coverage90, paired.strategies[6].all.coverage90);
        assert!((0.0..=1.0).contains(&varied.posterior_heavy_component.unwrap()));
        assert!(result.strategies[3].posterior_heavy_component.is_none());
    }

    #[test]
    fn adaptation_enforces_coverage_and_reports_exposure_and_precision_by_region() {
        let trial = scenario(
            80015,
            "normal_correlacionada",
            "distribuido",
            POINTS,
            PEOPLE,
            false,
        );
        for result in trial.strategies {
            assert_eq!(result.all.people, PEOPLE);
            assert_eq!(result.content_coverage, 1.0);
            assert!(result.all.mean_items >= 4.0);
            assert!((0.0..=1.0).contains(&result.max_item_exposure));
            assert!(result.central.unwrap().people + result.tails.unwrap().people == PEOPLE);
            assert!(
                result
                    .all
                    .coverage90
                    .iter()
                    .all(|p| (0.0..=1.0).contains(p))
            );
        }
        let hard = scenario(
            80015,
            "normal_correlacionada",
            "baixa_discriminacao",
            POINTS,
            PEOPLE,
            false,
        );
        assert!(
            hard.strategies[2..]
                .iter()
                .any(|policy| policy.precision_stops < PEOPLE)
        );
        assert!(entropy(0.5) > entropy(0.1) && entropy(1.0) == 0.0);
    }
}
