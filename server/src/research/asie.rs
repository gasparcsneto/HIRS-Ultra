//! Synthetic design selection with an exact search over a small, fixed slate.
use std::sync::LazyLock;

use serde::Serialize;

const VARIANCE: [f64; 2] = [1.8, 0.9];

#[derive(Clone, Copy, Serialize)]
struct Activity {
    id: &'static str,
    category: &'static str,
    minutes: u16,
    effort: u16,
    precision: [f64; 2],
    quality: f64,
    available: bool,
    authorized: bool,
}

const ACTIVITIES: [Activity; 5] = [
    Activity {
        id: "registro_contextual",
        category: "autorreflexao",
        minutes: 5,
        effort: 1,
        precision: [0.5, 0.0],
        quality: 0.7,
        available: true,
        authorized: true,
    },
    Activity {
        id: "observacao_repetida",
        category: "observacao",
        minutes: 8,
        effort: 2,
        precision: [1.1, 0.2],
        quality: 0.8,
        available: true,
        authorized: true,
    },
    Activity {
        id: "alternancia_sintetica",
        category: "experimento",
        minutes: 10,
        effort: 3,
        precision: [0.0, 1.7],
        quality: 0.85,
        available: true,
        authorized: true,
    },
    Activity {
        id: "instrumento_restrito",
        category: "teste_privativo",
        minutes: 3,
        effort: 1,
        precision: [20.0, 20.0],
        quality: 1.0,
        available: true,
        authorized: false,
    },
    Activity {
        id: "instrumento_indisponivel",
        category: "instrumento_de_pesquisa",
        minutes: 4,
        effort: 1,
        precision: [20.0, 20.0],
        quality: 1.0,
        available: false,
        authorized: true,
    },
];

#[derive(Serialize)]
struct Scenario {
    id: &'static str,
    budget_minutes: u16,
    max_effort: u16,
    priorities: [f64; 2],
    prior_variance: [f64; 2],
    selected: Vec<&'static str>,
    minutes: u16,
    effort: u16,
    expected_gain_nats: f64,
    utility: f64,
    posterior_variance: [f64; 2],
    decision: &'static str,
    stop_criteria: [&'static str; 3],
}

fn plan(
    id: &'static str,
    budget_minutes: u16,
    max_effort: u16,
    priorities: [f64; 2],
    variance: [f64; 2],
    activities: &[Activity],
) -> Scenario {
    let mut best = Scenario {
        id,
        budget_minutes,
        max_effort,
        priorities,
        prior_variance: variance,
        selected: Vec::new(),
        minutes: 0,
        effort: 0,
        expected_gain_nats: 0.0,
        utility: 0.0,
        posterior_variance: variance,
        decision: "abstencao_sem_atividade_util",
        stop_criteria: [
            "pedido_do_participante",
            "limite_de_tempo_ou_esforco",
            "perda_de_elegibilidade",
        ],
    };
    for subset in 1..(1 << activities.len()) {
        let mut minutes = 0;
        let mut effort = 0;
        let mut precision = [0.0; 2];
        let mut selected = Vec::new();
        for (_, activity) in activities
            .iter()
            .enumerate()
            .filter(|(index, _)| subset & (1 << index) != 0)
        {
            if !activity.available || !activity.authorized {
                selected.clear();
                break;
            }
            selected.push(activity.id);
            minutes += activity.minutes;
            effort += activity.effort;
            for (total, signal) in precision.iter_mut().zip(activity.precision) {
                *total += signal * activity.quality;
            }
        }
        if selected.is_empty() || minutes > budget_minutes || effort > max_effort {
            continue;
        }
        let gain: [f64; 2] = std::array::from_fn(|i| 0.5 * (variance[i] * precision[i]).ln_1p());
        let utility = (0..2).map(|i| priorities[i] * gain[i]).sum::<f64>()
            - 0.012 * f64::from(minutes)
            - 0.016 * f64::from(effort).powi(2);
        if utility > best.utility {
            best.selected = selected;
            best.minutes = minutes;
            best.effort = effort;
            best.expected_gain_nats = gain.iter().sum();
            best.utility = utility;
            best.posterior_variance =
                std::array::from_fn(|i| (1.0 / variance[i] + precision[i]).recip());
            best.decision = "plano_sintetico";
        }
    }
    best
}

#[derive(Serialize)]
pub struct Report {
    version: &'static str,
    evidence_type: &'static str,
    dimensions: [&'static str; 2],
    prior_variance: [f64; 2],
    activities: [Activity; 5],
    scenarios: [Scenario; 4],
}

pub static REPORT: LazyLock<Report> = LazyLock::new(|| {
    let first = plan("preferencia_a", 10, 3, [1.0, 0.2], VARIANCE, &ACTIVITIES);
    let remaining = ACTIVITIES.map(|mut activity| {
        activity.available &= !first.selected.contains(&activity.id);
        activity
    });
    let next = plan(
        "apos_observacao",
        10,
        3,
        [1.0, 1.0],
        first.posterior_variance,
        &remaining,
    );
    Report {
        version: "1.1.0",
        evidence_type: "simulacao",
        dimensions: ["sinal_a", "sinal_b"],
        prior_variance: VARIANCE,
        activities: ACTIVITIES,
        scenarios: [
            first,
            plan("preferencia_b", 10, 3, [0.2, 1.0], VARIANCE, &ACTIVITIES),
            plan(
                "tempo_insuficiente",
                4,
                1,
                [1.0, 1.0],
                VARIANCE,
                &ACTIVITIES,
            ),
            next,
        ],
    }
});

#[cfg(test)]
mod tests {
    use super::*;
    use nalgebra::{Matrix2, Vector2};

