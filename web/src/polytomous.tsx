import { useState } from 'react'
import { api } from './api'
import { AdaptiveContrasts, AdaptiveTradeoffs, type AdaptiveContrast, type Tradeoffs } from './adaptive-contrasts'

type Item = { family: string; slope: number; steps: number[] }
type Curve = { theta: number; probabilities: number[]; information: number }
type Calibration = {
  seed: number; simulated: Item; estimated: Item | null; iterations: number | null; abstention: string | null
  validation_log_loss: number | null; reference_log_loss: number; curve: Curve[]; observed_category_counts: number[]
}
type Region = { people: number; coverage90: number | null; rmse: number | null }
type Comparison = {
  strategy: string; mean_items: number; rmse: number; coverage90: number; content_coverage: number; precision_stops: number
  shadow_infeasible: number; mean_excluded_items: number
  bias: number; max_item_exposure: number; central: Region; tails: Region
  example: {
    trace: { item: number; content: number; response: number; posterior_sd: number }[]
    estimate: number; posterior_sd: number; interval90: number[]; information_at_estimate: number
    measurement_se: number; covered: number; stopping: string
  }
}
type Trial = { seed: number; people: number; strategies: Comparison[]; paired: AdaptiveContrast[]; tradeoffs: Tradeoffs; distribution: string; weak_bank: boolean }
type Report = {
  calibrations: Calibration[]; cat: Trial[]; cat_stress: Trial[]; target_posterior_sd: number
}
const format = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })
const strategies: Record<string, string> = {
  fixed_short: 'Fixa com 6 itens', fixed_full: 'Fixa com 15 itens',
  fisher: 'Adaptativa por informação de Fisher', posterior_reduction: 'Adaptativa por redução de variância',
  robust_reduction: 'Redução de variância com prior robusto',
  robust_randomesque: 'Prior robusto e seleção entre os três melhores',
  shadow: 'Forma sombra com admissão probabilística',
}
const families: Record<string, string> = {
  grm: 'Modelo de respostas graduadas (GRM)', pcm: 'Modelo de crédito parcial (PCM)',
  gpcm: 'Modelo de crédito parcial generalizado (GPCM)',
}
const colours = ['#234d78', '#8c4b18', '#1c6854']

function CategoryCurves({ curve }: { curve: Curve[] }) {
  const points = (category: number) => curve.map((row) =>
    `${24 + (row.theta + 4) * 32},${144 - row.probabilities[category] * 120}`).join(' ')
  return <figure className="ordinal-curves">
    <svg role="img" aria-label="Probabilidade das categorias em função da habilidade de menos quatro a quatro"
      viewBox="0 0 304 181" width="380" height="226">
      <path d="M24 24 V144 H280" stroke="currentColor" fill="none" />
      <text x="9" y="29">1</text><text x="9" y="148">0</text>
      <text x="18" y="162">−4</text><text x="149" y="162">0</text><text x="276" y="162">4</text>
      <text x="122" y="179">Habilidade</text>
      {colours.map((colour, category) => <polyline key={colour} points={points(category)}
        stroke={colour} strokeWidth="2.5" fill="none" strokeDasharray={['', '5 3', '2 3'][category]} />)}
    </svg>
    <figcaption>Categoria 0, linha contínua · Categoria 1, tracejada · Categoria 2, pontilhada</figcaption>
  </figure>
}

