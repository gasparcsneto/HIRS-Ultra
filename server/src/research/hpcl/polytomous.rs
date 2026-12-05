//! Synthetic ordinal calibration and adaptive assessment on an anchored scale.
use std::{array, sync::LazyLock};

use serde::Serialize;

use super::{SyntheticRandom, logistic};

const GRID: usize = 61;
const CATEGORIES: usize = 3;
const TRAIN_GRID: usize = 41;
const REPEATS: usize = 80;
const BANK: usize = 15;
const PEOPLE: usize = 192;
const SEEDS: [u64; 3] = [47, 91, 153];
const MIN_ITEMS: usize = 4;
const TARGET_SD: f64 = 0.48;

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Family {
    Grm,
    Pcm,
    Gpcm,
}

#[derive(Clone, Copy, Debug, Serialize)]
struct Item {
    family: Family,
    slope: f64,
    steps: [f64; 2],
}

impl Item {
    fn distribution(self, theta: f64) -> ([f64; CATEGORIES], [f64; CATEGORIES]) {
        let a = self.slope;
        let [b0, b1] = self.steps;
        if self.family == Family::Grm {
            let x = a * (theta - b0);
            let y = a * (theta - b1);
            let [s0, s1] = [logistic(x), logistic(y)];
            let middle = s0 * logistic(-y) * (-(a * (b0 - b1)).exp_m1());
            let p = [logistic(-x), middle, s1];
            return (
                p,
                [
                    -a * s0 * p[0],
                    a * middle * (1.0 - s0 - s1),
                    a * s1 * logistic(-y),
                ],
            );
        }
        let logits = [0.0, a * (theta - b0), a * (2.0 * theta - b0 - b1)];
        let maximum = logits.into_iter().fold(f64::NEG_INFINITY, f64::max);
        let weights = logits.map(|z| (z - maximum).exp());
        let total = weights.iter().sum::<f64>();
        let p = weights.map(|weight| weight / total);
        let mean = p[1] + 2.0 * p[2];
        (p, array::from_fn(|k| a * (k as f64 - mean) * p[k]))
    }

    fn information(self, theta: f64) -> f64 {
        let (p, derivative) = self.distribution(theta);
        p.into_iter()
            .zip(derivative)
            .filter(|(p, _)| *p > 0.0)
            .map(|(p, derivative)| derivative.powi(2) / p)
            .sum()
    }

    fn draw(self, theta: f64, rng: &mut SyntheticRandom) -> usize {
        let ([first, middle, _], _) = self.distribution(theta);
        let draw = rng.uniform();
        if draw < first {
            0
        } else if draw < first + middle {
            1
        } else {
            2
        }
    }
}

fn grid_theta(i: usize) -> f64 {
    -5.0 + 10.0 * i as f64 / (GRID - 1) as f64
}

fn train_theta(i: usize) -> f64 {
    -2.5 + 5.0 * i as f64 / (TRAIN_GRID - 1) as f64
}

fn observations(item: Item, rng: &mut SyntheticRandom) -> [[usize; CATEGORIES]; TRAIN_GRID] {
    array::from_fn(|i| {
        let theta = train_theta(i);
        let mut counts = [0; CATEGORIES];
        for _ in 0..REPEATS {
            counts[item.draw(theta, rng)] += 1;
        }
        counts
    })
}

fn neg_log_likelihood(item: Item, counts: &[[usize; CATEGORIES]; TRAIN_GRID]) -> f64 {
    counts
        .iter()
        .enumerate()
        .map(|(i, row)| {
            let (p, _) = item.distribution(train_theta(i));
            row.iter()
                .zip(p)
                .map(|(n, probability)| -(*n as f64) * probability.max(f64::MIN_POSITIVE).ln())
                .sum::<f64>()
        })
        .sum::<f64>()
        / (TRAIN_GRID * REPEATS) as f64
}

fn candidate(family: Family, p: [f64; 3]) -> Option<Item> {
    let item = Item {
        family,
        slope: if family == Family::Pcm {
            1.0
        } else {
            p[0].exp()
        },
        steps: [p[1], p[2]],
    };
    ((0.4..=3.0).contains(&item.slope)
        && item.steps.iter().all(|step| step.abs() <= 3.5)
        && (family != Family::Grm || item.steps[1] - item.steps[0] >= 0.08))
        .then_some(item)
}

