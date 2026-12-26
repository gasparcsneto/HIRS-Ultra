import { useEffect, useMemo, useState } from 'react'
import { api, type Foundation } from './api'
import { atlasHref, observationDateOrigin, type Coverage } from './evidence-integration'

const methodLabels: Record<string, string> = {
  dpe: 'Observação digital', caderno: 'Caderno ou entrevista', avaliacao_externa: 'Avaliação externa',
  sessao: 'Sessão concluída',
}
const methodLabel = (method: string) => methodLabels[method] ?? method

const shortDate = (value: string) => value.slice(0, 10).split('-').reverse().join('/')

interface MethodCount {
  method: string
  elements: number
}

export function AdvancedAnalysis({ foundation }: { foundation: Foundation }) {
  const [coverage, setCoverage] = useState<Coverage[]>()
  const [error, setError] = useState('')
  const [methodFilter, setMethodFilter] = useState('todos')
  const [onlyContrary, setOnlyContrary] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    void api<Coverage[]>('/personal/evidence/coverage', { signal: controller.signal })
      .then(setCoverage)
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Falha ao carregar a cobertura.')
      })
    return () => controller.abort()
  }, [])

  const active = useMemo(() => coverage?.filter((row) => row.active_revision) ?? [], [coverage])

  const methods = useMemo(() => {
    const set = new Set<string>()
    active.forEach((row) => row.methods.forEach((method) => set.add(method)))
    return Array.from(set).sort((a, b) => methodLabel(a).localeCompare(methodLabel(b), 'pt-BR'))
  }, [active])

  const filtered = useMemo(() => active.filter((row) => {
    if (methodFilter !== 'todos' && !row.methods.includes(methodFilter)) return false
    if (onlyContrary && row.contrary === 0) return false
    return true
  }), [active, methodFilter, onlyContrary])

  // Cada elemento conta uma vez por método em que possui vínculo. Elementos com vários métodos aparecem em mais de uma barra.
  const byMethod = useMemo<MethodCount[]>(() => {
    const map = new Map<string, MethodCount>()
    filtered.forEach((row) => {
      row.methods.forEach((method) => {
        const current = map.get(method) ?? { method, elements: 0 }
        current.elements += 1
        map.set(method, current)
      })
    })
    return Array.from(map.values()).sort((a, b) => b.elements - a.elements
      || methodLabel(a.method).localeCompare(methodLabel(b.method), 'pt-BR'))
  }, [filtered])

  const label = (row: Coverage) =>
    foundation.ontology.nodes.find((node) => node.id === row.node_id && node.version === row.revision)?.label ?? row.node_id
  const links = filtered.reduce((sum, row) => sum + row.links, 0)
  const contrary = filtered.reduce((sum, row) => sum + row.contrary, 0)
  const inconclusive = filtered.reduce((sum, row) => sum + row.inconclusive, 0)
  const multiMethod = filtered.filter((row) => row.methods.length > 1).length

  return (
    <section className="analysis-view">
      <div className="heading">
        <h1>Análise</h1>
        <p>Visão descritiva dos vínculos de evidência por método e por datas disponíveis das fontes. Contagens de vínculos; independência entre métodos e ganho informacional permanecem indeterminados.</p>
      </div>
      {error && <p className="alert" role="alert">{error}</p>}
      {!coverage && !error && <p role="status">Carregando cobertura…</p>}
      {coverage && (
        <>
          <div className="filters" role="group" aria-label="Filtros da análise">
            <label>Método
              <select value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)}>
                <option value="todos">Todos</option>
                {methods.map((method) => <option key={method} value={method}>{methodLabel(method)}</option>)}
              </select>
            </label>
            <label className="checkbox">
              <input type="checkbox" checked={onlyContrary} onChange={(event) => setOnlyContrary(event.target.checked)} />
              Mostrar apenas elementos com vínculo contrário declarado
            </label>
          </div>

          {active.length === 0 && <p>Ainda não há vínculos à revisão atual do Atlas.</p>}
          {active.length > 0 && filtered.length === 0 && <p role="status">Nenhum elemento corresponde aos filtros.</p>}

          {filtered.length > 0 && <div className="charts-row">
            <figure className="chart-card">
              <figcaption><h3>Elementos com vínculos por método</h3></figcaption>
              <ul className="chart-bars">
                {byMethod.map((entry) => (
                  <li key={entry.method}>
                    <span>{methodLabel(entry.method)}</span>
                    <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                      <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                      <rect x="0" y="0" width={(entry.elements / filtered.length) * 100} height="8" fill="var(--accent)" rx="1.5" opacity="0.85" />
                    </svg>
                    <span className="chart-count">{entry.elements} de {filtered.length} {filtered.length === 1 ? 'elemento filtrado' : 'elementos filtrados'}</span>
                  </li>
                ))}
              </ul>
              <p className="muted small">Contagem de elementos do Atlas com ao menos um vínculo do método. Um elemento com vários métodos é contado em cada um deles. As barras não medem concordância, independência ou peso das fontes.</p>
            </figure>

            <section className="chart-card" aria-labelledby="analysis-dates-title">
              <h3 id="analysis-dates-title">Datas disponíveis das fontes</h3>
              <ul className="compact-list">
                {filtered.map((row) => (
                  <li key={row.node_id}>
                    <a href={atlasHref(row.node_id)}>{label(row)}</a>
                    {' · '}{row.methods.map(methodLabel).join(', ')}
                    {' · '}{row.methods.length === 1 ? observationDateOrigin(row.methods[0]) : 'Datas disponíveis das fontes'}
                    {' de '}<time dateTime={row.first_observed}>{shortDate(row.first_observed)}</time>
                    {' a '}<time dateTime={row.last_observed}>{shortDate(row.last_observed)}</time>
                    {row.contrary > 0 && ` · ${row.contrary} ${row.contrary === 1 ? 'vínculo contrário declarado' : 'vínculos contrários declarados'}`}
                  </li>
                ))}
              </ul>
              <p className="muted small">As datas são as registradas nas fontes e não representam, por si, o intervalo real de ocorrência quando o registro é retrospectivo.</p>
            </section>
          </div>}

          <section className="card panel">
            <h2>Resumo descritivo</h2>
            <dl>
              <dt>Elementos com vínculo ativo na revisão atual</dt>
              <dd>{active.length}</dd>
              <dt>Elementos exibidos após os filtros</dt>
              <dd>{filtered.length}</dd>
              <dt>Métodos distintos nos elementos exibidos</dt>
              <dd>{new Set(filtered.flatMap((row) => row.methods)).size}</dd>
              <dt>Elementos exibidos com vínculos de mais de um método</dt>
              <dd>{multiMethod}</dd>
              <dt>Vínculos de evidência nos elementos exibidos</dt>
              <dd>{links}</dd>
              <dt>Vínculos contrários declarados nos elementos exibidos</dt>
              <dd>{contrary}</dd>
              <dt>Vínculos inconclusivos nos elementos exibidos</dt>
              <dd>{inconclusive}</dd>
            </dl>
            <p className="muted">Proveniência: contagens derivadas de <code>/api/personal/evidence/coverage</code>, restritas à revisão atual do Atlas (versão {foundation.ontology.release}). A abstenção de inferência conjunta permanece: estas contagens não combinam métodos em escore, não estimam concordância e não sustentam diagnóstico.</p>
            <a className="text-link" href="#atlas">Abrir o Human Identity Atlas</a>
          </section>
        </>
      )}
    </section>
  )
}
