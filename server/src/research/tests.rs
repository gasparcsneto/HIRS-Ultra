use super::{
    dpe::{self, InvalidSeries, Observation, Signal},
    gaussian::Gaussian,
    *,
};

fn series_with(len: usize, value: impl Fn(usize) -> f64) -> Vec<Observation> {
    (0..len)
        .map(|tick| Observation {
            tick,
            context: (tick % 2) as u8,
            signal: Signal::Observed(value(tick)),
        })
        .collect()
}

fn gaussian_diagnostics(fit: &Fit) -> &gaussian::Diagnostics {
    let ModelDiagnostics::GaussianLinear(details) = &fit.diagnostics;
    details
}

fn reason(model: Gaussian, split: &Split) -> Abstention {
    match model.compare(split).outcome {
        Outcome::Abstencao { reason } => reason,
        Outcome::Avaliado { .. } => panic!("o modelo deveria se abster"),
    }
}

#[test]
fn checks_order_context_finiteness_and_retains_gaps() {
    let mut series = series_with(8, |index| index as f64);
    series[3].signal = Signal::SimulatedMissing;
    series[6].signal = Signal::SimulatedMissing;
    let split = dpe::split(&series, 5).unwrap();
    assert_eq!(split.explicitly_missing, 2);
    assert_eq!(split.training_window.eligible_pairs, 2);
    assert_eq!(split.holdout_window.eligible_pairs, 1);
    assert_eq!(split.holdout[0].previous, 4.0);
    assert_eq!(split.holdout[0].target, 5.0);

    assert_eq!(dpe::split(&series, 0).err(), Some(InvalidSeries::Cut));
    series[2].signal = Signal::Observed(f64::INFINITY);
    assert_eq!(dpe::split(&series, 5).err(), Some(InvalidSeries::Signal));
    series[2].context = 2;
    assert_eq!(dpe::split(&series, 5).err(), Some(InvalidSeries::Context));
    series.swap(1, 2);
    assert_eq!(dpe::split(&series, 5).err(), Some(InvalidSeries::Tick));
}

#[test]
fn abstains_before_regularization_with_insufficient_support_or_rank() {
    let sparse = series_with(60, |index| index as f64);
    assert_eq!(
        reason(Gaussian::Mean, &dpe::split(&sparse, 20).unwrap()),
        Abstention::TreinoInsuficiente
    );
    assert_eq!(
        reason(Gaussian::Mean, &dpe::split(&sparse, 52).unwrap()),
        Abstention::AvaliacaoInsuficiente
    );
    let constant = series_with(60, |_| 1.0);
    assert_eq!(
        reason(Gaussian::ContextLag, &dpe::split(&constant, 40).unwrap()),
        Abstention::DefasagemSemVariacao
    );
    let collinear = series_with(60, |index| (index % 2) as f64);
    let split = dpe::split(&collinear, 40).unwrap();
    assert_eq!(
        reason(Gaussian::ContextLag, &split),
        Abstention::DesenhoSemPostoUtil
    );
    assert!(Gaussian::Context.evaluate(&split).is_ok());
    let mut one_context = collinear;
    for observation in &mut one_context {
        observation.context = 0;
    }
    let split = dpe::split(&one_context, 40).unwrap();
    assert_eq!(
        reason(Gaussian::Context, &split),
        Abstention::ContextoSemSuporte
    );
    assert!(Gaussian::Mean.evaluate(&split).is_ok());
}

