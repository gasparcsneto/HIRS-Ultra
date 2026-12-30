import { MultidimensionalLab } from './multidimensional-lab'
import { PolytomousLab } from './polytomous'
import { useEffect, useState } from 'react'
import { api } from './api'
import { MultivariateExperiment } from './multivariate'
import { MultilevelExperiment } from './multilevel'
import { CalibrationExperiment } from './calibration'
import { ContextTransitionExperiment } from './context-transition'
import { IntegratedModel } from './integrated-model'
import { PsychometricLab } from "./hpcl"
import { LoadingComparison } from "./loading-comparison"

interface Window {
  start: number
  end_exclusive: number
  eligible_pairs: number
}

interface DchimReport {
  protocol_version: string
  provenance: {
    fixture_id: string
    fixture_version: string
    source: string
    seed: number
    known_noise_sd: number
    explicitly_missing: number
  }
  training: Window
  holdout: Window
  interval_level: number
  models: ModelResult[]
  stability: {
    holdout: Window
    models: ({ id: string } & (
      | { status: 'avaliado'; metrics: Metrics }
      | { status: 'abstencao'; reason: string }
    ))[]
  }[]
}

type Metrics = { rmse: number; mean_log_predictive_density: number; coverage: number }

type ModelResult = { id: string; version: string } & (
  | { status: 'abstencao'; reason: string }
  | {
    status: 'avaliado'
    fit: {
      metrics: Metrics
      last_forecast: { tick: number; observed: number; mean: number; lower: number; upper: number }
      diagnostics: {
        kind: 'gaussian_linear'
        coefficients: { id: string; mean: number; lower: number; upper: number; prior_precision: number }[]
        lag_scaling: { mean: number; sd: number } | null
        design_singular_ratio: number
        posterior_predictive_check: {
          draws: number
          seed: number
          fraction_replicated_at_least_observed: number
        }
      }
    }
  }
)

const modelNames: Record<string, string> = {
  media_gaussiana: 'Média gaussiana',
  contexto_gaussiano: 'Contexto gaussiano',
  contexto_defasagem_gaussianos: 'Contexto e defasagem',
}
const coefficients: Record<string, string> = {
  intercepto: 'Intercepto',
  contexto: 'Contexto',
  defasagem_padronizada: 'Defasagem padronizada',
}
const reasons: Record<string, string> = {
  treino_insuficiente: 'Pares de treino insuficientes.',
  avaliacao_insuficiente: 'Pares de avaliação insuficientes.',
  contexto_sem_suporte: 'Um dos contextos tem poucas observações de treino.',
  defasagem_sem_variacao: 'A observação anterior não tem variação suficiente.',
  desenho_sem_posto_util: 'As variáveis do desenho são indistinguíveis ou quase colineares.',
  falha_numerica: 'O ajuste apresentou falha numérica.',
}
const numeric = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })

interface StateSpaceReport {
  protocol_version: string
  source: string
  seed: number
  parameters: {
    reference: number
    context_effect: number
    persistence: number
    process_sd: number
    measurement_sd: number
  }
  holdout_start: number
  holdout_end_exclusive: number
  observed: number
  reference: Metrics
  filter: Metrics
  state_rmse: number
}

