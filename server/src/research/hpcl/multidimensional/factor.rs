use nalgebra::{Matrix2, SVector, SymmetricEigen};
use serde::Serialize;

use super::{
    CROSS, Correlation, ITEMS, Loadings, MAX_RHO, PRIMARY, RHO, STRUCTURE_PARAMETERS,
    SyntheticRandom, cross_term, factors, loadings, minimize,
};

type Parameters = SVector<f64, STRUCTURE_PARAMETERS>;

fn sample_covariance(seed: u64, n: usize, loading_shift: f64) -> Correlation {
    let mut primary = PRIMARY.map(|x| x * 0.42);
    primary[2] += loading_shift;
    let a = loadings(primary, CROSS.map(|x| x * 0.42));
    let mut rng = SyntheticRandom(seed);
    let mut mean = SVector::<f64, ITEMS>::zeros();
    let mut second = Correlation::zeros();
    for _ in 0..n {
        let theta = factors([rng.normal(), rng.normal()], RHO);
        let row =
            SVector::<f64, ITEMS>::from_fn(|i, _| super::dot(a[i], theta) + 0.66 * rng.normal());
        mean += row;
        second += row * row.transpose();
    }
    mean /= n as f64;
    second / n as f64 - mean * mean.transpose()
}

fn correlation(seed: u64, n: usize) -> Correlation {
    let covariance = sample_covariance(seed, n, 0.0);
    Correlation::from_fn(|i, j| {
        covariance[(i, j)] / (covariance[(i, i)] * covariance[(j, j)]).sqrt()
    })
}

fn covariance(loadings: Loadings, rho: f64) -> Correlation {
    loadings * Matrix2::new(1.0, rho, rho, 1.0) * loadings.transpose()
}

fn efa(observed: Correlation) -> Result<(Loadings, f64), &'static str> {
    let inverse = observed.try_inverse().ok_or("correlacao_singular")?;
    let mut communalities = inverse.diagonal().map(|d| (1.0 - 1.0 / d).clamp(0.0, 1.0));
    for _ in 0..160 {
        let decomposition = SymmetricEigen::new(
            observed - Correlation::from_diagonal(&(SVector::repeat(1.0) - communalities)),
        );
        let mut order: Vec<_> = (0..ITEMS).collect();
        order.sort_by(|a, b| {
            decomposition.eigenvalues[*b].total_cmp(&decomposition.eigenvalues[*a])
        });
        if decomposition.eigenvalues[order[1]] < 0.02 {
            return Err("segundo_fator_com_suporte_insuficiente");
        }
        let a = Loadings::from_fn(|i, j| {
            decomposition.eigenvectors[(i, order[j])] * decomposition.eigenvalues[order[j]].sqrt()
        });
        let next = SVector::<f64, ITEMS>::from_fn(|i, _| a.row(i).norm_squared());
        if next.max() >= 1.0 {
            return Err("comunalidade_inadmissivel");
        }
        if (communalities - next).amax() < 1e-7 {
            // The loadings can rotate without changing the fitted covariance.
            // Varimax selects one display orientation, with two orthogonal axes.
            let (rotated, angle, _) = (-90..=90)
                .map(|i| {
                    let angle = f64::from(i).to_radians() / 2.0;
                    let (sin, cos) = angle.sin_cos();
                    let rotated = a * Matrix2::new(cos, -sin, sin, cos);
                    let value: f64 = rotated
                        .column_iter()
                        .map(|col| {
                            col.iter().map(|x| x.powi(4)).sum::<f64>()
                                - col.norm_squared().powi(2) / ITEMS as f64
                        })
                        .sum();
                    (rotated, angle, value)
                })
                .max_by(|a, b| a.2.total_cmp(&b.2))
                .expect("grade de rotação");
            return Ok((rotated, angle.to_degrees()));
        }
        communalities = next;
    }
    Err("efa_sem_convergencia")
}

fn loadings_from(x: &Parameters) -> (Loadings, f64) {
    let rows = loadings(std::array::from_fn(|i| x[i].exp()), [x[8], x[9]]);
    (Loadings::from_fn(|i, j| rows[i][j]), MAX_RHO * x[10].tanh())
}

