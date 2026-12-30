use std::sync::LazyLock;

use serde::Serialize;

use super::{
    Metrics,
    dpe::{Observation, Signal},
    state_space::{Filter, PARAMETERS, Parameters, simulate_with},
};

const TRAIN: usize = 900;
const TOTAL: usize = 1200;
const SEED: u64 = 831;
const Z90: f64 = 1.644_853_626_951_472_2;

pub static DEMO: LazyLock<Report> = LazyLock::new(|| {
    let data = simulate_with(SEED, PARAMETERS, TOTAL);
    Report {
        protocol_version: "1.0.0",
        evidence_type: "simulacao",
        seed: SEED,
        train_end_exclusive: TRAIN,
        holdout_end_exclusive: TOTAL,
        result: evaluate(&data.signals, TRAIN),
    }
});

#[derive(Serialize)]
pub struct Report {
    protocol_version: &'static str,
    evidence_type: &'static str,
    seed: u64,
    train_end_exclusive: usize,
    holdout_end_exclusive: usize,
    result: Outcome,
}

#[derive(Debug, Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
enum Outcome {
    Avaliado { estimate: Box<Estimate> },
    Abstencao { reason: &'static str },
}

#[derive(Debug, Serialize)]
struct Estimate {
    persistence: Interval,
    process_sd: Interval,
    measurement_sd: Interval,
    reference: Metrics,
    dynamic: Metrics,
    observed: usize,
}

#[derive(Debug, PartialEq, Serialize)]
struct Interval {
    mean: f64,
    lower: f64,
    upper: f64,
}

struct Point {
    parameters: Parameters,
    filter: Filter,
    weight: f64,
}

fn grid(training: &[Observation]) -> Vec<Point> {
    // Fixed observation scale and context intercept are anchored by protocol.
    let mut points = Vec::new();
    for persistence in 0..20 {
        for process in 1..=7 {
            for measurement in 2..=8 {
                let parameters = Parameters {
                    persistence: f64::from(persistence) / 20.0,
                    process_sd: f64::from(process) * 0.08,
                    measurement_sd: f64::from(measurement) / 10.0,
                    ..PARAMETERS
                };
                let mut filter = Filter::new(parameters);
                let mut weight = 0.0;
                for observation in training {
                    let (mean, variance) = filter.one_step(*observation);
                    if let Signal::Observed(value) = observation.signal {
                        weight += log_density(value, mean, variance);
                    }
                }
                points.push(Point {
                    parameters,
                    filter,
                    weight,
                });
            }
        }
    }
    let highest = points
        .iter()
        .map(|point| point.weight)
        .fold(f64::NEG_INFINITY, f64::max);
    let mut total = 0.0;
    for point in &mut points {
        point.weight = (point.weight - highest).exp();
        total += point.weight;
    }
    for point in &mut points {
        point.weight /= total;
    }
    points
}

fn summarize(points: &[Point], field: impl Fn(Parameters) -> f64) -> Interval {
    let mut values = points
        .iter()
        .map(|point| (field(point.parameters), point.weight))
        .collect::<Vec<_>>();
    values.sort_by(|left, right| left.0.total_cmp(&right.0));
    let mean = values.iter().map(|(value, weight)| value * weight).sum();
    let quantile = |probability| {
        let mut cumulative = 0.0;
        values
            .iter()
            .find_map(|&(value, weight)| {
                cumulative += weight;
                (cumulative >= probability).then_some(value)
            })
            .unwrap_or(values.last().expect("grade não vazia").0)
    };
    Interval {
        mean,
        lower: quantile(0.05),
        upper: quantile(0.95),
    }
}

fn logged_sum(log_terms: &[f64]) -> f64 {
    let max = log_terms.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    max + log_terms
        .iter()
        .map(|term| (term - max).exp())
        .sum::<f64>()
        .ln()
}

fn log_density(value: f64, mean: f64, variance: f64) -> f64 {
    -0.5 * ((std::f64::consts::TAU * variance).ln() + (value - mean).powi(2) / variance)
}

#[derive(Default)]
struct Accumulator {
    error: f64,
    log_density: f64,
    covered: usize,
}

impl Accumulator {
    fn record(&mut self, target: f64, predictions: &[(f64, f64, f64)], terms: &mut Vec<f64>) {
        let mean = predictions
            .iter()
            .map(|(weight, mean, _)| weight * mean)
            .sum::<f64>();
        let variance = predictions
            .iter()
            .map(|(weight, point_mean, variance)| weight * (variance + (point_mean - mean).powi(2)))
            .sum::<f64>();
        terms.clear();
        terms.extend(
            predictions.iter().map(|(weight, mean, variance)| {
                weight.ln() + log_density(target, *mean, *variance)
            }),
        );
        self.log_density += logged_sum(terms);
        self.error += (target - mean).powi(2);
        self.covered += usize::from((target - mean).abs() <= Z90 * variance.sqrt());
    }