fn calibrate(
    family: Family,
    counts: &[[usize; CATEGORIES]; TRAIN_GRID],
) -> Result<(Item, usize), &'static str> {
    if (0..CATEGORIES).any(|k| counts.iter().map(|row| row[k]).sum::<usize>() < 40) {
        return Err("categoria_sem_suporte");
    }
    let mut p = [0.0, -0.6, 0.6];
    let dimensions = if family == Family::Pcm { 1..3 } else { 0..3 };
    let mut step = 0.3;
    let mut loss = neg_log_likelihood(candidate(family, p).expect("estimativa inicial"), counts);
    for iteration in 1..=300 {
        let mut improved = false;
        for coordinate in dimensions.clone() {
            let mut best = p;
            for direction in [-1.0, 1.0] {
                let mut next = p;
                next[coordinate] += direction * step;
                if let Some(item) = candidate(family, next) {
                    let value = neg_log_likelihood(item, counts);
                    if value < loss - 1e-13 {
                        improved = true;
                        best = next;
                        loss = value;
                    }
                }
            }
            p = best;
        }
        if !improved {
            step *= 0.5;
        }
        if step < 1e-5 {
            let item = candidate(family, p).expect("busca em domínio admissível");
            if item.slope < 0.41
                || item.slope > 2.99
                || item.steps.iter().any(|x| x.abs() > 3.49)
                || (family == Family::Grm && item.steps[1] - item.steps[0] < 0.09)
            {
                return Err("solucao_na_fronteira");
            }
            return Ok((item, iteration));
        }
    }
    Err("limite_de_iteracoes")
}

struct Posterior {
    mass: [f64; GRID],
}

impl Posterior {
    fn normal() -> Self {
        let mut mass = array::from_fn(|i| (-0.5 * grid_theta(i).powi(2)).exp());
        let total = mass.iter().sum::<f64>();
        mass.iter_mut().for_each(|p| *p /= total);
        Self { mass }
    }

    fn update(&mut self, item: Item, response: usize) {
        let mut total = 0.0;
        for (i, mass) in self.mass.iter_mut().enumerate() {
            *mass *= item.distribution(grid_theta(i)).0[response];
            total += *mass;
        }
        self.mass.iter_mut().for_each(|p| *p /= total);
    }

    fn moments(&self) -> (f64, f64) {
        let mean = self
            .mass
            .iter()
            .enumerate()
            .map(|(i, p)| p * grid_theta(i))
            .sum::<f64>();
        let variance = self
            .mass
            .iter()
            .enumerate()
            .map(|(i, p)| p * (grid_theta(i) - mean).powi(2))
            .sum();
        (mean, variance)
    }

    fn quantile(&self, q: f64) -> f64 {
        let mut total = 0.0;
        for (i, p) in self.mass.iter().enumerate() {
            total += p;
            if total >= q {
                let previous = grid_theta(i) - 5.0 / (GRID - 1) as f64;
                return previous + 10.0 * (1.0 - (total - q) / p) / (GRID - 1) as f64;
            }
        }
        grid_theta(GRID - 1)
    }

    fn expected_variance_reduction(&self, item: Item) -> f64 {
        // Law of total variance: Var(E[theta | response]) over the predictive response law.
        let (mean, _) = self.moments();
        let mut predictive = [0.0; CATEGORIES];
        let mut first = [0.0; CATEGORIES];
        for (i, mass) in self.mass.iter().copied().enumerate() {
            let theta = grid_theta(i);
            let (p, _) = item.distribution(theta);
            for k in 0..CATEGORIES {
                let joint = mass * p[k];
                predictive[k] += joint;
                first[k] += theta * joint;
            }
        }
        first
            .into_iter()
            .zip(predictive)
            .filter(|(_, p)| *p > 0.0)
            .map(|(m, p)| p * (m / p - mean).powi(2))
            .sum()
    }
}

#[derive(Serialize)]
struct Curve {
    theta: f64,
    probabilities: [f64; CATEGORIES],
    information: f64,
}

#[derive(Serialize)]
struct Calibration {
    seed: u64,
    simulated: Item,
    estimated: Option<Item>,
    iterations: Option<usize>,
    abstention: Option<&'static str>,
    validation_log_loss: Option<f64>,
    reference_log_loss: f64,
    curve: Vec<Curve>,
    observed_category_counts: [usize; CATEGORIES],
}

