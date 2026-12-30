//! Small synthetic designs with anchored scales and disjoint training and evaluation.
use std::{array, sync::LazyLock};

use nalgebra::{DMatrix, SMatrix, SVector, SymmetricEigen};
use serde::Serialize;

use super::{SyntheticRandom, logistic, measurement::minimize};

const ITEMS: usize = 8;
const PATTERNS: usize = 1 << ITEMS;
const PARAMETERS: usize = 19;
const STRUCTURE_PARAMETERS: usize = 11;
const TRAIN: usize = 5_000;
const HOLDOUT: usize = 1_000;
const RHO: f64 = 0.42;
const PRIMARY: [f64; ITEMS] = [1.68, 1.27, 1.82, 1.29, 1.62, 1.22, 1.74, 1.33];
const CROSS: [f64; 2] = [0.62, -0.54];
const INTERCEPT: [f64; ITEMS] = [-0.9, 0.3, 0.65, -0.2, -0.7, 0.45, 0.8, 0.12];
const MAX_RHO: f64 = 0.9;
type Parameters = SVector<f64, PARAMETERS>;
type Information = SMatrix<f64, PARAMETERS, PARAMETERS>;
type Correlation = SMatrix<f64, ITEMS, ITEMS>;
type Loadings = SMatrix<f64, ITEMS, 2>;
type Counts = [usize; PATTERNS];

fn cross_term(item: usize) -> Option<usize> {
    match item {
        3 => Some(0),
        7 => Some(1),
        _ => None,
    }
}

fn loadings(primary: [f64; ITEMS], cross: [f64; 2]) -> [[f64; 2]; ITEMS] {
    array::from_fn(|item| {
        let mut row = [0.0; 2];
        let factor = item / 4;
        row[factor] = primary[item];
        if let Some(other) = cross_term(item) {
            row[1 - factor] = cross[other];
        }
        row
    })
}

fn factors(z: [f64; 2], rho: f64) -> [f64; 2] {
    [z[0], rho * z[0] + (1.0 - rho * rho).sqrt() * z[1]]
}

fn dot(a: [f64; 2], b: [f64; 2]) -> f64 {
    a[0] * b[0] + a[1] * b[1]
}

#[derive(Clone, Copy, Serialize)]
struct ItemModel {
    intercepts: [f64; ITEMS],
    loadings: [[f64; 2]; ITEMS],
    rho: f64,
}

impl ItemModel {
    fn new(x: &Parameters) -> Self {
        Self {
            intercepts: array::from_fn(|i| x[i]),
            loadings: loadings(array::from_fn(|i| x[ITEMS + i].exp()), [x[16], x[17]]),
            rho: MAX_RHO * x[18].tanh(),
        }
    }

    fn probabilities(self, theta: [f64; 2]) -> [f64; ITEMS] {
        array::from_fn(|i| logistic(self.intercepts[i] + dot(self.loadings[i], theta)))
    }
}

const TRUTH: ItemModel = ItemModel {
    intercepts: INTERCEPT,
    loadings: [
        [PRIMARY[0], 0.0],
        [PRIMARY[1], 0.0],
        [PRIMARY[2], 0.0],
        [PRIMARY[3], CROSS[0]],
        [0.0, PRIMARY[4]],
        [0.0, PRIMARY[5]],
        [0.0, PRIMARY[6]],
        [CROSS[1], PRIMARY[7]],
    ],
    rho: RHO,
};

// Golub–Welsch for standard normal probability weights.
fn quadrature(order: usize) -> Vec<([f64; 2], f64)> {
    let matrix = DMatrix::from_fn(order, order, |r, c| {
        if r.abs_diff(c) == 1 {
            r.max(c) as f64
        } else {
            0.0
        }
        .sqrt()
    });
    let eigen = SymmetricEigen::new(matrix);
    let roots: Vec<_> = (0..order)
        .map(|i| (eigen.eigenvalues[i], eigen.eigenvectors[(0, i)].powi(2)))
        .collect();
    roots
        .iter()
        .flat_map(|&(a, pa)| roots.iter().map(move |&(b, pb)| ([a, b], pa * pb)))
        .collect()
}

