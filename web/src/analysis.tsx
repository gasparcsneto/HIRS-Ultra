import { useEffect, useMemo, useState } from 'react'
import { api, type Foundation } from './api'
import { atlasHref, observationDateOrigin, type Coverage } from './evidence-integration'

const methodLabels: Record<string, string> = {
  dpe: 'Observação digital', caderno: 'Caderno ou entrevista', avaliacao_externa: 'Avaliação externa',
  sessao: 'Sessão concluída',
}
const methodLabel = (method: string) => methodLabels[method] ?? method

type DirectionFilter = 'todos' | 'relacionada' | 'contraria' | 'inconclusiva'

const directionLabels: Record<Exclude<DirectionFilter, 'todos'>, string> = {
  relacionada: 'Vínculos relacionados (sem discordância declarada)',
  contraria: 'Vínculos contrários declarados',
  inconclusiva: 'Vínculos inconclusivos',
}

const shortDate = (value: string) => value.slice(0, 10).split('-').reverse().join('/')

const NO_MACRO_ID = '__sem_macro__'
const NO_CONTEXT_ID = '__sem_contexto__'

const SCIENTIFIC_ABSTENTION =
  'Contagens estritamente descritivas dos vínculos registrados na revisão atual do Atlas. Não combinam métodos em escore, não estimam concordância ou independência entre fontes, não inferem precisão psicométrica e não sustentam diagnóstico.'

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

function relatedLinksOf(row: Coverage): number {
  return Math.max(0, row.links - row.contrary - row.inconclusive)
}

