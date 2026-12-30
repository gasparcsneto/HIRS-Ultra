use std::sync::LazyLock;

use serde::Serialize;

use super::{
    Metrics,
    dpe::{Observation, Signal, SyntheticRandom},
};

const SEED: u64 = 831;
const START_HOLDOUT: usize = 200;
const TOTAL: usize = 400;
const Z90: f64 = 1.644_853_626_951_472_2;
pub(super) const PARAMETERS: Parameters = Parameters {
    reference: 0.4,
    context_effect: 0.75,
    persistence: 0.72,
    process_sd: 0.28,
    measurement_sd: 0.50,
};

pub static DEMO: LazyLock<Report> = LazyLock::new(|| {
    let simulation = simulate(SEED);
    let (reference, filter, observed, state_rmse) = compare(&simulation);
    Report {
        protocol_version: "1.0.0",
        evidence_type: "simulacao",
        source: "server/src/research/state_space.rs",
        seed: SEED,
        parameters: PARAMETERS,
        holdout_start: START_HOLDOUT,
        holdout_end_exclusive: TOTAL,
        observed,
        reference,
        filter,
        state_rmse,
    }
});

#[derive(Clone, Copy, Serialize)]
pub(super) struct Parameters {
    pub(super) reference: f64,
    pub(super) context_effect: f64,
    pub(super) persistence: f64,
    pub(super) process_sd: f64,
    pub(super) measurement_sd: f64,
}

impl Parameters {
    pub(super) fn stationary_variance(self) -> f64 {
        self.process_sd.powi(2) / (1.0 - self.persistence.powi(2))
    }

    pub(super) fn contextual_reference(self, context: u8) -> f64 {
        self.reference + self.context_effect * f64::from(context)
    }
}

#[derive(Serialize)]
pub struct Report {
    protocol_version: &'static str,
    evidence_type: &'static str,
    source: &'static str,
    seed: u64,
    parameters: Parameters,
    holdout_start: usize,
    holdout_end_exclusive: usize,
    observed: usize,
    reference: Metrics,
    filter: Metrics,
    state_rmse: f64,
}

pub(super) struct Simulation {
    pub(super) signals: Vec<Observation>,
    true_states: Vec<f64>,
}

fn simulate(seed: u64) -> Simulation {
    simulate_with(seed, PARAMETERS, TOTAL)
}

pub(super) fn simulate_with(seed: u64, parameters: Parameters, total: usize) -> Simulation {
    let mut random = SyntheticRandom(seed);
    let mut state = parameters.stationary_variance().sqrt() * random.normal();
    let mut signals = Vec::with_capacity(total);
    let mut true_states = Vec::with_capacity(total);
    for tick in 0..total {
        state = parameters.persistence * state + parameters.process_sd * random.normal();
        let context = u8::from(random.uniform() >= 0.5);
        let value = parameters.contextual_reference(context)
            + state
            + parameters.measurement_sd * random.normal();
        let signal = if tick % 17 == 5 {
            Signal::SimulatedMissing
        } else {
            Signal::Observed(value)
        };
        signals.push(Observation {
            tick,
            context,
            signal,
        });
        true_states.push(state);
    }
    Simulation {
        signals,
        true_states,
    }
}

pub(super) struct Filter {
    parameters: Parameters,
    mean: f64,
    variance: f64,
}

impl Filter {
    pub(super) fn new(parameters: Parameters) -> Self {
        Self {
            parameters,
            mean: 0.0,
            variance: parameters.stationary_variance(),
        }
    }

    pub(super) fn one_step(&mut self, signal: Observation) -> (f64, f64) {
        self.mean *= self.parameters.persistence;
        self.variance = self.parameters.persistence.powi(2) * self.variance
            + self.parameters.process_sd.powi(2);
        let mean = self.parameters.contextual_reference(signal.context) + self.mean;
        let variance = self.variance + self.parameters.measurement_sd.powi(2);
        if let Signal::Observed(value) = signal.signal {
            let gain = self.variance / variance;
            self.mean += gain * (value - mean);
            self.variance *= 1.0 - gain;
        }
        (mean, variance)
    }
}

#[derive(Default)]
struct Errors {
    squared: f64,
    log_density: f64,
    covered: usize,
}