fn simulate(seed: u64, n: usize, model: ItemModel) -> Counts {
    let mut rng = SyntheticRandom(seed);
    let mut counts = [0; PATTERNS];
    for _ in 0..n {
        let theta = factors([rng.normal(), rng.normal()], model.rho);
        let mut pattern = 0;
        for (i, p) in model.probabilities(theta).into_iter().enumerate() {
            pattern |= usize::from(rng.uniform() < p) << i;
        }
        counts[pattern] += 1;
    }
    counts
}

fn pattern_probabilities(p: [f64; ITEMS], mass: f64) -> [f64; PATTERNS] {
    let mut probabilities = [0.0; PATTERNS];
    probabilities[0] = mass;
    for (item, success) in p.into_iter().enumerate() {
        for pattern in 0..(1 << item) {
            probabilities[pattern + (1 << item)] = probabilities[pattern] * success;
            probabilities[pattern] *= 1.0 - success;
        }
    }
    probabilities
}

fn objective(
    x: &Parameters,
    counts: &Counts,
    grid: &[([f64; 2], f64)],
    cross_penalty: f64,
) -> (f64, Parameters) {
    let model = ItemModel::new(x);
    let mut marginal = [0.0; PATTERNS];
    let nodes: Vec<_> = grid
        .iter()
        .map(|&(z, weight)| {
            let theta = factors(z, model.rho);
            let p = model.probabilities(theta);
            let mass = pattern_probabilities(p, weight);
            for (sum, value) in marginal.iter_mut().zip(mass) {
                *sum += value;
            }
            (z, theta, p, mass)
        })
        .collect();
    let frequencies: [f64; PATTERNS] = array::from_fn(|i| counts[i] as f64 / marginal[i]);
    let mut loss: f64 = marginal
        .iter()
        .zip(counts)
        .map(|(p, n)| -(*n as f64) * p.ln())
        .sum();
    let mut gradient = Parameters::zeros();
    let derivative_rho = MAX_RHO * (1.0 - x[18].tanh().powi(2));
    for (z, theta, probabilities, mass) in nodes {
        let mut size = 0.0;
        let mut positive = [0.0; ITEMS];
        for (pattern, (density, frequency)) in mass.into_iter().zip(frequencies).enumerate() {
            let responsibility = density * frequency;
            size += responsibility;
            for (i, value) in positive.iter_mut().enumerate() {
                *value += ((pattern >> i) & 1) as f64 * responsibility;
            }
        }
        let derivative_theta =
            derivative_rho * (z[0] - model.rho * z[1] / (1.0 - model.rho.powi(2)).sqrt());
        for i in 0..ITEMS {
            let residual = size * probabilities[i] - positive[i];
            let factor = i / 4;
            gradient[i] += residual;
            gradient[ITEMS + i] += residual * model.loadings[i][factor] * theta[factor];
            if let Some(other) = cross_term(i) {
                gradient[16 + other] += residual * theta[1 - factor];
            }
            gradient[18] += residual * model.loadings[i][1] * derivative_theta;
        }
    }
    for i in 0..PARAMETERS {
        let penalty = match i {
            0..8 => 1.0 / 9.0,
            16..18 => cross_penalty,
            _ => 1.0,
        };
        loss += 0.5 * penalty * x[i].powi(2);
        gradient[i] += penalty * x[i];
    }
    let n = counts.iter().sum::<usize>() as f64;
    (loss / n, gradient / n)
}

