use std::sync::LazyLock;

use nalgebra::{Matrix2 as M, Vector2 as V};
use serde::Serialize;

use super::dpe::SyntheticRandom;

const TRAIN: usize = 520;
const END: usize = 700;
const SEED: u64 = 319;
const TRUTH: Parameters = Parameters {
    persistence: 0.55,
    coupling: 0.18,
    process: 0.34,
    measurement: 0.33,
    correlation: 0.30,
    context: [0.58, -0.58],
};

#[derive(Clone, Copy)]
struct Parameters {
    persistence: f64,
    coupling: f64,
    process: f64,
    measurement: f64,
    correlation: f64,
    context: [f64; 2],
}

impl Parameters {
    fn dynamics(self) -> Dynamics {
        let (p, c, q, r, rho) = (
            self.persistence,
            self.coupling,
            self.process.powi(2),
            self.measurement.powi(2),
            self.correlation,
        );
        let plus = q * (1.0 + rho) / (1.0 - (p + c).powi(2));
        let minus = q * (1.0 - rho) / (1.0 - (p - c).powi(2));
        let initial = M::new(plus + minus, plus - minus, plus - minus, plus + minus) * 0.5;
        Dynamics {
            a: M::new(p, c, c, p),
            q: M::new(q, q * rho, q * rho, q),
            r: M::identity() * r,
            beta: V::from(self.context),
            initial,
        }
    }
}

#[derive(Clone, Copy)]
struct Tick {
    context: f64,
    value: Option<V<f64>>,
}

struct Dynamics {
    a: M<f64>,
    q: M<f64>,
    r: M<f64>,
    beta: V<f64>,
    initial: M<f64>,
}

struct Filter {
    model: Dynamics,
    mean: V<f64>,
    cov: M<f64>,
}

struct Prediction {
    mean: V<f64>,
    cov: M<f64>,
    log_density: Option<f64>,
}

impl Filter {
    fn new(parameters: Parameters) -> Self {
        let model = parameters.dynamics();
        Self {
            mean: V::zeros(),
            cov: model.initial,
            model,
        }
    }

    fn step(&mut self, tick: Tick) -> Option<Prediction> {
        let a = self.model.a;
        let prediction = a * self.mean;
        let cov = a * self.cov * a.transpose() + self.model.q;
        let mean = prediction + self.model.beta * tick.context;
        let predictive_cov = cov + self.model.r;
        self.mean = prediction;
        self.cov = cov;
        let mut log_density = None;
        if let Some(target) = tick.value {
            let inverse = predictive_cov.try_inverse()?;
            let residual = target - mean;
            let gain = cov * inverse;
            let adjustment = M::identity() - gain;
            self.mean += gain * residual;
            self.cov =
                adjustment * cov * adjustment.transpose() + gain * self.model.r * gain.transpose();
            log_density = Some(
                -0.5 * (2.0 * std::f64::consts::TAU.ln()
                    + predictive_cov.determinant().ln()
                    + residual.dot(&(inverse * residual))),
            );
        }
        Some(Prediction {
            mean,
            cov: predictive_cov,
            log_density,
        })
    }
}

fn simulate(seed: u64, parameters: Parameters, patterned_gaps: bool) -> Vec<Tick> {
    let mut random = SyntheticRandom(seed);
    let mut noise = || V::new(random.normal(), random.normal());
    let model = parameters.dynamics();
    let process = model.q.cholesky().expect("covariância sintética").l();
    let mut state = model.initial.cholesky().expect("covariância inicial").l() * noise();
    (0..END)
        .map(|i| {
            state = model.a * state + process * noise();
            let context = f64::from(noise()[0] > 0.0);
            let value = state + model.beta * context + parameters.measurement * noise();
            Tick {
                context,
                value: (!(patterned_gaps && i % 19 < 2)).then_some(value),
            }
        })
        .collect()
}

#[derive(Clone, Copy)]
struct Configuration {
    name: &'static str,
    coupling_sd: f64,
    coarse: bool,
    correlated_noise: bool,
    independent: bool,
}

