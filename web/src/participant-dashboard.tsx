import { useEffect, useState } from 'react'
import { api, ApiError, isAbortError, type Foundation } from './api'
import { planningReasons, readDashboardPlan, stopReasons, type Snapshot } from './assessment'
import { analysisHref, atlasHref, observationDateOrigin, perspectives, type Coverage, type Perspective } from './atlas-links'

type MacroScope = { id: string; label: string; links: number; covered: number; candidate_nodes: number }

// Barras descritivas: características com vínculos de evidência entre as características candidatas do macrodomínio.
function CoverageChart({ macros }: { macros: MacroScope[] }) {
  const rows = macros
    .filter((scope) => scope.candidate_nodes > 0)
    .sort((a, b) => b.covered - a.covered || b.links - a.links || a.label.localeCompare(b.label, 'pt-BR'))
  if (rows.length === 0) return null
  return (
    <figure className="chart-card" aria-labelledby="dashboard-coverage-chart-title" aria-describedby="dashboard-coverage-chart-note">
      <figcaption><h3 id="dashboard-coverage-chart-title">Cobertura por macrodomínio</h3></figcaption>
      <ul className="chart-bars">
        {rows.map((scope) => {
          const width = Math.min(scope.covered / scope.candidate_nodes, 1) * 100
          return <li key={scope.id}>
            <div className="dashboard-macro-links">
              <a href={atlasHref(scope.id)}>{scope.label}</a>
              <a className="chart-bar-atlas-link" href={analysisHref({ macro: scope.id })}>Analisar macrodomínio</a>
            </div>
            <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
              <rect x="0" y="0" width={width} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
            </svg>
            <span className="chart-count">{scope.covered} de {scope.candidate_nodes} características candidatas com vínculos · {scope.links} {scope.links === 1 ? 'vínculo' : 'vínculos'}</span>
          </li>
        })}
      </ul>
      <p id="dashboard-coverage-chart-note" className="muted small">Contagens descritivas de vínculos de evidência por macrodomínio ativo. Não representam escore, nível ou precisão psicométrica.</p>
    </figure>
  )
}

// Duas contagens de execução lado a lado, sem percentual nem meta.
function ExecutionChart({ snapshot }: { snapshot: Snapshot }) {
  const rows = [
    { id: 'conclusoes', label: 'Conclusões sob o consentimento vigente', value: snapshot.completed_activities },
    { id: 'tempo', label: 'Atividades com tempo declarado hoje', value: snapshot.budget.measured_activities },
  ]
  const max = Math.max(...rows.map((row) => row.value), 1)
  return (
    <figure className="chart-card" aria-labelledby="dashboard-execution-chart-title" aria-describedby="dashboard-execution-chart-note">
      <figcaption><h3 id="dashboard-execution-chart-title">Execução registrada</h3></figcaption>
      <ul className="chart-bars">
        {rows.map((row) => <li key={row.id}>
          <span>{row.label}</span>
          <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
            <rect x="0" y="0" width={(row.value / max) * 100} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
          </svg>
          <span className="chart-count">{row.value}</span>
        </li>)}
      </ul>
      <p id="dashboard-execution-chart-note" className="muted small">{snapshot.budget.measured_estimate_minutes} min estimados · {snapshot.budget.measured_actual_minutes} min declarados hoje · saldo {snapshot.budget.remaining_daily_minutes} min. As contagens se referem à execução. A precisão psicométrica permanece indeterminada.</p>
    </figure>
  )
}

