//! Original descriptive browser tasks. Timings are client observations.
use std::{
    collections::{BTreeMap, BTreeSet},
    sync::LazyLock,
};

use serde::{Deserialize, Serialize};

pub const REACTION_LIMIT_MS: u32 = 2_000;
pub const REACTION_TRIALS: usize = 8;
pub const MEMORY_TRIALS: usize = 4;
pub const DETECTION_TRIALS: usize = 8;
const STRUCTURE_LIMIT_MS: u32 = 4_000;
const STRUCTURE_TRIALS: usize = 8;

#[derive(Deserialize)]
struct SimpleCueDesign {
    trials: usize,
    waits_ms: Vec<u32>,
    answer_limit_ms: u32,
    scheduler_slack_ms: u32,
    early_ms: u32,
    long_frame_ms: u16,
}

static SIMPLE_CUE: LazyLock<SimpleCueDesign> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../../catalog/hmaa-simple-cue.json"))
        .expect("configuração original de sinal único inválida")
});

#[derive(Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Focus {
    Global,
    Local,
}

#[derive(Deserialize)]
struct VisualStimulus {
    focus: Focus,
    whole_cross: bool,
    parts_cross: bool,
}

static VISUAL_STIMULI: LazyLock<[VisualStimulus; STRUCTURE_TRIALS]> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../../catalog/hmaa-visual-structure.json"
    ))
    .expect("sequência original de estrutura visual")
});

#[derive(Deserialize)]
struct BinaryStimulus {
    condition: usize,
    expected: bool,
    display: String,
    object_key: Option<u8>,
    #[serde(default)]
    preview: Vec<String>,
    audio_frequencies: Option<[u16; 2]>,
    contour: Option<[[u8; 4]; 5]>,
    segments: Option<Vec<[u8; 4]>>,
    transform: Option<GridTransform>,
    trace: Option<RouteTrace>,
    proportion: Option<ProportionCase>,
    information_case: Option<InformationCase>,
    prospective_case: Option<ProspectiveCase>,
    length_case: Option<LengthCase>,
    conditional_case: Option<ConditionalCase>,
    directional_cue: Option<DirectionalCue>,
    statement_role: Option<StatementRole>,
    outcome_shape: Option<OutcomeShape>,
    length_fit: Option<LengthFit>,
    route_update: Option<RouteUpdate>,
    conditional_counts: Option<[[u8; 2]; 2]>,
    notice_comparison: Option<NoticeComparison>,
    document_search: Option<DocumentSearch>,
    planned_slots_ms: Option<[u32; 2]>,
    finite_plan: Option<FinitePlan>,
}

#[derive(Clone, Copy, PartialEq)]
enum NumberRule {
    Parity,
    DivisibleByThree,
}

impl NumberRule {
    fn matches(self, value: u8) -> bool {
        let divisor = match self {
            Self::Parity => 2,
            Self::DivisibleByThree => 3,
        };
        value.is_multiple_of(divisor)
    }
}

#[derive(Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "snake_case")]
enum LengthUnit {
    Cm,
    M,
}

#[derive(Deserialize)]
struct LengthMeasure {
    value: u16,
    unit: LengthUnit,
}

impl LengthMeasure {
    fn centimetres(&self) -> u32 {
        u32::from(self.value)
            * match self.unit {
                LengthUnit::Cm => 1,
                LengthUnit::M => 100,
            }
    }

    fn label(&self) -> String {
        let unit = match self.unit {
            LengthUnit::Cm => "cm",
            LengthUnit::M => "m",
        };
        format!("{} {unit}", self.value)
    }
}

#[derive(Deserialize)]
struct LengthFit {
    ruler: LengthMeasure,
    space: LengthMeasure,
}

#[derive(Deserialize)]
struct Notice {
    day: u8,
    hour: u8,
}

#[derive(Deserialize)]
struct NoticeComparison {
    first: Notice,
    second: Notice,
}

#[derive(Deserialize)]
struct DocumentSearch {
    target: u8,
    first: [u8; 2],
    second: [u8; 2],
}

#[derive(Deserialize)]
struct FinitePlan {
    budget: u8,
    goal: [u8; 2],
    deltas: [[u8; 2]; 2],
}

impl FinitePlan {
    fn reachable(&self) -> Option<bool> {
        if !(1..=2).contains(&self.budget)
            || self.goal == [0, 0]
            || self.goal.iter().any(|value| *value > 6)
            || self
                .deltas
                .iter()
                .any(|delta| *delta == [0, 0] || delta.iter().any(|value| *value > 3))
        {
            return None;
        }
        Some((0..=self.budget).any(|a| {
            (0..=self.budget - a).any(|b| {
                [
                    a * self.deltas[0][0] + b * self.deltas[1][0],
                    a * self.deltas[0][1] + b * self.deltas[1][1],
                ] == self.goal
            })
        }))
    }
}