fn calibration(family: Family, seed: u64) -> Calibration {
    let slope = match family {
        Family::Pcm => 1.0,
        Family::Gpcm => 1.28,
        Family::Grm => 1.42,
    };
    let simulated = Item {
        family,
        slope,
        steps: if family == Family::Gpcm {
            [0.28, -0.44]
        } else {
            [-0.72, 0.84]
        },
    };
    let counts = observations(simulated, &mut SyntheticRandom(seed + 6000));
    let observed_category_counts: [usize; CATEGORIES] =
        array::from_fn(|k| counts.iter().map(|row| row[k]).sum());
    let fit = calibrate(family, &counts);
    let estimated = fit.ok().map(|(item, _)| item);
    let mut rng = SyntheticRandom(seed + 7000);
    let holdout: Vec<_> = (0..500)
        .map(|_| {
            let theta = rng.normal();
            (theta, simulated.draw(theta, &mut rng))
        })
        .collect();
    let loss = |item: Item| {
        -holdout
            .iter()
            .map(|&(theta, response)| item.distribution(theta).0[response].ln())
            .sum::<f64>()
            / holdout.len() as f64
    };
    Calibration {
        seed,
        simulated,
        estimated,
        iterations: fit.ok().map(|(_, iterations)| iterations),
        abstention: fit.err(),
        validation_log_loss: estimated.map(loss),
        reference_log_loss: loss(Item {
            family,
            slope: 1.0,
            steps: [-0.5, 0.5],
        }),
        curve: estimated.map_or_else(Vec::new, |item| {
            (-8..=8)
                .map(|i| {
                    let theta = f64::from(i) / 2.0;
                    Curve {
                        theta,
                        probabilities: item.distribution(theta).0,
                        information: item.information(theta),
                    }
                })
                .collect()
        }),
        observed_category_counts,
    }
}

#[derive(Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Strategy {
    FixedShort,
    FixedFull,
    Fisher,
    PosteriorReduction,
}

#[derive(Serialize)]
struct Trace {
    item: usize,
    content: usize,
    response: usize,
    posterior_sd: f64,
}

#[derive(Serialize)]
struct Run {
    trace: Vec<Trace>,
    estimate: f64,
    posterior_sd: f64,
    interval90: [f64; 2],
    information_at_estimate: f64,
    measurement_se: f64,
    covered: usize,
    stopping: &'static str,
}

fn assessment(bank: &[Item; BANK], responses: [usize; BANK], strategy: Strategy) -> Run {
    let mut posterior = Posterior::normal();
    let mut seen = [false; BANK];
    let mut coverage = [false; 3];
    let mut trace = Vec::new();
    let limit = if strategy == Strategy::FixedShort {
        6
    } else if strategy == Strategy::FixedFull {
        BANK
    } else {
        12
    };
    let mut stopping = "limite_de_itens";
    while trace.len() < limit {
        let (estimate, variance) = posterior.moments();
        let complete_coverage = coverage.iter().all(|covered| *covered);
        let item = if matches!(strategy, Strategy::FixedFull | Strategy::FixedShort) {
            trace.len()
        } else {
            if complete_coverage && trace.len() >= MIN_ITEMS && variance.sqrt() <= TARGET_SD {
                stopping = "precisao_e_cobertura";
                break;
            }
            let priority = |i: usize| {
                if strategy == Strategy::Fisher {
                    bank[i].information(estimate)
                } else {
                    posterior.expected_variance_reduction(bank[i])
                }
            };
            (0..BANK)
                .filter(|&i| !seen[i] && (complete_coverage || !coverage[i % 3]))
                .max_by(|&a, &b| priority(a).total_cmp(&priority(b)))
                .expect("banco com opções restantes")
        };
        seen[item] = true;
        coverage[item % 3] = true;
        posterior.update(bank[item], responses[item]);
        trace.push(Trace {
            item: item + 1,
            content: item % 3 + 1,
            response: responses[item],
            posterior_sd: posterior.moments().1.sqrt(),
        });
    }
    let (estimate, variance) = posterior.moments();
    let information_at_estimate = bank
        .iter()
        .zip(seen)
        .filter(|(_, used)| *used)
        .map(|(item, _)| item.information(estimate))
        .sum::<f64>();
    Run {
        trace,
        estimate,
        posterior_sd: variance.sqrt(),
        interval90: [posterior.quantile(0.05), posterior.quantile(0.95)],
        information_at_estimate,
        measurement_se: 1.0 / information_at_estimate.sqrt(),
        covered: coverage.iter().filter(|&&cover| cover).count(),
        stopping,
    }
}

#[derive(Serialize)]
struct Comparison {
    strategy: Strategy,
    mean_items: f64,
    rmse: f64,
    coverage90: f64,
    content_coverage: f64,
    precision_stops: usize,
    example: Run,
}

#[derive(Serialize)]
struct CatTrial {
    seed: u64,
    people: usize,
    strategies: Vec<Comparison>,
}

