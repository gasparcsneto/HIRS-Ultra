//! Input-anchored two-state hidden Markov learning trials with temporal holdout.
use serde::Serialize;

use super::{SyntheticRandom, choice_probability};

const TRAIN: usize = 360;
const TEST: usize = 180;
const RATES: usize = 49;

#[derive(Clone, Copy)]
struct Row {
    feedback: bool,
    chose: bool,
    log_duration: f64,
}

fn feedback_update(prior: f64, observed: bool, emission: [f64; 2]) -> (f64, f64) {
    let likelihood = emission.map(|p| if observed { p } else { 1.0 - p });
    let evidence = (1.0 - prior) * likelihood[0] + prior * likelihood[1];
    (prior * likelihood[1] / evidence, evidence)
}

fn transition(state: f64, rate: f64) -> f64 {
    rate + (1.0 - 2.0 * rate) * state
}

fn generate(seed: u64, rate: f64, emission: [f64; 2]) -> Vec<Row> {
    let mut rng = SyntheticRandom(seed);
    let mut high = false;
    let mut prior = 0.5;
    (0..TRAIN + TEST)
        .map(|i| {
            let switch = rng.uniform();
            high ^= if i == 0 { switch < 0.5 } else { switch < rate };
            let chose = rng.uniform() < choice_probability(prior);
            let feedback = rng.uniform() < emission[usize::from(high)];
            let conflict = 1.0 - (2.0 * prior - 1.0_f64).abs();
            let log_duration = -0.35 + 0.42 * conflict + 0.18 * rng.normal();
            prior = transition(feedback_update(prior, feedback, emission).0, rate);
            Row {
                feedback,
                chose,
                log_duration,
            }
        })
        .collect()
}

fn forward(rows: &[Row], emission: [f64; 2], rate: f64) -> (f64, Vec<f64>) {
    let mut prior = 0.5;
    let mut log_likelihood = 0.0;
    let forecast = rows
        .iter()
        .map(|row| {
            let prediction = prior;
            let (posterior, marginal) = feedback_update(prior, row.feedback, emission);
            log_likelihood += marginal.ln();
            prior = transition(posterior, rate);
            prediction
        })
        .collect();
    (log_likelihood, forecast)
}

#[derive(Serialize)]
struct Fit {
    estimated_rate: f64,
    interval_90: [f64; 2],
    prior_shift: f64,
    grid_shift: f64,
    choice_brier: f64,
    stationary_brier: f64,
    log_duration_rmse: Option<f64>,
    baseline_duration_rmse: f64,
}

struct Grid {
    rates: Vec<f64>,
    scores: Vec<f64>,
    predictions: Vec<Vec<f64>>,
}

impl Grid {
    fn fit(rows: &[Row], emission: [f64; 2], step: usize) -> Self {
        let mut grid = Self {
            rates: Vec::new(),
            scores: Vec::new(),
            predictions: Vec::new(),
        };
        for i in (1..=RATES).step_by(step) {
            let rate = i as f64 / 100.0;
            let score = forward(&rows[..TRAIN], emission, rate).0;
            grid.rates.push(rate);
            grid.scores.push(score);
            grid.predictions.push(forward(rows, emission, rate).1);
        }
        grid
    }

    fn weights(&self, penalty: f64) -> Vec<f64> {
        let max = self
            .scores
            .iter()
            .copied()
            .fold(f64::NEG_INFINITY, f64::max);
        let mut weights: Vec<_> = self
            .scores
            .iter()
            .zip(&self.rates)
            .map(|(score, rate)| (score - max - penalty * rate).exp())
            .collect();
        let sum: f64 = weights.iter().sum();
        weights.iter_mut().for_each(|value| *value /= sum);
        weights
    }

    fn mean(&self, weights: &[f64]) -> f64 {
        self.rates
            .iter()
            .zip(weights)
            .map(|(rate, weight)| rate * weight)
            .sum()
    }
}

