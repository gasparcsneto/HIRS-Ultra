import { useState } from 'react'
import { api } from './api'
import { AdaptiveContrasts, AdaptiveTradeoffs, type AdaptiveContrast, type Tradeoffs } from './adaptive-contrasts'

type Pair = [number, number]
type FactorFit = { model: string; loadings: Pair[] | null; factor_correlation: number | null; rotation_degrees: number | null; holdout_residual: number | null; abstention: string | null }
type MirtFit = {
  model: { loadings: Pair[]; intercepts: number[]; rho: number }
  loading_rmse: number; heldout_log_loss: number; pure_reference_log_loss: number | null
  grid_max_shift: number | null; penalty_max_shift: number | null
  smallest_information_eigenvalue: number; example_eap: Pair
  item_uncertainty: { conditional_sd: Pair; total_sd: Pair; between_variance: Pair } | null
}
type Metrics = { people: number; mean_items: number; bias: Pair; rmse: Pair; coverage90: Pair; joint_bonferroni: number; mean_sd: Pair }
type Policy = {
  policy: string; all: Metrics; central: Metrics | null; tails: Metrics | null
  precision_stops: number; shadow_infeasible: number; mean_excluded_items: number; max_item_exposure: number; content_coverage: number; coverage_mc_se: Pair; posterior_heavy_component: number | null
}
type Scenario = { seed: number; distribution: string; bank: string; points_per_axis: number; target_sd_each_axis: number; strategies: Policy[]; paired: AdaptiveContrast[]; tradeoffs: Tradeoffs }
type GroupComparison = { seed: number; simulated_loading_shift: number; pooled_holdout_residual: Pair | null; separate_holdout_residual: Pair | null; estimated_loading_shift: number | null; abstention: string | null }
type StructuralTrial = {
  seed: number; simulated_direct_path: number
  fit: { paths: [number, number, number]; chain_holdout_rmse: number; direct_holdout_rmse: number } | null
  abstention: string | null
}
type Feasibility = { seed: number; design: string; cohort: number; cap_per_item: number; bank_per_axis: Pair;
  curve: { items: number; capacity_needed_per_axis: number; exposure_capacity_per_axis: Pair; content_possible: boolean
    exposure_content_possible: boolean; local_information: { theta: number; fisher_target_possible: boolean; information_by_axis: Pair | null }[]
    strategies: { policy: string; completed: number; incomplete: number; marginal_coverage: Pair | null; rmse: Pair | null
      tail_coverage: number | null; tail_axes: number; maximum_exposure: number }[] }[] }
type Optimization = {
  seed: number; design: string; longest_combinatorial: number; shortest_pointwise_information: number | null
  shortest_robust_witness: number | null; shortest_observed_marginal_coverage: number | null; nominal_coverage: number
  alternatives: { items: number; minimum_bank_per_axis_at_current_cap: number; minimum_cap_at_current_bank: number | null }[]
  evaluated: { items: number; allocation_possible: boolean; pointwise_information_possible: boolean; robust_witness: boolean
    reserved_policy: { completed: number; marginal_coverage: Pair | null; rmse: Pair | null; maximum_exposure: number } | null }[]
  pareto_lengths: number[]
}
type Report = { design_feasibility: Feasibility[]; design_optimization: Optimization[]; mirt: { seed: number; calibration: MirtFit | null; abstention: string | null }[]; factorial: { models: FactorFit[] }; metric_comparison: GroupComparison[]; structural: StructuralTrial[]; cat: Scenario[] }

const format = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })
const strategies: Record<string, string> = {
  fixed_short: 'Fixa com 8 itens', fixed_full: 'Fixa com 16 itens', fisher: 'Informação de Fisher',
  variance: 'Redução de variância', information: 'Ganho esperado de informação',
  variance_robust: 'Redução de variância com prior robusto',
  variance_robust_randomesque: 'Prior robusto e seleção entre os três melhores',
  shadow: 'Forma sombra com admissão probabilística',
}
const factors: Record<string, string> = {
  efa_eixos_principais_varimax: 'EFA de eixos principais com Varimax',
  cfa_obliqua_sem_cargas_cruzadas: 'CFA oblíqua com estrutura simples',
  cfa_obliqua_com_cargas_cruzadas: 'CFA oblíqua com duas cargas cruzadas',
}
const scenarios: Record<string, string> = {
  normal_correlacionada: 'Normal correlacionada', caudas_ampliadas: 'Caudas ampliadas', media_deslocada: 'Média deslocada',
}
const banks: Record<string, string> = { centrado: "centrado", distribuido: "distribuído", baixa_discriminacao: "de baixa discriminação", banco_heterogeneo: "heterogêneo" }
const pair = (values: Pair, fmt = format) => values.map(fmt.format).join(' / ')
const value = (estimate: number | null) => estimate === null ? 'Indisponível' : format.format(estimate)

