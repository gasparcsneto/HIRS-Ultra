import { useEffect, useState } from 'react'
import { api, ApiError, type Foundation } from './api'
import { planningReasons, readDashboardPlan, stopReasons, type Snapshot } from './assessment'
import { atlasHref, observationDateOrigin, perspectives, type Coverage, type Perspective } from './evidence-integration'

function CoverageChart({ macros }: { macros: { id: string; label: string; links: number; candidate_indicators: number }[] }) {
  const top = macros.slice(0, 8).filter(m => m.candidate_indicators > 0)
  if (top.length === 0) return null
  const max = Math.max(...top.map(m => m.candidate_indicators), 1)
  return (
    <div className="chart-card">
      <h3>Cobertura por macrodomínio</h3>
      <svg className="coverage-chart" viewBox="0 0 400 180" role="img" aria-label="Gráfico de cobertura">
        {top.map((m, i) => {
          const y = 20 + i * 20
          const w = (m.links / max) * 280
          return (
            <g key={m.id}>
              <text x="0" y={y + 4} fontSize="11" fill="currentColor">{m.label.slice(0, 22)}</text>
              <rect x="110" y={y - 6} width={w} height="12" fill="var(--accent)" rx="2" opacity="0.85" />
              <text x={115 + w} y={y + 4} fontSize="10" fill="var(--muted)">{m.links}/{m.candidate_indicators}</text>
            </g>
          )
        })}
      </svg>
      <p className="muted small">Barras mostram indicadores observados vs candidatos. Dados descritivos.</p>
    </div>
  )
}

function ProgressChart({ snapshot }: { snapshot: Snapshot }) {
  const completed = snapshot.completed_activities || 0
  const measured = snapshot.budget.measured_activities || 0
  const total = Math.max(completed + measured, 1)
  const pct = Math.round((completed / total) * 100)
  return (
    <div className="chart-card">
      <h3>Progresso de atividades</h3>
      <svg className="progress-ring" viewBox="0 0 120 120" role="img" aria-label={`Progresso ${pct}%`}>
        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--line)" strokeWidth="10" />
        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--accent)" strokeWidth="10"
          strokeDasharray={`${(pct / 100) * 314} 314`} strokeLinecap="round" transform="rotate(-90 60 60)" />
        <text x="60" y="66" textAnchor="middle" fontSize="22" fontWeight="600" fill="currentColor">{pct}%</text>
      </svg>
      <p className="muted small">{completed} concluídas · {measured} com tempo hoje</p>
    </div>
  )
}

