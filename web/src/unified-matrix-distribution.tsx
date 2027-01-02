import { COVERAGE_LABELS, type UnifiedCoverageCategory } from './unified-matrix-reports'

export const UNIFIED_SUMMARY_SCHEMAS = [
  'hirs-ultra.catalog.unified-matrix-summary/v1',
  'hirs-ultra.catalog.unified-matrix-summary/v2',
  'hirs-ultra.catalog.unified-matrix-summary/v3',
] as const

const CATEGORIES: UnifiedCoverageCategory[] = ['protocolo_e_skae', 'apenas_protocolo', 'apenas_skae']

export interface MacroCoverageInputRow {
  macrodominio_id: string
  macrodominio_label: string
  coverage_category: UnifiedCoverageCategory
}

export interface MacroCoverageDistributionRow {
  macrodominio_id: string
  macrodominio_label: string
  protocolo_e_skae: number
  apenas_protocolo: number
  apenas_skae: number
  total: number
}

export interface MacroCoverageDistribution {
  rows: MacroCoverageDistributionRow[]
  nodes_counted: number
  rows_ignored: number
  totals: Record<UnifiedCoverageCategory, number>
}

/**
 * Conta, por macrodomínio, os nós do cruzamento unificado em cada categoria de cobertura observada.
 * Contagens inteiras estritamente descritivas; a ordem é alfabética pelo rótulo (pt-BR), com
 * "sem_macrodominio" ao final, e não representa ranking.
 */
export function summarizeCrosswalkByMacrodomain(
  rows: ReadonlyArray<Partial<MacroCoverageInputRow> | Record<string, unknown>>,
): MacroCoverageDistribution {
  const groups = new Map<string, MacroCoverageDistributionRow>()
  const totals: Record<UnifiedCoverageCategory, number> = { protocolo_e_skae: 0, apenas_protocolo: 0, apenas_skae: 0 }
  let nodes = 0
  let ignored = 0
  for (const raw of rows) {
    const row = raw as Record<string, unknown>
    const id = row.macrodominio_id
    const label = row.macrodominio_label
    const category = row.coverage_category
    if (
      typeof id !== 'string' ||
      typeof category !== 'string' ||
      !(CATEGORIES as string[]).includes(category)
    ) {
      ignored += 1
      continue
    }
    const group = groups.get(id) ?? {
      macrodominio_id: id,
      macrodominio_label:
        id === 'sem_macrodominio'
          ? 'Sem macrodomínio'
          : typeof label === 'string' && label
            ? label
            : id,
      protocolo_e_skae: 0,
      apenas_protocolo: 0,
      apenas_skae: 0,
      total: 0,
    }
    group[category as UnifiedCoverageCategory] += 1
    group.total += 1
    groups.set(id, group)
    totals[category as UnifiedCoverageCategory] += 1
    nodes += 1
  }
  const ordered = Array.from(groups.values()).sort((a, b) => {
    if (a.macrodominio_id === 'sem_macrodominio') return b.macrodominio_id === 'sem_macrodominio' ? 0 : 1
    if (b.macrodominio_id === 'sem_macrodominio') return -1
    return a.macrodominio_label.localeCompare(b.macrodominio_label, 'pt-BR')
  })
  return { rows: ordered, nodes_counted: nodes, rows_ignored: ignored, totals }
}

export type LoadedSummaryDistribution =
  | { kind: 'not_unified' }
  | { kind: 'missing_crosswalk' }
  | { kind: 'ok'; schema: string; distribution: MacroCoverageDistribution; declared_nodes: number | null; filters_applied: boolean }

