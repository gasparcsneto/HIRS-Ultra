import { useEffect, useId, useRef, useState, type MouseEvent } from 'react'

import spatialOrder from '../../catalog/hmaa-spatial-reordering.json'
import binaryDesigns from '../../catalog/hmaa-binary-stimuli.json'
import simpleCue from '../../catalog/hmaa-simple-cue.json'
import visualStimuli from '../../catalog/hmaa-visual-structure.json'
import verbalInterference from '../../catalog/hmaa-verbal-interference.json'
import priorListDesign from '../../catalog/hmaa-prior-list-intrusion.json'

type BinaryKind = keyof typeof binaryDesigns
type Segment = number[]
const gridOperations: Record<string, string> = {
  girar_90_horario: 'Gire a grade 90 graus no sentido horário.',
  espelhar_esquerda_direita: 'Troque esquerda e direita dentro de cada linha, como num espelho vertical.',
}
type GridTransform = {
  reference_grid: string[]; proposed_grid: string[]; operations: string[]
}
type RouteTrace = {
  start_lane: number; reversed: boolean; swaps: number[]; upper_over: boolean[]; end_lanes: number[]
}
type CardBatch = { marked: number; total: number }
type ProportionCase = { reference: CardBatch; options: CardBatch[] }
type ProportionMethod = '' | 'somente_marcados' | 'somente_totais' | 'produtos' | 'indeterminado'
type ProportionProcedure =
  | { method: 'somente_marcados' | 'somente_totais' | 'indeterminado' }
  | { method: 'produtos'; pair?: [number, number] }
export const lengthOptions = { a_menor: 'A é mais curto', iguais: 'Têm o mesmo comprimento', a_maior: 'A é mais longo' }
type LengthDisposition = 'indeterminacao' | 'recusa'
type LengthCase = {
  lengths: number[]; peripheral_spacing: number[] | null; options: (keyof typeof lengthOptions)[]
}
type InformationOption = 'local_anterior' | 'local_atual' | 'informacao_insuficiente'
type NoticeAccess = 'consulta_atualizada_confirmada' | 'somente_consulta_anterior_confirmada' | 'consulta_da_atualizacao_indeterminada'
type InformationCase = {
  visitor: string; material: string; previous_place: string; updated_place: string
  access: NoticeAccess; options: InformationOption[]
}
const informationAccessText: Record<NoticeAccess, string> = {
  consulta_atualizada_confirmada: 'Também leu o aviso atualizado.',
  somente_consulta_anterior_confirmada: 'Saiu antes da atualização e não recebeu notícia da mudança.',
  consulta_da_atualizacao_indeterminada: 'O cenário não informa se chegou a ler a atualização ou recebeu notícia da mudança.',
}
const informationReasons = {
  aviso_anterior: 'Considerei o aviso inicial',
  aviso_atualizado: 'Considerei o aviso atualizado',
  acesso_indeterminado: 'O acesso à atualização ficou sem confirmação',
  outro: 'Outro motivo ou indeterminado',
}
type InformationBasis = keyof typeof informationReasons
type InformationDetail = { kind: 'abstention' } | { kind: 'reason'; basis: InformationBasis }
type InformationCounts = { insufficient_information: number; voluntary_abstentions: number; timed_omissions: number; justifications: number }
const cardPaths = {
  losango: 'M12 3 21 12 12 21 3 12Z', quadrado: 'M4 4H20V20H4Z',
  circulo: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0Z', semicirculo: 'M3 16a9 9 0 0 1 18 0Z',
  cruz: 'M12 3V21M3 12H21', triangulo: 'M12 3 21 20H3Z',
}
const cardSymbolNames = { losango: 'Losango', quadrado: 'Quadrado', circulo: 'Círculo', semicirculo: 'Semicírculo', cruz: 'Cruz', triangulo: 'Triângulo' }
type ProspectiveCase = { symbol: keyof typeof cardPaths; stroke: 'continua' | 'tracejada' }
type ProspectiveAction = { at_ms: number; input: Input }
type ProspectiveWindow = { end: 'completa' | 'pulada' | 'interrompida'; ended_ms: number; action: ProspectiveAction | null }
type ProspectiveCounts = { complete_marked: number; complete_unmarked: number; partial_marked: number
  skipped: number; interrupted: number; full_classification_omissions: number }
type DirectionalCue = { right: boolean; symbolic: boolean }
type Notice = { day: number; hour: number }
type NoticeComparison = { first: Notice; second: Notice }
type DocumentSearch = { target: number; first: number[]; second: number[] }
type FinitePlan = { budget: number; goal: number[]; deltas: number[][] }
const documentFields = [
  { label: 'Data de revisão', value: '12 de maio' },
  { label: 'Horário', value: 'das 9h às 13h' },
  { label: 'Local', value: 'Sala azul, segundo andar' },
  { label: 'Limite de lugares', value: '18 lugares' },
]
type BinaryDesign = {
  labels: string[]; indicator: string; prompt: string; yes: string; no: string
  limit_ms: number; legend?: string; preview_step_ms?: number; post_preview_ms?: number
  max_slot_deviation_ms?: number
  trials: { condition: number; display: string; expected: boolean; preview?: string[];
    audio_frequencies?: number[];
    object_key?: number; figures?: string[]; contour?: Segment[]; segments?: Segment[]; transform?: GridTransform
    trace?: RouteTrace; proportion?: ProportionCase; information_case?: InformationCase; prospective_case?: ProspectiveCase;
    length_case?: LengthCase; directional_cue?: DirectionalCue; conditional_counts?: number[][]
    notice_comparison?: NoticeComparison; document_search?: DocumentSearch
    planned_slots_ms?: number[]; finite_plan?: FinitePlan }[]
}
const designs = binaryDesigns as Record<BinaryKind, BinaryDesign>

function tonePair(context: AudioContext, frequencies: readonly number[], windowMs: number) {
  const frames = Math.round(context.sampleRate * windowMs / 1000)
  const buffer = context.createBuffer(1, frequencies.length * frames, context.sampleRate)
  const samples = buffer.getChannelData(0)
  const toneSeconds = 0.22
  const fadeSeconds = 0.01
  frequencies.forEach((frequency, tone) => {
    const count = Math.min(frames, Math.floor(context.sampleRate * toneSeconds))
    for (let index = 0; index < count; index++) {
      const time = index / context.sampleRate
      const envelope = Math.min(1, time / fadeSeconds, (toneSeconds - time) / fadeSeconds)
      samples[tone * frames + index] = 0.06 * envelope * Math.sin(2 * Math.PI * frequency * time)
    }
  })
  const player = context.createBufferSource()
  player.buffer = buffer
  player.connect(context.destination)
  return player
}

function DirectionalCueBoard({ cue }: { cue: DirectionalCue }) {
  return <div role="img" aria-label="Pista visual de direção" className="cognitive-directional-cue"
    data-side={cue.right ? 'direita' : 'esquerda'} data-cue={cue.symbolic ? 'marcador' : 'olhar'}>
    {cue.symbolic
      ? <span aria-hidden="true" className="direction-marker">{cue.right ? '→' : '←'}</span>
      : <><span aria-hidden="true" className="direction-eye" /><span aria-hidden="true" className="direction-eye" /></>}
  </div>
}

const serialRecallKind = 'evocacao_interferencia_verbal'
const priorListKind = 'reconstrucao_lista_recente'
const priorListForms = 4 * 2 * 3 ** 4
const spatialOrderKind = 'reordenacao_espacial'
export const spatialOrderDesign = spatialOrder as {
  indicator: string; step_ms: number; startup_ms: number; rule_delay_ms: number; answer_limit_ms: number
  labels: Record<'direta' | 'inversa', string>; trials: { condition: 'direta' | 'inversa'; positions: number[] }[]
}
export type CognitiveKind = 'escolha_visual' | 'sinal_visual_unico' | 'memoria_espacial' | 'deteccao_visual' | 'memoria_verbal' | 'estrutura_visual' | typeof serialRecallKind | typeof priorListKind | typeof spatialOrderKind | BinaryKind
type Device = 'computador' | 'celular' | 'tablet' | 'indefinido'
type Input = 'teclado' | 'mouse' | 'toque' | 'outro'
type Context = 'estudo' | 'trabalho' | 'cotidiano'
type Cells = [number, number, number]
type Reaction = { target: number; choice: number | null; latency_ms: number | null; frame_ms: number; input: Input | null }
type SimpleCueTrial = { planned_wait_ms: number; onset_ms: number | null; end_ms: number; frame_ms: number | null; input: Input | null }
type Memory = { target: Cells; choice: Cells; presentation_ms: number; input: Input }
type VerbalMemory = Memory & { recall_ms: number; option_order: number[] }
export const verbalWords = ['ponte', 'nuvem', 'vela', 'pote', 'vento', 'folha', 'mola', 'casca', 'lua']
type RecallStimulus = { pair: number; condition: keyof typeof verbalInterference.labels; target: number[]; distractors: string[] }
const recallStimuli = verbalInterference.trials as RecallStimulus[]
type SerialRecall = Pick<RecallStimulus, 'pair' | 'condition' | 'target'> & {
  choice: (number | null)[]; presentation_ms: number; interval_ms: number; recall_ms: number; input: Input
}
type SerialRecallCounts = { positions: number; exact: number; misplaced: number; intrusions: number; omissions: number }
type PriorListTrial = {
  earlier_ms: number | null; gap_ms: number | null; recent_ms: number | null; recall_ms: number | null
  choice: (number | null)[]; input: Input | null; end: 'completa' | 'tempo' | 'recusa' | 'interrompida'
}
type PriorListBlock = { kind: typeof priorListKind; form: number; fixture_version: number; trials: PriorListTrial[] }
type PriorListProgress = Omit<PriorListTrial, 'end' | 'recall_ms'> & { recallStarted: number | null }
type PriorListCounts = {
  planned: number; valid: number; timed_out: number; refused: number; interrupted: number; positions: number
  exact: number; misplaced: number; earlier_choices: number; unseen_choices: number; omissions: number
}