const BASE: Configuration = Configuration {
    name: "grade_base",
    coupling_sd: 0.18,
    coarse: false,
    correlated_noise: true,
    independent: false,
};
const INDEPENDENT: Configuration = Configuration {
    name: "estados_independentes",
    independent: true,
    correlated_noise: false,
    ..BASE
};
const SENSITIVITY: [Configuration; 3] = [
    Configuration {
        name: "grade_reduzida",
        coarse: true,
        ..BASE
    },
    Configuration {
        name: "prior_mais_concentrado",
        coupling_sd: 0.08,
        ..BASE
    },
    Configuration {
        name: "ruido_processo_independente",
        correlated_noise: false,
        ..BASE
    },
];

struct Point {
    parameters: Parameters,
    filter: Filter,
    weight: f64,
}

fn posterior(training: &[Tick], config: Configuration) -> Option<Vec<Point>> {
    let mut points = Vec::new();
    for &p in if config.coarse {
        &[0.40_f64, 0.80][..]
    } else {
        &[0.40_f64, 0.55, 0.70, 0.80]
    } {
        for &c in if config.independent {
            &[0.0_f64][..]
        } else {
            &[-0.18_f64, 0.0, 0.18]
        } {
            if (p + c).abs().max((p - c).abs()) >= 0.95 {
                continue;
            }
            for q in [0.25_f64, 0.39] {
                for r in [0.29_f64, 0.42] {
                    for &rho in if config.correlated_noise {
                        &[0.0_f64, 0.30][..]
                    } else {
                        &[0.0_f64]
                    } {
                        let beta = if config.coarse {
                            &[0.30_f64, 0.85][..]
                        } else {
                            &[0.30_f64, 0.60, 0.85]
                        };
                        for &b1 in beta {
                            for &b2 in beta {
                                let parameters = Parameters {
                                    persistence: p,
                                    coupling: c,
                                    process: q,
                                    measurement: r,
                                    correlation: rho,
                                    context: [b1, -b2],
                                };
                                let mut filter = Filter::new(parameters);
                                let mut weight = -0.5
                                    * ((c / config.coupling_sd).powi(2) + (rho / 0.30).powi(2));
                                for &tick in training {
                                    weight += filter.step(tick)?.log_density.unwrap_or_default();
                                }
                                points.push(Point {
                                    parameters,
                                    filter,
                                    weight,
                                });
                            }
                        }
                    }
                }
            }
        }
    }
    let max = points
        .iter()
        .map(|point| point.weight)
        .fold(f64::NEG_INFINITY, f64::max);
    if !max.is_finite() {
        return None;
    }
    let mut total = 0.0;
    for point in &mut points {
        point.weight = (point.weight - max).exp();
        total += point.weight;
    }
    points.retain(|point| point.weight > 0.0);
    for point in &mut points {
        point.weight /= total;
    }
    Some(points)
}

fn mean(points: &[Point], extract: impl Fn(Parameters) -> f64) -> f64 {
    points
        .iter()
        .map(|point| point.weight * extract(point.parameters))
        .sum()
}

fn mixture_cdf(components: &[(f64, f64, f64)], value: f64) -> f64 {
    components
        .iter()
        .map(|&(weight, mean, sd)| {
            0.5 * weight * libm::erfc((mean - value) / (sd * std::f64::consts::SQRT_2))
        })
        .sum()
}

fn quantile(components: &[(f64, f64, f64)], p: f64) -> f64 {
    let mut lower = components
        .iter()
        .map(|&(_, mean, sd)| mean - 10.0 * sd)
        .fold(f64::INFINITY, f64::min);
    let mut upper = components
        .iter()
        .map(|&(_, mean, sd)| mean + 10.0 * sd)
        .fold(f64::NEG_INFINITY, f64::max);
    for _ in 0..48 {
        let middle = (lower + upper) * 0.5;
        if mixture_cdf(components, middle) < p {
            lower = middle
        } else {
            upper = middle
        }
    }
    (lower + upper) * 0.5
}