/** Lê o cruzamento por nó de um resumo unificado carregado localmente, sem alterar o resultado da verificação. */
export function distributionFromLoadedSummary(raw: unknown): LoadedSummaryDistribution {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { kind: 'not_unified' }
  const obj = raw as Record<string, unknown>
  const schema = obj.schema
  if (typeof schema !== 'string' || !(UNIFIED_SUMMARY_SCHEMAS as readonly string[]).includes(schema)) {
    return { kind: 'not_unified' }
  }
  if (!Array.isArray(obj.construct_crosswalk)) return { kind: 'missing_crosswalk' }
  const summary = obj.summary && typeof obj.summary === 'object' && !Array.isArray(obj.summary)
    ? (obj.summary as Record<string, unknown>)
    : null
  const declared = summary && typeof summary.ontology_nodes_in_crosswalk === 'number'
    ? summary.ontology_nodes_in_crosswalk
    : null
  const filters = obj.filters && typeof obj.filters === 'object' && !Array.isArray(obj.filters)
    ? (obj.filters as Record<string, unknown>)
    : null
  const filtersApplied = Boolean(filters && ((filters.coverage ?? null) !== null || (filters.query ?? null) !== null))
  const rows = obj.construct_crosswalk.filter(
    (r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object' && !Array.isArray(r),
  )
  const distribution = summarizeCrosswalkByMacrodomain(rows)
  distribution.rows_ignored += obj.construct_crosswalk.length - rows.length
  return { kind: 'ok', schema, distribution, declared_nodes: declared, filters_applied: filtersApplied }
}

const SEGMENT_CLASS: Record<UnifiedCoverageCategory, string> = {
  protocolo_e_skae: 'unified-dist-seg-both',
  apenas_protocolo: 'unified-dist-seg-protocol',
  apenas_skae: 'unified-dist-seg-skae',
}

export function UnifiedMacroCoverageDistribution({
  distribution,
  idPrefix,
  onSelectMacro,
  selectedMacro,
  explorerHrefForMacro,
}: {
  distribution: MacroCoverageDistribution
  idPrefix: string
  onSelectMacro?: (macroId: string) => void
  selectedMacro?: string
  explorerHrefForMacro?: (macroId: string) => string
}) {
  const maxTotal = distribution.rows.reduce((m, r) => Math.max(m, r.total), 0)
  return (
    <div className="unified-dist" data-testid={idPrefix + '-distribution'}>
      <ul className="unified-dist-legend" aria-label="Legenda das categorias de cobertura observada">
        {CATEGORIES.map((c) => (
          <li key={c}>
            <svg className="unified-dist-swatch" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
              <rect x="0" y="0" width="12" height="12" rx="2" className={SEGMENT_CLASS[c]} />
            </svg>
            {COVERAGE_LABELS[c]} (<span data-testid={idPrefix + '-total-' + c}>{distribution.totals[c]}</span>)
          </li>
        ))}
      </ul>
      {distribution.rows.length === 0 ? (
        <p className="muted small">Nenhum nó do cruzamento para distribuir.</p>
      ) : (
        <ol className="unified-dist-bars" aria-label="Barras descritivas por macrodomínio">
          {distribution.rows.map((row) => {
            let offset = 0
            return (
              <li
                key={row.macrodominio_id}
                className={selectedMacro === row.macrodominio_id ? 'unified-dist-row unified-dist-row-selected' : 'unified-dist-row'}
                data-testid={idPrefix + '-bar-' + row.macrodominio_id}
              >
                <span className="unified-dist-label">{row.macrodominio_label}</span>
                <svg className="unified-dist-svg" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                  <rect x="0" y="0" width="100" height="10" rx="1" className="unified-dist-track" />
                  {CATEGORIES.map((c) => {
                    const width = maxTotal > 0 ? (row[c] / maxTotal) * 100 : 0
                    const x = offset
                    offset += width
                    return width > 0 ? (
                      <rect key={c} x={x} y="0" width={width} height="10" className={SEGMENT_CLASS[c]} />
                    ) : null
                  })}
                </svg>
                <span className="unified-dist-count" data-testid={idPrefix + '-count-' + row.macrodominio_id}>{row.total}</span>
              </li>
            )
          })}
        </ol>
      )}
      <div className="table-wrap unified-dist-table-wrap" role="region" aria-label="Tabela de contagens por macrodomínio e cobertura observada" tabIndex={0}>
        <table data-testid={idPrefix + '-table'}>
          <caption className="muted small">
            Contagens inteiras de nós do cruzamento por macrodomínio e categoria de cobertura observada ({distribution.nodes_counted} nós contados).
          </caption>
          <thead>
            <tr>
              <th scope="col">Macrodomínio</th>
              <th scope="col">Protocolo HMAA + SKAE</th>
              <th scope="col">Apenas protocolo HMAA</th>
              <th scope="col">Apenas registro SKAE</th>
              <th scope="col">Nós no cruzamento</th>
              {onSelectMacro && <th scope="col">Filtro</th>}
              {explorerHrefForMacro && <th scope="col">Explorador</th>}
            </tr>
          </thead>
          <tbody>
            {distribution.rows.map((row) => (
              <tr key={row.macrodominio_id} data-testid={idPrefix + '-row-' + row.macrodominio_id}>
                <th scope="row">{row.macrodominio_label}</th>
                <td>{row.protocolo_e_skae}</td>
                <td>{row.apenas_protocolo}</td>
                <td>{row.apenas_skae}</td>
                <td>{row.total}</td>
                {onSelectMacro && (
                  <td>
                    <button
                      type="button"
                      className="button secondary unified-dist-filter-btn"
                      data-testid={idPrefix + '-filter-' + row.macrodominio_id}
                      onClick={() => onSelectMacro(row.macrodominio_id)}
                      aria-pressed={selectedMacro === row.macrodominio_id}
                    >
                      {selectedMacro === row.macrodominio_id ? 'Filtrado' : 'Filtrar tabela'}
                    </button>
                  </td>
                )}
                {explorerHrefForMacro && (
                  <td>
                    <a
                      className="text-link unified-dist-explorer-link"
                      href={explorerHrefForMacro(row.macrodominio_id)}
                      data-testid={idPrefix + '-explorer-' + row.macrodominio_id}
                      aria-label={'Abrir no explorador da matriz unificada o macrodomínio ' + row.macrodominio_label + ' (' + row.total + ' nós)'}
                    >
                      Abrir no explorador
                    </a>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr data-testid={idPrefix + '-foot'}>
              <th scope="row">Todos os macrodomínios</th>
              <td>{distribution.totals.protocolo_e_skae}</td>
              <td>{distribution.totals.apenas_protocolo}</td>
              <td>{distribution.totals.apenas_skae}</td>
              <td>{distribution.nodes_counted}</td>
              {onSelectMacro && <td />}
              {explorerHrefForMacro && <td />}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
