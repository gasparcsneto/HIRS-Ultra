//! A one-dimensional context-dependent transition with an observed state anchor.
use std::sync::LazyLock;

use serde::Serialize;

use super::dpe::SyntheticRandom;

const GRID: usize = 39;
const TRAIN_END: usize = 280;
const END: usize = 480;
const PRIOR: f64 = 0.45;
const BROAD: f64 = 0.75;
const MIN_SUPPORT: usize = 30;
const SEEDS: [u64; 6] = [9, 31, 72, 88, 401, 920];

#[derive(Clone, Copy)]
struct Pair {
    context: usize,
    previous: f64,
    next: f64,
}

fn simulate(seed: u64, phi: [f64; 2], two_contexts: bool) -> Vec<Option<Pair>> {
    let mut rng = SyntheticRandom(seed);
    let mut state = 0.0;
    let mut previous_available = true;
    (0..END)
        .map(|tick| {
            let context = usize::from(two_contexts && rng.uniform() > 0.5);
            let next = phi[context] * state + rng.normal();
            let available = tick % 17 != 6;
            let pair = (available && previous_available).then_some(Pair {
                context,
                previous: state,
                next,
            });
            state = next;
            previous_available = available;
            pair
        })
        .collect()
}

#[derive(Clone)]
struct Grid {
    log_weights: [f64; GRID],
}

fn phi(index: usize) -> f64 {
    (index as f64 - (GRID / 2) as f64) * 0.05
}

fn log_sum(values: &[f64; GRID]) -> f64 {
    let max = values.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    max + values
        .iter()
        .map(|value| (value - max).exp())
        .sum::<f64>()
        .ln()
}

impl Grid {
    fn new(sd: f64) -> Self {
        Self {
            log_weights: std::array::from_fn(|i| -0.5 * (phi(i) / sd).powi(2)),
        }
    }

    fn observe(&mut self, pair: Pair) -> f64 {
        let before = log_sum(&self.log_weights);
        for (i, value) in self.log_weights.iter_mut().enumerate() {
            *value +=
                -0.5 * ((pair.next - phi(i) * pair.previous).powi(2) + std::f64::consts::TAU.ln());
        }
        let after = log_sum(&self.log_weights);
        for value in &mut self.log_weights {
            *value -= after;
        }
        after - before
    }

    fn estimate(&self) -> Estimate {
        let normalizer = log_sum(&self.log_weights);
        let probabilities = self.log_weights.map(|x| (x - normalizer).exp());
        let mean = probabilities
            .iter()
            .enumerate()
            .map(|(i, p)| phi(i) * p)
            .sum();
        let quantile = |target| {
            let mut cumulative = 0.0;
            for (i, p) in probabilities.iter().enumerate() {
                cumulative += p;
                if cumulative >= target {
                    return phi(i);
                }
            }
            phi(GRID - 1)
        };
        Estimate {
            mean,
            interval90: [quantile(0.05), quantile(0.95)],
        }
    }
}

fn fit_and_predict(train: &[Option<Pair>], test: &[Option<Pair>], prior: f64) -> Comparison {
    let mut fixed = Grid::new(prior);
    let mut varying = [Grid::new(prior), Grid::new(prior)];
    for pair in train.iter().flatten().copied() {
        fixed.observe(pair);
        varying[pair.context].observe(pair);
    }
    let effects = varying.each_ref().map(Grid::estimate);
    let mut log_density = [0.0; 2];
    let mut n = 0;
    for pair in test.iter().flatten().copied() {
        log_density[0] += fixed.observe(pair);
        log_density[1] += varying[pair.context].observe(pair);
        n += 1;
    }
    Comparison {
        prior_sd: prior,
        effects,
        mean_log_density: log_density.map(|value| value / f64::from(n)),
    }
}

#[derive(Serialize)]
struct Estimate {
    mean: f64,
    interval90: [f64; 2],
}

#[derive(Serialize)]
struct Comparison {
    prior_sd: f64,
    effects: [Estimate; 2],
    // Fixed transition, varying transition. These score the mixture, not a point forecast.
    mean_log_density: [f64; 2],
}