fn fit(rows: &[Row], emission: [f64; 2]) -> Option<Fit> {
    if emission[1] - emission[0] < 0.15 {
        return None;
    }
    let grid = Grid::fit(rows, emission, 1);
    let weights = grid.weights(0.0);
    let estimated_rate = grid.mean(&weights);
    let interval_90 = [0.05, 0.95].map(|target| {
        let mut accumulated = 0.0;
        grid.rates
            .iter()
            .zip(&weights)
            .find_map(|(&rate, weight)| {
                accumulated += weight;
                (accumulated >= target).then_some(rate)
            })
            .unwrap_or(0.49)
    });
    let coarse = Grid::fit(rows, emission, 4);
    let predicted = |i: usize| {
        grid.predictions
            .iter()
            .zip(&weights)
            .map(|(path, weight)| choice_probability(path[i]) * weight)
            .sum::<f64>()
    };
    let conflict = |i: usize| {
        grid.predictions
            .iter()
            .zip(&weights)
            .map(|(path, weight)| (1.0 - (2.0 * path[i] - 1.0).abs()) * weight)
            .sum::<f64>()
    };
    let average = |f: &dyn Fn(usize) -> f64| (0..TRAIN).map(f).sum::<f64>() / TRAIN as f64;
    let mean_x = average(&conflict);
    let mean_y = average(&|i| rows[i].log_duration);
    let var_x = average(&|i| (conflict(i) - mean_x).powi(2));
    let slope = (var_x > 0.005)
        .then(|| average(&|i| (conflict(i) - mean_x) * (rows[i].log_duration - mean_y)) / var_x);
    let held = |f: &dyn Fn(usize) -> f64| (TRAIN..rows.len()).map(f).sum::<f64>() / TEST as f64;
    Some(Fit {
        estimated_rate,
        interval_90,
        prior_shift: grid.mean(&grid.weights(8.0)) - estimated_rate,
        grid_shift: coarse.mean(&coarse.weights(0.0)) - estimated_rate,
        choice_brier: held(&|i| (predicted(i) - f64::from(rows[i].chose)).powi(2)),
        stationary_brier: held(&|i| (0.5 - f64::from(rows[i].chose)).powi(2)),
        log_duration_rmse: slope.map(|beta| {
            held(&|i| (mean_y + beta * (conflict(i) - mean_x) - rows[i].log_duration).powi(2))
                .sqrt()
        }),
        baseline_duration_rmse: held(&|i| (mean_y - rows[i].log_duration).powi(2)).sqrt(),
    })
}

#[derive(Serialize)]
pub(super) struct Trial {
    seed: u64,
    generated_rate: f64,
    anchored_emissions: [f64; 2],
    training: usize,
    held_out: usize,
    fit: Option<Fit>,
    abstention: Option<&'static str>,
}

pub(super) fn trials() -> Vec<Trial> {
    [25, 49, 103]
        .into_iter()
        .flat_map(|seed| {
            [(0.04, [0.2, 0.8]), (0.16, [0.2, 0.8]), (0.16, [0.5, 0.5])].map(|(rate, emission)| {
                let fit = fit(&generate(seed, rate, emission), emission);
                let abstention = fit
                    .is_none()
                    .then_some("emissoes_indistinguiveis_na_ancora");
                Trial {
                    seed,
                    generated_rate: rate,
                    anchored_emissions: emission,
                    training: TRAIN,
                    held_out: TEST,
                    fit,
                    abstention,
                }
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_step_forecasts_are_causal_and_emission_separation_controls_abstention() {
        let emission = [0.2, 0.8];
        let mut rows = generate(25, 0.04, emission);
        let initial = forward(&rows, emission, 0.04).1;
        rows[TRAIN].feedback = !rows[TRAIN].feedback;
        let updated = forward(&rows, emission, 0.04).1;
        assert_eq!(initial[..=TRAIN], updated[..=TRAIN]);
        assert_ne!(initial[TRAIN + 1], updated[TRAIN + 1]);
        assert!(fit(&rows, [0.5, 0.5]).is_none());
        assert!(fit(&rows, emission).unwrap().choice_brier < 0.25);
    }

    #[test]
    fn seeded_recovery_retains_negative_cases_and_prior_sensitivity() {
        let trials = trials();
        assert_eq!(trials.iter().filter(|row| row.fit.is_none()).count(), 3);
        for row in trials
            .into_iter()
            .filter_map(|row| row.fit.map(|fit| (row.generated_rate, fit)))
        {
            assert!((row.0 - row.1.estimated_rate).abs() < 0.10);
            assert!(row.1.prior_shift < 0.0);
            assert!(row.1.grid_shift.abs() < 0.035);
        }
    }
}
