import { lazy, useEffect, useMemo, useState, type FormEvent } from 'react'
import { api, ApiError, isAbortError, planningMethods, send, type PlanningMethod as Method } from './api'
import {
  analysisHref, assessmentProtocolHref, assessmentReportHref, atlasHref, normalizeAtlasSearch, observationContext, observationDateOrigin, observationVersions, resultKinds,
  type RecordedProtocolVersions,
} from './atlas-links'
import type { CognitiveKind, Observation } from './cognitive-activity'
import { DeferredView } from './deferred'
import type { ProtocolSliceFilters } from './protocol-reports'
import {
  buildHmaaReportHtml,
  buildHmaaReportPayload,
  buildHmaaScopesCsv,
  buildProtocolSliceCsv,
  buildProtocolSliceHtml,
  buildProtocolSlicePayload,
  downloadTextFile,
} from './protocol-reports'

const CognitiveActivity = lazy(() => import('./cognitive-activity').then(({ CognitiveActivity }) => ({ default: CognitiveActivity })))

type Purpose = 'explorar' | 'acompanhar' | 'estudar'
type ObservationContext = 'estudo' | 'trabalho' | 'cotidiano'
type Temporality = { mode: 'pontual' | 'transcontextual' | 'multimetodo' } | { mode: 'longitudinal'; interval_days: number }
type Settings = {
  level: number
  overrides: Record<string, number>
  minutes: number
  effort: number
  fatigue: number
  purpose: Purpose
  objective: string
  focus: string | null
  methods: Method[]
  temporality: Temporality
  context: ObservationContext | null
  session_minutes: number | null
  utc_offset_minutes: number
  time_zone: string | null
  target_standard_error: number | null
  max_questions: number | null
}
type Scope = {
  id: string; label: string; kind: string; parents: string[]
  level: number; links: number; covered: number; candidate_nodes: number
  candidate_indicators: number; observed_indicators: number
  protocol_count: number; reused: number; refused: number
}
export type Level = { id: number; name: string; description: string; minutes: number; effort: number }
export type Activity = {
  id: string; title: string; level: number; minutes: number; effort: number; route: string
  instruction: string; edition: string; needs_observation: boolean
  method: Method
  reuse_days: number
  scope: string | null
  eligibility: string
  protocol: { atlas_node: string; purpose: string; completion: string; limitation: string; consent: string; execution: Execution } | null
}
type Execution = { version: string; mode: 'orientado' | 'externo' | 'experimento'; reason: string; experiment?: CognitiveKind
  steps: { id: string; prompt: string; observable: string }[]
}
type GuideInput = { context: ObservationContext; answers: Record<string, string>; accepted: boolean }
type Candidate = { scope: string; scope_label: string; activity: Activity; reasons: string[] }
type ContextualFollowUp =
  | { state: 'sem_referencia' | 'sem_contraparte' | 'contraparte_disponivel' }
  | { state: 'aguardando_intervalo'; days: number }
type Running = {
  start_id: number
  draft: { context: ObservationContext; answers: Record<string, string>; updated_at: string } | null
  scope: string
  activity: Activity
  evidence_options: { id: string; node: string; method: string; context: string; observed_at: string }[]
}
export type Snapshot = {
  revision: number
  settings: Settings
  levels: Level[]
  scopes: Scope[]
  status: string
  stop_reason: string
  budget: {
    remaining_minutes: number; remaining_effort: number; remaining_daily_minutes: number; remaining_session_minutes: number | null
    can_open_session: boolean; measured_activities: number; measured_actual_minutes: number; measured_estimate_minutes: number
  }
  candidates: Candidate[]
  protocols: Activity[]
  estimated_minutes: number
  completed_activities: number
  running: Running | null
  report: {
    scope: string
    level: number
    observed_nodes: number
    characteristics: { id: string; label: string }[]
    provenance: (RecordedProtocolVersions & {
      link_id: string; node: string; node_version: number; method: string; observed_at: string; direction: string
      context?: string | null
      result_kind?: string
    })[]
    follow_up_wait_days: number | null
    contextual_follow_up: ContextualFollowUp | null
    timing: { first: string | null; last: string | null; methods: string[]; contexts: string[]; contrary: number; inconclusive: number } | null
    reused: { activity: Activity; scope: string; happened_at: string; evidence_id: string | null }[]
  }
  eligibility: {
    registered_instruments: number; instruments_allowed: number; criterion: string
    instrument_reviews: { id: string; name: string; decision: string; classification: string; findings: string[] }[]
  }
}

export const stopReasons: Record<string, string> = {
  salve_configuracao: 'Salve a configuração para gerar atividades.',
  confirme_configuracao: 'Confirme a configuração com o consentimento atual.',
  em_pausa: 'A investigação está em pausa.',
  investigacao_interrompida: 'A investigação foi interrompida.',
  atividade_em_andamento: 'Conclua a atividade atual para receber novas sugestões.',
  fadiga_alta: 'Sugestões suspensas devido à fadiga alta declarada.',
  orcamento_insuficiente: 'O saldo de tempo ou esforço é insuficiente para as atividades disponíveis.',
  sem_metodos: 'Selecione pelo menos um método para receber sugestões.',
  sem_atividade_compativel: 'O plano não tem atividades compatíveis neste momento. Você pode mudar o foco ou vincular uma observação contextual no Atlas.',
}

const reasons: Record<string, string> = {
  dentro_do_orcamento: 'Cabe no orçamento',
  atividade_autorizada: 'Atividade autorizada',
  finalidade_declarada: 'Compatível com a finalidade',
  lacuna_de_registro: 'Escopo sem vínculos de evidência',
  indicador_sem_vinculo_no_plano: 'Indicador sem vínculo vigente para este plano',
  evita_repeticao: 'Preserva atividades concluídas',
  observacao_contextual_disponivel: 'Observação contextual disponível',
  coletar_primeira_observacao: 'Coletar a primeira observação e vinculá-la no Atlas',
  discordancia_a_investigar: 'Há uma discordância declarada',
  coletar_retorno_longitudinal: 'Colher nova observação comparável',
  retorno_longitudinal: 'Retorno com nova observação compatível',
  comparacao_transcontextual: 'Observação em outro contexto pelo mesmo método',
  comparacao_multimetodo: 'Observação por outro método no mesmo contexto',
}
export function planningReasons(codes: string[]) {
  return codes.map((code) => reasons[code]).filter(Boolean)
}

const methods: Record<string, string> = { dpe: 'Fonte digital', caderno: 'Diário', avaliacao_externa: 'Avaliação externa', sessao: 'Sessão concluída' }
const reportDirections: Record<string, string> = {
  relacionada: 'Relação registrada', contraria: 'Discordância registrada', inconclusiva: 'Registro inconclusivo',
}
const planningMethodList = Object.keys(planningMethods) as Method[]
const pendingSettingsWrites = new Set<Promise<void>>()

export async function readDashboardPlan(options: RequestInit) {
  await Promise.all(pendingSettingsWrites)
  if (options.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError')
  }
  return api<Snapshot>('/personal/hmaa', options)
}
const atlasLink = (id: string) => atlasHref(id, 'integrativa')

const ianaZones = ['America/Sao_Paulo', 'America/Manaus', 'America/Rio_Branco', 'America/Cuiaba',
  'America/Recife', 'Atlantic/Noronha', 'Europe/Lisbon', 'America/New_York', 'UTC']
