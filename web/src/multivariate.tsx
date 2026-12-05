import { useState } from 'react'
import { api } from './api'

type Pair = [number, number]
type Matrix = [Pair, Pair]
interface Report {
  seed: number
  version: string
  training_end: number
  holdout_end: number
  decision: 'apoio_no_ensaio' | 'abstencao'
  reason: string | null
  fits: {
    configuration: string
    transition: Matrix
    process_covariance: Matrix
    measurement_covariance: Matrix
    context: Pair
    positive_coupling: number
    negative_coupling: number
    metrics: { rmse: number; joint_log_density: number; marginal_coverage: number }
    last_interval: Matrix
  }[]
}
const labels: Record<string, string> = {
  estados_independentes: 'Referência com estados independentes',
  grade_base: 'Grade base', grade_reduzida: 'Grade reduzida',
  prior_mais_concentrado: 'Prior mais concentrado',
  ruido_processo_independente: 'Ruído de processo independente',
}
const reasons: Record<string, string> = {
  ganho_ou_sinal_instavel: 'O ganho preditivo ou o sinal da dependência não foi estável entre configurações.',
  suporte_temporal_ou_contextual_insuficiente: 'O suporte temporal ou contextual foi insuficiente.',
  falha_numerica: 'O procedimento encontrou uma falha numérica.',
}
const f = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })
const pair = (values: Pair) => '[' + values.map((value) => f.format(value)).join(' / ') + ']'

export function MultivariateExperiment() {
  const [data, setData] = useState<Report>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    setBusy(true)
    setError('')
    try { setData(await api('/research/multivariate-demo')) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Experimento indisponível.') }
    finally { setBusy(false) }
  }

  return <section className="history">
    <h2>Dois estados latentes</h2>
    <p>Experimento sintético com contexto estimado e análise de sensibilidade a grade, prior e estrutura do ruído.</p>
    {!data && <button className="button secondary" onClick={load} disabled={busy}>Consultar experimento multidimensional</button>}
    {error && <p className="alert" role="alert">{error}</p>}
    {data && <>
      <p>Protocolo {data.version} · Semente {data.seed} · Teste de {data.training_end} a {data.holdout_end - 1}</p>
      <p role="status">{data.decision === 'apoio_no_ensaio' ? 'Apoio à dependência neste ensaio sintético.'
        : 'Abstenção. ' + (data.reason ? reasons[data.reason] : '')}</p>
      {data.fits.map((fit) => <details className="card panel" key={fit.configuration}>
        <summary>{labels[fit.configuration]}</summary>
        <dl>
          <dt>RMSE</dt><dd>{f.format(fit.metrics.rmse)}</dd>
          <dt>Log-densidade conjunta</dt><dd>{f.format(fit.metrics.joint_log_density)}</dd>
          <dt>Cobertura marginal</dt><dd>{percent.format(fit.metrics.marginal_coverage)}</dd>
          <dt>Transição</dt><dd>{fit.transition.map(pair).join(' · ')}</dd>
          <dt>Covariância de processo</dt><dd>{fit.process_covariance.map(pair).join(' · ')}</dd>
          <dt>Covariância de medida</dt><dd>{fit.measurement_covariance.map(pair).join(' · ')}</dd>
          <dt>Efeitos de contexto</dt><dd>{pair(fit.context)}</dd>
          <dt>Massa posterior do acoplamento</dt><dd>Positivo {percent.format(fit.positive_coupling)} · Negativo {percent.format(fit.negative_coupling)}</dd>
          <dt>Intervalos marginais de 90% no último vetor</dt><dd>{fit.last_interval.map(pair).join(' · ')}</dd>
        </dl>
      </details>)}
    </>}
  </section>
}
