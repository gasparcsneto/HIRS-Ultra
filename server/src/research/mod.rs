mod dpe;
mod gaussian;

use std::sync::LazyLock;

use serde::Serialize;

use dpe::{Split, Window};
use gaussian::Gaussian;

const PROTOCOL_VERSION: &str = "1.0.0";
const FIXTURE_SEED: u64 = 42;
const FIXTURE_SIZE: usize = 360;
const TRAINING_END: usize = 260;
const MIN_TRAINING: usize = 24;
const MIN_HOLDOUT: usize = 12;
const MIN_CONTEXT_GROUP: usize = 6;
const INTERVAL_LEVEL: f64 = 0.90;

pub static DEMO: LazyLock<ComparisonReport> = LazyLock::new(|| {
    let series = dpe::simulate(FIXTURE_SEED, FIXTURE_SIZE);
    let split = dpe::split(&series, TRAINING_END).expect("protocolo sintético inválido");
    let models: [&dyn Model; 3] = [&Gaussian::Mean, &Gaussian::Context, &Gaussian::ContextLag];
    let models = models.iter().map(|model| model.compare(&split)).collect();
    ComparisonReport {
        protocol_version: PROTOCOL_VERSION,
        evidence_type: "simulacao",
        provenance: Provenance {
            fixture_id: dpe::FIXTURE_ID,
            fixture_version: dpe::FIXTURE_VERSION,
            source: "server/src/research/dpe.rs",
            method: "simulacao_gaussiana",
            seed: FIXTURE_SEED,
            known_noise_sd: dpe::NOISE_SD,
            explicitly_missing: split.explicitly_missing,
        },
        training: split.training_window,
        holdout: split.holdout_window,
        interval_level: INTERVAL_LEVEL,
        models,
    }
});

#[derive(Serialize)]
pub struct ComparisonReport {
    protocol_version: &'static str,
    evidence_type: &'static str,
    provenance: Provenance,
    training: Window,
    holdout: Window,
    interval_level: f64,
    models: Vec<ModelReport>,
}

#[derive(Serialize)]
struct Provenance {
    fixture_id: &'static str,
    fixture_version: &'static str,
    source: &'static str,
    method: &'static str,
    seed: u64,
    known_noise_sd: f64,
    explicitly_missing: usize,
}

trait Model {
    fn id(&self) -> &'static str;
    fn version(&self) -> &'static str;
    fn evaluate(&self, split: &Split) -> Result<Fit, Abstention>;

    fn compare(&self, split: &Split) -> ModelReport {
        let result = if split.training.len() < MIN_TRAINING {
            Err(Abstention::TreinoInsuficiente)
        } else if split.holdout.len() < MIN_HOLDOUT {
            Err(Abstention::AvaliacaoInsuficiente)
        } else {
            self.evaluate(split)
        };
        let outcome = match result {
            Ok(fit) => Outcome::Avaliado { fit: Box::new(fit) },
            Err(reason) => Outcome::Abstencao { reason },
        };
        ModelReport {
            id: self.id(),
            version: self.version(),
            outcome,
        }
    }
}

#[derive(Serialize)]
struct ModelReport {
    id: &'static str,
    version: &'static str,
    #[serde(flatten)]
    outcome: Outcome,
}

#[derive(Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
enum Outcome {
    Avaliado { fit: Box<Fit> },
    Abstencao { reason: Abstention },
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Abstention {
    TreinoInsuficiente,
    AvaliacaoInsuficiente,
    ContextoSemSuporte,
    DefasagemSemVariacao,
    DesenhoSemPostoUtil,
    FalhaNumerica,
}

#[derive(Debug, Serialize)]
struct Fit {
    coefficients: Vec<Coefficient>,
    lag_scaling: Option<LagScaling>,
    design_singular_ratio: f64,
    metrics: Metrics,
    last_forecast: Forecast,
    posterior_predictive_check: PredictiveCheck,
}

#[derive(Debug, Serialize)]
struct Coefficient {
    id: &'static str,
    mean: f64,
    lower: f64,
    upper: f64,
    prior_precision: f64,
}

#[derive(Clone, Copy, Debug, Serialize)]
struct LagScaling {
    mean: f64,
    sd: f64,
}

#[derive(Debug, Serialize)]
struct Metrics {
    rmse: f64,
    mean_log_predictive_density: f64,
    coverage: f64,
}

#[derive(Debug, Serialize)]
struct Forecast {
    tick: usize,
    observed: f64,
    mean: f64,
    lower: f64,
    upper: f64,
}

#[derive(Debug, Serialize)]
struct PredictiveCheck {
    draws: usize,
    seed: u64,
    discrepancy: &'static str,
    fraction_replicated_at_least_observed: f64,
}

#[cfg(test)]
mod tests;
