//! Synthetic marginal 2PL calibration on an anchored standard-normal ability scale.
use std::array;

use nalgebra::{SMatrix, SVector};
use serde::Serialize;

use super::{ITEMS, Pattern, SyntheticRandom, brier, fit, logistic, predictive, variance};

const TRAIN: usize = 3_200;
const EVAL: usize = 700;
const GRID: usize = 51;
const PATTERNS: usize = 1 << ITEMS;
const LIMIT: usize = ITEMS * 2;
const TRUE_SLOPES: [f64; ITEMS] = [0.58, 1.9, 1.27, 0.67, 1.65, 0.91];
const TRUE_DIFFICULTIES: [f64; ITEMS] = [-1.5, -0.8, -0.25, 0.3, 0.75, 1.4];
type Parameters = SVector<f64, LIMIT>;

#[derive(Serialize)]
struct ItemDiagnostics {
    proportion_positive: f64,
    corrected_item_total: Option<f64>,
}

fn item_diagnostics(data: &[Pattern]) -> [ItemDiagnostics; ITEMS] {
    array::from_fn(|i| {
        let scores = data.iter().map(|row| f64::from(row[i]));
        let rest = data
            .iter()
            .map(|row| (super::total(row) - usize::from(row[i])) as f64);
        let item_variance = variance(scores.clone());
        let rest_variance = variance(rest.clone());
        let full_variance = variance(scores.clone().zip(rest).map(|(item, sum)| item + sum));
        ItemDiagnostics {
            proportion_positive: scores.sum::<f64>() / data.len() as f64,
            corrected_item_total: (item_variance > 0.0 && rest_variance > 0.0).then(|| {
                (full_variance - item_variance - rest_variance)
                    / (2.0 * (item_variance * rest_variance).sqrt())
            }),
        }
    })
}

fn simulate(seed: u64, people: usize) -> Vec<Pattern> {
    let mut rng = SyntheticRandom(seed);
    (0..people)
        .map(|_| {
            let ability = rng.normal();
            array::from_fn(|i| {
                (rng.uniform() < logistic(TRUE_SLOPES[i] * (ability - TRUE_DIFFICULTIES[i]))).into()
            })
        })
        .collect()
}

fn quadrature(radius: f64) -> [(f64, f64); GRID] {
    let mut grid = array::from_fn(|i| {
        let ability = radius * (2.0 * i as f64 / (GRID - 1) as f64 - 1.0);
        (ability, -0.5 * ability.powi(2))
    });
    let log_total = grid
        .iter()
        .map(|(_, log_weight)| log_weight.exp())
        .sum::<f64>()
        .ln();
    for (_, weight) in &mut grid {
        *weight -= log_total;
    }
    grid
}

fn pattern_counts(rows: &[Pattern]) -> [usize; PATTERNS] {
    let mut counts = [0; PATTERNS];
    for row in rows {
        let id = row
            .iter()
            .enumerate()
            .map(|(i, response)| usize::from(*response) << i)
            .sum::<usize>();
        counts[id] += 1;
    }
    counts
}

fn softplus(x: f64) -> f64 {
    x.max(0.0) + (-x.abs()).exp().ln_1p()
}

fn objective(
    params: &Parameters,
    data: &[usize; PATTERNS],
    grid: &[(f64, f64); GRID],
) -> (f64, Parameters) {
    let slopes: [f64; ITEMS] = array::from_fn(|i| params[ITEMS + i].exp());
    let points = grid.map(|(ability, weight)| {
        let logits: [f64; ITEMS] = array::from_fn(|i| params[i] + slopes[i] * ability);
        let log_failures = logits.map(|logit| -softplus(logit));
        let probabilities = logits.map(logistic);
        (
            ability,
            weight + log_failures.iter().sum::<f64>(),
            logits,
            probabilities,
        )
    });
    let mut loss = 0.0;
    let mut gradient = Parameters::zeros();
    for (pattern, count) in data.iter().copied().enumerate().filter(|(_, n)| *n > 0) {
        let responses: [f64; ITEMS] = array::from_fn(|i| ((pattern >> i) & 1) as f64);
        let log_weights = points.map(|(_, weight, logits, _)| {
            weight
                + logits
                    .iter()
                    .zip(responses)
                    .map(|(z, y)| z * y)
                    .sum::<f64>()
        });
        let max = log_weights
            .iter()
            .copied()
            .fold(f64::NEG_INFINITY, f64::max);
        let weights = log_weights.map(|weight| (weight - max).exp());
        let total = weights.iter().sum::<f64>();
        loss -= count as f64 * (max + total.ln());
        for ((ability, _, _, probabilities), weight) in points.iter().zip(weights) {
            for i in 0..ITEMS {
                let residual = count as f64 * weight / total * (probabilities[i] - responses[i]);
                gradient[i] += residual;
                gradient[ITEMS + i] += residual * slopes[i] * ability;
            }
        }
    }
    // Mild Gaussian penalties on intercept and log discrimination.
    for i in 0..LIMIT {
        let variance = if i < ITEMS { 9.0 } else { 0.49 };
        loss += 0.5 * params[i].powi(2) / variance;
        gradient[i] += params[i] / variance;
    }
    let n = data.iter().sum::<usize>() as f64;
    (loss / n, gradient / n)
}

