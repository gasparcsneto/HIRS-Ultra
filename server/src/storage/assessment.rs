//! Local HMAA plans, activity receipts, and descriptive evidence reuse.
use std::collections::{BTreeMap, BTreeSet};

use jiff::{
    Timestamp,
    civil::DateTime,
    tz::{self, TimeZone},
};
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::{Store, StoreError, digital, evidence, personal, planning};
use crate::research::hmaa::{
    ACTIVITIES, Activity, INDEX, LEVELS, Level, Method, Protocol, activity,
};

use crate::research::hmaa::cognitive;

const VERSION: &str = "1.10.0";
const EXPERIMENT_KEY: &str = "observacao_experimental";
const MAX_ANSWER_BYTES: usize = 640;

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum Purpose {
    Explorar,
    Acompanhar,
    Estudar,
}

#[derive(Clone, Copy, Default, Deserialize, PartialEq, Serialize)]
#[serde(tag = "mode", rename_all = "snake_case", deny_unknown_fields)]
enum Temporality {
    #[default]
    Pontual,
    Longitudinal {
        interval_days: u16,
    },
    Transcontextual,
    Multimetodo,
}

fn all_methods() -> BTreeSet<Method> {
    BTreeSet::from(Method::ALL)
}

impl Purpose {
    fn name(self) -> &'static str {
        match self {
            Self::Explorar => "explorar",
            Self::Acompanhar => "acompanhar",
            Self::Estudar => "estudar",
        }
    }
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Settings {
    level: u8,
    overrides: BTreeMap<String, u8>,
    minutes: u16,
    effort: u16,
    fatigue: u8,
    purpose: Purpose,
    #[serde(default)]
    objective: String,
    focus: Option<String>,
    #[serde(default = "all_methods")]
    methods: BTreeSet<Method>,
    #[serde(default)]
    temporality: Temporality,
    #[serde(default)]
    context: Option<digital::Context>,
    #[serde(default)]
    session_minutes: Option<u16>,
    #[serde(default)]
    utc_offset_minutes: i16,
    #[serde(default)]
    time_zone: Option<String>,
    #[serde(default)]
    target_standard_error: Option<f64>,
    #[serde(default)]
    max_questions: Option<u16>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            level: 1,
            overrides: BTreeMap::new(),
            minutes: LEVELS[0].minutes,
            effort: LEVELS[0].effort,
            fatigue: 0,
            purpose: Purpose::Explorar,
            objective: String::new(),
            focus: None,
            methods: all_methods(),
            temporality: Temporality::Pontual,
            context: None,
            session_minutes: None,
            utc_offset_minutes: 0,
            time_zone: None,
            target_standard_error: None,
            max_questions: None,
        }
    }
}

impl Settings {
    fn level(&self, id: &str) -> u8 {
        INDEX.level(id, self.level, &self.overrides)
    }

    fn validate(&self) -> Result<(), StoreError> {
        if !planning::valid_budget(self.minutes, self.effort)
            || !(1..=5).contains(&self.level)
            || self.fatigue > 3
            || self
                .target_standard_error
                .is_some_and(|target| !(0.1..=1.0).contains(&target))
            || self
                .max_questions
                .is_some_and(|limit| !(1..=300).contains(&limit))
            || !(-720..=840).contains(&self.utc_offset_minutes)
            || self.utc_offset_minutes % 15 != 0
            || self
                .time_zone
                .as_ref()
                .is_some_and(|zone| tz::db().get(zone).is_err())
            || (self.temporality == Temporality::Transcontextual && self.context.is_some())
            || self
                .session_minutes
                .is_some_and(|minutes| !(1..=120).contains(&minutes))
            || matches!(self.temporality, Temporality::Longitudinal { interval_days } if !(1..=90).contains(&interval_days))
            || self.objective.chars().count() > 180
            || self.objective.chars().any(char::is_control)
            || self
                .overrides
                .iter()
                .any(|(scope, level)| *level > 5 || INDEX.scope(scope).is_none())
            || self
                .focus
                .as_ref()
                .is_some_and(|id| INDEX.scope(id).is_none() || self.level(id) == 0)
        {
            return Err(StoreError::InvalidSubmission);
        }
        Ok(())
    }
}

#[derive(Clone, Serialize)]
struct Plan {
    revision: i64,
    status: String,
    settings: Settings,
    objective_revision: i64,
    consent_version: String,
    consent_accepted_at: String,
}

