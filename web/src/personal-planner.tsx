import { useState, type FormEvent } from 'react'
import { send } from './api'

type Kind = 'autorreflexao' | 'observacao' | 'experimento'
type Coverage = { kind: Kind; completed: number; planned: number; stopped: number; notebook_entries: number }
interface Report {
  coverage: Coverage[]
  other_notebook_entries?: number
  focus: {
    node_id: string; links: number; distinct_records: number; methods: number; contexts: number
    contrary: number; inconclusive: number
  } | null
  candidate_indicators: { id: string; label: string }[]
  proposal: { kind: Kind; minutes: number; effort: number; rationale: string } | null
}
const names: Record<Kind, string> = { autorreflexao: 'Autorreflexão', observacao: 'Observação comportamental', experimento: 'Experimento' }
const rationales: Record<string, string> = {
  prioridade_declarada: 'Prioridade declarada', lacuna_de_evidencia: 'Área sem vínculos vigentes',
  interpretacao_em_aberto: 'Há registros contrários ou inconclusivos',
  baixa_diversidade_de_metodos: 'Poucos métodos registrados', baixa_diversidade_de_contextos: 'Poucos contextos registrados',
  historico_e_orcamento: 'Histórico e orçamento disponíveis',
}

export function PersonalPlanner({ propose, nodeId }: { propose?: (kind: Kind) => void; nodeId?: string }) {
  const [report, setReport] = useState<Report>()
  const [decision, setDecision] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function plan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setDecision('')
    setReport(undefined)
    setBusy(true)
    setError('')
    try {
      setReport(await send<Report>('/personal/planning', {
        priority: form.get('priority') || null,
        minutes: Number(form.get('minutes')),
        effort: Number(form.get('effort')),
        node_id: nodeId ?? null,
      }))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Planejamento indisponível.')
    } finally {
      setBusy(false)
    }
  }

  const proposal = report?.proposal
  return <details className="card panel">
    <summary>{nodeId ? "Planejar pelo dossiê" : "Planejamento individual pelo histórico"}</summary>
    <p>A proposta usa contagens de sessões e registros do caderno, além da prioridade, do tempo e do esforço que você declarar.</p>
    <form onSubmit={plan} onChange={() => { setReport(undefined); setDecision('') }}>
      <fieldset className="digital-fields" disabled={busy}>
        <legend>Preferências para a próxima sessão</legend>
        <label>Prioridade declarada<select name="priority" defaultValue="">
          <option value="">Sem prioridade</option>
          {Object.entries(names).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label>Minutos disponíveis<input name="minutes" type="number" min={1} max={120} defaultValue={12} required /></label>
        <label>Limite de esforço<input name="effort" type="number" min={1} max={10} defaultValue={3} required /></label>
        <button className="button secondary">Propor etapa</button>
      </fieldset>
    </form>
    {error && <p className="alert" role="alert">{error}</p>}
    {report && <div aria-live="polite">
      {report.focus && <>
        <p>Vínculos vigentes {report.focus.links} · Registros distintos {report.focus.distinct_records} · Métodos {report.focus.methods} · Contextos informados {report.focus.contexts}</p>
        <p>Vínculos contrários {report.focus.contrary} · Vínculos inconclusivos {report.focus.inconclusive}. A independência dos registros permanece indeterminada.</p>
      </>}
      <p>O ganho de informação individual permanece indeterminado.</p>
      {report.candidate_indicators.length > 0 && <p>Indicadores candidatos no Atlas · {report.candidate_indicators.map((item) => item.label).join(' · ')}</p>}
      <ul>{report.coverage.map((row) => <li key={row.kind}>
        {names[row.kind]} · {row.completed} concluída(s) · {row.planned} em curso · {row.stopped} recusada(s) ou interrompida(s)
        {' · '}{row.notebook_entries} {row.notebook_entries === 1 ? 'registro' : 'registros'} de caderno
      </li>)}</ul>
      {Boolean(report.other_notebook_entries) && <p>
        {report.other_notebook_entries} {report.other_notebook_entries === 1 ? 'registro' : 'registros'} fora dos tipos utilizados na proposta.
      </p>}
      {proposal ? <>
        <p>Proposta · {names[proposal.kind]} · {proposal.minutes} min · esforço {proposal.effort}
          {' · '}{rationales[proposal.rationale]}</p>
        <p>Atividades já planejadas e sessões fora dos limites ficam de fora. Você pode recusar ou interromper uma sessão.</p>
        {decision ? <p>{decision}</p> : <div className="actions">
          {propose
            ? <button className="button" onClick={() => { propose(proposal.kind); setDecision('Tipo de sessão preenchido. Confirme o agendamento no formulário.') }}>Preparar sessão</button>
            : <a className="button" href="#pesquisa-pessoal">Abrir planejamento no caderno</a>}
          <button className="button secondary" onClick={() => setDecision('Proposta recusada.')}>Recusar proposta</button>
        </div>}
      </> : <p>Plano em abstenção. O histórico e os limites atuais não indicam uma sessão elegível.</p>}
    </div>}
  </details>
}