export function priorListStimulus(form: number, index: number) {
  const pair = Math.floor(index / 2)
  const close = (index % 2) ^ (pair % 2) ^ (Math.floor(form / 4) % 2)
  const recentGroup = (form % 4 + index) % 4
  const closeGroup = recentGroup ^ (1 << (pair % 2))
  const farGroup = recentGroup ^ 3
  const [a, b, x, y] = [8, 24, 72, 216].map((place) => Math.floor(form / place) % 3)
  const bank = priorListDesign.banks[index]
  const ordered = (group: number, offset: number) => [0, 1, 2].map((position) => bank[group * 3 + (position + pair + offset) % 3])
  const options = new Array<number>(9)
  const groups = [recentGroup, closeGroup, farGroup]
  groups.forEach((group, category) => {
    const row = (category + pair + x) % 3
    for (let base = 0; base < 3; base++) options[3 * row + (base + pair + y) % 3] = 3 * group + base
  })
  return { earlier: ordered(close ? closeGroup : farGroup, a), recent: ordered(recentGroup, b), options, bank, close: close === 1 }
}
type Detection = { signal_present: boolean; response: boolean | null; onset_ms: number; response_ms: number | null
  frame_ms: number; input: Input | null; confidence: number | null; preview_ms?: number; object_choice?: number
  preview_slots_ms?: [number, number]
  proportion_procedure?: ProportionProcedure; information_detail?: InformationDetail; prospective_window?: ProspectiveWindow; length_disposition?: LengthDisposition }
type SpatialOrderTrial = {
  shown_cells: number; presentation_ms: number; rule_delay_ms: number | null; recall_ms: number | null
  choice: number[]; input: Input | null; end: 'completa' | 'tempo' | 'recusa' | 'interrompida'
}
type SpatialOrderProgress = Pick<SpatialOrderTrial, 'shown_cells' | 'choice' | 'input' | 'rule_delay_ms'> & {
  started: number; presentationMs: number | null; recallStarted: number | null
}
type SpatialOrderCounts = { completed: number; timed_out: number; refused: number; interrupted: number; positions: SerialRecallCounts }
type VisualCounts = { trials: number; correct: number; errors: number; omissions: number; confidence_responses: number }
type DetectionCounts = { hits: number; false_alarms: number; misses: number; correct_rejections: number; confidence_responses: number }
type Interruption = { reason: 'pagina_oculta' | 'perda_de_foco' | 'manual' | 'temporizacao_irregular'; elapsed_ms: number }
type DetectionBlock = { kind: 'deteccao_visual' | 'estrutura_visual' | BinaryKind; trials: Detection[] }
type Block = DetectionBlock | PriorListBlock | { kind: 'escolha_visual'; trials: Reaction[] } | { kind: 'memoria_espacial'; trials: Memory[] }
  | { kind: 'sinal_visual_unico'; trials: SimpleCueTrial[] }
  | { kind: typeof spatialOrderKind; trials: SpatialOrderTrial[] }
  | { kind: 'memoria_verbal'; trials: VerbalMemory[] } | { kind: typeof serialRecallKind; trials: SerialRecall[] }
export type Observation = { device: Device; duration_ms: number; interruptions: number; interruption_events?: Interruption[]; block: Block }
export type ExperimentReport = {
  draft: Observation
  summary: { trials: number; exact: number; omissions: number; early: number; long_frames: number; misplaced: number
    median_correct_latency_ms: number | null; interpretation: string
    structure?: [VisualCounts, VisualCounts]
    conditions?: { label: string; counts: VisualCounts; recognition?: DetectionCounts; information?: InformationCounts; prospective?: ProspectiveCounts; length_dispositions?: { indeterminate: number; refused: number } }[]
    confidence_accuracy?: { stated: number; missing_among_answers: number; brier: number | null }
    rule_switch?: { same_expected_answer: number; current_only: number; prior_only: number; omitted_when_distinct: number }
    serial_recall?: [SerialRecallCounts, SerialRecallCounts]
    spatial_order?: [SpatialOrderCounts, SpatialOrderCounts]
    prior_list?: [PriorListCounts, PriorListCounts]
    detection?: DetectionCounts }
}

const devices: Record<Device, string> = { computador: 'Computador', celular: 'Celular', tablet: 'Tablet', indefinido: 'Prefiro não informar' }
const contexts: Record<Context, string> = { estudo: 'Estudo', trabalho: 'Trabalho', cotidiano: 'Cotidiano' }
const sideNames = ['Esquerda', 'Direita']
const legacyTrialLimits = { escolha_visual: 8, sinal_visual_unico: simpleCue.trials, memoria_espacial: 4, memoria_verbal: 4, deteccao_visual: 8,
  estrutura_visual: visualStimuli.length, [serialRecallKind]: recallStimuli.length,
  [priorListKind]: priorListDesign.banks.length, [spatialOrderKind]: spatialOrderDesign.trials.length }
const displayMillis = 650
const durationCap = 3_600_000

function isBinaryKind(kind: CognitiveKind): kind is BinaryKind {
  return Object.hasOwn(designs, kind)
}

function hasDetectionTrials(block: Block): block is DetectionBlock {
  return block.kind === 'deteccao_visual' || block.kind === 'estrutura_visual' || isBinaryKind(block.kind)
}

export function binaryDesign(kind: CognitiveKind) {
  return isBinaryKind(kind) ? designs[kind] : undefined
}

export function confidenceLabels(kind: CognitiveKind) {
  return kind === 'confianca_logica' ? ['50%', '70%', '90%'] : ['Baixa', 'Média', 'Alta']
}

function trialLimit(kind: CognitiveKind) {
  return isBinaryKind(kind) ? designs[kind].trials.length : legacyTrialLimits[kind]
}

function randomIndex(size: number) {
  return crypto.getRandomValues(new Uint32Array(1))[0] % size
}

function shufflePositions(): number[] {
  const remaining = Array.from({ length: 9 }, (_, index) => index)
  return Array.from({ length: 9 }, () => remaining.splice(randomIndex(remaining.length), 1)[0])
}

function inputFor(event: MouseEvent): Input {
  if (event.detail === 0) return 'teclado'
  const native = event.nativeEvent as PointerEvent
  if (native.pointerType === 'touch') return 'toque'
  return native.pointerType === 'mouse' ? 'mouse' : 'outro'
}

type Screen =
  | { view: 'pronta' | 'aguarde' }
  | { view: 'intervalo_espacial' }
  | { view: 'antecedente'; shown: string }
  | { view: 'escolha'; target: number }
  | { view: 'sinal_unico' }
  | { view: 'deteccao'; signalPresent: boolean; ready?: boolean }
  | { view: 'confianca'; trial: Detection }
  | { view: 'exibicao'; cell: number }
  | { view: 'recuperacao'; target: Cells; display: number; choices: number[]; input: Input | null; order: number[]; recallStart: number }
  | { view: 'evocacao'; stimulus: RecallStimulus; display: number; interval: number; recallStart: number; answers: string[] }
  | { view: 'lista_recente'; options: number[]; bank: string[]; position: number }

function initial(kind: CognitiveKind, saved?: string): Observation {
  if (saved) {
    const record = JSON.parse(saved) as Observation
    if (record.block.kind === kind) return record
  }
  let block = { kind, trials: [] } as Block
  if (kind === priorListKind) {
    const range = 2 ** 16
    let sample = randomIndex(range)
    while (sample >= range - range % priorListForms) sample = randomIndex(range)
    block = { kind, form: sample % priorListForms, fixture_version: priorListDesign.version, trials: [] }
  }
  return { device: 'indefinido', duration_ms: 0, interruptions: 0, block }
}

function ordered(value: Observation) {
  return JSON.stringify(value, (_, item: unknown) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([left], [right]) => left.localeCompare(right))) : item)
}