impl Plan {
    fn is_current(&self, profile: &personal::Profile) -> bool {
        self.consent_version == profile.consent_version
            && self.consent_accepted_at == profile.accepted_at
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Configure {
    revision: i64,
    settings: Settings,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, tag = "action", rename_all = "snake_case")]
pub enum Operation {
    Pausar {
        revision: i64,
    },
    Retomar {
        revision: i64,
    },
    Interromper {
        revision: i64,
    },
    NovaSessao {
        revision: i64,
    },
    Iniciar {
        revision: i64,
        scope: String,
        activity: String,
    },
    Recusar {
        revision: i64,
        scope: String,
        activity: String,
    },
    SalvarRoteiro {
        revision: i64,
        context: digital::Context,
        answers: BTreeMap<String, String>,
        accepted: bool,
    },
    SalvarExperimento {
        revision: i64,
        context: digital::Context,
        observation: cognitive::Submission,
        accepted: bool,
    },
    ConcluirRoteiro {
        revision: i64,
        actual_minutes: Option<u16>,
        accepted: bool,
    },
    Concluir {
        revision: i64,
        evidence_id: Option<Uuid>,
        actual_minutes: Option<u16>,
    },
}

impl Operation {
    fn revision(&self) -> i64 {
        match self {
            Self::Pausar { revision }
            | Self::Retomar { revision }
            | Self::Interromper { revision }
            | Self::NovaSessao { revision }
            | Self::Iniciar { revision, .. }
            | Self::Recusar { revision, .. }
            | Self::SalvarRoteiro { revision, .. }
            | Self::SalvarExperimento { revision, .. }
            | Self::ConcluirRoteiro { revision, .. }
            | Self::Concluir { revision, .. } => *revision,
        }
    }
}

#[derive(Serialize)]
struct Event {
    id: i64,
    event: String,
    revision: i64,
    scope: Option<String>,
    scope_revision: Option<i64>,
    activity: Option<String>,
    activity_edition: Option<String>,
    purpose: String,
    consent_version: String,
    consent_accepted_at: String,
    evidence_id: Option<String>,
    minutes: u16,
    actual_minutes: Option<u16>,
    effort: u16,
    happened_at: String,
    objective_revision: i64,
    #[serde(skip)]
    age_days: i64,
    #[serde(skip)]
    in_budget_day: bool,
}

impl Event {
    fn refers_to(&self, scope: &str, activity: &Activity) -> bool {
        self.scope.as_deref() == Some(scope) && self.activity.as_deref() == Some(activity.id)
    }
}

#[derive(Serialize)]
pub struct Export {
    plan: Option<Plan>,
    events: Vec<Event>,
    sessions: Vec<Session>,
    drafts: Vec<Draft>,
}

#[derive(Serialize)]
struct Draft {
    start_id: i64,
    guide_version: String,
    context: String,
    answers: BTreeMap<String, String>,
    updated_at: String,
}

fn drafts(conn: &Connection) -> rusqlite::Result<Vec<Draft>> {
    conn.prepare("SELECT start_id,guide_version,context,answers_json,updated_at FROM hmaa_drafts ORDER BY start_id")?
        .query_map([], |row| {
            let answers = serde_json::from_str(&row.get::<_, String>(3)?).map_err(|error| {
                rusqlite::Error::FromSqlConversionFailure(3, rusqlite::types::Type::Text, Box::new(error))
            })?;
            Ok(Draft { start_id: row.get(0)?, guide_version: row.get(1)?, context: row.get(2)?, answers, updated_at: row.get(4)? })
        })?
        .collect()
}

fn guide(start: &Event, task: &'static Activity) -> Option<&'static Protocol> {
    task.protocol.as_ref().filter(|protocol| {
        start.activity_edition.as_deref() == Some(task.edition)
            && matches!(protocol.execution.mode, "orientado" | "experimento")
            && task.needs_observation
    })
}

#[derive(Serialize)]
struct Session {
    revision: i64,
    opened_at: String,
}

fn sessions(conn: &Connection) -> rusqlite::Result<Vec<Session>> {
    conn.prepare(
        "SELECT revision,opened_at FROM hmaa_sessions WHERE profile_id=1 ORDER BY revision DESC",
    )?
    .query_map([], |row| {
        Ok(Session {
            revision: row.get(0)?,
            opened_at: row.get(1)?,
        })
    })?
    .collect()
}

fn plan(conn: &Connection) -> rusqlite::Result<Option<Plan>> {
    conn.query_row(
        "SELECT revision,status,settings_json,consent_version,consent_accepted_at,objective_revision
         FROM hmaa_plan WHERE profile_id=1",
        [],
        |row| {
            let json: String = row.get(2)?;
            let settings = serde_json::from_str(&json).map_err(|error| {
                rusqlite::Error::FromSqlConversionFailure(
                    2,
                    rusqlite::types::Type::Text,
                    Box::new(error),
                )
            })?;
            Ok(Plan {
                revision: row.get(0)?,
                status: row.get(1)?,
                settings,
                consent_version: row.get(3)?,
                consent_accepted_at: row.get(4)?,
                objective_revision: row.get(5)?,
            })
        },
    )
    .optional()
}

fn same_iana_day(value: &str, now: Timestamp, zone: &TimeZone) -> bool {
    let recorded = value.parse::<Timestamp>().or_else(|_| {
        value
            .parse::<DateTime>()
            .and_then(|time| TimeZone::UTC.to_timestamp(time))
    });
    recorded.is_ok_and(|time| zone.to_datetime(time).date() == zone.to_datetime(now).date())
}

fn events(conn: &Connection, settings: Option<&Settings>) -> rusqlite::Result<Vec<Event>> {
    let offset = settings.map_or(0, |settings| settings.utc_offset_minutes);
    let zone = settings
        .and_then(|settings| settings.time_zone.as_deref())
        .map(|name| tz::db().get(name))
        .transpose()
        .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?;
    let now = Timestamp::now();
    conn.prepare(
        "SELECT id,event,revision,scope_id,scope_revision,activity_id,activity_edition,purpose,
                consent_version,consent_accepted_at,evidence_id,minutes,effort,happened_at,
                CAST(julianday(date('now'))-julianday(date(happened_at)) AS INTEGER),objective_revision,
                actual_minutes,date('now',?1)=date(happened_at,?1)
         FROM hmaa_events WHERE profile_id=1 ORDER BY id DESC",
    )?
    .query_map([format!("{offset:+} minutes")], |row| {
        let happened_at: String = row.get(13)?;
        let in_budget_day = if let Some(zone) = &zone { same_iana_day(&happened_at, now, zone) } else { row.get(17)? };
        Ok(Event {
            id: row.get(0)?,
            event: row.get(1)?,
            revision: row.get(2)?,
            scope: row.get(3)?,
            scope_revision: row.get(4)?,
            activity: row.get(5)?,
            activity_edition: row.get(6)?,
            purpose: row.get(7)?,
            consent_version: row.get(8)?,
            consent_accepted_at: row.get(9)?,
            evidence_id: row.get(10)?,
            minutes: row.get(11)?,
            effort: row.get(12)?,
            happened_at,
            age_days: row.get(14)?,
            objective_revision: row.get(15)?,
            actual_minutes: row.get(16)?,
            in_budget_day,
        })
    })?
    .collect()
}

pub fn export(conn: &Connection) -> rusqlite::Result<Export> {
    Ok(Export {
        plan: plan(conn)?,
        events: events(conn, None)?,
        sessions: sessions(conn)?,
        drafts: drafts(conn)?,
    })
}

fn active_profile(conn: &Connection) -> Result<personal::Profile, StoreError> {
    personal::profile(conn)?
        .filter(|profile| profile.active)
        .ok_or(StoreError::ConsentRequired)
}

fn has_grant(event: &Event, profile: &personal::Profile) -> bool {
    event.consent_version == profile.consent_version
        && event.consent_accepted_at == profile.accepted_at
}

fn note(
    conn: &Connection,
    plan: &Plan,
    event: &str,
    subject: Option<(&str, &Activity)>,
    evidence_id: Option<String>,
) -> rusqlite::Result<()> {
    let (scope, scope_revision, task, edition, minutes, effort) =
        subject.map_or((None, None, None, None, 0, 0), |(id, a)| {
            let charge = event == "iniciada";
            (
                Some(id),
                INDEX.revision(id),
                Some(a.id),
                Some(a.edition),
                if charge { a.minutes } else { 0 },
                if charge { a.effort } else { 0 },
            )
        });
    conn.execute(
        "INSERT INTO hmaa_events(profile_id,event,revision,scope_id,scope_revision,activity_id,
            activity_edition,purpose,consent_version,consent_accepted_at,evidence_id,minutes,effort,objective_revision)
         VALUES (1,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        params![
            event,
            plan.revision,
            scope,
            scope_revision,
            task,
            edition,
            plan.settings.purpose.name(),
            plan.consent_version,
            plan.consent_accepted_at,
            evidence_id,
            minutes,
            effort,
            plan.objective_revision
        ],
    )?;
    Ok(())
}

struct Context {
    profile: personal::Profile,
    plan: Option<Plan>,
    events: Vec<Event>,
    evidence: Vec<evidence::Link>,
    session: Option<Session>,
    drafts: Vec<Draft>,
    earliest_observation: String,
    today: String,
}

impl Context {
    fn load(conn: &Connection) -> Result<Self, StoreError> {
        let profile = active_profile(conn)?;
        let plan = plan(conn)?;
        let events = events(conn, plan.as_ref().map(|plan| &plan.settings))?;
        let (earliest_observation, today) =
            conn.query_row("SELECT date('now','-30 days'),date('now')", [], |row| {
                Ok((row.get(0)?, row.get(1)?))
            })?;
        Ok(Self {
            profile,
            plan,
            events,
            evidence: evidence::links(conn, None)?,
            drafts: drafts(conn)?,
            session: conn.query_row(
                "SELECT revision,opened_at FROM hmaa_sessions WHERE profile_id=1 ORDER BY revision DESC LIMIT 1",
                [], |row| Ok(Session { revision: row.get(0)?, opened_at: row.get(1)? }),
            ).optional()?,
            earliest_observation,
            today,
        })
    }

    fn settings(&self) -> Settings {
        self.plan
            .as_ref()
            .map(|plan| plan.settings.clone())
            .unwrap_or_default()
    }

    fn running(&self) -> Option<&Event> {
        let plan = self.plan.as_ref()?;
        let mut seen = BTreeSet::new();
        self.events
            .iter()
            .filter(|event| {
                event.scope.is_some()
                    && event.objective_revision == plan.objective_revision
                    && has_grant(event, &self.profile)
            })
            .find(|event| seen.insert((&event.scope, &event.activity)) && event.event == "iniciada")
    }

    fn descriptive(
        &self,
        scope: &str,
        settings: &Settings,
    ) -> impl Iterator<Item = &evidence::Link> {
        self.evidence.iter().filter(move |link| {
            INDEX.belongs(&link.node_id, scope)
                && INDEX.revision(&link.node_id) == Some(link.node_version)
                && settings.level(&link.node_id) > 0
                && link.consent_version == self.profile.consent_version
                && link.consent_accepted_at == self.profile.accepted_at
        })
    }

    fn longitudinal_guide<'a>(task: &'a Activity, settings: &Settings) -> Option<&'a Protocol> {
        task.protocol.as_ref().filter(|protocol| {
            matches!(settings.temporality, Temporality::Longitudinal { .. })
                && task.eligibility == "protocolo_descritivo_original"
                && protocol.execution.mode == "orientado"
        })
    }

