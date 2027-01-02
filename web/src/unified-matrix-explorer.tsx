import { useEffect, useMemo, useState } from 'react'
import { currentPage } from './navigation'
import { ArrowDownToLine, ArrowRight, Search } from 'lucide-react'
import type { Foundation } from './api'
import { analysisHref, atlasHref } from './atlas-links'
import {
  buildUnifiedCatalogCrosswalk,
  buildUnifiedCrosswalkCsv,
  buildUnifiedCrosswalkHtml,
  COVERAGE_LABELS,
  UNIFIED_MATRIX_ABSTENTION,
  type UnifiedCoverageCategory,
} from './unified-matrix-reports'
import {
  summarizeCrosswalkByMacrodomain,
  UnifiedMacroCoverageDistribution,
} from './unified-matrix-distribution'

type CoverageFilter = 'todos' | UnifiedCoverageCategory

const COVERAGE_FILTERS: readonly CoverageFilter[] = ['todos', 'protocolo_e_skae', 'apenas_protocolo', 'apenas_skae']

interface ExplorerFilters {
  coverage: CoverageFilter
  macro: string
  query: string
}

// Lote Accelerated 17: filtros descritivos do explorador registrados no endereço (#matriz-unificada?cobertura=…&macro=…&busca=…).
function readExplorerFilters(hash: string, macroIds: ReadonlySet<string>): ExplorerFilters {
  const index = hash.indexOf('?')
  const params = new URLSearchParams(index >= 0 ? hash.slice(index + 1) : '')
  const coverageRaw = params.get('cobertura') ?? 'todos'
  const macroRaw = params.get('macro') ?? 'todos'
  return {
    coverage: (COVERAGE_FILTERS as readonly string[]).includes(coverageRaw) ? (coverageRaw as CoverageFilter) : 'todos',
    macro: macroRaw === 'todos' || macroIds.has(macroRaw) ? macroRaw : 'todos',
    query: params.get('busca') ?? '',
  }
}

