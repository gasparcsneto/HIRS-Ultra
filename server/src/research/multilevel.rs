use std::sync::LazyLock;

use nalgebra::{Matrix2 as M, Vector2 as V};
use serde::Serialize;

use super::dpe::SyntheticRandom;

const TRAIN: usize = 360;
const TOTAL: usize = 560;
const PHI: f64 = 0.62;
const Q: f64 = 0.24 * 0.24;
const R: f64 = 0.48 * 0.48;
const COMMON: f64 = 0.7 * 0.7;
const NARROW: f64 = 0.25 * 0.25;
const BROAD: f64 = 0.55 * 0.55;
const Z90: f64 = 1.644_853_626_951_472_2;
const SEED: u64 = 612;

#[derive(Clone, Copy)]
struct Tick {
    context: f64,
    value: [Option<f64>; 2],
}

fn simulate(seed: u64, effects: [f64; 2]) -> Vec<Tick> {
    let mut rng = SyntheticRandom(seed);
    let initial = (Q / (1.0 - PHI * PHI)).sqrt();
    let mut state = [initial * rng.normal(), initial * rng.normal()];
    (0..TOTAL)
        .map(|tick| {
            let context = f64::from(rng.normal() >= 0.0);
            let y: [f64; 2] = std::array::from_fn(|axis| {
                state[axis] = PHI * state[axis] + Q.sqrt() * rng.normal();
                state[axis] + effects[axis] * context + R.sqrt() * rng.normal()
            });
            let first = (tick % 17 != 4).then_some(y[0]);
            let second = (tick >= TRAIN || tick % 5 == 0).then_some(y[1]);
            Tick {
                context,
                value: [first, second],
            }
        })
        .collect()
}

struct Conditional {
    intercept: f64,
    slope: f64,
    variance: f64,
}

#[derive(Clone, Copy)]
struct Innovation {
    intercept: f64,
    slope: f64,
    variance: f64,
}

impl Conditional {
    fn new() -> Self {
        Self {
            intercept: 0.0,
            slope: 0.0,
            variance: Q / (1.0 - PHI * PHI),
        }
    }

    fn step(&mut self, observation: Option<f64>, context: f64) -> Innovation {
        self.intercept *= PHI;
        self.slope *= PHI;
        self.variance = PHI * PHI * self.variance + Q;
        let innovation = Innovation {
            intercept: self.intercept,
            slope: self.slope + context,
            variance: self.variance + R,
        };
        if let Some(value) = observation {
            let gain = self.variance / innovation.variance;
            self.intercept += gain * (value - innovation.intercept);
            self.slope -= gain * innovation.slope;
            self.variance *= 1.0 - gain;
        }
        innovation
    }
}

struct Training {
    filters: [Conditional; 2],
    precision: M<f64>,
    rhs: V<f64>,
}

impl Training {
    fn from(rows: &[Tick]) -> Self {
        let mut filters = [Conditional::new(), Conditional::new()];
        let mut precision = M::zeros();
        let mut rhs = V::zeros();
        for row in rows {
            for (axis, filter) in filters.iter_mut().enumerate() {
                let innovation = filter.step(row.value[axis], row.context);
                if let Some(target) = row.value[axis] {
                    precision[(axis, axis)] += innovation.slope.powi(2) / innovation.variance;
                    rhs[axis] +=
                        innovation.slope * (target - innovation.intercept) / innovation.variance;
                }
            }
        }
        Self {
            filters,
            precision,
            rhs,
        }
    }

    fn evaluate(self, holdout: &[Tick], design: &'static str, prior: M<f64>) -> Option<Fit> {
        let posterior = (self.precision + prior.try_inverse()?).cholesky()?;
        let mean = posterior.solve(&self.rhs);
        let inverse = posterior.inverse();
        let covariance = (inverse + inverse.transpose()) * 0.5;
        let mut filters = self.filters;
        let mut density = 0.0;
        let mut squared_error = 0.0;
        let mut covered = 0;
        let mut count = 0;
        let mut times = 0;
        for row in holdout {
            let moments = std::array::from_fn::<_, 2, _>(|axis| {
                filters[axis].step(row.value[axis], row.context)
            });
            let (intercept, slope, variance) = (
                V::new(moments[0].intercept, moments[1].intercept),
                M::from_diagonal(&V::new(moments[0].slope, moments[1].slope)),
                M::from_diagonal(&V::new(moments[0].variance, moments[1].variance)),
            );
            let forecast = intercept + slope * mean;
            let predictive = variance + slope * covariance * slope;
            let residuals = std::array::from_fn::<_, 2, _>(|axis| {
                row.value[axis].map(|value| value - forecast[axis])
            });
            for (axis, residual) in residuals.into_iter().enumerate() {
                if let Some(error) = residual {
                    count += 1;
                    squared_error += error.powi(2);
                    covered += usize::from(error.abs() < Z90 * predictive[(axis, axis)].sqrt());
                }
            }
            let log_tau = std::f64::consts::TAU.ln();
            match residuals {
                [Some(x), Some(y)] => {
                    let error = V::new(x, y);
                    let inverse = predictive.try_inverse()?;
                    density -= 0.5
                        * (2.0 * log_tau
                            + predictive.determinant().ln()
                            + error.dot(&(inverse * error)));
                }
                [Some(e), None] | [None, Some(e)] => {
                    let axis = usize::from(residuals[0].is_none());
                    let variance = predictive[(axis, axis)];
                    density -= 0.5 * (log_tau + variance.ln() + e.powi(2) / variance);
                }
                [None, None] => continue,
            }
            times += 1;
        }
        if times == 0 || !density.is_finite() {
            return None;
        }
        Some(Fit {
            design,
            context: [mean[0], mean[1]],
            covariance: [
                [covariance[(0, 0)], covariance[(0, 1)]],
                [covariance[(1, 0)], covariance[(1, 1)]],
            ],
            interval: std::array::from_fn(|axis| {
                let width = Z90 * covariance[(axis, axis)].sqrt();
                [mean[axis] - width, mean[axis] + width]
            }),
            rmse: (squared_error / count as f64).sqrt(),
            coverage: covered as f64 / count as f64,
            joint_log_density: density / times as f64,
        })
    }
}