    fn protocol_observation(task: &Activity, link: &evidence::Link, settings: &Settings) -> bool {
        task.protocol.as_ref().is_none_or(|protocol| {
            !protocol.require_diary
                || (link.node_id == protocol.atlas_node && link.observation.method == "caderno")
        }) && Self::longitudinal_guide(task, settings).is_none_or(|protocol| {
            link.observation.matches_recorded_protocol(
                task.id,
                task.edition,
                protocol.execution.version,
            )
        })
    }

    fn contextual_observation(&self, link: &evidence::Link, settings: &Settings) -> bool {
        matches!(link.observation.method.as_str(), "dpe" | "caderno")
            && link.observation.context.as_deref().is_some_and(|context| {
                settings
                    .context
                    .is_none_or(|selected| selected.as_str() == context)
            })
    }

    fn recent(&self, link: &evidence::Link) -> bool {
        link.observation.observed_at.get(..10).is_some_and(|date| {
            date >= self.earliest_observation.as_str() && date <= self.today.as_str()
        })
    }

    fn comparison_anchor(
        &self,
        scope: &str,
        task: &Activity,
        settings: &Settings,
    ) -> Option<(&evidence::Link, u16)> {
        if settings.temporality == Temporality::Pontual || !task.needs_observation {
            return None;
        }
        let event = self.events.iter().find(|event| {
            event.event == "concluida"
                && event.age_days >= 0
                && self.receipt_matches(event, scope, task, settings)
                && self.link_for(event, scope, task, settings).is_some()
        })?;
        let remaining = match settings.temporality {
            Temporality::Longitudinal { interval_days } => {
                (i64::from(interval_days) - event.age_days).max(0)
            }
            _ => 0,
        };
        Some((
            self.link_for(event, scope, task, settings)?,
            u16::try_from(remaining).ok()?,
        ))
    }

    fn options(&self, scope: &str, task: &Activity, settings: &Settings) -> Vec<EvidenceOption> {
        let anchor = self.comparison_anchor(scope, task, settings);
        self.eligible_links(scope, task, settings, anchor)
            .map(|link| EvidenceOption {
                id: link.id.clone(),
                node: link.node_id.clone(),
                method: link.observation.method.clone(),
                context: link.observation.context.clone().unwrap_or_default(),
                observed_at: link.observation.observed_at.clone(),
            })
            .collect()
    }

    fn eligible_links<'a>(
        &'a self,
        scope: &'a str,
        task: &'a Activity,
        settings: &'a Settings,
        anchor: Option<(&'a evidence::Link, u16)>,
    ) -> impl Iterator<Item = &'a evidence::Link> {
        self.descriptive(scope, settings)
            .filter(move |link| {
                Self::protocol_observation(task, link, settings)
                    && self.contextual_observation(link, settings)
                    && self.recent(link)
            })
            .filter(move |link| {
                anchor.is_none_or(|(prior, remaining)| {
                    if remaining > 0
                        || link.node_id != prior.node_id
                        || self.events.iter().any(|event| {
                            event.event == "concluida"
                                && event.evidence_id.as_deref() == Some(&link.id)
                                && self.receipt_matches(event, scope, task, settings)
                        })
                    {
                        return false;
                    }
                    let same_context = link.observation.context == prior.observation.context;
                    let same_method = link.observation.method == prior.observation.method;
                    match settings.temporality {
                        Temporality::Longitudinal { .. } => {
                            same_context
                                && same_method
                                && link.observation.observed_at.get(..10)
                                    > prior.observation.observed_at.get(..10)
                        }
                        Temporality::Transcontextual => same_method && !same_context,
                        Temporality::Multimetodo => same_context && !same_method,
                        Temporality::Pontual => false,
                    }
                })
            })
    }

    fn refused(&self, scope: &str, task: &Activity, settings: &Settings) -> bool {
        self.events.iter().any(|event| {
            event.event == "recusada"
                && event.refers_to(scope, task)
                && event.purpose == settings.purpose.name()
        })
    }

    fn reused(&self, scope: &str, task: &Activity, settings: &Settings) -> Option<&Event> {
        self.events.iter().find(|event| {
            event.event == "concluida"
                && self.receipt_matches(event, scope, task, settings)
                && (0..=i64::from(task.reuse_days)).contains(&event.age_days)
                && (!task.needs_observation
                    || self
                        .link_for(event, scope, task, settings)
                        .is_some_and(|link| self.recent(link)))
        })
    }

    fn receipt_matches(
        &self,
        event: &Event,
        scope: &str,
        task: &Activity,
        settings: &Settings,
    ) -> bool {
        event.activity.as_deref() == Some(task.id)
            && (event.scope.as_deref() == Some(scope) || task.common_study)
            && event.activity_edition.as_deref() == Some(task.edition)
            && event.purpose == settings.purpose.name()
            && self
                .plan
                .as_ref()
                .is_some_and(|plan| event.objective_revision == plan.objective_revision)
            && has_grant(event, &self.profile)
            && event.scope.as_deref().and_then(|id| INDEX.revision(id)) == event.scope_revision
    }

    fn link_for(
        &self,
        event: &Event,
        scope: &str,
        task: &Activity,
        settings: &Settings,
    ) -> Option<&evidence::Link> {
        let id = event.evidence_id.as_ref()?;
        self.descriptive(scope, settings).find(|link| {
            &link.id == id
                && Self::protocol_observation(task, link, settings)
                && self.contextual_observation(link, settings)
        })
    }
}

#[derive(Serialize)]
struct EvidenceOption {
    id: String,
    node: String,
    method: String,
    context: String,
    observed_at: String,
}

#[derive(Serialize)]
struct ScopeReport {
    id: &'static str,
    label: &'static str,
    kind: &'static str,
    parents: &'static [&'static str],
    level: u8,
    inherited: bool,
    links: usize,
    covered: usize,
    contrary: usize,
    candidate_nodes: usize,
    candidate_indicators: usize,
    observed_indicators: usize,
    protocol_count: usize,
    reused: usize,
    refused: usize,
}

#[derive(Serialize)]
struct Candidate {
    scope: &'static str,
    scope_label: &'static str,
    activity: &'static Activity,
    reasons: Vec<&'static str>,
    #[serde(skip)]
    priority: i64,
    #[serde(skip)]
    missing_indicator_link: bool,
}

#[derive(Serialize)]
struct Budget {
    total_minutes: u16,
    total_effort: u16,
    remaining_minutes: u16,
    remaining_effort: u16,
    session_minutes: Option<u16>,
    remaining_session_minutes: Option<u16>,
    remaining_daily_minutes: u16,
    can_open_session: bool,
    measured_activities: usize,
    measured_estimate_minutes: u32,
    measured_actual_minutes: u32,
}