fn calibrate(rows: &[Pattern], radius: f64) -> Result<(Parameters, usize, f64), &'static str> {
    let counts = pattern_counts(rows);
    if rows.len() < 300
        || counts.iter().filter(|n| **n > 0).count() < 20
        || item_diagnostics(rows)
            .iter()
            .any(|item| !(0.05..=0.95).contains(&item.proportion_positive))
    {
        return Err("suporte_insuficiente_para_2pl");
    }
    let grid = quadrature(radius);
    minimize(
        Parameters::zeros(),
        |x| objective(x, &counts, &grid),
        |x| x.iter().all(|value| value.is_finite() && value.abs() < 8.0),
    )
    .map_err(|error| {
        if error == "limite_de_iteracoes_bfgs" {
            "limite_de_iteracoes_2pl"
        } else {
            error
        }
    })
}

pub(super) fn minimize<const N: usize>(
    mut x: SVector<f64, N>,
    objective: impl Fn(&SVector<f64, N>) -> (f64, SVector<f64, N>),
    admissible: impl Fn(&SVector<f64, N>) -> bool,
) -> Result<(SVector<f64, N>, usize, f64), &'static str> {
    let identity = SMatrix::<f64, N, N>::identity();
    let mut inverse = identity;
    let (mut loss, mut gradient) = objective(&x);
    for iteration in 0..200 {
        let residual = gradient.amax();
        if residual < 2e-7 {
            return Ok((x, iteration, residual));
        }
        let mut direction = -(inverse * gradient);
        if gradient.dot(&direction) >= 0.0 {
            inverse = identity;
            direction = -gradient;
        }
        let mut step = 1.0;
        let next = loop {
            if step < 1e-8 {
                return Err("busca_linear_sem_convergencia");
            }
            let candidate = x + step * direction;
            if admissible(&candidate) {
                let (candidate_loss, candidate_gradient) = objective(&candidate);
                if candidate_loss <= loss + 1e-4 * step * gradient.dot(&direction) {
                    break (candidate, candidate_loss, candidate_gradient);
                }
            }
            step *= 0.5;
        };
        let change = next.0 - x;
        let curvature = next.2 - gradient;
        let curvature_product = change.dot(&curvature);
        if curvature_product > 1e-14 {
            let adjustment = identity - change * curvature.transpose() / curvature_product;
            inverse = adjustment * inverse * adjustment.transpose()
                + change * change.transpose() / curvature_product;
        }
        (x, loss, gradient) = next;
    }
    Err("limite_de_iteracoes_bfgs")
}

fn forecast(row: &Pattern, params: &Parameters, target: usize) -> f64 {
    let mut total = 0.0;
    let mut positive = 0.0;
    for (ability, weight) in quadrature(5.0) {
        let probabilities: [f64; ITEMS] =
            array::from_fn(|i| logistic(params[i] + params[ITEMS + i].exp() * ability));
        let mut weight = weight.exp();
        for (i, probability) in probabilities.iter().copied().enumerate() {
            if i != target {
                weight *= if row[i] == 1 {
                    probability
                } else {
                    1.0 - probability
                };
            }
        }
        total += weight;
        positive += weight * probabilities[target];
    }
    positive / total
}

