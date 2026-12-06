//! Small cognitive-process models fitted to synthetic data only.
mod change;
mod regimes;

use serde::Serialize;

use super::{SyntheticRandom, logistic};

const SEEDS: [u64; 3] = [19, 51, 86];
const TRAIN: usize = 1_800;
const TEST: usize = 600;
const BINS: usize = 3_000;
const DT: f64 = 0.01;

#[derive(Clone, Copy, Serialize)]
struct Diffusion {
    drift: f64,
    half_boundary: f64,
    nondecision_seconds: f64,
}

impl Diffusion {
    fn probability(self) -> f64 {
        logistic(2.0 * self.drift * self.half_boundary)
    }

    fn moments(self) -> (f64, f64) {
        let (mean, variance) = normalized_moments(self.drift * self.half_boundary);
        (
            self.nondecision_seconds + mean * self.half_boundary.powi(2),
            variance * self.half_boundary.powi(4),
        )
    }

    // Survival for the unit-variance diffusion killed at -a or +a, starting at zero.
    fn survival(self, decision_time: f64) -> f64 {
        if decision_time <= 0.0 {
            return 1.0;
        }
        let a = self.half_boundary;
        let v = self.drift;
        let series = (0..48).map(|n| {
            let k = (2 * n + 1) as f64 * std::f64::consts::PI / (2.0 * a);
            let rate = k * k + v * v;
            let sign = if n % 2 == 0 { 1.0 } else { -1.0 };
            sign * 2.0 * k / rate * (-0.5 * rate * decision_time).exp()
        });
        ((v * a).cosh() / a * series.sum::<f64>()).clamp(0.0, 1.0)
    }

    fn cdf(self) -> Vec<f64> {
        let mut previous: f64 = 0.0;
        (0..=BINS)
            .map(|i| {
                previous =
                    previous.max(1.0 - self.survival(i as f64 * DT - self.nondecision_seconds));
                previous
            })
            .collect()
    }
}

fn normalized_moments(x: f64) -> (f64, f64) {
    if x.abs() < 0.01 {
        return (1.0 - x.powi(2) / 3.0, 2.0 / 3.0 - 8.0 / 15.0 * x.powi(2));
    }
    let t = x.tanh();
    (t / x, (t - x * (1.0 - t * t)) / x.powi(3))
}

fn mean(data: &[f64]) -> f64 {
    data.iter().sum::<f64>() / data.len() as f64
}

#[derive(Serialize)]
struct Moments {
    observations: usize,
    upper: usize,
    duration_mean: f64,
    duration_variance: f64,
}

fn fit_diffusion(stats: &Moments) -> Result<Diffusion, &'static str> {
    if stats.upper < 30 || stats.observations - stats.upper < 30 {
        return Err("suporte_insuficiente_nas_duas_respostas");
    }
    let p = stats.upper as f64 / stats.observations as f64;
    let product = 0.5 * (p / (1.0 - p)).ln();
    let (relative_mean, relative_variance) = normalized_moments(product);
    let boundary = (stats.duration_variance / relative_variance).powf(0.25);
    if !boundary.is_finite() || !(0.15..=2.0).contains(&boundary) {
        return Err("variacao_de_tempo_fora_do_desenho");
    }
    let nondecision = stats.duration_mean - relative_mean * boundary.powi(2);
    if !(0.0..=1.0).contains(&nondecision) {
        return Err("tempo_nao_decisorio_incompativel");
    }
    Ok(Diffusion {
        drift: product / boundary,
        half_boundary: boundary,
        nondecision_seconds: nondecision,
    })
}

fn diffusion_sample(
    distribution: &[f64],
    upper_p: f64,
    n: usize,
    rng: &mut SyntheticRandom,
) -> (usize, Vec<f64>) {
    let mut upper = 0;
    let durations = (0..n)
        .map(|_| {
            upper += usize::from(rng.uniform() < upper_p);
            let draw = rng.uniform();
            let bin = distribution.partition_point(|p| *p < draw).min(BINS);
            (bin as f64 - 0.5) * DT
        })
        .collect();
    (upper, durations)
}

fn empirical_cdf(values: &mut [f64]) -> Vec<f64> {
    values.sort_by(f64::total_cmp);
    (0..=BINS)
        .map(|i| values.partition_point(|t| *t <= i as f64 * DT) as f64 / values.len() as f64)
        .collect()
}