#[derive(Serialize)]
struct Timeline {
    first: Option<String>,
    last: Option<String>,
    methods: Vec<String>,
    contexts: Vec<String>,
    contrary: usize,
    inconclusive: usize,
}

#[derive(Serialize)]
struct Reuse<'a> {
    activity: &'static Activity,
    scope: Option<&'a str>,
    happened_at: &'a str,
    evidence_id: Option<&'a str>,
}

#[derive(Serialize)]
struct ReportDetail<'a> {
    scope: &'static str,
    level: u8,
    sections: Vec<&'static str>,
    timing: Option<Timeline>,
    reused: Vec<Reuse<'a>>,
    observed_nodes: usize,
    characteristics: Vec<Characteristic<'a>>,
    provenance: Vec<Source<'a>>,
    follow_up_wait_days: Option<u16>,
    contextual_follow_up: Option<ContextualFollowUp>,
}

#[derive(Serialize)]
#[serde(tag = "state", rename_all = "snake_case")]
enum ContextualFollowUp {
    SemReferencia,
    AguardandoIntervalo { days: u16 },
    SemContraparte,
    ContraparteDisponivel,
}

#[derive(Serialize)]
struct Characteristic<'a> {
    id: &'a str,
    label: &'static str,
}

#[derive(Serialize)]
struct Source<'a> {
    link_id: &'a str,
    node: &'a str,
    node_version: i64,
    method: &'a str,
    result_kind: &'static str,
    observed_at: &'a str,
    direction: &'a str,
    #[serde(flatten)]
    recorded: Option<SourceDetail<'a>>,
}

#[derive(Serialize)]
struct SourceDetail<'a> {
    context: Option<&'a str>,
    #[serde(flatten)]
    saved_versions: &'a evidence::SavedProtocolVersions,
}

#[derive(Serialize)]
struct Running<'a> {
    start_id: i64,
    draft: Option<&'a Draft>,
    scope: &'a str,
    activity: &'static Activity,
    evidence_options: Vec<EvidenceOption>,
}

#[derive(Serialize)]
struct Eligibility {
    registered_instruments: usize,
    instruments_allowed: u16,
    expected_information_gain: Option<f64>,
    psychometric_stopping: &'static str,
    criterion: &'static str,
    instrument_reviews: Vec<crate::research::curation::InstrumentPlanning>,
}

#[derive(Serialize)]
struct Snapshot<'a> {
    version: &'static str,
    revision: i64,
    settings: Settings,
    levels: [Level; 5],
    scopes: Vec<ScopeReport>,
    status: &'a str,
    stop_reason: &'static str,
    budget: Budget,
    candidates: Vec<Candidate>,
    protocols: Vec<&'static Activity>,
    estimated_minutes: u16,
    completed_activities: usize,
    session: Option<&'a Session>,
    running: Option<Running<'a>>,
    report: ReportDetail<'a>,
    events: Vec<&'a Event>,
    eligibility: Eligibility,
}

fn scope_reports(ctx: &Context, settings: &Settings) -> Vec<ScopeReport> {
    INDEX
        .scopes
        .iter()
        .map(|scope| {
            let level = settings.level(scope.id);
            let links: Vec<_> = ctx.descriptive(scope.id, settings).collect();
            let covered = links
                .iter()
                .filter(|link| INDEX.is_characteristic(&link.node_id))
                .map(|link| &link.node_id)
                .collect::<BTreeSet<_>>()
                .len();
            let eligible: Vec<_> = ACTIVITIES
                .iter()
                .filter(|task| task.level <= level && task.scope.is_none_or(|id| id == scope.id))
                .collect();
            ScopeReport {
                id: scope.id,
                label: scope.label,
                kind: scope.kind,
                parents: &scope.parents,
                level,
                inherited: !settings.overrides.contains_key(scope.id),
                links: links.len(),
                covered,
                contrary: links
                    .iter()
                    .filter(|link| link.direction == "contraria")
                    .count(),
                candidate_nodes: INDEX
                    .characteristics(scope.id)
                    .filter(|id| settings.level(id) > 0)
                    .count(),
                candidate_indicators: INDEX
                    .characteristics(scope.id)
                    .filter(|id| INDEX.is_indicator(id) && settings.level(id) > 0)
                    .count(),
                observed_indicators: links
                    .iter()
                    .map(|link| link.node_id.as_str())
                    .filter(|id| INDEX.is_indicator(id))
                    .collect::<BTreeSet<_>>()
                    .len(),
                protocol_count: eligible.len(),
                reused: eligible
                    .iter()
                    .filter(|task| ctx.reused(scope.id, task, settings).is_some())
                    .count(),
                refused: eligible
                    .iter()
                    .filter(|task| ctx.refused(scope.id, task, settings))
                    .count(),
            }
        })
        .collect()
}

fn budget(ctx: &Context, settings: &Settings) -> Budget {
    let todays_events = ctx.events.iter().filter(|event| event.in_budget_day);
    let (spent_minutes, spent_effort) =
        todays_events.clone().fold((0_u16, 0_u16), |(m, e), event| {
            (
                m.saturating_add(event.actual_minutes.unwrap_or(event.minutes)),
                e.saturating_add(event.effort),
            )
        });
    let daily = settings.minutes.saturating_sub(spent_minutes);
    let spent_session = ctx.session.as_ref().map_or(spent_minutes, |session| {
        ctx.events
            .iter()
            .filter(|event| event.revision >= session.revision)
            .fold(0_u16, |minutes, event| {
                minutes.saturating_add(event.actual_minutes.unwrap_or(event.minutes))
            })
    });
    let remaining_session = settings
        .session_minutes
        .map(|minutes| minutes.saturating_sub(spent_session));
    let (measured_activities, measured_estimate_minutes, measured_actual_minutes) = todays_events
        .filter_map(|event| Some((u32::from(event.minutes), u32::from(event.actual_minutes?))))
        .fold(
            (0, 0_u32, 0_u32),
            |(count, plan, actual), (estimate, duration)| {
                (
                    count + 1,
                    plan.saturating_add(estimate),
                    actual.saturating_add(duration),
                )
            },
        );
    Budget {
        total_minutes: settings.minutes,
        total_effort: settings.effort,
        remaining_minutes: daily.min(remaining_session.unwrap_or(daily)),
        remaining_effort: settings
            .effort
            .saturating_sub(spent_effort)
            .saturating_sub(u16::from(settings.fatigue)),
        session_minutes: settings.session_minutes,
        remaining_session_minutes: remaining_session,
        remaining_daily_minutes: daily,
        can_open_session: remaining_session
            .is_some_and(|remaining| remaining < daily && spent_session > 0),
        measured_activities,
        measured_estimate_minutes,
        measured_actual_minutes,
    }
}