function StateSpaceComparison() {
  const [data, setData] = useState<StateSpaceReport>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function calculate() {
    setBusy(true)
    setError('')
    try {
      setData(await api<StateSpaceReport>('/research/state-space-demo'))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Experimento indisponível.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="history">
      <h2>Espaço de estados sintético</h2>
      <p className="comparison-note">Compare uma referência contextual sem memória com um filtro de estados transitórios. Os parâmetros são conhecidos pelo gerador.</p>
      {!data && <button className="button secondary" disabled={busy} onClick={calculate}>Consultar experimento de estados</button>}
      {error && <p className="alert" role="alert">{error}</p>}
      {data && <div className="card panel">
        <p>Instantes {data.holdout_start} a {data.holdout_end_exclusive - 1} · {data.observed} medidas observadas</p>
        <dl>
          <dt>Referência contextual</dt><dd><MetricLine metrics={data.reference} /></dd>
          <dt>Filtro de estados</dt><dd><MetricLine metrics={data.filter} /></dd>
          <dt>Erro do estado simulado</dt><dd>RMSE {numeric.format(data.state_rmse)}</dd>
          <dt>Origem</dt><dd>{data.source} · Protocolo {data.protocol_version} · Semente {data.seed}</dd>
        </dl>
        <details>
          <summary>Parâmetros do gerador</summary>
          <dl>
            <dt>Referência estável</dt><dd>{numeric.format(data.parameters.reference)}</dd>
            <dt>Contexto</dt><dd>{numeric.format(data.parameters.context_effect)}</dd>
            <dt>Persistência</dt><dd>{numeric.format(data.parameters.persistence)}</dd>
            <dt>Desvio do processo</dt><dd>{numeric.format(data.parameters.process_sd)}</dd>
            <dt>Desvio de medida</dt><dd>{numeric.format(data.parameters.measurement_sd)}</dd>
          </dl>
        </details>
      </div>}
    </section>
  )
}

type EstimateInterval = { mean: number; lower: number; upper: number }
interface EstimatedReport {
  seed: number
  train_end_exclusive: number
  holdout_end_exclusive: number
  result: { status: 'abstencao'; reason: string }
    | { status: 'avaliado'; estimate: {
        persistence: EstimateInterval
        process_sd: EstimateInterval
        measurement_sd: EstimateInterval
        observed: number
        reference: Metrics
        dynamic: Metrics
      } }
}

function EstimatedStates() {
  const [report, setReport] = useState<EstimatedReport>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    setBusy(true)
    setError('')
    try {
      setReport(await api<EstimatedReport>('/research/estimated-state-demo'))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Experimento indisponível.')
    } finally {
      setBusy(false)
    }
  }
  const result = report?.result
  const labels = {
    persistence: 'Persistência temporal',
    process_sd: 'Desvio do processo',
    measurement_sd: 'Desvio da medida',
  } as const

  return <section className="history">
    <h2>Estimação da dinâmica</h2>
    <p className="comparison-note">O experimento estima persistência e separa as duas fontes de ruído usando uma série sintética. O efeito contextual continua fixado.</p>
    {!report && <button className="button secondary" disabled={busy} onClick={load}>Consultar ajuste bayesiano</button>}
    {error && <p className="alert" role="alert">{error}</p>}
    {report && <div className="card panel">
      <p>Avaliação entre {report.train_end_exclusive} e {report.holdout_end_exclusive - 1} · Semente {report.seed}</p>
      {result?.status === 'abstencao' && <p role="status">Abstenção. {result.reason === 'dinamica_nao_identificavel'
        ? 'A série não distingue adequadamente a dinâmica e o erro.'
        : 'O suporte temporal é insuficiente.'}</p>}
      {result?.status === 'avaliado' && <>
        <h3>Parâmetros estimados e intervalos de 90%</h3>
        <dl>{Object.entries(labels).map(([key, label]) => {
          const interval = result.estimate[key as keyof typeof labels]
          return <div className="parameter-row" key={key}><dt>{label}</dt>
            <dd>{numeric.format(interval.mean)} [{numeric.format(interval.lower)}, {numeric.format(interval.upper)}]</dd></div>
        })}</dl>
        <h3>Previsão fora da amostra</h3>
        <p>{result.estimate.observed} medidas avaliadas. A cobertura usa um intervalo aproximado de 90%.</p>
        <dl>
          <dt>Referência sem memória</dt><dd><MetricLine metrics={result.estimate.reference} /></dd>
          <dt>Modelo com dinâmica estimada</dt><dd><MetricLine metrics={result.estimate.dynamic} /></dd>
        </dl>
      </>}
    </div>}
  </section>
}

function MetricLine({ metrics }: { metrics: Metrics }) {
  return <>RMSE {numeric.format(metrics.rmse)} · Log densidade {numeric.format(metrics.mean_log_predictive_density)} · Cobertura {percent.format(metrics.coverage)}</>
}