fn cfa(observed: Correlation, cross: bool) -> Result<(Loadings, f64), &'static str> {
    let (x, ..) = minimize(
        Parameters::from_fn(|i, _| if i < ITEMS { 0.6_f64.ln() } else { 0.0 }),
        |x| {
            let (a, rho) = loadings_from(x);
            let psi = Matrix2::new(1.0, rho, rho, 1.0);
            let difference = covariance(a, rho) - observed;
            let mut loss = 0.0;
            let mut gradient = Parameters::zeros();
            let load = a * psi;
            for i in 0..ITEMS {
                for j in i + 1..ITEMS {
                    let error = difference[(i, j)];
                    loss += 0.5 * error.powi(2);
                    let [fi, fj] = [i / 4, j / 4];
                    gradient[i] += error * load[(j, fi)] * a[(i, fi)];
                    gradient[j] += error * load[(i, fj)] * a[(j, fj)];
                    if cross {
                        if let Some(k) = cross_term(i) {
                            gradient[8 + k] += error * load[(j, 1 - fi)];
                        }
                        if let Some(k) = cross_term(j) {
                            gradient[8 + k] += error * load[(i, 1 - fj)];
                        }
                    }
                    gradient[10] += error
                        * (a[(i, 0)] * a[(j, 1)] + a[(i, 1)] * a[(j, 0)])
                        * MAX_RHO
                        * (1.0 - x[10].tanh().powi(2));
                }
            }
            (loss, gradient)
        },
        |x| {
            let (a, rho) = loadings_from(x);
            x.iter().all(|v| v.is_finite() && v.abs() < 3.0)
                && covariance(a, rho)
                    .diagonal()
                    .component_div(&observed.diagonal())
                    .max()
                    < 0.995
        },
    )?;
    Ok(loadings_from(&x))
}

fn residual(observed: Correlation, estimated: Correlation) -> f64 {
    let mut squared = 0.0;
    for i in 0..ITEMS {
        for j in i + 1..ITEMS {
            squared += (observed[(i, j)] - estimated[(i, j)]).powi(2);
        }
    }
    (squared / (ITEMS * (ITEMS - 1) / 2) as f64).sqrt()
}

#[derive(Serialize)]
struct FactorFit {
    model: &'static str,
    loadings: Option<[[f64; 2]; ITEMS]>,
    factor_correlation: Option<f64>,
    rotation_degrees: Option<f64>,
    holdout_residual: Option<f64>,
    abstention: Option<&'static str>,
}

#[derive(Serialize)]
pub(super) struct FactorTrial {
    seed: u64,
    train: [[f64; ITEMS]; ITEMS],
    holdout: [[f64; ITEMS]; ITEMS],
    models: [FactorFit; 3],
}

pub(super) fn trial() -> FactorTrial {
    let seed = 117;
    let train = correlation(seed + 33_000, 2_000);
    let holdout = correlation(seed + 34_000, 1_000);
    let record = |model, fit: Result<(Loadings, f64, Option<f64>), &'static str>| {
        let abstention = fit.as_ref().err().copied();
        let value = fit.ok();
        FactorFit {
            model,
            loadings: value.map(|(a, ..)| std::array::from_fn(|i| [a[(i, 0)], a[(i, 1)]])),
            factor_correlation: value.map(|(_, rho, _)| rho),
            rotation_degrees: value.and_then(|(_, _, angle)| angle),
            holdout_residual: value.map(|(a, rho, _)| residual(holdout, covariance(a, rho))),
            abstention,
        }
    };
    FactorTrial {
        seed,
        train: std::array::from_fn(|i| std::array::from_fn(|j| train[(i, j)])),
        holdout: std::array::from_fn(|i| std::array::from_fn(|j| holdout[(i, j)])),
        models: [
            record(
                "efa_eixos_principais_varimax",
                efa(train).map(|(a, angle)| (a, 0.0, Some(angle))),
            ),
            record(
                "cfa_obliqua_sem_cargas_cruzadas",
                cfa(train, false).map(|(a, r)| (a, r, None)),
            ),
            record(
                "cfa_obliqua_com_cargas_cruzadas",
                cfa(train, true).map(|(a, r)| (a, r, None)),
            ),
        ],
    }
}