fn crps(distribution: &[f64], evaluation_cdf: &[f64]) -> f64 {
    distribution
        .iter()
        .zip(evaluation_cdf)
        .map(|(p, actual)| (p * p + actual * (1.0 - 2.0 * p)) * DT)
        .sum()
}

#[derive(Serialize)]
struct DiffusionTrial {
    seed: u64,
    generated: Diffusion,
    training: Moments,
    estimated: Option<Diffusion>,
    abstention: Option<&'static str>,
    held_out: usize,
    predictive_interval_90_seconds: Option<[f64; 2]>,
    predictive_interval_90_coverage: Option<f64>,
    choice_brier: Option<f64>,
    balanced_choice_brier: f64,
    time_crps_seconds: Option<f64>,
    empirical_train_crps_seconds: f64,
    predicted_duration_mean: Option<f64>,
    prediction_choice_observed: f64,
}

fn diffusion_trial(seed: u64, generated: Diffusion, train: usize) -> DiffusionTrial {
    let mut rand = SyntheticRandom(seed);
    let cdf = generated.cdf();
    let (upper, mut durations) = diffusion_sample(&cdf, generated.probability(), train, &mut rand);
    let duration_mean = mean(&durations);
    let stats = Moments {
        observations: train,
        upper,
        duration_mean,
        duration_variance: durations
            .iter()
            .map(|t| (t - duration_mean).powi(2))
            .sum::<f64>()
            / (train - 1) as f64,
    };
    let fit = fit_diffusion(&stats);
    let (held_upper, mut held_durations) =
        diffusion_sample(&cdf, generated.probability(), TEST, &mut rand);
    let eval = empirical_cdf(&mut held_durations);
    let outcome = held_upper as f64 / TEST as f64;
    let empirical = empirical_cdf(&mut durations);
    let predicted_cdf = fit.ok().map(Diffusion::cdf);
    let predictive_interval = predicted_cdf.as_ref().map(|prediction| {
        [0.05, 0.95].map(|q| prediction.partition_point(|value| *value < q) as f64 * DT)
    });
    let interval_coverage = predictive_interval.map(|[lower, upper]| {
        held_durations
            .iter()
            .filter(|&&time| (lower..=upper).contains(&time))
            .count() as f64
            / TEST as f64
    });
    DiffusionTrial {
        seed,
        generated,
        training: stats,
        estimated: fit.ok(),
        abstention: fit.err(),
        held_out: TEST,
        predictive_interval_90_seconds: predictive_interval,
        predictive_interval_90_coverage: interval_coverage,
        choice_brier: fit.ok().map(|model| brier(outcome, model.probability())),
        balanced_choice_brier: brier(outcome, 0.5),
        time_crps_seconds: predicted_cdf.as_ref().map(|cdf| crps(cdf, &eval)),
        empirical_train_crps_seconds: crps(&empirical, &eval),
        predicted_duration_mean: fit.ok().map(|model| model.moments().0),
        prediction_choice_observed: outcome,
    }
}

fn brier(outcome_rate: f64, predicted: f64) -> f64 {
    outcome_rate * (1.0 - predicted).powi(2) + (1.0 - outcome_rate) * predicted.powi(2)
}

fn normal_cdf(x: f64) -> f64 {
    0.5 * libm::erfc(-x * std::f64::consts::FRAC_1_SQRT_2)
}

fn quantile(rate: f64) -> f64 {
    let (mut lo, mut hi) = (-8.0, 8.0);
    for _ in 0..50 {
        let center = (lo + hi) * 0.5;
        if normal_cdf(center) < rate {
            lo = center;
        } else {
            hi = center;
        }
    }
    (lo + hi) / 2.0
}

#[derive(Serialize)]
struct Detection {
    d_prime: f64,
    criterion: f64,
}

fn detect(counts: [usize; 2], trials: [usize; 2]) -> Option<Detection> {
    if trials.into_iter().min()? < 30 {
        return None;
    }
    let [false_alarm, hit] =
        std::array::from_fn(|i| (counts[i] as f64 + 0.5) / (trials[i] as f64 + 1.0));
    let high = quantile(hit);
    let low = quantile(false_alarm);
    Some(Detection {
        d_prime: high - low,
        criterion: -(high + low) / 2.0,
    })
}

#[derive(Serialize)]
struct DetectionTrial {
    seed: u64,
    generated: Detection,
    trained_yes: [usize; 2],
    train_per_condition: [usize; 2],
    held_out_yes: [usize; 2],
    test_per_condition: usize,
    estimate: Option<Detection>,
    held_out_brier: Option<f64>,
    pooled_brier: f64,
}

