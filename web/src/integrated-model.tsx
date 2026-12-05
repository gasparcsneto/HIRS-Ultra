import { useState } from 'react'
import { api } from './api'

interface Report {
  train_end: number
  holdout_end: number
  trials: { scenario: string; seed: number; decision: string; fits: {
    model: string; rates: [number, number]; trait_mean: number; trait_interval90: [number, number]; state_rmse: number; predictive_log_score: number
  }[] }[]
}
const scenarios: Record<string, string> = { contextual: 'Dinâmica contextual', constante: 'Dinâmica constante', sem_contexto: 'Sem suporte contextual' }
const models: Record<string, string> = {
  traco_estavel: 'Traço estável', dinamica_constante: 'Dinâmica constante', dinamica_contextual: 'Dinâmica contextual com taxas simuladas', contextual_estimado: 'Dinâmica contextual com taxas estimadas', sensibilidade_metodo: 'Sensibilidade à carga do segundo método',
}
const fmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })

export function IntegratedModel() {
  const [report, setReport] = useState<Report>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setBusy(true)
    setError('')
    try { setReport(await api<Report>('/research/integrated-demo')) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Ensaio indisponível.') }
    finally { setBusy(false) }
  }
  return <section className="history">
    <h2>Integração de traço, estado e métodos</h2>
    <p>Simulação com duas medidas de cargas conhecidas e intervalos irregulares. O traço permanece estável e a transição do estado varia com o contexto.</p>
    {error && <p className="alert" role="alert">{error}</p>}
    {!report && <button className="button secondary" disabled={busy} onClick={load}>Consultar modelo integrado</button>}
    {report && <div className="card panel">
      <p>Treino até a observação {report.train_end - 1} · Teste até {report.holdout_end - 1}</p>
      {Object.entries(scenarios).map(([id, name]) => <details key={id}>
        <summary>{name}</summary>
        <ul>{report.trials.filter((trial) => trial.scenario === id).map((trial) => <li key={trial.seed}>
          Semente {trial.seed} · {trial.decision === 'apoio_condicional' ? 'Apoio condicional' : 'Abstenção'}
          {trial.fits.map((fit) => <dl key={fit.model}>
            <dt>{models[fit.model]}</dt><dd>Traço {fmt.format(fit.trait_mean)} [{fit.trait_interval90.map(fmt.format).join(' a ')}]</dd>
            {fit.model !== 'traco_estavel' && <><dt>Taxas de decaimento</dt><dd>{fit.rates.map(fmt.format).join(' e ')}</dd></>}
            <dt>Erro do estado e log-densidade preditiva</dt><dd>{fmt.format(fit.state_rmse)} · {fmt.format(fit.predictive_log_score)}</dd>
          </dl>)}
        </li>)}</ul>
      </details>)}
    </div>}
  </section>
}
