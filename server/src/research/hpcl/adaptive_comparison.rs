//! Within-person contrasts using identical abilities and latent item responses.
use std::array;

use serde::Serialize;

pub(super) struct Outcome<const N: usize> {
    pub covered: [bool; N],
    pub squared_error: [f64; N],
    pub items: usize,
    pub content: bool,
    pub tail: bool,
}

#[derive(Serialize)]
struct Difference {
    mean: f64,
    mc_se: Option<f64>,
}

fn difference(values: impl Iterator<Item = f64>) -> Difference {
    let values: Vec<_> = values.collect();
    let n = values.len() as f64;
    let mean = values.iter().sum::<f64>() / n;
    let mc_se = (n > 1.0).then(|| {
        let squares = values
            .into_iter()
            .map(|value| (value - mean).powi(2))
            .sum::<f64>();
        (squares / (n * (n - 1.0))).sqrt()
    });
    Difference { mean, mc_se }
}

#[derive(Serialize)]
struct Region {
    people: usize,
    coverage: Vec<Difference>,
    squared_error: Vec<Difference>,
    items: Difference,
    content: Difference,
}

fn region<const N: usize>(pairs: &[(&Outcome<N>, &Outcome<N>)]) -> Option<Region> {
    if pairs.is_empty() {
        return None;
    }
    let indicators = |value: bool| f64::from(u8::from(value));
    Some(Region {
        people: pairs.len(),
        coverage: Vec::from(array::from_fn::<_, N, _>(|i| {
            difference(
                pairs
                    .iter()
                    .map(|(a, b)| indicators(a.covered[i]) - indicators(b.covered[i])),
            )
        })),
        squared_error: Vec::from(array::from_fn::<_, N, _>(|i| {
            difference(
                pairs
                    .iter()
                    .map(|(a, b)| a.squared_error[i] - b.squared_error[i]),
            )
        })),
        items: difference(pairs.iter().map(|(a, b)| a.items as f64 - b.items as f64)),
        content: difference(
            pairs
                .iter()
                .map(|(a, b)| indicators(a.content) - indicators(b.content)),
        ),
    })
}

#[derive(Serialize)]
pub(super) struct Paired<S, const N: usize> {
    candidate: S,
    reference: S,
    all: Option<Region>,
    central: Option<Region>,
    tails: Option<Region>,
    max_exposure_difference: f64,
}

pub(super) fn compare<S, const N: usize>(
    candidate: S,
    reference: S,
    a: &[Outcome<N>],
    b: &[Outcome<N>],
    max_exposure_difference: f64,
) -> Paired<S, N> {
    assert_eq!(a.len(), b.len());
    let all: Vec<_> = a.iter().zip(b).collect();
    assert!(all.iter().all(|(x, y)| x.tail == y.tail));
    let (tails, central): (Vec<_>, Vec<_>) = all.iter().copied().partition(|(x, _)| x.tail);
    Paired {
        candidate,
        reference,
        all: region(&all),
        central: region(&central),
        tails: region(&tails),
        max_exposure_difference,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paired_difference_uses_only_discordant_hits_to_estimate_variance() {
        let make = |covered, tail| Outcome {
            covered: [covered],
            squared_error: [1.0],
            items: 6,
            content: true,
            tail,
        };
        let a = [make(true, false), make(false, true), make(true, false)];
        let b = [make(false, false), make(true, true), make(true, false)];
        let comparison = compare("a", "b", &a, &b, -0.2);
        let summary = comparison.all.unwrap();
        assert_eq!(summary.coverage[0].mean, 0.0);
        assert_eq!(summary.coverage[0].mc_se, Some((1.0_f64 / 3.0).sqrt()));
        assert_eq!(comparison.tails.unwrap().coverage[0].mc_se, None);
        assert_eq!(summary.items.mean, 0.0);
    }
}
