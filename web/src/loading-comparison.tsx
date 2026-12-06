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

type ContextOverlap = {
  seed: number; second_method_shift_in_context_one: number; pairing: [number, number]
  difference_by_context: [number | null, number | null]; pooled_decision: string; pooled_holdout_gain: number | null
}

type PairedCalibration = {
  seed: number; simulated_loading: number; simulated_context_shift: number
  training_pairs: [number, number]; holdout_pairs: [number, number]; abstention: string | null
  sensitivities: { assumed_anchor_noise_ratio: number; loading: number; training_context_contrast: number; holdout_context_contrast: number; holdout_absolute_error: number }[]
}

type LocationIdentification = {
  seed: number; shift: number; max_train_log_score_difference: number; max_holdout_log_score_difference: number
  paired_holdout_by_context_and_gap: [number[], number[]]
}

type IdentificationTrial = {
  seed: number; training_support: number[]; calibration_support: number
  comparisons: { strategy: string; structural_rank: number; likelihood_information: number[]; minimum_fitted_curvature: number
    estimated: number[] | null; errors: number[] | null; holdout_rmse: number[] | null; absolute_abstention: string | null }[]
}
type Support = { method_counts: number[]; paired: number; external_count: number; structural_rank: number
  minimum_curvature: number; trait_standard_error: number | null; abstention: string | null }
type AnchorTransfer = {
  seed: number; paired: number; external_count: number; simulated_anchor_shift: number; assumed_maximum_anchor_shift: number
  relative_location: number; conditional_interval_90: [number, number]; sensitivity_interval_90: [number, number]; held_out_rmse: number[]
}
const strategies: Record<string, string> = {
  livre: 'Verossimilhança livre', intercepto_fixo: 'Intercepto de referência fixo',
  interceptos_centrados: 'Interceptos centrados', calibracao_externa: 'Calibração externa simulada',
  regularizacao: 'Regularização quadrática',
}
const abstentions: Record<string, string> = {
  simetria_na_verossimilhanca: 'Simetria na verossimilhança',
  localizacao_condicional_a_convencao: 'Localização relativa à convenção',
  curvatura_pratica_insuficiente: 'Curvatura prática insuficiente',
}