#[derive(Serialize)]
struct Metrics {
    rmse: f64,
    joint_log_density: f64,
    marginal_coverage: f64,
}

#[derive(Serialize)]
struct Fit {
    configuration: &'static str,
    positive_coupling: f64,
    negative_coupling: f64,
    transition: [[f64; 2]; 2],
    process_covariance: [[f64; 2]; 2],
    measurement_covariance: [[f64; 2]; 2],
    context: [f64; 2],
    metrics: Metrics,
    last_interval: [[f64; 2]; 2],
}

fn fit(training: &[Tick], holdout: &[Tick], config: Configuration) -> Option<Fit> {
    let mut points = posterior(training, config)?;
    let (p, c) = (
        mean(&points, |p| p.persistence),
        mean(&points, |p| p.coupling),
    );
    let q = mean(&points, |p| p.process.powi(2));
    let cross_q = mean(&points, |p| p.process.powi(2) * p.correlation);
    let r = mean(&points, |p| p.measurement.powi(2));
    let context = [
        mean(&points, |p| p.context[0]),
        mean(&points, |p| p.context[1]),
    ];
    let positive_coupling = mean(&points, |p| f64::from(p.coupling > 0.0));
    let negative_coupling = mean(&points, |p| f64::from(p.coupling < 0.0));
    let mut components = [
        Vec::with_capacity(points.len()),
        Vec::with_capacity(points.len()),
    ];
    let mut joint_terms = Vec::with_capacity(points.len());
    let (mut count, mut covered, mut error, mut log) = (0, 0, 0.0, 0.0);
    let mut last_interval = [[0.0; 2]; 2];
    let last = holdout.iter().rposition(|tick| tick.value.is_some())?;
    for (index, &tick) in holdout.iter().enumerate() {
        for items in &mut components {
            items.clear();
        }
        joint_terms.clear();
        for point in &mut points {
            let result = point.filter.step(tick)?;
            if let Some(density) = result.log_density {
                joint_terms.push(point.weight.ln() + density);
                for (axis, items) in components.iter_mut().enumerate() {
                    items.push((
                        point.weight,
                        result.mean[axis],
                        result.cov[(axis, axis)].sqrt(),
                    ));
                }
            }
        }
        if let Some(target) = tick.value {
            count += 1;
            let max = joint_terms
                .iter()
                .copied()
                .fold(f64::NEG_INFINITY, f64::max);
            log += max
                + joint_terms
                    .iter()
                    .map(|term| (term - max).exp())
                    .sum::<f64>()
                    .ln();
            for (axis, items) in components.iter().enumerate() {
                let prediction = items
                    .iter()
                    .map(|(weight, mean, _)| weight * mean)
                    .sum::<f64>();
                error += (target[axis] - prediction).powi(2);
                covered += usize::from((0.05..=0.95).contains(&mixture_cdf(items, target[axis])));
                if index == last {
                    last_interval[axis] = [quantile(items, 0.05), quantile(items, 0.95)];
                }
            }
        }
    }
    let metrics = Metrics {
        rmse: (error / (2 * count) as f64).sqrt(),
        joint_log_density: log / count as f64,
        marginal_coverage: covered as f64 / (2 * count) as f64,
    };
    if !metrics.joint_log_density.is_finite() || !metrics.rmse.is_finite() {
        return None;
    }
    Some(Fit {
        configuration: config.name,
        positive_coupling,
        negative_coupling,
        transition: [[p, c], [c, p]],
        process_covariance: [[q, cross_q], [cross_q, q]],
        measurement_covariance: [[r, 0.0], [0.0, r]],
        context,
        metrics,
        last_interval,
    })
}

#[derive(Serialize)]
pub struct Report {
    version: &'static str,
    evidence: &'static str,
    source: &'static str,
    seed: u64,
    training_end: usize,
    holdout_end: usize,
    decision: &'static str,
    reason: Option<&'static str>,
    fits: Vec<Fit>,
}

