import { useState, type FormEvent } from 'react'
import { api, send } from './api'

const types = {
  autorreflexao: 'Autorreflexão',
  observacao: 'Observação comportamental',
  experimento: 'Experimento',
  avaliacao: 'Avaliação psicométrica',
  hipotese: 'Hipótese científica',
}

export interface SessionPlan {
  id: string
  kind: keyof typeof types
  title: string
  planned_for: string | null
  status: 'planejada' | 'encerrada' | 'aguarda_autorizacao'
  created_at: string
}
const status = { planejada: 'Planejada', encerrada: 'Encerrada', aguarda_autorizacao: 'Aguarda autorização de aplicação' }

export function ResearchSessions({ plans, canWrite, refresh }: {
  plans: SessionPlan[]
  canWrite: boolean
  refresh: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar a sessão.')
    } finally {
      setBusy(false)
    }
  }
  function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    void run(async () => {
      await send('/personal/sessions', {
        id: crypto.randomUUID(), title: values.get('title'), kind: values.get('kind'),
        planned_for: values.get('planned_for') || null,
      })
      form.reset()
    })
  }
  return <section className="history">
    <h2>Sessões e progresso</h2>
    <p>{plans.filter((plan) => plan.status === 'encerrada').length} encerradas · {plans.filter((plan) => plan.status === 'planejada').length} planejadas · {plans.filter((plan) => plan.status === 'aguarda_autorizacao').length} aguardando autorização</p>
    {error && <p role="alert" className="alert">{error}</p>}
    {canWrite && <form className="card panel" onSubmit={schedule}>
      <fieldset className="digital-fields" disabled={busy}>
        <legend>Planejar investigação</legend>
        <label>Título da sessão<input name="title" maxLength={120} required /></label>
        <label>Tipo de sessão<select name="kind">{Object.entries(types).map(([key, label]) =>
          <option value={key} key={key}>{label}</option>
        )}</select></label>
        <label>Data planejada<input name="planned_for" type="date" /></label>
        <p>Planejar uma avaliação registra a intenção. A aplicação depende de autorização.</p>
        <button className="button">Planejar sessão</button>
      </fieldset>
    </form>}
    {plans.map((plan) => <article className="card panel" key={plan.id}>
      <h3>{plan.title}</h3>
      <p>{types[plan.kind]} · {status[plan.status]}{plan.planned_for && ' · ' + plan.planned_for}</p>
      <div className="actions">
        {canWrite && plan.status === 'planejada' && <button className="button secondary" disabled={busy}
          onClick={() => void run(async () => { await send('/personal/sessions/' + plan.id + '/close', {}) })}>Encerrar sessão</button>}
        <button className="button secondary" disabled={busy} onClick={() => {
          if (window.confirm('Excluir esta sessão do histórico?')) {
            void run(async () => { await api('/personal/sessions/' + plan.id, { method: 'DELETE' }) })
          }
        }}>Excluir sessão</button>
      </div>
    </article>)}
  </section>
}