    fn finish(self, count: usize) -> Metrics {
        let count = count as f64;
        Metrics {
            rmse: (self.error / count).sqrt(),
            mean_log_predictive_density: self.log_density / count,
            coverage: self.covered as f64 / count,
        }
    }
}

fn observed(rows: &[Observation]) -> usize {
    rows.iter()
        .filter(|row| matches!(row.signal, Signal::Observed(_)))
        .count()
}

fn evaluate(series: &[Observation], cutoff: usize) -> Outcome {
    let Some((training, holdout)) = series.split_at_checked(cutoff) else {
        return Outcome::Abstencao {
            reason: "janela_invalida",
        };
    };
    let pairs = training
        .windows(2)
        .filter(|pair| observed(pair) == 2)
        .count();
    let count = observed(holdout);
    if observed(training) < 200 || pairs < 150 || count < 50 {
        return Outcome::Abstencao {
            reason: "suporte_temporal_insuficiente",
        };
    }
    let mut points = grid(training);
    let persistence = summarize(&points, |point| point.persistence);
    if persistence.lower <= 0.05 || persistence.upper - persistence.lower > 0.45 {
        return Outcome::Abstencao {
            reason: "dinamica_nao_identificavel",
        };
    }
    let process_sd = summarize(&points, |point| point.process_sd);
    let measurement_sd = summarize(&points, |point| point.measurement_sd);
    let mut dynamic = Accumulator::default();
    let mut reference = Accumulator::default();
    let mut filtered = Vec::with_capacity(points.len());
    let mut independent = Vec::with_capacity(points.len());
    let mut terms = Vec::with_capacity(points.len());
    for row in holdout {
        filtered.clear();
        independent.clear();
        for point in &mut points {
            let (mean, variance) = point.filter.one_step(*row);
            filtered.push((point.weight, mean, variance));
            independent.push((
                point.weight,
                point.parameters.contextual_reference(row.context),
                point.parameters.stationary_variance() + point.parameters.measurement_sd.powi(2),
            ));
        }
        if let Signal::Observed(value) = row.signal {
            dynamic.record(value, &filtered, &mut terms);
            reference.record(value, &independent, &mut terms);
        }
    }
    Outcome::Avaliado {
        estimate: Box::new(Estimate {
            persistence,
            process_sd,
            measurement_sd,
            reference: reference.finish(count),
            dynamic: dynamic.finish(count),
            observed: count,
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recovers_dynamic_parameters_across_seeds() {
        let mut log_gain = 0.0;
        let mut coverage = 0.0;
        for seed in [3, 42, SEED, 999] {
            let data = simulate_with(seed, PARAMETERS, TOTAL);
            let outcome = evaluate(&data.signals, TRAIN);
            let Outcome::Avaliado { estimate } = outcome else {
                panic!("{seed}: {outcome:?}")
            };
            assert!(
                (estimate.persistence.mean - PARAMETERS.persistence).abs() < 0.23,
                "{seed}: {estimate:?}"
            );
            assert!((estimate.process_sd.mean - PARAMETERS.process_sd).abs() < 0.15);
            assert!((estimate.measurement_sd.mean - PARAMETERS.measurement_sd).abs() < 0.12);
            log_gain += estimate.dynamic.mean_log_predictive_density
                - estimate.reference.mean_log_predictive_density;
            coverage += estimate.dynamic.coverage / 4.0;
        }
        assert!(log_gain > 0.0);
        assert!((0.84..0.96).contains(&coverage));
    }

    #[test]
    fn separation_abstains_when_dynamics_are_unidentifiable() {
        let parameters = Parameters {
            persistence: 0.0,
            ..PARAMETERS
        };
        let data = simulate_with(42, parameters, TOTAL);
        assert!(matches!(
            evaluate(&data.signals, TRAIN),
            Outcome::Abstencao {
                reason: "dinamica_nao_identificavel"
            }
        ));
        assert!(matches!(
            evaluate(&data.signals, 10),
            Outcome::Abstencao {
                reason: "suporte_temporal_insuficiente"
            }
        ));
    }

    #[test]
    fn changing_evaluation_values_cannot_change_posterior() {
        let mut data = simulate_with(SEED, PARAMETERS, TOTAL);
        let Outcome::Avaliado { estimate: before } = evaluate(&data.signals, TRAIN) else {
            panic!("ajuste ausente")
        };
        for row in &mut data.signals[TRAIN..] {
            if let Signal::Observed(value) = &mut row.signal {
                *value += 2.0;
            }
        }
        let Outcome::Avaliado { estimate: after } = evaluate(&data.signals, TRAIN) else {
            panic!("ajuste ausente")
        };
        assert_eq!(before.persistence, after.persistence);
        assert_eq!(before.process_sd, after.process_sd);
        assert_eq!(before.measurement_sd, after.measurement_sd);
        assert!(after.dynamic.rmse > before.dynamic.rmse);
    }
}