function MetricsLine({ name, metrics }: { name: string; metrics: Metrics }) {
  return <p><strong>{name}</strong> · {metrics.people} pessoas simuladas · {format.format(metrics.mean_items)} itens em média ·
    Viés {pair(metrics.bias)} · RMSE {pair(metrics.rmse)} · Cobertura marginal {pair(metrics.coverage90, percent)} ·
    Cobertura simultânea {percent.format(metrics.joint_bonferroni)} · Desvio-padrão posterior {pair(metrics.mean_sd)}</p>
}

const designs: Record<string, string> = {
  referencia: 'Banco de referência', dificuldades_centradas: 'Dificuldades centradas', discriminacao_baixa: 'Discriminação baixa',
  prior_restrito: 'Prior restrito', incerteza_nos_itens: 'Parâmetros de itens perturbados', eixo_com_poucos_itens: 'Eixo com poucos itens',
}
const feasibilityPolicies: Record<string, string> = { fixa: 'Fixa', fisher: 'Informação de Fisher', sombra_com_teto: 'Montagem sombra com teto' }

function FeasibilityCurves({ cases }: { cases: Feasibility[] }) {
  return <details className="card panel">
    <summary>Viabilidade e curvas por comprimento</summary>
    <p>Mesmas respostas potenciais por participante e cenário, com cotas iguais nos dois eixos. Cobertura e RMSE são calculados nas formas completas. O envelope de Fisher é local.</p>
    {cases.map((item) => <details key={item.design + ':' + item.seed}>
      <summary>{designs[item.design]} · semente {item.seed}</summary>
      <p>{item.cohort} pessoas simuladas · Banco por eixo {pair(item.bank_per_axis)} · Teto de {item.cap_per_item} usos por item na montagem sombra.</p>
      {item.curve.map((length) => <details key={length.items}>
        <summary>{length.items} itens · {length.exposure_content_possible ? 'Cotas e teto compatíveis' : 'Cotas e teto incompatíveis'}</summary>
        <p>Usos requeridos por eixo {length.capacity_needed_per_axis} · Capacidade por eixo {pair(length.exposure_capacity_per_axis)}.
          {!length.content_possible && ' As cotas já excedem o banco disponível para uma forma.'}</p>
        <ul>{length.local_information.map((point) => <li key={point.theta}>Habilidade {format.format(point.theta)} ·
          Informação máxima por eixo {point.information_by_axis ? pair(point.information_by_axis) : 'indisponível'} ·
          {point.fisher_target_possible ? ' Meta local possível' : ' Meta local incompatível com o envelope'}
        </li>)}</ul>
        <ul>{length.strategies.map((policy) => <li key={policy.policy}>{feasibilityPolicies[policy.policy]} ·
          {policy.completed} formas completas · {policy.incomplete} incompletas · Cobertura {policy.marginal_coverage ? pair(policy.marginal_coverage, percent) : 'indisponível'} ·
          RMSE {policy.rmse ? pair(policy.rmse) : 'indisponível'} · Cobertura das extremidades {policy.tail_coverage === null ? 'indisponível' : percent.format(policy.tail_coverage)}
          {' em '}{policy.tail_axes} medidas · Exposição máxima {percent.format(policy.maximum_exposure)}
        </li>)}</ul>
      </details>)}
    </details>)}
  </details>
}