fn propose(
    ctx: &Context,
    settings: &Settings,
    scopes: &[ScopeReport],
    budget: &Budget,
    preferred: Option<(&str, &str)>,
) -> (Vec<Candidate>, bool) {
    let mut candidates = Vec::new();
    let mut blocked_by_budget = false;
    for scope in scopes.iter().filter(|scope| {
        scope.level > 0 && settings.focus.as_deref().is_none_or(|id| id == scope.id)
    }) {
        let observed_indicators = (settings.focus.as_deref() == Some(scope.id)
            && settings.temporality == Temporality::Pontual)
            .then(|| {
                ctx.descriptive(scope.id, settings)
                    .filter(|link| {
                        settings.context.is_none_or(|context| {
                            link.observation.context.as_deref() == Some(context.as_str())
                        }) && INDEX.is_indicator(&link.node_id)
                    })
                    .map(|link| link.node_id.as_str())
                    .collect::<BTreeSet<_>>()
            });
        for task in ACTIVITIES.iter().filter(|task| {
            task.level <= scope.level
                && settings.methods.contains(&task.method)
                && (settings.temporality == Temporality::Pontual
                    || task
                        .protocol
                        .as_ref()
                        .is_none_or(|p| p.execution.experiment.is_none()))
                && task
                    .scope
                    .is_none_or(|id| id == scope.id && settings.focus.as_deref() == Some(id))
        }) {
            let anchor = ctx.comparison_anchor(scope.id, task, settings);
            if (anchor.is_none() && ctx.reused(scope.id, task, settings).is_some())
                || ctx.refused(scope.id, task, settings)
            {
                continue;
            }
            let has_observation = task.needs_observation
                && ctx
                    .eligible_links(scope.id, task, settings, anchor)
                    .next()
                    .is_some();
            let can_collect_follow_up = Context::longitudinal_guide(task, settings).is_some()
                && anchor.is_some_and(|(previous, remaining)| {
                    remaining == 0
                        && previous
                            .observation
                            .observed_at
                            .get(..10)
                            .is_some_and(|date| date < ctx.today.as_str())
                });
            // An original guide can collect a compatible follow-up after the interval.
            if task.needs_observation
                && !has_observation
                && !can_collect_follow_up
                && (task.scope.is_none() || anchor.is_some())
            {
                continue;
            }
            if !planning::fits_budget(
                task.minutes,
                task.effort,
                budget.remaining_minutes,
                budget.remaining_effort,
            ) {
                blocked_by_budget = true;
                continue;
            }
            let preference = match settings.purpose {
                Purpose::Explorar => Method::Reflexao,
                Purpose::Acompanhar => Method::Observacao,
                Purpose::Estudar => Method::Estudo,
            };
            let mut reasons = vec!["dentro_do_orcamento", "atividade_autorizada"];
            if task.method == preference {
                reasons.push("finalidade_declarada");
            }
            if scope.links == 0 {
                reasons.push("lacuna_de_registro");
            }
            let missing_indicator_link = observed_indicators.as_ref().is_some_and(|observed| {
                task.protocol.as_ref().is_some_and(|protocol| {
                    INDEX.is_indicator(protocol.atlas_node)
                        && !observed.contains(protocol.atlas_node)
                })
            });
            if missing_indicator_link {
                reasons.push("indicador_sem_vinculo_no_plano");
            }
            if scope.reused > 0 {
                reasons.push("evita_repeticao");
            }
            if task.needs_observation {
                if has_observation {
                    reasons.push("observacao_contextual_disponivel");
                } else if !can_collect_follow_up {
                    reasons.push("coletar_primeira_observacao");
                }
                if scope.contrary > 0 {
                    reasons.push("discordancia_a_investigar");
                }
            }
            if anchor.is_some() {
                match settings.temporality {
                    Temporality::Longitudinal { .. } if !has_observation => {
                        reasons.push("coletar_retorno_longitudinal")
                    }
                    Temporality::Longitudinal { .. } => reasons.push("retorno_longitudinal"),
                    Temporality::Transcontextual => reasons.push("comparacao_transcontextual"),
                    Temporality::Multimetodo => reasons.push("comparacao_multimetodo"),
                    Temporality::Pontual => (),
                }
            }
            // Coverage priority is operational. It does not estimate instrument information.
            let priority = 30 * i64::from(scope.links == 0)
                + 20 * i64::from(task.method == preference)
                + 4 * i64::from(scope.level)
                + 10 * i64::from(task.needs_observation && scope.contrary > 0)
                - i64::from(task.minutes)
                - 2 * i64::from(task.effort)
                - i64::try_from(scope.covered).unwrap_or(i64::MAX).min(10);
            candidates.push(Candidate {
                scope: scope.id,
                scope_label: scope.label,
                activity: task,
                reasons,
                priority,
                missing_indicator_link,
            });
        }
    }
    candidates.sort_by(|a, b| {
        let requested = |item: &Candidate| preferred == Some((item.scope, item.activity.id));
        requested(b)
            .cmp(&requested(a))
            .then(b.priority.cmp(&a.priority))
            .then(b.missing_indicator_link.cmp(&a.missing_indicator_link))
            .then(a.scope.cmp(b.scope))
            .then(a.activity.level.cmp(&b.activity.level))
    });
    // Review one option per protocol before offering the same task in another area.
    let mut distinct = BTreeSet::new();
    let (first, repeated): (Vec<_>, Vec<_>) = candidates
        .into_iter()
        .partition(|entry| distinct.insert(entry.activity.id));
    let mut seen = BTreeSet::new();
    let mut minutes = budget.remaining_minutes;
    let mut effort = budget.remaining_effort;
    let mut batch = Vec::new();
    for entry in first.into_iter().chain(repeated) {
        let task = entry.activity;
        if !planning::fits_budget(task.minutes, task.effort, minutes, effort)
            || (task.common_study && !seen.insert(task.id))
        {
            continue;
        }
        minutes -= task.minutes;
        effort -= task.effort;
        batch.push(entry);
        if batch.len() == 8 {
            break;
        }
    }
    (batch, blocked_by_budget)
}

fn depth<'a>(ctx: &'a Context, settings: &Settings, selected: &'static str) -> ReportDetail<'a> {
    let level = settings.level(selected);
    let links: Vec<_> = ctx.descriptive(selected, settings).collect();
    let observed: BTreeSet<_> = links
        .iter()
        .filter(|link| INDEX.is_characteristic(&link.node_id))
        .map(|link| link.node_id.as_str())
        .collect();
    let sections = [
        "objetivo_e_progresso",
        "cobertura_descritiva",
        "proveniencia_e_reutilizacao",
        "temporalidade_e_discordancias",
        "elegibilidade_e_lacunas",
    ][..usize::from(level)]
        .to_vec();
    let reused = if level < 3 {
        vec![]
    } else {
        ACTIVITIES
            .iter()
            .filter(|task| task.level <= level)
            .filter_map(|task| {
                ctx.reused(selected, task, settings).map(|event| Reuse {
                    activity: task,
                    scope: event.scope.as_deref(),
                    happened_at: &event.happened_at,
                    evidence_id: event.evidence_id.as_deref(),
                })
            })
            .collect()
    };
    let timing = (level >= 4).then(|| Timeline {
        first: links
            .iter()
            .map(|link| &link.observation.observed_at)
            .min()
            .cloned(),
        last: links
            .iter()
            .map(|link| &link.observation.observed_at)
            .max()
            .cloned(),
        methods: links
            .iter()
            .map(|link| link.observation.method.clone())
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect(),
        contexts: links
            .iter()
            .filter_map(|link| link.observation.context.clone())
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect(),
        contrary: links
            .iter()
            .filter(|link| link.direction == "contraria")
            .count(),
        inconclusive: links
            .iter()
            .filter(|link| link.direction == "inconclusiva")
            .count(),
    });
    let longitudinal = matches!(settings.temporality, Temporality::Longitudinal { .. });
    let contextual_task = activity("registrar_contexto").filter(|task| {
        level >= task.level
            && settings.methods.contains(&task.method)
            && (longitudinal || settings.temporality == Temporality::Multimetodo)
    });
    let anchor = contextual_task.and_then(|task| ctx.comparison_anchor(selected, task, settings));
    let contextual_follow_up = contextual_task
        .filter(|task| {
            ctx.plan
                .as_ref()
                .is_some_and(|plan| plan.is_current(&ctx.profile))
                && settings
                    .focus
                    .as_deref()
                    .is_none_or(|focus| focus == selected)
                && !ctx.refused(selected, task, settings)
        })
        .map(|task| match anchor {
            None => ContextualFollowUp::SemReferencia,
            Some((_, days)) if days > 0 => ContextualFollowUp::AguardandoIntervalo { days },
            Some(_)
                if ctx
                    .eligible_links(selected, task, settings, anchor)
                    .next()
                    .is_some() =>
            {
                ContextualFollowUp::ContraparteDisponivel
            }
            Some(_) => ContextualFollowUp::SemContraparte,
        });
    ReportDetail {
        scope: selected,
        level,
        sections,
        timing,
        reused,
        observed_nodes: observed.len(),
        characteristics: if level >= 2 {
            observed
                .into_iter()
                .filter_map(|id| {
                    Some(Characteristic {
                        id,
                        label: INDEX.label(id)?,
                    })
                })
                .collect()
        } else {
            vec![]
        },
        provenance: if level >= 3 {
            links
                .iter()
                .map(|link| Source {
                    link_id: &link.id,
                    node: &link.node_id,
                    node_version: link.node_version,
                    method: &link.observation.method,
                    result_kind: link.observation.result_kind(),
                    observed_at: &link.observation.observed_at,
                    direction: &link.direction,
                    recorded: (level >= 4).then_some(SourceDetail {
                        context: link.observation.context.as_deref(),
                        saved_versions: &link.observation.saved_versions,
                    }),
                })
                .collect()
        } else {
            vec![]
        },
        follow_up_wait_days: anchor.filter(|_| longitudinal).map(|(_, days)| days),
        contextual_follow_up,
    }
}

