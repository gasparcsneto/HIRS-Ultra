//! One-factor omega on a separate, strictly synthetic continuous-item design.
use std::array;

use nalgebra::{SMatrix, SVector};
use serde::Serialize;

use super::SyntheticRandom;

const ITEMS: usize = 5;
const TRAIN: usize = 2_000;
const SIMULATED_LOADINGS: [f64; ITEMS] = [0.47, 0.61, 0.72, 0.81, 0.88];
type Correlation = SMatrix<f64, ITEMS, ITEMS>;
type Loadings = SVector<f64, ITEMS>;

#[derive(Serialize)]
pub(super) struct Omega {
    loadings: [f64; ITEMS],
    coefficient: f64,
    off_diagonal_rms: f64,
}

fn omega(correlation: Correlation) -> Option<Omega> {
    let inverse = correlation.try_inverse()?;
    let mut reduced = correlation;
    for i in 0..ITEMS {
        reduced[(i, i)] = 1.0 - 1.0 / inverse[(i, i)];
    }
    for _ in 0..250 {
        let eigen = reduced.symmetric_eigen();
        let (index, value) = eigen
            .eigenvalues
            .iter()
            .copied()
            .enumerate()
            .max_by(|(_, a), (_, b)| a.total_cmp(b))?;
        if !value.is_finite() || value <= 0.0 {
            return None;
        }
        let mut loading = eigen.eigenvectors.column(index).into_owned() * value.sqrt();
        if loading[0] < 0.0 {
            loading = -loading;
        }
        let change = (reduced.diagonal() - loading.map(|item| item * item)).amax();
        if change < 1e-9 {
            if loading.iter().any(|item| !(0.0..1.0).contains(item)) {
                return None;
            }
            let off_diagonal_rms = (correlation - loading * loading.transpose())
                .map_with_location(|i, j, value| if i == j { 0.0 } else { value * value })
                .sum()
                / (ITEMS * (ITEMS - 1)) as f64;
            // In this experiment a poorly reproduced correlation matrix is an abstention.
            if off_diagonal_rms.sqrt() > 0.08 {
                return None;
            }
            let common = loading.sum().powi(2);
            let specific = ITEMS as f64 - loading.norm_squared();
            return Some(Omega {
                loadings: array::from_fn(|i| loading[i]),
                coefficient: common / (common + specific),
                off_diagonal_rms: off_diagonal_rms.sqrt(),
            });
        }
        reduced.set_diagonal(&loading.map(|item| item * item));
    }
    None
}

fn simulated_correlation(seed: u64) -> Correlation {
    let mut rng = SyntheticRandom(seed);
    let truth = Loadings::from(SIMULATED_LOADINGS);
    let noise = truth.map(|item| (1.0 - item.powi(2)).sqrt());
    let rows: Vec<_> = (0..TRAIN)
        .map(|_| {
            let common = rng.normal();
            let residual = Loadings::from_fn(|_, _| rng.normal());
            common * truth + noise.component_mul(&residual)
        })
        .collect();
    let mean = rows.iter().sum::<Loadings>() / TRAIN as f64;
    let covariance = rows
        .iter()
        .map(|row| {
            let centered = row - mean;
            centered * centered.transpose()
        })
        .sum::<Correlation>()
        / (TRAIN - 1) as f64;
    let sd = covariance.diagonal().map(f64::sqrt);
    Correlation::from_fn(|i, j| covariance[(i, j)] / (sd[i] * sd[j]))
}

#[derive(Serialize)]
pub(super) struct OmegaTrial {
    pub(super) seed: u64,
    estimate: Option<Omega>,
}

pub(super) fn trials() -> Vec<OmegaTrial> {
    [29, 31, 85, 177]
        .into_iter()
        .map(|seed| OmegaTrial {
            seed,
            estimate: omega(simulated_correlation(seed + 5_000)),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn omega_recovers_congeneric_population_and_abstains_for_degenerate_matrix() {
        let truth = Loadings::from(SIMULATED_LOADINGS);
        let mut population = truth * truth.transpose();
        population.set_diagonal(&Loadings::repeat(1.0));
        let expected =
            truth.sum().powi(2) / (truth.sum().powi(2) + (ITEMS as f64 - truth.norm_squared()));
        let fitted = omega(population).unwrap();
        assert!((fitted.coefficient - expected).abs() < 1e-8);
        assert!(fitted.off_diagonal_rms < 1e-8);
        assert!(omega(Correlation::repeat(1.0)).is_none());
        for trial in trials() {
            assert!(
                (trial.estimate.unwrap().coefficient - expected).abs() < 0.03,
                "{}",
                trial.seed
            );
        }
    }
}