fn fit(
    counts: &Counts,
    order: usize,
    cross: bool,
    penalty: f64,
) -> Result<(Parameters, usize), &'static str> {
    let n = counts.iter().sum::<usize>();
    if n < 500
        || (0..ITEMS).any(|item| {
            let positive: usize = counts
                .iter()
                .enumerate()
                .filter(|(p, _)| p & (1 << item) != 0)
                .map(|(_, n)| n)
                .sum();
            (positive as f64 / n as f64 - 0.5).abs() > 0.45
        })
    {
        return Err("suporte_insuficiente_para_mirt");
    }
    let grid = quadrature(order);
    let (x, iterations, _) = minimize(
        Parameters::zeros(),
        |x| {
            let (loss, mut gradient) = objective(x, counts, &grid, penalty);
            if !cross {
                gradient[16] = 0.0;
                gradient[17] = 0.0;
            }
            (loss, gradient)
        },
        |x| {
            x.iter().all(|v| v.is_finite())
                && x.rows(0, ITEMS).amax() < 4.0
                && x.rows(ITEMS, ITEMS).amax() < 1.4
                && x.rows(16, 2).amax() < 2.0
                && x[18].abs() < 2.0
        },
    )?;
    if x.rows(ITEMS, ITEMS).amax() > 1.35 || x[18].abs() > 1.95 {
        return Err("calibracao_mirt_na_fronteira");
    }
    Ok((x, iterations))
}

fn marginal_probabilities(model: ItemModel, order: usize) -> [f64; PATTERNS] {
    let mut sum = [0.0; PATTERNS];
    for (z, weight) in quadrature(order) {
        let probabilities =
            pattern_probabilities(model.probabilities(factors(z, model.rho)), weight);
        for (total, value) in sum.iter_mut().zip(probabilities) {
            *total += value;
        }
    }
    sum
}

fn log_loss(model: ItemModel, holdout: &Counts) -> f64 {
    marginal_probabilities(model, 13)
        .iter()
        .zip(holdout)
        .map(|(p, n)| -(*n as f64) * p.ln())
        .sum::<f64>()
        / holdout.iter().sum::<usize>() as f64
}

fn conditional_moments(
    model: ItemModel,
    grid: &[([f64; 2], f64)],
    pattern: usize,
) -> (f64, [f64; 2], [f64; 2]) {
    let mut mass = 0.0;
    let mut expectation = [0.0; 2];
    let mut second = [0.0; 2];
    for &(z, weight) in grid {
        let theta = factors(z, model.rho);
        let likelihood = model
            .probabilities(theta)
            .iter()
            .enumerate()
            .map(|(i, p)| if (pattern >> i) & 1 == 1 { *p } else { 1.0 - p })
            .product::<f64>()
            * weight;
        mass += likelihood;
        for i in 0..2 {
            expectation[i] += theta[i] * likelihood;
            second[i] += theta[i].powi(2) * likelihood;
        }
    }
    let mean = expectation.map(|value| value / mass);
    (
        mass,
        mean,
        array::from_fn(|i| (second[i] / mass - mean[i].powi(2)).max(0.0)),
    )
}

#[derive(Serialize)]
struct Uncertainty {
    points: usize,
    mean: [f64; 2],
    conditional_sd: [f64; 2],
    total_sd: [f64; 2],
    within_variance: [f64; 2],
    between_variance: [f64; 2],
}