export function PolytomousLab({ adaptiveOnly = false }: { adaptiveOnly?: boolean }) {
  const [report, setReport] = useState<Report>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setBusy(true)
    setError('')
    try { setReport(await api<Report>('/research/polytomous-demo')) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Ensaio indisponível.') }
    finally { setBusy(false) }
  }
  return <section className="history" id={adaptiveOnly ? 'cat-sintetico' : 'psicometria-politomica'}>
    <h2>{adaptiveOnly ? 'Comparação de testagem adaptativa sintética' : 'Psicometria politômica e testagem adaptativa sintética'}</h2>
    <p>O ensaio usa apenas respostas geradas pelo simulador. As estratégias usam o mesmo banco sintético e as mesmas pessoas simuladas.</p>
    {!report && <button className="button secondary" disabled={busy} onClick={() => void load()}>
      {adaptiveOnly ? 'Executar comparação adaptativa sintética' : 'Executar ensaio politômico'}
    </button>}
    {busy && <p role="status">Simulação em andamento.</p>}
    {error && <p className="alert" role="alert">{error}</p>}
    {report && <div className="card panel">
      {!adaptiveOnly && <>
        <h3>Calibração com habilidade conhecida no treino</h3>
        {report.calibrations.map((row) => <details key={row.simulated.family + row.seed}>
          <summary>{families[row.simulated.family]} · Semente {row.seed}</summary>
          {row.estimated ? <>
            <p>Discriminação {format.format(row.estimated.slope)} · Limiares {row.estimated.steps.map(format.format).join(' e ')} · {row.iterations} iterações</p>
            <p>Perda logarítmica fora da amostra de {format.format(row.validation_log_loss!)} · Referência {format.format(row.reference_log_loss)}</p>
            <CategoryCurves curve={row.curve} />
            <p>Contagens por categoria de treino · {row.observed_category_counts.join(' / ')}</p>
            <table className="ordinal-values">
              <caption>Probabilidades e informação do item em três pontos</caption>
              <thead><tr><th scope="col">Habilidade</th><th scope="col">P(0)</th><th scope="col">P(1)</th><th scope="col">P(2)</th><th scope="col">Informação</th></tr></thead>
              <tbody>{row.curve.filter(({ theta }) => [-2, 0, 2].includes(theta)).map(({ theta, probabilities, information }) => (
                <tr key={theta}><th scope="row">{theta}</th>{probabilities.map((p, i) => <td key={i}>{format.format(p)}</td>)}<td>{format.format(information)}</td></tr>
              ))}</tbody>
            </table>
          </> : <p>Abstenção na calibração · {row.abstention?.replaceAll('_', ' ')}</p>}
        </details>)}
      </>}
      <h3>Baterias fixas e adaptativas</h3>
      <p>As estratégias adaptativas param após pelo menos quatro itens, cobertura dos três grupos e desvio-padrão posterior de até {format.format(report.target_posterior_sd)}, ou ao atingir 12 itens.</p>
      {[...report.cat, ...report.cat_stress].map((trial) => <details key={trial.seed}>
        <summary>Simulação com {trial.people} pessoas · Semente {trial.seed}
          {trial.distribution === 'caudas_ampliadas' && ' · Caudas ampliadas'}
          {trial.distribution === 'media_deslocada' && ' · Média deslocada'}
          {trial.weak_bank && ' · Banco de baixa discriminação'}</summary>
        <AdaptiveContrasts rows={trial.paired} labels={strategies} />
        <AdaptiveTradeoffs data={trial.tradeoffs} labels={strategies} />
        <ul>{trial.strategies.map((result) => <li key={result.strategy}>
          <strong>{strategies[result.strategy]}</strong>
          <p>{format.format(result.mean_items)} itens em média · RMSE {format.format(result.rmse)} · Cobertura do intervalo de 90% {percent.format(result.coverage90)} · Cobertura de conteúdo {percent.format(result.content_coverage)}</p>
          <p>Viés {format.format(result.bias)} · Maior exposição de um item {percent.format(result.max_item_exposure)}</p>
          {result.strategy === 'shadow' && <p>{format.format(result.mean_excluded_items)} itens excluídos em média · {result.shadow_infeasible} formas inviáveis</p>}
          {([['Centro', result.central], ['Extremidades', result.tails]] as const).map(([label, region]) => region.coverage90 !== null && <p key={label}>
            {label} · {region.people} pessoas · Cobertura {percent.format(region.coverage90)} · RMSE {format.format(region.rmse!)}
          </p>)}
          <details><summary>Trajetória de uma pessoa sintética</summary>
            <p>Habilidade estimada {format.format(result.example.estimate)} · Desvio-padrão posterior {format.format(result.example.posterior_sd)} · Informação do teste {format.format(result.example.information_at_estimate)} · Erro-padrão de medição {format.format(result.example.measurement_se)}</p>
            <ol>{result.example.trace.map((row) => <li key={row.item}>
              Item {row.item} · Grupo {row.content} · Resposta {row.response} · Desvio-padrão posterior {format.format(row.posterior_sd)}
            </li>)}</ol>
          </details>
        </li>)}</ul>
      </details>)}
    </div>}
  </section>
}