#[derive(Serialize)]
pub(super) struct GroupComparison {
    seed: u64,
    simulated_loading_shift: f64,
    pooled_holdout_residual: Option<[f64; 2]>,
    separate_holdout_residual: Option<[f64; 2]>,
    estimated_loading_shift: Option<f64>,
    abstention: Option<&'static str>,
}

fn compare_groups(seed: u64, shift: f64) -> GroupComparison {
    let training = [
        sample_covariance(seed, 2200, 0.0),
        sample_covariance(seed + 9_000, 2200, shift),
    ];
    let holdout = [
        sample_covariance(seed + 20_000, 1400, 0.0),
        sample_covariance(seed + 29_000, 1400, shift),
    ];
    let fit = (|| {
        let pooled = cfa((training[0] + training[1]) * 0.5, true)?;
        let separate = [cfa(training[0], true)?, cfa(training[1], true)?];
        Ok::<_, &'static str>((pooled, separate))
    })();
    let abstention = fit.as_ref().err().copied();
    let fitted = fit.ok();
    GroupComparison {
        seed,
        simulated_loading_shift: shift,
        pooled_holdout_residual: fitted.map(|(pooled, _)| {
            holdout.map(|group| residual(group, covariance(pooled.0, pooled.1)))
        }),
        separate_holdout_residual: fitted.map(|(_, separate)| {
            std::array::from_fn(|i| residual(holdout[i], covariance(separate[i].0, separate[i].1)))
        }),
        estimated_loading_shift: fitted
            .map(|(_, separate)| separate[1].0[(2, 0)] - separate[0].0[(2, 0)]),
        abstention,
    }
}

pub(super) fn compare_measurement() -> Vec<GroupComparison> {
    [46_021, 46_032]
        .into_iter()
        .flat_map(|seed| [0.0, 0.25].map(|shift| compare_groups(seed, shift)))
        .collect()
}

const SEM_INDICATORS: usize = 9;
type SemCovariance = nalgebra::SMatrix<f64, SEM_INDICATORS, SEM_INDICATORS>;

#[derive(Serialize)]
pub(super) struct StructuralTrial {
    seed: u64,
    simulated_direct_path: f64,
    train: [[f64; SEM_INDICATORS]; SEM_INDICATORS],
    holdout: [[f64; SEM_INDICATORS]; SEM_INDICATORS],
    fit: Option<StructuralFit>,
    abstention: Option<&'static str>,
}

#[derive(Serialize)]
struct StructuralFit {
    paths: [f64; 3],
    chain_holdout_rmse: f64,
    direct_holdout_rmse: f64,
}

fn structural_data(seed: u64, n: usize, direct: f64) -> SemCovariance {
    let mut rng = SyntheticRandom(seed);
    let mut mean = SVector::<f64, SEM_INDICATORS>::zeros();
    let mut second = SemCovariance::zeros();
    for _ in 0..n {
        let a = rng.normal();
        let b = 0.55 * a + 0.835 * rng.normal();
        let c = direct * a + 0.50 * b + 0.73 * rng.normal();
        let factors = [a, b, c];
        let row =
            SVector::<f64, SEM_INDICATORS>::from_fn(|i, _| factors[i / 3] + 0.65 * rng.normal());
        mean += row;
        second += row * row.transpose();
    }
    mean /= n as f64;
    second / n as f64 - mean * mean.transpose()
}

