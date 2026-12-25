import { useEffect, useMemo, useState } from 'react'
import { api, type Foundation } from './api'
import type { Coverage } from './evidence-integration'
import { atlasHref } from './evidence-integration'

interface MethodSummary {
  method: string
  count: number
  contrary: number
}

export function AdvancedAnalysis({ foundation }: { foundation: Foundation }) {
  const [coverage, setCoverage] = useState<Coverage[]>()
  const [error, setError] = useState('')
  const [methodFilter, setMethodFilter] = useState('todos')
  const [showContrary, setShowContrary] = useState(false)

  useEffect(() => {
    const c = new AbortController()
    void api<Coverage[]>('/personal/evidence/coverage', { signal: c.signal })
      .then(setCoverage)
      .catch((e: unknown) => { if (!c.signal.aborted) setError(e instanceof Error ? e.message : 'Falha ao carregar cobertura.') })
    return () => c.abort()
  }, [])

  const methods = useMemo(() => {
    const set = new Set<string>()
    coverage?.forEach(row => row.methods.forEach(m => set.add(m)))
    return Array.from(set)
  }, [coverage])

  const filtered = useMemo(() => {
    if (!coverage) return []
    return coverage.filter(row => {
      if (methodFilter !== 'todos' && !row.methods.includes(methodFilter)) return false
      if (showContrary && row.contrary === 0) return false
      return row.active_revision
    })
  }, [coverage, methodFilter, showContrary])

  const byMethod = useMemo(() => {
    const map = new Map<string, MethodSummary>()
    filtered.forEach(row => {
      row.methods.forEach(m => {
        const cur = map.get(m) ?? { method: m, count: 0, contrary: 0 }
        cur.count += 1
        cur.contrary += row.contrary
        map.set(m, cur)
      })
    })
    return Array.from(map.values()).sort((a, b) => b.count - a.count)
  }, [filtered])

  const maxCount = Math.max(...byMethod.map(m => m.count), 1)

  return (
    <section className="analysis-view">
      <div className="heading">
        <h1>Análise de evidências</h1>
        <p>Integração descritiva multimétodo e temporal. Contagens de vínculos; independência e ganho informacional permanecem indeterminados.</p>
      </div>
      {error && <p className="alert">{error}</p>}
      {!coverage && !error && <p role="status">Carregando cobertura…</p>}
      {coverage && (
        <>
          <div className="filters">
            <label>Método
              <select value={methodFilter} onChange={e => setMethodFilter(e.target.value)}>
                <option value="todos">Todos</option>
                {methods.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <label className="checkbox">
              <input type="checkbox" checked={showContrary} onChange={e => setShowContrary(e.target.checked)} />
              Mostrar apenas com discordância declarada
            </label>
          </div>

          <div className="charts-row">
            <div className="chart-card">
              <h3>Cobertura por método</h3>
              <svg className="coverage-chart" viewBox={`0 0 420 ${Math.max(160, byMethod.length * 28)}`} role="img" aria-label="Barras por método">
                {byMethod.map((m, i) => {
                  const y = 24 + i * 26
                  const w = (m.count / maxCount) * 260
                  return (
                    <g key={m.method}>
                      <text x="0" y={y} fontSize="12" fill="currentColor">{m.method}</text>
                      <rect x="140" y={y - 10} width={w} height="14" fill="var(--accent)" rx="3" />
                      <text x={148 + w} y={y} fontSize="11" fill="var(--muted)">{m.count} · {m.contrary} contrários</text>
                    </g>
                  )
                })}
              </svg>
            </div>

            <div className="chart-card">
              <h3>Variabilidade temporal (amostra)</h3>
              <ul className="compact-list">
                {filtered.slice(0, 6).map(row => (
                  <li key={row.node_id}>
                    <a href={atlasHref(row.node_id)}>{foundation.ontology.nodes.find(n => n.id === row.node_id && n.version === row.revision)?.label ?? row.node_id}</a>
                    {' · '}{row.methods.length} métodos · {row.first_observed.slice(0, 10)} → {row.last_observed.slice(0, 10)}
                    {row.contrary > 0 && ` · ${row.contrary} contrários`}
                  </li>
                ))}
              </ul>
              <p className="muted small">Datas de origem das fontes. Não representam intervalo real de ocorrência quando retrospectivas.</p>
            </div>
          </div>

          <section className="card panel">
            <h2>Resumo de integração</h2>
            <dl>
              <dt>Elementos com vínculo ativo</dt>
              <dd>{filtered.length}</dd>
              <dt>Métodos distintos observados</dt>
              <dd>{methods.length}</dd>
              <dt>Total de discordâncias declaradas</dt>
              <dd>{filtered.reduce((s, r) => s + r.contrary, 0)}</dd>
            </dl>
            <p className="muted">A abstenção de inferência conjunta permanece. Relacione observações no Atlas para aprofundar.</p>
            <a className="text-link" href="#atlas">Abrir Atlas →</a>
          </section>
        </>
      )}
    </section>
  )
}
