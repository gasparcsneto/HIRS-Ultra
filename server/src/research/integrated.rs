//! Anchored trait and state filter with two synthetic methods and irregular intervals.
use std::{f64::consts::TAU, sync::LazyLock};

use nalgebra::{Matrix2, Vector2};
use serde::Serialize;

use super::dpe::SyntheticRandom;

const TRAIN: usize = 160;
const TOTAL: usize = 280;
const TRAIT_SD: f64 = 0.8;
const STATE_VAR: f64 = 0.7;
const RATE: [f64; 2] = [0.16, 0.93];
const LOADING: [f64; 2] = [1.0, -0.65];
const OFFSET: [f64; 2] = [0.0, 0.3];
const NOISE: [f64; 2] = [0.62, 0.47];
const SEEDS: [u64; 6] = [19, 31, 56, 84, 210, 794];

#[derive(Clone, Copy)]
struct Row {
    elapsed: f64,
    context: usize,
    observations: [Option<f64>; 2],
    state: f64,
}

fn simulate(seed: u64, rate: [f64; 2], varied_context: bool, trait_value: f64) -> Vec<Row> {
    let mut rng = SyntheticRandom(seed);
    let mut state = rng.normal() * STATE_VAR.sqrt();
    (0..TOTAL)
        .map(|index| {
            let elapsed = (index % 3 + 1) as f64;
            let context = usize::from(varied_context && rng.uniform() >= 0.5);
            let persistence = (-rate[context] * elapsed).exp();
            state = persistence * state
                + (STATE_VAR * (1.0 - persistence.powi(2))).sqrt() * rng.normal();
            let observations = std::array::from_fn(|method| {
                let value = trait_value
                    + OFFSET[method]
                    + LOADING[method] * state
                    + NOISE[method] * rng.normal();
                ((index + method * 5) % (8 + method) != 4).then_some(value)
            });
            Row {
                elapsed,
                context,
                observations,
                state,
            }
        })
        .collect()
}

#[derive(Clone, Copy)]
struct Design {
    rates: [f64; 2],
    loading: [f64; 2],
    transient_variance: f64,
}
const ANCHORED: Design = Design {
    rates: RATE,
    loading: LOADING,
    transient_variance: STATE_VAR,
};

struct Filter {
    mean: Vector2<f64>,
    covariance: Matrix2<f64>,
    design: Design,
}

impl Filter {
    fn new(design: Design) -> Self {
        Self {
            mean: Vector2::zeros(),
            covariance: Matrix2::from_diagonal(&Vector2::new(
                TRAIT_SD.powi(2),
                design.transient_variance,
            )),
            design,
        }
    }

    fn observe(&mut self, row: &Row) -> (f64, u32) {
        let persistence = (-self.design.rates[row.context] * row.elapsed).exp();
        let f = Matrix2::from_diagonal(&Vector2::new(1.0, persistence));
        self.mean = f * self.mean;
        self.covariance = f * self.covariance * f.transpose();
        self.covariance[(1, 1)] += self.design.transient_variance * (1.0 - persistence.powi(2));
        let mut score = 0.0;
        let mut n = 0;
        for (method, observation) in row.observations.iter().enumerate() {
            let Some(value) = observation else { continue };
            let loading = Vector2::new(1.0, self.design.loading[method]);
            let error = value - OFFSET[method] - loading.dot(&self.mean);
            let direction = self.covariance * loading;
            let variance = loading.dot(&direction) + NOISE[method].powi(2);
            score -= 0.5 * ((TAU * variance).ln() + error.powi(2) / variance);
            n += 1;
            self.mean += direction * (error / variance);
            self.covariance -= direction * direction.transpose() / variance;
        }
        (score, n)
    }
}

const RATE_GRID: [f64; 6] = [0.12, 0.22, 0.35, 0.58, 0.86, 1.1];

fn estimate_rates(training: &[Row], loading: [f64; 2]) -> Design {
    let mut best = (f64::NEG_INFINITY, ANCHORED);
    for first in RATE_GRID {
        for second in RATE_GRID {
            let design = Design {
                rates: [first, second],
                loading,
                ..ANCHORED
            };
            let mut filter = Filter::new(design);
            let score = training
                .iter()
                .map(|row| filter.observe(row).0)
                .sum::<f64>();
            let penalty = 0.5
                * design
                    .rates
                    .map(|rate| (rate / 0.43).ln().powi(2))
                    .iter()
                    .sum::<f64>();
            if score - penalty > best.0 {
                best = (score - penalty, design);
            }
        }
    }
    best.1
}

#[derive(Serialize)]
struct Fit {
    model: &'static str,
    rates: [f64; 2],
    trait_mean: f64,
    trait_interval90: [f64; 2],
    state_rmse: f64,
    predictive_log_score: f64,
    observations: u32,
}

fn fit(model: &'static str, design: Design, training: &[Row], holdout: &[Row]) -> Fit {
    let mut filter = Filter::new(design);
    for row in training {
        filter.observe(row);
    }
    let trait_mean = filter.mean[0];
    let margin = 1.644_853_626_951_472_2 * filter.covariance[(0, 0)].sqrt();
    let mut score = 0.0;
    let mut errors = 0.0;
    let mut observations = 0;
    for row in holdout {
        let (sum, n) = filter.observe(row);
        score += sum;
        observations += n;
        errors += (filter.mean[1] - row.state).powi(2);
    }
    Fit {
        model,
        rates: design.rates,
        trait_mean,
        trait_interval90: [trait_mean - margin, trait_mean + margin],
        state_rmse: (errors / holdout.len() as f64).sqrt(),
        predictive_log_score: score / f64::from(observations),
        observations,
    }
}