fn cat(seed: u64) -> CatTrial {
    let bank = array::from_fn(|i| {
        let location = (i / 3) as f64 * 0.78 - 1.56;
        Item {
            family: Family::Gpcm,
            slope: [0.78, 1.53, 1.16, 1.78, 0.94][(i * 7) % 5],
            steps: [location - 0.62, location + 0.62],
        }
    });
    let mut rng = SyntheticRandom(seed + 8000);
    let people: Vec<_> = (0..PEOPLE)
        .map(|_| {
            let theta = rng.normal();
            (theta, bank.map(|item| item.draw(theta, &mut rng)))
        })
        .collect();
    let strategies = [
        Strategy::FixedShort,
        Strategy::FixedFull,
        Strategy::Fisher,
        Strategy::PosteriorReduction,
    ]
    .into_iter()
    .map(|strategy| {
        let (mut count, mut squared, mut coverage, mut content, mut precision) = (0, 0.0, 0, 0, 0);
        for &(theta, responses) in &people {
            let run = assessment(&bank, responses, strategy);
            count += run.trace.len();
            squared += (run.estimate - theta).powi(2);
            coverage += usize::from((run.interval90[0]..=run.interval90[1]).contains(&theta));
            content += usize::from(run.covered == 3);
            precision += usize::from(run.stopping == "precisao_e_cobertura");
        }
        Comparison {
            strategy,
            mean_items: count as f64 / PEOPLE as f64,
            rmse: (squared / PEOPLE as f64).sqrt(),
            coverage90: coverage as f64 / PEOPLE as f64,
            content_coverage: content as f64 / PEOPLE as f64,
            precision_stops: precision,
            example: assessment(&bank, people[0].1, strategy),
        }
    })
    .collect();
    CatTrial {
        seed,
        people: PEOPLE,
        strategies,
    }
}

#[derive(Serialize)]
pub struct Report {
    version: &'static str,
    evidence: &'static str,
    training_anchor: &'static str,
    calibrations: Vec<Calibration>,
    cat: Vec<CatTrial>,
    target_posterior_sd: f64,
}

pub static REPORT: LazyLock<Report> = LazyLock::new(|| Report {
    version: "1.0.0",
    evidence: "simulacao_exclusiva",
    training_anchor: "theta_conhecido_no_treino_sintetico",
    calibrations: [Family::Grm, Family::Pcm, Family::Gpcm]
        .into_iter()
        .flat_map(|family| SEEDS.map(|seed| calibration(family, seed)))
        .collect(),
    cat: SEEDS.map(cat).into(),
    target_posterior_sd: TARGET_SD,
});

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn probabilities_and_information_agree_with_finite_differences() {
        for family in [Family::Grm, Family::Pcm, Family::Gpcm] {
            let item = Item {
                family,
                slope: 1.0,
                steps: [-0.6, 0.8],
            };
            for theta in [-8.0, -1.0, 0.0, 2.0, 8.0] {
                let (p, derivative) = item.distribution(theta);
                let lower = item.distribution(theta - 1e-5).0;
                let upper = item.distribution(theta + 1e-5).0;
                assert!((p.iter().sum::<f64>() - 1.0).abs() < 1e-12);
                assert!(p.iter().all(|p| *p > 0.0));
                assert!(item.information(theta).is_finite() && item.information(theta) > 0.0);
                for k in 0..3 {
                    assert!((derivative[k] - (upper[k] - lower[k]) / 2e-5).abs() < 1e-9);
                }
            }
        }
    }

    #[test]
    fn simulated_calibration_recovers_ordinal_item_parameters_and_abstains() {
        for case in &REPORT.calibrations {
            let fitted = case.estimated.expect("suporte sintético");
            assert!(
                (case.simulated.slope - fitted.slope).abs() < 0.24,
                "{fitted:?}"
            );
            assert!(
                fitted
                    .steps
                    .iter()
                    .zip(case.simulated.steps)
                    .all(|(a, b)| (a - b).abs() < 0.22),
                "{fitted:?}"
            );
            assert!(case.validation_log_loss.unwrap() <= case.reference_log_loss + 0.015);
        }
        assert_eq!(
            calibrate(Family::Grm, &[[80, 0, 0]; TRAIN_GRID]).unwrap_err(),
            "categoria_sem_suporte"
        );
        assert!(candidate(Family::Grm, [0.0, 1.0, -1.0]).is_none());
        assert!(candidate(Family::Gpcm, [0.0, 1.0, -1.0]).is_some());
    }

    #[test]
    fn adaptive_strategies_respect_limits_and_cover_content_in_paired_evaluation() {
        for trial in &REPORT.cat {
            for result in &trial.strategies {
                assert!(result.content_coverage >= 0.999);
                assert!((0.76..0.99).contains(&result.coverage90));
                assert!(result.rmse.is_finite() && result.example.measurement_se.is_finite());
                assert_eq!(
                    result.example.trace.len(),
                    result
                        .example
                        .trace
                        .iter()
                        .map(|row| row.item)
                        .collect::<std::collections::BTreeSet<_>>()
                        .len()
                );
            }
            for result in &trial.strategies[2..] {
                assert!((MIN_ITEMS as f64..12.01).contains(&result.mean_items));
                assert!(result.precision_stops > 0 && result.mean_items < 12.0);
                assert!(result.rmse <= trial.strategies[0].rmse + 0.08);
            }
        }
    }
}