function ContourBoard({ label, segments }: { label: string; segments: Segment[] }) {
  const spacing = 16
  const inset = 8
  return <div>
    <div>{label}</div>
    <div role="img" aria-label={label} style={{
      position: 'relative', inlineSize: 96, blockSize: 96, marginInline: 'auto', outline: '1px solid currentColor',
    }}>
      {segments.map(([x1, y1, x2, y2]) =>
        <span key={`${x1}:${y1}:${x2}:${y2}`} aria-hidden="true" style={{
          position: 'absolute', left: inset + spacing * x1 - 1, top: inset + spacing * y1 - 1,
          width: 2 + spacing * (x2 - x1), height: 2 + spacing * (y2 - y1), background: 'currentColor',
        }} />)}
    </div>
  </div>
}

function TransformationBoard({ label, rows }: { label: string; rows: string[] }) {
  return <div>
    <div>{label}</div>
    <div role="img" aria-label={label} style={{
      display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', inlineSize: 100, blockSize: 100, marginInline: 'auto',
    }}>
      {rows.join('').split('').map((cell, index) => <span key={index} aria-hidden="true" style={{
        border: '1px solid currentColor', background: cell === '1' ? 'currentColor' : 'transparent',
      }} />)}
    </div>
  </div>
}

function RouteBoard({ trace }: { trace: RouteTrace }) {
  const horizontal = (column: number) => trace.reversed ? 244 - 26 * column : 36 + 26 * column
  const vertical = (lane: number) => 17 + 24 * lane
  const exit = trace.reversed ? 18 : 262
  return <svg role="img" aria-label="Malha de quatro trajetos com início e finais A e B" viewBox="0 0 280 105"
    style={{ display: 'block', width: '100%', maxWidth: 440, height: 'auto', margin: '0 auto' }}>
    <g stroke="currentColor" strokeWidth={2} fill="none">
      {trace.swaps.map((upper, column) => <g key={column}>
        {[0, 1, 2, 3].map((lane) => {
          const crossing = lane === upper || lane === upper + 1
          const next = lane === upper ? lane + 1 : lane === upper + 1 ? lane - 1 : lane
          const under = crossing && (lane === upper) !== trace.upper_over[column]
          const segments = under ? [[0, .38], [.62, 1]] : [[0, 1]]
          const y = (part: number) => vertical(lane + part * (next - lane))
          return segments.map(([start, end]) => <line key={lane + ':' + start}
            data-route-gap={under || undefined} x1={horizontal(column + start)} y1={y(start)}
            x2={horizontal(column + end)} y2={y(end)} />)
        })}
      </g>)}
    </g>
    <g fill="currentColor" textAnchor="middle" dominantBaseline="middle" fontSize={16}>
      <circle cx={horizontal(0)} cy={vertical(trace.start_lane)} r={3} />
      <text x={trace.reversed ? 278 : 2} y={vertical(trace.start_lane) - 10}
        textAnchor={trace.reversed ? 'end' : 'start'}>Início</text>
      {trace.end_lanes.map((lane, index) => <text key={lane} x={exit} y={vertical(lane)}>{index === 0 ? 'A' : 'B'}</text>)}
    </g>
  </svg>
}

function LengthBoard({ problem }: { problem: LengthCase }) {
  return <svg role="img" aria-label="Segmentos horizontais A e B" viewBox="0 0 272 92"
    width="272" style={{ maxWidth: '100%', height: 'auto', display: 'block', marginInline: 'auto' }}>
    {([64, 208] as const).map((middle, index) => {
      const halfLength = problem.lengths[index] / 2
      const spacing = problem.peripheral_spacing?.[index]
      const label = index === 0 ? 'A' : 'B'
      return <g key={label}>
        <text x={middle} y="12" textAnchor="middle" fill="currentColor">{label}</text>
        <line x1={middle - halfLength} x2={middle + halfLength} y1="46" y2="46"
          stroke="currentColor" strokeWidth="3" strokeLinecap="butt" />
        {spacing && [22, 70].map((y) => <g key={y}>
          <rect x={middle - spacing / 2 - 2.5} y={y - 2.5} width="5" height="5" rx="1" fill="currentColor" />
          <rect x={middle + spacing / 2 - 2.5} y={y - 2.5} width="5" height="5" rx="1" fill="currentColor" />
        </g>)}
      </g>
    })}
  </svg>
}

function CardTable({ problem }: { problem: ProportionCase }) {
  const labels = ['Referência', 'Proposta A', 'Proposta B']
  return <table style={{ width: '100%', tableLayout: 'fixed', overflowWrap: 'anywhere' }}>
    <caption>Cartões marcados e no total</caption>
    <thead><tr><th scope="col">Lote</th><th scope="col">Marcados</th><th scope="col">Total</th></tr></thead>
    <tbody>{[problem.reference, ...problem.options].map((row, index) =>
      <tr key={labels[index]}><th scope="row">{labels[index]}</th><td>{row.marked}</td><td>{row.total}</td></tr>)}</tbody>
  </table>
}

function ConditionalFrequencyTable({ counts }: { counts: number[][] }) {
  const forms = ['Círculos', 'Quadrados']
  return <table>
    <caption>Contagem de peças</caption>
    <thead><tr><th scope="col">Forma</th><th scope="col">Com marca</th><th scope="col">Sem marca</th></tr></thead>
    <tbody>{counts.map((row, index) => <tr key={forms[index]}>
      <th scope="row">{forms[index]}</th><td>{row[0]}</td><td>{row[1]}</td>
    </tr>)}</tbody>
  </table>
}

function NoticePair({ notices }: { notices: NoticeComparison }) {
  const labels = ['segunda-feira', 'terça-feira']
  const statement = ({ day, hour }: Notice) => `Abertura na ${labels[day]} às ${hour}h.`
  return <dl>
    <dt>Aviso A</dt><dd>{statement(notices.first)}</dd>
    <dt>Aviso B</dt><dd>{statement(notices.second)}</dd>
  </dl>
}

function DocumentPair({ search, asFields }: { search: DocumentSearch; asFields: boolean }) {
  const documents = [{ label: 'Documento A', fields: search.first }, { label: 'Documento B', fields: search.second }]
  return <div className="digital-fields">{documents.map(({ label, fields }) => <section key={label} aria-label={label}>
    <h5>{label}</h5>
    {asFields ? <dl>{fields.map((index) => <div key={index}>
      <dt>{documentFields[index].label}</dt><dd>{documentFields[index].value}</dd>
    </div>)}</dl> : <p>{fields.map((index) => {
      const field = documentFields[index]
      return `${field.label} — ${field.value}.`
    }).join(' ')}</p>}
  </section>)}</div>
}

function FinitePlanTable({ plan }: { plan: FinitePlan }) {
  const actions = ['Etapa A', 'Etapa B']
  return <>
    <p>Limite de etapas {plan.budget}. Meta de fichas azuis {plan.goal[0]}. Meta de fichas verdes {plan.goal[1]}.</p>
    <table>
      <caption>Fichas acrescentadas por etapa</caption>
      <thead><tr><th scope="col">Etapa</th><th scope="col">Azuis</th><th scope="col">Verdes</th></tr></thead>
      <tbody>{plan.deltas.map((row, index) => <tr key={actions[index]}>
        <th scope="row">{actions[index]}</th><td>{row[0]}</td><td>{row[1]}</td>
      </tr>)}</tbody>
    </table>
  </>
}