function escapeCsvCell(value: string | number): string {
  const text = String(value)
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function AdvancedAnalysis({ foundation }: { foundation: Foundation }) {
  const [coverage, setCoverage] = useState<Coverage[]>()
  const [error, setError] = useState('')
  const [methodFilter, setMethodFilter] = useState('todos')
  const [macroFilter, setMacroFilter] = useState('todos')
  const [contextFilter, setContextFilter] = useState('todos')
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('todos')
  const [elementQuery, setElementQuery] = useState('')
  const [exportStatus, setExportStatus] = useState('')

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

  const label = (row: Coverage) =>
    nodeLabels.get(`${row.node_id}:${row.revision}`) ?? row.node_id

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
    if (directionFilter === 'contraria' && row.contrary === 0) return false
    if (directionFilter === 'inconclusiva' && row.inconclusive === 0) return false
    if (directionFilter === 'relacionada' && relatedLinksOf(row) === 0) return false
    return true
  }), [active, methodFilter, macroFilter, contextFilter, directionFilter, macrosByNode])

  // Ordem estritamente alfabética pelo rótulo do catálogo, sem classificação ou escore.
  const visibleElements = useMemo(() => {
    const query = elementQuery.trim().toLocaleLowerCase('pt-BR')
    const list = query
      ? filtered.filter((row) =>
        label(row).toLocaleLowerCase('pt-BR').includes(query)
        || row.node_id.toLocaleLowerCase('pt-BR').includes(query)
        || rowMacros(row).some((macro) => macro.label.toLocaleLowerCase('pt-BR').includes(query)),
      )
      : filtered
    return [...list].sort((a, b) =>
      label(a).localeCompare(label(b), 'pt-BR') || a.node_id.localeCompare(b.node_id, 'pt-BR'),
    )
  }, [filtered, elementQuery, nodeLabels, macrosByNode])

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

  const links = filtered.reduce((sum, row) => sum + row.links, 0)
  const contrary = filtered.reduce((sum, row) => sum + row.contrary, 0)
  const inconclusive = filtered.reduce((sum, row) => sum + row.inconclusive, 0)
  const related = Math.max(0, links - contrary - inconclusive)
  const multiMethod = filtered.filter((row) => row.methods.length > 1).length
  const distinctMethods = new Set(filtered.flatMap((row) => row.methods)).size
  const distinctContexts = new Set(filtered.flatMap((row) => row.contexts)).size
  const distinctMacros = byMacro.filter((entry) => entry.id !== NO_MACRO_ID).length

  const directionRows = useMemo(() => [
    { id: 'relacionada' as const, label: directionLabels.relacionada, count: related, barClass: 'bar-accent' },
    { id: 'contraria' as const, label: directionLabels.contraria, count: contrary, barClass: 'bar-contrary' },
    { id: 'inconclusiva' as const, label: directionLabels.inconclusiva, count: inconclusive, barClass: 'bar-inconclusive' },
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

  const hasActiveFilters =
    methodFilter !== 'todos'
    || macroFilter !== 'todos'
    || contextFilter !== 'todos'
    || directionFilter !== 'todos'
    || elementQuery.trim() !== ''

  const clearFilters = () => {
    setMethodFilter('todos')
    setMacroFilter('todos')
    setContextFilter('todos')
    setDirectionFilter('todos')
    setElementQuery('')
  }

  const toggleMethod = (method: string) =>
    setMethodFilter((current) => (current === method ? 'todos' : method))

  const toggleMacro = (macroId: string) =>
    setMacroFilter((current) => (current === macroId ? 'todos' : macroId))

  const toggleContext = (ctxId: string) =>
    setContextFilter((current) => (current === ctxId ? 'todos' : ctxId))

  const toggleDirection = (direction: Exclude<DirectionFilter, 'todos'>) =>
    setDirectionFilter((current) => (current === direction ? 'todos' : direction))

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; text: string; clear: () => void }> = []
    if (methodFilter !== 'todos') {
      chips.push({ key: 'method', text: `Método: ${methodLabel(methodFilter)}`, clear: () => setMethodFilter('todos') })
    }
    if (macroFilter !== 'todos') {
      const macroName = macroOptions.find((m) => m.id === macroFilter)?.label ?? macroFilter
      chips.push({ key: 'macro', text: `Macrodomínio: ${macroName}`, clear: () => setMacroFilter('todos') })
    }
    if (contextFilter !== 'todos') {
      const ctxName = contextOptions.find((c) => c.id === contextFilter)?.label ?? contextFilter
      chips.push({ key: 'context', text: `Contexto: ${ctxName}`, clear: () => setContextFilter('todos') })
    }
    if (directionFilter !== 'todos') {
      chips.push({ key: 'direction', text: `Situação: ${directionLabels[directionFilter]}`, clear: () => setDirectionFilter('todos') })
    }
    if (elementQuery.trim() !== '') {
      chips.push({ key: 'query', text: `Busca: "${elementQuery.trim()}"`, clear: () => setElementQuery('') })
    }
    return chips
  }, [methodFilter, macroFilter, contextFilter, directionFilter, elementQuery, macroOptions, contextOptions])

  const exportSnapshotJson = () => {
    const exportedAt = new Date().toISOString()
    const payload = {
      schema: 'hirs-ultra.analysis.descriptive-snapshot/v1',
      exported_at: exportedAt,
      provenance: {
        endpoint: '/api/personal/evidence/coverage',
        ontology_release: foundation.ontology.release,
        scope: 'active_revision_only',
        total_active_elements: active.length,
        omitted_previous_revision_rows: inactiveCount,
      },
      scientific_abstention: SCIENTIFIC_ABSTENTION,
      active_filters: {
        method: methodFilter,
        macrodomain: macroFilter,
        context: contextFilter,
        direction: directionFilter,
        element_query: elementQuery.trim(),
      },
      summary: {
        filtered_elements: filtered.length,
        listed_elements: visibleElements.length,
        distinct_macros: distinctMacros,
        distinct_methods: distinctMethods,
        distinct_contexts: distinctContexts,
        multi_method_elements: multiMethod,
        links,
        related_links: related,
        contrary_links: contrary,
        inconclusive_links: inconclusive,
      },
      elements: visibleElements.map((row) => ({
        node_id: row.node_id,
        label: label(row),
        revision: row.revision,
        macrodomains: rowMacros(row).map((m) => ({ id: m.id, label: m.label })),
        methods: row.methods,
        contexts: row.contexts,
        links: row.links,
        related_links: relatedLinksOf(row),
        contrary_links: row.contrary,
        inconclusive_links: row.inconclusive,
        first_observed: row.first_observed,
        last_observed: row.last_observed,
      })),
    }
    const stamp = exportedAt.slice(0, 10)
    triggerDownload(
      `hirs-analise-descritiva-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    setExportStatus(
      `Recorte descritivo exportado em JSON (${visibleElements.length} ${visibleElements.length === 1 ? 'elemento' : 'elementos'}).`,
    )
  }

  const exportSnapshotCsv = () => {
    const exportedAt = new Date().toISOString()
    const filterSummary = `metodo=${methodFilter}; macrodominio=${macroFilter}; contexto=${contextFilter}; situacao=${directionFilter}; busca=${elementQuery.trim() || 'nenhuma'}`
    const headerComments = [
      `# proveniencia: /api/personal/evidence/coverage (revisao ativa do Atlas)`,
      `# ontologia: ${foundation.ontology.release}`,
      `# exportado_em: ${exportedAt}`,
      `# filtros: ${filterSummary}`,
      `# abstencao_cientifica: ${SCIENTIFIC_ABSTENTION}`,
    ]
    const columns = [
      'node_id', 'label', 'revision', 'macrodomains', 'methods', 'contexts',
      'links', 'related_links', 'contrary_links', 'inconclusive_links', 'first_observed', 'last_observed',
    ]
    const rows = visibleElements.map((row) => [
      row.node_id,
      label(row),
      row.revision,
      rowMacros(row).map((m) => m.label).join(' | '),
      row.methods.map(methodLabel).join(' | '),
      row.contexts.length > 0 ? row.contexts.join(' | ') : 'Sem contexto declarado',
      row.links,
      relatedLinksOf(row),
      row.contrary,
      row.inconclusive,
      row.first_observed,
      row.last_observed,
    ].map(escapeCsvCell).join(','))

    const stamp = exportedAt.slice(0, 10)
    const csv = [...headerComments, columns.join(','), ...rows].join('\n') + '\n'
    triggerDownload(
      `hirs-analise-descritiva-${stamp}.csv`,
      csv,
      'text/csv;charset=utf-8',
    )
    setExportStatus(
      `Recorte descritivo exportado em CSV (${visibleElements.length} ${visibleElements.length === 1 ? 'elemento' : 'elementos'}).`,
    )
  }

  return (
    <section className="analysis-view" aria-labelledby="analysis-page-title">
      <div className="heading">
        <h1 id="analysis-page-title">Análise</h1>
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
              <input
                type="checkbox"
                checked={directionFilter === 'contraria'}
                onChange={(event) => setDirectionFilter(event.target.checked ? 'contraria' : 'todos')}
              />
              Mostrar apenas elementos com vínculo contrário declarado
            </label>
            {hasActiveFilters && (
              <button type="button" className="button secondary" onClick={clearFilters}>
                Limpar filtros
              </button>
            )}
          </div>

          {activeFilterChips.length > 0 && (
            <div className="active-filter-chips" role="region" aria-label="Filtros descritivos ativos">
              {activeFilterChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  className="filter-chip"
                  onClick={chip.clear}
                  aria-label={`Remover filtro ${chip.text}`}
                >
                  <span>{chip.text}</span>
                  <span aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          )}

          {active.length === 0 && <p>Ainda não há vínculos à revisão atual do Atlas.</p>}
          {active.length > 0 && filtered.length === 0 && <p role="status">Nenhum elemento corresponde aos filtros.</p>}

          {filtered.length > 0 && <>
            <div className="charts-row">
              <figure className="chart-card" aria-labelledby="chart-method-title" aria-describedby="chart-method-note">
                <figcaption><h3 id="chart-method-title">Elementos com vínculos por método</h3></figcaption>
                <ul className="chart-bars">
                  {byMethod.map((entry) => {
                    const activeBar = methodFilter === entry.method
                    return (
                      <li key={entry.method}>
                        <button
                          type="button"
                          className="chart-bar-button"
                          aria-pressed={activeBar}
                          onClick={() => toggleMethod(entry.method)}
                        >
                          <span className="chart-bar-label">
                            {methodLabel(entry.method)}
                            {activeBar && <span className="chart-bar-active-tag">Filtrado</span>}
                          </span>
                          <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                            <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                            <rect x="0" y="0" width={(entry.elements / filtered.length) * 100} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
                          </svg>
                          <span className="chart-count">{entry.elements} de {filtered.length} {filtered.length === 1 ? 'elemento filtrado' : 'elementos filtrados'}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <p id="chart-method-note" className="muted small">Selecione uma barra para filtrar ou remover o recorte por método. Contagem de elementos do Atlas com ao menos um vínculo do método; um elemento com vários métodos é contado em cada um deles. As barras não medem concordância, independência ou peso das fontes.</p>
              </figure>

              <figure className="chart-card" aria-labelledby="chart-macro-title" aria-describedby="chart-macro-note">
                <figcaption><h3 id="chart-macro-title">Cobertura por macrodomínio do Atlas</h3></figcaption>
                <ul className="chart-bars">
                  {byMacro.map((entry) => {
                    const activeBar = macroFilter === entry.id
                    return (
                      <li key={entry.id} className="chart-bar-row">
                        <button
                          type="button"
                          className="chart-bar-button"
                          aria-pressed={activeBar}
                          onClick={() => toggleMacro(entry.id)}
                        >
                          <span className="chart-bar-label">
                            {entry.label}
                            {activeBar && <span className="chart-bar-active-tag">Filtrado</span>}
                          </span>
                          <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                            <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                            <rect x="0" y="0" width={(entry.elements / filtered.length) * 100} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
                          </svg>
                          <span className="chart-count">
                            {entry.elements} de {filtered.length} {filtered.length === 1 ? 'elemento' : 'elementos'} · {entry.links} {entry.links === 1 ? 'vínculo' : 'vínculos'}
                            {entry.contrary > 0 && ` · ${entry.contrary} ${entry.contrary === 1 ? 'contrário declarado' : 'contrários declarados'}`}
                          </span>
                        </button>
                        {entry.id !== NO_MACRO_ID && (
                          <a className="chart-bar-atlas-link" href={atlasHref(entry.id)} aria-label={`Abrir macrodomínio ${entry.label} no Atlas`}>
                            Abrir no Atlas
                          </a>
                        )}
                      </li>
                    )
                  })}
                </ul>
                <p id="chart-macro-note" className="muted small">Selecione uma barra para filtrar por macrodomínio. Agrupamento descritivo pelas relações catalogadas na revisão atual do Atlas. Não representa escore, nível ou precisão psicométrica do domínio.</p>
              </figure>
            </div>

            <div className="charts-row">
              <figure className="chart-card" aria-labelledby="chart-direction-title" aria-describedby="chart-direction-note">
                <figcaption><h3 id="chart-direction-title">Situação declarada dos vínculos</h3></figcaption>
                <ul className="chart-bars">
                  {directionRows.map((entry) => {
                    const width = links > 0 ? (entry.count / links) * 100 : 0
                    const activeBar = directionFilter === entry.id
                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          className="chart-bar-button"
                          aria-pressed={activeBar}
                          disabled={entry.count === 0 && !activeBar}
                          onClick={() => toggleDirection(entry.id)}
                        >
                          <span className="chart-bar-label">
                            {entry.label}
                            {activeBar && <span className="chart-bar-active-tag">Filtrado</span>}
                          </span>
                          <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                            <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                            <rect x="0" y="0" width={width} height="8" className={entry.barClass} rx="1.5" opacity="0.9" />
                          </svg>
                          <span className="chart-count">{entry.count} de {links} {links === 1 ? 'vínculo' : 'vínculos'}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <p id="chart-direction-note" className="muted small">Selecione uma barra para filtrar pela situação declarada dos vínculos. Contagens descritivas da direção declarada em cada vínculo registrado. Não estimam concordância entre fontes, peso relativo ou prevalência.</p>
              </figure>

              <figure className="chart-card" aria-labelledby="chart-context-title" aria-describedby="chart-context-note">
                <figcaption><h3 id="chart-context-title">Contextos declarados</h3></figcaption>
                <ul className="chart-bars">
                  {byContext.map((entry) => {
                    const activeBar = contextFilter === entry.id
                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          className="chart-bar-button"
                          aria-pressed={activeBar}
                          onClick={() => toggleContext(entry.id)}
                        >
                          <span className="chart-bar-label">
                            {entry.label}
                            {activeBar && <span className="chart-bar-active-tag">Filtrado</span>}
                          </span>
                          <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                            <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                            <rect x="0" y="0" width={(entry.elements / filtered.length) * 100} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
                          </svg>
                          <span className="chart-count">{entry.elements} de {filtered.length} {filtered.length === 1 ? 'elemento filtrado' : 'elementos filtrados'}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <p id="chart-context-note" className="muted small">Selecione uma barra para filtrar por contexto declarado. Um elemento com registros em múltiplos contextos é contado em cada um deles.</p>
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

            <section className="card panel" aria-labelledby="analysis-elements-title">
              <div className="element-breakdown-header">
                <h2 id="analysis-elements-title">Detalhamento descritivo por elemento</h2>
                <label className="element-search-label">
                  Filtrar elementos por nome ou identificador
                  <input
                    type="search"
                    value={elementQuery}
                    onChange={(event) => setElementQuery(event.target.value)}
                    placeholder="Ex.: inibição ou rdoc-inibicao-resposta"
                  />
                </label>
              </div>
              <p className="muted small">
                Ordem alfabética do catálogo ({visibleElements.length} de {filtered.length} {filtered.length === 1 ? 'elemento filtrado' : 'elementos filtrados'}), sem classificação, escore ou hierarquia de evidência.
              </p>
              {visibleElements.length === 0 ? (
                <p role="status">Nenhum elemento corresponde à busca informada.</p>
              ) : (
                <ul className="element-breakdown-list">
                  {visibleElements.map((row) => {
                    const rowRelated = relatedLinksOf(row)
                    const macros = rowMacros(row)
                    return (
                      <li key={row.node_id}>
                        <details className="element-breakdown-card">
                          <summary>
                            <span className="element-breakdown-title">{label(row)}</span>
                            <span className="analysis-meta">
                              {row.links} {row.links === 1 ? 'vínculo' : 'vínculos'} · {row.methods.length} {row.methods.length === 1 ? 'método' : 'métodos'}
                              {row.contrary > 0 && ` · ${row.contrary} ${row.contrary === 1 ? 'contrário' : 'contrários'}`}
                            </span>
                          </summary>
                          <div className="element-breakdown-body">
                            <dl>
                              <dt>Identificador e revisão no Atlas</dt>
                              <dd><code>{row.node_id}</code> (revisão {row.revision})</dd>
                              <dt>Macrodomínios associados</dt>
                              <dd>{macros.map((m) => m.label).join(', ')}</dd>
                              <dt>Métodos com vínculo</dt>
                              <dd>{row.methods.map(methodLabel).join(', ')}</dd>
                              <dt>Contagens descritivas por situação declarada</dt>
                              <dd>
                                {row.links} {row.links === 1 ? 'vínculo no total' : 'vínculos no total'} ({rowRelated} {rowRelated === 1 ? 'relacionado' : 'relacionados'}, {row.contrary} {row.contrary === 1 ? 'contrário declarado' : 'contrários declarados'}, {row.inconclusive} {row.inconclusive === 1 ? 'inconclusivo' : 'inconclusivos'})
                              </dd>
                              <dt>Contextos declarados</dt>
                              <dd>{row.contexts.length > 0 ? row.contexts.join(', ') : 'Sem contexto declarado'}</dd>
                              <dt>Janela de datas disponíveis</dt>
                              <dd>
                                {row.methods.length === 1 ? observationDateOrigin(row.methods[0]) : 'Datas disponíveis das fontes'}:{' '}
                                <time dateTime={row.first_observed}>{shortDate(row.first_observed)}</time>
                                {' a '}
                                <time dateTime={row.last_observed}>{shortDate(row.last_observed)}</time>
                              </dd>
                            </dl>
                            <a className="text-link" href={atlasHref(row.node_id)}>Abrir elemento no Atlas</a>
                          </div>
                        </details>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </>}

          <section className="card panel" aria-labelledby="analysis-summary-title">
            <h2 id="analysis-summary-title">Resumo descritivo</h2>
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
            <div className="analysis-export-bar" role="group" aria-label="Exportação descritiva do recorte atual">
              <button type="button" className="button secondary" onClick={exportSnapshotJson} disabled={visibleElements.length === 0}>
                Exportar recorte descritivo (JSON)
              </button>
              <button type="button" className="button secondary" onClick={exportSnapshotCsv} disabled={visibleElements.length === 0}>
                Exportar recorte descritivo (CSV)
              </button>
            </div>
            {exportStatus && <p className="muted small" role="status">{exportStatus}</p>}
            <p className="muted">Proveniência: contagens derivadas de <code>/api/personal/evidence/coverage</code>, restritas à revisão atual do Atlas (versão da ontologia {foundation.ontology.release}). A abstenção de inferência conjunta permanece: estas contagens não combinam métodos em escore, não estimam concordância, não inferem precisão psicométrica e não sustentam diagnóstico.</p>
            <a className="text-link" href="#atlas">Abrir o Human Identity Atlas</a>
          </section>
        </>
      )}
    </section>
  )
}