fn compare(series: &[Tick], seed: u64) -> Report {
    let mut report = Report {
        version: "1.0.0",
        evidence: "simulacao",
        source: "server/src/research/multivariate.rs",
        seed,
        training_end: TRAIN,
        holdout_end: END,
        decision: "abstencao",
        reason: Some("suporte_temporal_ou_contextual_insuficiente"),
        fits: Vec::new(),
    };
    let (training, holdout) = series.split_at(TRAIN);
    let group = |value| {
        training
            .iter()
            .filter(|tick| tick.context == value && tick.value.is_some())
            .count()
    };
    if group(0.0) < 30
        || group(1.0) < 30
        || group(0.0) + group(1.0) < 100
        || holdout.iter().filter(|tick| tick.value.is_some()).count() < 30
    {
        return report;
    }
    let fits = [
        INDEPENDENT,
        BASE,
        SENSITIVITY[0],
        SENSITIVITY[1],
        SENSITIVITY[2],
    ]
    .into_iter()
    .map(|config| fit(training, holdout, config))
    .collect::<Option<Vec<_>>>();
    let Some(fits) = fits else {
        report.reason = Some("falha_numerica");
        return report;
    };
    let candidates = &fits[1..];
    let same_sign = candidates.iter().all(|case| case.positive_coupling > 0.8)
        || candidates.iter().all(|case| case.negative_coupling > 0.8);
    let gain = candidates
        .iter()
        .all(|case| case.metrics.joint_log_density > fits[0].metrics.joint_log_density);
    report.fits = fits;
    if same_sign && gain {
        report.decision = "apoio_no_ensaio";
        report.reason = None;
    } else {
        report.reason = Some("ganho_ou_sinal_instavel");
    }
    report
}

pub static DEMO: LazyLock<Report> = LazyLock::new(|| compare(&simulate(SEED, TRUTH, true), SEED));

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mixture_interval_uses_complete_distribution() {
        let values = [(0.6, -2.0, 0.3), (0.4, 3.0, 0.25)];
        for probability in [0.05, 0.95] {
            let endpoint = quantile(&values, probability);
            assert!((mixture_cdf(&values, endpoint) - probability).abs() < 1e-10);
        }
    }

    #[test]
    fn coupled_cases_recover_orientation_context_and_covariance() {
        for (seed, gaps) in [(319, true), (780, false), (11, true)] {
            let data = simulate(seed, TRUTH, gaps);
            let full = fit(&data[..TRAIN], &data[TRAIN..], BASE).unwrap();
            let simple = fit(&data[..TRAIN], &data[TRAIN..], INDEPENDENT).unwrap();
            assert!(
                full.transition[0][1] > 0.07,
                "{seed}: {:?}",
                full.transition
            );
            assert!((full.context[0] - TRUTH.context[0]).abs() < 0.23);
            assert!((full.context[1] - TRUTH.context[1]).abs() < 0.23);
            assert!((full.process_covariance[0][0] - TRUTH.process.powi(2)).abs() < 0.08);
            assert!((full.measurement_covariance[0][0] - TRUTH.measurement.powi(2)).abs() < 0.08);
            assert!((0.82..0.97).contains(&full.metrics.marginal_coverage));
            assert!(full.metrics.joint_log_density > simple.metrics.joint_log_density);
        }
    }

    #[test]
    fn independent_and_unsupported_scenarios_abstain() {
        let independent = Parameters {
            coupling: 0.0,
            correlation: 0.0,
            ..TRUTH
        };
        for seed in [42, 831] {
            let data = simulate(seed, independent, true);
            let result = compare(&data, seed);
            assert_eq!(result.decision, "abstencao");
        }
        let mut unsupported = simulate(223, TRUTH, false);
        for tick in &mut unsupported[..TRAIN] {
            tick.context = 0.0;
        }
        let result = compare(&unsupported, 223);
        assert_eq!(
            result.reason,
            Some("suporte_temporal_ou_contextual_insuficiente")
        );
        assert!(result.fits.is_empty());
    }
}
