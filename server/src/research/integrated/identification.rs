//! Identification of a Gaussian measurement block with two methods.
use nalgebra::{DMatrix, DVector, Matrix3, Vector3};
use serde::Serialize;

use crate::research::dpe::SyntheticRandom;

const TRAIN: usize = 100;
const HOLDOUT: usize = 80;
const CALIBRATION: usize = 24;
const NOISE: [f64; 2] = [0.60, 0.75];
const TRUTH: [f64; 3] = [0.75, -0.40, 0.65];
const MIN_CURVATURE: f64 = 12.0;

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "snake_case")]
enum Strategy {
    Livre,
    InterceptoFixo,
    InterceptosCentrados,
    CalibracaoExterna,
    Regularizacao,
}

#[derive(Serialize)]
struct Fit {
    strategy: Strategy,
    structural_rank: usize,
    likelihood_information: Vec<f64>,
    minimum_fitted_curvature: f64,
    estimated: Option<[f64; 3]>,
    errors: Option<[f64; 3]>,
    holdout_rmse: Option<[f64; 2]>,
    absolute_abstention: Option<&'static str>,
}

#[derive(Serialize)]
pub(super) struct Trial {
    seed: u64,
    training_support: [usize; 2],
    calibration_support: usize,
    true_parameters: [f64; 3],
    parameter_class: &'static str,
    training_means: [Option<f64>; 2],
    calibration_mean: f64,
    scale_symmetry_max_error: f64,
    comparisons: Vec<Fit>,
}

struct Observations {
    information: Matrix3<f64>,
    score: Vector3<f64>,
    means: [Option<f64>; 2],
    counts: [usize; 2],
}

fn measurement(method: usize) -> Vector3<f64> {
    if method == 0 {
        Vector3::new(1.0, 1.0, 0.0)
    } else {
        Vector3::new(1.0, 0.0, 1.0)
    }
}

fn sample(rng: &mut SyntheticRandom, n: usize, sparse: bool) -> Vec<[Option<f64>; 2]> {
    (0..n)
        .map(|index| {
            std::array::from_fn(|m| {
                let value = TRUTH[0] + TRUTH[m + 1] + NOISE[m] * rng.normal();
                (m == 0 || !sparse || index == 0).then_some(value)
            })
        })
        .collect()
}

fn observations(values: &[[Option<f64>; 2]]) -> Observations {
    let mut information = Matrix3::zeros();
    let mut score = Vector3::zeros();
    let mut sums = [0.0; 2];
    let mut counts = [0; 2];
    for observation in values {
        for (m, observed) in observation.iter().enumerate() {
            let Some(value) = observed else { continue };
            let x = measurement(m);
            let weight = 1.0 / NOISE[m].powi(2);
            information += (x * x.transpose()) * weight;
            score += x * (*value * weight);
            sums[m] += value;
            counts[m] += 1;
        }
    }
    let means = std::array::from_fn(|m| (counts[m] > 0).then(|| sums[m] / counts[m] as f64));
    Observations {
        information,
        score,
        means,
        counts,
    }
}

fn curvature(matrix: DMatrix<f64>) -> Vec<f64> {
    let mut spectrum = matrix.symmetric_eigen().eigenvalues.as_slice().to_vec();
    spectrum.sort_by(f64::total_cmp);
    spectrum.iter_mut().for_each(|value| {
        if value.abs() < 1e-9 {
            *value = 0.0;
        }
    });
    spectrum
}

fn fit(
    strategy: Strategy,
    train: &Observations,
    holdout: &[[Option<f64>; 2]],
    calibration_mean: f64,
    calibration_sd: f64,
) -> Fit {
    let direct = |m: Matrix3<f64>| DMatrix::from_column_slice(3, 3, m.as_slice());
    let basis = match strategy {
        Strategy::InterceptoFixo => DMatrix::from_row_slice(3, 2, &[1., 0., 0., 0., 0., 1.]),
        Strategy::InterceptosCentrados => DMatrix::from_row_slice(3, 2, &[1., 0., 0., 1., 0., -1.]),
        _ => DMatrix::identity(3, 3),
    };
    let mut likelihood = train.information;
    let mut score = train.score;
    if matches!(strategy, Strategy::CalibracaoExterna) {
        let weight = CALIBRATION as f64 / calibration_sd.powi(2);
        likelihood[(1, 1)] += weight;
        score[1] += calibration_mean * weight;
    }
    let projected = basis.transpose() * direct(likelihood) * &basis;
    let spectrum = curvature(projected.clone());
    let structural_rank = spectrum.iter().filter(|&&v| v > 0.0).count();
    let mut fitted = projected;
    if matches!(strategy, Strategy::Regularizacao) {
        fitted += DMatrix::identity(3, 3) * 4.0;
    }
    let fitted_min = curvature(fitted.clone())[0];
    let estimable = fitted_min > 0.0;
    let estimated = estimable.then(|| {
        let beta = fitted
            .cholesky()
            .expect("curvatura positiva")
            .solve(&(basis.transpose() * DVector::from_column_slice(score.as_slice())));
        let result = &basis * beta;
        [result[0], result[1], result[2]]
    });
    let absolute_abstention = match strategy {
        Strategy::Livre | Strategy::Regularizacao => Some("simetria_na_verossimilhanca"),
        Strategy::InterceptoFixo | Strategy::InterceptosCentrados => {
            Some("localizacao_condicional_a_convencao")
        }
        Strategy::CalibracaoExterna if spectrum[0] < MIN_CURVATURE => {
            Some("curvatura_pratica_insuficiente")
        }
        Strategy::CalibracaoExterna => None,
    };
    let holdout_rmse = estimated.map(|estimate| {
        std::array::from_fn(|m| {
            let prediction = estimate[0] + estimate[m + 1];
            let residual = holdout
                .iter()
                .filter_map(|pair| pair[m])
                .map(|observed| (observed - prediction).powi(2))
                .sum::<f64>();
            (residual / holdout.len() as f64).sqrt()
        })
    });
    Fit {
        strategy,
        structural_rank,
        likelihood_information: spectrum,
        minimum_fitted_curvature: fitted_min,
        estimated,
        errors: estimated.map(|estimate| std::array::from_fn(|i| estimate[i] - TRUTH[i])),
        holdout_rmse,
        absolute_abstention,
    }
}