#[derive(Deserialize)]
struct RouteUpdate {
    plan: usize,
    initial_open: bool,
    updated: usize,
    updated_open: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum OutcomeShape {
    Circulo,
    Quadrado,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum StatementRole {
    Registro,
    Explicacao,
}

#[derive(Deserialize)]
struct ConditionalCase {
    antecedent: bool,
    consequent: bool,
}

#[derive(Deserialize)]
struct DirectionalCue {
    right: bool,
    symbolic: bool,
}

#[derive(Clone, Copy, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
enum LengthComparison {
    AMenor,
    Iguais,
    AMaior,
}

#[derive(Deserialize)]
struct LengthCase {
    lengths: [u16; 2],
    peripheral_spacing: Option<[u16; 2]>,
    options: [LengthComparison; 3],
}

impl LengthCase {
    fn key(&self, condition: usize) -> Option<u8> {
        let [a, b] = self.lengths;
        let geometry = match a.cmp(&b) {
            std::cmp::Ordering::Less => LengthComparison::AMenor,
            std::cmp::Ordering::Equal => LengthComparison::Iguais,
            std::cmp::Ordering::Greater => LengthComparison::AMaior,
        };
        let context_valid = match self.peripheral_spacing {
            None => condition == 0,
            Some([82, 112] | [112, 82]) => condition == 1,
            Some(_) => false,
        };
        let [first, second, third] = self.options;
        if !context_valid
            || ![a, b].into_iter().all(|length| (40..=72).contains(&length))
            || first == second
            || first == third
            || second == third
        {
            return None;
        }
        self.options
            .iter()
            .position(|&option| option == geometry)
            .and_then(|index| u8::try_from(index).ok())
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum CardSymbol {
    Losango,
    Quadrado,
    Circulo,
    Semicirculo,
    Cruz,
    Triangulo,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum CardStroke {
    Continua,
    Tracejada,
}

#[derive(Deserialize)]
struct ProspectiveCase {
    symbol: CardSymbol,
    stroke: CardStroke,
}

impl ProspectiveCase {
    fn condition(&self) -> usize {
        match self.symbol {
            CardSymbol::Losango => 0,
            CardSymbol::Quadrado => 1,
            _ => 2,
        }
    }

    fn expected(&self) -> bool {
        matches!(self.stroke, CardStroke::Continua)
    }
}

#[derive(Clone, Copy, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
enum InformationOption {
    LocalAnterior,
    LocalAtual,
    InformacaoInsuficiente,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum NoticeAccess {
    ConsultaAtualizadaConfirmada,
    SomenteConsultaAnteriorConfirmada,
    ConsultaDaAtualizacaoIndeterminada,
}

#[derive(Deserialize)]
struct InformationCase {
    previous_place: String,
    updated_place: String,
    access: NoticeAccess,
    options: [InformationOption; 3],
}

impl InformationCase {
    fn key(&self, condition: usize) -> Option<u8> {
        use InformationOption::*;
        let (expected_condition, answer) = match self.access {
            NoticeAccess::ConsultaAtualizadaConfirmada => (0, LocalAtual),
            NoticeAccess::SomenteConsultaAnteriorConfirmada => (1, LocalAnterior),
            NoticeAccess::ConsultaDaAtualizacaoIndeterminada => (2, InformacaoInsuficiente),
        };
        let [a, b, c] = self.options;
        if condition != expected_condition
            || self.previous_place.trim().is_empty()
            || self.updated_place.trim().is_empty()
            || self.previous_place.trim() == self.updated_place.trim()
            || a == b
            || a == c
            || b == c
        {
            return None;
        }
        self.options
            .iter()
            .position(|option| *option == answer)
            .map(|index| index as u8)
    }
}

const PROPORTION_MAX_CARDS: u16 = 84;

#[derive(Clone, Copy, Deserialize)]
struct CardBatch {
    marked: u16,
    total: u16,
}

impl CardBatch {
    fn valid(self) -> bool {
        (1..self.total).contains(&self.marked) && self.total <= PROPORTION_MAX_CARDS
    }
}

#[derive(Deserialize)]
struct ProportionCase {
    reference: CardBatch,
    options: [CardBatch; 2],
}

impl ProportionCase {
    fn products(&self, option: CardBatch) -> [u32; 2] {
        [
            u32::from(option.marked) * u32::from(self.reference.total),
            u32::from(self.reference.marked) * u32::from(option.total),
        ]
    }

    fn reaches_a(&self) -> Option<bool> {
        if !self.reference.valid() || !self.options.into_iter().all(CardBatch::valid) {
            return None;
        }
        let matches = self.options.map(|option| {
            let [left, right] = self.products(option);
            left == right
        });
        match matches {
            [true, false] => Some(true),
            [false, true] => Some(false),
            _ => None,
        }
    }
}

#[derive(Deserialize)]
struct RouteTrace {
    start_lane: u8,
    swaps: [u8; 8],
    end_lanes: [u8; 2],
}

impl RouteTrace {
    fn reaches_a(&self) -> Option<bool> {
        let [a, b] = self.end_lanes;
        if self.start_lane >= 4 || a >= 4 || b >= 4 || a == b {
            return None;
        }
        let mut lane = self.start_lane;
        for upper in self.swaps {
            if upper >= 3 {
                return None;
            }
            if lane == upper {
                lane += 1;
            } else if lane == upper + 1 {
                lane -= 1;
            }
        }
        match lane {
            end if end == a => Some(true),
            end if end == b => Some(false),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "snake_case")]
enum GridOperation {
    #[serde(rename = "girar_90_horario")]
    GirarHorario,
    EspelharEsquerdaDireita,
}

#[derive(Deserialize)]
struct GridTransform {
    reference_grid: [String; 5],
    proposed_grid: [String; 5],
    operations: [GridOperation; 2],
}

impl GridTransform {
    fn mask(grid: &[String; 5]) -> Option<u32> {
        grid.iter().enumerate().try_fold(0, |mask, (y, row)| {
            if row.len() != 5 {
                return None;
            }
            row.bytes()
                .enumerate()
                .try_fold(mask, |mask, (x, cell)| match cell {
                    b'0' => Some(mask),
                    b'1' => Some(mask | 1 << (5 * y + x)),
                    _ => None,
                })
        })
    }

    fn apply(mask: u32, operation: GridOperation) -> u32 {
        let mut result = 0;
        for index in 0..25 {
            if mask & (1 << index) == 0 {
                continue;
            }
            let (x, y) = (index % 5, index / 5);
            let (next_x, next_y) = match operation {
                GridOperation::GirarHorario => (4 - y, x),
                GridOperation::EspelharEsquerdaDireita => (4 - x, y),
            };
            result |= 1 << (5 * next_y + next_x);
        }
        result
    }

    fn matches(&self) -> Option<bool> {
        let original = Self::mask(&self.reference_grid)?;
        let proposed = Self::mask(&self.proposed_grid)?;
        Some(self.operations.into_iter().fold(original, Self::apply) == proposed)
    }
}

impl BinaryStimulus {
    fn number_rule(&self) -> Option<(NumberRule, u8)> {
        let (question, value) = self.display.split_once("? ")?;
        let rule = match question {
            "O número é par" => NumberRule::Parity,
            "O número é múltiplo de 3" => NumberRule::DivisibleByThree,
            _ => return None,
        };
        Some((rule, value.parse().ok()?))
    }

    fn preview_frames(&self) -> usize {
        self.audio_frequencies
            .as_ref()
            .map_or(self.preview.len(), |tones| tones.len())
    }

    fn shape_order_matches(&self) -> Option<bool> {
        let length = match self.condition / 3 {
            0 => 3,
            1 => 5,
            _ => return None,
        };
        let observed: Vec<_> = self.preview.iter().map(String::as_str).collect();
        let compared: Vec<_> = self.display.split_whitespace().collect();
        let original: BTreeSet<_> = observed.iter().copied().collect();
        let proposed: BTreeSet<_> = compared.iter().copied().collect();
        if observed.len() != length
            || compared.len() != length
            || original.len() != length
            || proposed.len() != length
            || original
                .union(&proposed)
                .any(|shape| !matches!(*shape, "○" | "△" | "□" | "◇" | "☆" | "▽"))
        {
            return None;
        }
        let positions: Vec<_> = observed
            .iter()
            .zip(&compared)
            .enumerate()
            .filter_map(|(index, (before, after))| (before != after).then_some(index))
            .collect();
        let change = match positions.as_slice() {
            [] => 0,
            [left, right] if right - left == 1 && original == proposed => 1,
            [_] if original != proposed => 2,
            _ => return None,
        };
        let same_order = change == 0;
        (self.condition % 3 == change && self.expected == same_order).then_some(same_order)
    }

    fn matches_last_group_item(&self) -> Option<bool> {
        let [a, b, c, d] = self.preview.as_slice() else {
            return None;
        };
        let (g1, s1) = a.split_once(" · ")?;
        let (g2, s2) = b.split_once(" · ")?;
        let (g3, s3) = c.split_once(" · ")?;
        let (g4, s4) = d.split_once(" · ")?;
        let (requested, proposed) = self.display.split_once(" · ")?;
        let shapes = BTreeSet::from([s1, s2, s3, s4]);
        let expected_shapes = BTreeSet::from(["círculo", "quadrado", "estrela", "triângulo"]);
        if shapes != expected_shapes
            || !shapes.contains(proposed)
            || !matches!(requested, "Grupo A" | "Grupo B")
            || [g1, g2, g3, g4]
                .iter()
                .any(|group| !matches!(*group, "Grupo A" | "Grupo B"))
        {
            return None;
        }
        let mode = match self.condition {
            0 => g1 == g2 && g3 == g4 && g1 != g3,
            1 => g1 == g3 && g2 == g4 && g1 != g2,
            _ => false,
        };
        let last = [(g1, s1), (g2, s2), (g3, s3), (g4, s4)]
            .into_iter()
            .rev()
            .find(|(group, _)| *group == requested)?
            .1;
        let answer = proposed == last;
        (mode && self.expected == answer).then_some(answer)
    }

    fn expected_response(&self, kind: Kind) -> Option<bool> {
        if kind == Kind::TrocaRegra {
            let (rule, value) = self.number_rule()?;
            let answer = rule.matches(value);
            return (self.expected == answer).then_some(answer);
        }
        if kind == Kind::CompararDuracaoDeFormas {
            let [a, b] = self.planned_slots_ms?;
            let contrast = match self.condition {
                0 => (520, 800),
                1 => (480, 1000),
                _ => return None,
            };
            let answer = a > b;
            return ((a.min(b), a.max(b)) == contrast
                && self.preview == ["Forma A", "Forma B"]
                && self.display.is_empty()
                && self.expected == answer)
                .then_some(answer);
        }
        if kind == Kind::VerificarMetaComAcoesLimitadas {
            let plan = self.finite_plan.as_ref()?;
            let answer = plan.reachable()?;
            return (self.condition + 1 == usize::from(plan.budget)
                && self.display.is_empty()
                && self.preview.is_empty()
                && self.expected == answer)
                .then_some(answer);
        }
        if kind == Kind::IdentificarUltimoSimboloDeUmGrupo {
            return self.matches_last_group_item();
        }
        if kind == Kind::EscolherDocumentoQueContemUmDado {
            let search = self.document_search.as_ref()?;
            let fields = BTreeSet::from([
                search.first[0],
                search.first[1],
                search.second[0],
                search.second[1],
            ]);
            let answer = search.first.contains(&search.target);
            return (fields == BTreeSet::from([0, 1, 2, 3])
                && search.target < 4
                && self.condition < 2
                && self.display.is_empty()
                && self.preview.is_empty()
                && self.expected == answer)
                .then_some(answer);
        }
        if kind == Kind::CompararFrequenciaPorCondicao {
            let counts = self.conditional_counts?;
            let [[marked_round, plain_round], [marked_square, _]] = counts;
            let other = match self.condition {
                0 => plain_round,
                1 => marked_square,
                _ => return None,
            };
            let answer = marked_round > other;
            return (counts
                .iter()
                .flatten()
                .all(|count| (1..=12).contains(count))
                && self.display.is_empty()
                && self.preview.is_empty()
                && self.expected == answer)
                .then_some(answer);
        }
        if kind == Kind::DetectarConflitoEntreAvisos {
            let notices = self.notice_comparison.as_ref()?;
            let same_day = notices.first.day == notices.second.day;
            let answer = same_day && notices.first.hour != notices.second.hour;
            return ([&notices.first, &notices.second]
                .iter()
                .all(|notice| notice.day <= 1 && (8..=18).contains(&notice.hour))
                && self.condition == usize::from(!same_day)
                && self.display.is_empty()
                && self.preview.is_empty()
                && self.expected == answer)
                .then_some(answer);
        }
        if kind == Kind::CompararMedidasDeRegua {
            let fit = self.length_fit.as_ref()?;
            let ruler = fit.ruler.centimetres();
            let space = fit.space.centimetres();
            let answer = ruler <= space;
            return (self.condition == usize::from(fit.ruler.unit != fit.space.unit)
                && (20..=500).contains(&ruler)
                && (20..=500).contains(&space)
                && self.preview.is_empty()
                && self.display
                    == format!("Régua {} · espaço {}", fit.ruler.label(), fit.space.label())
                && self.expected == answer)
                .then_some(answer);
        }
        if kind == Kind::JulgarRotaAposAviso {
            let update = self.route_update.as_ref()?;
            let routes = ['A', 'B'];
            let (planned, mentioned) = (routes.get(update.plan)?, routes.get(update.updated)?);
            let [preview] = self.preview.as_slice() else {
                return None;
            };
            let state = |open| if open { "aberta" } else { "fechada" };
            let applies = update.plan == update.updated;
            let answer = if applies {
                update.updated_open
            } else {
                update.initial_open
            };
            return (self.condition == usize::from(applies)
                && update.updated_open != update.initial_open
                && *preview
                    == format!(
                        "Plano pela rota {planned} · inicialmente {}",
                        state(update.initial_open)
                    )
                && self.display
                    == format!("Aviso · rota {mentioned} {}", state(update.updated_open))
                && self.expected == answer)
                .then_some(answer);
        }
        if kind == Kind::ConferirOrdemDeFormas {
            return self.shape_order_matches();
        }
        if kind == Kind::PreverSimbolosEmTresTrechos {
            let circle = matches!(self.outcome_shape.as_ref()?, OutcomeShape::Circulo);
            return (self.condition < 3 && self.expected == circle && self.display.is_empty())
                .then_some(circle);
        }
        if kind == Kind::CompararDirecaoComFinalPareado {
            let tones = [260, 292, 328, 368, 413, 463, 520, 584, 655, 735];
            let [first, second] = self.audio_frequencies?;
            let pair = tones.windows(3).position(|window| {
                second == window[1] && (first == window[0] || first == window[2])
            })?;
            let choice = first < second;
            return (self.condition == pair / 4
                && self.expected == choice
                && self.display.is_empty()
                && self.preview.is_empty())
            .then_some(choice);
        }
        if matches!(
            kind,
            Kind::ClassificarContornoSonoro | Kind::CompararSeAAlturaSonoraMudou
        ) {
            let pair = match self.condition {
                0 => [330, 495],
                1 => [440, 660],
                _ => return None,
            };
            let [first, second] = self.audio_frequencies?;
            let different = first != second;
            let choice = if kind == Kind::CompararSeAAlturaSonoraMudou {
                different
            } else if different {
                first < second
            } else {
                return None;
            };
            return (pair.contains(&first)
                && pair.contains(&second)
                && self.expected == choice
                && self.display.is_empty()
                && self.preview.is_empty())
            .then_some(choice);
        }
        if kind == Kind::LocalizarAlvoEmDuasLinhas {
            let (upper, lower) = self.display.split_once(" │ ")?;
            let width = match self.condition {
                0 => 2,
                1 => 3,
                _ => return None,
            };
            let target_above = upper.split_whitespace().any(|symbol| symbol == "△");
            let count = upper
                .split_whitespace()
                .chain(lower.split_whitespace())
                .filter(|symbol| *symbol == "△")
                .count();
            return (upper.split_whitespace().count() == width
                && lower.split_whitespace().count() == width
                && count == 1
                && self.expected == target_above)
                .then_some(target_above);
        }
        if kind == Kind::ReconhecerArranjoAposExposicoes {
            let [first, blank, target] = self.preview.as_slice() else {
                return None;
            };
            let expected_first = match self.condition {
                0 => "·",
                1 => target,
                _ => return None,
            };
            let recognized = self.display == *target;
            return (first == expected_first
                && blank == "·"
                && target != "·"
                && self.expected == recognized)
                .then_some(recognized);
        }
        if kind == Kind::DetectarAlvoEmDuasSeries {
            let target = match self.display.as_str() {
                "○" => true,
                "◇" => false,
                _ => return None,
            };
            return (self.condition < 2 && self.expected == target).then_some(target);
        }
        if kind == Kind::CompararPadroesPareados {
            let (first, second) = self.display.split_once(" │ ")?;
            let size = match self.condition {
                0 => 3,
                1 => 4,
                _ => return None,
            };
            let equal = first == second;
            return (first.split_whitespace().count() == size
                && second.split_whitespace().count() == size
                && self.expected == equal)
                .then_some(equal);
        }
        if kind == Kind::DetectarAlvoComDistrator {
            let symbols = self.display.split_whitespace();
            let stars = symbols.clone().filter(|symbol| *symbol == "✦").count();
            let targets = symbols.clone().filter(|symbol| *symbol == "△").count();
            return (self.condition < 2
                && symbols.count() == 6
                && stars == self.condition
                && targets <= 1
                && self.expected == (targets == 1))
                .then_some(targets == 1);
        }
        if kind == Kind::ClassificacaoDadoEExplicacao {
            let explanation = matches!(self.statement_role.as_ref()?, StatementRole::Explicacao);
            return (self.expected == explanation).then_some(explanation);
        }
        if kind == Kind::DirecaoOlharEsquematico {
            let cue = self.directional_cue.as_ref()?;
            return (self.condition == usize::from(cue.symbolic) && self.expected == cue.right)
                .then_some(cue.right);
        }
        if kind == Kind::ContraexemploCondicional {
            let case = self.conditional_case.as_ref()?;
            let condition = 2 * usize::from(case.antecedent) + usize::from(case.consequent);
            let response = case.antecedent && !case.consequent;
            return (self.condition == condition && self.expected == response).then_some(response);
        }
        if kind == Kind::ComparacaoSegmentosEmContexto {
            let derived = self.length_case.as_ref()?.key(self.condition)?;
            return (self.object_key == Some(derived) && self.expected).then_some(true);
        }
        if kind == Kind::ClassificacaoComAcaoAdiada {
            let case = self.prospective_case.as_ref()?;
            return (self.condition == case.condition() && self.expected == case.expected())
                .then_some(case.expected());
        }
        if kind == Kind::AcessoInformacaoPersonagem {
            let derived = self.information_case.as_ref()?.key(self.condition)?;
            return (self.object_key == Some(derived) && self.expected).then_some(true);
        }
        if kind == Kind::ProporcoesCartoes {
            return self.proportion.as_ref()?.reaches_a();
        }
        if kind == Kind::RastreamentoEspacial {
            return self.trace.as_ref()?.reaches_a();
        }
        if kind == Kind::TransformacaoVisual {
            return self.transform.as_ref()?.matches();
        }
        if kind == Kind::ContornoEmbutido {
            let contour = self.contour.as_ref()?;
            let segments = self.segments.as_ref()?;
            let max_x = contour.iter().flat_map(|&[x1, _, x2, _]| [x1, x2]).max()?;
            let max_y = contour.iter().flat_map(|&[_, y1, _, y2]| [y1, y2]).max()?;
            let offsets_x = 0..=5_u8.checked_sub(max_x)?;
            let offsets_y = 0..=5_u8.checked_sub(max_y)?;
            return Some(offsets_x.into_iter().any(|dx| {
                offsets_y.clone().any(|dy| {
                    contour.iter().all(|&[x1, y1, x2, y2]| {
                        segments.contains(&[x1 + dx, y1 + dy, x2 + dx, y2 + dy])
                    })
                })
            }));
        }
        if kind != Kind::AtribuicaoFonteExterna {
            return Some(self.expected);
        }
        self.preview.iter().find_map(|entry| {
            let (source, item) = entry.split_once(" · ")?;
            if item != self.display {
                return None;
            }
            match source {
                "Fonte A" => Some(true),
                "Fonte B" => Some(false),
                _ => None,
            }
        })
    }
}

#[derive(Deserialize)]
struct BinaryDesign {
    labels: Vec<String>,
    preview_step_ms: Option<u32>,
    max_slot_deviation_ms: Option<u32>,
    post_preview_ms: Option<u32>,
    limit_ms: u32,
    trials: Vec<BinaryStimulus>,
}

static BINARY_DESIGNS: LazyLock<BTreeMap<Kind, BinaryDesign>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../../catalog/hmaa-binary-stimuli.json"))
        .expect("estímulos binários originais")
});

#[derive(Clone, Copy, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
enum RecallCondition {
    Visual,
    Verbal,
}

#[derive(Deserialize)]
struct RecallStimulus {
    pair: u8,
    condition: RecallCondition,
    target: [u8; 3],
    distractors: [String; 3],
}

#[derive(Deserialize)]
struct RecallDesign {
    step_ms: u32,
    trials: Vec<RecallStimulus>,
}

static RECALL_DESIGN: LazyLock<RecallDesign> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../../catalog/hmaa-verbal-interference.json"
    ))
    .expect("estímulos originais de evocação serial")
});

const PRIOR_LIST_FORMS: u16 = 4 * 2 * 3 * 3 * 3 * 3;

#[derive(Deserialize)]
struct PriorListDesign {
    version: u8,
    step_ms: u32,
    gap_ms: u32,
    answer_limit_ms: u32,
    banks: Vec<[String; 12]>,
}

static PRIOR_LIST_DESIGN: LazyLock<PriorListDesign> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../../catalog/hmaa-prior-list-intrusion.json"
    ))
    .expect("estímulos originais de reconstrução da lista recente")
});