function ModelCard({ model, level }: { model: ModelResult; level: number }) {
  const name = modelNames[model.id] ?? model.id
  if (model.status === 'abstencao') {
    return <article className="card panel"><h3>{name}</h3><p>Abstenção. {reasons[model.reason] ?? model.reason}</p></article>
  }
  const { fit } = model
  const forecast = fit.last_forecast
  const diagnostics = fit.diagnostics
  return (
    <article className="card panel">
      <h3>{name}</h3>
      <dl>
        <dt>RMSE</dt><dd>{numeric.format(fit.metrics.rmse)}</dd>
        <dt>Log densidade média</dt><dd>{numeric.format(fit.metrics.mean_log_predictive_density)}</dd>
        <dt>Cobertura do intervalo de {percent.format(level)}</dt><dd>{percent.format(fit.metrics.coverage)}</dd>
      </dl>
      <details>
        <summary>Parâmetros e diagnóstico</summary>
        <p>Versão {model.version} · Razão entre os valores singulares extremos {numeric.format(diagnostics.design_singular_ratio)}</p>
        <ul className="model-coefficients">{diagnostics.coefficients.map((coefficient) => (
          <li key={coefficient.id}>
            <strong>{coefficients[coefficient.id] ?? coefficient.id}</strong>{' '}
            {numeric.format(coefficient.mean)}, intervalo de {percent.format(level)} [{numeric.format(coefficient.lower)}, {numeric.format(coefficient.upper)}].
            {' '}Precisão da prior {numeric.format(coefficient.prior_precision)}.
          </li>
        ))}</ul>
        {diagnostics.lag_scaling && <p>Escala da defasagem no treino. Média {numeric.format(diagnostics.lag_scaling.mean)} · Desvio {numeric.format(diagnostics.lag_scaling.sd)}</p>}
        <p>No instante {forecast.tick}, o valor observado foi {numeric.format(forecast.observed)}. A previsão foi {numeric.format(forecast.mean)}, com intervalo preditivo de {percent.format(level)} [{numeric.format(forecast.lower)}, {numeric.format(forecast.upper)}].</p>
        <p>Em {percent.format(diagnostics.posterior_predictive_check.fraction_replicated_at_least_observed)} das réplicas, a discrepância de resíduos no treino atingiu ou superou a observada.
          {' '}{diagnostics.posterior_predictive_check.draws} sorteios, semente {diagnostics.posterior_predictive_check.seed}.</p>
      </details>
    </article>
  )
}

export function DchimComparison() {
  const [report, setReport] = useState<DchimReport>()
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    api<DchimReport>('/research/dchim-demo', { signal: controller.signal }).then(setReport).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Comparação indisponível.')
    })
    return () => controller.abort()
  }, [])

  return (
    <>
      <div className="heading">
        <h1>Comparação de modelos</h1>
        <p>O DPE prepara a série digital sintética. O DCHIM compara previsões de um passo em um trecho posterior ao treino.</p>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {!report && !error && <p role="status">Carregando comparação…</p>}
      {report && <>
        <section className="card panel">
          <h2>Série sintética</h2>
          <p>Os modelos usam os mesmos pares de observações consecutivas. A avaliação resume o desempenho nesta simulação.</p>
          <dl>
            <dt>Treino</dt><dd>{report.training.eligible_pairs} pares entre os instantes {report.training.start} e {report.training.end_exclusive - 1}</dd>
            <dt>Avaliação temporal</dt><dd>{report.holdout.eligible_pairs} pares entre os instantes {report.holdout.start} e {report.holdout.end_exclusive - 1}</dd>
            <dt>Observações ausentes</dt><dd>{report.provenance.explicitly_missing}</dd>
            <dt>Proveniência</dt><dd>{report.provenance.fixture_id} v{report.provenance.fixture_version} · Protocolo v{report.protocol_version} · Semente {report.provenance.seed} · Desvio conhecido {numeric.format(report.provenance.known_noise_sd)} · {report.provenance.source}</dd>
          </dl>
        </section>
        <section className="history">
          <h2>Resultados fora do treino</h2>
          <p className="comparison-note">RMSE menor indica menor erro. Log densidade maior indica melhor previsão probabilística. Compare a cobertura observada com o nível de {percent.format(report.interval_level)}.</p>
          {report.models.map((model) => <ModelCard key={model.id} model={model} level={report.interval_level} />)}
        </section>
        <section className="history">
          <h2>Estabilidade preditiva</h2>
          <p className="comparison-note">Janelas anteriores ao teste final. Cada janela ajusta novamente os modelos usando somente os instantes anteriores a ela.</p>
          {report.stability.map(({ holdout, models }) => (
            <details className="card panel" key={holdout.start}>
              <summary>Instantes {holdout.start} a {holdout.end_exclusive - 1} · {holdout.eligible_pairs} pares</summary>
              <ul className="model-coefficients">{models.map((model) => <li key={model.id}>
                <strong>{modelNames[model.id] ?? model.id}. </strong>
                {model.status === 'avaliado'
                  ? <MetricLine metrics={model.metrics} />
                  : <>Abstenção. {reasons[model.reason] ?? model.reason}</>}
              </li>)}</ul>
            </details>
          ))}
        </section>
      </>}
      <StateSpaceComparison />
      <EstimatedStates />
      <MultivariateExperiment />
      <MultilevelExperiment />
      <CalibrationExperiment />
      <ContextTransitionExperiment />
      <IntegratedModel />
      <LoadingComparison />
      <PsychometricLab />
      <PolytomousLab />
      <MultidimensionalLab />
    </>
  )
}
