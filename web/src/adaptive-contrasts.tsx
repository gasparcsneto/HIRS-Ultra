type Difference = { mean: number; mc_se: number | null }
type Region = {
  people: number; coverage: Difference[]; squared_error: Difference[]; items: Difference; content: Difference
}
export type AdaptiveContrast = {
  candidate: string; reference: string; all: Region | null; central: Region | null; tails: Region | null
  max_exposure_difference: number
}

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, signDisplay: 'exceptZero' })
const se = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

const show = (metric: Difference, scale = 1) => {
  const summary = number.format(metric.mean * scale)
  return metric.mc_se === null ? summary : `${summary} (EP ${se.format(metric.mc_se * scale)})`
}

export function AdaptiveContrasts({ rows, labels }: { rows: AdaptiveContrast[]; labels: Record<string, string> }) {
  return <details className="panel">
    <summary>Comparações pareadas entre estratégias</summary>
    <p>Os contrastes subtraem a estratégia de referência da estratégia avaliada sobre as mesmas pessoas e respostas potenciais.
      EP é o erro-padrão Monte Carlo da diferença. Cobertura e exposição estão em pontos percentuais.</p>
    {rows.map((row) => <details key={row.candidate + row.reference}>
      <summary>{labels[row.candidate]} em relação a {labels[row.reference]}</summary>
      <p>Exposição máxima {number.format(row.max_exposure_difference * 100)} p.p.</p>
      {([['Todos', row.all], ['Centro', row.central], ['Extremidades', row.tails]] as const)
        .map(([name, region]) => region && <p key={name}>
          <strong>{name}</strong> · {region.people} pessoas · {show(region.items)} itens · Cobertura {region.coverage.map((value) => show(value, 100)).join(' / ')} p.p.
          {' · '}Erro quadrático {region.squared_error.map((value) => show(value)).join(' / ')} · Cobertura de conteúdo {show(region.content, 100)} p.p.
        </p>)}
    </details>)}
  </details>
}

type Point = {
  strategy: string; minimum_marginal_coverage: number; minimum_tail_coverage: number | null; tail_people: number
  content_coverage: number; maximum_exposure: number; mean_items: number; mean_squared_error: number
  mean_posterior_variance: number; nondominated: boolean; meets_nominal: boolean
}
export type Tradeoffs = { nominal_coverage: number; points: Point[] }

export function AdaptiveTradeoffs({ data, labels }: { data: Tradeoffs; labels: Record<string, string> }) {
  const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })
  const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
  return <details className="panel">
    <summary>Compromissos entre esforço, exposição e cobertura</summary>
    <p>A fronteira reúne estratégias que não foram superadas simultaneamente em todos os critérios neste ensaio.
      A verificação da meta exige {percent.format(data.nominal_coverage)} de cobertura marginal e nas extremidades, em cada eixo, e cobertura completa de conteúdo.</p>
    <ul>{data.points.map((point) => <li key={point.strategy}>
      <strong>{labels[point.strategy]} · {point.nondominated ? 'Na fronteira observada' : 'Superada por outra estratégia'}</strong>
      <p>{point.meets_nominal ? 'Atingiu os limiares descritivos neste cenário' : 'Limiares descritivos insuficientes neste cenário'}.</p>
      <p>Cobertura mínima marginal {percent.format(point.minimum_marginal_coverage)} · Extremidades {point.minimum_tail_coverage === null
        ? 'sem suporte' : percent.format(point.minimum_tail_coverage)} ({point.tail_people} pessoas) · Conteúdo {percent.format(point.content_coverage)}.</p>
      <p>Exposição máxima {percent.format(point.maximum_exposure)} · {decimal.format(point.mean_items)} itens · Erro quadrático médio {decimal.format(point.mean_squared_error)}
        {' · '}Variância posterior média {decimal.format(point.mean_posterior_variance)}.</p>
    </li>)}</ul>
  </details>
}
