use nalgebra::{DMatrix, DVector};
use serde::Serialize;

use super::{
    Abstention, Fit, Forecast, MIN_CONTEXT_GROUP, Metrics, Model, ModelDiagnostics,
    dpe::{NOISE_SD, Row, Split, SyntheticRandom},
};

const Z90: f64 = 1.644_853_626_951_472_2;
const MIN_SINGULAR_RATIO: f64 = 0.05;
const PPC_DRAWS: usize = 256;
const PPC_SEED: u64 = 1987;

#[derive(Clone, Copy)]
pub enum Gaussian {
    Mean,
    Context,
    ContextLag,
}

impl Model for Gaussian {
    fn id(&self) -> &'static str {
        match self {
            Self::Mean => "media_gaussiana",
            Self::Context => "contexto_gaussiano",
            Self::ContextLag => "contexto_defasagem_gaussianos",
        }
    }

    fn version(&self) -> &'static str {
        "1.0.0"
    }

    fn evaluate(&self, split: &Split) -> Result<Fit, Abstention> {
        let training = &split.training;
        let design = Design::new(*self, training)?;
        let x = DMatrix::from_fn(training.len(), design.labels.len(), |r, c| {
            design.features(&training[r])[c]
        });
        let target = DVector::from_iterator(training.len(), training.iter().map(|row| row.target));
        let singular_values = x.clone().svd(false, false).singular_values;
        let ratio = singular_values.min() / singular_values.max();
        if !ratio.is_finite() {
            return Err(Abstention::FalhaNumerica);
        }
        if ratio < MIN_SINGULAR_RATIO {
            return Err(Abstention::DesenhoSemPostoUtil);
        }

        let noise_variance = NOISE_SD.powi(2);
        let prior = DVector::from_fn(
            design.labels.len(),
            |index, _| if index == 0 { 0.25 } else { 1.0 },
        );
        let precision = x.tr_mul(&x) / noise_variance + DMatrix::from_diagonal(&prior);
        let rhs = x.tr_mul(&target) / noise_variance;
        let chol = precision.cholesky().ok_or(Abstention::FalhaNumerica)?;
        let posterior = Posterior {
            mean: chol.solve(&rhs),
            covariance: chol.inverse(),
            noise_variance,
        };
        let coefficients = design
            .labels
            .iter()
            .enumerate()
            .map(|(index, id)| {
                let mean = posterior.mean[index];
                let radius = Z90 * posterior.covariance[(index, index)].sqrt();
                Coefficient {
                    id,
                    mean,
                    lower: mean - radius,
                    upper: mean + radius,
                    prior_precision: prior[index],
                }
            })
            .collect::<Vec<_>>();
        let metrics = posterior.holdout(&design, &split.holdout);
        let last = split
            .holdout
            .last()
            .ok_or(Abstention::AvaliacaoInsuficiente)?;
        let (mean, variance) = posterior.predict(&design, last);
        let radius = Z90 * variance.sqrt();
        let last_forecast = Forecast {
            tick: last.tick,
            observed: last.target,
            mean,
            lower: mean - radius,
            upper: mean + radius,
        };
        if coefficients
            .iter()
            .any(|c| !c.lower.is_finite() || !c.upper.is_finite())
            || !metrics.rmse.is_finite()
            || !metrics.mean_log_predictive_density.is_finite()
            || !last_forecast.lower.is_finite()
            || !last_forecast.upper.is_finite()
        {
            return Err(Abstention::FalhaNumerica);
        }
        Ok(Fit {
            metrics,
            last_forecast,
            diagnostics: ModelDiagnostics::GaussianLinear(Diagnostics {
                coefficients,
                lag_scaling: design.lag,
                design_singular_ratio: ratio,
                posterior_predictive_check: posterior.check(&x, &target)?,
            }),
        })
    }
}

#[derive(Debug, Serialize)]
pub(super) struct Diagnostics {
    pub(super) coefficients: Vec<Coefficient>,
    pub(super) lag_scaling: Option<LagScaling>,
    design_singular_ratio: f64,
    pub(super) posterior_predictive_check: PredictiveCheck,
}

#[derive(Debug, Serialize)]
pub(super) struct Coefficient {
    id: &'static str,
    pub(super) mean: f64,
    pub(super) lower: f64,
    pub(super) upper: f64,
    prior_precision: f64,
}