#[derive(Serialize)]
struct Trial {
    scenario: &'static str,
    seed: u64,
    true_transition: [f64; 2],
    train_support: [usize; 2],
    held_out: usize,
    fits: Vec<Comparison>,
    decision: &'static str,
}

fn compare(scenario: &'static str, seed: u64, effects: [f64; 2], data: &[Option<Pair>]) -> Trial {
    let (train, test) = data.split_at(TRAIN_END);
    let mut counts = [0; 2];
    let mut energy = [0.0; 2];
    for pair in train.iter().flatten() {
        counts[pair.context] += 1;
        energy[pair.context] += pair.previous.powi(2);
    }
    let held_out = test.iter().flatten().count();
    let mut trial = Trial {
        scenario,
        seed,
        true_transition: effects,
        train_support: counts,
        held_out,
        fits: Vec::new(),
        decision: "abstencao_suporte_insuficiente",
    };
    if counts.iter().any(|count| *count < MIN_SUPPORT)
        || energy.iter().any(|sum| *sum < 10.0)
        || held_out < MIN_SUPPORT
    {
        return trial;
    }
    trial.fits = [PRIOR, BROAD]
        .map(|prior| fit_and_predict(train, test, prior))
        .into();
    trial.decision = if trial
        .fits
        .iter()
        .all(|fit| fit.mean_log_density[1] > fit.mean_log_density[0] + 0.01)
    {
        "apoio_dinamica_contextual"
    } else {
        "abstencao_ganho_instavel"
    };
    trial
}

#[derive(Serialize)]
pub struct Report {
    version: &'static str,
    evidence_type: &'static str,
    train_end: usize,
    bounds: [f64; 2],
    trials: Vec<Trial>,
}

pub static REPORT: LazyLock<Report> = LazyLock::new(|| Report {
    version: "1.0.0",
    evidence_type: "simulacao",
    train_end: TRAIN_END,
    bounds: [phi(0), phi(GRID - 1)],
    trials: [
        ("dependencia_contextual", [-0.2, 0.75], true),
        ("dinamica_constante", [0.5, 0.5], true),
        ("contexto_sem_suporte", [0.5, 0.5], false),
    ]
    .into_iter()
    .flat_map(|(scenario, phi, support)| {
        SEEDS.map(|seed| compare(scenario, seed, phi, &simulate(seed, phi, support)))
    })
    .collect(),
});

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recovers_stable_varying_transitions_and_abstains_without_support_or_gain() {
        for trial in &REPORT.trials {
            if trial.scenario == "contexto_sem_suporte" {
                assert!(trial.fits.is_empty() && trial.train_support[1] == 0);
                continue;
            }
            let expected = trial.scenario == "dependencia_contextual";
            assert_eq!(
                trial.decision == "apoio_dinamica_contextual",
                expected,
                "semente {}",
                trial.seed
            );
            assert!(trial.held_out < END - TRAIN_END);
            for fit in &trial.fits {
                for (expected, estimate) in trial.true_transition.iter().zip(&fit.effects) {
                    assert!(
                        (expected - estimate.mean).abs() < 0.28,
                        "semente {}",
                        trial.seed
                    );
                    assert!(
                        estimate.interval90[0] >= -0.95 - 1e-10
                            && estimate.interval90[1] <= 0.95 + 1e-10
                    );
                }
            }
        }
    }

    #[test]
    fn held_out_values_change_scores_without_changing_fitted_transitions() {
        let effects = [-0.2, 0.75];
        let mut data = simulate(72, effects, true);
        let before = compare("teste", 72, effects, &data);
        for pair in data[TRAIN_END..].iter_mut().flatten() {
            pair.next += 3.0;
        }
        let after = compare("teste", 72, effects, &data);
        assert_eq!(
            before.fits[0].effects[0].mean,
            after.fits[0].effects[0].mean
        );
        assert_ne!(
            before.fits[0].mean_log_density,
            after.fits[0].mean_log_density
        );
    }
}
