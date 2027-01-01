import { useEffect, useMemo, useState } from 'react'
import { currentPage } from './navigation'
import type { Foundation } from './api'
import { analysisHref, atlasHref } from './atlas-links'
import { downloadTextFile } from './protocol-reports'
import {
  buildSkaeLineageMatrix,
  buildSkaeLineageMatrixBody,
  collectSkaeLineageRows,
  KIND_LABELS,
  RELATION_LABELS,
  renderSkaeLineageCsv,
  renderSkaeLineageHtml,
  SKAE_LINEAGE_ABSTENTION,
  SOURCE_CATALOG_LABELS,
  type SkaeLineageFilters,
  type SkaeLineageRow,
} from './skae-lineage-reports'


const INITIAL_FAMILY_LIMIT = 15

interface LineageExplorerState {
  relation: string
  language: string
  sourceCatalog: string
  kind: string
  lineageStatus: '' | 'vinculado' | 'sem_linhagem_canonica'
  query: string
  construct: string
}

const EMPTY_LINEAGE_STATE: LineageExplorerState = {
  relation: '', language: '', sourceCatalog: '', kind: '', lineageStatus: '', query: '', construct: '',
}

interface LineageOptionSets {
  relations: ReadonlySet<string>
  languages: ReadonlySet<string>
  catalogs: ReadonlySet<string>
  kinds: ReadonlySet<string>
  constructs: ReadonlySet<string>
}

// Lote Accelerated 18: filtros descritivos da linhagem SKAE registrados no endereço
// (#catalogo?busca=…&relacao=…&idioma=…&origem=…&tipo=…&linhagem=…&constructo=…).
function readLineageState(hash: string, sets: LineageOptionSets): LineageExplorerState {
  if (currentPage(hash) !== 'catalogo') return EMPTY_LINEAGE_STATE
  const index = hash.indexOf('?')
  const params = new URLSearchParams(index >= 0 ? hash.slice(index + 1) : '')
  const pick = (key: string, allowed: ReadonlySet<string>) => {
    const value = params.get(key) ?? ''
    return allowed.has(value) ? value : ''
  }
  const lineage = params.get('linhagem') ?? ''
  return {
    relation: pick('relacao', sets.relations),
    language: pick('idioma', sets.languages),
    sourceCatalog: pick('origem', sets.catalogs),
    kind: pick('tipo', sets.kinds),
    lineageStatus: lineage === 'vinculado' || lineage === 'sem_linhagem_canonica' ? lineage : '',
    query: params.get('busca') ?? '',
    construct: pick('constructo', sets.constructs),
  }
}

function lineageHref(state: LineageExplorerState): string {
  const params = new URLSearchParams()
  if (state.query.trim()) params.set('busca', state.query.trim())
  if (state.relation) params.set('relacao', state.relation)
  if (state.language) params.set('idioma', state.language)
  if (state.sourceCatalog) params.set('origem', state.sourceCatalog)
  if (state.kind) params.set('tipo', state.kind)
  if (state.lineageStatus) params.set('linhagem', state.lineageStatus)
  if (state.construct) params.set('constructo', state.construct)
  const encoded = params.toString()
  return encoded ? '#catalogo?' + encoded : '#catalogo'
}