fn snapshot<'a>(
    ctx: &'a Context,
    selected: Option<String>,
    preferred: Option<&str>,
) -> Result<Snapshot<'a>, StoreError> {
    let settings = ctx.settings();
    let scopes = scope_reports(ctx, &settings);
    let selected = selected.or_else(|| settings.focus.clone());
    let selected = match selected {
        Some(id) => INDEX.scope(&id).ok_or(StoreError::InvalidSubmission)?.id,
        None => {
            scopes
                .iter()
                .find(|scope| scope.level > 0)
                .unwrap_or(&scopes[0])
                .id
        }
    };
    let mut budget = budget(ctx, &settings);
    let status = match &ctx.plan {
        None => "sem_configuracao",
        Some(plan) if !plan.is_current(&ctx.profile) => "consentimento_atualizado",
        Some(plan) => &plan.status,
    };
    let running = ctx.running().and_then(|row| {
        let scope = row.scope.as_deref()?;
        let activity = activity(row.activity.as_deref()?)?;
        Some(Running {
            start_id: row.id,
            draft: guide(row, activity).and_then(|protocol| {
                ctx.drafts.iter().find(|draft| {
                    draft.start_id == row.id && draft.guide_version == protocol.execution.version
                })
            }),
            scope,
            activity,
            evidence_options: if activity.needs_observation {
                ctx.options(scope, activity, &settings)
            } else {
                vec![]
            },
        })
    });
    let preferred = preferred
        .map(|id| (selected, id))
        .filter(|(scope, id)| activity(id).is_some_and(|task| task.scope == Some(*scope)));
    let (mut candidates, blocked_by_budget) = propose(ctx, &settings, &scopes, &budget, preferred);
    budget.can_open_session &= status == "ativo" && running.is_none() && settings.fatigue < 3;
    let stop_reason = match status {
        "sem_configuracao" => "salve_configuracao",
        "consentimento_atualizado" => "confirme_configuracao",
        "pausado" => "em_pausa",
        "interrompido" => "investigacao_interrompida",
        _ if running.is_some() => "atividade_em_andamento",
        _ if settings.fatigue >= 3 => "fadiga_alta",
        _ if settings.methods.is_empty() => "sem_metodos",
        _ if !candidates.is_empty() => "disponivel",
        _ if blocked_by_budget => "orcamento_insuficiente",
        _ => "sem_atividade_compativel",
    };
    if stop_reason != "disponivel" {
        candidates.clear();
    }
    Ok(Snapshot {
        version: VERSION,
        revision: ctx.plan.as_ref().map_or(0, |plan| plan.revision),
        levels: LEVELS,
        scopes,
        status,
        stop_reason,
        budget,
        estimated_minutes: candidates.iter().map(|item| item.activity.minutes).sum(),
        completed_activities: ctx
            .events
            .iter()
            .filter(|event| event.event == "concluida" && has_grant(event, &ctx.profile))
            .count(),
        candidates,
        protocols: ACTIVITIES
            .iter()
            .filter(|task| task.protocol.is_some())
            .collect(),
        session: ctx.session.as_ref(),
        running,
        report: depth(ctx, &settings, selected),
        events: ctx
            .events
            .iter()
            .filter(|event| event.scope.as_deref() == Some(selected) || event.scope.is_none())
            .take(30)
            .collect(),
        eligibility: Eligibility {
            registered_instruments: crate::catalog::REGISTRY.instruments.len(),
            instruments_allowed: 0,
            expected_information_gain: None,
            psychometric_stopping: "indisponivel_sem_banco_calibrado_e_autorizado",
            criterion: "Lista fechada de protocolos educacionais e descritivos. A aplicação de instrumentos exige revisão SIRE da edição, finalidade, direitos e situação regulatória.",
            instrument_reviews: if settings.level(selected) == 5 {
                crate::research::curation::assessment_planning()
            } else {
                vec![]
            },
        },
        settings,
    })
}

fn save_draft(
    conn: &Connection,
    start: &Event,
    protocol: &Protocol,
    context: digital::Context,
    answers: &BTreeMap<String, String>,
    revision: i64,
) -> Result<(), StoreError> {
    let answers = serde_json::to_string(answers).map_err(|_| StoreError::Database)?;
    conn.execute(
        "INSERT INTO hmaa_drafts(start_id,guide_version,context,answers_json) VALUES (?,?,?,?)
         ON CONFLICT(start_id) DO UPDATE SET guide_version=excluded.guide_version,
         context=excluded.context, answers_json=excluded.answers_json,
         updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')",
        params![
            start.id,
            protocol.execution.version,
            context.as_str(),
            answers
        ],
    )?;
    conn.execute(
        "UPDATE hmaa_plan SET revision=? WHERE profile_id=1",
        [revision],
    )?;
    Ok(())
}

fn guide_narrative(protocol: &Protocol, draft: &Draft) -> Result<String, StoreError> {
    if let Some(kind) = protocol.execution.experiment {
        let report: cognitive::Submission = draft
            .answers
            .get(EXPERIMENT_KEY)
            .and_then(|data| serde_json::from_str(data).ok())
            .ok_or(StoreError::InvalidSubmission)?;
        if !report.valid(kind, true) {
            return Err(StoreError::InvalidSubmission);
        }
        return serde_json::to_string(&report.report()).map_err(|_| StoreError::Database);
    }
    protocol
        .execution
        .steps
        .iter()
        .map(|step| {
            let answer = draft
                .answers
                .get(step.id)
                .map(|value| value.trim())
                .filter(|answer| !answer.is_empty())
                .ok_or(StoreError::InvalidSubmission)?;
            Ok(format!("{}\n{}", step.prompt, answer))
        })
        .collect::<Result<Vec<_>, _>>()
        .map(|answers| answers.join("\n\n"))
}