export function ParticipantDashboard({ foundation }: { foundation: Foundation }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>()
  const [evidence, setEvidence] = useState<Coverage[]>()
  const [error, setError] = useState('')
  const [evidenceError, setEvidenceError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const abort = () => controller.abort()
    window.addEventListener('pagehide', abort)
    window.addEventListener('beforeunload', abort)
    const options = { signal: controller.signal }
    void readDashboardPlan(options).then((plan) => {
      if (controller.signal.aborted) return
      setSnapshot(plan)
      void api<Coverage[]>('/personal/evidence/coverage', options).then(setEvidence, (evidenceFailure: unknown) => {
        if (controller.signal.aborted || isAbortError(evidenceFailure)) return
        setEvidenceError(true)
      })
    }, (failure: unknown) => {
      if (controller.signal.aborted || isAbortError(failure)) return
      if (failure instanceof ApiError && failure.status === 403) setSnapshot(null)
      else setError('Falha ao consultar a investigação. Recarregue a página para tentar novamente.')
    })
    return () => {
      window.removeEventListener('pagehide', abort)
      window.removeEventListener('beforeunload', abort)
      controller.abort()
    }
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
      <p>Planeje atividades autorizadas e acompanhe os registros do seu laboratório.</p>
    </div>
    {error && <p className="alert" role="alert">{error}</p>}
    {snapshot && (
      <div className="analysis-shortcut" role="navigation" aria-label="Atalhos de evidência e integridade">
        <a className="text-link" href={analysisHref({ secao: 'dossie-consolidado' })}>
          Abrir dossiê consolidado
        </a>
        <a className="text-link" href={analysisHref({ secao: 'cadeia-custodia' })}>
          Abrir cadeia de custódia
        </a>
        <a className="text-link" href={analysisHref({ secao: 'conformidade-cientifica' })}>
          Abrir conformidade científica
        </a>
      </div>
    )}
    {snapshot === undefined && !error && <p role="status">Carregando a investigação…</p>}
    {snapshot === null && <section className="card panel">
      <h2>Começar pelo cadastro local</h2>
      <p>Use um apelido e revise o consentimento antes de registrar uma atividade.</p>
      <a className="button secondary" href="#pesquisa-pessoal">Abrir cadastro e consentimento</a>
    </section>}
    {configured && next && <section className="card panel next-activity" aria-labelledby="next-activity-title">
      <h2 id="next-activity-title">{snapshot.running ? 'Continue sua atividade' : 'Próxima atividade sugerida'}</h2>
      <p><strong>{next.activity.title}</strong> · {next.activity.minutes} min estimados · esforço {next.activity.effort}</p>
      {!snapshot.running && suggestion && <details>
        <summary>Por que esta atividade foi sugerida</summary>
        <ul>{planningReasons(suggestion.reasons).map((reason) => <li key={reason}>{reason}</li>)}</ul>
        <p>A sugestão usa informações do plano e da cobertura disponível. O ganho de informação individual permanece indeterminado.</p>
      </details>}
      <a className="button" href="#avaliacoes-modulares?ir=atividade">{snapshot.running ? 'Abrir atividade em andamento' : 'Ver atividade no plano'}</a>
    </section>}
    {configured && snapshot && <div className="charts-row">
      <CoverageChart macros={macros} />
      <ExecutionChart snapshot={snapshot} />
    </div>}
    {snapshot && !configured && <section className="card panel dashboard-charts-empty" aria-labelledby="dashboard-charts-empty-title">
      <h2 id="dashboard-charts-empty-title">Gráficos descritivos do plano</h2>
      <p className="muted">Os gráficos de cobertura por macrodomínio e execução registrada aparecem após configurar a profundidade e o foco do seu plano de investigação. As contagens serão estritamente descritivas e não representam escore.</p>
      <div className="dashboard-empty-actions">
        <a className="text-link" href="#avaliacoes-modulares">Configurar plano em Avaliações modulares</a>
        <a className="text-link" href="#analise">Abrir Análise descritiva</a>
      </div>
    </section>}
    {snapshot && <div className="participant-grid">
      <section className="card panel">
        <h2>{level?.name ?? 'Escolha a profundidade'}</h2>
        {configured && <>
          <p>Foco atual · {focus?.label ?? 'Todos os escopos ativos'}</p>
          <p>{macros.length} macrodomínios ativos · {investigated.length} com evidência vinculada.</p>
          {investigated.length > 0 && <details><summary>Áreas com registros vinculados</summary>
            <ul>{investigated.map((scope) => <li key={scope.id}><a href={atlasHref(scope.id)}>{scope.label}</a></li>)}</ul>
          </details>}
          <p>Saldo para hoje · {snapshot.budget.remaining_daily_minutes} min.</p>
        </>}
        <a className="button" href="#avaliacoes-modulares">{configured ? 'Abrir meu plano' : 'Configurar investigação'}</a>
      </section>
      {configured && <>
        <section className="card panel">
          <h2>Próximas atividades</h2>
          {snapshot.running && <p>Em andamento · {snapshot.running.activity.title} · {snapshot.running.activity.minutes} min estimados.</p>}
          {snapshot.candidates.length > 0 ? <>
            <p>{snapshot.candidates.length} {snapshot.candidates.length === 1 ? 'sugestão' : 'sugestões'} · {snapshot.estimated_minutes} min estimados no total.</p>
            <ol>{snapshot.candidates.slice(0, 3).map(({ activity, scope, scope_label }) =>
              <li key={scope + activity.id}>{activity.title} · {scope_label} · {activity.minutes} min</li>)}</ol>
          </> : <p>{stopReasons[snapshot.stop_reason]}</p>}
          <a href="#biblioteca">Explorar a biblioteca de atividades</a>
        </section>
        <section className="card panel">
          <h2>Progresso de execução</h2>
          <p>Conclusões sob o consentimento vigente · {snapshot.completed_activities}</p>
          <p>Atividades com tempo declarado hoje · {snapshot.budget.measured_activities}</p>
          <p>{snapshot.budget.measured_estimate_minutes} min estimados · {snapshot.budget.measured_actual_minutes} min declarados.</p>
          <p>As contagens se referem à execução. A precisão psicométrica permanece indeterminada.</p>
          <a href="#historico">Abrir histórico e acompanhamento</a>
        </section>
      </>}
      <section className="card panel">
        <h2>Evidências recentes</h2>
        {evidenceError && <p role="status">A consulta aos vínculos de evidência está indisponível.</p>}
        {!evidenceError && !evidence && <p role="status">Consultando vínculos no Atlas…</p>}
        {evidence && currentEvidence.length === 0 && <p>Ainda não há vínculos à revisão atual do Atlas.</p>}
        {currentEvidence.length > 0 && <>
          <ul>{currentEvidence.slice(0, 5).map((row) => <li key={row.node_id}>
            <a href={atlasHref(row.node_id)}>{foundation.ontology.nodes.find((node) => node.id === row.node_id && node.version === row.revision)?.label ?? row.node_id}</a>
            {' · '}{row.methods.length === 1 ? observationDateOrigin(row.methods[0]) : 'Data mais recente entre as fontes'}
            {' '}<time dateTime={row.last_observed}>{row.last_observed.slice(0, 10).split('-').reverse().join('/')}</time>
            {row.contrary > 0 && ` · ${row.contrary} ${row.contrary === 1 ? 'vínculo contrário declarado' : 'vínculos contrários declarados'}`}
          </li>)}</ul>
          <div className="panel-links">
            <a className="text-link" href="#analise">Abrir análise descritiva completa</a>
            <a className="text-link" href={analysisHref({ secao: 'prontidao-multimetodo' })}>Abrir prontidão multimétodo na Análise</a>
          </div>
        </>}
      </section>
      {gaps.length > 0 && <section className="card panel">
        <h2>Lacunas de registro</h2>
        <p>{gaps.length} macrodomínios ativos com indicadores candidatos e sem observações vinculadas a esses indicadores.</p>
        <ul>{gaps.slice(0, 3).map((scope) => <li key={scope.id}><a href={atlasHref(scope.id, 'processual')}>{scope.label}</a></li>)}</ul>
      </section>}
    </div>}
    <section className="card panel dashboard-protocol-shortcut" aria-labelledby="dashboard-protocol-shortcut-title">
      <h2 id="dashboard-protocol-shortcut-title">Biblioteca de protocolos originais</h2>
      <p className="muted">Explore {foundation.hmaa_library.protocols.length} protocolos descritivos originais distribuídos em {foundation.hmaa_library.levels.length} níveis, com filtros por método, modo de execução e exportação estruturada.</p>
      <div className="dashboard-empty-actions">
        <a className="button secondary" href="#biblioteca">Explorar biblioteca de protocolos</a>
        <a className="text-link" href="#analise">Abrir Análise descritiva (HIAV)</a>
        <a className="text-link" href="#catalogo">Explorar registro e linhagem SKAE</a>
        <a className="text-link" href="#matriz-unificada">Explorar matriz unificada de catálogos</a>
      </div>
    </section>
    <section className="history card panel">
      <h2>Seis perspectivas do Atlas</h2>
      <ul className="perspective-links">{(Object.keys(perspectives) as Perspective[]).map((key) =>
        <li key={key}><a href={atlasHref(atlasRoot, key)}>{perspectives[key]}</a></li>)}</ul>
    </section>
  </>
}