    const TEST_PRIOR: [f64; 2] = [1.0, 1.0];
    const TEST_PRIORITIES: [f64; 2] = [1.0, 0.0];
    const PAIRS: [(usize, usize, &str); 3] = [(0, 1, "ab"), (0, 2, "ac"), (1, 2, "bc")];

    #[derive(Clone, Copy)]
    struct KnownNoise {
        variances: [f64; 3],
        covariances: [f64; 3],
    }

    const INDEPENDENT: KnownNoise = KnownNoise {
        variances: [0.25, 0.25, 0.5],
        covariances: [0.0; 3],
    };
    const SHARED_ERROR: KnownNoise = KnownNoise {
        covariances: [0.2, 0.0, 0.0],
        ..INDEPENDENT
    };
    const LATER_OCCASION: KnownNoise = KnownNoise {
        variances: [0.25, 0.75, 0.5],
        ..INDEPENDENT
    };

    fn small_design_bank() -> [Activity; 3] {
        std::array::from_fn(|index| Activity {
            id: ["a", "b", "c"][index],
            category: "observacao",
            minutes: 5,
            effort: 1,
            precision: [INDEPENDENT.variances[index].recip(), 0.0],
            quality: 1.0,
            available: true,
            authorized: true,
        })
    }

    fn pair_precision(noise: KnownNoise, pair: usize) -> Option<f64> {
        let (left, right, _) = PAIRS[pair];
        let covariance = noise.covariances[pair];
        let matrix = Matrix2::new(
            noise.variances[left],
            covariance,
            covariance,
            noise.variances[right],
        );
        if !matrix.iter().all(|value| value.is_finite()) {
            return None;
        }
        let ones = Vector2::repeat(1.0);
        let precision = ones.dot(&matrix.cholesky()?.solve(&ones));
        (precision.is_finite() && precision > 0.0).then_some(precision)
    }

    fn best_known_design(
        candidates: [Activity; 3],
        noise: Option<KnownNoise>,
        minutes: u16,
        effort: u16,
    ) -> Option<Scenario> {
        let noise = noise?;
        let evaluate = |design| {
            plan(
                "ruido_conhecido",
                minutes,
                effort,
                TEST_PRIORITIES,
                TEST_PRIOR,
                design,
            )
        };
        let mut alternatives = Vec::from(candidates);
        for (candidate, variance) in alternatives.iter_mut().zip(noise.variances) {
            if !variance.is_finite() || variance <= 0.0 {
                return None;
            }
            candidate.precision[0] = variance.recip();
        }
        for (index, (left, right, id)) in PAIRS.into_iter().enumerate() {
            let a = candidates[left];
            let b = candidates[right];
            alternatives.push(Activity {
                id,
                minutes: a.minutes + b.minutes,
                effort: a.effort + b.effort,
                precision: [pair_precision(noise, index)?, 0.0],
                available: a.available && b.available,
                authorized: a.authorized && b.authorized,
                ..a
            });
        }
        // Each aggregate is one entire design. Reuse the ASIE utility and constraints
        // without offering combinations of already enumerated alternatives.
        let mut best = evaluate(&[]);
        for design in &alternatives {
            let proposed = evaluate(std::slice::from_ref(design));
            if proposed.utility > best.utility {
                best = proposed;
            }
        }
        Some(best)
    }

