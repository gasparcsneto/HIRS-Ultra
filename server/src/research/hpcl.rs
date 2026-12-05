//! Synthetic binary-item experiments. The service has no endpoint for item responses.
use std::{array, sync::LazyLock};

use serde::Serialize;

use super::dpe::SyntheticRandom;

mod measurement;
pub mod multidimensional;
pub mod polytomous;
mod reliability;

const ITEMS: usize = 6;
const TRAIN: usize = 1_400;
const EVAL: usize = 450;
const TRUE: [f64; ITEMS] = [-1.45, -0.85, -0.25, 0.25, 0.85, 1.45];
const SEEDS: [u64; 4] = [29, 31, 85, 177];
type Pattern = [u8; ITEMS];

fn logistic(value: f64) -> f64 {
    1.0 / (1.0 + (-value).exp())
}

fn simulate(seed: u64, size: usize, first_item_shift: f64) -> Vec<Pattern> {
    let mut rng = SyntheticRandom(seed);
    (0..size)
        .map(|_| {
            let ability = rng.normal();
            array::from_fn(|i| {
                let shift = if i == 0 { first_item_shift } else { 0.0 };
                (rng.uniform() < logistic(ability - TRUE[i] - shift)).into()
            })
        })
        .collect()
}

fn total(row: &Pattern) -> usize {
    row.iter().copied().map(usize::from).sum()
}

fn variance(values: impl Iterator<Item = f64> + Clone) -> f64 {
    let size = values.clone().count() as f64;
    let mean = values.clone().sum::<f64>() / size;
    values.map(|value| (value - mean).powi(2)).sum::<f64>() / (size - 1.0)
}

fn alpha(data: &[Pattern]) -> Option<f64> {
    let total_var = variance(data.iter().map(|row| total(row) as f64));
    (total_var > 0.0).then(|| {
        let item_var = (0..ITEMS)
            .map(|i| variance(data.iter().map(|row| f64::from(row[i]))))
            .sum::<f64>();
        ITEMS as f64 / (ITEMS - 1) as f64 * (1.0 - item_var / total_var)
    })
}

const ALPHA_RESAMPLES: usize = 399;

fn alpha_interval(data: &[Pattern], seed: u64) -> Option<[f64; 2]> {
    alpha(data)?;
    let mut rng = SyntheticRandom(seed);
    let mut values = Vec::with_capacity(ALPHA_RESAMPLES);
    let mut sample = data.to_vec();
    for _ in 0..ALPHA_RESAMPLES {
        for row in &mut sample {
            let index = ((rng.uniform() * data.len() as f64) as usize).min(data.len() - 1);
            *row = data[index];
        }
        values.extend(alpha(&sample));
    }
    // A sparse set of admissible resamples does not support a percentile summary.
    if values.len() * 10 < ALPHA_RESAMPLES * 9 {
        return None;
    }
    values.sort_unstable_by(f64::total_cmp);
    let last = values.len() - 1;
    Some([values[last / 40], values[last * 39 / 40]])
}

fn log_add(a: f64, b: f64) -> f64 {
    let max = a.max(b);
    if max == f64::NEG_INFINITY {
        return max;
    }
    max + (-(a - b).abs()).exp().ln_1p()
}

// Coefficients of the product of the item response polynomials on a log scale.
fn log_partitions(b: &[f64; ITEMS], exclude: Option<usize>) -> [f64; ITEMS + 1] {
    let mut z = [f64::NEG_INFINITY; ITEMS + 1];
    z[0] = 0.0;
    for (i, value) in b.iter().enumerate() {
        if Some(i) != exclude {
            for s in (1..=ITEMS).rev() {
                z[s] = log_add(z[s], z[s - 1] - value);
            }
        }
    }
    z
}

fn objective(
    b: &[f64; ITEMS],
    scores: &[usize; ITEMS + 1],
    successes: &[usize; ITEMS],
) -> (f64, [f64; ITEMS]) {
    let z = log_partitions(b, None);
    let observed: f64 = (0..ITEMS).map(|i| b[i] * successes[i] as f64).sum();
    let ll = -observed - (1..ITEMS).map(|s| scores[s] as f64 * z[s]).sum::<f64>();
    let gradient = array::from_fn(|i| {
        let omit = log_partitions(b, Some(i));
        (1..ITEMS)
            .map(|s| scores[s] as f64 * (omit[s - 1] - b[i] - z[s]).exp())
            .sum::<f64>()
            - successes[i] as f64
    });
    (ll, gradient)
}

#[derive(Serialize)]
struct Rasch {
    difficulties: [f64; ITEMS],
    informative_rows: usize,
    iterations: usize,
    conditional_gradient_max_per_row: f64,
}