export function CognitiveActivity({ kind, saved, fixedContext, savedContext, consent, disabled, validDuration, finish, save }: {
  kind: CognitiveKind; saved?: string; fixedContext: Context | null; savedContext?: Context
  consent: string; disabled: boolean; validDuration: boolean; finish: () => void
  save: (context: Context, observation: Observation) => void
}) {
  const design = binaryDesign(kind)
  const consentNotice = useId()
  const regionFrames = kind === 'integracao_regioes_visuais'
  const lengthTrial = kind === 'comparacao_segmentos_em_contexto'
  const informationTrial = kind === 'acesso_informacao_personagem'
  const deferredTask = kind === 'classificacao_com_acao_adiada'
  const confidenceOptional = !deferredTask && !lengthTrial
    && (design !== undefined || kind === 'deteccao_visual' || kind === 'estrutura_visual')
  const predictionFeedback = kind === 'previsao_com_retorno' || kind === 'prever_simbolos_em_tres_trechos'
  const silentWait = kind === 'aviso_temporal' || regionFrames
  const answerMillis = design?.limit_ms ?? (kind === 'estrutura_visual' ? 4_000 : 2_000)
  const [observation, setObservation] = useState(() => initial(kind, saved))
  const [context, setContext] = useState<Context | ''>(savedContext ?? fixedContext ?? '')
  const [accepted, setAccepted] = useState(false)
  const [screen, setScreen] = useState<Screen>({ view: 'pronta' })
  const [message, setMessage] = useState('')
  const [method, setMethod] = useState<ProportionMethod>('')
  const [leftProduct, setLeftProduct] = useState('')
  const [rightProduct, setRightProduct] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const [choiceInWindow, setChoiceInWindow] = useState(false)
  const [markedInWindow, setMarkedInWindow] = useState(false)
  const [basis, setBasis] = useState<InformationBasis | ''>('')
  const work = useRef<HTMLDivElement>(null)
  const timer = useRef<number | null>(null)
  const activeAudio = useRef<AudioContext | null>(null)
  const cycle = useRef(0)
  const timing = useRef({ start: 0, signal: 0, frame: 0, preview: null as number | null,
    slots: null as [number, number] | null })
  const running = useRef(false)
  const simpleWait = useRef(0)
  const lockedChoice = useRef<Detection | null>(null)

  const spatialProgress = useRef<SpatialOrderProgress | null>(null)
  const priorListProgress = useRef<PriorListProgress | null>(null)
  const openWindow = useRef<{ classification: Detection; action: ProspectiveAction | null } | null>(null)

  function observeWindow(end: ProspectiveWindow['end']): Detection | null {
    const current = openWindow.current
    if (!current) return null
    const endedMs = Math.max(current.classification.onset_ms, Math.round(performance.now() - timing.current.start))
    return { ...current.classification, prospective_window: { end, ended_ms: endedMs, action: current.action } }
  }

  function spatialRecord(end: SpatialOrderTrial['end'], now = performance.now()): SpatialOrderTrial | null {
    const progress = spatialProgress.current
    if (!progress?.shown_cells) return null
    const recallMs = progress.recallStarted === null ? null : Math.round(now - progress.recallStarted)
    return {
      shown_cells: progress.shown_cells, presentation_ms: progress.presentationMs ?? Math.round(now - progress.started),
      rule_delay_ms: progress.rule_delay_ms, recall_ms: recallMs, choice: progress.choice, input: progress.input, end,
    }
  }

  function priorListRecord(end: PriorListTrial['end']): PriorListTrial | null {
    const progress = priorListProgress.current
    if (!progress) return null
    const { recallStarted, ...record } = progress
    const recall_ms = recallStarted === null ? null : Math.floor(performance.now() - recallStarted)
    const choice = end === 'recusa' ? [null, null, null] : record.choice
    return { ...record, end, recall_ms, choice, input: choice.some((code) => code !== null) ? record.input : null }
  }

  function stop() {
    spatialProgress.current = null
    openWindow.current = null
    running.current = false
    cycle.current += 1
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    const audio = activeAudio.current
    activeAudio.current = null
    if (audio) void audio.close().catch(() => undefined)
  }

  function interrupt(reason: Interruption['reason'] = 'manual') {
    if (!running.current) return
    const spatial = spatialRecord('interrompida')
    const priorList = priorListRecord('interrompida')
    priorListProgress.current = null
    const deferred = observeWindow('interrompida')
    const locked = lockedChoice.current
    lockedChoice.current = null
    stop()
    setScreen({ view: 'pronta' })
    setMessage('Tentativa interrompida. Você pode começar a próxima.')
    setObservation((current) => {
      const elapsed = Math.min(durationCap, current.duration_ms + Math.round(performance.now() - timing.current.start))
      const events = current.interruption_events ?? []
      return {
      ...current, interruptions: Math.min(200, current.interruptions + 1),
      duration_ms: elapsed,
      interruption_events: events.length === 12 ? events : [...events, { reason, elapsed_ms: elapsed }],
      block: priorList && current.block.kind === priorListKind
        ? { ...current.block, trials: [...current.block.trials, priorList] }
        : spatial && current.block.kind === spatialOrderKind
        ? { kind: spatialOrderKind, trials: [...current.block.trials, spatial] }
        : deferred && current.block.kind === 'classificacao_com_acao_adiada'
        ? { kind: current.block.kind, trials: [...current.block.trials, deferred] }
        : locked && current.block.kind === 'proporcoes_cartoes'
          ? { kind: current.block.kind, trials: [...current.block.trials, locked] } : current.block,
      }
    })
  }

  function interruptTiming() {
    interrupt('temporizacao_irregular')
    setMessage('O intervalo do navegador saiu da faixa desta tarefa. Você pode tentar novamente.')
  }

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) interrupt('pagina_oculta') }
    const onBlur = () => interrupt('perda_de_foco')
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
      stop()
    }
  }, [])

  useEffect(() => { if (disabled) interrupt() }, [disabled])

  function keep(trial: Reaction | SimpleCueTrial | Memory | VerbalMemory | Detection | SerialRecall | SpatialOrderTrial | PriorListTrial) {
    if (!running.current) return
    const duration = Math.round(performance.now() - timing.current.start)
    priorListProgress.current = null
    lockedChoice.current = null
    stop()
    setScreen({ view: 'pronta' })
    setMessage('')
    setObservation((current) => ({
      ...current,
      duration_ms: Math.min(durationCap, current.duration_ms + duration),
      block: 'earlier_ms' in trial && current.block.kind === priorListKind
        ? { ...current.block, trials: [...current.block.trials, trial] }
        : 'shown_cells' in trial && current.block.kind === spatialOrderKind
        ? { kind: spatialOrderKind, trials: [...current.block.trials, trial] }
        : 'planned_wait_ms' in trial && current.block.kind === 'sinal_visual_unico'
        ? { kind: current.block.kind, trials: [...current.block.trials, trial] }
        : 'pair' in trial && current.block.kind === serialRecallKind
        ? { kind: serialRecallKind, trials: [...current.block.trials, trial] }
        : 'latency_ms' in trial && current.block.kind === 'escolha_visual'
        ? { kind: 'escolha_visual', trials: [...current.block.trials, trial] }
        : 'option_order' in trial && current.block.kind === 'memoria_verbal'
          ? { kind: 'memoria_verbal', trials: [...current.block.trials, trial] }
          : 'presentation_ms' in trial && 'target' in trial && !('pair' in trial) && current.block.kind === 'memoria_espacial'
          ? { kind: 'memoria_espacial', trials: [...current.block.trials, trial] }
          : 'signal_present' in trial && hasDetectionTrials(current.block)
            ? { kind: current.block.kind, trials: [...current.block.trials, trial] } : current.block,
    }))
  }

  function start() {
    if (running.current || disabled || document.hidden) return
    setChoiceInWindow(false)
    setMarkedInWindow(false)
    const token = ++cycle.current
    running.current = true
    timing.current = { start: performance.now(), signal: 0, frame: 0, preview: null, slots: null }
    setScreen({ view: 'aguarde' })
    setMessage('')
    work.current?.focus()
    const schedule = (ms: number, callback: () => void) => {
      timer.current = window.setTimeout(() => { if (cycle.current === token) callback() }, ms)
    }
    if (kind === 'sinal_visual_unico') {
      const wait = simpleCue.waits_ms[randomIndex(simpleCue.waits_ms.length)]
      simpleWait.current = wait
      schedule(wait, () => {
        setScreen({ view: 'sinal_unico' })
        requestAnimationFrame((previous) => requestAnimationFrame((current) => {
          if (cycle.current !== token) return
          const frame = Math.max(1, Math.round(current - previous))
          const onset = Math.round(current - timing.current.start)
          if (frame > simpleCue.scheduler_slack_ms || onset < wait || onset > wait + simpleCue.scheduler_slack_ms) {
            interruptTiming()
            return
          }
          timing.current.frame = frame
          timing.current.signal = current
          const expire = () => {
            const elapsed = Math.round(performance.now() - timing.current.start)
            const remaining = simpleCue.answer_limit_ms - (elapsed - onset)
            if (remaining > 0) schedule(remaining + 1, expire)
            else recordSimpleCue(null)
          }
          schedule(simpleCue.answer_limit_ms, expire)
        }))
      })
      return
    }
    const showSequence = (items: string[], step: number, done: (elapsed: number) => void) => {
      const started = performance.now()
      const show = (index: number) => {
        if (index < items.length) {
          setScreen({ view: 'antecedente', shown: items[index] })
          schedule(step, () => show(index + 1))
          return
        }
        const elapsed = Math.round(performance.now() - started)
        const nominal = step * items.length
        if (elapsed < nominal - 100 || elapsed > nominal + 800) return interruptTiming()
        done(elapsed)
      }
      show(0)
    }
    if (kind === serialRecallKind) {
      const stimulus = recallStimuli[observation.block.trials.length]
      const step = verbalInterference.step_ms
      schedule(450, () => showSequence(stimulus.target.map((index) => verbalInterference.word_bank[index]), step, (display) => {
        showSequence(stimulus.distractors, step, (interval) => {
          setScreen({ view: 'evocacao', stimulus, display, interval, recallStart: performance.now(), answers: ['', '', ''] })
        })
      }))
      return
    }
    if (observation.block.kind === priorListKind) {
      const { earlier, recent, options, bank } = priorListStimulus(observation.block.form, observation.block.trials.length)
      const { step_ms: step, startup_ms: startup, gap_ms: gap, answer_limit_ms: limit } = priorListDesign
      const progress: PriorListProgress = { choice: [null, null, null], input: null, earlier_ms: null,
        recent_ms: null, gap_ms: null, recallStarted: null }
      priorListProgress.current = progress
      schedule(startup, () => showSequence(earlier, step, (earlierMs) => {
        progress.earlier_ms = earlierMs
        setScreen({ view: 'aguarde' })
        const gapStarted = performance.now()
        schedule(gap, () => {
          const observedGap = Math.round(performance.now() - gapStarted)
          if (observedGap < gap - 100 || observedGap > gap + 800) return interruptTiming()
          progress.gap_ms = observedGap
          showSequence(recent, step, (recentMs) => {
            progress.recent_ms = recentMs
            progress.recallStarted = performance.now()
            setScreen({ view: 'lista_recente', options, bank, position: 0 })
            const expire = () => {
              const record = priorListRecord('tempo')
              if (!record || record.recall_ms === null) return
              const remaining = limit - record.recall_ms
              if (remaining > 0) schedule(remaining + 1, expire)
              else if (remaining < -800) interruptTiming()
              else keep(record)
            }
            schedule(limit, expire)
          })
        })
      }))
      return
    }
    if (observation.block.kind === 'escolha_visual' || observation.block.kind === 'deteccao_visual' || observation.block.kind === 'estrutura_visual' || design) {
      const block = observation.block
      const target = randomIndex(2)
      const shown = block.kind === 'deteccao_visual' ? block.trials.filter((trial) => trial.signal_present).length : 0
      const stimulus = block.kind === 'estrutura_visual' ? visualStimuli[block.trials.length] : null
      const fixed = design?.trials[block.trials.length]
      const signalPresent = fixed?.expected ?? (stimulus
        ? stimulus.focus === 'global' ? stimulus.whole_cross : stimulus.parts_cross
        : block.kind === 'deteccao_visual' && randomIndex(8 - block.trials.length) < 4 - shown)
      const presentQuestion = () => schedule(design?.post_preview_ms ?? (500 + randomIndex(700)), () => {
        setScreen(block.kind === 'escolha_visual' ? { view: 'escolha', target } : { view: 'deteccao', signalPresent })
        requestAnimationFrame((previous) => requestAnimationFrame((current) => {
          if (cycle.current !== token) return
          timing.current.frame = Math.max(1, Math.round(current - previous))
          timing.current.signal = current
          if (timing.current.frame > 2_000 || current - timing.current.start > 10_000) return interruptTiming()
          if (deferredTask) openWindow.current = { classification: detectionTrial(signalPresent, null, null), action: null }
          if (fixed) setScreen({ view: 'deteccao', signalPresent, ready: true })
          const expire = () => {
            if (deferredTask) {
              const observed = observeWindow('completa')
              if (!observed?.prospective_window) return interrupt()
              const exposure = observed.prospective_window.ended_ms - observed.onset_ms
              if (exposure < answerMillis) return schedule(answerMillis - exposure + 1, expire)
              if (exposure > answerMillis + 800) return interruptTiming()
              keep(observed)
            } else if (block.kind === 'escolha_visual') {
              keep({ target, choice: null, latency_ms: null, frame_ms: timing.current.frame, input: null })
            } else {
              keep(detectionTrial(signalPresent, null, null))
            }
          }
          schedule(answerMillis, expire)
        }))
      })
      const preview = fixed?.preview
      const step = design?.preview_step_ms
      const frequencies = fixed?.audio_frequencies
      if (frequencies && step) {
        const failAudio = () => {
          if (cycle.current !== token) return
          interrupt()
          setMessage('Áudio indisponível para esta tentativa. Confira a saída de som antes de tentar novamente.')
        }
        if (frequencies.length !== 2) return failAudio()
        try {
          const audio = new AudioContext()
          activeAudio.current = audio
          const player = tonePair(audio, frequencies, step)
          schedule(3500, failAudio)
          void audio.resume().then(() => {
            if (cycle.current !== token) return
            if (audio.state !== 'running') return failAudio()
            const began = performance.now()
            player.onended = () => {
              if (cycle.current !== token) return
              const elapsed = Math.round(performance.now() - began)
              const nominal = step * frequencies.length
              if (elapsed < nominal - 100 || elapsed > nominal + 800) return interruptTiming()
              if (timer.current !== null) window.clearTimeout(timer.current)
              timer.current = null
              timing.current.preview = elapsed
              setScreen({ view: 'aguarde' })
              presentQuestion()
            }
            player.start()
          }).catch(failAudio)
        } catch {
          failAudio()
        }
      } else if (preview?.length === 2 && fixed?.planned_slots_ms?.length === 2 && design?.max_slot_deviation_ms) {
        const planned = fixed.planned_slots_ms
        const tolerance = design.max_slot_deviation_ms
        schedule(400, () => {
          const began = performance.now()
          const observed: [number, number] = [0, 0]
          const presentSlot = (index: 0 | 1) => {
            const start = performance.now()
            setScreen({ view: 'antecedente', shown: preview[index] })
            schedule(planned[index], () => {
              const elapsed = Math.round(performance.now() - start)
              if (Math.abs(elapsed - planned[index]) > tolerance) return interruptTiming()
              observed[index] = elapsed
              if (index === 0) {
                presentSlot(1)
                return
              }
              timing.current.preview = Math.round(performance.now() - began)
              timing.current.slots = observed
              setScreen({ view: 'aguarde' })
              presentQuestion()
            })
          }
          presentSlot(0)
        })
      } else if (preview?.length && step) {
        schedule(400, () => {
          const began = performance.now()
          const show = (index: number) => {
            if (index === preview.length) {
              const elapsed = Math.round(performance.now() - began)
              if (elapsed < step * preview.length - 100 || elapsed > step * preview.length + 800) return interruptTiming()
              timing.current.preview = elapsed
              setScreen({ view: 'aguarde' })
              presentQuestion()
              return
            }
            setScreen({ view: 'antecedente', shown: preview[index] })
            schedule(step, () => show(index + 1))
          }
          show(0)
        })
      } else presentQuestion()
    } else {
      const spatial = kind === spatialOrderKind
      const positions = spatial ? spatialOrderDesign.trials[observation.block.trials.length].positions : shufflePositions()
      const target: Cells = [positions[0], positions[1], positions[2]]
      const step = spatial ? spatialOrderDesign.step_ms : displayMillis
      const order = kind === 'memoria_verbal' ? shufflePositions() : Array.from({ length: 9 }, (_, index) => index)
      schedule(spatial ? spatialOrderDesign.startup_ms : 450, () => {
        const began = performance.now()
        const progress: SpatialOrderProgress | null = spatial ? {
          started: began, shown_cells: 0, presentationMs: null, recallStarted: null,
          rule_delay_ms: null, choice: [], input: null,
        } : null
        spatialProgress.current = progress
        const show = (index: number) => {
          if (index === target.length) {
            const display = Math.round(performance.now() - began)
            if (display > 15_000) return interruptTiming()
            if (progress) {
              progress.presentationMs = display
              if (display < step * 3 - 100 || display > step * 3 + 800) return interruptTiming()
              setScreen({ view: 'intervalo_espacial' })
              const gapStart = performance.now()
              schedule(spatialOrderDesign.rule_delay_ms, () => {
                const recallStart = performance.now()
                const delay = Math.round(recallStart - gapStart)
                if (delay < spatialOrderDesign.rule_delay_ms - 100 || delay > spatialOrderDesign.rule_delay_ms + 800) return interruptTiming()
                progress.rule_delay_ms = delay
                progress.recallStarted = recallStart
                setScreen({ view: 'recuperacao', target, display, choices: [], input: null, order, recallStart })
                const expire = () => {
                  const row = spatialRecord('tempo')
                  if (!row || row.recall_ms === null) return interrupt()
                  const remaining = spatialOrderDesign.answer_limit_ms - row.recall_ms
                  if (remaining > 0) return schedule(remaining + 1, expire)
                  if (remaining < -800) return interruptTiming()
                  keep(row)
                }
                schedule(spatialOrderDesign.answer_limit_ms, expire)
              })
            } else {
              setScreen({ view: 'recuperacao', target, display, choices: [], input: null, order, recallStart: performance.now() })
            }
            return
          }
          if (progress) progress.shown_cells = index + 1
          setScreen({ view: 'exibicao', cell: target[index] })
          schedule(step, () => show(index + 1))
        }
        show(0)
      })
    }
  }

  function chooseSide(choice: number, input: Input) {
    if (screen.view !== 'escolha' || !timing.current.signal || !running.current) return
    const measured = Math.max(1, Math.round(performance.now() - timing.current.signal))
    const inTime = measured <= answerMillis
    keep({
      target: screen.target, choice: inTime ? choice : null, latency_ms: inTime ? measured : null,
      frame_ms: timing.current.frame, input: inTime ? input : null,
    })
  }

  function recordSimpleCue(input: Input | null) {
    if (!running.current) return
    const { start: started, signal, frame } = timing.current
    const end = Math.round(performance.now() - started)
    const onset = signal ? Math.round(signal - started) : null
    const wait = simpleWait.current
    const window = onset === null ? end - wait : end - onset - simpleCue.answer_limit_ms
    if (window > simpleCue.scheduler_slack_ms) {
      interruptTiming()
      return
    }
    keep({ planned_wait_ms: wait, onset_ms: onset, end_ms: end,
      frame_ms: onset === null ? null : frame, input: onset !== null && window > 0 ? null : input })
  }

  function detectionTrial(signalPresent: boolean, response: boolean | null, input: Input | null, objectChoice?: number): Detection {
    const onset = Math.round(timing.current.signal - timing.current.start)
    const responseTime = Math.max(onset + 1, Math.round(performance.now() - timing.current.start))
    const accepted = response !== null && responseTime - onset <= answerMillis
    return {
      signal_present: signalPresent, response: accepted ? response : null, onset_ms: onset,
      response_ms: accepted ? responseTime : null, input: accepted ? input : null,
      frame_ms: timing.current.frame, confidence: null,
      ...(timing.current.preview === null ? {} : { preview_ms: timing.current.preview }),
      ...(timing.current.slots === null ? {} : { preview_slots_ms: timing.current.slots }),
      ...(!accepted || objectChoice === undefined ? {} : { object_choice: objectChoice }),
    }
  }

  function chooseDetection(response: boolean, input: Input, objectChoice?: number) {
    if (screen.view !== 'deteccao' || !timing.current.signal || !running.current || lockedChoice.current) return
    const draft = detectionTrial(screen.signalPresent, response, input, objectChoice)
    if (deferredTask) {
      const current = openWindow.current
      if (current && current.classification.response === null && draft.response !== null) {
        current.classification = draft
        setChoiceInWindow(true)
      }
      return
    }
    if (draft.response === null || lengthTrial) {
      keep(draft)
      return
    }
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    if (kind === 'proporcoes_cartoes' || informationTrial) {
      lockedChoice.current = draft
      setMethod('')
      setLeftProduct('')
      setRightProduct('')
      setBasis('')
    }
    setScreen({ view: 'confianca', trial: draft })
  }

  function keepDetection(trial: Detection, confidence: number | null) {
    let procedure: ProportionProcedure | undefined
    if (kind === 'proporcoes_cartoes' && method) {
      if (method === 'produtos') {
        const complete = [leftProduct, rightProduct].every((value) => /^\d{1,4}$/.test(value) && Number(value) <= 7056)
        procedure = complete ? { method, pair: [Number(leftProduct), Number(rightProduct)] } : { method }
      } else {
        procedure = { method }
      }
    }
    keep({ ...trial, confidence, ...(procedure ? { proportion_procedure: procedure } : {}),
      ...(informationTrial && basis ? { information_detail: { kind: 'reason', basis } } : {}) })
  }

  function markDeferredCard(input: Input) {
    const current = openWindow.current
    if (!current || current.action) return
    const atMs = Math.max(current.classification.onset_ms + 1, Math.round(performance.now() - timing.current.start))
    if (atMs - current.classification.onset_ms > answerMillis) return
    current.action = { at_ms: atMs, input }
    setMarkedInWindow(true)
  }

  function skipDeferredCard() {
    const observed = observeWindow('pulada')
    if (observed?.prospective_window && observed.prospective_window.ended_ms - observed.onset_ms < answerMillis) keep(observed)
  }

  function recordLengthDisposition(disposition: LengthDisposition) {
    if (screen.view !== 'deteccao' || !screen.ready || !running.current) return
    const trial = detectionTrial(screen.signalPresent, null, null)
    if (performance.now() - timing.current.signal <= answerMillis) trial.length_disposition = disposition
    keep(trial)
  }

  function abstainFromInformationCase() {
    if (screen.view !== 'deteccao' || !screen.ready || !running.current) return
    const trial = detectionTrial(screen.signalPresent, null, null)
    if (performance.now() - timing.current.signal <= answerMillis) {
      trial.information_detail = { kind: 'abstention' }
    }
    keep(trial)
  }

  function chooseCell(cell: number, input: Input) {
    if (screen.view !== 'recuperacao' || !running.current || screen.choices.includes(cell)) return
    const choices = [...screen.choices, cell]
    const modality = screen.input && screen.input !== input ? 'outro' : input
    const progress = spatialProgress.current
    if (progress) {
      const now = performance.now()
      if (now - screen.recallStart >= spatialOrderDesign.answer_limit_ms) return
      progress.choice = choices
      progress.input = modality
      if (choices.length === 3) {
        const row = spatialRecord('completa', now)
        if (row) keep(row)
        return
      }
    }
    if (choices.length < 3) {
      setScreen({ ...screen, choices, input: modality })
      return
    }
    const memory: Memory = { target: screen.target, presentation_ms: screen.display, choice: [choices[0], choices[1], choices[2]], input: modality }
    keep(kind === 'memoria_verbal' ? {
      ...memory, recall_ms: Math.max(0, Math.round(performance.now() - screen.recallStart)), option_order: screen.order,
    } : memory)
  }

  function declineSpatialOrder() {
    const row = spatialRecord('recusa')
    if (row && row.recall_ms !== null && row.recall_ms < spatialOrderDesign.answer_limit_ms) keep(row)
  }

  function updatePriorList(code: number | null, input: Input) {
    const progress = priorListProgress.current
    if (screen.view !== 'lista_recente' || screen.position >= 3 || !progress || progress.recallStarted === null
      || performance.now() - progress.recallStarted >= priorListDesign.answer_limit_ms
      || (code !== null && progress.choice.includes(code))) return
    progress.choice[screen.position] = code
    if (code !== null) progress.input = progress.input && progress.input !== input ? 'outro' : input
    setScreen({ ...screen, position: screen.position + 1 })
  }

  function undoPriorList() {
    const progress = priorListProgress.current
    if (screen.view !== 'lista_recente' || screen.position === 0 || !progress) return
    const position = screen.position - 1
    progress.choice[position] = null
    setScreen({ ...screen, position })
  }

  function finishPriorList(end: 'completa' | 'recusa') {
    const record = priorListRecord(end)
    if (record && record.recall_ms !== null && record.recall_ms < priorListDesign.answer_limit_ms) keep(record)
  }

  function recordRecall(input: Input) {
    if (screen.view !== 'evocacao') return
    const choice = screen.answers.map((answer) => {
      const word = answer.normalize('NFC').trim().toLocaleLowerCase('pt-BR')
      if (!word) return null
      const index = verbalInterference.word_bank.indexOf(word)
      return index < 0 ? verbalInterference.word_bank.length : index
    })
    const { pair, condition, target } = screen.stimulus
    keep({ pair, condition, target, choice, input, presentation_ms: screen.display, interval_ms: screen.interval,
      recall_ms: Math.max(0, Math.floor(performance.now() - screen.recallStart)) })
  }

  const total = observation.block.trials.length
  const fixed = design?.trials[total]
  const frequencyPrompt = fixed?.condition === 0 ? 'Entre os círculos, a maioria das peças tem marca?'
    : 'Entre as peças com marca, a maioria é de círculos?'
  const documentPrompt = fixed?.document_search && `Qual documento informa o campo “${documentFields[fixed.document_search.target].label}”?`
  const length = fixed?.length_case
  const information = fixed?.information_case
  const card = fixed?.prospective_case
  const visual = kind === 'estrutura_visual' ? visualStimuli[total] : null
  const isRunning = screen.view !== 'pronta'
  const complete = total === trialLimit(kind)
  const savedMatches = saved !== undefined && ordered(initial(kind, saved)) === ordered(observation) && context === savedContext
  return <fieldset className="cognitive-task" disabled={disabled}
    style={kind === 'rastreamento_espacial' || kind === 'proporcoes_cartoes'
      ? { paddingInline: 'clamp(.35rem, 2vw, 1rem)' } : undefined}>
    <legend>{design?.legend ?? (kind === serialRecallKind ? 'Evocação serial de palavras com intervalo'
      : kind === spatialOrderKind ? 'Reordenação de posições'
      : kind === priorListKind ? 'Reconstrução da lista mais recente'
      : kind === 'memoria_verbal' ? 'Tarefa original de palavras' : 'Tarefa visual original')}</legend>
    <p>Use as mesmas condições quando quiser comparar sessões. Este registro usa o relógio do navegador e descreve apenas a tarefa.</p>
    <label>Contexto da tarefa<select value={context} disabled={fixedContext !== null || isRunning || total > 0}
      onChange={(event) => setContext(event.target.value as Context | '')}>
      <option value="">Selecione o contexto</option>
      {Object.entries(contexts).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select></label>
    <label>Tipo de dispositivo<select value={observation.device} disabled={isRunning || total > 0}
      onChange={(event) => setObservation({ ...observation, device: event.target.value as Device })}>
      {Object.entries(devices).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select></label>
    <p id={consentNotice}>
      O registro guarda o contexto e o dispositivo declarados, respostas, omissões aplicáveis,
      marcas do navegador, método de entrada quando disponível e interrupções da tarefa.
      {confidenceOptional && ' A declaração de confiança é facultativa e pode ser pulada a cada tentativa.'}
      {informationTrial && ' A justificativa da resposta é facultativa.'}
      {kind === 'proporcoes_cartoes' && ' A descrição do procedimento de comparação é facultativa.'}
    </p>
    <label className="checkbox"><input type="checkbox" checked={accepted} disabled={isRunning}
      aria-describedby={consentNotice} onChange={(event) => setAccepted(event.target.checked)} />{consent}</label>
    {deferredTask && total === 0 && !isRunning && <>
      <p>Classifique a moldura do cartão como contínua ou tracejada. Em cada cartão, você pode responder até a tela avançar.
        Mais tarde, se aparecer um losango no centro do cartão, use “Marcar cartão” uma vez naquele cartão e continue
        classificando a moldura. O botão “Marcar cartão” fica disponível em todos os cartões. Você pode pular um cartão ou interromper.</p>
      <label className="checkbox"><input type="checkbox" checked={acknowledged}
        onChange={(event) => setAcknowledged(event.target.checked)} />Li a regra desta atividade.</label>
    </>}
    <div ref={work} tabIndex={0} className="cognitive-stimulus" role="group" aria-label="Área de estímulos"
      onKeyDown={(event) => {
        if (event.repeat) return
        if (!regionFrames && !informationTrial && !deferredTask && !lengthTrial && screen.view === 'deteccao' && ['s', 'n'].includes(event.key.toLowerCase())) {
          event.preventDefault()
          chooseDetection(event.key.toLowerCase() === 's', 'teclado')
        }
        if (screen.view === 'escolha' && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
          event.preventDefault()
          chooseSide(event.key === 'ArrowLeft' ? 0 : 1, 'teclado')
        }
        if (kind === 'sinal_visual_unico' && event.key === ' ' && event.target === event.currentTarget && running.current) {
          event.preventDefault()
          recordSimpleCue('teclado')
        }
      }}>
      <progress className="cognitive-progress" aria-label="Progresso das tentativas" value={total} max={trialLimit(kind)} />
      <p role="status">{total} de {trialLimit(kind)} tentativas registradas. {observation.interruptions} {observation.interruptions === 1 ? 'interrupção' : 'interrupções'}. {message}</p>
      {screen.view === 'aguarde' && !silentWait && kind !== 'sinal_visual_unico' && <p>Aguarde o sinal.</p>}
      {predictionFeedback && screen.view === 'pronta' && observation.block.kind === kind && total > 0 &&
        <p role="status">Na tentativa anterior apareceu {observation.block.trials[total - 1].signal_present ? 'um círculo' : 'um quadrado'}.</p>}
      {regionFrames && (screen.view === 'antecedente' || screen.view === 'aguarde') &&
        <pre className="cognitive-cue numerical-stimulus" aria-hidden="true"
          style={{ fontFamily: 'monospace', lineHeight: 1.15, letterSpacing: '0.16em' }}>
          {screen.view === 'antecedente' ? screen.shown : Array(6).fill('······').join('\n')}
        </pre>}
      {!regionFrames && (screen.view === 'antecedente' || (silentWait && screen.view === 'aguarde')) &&
        <p className="cognitive-cue numerical-stimulus" role={silentWait ? undefined : 'status'} aria-hidden={silentWait || undefined}>
          {(screen.view === 'antecedente' && screen.shown) || '\u00a0'}
        </p>}
      {kind === 'escolha_visual' && screen.view === 'escolha' && <>
        <p className="cognitive-cue" aria-label={sideNames[screen.target]}>{screen.target === 0 ? '←' : '→'}</p>
        <div className="actions">{sideNames.map((name, index) => <button key={name} type="button" className="button secondary"
          onClick={(event) => chooseSide(index, inputFor(event))}>{name}</button>)}</div>
      </>}
      {kind === 'sinal_visual_unico' && (screen.view === 'aguarde' || screen.view === 'sinal_unico') && <>
        <p className="cognitive-cue" aria-live="polite">{screen.view === 'sinal_unico' ? 'Sinal' : '\u00a0'}</p>
        <button type="button" className="button secondary" onClick={(event) => recordSimpleCue(inputFor(event))}>Responder ao sinal</button>
      </>}
      {screen.view === 'deteccao' && <>
        {fixed && design ? <>
          {kind === 'detectar_alvo_em_duas_series' && <p>{design.labels[fixed.condition]}</p>}
          <p>{fixed.conditional_counts ? frequencyPrompt : documentPrompt ?? design.prompt}</p>
          {fixed.conditional_counts && <ConditionalFrequencyTable counts={fixed.conditional_counts} />}
          {fixed.notice_comparison && <NoticePair notices={fixed.notice_comparison} />}
          {fixed.document_search && <DocumentPair search={fixed.document_search} asFields={fixed.condition === 0} />}
          {fixed.finite_plan && <FinitePlanTable plan={fixed.finite_plan} />}
          {card ? screen.ready && <div role="img"
            aria-label={cardSymbolNames[card.symbol] + ', moldura ' + (card.stroke === 'continua' ? 'contínua' : 'tracejada')}
            style={{ border: '3px ' + (card.stroke === 'continua' ? 'solid' : 'dashed'),
              inlineSize: '6rem', blockSize: '5rem', margin: '1rem auto', display: 'grid', placeItems: 'center' }}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="36" height="36">
              <path d={cardPaths[card.symbol]} fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </div> : fixed.directional_cue ? screen.ready && <DirectionalCueBoard cue={fixed.directional_cue} />
            : length ? <LengthBoard problem={length} /> : information ? <div>
            <p>{information.visitor} procura {information.material} e leu o aviso inicial.</p>
            <p>Aviso inicial · {information.previous_place}</p>
            <p>Aviso atualizado · {information.updated_place}. Este é o local atual.</p>
            <p>{informationAccessText[information.access]}</p>
          </div> : fixed.contour && fixed.segments ? <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
            <ContourBoard label="Contorno de referência" segments={fixed.contour} />
            <ContourBoard label="Malha de busca" segments={fixed.segments} />
          </div> : fixed.transform ? <>
            <ol>{fixed.transform.operations.map((operation) => <li key={operation}>{gridOperations[operation] ?? operation}</li>)}</ol>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
              <TransformationBoard label="Grade inicial" rows={fixed.transform.reference_grid} />
              <TransformationBoard label="Grade proposta" rows={fixed.transform.proposed_grid} />
            </div>
          </> : fixed.trace ? <RouteBoard trace={fixed.trace} /> : fixed.proportion
            ? <CardTable problem={fixed.proportion} /> : kind === 'busca_visual' || kind === 'detectar_alvo_com_distrator'
            ? <div role="img" aria-label="Conjunto para busca visual" className="cognitive-grid search-stimulus">
              {fixed.display.split(' ').map((symbol, index) => <span key={index} aria-hidden="true">{symbol}</span>)}
            </div>
            : kind === 'comparar_padroes_pareados' || kind === 'localizar_alvo_em_duas_linhas'
            ? <div aria-label={kind === 'localizar_alvo_em_duas_linhas' ? 'Linhas de localização' : 'Dois padrões simultâneos'} role="group">
              {fixed.display.split(' │ ').map((pattern, index) =>
                <p className="cognitive-cue numerical-stimulus" key={index}>{pattern}</p>)}
            </div>
            : fixed.display && <p className="cognitive-cue numerical-stimulus">{fixed.display}</p>}
        </> : visual ? <>
          <p><strong>{visual.focus === 'global' ? 'Olhe a figura inteira.' : 'Olhe os símbolos pequenos.'}</strong> A forma pedida é uma cruz?</p>
          <div role="img" aria-label="Estímulo visual composto" className="cognitive-grid structure-stimulus">
            {Array.from({ length: 9 }, (_, index) => <span key={index} aria-hidden="true">
              {(visual.whole_cross ? [1, 3, 4, 5, 7].includes(index) : index !== 4) ? (visual.parts_cross ? '+' : '□') : ''}
            </span>)}
          </div>
        </> : <p className="cognitive-cue" aria-label={screen.signalPresent ? 'Círculo e triângulo entre os traços' : 'Dois círculos entre os traços'}>
          {screen.signalPresent ? '— ○ △ —' : '— ○ ○ —'}
        </p>}
        {card ? <div className="actions">
          <button type="button" className="button secondary" disabled={!screen.ready || choiceInWindow}
            onClick={(event) => chooseDetection(true, inputFor(event))}>{design?.yes}</button>
          <button type="button" className="button secondary" disabled={!screen.ready || choiceInWindow}
            onClick={(event) => chooseDetection(false, inputFor(event))}>{design?.no}</button>
          <button type="button" className="button secondary" disabled={!screen.ready || markedInWindow}
            onClick={(event) => markDeferredCard(inputFor(event))}>Marcar cartão</button>
          <button type="button" className="button secondary" disabled={!screen.ready} onClick={skipDeferredCard}>Pular cartão</button>
        </div> : length ? <div className="actions">
          {length.options.map((option, index) => <button key={option} type="button" className="button secondary"
            disabled={!screen.ready} onClick={(event) => chooseDetection(index === fixed?.object_key, inputFor(event), index)}>
            {lengthOptions[option]}
          </button>)}
          <button type="button" className="button secondary" disabled={!screen.ready}
            onClick={() => recordLengthDisposition('indeterminacao')}>Não consigo determinar</button>
          <button type="button" className="button secondary" disabled={!screen.ready}
            onClick={() => recordLengthDisposition('recusa')}>Prefiro não responder</button>
        </div> : information ? <div className="actions">
          {information.options.map((option, index) => <button key={option} type="button" className="button secondary"
            disabled={!screen.ready} onClick={(event) => chooseDetection(index === fixed?.object_key, inputFor(event), index)}>
            {option === 'local_anterior' ? information.previous_place : option === 'local_atual'
              ? information.updated_place : 'O cenário não permite determinar'}
          </button>)}
          <button type="button" className="button secondary" disabled={!screen.ready}
            onClick={abstainFromInformationCase}>Prefiro não responder</button>
        </div> : regionFrames && fixed?.figures ? <div className="actions">
          {fixed.figures.map((figure, index) => <button key={figure} type="button" className="button secondary"
            disabled={!screen.ready} onClick={(event) => chooseDetection(index === fixed.object_key, inputFor(event), index)}>
            <span aria-hidden="true" style={{ display: 'block', whiteSpace: 'pre', fontFamily: 'monospace', lineHeight: 1.15 }}>{figure}</span>
            Figura {index + 1}
          </button>)}
        </div> : <div className="actions">
          <button type="button" className="button secondary" disabled={!!fixed && !screen.ready} onClick={(event) => chooseDetection(true, inputFor(event))}>{design?.yes ?? (visual ? 'É uma cruz' : 'Vi um triângulo')}</button>
          <button type="button" className="button secondary" disabled={!!fixed && !screen.ready} onClick={(event) => chooseDetection(false, inputFor(event))}>{design?.no ?? (visual ? 'É um quadrado' : 'Não vi um triângulo')}</button>
        </div>}
      </>}
      {screen.view === 'confianca' && <>
        {informationTrial && <label>Justificativa opcional<select value={basis}
          onChange={(event) => setBasis(event.target.value as InformationBasis | '')}>
          <option value="">Sem justificativa</option>
          {Object.entries(informationReasons).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>}
        {kind === 'proporcoes_cartoes' && <details>
          <summary>Registrar procedimento (opcional)</summary>
          <p>A escolha desta tentativa já está confirmada.</p>
          <label>Como comparou os lotes?
            <select value={method} onChange={(event) => setMethod(event.target.value as ProportionMethod)}>
              <option value="">Prefiro deixar em branco</option>
              <option value="somente_marcados">Comparei somente a contagem de marcados</option>
              <option value="somente_totais">Comparei somente o total de cartões</option>
              <option value="produtos">Registrei dois produtos</option>
              <option value="indeterminado">Outro procedimento ou indeterminado</option>
            </select>
          </label>
          {method === 'produtos' && <>
            <label>Marcados da proposta × total da referência
              <input type="number" min={0} max={7056} step={1} inputMode="numeric"
                value={leftProduct} onChange={(event) => setLeftProduct(event.target.value)} />
            </label>
            <label>Marcados da referência × total da proposta
              <input type="number" min={0} max={7056} step={1} inputMode="numeric"
                value={rightProduct} onChange={(event) => setRightProduct(event.target.value)} />
            </label>
            <p>O procedimento fica indeterminado se o par estiver incompleto ou fora do intervalo.</p>
          </>}
        </details>}
        <p>{kind === 'confianca_logica' ? 'Qual a chance de sua resposta estar certa?' : 'Quanta confiança você tem na resposta?'}</p>
        <div className="actions">
          {confidenceLabels(kind).map((label, index) => <button type="button" key={label} className="button secondary"
            onClick={() => keepDetection(screen.trial, index + 1)}>{label}</button>)}
          <button type="button" className="button secondary" onClick={() => keepDetection(screen.trial, null)}>Prefiro pular</button>
        </div>
      </>}
      {kind === 'memoria_verbal' && screen.view === 'exibicao' &&
        <p className="cognitive-cue">{verbalWords[screen.cell]}</p>}
      {kind === 'memoria_verbal' && screen.view === 'recuperacao' && <>
        <p>Selecione as palavras na ordem em que apareceram.</p>
        <div className="actions">{screen.order.map((i) => <button key={i} type="button" className="button secondary"
          disabled={screen.choices.includes(i)} onClick={(event) => chooseCell(i, inputFor(event))}>{verbalWords[i]}</button>)}</div>
      </>}
      {screen.view === 'evocacao' && <>
        <p>Escreva as três palavras na ordem em que apareceram. Deixe em branco o que não lembrar. O texto digitado fica na tela até a confirmação.</p>
        {screen.answers.map((answer, index) => <label key={index}>Palavra na posição {index + 1}
          <input type="text" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} maxLength={32}
            value={answer} onChange={(event) => setScreen({ ...screen,
              answers: screen.answers.map((previous, position) => position === index ? event.target.value : previous) })} />
        </label>)}
        <button type="button" className="button secondary" onClick={(event) => recordRecall(inputFor(event))}>Registrar evocação</button>
      </>}
      {screen.view === 'lista_recente' && <>
        <p>Reconstrua somente a lista mais recente. Você pode deixar posições vazias.</p>
        <p role="status">{screen.position === 3 ? 'Três posições revisadas.' : `Selecione o item da posição ${screen.position + 1}.`}</p>
        <ol aria-label="Posições da resposta">{(priorListProgress.current?.choice ?? []).map((code, position) =>
          <li key={position}>{code === null ? 'Em branco' : screen.bank[code]}</li>)}</ol>
        <div className="cognitive-grid" role="group" aria-label="Opções da lista">
          {screen.options.map((code) => <button key={code} type="button"
            disabled={screen.position === 3 || priorListProgress.current?.choice.includes(code)}
            onClick={(event) => updatePriorList(code, inputFor(event))}>{screen.bank[code]}</button>)}
        </div>
        <div className="actions">
          <button type="button" className="button secondary" disabled={screen.position === 3}
            onClick={(event) => updatePriorList(null, inputFor(event))}>Deixar esta posição vazia</button>
          <button type="button" className="button secondary" disabled={screen.position === 0}
            onClick={undoPriorList}>Voltar uma posição</button>
          <button type="button" className="button secondary" onClick={() => finishPriorList('completa')}>Registrar a lista</button>
          <button type="button" className="button secondary" onClick={() => finishPriorList('recusa')}>Prefiro não responder</button>
        </div>
      </>}
      {(kind === 'memoria_espacial' || kind === spatialOrderKind)
        && (screen.view === 'exibicao' || screen.view === 'recuperacao' || screen.view === 'intervalo_espacial') && <>
        <p>{screen.view === 'exibicao' ? 'Observe as posições.' : screen.view === 'intervalo_espacial' ? 'Aguarde a regra.'
          : kind === spatialOrderKind ? spatialOrderDesign.labels[spatialOrderDesign.trials[total].condition] + '.'
            : 'Selecione as posições na mesma ordem.'}</p>
        <div className="cognitive-grid">
          {Array.from({ length: 9 }, (_, i) => screen.view === 'intervalo_espacial' ? <span key={i}>·</span> : screen.view === 'exibicao' ?
            <span key={i} aria-label={screen.cell === i ? `Posição apresentada ${i + 1}` : undefined}
              className={screen.cell === i ? 'lit' : ''}>{screen.cell === i ? '●' : '·'}</span> :
            <button key={i} type="button" disabled={screen.choices.includes(i)} onClick={(event) => chooseCell(i, inputFor(event))}
              aria-label={`Posição ${i + 1}`}>{i + 1}</button>)}
        </div>
        {kind === spatialOrderKind && screen.view === 'recuperacao' && <div className="actions">
          <button type="button" className="button secondary" onClick={declineSpatialOrder}>Prefiro não responder</button>
        </div>}
      </>}
    </div>
    <div className="actions">
      {!complete && <button type="button" className="button" disabled={!accepted || !context || isRunning || (deferredTask && total === 0 && !acknowledged)} onClick={start}>Iniciar tentativa</button>}
      {isRunning && <button type="button" className="button secondary" onClick={() => interrupt()}>Interromper tentativa</button>}
      <button type="button" className="button secondary" disabled={!accepted || !context || isRunning}
        onClick={() => { if (context) save(context, observation) }}>Salvar tentativa(s)</button>
      <button type="button" className="button" disabled={!accepted || !complete || !savedMatches || isRunning || !validDuration} onClick={finish}>Concluir experimento salvo</button>
    </div>
  </fieldset>
}