fn record_guide(
    conn: &Connection,
    profile: &personal::Profile,
    task: &Activity,
    protocol: &Protocol,
    draft: &Draft,
) -> Result<String, StoreError> {
    let narrative = guide_narrative(protocol, draft)?;
    if narrative.is_empty() || narrative.len() > personal::MAX_BYTES {
        return Err(StoreError::InvalidSubmission);
    }
    let id = evidence::new_id()?;
    let link = evidence::new_id()?;
    let node = protocol.atlas_node;
    let version = INDEX.revision(node).ok_or(StoreError::InvalidSubmission)?;
    conn.execute(
        "INSERT INTO personal_entries(id,profile_id,activity_id,activity_version,consent_version,
            consent_accepted_at,context,narrative,protocol_guide_version) VALUES (?,1,?,?,?,?,?,?,?)",
        params![
            id,
            task.id,
            task.edition,
            profile.consent_version,
            profile.accepted_at,
            draft.context,
            narrative,
            draft.guide_version
        ],
    )?;
    conn.execute(
        "INSERT INTO evidence_links(id,profile_id,node_id,node_version,method,source_id,direction,
            consent_version,consent_accepted_at) VALUES (?,1,?,?,'caderno',?,'inconclusiva',?,?)",
        params![
            link,
            node,
            version,
            id,
            profile.consent_version,
            profile.accepted_at
        ],
    )?;
    Ok(link)
}

impl Store {
    #[cfg(test)]
    pub(crate) fn set_completed_assessment_age(&self, days: u16) {
        self.conn
            .execute(
                "UPDATE hmaa_events SET happened_at=datetime('now',?1) WHERE event='concluida'",
                [format!("-{days} days")],
            )
            .unwrap();
    }

    #[cfg(test)]
    pub(crate) fn set_assessment_source_age(&self, id: &str, days: u16) {
        self.conn
            .execute(
                "UPDATE digital_sources SET recorded_at=datetime('now',?2) WHERE id=?1",
                params![id, format!("-{days} days")],
            )
            .unwrap();
    }

    pub fn assessment(
        &self,
        selected: Option<String>,
        preferred: Option<String>,
    ) -> Result<serde_json::Value, StoreError> {
        let ctx = Context::load(&self.conn)?;
        serde_json::to_value(snapshot(&ctx, selected, preferred.as_deref())?)
            .map_err(|_| StoreError::Database)
    }

    pub fn configure_assessment(&mut self, mut request: Configure) -> Result<(), StoreError> {
        request.settings.objective = request.settings.objective.trim().to_owned();
        request.settings.validate()?;
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let ctx = Context::load(&tx)?;
        let previous = ctx.plan.as_ref();
        if previous.map_or(0, |plan| plan.revision) != request.revision {
            return Err(StoreError::Conflict);
        }
        let revision = request.revision + 1;
        let objective_revision = previous
            .filter(|old| {
                old.settings.purpose.name() == request.settings.purpose.name()
                    && old.settings.objective == request.settings.objective
            })
            .map_or(revision, |old| old.objective_revision);
        let plan = Plan {
            revision,
            status: previous.map_or("ativo".to_owned(), |plan| plan.status.clone()),
            settings: request.settings,
            objective_revision,
            consent_version: ctx.profile.consent_version.clone(),
            consent_accepted_at: ctx.profile.accepted_at.clone(),
        };
        if let Some(old) = previous.filter(|old| old.is_current(&ctx.profile))
            && let Some(running) = ctx.running()
            && let Some(scope) = running.scope.as_deref()
            && let Some(task) = running.activity.as_deref().and_then(activity)
            && (plan.objective_revision != old.objective_revision
                || plan.settings.level(scope) < task.level
                || !plan.settings.methods.contains(&task.method)
                || task
                    .scope
                    .is_some_and(|id| plan.settings.focus.as_deref() != Some(id))
                || (task.needs_observation
                    && (plan.settings.context != old.settings.context
                        || plan.settings.temporality != old.settings.temporality))
                || plan.settings.focus.as_deref().is_some_and(|id| id != scope))
        {
            tx.execute("DELETE FROM hmaa_drafts WHERE start_id=?", [running.id])?;
            // Close the old purpose's event without relabeling the receipt as the new purpose.
            let closed = Plan {
                revision: plan.revision,
                settings: old.settings.clone(),
                objective_revision: old.objective_revision,
                status: old.status.clone(),
                consent_version: old.consent_version.clone(),
                consent_accepted_at: old.consent_accepted_at.clone(),
            };
            note(
                &tx,
                &closed,
                "atividade_interrompida",
                Some((scope, task)),
                None,
            )?;
        }
        let settings = serde_json::to_string(&plan.settings).map_err(|_| StoreError::Database)?;
        tx.execute(
            "INSERT INTO hmaa_plan(profile_id,revision,status,settings_json,consent_version,consent_accepted_at,objective_revision)
             VALUES (1,?,?,?,?,?,?) ON CONFLICT(profile_id) DO UPDATE SET revision=excluded.revision,
             status=excluded.status,settings_json=excluded.settings_json,consent_version=excluded.consent_version,
             consent_accepted_at=excluded.consent_accepted_at,objective_revision=excluded.objective_revision",
            params![plan.revision, plan.status, settings, plan.consent_version, plan.consent_accepted_at,plan.objective_revision],
        )?;
        note(&tx, &plan, "configurada", None, None)?;
        tx.commit()?;
        Ok(())
    }

