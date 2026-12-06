//! Operational planning from authorized counts, without reading content or scores.
use rusqlite::{TransactionBehavior, params};
use serde::{Deserialize, Serialize};

use super::{Store, StoreError, evidence, personal};

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "snake_case")]
enum Kind {
    Autorreflexao,
    Observacao,
    Experimento,
}

impl Kind {
    fn as_str(self) -> &'static str {
        match self {
            Self::Autorreflexao => "autorreflexao",
            Self::Observacao => "observacao",
            Self::Experimento => "experimento",
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Preferences {
    priority: Option<Kind>,
    minutes: u16,
    effort: u16,
    node_id: Option<String>,
}

#[derive(Serialize)]
struct Coverage {
    kind: Kind,
    completed: u32,
    planned: u32,
    stopped: u32,
    notebook_entries: u32,
}

#[derive(Serialize)]
struct Proposal {
    kind: Kind,
    minutes: u16,
    effort: u16,
    declared_priority: bool,
    utility: f64,
    rationale: &'static str,
}

#[derive(Serialize)]
pub struct Report {
    version: &'static str,
    planning_basis: &'static str,
    coverage: Vec<Coverage>,
    proposal: Option<Proposal>,
    focus: Option<evidence::Focus>,
    candidate_indicators: Vec<evidence::StudyNode>,
    expected_information_gain: Option<f64>,
}

pub(super) fn valid_budget(minutes: u16, effort: u16) -> bool {
    (1..=120).contains(&minutes) && (1..=10).contains(&effort)
}

pub(super) fn fits_budget(
    minutes: u16,
    effort: u16,
    available_minutes: u16,
    available_effort: u16,
) -> bool {
    minutes <= available_minutes && effort <= available_effort
}

impl Store {
    pub fn plan_from_history(&mut self, preferences: Preferences) -> Result<Report, StoreError> {
        if !valid_budget(preferences.minutes, preferences.effort) {
            return Err(StoreError::InvalidSubmission);
        }
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Deferred)?;
        let profile = personal::profile(&tx)?
            .filter(|p| p.active)
            .ok_or(StoreError::ConsentRequired)?;
        let focus = preferences
            .node_id
            .map(|id| evidence::focus(&tx, id, &profile))
            .transpose()?;
        let candidate_indicators = focus
            .as_ref()
            .and_then(|focus| evidence::node(&focus.node_id, None))
            .map_or_else(Vec::new, evidence::observable_candidates);
        let observation_rationale = focus.as_ref().and_then(|selected| {
            if selected.links == 0 {
                Some("lacuna_de_evidencia")
            } else if selected.contrary > 0 || selected.inconclusive > 0 {
                Some("interpretacao_em_aberto")
            } else if selected.methods < 2 {
                Some("baixa_diversidade_de_metodos")
            } else if selected.contexts < 2 {
                Some("baixa_diversidade_de_contextos")
            } else {
                None
            }
        });
        let recorded = tx.query_row(
            "SELECT count(*) FROM personal_entries WHERE profile_id=1",
            [],
            |row| row.get::<_, u32>(0),
        )?;
        let mut coverage = Vec::new();
        let mut proposal: Option<Proposal> = None;
        for (kind, time, effort) in [
            (Kind::Autorreflexao, 5, 1),
            (Kind::Observacao, 8, 2),
            (Kind::Experimento, 12, 3),
        ] {
            let (completed, planned, stopped) = tx.query_row(
                "SELECT count(*) FILTER (WHERE status='encerrada'),
                count(*) FILTER (WHERE status='planejada' AND stopped IS NULL),
                count(*) FILTER (WHERE stopped IS NOT NULL)
                FROM research_sessions WHERE profile_id=1 AND kind=?",
                params![kind.as_str()],
                |row| {
                    Ok((
                        row.get::<_, u32>(0)?,
                        row.get::<_, u32>(1)?,
                        row.get::<_, u32>(2)?,
                    ))
                },
            )?;
            let notebook_entries = if kind == Kind::Autorreflexao {
                recorded
            } else {
                0
            };
            coverage.push(Coverage {
                kind,
                completed,
                planned,
                stopped,
                notebook_entries,
            });
            if !fits_budget(time, effort, preferences.minutes, preferences.effort) || planned > 0 {
                continue;
            }
            let preferred = preferences.priority == Some(kind);
            let focused_observation = (preferences.priority.is_none() && kind == Kind::Observacao)
                .then_some(observation_rationale)
                .flatten();
            let (weight, rationale) = if preferred {
                (2.0, "prioridade_declarada")
            } else if let Some(reason) = focused_observation {
                (1.4, reason)
            } else {
                (1.0, "historico_e_orcamento")
            };
            let utility = weight
                / (1.0 + f64::from(completed) + f64::from(notebook_entries) + f64::from(stopped))
                - 0.025 * f64::from(time)
                - 0.035 * f64::from(effort);
            if utility > proposal.as_ref().map_or(0.0, |value| value.utility) {
                proposal = Some(Proposal {
                    kind,
                    minutes: time,
                    effort,
                    declared_priority: preferred,
                    utility,
                    rationale,
                });
            }
        }
        tx.commit()?;
        Ok(Report {
            version: "1.3.0",
            planning_basis: if focus.is_some() {
                "cobertura_operacional_e_lacunas_declaradas"
            } else {
                "cobertura_operacional"
            },
            coverage,
            proposal,
            focus,
            candidate_indicators,
            expected_information_gain: None,
        })
    }
}