#[derive(Serialize)]
struct Trial {
    scenario: &'static str,
    seed: u64,
    true_trait: f64,
    support: [[usize; 2]; 2],
    fits: Vec<Fit>,
    decision: &'static str,
}

fn evaluate(scenario: &'static str, seed: u64, true_trait: f64, rows: &[Row]) -> Trial {
    let (training, holdout) = rows.split_at(TRAIN);
    let mut trial = Trial {
        scenario,
        seed,
        true_trait,
        support: [[0; 2]; 2],
        fits: Vec::new(),
        decision: "abstencao_sem_suporte",
    };
    for row in training {
        for (method, available) in row.observations.iter().map(Option::is_some).enumerate() {
            trial.support[row.context][method] += usize::from(available);
        }
    }
    if trial.support.iter().flatten().any(|count| *count < 25)
        || holdout
            .iter()
            .flat_map(|r| r.observations.iter())
            .flatten()
            .count()
            < 40
    {
        return trial;
    }
    let designs = [
        (
            "traco_estavel",
            Design {
                transient_variance: 0.0,
                ..ANCHORED
            },
        ),
        (
            "dinamica_constante",
            Design {
                rates: [0.43; 2],
                ..ANCHORED
            },
        ),
        ("dinamica_contextual", ANCHORED),
        (
            "contextual_estimado",
            estimate_rates(training, ANCHORED.loading),
        ),
        (
            "sensibilidade_metodo",
            estimate_rates(training, [1.0, -0.78]),
        ),
    ];
    trial.fits = designs
        .into_iter()
        .map(|(id, d)| fit(id, d, training, holdout))
        .collect();
    let reference = trial.fits[0]
        .predictive_log_score
        .max(trial.fits[1].predictive_log_score);
    trial.decision = if trial.fits[3..]
        .iter()
        .all(|case| case.predictive_log_score > reference + 0.002)
    {
        "apoio_condicional"
    } else {
        "abstencao_ganho_instavel"
    };
    trial
}

#[derive(Serialize)]
pub struct Report {
    version: &'static str,
    train_end: usize,
    holdout_end: usize,
    evidence_type: &'static str,
    trials: Vec<Trial>,
}

pub static REPORT: LazyLock<Report> = LazyLock::new(|| {
    let trials = [
        ("contextual", RATE, true),
        ("constante", [0.43; 2], true),
        ("sem_contexto", RATE, false),
    ]
    .into_iter()
    .flat_map(|(scenario, rate, varied)| {
        SEEDS.map(|seed| {
            let trait_value = if seed % 2 == 0 { -0.6 } else { 0.7 };
            evaluate(
                scenario,
                seed,
                trait_value,
                &simulate(seed, rate, varied, trait_value),
            )
        })
    })
    .collect();
    Report {
        version: "1.0.0",
        train_end: TRAIN,
        holdout_end: TOTAL,
        evidence_type: "simulacao",
        trials,
    }
});

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recovers_trait_and_state_with_distinct_anchors_and_abstains_without_context() {
        let contextual = REPORT
            .trials
            .iter()
            .filter(|case| case.scenario == "contextual");
        let mut supported = 0;
        let mut ordered_rates = 0;
        for trial in contextual {
            let fit = &trial.fits[3];
            assert!((fit.trait_mean - trial.true_trait).abs() < 0.18);
            assert!(fit.state_rmse < trial.fits[0].state_rmse);
            assert!(fit.observations < (TOTAL - TRAIN) as u32 * 2);
            supported += usize::from(trial.decision == "apoio_condicional");
            ordered_rates += usize::from(fit.rates[0] < fit.rates[1]);
        }
        assert!(ordered_rates >= 4, "{ordered_rates}");
        assert!((1..SEEDS.len()).contains(&supported), "{supported}");
        assert!(
            REPORT
                .trials
                .iter()
                .filter(|c| c.scenario == "sem_contexto")
                .all(|c| c.fits.is_empty())
        );
        assert!(
            REPORT
                .trials
                .iter()
                .filter(|c| c.scenario == "constante")
                .any(|c| c.decision == "abstencao_ganho_instavel")
        );
    }

    #[test]
    fn changing_future_observations_preserves_the_training_trait_interval() {
        let mut data = simulate(56, RATE, true, -0.6);
        let before = evaluate("teste", 56, -0.6, &data);
        for row in &mut data[TRAIN..] {
            row.observations[0] = row.observations[0].map(|v| v + 3.0);
        }
        let after = evaluate("teste", 56, -0.6, &data);
        assert_eq!(before.fits[3].rates, after.fits[3].rates);
        assert_eq!(
            before.fits[3].trait_interval90,
            after.fits[3].trait_interval90
        );
        assert_ne!(
            before.fits[3].predictive_log_score,
            after.fits[3].predictive_log_score
        );
    }
}
