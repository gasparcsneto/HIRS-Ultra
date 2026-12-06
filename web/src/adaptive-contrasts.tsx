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
