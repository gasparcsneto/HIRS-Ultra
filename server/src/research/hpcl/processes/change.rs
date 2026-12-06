//! Conjugate Bayesian online change point filtering for synthetic Bernoulli feedback.
use serde::Serialize;

use super::SyntheticRandom;

const HAZARDS: [f64; 6] = [0.0, 0.01, 0.025, 0.06, 0.12, 0.22];
const DELTAS: [f64; 6] = [0.025, 0.05, 0.10, 0.20, 0.35, 0.50];
const DEVELOPMENT: [u64; 2] = [1009, 1013];
const VALIDATION: [u64; 4] = [2003, 2011, 2017, 2027];
const TRIALS: usize = 120;
const CUT: usize = 40;

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "snake_case")]
enum Scenario {
    Estavel,
    Abrupto,
    Gradual,
    Recorrente,
}

impl Scenario {
    fn probability(self, t: usize) -> f64 {
        match self {
            Self::Estavel => 0.2,
            Self::Abrupto => {
                if t < 60 {
                    0.2
                } else {
                    0.8
                }
            }
            Self::Gradual => 0.2 + 0.6 * (t.saturating_sub(30).min(60) as f64 / 60.0),
            Self::Recorrente => {
                if (t / 24).is_multiple_of(2) {
                    0.2
                } else {
                    0.8
                }
            }
        }
    }

    fn data(self, seed: u64) -> Vec<(f64, bool)> {
        let mut rng = SyntheticRandom(seed);
        (0..TRIALS)
            .map(|t| {
                let p = self.probability(t);
                (p, rng.uniform() < p)
            })
            .collect()
    }
}

#[derive(Clone, Copy)]
struct Run {
    weight: f64,
    a: usize,
    b: usize,
}

impl Run {
    fn mean(self) -> f64 {
        self.a as f64 / (self.a + self.b) as f64
    }

    // Integer Beta CDF = binomial upper tail. Series are bounded to TRIALS.
    fn cdf(self, p: f64) -> f64 {
        let n = self.a + self.b - 1;
        let q = 1.0 - p;
        let mut pmf = q.powi(n as i32);
        let mut upper = 0.0;
        for k in 0..=n {
            if k >= self.a {
                upper += pmf;
            }
            pmf *= (n - k) as f64 * p / ((k + 1) as f64 * q);
        }
        upper
    }
}

struct Filter {
    hazard: f64,
    runs: Vec<Run>,
}

impl Filter {
    fn new(hazard: f64) -> Self {
        Self {
            hazard,
            runs: Vec::new(),
        }
    }

    fn predict(&mut self) -> f64 {
        let reset = if self.runs.is_empty() {
            1.0
        } else {
            self.hazard
        };
        for run in &mut self.runs {
            run.weight *= 1.0 - reset;
        }
        if reset > 0.0 {
            self.runs.push(Run {
                weight: reset,
                a: 2,
                b: 2,
            });
        }
        self.runs.iter().map(|run| run.weight * run.mean()).sum()
    }

    fn observe(&mut self, success: bool) {
        for run in &mut self.runs {
            let p = run.mean();
            run.weight *= if success { p } else { 1.0 - p };
            run.a += usize::from(success);
            run.b += usize::from(!success);
        }
        let evidence: f64 = self.runs.iter().map(|run| run.weight).sum();
        self.runs.iter_mut().for_each(|run| run.weight /= evidence);
    }

    fn covers(&self, p: f64) -> bool {
        let rank: f64 = self.runs.iter().map(|run| run.weight * run.cdf(p)).sum();
        (0.05..=0.95).contains(&rank)
    }
}

#[derive(Clone, Copy)]
enum Model {
    Hazard(f64),
    Delta(f64),
}

fn loss(p: f64, y: bool) -> f64 {
    -(if y { p } else { 1.0 - p }).ln()
}

#[derive(Default, Serialize)]
struct Metrics {
    log_loss: f64,
    brier: f64,
    probability_rmse: f64,
    coverage_90: Option<f64>,
}

