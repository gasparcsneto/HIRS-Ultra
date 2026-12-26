import { useEffect, useMemo, useState } from 'react'
import { api, latestOntologyNodes, type Foundation } from './api'
import { analysisHref, atlasHref, observationDateOrigin, type Coverage } from './evidence-integration'
export { analysisHref }

const methodLabels: Record<string, string> = {
  dpe: 'Observação digital', caderno: 'Caderno ou entrevista', avaliacao_externa: 'Avaliação externa',
  sessao: 'Sessão concluída',
}
const canonicalMethods = ['dpe', 'caderno', 'avaliacao_externa', 'sessao'] as const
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
const NO_DATE_ORIGIN = 'Sem data disponível'

const SCIENTIFIC_ABSTENTION =
  'Contagens estritamente descritivas dos vínculos registrados na revisão atual do Atlas. Não combinam métodos em escore, não estimam concordância ou independência entre fontes, não inferem precisão psicométrica e não sustentam diagnóstico.'

const ABSENCE_OF_EVIDENCE_NOTE =
  'Comparação descritiva entre o catálogo ativo do Atlas (revisão atual) e os elementos com vínculos registrados. Ausência de vínculo indica apenas ausência de registro no recorte atual — não significa ausência de característica, baixa intensidade, nem achado clínico ou diagnóstico.'

const MATRIX_NON_INDEPENDENCE_NOTE =
  'A presença de mais de um método no mesmo elemento indica apenas registros provenientes de fontes distintas na revisão atual. Não implica independência estatística, concordância, convergência nem maior confiança psicométrica.'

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

interface DateOriginCount {
  origin: string
  elements: number
}

interface AtlasGapEntry {
  id: string
  label: string
  totalCandidates: number
  linkedCount: number
  unlinkedCount: number
}

interface MacroRef {
  id: string
  label: string
}

interface MonthCount {
  month: string
  label: string
  elements: number
}

interface AnalysisFilterState {
  methodFilter: string
  macroFilter: string
  contextFilter: string
  dateOriginFilter: string
  directionFilter: DirectionFilter
  elementQuery: string
}

function parseAnalysisHash(hash: string): AnalysisFilterState {
  const queryIndex = hash.indexOf('?')
  const params = queryIndex >= 0 ? new URLSearchParams(hash.slice(queryIndex + 1)) : new URLSearchParams()
  const rawDir = params.get('direcao')
  const directionFilter: DirectionFilter =
    rawDir === 'relacionada' || rawDir === 'contraria' || rawDir === 'inconclusiva' ? rawDir : 'todos'
  return {
    methodFilter: params.get('metodo') || 'todos',
    macroFilter: params.get('macro') || 'todos',
    contextFilter: params.get('contexto') || 'todos',
    dateOriginFilter: params.get('origem') || 'todos',
    directionFilter,
    elementQuery: params.get('busca') || '',
  }
}

function formatMonthLabel(ym: string): string {
  const [year, month] = ym.split('-')
  return year && month ? `${month}/${year}` : ym
}

function parseDayMs(value: string): number {
  const parsed = Date.parse(value.slice(0, 10) + 'T00:00:00Z')
  return Number.isNaN(parsed) ? 0 : parsed
}

function relatedLinksOf(row: Coverage): number {
  return Math.max(0, row.links - row.contrary - row.inconclusive)
}

function rowDateOrigins(row: Coverage): string[] {
  if (!row.first_observed && !row.last_observed) return [NO_DATE_ORIGIN]
  if (row.methods.length === 0) return [observationDateOrigin('')]
  const set = new Set<string>()
  for (const method of row.methods) set.add(observationDateOrigin(method))
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))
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

