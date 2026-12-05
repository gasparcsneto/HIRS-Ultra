import { useState } from 'react'
import { api } from './api'

interface Report {
  items: number
  train: number
  holdout: number
  alpha_resamples: number
  true_difficulties: number[]
  trials: {
    seed: number
    alpha: number | null
    alpha_interval_95: [number, number] | null
    rasch: { difficulties: number[]; informative_rows: number } | null
    recovery_rmse: number | null
    heldout_brier: number | null
    baseline_brier: number
    log_odds_control: number | null
    log_odds_shifted: number | null
  }[]
}

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const show = (value: number | null) => value === null ? 'Indisponível' : number.format(value)

export function PsychometricLab() {
  const [report, setReport] = useState<Report>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setBusy(true)
    setError('')
    try { setReport(await api<Report>('/research/hpcl-demo')) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Ensaio indisponível.') }
    finally { setBusy(false) }
  }
  return <section id="psicometria-computacional" className="history">
    <h2>Laboratório computacional de psicometria</h2>
    <p>Experimento sintético com consistência interna, calibração Rasch e contraste descritivo de DIF.</p>
    {!report && <button className="button secondary" disabled={busy} onClick={load}>Executar demonstração psicométrica</button>}
    {error && <p role="alert" className="alert">{error}</p>}
    {report && <div className="card panel">
      <p>{report.items} itens binários sintéticos · {report.train} vetores no treino · {report.holdout} na avaliação por semente</p>
      <p>Dificuldades do simulador · {report.true_difficulties.map(show).join(', ')}</p>
      {report.trials.map((trial) => <details key={trial.seed}>
        <summary>Semente {trial.seed}</summary>
        <dl>
          <dt>Alfa de Cronbach no treino</dt><dd>{show(trial.alpha)}</dd>
          <dt>Intervalo bootstrap de 95% para o alfa</dt>
          <dd>{trial.alpha_interval_95 ? trial.alpha_interval_95.map(show).join(' a ') : 'Abstenção'} · {report.alpha_resamples} reamostragens</dd>
          <dt>Dificuldades estimadas</dt><dd>{trial.rasch?.difficulties.map(show).join(', ') ?? 'Abstenção'}</dd>
          <dt>Erro de recuperação</dt><dd>{show(trial.recovery_rmse)}</dd>
          <dt>Brier fora da amostra · Rasch e referência</dt><dd>{show(trial.heldout_brier)} e {show(trial.baseline_brier)}</dd>
          <dt>Log da razão de chances · controle e DIF inserido</dt><dd>{show(trial.log_odds_control)} e {show(trial.log_odds_shifted)}</dd>
        </dl>
      </details>)}
      <p>O banco sintético sem variação gerou abstenção por falta de suporte.</p>
    </div>}
  </section>
}