fn trial(seed: u64, sparse: bool) -> Trial {
    let mut rng = SyntheticRandom(seed);
    let train = observations(&sample(&mut rng, TRAIN, sparse));
    let holdout = sample(&mut rng, HOLDOUT, false);
    let calibration_sd = 0.4;
    let calibration_mean = (0..CALIBRATION)
        .map(|_| TRUTH[1] + calibration_sd * rng.normal())
        .sum::<f64>()
        / CALIBRATION as f64;
    let scale_symmetry_max_error = [-2.0, -0.4, 0.0, 0.7, 2.4]
        .into_iter()
        .flat_map(|factor| {
            [0.7, -1.2].map(|loading: f64| {
                let scale = 2.5;
                (loading * factor - (loading / scale) * (factor * scale)).abs()
            })
        })
        .fold(0.0, f64::max);
    Trial {
        seed,
        training_support: train.counts,
        calibration_support: CALIBRATION,
        true_parameters: TRUTH,
        parameter_class: "parametro",
        training_means: train.means,
        calibration_mean,
        scale_symmetry_max_error,
        comparisons: [
            Strategy::Livre,
            Strategy::InterceptoFixo,
            Strategy::InterceptosCentrados,
            Strategy::CalibracaoExterna,
            Strategy::Regularizacao,
        ]
        .into_iter()
        .map(|strategy| fit(strategy, &train, &holdout, calibration_mean, calibration_sd))
        .collect(),
    }
}

pub(super) fn trials() -> Vec<Trial> {
    [31, 56, 84]
        .into_iter()
        .flat_map(|seed| [trial(seed, false), trial(seed, true)])
        .collect()
}

#[derive(Serialize)]
pub(super) struct SupportSensitivity {
    method_counts: [usize; 2],
    paired: usize,
    external_count: usize,
    structural_rank: usize,
    minimum_curvature: f64,
    trait_standard_error: Option<f64>,
    abstention: Option<&'static str>,
}

pub(super) fn support_sensitivity() -> Vec<SupportSensitivity> {
    let information = [0, 12, 40, 100].map(|n| (n, n));
    let designs = information
        .into_iter()
        .chain([(100, 0), (100, 1), (100, 12)]);
    designs
        .flat_map(|(first, second)| {
            [0, 4, 12, 24].map(move |external| {
                let anchor_sd: f64 = 0.4;
                let mut info = Matrix3::zeros();
                for (method, count) in [first, second].into_iter().enumerate() {
                    let design = measurement(method);
                    info += design * design.transpose() * (count as f64 / NOISE[method].powi(2));
                }
                info[(1, 1)] += external as f64 / anchor_sd.powi(2);
                let spectrum = curvature(DMatrix::from_column_slice(3, 3, info.as_slice()));
                let rank = spectrum
                    .iter()
                    .filter(|&&eigenvalue| eigenvalue > 0.0)
                    .count();
                let minimum = spectrum[0];
                SupportSensitivity {
                    method_counts: [first, second],
                    paired: first.min(second),
                    external_count: external,
                    structural_rank: rank,
                    minimum_curvature: minimum,
                    trait_standard_error: (first > 0 && external > 0).then(|| {
                        (NOISE[0].powi(2) / first as f64 + anchor_sd.powi(2) / external as f64)
                            .sqrt()
                    }),
                    abstention: if rank < 3 {
                        Some("simetria_ou_metodo_ausente")
                    } else if minimum < MIN_CURVATURE {
                        Some("curvatura_pratica_insuficiente")
                    } else {
                        None
                    },
                }
            })
        })
        .collect()
}

#[derive(Serialize)]
pub(super) struct AnchorTransfer {
    seed: u64,
    paired: usize,
    external_count: usize,
    simulated_anchor_shift: f64,
    assumed_maximum_anchor_shift: f64,
    relative_location: f64,
    true_location: f64,
    conditional_interval_90: [f64; 2],
    sensitivity_interval_90: [f64; 2],
    held_out_rmse: [f64; 2],
    abstention: &'static str,
}

