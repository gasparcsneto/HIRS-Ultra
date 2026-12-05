import { useEffect, useState } from 'react'
import { api } from './api'

interface Scenario {
  id: string
  budget_minutes: number
  max_effort: number
  priorities: [number, number]
  selected: string[]
  minutes: number
  effort: number
  expected_gain_nats: number
  utility: number
  posterior_variance: [number, number]
}

interface Report {
  version: string
  prior_variance: [number, number]
  scenarios: Scenario[]
  activities: { id: string; category: string; minutes: number; effort: number; authorized: boolean; available: boolean }[]
}

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const labels: Record<string, string> = {
  preferencia_a: 'Priorizar sinal A', preferencia_b: 'Priorizar sinal B', tempo_insuficiente: 'Tempo insuficiente',
  registro_contextual: 'Registro contextual', observacao_repetida: 'Observação repetida',
  alternancia_sintetica: 'Experimento de alternância', instrumento_restrito: 'Teste privativo simulado',
  instrumento_indisponivel: 'Instrumento de pesquisa indisponível',
}

export function AdaptivePlanning() {
  const [report, setReport] = useState<Report>()
  const [choice, setChoice] = useState('preferencia_a')
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    api<Report>('/research/asie-demo', { signal: controller.signal }).then(setReport).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Ensaio indisponível.')
    })
    return () => controller.abort()
  }, [])
  const active = report?.scenarios.find(({ id }) => id === choice)
  return <>
    <div className="heading">
      <h1>Planejamento adaptativo</h1>
      <p>Explore como prioridades e restrições mudam a escolha de atividades em um ensaio sintético do ASIE.</p>
    </div>
    {error && <p role="alert" className="alert">{error}</p>}
    {!report && !error && <p role="status">Carregando ensaio…</p>}
    {report && active && <>
      <section className="card panel">
        <h2>Cenário sintético</h2>
        <label>Preferência e orçamento <select value={choice} onChange={(event) => setChoice(event.target.value)}>
          {report.scenarios.map(({ id }) => <option key={id} value={id}>{labels[id]}</option>)}
        </select></label>
        <p>Disponíveis até {active.budget_minutes} minutos e {active.max_effort} unidades de esforço.</p>
        <div aria-live="polite">
          {active.selected.length > 0 ? <ul>{active.selected.map((id) => <li key={id}>{labels[id]}</li>)}</ul>
            : <p>Abstenção. Nenhuma atividade elegível cabe no orçamento com utilidade positiva.</p>}
          <p>Ganho de informação esperado {number.format(active.expected_gain_nats)} nats · Utilidade {number.format(active.utility)} · Tempo {active.minutes} min</p>
          <p>Variâncias previstas dos sinais A e B · {active.posterior_variance.map(number.format).join(' e ')}</p>
        </div>
      </section>
      <section className="history">
        <h2>Atividades do ensaio</h2>
        <p>As estimativas usam dados e parâmetros simulados. O ensaio planeja atividades, sem selecionar itens de testes ou emitir escores.</p>
        <ul>{report.activities.map((activity) => <li key={activity.id}>
          {labels[activity.id]} · {activity.minutes} min · esforço {activity.effort}
          {!activity.authorized ? ' · Aplicação bloqueada' : !activity.available ? ' · Indisponível' : ' · Elegível na simulação'}
        </li>)}</ul>
      </section>
    </>}
  </>
}