#[derive(Clone, Copy, Debug, Serialize)]
pub(super) struct LagScaling {
    pub(super) mean: f64,
    pub(super) sd: f64,
}

#[derive(Debug, Serialize)]
pub(super) struct PredictiveCheck {
    pub(super) draws: usize,
    seed: u64,
    discrepancy: &'static str,
    pub(super) fraction_replicated_at_least_observed: f64,
}

struct Design {
    labels: &'static [&'static str],
    lag: Option<LagScaling>,
}

impl Design {
    fn new(family: Gaussian, rows: &[Row]) -> Result<Self, Abstention> {
        if !matches!(family, Gaussian::Mean) {
            let ones = rows.iter().filter(|row| row.context == 1.0).count();
            if ones < MIN_CONTEXT_GROUP || rows.len() - ones < MIN_CONTEXT_GROUP {
                return Err(Abstention::ContextoSemSuporte);
            }
        }
        let (labels, lag) = match family {
            Gaussian::Mean => (&["intercepto"][..], None),
            Gaussian::Context => (&["intercepto", "contexto"][..], None),
            Gaussian::ContextLag => {
                let mean = rows.iter().map(|row| row.previous).sum::<f64>() / rows.len() as f64;
                let variance = rows
                    .iter()
                    .map(|row| (row.previous - mean).powi(2))
                    .sum::<f64>()
                    / rows.len() as f64;
                let sd = variance.sqrt();
                if !sd.is_finite() {
                    return Err(Abstention::FalhaNumerica);
                }
                if sd <= 1e-12 {
                    return Err(Abstention::DefasagemSemVariacao);
                }
                (
                    &["intercepto", "contexto", "defasagem_padronizada"][..],
                    Some(LagScaling { mean, sd }),
                )
            }
        };
        Ok(Self { labels, lag })
    }

    fn features(&self, row: &Row) -> [f64; 3] {
        [
            1.0,
            row.context,
            self.lag
                .map_or(0.0, |scale| (row.previous - scale.mean) / scale.sd),
        ]
    }
}

struct Posterior {
    mean: DVector<f64>,
    covariance: DMatrix<f64>,
    noise_variance: f64,
}

impl Posterior {
    fn predict(&self, design: &Design, row: &Row) -> (f64, f64) {
        let features = design.features(row);
        let x = DVector::from_column_slice(&features[..design.labels.len()]);
        (
            x.dot(&self.mean),
            self.noise_variance + x.dot(&(&self.covariance * &x)),
        )
    }

    fn holdout(&self, design: &Design, rows: &[Row]) -> Metrics {
        let mut squared_error = 0.0;
        let mut log_density = 0.0;
        let mut covered = 0;
        for row in rows {
            let (mean, variance) = self.predict(design, row);
            let residual = row.target - mean;
            squared_error += residual.powi(2);
            log_density -=
                0.5 * ((std::f64::consts::TAU * variance).ln() + residual.powi(2) / variance);
            covered += usize::from(residual.abs() <= Z90 * variance.sqrt());
        }
        let count = rows.len() as f64;
        Metrics {
            rmse: (squared_error / count).sqrt(),
            mean_log_predictive_density: log_density / count,
            coverage: covered as f64 / count,
        }
    }

    fn check(
        &self,
        x: &DMatrix<f64>,
        target: &DVector<f64>,
    ) -> Result<PredictiveCheck, Abstention> {
        let lower = self
            .covariance
            .clone()
            .cholesky()
            .ok_or(Abstention::FalhaNumerica)?
            .l();
        let mut random = SyntheticRandom(PPC_SEED);
        let mut count = 0;
        for _ in 0..PPC_DRAWS {
            let noise = DVector::from_fn(self.mean.len(), |_, _| random.normal());
            let beta = &self.mean + &lower * noise;
            let observed = (target - x * beta).norm_squared() / self.noise_variance;
            let replicated = (0..target.len())
                .map(|_| random.normal().powi(2))
                .sum::<f64>();
            if !observed.is_finite() {
                return Err(Abstention::FalhaNumerica);
            }
            count += usize::from(replicated >= observed);
        }
        Ok(PredictiveCheck {
            draws: PPC_DRAWS,
            seed: PPC_SEED,
            discrepancy: "soma_residuos_quadraticos_padronizados",
            fraction_replicated_at_least_observed: count as f64 / PPC_DRAWS as f64,
        })
    }
}
