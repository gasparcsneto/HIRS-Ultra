//! Reproducible conjugate validation on synthetic contextual AR(1) innovations.
use std::{f64::consts::TAU, sync::LazyLock};

use serde::Serialize;

use super::dpe::SyntheticRandom;

const PHI: f64 = 0.55;
const TRAIN: usize = 64;
const VALIDATION_END: usize = 104;
const END: usize = 152;
const SEEDS: [u64; 8] = [9, 31, 72, 88, 111, 213, 401, 920];
const PRIOR_SD: f64 = 0.8;
const BROAD_SD: f64 = 2.0;

#[derive(Clone, Copy)]
struct Step {
    context: f64,
    innovation: f64,
}

fn simulated(seed: u64, beta: f64, has_context: bool) -> Vec<Step> {
    let mut rng = SyntheticRandom(seed);
    let mut previous = 0.0;
    (0..END)
        .map(|i| {
            let context = if has_context { (i % 2) as f64 } else { 0.0 };
            let value = PHI * previous + beta * context + rng.normal();
            let innovation = value - PHI * previous;
            previous = value;
            Step {
                context,
                innovation,
            }
        })
        .collect()
}

#[derive(Clone, Copy)]
struct Gaussian {
    precision: f64,
    weighted: f64,
}

impl Gaussian {
    fn prior(sd: f64) -> Self {
        Self {
            precision: sd.powi(-2),
            weighted: 0.0,
        }
    }

    fn mean(self) -> f64 {
        self.weighted / self.precision
    }

    fn observe(&mut self, step: Step) {
        self.precision += step.context.powi(2);
        self.weighted += step.context * step.innovation;
    }

    fn sample(self, rng: &mut SyntheticRandom) -> f64 {
        self.mean() + self.precision.sqrt().recip() * rng.normal()
    }

    fn prediction(self, step: Step) -> [f64; 2] {
        [
            log_density(step.innovation, 0.0, 1.0),
            log_density(
                step.innovation,
                self.mean() * step.context,
                1.0 + step.context.powi(2) / self.precision,
            ),
        ]
    }
}

fn log_density(y: f64, mean: f64, variance: f64) -> f64 {
    -0.5 * ((TAU * variance).ln() + (y - mean).powi(2) / variance)
}

fn weighted_density(values: [f64; 2], context_weight: f64) -> f64 {
    let base = values[0] + (-context_weight).ln_1p();
    let context = values[1] + context_weight.ln();
    let max = base.max(context);
    max + ((base - max).exp() + (context - max).exp()).ln()
}

fn mean_density(values: &[[f64; 2]], weight: f64) -> f64 {
    values
        .iter()
        .map(|pair| weighted_density(*pair, weight))
        .sum::<f64>()
        / values.len() as f64
}

fn stacking(values: &[[f64; 2]]) -> f64 {
    (0..=100)
        .map(|step| {
            let weight = f64::from(step) / 100.0;
            (weight, mean_density(values, weight))
        })
        .max_by(|a, b| a.1.total_cmp(&b.1).then_with(|| b.0.total_cmp(&a.0)))
        .expect("grade de pesos não vazia")
        .0
}

#[derive(Serialize)]
struct Run {
    scenario: &'static str,
    seed: u64,
    true_effect: f64,
    estimate: Option<f64>,
    interval90: Option<[f64; 2]>,
    estimate_broad_prior: Option<f64>,
    prior_predictive_tail: Option<f64>,
    posterior_predictive_tail: Option<f64>,
    bma_weight: Option<f64>,
    stacking_weight: Option<f64>,
    // Baseline, context, BMA and stacking, in this order.
    mean_test_log_density: Option<[f64; 4]>,
    decision: &'static str,
}

fn predictive_tail(data: &[Step], distribution: Gaussian, rng: &mut SyntheticRandom) -> f64 {
    let discrepancy = |replicate: Option<f64>, rng: &mut SyntheticRandom| {
        data.iter()
            .map(|step| {
                replicate
                    .map_or(step.innovation, |beta| beta * step.context + rng.normal())
                    .powi(2)
            })
            .sum::<f64>()
    };
    let observed = discrepancy(None, rng);
    (0..128)
        .filter(|_| {
            let beta = distribution.sample(rng);
            discrepancy(Some(beta), rng) >= observed
        })
        .count() as f64
        / 128.0
}