const utcOffsets = Array.from({ length: 105 }, (_, index) => -720 + index * 15)
function utcLabel(minutes: number) {
  if (!minutes) return 'UTC'
  const absolute = Math.abs(minutes)
  return `UTC${minutes < 0 ? '−' : '+'}${String(Math.floor(absolute / 60)).padStart(2, '0')}:${String(absolute % 60).padStart(2, '0')}`
}

function dateLabel(value: string) {
  return value.slice(0, 10).split('-').reverse().join('/')
}

function scopeOptions(scopes: Scope[], isDisabled?: (id: string) => boolean) {
  return scopes.map((scope) => (
    <option key={scope.id} value={scope.id} disabled={isDisabled?.(scope.id)}>
      {scope.label}{scope.parents.length ? ' · subdomínio' : ''}
    </option>
  ))
}

function disabledScope(id: string, scopes: ReadonlyMap<string, Scope>, overrides: Settings['overrides']) {
  const pending = [id]
  const visited = new Set<string>()
  for (const entry of pending) {
    if (visited.has(entry)) continue
    if (overrides[entry] === 0) return true
    visited.add(entry)
    pending.push(...(scopes.get(entry)?.parents ?? []))
  }
  return false
}

export function ModularAssessment() {
  const route = new URLSearchParams(location.hash.split('?')[1])
  const protocolId = route.get('protocolo')
  const prepare = route.get('preparar') === '1'
  const jumpToPlan = route.get('ir') === 'atividade'
  const jumpToReport = route.get('ir') === 'relatorio'
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [draft, setDraft] = useState<Settings>()
  const [focusSearch, setFocusSearch] = useState('')
  const [editScope, setEditScope] = useState('')
  const [reportScope, setReportScope] = useState('')
  const [evidence, setEvidence] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const scopeById = useMemo(() => new Map(snapshot?.scopes.map((scope) => [scope.id, scope])), [snapshot?.scopes])
  const normalizedFocusSearch = normalizeAtlasSearch(focusSearch.trim())
  const matchingFocus = useMemo(() => [...scopeById.values()].filter((scope) =>
    !normalizedFocusSearch || normalizeAtlasSearch(scope.label).includes(normalizedFocusSearch)
      || scope.id.includes(normalizedFocusSearch),
  ), [scopeById, normalizedFocusSearch])
  const selectedFocus = scopeById.get(draft?.focus ?? '')
  const shownFocus = selectedFocus && !matchingFocus.includes(selectedFocus) ? [selectedFocus, ...matchingFocus] : matchingFocus

  async function perform(task: () => Promise<void>, signal?: AbortSignal) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await task()
    } catch (exception) {
      if (signal?.aborted || isAbortError(exception)) return
      if (exception instanceof ApiError && exception.status === 403) {
        setError(exception.message)
        return
      }
      setError(exception instanceof Error ? exception.message : 'Falha ao acessar as avaliações modulares.')
    } finally {
      if (!signal?.aborted) setBusy(false)
    }
  }

  async function reload(scope = reportScope, resetDraft = false, prepareFocus = false, signal?: AbortSignal) {
    const query = new URLSearchParams()
    if (scope) query.set('scope', scope)
    if (prepare && protocolId) query.set('activity', protocolId)
    const result = await api<Snapshot>('/personal/hmaa?' + query, signal ? { signal } : undefined)
    if (signal?.aborted) return
    setSnapshot(result)
    setReportScope(result.report.scope)
    setEditScope((current) => current || result.report.scope)
    if (resetDraft) {
      const ready = prepareFocus && result.protocols.some((item) => item.id === protocolId && item.scope === scope)
        && !disabledScope(scope, new Map(result.scopes.map((item) => [item.id, item])), result.settings.overrides)
      setDraft(ready ? { ...result.settings, focus: scope } : result.settings)
      setEvidence('')
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    const abort = () => controller.abort()
    window.addEventListener('pagehide', abort)
    window.addEventListener('beforeunload', abort)
    const requested = new URLSearchParams(location.hash.split('?')[1]).get('escopo') ?? ''
    void perform(() => reload(requested, true, prepare, controller.signal), controller.signal)
    return () => {
      window.removeEventListener('pagehide', abort)
      window.removeEventListener('beforeunload', abort)
      controller.abort()
    }
  }, [])

  const planLoaded = snapshot !== undefined && draft !== undefined
  useEffect(() => {
    if (jumpToPlan && planLoaded) document.getElementById('hmaa-plan')?.focus()
    if (jumpToReport && planLoaded) document.getElementById('hmaa-report')?.focus()
  }, [jumpToPlan, jumpToReport, planLoaded])

  function update(patch: Partial<Settings>) {
    setDraft((current) => current && { ...current, ...patch })
  }

  function applyPreset(level: Level) {
    update({ minutes: level.minutes, effort: level.effort, session_minutes: Math.min(level.minutes, 25),
      methods: planningMethodList, temporality: level.id >= 4 ? { mode: 'longitudinal', interval_days: 7 } : { mode: 'pontual' } })
  }

  function save(event: FormEvent) {
    event.preventDefault()
    if (!snapshot || !draft) return
    void perform(async () => {
      const saveRequest = send('/personal/hmaa', { revision: snapshot.revision, settings: draft })
      const settled = saveRequest.then(() => undefined, () => undefined)
      pendingSettingsWrites.add(settled)
      try {
        await saveRequest
      } finally {
        pendingSettingsWrites.delete(settled)
      }
      await reload(draft.focus ?? reportScope, true)
      setNotice('Configuração salva.')
    })
  }

  function operate(action: string, fields: Record<string, unknown> = {}) {
    if (!snapshot) return
    return perform(async () => {
      await send('/personal/hmaa/operate', { action, revision: snapshot.revision, ...fields })
      await reload()
      setEvidence('')
      setNotice(action.startsWith('salvar_') ? 'Rascunho salvo neste laboratório.' : 'Progresso atualizado.')
    })
  }

  return <>
    <div className="page-heading">
      <h1>Avaliações modulares</h1>
      <p>Escolha a profundidade da sua investigação e acompanhe as atividades autorizadas.</p>
    </div>
    <p className="analysis-shortcut">
      <a className="text-link" href={analysisHref({ secao: 'calibracao-multimetodo' })}>
        Abrir calibração multimétodo na Análise
      </a>
    </p>
    <p className="analysis-shortcut">
      <a className="text-link" href={analysisHref({ secao: 'planos-investigacao' })}>
        Abrir auditoria de planos e sessões na Análise
      </a>
    </p>
    {prepare && draft?.focus === reportScope && draft.focus !== snapshot?.settings.focus &&
      <p className="notice">Foco selecionado a partir da biblioteca. Confira o nível e salve para atualizar o plano.</p>}
    {error && <p className="alert" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {!snapshot || !draft ? (
      busy ? <p role="status">Carregando avaliações modulares…</p> :
        <a className="button secondary" href={'#pesquisa-pessoal?' + new URLSearchParams({ voltar: location.hash })}>Abrir pesquisa pessoal e consentimento</a>
    ) : <>
      <section className="card panel" aria-labelledby="hmaa-config">
        <h2 id="hmaa-config">Configuração da investigação</h2>
        <form onSubmit={save}>
          <fieldset disabled={busy}>
            <div className="digital-fields">
              <label>Perfil de profundidade<select value={draft.level}
                onChange={(event) => update({ level: Number(event.target.value) })}>
                {snapshot.levels.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}
              </select></label>
              <label>Finalidade<select value={draft.purpose} onChange={(event) => update({ purpose: event.target.value as Purpose })}>
                <option value="explorar">Explorar uma pergunta</option>
                <option value="acompanhar">Acompanhar observações</option>
                <option value="estudar">Estudar métodos e fontes</option>
              </select></label>
              <label>Objetivo da investigação<input type="text" maxLength={180} value={draft.objective}
                onChange={(event) => update({ objective: event.target.value })} /></label>
              <label>Meta futura de erro-padrão<input type="number" min={0.1} max={1} step="any"
                value={draft.target_standard_error ?? ''} onChange={(event) => update({ target_standard_error: event.currentTarget.value ? event.currentTarget.valueAsNumber : null })} />
                <small>Em escala latente padronizada, por dimensão.</small></label>
              <label>Limite futuro de questões<input type="number" min={1} max={300} step={1}
                value={draft.max_questions ?? ''} onChange={(event) => update({ max_questions: event.currentTarget.value ? event.currentTarget.valueAsNumber : null })} /></label>
              <p>As preferências ficam registradas no plano. A parada por precisão, cobertura de itens ou limite de questões depende de um banco calibrado e autorizado.</p>
              <label>Tempo diário em minutos<input type="number" min={1} max={120} required value={draft.minutes}
                onChange={(event) => update({ minutes: event.currentTarget.valueAsNumber })} /></label>
              <label>Fuso horário IANA<input list="hmaa-zones" spellCheck={false} autoCapitalize="none" value={draft.time_zone ?? ''}
                onChange={(event) => update({ time_zone: event.target.value || null })} />
                <small>Deixe em branco para manter o deslocamento fixo.</small></label>
              <datalist id="hmaa-zones">{ianaZones.map((zone) => <option key={zone} value={zone} />)}</datalist>
              <label>Fuso do orçamento diário<select value={draft.utc_offset_minutes}
                onChange={(event) => update({ utc_offset_minutes: Number(event.target.value) })}>
                {utcOffsets.map((value) => <option key={value} value={value}>{utcLabel(value)}</option>)}
              </select></label>
              <label>Tempo por sessão em minutos<input type="number" min={1} max={120} value={draft.session_minutes ?? ''}
                onChange={(event) => update({ session_minutes: event.currentTarget.value ? event.currentTarget.valueAsNumber : null })} />
                <small>Deixe em branco para usar o saldo diário.</small></label>
              <label>Orçamento diário de esforço<input type="number" min={1} max={10} required value={draft.effort}
                onChange={(event) => update({ effort: event.currentTarget.valueAsNumber })} /></label>
              <label>Fadiga declarada<select value={draft.fatigue} onChange={(event) => update({ fatigue: Number(event.target.value) })}>
                <option value={0}>Nenhuma</option><option value={1}>Baixa</option>
                <option value={2}>Moderada</option><option value={3}>Alta</option>
              </select></label>
              <label>Buscar área do plano<input type="search" value={focusSearch} aria-controls="hmaa-planning-focus"
                onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }}
                onChange={(event) => setFocusSearch(event.target.value)} />
                {normalizedFocusSearch && <small role="status">{matchingFocus.length === 0 ? 'Nenhuma área corresponde à busca.'
                  : `${matchingFocus.length} ${matchingFocus.length === 1 ? 'área encontrada' : 'áreas encontradas'}.`}</small>}
              </label>
              <label>Foco do planejamento<select id="hmaa-planning-focus" value={draft.focus ?? ''} onChange={(event) => {
                update({ focus: event.target.value || null })
                setFocusSearch('')
              }}>
                <option value="">Todos os escopos ativos</option>{scopeOptions(shownFocus, (id) => disabledScope(id, scopeById, draft.overrides))}
              </select><small>Escolha uma área para incluir os protocolos originais ligados a ela.</small></label>
              <label>Temporalidade<select value={draft.temporality.mode}
                aria-describedby={draft.temporality.mode === 'multimetodo' ? 'hmaa-multimethod-help' : undefined}
                onChange={(event) => {
                  const mode = event.target.value as Temporality['mode']
                  update({ temporality: mode === 'longitudinal' ? { mode, interval_days: 7 } : { mode },
                    context: mode === 'transcontextual' ? null : draft.context })
                }}>
                <option value="pontual">Investigação pontual</option><option value="longitudinal">Acompanhamento longitudinal</option>
                <option value="transcontextual">Investigação transcontextual</option><option value="multimetodo">Investigação multimétodo</option>
              </select></label>
              {draft.temporality.mode === 'multimetodo' && <small id="hmaa-multimethod-help">
                A partir do Standard, use Revisar observação contextual para comparar diário e fonte digital autorizados,
                vinculados à mesma característica ou indicador no mesmo contexto. Os roteiros guiados registram suas próprias respostas no diário.
              </small>}
              {draft.temporality.mode === 'longitudinal' && <label>Intervalo mínimo em dias<input type="number" min={1} max={90} required
                value={draft.temporality.interval_days} onChange={(event) => update({ temporality: { mode: 'longitudinal', interval_days: event.currentTarget.valueAsNumber } })} /></label>}
              <label>Contexto da observação<select value={draft.context ?? ''} disabled={draft.temporality.mode === 'transcontextual'}
                onChange={(event) => update({ context: (event.target.value || null) as ObservationContext | null })}>
                <option value="">Qualquer contexto declarado</option><option value="estudo">Estudo</option>
                <option value="trabalho">Trabalho</option><option value="cotidiano">Cotidiano</option>
              </select></label>
            </div>
            <fieldset className="hmaa-methods">
              <legend>Métodos de investigação</legend>
              {planningMethodList.map((method) => <label className="checkbox" key={method}>
                <input type="checkbox" checked={draft.methods.includes(method)} onChange={(event) => update({
                  methods: event.target.checked ? [...draft.methods, method] : draft.methods.filter((item) => item !== method),
                })} />{planningMethods[method]}</label>)}
            </fieldset>
            <p>{snapshot.levels[draft.level - 1]?.description}</p>
            <h3>Profundidade por domínio</h3>
            <div className="digital-fields">
              <label>Área para personalizar<select value={editScope} onChange={(event) => setEditScope(event.target.value)}>
                {scopeOptions(snapshot.scopes)}
              </select></label>
              <label>Profundidade da área<select value={draft.overrides[editScope] ?? ''} onChange={(event) => {
                const overrides = { ...draft.overrides }
                if (event.target.value === '') delete overrides[editScope]
                else overrides[editScope] = Number(event.target.value)
                const focus = draft.focus && disabledScope(draft.focus, scopeById, overrides) ? null : draft.focus
                update({ overrides, focus })
              }}>
                <option value="">Herdar profundidade</option><option value={0}>Desativar área</option>
                {snapshot.levels.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}
              </select></label>
            </div>
            <p>Ao desativar um domínio, seus subdomínios também ficam desativados.</p>
            <div className="actions">
              <button className="button" type="submit">Salvar configuração</button>
              <button className="button secondary" type="button" onClick={() => applyPreset(snapshot.levels[draft.level - 1])}>Usar configuração sugerida</button>
              {snapshot.levels[draft.level] && <button className="button secondary" type="button"
                onClick={() => update({ level: draft.level + 1 })}>Selecionar próximo nível</button>}
            </div>
          </fieldset>
        </form>
      </section>
      <section className="card panel" aria-labelledby="hmaa-plan">
        <h2 id="hmaa-plan" tabIndex={-1}>Plano de atividades</h2>
        <p>Saldo diário em {snapshot.settings.time_zone ?? utcLabel(snapshot.settings.utc_offset_minutes)} de {snapshot.budget.remaining_daily_minutes} min e {snapshot.budget.remaining_effort} unidades de esforço.
          {snapshot.budget.remaining_session_minutes !== null && ` Restam ${snapshot.budget.remaining_session_minutes} min na sessão.`}</p>
        {snapshot.budget.measured_activities > 0 && <p>{snapshot.budget.measured_activities} atividades com tempo declarado · {snapshot.budget.measured_estimate_minutes} min estimados · {snapshot.budget.measured_actual_minutes} min realizados.</p>}
        {snapshot.candidates.length > 0 && <p>Duração estimada do plano atual de {snapshot.estimated_minutes} min.</p>}
        {stopReasons[snapshot.stop_reason] && <p>{stopReasons[snapshot.stop_reason]}</p>}
        {prepare && protocolId && snapshot.status === 'ativo' && !snapshot.running &&
          !snapshot.candidates.some(({ activity }) => activity.id === protocolId) &&
          <p>A atividade da biblioteca ainda não cabe no plano atual. Confira foco, nível da área, método, temporalidade e orçamento.</p>}
        <div className="actions">
          {snapshot.budget.can_open_session && <button className="button secondary" disabled={busy}
            onClick={() => operate('nova_sessao')}>Abrir nova sessão</button>}
          {snapshot.status === 'ativo' && <button className="button secondary" disabled={busy} onClick={() => operate('pausar')}>Pausar investigação</button>}
          {['pausado', 'interrompido'].includes(snapshot.status) &&
            <button className="button secondary" disabled={busy} onClick={() => operate('retomar')}>Retomar investigação</button>}
          {['ativo', 'pausado'].includes(snapshot.status) && <button className="button secondary" disabled={busy}
            onClick={() => operate('interromper')}>Interromper investigação</button>}
        </div>
        {snapshot.running && <RunningActivity key={snapshot.running.start_id} running={snapshot.running} scopes={snapshot.scopes}
          context={snapshot.settings.context} saveGuide={(values) => operate('salvar_roteiro', values)}
          saveExperiment={(context, observation) => operate('salvar_experimento', { context, observation, accepted: true })}
          finishGuide={(minutes) => operate('concluir_roteiro', { actual_minutes: minutes, accepted: true })}
          active={snapshot.status === 'ativo'} busy={busy} evidence={evidence} selectEvidence={setEvidence}
          complete={(minutes) => operate('concluir', { evidence_id: evidence || undefined, actual_minutes: minutes })} />}
        {snapshot.candidates.length > 0 && <ul className="hmaa-activities">
          {snapshot.candidates.map(({ activity, scope, scope_label, reasons: explanation }) => (
            <li key={scope + activity.id}>
              <h3>{activity.title}</h3>
              <p>{scope_label} · {planningMethods[activity.method]} · {activity.minutes} min · Esforço {activity.effort}</p>
              <p>{planningReasons(explanation).join(' · ')}</p>
              <div className="actions">
                <button className="button" disabled={busy} aria-label={`Iniciar ${activity.title} em ${scope_label}`}
                  onClick={() => operate('iniciar', { scope, activity: activity.id })}>Iniciar</button>
                <button className="button secondary" disabled={busy} aria-label={`Recusar ${activity.title} em ${scope_label}`}
                  onClick={() => operate('recusar', { scope, activity: activity.id })}>Recusar</button>
              </div>
            </li>
          ))}
        </ul>}
        <p><a href={'#planejamento?' + new URLSearchParams({ relatorio: reportScope })}>Consultar planejamento e testagem adaptativa sintéticos no ASIE</a></p>
        <ProtocolLibrary protocolId={protocolId} activities={snapshot.protocols} levels={snapshot.levels} scopes={snapshot.scopes}
          chooseScope={(scope) => { update({ focus: scope }); setFocusSearch('') }}
          enabled={(scope) => !disabledScope(scope, scopeById, draft.overrides)} />
      </section>
      <section className="card panel" aria-labelledby="hmaa-report">
        <label className="hmaa-report-select">Área do relatório<select value={reportScope} disabled={busy}
          onChange={(event) => { const scope = event.target.value; void perform(() => reload(scope)) }}>
          {scopeOptions(snapshot.scopes)}
        </select></label>
        <AssessmentReport data={snapshot} />
        <CoverageByLevel levels={snapshot.levels} scopes={snapshot.scopes} />
      </section>
    </>}
  </>
}