function OptimizationCurves({ cases }: { cases: Optimization[] }) {
  const length = (count: number | null) => count === null ? 'Indisponível' : `${count} itens`
  return <details className="card panel">
    <summary>Reserva de cotas e fronteira de Pareto</summary>
    <p>A reserva protege as vagas restantes antes de cada escolha. A viabilidade das cotas, o envelope local de Fisher e a cobertura observada são verificações distintas.</p>
    {cases.map((item) => <details key={item.design + ':' + item.seed}>
      <summary>{designs[item.design]} · semente {item.seed}</summary>
      <dl>
        <dt>Maior comprimento com alocação possível</dt><dd>{length(item.longest_combinatorial)}</dd>
        <dt>Menor comprimento com suporte local de informação</dt><dd>{length(item.shortest_pointwise_information)}</dd>
        <dt>Menor comprimento com cota e limite robusto de informação por forma</dt><dd>{length(item.shortest_robust_witness)}</dd>
        <dt>Menor comprimento com cobertura marginal observada de {percent.format(item.nominal_coverage)} em ambos os eixos</dt>
        <dd>{length(item.shortest_observed_marginal_coverage)}</dd>
        <dt>Comprimentos na fronteira de Pareto</dt><dd>{item.pareto_lengths.join(', ') || 'Indisponíveis'}</dd>
      </dl>
      <ul>{item.alternatives.map((alternative) => <li key={alternative.items}>
        Forma de {alternative.items} itens · Manter o teto exigiria pelo menos {alternative.minimum_bank_per_axis_at_current_cap} itens por eixo.
        {' '}{alternative.minimum_cap_at_current_bank === null ? 'O banco atual não cobre a cota de uma forma.' :
          `Manter o banco exigiria teto de ${alternative.minimum_cap_at_current_bank} usos por item.`}
      </li>)}</ul>
      <details><summary>Resultados por comprimento</summary>
        <ul>{item.evaluated.filter((row) => row.allocation_possible).map((row) => <li key={row.items}>
          {row.items} itens · {row.reserved_policy?.completed} formas completas ·
          Cobertura {row.reserved_policy?.marginal_coverage ? pair(row.reserved_policy.marginal_coverage, percent) : 'indisponível'} ·
          RMSE {row.reserved_policy?.rmse ? pair(row.reserved_policy.rmse) : 'indisponível'}
          {' · Exposição máxima '}{row.reserved_policy ? percent.format(row.reserved_policy.maximum_exposure) : 'indisponível'}
        </li>)}</ul>
      </details>
    </details>)}
  </details>
}

