import { useState } from 'react'
import { api } from './api'

type ChangeMetrics = { log_loss: number; brier: number; probability_rmse: number; coverage_90: number | null }
const changeScenarios: Record<string, string> = {
  estavel: 'Estável', abrupto: 'Mudança abrupta', gradual: 'Mudança gradual', recorrente: 'Mudanças recorrentes',
}
type Diffusion = { drift: number; half_boundary: number; nondecision_seconds: number }
interface Report {
  cognitive_processes: {
    change_detection: { scenario: string; seed: number; selected_hazard: number; selected_delta: number;
      stationary: ChangeMetrics; dynamic: ChangeMetrics; delta: ChangeMetrics; lower_hazard: ChangeMetrics; higher_hazard: ChangeMetrics }[]
    bayesian_regimes: { seed: number; generated_rate: number; anchored_emissions: [number, number]; training: number; held_out: number
      fit: { estimated_rate: number; interval_90: [number, number]; prior_shift: number; grid_shift: number
        choice_brier: number; stationary_brier: number; log_duration_rmse: number | null; baseline_duration_rmse: number } | null }[]

    diffusion: { seed: number; generated: Diffusion; estimated: Diffusion | null; training: { observations: number }
      held_out: number; predictive_interval_90_coverage: number | null; time_crps_seconds: number | null; empirical_train_crps_seconds: number; abstention: string | null }[]
    detection: { seed: number; generated: { d_prime: number; criterion: number }; estimate: { d_prime: number; criterion: number } | null
      train_per_condition: number[]; held_out_brier: number | null; pooled_brier: number }[]
    learning: { seed: number; generated_alpha: number; fitted_alpha: number | null; coarse_grid_alpha: number | null
      delta_log_loss: number | null; stationary_bayes_log_loss: number; constant_log_loss: number }[]
  }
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
      <h3>Processos cognitivos em dados sintéticos</h3>
      <details>
        <summary>Difusão para duas escolhas</summary>
        <p>Modelo com início centrado e escala de ruído fixa. As distribuições são comparadas por CRPS em segundos. Valores menores indicam melhor previsão.</p>
        <ul>{report.cognitive_processes.diffusion.map((row) => <li key={row.seed + ':' + row.generated.drift}>
          Semente {row.seed} · {row.training.observations} no treino · {row.held_out} na avaliação · Deriva gerada {show(row.generated.drift)} ·
          {row.estimated ? ` Deriva ${show(row.estimated.drift)} · Semilimiar ${show(row.estimated.half_boundary)} · Tempo não decisório ${show(row.estimated.nondecision_seconds)} s`
            : ' Abstenção · ' + row.abstention?.replaceAll('_', ' ')}
          {' · CRPS do modelo '}{show(row.time_crps_seconds)}{' · CRPS da distribuição empírica do treino '}{show(row.empirical_train_crps_seconds)}
          {' · Cobertura nominal de 90% '}{row.predictive_interval_90_coverage === null ? 'indisponível' : show(100 * row.predictive_interval_90_coverage) + '%'}
        </li>)}</ul>
      </details>
      <details>
        <summary>Modelo de detecção de sinal</summary>
        <p>As duas condições do simulador têm variância igual. A referência combina todas as respostas afirmativas.</p>
        <ul>{report.cognitive_processes.detection.map((row) => <li key={row.seed + ':' + row.train_per_condition.join(':')}>
          Semente {row.seed} · Treino {row.train_per_condition.join(' / ')} ·
          {row.estimate ? ` d′ ${show(row.estimate.d_prime)} · Critério ${show(row.estimate.criterion)}` : ' Abstenção por falta de suporte'}
          {' · Brier do modelo '}{show(row.held_out_brier)}{' · Brier agregado '}{show(row.pooled_brier)}
        </li>)}</ul>
      </details>
      <details>
        <summary>Modelo de aprendizagem por erro de previsão</summary>
        <p>O ajuste termina antes da avaliação temporal. Cada previsão usa apenas o retorno das etapas anteriores.</p>
        <ul>{report.cognitive_processes.learning.map((row) => <li key={row.seed + ':' + row.generated_alpha}>
          Semente {row.seed} · Taxa gerada {show(row.generated_alpha)} · Taxa estimada {show(row.fitted_alpha)} ·
          Grade grossa {show(row.coarse_grid_alpha)} · Perda logarítmica do ajuste {show(row.delta_log_loss)} ·
          Referência beta estacionária {show(row.stationary_bayes_log_loss)} · Referência constante {show(row.constant_log_loss)}
        </li>)}</ul>
      </details>
      <details>
        <summary>Aprendizagem bayesiana em dois regimes</summary>
        <p>Simulação com emissões ancoradas. A distribuição da transição é ajustada no treino e propagada para previsões de escolha e duração.</p>
        <ul>{report.cognitive_processes.bayesian_regimes.map((row) => <li key={row.seed + ':' + row.generated_rate + ':' + row.anchored_emissions.join(':')}>
          Semente {row.seed} · {row.training} no treino e {row.held_out} na avaliação · Taxa geradora {show(row.generated_rate)} ·
          {row.fit ? <>
            {' '}Taxa média {show(row.fit.estimated_rate)} · Intervalo de 90% {row.fit.interval_90.map(show).join(' a ')}
            {' · Mudança com prior '}{show(row.fit.prior_shift)}{' · Mudança com grade '}{show(row.fit.grid_shift)}
            {' · Brier de escolha '}{show(row.fit.choice_brier)}{' · Referência '}{show(row.fit.stationary_brier)}
            {' · RMSE logarítmico da duração '}{show(row.fit.log_duration_rmse)}{' · Referência '}{show(row.fit.baseline_duration_rmse)}
          </> : ' Abstenção com emissões indistinguíveis'}
        </li>)}</ul>
      </details>
      <details>
        <summary>Mudanças na aprendizagem probabilística</summary>
        <p>Em séries sintéticas independentes, cada previsão antecede o retorno da tentativa. A taxa de reinício é escolhida no desenvolvimento. Os intervalos de 90% descrevem incerteza sobre a probabilidade geradora simulada. A taxa de reinício é um parâmetro do modelo. Uma mudança de regime exige evidência independente para ser interpretada.</p>
        {report.cognitive_processes.change_detection.map((row) => <details key={row.scenario + ':' + row.seed}>
          <summary>{changeScenarios[row.scenario]} · Semente {row.seed}</summary>
          <p>Taxa selecionada de reinício {show(row.selected_hazard)} · Taxa delta {show(row.selected_delta)}</p>
          <dl>{([
            ['Beta estacionária', row.stationary], ['Mudança bayesiana', row.dynamic],
            ['Metade da taxa de reinício', row.lower_hazard], ['Dobro da taxa de reinício', row.higher_hazard],
            ['Erro de previsão', row.delta],
          ] as const).map(([label, metrics]) => <div key={label} className="parameter-row">
            <dt>{label}</dt>
            <dd>Perda logarítmica {show(metrics.log_loss)} · Brier {show(metrics.brier)} · RMSE {show(metrics.probability_rmse)}
              {metrics.coverage_90 !== null && <> · Cobertura {show(100 * metrics.coverage_90)}%</>}</dd>
          </div>)}</dl>
        </details>)}
      </details>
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