fn evaluate(scenario: &'static str, seed: u64, beta: f64, steps: &[Step]) -> Run {
    let mut report = Run {
        scenario,
        seed,
        true_effect: beta,
        estimate: None,
        interval90: None,
        estimate_broad_prior: None,
        prior_predictive_tail: None,
        posterior_predictive_tail: None,
        bma_weight: None,
        stacking_weight: None,
        mean_test_log_density: None,
        decision: "abstencao_sem_variacao_contextual",
    };
    let (train, later) = steps.split_at(TRAIN);
    let (validation, test) = later.split_at(VALIDATION_END - TRAIN);
    if [0.0, 1.0]
        .iter()
        .any(|level| train.iter().filter(|step| step.context == *level).count() < 12)
    {
        return report;
    }
    let prior = Gaussian::prior(PRIOR_SD);
    let mut posterior = prior;
    let mut broad = Gaussian::prior(BROAD_SD);
    let mut log_odds = 0.0; // Equal prior odds between the two models.
    let mut predictions = |window: &[Step]| -> Vec<[f64; 2]> {
        window
            .iter()
            .map(|step| {
                let pair = posterior.prediction(*step);
                posterior.observe(*step);
                broad.observe(*step);
                log_odds += pair[1] - pair[0];
                pair
            })
            .collect()
    };
    predictions(train);
    let validation_predictions = predictions(validation);
    // The closure is released before constructing the holdout forecasts.
    let weight = stacking(&validation_predictions);
    let bma = 1.0 / (1.0 + (-log_odds).exp());
    let margin = 1.644_853_626_951_472_2 / posterior.precision.sqrt();
    report.estimate = Some(posterior.mean());
    report.interval90 = Some([posterior.mean() - margin, posterior.mean() + margin]);
    report.estimate_broad_prior = Some(broad.mean());
    let mut rng = SyntheticRandom(seed ^ 0x41ac_5907);
    report.prior_predictive_tail = Some(predictive_tail(train, prior, &mut rng));
    let mut fitted_train = prior;
    train.iter().for_each(|step| fitted_train.observe(*step));
    report.posterior_predictive_tail = Some(predictive_tail(train, fitted_train, &mut rng));
    let mut broad_deltas = 0.0;
    let forecasts = test
        .iter()
        .map(|step| {
            let pair = posterior.prediction(*step);
            let broad_pair = broad.prediction(*step);
            broad_deltas += broad_pair[1] - pair[0];
            posterior.observe(*step);
            broad.observe(*step);
            pair
        })
        .collect::<Vec<_>>();
    let scores = [0.0, 1.0, bma, weight].map(|w| mean_density(&forecasts, w));
    report.bma_weight = Some(bma);
    report.stacking_weight = Some(weight);
    report.mean_test_log_density = Some(scores);
    report.decision = if scores[1] > scores[0] + 0.01 && broad_deltas / test.len() as f64 > 0.01 {
        "apoio_contextual_sintetico"
    } else if scores[0] > scores[1] + 0.01 && broad_deltas / (test.len() as f64) < -0.01 {
        "apoio_referencia_sintetica"
    } else {
        "abstencao_ganho_instavel"
    };
    report
}

fn ranks() -> [u32; 5] {
    let mut counts = [0; 5];
    let prior = Gaussian::prior(PRIOR_SD);
    for seed in SEEDS {
        let mut rng = SyntheticRandom(seed ^ 0x7e98_21dc);
        for _ in 0..32 {
            let true_beta = prior.sample(&mut rng);
            let steps = simulated(rng.0 ^ 0x2899_329d_b28b_8cf5, true_beta, true);
            let mut posterior = prior;
            steps[..TRAIN]
                .iter()
                .for_each(|step| posterior.observe(*step));
            let rank = (0..19)
                .filter(|_| posterior.sample(&mut rng) < true_beta)
                .count();
            counts[rank / 4] += 1;
        }
    }
    counts
}