export function MultidimensionalLab({ adaptiveOnly = false }: { adaptiveOnly?: boolean }) {
  const [report, setReport] = useState<Report>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setLoading(true)
    setError('')
    try { setReport(await api<Report>('/research/multidimensional-psychometrics-demo')) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Ensaio indisponível.') }
    finally { setLoading(false) }
  }
  return <section className="history multidimensional-lab">
    <h2>{adaptiveOnly ? 'Precisão adaptativa multidimensional' : 'Psicometria multidimensional sintética'}</h2>
    <p>Os ensaios usam duas dimensões e respostas geradas pelo simulador.</p>
    {!report && <button className="button secondary" disabled={loading} onClick={() => void load()}>
      Executar ensaios multidimensionais
    </button>}
    {loading && <p role="status">Calculando o relatório sintético.</p>}
    {error && <p className="alert" role="alert">{error}</p>}
    {report && <>
      {!adaptiveOnly && <>
        <h3>Calibração MIRT por verossimilhança marginal</h3>
        {report.mirt.map(({ seed, calibration: fit, abstention }) => <details className="card panel" key={seed}>
          <summary>Calibração MIRT · semente {seed}</summary>
          {fit ? <>
            <p>Correlação estimada {format.format(fit.model.rho)} · Erro quadrático médio das cargas {format.format(fit.loading_rmse)} ·
              Menor autovalor da informação {format.format(fit.smallest_information_eigenvalue)}</p>
            <p>Perda fora da amostra {format.format(fit.heldout_log_loss)} · Referência com cargas cruzadas fixadas em zero {value(fit.pure_reference_log_loss)}</p>
            <p>Maior alteração na escala dos parâmetros do ajuste · Grade {value(fit.grid_max_shift)} · Penalização {value(fit.penalty_max_shift)}</p>
            {fit.item_uncertainty ? <p>Desvio-padrão com itens fixos {pair(fit.item_uncertainty.conditional_sd)} ·
              Com incerteza dos itens {pair(fit.item_uncertainty.total_sd)} · Variância entre calibrações {pair(fit.item_uncertainty.between_variance)}</p>
              : <p>Abstenção na propagação da incerteza dos itens.</p>}
            <table className="ordinal-values">
              <caption>Interceptos e cargas estimadas</caption>
              <thead><tr><th scope="col">Item</th><th scope="col">Intercepto</th><th scope="col">Carga 1</th><th scope="col">Carga 2</th></tr></thead>
              <tbody>{fit.model.loadings.map((load, i) => <tr key={i}><th scope="row">{i + 1}</th><td>{format.format(fit.model.intercepts[i])}</td>
                <td>{format.format(load[0])}</td><td>{format.format(load[1])}</td></tr>)}</tbody>
            </table>
          </> : <p>Abstenção · {abstention?.replaceAll('_', ' ')}</p>}
        </details>)}
        <h3>Estrutura fatorial em dados contínuos</h3>
        {report.factorial.models.map((fit) => <details className="card panel" key={fit.model}>
          <summary>{factors[fit.model]}</summary>
          {fit.loadings ? <>
            <p>Resíduo de correlação fora da amostra {value(fit.holdout_residual)} · Correlação entre fatores {value(fit.factor_correlation)}</p>
            {fit.rotation_degrees !== null && <p>Rotação ortogonal de {format.format(fit.rotation_degrees)}°.</p>}
            <ol>{fit.loadings.map((load, i) => <li key={i}>Cargas {pair(load)}</li>)}</ol>
          </> : <p>Abstenção · {fit.abstention?.replaceAll('_', ' ')}</p>}
        </details>)}
        <details className="card panel">
          <summary>Comparação de cargas entre dois grupos</summary>
          <p>O ensaio fixa a escala dos fatores, usa a mesma estrutura nos dois grupos e compara resíduos em amostras independentes.</p>
          {report.metric_comparison.map((trial) => <div key={trial.seed + ':' + trial.simulated_loading_shift}>
            <p>Semente {trial.seed} · Mudança simulada {format.format(trial.simulated_loading_shift)} · Mudança estimada {value(trial.estimated_loading_shift)}</p>
            {trial.pooled_holdout_residual && trial.separate_holdout_residual
              ? <p>Resíduo com ajuste compartilhado {pair(trial.pooled_holdout_residual)} · Com ajustes separados {pair(trial.separate_holdout_residual)}</p>
              : <p>Abstenção · {trial.abstention?.replaceAll('_', ' ')}</p>}
          </div>)}
        </details>
        <details className="card panel">
          <summary>SEM estrutural com três fatores ancorados</summary>
          <p>Comparação de uma cadeia e um caminho direto em covariâncias fora da amostra. Os três fatores têm três indicadores cada no simulador.</p>
          {report.structural.map((trial) => <div key={trial.seed + ':' + trial.simulated_direct_path}>
            <p>Semente {trial.seed} · Caminho direto simulado {format.format(trial.simulated_direct_path)}</p>
            {trial.fit ? <p>Caminho direto estimado {format.format(trial.fit.paths[2])} · RMSE da cadeia {format.format(trial.fit.chain_holdout_rmse)}
              {' · RMSE com caminho direto '}{format.format(trial.fit.direct_holdout_rmse)}</p>
              : <p>Abstenção · {trial.abstention?.replaceAll('_', ' ')}</p>}
          </div>)}
        </details>
      </>}
      <h3>Comparação multidimensional de estratégias</h3>
      <FeasibilityCurves cases={report.design_feasibility} />
      <OptimizationCurves cases={report.design_optimization} />
      <p>Os valores separados por barra se referem aos dois eixos. As estratégias adaptativas exigem dois itens de cada grupo e testam a meta de desvio-padrão em ambos os eixos. A cobertura simultânea usa intervalos marginais de 95%.</p>
      {report.cat.map((trial) => <details className="card panel" key={trial.seed + ':' + trial.distribution + ':' + trial.points_per_axis}>
        <summary>{scenarios[trial.distribution]} · banco {banks[trial.bank]} · semente {trial.seed} · {trial.points_per_axis} pontos por eixo</summary>
        <p>Meta de desvio-padrão posterior por eixo {format.format(trial.target_sd_each_axis)}.</p>
        <AdaptiveContrasts rows={trial.paired} labels={strategies} />
        <AdaptiveTradeoffs data={trial.tradeoffs} labels={strategies} />
        {trial.strategies.map((item) => <details key={item.policy}>
          <summary>{strategies[item.policy]}</summary>
          <MetricsLine name="Amostra completa" metrics={item.all} />
          {item.central && <MetricsLine name="Centro" metrics={item.central} />}
          {item.tails && <MetricsLine name="Extremidades" metrics={item.tails} />}
          <p>Cobertura de conteúdo {percent.format(item.content_coverage)} · Exposição máxima de um item {percent.format(item.max_item_exposure)} ·
            Paradas por precisão {item.precision_stops} · Erro Monte Carlo da cobertura {pair(item.coverage_mc_se, percent)}</p>
          {item.policy === 'shadow' && <p>{format.format(item.mean_excluded_items)} itens excluídos em média · {item.shadow_infeasible} formas inviáveis</p>}
          {item.posterior_heavy_component !== null && <p>Peso posterior médio do componente de cauda pesada {percent.format(item.posterior_heavy_component)}.</p>}
        </details>)}
      </details>)}
    </>}
  </section>
}
