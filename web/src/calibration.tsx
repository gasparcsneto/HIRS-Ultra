import { useState } from 'react'
import { api } from './api'

type Run = {
  scenario: string
  seed: number
  true_effect: number
  estimate: number | null
  interval90: [number, number] | null
  estimate_broad_prior: number | null
  prior_predictive_tail: number | null
  posterior_predictive_tail: number | null
  bma_weight: number | null
  stacking_weight: number | null
  mean_test_log_density: [number, number, number, number] | null
  decision: string
}
type Report = {
  version: string
  train_end: number
  validation_end: number
  holdout_end: number
  sbc_rank_bins: number[]
  sbc_posterior_draws: number
  runs: Run[]
}
const labels: Record<string, string> = {
  sem_efeito: 'Sem efeito', efeito_fraco: 'Efeito fraco', efeito_forte: 'Efeito forte', sem_variacao: 'Sem variação contextual',
  apoio_contextual_sintetico: 'Apoio ao modelo contextual', apoio_referencia_sintetica: 'Apoio à referência',
  abstencao_ganho_instavel: 'Abstenção por ganho instável', abstencao_sem_variacao_contextual: 'Abstenção por falta de variação contextual',
}
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const value = (entry: number | null) => entry === null ? 'indisponível' : number.format(entry)

export function CalibrationExperiment() {
  const [report, setReport] = useState<Report>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setBusy(true)
    setError('')
    try { setReport(await api<Report>('/research/calibration-demo')) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Diagnóstico indisponível.') }
    finally { setBusy(false) }
  }
  return <section className="history">
    <h2>Calibração bayesiana e comparação temporal</h2>
    <p>Ensaio sintético com dinâmica conhecida. Os pesos das combinações são fixados antes do teste temporal.</p>
    {!report && <button className="button secondary" onClick={load} disabled={busy}>Consultar diagnóstico de calibração</button>}
    {error && <p className="alert" role="alert">{error}</p>}
    {report && <div className="card panel">
      <p>Treino até {report.train_end - 1} · Validação até {report.validation_end - 1} · Teste até {report.holdout_end - 1}</p>
      <p>Postos da calibração em cinco classes · {report.sbc_rank_bins.join(' · ')}. {report.sbc_posterior_draws} sorteios por réplica.</p>
      {[...new Set(report.runs.map(({ scenario }) => scenario))].map((scenario) => <details key={scenario}>
        <summary>{labels[scenario]}</summary>
        <ul>{report.runs.filter((run) => run.scenario === scenario).map((run) => <li key={run.seed}>
          <strong>Semente {run.seed}</strong> · {labels[run.decision]}
          {run.mean_test_log_density && <dl>
            <dt>Efeito simulado e estimativa [intervalo de 90%]</dt>
            <dd>{value(run.true_effect)} · {value(run.estimate)} [{run.interval90?.map(value).join(', ')}]</dd>
            <dt>Estimativa com prior ampla</dt><dd>{value(run.estimate_broad_prior)}</dd>
            <dt>Checagens preditivas a priori e a posteriori</dt>
            <dd>{value(run.prior_predictive_tail)} · {value(run.posterior_predictive_tail)}</dd>
            <dt>Peso contextual em BMA e stacking</dt><dd>{value(run.bma_weight)} · {value(run.stacking_weight)}</dd>
            <dt>Log-densidades de referência, contexto, BMA e stacking</dt>
            <dd>{run.mean_test_log_density.map(value).join(' · ')}</dd>
          </dl>}
        </li>)}</ul>
      </details>)}
    </div>}
  </section>
}
