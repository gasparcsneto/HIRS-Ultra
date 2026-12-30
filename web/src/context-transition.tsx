import { useState } from 'react'
import { api } from './api'

interface Report {
  train_end: number
  bounds: [number, number]
  trials: {
    scenario: string
    seed: number
    true_transition: [number, number]
    train_support: [number, number]
    held_out: number
    decision: string
    fits: {
      prior_sd: number
      effects: { mean: number; interval90: [number, number] }[]
      mean_log_density: [number, number]
    }[]
  }[]
}
const fmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const scenarios: Record<string, string> = {
  dependencia_contextual: 'Transição dependente do contexto', dinamica_constante: 'Transição constante',
  contexto_sem_suporte: 'Contexto sem suporte',
}
const decisions: Record<string, string> = {
  apoio_dinamica_contextual: 'Apoio à transição contextual',
  abstencao_ganho_instavel: 'Abstenção por ganho instável',
  abstencao_suporte_insuficiente: 'Abstenção por suporte insuficiente',
}

export function ContextTransitionExperiment() {
  const [report, setReport] = useState<Report>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setBusy(true)
    setError('')
    try { setReport(await api<Report>('/research/context-transition-demo')) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Ensaio indisponível.') }
    finally { setBusy(false) }
  }
  return <section className="history">
    <h2>Transição dependente do contexto</h2>
    <p>Compare uma transição única a duas transições estáveis estimadas separadamente, com estado observado em escala conhecida.</p>
    {error && <p className="alert" role="alert">{error}</p>}
    {!report && <button className="button secondary" disabled={busy} onClick={load}>Consultar transições contextuais</button>}
    {report && <div className="card panel">
      <p>Treino até {report.train_end - 1} · Coeficientes na grade entre {report.bounds.map(fmt.format).join(' e ')}</p>
      {Object.entries(scenarios).map(([key, label]) => <details key={key}>
        <summary>{label}</summary>
        <ul>{report.trials.filter((trial) => trial.scenario === key).map((trial) => <li key={trial.seed}>
          <strong>Semente {trial.seed}</strong> · {decisions[trial.decision]} · {trial.train_support.join(' e ')} pares de treino · {trial.held_out} pares de teste
          {trial.fits.map((fit) => <dl key={fit.prior_sd}>
            <dt>Desvio do prior</dt><dd>{fmt.format(fit.prior_sd)}</dd>
            <dt>Coeficientes contextuais e intervalos de 90%</dt>
            <dd>{fit.effects.map(({ mean, interval90 }) => fmt.format(mean) + ' [' + interval90.map(fmt.format).join(' a ') + ']').join(' · ')}</dd>
            <dt>Log-densidade da referência e do modelo contextual</dt>
            <dd>{fit.mean_log_density.map(fmt.format).join(' · ')}</dd>
          </dl>)}
        </li>)}</ul>
      </details>)}
    </div>}
  </section>
}