export function ParticipantDashboard({ foundation }: { foundation: Foundation }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>()
  const [evidence, setEvidence] = useState<Coverage[]>()
  const [error, setError] = useState('')
  const [evidenceError, setEvidenceError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    void readDashboardPlan(options).then((plan) => {
      if (controller.signal.aborted) return
      setSnapshot(plan)
      void api<Coverage[]>('/personal/evidence/coverage', options).then(setEvidence, () => {
        if (!controller.signal.aborted) setEvidenceError(true)
      })
    }, (failure: unknown) => {
      if (controller.signal.aborted) return
      if (failure instanceof ApiError && failure.status === 403) setSnapshot(null)
      else setError('Falha ao consultar a investigação. Recarregue a página para tentar novamente.')
    })
    return () => controller.abort()
  }, [])

  const configured = snapshot && snapshot.revision > 0
  const level = configured ? snapshot.levels.find((entry) => entry.id === snapshot.settings.level) : undefined
  const focus = snapshot?.scopes.find((scope) => scope.id === snapshot.settings.focus)
  const macros = snapshot?.scopes.filter((scope) => scope.kind === 'macrodominio' && scope.level > 0) ?? []
  const investigated = macros.filter((scope) => scope.links > 0)
  const gaps = configured && snapshot.status === 'ativo' ? macros.filter((scope) => scope.candidate_indicators > 0 && scope.observed_indicators === 0) : []
  const currentEvidence = evidence?.filter((entry) => entry.active_revision) ?? []
  const atlasRoot = focus?.id ?? ''
  const suggestion = snapshot?.candidates[0]
  const next = snapshot?.running ?? suggestion

  return <>
    <div className="heading">
      <h1>Minha investigação</h1>
      <p>Acompanhe o progresso e as evidências do seu laboratório individual.</p>
    </div>
    {error && <p className="alert" role="alert">{error}</p>}
    {snapshot === undefined && !error && <p role="status">Carregando a investigação…</p>}
    {snapshot === null && <section className="card panel">
      <h2>Começar pelo cadastro local</h2>
      <p>Use um apelido e revise o consentimento antes de registrar uma atividade.</p>
      <a className="button secondary" href="#pesquisa-pessoal">Abrir cadastro</a>
    </section>}
    {configured && next && <section className="card panel next-activity" aria-labelledby="next-activity-title">
      <h2 id="next-activity-title">{snapshot.running ? 'Continue sua atividade' : 'Próxima atividade sugerida'}</h2>
      <p><strong>{next.activity.title}</strong> · {next.activity.minutes} min · esforço {next.activity.effort}</p>
      {!snapshot.running && suggestion && <details>
        <summary>Por que esta sugestão</summary>
        <ul>{planningReasons(suggestion.reasons).map((reason) => <li key={reason}>{reason}</li>)}</ul>
        <p className="muted">Sugestão baseada em cobertura. Ganho informacional individual indeterminado.</p>
      </details>}
      <a className="button" href="#avaliacoes-modulares?ir=atividade">{snapshot.running ? 'Continuar' : 'Ver no plano'}</a>
    </section>}
    {configured && snapshot && (
      <div className="charts-row">
        <CoverageChart macros={macros} />
        <ProgressChart snapshot={snapshot} />
      </div>
    )}
    {snapshot && <div className="participant-grid">
      <section className="card panel">
        <h2>{level?.name ?? 'Profundidade'}</h2>
        {configured && <>
          <p>Foco · {focus?.label ?? 'Todos os escopos'}</p>
          <p>{macros.length} macrodomínios · {investigated.length} com evidência.</p>
          <p>Saldo hoje · {snapshot.budget.remaining_daily_minutes} min.</p>
        </>}
        <a className="text-link" href="#avaliacoes-modulares">{configured ? 'Abrir plano →' : 'Configurar →'}</a>
      </section>
      {configured && <>
        <section className="card panel">
          <h2>Próximas</h2>
          {snapshot.candidates.length > 0 ? (
            <ol>{snapshot.candidates.slice(0, 3).map(({ activity, scope_label }) =>
              <li key={activity.id}>{activity.title} · {scope_label}</li>)}</ol>
          ) : <p>{stopReasons[snapshot.stop_reason]}</p>}
          <a className="text-link" href="#biblioteca">Biblioteca →</a>
        </section>
        <section className="card panel">
          <h2>Execução</h2>
          <p>{snapshot.completed_activities} conclusões · {snapshot.budget.measured_activities} hoje</p>
          <p className="muted small">Contagens descritivas. Precisão psicométrica indeterminada.</p>
          <a className="text-link" href="#historico">Histórico →</a>
        </section>
      </>}
      <section className="card panel">
        <h2>Evidências recentes</h2>
        {evidenceError && <p role="status">Indisponível.</p>}
        {!evidenceError && !evidence && <p role="status">Consultando…</p>}
        {evidence && currentEvidence.length === 0 && <p>Nenhum vínculo recente.</p>}
        {currentEvidence.length > 0 && <ul className="compact-list">{currentEvidence.slice(0, 4).map((row) => <li key={row.node_id}>
            <a href={atlasHref(row.node_id)}>{foundation.ontology.nodes.find((node) => node.id === row.node_id && node.version === row.revision)?.label ?? row.node_id}</a>
            {' · '}<time dateTime={row.last_observed}>{row.last_observed.slice(0, 10).split('-').reverse().join('/')}</time>
          </li>)}</ul>}
      </section>
      {gaps.length > 0 && <section className="card panel">
        <h2>Lacunas</h2>
        <p>{gaps.length} macrodomínios com indicadores sem observação.</p>
        <ul className="compact-list">{gaps.slice(0, 3).map((scope) => <li key={scope.id}><a href={atlasHref(scope.id, 'processual')}>{scope.label}</a></li>)}</ul>
      </section>}
    </div>}
    <section className="history card panel">
      <h2>Perspectivas do Atlas</h2>
      <ul className="perspective-links">{(Object.keys(perspectives) as Perspective[]).map((key) =>
        <li key={key}><a href={atlasHref(atlasRoot, key)}>{perspectives[key]}</a></li>)}</ul>
    </section>
  </>
}