fn anchor_transfer(seed: u64, paired: usize, shifts: [f64; 3]) -> [AnchorTransfer; 3] {
    let max_shift = 0.35;
    let mut rng = SyntheticRandom(seed + 6010);
    let train = observations(&sample(&mut rng, paired, false));
    let holdout = sample(&mut rng, HOLDOUT, false);
    let anchor_sd: f64 = 0.4;
    let calibrated = (0..CALIBRATION)
        .map(|_| TRUTH[1] + anchor_sd * rng.normal())
        .sum::<f64>()
        / CALIBRATION as f64;
    let margin = 1.644_853_626_951_472_2
        * (NOISE[0].powi(2) / paired as f64 + anchor_sd.powi(2) / CALIBRATION as f64).sqrt();
    let rmse = std::array::from_fn(|method| {
        (holdout
            .iter()
            .map(|row| (row[method].unwrap() - train.means[method].unwrap()).powi(2))
            .sum::<f64>()
            / HOLDOUT as f64)
            .sqrt()
    });
    shifts.map(|shift| {
        let relative_location = train.means[0].unwrap() - (calibrated + shift);
        AnchorTransfer {
            seed,
            paired,
            external_count: CALIBRATION,
            simulated_anchor_shift: shift,
            assumed_maximum_anchor_shift: max_shift,
            relative_location,
            true_location: TRUTH[0],
            conditional_interval_90: [relative_location - margin, relative_location + margin],
            sensitivity_interval_90: [
                relative_location - margin - max_shift,
                relative_location + margin + max_shift,
            ],
            held_out_rmse: rmse,
            abstention: "localizacao_absoluta_depende_da_transferencia_da_ancora",
        }
    })
}

pub(super) fn calibration_transfer() -> Vec<AnchorTransfer> {
    [31, 56, 84]
        .into_iter()
        .flat_map(|seed| {
            [12, 100]
                .into_iter()
                .flat_map(move |paired| anchor_transfer(seed, paired, [-0.35, 0.0, 0.35]))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn independent_anchor_changes_rank_but_sparse_method_limits_practical_identification() {
        let trials = support_sensitivity();
        let study = |counts, external| {
            trials
                .iter()
                .find(|row| row.method_counts == counts && row.external_count == external)
                .unwrap()
        };
        assert_eq!(study([100, 100], 0).structural_rank, 2);
        assert_eq!(study([100, 0], 24).structural_rank, 2);
        assert_eq!(study([100, 1], 24).structural_rank, 3);
        assert!(study([100, 1], 24).abstention.is_some());
        assert!(study([100, 100], 24).abstention.is_none());
        assert!(
            study([100, 100], 24).trait_standard_error < study([100, 100], 4).trait_standard_error
        );
    }

    #[test]
    fn independent_calibration_changes_likelihood_rank_and_recovers_absolute_location() {
        for seed in [31, 56, 84] {
            let trial = trial(seed, false);
            let [free, fixed, centered, external, penalized] = trial.comparisons.as_slice() else {
                panic!()
            };
            assert_eq!(free.structural_rank, 2);
            assert!(free.estimated.is_none());
            assert_eq!(penalized.structural_rank, 2);
            assert!(
                penalized.minimum_fitted_curvature > 0.0 && penalized.absolute_abstention.is_some()
            );
            assert_eq!(external.structural_rank, 3);
            assert!(external.absolute_abstention.is_none());
            assert!(external.errors.unwrap().iter().all(|e| e.abs() < 0.24));
            let relative = trial.training_means[0].unwrap() - trial.calibration_mean;
            assert!((external.estimated.unwrap()[0] - relative).abs() < 1e-12);
            assert!(trial.scale_symmetry_max_error < 1e-12);
            assert!(
                (fixed.holdout_rmse.unwrap()[1] - centered.holdout_rmse.unwrap()[1]).abs() < 1e-12
            );
            assert_ne!(fixed.estimated, centered.estimated);
        }
    }

    #[test]
    fn practical_abstention_persists_with_small_method_support_despite_full_rank() {
        for seed in [31, 56, 84] {
            let sparse = trial(seed, true);
            let external = &sparse.comparisons[3];
            assert_eq!(sparse.training_support, [TRAIN, 1]);
            assert_eq!(external.structural_rank, 3);
            assert_eq!(
                external.absolute_abstention,
                Some("curvatura_pratica_insuficiente")
            );
        }
    }
    #[test]
    fn transferable_anchor_is_required_even_when_prediction_is_unchanged() {
        let [low, mid, high] = anchor_transfer(31, 100, [-0.35, 0.0, 0.35]);
        assert!((low.relative_location - high.relative_location - 0.70).abs() < 1e-12);
        assert_eq!(low.held_out_rmse, high.held_out_rmse);
        assert_eq!(mid.held_out_rmse, high.held_out_rmse);
        for row in [low, mid, high] {
            assert!(row.sensitivity_interval_90[0] < row.conditional_interval_90[0]);
            assert!(row.sensitivity_interval_90[1] > row.conditional_interval_90[1]);
        }
    }
}
