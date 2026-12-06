//! Within-person contrasts using identical abilities and latent item responses.
use std::array;

use serde::Serialize;

pub(super) struct Outcome<const N: usize> {
    pub covered: [bool; N],
    pub squared_error: [f64; N],
    pub posterior_sd: [f64; N],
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

const NOMINAL_COVERAGE: f64 = 0.90;

#[derive(Serialize)]
pub(super) struct Frontier<S> {
    nominal_coverage: f64,
    points: Vec<Point<S>>,
}

#[derive(Serialize)]
struct Point<S> {
    strategy: S,
    minimum_marginal_coverage: f64,
    minimum_tail_coverage: Option<f64>,
    tail_people: usize,
    content_coverage: f64,
    maximum_exposure: f64,
    mean_items: f64,
    mean_squared_error: f64,
    mean_posterior_variance: f64,
    nondominated: bool,
    meets_nominal: bool,
}

impl<S> Point<S> {
    fn objectives(&self) -> [f64; 7] {
        [
            1.0 - self.minimum_marginal_coverage,
            self.minimum_tail_coverage
                .map_or(f64::INFINITY, |coverage| 1.0 - coverage),
            1.0 - self.content_coverage,
            self.maximum_exposure,
            self.mean_items,
            self.mean_squared_error,
            self.mean_posterior_variance,
        ]
    }
}

fn dominates(candidate: &[f64], reference: &[f64]) -> bool {
    candidate
        .iter()
        .zip(reference)
        .all(|(left, right)| left <= right)
        && candidate
            .iter()
            .zip(reference)
            .any(|(left, right)| left < right)
}

pub(super) fn frontier<'a, S, const N: usize>(
    data: impl Iterator<Item = (S, &'a [Outcome<N>], f64)>,
) -> Frontier<S> {
    let mut points: Vec<_> = data
        .map(|(strategy, people, exposed)| {
            assert!(!people.is_empty());
            let all_count = people.len();
            let tail_count = people.iter().filter(|person| person.tail).count();
            let coverage = |tails_only: bool, size: usize| {
                (0..N)
                    .map(|dimension| {
                        people
                            .iter()
                            .filter(|p| (!tails_only || p.tail) && p.covered[dimension])
                            .count() as f64
                            / size as f64
                    })
                    .fold(1.0, f64::min)
            };
            let marginal = coverage(false, all_count);
            let tails = (tail_count > 0).then(|| coverage(true, tail_count));
            let content = people.iter().filter(|p| p.content).count() as f64 / all_count as f64;
            Point {
                strategy,
                minimum_marginal_coverage: marginal,
                minimum_tail_coverage: tails,
                tail_people: tail_count,
                content_coverage: content,
                maximum_exposure: exposed,
                mean_items: people.iter().map(|p| p.items).sum::<usize>() as f64 / all_count as f64,
                mean_squared_error: people.iter().flat_map(|p| p.squared_error).sum::<f64>()
                    / (all_count * N) as f64,
                mean_posterior_variance: people
                    .iter()
                    .flat_map(|p| p.posterior_sd)
                    .map(|x| x * x)
                    .sum::<f64>()
                    / (all_count * N) as f64,
                nondominated: false,
                meets_nominal: marginal >= NOMINAL_COVERAGE
                    && tails.is_some_and(|x| x >= NOMINAL_COVERAGE)
                    && content == 1.0,
            }
        })
        .collect();
    let metrics: Vec<_> = points.iter().map(Point::objectives).collect();
    for (point, objective) in points.iter_mut().zip(&metrics) {
        point.nondominated = !metrics.iter().any(|other| dominates(other, objective));
    }
    Frontier {
        nominal_coverage: NOMINAL_COVERAGE,
        points,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exposure_improvement_alone_does_not_establish_coverage_or_dominance() {
        let make = |hit| Outcome {
            covered: [hit],
            squared_error: [1.0],
            posterior_sd: [0.5],
            items: 5,
            content: true,
            tail: true,
        };
        let good = [make(true), make(true)];
        let bad = [make(false), make(true)];
        let report = frontier(
            [
                ("referencia", good.as_slice(), 0.7),
                ("menor_exposicao", bad.as_slice(), 0.5),
                ("dominada", bad.as_slice(), 0.9),
            ]
            .into_iter(),
        );
        assert!(report.points[0].meets_nominal && report.points[0].nondominated);
        assert!(!report.points[1].meets_nominal && report.points[1].nondominated);
        assert!(!report.points[2].nondominated);
    }

    #[test]
    fn paired_difference_uses_only_discordant_hits_to_estimate_variance() {
        let make = |covered, tail| Outcome {
            covered: [covered],
            squared_error: [1.0],
            posterior_sd: [0.5],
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