fn fit(data: &[Pattern]) -> Result<Rasch, &'static str> {
    let mut scores = [0; ITEMS + 1];
    let mut successes = [0; ITEMS];
    let mut discordant = [[false; ITEMS]; ITEMS];
    let mut support = 0;
    for row in data {
        let score = total(row);
        if score == 0 || score == ITEMS {
            continue;
        }
        support += 1;
        scores[score] += 1;
        for i in 0..ITEMS {
            successes[i] += usize::from(row[i]);
            for j in 0..ITEMS {
                discordant[i][j] |= row[i] > row[j];
            }
        }
    }
    if support < 80 || (0..ITEMS).any(|i| (0..ITEMS).any(|j| i != j && !discordant[i][j])) {
        return Err("pares_de_itens_com_suporte_insuficiente");
    }
    let mut b = [0.0; ITEMS];
    for iteration in 0..400 {
        let (ll, gradient) = objective(&b, &scores, &successes);
        let residual = gradient.into_iter().map(f64::abs).fold(0.0, f64::max) / support as f64;
        if residual < 1e-8 {
            return Ok(Rasch {
                difficulties: b,
                informative_rows: support,
                iterations: iteration,
                conditional_gradient_max_per_row: residual,
            });
        }
        let mut step = 6.0 / support as f64;
        let mut accepted = false;
        while step > 1e-10 {
            let mut next: [f64; ITEMS] = array::from_fn(|i| b[i] + step * gradient[i]);
            let mean = next.iter().sum::<f64>() / ITEMS as f64;
            next.iter_mut().for_each(|x| *x -= mean);
            if next.iter().any(|x| x.abs() > 12.0) {
                break;
            }
            if objective(&next, &scores, &successes).0 >= ll {
                b = next;
                accepted = true;
                break;
            }
            step *= 0.5;
        }
        if !accepted {
            break;
        }
    }
    Err("estimacao_sem_convergencia")
}

fn predictive(row: &Pattern, b: &[f64; ITEMS], holdout_item: usize) -> f64 {
    let mut posterior = 0.0;
    let mut prediction = 0.0;
    for tick in -40..=40 {
        let theta = f64::from(tick) * 0.125;
        let mut weight = (-0.5 * theta * theta).exp();
        for i in 0..ITEMS {
            if i != holdout_item {
                let probability = logistic(theta - b[i]);
                weight *= if row[i] == 1 {
                    probability
                } else {
                    1.0 - probability
                };
            }
        }
        posterior += weight;
        prediction += weight * logistic(theta - b[holdout_item]);
    }
    prediction / posterior
}

fn brier(rows: &[Pattern], forecast: impl Fn(&Pattern, usize) -> f64) -> f64 {
    rows.iter()
        .map(|row| {
            (0..ITEMS)
                .map(|i| (forecast(row, i) - f64::from(row[i])).powi(2))
                .sum::<f64>()
        })
        .sum::<f64>()
        / (rows.len() * ITEMS) as f64
}

// Conditional on a rest-score stratum. This is an exploratory descriptive contrast.
fn mantel_haenszel(reference: &[Pattern], focal: &[Pattern]) -> Option<f64> {
    let mut strata = [[0.0; 4]; ITEMS];
    for (data, column) in [(reference, 0), (focal, 2)] {
        for row in data {
            let rest = total(row) - usize::from(row[0]);
            strata[rest][column + usize::from(row[0])] += 1.0;
        }
    }
    let (mut denominator, mut numerator, mut included) = (0.0, 0.0, 0);
    for [r0, r1, f0, f1] in strata {
        if r0 + r1 >= 10.0 && f0 + f1 >= 10.0 {
            let n = r0 + r1 + f0 + f1;
            numerator += f1 * r0 / n;
            denominator += f0 * r1 / n;
            included += 1;
        }
    }
    (included >= 3 && numerator > 0.0 && denominator > 0.0)
        .then(|| f64::ln(numerator / denominator))
}

#[derive(Serialize)]
struct Trial {
    seed: u64,
    alpha: Option<f64>,
    alpha_interval_95: Option<[f64; 2]>,
    rasch: Option<Rasch>,
    abstention: Option<&'static str>,
    recovery_rmse: Option<f64>,
    heldout_brier: Option<f64>,
    baseline_brier: f64,
    log_odds_control: Option<f64>,
    log_odds_shifted: Option<f64>,
}

#[derive(Serialize)]
pub struct Report {
    version: &'static str,
    evidence: &'static str,
    items: usize,
    train: usize,
    holdout: usize,
    alpha_resamples: usize,
    true_difficulties: [f64; ITEMS],
    trials: Vec<Trial>,
    two_parameter: measurement::Experiment,
    omega_standardized: Vec<reliability::OmegaTrial>,
    unsupported_bank: &'static str,
}