fn structural_fit(
    train: SemCovariance,
    holdout: SemCovariance,
) -> Result<StructuralFit, &'static str> {
    // Three independent readouts per factor anchored at unit loading.
    // Off-diagonal covariance identifies latent covariance free of diagonal error.
    let latent = nalgebra::Matrix3::<f64>::from_fn(|i, j| {
        let pairs = (0..3)
            .flat_map(|a| (0..3).map(move |b| (a, b)))
            .filter(|(a, b)| i != j || a != b);
        pairs
            .map(|(a, b)| train[(3 * i + a, 3 * j + b)])
            .sum::<f64>()
            / if i == j { 6.0 } else { 9.0 }
    });
    if latent.symmetric_eigen().eigenvalues.min() < 0.03
        || (0..SEM_INDICATORS).any(|i| train[(i, i)] <= latent[(i / 3, i / 3)])
    {
        return Err("variancia_ou_identificacao_insuficiente");
    }
    let predictors = latent.fixed_view::<2, 2>(0, 0).into_owned();
    let coefficients = predictors
        .cholesky()
        .ok_or("preditores_colineares")?
        .solve(&latent.fixed_view::<2, 1>(0, 2).into_owned());
    let mut chain = latent;
    chain[(0, 2)] = latent[(0, 1)] * latent[(1, 2)] / latent[(1, 1)];
    chain[(2, 0)] = chain[(0, 2)];
    let error = |covariance: nalgebra::Matrix3<f64>| {
        let sum = (0..SEM_INDICATORS)
            .flat_map(|i| (0..i).map(move |j| (i, j)))
            .map(|(i, j)| (holdout[(i, j)] - covariance[(i / 3, j / 3)]).powi(2))
            .sum::<f64>();
        (sum / 36.0).sqrt()
    };
    Ok(StructuralFit {
        paths: [
            latent[(0, 1)] / latent[(0, 0)],
            coefficients[1],
            coefficients[0],
        ],
        chain_holdout_rmse: error(chain),
        direct_holdout_rmse: error(latent),
    })
}

pub(super) fn structural_trials() -> Vec<StructuralTrial> {
    [71_025, 71_084]
        .into_iter()
        .flat_map(|seed| {
            [0.0, 0.28].map(|direct| {
                let train = structural_data(seed, 2600, direct);
                let holdout = structural_data(seed + 9000, 1600, direct);
                let result = structural_fit(train, holdout);
                let abstention = result.as_ref().err().copied();
                StructuralTrial {
                    seed,
                    simulated_direct_path: direct,
                    train: std::array::from_fn(|i| std::array::from_fn(|j| train[(i, j)])),
                    holdout: std::array::from_fn(|i| std::array::from_fn(|j| holdout[(i, j)])),
                    fit: result.ok(),
                    abstention,
                }
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn anchored_sem_recovers_paths_and_abstains_on_singular_readouts() {
        for run in structural_trials() {
            let fit = run.fit.unwrap();
            for (path, truth) in fit
                .paths
                .into_iter()
                .zip([0.55, 0.5, run.simulated_direct_path])
            {
                assert!((path - truth).abs() < 0.09);
            }
            if run.simulated_direct_path > 0.0 {
                assert!(fit.direct_holdout_rmse < fit.chain_holdout_rmse);
            }
        }
        assert!(structural_fit(SemCovariance::zeros(), SemCovariance::zeros()).is_err());
    }

    #[test]
    fn anchored_metric_comparison_recovers_loading_shift() {
        for run in compare_measurement() {
            let shift = run.estimated_loading_shift.unwrap();
            assert!((shift - run.simulated_loading_shift).abs() < 0.1);
            if run.simulated_loading_shift != 0.0 {
                assert!(
                    run.separate_holdout_residual.unwrap().iter().sum::<f64>()
                        < run.pooled_holdout_residual.unwrap().iter().sum::<f64>()
                );
            }
        }
    }

    #[test]
    fn continuous_factor_models_recover_correlated_structure_and_preserve_rotation() {
        let data = trial();
        let best = &data.models[2];
        assert!((best.factor_correlation.unwrap() - RHO).abs() < 0.10);
        let a = best.loadings.unwrap();
        assert!(a[3][1] > 0.12 && a[7][0] < -0.12);
        assert!(best.holdout_residual < data.models[1].holdout_residual);
        let rotated = data.models[0].loadings.unwrap();
        let a = Loadings::from_fn(|i, j| rotated[i][j]);
        let rotation = Matrix2::new(0.6, -0.8, 0.8, 0.6);
        assert!((covariance(a * rotation, 0.0) - covariance(a, 0.0)).amax() < 1e-12);
        assert!(efa(Correlation::zeros()).is_err());
    }
}