impl Errors {
    fn record(&mut self, observed: f64, mean: f64, variance: f64) {
        let residual = observed - mean;
        self.squared += residual.powi(2);
        self.log_density -=
            0.5 * ((std::f64::consts::TAU * variance).ln() + residual.powi(2) / variance);
        self.covered += usize::from(residual.abs() <= Z90 * variance.sqrt());
    }

    fn summarize(self, count: usize) -> Metrics {
        let count = count as f64;
        Metrics {
            rmse: (self.squared / count).sqrt(),
            mean_log_predictive_density: self.log_density / count,
            coverage: self.covered as f64 / count,
        }
    }
}

fn compare(simulation: &Simulation) -> (Metrics, Metrics, usize, f64) {
    let mut filter = Filter::new(PARAMETERS);
    let mut reference_errors = Errors::default();
    let mut filter_errors = Errors::default();
    let mut observed = 0;
    let mut state_error = 0.0;
    let mut state_ticks = 0;
    let marginal = PARAMETERS.stationary_variance() + PARAMETERS.measurement_sd.powi(2);
    for (signal, state) in simulation.signals.iter().zip(&simulation.true_states) {
        let (mean, variance) = filter.one_step(*signal);
        if signal.tick < START_HOLDOUT {
            continue;
        }
        // State error uses the synthetic truth. Observation metrics use the pre-update forecast.
        state_error += (filter.mean - state).powi(2);
        state_ticks += 1;
        if let Signal::Observed(value) = signal.signal {
            observed += 1;
            reference_errors.record(
                value,
                PARAMETERS.contextual_reference(signal.context),
                marginal,
            );
            filter_errors.record(value, mean, variance);
        }
    }
    (
        reference_errors.summarize(observed),
        filter_errors.summarize(observed),
        observed,
        (state_error / state_ticks as f64).sqrt(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recursion_preserves_predictive_uncertainty_at_a_gap() {
        let mut filter = Filter::new(PARAMETERS);
        let first = Observation {
            tick: 0,
            context: 0,
            signal: Signal::Observed(1.0),
        };
        let (prediction, variance) = filter.one_step(first);
        assert!((prediction - PARAMETERS.reference).abs() < 1e-12);
        assert!(
            (variance - PARAMETERS.stationary_variance() - PARAMETERS.measurement_sd.powi(2)).abs()
                < 1e-12
        );
        let filtered_mean = filter.mean;
        let filtered_variance = filter.variance;
        let missing = Observation {
            tick: 1,
            context: 1,
            signal: Signal::SimulatedMissing,
        };
        filter.one_step(missing);
        assert!((filter.mean - PARAMETERS.persistence * filtered_mean).abs() < 1e-12);
        assert!(
            (filter.variance
                - PARAMETERS.persistence.powi(2) * filtered_variance
                - PARAMETERS.process_sd.powi(2))
            .abs()
                < 1e-12
        );
    }

    #[test]
    fn prediction_precedes_the_observation_used_for_update() {
        let mut normal = Filter::new(PARAMETERS);
        let mut changed = Filter::new(PARAMETERS);
        let observation = Observation {
            tick: 0,
            context: 1,
            signal: Signal::Observed(0.4),
        };
        let replacement = Observation {
            signal: Signal::Observed(40.0),
            ..observation
        };
        assert_eq!(normal.one_step(observation), changed.one_step(replacement));
        assert_ne!(normal.mean, changed.mean);
    }

    #[test]
    fn filter_recovers_synthetic_states_and_improves_temporal_forecasts() {
        let seeds = [3, 42, 831, 999, 1450];
        let mut rmse_gain = 0.0;
        let mut log_gain = 0.0;
        let mut coverage = 0.0;
        for seed in seeds {
            let (reference, filter, count, state_rmse) = compare(&simulate(seed));
            assert!((175..190).contains(&count));
            assert!(state_rmse < PARAMETERS.stationary_variance().sqrt());
            rmse_gain += reference.rmse - filter.rmse;
            log_gain += filter.mean_log_predictive_density - reference.mean_log_predictive_density;
            coverage += filter.coverage;
        }
        assert!(rmse_gain > 0.0 && log_gain > 0.0);
        assert!((0.85..0.95).contains(&(coverage / seeds.len() as f64)));
    }
}
