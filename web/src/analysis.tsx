import { useEffect, useMemo, useState } from 'react'
import { api, type Foundation } from './api'
import { atlasHref, observationDateOrigin, type Coverage } from './evidence-integration'

const methodLabels: Record<string, string> = {
  dpe: 'Observação digital', caderno: 'Caderno ou entrevista', avaliacao_externa: 'Avaliação externa',
  sessao: 'Sessão concluída',
}
const methodLabel = (method: string) => methodLabels[method] ?? method

const shortDate = (value: string) => value.slice(0, 10).split('-').reverse().join('/')

const NO_MACRO_ID = '__sem_macro__'
const NO_CONTEXT_ID = '__sem_contexto__'

interface MethodCount {
  method: string
  elements: number
  links: number
}

interface MacroCount {
  id: string
  label: string
  elements: number
  links: number
  contrary: number
}

interface ContextCount {
  id: string
  label: string
  elements: number
}

interface MacroRef {
  id: string
  label: string
}

function parseDayMs(value: string): number {
  const parsed = Date.parse(value.slice(0, 10) + 'T00:00:00Z')
  return Number.isNaN(parsed) ? 0 : parsed
}

export function AdvancedAnalysis({ foundation }: { foundation: Foundation }) {
  const [coverage, setCoverage] = useState<Coverage[]>()
  const [error, setError] = useState('')
  const [methodFilter, setMethodFilter] = useState('todos')
  const [macroFilter, setMacroFilter] = useState('todos')
  const [contextFilter, setContextFilter] = useState('todos')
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

  const { nodeLabels, macrosByNode } = useMemo(() => {
    const nodeLabels = new Map<string, string>()
    const byKey = new Map<string, Foundation['ontology']['nodes'][number]>()
    for (const node of foundation.ontology.nodes) {
      const key = `${node.id}:${node.version}`
      nodeLabels.set(key, node.label)
      byKey.set(key, node)
    }

    const parents = new Map<string, string[]>()
    for (const edge of foundation.ontology.relations) {
      if (edge.predicate !== 'parte_de' && edge.predicate !== 'operacionaliza') continue
      const fromKey = `${edge.from.id}:${edge.from.version}`
      const toKey = `${edge.to.id}:${edge.to.version}`
      const list = parents.get(fromKey) ?? []
      list.push(toKey)
      parents.set(fromKey, list)
    }

    const macrosByNode = new Map<string, MacroRef[]>()
    const resolveMacros = (startKey: string): MacroRef[] => {
      const cached = macrosByNode.get(startKey)
      if (cached) return cached
      const found = new Map<string, MacroRef>()
      const visited = new Set<string>([startKey])
      const queue = [startKey]
      while (queue.length > 0) {
        const currentKey = queue.shift()!
        const current = byKey.get(currentKey)
        if (current?.kind === 'macrodominio') {
          found.set(current.id, { id: current.id, label: current.label })
        }
        for (const parentKey of parents.get(currentKey) ?? []) {
          if (!visited.has(parentKey)) {
            visited.add(parentKey)
            queue.push(parentKey)
          }
        }
      }
      const result = Array.from(found.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
      macrosByNode.set(startKey, result)
      return result
    }

    for (const key of byKey.keys()) resolveMacros(key)
    return { nodeLabels, macrosByNode }
  }, [foundation.ontology.nodes, foundation.ontology.relations])

  const active = useMemo(() => coverage?.filter((row) => row.active_revision) ?? [], [coverage])
  const inactiveCount = (coverage?.length ?? 0) - active.length

  const rowMacros = (row: Coverage): MacroRef[] => {
    const resolved = macrosByNode.get(`${row.node_id}:${row.revision}`)
    return resolved && resolved.length > 0
      ? resolved
      : [{ id: NO_MACRO_ID, label: 'Sem macrodomínio associado' }]
  }

  const methods = useMemo(() => {
    const set = new Set<string>()
    active.forEach((row) => row.methods.forEach((method) => set.add(method)))
    return Array.from(set).sort((a, b) => methodLabel(a).localeCompare(methodLabel(b), 'pt-BR'))
  }, [active])

  const macroOptions = useMemo(() => {
    const map = new Map<string, MacroRef>()
    active.forEach((row) => {
      for (const macro of rowMacros(row)) map.set(macro.id, macro)
    })
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
  }, [active, macrosByNode])

  const contextOptions = useMemo(() => {
    const set = new Set<string>()
    let hasEmpty = false
    active.forEach((row) => {
      if (row.contexts.length === 0) hasEmpty = true
      row.contexts.forEach((ctx) => set.add(ctx))
    })
    const sorted = Array.from(set)
      .sort((a, b) => a.localeCompare(b, 'pt-BR'))
      .map((ctx) => ({ id: ctx, label: ctx }))
    if (hasEmpty) sorted.push({ id: NO_CONTEXT_ID, label: 'Sem contexto declarado' })
    return sorted
  }, [active])

  const filtered = useMemo(() => active.filter((row) => {
    if (methodFilter !== 'todos' && !row.methods.includes(methodFilter)) return false
    if (macroFilter !== 'todos' && !rowMacros(row).some((macro) => macro.id === macroFilter)) return false
    if (contextFilter === NO_CONTEXT_ID && row.contexts.length > 0) return false
    if (contextFilter !== 'todos' && contextFilter !== NO_CONTEXT_ID && !row.contexts.includes(contextFilter)) return false
    if (onlyContrary && row.contrary === 0) return false
    return true
  }), [active, methodFilter, macroFilter, contextFilter, onlyContrary, macrosByNode])

  // Cada elemento conta uma vez por método em que possui vínculo. Elementos com vários métodos aparecem em mais de uma barra.
  const byMethod = useMemo<MethodCount[]>(() => {
    const map = new Map<string, MethodCount>()
    filtered.forEach((row) => {
      row.methods.forEach((method) => {
        const current = map.get(method) ?? { method, elements: 0, links: 0 }
        current.elements += 1
        current.links += row.links
        map.set(method, current)
      })
    })
    return Array.from(map.values()).sort((a, b) => b.elements - a.elements
      || methodLabel(a.method).localeCompare(methodLabel(b.method), 'pt-BR'))
  }, [filtered])

  const byMacro = useMemo<MacroCount[]>(() => {
    const map = new Map<string, MacroCount>()
    filtered.forEach((row) => {
      for (const macro of rowMacros(row)) {
        const current = map.get(macro.id) ?? { id: macro.id, label: macro.label, elements: 0, links: 0, contrary: 0 }
        current.elements += 1
        current.links += row.links
        current.contrary += row.contrary
        map.set(macro.id, current)
      }
    })
    return Array.from(map.values()).sort((a, b) => b.elements - a.elements
      || b.links - a.links
      || a.label.localeCompare(b.label, 'pt-BR'))
  }, [filtered, macrosByNode])

  const byContext = useMemo<ContextCount[]>(() => {
    const map = new Map<string, ContextCount>()
    filtered.forEach((row) => {
      if (row.contexts.length === 0) {
        const current = map.get(NO_CONTEXT_ID) ?? { id: NO_CONTEXT_ID, label: 'Sem contexto declarado', elements: 0 }
        current.elements += 1
        map.set(NO_CONTEXT_ID, current)
      } else {
        row.contexts.forEach((ctx) => {
          const current = map.get(ctx) ?? { id: ctx, label: ctx, elements: 0 }
          current.elements += 1
          map.set(ctx, current)
        })
      }
    })
    return Array.from(map.values()).sort((a, b) => b.elements - a.elements
      || a.label.localeCompare(b.label, 'pt-BR'))
  }, [filtered])

  const label = (row: Coverage) =>
    nodeLabels.get(`${row.node_id}:${row.revision}`) ?? row.node_id

  const links = filtered.reduce((sum, row) => sum + row.links, 0)
  const contrary = filtered.reduce((sum, row) => sum + row.contrary, 0)
  const inconclusive = filtered.reduce((sum, row) => sum + row.inconclusive, 0)
  const related = Math.max(0, links - contrary - inconclusive)
  const multiMethod = filtered.filter((row) => row.methods.length > 1).length
  const distinctMethods = new Set(filtered.flatMap((row) => row.methods)).size
  const distinctContexts = new Set(filtered.flatMap((row) => row.contexts)).size
  const distinctMacros = byMacro.filter((entry) => entry.id !== NO_MACRO_ID).length

  const directionRows = useMemo(() => [
    { id: 'relacionada', label: 'Vínculos relacionados (sem discordância declarada)', count: related, barClass: 'bar-accent' },
    { id: 'contraria', label: 'Vínculos contrários declarados', count: contrary, barClass: 'bar-contrary' },
    { id: 'inconclusiva', label: 'Vínculos inconclusivos', count: inconclusive, barClass: 'bar-inconclusive' },
  ], [related, contrary, inconclusive])

  const temporalWindow = useMemo(() => {
    if (filtered.length === 0) return null
    let earliest = filtered[0].first_observed
    let latest = filtered[0].last_observed
    let minMs = parseDayMs(earliest)
    let maxMs = parseDayMs(latest)
    for (const row of filtered) {
      const start = parseDayMs(row.first_observed)
      const end = parseDayMs(row.last_observed)
      if (start < minMs) { minMs = start; earliest = row.first_observed }
      if (end > maxMs) { maxMs = end; latest = row.last_observed }
    }
    return { earliest, latest, minMs, maxMs }
  }, [filtered])

  const hasActiveFilters = methodFilter !== 'todos' || macroFilter !== 'todos' || contextFilter !== 'todos' || onlyContrary
  const clearFilters = () => {
    setMethodFilter('todos')
    setMacroFilter('todos')
    setContextFilter('todos')
    setOnlyContrary(false)
  }

  return (
    <section className="analysis-view">
      <div className="heading">
        <h1>Análise</h1>
        <p>Visão descritiva dos vínculos de evidência por método, macrodomínio, direção declarada, contexto e datas disponíveis das fontes. Contagens de vínculos; independência entre métodos e ganho informacional permanecem indeterminados.</p>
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
            <label>Macrodomínio
              <select value={macroFilter} onChange={(event) => setMacroFilter(event.target.value)}>
                <option value="todos">Todos</option>
                {macroOptions.map((macro) => <option key={macro.id} value={macro.id}>{macro.label}</option>)}
              </select>
            </label>
            {contextOptions.length > 0 && (
              <label>Contexto
                <select value={contextFilter} onChange={(event) => setContextFilter(event.target.value)}>
                  <option value="todos">Todos</option>
                  {contextOptions.map((ctx) => <option key={ctx.id} value={ctx.id}>{ctx.label}</option>)}
                </select>
              </label>
            )}
            <label className="checkbox">
              <input type="checkbox" checked={onlyContrary} onChange={(event) => setOnlyContrary(event.target.checked)} />
              Mostrar apenas elementos com vínculo contrário declarado
            </label>
            {hasActiveFilters && (
              <button type="button" className="button secondary" onClick={clearFilters}>
                Limpar filtros
              </button>
            )}
          </div>

          {active.length === 0 && <p>Ainda não há vínculos à revisão atual do Atlas.</p>}
          {active.length > 0 && filtered.length === 0 && <p role="status">Nenhum elemento corresponde aos filtros.</p>}

          {filtered.length > 0 && <>
            <div className="charts-row">
              <figure className="chart-card">
                <figcaption><h3>Elementos com vínculos por método</h3></figcaption>
                <ul className="chart-bars">
                  {byMethod.map((entry) => (
                    <li key={entry.method}>
                      <span>{methodLabel(entry.method)}</span>
                      <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                        <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                        <rect x="0" y="0" width={(entry.elements / filtered.length) * 100} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
                      </svg>
                      <span className="chart-count">{entry.elements} de {filtered.length} {filtered.length === 1 ? 'elemento filtrado' : 'elementos filtrados'}</span>
                    </li>
                  ))}
                </ul>
                <p className="muted small">Contagem de elementos do Atlas com ao menos um vínculo do método. Um elemento com vários métodos é contado em cada um deles. As barras não medem concordância, independência ou peso das fontes.</p>
              </figure>

              <figure className="chart-card">
                <figcaption><h3>Cobertura por macrodomínio do Atlas</h3></figcaption>
                <ul className="chart-bars">
                  {byMacro.map((entry) => (
                    <li key={entry.id}>
                      {entry.id === NO_MACRO_ID
                        ? <span>{entry.label}</span>
                        : <a href={atlasHref(entry.id)}>{entry.label}</a>}
                      <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                        <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                        <rect x="0" y="0" width={(entry.elements / filtered.length) * 100} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
                      </svg>
                      <span className="chart-count">
                        {entry.elements} de {filtered.length} {filtered.length === 1 ? 'elemento' : 'elementos'} · {entry.links} {entry.links === 1 ? 'vínculo' : 'vínculos'}
                        {entry.contrary > 0 && ` · ${entry.contrary} ${entry.contrary === 1 ? 'contrário declarado' : 'contrários declarados'}`}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="muted small">Agrupamento descritivo pelas relações catalogadas na revisão atual do Atlas. Não representa escore, nível ou precisão psicométrica do domínio.</p>
              </figure>
            </div>

            <div className="charts-row">
              <figure className="chart-card">
                <figcaption><h3>Situação declarada dos vínculos</h3></figcaption>
                <ul className="chart-bars">
                  {directionRows.map((entry) => {
                    const width = links > 0 ? (entry.count / links) * 100 : 0
                    return (
                      <li key={entry.id}>
                        <span>{entry.label}</span>
                        <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                          <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                          <rect x="0" y="0" width={width} height="8" className={entry.barClass} rx="1.5" opacity="0.9" />
                        </svg>
                        <span className="chart-count">{entry.count} de {links} {links === 1 ? 'vínculo' : 'vínculos'}</span>
                      </li>
                    )
                  })}
                </ul>
                <p className="muted small">Contagens descritivas da direção declarada em cada vínculo registrado. Não estimam concordância entre fontes, peso relativo ou prevalência.</p>
              </figure>

              <figure className="chart-card">
                <figcaption><h3>Contextos declarados</h3></figcaption>
                <ul className="chart-bars">
                  {byContext.map((entry) => (
                    <li key={entry.id}>
                      <span>{entry.label}</span>
                      <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                        <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                        <rect x="0" y="0" width={(entry.elements / filtered.length) * 100} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
                      </svg>
                      <span className="chart-count">{entry.elements} de {filtered.length} {filtered.length === 1 ? 'elemento filtrado' : 'elementos filtrados'}</span>
                    </li>
                  ))}
                </ul>
                <p className="muted small">Contextos declarados nas observações vinculadas. Um elemento com registros em múltiplos contextos é contado em cada um deles.</p>
              </figure>
            </div>

            <section className="chart-card" aria-labelledby="analysis-dates-title">
              <h3 id="analysis-dates-title">Datas disponíveis das fontes</h3>
              {temporalWindow && (
                <p className="analysis-meta">
                  Janela registrada nos elementos exibidos: de{' '}
                  <time dateTime={temporalWindow.earliest}>{shortDate(temporalWindow.earliest)}</time>
                  {' a '}
                  <time dateTime={temporalWindow.latest}>{shortDate(temporalWindow.latest)}</time>.
                </p>
              )}
              <ul className="analysis-dates-list">
                {filtered.map((row) => {
                  const range = temporalWindow ? temporalWindow.maxMs - temporalWindow.minMs : 0
                  const startPct = range > 0 && temporalWindow
                    ? ((parseDayMs(row.first_observed) - temporalWindow.minMs) / range) * 100
                    : 48
                  const endPct = range > 0 && temporalWindow
                    ? ((parseDayMs(row.last_observed) - temporalWindow.minMs) / range) * 100
                    : 52
                  const barWidth = Math.max(4, endPct - startPct)
                  const barX = Math.min(startPct, 100 - barWidth)
                  return (
                    <li key={row.node_id}>
                      <a href={atlasHref(row.node_id)}>{label(row)}</a>
                      <svg className="temporal-span-svg" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                        <rect x="0" y="3" width="100" height="4" fill="var(--line)" rx="1.5" />
                        <rect x={barX} y="1" width={barWidth} height="8" className="bar-accent" rx="2" opacity="0.85" />
                      </svg>
                      <span className="analysis-meta">
                        {row.methods.map(methodLabel).join(', ')}
                        {' · '}{row.methods.length === 1 ? observationDateOrigin(row.methods[0]) : 'Datas disponíveis das fontes'}
                        {' de '}<time dateTime={row.first_observed}>{shortDate(row.first_observed)}</time>
                        {' a '}<time dateTime={row.last_observed}>{shortDate(row.last_observed)}</time>
                        {row.contexts.length > 0 && ` · contextos: ${row.contexts.join(', ')}`}
                        {row.contrary > 0 && ` · ${row.contrary} ${row.contrary === 1 ? 'vínculo contrário declarado' : 'vínculos contrários declarados'}`}
                        {row.inconclusive > 0 && ` · ${row.inconclusive} ${row.inconclusive === 1 ? 'vínculo inconclusivo' : 'vínculos inconclusivos'}`}
                      </span>
                    </li>
                  )
                })}
              </ul>
              <p className="muted small">As datas são as registradas nas fontes e não representam, por si, o intervalo real de ocorrência quando o registro é retrospectivo.</p>
            </section>
          </>}

          <section className="card panel">
            <h2>Resumo descritivo</h2>
            <dl>
              <dt>Elementos com vínculo ativo na revisão atual</dt>
              <dd>{active.length}</dd>
              <dt>Elementos exibidos após os filtros</dt>
              <dd>{filtered.length}</dd>
              {inactiveCount > 0 && <>
                <dt>Registros de revisões anteriores omitidos</dt>
                <dd>{inactiveCount}</dd>
              </>}
              <dt>Macrodomínios distintos nos elementos exibidos</dt>
              <dd>{distinctMacros}</dd>
              <dt>Métodos distintos nos elementos exibidos</dt>
              <dd>{distinctMethods}</dd>
              <dt>Contextos distintos declarados nos elementos exibidos</dt>
              <dd>{distinctContexts}</dd>
              <dt>Elementos exibidos com vínculos de mais de um método</dt>
              <dd>{multiMethod}</dd>
              <dt>Vínculos de evidência nos elementos exibidos</dt>
              <dd>{links}</dd>
              <dt>Vínculos contrários declarados nos elementos exibidos</dt>
              <dd>{contrary}</dd>
              <dt>Vínculos inconclusivos nos elementos exibidos</dt>
              <dd>{inconclusive}</dd>
            </dl>
            <p className="muted">Proveniência: contagens derivadas de <code>/api/personal/evidence/coverage</code>, restritas à revisão atual do Atlas (versão da ontologia {foundation.ontology.release}). A abstenção de inferência conjunta permanece: estas contagens não combinam métodos em escore, não estimam concordância, não inferem precisão psicométrica e não sustentam diagnóstico.</p>
            <a className="text-link" href="#atlas">Abrir o Human Identity Atlas</a>
          </section>
        </>
      )}
    </section>
  )
}