const executionModeLabels: Record<string, string> = {
  orientado: 'Roteiro no laboratório',
  experimento: 'Experimento no laboratório',
  externo: 'Atividade externa',
}

// Lote Accelerated 19: filtros descritivos da biblioteca registrados no endereço
// (#biblioteca?nivel=…&metodo=…&modo=…&escopo=…&busca=…&constructo=…).
interface LibraryFilters {
  level: string
  method: string
  mode: string
  scope: string
  query: string
  construct: string
}

interface LibraryOptions {
  levels: ReadonlySet<string>
  scopes: ReadonlySet<string>
  constructs: ReadonlySet<string>
}

function isLibraryHash(hash: string): boolean {
  return hash.split('?')[0] === '#biblioteca'
}

function protocolDeclaresNode(task: Activity, node: string): boolean {
  return Boolean(node) && (task.scope === node || task.protocol?.atlas_node === node)
}

function readLibraryFilters(hash: string, options: LibraryOptions): LibraryFilters {
  const index = hash.indexOf('?')
  const params = new URLSearchParams(index >= 0 ? hash.slice(index + 1) : '')
  const pick = (key: string, allowed: ReadonlySet<string>, fallback: string) => {
    const value = params.get(key)
    return value !== null && allowed.has(value) ? value : fallback
  }
  return {
    level: pick('nivel', options.levels, '1'),
    method: pick('metodo', new Set(Object.keys(planningMethods)), 'todos'),
    mode: pick('modo', new Set(Object.keys(executionModeLabels)), 'todos'),
    scope: pick('escopo', options.scopes, 'todos'),
    query: params.get('busca') ?? '',
    construct: pick('constructo', options.constructs, ''),
  }
}