#[derive(Serialize)]
pub struct Report {
    version: &'static str,
    evidence_type: &'static str,
    phi: f64,
    prior_sd: f64,
    broad_prior_sd: f64,
    train_end: usize,
    validation_end: usize,
    holdout_end: usize,
    sbc_rank_bins: [u32; 5],
    sbc_posterior_draws: usize,
    runs: Vec<Run>,
}

pub static REPORT: LazyLock<Report> = LazyLock::new(|| {
    let scenarios = [
        ("sem_efeito", 0.0, true),
        ("efeito_fraco", 0.18, true),
        ("efeito_forte", 0.9, true),
        ("sem_variacao", 0.9, false),
    ];
    let runs = scenarios
        .into_iter()
        .flat_map(|(id, beta, context)| {
            SEEDS.map(|seed| evaluate(id, seed, beta, &simulated(seed, beta, context)))
        })
        .collect();
    Report {
        version: "1.0.0",
        evidence_type: "simulacao",
        phi: PHI,
        prior_sd: PRIOR_SD,
        broad_prior_sd: BROAD_SD,
        train_end: TRAIN,
        validation_end: VALIDATION_END,
        holdout_end: END,
        sbc_rank_bins: ranks(),
        sbc_posterior_draws: 19,
        runs,
    }
});

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_rank_calibration_and_parameter_recovery() {
        assert_eq!(REPORT.sbc_rank_bins.iter().sum::<u32>(), 256);
        assert!(
            REPORT
                .sbc_rank_bins
                .iter()
                .all(|count| (30..=75).contains(count))
        );
        let strong = REPORT
            .runs
            .iter()
            .filter(|run| run.scenario == "efeito_forte")
            .collect::<Vec<_>>();
        let bias = strong
            .iter()
            .map(|run| run.estimate.unwrap() - run.true_effect)
            .sum::<f64>()
            / strong.len() as f64;
        assert!(bias.abs() < 0.16, "{bias}");
        assert!(
            strong
                .iter()
                .filter(|run| run.decision == "apoio_contextual_sintetico")
                .count()
                >= 6
        );
        assert!(
            REPORT
                .runs
                .iter()
                .filter(|run| run.scenario == "sem_variacao")
                .all(|run| run.mean_test_log_density.is_none())
        );
        assert!(
            REPORT
                .runs
                .iter()
                .any(|run| run.decision == "abstencao_ganho_instavel")
        );
    }

    #[test]
    fn predictive_mixtures_respect_endpoints_and_stacking_scores() {
        assert_eq!(weighted_density([-2.0, -3.0], 0.0), -2.0);
        assert_eq!(weighted_density([-2.0, -3.0], 1.0), -3.0);
        assert!((stacking(&[[-1.0, -4.0], [-4.0, -1.0]]) - 0.5).abs() < 1e-12);
        for run in REPORT
            .runs
            .iter()
            .filter(|run| run.mean_test_log_density.is_some())
        {
            assert!(
                run.mean_test_log_density
                    .unwrap()
                    .iter()
                    .all(|value| value.is_finite())
            );
            for value in [
                run.bma_weight,
                run.stacking_weight,
                run.prior_predictive_tail,
                run.posterior_predictive_tail,
            ] {
                assert!((0.0..=1.0).contains(&value.unwrap()));
            }
        }
    }

    #[test]
    fn held_out_targets_do_not_change_fitted_parameters_or_weights() {
        let mut steps = simulated(25, 0.6, true);
        let before = evaluate("teste", 25, 0.6, &steps);
        for row in &mut steps[VALIDATION_END..] {
            row.innovation += 4.0;
        }
        let after = evaluate("teste", 25, 0.6, &steps);
        assert_eq!(before.estimate, after.estimate);
        assert_eq!(before.bma_weight, after.bma_weight);
        assert_eq!(before.stacking_weight, after.stacking_weight);
        assert_ne!(before.mean_test_log_density, after.mean_test_log_density);
    }
}