function explorerHref(filters: ExplorerFilters): string {
  const params = new URLSearchParams()
  if (filters.coverage !== 'todos') params.set('cobertura', filters.coverage)
  if (filters.macro !== 'todos') params.set('macro', filters.macro)
  if (filters.query.trim()) params.set('busca', filters.query.trim())
  const encoded = params.toString()
  return encoded ? '#matriz-unificada?' + encoded : '#matriz-unificada'
}

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function UnifiedMatrixExplorer({ foundation }: { foundation: Foundation }) {
  const crosswalk = useMemo(() => buildUnifiedCatalogCrosswalk(foundation), [foundation])
  const macroIds = useMemo(() => new Set(crosswalk.macrodominios.map((m) => m.id)), [crosswalk])
  const [initialFilters] = useState(() => readExplorerFilters(window.location.hash, macroIds))
  const [coverage, setCoverage] = useState<CoverageFilter>(initialFilters.coverage)
  const [macro, setMacro] = useState<string>(initialFilters.macro)
  const [query, setQuery] = useState(initialFilters.query)
  const [limit, setLimit] = useState(25)
  const [exportStatus, setExportStatus] = useState('')

  // Registra os filtros no endereço sem criar entradas no histórico e sem disparar hashchange.
  useEffect(() => {
    if (currentPage(window.location.hash) !== 'matriz-unificada') return
    const next = explorerHref({ coverage, macro, query })
    if (window.location.hash !== next) window.history.replaceState(null, '', next)
  }, [coverage, macro, query])

  // Aplica filtros vindos de uma navegação pelo endereço (por exemplo, voltar/avançar ou um link com parâmetros).
  useEffect(() => {
    function applyFromHash() {
      if (currentPage(window.location.hash) !== 'matriz-unificada') return
      const next = readExplorerFilters(window.location.hash, macroIds)
      setCoverage(next.coverage)
      setMacro(next.macro)
      setQuery(next.query)
      setLimit(25)
      // Parâmetros desconhecidos são descartados do endereço, mesmo quando os filtros resultantes não mudam.
      const canonical = explorerHref(next)
      if (window.location.hash !== canonical) window.history.replaceState(null, '', canonical)
    }
    window.addEventListener('hashchange', applyFromHash)
    return () => window.removeEventListener('hashchange', applyFromHash)
  }, [macroIds])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return crosswalk.rows.filter((row) => {
      if (coverage !== 'todos' && row.coverage_category !== coverage) return false
      if (macro !== 'todos' && row.macrodominio_id !== macro) return false
      if (q) {
        const hay = `${row.node_id} ${row.label} ${row.kind} ${row.macrodominio_label}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [crosswalk.rows, coverage, macro, query])

  // Distribuição descritiva: respeita cobertura e busca, mas não o filtro de macrodomínio,
  // para que todos os macrodomínios do recorte continuem comparáveis lado a lado.
  const distribution = useMemo(() => {
    const q = query.trim().toLowerCase()
    const rows = crosswalk.rows.filter((row) => {
      if (coverage !== 'todos' && row.coverage_category !== coverage) return false
      if (q) {
        const hay = [row.node_id, row.label, row.kind, row.macrodominio_label].join(' ').toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    return summarizeCrosswalkByMacrodomain(rows)
  }, [crosswalk.rows, coverage, query])

  const filterSummary = [
    coverage === 'todos' ? 'todas as coberturas' : COVERAGE_LABELS[coverage],
    macro === 'todos' ? 'todos os macrodomínios' : crosswalk.macrodominios.find((m) => m.id === macro)?.label ?? macro,
    query.trim() ? `busca="${query.trim()}"` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  function exportJson() {
    const payload = {
      ...crosswalk,
      filters: { coverage, macrodominio: macro, query: query.trim() || null },
      filtered_count: filtered.length,
      rows: filtered,
    }
    downloadText('hirs-matriz-unificada-catalogos.json', JSON.stringify(payload, null, 2) + '\n', 'application/json;charset=utf-8')
    setExportStatus(`Recorte JSON gerado com ${filtered.length} nós (sem alias nem narrativa).`)
  }

  function exportCsv() {
    downloadText('hirs-matriz-unificada-catalogos.csv', buildUnifiedCrosswalkCsv(filtered), 'text/csv;charset=utf-8')
    setExportStatus(`Recorte CSV gerado com ${filtered.length} nós (sem alias nem narrativa).`)
  }

  function exportHtml() {
    const html = buildUnifiedCrosswalkHtml(crosswalk, filtered, filterSummary)
    downloadText('hirs-matriz-unificada-catalogos.html', html, 'text/html;charset=utf-8')
    setExportStatus(`Relatório HTML imprimível gerado com ${filtered.length} nós (compatível com CSP).`)
  }

  return (
    <section className="unified-matrix-page" aria-labelledby="unified-matrix-heading">
      <div className="heading">
        <h1 id="unified-matrix-heading">Matriz unificada de catálogos</h1>
        <p>
          Cruzamento descritivo entre protocolos originais HMAA, registros e linhagem documental SKAE e nós da ontologia
          (revisão {crosswalk.ontology_release}).
        </p>
      </div>

      <div className="card panel unified-matrix-abstention" role="note" data-testid="unified-matrix-abstention">
        <strong>Abstenção científica explícita:</strong> {UNIFIED_MATRIX_ABSTENTION}
      </div>

      <div className="unified-matrix-kpis" aria-label="Resumo descritivo dos catálogos cruzados">
        <article className="card panel">
          <h2>Protocolos HMAA</h2>
          <p className="kpi-value" data-testid="unified-kpi-protocols">{crosswalk.total_protocols_catalog}</p>
          <p className="muted">Protocolos originais catalogados</p>
        </article>
        <article className="card panel">
          <h2>Registros SKAE</h2>
          <p className="kpi-value" data-testid="unified-kpi-skae">{crosswalk.total_skae_records_catalog}</p>
          <p className="muted">{crosswalk.total_skae_canonical_identities} famílias canônicas de linhagem</p>
        </article>
        <article className="card panel">
          <h2>Nós no cruzamento</h2>
          <p className="kpi-value" data-testid="unified-kpi-nodes">{crosswalk.total_crosswalk_nodes}</p>
          <p className="muted">
            {crosswalk.nodes_with_protocol_and_skae} com protocolo+SKAE · {crosswalk.nodes_protocol_only} só protocolo · {crosswalk.nodes_skae_only} só SKAE
          </p>
        </article>
      </div>

      <section className="card panel" aria-labelledby="unified-matrix-filters-title">
        <h2 id="unified-matrix-filters-title">Filtros descritivos e exportação</h2>
        <div className="unified-matrix-filters">
          <label>
            Cobertura observada
            <select
              data-testid="unified-filter-coverage"
              value={coverage}
              onChange={(event) => {
                setCoverage(event.target.value as CoverageFilter)
                setLimit(25)
              }}
            >
              <option value="todos">Todas as categorias ({crosswalk.total_crosswalk_nodes})</option>
              <option value="protocolo_e_skae">Protocolo HMAA + SKAE ({crosswalk.nodes_with_protocol_and_skae})</option>
              <option value="apenas_protocolo">Apenas protocolo HMAA ({crosswalk.nodes_protocol_only})</option>
              <option value="apenas_skae">Apenas registro SKAE ({crosswalk.nodes_skae_only})</option>
            </select>
          </label>
          <label>
            Macrodomínio
            <select
              data-testid="unified-filter-macro"
              value={macro}
              onChange={(event) => {
                setMacro(event.target.value)
                setLimit(25)
              }}
            >
              <option value="todos">Todos os macrodomínios ({crosswalk.macrodominios.length})</option>
              {crosswalk.macrodominios.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </label>
          <label>
            Buscar nó ou rótulo
            <span className="search-input-wrap">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                data-testid="unified-filter-query"
                placeholder="Ex.: atenção, memória, personalidade…"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setLimit(25)
                }}
              />
            </span>
          </label>
        </div>

        <div className="actions unified-matrix-actions">
          <button type="button" className="button secondary" data-testid="unified-export-json" onClick={exportJson}>
            <ArrowDownToLine size={16} aria-hidden="true" /> Exportar JSON
          </button>
          <button type="button" className="button secondary" data-testid="unified-export-csv" onClick={exportCsv}>
            <ArrowDownToLine size={16} aria-hidden="true" /> Exportar CSV
          </button>
          <button type="button" className="button secondary" data-testid="unified-export-html" onClick={exportHtml}>
            <ArrowDownToLine size={16} aria-hidden="true" /> Relatório HTML imprimível
          </button>
        </div>
        {exportStatus && <p className="muted" role="status" data-testid="unified-export-status">{exportStatus}</p>}

        <p className="muted small" data-testid="unified-filter-address">
          Filtros descritivos registrados no endereço desta página:{' '}
          <code data-testid="unified-filter-address-value">{explorerHref({ coverage, macro, query })}</code>.
          Recorte atual: {filterSummary}. O endereço pode ser copiado ou recarregado para reabrir o mesmo recorte.
        </p>

        <div className="panel-links unified-matrix-bridges">
          <a className="text-link" href="#biblioteca">Biblioteca de protocolos HMAA <ArrowRight size={15} aria-hidden="true" /></a>
          <a className="text-link" href="#catalogo">Registro e linhagem SKAE <ArrowRight size={15} aria-hidden="true" /></a>
          <a className="text-link" href="#avaliacoes-modulares">Avaliações modulares <ArrowRight size={15} aria-hidden="true" /></a>
          <a className="text-link" href={analysisHref({ secao: 'auditoria-catalogos' })}>
            Verificar resumo offline (WebCrypto) na Análise <ArrowRight size={15} aria-hidden="true" />
          </a>
          <a className="text-link" href={analysisHref({ secao: 'pacote-arquivavel' })} data-testid="unified-link-archival">
            Anexar matrizes ao pacote arquivável <ArrowRight size={15} aria-hidden="true" />
          </a>
          <a className="text-link" href={analysisHref({ secao: 'comparador-snapshots' })} data-testid="unified-link-comparator">
            Comparar anexos de catálogo entre snapshots <ArrowRight size={15} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="card panel" aria-labelledby="unified-matrix-distribution-title" data-testid="unified-matrix-distribution-panel">
        <h2 id="unified-matrix-distribution-title">Distribuição descritiva por macrodomínio</h2>
        <p className="muted">
          Contagem de nós do cruzamento em cada macrodomínio, separada pela categoria de cobertura observada
          (protocolo HMAA + SKAE, apenas protocolo HMAA ou apenas registro SKAE). A distribuição acompanha os filtros de
          cobertura e de busca, mas não o filtro de macrodomínio. Nós sem macrodomínio ancestral declarado aparecem em
          "Sem macrodomínio".
        </p>
        <UnifiedMacroCoverageDistribution
          distribution={distribution}
          idPrefix="unified-explorer"
          selectedMacro={macro}
          onSelectMacro={(macroId) => {
            setMacro(macroId)
            setLimit(25)
          }}
        />
        <p className="muted small" role="note">
          Contagens inteiras de nós catalogados, em ordem alfabética de macrodomínio. Não é ranking, escore, índice nem
          medida de qualidade, e não sustenta inferência conjunta ou clínica.
        </p>
      </section>

      <section className="card panel" aria-labelledby="unified-matrix-curriculum-title" data-testid="unified-matrix-curriculum-component">
        <h2 id="unified-matrix-curriculum-title">Matriz de currículo, questionário e curadoria como componente</h2>
        <p>
          Entradas de currículo declaradas no catálogo carregado nesta edição:{' '}
          <strong data-testid="unified-matrix-curriculum-entries">{foundation.curriculum.length}</strong>.
        </p>
        <p className="muted">
          O resumo <code>unified-matrix-summary/v1</code> continua sendo gerado sem alterações por{' '}
          <code>scripts/build_unified_catalog_matrix.py</code>. A opção <code>--include-curriculum</code> gera o resumo{' '}
          <code>unified-matrix-summary/v2</code>, que acrescenta a matriz de currículo, questionário e curadoria{' '}
          (<code>curriculum-matrix/v1</code>) como quarta matriz componente, registrando apenas o digest{' '}
          <code>matrix_sha256</code> e as contagens inteiras declaradas por ela. A opção{' '}
          <code>--cross-curriculum-ontology</code> gera o resumo <code>unified-matrix-summary/v3</code>, que cruza a
          matriz de currículo com os nós da ontologia usando apenas os vínculos estruturais já declarados
          (<code>linkage_policy</code>) e mantém as entradas sem vínculo marcadas como &ldquo;não declarado&rdquo;.
          Os três resumos podem ser verificados offline via WebCrypto na auditoria de catálogos.
        </p>
        <p className="muted small">
          Contagem estritamente descritiva. O cruzamento por nó ontológico exibido nesta página permanece o do catálogo
          principal; nenhum vínculo é inferido e nenhum resumo constitui escore, índice, ranking ou inferência conjunta
          ou clínica.
        </p>
        <div className="panel-links">
          <a className="text-link" href={analysisHref({ secao: 'auditoria-catalogos' })}>
            Verificar resumo v1, v2 ou v3 (WebCrypto) na Análise <ArrowRight size={15} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="card panel" aria-labelledby="unified-matrix-table-title">
        <h2 id="unified-matrix-table-title">
          Cruzamento por nó ontológico ({filtered.length} {filtered.length === 1 ? 'nó exibido' : 'nós exibidos'})
        </h2>
        {filtered.length === 0 ? (
          <p className="muted">Nenhum nó corresponde aos filtros selecionados.</p>
        ) : (
          <>
            <div className="table-wrap" role="region" aria-labelledby="unified-matrix-table-title" tabIndex={0}>
              <table data-testid="unified-crosswalk-table" aria-labelledby="unified-matrix-table-title">
                <thead>
                  <tr>
                    <th scope="col">Nó / Rótulo</th>
                    <th scope="col">Macrodomínio</th>
                    <th scope="col">Cobertura</th>
                    <th scope="col">Protocolos HMAA</th>
                    <th scope="col">Registros SKAE</th>
                    <th scope="col">Famílias SKAE</th>
                    <th scope="col">Atalhos</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, limit).map((row) => (
                    <tr key={row.node_id}>
                      <td>
                        <strong>{row.label}</strong>
                        <div className="muted"><code>{row.node_id}</code> · {row.kind}</div>
                      </td>
                      <td>{row.macrodominio_label}</td>
                      <td>{COVERAGE_LABELS[row.coverage_category]}</td>
                      <td>{row.protocol_count}</td>
                      <td>{row.skae_record_count}</td>
                      <td>{row.skae_canonical_family_count}</td>
                      <td>
                        <a className="text-link" href={atlasHref(row.node_id, 'estrutural')}>Atlas</a>
                        {row.protocol_count > 0 && (
                          <>
                            {' · '}
                            <a
                              className="text-link"
                              href={'#biblioteca?' + new URLSearchParams({ nivel: 'todos', constructo: row.node_id }).toString()}
                              aria-label={'Protocolos HMAA que declaram o nó ' + row.label}
                              title={'Protocolos HMAA que declaram o nó ' + row.label}
                            >
                              Protocolos
                            </a>
                          </>
                        )}
                        {row.skae_record_count > 0 && (
                          <>
                            {' · '}
                            <a
                              className="text-link"
                              href={'#catalogo?constructo=' + encodeURIComponent(row.node_id)}
                              aria-label={'Fichas SKAE que declaram o constructo ' + row.label}
                            >
                              SKAE
                            </a>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filtered.length > limit && (
              <div className="actions">
                <button type="button" className="button secondary" onClick={() => setLimit(limit + 25)}>
                  Mostrar mais nós ({filtered.length - limit} restantes)
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </section>
  )
}