#[test]
fn fit_and_scaling_are_invariant_to_future_targets() {
    let mut series = dpe::simulate(FIXTURE_SEED, FIXTURE_SIZE);
    let before = Gaussian::ContextLag
        .evaluate(&dpe::split(&series, TRAINING_END).unwrap())
        .unwrap();
    for observation in &mut series[TRAINING_END..] {
        if let Signal::Observed(value) = &mut observation.signal {
            *value += 5.0;
        }
    }
    let after = Gaussian::ContextLag
        .evaluate(&dpe::split(&series, TRAINING_END).unwrap())
        .unwrap();
    let intervals = |fit: &Fit| {
        gaussian_diagnostics(fit)
            .coefficients
            .iter()
            .map(|c| (c.mean, c.lower, c.upper))
            .collect::<Vec<_>>()
    };
    assert_eq!(intervals(&before), intervals(&after));
    assert_eq!(
        gaussian_diagnostics(&before).lag_scaling.unwrap().mean,
        gaussian_diagnostics(&after).lag_scaling.unwrap().mean
    );
    assert_eq!(
        gaussian_diagnostics(&before).lag_scaling.unwrap().sd,
        gaussian_diagnostics(&after).lag_scaling.unwrap().sd
    );
    assert_eq!(
        gaussian_diagnostics(&before)
            .posterior_predictive_check
            .fraction_replicated_at_least_observed,
        gaussian_diagnostics(&after)
            .posterior_predictive_check
            .fraction_replicated_at_least_observed
    );
    assert!(after.metrics.rmse > before.metrics.rmse);
}

#[test]
fn recovers_context_and_lag_and_predicts_on_unseen_ticks() {
    let seeds = [8, 42, 317, 1241, 4297];
    let mut average_coverage = 0.0;
    for seed in seeds {
        let split = dpe::split(&dpe::simulate(seed, FIXTURE_SIZE), TRAINING_END).unwrap();
        let mean = Gaussian::Mean.evaluate(&split).unwrap();
        let context = Gaussian::Context.evaluate(&split).unwrap();
        let lag = Gaussian::ContextLag.evaluate(&split).unwrap();
        let diagnostics = gaussian_diagnostics(&lag);
        let scale = diagnostics.lag_scaling.unwrap();
        let context_estimate = diagnostics.coefficients[1].mean;
        let lag_estimate = diagnostics.coefficients[2].mean / scale.sd;
        assert!(
            (context_estimate - dpe::CONTEXT_EFFECT).abs() < 0.25,
            "{seed}: {context_estimate}"
        );
        assert!(
            (lag_estimate - dpe::LAG_EFFECT).abs() < 0.17,
            "{seed}: {lag_estimate}"
        );
        assert!(
            lag.metrics.rmse < context.metrics.rmse && context.metrics.rmse < mean.metrics.rmse
        );
        assert!(
            lag.metrics.mean_log_predictive_density > context.metrics.mean_log_predictive_density
        );
        assert!(
            context.metrics.mean_log_predictive_density > mean.metrics.mean_log_predictive_density
        );
        for fit in [&mean, &context, &lag] {
            let forecast = &fit.last_forecast;
            let last = split.holdout.last().unwrap();
            assert_eq!(forecast.tick, last.tick);
            assert_eq!(forecast.observed, last.target);
            assert!(forecast.lower < forecast.mean && forecast.mean < forecast.upper);
        }
        average_coverage += lag.metrics.coverage / seeds.len() as f64;
        for coefficient in &diagnostics.coefficients {
            assert!(coefficient.lower < coefficient.mean && coefficient.mean < coefficient.upper);
        }
        let ppc = &diagnostics.posterior_predictive_check;
        assert!(ppc.draws > 0);
        assert!((0.0..=1.0).contains(&ppc.fraction_replicated_at_least_observed));
    }
    assert!(
        (0.84..0.96).contains(&average_coverage),
        "{average_coverage}"
    );
}

#[test]
fn mean_posterior_and_predictive_interval_match_closed_form() {
    let split = dpe::split(&series_with(60, |_| 2.0), 40).unwrap();
    let fit = Gaussian::Mean.evaluate(&split).unwrap();
    let information = split.training.len() as f64 / dpe::NOISE_SD.powi(2);
    let posterior_variance = 1.0 / (information + 0.25);
    let posterior_mean = 2.0 * information * posterior_variance;
    let coefficient = &gaussian_diagnostics(&fit).coefficients[0];
    let z90 = 1.644_853_626_951_472_2;
    assert!((coefficient.mean - posterior_mean).abs() < 1e-12);
    assert!((coefficient.upper - posterior_mean - z90 * posterior_variance.sqrt()).abs() < 1e-12);
    let predicted_sd = (posterior_variance + dpe::NOISE_SD.powi(2)).sqrt();
    assert!((fit.last_forecast.upper - posterior_mean - z90 * predicted_sd).abs() < 1e-12);
}