fn detection_trial(seed: u64, trained: [usize; 2], generated: Detection) -> DetectionTrial {
    let rates = |model: &Detection| {
        [
            normal_cdf(-model.d_prime / 2.0 - model.criterion),
            normal_cdf(model.d_prime / 2.0 - model.criterion),
        ]
    };
    let true_rates = rates(&generated);
    let mut rng = SyntheticRandom(seed);
    let mut draws = |n: [usize; 2]| {
        std::array::from_fn(|i| (0..n[i]).filter(|_| rng.uniform() < true_rates[i]).count())
    };
    let counts = draws(trained);
    let test = 300;
    let held = draws([test; 2]);
    let fit = detect(counts, trained);
    let loss = |p: [f64; 2]| {
        (0..2)
            .map(|i| brier(held[i] as f64 / test as f64, p[i]))
            .sum::<f64>()
            / 2.0
    };
    let pooled = counts.iter().sum::<usize>() as f64 / trained.iter().sum::<usize>() as f64;
    DetectionTrial {
        seed,
        generated,
        trained_yes: counts,
        train_per_condition: trained,
        held_out_yes: held,
        test_per_condition: test,
        held_out_brier: fit.as_ref().map(|model| loss(rates(model))),
        pooled_brier: loss([pooled; 2]),
        estimate: fit,
    }
}

const SLOPE: f64 = 4.0;
const LEARNING_STEPS: usize = 480;
const LEARNING_TRAIN: usize = 300;

fn choice_probability(value: f64) -> f64 {
    logistic(SLOPE * (value - 0.5))
}

#[derive(Clone, Copy)]
struct Feedback {
    reward: f64,
    chose: bool,
}

fn sample_learning(seed: u64, alpha: f64) -> Vec<Feedback> {
    let mut rng = SyntheticRandom(seed);
    let mut value = 0.5;
    (0..LEARNING_STEPS)
        .map(|step| {
            let base = if (step / 60) % 2 == 0 { 0.85 } else { 0.15 };
            let chose = rng.uniform() < choice_probability(value);
            let reward = f64::from(rng.uniform() < base);
            value += alpha * (reward - value);
            Feedback { reward, chose }
        })
        .collect()
}

fn loss_learning(data: &[Feedback], alpha: Option<f64>, cutoff: usize) -> f64 {
    let mut value = 0.5;
    let mut prior_total = 2.0;
    let mut loss = 0.0;
    for (index, row) in data.iter().enumerate() {
        let probability = choice_probability(value);
        let assigned = if row.chose {
            probability
        } else {
            1.0 - probability
        };
        if index >= cutoff {
            loss -= assigned.ln();
        }
        // None is the stationary Beta(1,1) learner, with gain 1 / (n + 2 + 1).
        prior_total += 1.0;
        value += alpha.unwrap_or(1.0 / prior_total) * (row.reward - value);
    }
    loss / (data.len() - cutoff) as f64
}

fn fit_learning(data: &[Feedback], step: usize) -> Option<f64> {
    if !data.iter().any(|row| row.reward == 1.0) || !data.iter().any(|row| row.reward == 0.0) {
        return None;
    }
    (0..=100)
        .step_by(step)
        .map(|i| i as f64 / 100.0)
        .min_by(|&a, &b| {
            loss_learning(data, Some(a), 0).total_cmp(&loss_learning(data, Some(b), 0))
        })
}

#[derive(Serialize)]
struct LearningTrial {
    seed: u64,
    generated_alpha: f64,
    trained_choices: usize,
    held_out_choices: usize,
    fitted_alpha: Option<f64>,
    coarse_grid_alpha: Option<f64>,
    delta_log_loss: Option<f64>,
    stationary_bayes_log_loss: f64,
    constant_log_loss: f64,
}

fn learning_trial(seed: u64, alpha: f64) -> LearningTrial {
    let data = sample_learning(seed, alpha);
    let trained = &data[..LEARNING_TRAIN];
    let fitted = fit_learning(trained, 1);
    LearningTrial {
        seed,
        generated_alpha: alpha,
        trained_choices: trained.len(),
        held_out_choices: data.len() - trained.len(),
        fitted_alpha: fitted,
        coarse_grid_alpha: fit_learning(trained, 5),
        delta_log_loss: fitted
            .map(|candidate| loss_learning(&data, Some(candidate), LEARNING_TRAIN)),
        stationary_bayes_log_loss: loss_learning(&data, None, LEARNING_TRAIN),
        constant_log_loss: loss_learning(&data, Some(0.0), LEARNING_TRAIN),
    }
}