export function LoadingComparison() {
  const [trials, setTrials] = useState<Trial[]>()
  const [offsets, setOffsets] = useState<OffsetTrial[]>([])
  const [overlap, setOverlap] = useState<ContextOverlap[]>([])
  const [calibration, setCalibration] = useState<PairedCalibration[]>([])
  const [identification, setIdentification] = useState<LocationIdentification[]>([])
  const [diagnostics, setDiagnostics] = useState<IdentificationTrial[]>([])
  const [support, setSupport] = useState<Support[]>([])
  const [transfer, setTransfer] = useState<AnchorTransfer[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setLoading(true)
    setError('')
    try {
      const report = await api<{ trials: Trial[]; method_offset_trials: OffsetTrial[]; context_overlap: ContextOverlap[]; paired_calibration: PairedCalibration[]; location_identification: LocationIdentification[]; identification_trials: IdentificationTrial[]; support_sensitivity: Support[]; calibration_transfer: AnchorTransfer[] }>('/research/context-loading-demo')
      setTrials(report.trials)
      setOffsets(report.method_offset_trials)
      setOverlap(report.context_overlap)
      setCalibration(report.paired_calibration)
      setIdentification(report.location_identification)
      setDiagnostics(report.identification_trials)
      setSupport(report.support_sensitivity)
      setTransfer(report.calibration_transfer)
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
    {overlap.length > 0 && <details className="card panel">
      <summary>Pareamento entre métodos por contexto</summary>
      <p>Diferenças observadas nos pares do simulador e desempenho de um intercepto comum no período reservado.</p>
      <ul>{overlap.map((trial) => <li key={trial.seed + ':' + trial.second_method_shift_in_context_one + ':' + trial.pairing.join('/')}>
        Semente {trial.seed} · Deslocamento simulado {number.format(trial.second_method_shift_in_context_one)} · Pares {trial.pairing.join(' / ')} ·
        Diferenças por contexto {trial.difference_by_context.map((v) => v === null ? 'Sem pares' : number.format(v)).join(' / ')} ·
        Ganho no período reservado {trial.pooled_holdout_gain === null ? 'Indisponível' : number.format(trial.pooled_holdout_gain)} ·
        {trial.pooled_decision === 'ganho_condicional' ? 'Apoio condicional' : 'Abstenção'}
      </li>)}</ul>
    </details>}
    {identification.length > 0 && <details className="card panel">
      <summary>Identificabilidade do traço e dos interceptos</summary>
      <p>Somar uma constante à localização do traço e subtraí-la de ambos os interceptos preserva as previsões. Sem uma âncora de localização há abstenção sobre a estimativa do traço.</p>
      <ul>{identification.map((result) => <li key={result.seed}>
        Semente {result.seed} · Deslocamento {number.format(result.shift)} · Maior diferença de log-densidade no treino {result.max_train_log_score_difference.toExponential(1)}
        {' · No período reservado '}{result.max_holdout_log_score_difference.toExponential(1)}
        <p>Pares por intervalo e contexto no período reservado · {result.paired_holdout_by_context_and_gap.map((counts) => counts.join(', ')).join(' / ')}</p>
      </li>)}</ul>
      <p>O Atlas registra contexto, método e tempo como proveniência dos registros pessoais. Este ensaio opera com dados sintéticos.</p>
    </details>}
    {diagnostics.length > 0 && <details className="card panel">
      <summary>Restrições e curvatura da verossimilhança</summary>
      <p>Comparação sintética do bloco de medição. A calibração adiciona observações independentes do intercepto.
        A regularização aumenta a curvatura da função ajustada e conserva a simetria da verossimilhança.</p>
      {diagnostics.map((trial) => <details key={trial.seed + ':' + trial.training_support.join('/')}>
        <summary>Semente {trial.seed} · Suporte por método {trial.training_support.join(' / ')}</summary>
        <ul>{trial.comparisons.map((row) => <li key={row.strategy}>
          <strong>{strategies[row.strategy]}</strong>
          <p>Posto {row.structural_rank} · Autovalores {row.likelihood_information.map(number.format).join(' / ')}
            {' · '}Curvatura ajustada mínima {number.format(row.minimum_fitted_curvature)}.</p>
          {row.holdout_rmse && <p>RMSE no período reservado {row.holdout_rmse.map(number.format).join(' / ')}.</p>}
          {row.errors && <p>Erro de recuperação na ordem traço, primeiro intercepto e segundo intercepto {row.errors.map(number.format).join(' / ')}.</p>}
          <p>{row.absolute_abstention ? 'Abstenção · ' + abstentions[row.absolute_abstention] : 'Apoio condicional à calibração simulada'}</p>
        </li>)}</ul>
      </details>)}
    </details>}
    {calibration.length > 0 && <details className="card panel">
      <summary>Calibração pareada e sensibilidade ao erro da âncora</summary>
      <p>O ensaio usa os pares em cada contexto para separar o contraste de intercepto da carga estimada, sob hipóteses sobre o erro de medida.</p>
      {calibration.map((trial) => <details key={trial.seed + ':' + trial.simulated_loading + ':' + trial.training_pairs.join('/')}>
        <summary>Semente {trial.seed} · Carga simulada {number.format(trial.simulated_loading)} · Pares de treino {trial.training_pairs.join(' / ')}</summary>
        <p>Contraste simulado {number.format(trial.simulated_context_shift)} · Pares no período reservado {trial.holdout_pairs.join(' / ')}</p>
        {trial.abstention && <p>Abstenção · {trial.abstention.replaceAll('_', ' ')}</p>}
        <ul>{trial.sensitivities.map((row) => <li key={row.assumed_anchor_noise_ratio}>
          Razão de variância de erro {number.format(row.assumed_anchor_noise_ratio)} · Carga {number.format(row.loading)} ·
          Contraste no treino {number.format(row.training_context_contrast)} · Contraste no período reservado {number.format(row.holdout_context_contrast)}
        </li>)}</ul>
      </details>)}
    </details>}
    {support.length > 0 && <details className="card panel">
      <summary>Suporte pareado e calibração independente</summary>
      <p>Curvatura esperada no bloco gaussiano com cargas e ruído fixos. A abstenção se refere à identificação conjunta de localização e interceptos.</p>
      <ul>{support.map((row) => <li key={row.method_counts.join(':') + ':' + row.external_count}>
        Métodos {row.method_counts.join(' / ')} · {row.paired} pares · {row.external_count} registros externos ·
        Posto {row.structural_rank} · Curvatura mínima {number.format(row.minimum_curvature)} ·
        Erro-padrão da localização {row.trait_standard_error === null ? 'indisponível' : number.format(row.trait_standard_error)}
        {row.abstention && ' · Abstenção por ' + (row.abstention === 'simetria_ou_metodo_ausente' ? 'simetria ou método ausente' : 'curvatura prática insuficiente')}
      </li>)}</ul>
    </details>}
    {transfer.length > 0 && <details className="card panel">
      <summary>Transferência da calibração independente</summary>
      <p>Os ensaios simulam deslocamentos da âncora. A identificação de localização absoluta depende da comparabilidade entre a calibração e o método observado.</p>
      <ul>{transfer.map((row) => <li key={row.seed + ':' + row.paired + ':' + row.simulated_anchor_shift}>
        Semente {row.seed} · {row.paired} pares · {row.external_count} medidas externas · Deslocamento {number.format(row.simulated_anchor_shift)}
        {' · Localização condicional '}{number.format(row.relative_location)}
        {' · Intervalo condicional '}{row.conditional_interval_90.map(number.format).join(' a ')}
        {' · Faixa de sensibilidade '}{row.sensitivity_interval_90.map(number.format).join(' a ')}
        {' · RMSE temporal '}{row.held_out_rmse.map(number.format).join(' / ')}
      </li>)}</ul>
    </details>}
  </section>
}