fn propagate(
    x: Parameters,
    precision: Information,
    grid: &[([f64; 2], f64)],
    pattern: usize,
) -> Option<Uncertainty> {
    // Symmetric positive-weight points with the covariance of the local
    // Laplace approximation. Reweight each point by the new response.
    let eigen = SymmetricEigen::new(precision);
    if eigen.eigenvalues.min() < 1e-4 || eigen.eigenvalues.max() / eigen.eigenvalues.min() > 1e6 {
        return None;
    }
    let center = 1.0 / (PARAMETERS + 1) as f64;
    let mut points = vec![(x, center)];
    for i in 0..PARAMETERS {
        let step = eigen.eigenvectors.column(i) * (1.0 / (center * eigen.eigenvalues[i])).sqrt();
        points.extend([(x - step, center / 2.0), (x + step, center / 2.0)]);
    }
    if points.iter().any(|(p, _)| {
        p.rows(0, ITEMS).amax() >= 4.0
            || p.rows(ITEMS, ITEMS).amax() >= 1.4
            || p.rows(16, 2).amax() >= 2.0
            || p[18].abs() >= 2.0
    }) {
        return None;
    }
    let (_, _, fixed_variance) = conditional_moments(ItemModel::new(&x), grid, pattern);
    let mut entries = Vec::with_capacity(points.len());
    let mut total = 0.0;
    for (theta, weight) in points {
        let (likelihood, mean, variance) =
            conditional_moments(ItemModel::new(&theta), grid, pattern);
        let mass = likelihood * weight;
        total += mass;
        entries.push((mass, mean, variance));
    }
    let mean: [f64; 2] = array::from_fn(|i| {
        entries
            .iter()
            .map(|(weight, mean, _)| weight * mean[i])
            .sum::<f64>()
            / total
    });
    let within_variance: [f64; 2] = array::from_fn(|i| {
        entries
            .iter()
            .map(|(weight, _, var)| weight * var[i])
            .sum::<f64>()
            / total
    });
    let between_variance: [f64; 2] = array::from_fn(|i| {
        entries
            .iter()
            .map(|(weight, point_mean, _)| weight * (point_mean[i] - mean[i]).powi(2))
            .sum::<f64>()
            / total
    });
    Some(Uncertainty {
        points: entries.len(),
        mean,
        conditional_sd: fixed_variance.map(f64::sqrt),
        total_sd: array::from_fn(|i| (within_variance[i] + between_variance[i]).sqrt()),
        within_variance,
        between_variance,
    })
}

#[derive(Serialize)]
struct Fit {
    model: ItemModel,
    iterations: usize,
    heldout_log_loss: f64,
    pure_reference_log_loss: Option<f64>,
    cross_error: [f64; 2],
    loading_rmse: f64,
    grid_max_shift: Option<f64>,
    penalty_max_shift: Option<f64>,
    smallest_information_eigenvalue: f64,
    example_eap: [f64; 2],
    item_uncertainty: Option<Uncertainty>,
}

#[derive(Serialize)]
struct MirtTrial {
    seed: u64,
    calibration: Option<Fit>,
    abstention: Option<&'static str>,
}

fn trial(seed: u64) -> MirtTrial {
    let train = simulate(seed + 21_000, TRAIN, TRUTH);
    let evaluation = simulate(seed + 22_000, HOLDOUT, TRUTH);
    let fitted = fit(&train, 9, true, 4.0);
    let abstention = fitted.as_ref().err().copied();
    let calibration = fitted.ok().map(|(x, iterations)| {
        let model = ItemModel::new(&x);
        let grid = quadrature(9);
        let hessian: Information = SMatrix::from_columns(
            &(0..PARAMETERS)
                .map(|i| {
                    let mut left = x;
                    let mut right = x;
                    left[i] -= 1e-4;
                    right[i] += 1e-4;
                    (objective(&right, &train, &grid, 0.0).1
                        - objective(&left, &train, &grid, 0.0).1)
                        / 2e-4
                })
                .collect::<Vec<_>>(),
        );
        // Remove all remaining penalty curvature at the estimated point.
        let mut data_information = (hessian + hessian.transpose()) * 0.5;
        for i in 0..PARAMETERS {
            let remaining_penalty = match i {
                0..8 => 1.0 / 9.0,
                16..18 => 0.0,
                _ => 1.0,
            };
            data_information[(i, i)] -= remaining_penalty / TRAIN as f64;
        }
        let mut precision = data_information * TRAIN as f64;
        for i in 0..PARAMETERS {
            precision[(i, i)] += match i {
                0..8 => 1.0 / 9.0,
                16..18 => 4.0,
                _ => 1.0,
            };
        }
        let prediction_grid = quadrature(13);
        Fit {
            model,
            iterations,
            heldout_log_loss: log_loss(model, &evaluation),
            pure_reference_log_loss: fit(&train, 9, false, 4.0)
                .ok()
                .map(|(other, _)| log_loss(ItemModel::new(&other), &evaluation)),
            cross_error: [
                model.loadings[3][1] - CROSS[0],
                model.loadings[7][0] - CROSS[1],
            ],
            loading_rmse: (model
                .loadings
                .iter()
                .flatten()
                .zip(TRUTH.loadings.iter().flatten())
                .map(|(a, b)| (a - b).powi(2))
                .sum::<f64>()
                / 10.0)
                .sqrt(),
            grid_max_shift: fit(&train, 13, true, 4.0)
                .ok()
                .map(|(other, _)| (other - x).amax()),
            penalty_max_shift: fit(&train, 9, true, 16.0)
                .ok()
                .map(|(other, _)| (other - x).amax()),
            smallest_information_eigenvalue: SymmetricEigen::new(data_information)
                .eigenvalues
                .min(),
            example_eap: conditional_moments(model, &prediction_grid, 0b10110101).1,
            item_uncertainty: propagate(x, precision, &prediction_grid, 0b10110101),
        }
    });
    MirtTrial {
        seed,
        calibration,
        abstention,
    }
}

