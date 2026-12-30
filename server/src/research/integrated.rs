//! Anchored trait and state filter with two synthetic methods and irregular intervals.
use std::{f64::consts::TAU, sync::LazyLock};

use nalgebra::{Matrix2, Vector2};
use serde::Serialize;

use super::dpe::SyntheticRandom;

mod identification;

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
    simulate_with_loading(seed, rate, varied_context, trait_value, LOADING)
}

fn simulate_with_loading(
    seed: u64,
    rate: [f64; 2],
    varied_context: bool,
    trait_value: f64,
    loading: [f64; 2],
) -> Vec<Row> {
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
                    + loading[method] * state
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
    offsets: [f64; 2],
}
const ANCHORED: Design = Design {
    rates: RATE,
    loading: LOADING,
    transient_variance: STATE_VAR,
    offsets: OFFSET,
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
            let error = value - self.design.offsets[method] - loading.dot(&self.mean);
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
    estimate_rates_for(
        training,
        Design {
            loading,
            ..ANCHORED
        },
    )
    .1
}

fn estimate_rates_for(training: &[Row], base: Design) -> (f64, Design) {
    let mut best = (f64::NEG_INFINITY, ANCHORED);
    for first in RATE_GRID {
        for second in RATE_GRID {
            let design = Design {
                rates: [first, second],
                ..base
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
    best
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
struct HierarchicalRateFit {
    prior_dispersion: f64,
    rate_difference_interval90: [f64; 2],
    probability_ordered: f64,
    predictive_log_score: f64,
}

fn log_sum_exp(values: impl Iterator<Item = f64> + Clone) -> f64 {
    let max = values.clone().fold(f64::NEG_INFINITY, f64::max);
    max + values.map(|item| (item - max).exp()).sum::<f64>().ln()
}

// The two context-specific rates share a population of possible log-rate centres.
fn hierarchical_rates(training: &[Row], holdout: &[Row], dispersion: f64) -> HierarchicalRateFit {
    let log_kernel = |rate: f64, centre: f64| -0.5 * ((rate.ln() - centre) / dispersion).powi(2);
    let centre_priors = [0.22_f64, 0.43, 0.8].map(|rate| {
        let centre = rate.ln();
        (
            centre,
            log_sum_exp(RATE_GRID.map(|rate| log_kernel(rate, centre)).into_iter()),
        )
    });
    let mut components = Vec::new();
    for first in RATE_GRID {
        for second in RATE_GRID {
            let rates = [first, second];
            let design = Design { rates, ..ANCHORED };
            let mut filter = Filter::new(design);
            let prior = log_sum_exp(centre_priors.into_iter().map(|(centre, normalizer)| {
                log_kernel(first, centre) + log_kernel(second, centre) - 2.0 * normalizer
            }));
            let likelihood: f64 = training.iter().map(|row| filter.observe(row).0).sum();
            components.push((second - first, prior + likelihood, filter));
        }
    }
    let base = log_sum_exp(components.iter().map(|component| component.1));
    for component in &mut components {
        component.1 -= base;
    }
    components.sort_by(|a, b| a.0.total_cmp(&b.0));
    let mass = components.iter().map(|item| (item.0, item.1.exp()));
    let probability_ordered = mass
        .clone()
        .filter(|(diff, _)| *diff > 0.0)
        .map(|(_, weight)| weight)
        .sum();
    let quantile = |q: f64| {
        let mut total = 0.0;
        mass.clone()
            .find_map(|(diff, weight)| {
                total += weight;
                (total >= q).then_some(diff)
            })
            .expect("grade posterior normalizada")
    };
    let rate_difference_interval90 = [quantile(0.05), quantile(0.95)];
    let mut score = 0.0;
    let mut observations = 0;
    for row in holdout {
        for component in &mut components {
            component.1 += component.2.observe(row).0;
        }
        let normalizer = log_sum_exp(components.iter().map(|component| component.1));
        score += normalizer;
        for component in &mut components {
            component.1 -= normalizer;
        }
        observations += row.observations.iter().flatten().count();
    }
    HierarchicalRateFit {
        prior_dispersion: dispersion,
        rate_difference_interval90,
        probability_ordered,
        predictive_log_score: score / observations as f64,
    }
}

#[derive(Serialize)]
struct ForecastDiagnostic {
    oracle_gain: f64,
    estimated_gain: f64,
    alternate_method_gain: f64,
    reason: &'static str,
}

#[derive(Serialize)]
struct Trial {
    scenario: &'static str,
    seed: u64,
    true_trait: f64,
    support: [[usize; 2]; 2],
    fits: Vec<Fit>,
    decision: &'static str,
    diagnosis: Option<ForecastDiagnostic>,
    hierarchical: Vec<HierarchicalRateFit>,
    interval_comparison: Option<IntervalComparison>,
}

#[derive(Serialize)]
struct IntervalComparison {
    mean_training_interval: f64,
    constant_interval_rates: [f64; 2],
    constant_interval_log_score: f64,
    time_aware_gain: f64,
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
        diagnosis: None,
        hierarchical: Vec::new(),
        interval_comparison: None,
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
    let [oracle, estimated, alternate] =
        [2, 3, 4].map(|i| trial.fits[i].predictive_log_score - reference);
    let reason = if trial.decision == "apoio_condicional" {
        "ganho_em_ambas_as_configuracoes"
    } else if oracle <= 0.002 {
        "referencia_competitiva_mesmo_com_taxas_do_simulador"
    } else if estimated <= 0.002 {
        "ganho_reduzido_com_taxas_estimadas"
    } else {
        "ganho_sensivel_a_carga_do_metodo"
    };
    trial.diagnosis = Some(ForecastDiagnostic {
        oracle_gain: oracle,
        estimated_gain: estimated,
        alternate_method_gain: alternate,
        reason,
    });
    trial.hierarchical = [0.35, 0.75]
        .map(|dispersion| hierarchical_rates(training, holdout, dispersion))
        .into();
    let mean_interval = training.iter().map(|row| row.elapsed).sum::<f64>() / training.len() as f64;
    let to_uniform = |rows: &[Row]| {
        rows.iter()
            .map(|row| Row {
                elapsed: mean_interval,
                ..*row
            })
            .collect::<Vec<_>>()
    };
    let uniform_train = to_uniform(training);
    let uniform_holdout = to_uniform(holdout);
    let design = estimate_rates(&uniform_train, ANCHORED.loading);
    let reference = fit(
        "intervalos_uniformes",
        design,
        &uniform_train,
        &uniform_holdout,
    );
    let gain = trial.fits[3].predictive_log_score - reference.predictive_log_score;
    trial.interval_comparison = Some(IntervalComparison {
        mean_training_interval: mean_interval,
        constant_interval_rates: design.rates,
        constant_interval_log_score: reference.predictive_log_score,
        time_aware_gain: gain,
        decision: if gain > 0.002 {
            "apoio_condicional"
        } else {
            "abstencao_ganho_insuficiente"
        },
    });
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
        version: "1.2.0",
        train_end: TRAIN,
        holdout_end: TOTAL,
        evidence_type: "simulacao",
        trials,
    }
});

#[derive(Serialize)]
struct LoadFit {
    prior_sd: f64,
    load: f64,
    rates: [f64; 2],
    holdout_gain: f64,
}

#[derive(Serialize)]
struct LoadTrial {
    scenario: &'static str,
    seed: u64,
    simulated_load: f64,
    paired_support: [usize; 2],
    fits: Vec<LoadFit>,
    decision: &'static str,
}

fn evaluate_loading(
    scenario: &'static str,
    seed: u64,
    simulated_load: f64,
    rows: &[Row],
) -> LoadTrial {
    let (training, holdout) = rows.split_at(TRAIN);
    let mut paired_support = [0; 2];
    for row in training {
        if row.observations.iter().all(Option::is_some) {
            paired_support[row.context] += 1;
        }
    }
    let mut trial = LoadTrial {
        scenario,
        seed,
        simulated_load,
        paired_support,
        fits: vec![],
        decision: "abstencao_sem_metodos_pareados",
    };
    if paired_support.iter().any(|&n| n < 25) {
        return trial;
    }
    let anchored = estimate_rates(training, LOADING);
    let reference = fit("ancorado", anchored, training, holdout).predictive_log_score;
    for sd in [0.15_f64, 0.4] {
        let (_, best) = [-1.0_f64, -0.85, -0.7, -0.55, -0.4]
            .map(|load| {
                let design = estimate_rates(training, [1.0, load]);
                let mut filter = Filter::new(design);
                let ll = training
                    .iter()
                    .map(|row| filter.observe(row).0)
                    .sum::<f64>();
                let rate_penalty = 0.5
                    * design
                        .rates
                        .map(|rate| (rate / 0.43).ln().powi(2))
                        .iter()
                        .sum::<f64>();
                let loading_penalty = 0.5 * ((load - LOADING[1]) / sd).powi(2);
                (ll - rate_penalty - loading_penalty, design)
            })
            .into_iter()
            .max_by(|a, b| a.0.total_cmp(&b.0))
            .expect("grade não vazia");
        trial.fits.push(LoadFit {
            prior_sd: sd,
            load: best.loading[1],
            rates: best.rates,
            holdout_gain: fit("carga_variavel", best, training, holdout).predictive_log_score
                - reference,
        });
    }
    trial.decision = if trial.fits.iter().all(|fit| fit.holdout_gain > 0.002) {
        "ganho_condicional"
    } else {
        "abstencao_ganho_instavel"
    };
    trial
}

#[derive(Serialize)]
pub struct LoadingReport {
    version: &'static str,
    evidence: &'static str,
    trials: Vec<LoadTrial>,
    method_offset_trials: Vec<OffsetTrial>,
    context_overlap: Vec<ContextOverlap>,
    paired_calibration: Vec<PairedCalibration>,
    location_identification: Vec<LocationIdentification>,
    identification_trials: Vec<identification::Trial>,
    support_sensitivity: Vec<identification::SupportSensitivity>,
    calibration_transfer: Vec<identification::AnchorTransfer>,
}

#[derive(Serialize)]
struct OffsetTrial {
    seed: u64,
    simulated_offset: f64,
    paired_support: usize,
    estimated_offset: Option<f64>,
    rates: Option<[f64; 2]>,
    holdout_gain: Option<f64>,
    decision: &'static str,
    paired_mean_difference: Option<f64>,
    paired_state_mean: Option<f64>,
    sensitivity: Vec<OffsetSensitivity>,
}

#[derive(Serialize)]
struct OffsetSensitivity {
    prior_sd: f64,
    loading: f64,
    estimated_offset: f64,
    holdout_gain: f64,
}

fn compare_offset(seed: u64, simulated_offset: f64, rows: &[Row]) -> OffsetTrial {
    let (training, holdout) = rows.split_at(TRAIN);
    let paired_support = training
        .iter()
        .filter(|row| row.observations.iter().all(Option::is_some))
        .count();
    let mut trial = OffsetTrial {
        seed,
        simulated_offset,
        paired_support,
        estimated_offset: None,
        rates: None,
        holdout_gain: None,
        decision: "abstencao_sem_metodos_pareados",
        paired_mean_difference: None,
        paired_state_mean: None,
        sensitivity: Vec::new(),
    };
    let paired_per_context = |context| {
        training
            .iter()
            .filter(|row| row.context == context && row.observations.iter().all(Option::is_some))
            .count()
    };
    if (0..2).any(|context| paired_per_context(context) < 25) {
        return trial;
    }
    let mut differences = 0.0;
    let mut mean_state = 0.0;
    for row in training {
        if let [Some(first), Some(second)] = row.observations {
            differences += second - first;
            mean_state += row.state;
        }
    }
    trial.paired_mean_difference = Some(differences / paired_support as f64);
    trial.paired_state_mean = Some(mean_state / paired_support as f64);
    let compare = |prior_sd: f64, loading| {
        let (_, fitted) = (0..=8)
            .map(|i| {
                let offset = -0.1 + 0.15 * f64::from(i);
                let (score, design) = estimate_rates_for(
                    training,
                    Design {
                        offsets: [0.0, offset],
                        loading,
                        ..ANCHORED
                    },
                );
                (
                    score - 0.5 * ((offset - OFFSET[1]) / prior_sd).powi(2),
                    design,
                )
            })
            .max_by(|a, b| a.0.total_cmp(&b.0))
            .expect("grade de viés de método");
        let reference = estimate_rates(training, loading);
        let gain = fit("intercepto_estimado", fitted, training, holdout).predictive_log_score
            - fit("intercepto_ancorado", reference, training, holdout).predictive_log_score;
        (fitted, gain)
    };
    let (fitted, gain) = compare(0.5, LOADING);
    trial.sensitivity = [
        (0.15, LOADING),
        (1.0, LOADING),
        (0.5, [1.0, -0.35]),
        (0.5, [1.0, -0.95]),
    ]
    .map(|(prior_sd, loading)| {
        let (fitted, holdout_gain) = compare(prior_sd, loading);
        OffsetSensitivity {
            prior_sd,
            loading: loading[1],
            estimated_offset: fitted.offsets[1],
            holdout_gain,
        }
    })
    .into();
    trial.estimated_offset = Some(fitted.offsets[1]);
    trial.rates = Some(fitted.rates);
    trial.holdout_gain = Some(gain);
    trial.decision = if gain > 0.002 {
        "ganho_condicional"
    } else {
        "abstencao_ganho_instavel"
    };
    trial
}

#[derive(Serialize)]
struct ContextOverlap {
    seed: u64,
    second_method_shift_in_context_one: f64,
    pairing: [usize; 2],
    difference_by_context: [Option<f64>; 2],
    pooled_decision: &'static str,
    pooled_holdout_gain: Option<f64>,
}

fn context_overlap(seed: u64, shift: f64, missing: bool) -> ContextOverlap {
    let mut rows = simulate(seed, RATE, true, 0.4);
    for row in &mut rows {
        if row.context == 1 {
            row.observations[1] = if missing {
                None
            } else {
                row.observations[1].map(|reading| reading + shift)
            };
        }
    }
    let mut pairing = [0; 2];
    let mut sums = [0.0; 2];
    for row in &rows[..TRAIN] {
        if let [Some(first), Some(second)] = row.observations {
            pairing[row.context] += 1;
            sums[row.context] += second - first;
        }
    }
    let pooled = compare_offset(seed, OFFSET[1], &rows);
    ContextOverlap {
        seed,
        second_method_shift_in_context_one: shift,
        pairing,
        difference_by_context: std::array::from_fn(|i| {
            (pairing[i] > 0).then(|| sums[i] / pairing[i] as f64)
        }),
        pooled_decision: pooled.decision,
        pooled_holdout_gain: pooled.holdout_gain,
    }
}

#[derive(Default)]
struct PairedMoments {
    count: usize,
    mean: [f64; 2],
    m2: f64,
    cross: f64,
}

impl PairedMoments {
    fn add(&mut self, pair: [f64; 2]) {
        self.count += 1;
        let dx = pair[0] - self.mean[0];
        let dy = pair[1] - self.mean[1];
        self.mean[0] += dx / self.count as f64;
        self.mean[1] += dy / self.count as f64;
        self.m2 += dx * (pair[0] - self.mean[0]);
        self.cross += dx * (pair[1] - self.mean[1]);
    }
}

fn paired_moments(rows: &[Row]) -> [PairedMoments; 2] {
    let mut contexts = [PairedMoments::default(), PairedMoments::default()];
    for row in rows {
        if let [Some(x), Some(y)] = row.observations {
            contexts[row.context].add([x, y]);
        }
    }
    contexts
}

#[derive(Serialize)]
struct PairedCalibration {
    seed: u64,
    simulated_loading: f64,
    simulated_context_shift: f64,
    training_pairs: [usize; 2],
    holdout_pairs: [usize; 2],
    sensitivities: Vec<PairedSensitivity>,
    abstention: Option<&'static str>,
}

#[derive(Serialize)]
struct PairedSensitivity {
    assumed_anchor_noise_ratio: f64,
    loading: f64,
    training_context_contrast: f64,
    holdout_context_contrast: f64,
    holdout_absolute_error: f64,
}

fn paired_calibration(seed: u64, load: f64, shift: f64, missing: bool) -> PairedCalibration {
    let mut rows = simulate_with_loading(seed, RATE, true, 0.4, [1.0, load]);
    for row in &mut rows {
        if row.context == 1 {
            row.observations[1] = if missing {
                None
            } else {
                row.observations[1].map(|y| y + shift)
            };
        }
    }
    let train = paired_moments(&rows[..TRAIN]);
    let holdout = paired_moments(&rows[TRAIN..]);
    let counts = |groups: &[PairedMoments; 2]| std::array::from_fn(|i| groups[i].count);
    let mut trial = PairedCalibration {
        seed,
        simulated_loading: load,
        simulated_context_shift: shift,
        training_pairs: counts(&train),
        holdout_pairs: counts(&holdout),
        sensitivities: Vec::new(),
        abstention: None,
    };
    if train.iter().any(|group| group.count < 15) || holdout.iter().any(|group| group.count < 8) {
        trial.abstention = Some("pareamento_insuficiente_em_algum_contexto");
        return trial;
    }
    let m2 = train.iter().map(|group| group.m2).sum::<f64>();
    let cov = train.iter().map(|group| group.cross).sum::<f64>();
    let df = train.iter().map(|group| group.count - 1).sum::<usize>() as f64;
    // Center within context to separate shifts from the within-context loading.
    // Vary the externally anchored error variance instead of inferring it here.
    for ratio in [0.0, 0.75, 1.0, 1.25] {
        let reliable_variation = m2 - df * NOISE[0].powi(2) * ratio;
        if reliable_variation <= 0.01 * df {
            trial.abstention = Some("variacao_da_ancora_insuficiente");
            continue;
        }
        let loading = cov / reliable_variation;
        let contrast = |groups: &[PairedMoments; 2]| {
            let adjusted = |i: usize| groups[i].mean[1] - loading * groups[i].mean[0];
            adjusted(1) - adjusted(0)
        };
        let training_context_contrast = contrast(&train);
        let holdout_context_contrast = contrast(&holdout);
        trial.sensitivities.push(PairedSensitivity {
            assumed_anchor_noise_ratio: ratio,
            loading,
            training_context_contrast,
            holdout_context_contrast,
            holdout_absolute_error: (holdout_context_contrast - training_context_contrast).abs(),
        });
    }
    trial
}

#[derive(Serialize)]
struct LocationIdentification {
    seed: u64,
    shift: f64,
    max_train_log_score_difference: f64,
    max_holdout_log_score_difference: f64,
    paired_holdout_by_context_and_gap: [[usize; 3]; 2],
    decision: &'static str,
}

fn location_identification(seed: u64, shift: f64) -> LocationIdentification {
    let rows = simulate(seed, RATE, true, 0.4);
    let mut baseline = Filter::new(ANCHORED);
    let mut shifted = Filter::new(Design {
        offsets: OFFSET.map(|intercept| intercept - shift),
        ..ANCHORED
    });
    shifted.mean[0] = shift;
    let mut result = LocationIdentification {
        seed,
        shift,
        max_train_log_score_difference: 0.0,
        max_holdout_log_score_difference: 0.0,
        paired_holdout_by_context_and_gap: [[0; 3]; 2],
        decision: "abstencao_sem_ancora_de_localizacao",
    };
    for (index, row) in rows.iter().enumerate() {
        let delta = (baseline.observe(row).0 - shifted.observe(row).0).abs();
        if index < TRAIN {
            result.max_train_log_score_difference =
                result.max_train_log_score_difference.max(delta);
        } else {
            result.max_holdout_log_score_difference =
                result.max_holdout_log_score_difference.max(delta);
            if row.observations.iter().all(Option::is_some) {
                result.paired_holdout_by_context_and_gap[row.context][row.elapsed as usize - 1] +=
                    1;
            }
        }
    }
    result
}

pub static LOADING_REPORT: LazyLock<LoadingReport> = LazyLock::new(|| {
    let trials = [-0.65, -0.90]
        .into_iter()
        .flat_map(|load| {
            [31, 84, 210].map(|seed| {
                let mut rows = simulate_with_loading(seed, RATE, true, 0.4, [1.0, load]);
                let scenario = if seed == 210 {
                    rows.iter_mut().for_each(|row| row.observations[1] = None);
                    "metodo_ausente"
                } else if load == LOADING[1] {
                    "ancora_correta"
                } else {
                    "carga_fora_da_ancora"
                };
                evaluate_loading(scenario, seed, load, &rows)
            })
        })
        .collect();
    LoadingReport {
        version: "1.8.0",
        calibration_transfer: identification::calibration_transfer(),
        support_sensitivity: identification::support_sensitivity(),
        identification_trials: identification::trials(),
        location_identification: [31, 56, 84]
            .into_iter()
            .map(|seed| location_identification(seed, 0.8))
            .collect(),
        paired_calibration: [31, 56, 84]
            .into_iter()
            .flat_map(|seed| {
                [(-0.65, 0.0, false), (-0.9, 0.65, false), (-0.9, 0.65, true)]
                    .map(|(load, shift, missing)| paired_calibration(seed, load, shift, missing))
            })
            .collect(),
        evidence: "simulacao",
        trials,
        context_overlap: [31, 84]
            .into_iter()
            .flat_map(|seed| {
                [(0.0, false), (0.65, false), (0.65, true)]
                    .map(|(shift, missing)| context_overlap(seed, shift, missing))
            })
            .collect(),
        method_offset_trials: [0.3, 0.8]
            .into_iter()
            .flat_map(|offset| {
                [31, 84, 210].map(|seed| {
                    let mut rows = simulate(seed, RATE, true, 0.4);
                    for row in &mut rows {
                        row.observations[1] = if seed == 210 {
                            None
                        } else {
                            row.observations[1].map(|value| value + offset - OFFSET[1])
                        };
                    }
                    compare_offset(seed, offset, &rows)
                })
            })
            .collect(),
    }
});

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn common_trait_location_and_method_intercepts_are_invariant_without_an_anchor() {
        for seed in [31, 56, 84] {
            let result = location_identification(seed, 2.0);
            assert!(result.max_train_log_score_difference < 1e-12);
            assert!(result.max_holdout_log_score_difference < 1e-12);
            assert!(
                result
                    .paired_holdout_by_context_and_gap
                    .iter()
                    .flatten()
                    .all(|&count| count > 0)
            );
        }
    }

    #[test]
    fn paired_calibration_separates_context_shift_and_requires_each_context() {
        for seed in [31, 56, 84] {
            let before = paired_calibration(seed, -0.9, 0.0, false);
            let shifted = paired_calibration(seed, -0.9, 0.65, false);
            assert_eq!(before.training_pairs, shifted.training_pairs);
            assert!(shifted.abstention.is_none());
            for (a, b) in before.sensitivities.iter().zip(shifted.sensitivities) {
                assert!((a.loading - b.loading).abs() < 1e-10);
                assert!(
                    (b.training_context_contrast - a.training_context_contrast - 0.65).abs()
                        < 1e-10
                );
                assert!(
                    (b.holdout_context_contrast - a.holdout_context_contrast - 0.65).abs() < 1e-10
                );
            }
            let unpaired = paired_calibration(seed, -0.9, 0.65, true);
            assert_eq!(unpaired.training_pairs[1], 0);
            assert!(unpaired.sensitivities.is_empty() && unpaired.abstention.is_some());
        }
    }

    #[test]
    fn context_dependent_missingness_destroys_overlap_but_shift_does_not() {
        let ordinary = context_overlap(84, 0.0, false);
        let differential = context_overlap(84, 0.65, false);
        assert_eq!(ordinary.pairing, differential.pairing);
        assert!(
            (differential.difference_by_context[1].unwrap()
                - ordinary.difference_by_context[1].unwrap()
                - 0.65)
                .abs()
                < 1e-12
        );
        let missing = context_overlap(84, 0.65, true);
        assert_eq!(missing.pairing[1], 0);
        assert!(missing.pooled_holdout_gain.is_none());
    }

    #[test]
    fn method_offset_is_training_only_and_requires_paired_methods() {
        let mut rows = simulate(84, RATE, true, 0.4);
        for row in &mut rows {
            row.observations[1] = row.observations[1].map(|value| value + 0.5);
        }
        let first = compare_offset(84, 0.8, &rows);
        assert!((first.estimated_offset.unwrap() - 0.8).abs() < 0.16);
        for row in &mut rows[TRAIN..] {
            row.observations[1] = row.observations[1].map(|value| value - 1.0);
        }
        let changed = compare_offset(84, 0.8, &rows);
        assert_eq!(first.estimated_offset, changed.estimated_offset);
        assert_eq!(first.rates, changed.rates);
        assert_eq!(first.sensitivity.len(), 4);
        assert_eq!(first.paired_mean_difference, changed.paired_mean_difference);
        assert_eq!(first.paired_state_mean, changed.paired_state_mean);
        assert!(
            first
                .sensitivity
                .iter()
                .zip(changed.sensitivity)
                .all(|(train, changed)| { train.estimated_offset == changed.estimated_offset })
        );

        assert_ne!(first.holdout_gain, changed.holdout_gain);
        for row in &mut rows {
            row.observations[1] = None;
        }
        assert!(compare_offset(84, 0.8, &rows).estimated_offset.is_none());
    }

    #[test]
    fn interval_ablation_uses_only_training_time_scale_and_abstains_on_uniform_time() {
        let rows = simulate(84, RATE, true, 0.4);
        let base = evaluate("contextual", 84, 0.4, &rows)
            .interval_comparison
            .unwrap();
        let mut future_modified = rows.clone();
        future_modified[TRAIN..]
            .iter_mut()
            .for_each(|row| row.elapsed *= 9.0);
        let modified = evaluate("contextual", 84, 0.4, &future_modified)
            .interval_comparison
            .unwrap();
        assert_eq!(base.mean_training_interval, modified.mean_training_interval);
        assert_eq!(
            base.constant_interval_rates,
            modified.constant_interval_rates
        );
        assert_eq!(
            base.constant_interval_log_score,
            modified.constant_interval_log_score
        );
        let uniform: Vec<_> = rows
            .into_iter()
            .map(|row| Row {
                elapsed: 2.0,
                ..row
            })
            .collect();
        let control = evaluate("constante", 84, 0.4, &uniform)
            .interval_comparison
            .unwrap();
        assert!(control.time_aware_gain.abs() < 1e-12);
        assert_eq!(control.decision, "abstencao_ganho_insuficiente");
    }

    #[test]
    fn estimates_second_loading_without_using_future_values_and_abstains_without_overlap() {
        let rows = simulate_with_loading(84, RATE, true, 0.4, [1.0, -0.90]);
        let before = evaluate_loading("teste", 84, -0.90, &rows);
        assert!(
            before
                .fits
                .iter()
                .all(|estimate| (estimate.load + 0.90).abs() <= 0.2)
        );
        let mut modified = rows;
        for row in &mut modified[TRAIN..] {
            row.observations[1] = row.observations[1].map(|value| value + 2.0);
        }
        let after = evaluate_loading("teste", 84, -0.90, &modified);
        for (old, new) in before.fits.iter().zip(&after.fits) {
            assert_eq!(old.load, new.load);
            assert_eq!(old.rates, new.rates);
            assert_ne!(old.holdout_gain, new.holdout_gain);
        }
        modified
            .iter_mut()
            .for_each(|row| row.observations[1] = None);
        let unsupported = evaluate_loading("teste", 84, -0.90, &modified);
        assert!(unsupported.fits.is_empty());
        assert_eq!(unsupported.decision, "abstencao_sem_metodos_pareados");
    }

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
        for (left, right) in before.hierarchical.iter().zip(&after.hierarchical) {
            assert_eq!(
                left.rate_difference_interval90,
                right.rate_difference_interval90
            );
            assert_eq!(left.probability_ordered, right.probability_ordered);
            assert!((0.0..=1.0).contains(&left.probability_ordered));
            assert!(left.predictive_log_score.is_finite());
            assert_ne!(left.predictive_log_score, right.predictive_log_score);
        }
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
