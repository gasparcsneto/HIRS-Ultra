import { useState } from 'react'
import { api } from './api'

interface Trial {
  scenario: 'ancora_correta' | 'carga_fora_da_ancora' | 'metodo_ausente'
  seed: number
  simulated_load: number
  paired_support: [number, number]
  fits: { prior_sd: number; load: number; rates: [number, number]; holdout_gain: number }[]
  decision: string
}

const name = {
  ancora_correta: 'Âncora coincide com o simulador',
  carga_fora_da_ancora: 'Carga diferente da âncora',
  metodo_ausente: 'Método ausente',
}
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })

type OffsetSensitivity = { prior_sd: number; loading: number; estimated_offset: number; holdout_gain: number }
type OffsetTrial = { paired_mean_difference: number | null; paired_state_mean: number | null; sensitivity: OffsetSensitivity[]; seed: number; simulated_offset: number; paired_support: number; estimated_offset: number | null; holdout_gain: number | null; decision: string }

export function LoadingComparison() {
  const [trials, setTrials] = useState<Trial[]>()
  const [offsets, setOffsets] = useState<OffsetTrial[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setLoading(true)
    setError('')
    try {
      const report = await api<{ trials: Trial[]; method_offset_trials: OffsetTrial[] }>('/research/context-loading-demo')
      setTrials(report.trials)
      setOffsets(report.method_offset_trials)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Ensaio indisponível.')
    } finally { setLoading(false) }
  }
  return <section className="history">
    <h2>Sensibilidade à carga do método</h2>
    <p>O ajuste sintético estima a carga do segundo método e mantém a primeira carga ancorada para identificar a escala.</p>
    {!trials && <button className="button secondary" disabled={loading} onClick={load}>Comparar cargas e distribuições a priori</button>}
    {error && <p role="alert" className="alert">{error}</p>}
    {trials?.map((trial) => <details className="card panel" key={trial.simulated_load + ':' + trial.seed}>
      <summary>{name[trial.scenario]} · semente {trial.seed}</summary>
      <p>Carga simulada {number.format(trial.simulated_load)} · Suporte pareado por contexto {trial.paired_support.join(' e ')}</p>
      {trial.fits.map((fit) => <p key={fit.prior_sd}>
        Dispersão {number.format(fit.prior_sd)} · Carga estimada {number.format(fit.load)}
        {' · Taxas '}{fit.rates.map(number.format).join(' e ')}{' · Ganho temporal '}{number.format(fit.holdout_gain)}
      </p>)}
      <p>{trial.decision === 'ganho_condicional' ? 'Ganho sob as duas dispersões' : 'Abstenção'}</p>
    </details>)}
    {offsets.length > 0 && <details className="card panel">
      <summary>Diferença de intercepto entre métodos</summary>
      <ul>{offsets.map((trial) => <li key={trial.simulated_offset + ':' + trial.seed}>
        Semente {trial.seed} · Intercepto simulado {number.format(trial.simulated_offset)} · {trial.paired_support} pares de treino ·{' '}
        {trial.estimated_offset === null ? 'Abstenção sem suporte pareado' :
          `Intercepto estimado ${number.format(trial.estimated_offset)} · Ganho temporal ${number.format(trial.holdout_gain!)} · ${trial.decision === 'ganho_condicional' ? 'Apoio condicional' : 'Abstenção'}`}
        {trial.paired_mean_difference !== null && trial.paired_state_mean !== null && <details>
          <summary>Sensibilidade ao prior e à carga</summary>
          <p>Diferença média nas observações pareadas {number.format(trial.paired_mean_difference)} · Estado médio conhecido no simulador {number.format(trial.paired_state_mean)}</p>
          <ul>{trial.sensitivity.map((fit) => <li key={fit.prior_sd + ':' + fit.loading}>
            Dispersão a priori {number.format(fit.prior_sd)} · Carga {number.format(fit.loading)} · Intercepto {number.format(fit.estimated_offset)} · Ganho temporal {number.format(fit.holdout_gain)}
          </li>)}</ul>
        </details>}
      </li>)}</ul>
    </details>}
  </section>
}
