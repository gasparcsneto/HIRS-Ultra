import { useState } from 'react'
import { api } from './api'

interface Report {
  items: number
  train: number
  holdout: number
  alpha_resamples: number
  true_difficulties: number[]
  omega_standardized: { seed: number; estimate: { coefficient: number; off_diagonal_rms: number } | null }[]
  two_parameter: {
    train: number; holdout: number
    trials: { seed: number; items: { proportion_positive: number; corrected_item_total: number | null }[]
      calibration: { slopes: number[]; difficulties: number[]; iterations: number; grid_max_parameter_shift: number | null
        slope_rmse: number; difficulty_rmse: number; heldout_brier: number; rasch_heldout_brier: number | null } | null }[]
  }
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
      <details>
        <summary>Ômega padronizado em itens contínuos sintéticos</summary>
        <p>Modelo de um fator em um banco contínuo separado. O resíduo compara as correlações observadas às reproduzidas pelo modelo.</p>
        <ul>{report.omega_standardized.map(({ seed, estimate }) => <li key={seed}>
          Semente {seed} · {estimate ? `Ômega ${show(estimate.coefficient)} · Resíduo ${show(estimate.off_diagonal_rms)}` : 'Abstenção do modelo'}
        </li>)}</ul>
      </details>
      <details>
        <summary>IRT de dois parâmetros e análise de itens</summary>
        <p>{report.two_parameter.train} vetores de treino e {report.two_parameter.holdout} de avaliação por semente. A habilidade do simulador tem média zero e variância um.</p>
        {report.two_parameter.trials.map(({ seed, calibration, items }) => <details key={seed}>
          <summary>Calibração 2PL · Semente {seed}</summary>
          {calibration ? <dl>
            <dt>Dificuldades</dt><dd>{calibration.difficulties.map(show).join(' · ')}</dd>
            <dt>Discriminações</dt><dd>{calibration.slopes.map(show).join(' · ')}</dd>
            <dt>Erro de recuperação · dificuldade e discriminação</dt><dd>{show(calibration.difficulty_rmse)} e {show(calibration.slope_rmse)}</dd>
            <dt>Brier fora da amostra · 2PL e Rasch</dt><dd>{show(calibration.heldout_brier)} e {show(calibration.rasch_heldout_brier)}</dd>
            <dt>Iterações e sensibilidade à grade</dt><dd>{calibration.iterations} · {show(calibration.grid_max_parameter_shift)}</dd>
          </dl> : <p>Abstenção da calibração.</p>}
          <ol>{items.map((item, i) => <li key={i}>Proporção positiva {show(item.proportion_positive)} · Correlação item-restante {show(item.corrected_item_total)}</li>)}</ol>
        </details>)}
      </details>
    </div>}
  </section>
}