#[derive(Serialize)]
struct Fit {
    design: &'static str,
    context: [f64; 2],
    covariance: [[f64; 2]; 2],
    interval: [[f64; 2]; 2],
    rmse: f64,
    coverage: f64,
    joint_log_density: f64,
}

#[derive(Serialize)]
pub struct Report {
    version: &'static str,
    seed: u64,
    cutoff: usize,
    decision: &'static str,
    fits: Vec<Fit>,
}

fn compare(data: &[Tick], seed: u64) -> Report {
    let (training, holdout) = data.split_at(TRAIN);
    let mut report = Report {
        version: "1.0.0",
        seed,
        cutoff: TRAIN,
        decision: "suporte_insuficiente",
        fits: Vec::new(),
    };
    let enough = (0..2).all(|axis| {
        [0.0, 1.0].into_iter().all(|context| {
            training
                .iter()
                .filter(|row| row.value[axis].is_some() && row.context == context)
                .count()
                >= 20
        })
    });
    if !enough
        || holdout
            .iter()
            .filter(|row| row.value.iter().any(Option::is_some))
            .count()
            < 50
    {
        return report;
    }
    let presets = [
        ("independente", M::identity() * (COMMON + NARROW)),
        (
            "hierarquico",
            M::new(COMMON + NARROW, COMMON, COMMON, COMMON + NARROW),
        ),
        (
            "hierarquico_prior_amplo",
            M::new(COMMON + BROAD, COMMON, COMMON, COMMON + BROAD),
        ),
    ];
    let fits = presets
        .into_iter()
        .map(|(design, prior)| Training::from(training).evaluate(holdout, design, prior))
        .collect::<Option<Vec<_>>>();
    let Some(fits) = fits else {
        report.decision = "falha_numerica";
        return report;
    };
    report.decision = if fits[1..]
        .iter()
        .all(|fit| fit.joint_log_density > fits[0].joint_log_density)
    {
        "apoio_no_ensaio"
    } else {
        "abstencao_ganho_instavel"
    };
    report.fits = fits;
    report
}

pub static DEMO: LazyLock<Report> = LazyLock::new(|| compare(&simulate(SEED, [0.55, 0.61]), SEED));

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recovers_context_with_partial_missingness_and_positive_covariance() {
        for seed in [612, 71, 810, 90] {
            let report = compare(&simulate(seed, [0.55, 0.61]), seed);
            assert_eq!(report.fits.len(), 3);
            let fit = &report.fits[1];
            assert!((fit.context[0] - 0.55).abs() < 0.33, "{seed}");
            assert!((fit.context[1] - 0.61).abs() < 0.36, "{seed}");
            assert_eq!(fit.covariance[0][1], fit.covariance[1][0]);
            assert!(
                M::new(
                    fit.covariance[0][0],
                    fit.covariance[0][1],
                    fit.covariance[1][0],
                    fit.covariance[1][1]
                )
                .determinant()
                    > 0.0
            );
            assert!((0.82..0.97).contains(&fit.coverage), "{seed}");
        }
    }

    #[test]
    fn future_measurements_do_not_change_estimates_and_low_support_abstains() {
        let mut data = simulate(SEED, [0.55, 0.61]);
        let before = compare(&data, SEED);
        for row in &mut data[TRAIN..] {
            row.value[0] = Some(50.0);
        }
        let after = compare(&data, SEED);
        assert_eq!(before.fits[1].context, after.fits[1].context);
        assert_eq!(before.fits[1].interval, after.fits[1].interval);
        for row in &mut data[..TRAIN] {
            row.value[1] = None;
        }
        assert_eq!(compare(&data, SEED).decision, "suporte_insuficiente");
    }
}