struct PriorListKey {
    close: bool,
    earlier: [u8; 3],
    recent: [u8; 3],
    options: [u8; 9],
}

impl PriorListKey {
    fn new(form: u16, index: usize) -> Self {
        let form = usize::from(form);
        let pair = index / 2;
        let close = (index % 2) ^ (pair % 2) ^ (form / 4 % 2) == 1;
        let recent_group = (form % 4 + index) % 4;
        let close_group = recent_group ^ (1 << (pair % 2));
        let far_group = recent_group ^ 3;
        let earlier_group = if close { close_group } else { far_group };
        let [a, b, x, y] = [8, 24, 72, 216].map(|place| form / place % 3);
        let ordered = |group: usize, offset: usize| {
            std::array::from_fn(|position| (3 * group + (position + pair + offset) % 3) as u8)
        };
        let mut options = [0; 9];
        for (class, group) in [recent_group, close_group, far_group]
            .into_iter()
            .enumerate()
        {
            let row = (class + pair + x) % 3;
            for base in 0..3 {
                let column = (base + pair + y) % 3;
                options[3 * row + column] = (3 * group + base) as u8;
            }
        }
        Self {
            close,
            earlier: ordered(earlier_group, a),
            recent: ordered(recent_group, b),
            options,
        }
    }
}

#[derive(Clone, Copy, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
enum PriorListEnd {
    Completa,
    Tempo,
    Recusa,
    Interrompida,
}

#[derive(Clone, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
struct PriorListTrial {
    earlier_ms: Option<u32>,
    gap_ms: Option<u32>,
    recent_ms: Option<u32>,
    recall_ms: Option<u32>,
    choice: [Option<u8>; 3],
    input: Option<Input>,
    end: PriorListEnd,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct PriorListBlock {
    form: u16,
    fixture_version: u8,
    trials: Vec<PriorListTrial>,
}

impl PriorListTrial {
    fn valid(&self, key: &PriorListKey, design: &PriorListDesign) -> bool {
        let shown = [self.earlier_ms, self.gap_ms, self.recent_ms, self.recall_ms];
        if shown
            .windows(2)
            .any(|pair| pair[0].is_none() && pair[1].is_some())
        {
            return false;
        }
        for (observed, nominal) in
            shown
                .into_iter()
                .zip([3 * design.step_ms, design.gap_ms, 3 * design.step_ms])
        {
            if observed.is_some_and(|ms| !(nominal - 100..=nominal + 800).contains(&ms)) {
                return false;
            }
        }
        let mut seen = [false; 12];
        let any_choice = self.choice.iter().any(Option::is_some);
        if self.choice.iter().flatten().any(|code| {
            !key.options.contains(code) || std::mem::replace(&mut seen[usize::from(*code)], true)
        }) || any_choice != self.input.is_some()
            || any_choice && self.recall_ms.is_none()
        {
            return false;
        }
        let limit = design.answer_limit_ms;
        match self.end {
            PriorListEnd::Completa => self.recall_ms.is_some_and(|ms| ms < limit),
            PriorListEnd::Tempo => self
                .recall_ms
                .is_some_and(|ms| (limit..=limit + 800).contains(&ms)),
            PriorListEnd::Recusa => !any_choice && self.recall_ms.is_some_and(|ms| ms < limit),
            PriorListEnd::Interrompida => true,
        }
    }

    fn elapsed_ms(&self) -> u64 {
        [self.earlier_ms, self.gap_ms, self.recent_ms, self.recall_ms]
            .into_iter()
            .flatten()
            .map(u64::from)
            .sum()
    }
}

#[derive(Clone, Copy, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
enum SpatialOrder {
    Direta,
    Inversa,
}

#[derive(Deserialize)]
struct SpatialOrderStimulus {
    condition: SpatialOrder,
    positions: [u8; 3],
}

impl SpatialOrderStimulus {
    fn expected(&self) -> [u8; 3] {
        let mut expected = self.positions;
        if self.condition == SpatialOrder::Inversa {
            expected.reverse();
        }
        expected
    }
}

#[derive(Deserialize)]
struct SpatialOrderDesign {
    step_ms: u32,
    rule_delay_ms: u32,
    answer_limit_ms: u32,
    trials: Vec<SpatialOrderStimulus>,
}

static SPATIAL_ORDER: LazyLock<SpatialOrderDesign> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../../catalog/hmaa-spatial-reordering.json"
    ))
    .expect("sequência original de reordenação espacial")
});

#[derive(Clone, Copy, Deserialize, Eq, Ord, PartialEq, PartialOrd, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    EscolhaVisual,
    SinalVisualUnico,
    MemoriaEspacial,
    ReordenacaoEspacial,
    MemoriaVerbal,
    EvocacaoInterferenciaVerbal,
    ReconstrucaoListaRecente,
    DeteccaoVisual,
    EstruturaVisual,
    BuscaVisual,
    PistaEspacial,
    AvisoTemporal,
    IntegracaoRegioesVisuais,
    PadraoNumerico,
    ReconhecimentoVerbal,
    ReconhecimentoArranjos,
    ParesFiguraPalavra,
    AtribuicaoFonteExterna,
    ContornoEmbutido,
    TransformacaoVisual,
    RastreamentoEspacial,
    ProporcoesCartoes,
    AcessoInformacaoPersonagem,
    ClassificacaoComAcaoAdiada,
    ComparacaoSegmentosEmContexto,
    ConcordanciaGramatical,
    AtualizacaoMemoria,
    TrocaRegra,
    MonitoramentoSequencial,
    ConflitoSimbolico,
    PrevisaoComRetorno,
    ConfiancaLogica,
    ContraexemploCondicional,
    DirecaoOlharEsquematico,
    ClassificacaoDadoEExplicacao,
    CompararPadroesPareados,
    DetectarAlvoComDistrator,
    DetectarAlvoEmDuasSeries,
    ReconhecerArranjoAposExposicoes,
    LocalizarAlvoEmDuasLinhas,
    ClassificarContornoSonoro,
    CompararSeAAlturaSonoraMudou,
    CompararDirecaoComFinalPareado,
    PreverSimbolosEmTresTrechos,
    ConferirOrdemDeFormas,
    CompararMedidasDeRegua,
    JulgarRotaAposAviso,
    CompararFrequenciaPorCondicao,
    DetectarConflitoEntreAvisos,
    IdentificarUltimoSimboloDeUmGrupo,
    EscolherDocumentoQueContemUmDado,
    CompararDuracaoDeFormas,
    VerificarMetaComAcoesLimitadas,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum Device {
    Computador,
    Celular,
    Tablet,
    Indefinido,
}