    pub fn operate_assessment(&mut self, operation: Operation) -> Result<(), StoreError> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let ctx = Context::load(&tx)?;
        let mut plan = ctx.plan.clone().ok_or(StoreError::Conflict)?;
        if operation.revision() != plan.revision {
            return Err(StoreError::Conflict);
        }
        if !plan.is_current(&ctx.profile) {
            return Err(StoreError::ConsentRequired);
        }
        // The composition uses the exact previous revision and the current spending/consent.
        let start = ctx.running();
        let running = start.and_then(|event| {
            Some((
                event.scope.as_deref()?,
                activity(event.activity.as_deref()?)?,
            ))
        });
        plan.revision += 1;
        if matches!(operation, Operation::NovaSessao { .. }) {
            if plan.status != "ativo"
                || running.is_some()
                || plan.settings.fatigue >= 3
                || !budget(&ctx, &plan.settings).can_open_session
            {
                return Err(StoreError::Conflict);
            }
            tx.execute(
                "INSERT INTO hmaa_sessions(profile_id,revision) VALUES (1,?)",
                [plan.revision],
            )?;
            tx.execute(
                "UPDATE hmaa_plan SET revision=? WHERE profile_id=1",
                [plan.revision],
            )?;
            return Ok(tx.commit()?);
        }
        let check_context = |context| {
            plan.status == "ativo"
                && plan
                    .settings
                    .context
                    .is_none_or(|required| required == context)
        };
        match operation {
            Operation::SalvarRoteiro {
                mut answers,
                context,
                accepted,
                ..
            } => {
                if !accepted {
                    return Err(StoreError::ConsentRequired);
                }
                let start = start.ok_or(StoreError::Conflict)?;
                let (_, task) = running.ok_or(StoreError::Conflict)?;
                let protocol = guide(start, task).ok_or(StoreError::InvalidSubmission)?;
                if !check_context(context)
                    || protocol.execution.experiment.is_some()
                    || answers.iter().any(|(key, answer)| {
                        answer.len() > MAX_ANSWER_BYTES
                            || answer.contains('\0')
                            || !protocol.execution.steps.iter().any(|step| step.id == key)
                    })
                {
                    return Err(StoreError::InvalidSubmission);
                }
                answers.retain(|_, answer| !answer.trim().is_empty());
                save_draft(&tx, start, protocol, context, &answers, plan.revision)?;
                return Ok(tx.commit()?);
            }
            Operation::SalvarExperimento {
                observation,
                context,
                accepted,
                ..
            } => {
                if !accepted {
                    return Err(StoreError::ConsentRequired);
                }
                let start = start.ok_or(StoreError::Conflict)?;
                let (_, task) = running.ok_or(StoreError::Conflict)?;
                let protocol = guide(start, task).ok_or(StoreError::InvalidSubmission)?;
                let kind = protocol
                    .execution
                    .experiment
                    .ok_or(StoreError::InvalidSubmission)?;
                if !check_context(context) || !observation.valid(kind, false) {
                    return Err(StoreError::InvalidSubmission);
                }
                if kind == cognitive::Kind::ReconstrucaoListaRecente
                    && let Some(previous) =
                        ctx.drafts.iter().find(|draft| draft.start_id == start.id)
                {
                    if previous.guide_version != protocol.execution.version {
                        return Err(StoreError::InvalidSubmission);
                    }
                    let previous = previous
                        .answers
                        .get(EXPERIMENT_KEY)
                        .and_then(|data| serde_json::from_str::<cognitive::Submission>(data).ok())
                        .ok_or(StoreError::InvalidSubmission)?;
                    if !observation.preserves_prior_list(&previous) {
                        return Err(StoreError::InvalidSubmission);
                    }
                }
                let payload =
                    serde_json::to_string(&observation).map_err(|_| StoreError::Database)?;
                let answers = BTreeMap::from([(EXPERIMENT_KEY.to_string(), payload)]);
                save_draft(&tx, start, protocol, context, &answers, plan.revision)?;
                return Ok(tx.commit()?);
            }
            _ => {}
        }
        let completed = match operation {
            Operation::ConcluirRoteiro {
                actual_minutes,
                accepted,
                ..
            } if plan.status == "ativo" => {
                if !accepted {
                    return Err(StoreError::ConsentRequired);
                }
                let start = start.ok_or(StoreError::Conflict)?;
                let (scope, task) = running.ok_or(StoreError::Conflict)?;
                let protocol = guide(start, task).ok_or(StoreError::InvalidSubmission)?;
                let draft = ctx
                    .drafts
                    .iter()
                    .find(|draft| {
                        draft.start_id == start.id
                            && draft.guide_version == protocol.execution.version
                    })
                    .ok_or(StoreError::InvalidSubmission)?;
                let evidence_id = record_guide(&tx, &ctx.profile, task, protocol, draft)?;
                let updated = Context::load(&tx)?;
                if !updated
                    .options(scope, task, &plan.settings)
                    .iter()
                    .any(|option| option.id == evidence_id)
                {
                    return Err(StoreError::InvalidSubmission);
                }
                Some((Some(evidence_id), actual_minutes))
            }
            Operation::Concluir {
                evidence_id,
                actual_minutes,
                ..
            } if plan.status == "ativo" => {
                let (scope, task) = running.ok_or(StoreError::Conflict)?;
                if task
                    .protocol
                    .as_ref()
                    .is_some_and(|p| p.execution.experiment.is_some())
                {
                    return Err(StoreError::InvalidSubmission);
                }
                let evidence_id = evidence_id.map(|id| id.to_string());
                if task.needs_observation {
                    if !evidence_id.as_ref().is_some_and(|id| {
                        ctx.options(scope, task, &plan.settings)
                            .iter()
                            .any(|option| &option.id == id)
                    }) {
                        return Err(StoreError::InvalidSubmission);
                    }
                } else if evidence_id.is_some() {
                    return Err(StoreError::InvalidSubmission);
                }
                Some((evidence_id, actual_minutes))
            }
            _ => None,
        };
        let (event, subject, evidence_id) = match operation {
            Operation::Pausar { .. } if plan.status == "ativo" => {
                plan.status = "pausado".into();
                ("pausada", None, None)
            }
            Operation::Retomar { .. } if plan.status != "ativo" => {
                plan.status = "ativo".into();
                ("retomada", None, None)
            }
            Operation::Interromper { .. } if plan.status != "interrompido" => {
                if let (Some(task), Some(start)) = (running, start) {
                    tx.execute("DELETE FROM hmaa_drafts WHERE start_id=?", [start.id])?;
                    note(&tx, &plan, "atividade_interrompida", Some(task), None)?;
                }
                plan.status = "interrompido".into();
                ("interrompida", None, None)
            }
            Operation::Iniciar {
                ref scope,
                ref activity,
                ..
            }
            | Operation::Recusar {
                ref scope,
                ref activity,
                ..
            } if plan.status == "ativo" && running.is_none() && plan.settings.fatigue < 3 => {
                let preferred = crate::research::hmaa::activity(activity)
                    .filter(|task| task.scope == Some(scope))
                    .map(|task| (scope.as_str(), task.id));
                let (available, _) = propose(
                    &ctx,
                    &plan.settings,
                    &scope_reports(&ctx, &plan.settings),
                    &budget(&ctx, &plan.settings),
                    preferred,
                );
                let selected = available
                    .into_iter()
                    .find(|item| item.scope == scope && item.activity.id == activity)
                    .ok_or(StoreError::InvalidSubmission)?;
                let event = if matches!(operation, Operation::Iniciar { .. }) {
                    "iniciada"
                } else {
                    "recusada"
                };
                (event, Some((selected.scope, selected.activity)), None)
            }
            Operation::Concluir { .. } | Operation::ConcluirRoteiro { .. }
                if completed.is_some() =>
            {
                let task = running.ok_or(StoreError::Conflict)?;
                let start = start.ok_or(StoreError::Conflict)?;
                let (evidence_id, actual_minutes) = completed.ok_or(StoreError::Conflict)?;
                if let Some(minutes) = actual_minutes {
                    if minutes > 1440 {
                        return Err(StoreError::InvalidSubmission);
                    }
                    tx.execute(
                        "UPDATE hmaa_events SET actual_minutes=?1 WHERE id=?2 AND profile_id=1",
                        params![minutes, start.id],
                    )?;
                }
                tx.execute("DELETE FROM hmaa_drafts WHERE start_id=?", [start.id])?;
                ("concluida", Some(task), evidence_id)
            }
            _ => return Err(StoreError::Conflict),
        };
        note(&tx, &plan, event, subject, evidence_id)?;
        tx.execute(
            "UPDATE hmaa_plan SET revision=?,status=? WHERE profile_id=1",
            params![plan.revision, plan.status],
        )?;
        tx.commit()?;
        Ok(())
    }
}

#[cfg(test)]
mod time_zone_tests {
    use super::*;

    #[test]
    fn iana_budget_tracks_civil_midnight_with_seasonal_offsets() {
        let zone = tz::db().get("America/New_York").unwrap();
        let instant = |value: &str| value.parse().unwrap();
        assert!(!same_iana_day(
            "2026-01-02T04:30:00Z",
            instant("2026-01-02T12:00:00Z"),
            &zone
        ));
        assert!(same_iana_day(
            "2026-07-02T04:30:00Z",
            instant("2026-07-02T12:00:00Z"),
            &zone
        ));
        assert!(same_iana_day(
            "2026-07-02 04:30:00",
            instant("2026-07-02T12:00:00Z"),
            &zone
        ));
        assert!(!same_iana_day(
            "2026-11-02T04:30:00Z",
            instant("2026-11-02T12:00:00Z"),
            &zone
        ));
    }
}