fn evaluate(rows: &[(f64, bool)], model: Model, intervals: bool, start: usize) -> Metrics {
    let mut filter = Filter::new(match model {
        Model::Hazard(hazard) => hazard,
        Model::Delta(_) => 0.0,
    });
    let mut delta = 0.5;
    let mut fit = Metrics::default();
    let mut hits = 0;
    for (t, &(truth, outcome)) in rows.iter().enumerate() {
        let prediction = match model {
            Model::Hazard(_) => filter.predict(),
            Model::Delta(_) => delta,
        };
        if t >= start {
            fit.log_loss += loss(prediction, outcome);
            fit.brier += (prediction - f64::from(outcome)).powi(2);
            fit.probability_rmse += (prediction - truth).powi(2);
            if intervals {
                hits += usize::from(filter.covers(truth));
            }
        }
        match model {
            Model::Hazard(_) => filter.observe(outcome),
            Model::Delta(alpha) => delta += alpha * (f64::from(outcome) - delta),
        }
    }
    let n = (rows.len() - start) as f64;
    fit.log_loss /= n;
    fit.brier /= n;
    fit.probability_rmse = (fit.probability_rmse / n).sqrt();
    fit.coverage_90 = intervals.then_some(hits as f64 / n);
    fit
}

fn select(grid: &[f64], family: impl Fn(f64) -> Model, series: &[Vec<(f64, bool)>]) -> f64 {
    let score = |parameter| {
        series
            .iter()
            .map(|rows| evaluate(rows, family(parameter), false, 0).log_loss)
            .sum::<f64>()
    };
    grid.iter()
        .copied()
        .map(|p| (p, score(p)))
        .min_by(|a, b| a.1.total_cmp(&b.1))
        .expect("grade finita")
        .0
}

#[derive(Serialize)]
pub(super) struct Trial {
    scenario: Scenario,
    seed: u64,
    validation_start: usize,
    selected_hazard: f64,
    selected_delta: f64,
    stationary: Metrics,
    dynamic: Metrics,
    lower_hazard: Metrics,
    higher_hazard: Metrics,
    delta: Metrics,
}

pub(super) fn trials() -> Vec<Trial> {
    [
        Scenario::Estavel,
        Scenario::Abrupto,
        Scenario::Gradual,
        Scenario::Recorrente,
    ]
    .into_iter()
    .flat_map(|scenario| {
        let development = DEVELOPMENT.map(|seed| scenario.data(seed));
        let selected_hazard = select(&HAZARDS, Model::Hazard, &development);
        let selected_delta = select(&DELTAS, Model::Delta, &development);
        VALIDATION.map(|seed| {
            let rows = scenario.data(seed);
            let fit = |hazard| evaluate(&rows, Model::Hazard(hazard), true, CUT);
            Trial {
                scenario,
                seed,
                validation_start: CUT,
                selected_hazard,
                selected_delta,
                stationary: fit(0.0),
                dynamic: fit(selected_hazard),
                lower_hazard: fit(selected_hazard / 2.0),
                higher_hazard: fit(selected_hazard * 2.0),
                delta: evaluate(&rows, Model::Delta(selected_delta), false, CUT),
            }
        })
    })
    .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn limiting_filters_match_closed_form_and_predictions_precede_outcomes() {
        for hazard in [0.0, 1.0] {
            let mut filter = Filter::new(hazard);
            assert_eq!(filter.predict(), 0.5);
            filter.observe(true);
            let expected = if hazard == 0.0 { 0.6 } else { 0.5 };
            assert!((filter.predict() - expected).abs() < 1e-14);
        }
        let mut filter = Filter::new(0.12);
        for t in 0..TRIALS {
            let forecast = filter.predict();
            assert!((0.0..1.0).contains(&forecast));
            let mass: f64 = filter.runs.iter().map(|r| r.weight).sum();
            assert!((mass - 1.0).abs() < 1e-12);
            filter.observe(t % 2 == 0);
        }
        assert!(
            (Run {
                weight: 1.0,
                a: 2,
                b: 2
            }
            .cdf(0.25)
                - 0.15625)
                .abs()
                < 1e-13
        );
    }
}