#[derive(Clone, Copy, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Input {
    Teclado,
    Mouse,
    Toque,
    Outro,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Reaction {
    target: u8,
    choice: Option<u8>,
    latency_ms: Option<u32>,
    frame_ms: u16,
    input: Option<Input>,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct SimpleCueTrial {
    planned_wait_ms: u32,
    onset_ms: Option<u32>,
    end_ms: u32,
    frame_ms: Option<u16>,
    input: Option<Input>,
}

impl SimpleCueTrial {
    fn valid(&self) -> bool {
        let design = &*SIMPLE_CUE;
        if !design.waits_ms.contains(&self.planned_wait_ms) {
            return false;
        }
        match (self.onset_ms, self.frame_ms) {
            (Some(onset), Some(frame)) => {
                let Some(window) = self.end_ms.checked_sub(onset) else {
                    return false;
                };
                (self.planned_wait_ms..=self.planned_wait_ms + design.scheduler_slack_ms)
                    .contains(&onset)
                    && (1..=design.scheduler_slack_ms as u16).contains(&frame)
                    && if self.input.is_some() {
                        window <= design.answer_limit_ms
                    } else {
                        (design.answer_limit_ms
                            ..=design.answer_limit_ms + design.scheduler_slack_ms)
                            .contains(&window)
                    }
            }
            (None, None) => {
                self.input.is_some()
                    && self.end_ms <= self.planned_wait_ms + design.scheduler_slack_ms
            }
            _ => false,
        }
    }

    fn response_latency(&self) -> Option<u32> {
        self.input?;
        self.end_ms.checked_sub(self.onset_ms?)
    }
}

fn recorded_median(mut latencies: Vec<u32>) -> Option<f64> {
    if latencies.is_empty() {
        return None;
    }
    latencies.sort_unstable();
    let count = latencies.len();
    Some((f64::from(latencies[(count - 1) / 2]) + f64::from(latencies[count / 2])) / 2.0)
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Memory {
    target: [u8; 3],
    choice: [u8; 3],
    presentation_ms: u32,
    input: Input,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum SpatialOrderEnd {
    Completa,
    Tempo,
    Recusa,
    Interrompida,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct SpatialOrderTrial {
    shown_cells: u8,
    presentation_ms: u32,
    rule_delay_ms: Option<u32>,
    recall_ms: Option<u32>,
    choice: Vec<u8>,
    input: Option<Input>,
    end: SpatialOrderEnd,
}

impl SpatialOrderTrial {
    fn valid(&self) -> bool {
        let design = &*SPATIAL_ORDER;
        if !(1..=3).contains(&self.shown_cells)
            || self.choice.len() > 3
            || self
                .choice
                .iter()
                .enumerate()
                .any(|(index, cell)| *cell >= 9 || self.choice[..index].contains(cell))
            || self.input.is_some() == self.choice.is_empty()
        {
            return false;
        }
        let last_frame = design.step_ms * u32::from(self.shown_cells - 1);
        if self.presentation_ms < last_frame.saturating_sub(100) {
            return false;
        }
        match (self.rule_delay_ms, self.recall_ms) {
            (None, None) => {
                self.choice.is_empty() && matches!(self.end, SpatialOrderEnd::Interrompida)
            }
            (Some(delay), Some(recall)) => {
                let display = design.step_ms * 3;
                let nominal_gap = design.rule_delay_ms;
                let limit = design.answer_limit_ms;
                self.shown_cells == 3
                    && (display.saturating_sub(100)..=display + 800).contains(&self.presentation_ms)
                    && (nominal_gap.saturating_sub(100)..=nominal_gap + 800).contains(&delay)
                    && match self.end {
                        SpatialOrderEnd::Completa => self.choice.len() == 3 && recall <= limit,
                        SpatialOrderEnd::Tempo => {
                            self.choice.len() < 3 && (limit..=limit + 800).contains(&recall)
                        }
                        SpatialOrderEnd::Recusa => self.choice.len() < 3 && recall < limit,
                        SpatialOrderEnd::Interrompida => self.choice.len() < 3,
                    }
            }
            _ => false,
        }
    }

    fn elapsed_ms(&self) -> u64 {
        u64::from(self.presentation_ms)
            + u64::from(self.rule_delay_ms.unwrap_or(0))
            + u64::from(self.recall_ms.unwrap_or(0))
    }
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct VerbalMemory {
    target: [u8; 3],
    choice: [u8; 3],
    presentation_ms: u32,
    recall_ms: u32,
    option_order: [u8; 9],
    input: Input,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct SerialRecall {
    pair: u8,
    condition: RecallCondition,
    target: [u8; 3],
    choice: [Option<u8>; 3],
    presentation_ms: u32,
    interval_ms: u32,
    recall_ms: u32,
    input: Input,
}

impl SerialRecall {
    fn matches(&self, stimulus: &RecallStimulus, step_ms: u32) -> bool {
        let timing_matches = |elapsed: u32, steps: usize| {
            let nominal = step_ms * steps as u32;
            (nominal - 100..=nominal + 800).contains(&elapsed)
        };
        self.pair == stimulus.pair
            && self.condition == stimulus.condition
            && self.target == stimulus.target
            && timing_matches(self.presentation_ms, stimulus.target.len())
            && timing_matches(self.interval_ms, stimulus.distractors.len())
            && self.choice.iter().flatten().all(|&code| code <= 9)
    }

    fn elapsed_ms(&self) -> u64 {
        u64::from(self.presentation_ms) + u64::from(self.interval_ms) + u64::from(self.recall_ms)
    }
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum InterruptionReason {
    PaginaOculta,
    PerdaDeFoco,
    Manual,
    TemporizacaoIrregular,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Interruption {
    reason: InterruptionReason,
    elapsed_ms: u32,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Detection {
    signal_present: bool,
    response: Option<bool>,
    onset_ms: u32,
    response_ms: Option<u32>,
    frame_ms: u16,
    input: Option<Input>,
    confidence: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    object_choice: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    preview_ms: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    preview_slots_ms: Option<[u32; 2]>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    proportion_procedure: Option<ProportionProcedure>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    information_detail: Option<InformationDetail>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    prospective_window: Option<ProspectiveWindow>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    length_disposition: Option<LengthDisposition>,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum LengthDisposition {
    Indeterminacao,
    Recusa,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum WindowEnd {
    Completa,
    Pulada,
    Interrompida,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct ProspectiveAction {
    at_ms: u32,
    input: Input,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct ProspectiveWindow {
    end: WindowEnd,
    ended_ms: u32,
    action: Option<ProspectiveAction>,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
enum InformationDetail {
    Abstention,
    Reason { basis: InformationBasis },
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum InformationBasis {
    AvisoAnterior,
    AvisoAtualizado,
    AcessoIndeterminado,
    Outro,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(tag = "method", rename_all = "snake_case", deny_unknown_fields)]
enum ProportionProcedure {
    SomenteMarcados,
    SomenteTotais,
    Produtos {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pair: Option<[u16; 2]>,
    },
    Indeterminado,
}

impl ProportionProcedure {
    fn valid(self) -> bool {
        match self {
            Self::Produtos { pair: Some(pair) } => pair
                .into_iter()
                .all(|value| value <= PROPORTION_MAX_CARDS.pow(2)),
            _ => true,
        }
    }
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Block {
    EscolhaVisual { trials: Vec<Reaction> },
    SinalVisualUnico { trials: Vec<SimpleCueTrial> },
    MemoriaEspacial { trials: Vec<Memory> },
    ReordenacaoEspacial { trials: Vec<SpatialOrderTrial> },
    MemoriaVerbal { trials: Vec<VerbalMemory> },
    EvocacaoInterferenciaVerbal { trials: Vec<SerialRecall> },
    ReconstrucaoListaRecente(PriorListBlock),
    DeteccaoVisual { trials: Vec<Detection> },
    EstruturaVisual { trials: Vec<Detection> },
    BuscaVisual { trials: Vec<Detection> },
    PistaEspacial { trials: Vec<Detection> },
    AvisoTemporal { trials: Vec<Detection> },
    IntegracaoRegioesVisuais { trials: Vec<Detection> },
    PadraoNumerico { trials: Vec<Detection> },
    ReconhecimentoVerbal { trials: Vec<Detection> },
    ReconhecimentoArranjos { trials: Vec<Detection> },
    ParesFiguraPalavra { trials: Vec<Detection> },
    AtribuicaoFonteExterna { trials: Vec<Detection> },
    ContornoEmbutido { trials: Vec<Detection> },
    TransformacaoVisual { trials: Vec<Detection> },
    RastreamentoEspacial { trials: Vec<Detection> },
    ProporcoesCartoes { trials: Vec<Detection> },
    AcessoInformacaoPersonagem { trials: Vec<Detection> },
    ClassificacaoComAcaoAdiada { trials: Vec<Detection> },
    ComparacaoSegmentosEmContexto { trials: Vec<Detection> },
    ConcordanciaGramatical { trials: Vec<Detection> },
    AtualizacaoMemoria { trials: Vec<Detection> },
    TrocaRegra { trials: Vec<Detection> },
    MonitoramentoSequencial { trials: Vec<Detection> },
    ConflitoSimbolico { trials: Vec<Detection> },
    PrevisaoComRetorno { trials: Vec<Detection> },
    ConfiancaLogica { trials: Vec<Detection> },
    ContraexemploCondicional { trials: Vec<Detection> },
    DirecaoOlharEsquematico { trials: Vec<Detection> },
    ClassificacaoDadoEExplicacao { trials: Vec<Detection> },
    CompararPadroesPareados { trials: Vec<Detection> },
    DetectarAlvoComDistrator { trials: Vec<Detection> },
    DetectarAlvoEmDuasSeries { trials: Vec<Detection> },
    ReconhecerArranjoAposExposicoes { trials: Vec<Detection> },
    LocalizarAlvoEmDuasLinhas { trials: Vec<Detection> },
    ClassificarContornoSonoro { trials: Vec<Detection> },
    CompararSeAAlturaSonoraMudou { trials: Vec<Detection> },
    CompararDirecaoComFinalPareado { trials: Vec<Detection> },
    PreverSimbolosEmTresTrechos { trials: Vec<Detection> },
    ConferirOrdemDeFormas { trials: Vec<Detection> },
    CompararMedidasDeRegua { trials: Vec<Detection> },
    JulgarRotaAposAviso { trials: Vec<Detection> },
    CompararFrequenciaPorCondicao { trials: Vec<Detection> },
    DetectarConflitoEntreAvisos { trials: Vec<Detection> },
    IdentificarUltimoSimboloDeUmGrupo { trials: Vec<Detection> },
    EscolherDocumentoQueContemUmDado { trials: Vec<Detection> },
    CompararDuracaoDeFormas { trials: Vec<Detection> },
    VerificarMetaComAcoesLimitadas { trials: Vec<Detection> },
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Submission {
    device: Device,
    interruptions: u16,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    interruption_events: Vec<Interruption>,
    duration_ms: u32,
    block: Block,
}

#[derive(Deserialize, Serialize)]
pub struct Report {
    pub draft: Submission,
    summary: Summary,
}

#[derive(Deserialize, Serialize)]
struct Summary {
    trials: usize,
    exact: usize,
    omissions: usize,
    early: usize,
    long_frames: usize,
    misplaced: usize,
    median_correct_latency_ms: Option<f64>,
    interpretation: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    detection: Option<DetectionCounts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    structure: Option<[VisualCounts; 2]>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    conditions: Option<Vec<ConditionResult>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    confidence_accuracy: Option<ConfidenceAccuracy>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    serial_recall: Option<[SerialRecallCounts; 2]>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    spatial_order: Option<[SpatialOrderCounts; 2]>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    prior_list: Option<[PriorListCounts; 2]>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    proportion_procedure: Option<ProportionProcedureCounts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    rule_switch: Option<RuleSwitchCounts>,
}

#[derive(Default, Deserialize, Serialize)]
struct RuleSwitchCounts {
    same_expected_answer: usize,
    current_only: usize,
    prior_only: usize,
    omitted_when_distinct: usize,
}

fn rule_switch_counts(trials: &[Detection], design: &BinaryDesign) -> Option<RuleSwitchCounts> {
    let mut counts = RuleSwitchCounts::default();
    let mut previous: Option<NumberRule> = None;
    for (trial, stimulus) in trials.iter().zip(&design.trials) {
        let (current, value) = stimulus.number_rule()?;
        let condition = previous.map_or(0, |rule| 1 + usize::from(rule != current));
        if condition != stimulus.condition {
            return None;
        }
        if let Some(prior) = previous.filter(|rule| *rule != current) {
            let current_answer = current.matches(value);
            if current_answer == prior.matches(value) {
                counts.same_expected_answer += 1;
            } else {
                match trial.response {
                    Some(answer) if answer == current_answer => counts.current_only += 1,
                    Some(_) => counts.prior_only += 1,
                    None => counts.omitted_when_distinct += 1,
                }
            }
        }
        previous = Some(current);
    }
    Some(counts)
}

#[derive(Default, Deserialize, Serialize)]
struct ProportionProcedureCounts {
    raw_count_only: usize,
    arithmetic_discrepancy: usize,
    verified_products: usize,
    incorrect_choice_with_verified_products: usize,
    undetermined: usize,
}

impl ProportionProcedureCounts {
    fn record(&mut self, trial: &Detection, stimulus: &ProportionCase) {
        let Some(response) = trial.response else {
            return;
        };
        match trial.proportion_procedure {
            Some(ProportionProcedure::SomenteMarcados | ProportionProcedure::SomenteTotais) => {
                self.raw_count_only += 1;
            }
            Some(ProportionProcedure::Produtos {
                pair: Some(reported),
            }) => {
                let option = stimulus.options[usize::from(!response)];
                if reported.map(u32::from) == stimulus.products(option) {
                    self.verified_products += 1;
                    self.incorrect_choice_with_verified_products +=
                        usize::from(stimulus.reaches_a() != Some(response));
                } else {
                    self.arithmetic_discrepancy += 1;
                }
            }
            _ => self.undetermined += 1,
        }
    }
}

#[derive(Default, Deserialize, Serialize)]
struct SerialRecallCounts {
    positions: usize,
    exact: usize,
    misplaced: usize,
    intrusions: usize,
    omissions: usize,
}

impl SerialRecallCounts {
    fn add(&mut self, trial: &SerialRecall) {
        self.record(&trial.target, &trial.choice);
    }

    fn record(&mut self, target: &[u8; 3], choice: &[Option<u8>; 3]) {
        for (position, response) in choice.iter().enumerate() {
            self.positions += 1;
            match response {
                None => self.omissions += 1,
                Some(code) if *code == target[position] => self.exact += 1,
                Some(code) if target.contains(code) => self.misplaced += 1,
                Some(_) => self.intrusions += 1,
            }
        }
    }
}

#[derive(Default, Deserialize, Serialize)]
struct PriorListCounts {
    planned: usize,
    valid: usize,
    timed_out: usize,
    refused: usize,
    interrupted: usize,
    positions: usize,
    exact: usize,
    misplaced: usize,
    earlier_choices: usize,
    unseen_choices: usize,
    omissions: usize,
}

impl PriorListCounts {
    fn record(&mut self, trial: &PriorListTrial, key: &PriorListKey) {
        match trial.end {
            PriorListEnd::Tempo => self.timed_out += 1,
            PriorListEnd::Recusa => {
                self.refused += 1;
                return;
            }
            PriorListEnd::Interrompida => {
                self.interrupted += 1;
                return;
            }
            PriorListEnd::Completa => {}
        }
        self.valid += 1;
        for (expected, choice) in key.recent.iter().zip(trial.choice) {
            self.positions += 1;
            match choice {
                Some(code) if code == *expected => self.exact += 1,
                Some(code) if key.recent.contains(&code) => self.misplaced += 1,
                Some(code) if key.earlier.contains(&code) => self.earlier_choices += 1,
                Some(_) => self.unseen_choices += 1,
                None => self.omissions += 1,
            }
        }
    }
}

#[derive(Default, Deserialize, Serialize)]
struct SpatialOrderCounts {
    completed: usize,
    timed_out: usize,
    refused: usize,
    interrupted: usize,
    positions: SerialRecallCounts,
}

impl SpatialOrderCounts {
    fn record(&mut self, trial: &SpatialOrderTrial, stimulus: &SpatialOrderStimulus) {
        match trial.end {
            SpatialOrderEnd::Completa => self.completed += 1,
            SpatialOrderEnd::Tempo => self.timed_out += 1,
            SpatialOrderEnd::Recusa => {
                self.refused += 1;
                return;
            }
            SpatialOrderEnd::Interrompida => {
                self.interrupted += 1;
                return;
            }
        }
        let choice = std::array::from_fn(|index| trial.choice.get(index).copied());
        self.positions.record(&stimulus.expected(), &choice);
    }
}

#[derive(Default, Deserialize, Serialize)]
struct ConfidenceAccuracy {
    stated: usize,
    missing_among_answers: usize,
    brier: Option<f64>,
}

fn confidence_accuracy(trials: &[Detection]) -> ConfidenceAccuracy {
    let mut result = ConfidenceAccuracy::default();
    let mut sum = 0.;
    for trial in trials {
        if let Some(choice) = trial.response {
            if let Some(probability) = trial.confidence {
                let probability = (f64::from(probability) * 20. + 30.) / 100.;
                let correct = f64::from(u8::from(choice == trial.signal_present));
                sum += (probability - correct).powi(2);
                result.stated += 1;
            } else {
                result.missing_among_answers += 1;
            }
        }
    }
    result.brier = (result.stated > 0).then(|| sum / result.stated as f64);
    result
}

#[derive(Default, Deserialize, Serialize)]
struct VisualCounts {
    trials: usize,
    correct: usize,
    errors: usize,
    omissions: usize,
    confidence_responses: usize,
}

#[derive(Deserialize, Serialize)]
struct ConditionResult {
    label: String,
    counts: VisualCounts,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    recognition: Option<DetectionCounts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    information: Option<InformationCounts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    prospective: Option<ProspectiveCounts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    length_dispositions: Option<LengthDispositions>,
}

#[derive(Default, Deserialize, Serialize)]
struct LengthDispositions {
    indeterminate: usize,
    refused: usize,
}

#[derive(Default, Deserialize, Serialize)]
struct ProspectiveCounts {
    complete_marked: usize,
    complete_unmarked: usize,
    partial_marked: usize,
    skipped: usize,
    interrupted: usize,
    full_classification_omissions: usize,
}

impl ProspectiveCounts {
    fn record(&mut self, trial: &Detection, window: &ProspectiveWindow) {
        match window.end {
            WindowEnd::Completa => {
                self.complete_marked += usize::from(window.action.is_some());
                self.complete_unmarked += usize::from(window.action.is_none());
                self.full_classification_omissions += usize::from(trial.response.is_none());
            }
            WindowEnd::Pulada => self.skipped += 1,
            WindowEnd::Interrompida => self.interrupted += 1,
        }
        self.partial_marked +=
            usize::from(!matches!(window.end, WindowEnd::Completa) && window.action.is_some());
    }
}

#[derive(Default, Deserialize, Serialize)]
struct InformationCounts {
    insufficient_information: usize,
    voluntary_abstentions: usize,
    timed_omissions: usize,
    justifications: usize,
}

#[derive(Default, Deserialize, Serialize)]
struct DetectionCounts {
    hits: usize,
    false_alarms: usize,
    misses: usize,
    correct_rejections: usize,
    confidence_responses: usize,
}

impl DetectionCounts {
    fn record_response(&mut self, signal_present: bool, response: bool) {
        match (signal_present, response) {
            (true, true) => self.hits += 1,
            (false, true) => self.false_alarms += 1,
            (true, false) => self.misses += 1,
            (false, false) => self.correct_rejections += 1,
        }
    }
}

impl Block {
    fn binary(&self) -> Option<(&[Detection], &BinaryDesign, Kind)> {
        let (trials, kind) = match self {
            Self::BuscaVisual { trials } => (trials, Kind::BuscaVisual),
            Self::PistaEspacial { trials } => (trials, Kind::PistaEspacial),
            Self::AvisoTemporal { trials } => (trials, Kind::AvisoTemporal),
            Self::IntegracaoRegioesVisuais { trials } => (trials, Kind::IntegracaoRegioesVisuais),
            Self::PadraoNumerico { trials } => (trials, Kind::PadraoNumerico),
            Self::ReconhecimentoVerbal { trials } => (trials, Kind::ReconhecimentoVerbal),
            Self::ReconhecimentoArranjos { trials } => (trials, Kind::ReconhecimentoArranjos),
            Self::ParesFiguraPalavra { trials } => (trials, Kind::ParesFiguraPalavra),
            Self::AtribuicaoFonteExterna { trials } => (trials, Kind::AtribuicaoFonteExterna),
            Self::ContornoEmbutido { trials } => (trials, Kind::ContornoEmbutido),
            Self::TransformacaoVisual { trials } => (trials, Kind::TransformacaoVisual),
            Self::RastreamentoEspacial { trials } => (trials, Kind::RastreamentoEspacial),
            Self::ProporcoesCartoes { trials } => (trials, Kind::ProporcoesCartoes),
            Self::ComparacaoSegmentosEmContexto { trials } => {
                (trials, Kind::ComparacaoSegmentosEmContexto)
            }
            Self::ClassificacaoComAcaoAdiada { trials } => {
                (trials, Kind::ClassificacaoComAcaoAdiada)
            }
            Self::AcessoInformacaoPersonagem { trials } => {
                (trials, Kind::AcessoInformacaoPersonagem)
            }
            Self::ConcordanciaGramatical { trials } => (trials, Kind::ConcordanciaGramatical),
            Self::AtualizacaoMemoria { trials } => (trials, Kind::AtualizacaoMemoria),
            Self::TrocaRegra { trials } => (trials, Kind::TrocaRegra),
            Self::MonitoramentoSequencial { trials } => (trials, Kind::MonitoramentoSequencial),
            Self::ConflitoSimbolico { trials } => (trials, Kind::ConflitoSimbolico),
            Self::PrevisaoComRetorno { trials } => (trials, Kind::PrevisaoComRetorno),
            Self::ConfiancaLogica { trials } => (trials, Kind::ConfiancaLogica),
            Self::ContraexemploCondicional { trials } => (trials, Kind::ContraexemploCondicional),
            Self::DirecaoOlharEsquematico { trials } => (trials, Kind::DirecaoOlharEsquematico),
            Self::ClassificacaoDadoEExplicacao { trials } => {
                (trials, Kind::ClassificacaoDadoEExplicacao)
            }
            Self::CompararPadroesPareados { trials } => (trials, Kind::CompararPadroesPareados),
            Self::DetectarAlvoComDistrator { trials } => (trials, Kind::DetectarAlvoComDistrator),
            Self::DetectarAlvoEmDuasSeries { trials } => (trials, Kind::DetectarAlvoEmDuasSeries),
            Self::ReconhecerArranjoAposExposicoes { trials } => {
                (trials, Kind::ReconhecerArranjoAposExposicoes)
            }
            Self::LocalizarAlvoEmDuasLinhas { trials } => (trials, Kind::LocalizarAlvoEmDuasLinhas),
            Self::ClassificarContornoSonoro { trials } => (trials, Kind::ClassificarContornoSonoro),
            Self::CompararSeAAlturaSonoraMudou { trials } => {
                (trials, Kind::CompararSeAAlturaSonoraMudou)
            }
            Self::CompararDirecaoComFinalPareado { trials } => {
                (trials, Kind::CompararDirecaoComFinalPareado)
            }
            Self::PreverSimbolosEmTresTrechos { trials } => {
                (trials, Kind::PreverSimbolosEmTresTrechos)
            }
            Self::ConferirOrdemDeFormas { trials } => (trials, Kind::ConferirOrdemDeFormas),
            Self::CompararMedidasDeRegua { trials } => (trials, Kind::CompararMedidasDeRegua),
            Self::JulgarRotaAposAviso { trials } => (trials, Kind::JulgarRotaAposAviso),
            Self::CompararFrequenciaPorCondicao { trials } => {
                (trials, Kind::CompararFrequenciaPorCondicao)
            }
            Self::DetectarConflitoEntreAvisos { trials } => {
                (trials, Kind::DetectarConflitoEntreAvisos)
            }
            Self::IdentificarUltimoSimboloDeUmGrupo { trials } => {
                (trials, Kind::IdentificarUltimoSimboloDeUmGrupo)
            }
            Self::EscolherDocumentoQueContemUmDado { trials } => {
                (trials, Kind::EscolherDocumentoQueContemUmDado)
            }
            Self::CompararDuracaoDeFormas { trials } => (trials, Kind::CompararDuracaoDeFormas),
            Self::VerificarMetaComAcoesLimitadas { trials } => {
                (trials, Kind::VerificarMetaComAcoesLimitadas)
            }

            _ => return None,
        };
        Some((trials, &BINARY_DESIGNS[&kind], kind))
    }
}

impl Summary {
    fn record_binary(&mut self, counts: &mut VisualCounts, trial: &Detection) {
        counts.trials += 1;
        self.long_frames += usize::from(trial.frame_ms > 50);
        counts.confidence_responses += usize::from(trial.confidence.is_some());
        if matches!(
            trial.information_detail,
            Some(InformationDetail::Abstention)
        ) || trial.length_disposition.is_some()
        {
            return;
        }
        match trial.response {
            None if trial
                .prospective_window
                .as_ref()
                .is_some_and(|window| !matches!(window.end, WindowEnd::Completa)) => {}
            None => {
                counts.omissions += 1;
                self.omissions += 1;
            }
            Some(response) if response == trial.signal_present => {
                counts.correct += 1;
                self.exact += 1;
            }
            Some(_) => counts.errors += 1,
        }
    }

    fn record_memory<'a>(&mut self, trials: impl Iterator<Item = (&'a [u8; 3], &'a [u8; 3])>) {
        for (target, choice) in trials {
            self.trials += 1;
            for (index, word) in choice.iter().enumerate() {
                self.exact += usize::from(*word == target[index]);
                self.misplaced += usize::from(*word != target[index] && target.contains(word));
            }
        }
    }
}

fn unique_cells(cells: &[u8; 3]) -> bool {
    cells.iter().all(|&x| x < 9)
        && cells[0] != cells[1]
        && cells[0] != cells[2]
        && cells[1] != cells[2]
}

impl Detection {
    fn prospective_valid(&self, kind: Kind, duration_ms: u32, limit: u32) -> bool {
        if kind != Kind::ClassificacaoComAcaoAdiada {
            return self.prospective_window.is_none();
        }
        let Some(window) = &self.prospective_window else {
            return false;
        };
        let Some(exposure) = window.ended_ms.checked_sub(self.onset_ms) else {
            return false;
        };
        self.confidence.is_none()
            && window.ended_ms <= duration_ms
            && match window.end {
                WindowEnd::Completa => (limit..=limit + 800).contains(&exposure),
                WindowEnd::Pulada => exposure < limit,
                WindowEnd::Interrompida => true,
            }
            && self
                .response_ms
                .is_none_or(|response| response <= window.ended_ms)
            && window.action.as_ref().is_none_or(|action| {
                action.at_ms > self.onset_ms
                    && action.at_ms <= window.ended_ms
                    && action.at_ms - self.onset_ms <= limit
            })
    }

    fn information_valid(&self, case: Option<&InformationCase>, kind: Kind) -> bool {
        if kind != Kind::AcessoInformacaoPersonagem {
            return self.information_detail.is_none();
        }
        case.is_some()
            && self.object_choice.is_none_or(|choice| choice < 3)
            && match self.information_detail {
                Some(InformationDetail::Abstention) => self.response.is_none(),
                Some(InformationDetail::Reason { .. }) => self.response.is_some(),
                None => true,
            }
    }

    fn object_matches(&self, key: Option<u8>) -> bool {
        match (key, self.object_choice, self.response) {
            (None, None, _) | (Some(_), None, None) => true,
            (Some(key), Some(choice), Some(correct)) => choice < 4 && correct == (choice == key),
            _ => false,
        }
    }

    fn preview_matches(&self, design: &BinaryDesign, stimulus: &BinaryStimulus) -> bool {
        let frames = stimulus.preview_frames();
        let nominal = if let Some(planned) = stimulus.planned_slots_ms {
            let (Some(observed), Some(elapsed), Some(tolerance)) = (
                self.preview_slots_ms,
                self.preview_ms,
                design.max_slot_deviation_ms,
            ) else {
                return false;
            };
            let total = u64::from(observed[0]) + u64::from(observed[1]);
            if !(1..=120).contains(&tolerance)
                || observed
                    .iter()
                    .zip(planned)
                    .any(|(actual, plan)| actual.abs_diff(plan) > tolerance)
                || (observed[0] > observed[1]) != stimulus.expected
                || !(total.saturating_sub(3)..=total + 100).contains(&u64::from(elapsed))
            {
                return false;
            }
            Some(planned.iter().sum::<u32>())
        } else {
            if self.preview_slots_ms.is_some() {
                return false;
            }
            design.preview_step_ms.map(|step| step * frames as u32)
        };
        match (nominal, self.preview_ms) {
            (None, None) => frames == 0,
            (Some(expected), Some(ms)) => {
                frames > 0
                    && (expected.saturating_sub(if stimulus.planned_slots_ms.is_some() {
                        240
                    } else {
                        100
                    })..=expected + 800)
                        .contains(&ms)
                    && ms < self.onset_ms
                    && design
                        .post_preview_ms
                        .is_none_or(|gap| self.onset_ms - ms >= gap)
            }
            _ => false,
        }
    }

    fn valid(&self, duration_ms: u32, limit_ms: u32, kind: Kind) -> bool {
        (450..=10_000).contains(&self.onset_ms)
            && self.onset_ms <= duration_ms
            && (1..=2_000).contains(&self.frame_ms)
            && self.proportion_procedure.is_none_or(|procedure| {
                kind == Kind::ProporcoesCartoes && self.response.is_some() && procedure.valid()
            })
            && (kind != Kind::ComparacaoSegmentosEmContexto
                || self.object_choice.is_none_or(|choice| choice < 3))
            && self.length_disposition.is_none_or(|_| {
                kind == Kind::ComparacaoSegmentosEmContexto && self.response.is_none()
            })
            && match (self.response, self.response_ms, self.input, self.confidence) {
                (None, None, None, None) => true,
                (Some(_), Some(time), Some(_), confidence) => {
                    time <= duration_ms
                        && time
                            .checked_sub(self.onset_ms)
                            .is_some_and(|latency| (1..=limit_ms).contains(&latency))
                        && confidence.is_none_or(|value| (1..=3).contains(&value))
                }
                _ => false,
            }
    }
}

impl Submission {
    pub fn preserves_prior_list(&self, previous: &Self) -> bool {
        match (&self.block, &previous.block) {
            (
                Block::ReconstrucaoListaRecente(current),
                Block::ReconstrucaoListaRecente(previous),
            ) => {
                current.form == previous.form
                    && current.fixture_version == previous.fixture_version
                    && current.trials.starts_with(&previous.trials)
            }
            _ => false,
        }
    }

    pub fn valid(&self, kind: Kind, complete: bool) -> bool {
        if self.interruptions > 200
            || self.duration_ms > 3_600_000
            || self.interruption_events.len() > usize::from(self.interruptions).min(12)
            || self
                .interruption_events
                .iter()
                .any(|event| event.elapsed_ms > self.duration_ms)
            || !self
                .interruption_events
                .windows(2)
                .all(|events| events[0].elapsed_ms <= events[1].elapsed_ms)
        {
            return false;
        }
        let length = |observed: usize, target: usize| {
            observed <= target && (!complete || observed == target)
        };
        if let Some((trials, design, expected_kind)) = self.block.binary() {
            let windows = || {
                trials
                    .iter()
                    .filter_map(|trial| trial.prospective_window.as_ref())
            };
            return kind == expected_kind
                && (kind != Kind::ClassificacaoComAcaoAdiada
                    || (windows()
                        .map(|window| u64::from(window.ended_ms))
                        .sum::<u64>()
                        <= u64::from(self.duration_ms)
                        && windows()
                            .filter(|window| matches!(window.end, WindowEnd::Interrompida))
                            .count()
                            <= usize::from(self.interruptions)))
                && length(trials.len(), design.trials.len())
                && trials.iter().zip(&design.trials).all(|(trial, stimulus)| {
                    Some(trial.signal_present) == stimulus.expected_response(kind)
                        && trial.object_matches(stimulus.object_key)
                        && trial.information_valid(stimulus.information_case.as_ref(), kind)
                        && trial.prospective_valid(kind, self.duration_ms, design.limit_ms)
                        && trial.preview_matches(design, stimulus)
                        && trial.valid(self.duration_ms, design.limit_ms, kind)
                });
        }
        match &self.block {
            Block::SinalVisualUnico { trials } if kind == Kind::SinalVisualUnico => {
                length(trials.len(), SIMPLE_CUE.trials)
                    && trials.iter().all(SimpleCueTrial::valid)
                    && trials.iter().map(|row| u64::from(row.end_ms)).sum::<u64>()
                        <= u64::from(self.duration_ms)
            }
            Block::EscolhaVisual { trials } if kind == Kind::EscolhaVisual => {
                length(trials.len(), REACTION_TRIALS)
                    && trials.iter().all(|trial| {
                        trial.target < 2
                            && (1..=2_000).contains(&trial.frame_ms)
                            && match (trial.choice, trial.latency_ms, trial.input) {
                                (None, None, None) => true,
                                (Some(side), Some(latency), Some(_)) => {
                                    side < 2 && (1..=REACTION_LIMIT_MS).contains(&latency)
                                }
                                _ => false,
                            }
                    })
            }
            Block::ReordenacaoEspacial { trials } if kind == Kind::ReordenacaoEspacial => {
                length(trials.len(), SPATIAL_ORDER.trials.len())
                    && trials.iter().all(SpatialOrderTrial::valid)
                    && trials
                        .iter()
                        .map(SpatialOrderTrial::elapsed_ms)
                        .sum::<u64>()
                        <= u64::from(self.duration_ms)
                    && trials
                        .iter()
                        .filter(|row| matches!(row.end, SpatialOrderEnd::Interrompida))
                        .count()
                        <= usize::from(self.interruptions)
            }
            Block::MemoriaEspacial { trials } if kind == Kind::MemoriaEspacial => {
                length(trials.len(), MEMORY_TRIALS)
                    && trials.iter().all(|trial| {
                        unique_cells(&trial.target)
                            && unique_cells(&trial.choice)
                            && (1_500..=15_000).contains(&trial.presentation_ms)
                    })
            }
            Block::MemoriaVerbal { trials } if kind == Kind::MemoriaVerbal => {
                length(trials.len(), MEMORY_TRIALS)
                    && trials.iter().all(|trial| {
                        let mut options = trial.option_order;
                        options.sort_unstable();
                        unique_cells(&trial.target)
                            && unique_cells(&trial.choice)
                            && options == [0, 1, 2, 3, 4, 5, 6, 7, 8]
                            && (1_500..=15_000).contains(&trial.presentation_ms)
                            && trial.recall_ms <= self.duration_ms
                            && trial.presentation_ms.saturating_add(trial.recall_ms)
                                <= self.duration_ms
                    })
            }
            Block::EvocacaoInterferenciaVerbal { trials }
                if kind == Kind::EvocacaoInterferenciaVerbal =>
            {
                let design = &*RECALL_DESIGN;
                length(trials.len(), design.trials.len())
                    && trials
                        .iter()
                        .zip(&design.trials)
                        .all(|(trial, stimulus)| trial.matches(stimulus, design.step_ms))
                    && trials.iter().map(SerialRecall::elapsed_ms).sum::<u64>()
                        <= u64::from(self.duration_ms)
            }
            Block::ReconstrucaoListaRecente(block) if kind == Kind::ReconstrucaoListaRecente => {
                let PriorListBlock {
                    form,
                    fixture_version,
                    trials,
                } = block;
                let design = &*PRIOR_LIST_DESIGN;
                *form < PRIOR_LIST_FORMS
                    && *fixture_version == design.version
                    && length(trials.len(), design.banks.len())
                    && trials
                        .iter()
                        .enumerate()
                        .all(|(index, trial)| trial.valid(&PriorListKey::new(*form, index), design))
                    && trials.iter().map(PriorListTrial::elapsed_ms).sum::<u64>()
                        <= u64::from(self.duration_ms)
                    && trials
                        .iter()
                        .filter(|trial| trial.end == PriorListEnd::Interrompida)
                        .count()
                        <= usize::from(self.interruptions)
            }
            Block::DeteccaoVisual { trials } if kind == Kind::DeteccaoVisual => {
                let present = trials.iter().filter(|trial| trial.signal_present).count();
                length(trials.len(), DETECTION_TRIALS)
                    && present <= DETECTION_TRIALS / 2
                    && trials.len() - present <= DETECTION_TRIALS / 2
                    && trials.iter().all(|trial| {
                        trial.preview_ms.is_none()
                            && trial.object_matches(None)
                            && trial.information_valid(None, kind)
                            && trial.prospective_window.is_none()
                            && trial.valid(self.duration_ms, REACTION_LIMIT_MS, kind)
                    })
            }
            Block::EstruturaVisual { trials } if kind == Kind::EstruturaVisual => {
                length(trials.len(), STRUCTURE_TRIALS)
                    && trials
                        .iter()
                        .zip(&*VISUAL_STIMULI)
                        .all(|(trial, stimulus)| {
                            let expected = match stimulus.focus {
                                Focus::Global => stimulus.whole_cross,
                                Focus::Local => stimulus.parts_cross,
                            };
                            trial.signal_present == expected
                                && trial.object_matches(None)
                                && trial.information_valid(None, kind)
                                && trial.prospective_window.is_none()
                                && trial.preview_ms.is_none()
                                && trial.valid(self.duration_ms, STRUCTURE_LIMIT_MS, kind)
                        })
            }
            _ => false,
        }
    }

    pub fn report(self) -> Report {
        let mut summary = Summary {
            trials: 0, exact: 0, omissions: 0, early: 0, long_frames: 0, misplaced: 0,
            median_correct_latency_ms: None,
            detection: None,
            structure: None,
            conditions: None,
            confidence_accuracy: None,
            serial_recall: None, spatial_order: None, prior_list: None,
            proportion_procedure: None,
            rule_switch: None,
            interpretation: "Observação descritiva nesta execução. O relógio do navegador não mede a emissão física do estímulo nem o atraso do dispositivo de entrada.".into(),
        };
        match &self.block {
            Block::SinalVisualUnico { trials } => {
                let mut latencies = Vec::new();
                summary.trials = trials.len();
                for trial in trials {
                    let long = trial
                        .frame_ms
                        .is_some_and(|frame| frame > SIMPLE_CUE.long_frame_ms);
                    summary.long_frames += usize::from(long);
                    match trial.response_latency() {
                        None if trial.input.is_none() => summary.omissions += 1,
                        None => summary.early += 1,
                        Some(latency) if latency < SIMPLE_CUE.early_ms => summary.early += 1,
                        Some(latency) => {
                            summary.exact += 1;
                            if !long {
                                latencies.push(latency);
                            }
                        }
                    }
                }
                summary.median_correct_latency_ms = recorded_median(latencies);
                summary.interpretation = "Intervalos do relógio do navegador entre a marca de apresentação e o acionamento. Os limites de antecipação e quadro demorado são operacionais. A resolução do relógio, a renderização e o dispositivo afetam o registro. Uma execução isolada não estima velocidade cognitiva nem fornece latência física.".into();
            }
            Block::EscolhaVisual { trials } => {
                let mut latencies = Vec::new();
                summary.trials = trials.len();
                for trial in trials {
                    summary.long_frames += usize::from(trial.frame_ms > 50);
                    let Some(latency) = trial.latency_ms else {
                        summary.omissions += 1;
                        continue;
                    };
                    if latency < 100 {
                        summary.early += 1;
                    } else if trial.choice == Some(trial.target) {
                        summary.exact += 1;
                        if trial.frame_ms <= 50 {
                            latencies.push(latency);
                        }
                    }
                }
                summary.median_correct_latency_ms = recorded_median(latencies);
            }
            Block::ReordenacaoEspacial { trials } => {
                let mut counts = [SpatialOrderCounts::default(), SpatialOrderCounts::default()];
                for (trial, stimulus) in trials.iter().zip(&SPATIAL_ORDER.trials) {
                    counts[usize::from(stimulus.condition == SpatialOrder::Inversa)]
                        .record(trial, stimulus);
                }
                summary.trials = trials.len();
                summary.exact = counts.iter().map(|row| row.positions.exact).sum();
                summary.omissions = counts.iter().map(|row| row.positions.omissions).sum();
                summary.misplaced = counts.iter().map(|row| row.positions.misplaced).sum();
                summary.spatial_order = Some(counts);
                summary.interpretation = "Contagens descritivas das oportunidades completas por regra. Pausas, lembrança, ordem, leitura da regra e dispositivo afetam a resposta. Janelas recusadas ou interrompidas mantêm apenas as escolhas efetivamente registradas.".into();
            }
            Block::MemoriaEspacial { trials } => {
                summary.record_memory(trials.iter().map(|row| (&row.target, &row.choice)));
            }
            Block::MemoriaVerbal { trials } => {
                summary.record_memory(trials.iter().map(|row| (&row.target, &row.choice)));
            }
            Block::EvocacaoInterferenciaVerbal { trials } => {
                let mut counts = [SerialRecallCounts::default(), SerialRecallCounts::default()];
                for trial in trials {
                    counts[usize::from(trial.condition == RecallCondition::Verbal)].add(trial);
                }
                summary.trials = trials.len();
                summary.exact = counts.iter().map(|count| count.exact).sum();
                summary.omissions = counts.iter().map(|count| count.omissions).sum();
                summary.misplaced = counts.iter().map(|count| count.misplaced).sum();
                summary.serial_recall = Some(counts);
                summary.interpretation = "Contagens descritivas por condição, sem escore. Leitura, digitação, ordem fixa, prática e diferenças visuais podem influenciar as respostas.".into();
            }
            Block::ReconstrucaoListaRecente(PriorListBlock { form, trials, .. }) => {
                let mut counts = [PriorListCounts::default(), PriorListCounts::default()];
                for index in 0..PRIOR_LIST_DESIGN.banks.len() {
                    let key = PriorListKey::new(*form, index);
                    let row = &mut counts[usize::from(key.close)];
                    row.planned += 1;
                    if let Some(trial) = trials.get(index) {
                        row.record(trial, &key);
                    }
                }
                summary.trials = trials.len();
                summary.exact = counts.iter().map(|count| count.exact).sum();
                summary.omissions = counts.iter().map(|count| count.omissions).sum();
                summary.misplaced = counts.iter().map(|count| count.misplaced).sum();
                summary.prior_list = Some(counts);
                summary.interpretation = "Reconstrução com opções nesta execução. A leitura, a familiaridade com os itens, a busca na grade, a prática e o dispositivo podem influenciar as escolhas. Os tempos são marcas do navegador e as tentativas compartilham a mesma ocasião.".into();
            }
            Block::DeteccaoVisual { trials } => {
                let mut counts = DetectionCounts::default();
                summary.trials = trials.len();
                for trial in trials {
                    summary.long_frames += usize::from(trial.frame_ms > 50);
                    counts.confidence_responses += usize::from(trial.confidence.is_some());
                    let Some(response) = trial.response else {
                        summary.omissions += 1;
                        continue;
                    };
                    if trial
                        .response_ms
                        .unwrap_or(trial.onset_ms)
                        .saturating_sub(trial.onset_ms)
                        < 100
                    {
                        summary.early += 1;
                    }
                    counts.record_response(trial.signal_present, response);
                }
                summary.exact = counts.hits + counts.correct_rejections;
                summary.detection = Some(counts);
            }
            Block::EstruturaVisual { trials } => {
                let mut conditions = [VisualCounts::default(), VisualCounts::default()];
                summary.trials = trials.len();
                for (trial, stimulus) in trials.iter().zip(&*VISUAL_STIMULI) {
                    summary.record_binary(
                        &mut conditions[usize::from(stimulus.focus == Focus::Local)],
                        trial,
                    );
                }
                summary.structure = Some(conditions);
            }
            Block::BuscaVisual { .. }
            | Block::PistaEspacial { .. }
            | Block::AvisoTemporal { .. }
            | Block::IntegracaoRegioesVisuais { .. }
            | Block::PadraoNumerico { .. }
            | Block::ReconhecimentoVerbal { .. }
            | Block::ReconhecimentoArranjos { .. }
            | Block::ParesFiguraPalavra { .. }
            | Block::AtribuicaoFonteExterna { .. }
            | Block::ContornoEmbutido { .. }
            | Block::TransformacaoVisual { .. }
            | Block::RastreamentoEspacial { .. }
            | Block::ProporcoesCartoes { .. }
            | Block::AcessoInformacaoPersonagem { .. }
            | Block::ClassificacaoComAcaoAdiada { .. }
            | Block::ComparacaoSegmentosEmContexto { .. }
            | Block::ConcordanciaGramatical { .. }
            | Block::AtualizacaoMemoria { .. }
            | Block::TrocaRegra { .. }
            | Block::MonitoramentoSequencial { .. }
            | Block::ConflitoSimbolico { .. }
            | Block::PrevisaoComRetorno { .. }
            | Block::ConfiancaLogica { .. }
            | Block::ContraexemploCondicional { .. }
            | Block::DirecaoOlharEsquematico { .. }
            | Block::ClassificacaoDadoEExplicacao { .. }
            | Block::CompararPadroesPareados { .. }
            | Block::DetectarAlvoComDistrator { .. }
            | Block::DetectarAlvoEmDuasSeries { .. }
            | Block::ReconhecerArranjoAposExposicoes { .. }
            | Block::LocalizarAlvoEmDuasLinhas { .. }
            | Block::ClassificarContornoSonoro { .. }
            | Block::CompararSeAAlturaSonoraMudou { .. }
            | Block::CompararDirecaoComFinalPareado { .. }
            | Block::PreverSimbolosEmTresTrechos { .. }
            | Block::ConferirOrdemDeFormas { .. }
            | Block::CompararMedidasDeRegua { .. }
            | Block::JulgarRotaAposAviso { .. }
            | Block::CompararFrequenciaPorCondicao { .. }
            | Block::DetectarConflitoEntreAvisos { .. }
            | Block::IdentificarUltimoSimboloDeUmGrupo { .. }
            | Block::EscolherDocumentoQueContemUmDado { .. }
            | Block::CompararDuracaoDeFormas { .. }
            | Block::VerificarMetaComAcoesLimitadas { .. } => {
                let (trials, design, kind) = self.block.binary().expect("protocolo binário");
                let mut conditions: Vec<_> = design
                    .labels
                    .iter()
                    .map(|label| ConditionResult {
                        label: label.clone(),
                        counts: VisualCounts::default(),
                        recognition: matches!(
                            kind,
                            Kind::ReconhecimentoArranjos
                                | Kind::ParesFiguraPalavra
                                | Kind::ReconhecerArranjoAposExposicoes
                        )
                        .then(DetectionCounts::default),
                        information: (kind == Kind::AcessoInformacaoPersonagem)
                            .then(InformationCounts::default),
                        prospective: (kind == Kind::ClassificacaoComAcaoAdiada)
                            .then(ProspectiveCounts::default),
                        length_dispositions: (kind == Kind::ComparacaoSegmentosEmContexto)
                            .then(LengthDispositions::default),
                    })
                    .collect();
                summary.trials = trials.len();
                let mut procedure =
                    (kind == Kind::ProporcoesCartoes).then(ProportionProcedureCounts::default);
                for (trial, stimulus) in trials.iter().zip(&design.trials) {
                    let condition = &mut conditions[stimulus.condition];
                    summary.record_binary(&mut condition.counts, trial);
                    if let Some(counts) = &mut condition.length_dispositions {
                        match trial.length_disposition {
                            Some(LengthDisposition::Indeterminacao) => counts.indeterminate += 1,
                            Some(LengthDisposition::Recusa) => counts.refused += 1,
                            None => {}
                        }
                    }
                    if let (Some(counts), Some(window)) =
                        (&mut condition.prospective, &trial.prospective_window)
                    {
                        counts.record(trial, window);
                    }
                    if let (Some(counts), Some(case)) =
                        (&mut condition.information, &stimulus.information_case)
                    {
                        counts.insufficient_information += usize::from(
                            trial
                                .object_choice
                                .and_then(|index| case.options.get(usize::from(index)))
                                == Some(&InformationOption::InformacaoInsuficiente),
                        );
                        counts.voluntary_abstentions += usize::from(matches!(
                            trial.information_detail,
                            Some(InformationDetail::Abstention)
                        ));
                        counts.timed_omissions += usize::from(
                            trial.response.is_none() && trial.information_detail.is_none(),
                        );
                        counts.justifications += usize::from(matches!(
                            trial.information_detail,
                            Some(InformationDetail::Reason { .. })
                        ));
                    }
                    if let (Some(procedure), Some(case)) = (&mut procedure, &stimulus.proportion) {
                        procedure.record(trial, case);
                    }
                    if let Some(recognition) = &mut condition.recognition {
                        recognition.confidence_responses = condition.counts.confidence_responses;
                        if let Some(response) = trial.response {
                            recognition.record_response(trial.signal_present, response);
                        }
                    }
                }
                summary.conditions = Some(conditions);
                summary.proportion_procedure = procedure;
                if kind == Kind::ConfiancaLogica {
                    summary.confidence_accuracy = Some(confidence_accuracy(trials));
                }
                if kind == Kind::TrocaRegra {
                    summary.rule_switch = rule_switch_counts(trials, design);
                }
            }
        }
        Report {
            draft: self,
            summary,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn single_visual_cue_preserves_anticipations_and_checks_the_recorded_window() {
        let mut payload = json!({"device":"celular","interruptions":1,"duration_ms":7500,
        "block":{"kind":"sinal_visual_unico","trials":[
            {"planned_wait_ms":700,"onset_ms":null,"end_ms":650,"frame_ms":null,"input":"toque"},
            {"planned_wait_ms":950,"onset_ms":980,"end_ms":1020,"frame_ms":16,"input":"toque"},
            {"planned_wait_ms":700,"onset_ms":730,"end_ms":920,"frame_ms":16,"input":"toque"},
            {"planned_wait_ms":700,"onset_ms":780,"end_ms":1020,"frame_ms":80,"input":"toque"},
            {"planned_wait_ms":1200,"onset_ms":1240,"end_ms":3242,"frame_ms":16,"input":null}
        ]}});
        let submission: Submission = serde_json::from_value(payload.clone()).unwrap();
        assert!(submission.valid(Kind::SinalVisualUnico, false));
        assert!(!submission.valid(Kind::SinalVisualUnico, true));
        assert!(!submission.valid(Kind::EscolhaVisual, false));
        let summary = submission.report().summary;
        assert_eq!((summary.trials, summary.exact, summary.early), (5, 2, 2));
        assert_eq!((summary.omissions, summary.long_frames), (1, 1));
        assert_eq!(summary.median_correct_latency_ms, Some(190.0));
        for (index, field, value) in [
            (0, "input", json!(null)),
            (1, "planned_wait_ms", json!(999)),
            (2, "end_ms", json!(729)),
            (3, "frame_ms", json!(null)),
            (4, "end_ms", json!(3239)),
        ] {
            let mut tampered = payload.clone();
            tampered["block"]["trials"][index][field] = value;
            let tampered: Submission = serde_json::from_value(tampered).unwrap();
            assert!(!tampered.valid(Kind::SinalVisualUnico, false), "{field}");
        }
        payload["duration_ms"] = json!(6800);
        let inconsistent: Submission = serde_json::from_value(payload).unwrap();
        assert!(!inconsistent.valid(Kind::SinalVisualUnico, false));
    }

    #[test]
    fn describes_omissions_early_replies_and_frame_quality_separately() {
        let payload = json!({"device":"computador","interruptions":2,"duration_ms":6000,
        "block":{"kind":"escolha_visual","trials":[
            {"target":0,"choice":0,"latency_ms":180,"frame_ms":16,"input":"teclado"},
            {"target":0,"choice":0,"latency_ms":200,"frame_ms":20,"input":"teclado"},
            {"target":1,"choice":1,"latency_ms":400,"frame_ms":80,"input":"mouse"},
            {"target":1,"choice":1,"latency_ms":65,"frame_ms":16,"input":"toque"},
            {"target":0,"choice":null,"latency_ms":null,"frame_ms":16,"input":null},
        ]}});
        let import: Submission = serde_json::from_value(payload).unwrap();
        assert!(import.valid(Kind::EscolhaVisual, false));
        assert!(!import.valid(Kind::EscolhaVisual, true));
        let result = import.report().summary;
        assert_eq!(
            (
                result.exact,
                result.early,
                result.omissions,
                result.long_frames
            ),
            (3, 1, 1, 1)
        );
        assert_eq!(result.median_correct_latency_ms, Some(190.0));
    }

    #[test]
    fn rejects_invalid_positions_and_reports_recalled_elements_out_of_order() {
        let payload = json!({"device":"tablet","interruptions":0,"duration_ms":5000,
            "block":{"kind":"memoria_espacial","trials":[{"target":[0,1,2],"choice":[0,2,1],"presentation_ms":1820,"input":"toque"}]}});
        let import: Submission = serde_json::from_value(payload).unwrap();
        assert!(import.valid(Kind::MemoriaEspacial, false));
        assert!(!import.valid(Kind::EscolhaVisual, false));
        assert!(!unique_cells(&[1, 1, 2]));
        let summary = import.report().summary;
        assert_eq!((summary.exact, summary.misplaced), (1, 2));
    }
    #[test]
    fn detection_preserves_misses_omissions_and_software_timing_separately() {
        let row = |signal_present, response: Option<bool>, time, confidence| {
            json!({
                "signal_present":signal_present, "response":response, "onset_ms":550,
                "response_ms":time,"frame_ms":16,"input":response.map(|_|"teclado"),"confidence":confidence
            })
        };
        let mut payload = json!({"device":"celular","interruptions":1,"duration_ms":6000,
        "interruption_events":[{"reason":"pagina_oculta","elapsed_ms":1000}],
        "block":{"kind":"deteccao_visual","trials":[
            row(true,Some(true),Some(750),Some(2)), row(false,Some(true),Some(710),None),
            row(true,Some(false),Some(880),None), row(false,Some(false),Some(640),None),
            row(false,None,None,None)
        ]}});
        let submission: Submission = serde_json::from_value(payload.clone()).unwrap();
        assert!(submission.valid(Kind::DeteccaoVisual, false));
        assert!(!submission.valid(Kind::DeteccaoVisual, true));
        let summary = submission.report().summary;
        let detection = summary.detection.unwrap();
        assert_eq!(
            (
                detection.hits,
                detection.false_alarms,
                detection.misses,
                detection.correct_rejections
            ),
            (1, 1, 1, 1)
        );
        assert_eq!(
            (
                summary.omissions,
                summary.early,
                detection.confidence_responses
            ),
            (1, 1, 1)
        );
        payload["block"]["trials"][0]["response_ms"] = json!(400);
        assert!(
            !serde_json::from_value::<Submission>(payload.clone())
                .unwrap()
                .valid(Kind::DeteccaoVisual, false)
        );
        payload["block"]["trials"][0]["response_ms"] = json!(750);
        payload["interruption_events"][0]["elapsed_ms"] = json!(6001);
        assert!(
            !serde_json::from_value::<Submission>(payload)
                .unwrap()
                .valid(Kind::DeteccaoVisual, false)
        );
    }
    #[test]
    fn visual_structure_checks_the_stimulus_key_and_separates_conditions() {
        let trials: Vec<_> = VISUAL_STIMULI.iter().enumerate().map(|(index, stimulus)| {
            let expected = if stimulus.focus == Focus::Global { stimulus.whole_cross } else { stimulus.parts_cross };
            if index == 0 {
                json!({"signal_present":expected,"response":null,"onset_ms":550,"response_ms":null,
                       "frame_ms":16,"input":null,"confidence":null})
            } else {
                json!({"signal_present":expected,"response":expected,"onset_ms":550,"response_ms":3000,
                       "frame_ms":16,"input":"teclado","confidence":2})
            }
        }).collect();
        let mut record = json!({"device":"celular","interruptions":0,"duration_ms":25000,
            "block":{"kind":"estrutura_visual","trials":trials}});
        let parsed: Submission = serde_json::from_value(record.clone()).unwrap();
        assert!(parsed.valid(Kind::EstruturaVisual, true));
        let counts = parsed.report().summary.structure.unwrap();
        assert_eq!(
            (counts[0].correct, counts[0].omissions, counts[1].correct),
            (3, 1, 4)
        );
        record["block"]["trials"][1]["signal_present"] = json!(false);
        assert!(
            !serde_json::from_value::<Submission>(record)
                .unwrap()
                .valid(Kind::EstruturaVisual, true)
        );
    }

    #[test]
    fn experimental_previews_require_exposure_and_preserve_earlier_serialization() {
        for (kind, code) in [
            (
                Kind::ClassificarContornoSonoro,
                "classificar_contorno_sonoro",
            ),
            (
                Kind::CompararSeAAlturaSonoraMudou,
                "comparar_se_a_altura_sonora_mudou",
            ),
            (
                Kind::CompararDirecaoComFinalPareado,
                "comparar_direcao_com_final_pareado",
            ),
            (Kind::ReconhecimentoVerbal, "reconhecimento_verbal"),
            (Kind::ReconhecimentoArranjos, "reconhecimento_arranjos"),
            (Kind::ParesFiguraPalavra, "pares_figura_palavra"),
            (
                Kind::ReconhecerArranjoAposExposicoes,
                "reconhecer_arranjo_apos_exposicoes",
            ),
            (Kind::AtribuicaoFonteExterna, "atribuicao_fonte_externa"),
            (Kind::PistaEspacial, "pista_espacial"),
            (Kind::AvisoTemporal, "aviso_temporal"),
            (Kind::IntegracaoRegioesVisuais, "integracao_regioes_visuais"),
            (Kind::AtualizacaoMemoria, "atualizacao_memoria"),
            (Kind::MonitoramentoSequencial, "monitoramento_sequencial"),
        ] {
            let d = &BINARY_DESIGNS[&kind];
            let trial = &d.trials[0];
            let nominal = d.preview_step_ms.unwrap() * trial.preview_frames() as u32;
            let record = json!({"device":"celular","interruptions":0,"duration_ms":7000,
                "block":{"kind":code,"trials":[{"signal_present":trial.expected,"response":null,
                    "onset_ms":nominal+700,"response_ms":null,"frame_ms":16,"input":null,"confidence":null}]}});
            assert!(
                !serde_json::from_value::<Submission>(record.clone())
                    .unwrap()
                    .valid(kind, false)
            );
            let mut recorded = record;
            recorded["block"]["trials"][0]["preview_ms"] = json!(nominal);
            if let Some(gap) = d.post_preview_ms {
                let mut early = recorded.clone();
                early["block"]["trials"][0]["onset_ms"] = json!(nominal + gap - 1);
                assert!(
                    !serde_json::from_value::<Submission>(early)
                        .unwrap()
                        .valid(kind, false)
                );
            }
            if kind == Kind::AtribuicaoFonteExterna {
                let mut wrong = recorded.clone();
                wrong["block"]["trials"][0]["signal_present"] = json!(!trial.expected);
                assert!(
                    !serde_json::from_value::<Submission>(wrong)
                        .unwrap()
                        .valid(kind, false)
                );
            }
            let draft = serde_json::from_value::<Submission>(recorded).unwrap();
            assert!(draft.valid(kind, false));
            assert!(!draft.valid(kind, true));
            let report = serde_json::to_value(draft.report()).unwrap();
            assert_eq!(report["summary"]["omissions"], 1);
            assert_eq!(report["draft"]["block"]["trials"][0]["preview_ms"], nominal);
        }
    }

    #[test]
    fn visual_identification_requires_the_chosen_figure_to_match_correctness() {
        let kind = Kind::IntegracaoRegioesVisuais;
        let mut value = json!({"device":"celular","interruptions":0,"duration_ms":5000,
            "block": {"kind":"integracao_regioes_visuais","trials":[{"signal_present":true,"response":true,
                "onset_ms":2000,"response_ms":2500,"frame_ms":16,"input":"toque","confidence":null,
                "preview_ms":1300, "object_choice":1}]}});
        assert!(
            !serde_json::from_value::<Submission>(value.clone())
                .unwrap()
                .valid(kind, false)
        );
        value["block"]["trials"][0]["object_choice"] = json!(0);
        assert!(
            serde_json::from_value::<Submission>(value)
                .unwrap()
                .valid(kind, false)
        );
    }

    #[test]
    fn verbal_memory_requires_the_observed_display_order_and_compatible_timestamps() {
        let mut record = json!({"device":"celular","interruptions":0,"duration_ms":3500,
        "block":{"kind":"memoria_verbal","trials":[{
            "target":[0,1,2],"choice":[0,2,1],"presentation_ms":2100,
            "recall_ms":850,"option_order":[2,0,1,8,6,4,5,7,3],"input":"toque"
        }]}});
        let accepted: Submission = serde_json::from_value(record.clone()).unwrap();
        assert!(accepted.valid(Kind::MemoriaVerbal, false));
        assert!(!accepted.valid(Kind::MemoriaEspacial, false));
        assert_eq!(accepted.report().summary.misplaced, 2);
        record["block"]["trials"][0]["option_order"][0] = json!(3);
        assert!(
            !serde_json::from_value::<Submission>(record.clone())
                .unwrap()
                .valid(Kind::MemoriaVerbal, false)
        );
        record["block"]["trials"][0]["option_order"][0] = json!(2);
        record["block"]["trials"][0]["recall_ms"] = json!(2500);
        assert!(
            !serde_json::from_value::<Submission>(record)
                .unwrap()
                .valid(Kind::MemoriaVerbal, false)
        );
    }

    #[test]
    fn serial_recall_verifies_the_schedule_and_counts_positions_without_raw_text() {
        let kind = Kind::EvocacaoInterferenciaVerbal;
        let trials: Vec<_> = RECALL_DESIGN
            .trials
            .iter()
            .map(|trial| {
                json!({
                    "pair":trial.pair, "condition":trial.condition, "target":trial.target,
                    "choice":[trial.target[0], null, 9], "presentation_ms":1950, "interval_ms":1950,
                    "recall_ms":650, "input":"teclado"
                })
            })
            .collect();
        let mut record = json!({"device":"celular","interruptions":0,"duration_ms":41_000,
            "block":{"kind":"evocacao_interferencia_verbal","trials":trials}});
        let draft: Submission = serde_json::from_value(record.clone()).unwrap();
        assert!(draft.valid(kind, true));
        assert!(!draft.valid(Kind::MemoriaVerbal, true));
        let counts = draft.report().summary.serial_recall.unwrap();
        for condition in counts {
            assert_eq!(
                (
                    condition.positions,
                    condition.exact,
                    condition.intrusions,
                    condition.omissions
                ),
                (12, 4, 4, 4)
            );
        }
        let first = record["block"]["trials"][0].clone();
        for (key, wrong) in [
            ("target", json!([8, 7, 6])),
            ("pair", json!(2)),
            ("condition", json!("verbal")),
            ("interval_ms", json!(300)),
            ("choice", json!([0, 10, null])),
        ] {
            record["block"]["trials"][0][key] = wrong;
            assert!(
                !serde_json::from_value::<Submission>(record.clone())
                    .unwrap()
                    .valid(kind, true)
            );
            record["block"]["trials"][0] = first.clone();
        }
        record["duration_ms"] = json!(5_000);
        assert!(
            !serde_json::from_value::<Submission>(record.clone())
                .unwrap()
                .valid(kind, true)
        );
        record["block"]["trials"]
            .as_array_mut()
            .unwrap()
            .truncate(1);
        let partial: Submission = serde_json::from_value(record).unwrap();
        assert!(partial.valid(kind, false));
        assert!(!partial.valid(kind, true));
    }
}