export function SkaeLineageExplorer({ foundation }: { foundation: Foundation }) {
  const [relation, setRelation] = useState('')
  const [language, setLanguage] = useState('')
  const [sourceCatalog, setSourceCatalog] = useState('')
  const [kind, setKind] = useState('')
  const [lineageStatus, setLineageStatus] = useState<'' | 'vinculado' | 'sem_linhagem_canonica'>('')
  const [query, setQuery] = useState('')
  const [familyLimit, setFamilyLimit] = useState(INITIAL_FAMILY_LIMIT)
  const [digest, setDigest] = useState('')
  const [construct, setConstruct] = useState('')
  const [exportStatus, setExportStatus] = useState('')
  const [addressReady, setAddressReady] = useState(false)

  const allRows = useMemo(() => collectSkaeLineageRows(foundation), [foundation])

  const options = useMemo(() => {
    const relations = [...new Set(allRows.map((r) => r.relation).filter((v): v is string => Boolean(v)))].sort()
    const languages = [...new Set(allRows.map((r) => r.language))].sort()
    const catalogs = [...new Set(allRows.map((r) => r.source_catalog))].sort()
    const kinds = [...new Set(allRows.map((r) => r.kind))].sort()
    return { relations, languages, catalogs, kinds }
  }, [allRows])

  const optionSets: LineageOptionSets = useMemo(() => ({
    relations: new Set(options.relations),
    languages: new Set(options.languages),
    catalogs: new Set(options.catalogs),
    kinds: new Set(options.kinds),
    constructs: new Set(foundation.ontology.nodes.map((node) => node.id)),
  }), [options, foundation])

  const applyState = (next: LineageExplorerState) => {
    setRelation(next.relation)
    setLanguage(next.language)
    setSourceCatalog(next.sourceCatalog)
    setKind(next.kind)
    setLineageStatus(next.lineageStatus)
    setQuery(next.query)
    setConstruct(next.construct)
    setFamilyLimit(INITIAL_FAMILY_LIMIT)
  }

  // Lê o recorte do endereço ao abrir a página.
  useEffect(() => {
    const initial = readLineageState(window.location.hash, optionSets)
    applyState(initial)
    setAddressReady(true)
    if (lineageHref(initial) !== '#catalogo') {
      document.getElementById('linhagem-skae')?.scrollIntoView({ block: 'start' })
    }
    // Executado uma vez, na montagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Registra os filtros no endereço sem criar entradas no histórico e sem disparar hashchange.
  useEffect(() => {
    if (!addressReady || currentPage(window.location.hash) !== 'catalogo') return
    const next = lineageHref({ relation, language, sourceCatalog, kind, lineageStatus, query, construct })
    if (window.location.hash !== next) window.history.replaceState(null, '', next)
  }, [addressReady, relation, language, sourceCatalog, kind, lineageStatus, query, construct])

  // Aplica filtros vindos de uma navegação pelo endereço (voltar/avançar ou um link com parâmetros).
  useEffect(() => {
    function applyFromHash() {
      if (currentPage(window.location.hash) !== 'catalogo') return
      const next = readLineageState(window.location.hash, optionSets)
      applyState(next)
      const canonical = lineageHref(next)
      if (window.location.hash !== canonical) window.history.replaceState(null, '', canonical)
      if (canonical !== '#catalogo') document.getElementById('linhagem-skae')?.scrollIntoView({ block: 'start' })
    }
    window.addEventListener('hashchange', applyFromHash)
    return () => window.removeEventListener('hashchange', applyFromHash)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionSets])

  const constructLabels = useMemo(() => {
    const map = new Map<string, string>()
    for (const node of foundation.ontology.nodes) map.set(node.id, node.label)
    return map
  }, [foundation])

  const filters: SkaeLineageFilters = useMemo(
    () => ({
      relation: relation || undefined,
      language: language || undefined,
      source_catalog: sourceCatalog || undefined,
      kind: kind || undefined,
      lineage_status: lineageStatus || undefined,
      query: query || undefined,
      construct: construct || undefined,
    }),
    [relation, language, sourceCatalog, kind, lineageStatus, query, construct],
  )

  const matrixBody = useMemo(
    () => buildSkaeLineageMatrixBody(foundation, allRows, filters),
    [foundation, allRows, filters],
  )

  const rowsByCanonical = useMemo(() => {
    const map = new Map<string, SkaeLineageRow[]>()
    for (const row of matrixBody.registros) {
      if (!row.canonical_id) continue
      const list = map.get(row.canonical_id)
      if (list) list.push(row)
      else map.set(row.canonical_id, [row])
    }
    return map
  }, [matrixBody.registros])

  const unlinkedRows = useMemo(
    () => matrixBody.registros.filter((row) => !row.canonical_id),
    [matrixBody.registros],
  )

  useEffect(() => {
    let active = true
    setDigest('')
    void buildSkaeLineageMatrix(foundation, allRows, filters).then((matrix) => {
      if (active) setDigest(matrix.matrix_sha256)
    })
    return () => {
      active = false
    }
  }, [foundation, allRows, filters])

  const hasFilters = Boolean(relation || language || sourceCatalog || kind || lineageStatus || query.trim() || construct)

  function clearFilters() {
    setRelation('')
    setLanguage('')
    setSourceCatalog('')
    setKind('')
    setLineageStatus('')
    setQuery('')
    setConstruct('')
    setFamilyLimit(INITIAL_FAMILY_LIMIT)
    setExportStatus('')
  }

  async function handleExport(format: 'json' | 'csv' | 'html') {
    const matrix = await buildSkaeLineageMatrix(foundation, allRows, filters)
    const shortHash = matrix.matrix_sha256.slice(0, 12)
    if (format === 'json') {
      downloadTextFile(
        `hirs-matriz-linhagem-skae-${shortHash}.json`,
        JSON.stringify(matrix, null, 2) + '\n',
        'application/json;charset=utf-8',
      )
      setExportStatus(`Matriz JSON exportada (SHA-256 ${shortHash}).`)
    } else if (format === 'csv') {
      downloadTextFile(
        `hirs-matriz-linhagem-skae-${shortHash}.csv`,
        renderSkaeLineageCsv(matrix),
        'text/csv;charset=utf-8',
      )
      setExportStatus(`Inventário CSV exportado (SHA-256 ${shortHash}).`)
    } else {
      downloadTextFile(
        `hirs-matriz-linhagem-skae-${shortHash}.html`,
        renderSkaeLineageHtml(matrix),
        'text/html;charset=utf-8',
      )
      setExportStatus(`Relatório HTML descritivo exportado (SHA-256 ${shortHash}).`)
    }
  }

  const r = matrixBody.resumo

  return (
    <section id="linhagem-skae" tabIndex={-1} className="card panel skae-lineage-explorer" aria-labelledby="skae-lineage-explorer-title">
      <h2 id="skae-lineage-explorer-title">Matriz parametrizada de linhagem e instrumentos · SKAE</h2>
      <p className="muted">
        Agrupamento determinístico de {r.familias_canonicas_catalogo} famílias canônicas e {r.total_registros_catalogo} fichas
        documentais (SKAE {foundation.skae.version}, OTA {foundation.skae_ota.version}, Expansão {foundation.skae_expansion.version}
        {foundation.skae_lineage ? `, Linhagem ${foundation.skae_lineage.version}` : ''}).
      </p>
      <p className="muted small">{SKAE_LINEAGE_ABSTENTION}</p>

      <div className="skae-lineage-kpis" role="region" aria-label="Contagens descritivas da linhagem SKAE">
        <div className="skae-lineage-kpi">
          <span className="skae-lineage-kpi-value">{r.registros_filtrados}</span>
          <span className="skae-lineage-kpi-label">Fichas filtradas</span>
        </div>
        <div className="skae-lineage-kpi">
          <span className="skae-lineage-kpi-value">{r.familias_canonicas_filtradas}</span>
          <span className="skae-lineage-kpi-label">Famílias canônicas</span>
        </div>
        <div className="skae-lineage-kpi">
          <span className="skae-lineage-kpi-value">{r.familias_com_multiplos_membros}</span>
          <span className="skae-lineage-kpi-label">Famílias com múltiplos membros</span>
        </div>
        <div className="skae-lineage-kpi">
          <span className="skae-lineage-kpi-value">{r.registros_com_vinculo_atlas}</span>
          <span className="skae-lineage-kpi-label">Com vínculo ao Atlas ({r.constructos_atlas_distintos} constructos)</span>
        </div>
      </div>

      <div className="protocol-explorer-filters skae-lineage-filters">
        <label>
          Buscar família ou ficha SKAE
          <input
            type="search"
            placeholder="Ex.: IPIP, WHO-5, inst-erq, português…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setFamilyLimit(INITIAL_FAMILY_LIMIT)
            }}
          />
        </label>
        <label>
          Relação de linhagem
          <select
            value={relation}
            onChange={(event) => {
              setRelation(event.target.value)
              setFamilyLimit(INITIAL_FAMILY_LIMIT)
            }}
          >
            <option value="">Todas as relações ({options.relations.length})</option>
            {options.relations.map((rel) => (
              <option key={rel} value={rel}>
                {RELATION_LABELS[rel] ?? rel}
              </option>
            ))}
          </select>
        </label>
        <label>
          Idioma da ficha
          <select
            value={language}
            onChange={(event) => {
              setLanguage(event.target.value)
              setFamilyLimit(INITIAL_FAMILY_LIMIT)
            }}
          >
            <option value="">Todos os idiomas ({options.languages.length})</option>
            {options.languages.map((lang) => (
              <option key={lang} value={lang}>
                {lang === 'nao_informado' ? 'Não informado' : lang}
              </option>
            ))}
          </select>
        </label>
        <label>
          Catálogo de origem
          <select
            value={sourceCatalog}
            onChange={(event) => {
              setSourceCatalog(event.target.value)
              setFamilyLimit(INITIAL_FAMILY_LIMIT)
            }}
          >
            <option value="">Todos os catálogos ({options.catalogs.length})</option>
            {options.catalogs.map((cat) => (
              <option key={cat} value={cat}>
                {SOURCE_CATALOG_LABELS[cat] ?? cat}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tipo de ficha
          <select
            value={kind}
            onChange={(event) => {
              setKind(event.target.value)
              setFamilyLimit(INITIAL_FAMILY_LIMIT)
            }}
          >
            <option value="">Todos os tipos ({options.kinds.length})</option>
            {options.kinds.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k] ?? k}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status de linhagem
          <select
            value={lineageStatus}
            onChange={(event) => {
              setLineageStatus(event.target.value as '' | 'vinculado' | 'sem_linhagem_canonica')
              setFamilyLimit(INITIAL_FAMILY_LIMIT)
            }}
          >
            <option value="">Todos os status</option>
            <option value="vinculado">Vinculado a família canônica</option>
            <option value="sem_linhagem_canonica">Sem linhagem canônica atribuída</option>
          </select>
        </label>
        {hasFilters && (
          <button type="button" className="button secondary" onClick={clearFilters}>
            Limpar filtros de linhagem
          </button>
        )}
      </div>

      <div className="protocol-export-actions">
        <button type="button" className="button secondary" onClick={() => void handleExport('json')}>
          Exportar matriz SKAE (JSON)
        </button>
        <button type="button" className="button secondary" onClick={() => void handleExport('csv')}>
          Exportar inventário SKAE (CSV)
        </button>
        <button type="button" className="button secondary" onClick={() => void handleExport('html')}>
          Exportar relatório SKAE (HTML)
        </button>
      </div>

      <p className="muted small skae-lineage-digest">
        Digest SHA-256 da fatia atual:{' '}
        <code data-testid="skae-lineage-sha256">{digest || 'calculando…'}</code>
      </p>
      {exportStatus && <p role="status" className="muted small">{exportStatus}</p>}

      <p className="muted small skae-lineage-filter-address" data-testid="skae-lineage-filter-address">
        Filtros descritivos registrados no endereço desta página:{' '}
        <code data-testid="skae-lineage-filter-address-value">
          {lineageHref({ relation, language, sourceCatalog, kind, lineageStatus, query, construct })}
        </code>.
        O endereço pode ser copiado ou recarregado para reabrir o mesmo recorte.
      </p>
      {construct && (
        <p className="muted small" role="status" data-testid="skae-lineage-construct-filter">
          Recorte por constructo do Atlas declarado nas fichas:{' '}
          <strong>{constructLabels.get(construct) ?? construct}</strong> (<code>{construct}</code>).{' '}
          Fichas deste recorte: {matrixBody.resumo.registros_filtrados}.{' '}
          <button type="button" className="button secondary" data-testid="skae-lineage-construct-clear" onClick={() => setConstruct('')}>
            Remover recorte por constructo
          </button>{' '}
          <a className="text-link" href={'#matriz-unificada?busca=' + encodeURIComponent(construct)}>
            Voltar ao cruzamento da matriz unificada
          </a>{' '}
          <a
            className="text-link"
            data-testid="skae-lineage-construct-protocols-link"
            href={'#biblioteca?' + new URLSearchParams({ nivel: 'todos', constructo: construct }).toString()}
          >
            Protocolos HMAA que declaram este constructo
          </a>
        </p>
      )}

      <div className="panel-links skae-lineage-crosslinks">
        <a className="text-link" href={analysisHref({ secao: 'governanca-catalogos' })}>
          Abrir auditoria de governança dos catálogos na Análise (HIAV)
        </a>
        <a className="text-link" href="#biblioteca">
          Explorar biblioteca de protocolos HMAA
        </a>
      </div>

      {matrixBody.familias.length > 0 ? (
        <div className="skae-lineage-family-list">
          {matrixBody.familias.slice(0, familyLimit).map((family) => {
            const members = rowsByCanonical.get(family.canonical_id) ?? []
            return (
              <details className="card skae-lineage-family-card" key={family.canonical_id}>
                <summary>
                  <strong>{family.label}</strong>{' '}
                  <span className="muted small">
                    (<code>{family.canonical_id}</code> · {family.member_count}{' '}
                    {family.member_count === 1 ? 'ficha' : 'fichas'}
                    {family.construct_count > 0 ? ` · ${family.construct_count} no Atlas` : ''})
                  </span>
                </summary>
                <div className="skae-lineage-family-body">
                  {family.source && (
                    <p className="small">
                      Fonte canônica: <a href={family.source}>{family.source}</a>
                    </p>
                  )}
                  <ul className="skae-lineage-members">
                    {members.map((member) => (
                      <li key={member.id}>
                        <strong>{member.title}</strong> (<code>{member.id}</code>) ·{' '}
                        {RELATION_LABELS[member.relation ?? ''] ?? member.relation ?? 'Sem relação'} ·{' '}
                        {SOURCE_CATALOG_LABELS[member.source_catalog] ?? member.source_catalog} ·{' '}
                        Idioma {member.language === 'nao_informado' ? 'não informado' : member.language}
                        {member.publication_year ? ` · ${member.publication_year}` : ''}
                        {member.source && (
                          <>
                            {' · '}
                            <a href={member.source}>Fonte documental</a>
                          </>
                        )}
                        {member.constructs.length > 0 && (
                          <span className="skae-lineage-constructs">
                            {' · Atlas: '}
                            {member.constructs.map((c, idx) => (
                              <span key={c.id}>
                                {idx > 0 ? ', ' : ''}
                                <a href={atlasHref(c.id)}>{c.label}</a>
                              </span>
                            ))}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            )
          })}
          {matrixBody.familias.length > familyLimit && (
            <button
              type="button"
              className="button secondary"
              onClick={() => setFamilyLimit((prev) => prev + INITIAL_FAMILY_LIMIT)}
            >
              Mostrar mais famílias canônicas ({matrixBody.familias.length - familyLimit} restantes)
            </button>
          )}
        </div>
      ) : (
        unlinkedRows.length === 0 && (
          <p className="empty">Nenhuma família ou ficha SKAE corresponde aos filtros selecionados.</p>
        )
      )}

      {unlinkedRows.length > 0 && (
        <details className="card skae-lineage-unlinked">
          <summary>
            Fichas sem linhagem canônica atribuída ({unlinkedRows.length})
          </summary>
          <p className="muted small">
            Registros presentes nos catálogos SKAE que ainda não possuem agrupamento em <code>skae-lineage.json</code>.
          </p>
          <ul className="skae-lineage-members">
            {unlinkedRows.map((row) => (
              <li key={row.id}>
                <strong>{row.title}</strong> (<code>{row.id}</code>) ·{' '}
                {SOURCE_CATALOG_LABELS[row.source_catalog] ?? row.source_catalog} ·{' '}
                {KIND_LABELS[row.kind] ?? row.kind}
                {row.source && (
                  <>
                    {' · '}
                    <a href={row.source}>Fonte documental</a>
                  </>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