    #[test]
    fn joint_noise_and_occasion_change_the_synthetic_choice() {
        let bank = small_design_bank();
        let baseline = plan("independente", 10, 2, TEST_PRIORITIES, TEST_PRIOR, &bank);
        assert_eq!(baseline.selected, ["a", "b"]);
        for (noise, choice, expected_posteriors) in [
            (INDEPENDENT, "ab", [1.0 / 9.0, 1.0 / 7.0, 1.0 / 7.0]),
            (SHARED_ERROR, "ac", [9.0 / 49.0, 1.0 / 7.0, 1.0 / 7.0]),
            (LATER_OCCASION, "ac", [3.0 / 19.0, 1.0 / 7.0, 3.0 / 13.0]),
        ] {
            for (index, expected) in expected_posteriors.into_iter().enumerate() {
                // Fractions are from the closed-form inverse of each 2x2 noise matrix.
                let posterior = (1.0 + pair_precision(noise, index).unwrap()).recip();
                assert!((posterior - expected).abs() < 1e-12);
            }
            let design = best_known_design(bank, Some(noise), 10, 2).unwrap();
            let choice_index = PAIRS.iter().position(|&(_, _, id)| id == choice).unwrap();
            assert_eq!(design.selected, [choice]);
            assert_eq!((design.minutes, design.effort), (10, 2));
            assert!(
                (design.posterior_variance[0] - expected_posteriors[choice_index]).abs() < 1e-12
            );
            assert_eq!(design.posterior_variance[1], TEST_PRIOR[1]);
            assert!(
                (design.expected_gain_nats - 0.5 * (1.0 / expected_posteriors[choice_index]).ln())
                    .abs()
                    < 1e-12
            );
            if choice == "ab" {
                assert!((baseline.utility - design.utility).abs() < 1e-12);
                assert!(
                    (baseline.posterior_variance[0] - design.posterior_variance[0]).abs() < 1e-12
                );
            } else {
                assert!(design.posterior_variance[0] < expected_posteriors[0]);
            }
        }
    }

    #[test]
    fn unknown_noise_abstains_and_known_noise_preserves_design_constraints() {
        let mut bank = small_design_bank();
        let empty = best_known_design(bank, Some(INDEPENDENT), 4, 2).unwrap();
        assert!(empty.selected.is_empty());
        assert_eq!(empty.posterior_variance, TEST_PRIOR);
        assert!(best_known_design(bank, None, 10, 2).is_none());
        let singular = KnownNoise {
            covariances: [0.25, 0.0, 0.0],
            ..INDEPENDENT
        };
        assert!(best_known_design(bank, Some(singular), 10, 2).is_none());

        bank[1].authorized = false;
        bank[2].available = false;
        let eligible = best_known_design(bank, Some(SHARED_ERROR), 10, 2).unwrap();
        assert_eq!(eligible.selected, ["a"]);
        assert_eq!((eligible.minutes, eligible.effort), (5, 1));
        let effort_limited =
            best_known_design(small_design_bank(), Some(SHARED_ERROR), 10, 1).unwrap();
        assert_eq!(effort_limited.selected, ["a"]);
    }

    #[test]
    fn preferences_change_design_and_constraints_precede_utility() {
        let [first, second, limited, next] = &REPORT.scenarios;
        assert_eq!(first.selected, ["observacao_repetida"]);
        assert_eq!(second.selected, ["alternancia_sintetica"]);
        assert_eq!(limited.decision, "abstencao_sem_atividade_util");
        assert_eq!(limited.posterior_variance, VARIANCE);
        assert_eq!(next.prior_variance, first.posterior_variance);
        assert!(
            !next.selected.is_empty()
                && next.selected.iter().all(|id| !first.selected.contains(id))
        );
        for scenario in &REPORT.scenarios {
            assert!(
                scenario.minutes <= scenario.budget_minutes
                    && scenario.effort <= scenario.max_effort
            );
            assert!(scenario.selected.iter().all(|id| {
                ACTIVITIES
                    .iter()
                    .any(|a| a.id == *id && a.authorized && a.available)
            }));
            let entropy_change = scenario
                .prior_variance
                .iter()
                .zip(scenario.posterior_variance)
                .map(|(prior, posterior)| 0.5 * (prior / posterior).ln())
                .sum::<f64>();
            assert!((scenario.expected_gain_nats - entropy_change).abs() < 1e-12);
        }
    }
}