pub static REPORT: LazyLock<Report> = LazyLock::new(|| Report {
    version: "1.2.0",
    evidence: "simulacao_exclusiva",
    items: ITEMS,
    train: TRAIN,
    holdout: EVAL,
    alpha_resamples: ALPHA_RESAMPLES,
    true_difficulties: TRUE,
    trials: SEEDS
        .into_iter()
        .map(|seed| {
            let training = simulate(seed, TRAIN, 0.0);
            let future = simulate(seed + 1_000, EVAL, 0.0);
            let focal = simulate(seed + 2_000, EVAL, 1.2);
            let marginals: [f64; ITEMS] = array::from_fn(|i| {
                training.iter().map(|row| f64::from(row[i])).sum::<f64>() / TRAIN as f64
            });
            let result = fit(&training);
            let evaluated = result.as_ref().ok();
            let recovery_rmse = evaluated.map(|model| {
                ((0..ITEMS)
                    .map(|i| (model.difficulties[i] - TRUE[i]).powi(2))
                    .sum::<f64>()
                    / ITEMS as f64)
                    .sqrt()
            });
            let heldout_brier = evaluated
                .map(|model| brier(&future, |row, i| predictive(row, &model.difficulties, i)));
            Trial {
                seed,
                alpha: alpha(&training),
                alpha_interval_95: alpha_interval(&training, seed + 3_000),
                recovery_rmse,
                heldout_brier,
                baseline_brier: brier(&future, |_, i| marginals[i]),
                log_odds_control: mantel_haenszel(&training, &future),
                log_odds_shifted: mantel_haenszel(&training, &focal),
                abstention: result.as_ref().err().copied(),
                rasch: result.ok(),
            }
        })
        .collect(),
    two_parameter: measurement::experiment(),
    omega_standardized: reliability::trials(),
    unsupported_bank: fit(&[[1; ITEMS]; 120]).err().expect("controle sem suporte"),
});

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn alpha_interval_resamples_people_and_abstains_for_sparse_support() {
        let perfect: Vec<_> = (0..64).map(|i| [(i % 2) as u8; ITEMS]).collect();
        let interval = alpha_interval(&perfect, 420).unwrap();
        assert!(interval.iter().all(|bound| (bound - 1.0).abs() < 1e-12));
        assert!(alpha_interval(&[[0; ITEMS]; 64], 420).is_none());
        assert!(alpha_interval(&[[0; ITEMS], [1; ITEMS]], 420).is_none());
        let training = simulate(29, TRAIN, 0.0);
        let result = alpha_interval(&training, 420).unwrap();
        assert_eq!(result, alpha_interval(&training, 420).unwrap());
        assert!(result[0] < alpha(&training).unwrap() && alpha(&training).unwrap() < result[1]);
    }

    #[test]
    fn reference_enumeration_and_finite_difference_validate_conditional_calculus() {
        let b: [f64; ITEMS] = [-2.1, 1.4, 0.3, -0.2, 1.1, -0.5];
        let actual = log_partitions(&b, None);
        let mut expected = [0.0; ITEMS + 1];
        for mask in 0..(1_u32 << ITEMS) {
            let exponent: f64 = b
                .iter()
                .enumerate()
                .filter(|(i, _)| (mask >> i) & 1 != 0)
                .map(|(_, x)| -*x)
                .sum();
            expected[mask.count_ones() as usize] += exponent.exp();
        }
        for (a, e) in actual.into_iter().zip(expected) {
            assert!((a - e.ln()).abs() < 1e-12);
        }
        let scores = [0, 2, 1, 1, 1, 1, 0];
        let successes = [3, 1, 2, 1, 4, 4];
        let gradient = objective(&b, &scores, &successes).1;
        for i in 0..ITEMS {
            let mut left = b;
            let mut right = b;
            left[i] -= 1e-5;
            right[i] += 1e-5;
            let numeric = (objective(&right, &scores, &successes).0
                - objective(&left, &scores, &successes).0)
                / 2e-5;
            assert!((numeric - gradient[i]).abs() < 1e-8);
        }
        assert!(alpha(&[[0; ITEMS]; 10]).is_none());
        let vector: Vec<Pattern> = (0..(1_u32 << ITEMS))
            .map(|mask| array::from_fn(|i| ((mask >> i) & 1) as u8))
            .collect();
        assert!(alpha(&vector).unwrap().abs() < 1e-12);
        assert!((alpha(&[[0; ITEMS], [1; ITEMS]]).unwrap() - 1.0).abs() < 1e-12);

        let extreme = log_partitions(&[-120.0; ITEMS], None);
        assert!(extreme.iter().all(|v| v.is_finite()));
        assert!((extreme[ITEMS] - 720.0).abs() < 1e-12);
    }

    #[test]
    fn recovers_difficulties_with_fixed_location_and_validates_on_new_responses() {
        for trial in &REPORT.trials {
            assert!(trial.alpha.is_some_and(|a| (0.4..0.85).contains(&a)));
            let fitted = trial.rasch.as_ref().expect("dimensão identificável");
            assert!(fitted.difficulties.iter().sum::<f64>().abs() < 1e-10);
            assert!(trial.recovery_rmse.unwrap() < 0.18, "{}", trial.seed);
            assert!(trial.heldout_brier.unwrap() < trial.baseline_brier);
            assert!(trial.log_odds_shifted.unwrap() < trial.log_odds_control.unwrap() - 0.5);
        }
        assert!(fit(&[[1; ITEMS]; 120]).is_err());
        let row = [1, 0, 0, 1, 1, 1];
        assert_eq!(
            predictive(&row, &TRUE, 0),
            predictive(&[0, 0, 0, 1, 1, 1], &TRUE, 0)
        );
    }
}