mod factor;
mod precision;

#[derive(Serialize)]
pub struct Report {
    version: &'static str,
    evidence: &'static str,
    train: usize,
    holdout: usize,
    generating_model: ItemModel,
    mirt: Vec<MirtTrial>,
    factorial: factor::FactorTrial,
    metric_comparison: Vec<factor::GroupComparison>,
    structural: Vec<factor::StructuralTrial>,
    cat: Vec<precision::Scenario>,
    design_feasibility: Vec<super::feasibility::Case>,
    design_optimization: Vec<super::feasibility::Optimization>,
}

pub static REPORT: LazyLock<Report> = LazyLock::new(|| {
    let (design_feasibility, design_optimization) = super::feasibility::cases();
    Report {
        version: "1.7.0",
        evidence: "simulacao_exclusiva",
        train: TRAIN,
        holdout: HOLDOUT,
        generating_model: TRUTH,
        mirt: [37, 91].map(trial).into(),
        factorial: factor::trial(),
        metric_comparison: factor::compare_measurement(),
        structural: factor::structural_trials(),
        cat: precision::scenarios(),
        design_feasibility,
        design_optimization,
    }
});

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mirt_gradient_agrees_with_finite_difference_and_refuses_uninformative_data() {
        let counts = simulate(173, 620, TRUTH);
        let grid = quadrature(9);
        let x = Parameters::from_fn(|i, _| (i as f64 - 6.0) * 0.03);
        let (_, gradient) = objective(&x, &counts, &grid, 4.0);
        for i in 0..PARAMETERS {
            let mut left = x;
            let mut right = x;
            left[i] -= 1e-5;
            right[i] += 1e-5;
            let numerical = (objective(&right, &counts, &grid, 4.0).0
                - objective(&left, &counts, &grid, 4.0).0)
                / 2e-5;
            assert!((numerical - gradient[i]).abs() < 1e-8, "{i}");
        }
        assert!(fit(&[0; PATTERNS], 9, true, 4.0).is_err());
    }

    #[test]
    fn latent_calibration_recovers_orientation_and_reports_holdout() {
        for case in &REPORT.mirt {
            let fit = case
                .calibration
                .as_ref()
                .unwrap_or_else(|| panic!("{:?}", case.abstention));
            assert!(
                fit.loading_rmse < 0.25,
                "{} {}",
                case.seed,
                fit.loading_rmse
            );
            assert!((fit.model.rho - RHO).abs() < 0.18);
            assert!(fit.smallest_information_eigenvalue > 0.0);
            assert!(fit.grid_max_shift.unwrap() < 0.15);
            assert!(fit.heldout_log_loss.is_finite() && fit.pure_reference_log_loss.is_some());
            assert!(fit.example_eap.iter().all(|x| x.is_finite()));
            let uncertainty = fit
                .item_uncertainty
                .as_ref()
                .expect("propagação identificável");
            assert_eq!(uncertainty.points, PARAMETERS * 2 + 1);
            for i in 0..2 {
                assert!(uncertainty.between_variance[i] > 0.0);
                assert!(
                    (uncertainty.total_sd[i].powi(2)
                        - uncertainty.within_variance[i]
                        - uncertainty.between_variance[i])
                        .abs()
                        < 1e-12
                );
            }
        }
    }
}