export function AdvancedAnalysis({ foundation, route }: { foundation: Foundation; route?: string }) {
  const initialHash = route ?? (typeof window !== 'undefined' ? window.location.hash : '#analise')
  const initialFilters = parseAnalysisHash(initialHash)
  const [coverage, setCoverage] = useState<Coverage[]>()
  const [error, setError] = useState('')
  const [methodFilter, setMethodFilter] = useState(initialFilters.methodFilter)
  const [macroFilter, setMacroFilter] = useState(initialFilters.macroFilter)
  const [contextFilter, setContextFilter] = useState(initialFilters.contextFilter)
  const [dateOriginFilter, setDateOriginFilter] = useState(initialFilters.dateOriginFilter)
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>(initialFilters.directionFilter)
  const [elementQuery, setElementQuery] = useState(initialFilters.elementQuery)
  const [exportStatus, setExportStatus] = useState('')

  useEffect(() => {
    if (!route || !route.startsWith('#analise')) return
    const parsed = parseAnalysisHash(route)
    setMethodFilter(parsed.methodFilter)
    setMacroFilter(parsed.macroFilter)
    setContextFilter(parsed.contextFilter)
    setDateOriginFilter(parsed.dateOriginFilter)
    setDirectionFilter(parsed.directionFilter)
    setElementQuery(parsed.elementQuery)
  }, [route])

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!window.location.hash.startsWith('#analise')) return
    const nextHash = analysisHref({
      metodo: methodFilter,
      macro: macroFilter,
      contexto: contextFilter,
      direcao: directionFilter,
      origem: dateOriginFilter,
      busca: elementQuery,
    })
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash)
    }
  }, [methodFilter, macroFilter, contextFilter, dateOriginFilter, directionFilter, elementQuery])

  useEffect(() => {
    const controller = new AbortController()
    void api<Coverage[]>('/personal/evidence/coverage', { signal: controller.signal })
      .then(setCoverage)
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Falha ao carregar a cobertura.')
      })
    return () => controller.abort()
  }, [])

  const { nodeLabels, macrosByNode, activeMacros, activeCandidatesByMacro, totalAtlasCandidates } = useMemo(() => {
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

    const latestNodes = Array.from(latestOntologyNodes(foundation.ontology.nodes).values())
    const activeMacros = latestNodes
      .filter((node) => node.kind === 'macrodominio')
      .map((node) => ({ id: node.id, label: node.label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))

    const activeCandidates = latestNodes.filter((node) => node.kind !== 'macrodominio')
    const activeCandidatesByMacro = new Map<string, Set<string>>()
    for (const macro of activeMacros) activeCandidatesByMacro.set(macro.id, new Set<string>())
    for (const candidate of activeCandidates) {
      const key = `${candidate.id}:${candidate.version}`
      for (const macro of macrosByNode.get(key) ?? []) {
        const bucket = activeCandidatesByMacro.get(macro.id)
        if (bucket) bucket.add(candidate.id)
      }
    }

    return {
      nodeLabels,
      macrosByNode,
      activeMacros,
      activeCandidatesByMacro,
      totalAtlasCandidates: activeCandidates.length,
    }
  }, [foundation.ontology.nodes, foundation.ontology.relations])

  const active = useMemo(() => coverage?.filter((row) => row.active_revision) ?? [], [coverage])
  const inactiveCount = (coverage?.length ?? 0) - active.length

  const activeLinkedNodeIds = useMemo(() => new Set(active.map((row) => row.node_id)), [active])

  // Ordem estritamente alfabética por macrodomínio do catálogo ativo, sem ranking ou escore.
  const atlasCoverageGaps = useMemo<AtlasGapEntry[]>(() => {
    return activeMacros.map((macro) => {
      const candidates = activeCandidatesByMacro.get(macro.id) ?? new Set<string>()
      let linkedCount = 0
      for (const candidateId of candidates) {
        if (activeLinkedNodeIds.has(candidateId)) linkedCount += 1
      }
      const totalCandidates = candidates.size
      return {
        id: macro.id,
        label: macro.label,
        totalCandidates,
        linkedCount,
        unlinkedCount: Math.max(0, totalCandidates - linkedCount),
      }
    })
  }, [activeMacros, activeCandidatesByMacro, activeLinkedNodeIds])

  const totalLinkedAtlasCandidates = useMemo(() => {
    const latest = latestOntologyNodes(foundation.ontology.nodes)
    let count = 0
    for (const node of latest.values()) {
      if (node.kind !== 'macrodominio' && activeLinkedNodeIds.has(node.id)) count += 1
    }
    return count
  }, [foundation.ontology.nodes, activeLinkedNodeIds])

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

  const matrixMethods = useMemo(() => {
    const extras = methods.filter((method) => !(canonicalMethods as readonly string[]).includes(method))
    return [...canonicalMethods, ...extras]
  }, [methods])

  const macroOptions = useMemo(() => {
    const map = new Map<string, MacroRef>()
    active.forEach((row) => {
      for (const macro of rowMacros(row)) map.set(macro.id, macro)
    })
    if (macroFilter !== 'todos' && !map.has(macroFilter)) {
      const known = activeMacros.find((macro) => macro.id === macroFilter)
      if (known) map.set(known.id, known)
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
  }, [active, macrosByNode, macroFilter, activeMacros])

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

  const dateOriginOptions = useMemo(() => {
    const set = new Set<string>()
    active.forEach((row) => rowDateOrigins(row).forEach((origin) => set.add(origin)))
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [active])

  const filtered = useMemo(() => active.filter((row) => {
    if (methodFilter !== 'todos' && !row.methods.includes(methodFilter)) return false
    if (macroFilter !== 'todos' && !rowMacros(row).some((macro) => macro.id === macroFilter)) return false
    if (contextFilter === NO_CONTEXT_ID && row.contexts.length > 0) return false
    if (contextFilter !== 'todos' && contextFilter !== NO_CONTEXT_ID && !row.contexts.includes(contextFilter)) return false
    if (dateOriginFilter !== 'todos' && !rowDateOrigins(row).includes(dateOriginFilter)) return false
    if (directionFilter === 'contraria' && row.contrary === 0) return false
    if (directionFilter === 'inconclusiva' && row.inconclusive === 0) return false
    if (directionFilter === 'relacionada' && relatedLinksOf(row) === 0) return false
    return true
  }), [active, methodFilter, macroFilter, contextFilter, dateOriginFilter, directionFilter, macrosByNode])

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

  const byDateOrigin = useMemo<DateOriginCount[]>(() => {
    const map = new Map<string, DateOriginCount>()
    filtered.forEach((row) => {
      for (const origin of rowDateOrigins(row)) {
        const current = map.get(origin) ?? { origin, elements: 0 }
        current.elements += 1
        map.set(origin, current)
      }
    })
    return Array.from(map.values()).sort((a, b) => b.elements - a.elements
      || a.origin.localeCompare(b.origin, 'pt-BR'))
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

  const byMonth = useMemo<MonthCount[]>(() => {
    const map = new Map<string, number>()
    filtered.forEach((row) => {
      const months = new Set<string>()
      const first = row.first_observed?.slice(0, 7)
      const last = row.last_observed?.slice(0, 7)
      if (first && /^\d{4}-\d{2}$/.test(first)) months.add(first)
      if (last && /^\d{4}-\d{2}$/.test(last)) months.add(last)
      months.forEach((month) => {
        map.set(month, (map.get(month) ?? 0) + 1)
      })
    })
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, elements]) => ({ month, label: formatMonthLabel(month), elements }))
  }, [filtered])

  const hasActiveFilters =
    methodFilter !== 'todos'
    || macroFilter !== 'todos'
    || contextFilter !== 'todos'
    || dateOriginFilter !== 'todos'
    || directionFilter !== 'todos'
    || elementQuery.trim() !== ''

  const clearFilters = () => {
    setMethodFilter('todos')
    setMacroFilter('todos')
    setContextFilter('todos')
    setDateOriginFilter('todos')
    setDirectionFilter('todos')
    setElementQuery('')
  }

  const toggleMethod = (method: string) =>
    setMethodFilter((current) => (current === method ? 'todos' : method))

  const toggleMacro = (macroId: string) =>
    setMacroFilter((current) => (current === macroId ? 'todos' : macroId))

  const toggleContext = (ctxId: string) =>
    setContextFilter((current) => (current === ctxId ? 'todos' : ctxId))

  const toggleDateOrigin = (origin: string) =>
    setDateOriginFilter((current) => (current === origin ? 'todos' : origin))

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
    if (dateOriginFilter !== 'todos') {
      chips.push({ key: 'dateOrigin', text: `Origem da data: ${dateOriginFilter}`, clear: () => setDateOriginFilter('todos') })
    }
    if (directionFilter !== 'todos') {
      chips.push({ key: 'direction', text: `Situação: ${directionLabels[directionFilter]}`, clear: () => setDirectionFilter('todos') })
    }
    if (elementQuery.trim() !== '') {
      chips.push({ key: 'query', text: `Busca: "${elementQuery.trim()}"`, clear: () => setElementQuery('') })
    }
    return chips
  }, [methodFilter, macroFilter, contextFilter, dateOriginFilter, directionFilter, elementQuery, macroOptions, contextOptions])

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
        date_origin: dateOriginFilter,
        direction: directionFilter,
        element_query: elementQuery.trim() || null,
      },
      descriptive_summary: {
        filtered_elements: filtered.length,
        exported_elements: visibleElements.length,
        distinct_macrodomains: distinctMacros,
        distinct_methods: distinctMethods,
        distinct_contexts: distinctContexts,
        multi_method_elements: multiMethod,
        total_links: links,
        related_links: related,
        contrary_links: contrary,
        inconclusive_links: inconclusive,
      },
      monthly_distribution: byMonth.map((entry) => ({
        month: entry.month,
        elements: entry.elements,
      })),
      date_origin_summary: byDateOrigin.map((entry) => ({
        date_origin: entry.origin,
        elements: entry.elements,
      })),
      atlas_coverage_gaps: {
        absence_note: ABSENCE_OF_EVIDENCE_NOTE,
        total_active_characteristics: totalAtlasCandidates,
        linked_characteristics: totalLinkedAtlasCandidates,
        unlinked_characteristics: Math.max(0, totalAtlasCandidates - totalLinkedAtlasCandidates),
        macrodomains: atlasCoverageGaps.map((entry) => ({
          id: entry.id,
          label: entry.label,
          total_characteristics: entry.totalCandidates,
          linked_characteristics: entry.linkedCount,
          unlinked_characteristics: entry.unlinkedCount,
        })),
      },
      elements: visibleElements.map((row) => ({
        node_id: row.node_id,
        label: label(row),
        revision: row.revision,
        macrodomains: rowMacros(row).map((m) => ({ id: m.id, label: m.label })),
        methods: row.methods,
        date_origins: rowDateOrigins(row),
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
    const filterSummary = `metodo=${methodFilter}; macrodominio=${macroFilter}; contexto=${contextFilter}; origem_data=${dateOriginFilter}; situacao=${directionFilter}; busca=${elementQuery.trim() || 'nenhuma'}`
    const headerComments = [
      `# proveniencia: /api/personal/evidence/coverage (revisao ativa do Atlas)`,
      `# ontologia: ${foundation.ontology.release}`,
      `# exportado_em: ${exportedAt}`,
      `# filtros: ${filterSummary}`,
      `# lacunas_atlas_resumo: ${totalLinkedAtlasCandidates} com vinculos / ${Math.max(0, totalAtlasCandidates - totalLinkedAtlasCandidates)} sem vinculos de ${totalAtlasCandidates} caracteristicas ativas (ausencia de vinculo nao indica ausencia de caracteristica)`,
      `# revisoes_anteriores_omitidas: ${inactiveCount}`,
      `# abstencao_cientifica: ${SCIENTIFIC_ABSTENTION}`,
    ]
    const columns = [
      'node_id', 'label', 'revision', 'macrodomains', 'methods', 'date_origins', 'contexts',
      'links', 'related_links', 'contrary_links', 'inconclusive_links', 'first_observed', 'last_observed',
    ]
    const rows = visibleElements.map((row) => [
      row.node_id,
      label(row),
      row.revision,
      rowMacros(row).map((m) => m.label).join(' | '),
      row.methods.map(methodLabel).join(' | '),
      rowDateOrigins(row).join(' | '),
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
            {dateOriginOptions.length > 0 && (
              <label>Origem da data
                <select value={dateOriginFilter} onChange={(event) => setDateOriginFilter(event.target.value)}>
                  <option value="todos">Todas</option>
                  {dateOriginOptions.map((origin) => <option key={origin} value={origin}>{origin}</option>)}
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

          {active.length > 0 && (
            <p className="analysis-live-summary muted small" role="status" aria-live="polite">
              Exibindo {visibleElements.length} de {active.length} {active.length === 1 ? 'elemento' : 'elementos'} da revisão atual
              {activeFilterChips.length > 0 ? ` (${activeFilterChips.length} ${activeFilterChips.length === 1 ? 'filtro ativo' : 'filtros ativos'})` : ''}.
            </p>
          )}

          {active.length === 0 && <p>Ainda não há vínculos à revisão atual do Atlas.</p>}
          {active.length > 0 && filtered.length === 0 && (
            <div className="empty-filter-box" role="status">
              <p>Nenhum elemento corresponde aos filtros ativos.</p>
              <button type="button" className="button secondary" onClick={clearFilters}>
                Restaurar todos os elementos
              </button>
            </div>
          )}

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
                            {entry.elements} {entry.elements === 1 ? 'elemento' : 'elementos'} · {entry.links} {entry.links === 1 ? 'vínculo' : 'vínculos'}
                            {entry.contrary > 0 ? ` · ${entry.contrary} ${entry.contrary === 1 ? 'contrário' : 'contrários'}` : ''}
                          </span>
                        </button>
                        {entry.id !== NO_MACRO_ID && (
                          <a className="chart-bar-atlas-link" href={atlasHref(entry.id)}>Abrir macrodomínio no Atlas</a>
                        )}
                      </li>
                    )
                  })}
                </ul>
                <p id="chart-macro-note" className="muted small">Selecione uma barra para filtrar por macrodomínio. Agrupamento descritivo pelos macrodomínios declarados na ontologia ativa ({foundation.ontology.release}). Um elemento associado a mais de um macrodomínio aparece em cada um deles.</p>
              </figure>
            </div>

            <div className="charts-row">
              <figure className="chart-card" aria-labelledby="chart-direction-title" aria-describedby="chart-direction-note">
                <figcaption><h3 id="chart-direction-title">Situação declarada dos vínculos</h3></figcaption>
                <ul className="chart-bars">
                  {directionRows.map((entry) => {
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
                            <rect x="0" y="0" width={links > 0 ? (entry.count / links) * 100 : 0} height="8" className={entry.barClass} rx="1.5" opacity="0.9" />
                          </svg>
                          <span className="chart-count">{entry.count} de {links} {links === 1 ? 'vínculo' : 'vínculos'}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <p id="chart-direction-note" className="muted small">Selecione uma barra para filtrar elementos com ao menos um vínculo nessa situação. Contagem bruta de vínculos conforme a direção declarada pelo participante. Vínculos relacionados e contrários não se cancelam e não compõem escore líquido.</p>
              </figure>

              <figure className="chart-card" aria-labelledby="chart-context-title" aria-describedby="chart-context-note">
                <figcaption><h3 id="chart-context-title">Contextos declarados nos elementos</h3></figcaption>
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
                <p id="chart-context-note" className="muted small">Selecione uma barra para filtrar por contexto. Cada elemento conta uma vez por contexto declarado em seus vínculos. Contextos ausentes são mostrados explicitamente sem imputação.</p>
              </figure>
            </div>

            <div className="charts-row">
              <figure className="chart-card" aria-labelledby="chart-date-origin-title" aria-describedby="chart-date-origin-note">
                <figcaption><h3 id="chart-date-origin-title">Origem declarada da data das fontes</h3></figcaption>
                <ul className="chart-bars">
                  {byDateOrigin.map((entry) => {
                    const activeBar = dateOriginFilter === entry.origin
                    return (
                      <li key={entry.origin}>
                        <button
                          type="button"
                          className="chart-bar-button"
                          aria-pressed={activeBar}
                          onClick={() => toggleDateOrigin(entry.origin)}
                        >
                          <span className="chart-bar-label">
                            {entry.origin}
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
                <p id="chart-date-origin-note" className="muted small">Selecione uma barra para filtrar pela origem da data informada. Datas de importação ou registro em UTC não correspondem necessariamente ao momento original do fenômeno observado.</p>
              </figure>

              {temporalWindow && (
                <figure className="chart-card" aria-labelledby="chart-temporal-title" aria-describedby="chart-temporal-note">
                  <figcaption><h3 id="chart-temporal-title">Faixas de datas disponíveis das fontes</h3></figcaption>
                  <p className="muted small">Janela observada no recorte: {shortDate(temporalWindow.earliest)} a {shortDate(temporalWindow.latest)}.</p>
                  <ul className="chart-bars">
                    {filtered.map((row) => {
                      const span = Math.max(1, temporalWindow.maxMs - temporalWindow.minMs)
                      const startMs = parseDayMs(row.first_observed)
                      const endMs = parseDayMs(row.last_observed)
                      const rawX = ((startMs - temporalWindow.minMs) / span) * 100
                      const rawW = ((Math.max(endMs, startMs) - startMs) / span) * 100
                      const width = temporalWindow.maxMs === temporalWindow.minMs ? 100 : Math.max(4, Math.min(100 - rawX, rawW))
                      const x = temporalWindow.maxMs === temporalWindow.minMs ? 0 : Math.min(100 - width, Math.max(0, rawX))
                      const originLabel = row.methods.length === 1 ? observationDateOrigin(row.methods[0]) : 'Datas disponíveis das fontes'
                      return (
                        <li key={row.node_id}>
                          <a className="timeline-label" href={atlasHref(row.node_id)}>{label(row)}</a>
                          <svg className="temporal-span-svg" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                            <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                            <rect x={x} y="0" width={width} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
                          </svg>
                          <span className="chart-count">
                            {originLabel}: {shortDate(row.first_observed)} a {shortDate(row.last_observed)}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                  <p id="chart-temporal-note" className="muted small">Cada barra mostra apenas o intervalo entre a primeira e a última data registrada na revisão atual para o elemento. Não representa tendência longitudinal, estabilidade ou mudança psicológica.</p>
                </figure>
              )}

              {byMonth.length > 0 && (
                <figure className="chart-card" aria-labelledby="chart-month-title" aria-describedby="chart-month-note">
                  <figcaption><h3 id="chart-month-title">Distribuição mensal das datas disponíveis</h3></figcaption>
                  <ul className="chart-bars">
                    {byMonth.map((entry) => (
                      <li key={entry.month}>
                        <span className="chart-bar-label">{entry.label}</span>
                        <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                          <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                          <rect x="0" y="0" width={(entry.elements / filtered.length) * 100} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
                        </svg>
                        <span className="chart-count">{entry.elements} de {filtered.length} {filtered.length === 1 ? 'elemento filtrado' : 'elementos filtrados'}</span>
                      </li>
                    ))}
                  </ul>
                  <p id="chart-month-note" className="muted small">Contagem descritiva dos meses em que aparece a primeira ou a última data disponível de cada elemento filtrado. Não representa trajetória longitudinal, frequência real do fenômeno nem taxa de mudança.</p>
                </figure>
              )}
            </div>

            <section className="section-card" aria-labelledby="analysis-matrix-title" aria-describedby="analysis-matrix-note">
              <h2 id="analysis-matrix-title">Matriz descritiva elemento × método</h2>
              <p className="muted small">Presença de vínculos por método nos elementos exibidos (ordem alfabética). Role horizontalmente dentro da tabela em telas estreitas.</p>
              {visibleElements.length === 0 ? (
                <p role="status">Nenhum elemento exibido para montar a matriz com a busca atual.</p>
              ) : (
                <div className="matrix-scroll" role="region" aria-label="Matriz descritiva elemento por método" tabIndex={0}>
                  <table className="analysis-matrix">
                    <caption>Presença descritiva de métodos por elemento exibido (ordem alfabética; sem escore ou hierarquia)</caption>
                    <thead>
                      <tr>
                        <th scope="col">Elemento do Atlas</th>
                        {matrixMethods.map((method) => (
                          <th key={method} scope="col">{methodLabel(method)}</th>
                        ))}
                        <th scope="col">Vínculos totais</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleElements.map((row) => (
                        <tr key={row.node_id}>
                          <th scope="row">
                            <a href={atlasHref(row.node_id)}>{label(row)}</a>
                          </th>
                          {matrixMethods.map((method) => {
                            const present = row.methods.includes(method)
                            return (
                              <td key={method} className={present ? 'matrix-present' : 'matrix-absent'}>
                                {present ? <span className="matrix-badge">Com vínculo</span> : <span aria-label="Sem vínculo">—</span>}
                              </td>
                            )
                          })}
                          <td className="matrix-num">{row.links}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p id="analysis-matrix-note" className="muted small">{MATRIX_NON_INDEPENDENCE_NOTE}</p>
            </section>

            <section className="section-card" aria-labelledby="analysis-elements-title" aria-describedby="analysis-elements-note">
              <div className="element-breakdown-header">
                <h2 id="analysis-elements-title">Detalhamento descritivo por elemento</h2>
                <label className="element-search-label">
                  Filtrar elementos por nome ou identificador
                  <input
                    type="search"
                    value={elementQuery}
                    onChange={(event) => setElementQuery(event.target.value)}
                    placeholder="Filtrar por nome, identificador ou macrodomínio"
                  />
                </label>
              </div>
              <p id="analysis-elements-note" className="muted small">Ordem alfabética do catálogo, sem classificação, escore ou hierarquia de evidência. Expanda um elemento para consultar a proveniência das contagens.</p>
              {visibleElements.length === 0 ? (
                <div className="empty-filter-box" role="status">
                  <p>Nenhum elemento corresponde à busca informada.</p>
                  <button type="button" className="button secondary" onClick={() => setElementQuery('')}>
                    Limpar busca
                  </button>
                </div>
              ) : (
                <ul className="element-breakdown-list">
                  {visibleElements.map((row) => {
                    const macros = rowMacros(row)
                    const rowRelated = relatedLinksOf(row)
                    const origins = rowDateOrigins(row)
                    return (
                      <li key={row.node_id}>
                        <details className="element-breakdown-card">
                          <summary>
                            <span className="element-breakdown-title">{label(row)}</span>
                            <span className="chart-count">
                              {row.links} {row.links === 1 ? 'vínculo' : 'vínculos'} · {row.methods.length} {row.methods.length === 1 ? 'método' : 'métodos'}
                              {row.contrary > 0 ? ` · ${row.contrary} ${row.contrary === 1 ? 'contrário' : 'contrários'}` : ''}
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
                              <dt>Origem declarada da data</dt>
                              <dd>{origins.join(', ')}</dd>
                              <dt>Janela de datas disponíveis</dt>
                              <dd>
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

          {atlasCoverageGaps.length > 0 && (
            <section className="section-card" aria-labelledby="analysis-gaps-title" aria-describedby="analysis-gaps-note">
              <h2 id="analysis-gaps-title">Lacunas descritivas de cobertura do Atlas</h2>
              <p className="muted small">
                Catálogo ativo da ontologia {foundation.ontology.release}: {totalLinkedAtlasCandidates} de {totalAtlasCandidates} características com ao menos um vínculo registrado ({Math.max(0, totalAtlasCandidates - totalLinkedAtlasCandidates)} ainda sem vínculos). Ordem alfabética por macrodomínio.
              </p>
              <ul className="chart-bars">
                {atlasCoverageGaps.map((entry) => {
                  const linkedWidth = entry.totalCandidates > 0 ? (entry.linkedCount / entry.totalCandidates) * 100 : 0
                  return (
                    <li key={entry.id} className="chart-bar-row">
                      <div className="gap-row-header">
                        <span className="chart-bar-label">{entry.label}</span>
                        <a className="chart-bar-atlas-link" href={atlasHref(entry.id)}>Abrir macrodomínio no Atlas</a>
                      </div>
                      <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                        <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                        <rect x="0" y="0" width={linkedWidth} height="8" className="bar-accent" rx="1.5" opacity="0.85" />
                      </svg>
                      <span className="chart-count">
                        {entry.linkedCount} com vínculos · {entry.unlinkedCount} ainda sem vínculos (de {entry.totalCandidates} {entry.totalCandidates === 1 ? 'característica' : 'características'})
                      </span>
                    </li>
                  )
                })}
              </ul>
              <p id="analysis-gaps-note" className="muted small">{ABSENCE_OF_EVIDENCE_NOTE}</p>
            </section>
          )}

          <section className="section-card" aria-labelledby="analysis-summary-title">
            <h2 id="analysis-summary-title">Resumo descritivo</h2>
            <dl>
              <dt>Elementos com vínculos exibidos</dt>
              <dd>{filtered.length} de {active.length} na revisão atual{inactiveCount > 0 ? ` (${inactiveCount} de revisões anteriores omitidos)` : ''}</dd>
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
            {inactiveCount > 0 && (
              <p className="muted small" role="note">
                Omissão de revisões anteriores: {inactiveCount} {inactiveCount === 1 ? 'registro vinculado a revisão anterior do Atlas foi omitido' : 'registros vinculados a revisões anteriores do Atlas foram omitidos'} desta visão da revisão atual. Consulte o histórico completo no Human Identity Atlas.
              </p>
            )}
                        <p className="muted">Proveniência: contagens derivadas de <code>/api/personal/evidence/coverage</code>, restritas à revisão atual do Atlas (versão da ontologia {foundation.ontology.release}). A abstenção de inferência conjunta permanece: estas contagens não combinam métodos em escore, não estimam concordância, não inferem precisão psicométrica e não sustentam diagnóstico.</p>
            <a className="text-link" href="#atlas">Abrir o Human Identity Atlas</a>
          </section>
        </>
      )}
    </section>
  )
}
