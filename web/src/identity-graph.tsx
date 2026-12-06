import { useState, type FormEvent } from 'react'
import { api, type Foundation } from './api'

interface NodeRef { id: string; version: number }

interface Snapshot {
  release: string
  source: string
  at: number
  known_at: number
  edges: {
    id: string
    revision: number
    from: NodeRef
    to: NodeRef
    recorded_at: number
  }[]
}

export function IdentityGraph({ nodes }: { nodes: Foundation['ontology']['nodes'] }) {
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function query(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = new FormData(event.currentTarget)
    const query = new URLSearchParams({ at: String(body.get('at')), known_at: String(body.get('known_at')) })
    setLoading(true)
    setError('')
    setSnapshot(undefined)
    try {
      setSnapshot(await api<Snapshot>('/research/identity-graph?' + query))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível consultar o grafo.')
    } finally {
      setLoading(false)
    }
  }

  function label(ref: NodeRef) {
    return nodes.find(({ id, version }) => id === ref.id && version === ref.version)?.label ?? ref.id
  }

  return (
    <details className="card panel graph-panel">
      <summary>Grafo temporal sintético</summary>
      <p>Consulte quais anotações estavam vigentes e quais delas já eram conhecidas no recorte selecionado.</p>
      <form onSubmit={query} className="graph-query">
        <label>Instante de vigência<input name="at" type="number" min="0" max="359" step="1" defaultValue="140" required /></label>
        <label>Conhecido até o instante<input name="known_at" type="number" min="0" max="359" step="1" defaultValue="159" required /></label>
        <button type="submit" className="button secondary" disabled={loading}>Consultar recorte</button>
      </form>
      {loading && <p role="status">Consultando recorte…</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      {snapshot && <>
        <p role="status">Vigência {snapshot.at} · Informação até {snapshot.known_at} · Grafo {snapshot.release}</p>
        {snapshot.edges.length === 0 ? <p>Nenhuma anotação vigente neste recorte.</p> :
          <ul>{snapshot.edges.map((edge) => <li key={edge.id}>
            <strong>{label(edge.from)} ↔ {label(edge.to)}</strong>
            <br />Coanotação sintética, revisão {edge.revision}, registrada no instante {edge.recorded_at}.
          </li>)}</ul>}
        <p>Fonte {snapshot.source}</p>
      </>}
    </details>
  )
}