#[derive(Serialize)]
pub(super) struct Report {
    evidence: &'static str,
    diffusion: Vec<DiffusionTrial>,
    detection: Vec<DetectionTrial>,
    learning: Vec<LearningTrial>,
    bayesian_regimes: Vec<regimes::Trial>,
    change_detection: Vec<change::Trial>,
}

pub(super) fn report() -> Report {
    let diffusion = SEEDS
        .into_iter()
        .flat_map(|seed| {
            [(-0.28, 0.72, TRAIN), (0.45, 0.95, TRAIN), (0.0, 0.95, 40)].map(
                |(drift, half_boundary, n)| {
                    diffusion_trial(
                        seed,
                        Diffusion {
                            drift,
                            half_boundary,
                            nondecision_seconds: 0.28,
                        },
                        n,
                    )
                },
            )
        })
        .collect();
    let detection = SEEDS
        .into_iter()
        .flat_map(|seed| {
            [[450, 450], [450, 12]].map(|train| {
                detection_trial(
                    seed,
                    train,
                    Detection {
                        d_prime: 1.35,
                        criterion: 0.30,
                    },
                )
            })
        })
        .collect();
    let learning = SEEDS
        .into_iter()
        .flat_map(|seed| [0.16, 0.48].map(|alpha| learning_trial(seed, alpha)))
        .collect();
    Report {
        evidence: "simulacao_exclusiva",
        diffusion,
        detection,
        learning,
        bayesian_regimes: regimes::trials(),
        change_detection: change::trials(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn diffusion_survival_agrees_with_analytic_moments_and_abstains_with_sparse_choices() {
        let report = report();
        for row in report.diffusion {
            let model = row.generated;
            let (mean_time, variance) = model.moments();
            let cdf = model.cdf();
            let integrated = cdf.iter().map(|p| 1.0 - p).sum::<f64>() * DT - DT / 2.0;
            let second = cdf
                .iter()
                .enumerate()
                .map(|(i, p)| 2.0 * i as f64 * DT * (1.0 - p))
                .sum::<f64>()
                * DT;
            assert!((integrated - mean_time).abs() < 0.012);
            assert!((second - integrated * integrated - variance).abs() < 0.02);
            if row.training.observations == TRAIN {
                let fit = row.estimated.unwrap();
                assert!((fit.drift - model.drift).abs() < 0.14);
                assert!((fit.half_boundary - model.half_boundary).abs() < 0.14);
                assert!((fit.nondecision_seconds - model.nondecision_seconds).abs() < 0.14);
                assert!(row.time_crps_seconds.unwrap() < row.empirical_train_crps_seconds + 0.05);
                assert!((0.80..=0.98).contains(&row.predictive_interval_90_coverage.unwrap()));
            } else {
                assert_eq!(
                    row.abstention,
                    Some("suporte_insuficiente_nas_duas_respostas")
                );
            }
        }
    }

    #[test]
    fn signal_detection_correction_is_finite_and_requires_both_conditions() {
        let result = detect([0, 100], [100, 100]).unwrap();
        assert!(result.d_prime.is_finite() && result.d_prime > 4.0);
        assert!(result.criterion.abs() < 1e-10);
        assert!(detect([0, 1], [300, 2]).is_none());
        for row in report()
            .detection
            .into_iter()
            .filter(|row| row.train_per_condition[1] > 30)
        {
            let fit = row.estimate.unwrap();
            assert!((fit.d_prime - row.generated.d_prime).abs() < 0.30);
            assert!((fit.criterion - row.generated.criterion).abs() < 0.20);
        }
    }

    #[test]
    fn learning_uses_a_temporal_cut_and_grid_sensitivity() {
        for row in report().learning {
            let estimate = row.fitted_alpha.unwrap();
            assert!((estimate - row.generated_alpha).abs() < 0.23);
            assert!((estimate - row.coarse_grid_alpha.unwrap()).abs() <= 0.04);
            assert!(row.delta_log_loss.unwrap() < row.constant_log_loss);
        }
        let mut sample = sample_learning(19, 0.42);
        let first = fit_learning(&sample[..LEARNING_TRAIN], 1);
        for row in &mut sample[LEARNING_TRAIN..] {
            row.chose = !row.chose;
        }
        assert_eq!(first, fit_learning(&sample[..LEARNING_TRAIN], 1));
    }
}