#[derive(Serialize)]
struct Calibration {
    slopes: [f64; ITEMS],
    difficulties: [f64; ITEMS],
    iterations: usize,
    gradient_max: f64,
    slope_rmse: f64,
    difficulty_rmse: f64,
    heldout_brier: f64,
    rasch_heldout_brier: Option<f64>,
    grid_max_parameter_shift: Option<f64>,
}

#[derive(Serialize)]
struct Trial {
    seed: u64,
    items: [ItemDiagnostics; ITEMS],
    calibration: Option<Calibration>,
    abstention: Option<&'static str>,
}

#[derive(Serialize)]
pub(super) struct Experiment {
    true_slopes: [f64; ITEMS],
    true_difficulties: [f64; ITEMS],
    train: usize,
    holdout: usize,
    trials: Vec<Trial>,
}

fn rmse(estimated: [f64; ITEMS], truth: [f64; ITEMS]) -> f64 {
    (estimated
        .iter()
        .zip(truth)
        .map(|(a, b)| (a - b).powi(2))
        .sum::<f64>()
        / ITEMS as f64)
        .sqrt()
}

pub(super) fn experiment() -> Experiment {
    Experiment {
        true_slopes: TRUE_SLOPES,
        true_difficulties: TRUE_DIFFICULTIES,
        train: TRAIN,
        holdout: EVAL,
        trials: [29, 31, 85, 177]
            .into_iter()
            .map(|seed| {
                let train = simulate(seed + 3_000, TRAIN);
                let holdout = simulate(seed + 4_000, EVAL);
                let fitted = calibrate(&train, 5.0);
                let abstention = fitted.as_ref().err().copied();
                let calibration = fitted.ok().map(|(parameters, iterations, gradient_max)| {
                    let slopes = array::from_fn(|i| parameters[ITEMS + i].exp());
                    let difficulties = array::from_fn(|i| -parameters[i] / slopes[i]);
                    Calibration {
                        slopes,
                        difficulties,
                        iterations,
                        gradient_max,
                        slope_rmse: rmse(slopes, TRUE_SLOPES),
                        difficulty_rmse: rmse(difficulties, TRUE_DIFFICULTIES),
                        heldout_brier: brier(&holdout, |row, index| {
                            forecast(row, &parameters, index)
                        }),
                        rasch_heldout_brier: fit(&train).ok().map(|rasch| {
                            brier(&holdout, |row, index| {
                                predictive(row, &rasch.difficulties, index)
                            })
                        }),
                        grid_max_parameter_shift: calibrate(&train, 6.0)
                            .ok()
                            .map(|(other, ..)| (other - parameters).amax()),
                    }
                });
                Trial {
                    seed,
                    items: item_diagnostics(&train),
                    calibration,
                    abstention,
                }
            })
            .collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn marginal_gradient_matches_finite_difference() {
        let counts = pattern_counts(&simulate(177, 550));
        let grid = quadrature(5.0);
        let x = Parameters::from_fn(|i, _| (i as f64 - 5.0) * 0.05);
        let (_, gradient) = objective(&x, &counts, &grid);
        for i in 0..LIMIT {
            let mut left = x;
            let mut right = x;
            left[i] -= 1e-5;
            right[i] += 1e-5;
            let derivative =
                (objective(&right, &counts, &grid).0 - objective(&left, &counts, &grid).0) / 2e-5;
            assert!((gradient[i] - derivative).abs() < 1e-8);
        }
    }

    #[test]
    fn independent_abilities_holdout_and_grid_perturbation_preserve_recovery() {
        for trial in &super::super::REPORT.two_parameter.trials {
            let model = trial.calibration.as_ref().expect("apoio no simulador");
            assert!(
                model.slope_rmse < 0.30,
                "seed {} {:?}",
                trial.seed,
                model.slopes
            );
            assert!(
                model.difficulty_rmse < 0.18,
                "seed {} {:?}",
                trial.seed,
                model.difficulties
            );
            assert!(model.grid_max_parameter_shift.unwrap() < 0.015);
            assert!(model.heldout_brier < 0.22);
        }
        assert!(calibrate(&[[0; ITEMS]; 350], 5.0).is_err());
        let (model, ..) = calibrate(&simulate(3177, TRAIN), 5.0).unwrap();
        assert_eq!(
            forecast(&[1, 0, 1, 0, 0, 1], &model, 0),
            forecast(&[0, 0, 1, 0, 0, 1], &model, 0)
        );
    }
}