function libraryHref(filters: LibraryFilters): string {
  const params = new URLSearchParams()
  if (filters.level !== '1') params.set('nivel', filters.level)
  if (filters.method !== 'todos') params.set('metodo', filters.method)
  if (filters.mode !== 'todos') params.set('modo', filters.mode)
  if (filters.scope !== 'todos') params.set('escopo', filters.scope)
  if (filters.query.trim()) params.set('busca', filters.query.trim())
  if (filters.construct) params.set('constructo', filters.construct)
  const encoded = params.toString()
  return encoded ? '#biblioteca?' + encoded : '#biblioteca'
}

export function ProtocolLibrary({ protocolId = null, activities, levels, scopes, chooseScope, enabled, syncAddress = false }: {
  protocolId?: string | null; activities: Activity[]; levels: Level[]; scopes: { id: string; label: string }[]
  chooseScope?: (scope: string) => void; enabled?: (scope: string) => boolean
  syncAddress?: boolean
}) {
  const highlighted = activities.find((item) => item.id === protocolId)
  const scopeLabels = useMemo(() => new Map(scopes.map((s) => [s.id, s.label])), [scopes])

  const availableScopes = useMemo(() => {
    const used = new Set(activities.map((a) => a.scope).filter((s): s is string => Boolean(s)))
    return scopes
      .filter((s) => used.has(s.id))
      .slice()
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
  }, [activities, scopes])

  const addressOptions: LibraryOptions = useMemo(() => {
    const constructs = new Set<string>()
    for (const task of activities) {
      if (task.scope) constructs.add(task.scope)
      if (task.protocol?.atlas_node) constructs.add(task.protocol.atlas_node)
    }
    return {
      levels: new Set(['todos', ...levels.map((item) => String(item.id))]),
      scopes: new Set(availableScopes.map((scope) => scope.id)),
      constructs,
    }
  }, [activities, availableScopes, levels])
  const [initialAddress] = useState<LibraryFilters | null>(() =>
    syncAddress && typeof window !== 'undefined' && isLibraryHash(window.location.hash)
      ? readLibraryFilters(window.location.hash, addressOptions)
      : null)
  const [level, setLevel] = useState<string>(() => initialAddress?.level ?? String(highlighted?.level ?? 1))
  const [methodFilter, setMethodFilter] = useState<string>(initialAddress?.method ?? 'todos')
  const [modeFilter, setModeFilter] = useState<string>(initialAddress?.mode ?? 'todos')
  const [scopeFilter, setScopeFilter] = useState<string>(initialAddress?.scope ?? 'todos')
  const [query, setQuery] = useState<string>(initialAddress?.query ?? '')
  const [construct, setConstruct] = useState<string>(initialAddress?.construct ?? '')
  const [exportStatus, setExportStatus] = useState<string>('')
  const address = libraryHref({ level, method: methodFilter, mode: modeFilter, scope: scopeFilter, query, construct })

  // Registra os filtros no endereço sem criar entradas no histórico e sem disparar hashchange.
  useEffect(() => {
    if (!syncAddress || !isLibraryHash(window.location.hash)) return
    if (window.location.hash !== address) window.history.replaceState(null, '', address)
  }, [syncAddress, address])

  // Aplica filtros vindos de uma navegação pelo endereço (voltar/avançar ou um link com parâmetros).
  useEffect(() => {
    if (!syncAddress) return
    function applyFromHash() {
      if (!isLibraryHash(window.location.hash)) return
      const next = readLibraryFilters(window.location.hash, addressOptions)
      setLevel(next.level)
      setMethodFilter(next.method)
      setModeFilter(next.mode)
      setScopeFilter(next.scope)
      setQuery(next.query)
      setConstruct(next.construct)
      setExportStatus('')
      const canonical = libraryHref(next)
      if (window.location.hash !== canonical) window.history.replaceState(null, '', canonical)
    }
    window.addEventListener('hashchange', applyFromHash)
    return () => window.removeEventListener('hashchange', applyFromHash)
  }, [syncAddress, addressOptions])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return activities.filter((task) => {
      if (level !== 'todos' && String(task.level) !== level) return false
      if (methodFilter !== 'todos' && task.method !== methodFilter) return false
      const mode = task.protocol?.execution.mode ?? 'desconhecido'
      if (modeFilter !== 'todos' && mode !== modeFilter) return false
      if (scopeFilter !== 'todos' && task.scope !== scopeFilter) return false
      if (construct && !protocolDeclaresNode(task, construct)) return false
      if (needle) {
        const scopeLabel = task.scope ? (scopeLabels.get(task.scope) ?? '') : ''
        const haystack = [
          task.id,
          task.title,
          task.instruction,
          task.scope ?? '',
          scopeLabel,
          task.protocol?.atlas_node ?? '',
        ].join(' ').toLowerCase()
        if (!haystack.includes(needle)) return false
      }
      return true
    })
  }, [activities, level, methodFilter, modeFilter, scopeFilter, query, construct, scopeLabels])

  const modeCounts = useMemo(() => {
    const counts = { orientado: 0, experimento: 0, externo: 0 }
    for (const task of filtered) {
      const mode = task.protocol?.execution.mode
      if (mode === 'orientado' || mode === 'experimento' || mode === 'externo') counts[mode] += 1
    }
    return counts
  }, [filtered])

  const maxModeCount = Math.max(modeCounts.orientado, modeCounts.experimento, modeCounts.externo, 1)
  const hasActiveFilter = level !== String(highlighted?.level ?? 1) || methodFilter !== 'todos' || modeFilter !== 'todos' || scopeFilter !== 'todos' || query.trim() !== '' || construct !== ''

  function clearFilters() {
    setLevel(String(highlighted?.level ?? 1))
    setMethodFilter('todos')
    setModeFilter('todos')
    setScopeFilter('todos')
    setQuery('')
    setConstruct('')
    setExportStatus('')
  }

  async function handleExport(format: 'json' | 'csv' | 'html') {
    const filters: ProtocolSliceFilters = {
      level, method: methodFilter, mode: modeFilter, scope: scopeFilter, query: query.trim(),
      ...(construct ? { construct } : {}),
    }
    if (format === 'csv') {
      const csv = buildProtocolSliceCsv(filtered, scopeLabels)
      downloadTextFile('hirs-protocolos-hmaa.csv', csv, 'text/csv;charset=utf-8')
      setExportStatus(`Fatia CSV gerada com ${filtered.length} protocolos (sem alias nem narrativa).`)
      return
    }
    const payload = await buildProtocolSlicePayload(filtered, activities.length, filters, scopeLabels)
    if (format === 'json') {
      downloadTextFile('hirs-protocolos-hmaa.json', JSON.stringify(payload, null, 2) + '\n', 'application/json;charset=utf-8')
      setExportStatus(`Fatia JSON gerada (${payload.summary.filtered_protocols} protocolos · SHA-256 ${payload.slice_sha256.slice(0, 16)}).`)
      return
    }
    const htmlDoc = buildProtocolSliceHtml(payload)
    downloadTextFile('hirs-protocolos-hmaa.html', htmlDoc, 'text/html;charset=utf-8')
    setExportStatus(`Relatório HTML imprimível gerado (${payload.summary.filtered_protocols} protocolos · SHA-256 ${payload.slice_sha256.slice(0, 16)}).`)
  }

  const contents = <>
    <div className="protocol-explorer-filters" role="search" aria-label="Filtros parametrizados da biblioteca de protocolos">
      <label>Nível mínimo do protocolo<select value={level} onChange={(event) => setLevel(event.target.value)}>
        <option value="todos">Todos os níveis</option>
        {levels.map((item) => <option key={item.id} value={String(item.id)}>{item.name}</option>)}
      </select></label>
      <label>Método do protocolo<select value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)}>
        <option value="todos">Todos os métodos</option>
        {Object.entries(planningMethods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Modo de execução<select value={modeFilter} onChange={(event) => setModeFilter(event.target.value)}>
        <option value="todos">Todos os modos</option>
        {Object.entries(executionModeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Escopo<select value={scopeFilter} onChange={(event) => setScopeFilter(event.target.value)}>
        <option value="todos">Todos os escopos</option>
        {availableScopes.map((scope) => <option key={scope.id} value={scope.id}>{scope.label}</option>)}
      </select></label>
      <label>Buscar protocolo, escopo ou característica<input type="search" value={query}
        placeholder="Ex.: leitura, rotina, chc21..." onChange={(event) => setQuery(event.target.value)} /></label>
      {hasActiveFilter && <button type="button" className="button secondary" onClick={clearFilters}>Limpar filtros</button>}
    </div>

    {syncAddress && construct && <div className="protocol-library-node" role="note" data-testid="protocol-library-construct-filter">
      <p>
        Recorte por nó do Atlas: <strong>{scopeLabels.get(construct) ?? construct}</strong> (<code>{construct}</code>).{' '}
        Mostra os protocolos que declaram exatamente este nó como escopo ou como característica do Atlas, o mesmo critério
        do cruzamento da matriz unificada.{' '}
        Protocolos deste recorte: <strong data-testid="protocol-library-construct-count">{filtered.length}</strong> de{' '}
        {activities.filter((task) => protocolDeclaresNode(task, construct)).length} que declaram o nó.
      </p>
      <p className="muted small">
        Recorte estritamente descritivo do catálogo. Não é escore, índice, ranking, recomendação nem inferência conjunta ou clínica.
      </p>
      <div className="protocol-library-node-actions">
        <button type="button" className="button secondary" data-testid="protocol-library-construct-clear"
          onClick={() => { setConstruct(''); setExportStatus('') }}>Remover recorte por nó</button>
        <a className="text-link" href={'#matriz-unificada?' + new URLSearchParams({ busca: construct }).toString()}>
          Voltar ao cruzamento da matriz unificada
        </a>
        <a className="text-link" href={atlasHref(construct, 'estrutural')}>Abrir nó no Atlas</a>
        <a
          className="text-link"
          data-testid="protocol-library-construct-skae-link"
          href={'#catalogo?constructo=' + encodeURIComponent(construct)}
        >
          Fichas SKAE que declaram este nó
        </a>
      </div>
    </div>}

    {syncAddress && <p className="muted small protocol-library-address" data-testid="protocol-library-filter-address">
      Filtros descritivos registrados no endereço desta página:{' '}
      <code data-testid="protocol-library-filter-address-value">{address}</code>.
      O endereço pode ser copiado ou recarregado para reabrir o mesmo recorte.
    </p>}

    <figure className="chart-card protocol-dist-card" aria-labelledby="protocol-dist-title" aria-describedby="protocol-dist-note">
      <figcaption><h3 id="protocol-dist-title">Distribuição descritiva da fatia ({filtered.length} de {activities.length} protocolos)</h3></figcaption>
      <ul className="chart-bars">
        {(['orientado', 'experimento', 'externo'] as const).map((mode) => (
          <li key={mode}>
            <span>{executionModeLabels[mode]}</span>
            <svg className="coverage-chart protocol-dist-svg" viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label={`${executionModeLabels[mode]}: ${modeCounts[mode]} protocolos`}>
              <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
              <rect x="0" y="0" width={(modeCounts[mode] / maxModeCount) * 100} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
            </svg>
            <span className="chart-count">{modeCounts[mode]}</span>
          </li>
        ))}
      </ul>
      <p id="protocol-dist-note" className="muted small">Contagens inteiras dos protocolos originais existentes no catálogo. Não representam escore, nível psicométrico ou recomendação clínica.</p>
    </figure>

    <div className="protocol-export-actions">
      <button type="button" className="button secondary" onClick={() => void handleExport('json')}>Exportar fatia JSON</button>
      <button type="button" className="button secondary" onClick={() => void handleExport('csv')}>Exportar fatia CSV</button>
      <button type="button" className="button secondary" onClick={() => void handleExport('html')}>Relatório HTML imprimível</button>
    </div>
    {exportStatus && <p className="muted small" role="status">{exportStatus}</p>}

    {filtered.length === 0 && <p className="muted">Nenhum protocolo corresponde aos filtros selecionados.</p>}
    {filtered.map((task) => <details className="panel" key={task.id} open={highlighted?.id === task.id ? true : undefined}>
      <summary>{task.title}</summary>
      <p>{scopeLabels.get(task.scope ?? '') ?? ''} · {planningMethods[task.method]} · {task.minutes} min ·
        {task.eligibility === 'experimento_original_descritivo' ? ' Experimento descritivo' : ' Investigação descritiva'}</p>
      <p>{task.instruction}</p>
      {task.protocol && <ProtocolDetails protocol={task.protocol} />}
      {task.scope && (chooseScope ? <button type="button" className="button secondary" disabled={!enabled?.(task.scope)}
        onClick={() => chooseScope(task.scope!)}>Usar este foco na configuração</button> :
        <a className="button secondary" href={assessmentProtocolHref(task.scope, task.id)}>Preparar atividade</a>)}
    </details>)}
  </>
  return chooseScope ? <details className="history" open={highlighted ? true : undefined}>
    <summary>Biblioteca de protocolos originais</summary>{contents}
  </details> : <section className="card panel" aria-label="Protocolos originais">{contents}</section>
}

function ProtocolDetails({ protocol }: { protocol: NonNullable<Activity['protocol']> }) {
  return <>
    <dl>
      <dt>Finalidade</dt><dd>{protocol.purpose}</dd>
      <dt>Critério de conclusão</dt><dd>{protocol.completion}</dd>
      <dt>Limitação</dt><dd>{protocol.limitation}</dd>
      <dt>Consentimento</dt><dd>{protocol.consent}</dd>
      <dt>Execução</dt><dd>{protocol.execution.mode === 'orientado' ? 'Roteiro no laboratório. ' : protocol.execution.mode === 'experimento' ? 'Experimento no laboratório. ' : 'Registro de atividade externa. '}{protocol.execution.reason}</dd>
    </dl>
    <p>
      <a href={atlasLink(protocol.atlas_node)}>Abrir característica no Atlas</a>
      {' · '}
      <a href={analysisHref({ busca: protocol.atlas_node })}>Analisar no HIAV</a>
    </p>
  </>
}

function RunningActivity({ running, scopes, active, busy, evidence, selectEvidence, complete, context, saveGuide, finishGuide, saveExperiment }: {
  running: Running; scopes: Scope[]; active: boolean; busy: boolean
  evidence: string; selectEvidence: (id: string) => void; complete: (minutes?: number) => void
  context: ObservationContext | null; saveGuide: (values: GuideInput) => void; finishGuide: (minutes?: number) => void
  saveExperiment: (context: ObservationContext, observation: Observation) => void
}) {
  const [duration, setDuration] = useState('')
  const experiment = running.activity.protocol?.execution.experiment
  const minutes = duration === '' ? undefined : Number(duration)
  const validDuration = minutes === undefined || (Number.isInteger(minutes) && minutes >= 0 && minutes <= 1440)
  return <div className="hmaa-running">
    <h3>Em andamento · {running.activity.title}</h3>
    <p>{scopes.find((scope) => scope.id === running.scope)?.label}</p>
    <p>{running.activity.instruction}</p>
    <p><a href={running.activity.route}>Abrir ambiente da atividade</a></p>
    {running.activity.protocol && <ProtocolDetails protocol={running.activity.protocol} />}
    {running.activity.protocol?.execution.mode === 'orientado' && <GuidedActivity
      execution={running.activity.protocol.execution} consent={running.activity.protocol.consent}
      draft={running.draft} fixedContext={context} disabled={busy || !active}
      validDuration={validDuration} save={saveGuide} finish={() => finishGuide(minutes)} />}
    {experiment && running.activity.protocol && <DeferredView key={running.activity.id}
      pending="Carregando o experimento…" failure="Não foi possível carregar o experimento.">
      <CognitiveActivity kind={experiment}
        saved={running.draft?.answers.observacao_experimental} savedContext={running.draft?.context}
        fixedContext={context} consent={running.activity.protocol.consent} disabled={busy || !active}
        save={saveExperiment} validDuration={validDuration} finish={() => finishGuide(minutes)} />
    </DeferredView>}
    {!experiment && running.activity.needs_observation && <label>Observação para vincular<select value={evidence} disabled={busy || !active}
      onChange={(event) => selectEvidence(event.target.value)}>
      <option value="">Selecionar observação</option>
      {running.evidence_options.map((item) => <option key={item.id} value={item.id}>
        {methods[item.method] ?? item.method} · {observationContext(item.context)}
        {' · '}{observationDateOrigin(item.method)} {dateLabel(item.observed_at)}
      </option>)}
    </select></label>}
    <label>Tempo utilizado em minutos<input type="number" min={0} max={1440} value={duration}
      disabled={busy || !active} onChange={(event) => setDuration(event.target.value)} />
      <small>Opcional. Estimativa do protocolo de {running.activity.minutes} min.</small></label>
    {!experiment && <button className="button" disabled={busy || !active || !validDuration || (running.activity.needs_observation && !evidence)}
      onClick={() => complete(minutes)}>Concluir atividade</button>}
  </div>
}

const contextNames: Record<ObservationContext, string> = { estudo: 'Estudo', trabalho: 'Trabalho', cotidiano: 'Cotidiano' }

function GuidedActivity({ execution, consent, draft, fixedContext, disabled, validDuration, save, finish }: {
  execution: Execution; consent: string; draft: Running['draft']; fixedContext: ObservationContext | null
  disabled: boolean; validDuration: boolean; save: (input: GuideInput) => void; finish: () => void
}) {
  const [context, setContext] = useState<ObservationContext | ''>(draft?.context ?? fixedContext ?? '')
  const [answers, setAnswers] = useState(draft?.answers ?? {})
  const [accepted, setAccepted] = useState(false)
  const bounded = Object.values(answers).every((answer) => new TextEncoder().encode(answer).length <= 640)
  const complete = execution.steps.every((step) => answers[step.id]?.trim())
  const saved = draft?.context === context && execution.steps.every(
    (step) => (draft?.answers[step.id] ?? '') === (answers[step.id]?.trim() ? answers[step.id] : ''),
  )
  return <fieldset disabled={disabled}>
    <legend>Roteiro guiado</legend>
    <p>Para concluir sem compartilhar uma resposta, escreva «prefiro não responder» nessa etapa. Você pode salvar um rascunho com campos em branco.</p>
    <label>Contexto do roteiro<select value={context} disabled={fixedContext !== null}
      onChange={(event) => setContext(event.target.value as ObservationContext | '')}>
      <option value="">Selecione o contexto</option>
      {Object.entries(contextNames).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></label>
    {execution.steps.map((step) => <label key={step.id}>{step.prompt}
      <textarea rows={3} maxLength={640} value={answers[step.id] ?? ''}
        onChange={(event) => setAnswers({ ...answers, [step.id]: event.target.value })} />
      <small>Registro esperado · {step.observable}</small>
    </label>)}
    {!bounded && <p role="alert">Reduza o texto. Cada resposta pode ocupar até 640 bytes.</p>}
    <label className="checkbox"><input type="checkbox" checked={accepted}
      onChange={(event) => setAccepted(event.target.checked)} />{consent}</label>
    <p>Ao concluir, o laboratório salva um registro no diário e o vincula ao indicador do protocolo no Atlas.</p>
    <div className="actions">
      <button className="button secondary" disabled={!context || !bounded || !accepted}
        onClick={() => { if (context) save({ context, answers, accepted }) }}>Salvar rascunho</button>
      <button className="button" disabled={!accepted || !complete || !bounded || !saved || !validDuration}
        onClick={finish}>Concluir roteiro salvo</button>
    </div>
  </fieldset>
}

function CoverageByLevel({ levels, scopes }: { levels: Level[]; scopes: Scope[] }) {
  const macros = scopes.filter((scope) => scope.kind === 'macrodominio')
  const [filter, setFilter] = useState('all')
  const rows = macros.filter((scope) => filter === 'all' || scope.level === Number(filter))
  return <details className="hmaa-coverage">
    <summary>Cobertura por nível e macrodomínio</summary>
    <label>Nível da cobertura<select value={filter} onChange={(event) => setFilter(event.target.value)}>
      <option value="all">Todos os níveis</option><option value={0}>Áreas desativadas</option>
      {levels.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}
    </select></label>
    <p>{rows.length} macrodomínios. Áreas sobrepostas podem compartilhar características.</p>
    <ul>{rows.map((scope) => <li key={scope.id}><strong>{scope.label}</strong> · {levels[scope.level - 1]?.name ?? 'Desativado'} · {scope.covered} de {scope.candidate_nodes} características com vínculos · {scope.links} vínculos</li>)}</ul>
  </details>
}

function ReportProvenance({ report }: { report: Snapshot['report'] }) {
  const [kind, setKind] = useState('')
  const kinds = new Set(report.provenance.map((source) => source.result_kind).filter(Boolean))
  const selection = kinds.has(kind) ? kind : ''
  const displayed = report.provenance.filter((source) => !selection || source.result_kind === selection)
  const labels = new Map(report.characteristics.map((characteristic) => [characteristic.id, characteristic.label]))
  if (!displayed.length) return <p>Sem vínculos ativos nesta área.</p>
  return <section aria-label="Proveniência dos registros">
    {kinds.size > 1 && <>
      <label>Filtrar tipo de resultado<select value={selection} onChange={(event) => setKind(event.target.value)}>
        <option value="">Todos os tipos</option>
        {Object.entries(resultKinds).filter(([id]) => kinds.has(id)).map(([id, label]) =>
          <option key={id} value={id}>{label}</option>)}
      </select></label>
      <p role="status">{displayed.length} de {report.provenance.length} vínculos no escopo.</p>
    </>}
    <ul>{displayed.map((source) => <li key={source.link_id}>
      <a href={atlasHref(source.node, 'integrativa', report.scope)}>
        Evidência sobre {labels.get(source.node) ?? source.node}
      </a>
      {' · '}Revisão {source.node_version} · {methods[source.method] ?? source.method}
      {source.result_kind && resultKinds[source.result_kind] && <> · <span>{resultKinds[source.result_kind]}</span></>}
      {' · '}{observationDateOrigin(source.method)} {dateLabel(source.observed_at)}
      {' · '}{reportDirections[source.direction] ?? source.direction}
      {report.level >= 4 && <div>{observationContext(source.context)} · {observationVersions(source)}</div>}
    </li>)}</ul>
  </section>
}

function contextualFollowUpText(followUp: ContextualFollowUp, mode: Temporality['mode']) {
  switch (followUp.state) {
    case 'sem_referencia':
      return 'Vincule no Atlas uma observação autorizada com contexto e conclua a primeira revisão para registrar a referência.'
    case 'aguardando_intervalo':
      return `${followUp.days === 1 ? 'Falta 1 dia' : `Faltam ${followUp.days} dias`} para o intervalo mínimo. O retorno também exige uma nova observação compatível.`
    case 'sem_contraparte':
      return mode === 'longitudinal'
        ? 'O intervalo foi cumprido. Para comparar, vincule uma observação de data posterior pelo mesmo método, para o mesmo alvo e contexto.'
        : 'A referência está registrada. Para comparar, vincule uma observação de outro método para o mesmo alvo e contexto.'
    case 'contraparte_disponivel':
      return 'Há um vínculo elegível para comparação descritiva. A possibilidade de iniciar a revisão depende do estado e do orçamento do plano.'
  }
}

function AssessmentReport({ data }: { data: Snapshot }) {
  const { report, eligibility, levels } = data
  const [reportExportStatus, setReportExportStatus] = useState('')
  const scope = data.scopes.find((entry) => entry.id === report.scope)
  const level = levels.find((entry) => entry.id === report.level)

  async function exportStructuredReport(format: 'json' | 'csv' | 'html') {
    if (format === 'csv') {
      const csv = buildHmaaScopesCsv(data)
      downloadTextFile('hirs-relatorio-hmaa-escopos.csv', csv, 'text/csv;charset=utf-8')
      setReportExportStatus('CSV de cobertura por escopo HMAA gerado (sem alias nem narrativa).')
      return
    }
    const payload = await buildHmaaReportPayload(data, level)
    if (format === 'json') {
      downloadTextFile('hirs-relatorio-hmaa.json', JSON.stringify(payload, null, 2) + '\n', 'application/json;charset=utf-8')
      setReportExportStatus(`Relatório JSON estruturado gerado (${payload.schema} · SHA-256 ${payload.report_sha256.slice(0, 16)}).`)
      return
    }
    const htmlDoc = buildHmaaReportHtml(payload)
    downloadTextFile('hirs-relatorio-hmaa.html', htmlDoc, 'text/html;charset=utf-8')
    setReportExportStatus(`Relatório HTML imprimível gerado (${payload.schema} · SHA-256 ${payload.report_sha256.slice(0, 16)}).`)
  }

  return <>
    <h2 id="hmaa-report" tabIndex={-1}>{level ? 'Relatório ' + level.name : 'Relatório de área desativada'}</h2>
    {level && scope ? <>
      <h3>Objetivo e progresso</h3>
      <p><a href={atlasHref(scope.id, 'estrutural', scope.id)}>Abrir este escopo no Atlas</a>
        {' · '}<a href={atlasHref(scope.id, 'temporal', scope.id)}>Consultar a perspectiva temporal</a>
        {' · '}<a href={scope.kind === 'macrodominio' ? analysisHref({ macro: scope.id }) : analysisHref()}>Abrir análise descritiva (HIAV)</a>
        {' · '}<a href={'#historico?' + new URLSearchParams({ voltar: assessmentReportHref(scope.id) })}>Abrir histórico pessoal</a></p>
      {data.settings.objective && <p>{data.settings.objective}</p>}
      <p>{scope.label} · {scope.reused} de {scope.protocol_count} protocolos com conclusão reaproveitável · {scope.refused} recusas.</p>
      <p>{scope.observed_indicators} de {scope.candidate_indicators} indicadores candidatos com vínculo no escopo.</p>
      <p>O progresso registra atividades concluídas. Os vínculos indicam registros disponíveis. Hipóteses exigem investigação e a precisão psicométrica permanece indeterminada.</p>
      {report.level >= 2 && <>
        <h3>Cobertura descritiva</h3>
        <p>{report.observed_nodes} de {scope.candidate_nodes} características candidatas com vínculos · {scope.links} vínculos de evidência no escopo.</p>
        {report.characteristics.length > 0 && <ul>{report.characteristics.map((node) => (
          <li key={node.id}><a href={atlasHref(node.id, 'integrativa', scope.id)}>{node.label}</a></li>
        ))}</ul>}
        {report.contextual_follow_up && <section aria-labelledby="hmaa-contextual-follow-up">
          <h4 id="hmaa-contextual-follow-up">Próxima observação contextual</h4>
          <p>{contextualFollowUpText(report.contextual_follow_up, data.settings.temporality.mode)}</p>
        </section>}
      </>}
      {report.level >= 3 && <>
        <h3>Proveniência e reutilização</h3>
        <ReportProvenance key={scope.id} report={report} />
        {report.reused.length > 0 && <ul>{report.reused.map((record) => (
          <li key={record.activity.id}>{record.activity.title} · edição {record.activity.edition} · {dateLabel(record.happened_at)} · janela operacional de {record.activity.reuse_days} dias{record.evidence_id ? ' · observação vinculada' : ''}</li>
        ))}</ul>}
      </>}
      {report.timing && <>
        <h3>Temporalidade e discordâncias</h3>
        <p>{report.timing.first && report.timing.last
          ? `Datas disponíveis nas fontes de ${dateLabel(report.timing.first)} a ${dateLabel(report.timing.last)}.`
          : 'As fontes ainda não fornecem datas.'}</p>
        <p>{report.timing.contrary} vínculos contrários declarados · {report.timing.inconclusive} inconclusivos.</p>
        <p>Métodos {report.timing.methods.map((method) => methods[method] ?? method).join(', ') || 'indisponíveis'}. Contextos {report.timing.contexts.join(', ') || 'indisponíveis'}.</p>
        {report.characteristics.length > 0 && <>
          <h4>Cronologia por característica</h4>
          <ul>{report.characteristics.map((node) => <li key={node.id}>
            <a href={atlasHref(node.id, 'temporal', scope.id)}>Cronologia de {node.label}</a>
          </li>)}</ul>
        </>}
      </>}
      {report.level === 5 && <>
        <h3>Elegibilidade e lacunas</h3>
        <p>{eligibility.instruments_allowed} instrumentos liberados pelo plano de {eligibility.registered_instruments} entradas do registro SIRE.</p>
        <p>{Math.max(0, scope.candidate_nodes - report.observed_nodes)} características candidatas sem vínculos ativos. {eligibility.criterion}</p>
        <details>
          <summary>Classificação de instrumentos candidatos</summary>
          <ul>{eligibility.instrument_reviews.map((instrument) => <li key={instrument.id}>
            {instrument.name} · {instrument.decision === 'bloqueado' ? 'Aplicação bloqueada' : 'Revisão humana pendente'} ·{' '}
            {instrument.classification.replaceAll('_', ' ')} · {instrument.findings.length} apontamentos de curadoria
          </li>)}</ul>
        </details>
        <a href="#catalogo">Consultar o registro de instrumentos</a>
      </>}
      <section className="hmaa-report-export" aria-labelledby="hmaa-structured-export-title">
        <h3 id="hmaa-structured-export-title">Exportar relatório descritivo estruturado</h3>
        <p className="muted small">Gera saída determinística com contagens inteiras, proveniência e SHA-256 canônico (WebCrypto), sem narrativa pessoal, alias ou inferência clínica.</p>
        <div className="protocol-export-actions">
          <button type="button" className="button secondary" onClick={() => void exportStructuredReport('json')}>Baixar JSON estruturado</button>
          <button type="button" className="button secondary" onClick={() => void exportStructuredReport('csv')}>Baixar CSV de escopos</button>
          <button type="button" className="button secondary" onClick={() => void exportStructuredReport('html')}>Baixar relatório HTML imprimível</button>
        </div>
        {reportExportStatus && <p className="muted small" role="status">{reportExportStatus}</p>}
      </section>
    </> : <p>Reative a área na configuração para incluí-la na investigação.</p>}
  </>
}
