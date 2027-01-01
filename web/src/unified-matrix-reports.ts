import { latestOntologyNodes, type Foundation } from './api'

export type UnifiedCoverageCategory =
  | 'protocolo_e_skae'
  | 'apenas_protocolo'
  | 'apenas_skae'

export interface UnifiedCrosswalkRow {
  node_id: string
  label: string
  kind: string
  macrodominio_id: string
  macrodominio_label: string
  coverage_category: UnifiedCoverageCategory
  protocol_count: number
  protocol_ids: string[]
  skae_record_count: number
  skae_canonical_family_count: number
}

export interface UnifiedCrosswalkSummary {
  schema: 'hirs-ultra.catalog.unified-crosswalk-slice/v1'
  version: '1.0.0'
  ontology_release: string
  total_protocols_catalog: number
  total_skae_records_catalog: number
  total_skae_canonical_identities: number
  total_crosswalk_nodes: number
  nodes_with_protocol_and_skae: number
  nodes_protocol_only: number
  nodes_skae_only: number
  macrodominios: Array<{ id: string; label: string }>
  rows: UnifiedCrosswalkRow[]
  private_fields_excluded: ['personal_entries.narrative', 'personal_profile.alias']
  abstention_statement: string
}

export const UNIFIED_MATRIX_ABSTENTION =
  'Cruzamento unificado estritamente descritivo derivado exclusivamente dos catálogos carregados na edição atual (protocolos HMAA, registros e linhagem SKAE e ontologia do Atlas). Não constitui escore, índice, norma, precisão psicométrica, ranking, recomendação de instrumento ou inferência clínica.'

export const COVERAGE_LABELS: Record<UnifiedCoverageCategory, string> = {
  protocolo_e_skae: 'Protocolo HMAA + SKAE',
  apenas_protocolo: 'Apenas protocolo HMAA',
  apenas_skae: 'Apenas registro SKAE',
}

export function buildUnifiedCatalogCrosswalk(foundation: Foundation): UnifiedCrosswalkSummary {
  const latest = latestOntologyNodes(foundation.ontology.nodes)

  // Map each node to its parent macrodominio via parte_de relations
  const parents = new Map<string, Set<string>>()
  for (const rel of foundation.ontology.relations) {
    if (rel.predicate === 'parte_de') {
      const set = parents.get(rel.from.id) ?? new Set<string>()
      set.add(rel.to.id)
      parents.set(rel.from.id, set)
    }
  }

  const macroCache = new Map<string, string>()
  function findPrimaryMacro(nodeId: string): string {
    const cached = macroCache.get(nodeId)
    if (cached) return cached
    const visited = new Set<string>()
    const queue: string[] = [nodeId]
    const found: string[] = []
    while (queue.length > 0) {
      const cur = queue.shift()!
      if (visited.has(cur)) continue
      visited.add(cur)
      const meta = latest.get(cur)
      if (meta?.kind === 'macrodominio') {
        found.push(cur)
        continue
      }
      const ps = parents.get(cur)
      if (ps) {
        for (const p of ps) queue.push(p)
      }
    }
    found.sort()
    const result = found[0] ?? 'sem_macrodominio'
    macroCache.set(nodeId, result)
    return result
  }

  // Protocols indexed by scope and atlas_node
  const protocolsByNode = new Map<string, Set<string>>()
  for (const act of foundation.hmaa_library.protocols) {
    const targets = [act.scope, act.protocol?.atlas_node].filter(
      (v): v is string => typeof v === 'string' && v.length > 0,
    )
    for (const nid of targets) {
      const set = protocolsByNode.get(nid) ?? new Set<string>()
      set.add(act.id)
      protocolsByNode.set(nid, set)
    }
  }

  // SKAE records indexed by construct_ids.
  // Mesmo universo da matriz de linhagem SKAE usada pela CLI (scripts/build_skae_lineage_matrix.py):
  // candidatos SKAE, OTA e expansão, instrumentos do registro principal e registros presentes apenas
  // na linhagem (estes sem constructos declarados). A primeira ocorrência de cada id prevalece.
  const skaeByNode = new Map<string, Set<string>>()
  const skaeFamiliesByNode = new Map<string, Set<string>>()
  const lineageRecords = foundation.skae_lineage?.records ?? {}
  const skaeCatalogIndex = new Map<string, { id: string; construct_ids?: string[] }>()
  for (const cand of foundation.skae.candidates) {
    skaeCatalogIndex.set(cand.id, cand)
  }
  for (const cand of [...foundation.skae_ota.candidates, ...foundation.skae_expansion.candidates]) {
    if (!skaeCatalogIndex.has(cand.id)) skaeCatalogIndex.set(cand.id, cand)
  }
  for (const item of foundation.registry.instruments) {
    if (!skaeCatalogIndex.has(item.id)) {
      skaeCatalogIndex.set(item.id, { id: item.id, construct_ids: item.construct_ids ?? [] })
    }
  }
  const skaeRecordIds = new Set<string>([...skaeCatalogIndex.keys(), ...Object.keys(lineageRecords)])
  for (const recordId of skaeRecordIds) {
    const cand = skaeCatalogIndex.get(recordId)
    const cid = lineageRecords[recordId]?.canonical_id ?? ''
    for (const nid of cand?.construct_ids ?? []) {
      if (!nid) continue
      const set = skaeByNode.get(nid) ?? new Set<string>()
      set.add(recordId)
      skaeByNode.set(nid, set)
      if (cid) {
        const fset = skaeFamiliesByNode.get(nid) ?? new Set<string>()
        fset.add(cid)
        skaeFamiliesByNode.set(nid, fset)
      }
    }
  }

  const allIds = Array.from(new Set([...protocolsByNode.keys(), ...skaeByNode.keys()])).sort()
  const macroMap = new Map<string, string>()

  const rows: UnifiedCrosswalkRow[] = allIds.map((nid) => {
    const pIds = Array.from(protocolsByNode.get(nid) ?? []).sort()
    const sIds = Array.from(skaeByNode.get(nid) ?? []).sort()
    const sfIds = Array.from(skaeFamiliesByNode.get(nid) ?? []).sort()
    const meta = latest.get(nid)
    const macroId = findPrimaryMacro(nid)
    const macroLabel = latest.get(macroId)?.label ?? (macroId === 'sem_macrodominio' ? 'Sem macrodomínio' : macroId)
    macroMap.set(macroId, macroLabel)
    const coverage_category: UnifiedCoverageCategory =
      pIds.length > 0 && sIds.length > 0
        ? 'protocolo_e_skae'
        : pIds.length > 0
          ? 'apenas_protocolo'
          : 'apenas_skae'
    return {
      node_id: nid,
      label: meta?.label ?? nid,
      kind: meta?.kind ?? 'desconhecido',
      macrodominio_id: macroId,
      macrodominio_label: macroLabel,
      coverage_category,
      protocol_count: pIds.length,
      protocol_ids: pIds,
      skae_record_count: sIds.length,
      skae_canonical_family_count: sfIds.length,
    }
  })

  const macrodominios = Array.from(macroMap.entries())
    .map(([id, label]) => ({ id, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))

  return {
    schema: 'hirs-ultra.catalog.unified-crosswalk-slice/v1',
    version: '1.0.0',
    ontology_release: foundation.ontology.release,
    total_protocols_catalog: foundation.hmaa_library.protocols.length,
    total_skae_records_catalog: skaeRecordIds.size,
    total_skae_canonical_identities: Object.keys(foundation.skae_lineage?.identities ?? {}).length,
    total_crosswalk_nodes: rows.length,
    nodes_with_protocol_and_skae: rows.filter((r) => r.coverage_category === 'protocolo_e_skae').length,
    nodes_protocol_only: rows.filter((r) => r.coverage_category === 'apenas_protocolo').length,
    nodes_skae_only: rows.filter((r) => r.coverage_category === 'apenas_skae').length,
    macrodominios,
    rows,
    private_fields_excluded: ['personal_entries.narrative', 'personal_profile.alias'],
    abstention_statement: UNIFIED_MATRIX_ABSTENTION,
  }
}

export function buildUnifiedCrosswalkCsv(rows: UnifiedCrosswalkRow[]): string {
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`
  const lines = [
    'node_id,label,kind,macrodominio_id,macrodominio_label,coverage_category,protocol_count,skae_record_count,skae_canonical_family_count',
  ]
  for (const r of rows) {
    lines.push(
      [
        r.node_id,
        r.label,
        r.kind,
        r.macrodominio_id,
        r.macrodominio_label,
        r.coverage_category,
        r.protocol_count,
        r.skae_record_count,
        r.skae_canonical_family_count,
      ]
        .map(esc)
        .join(','),
    )
  }
  return '\ufeff' + lines.join('\r\n') + '\r\n'
}

export function buildUnifiedCrosswalkHtml(
  summary: UnifiedCrosswalkSummary,
  rows: UnifiedCrosswalkRow[],
  filterDescription: string,
): string {
  const esc = (s: string) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  const bodyRows = rows
    .map(
      (r) =>
        `<tr><td><code>${esc(r.node_id)}</code></td><td>${esc(r.label)}</td><td>${esc(r.kind)}</td><td>${esc(r.macrodominio_label)}</td><td>${esc(COVERAGE_LABELS[r.coverage_category])}</td><td>${r.protocol_count}</td><td>${r.skae_record_count}</td><td>${r.skae_canonical_family_count}</td></tr>`,
    )
    .join('')
  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    '<title>Matriz Unificada de Catálogos — HIRS Ultra</title>',
    '<style>',
    'body { font-family: system-ui, -apple-system, sans-serif; color: #102a43; max-width: 980px; margin: 1.5rem auto; padding: 0 1rem; line-height: 1.45; }',
    '.note { border: 1px solid #d9e2ec; background: #f8fafc; padding: 0.9rem; border-radius: 8px; margin: 1rem 0; }',
    'table { border-collapse: collapse; width: 100%; font-size: 0.9rem; margin-top: 1rem; }',
    'th, td { border: 1px solid #d9e2ec; padding: 0.45rem 0.55rem; text-align: left; word-break: break-word; }',
    'th { background: #f0f4f8; }',
    'code { font-family: ui-monospace, monospace; font-size: 0.86em; }',
    '</style>',
    '</head>',
    '<body>',
    '<h1>Matriz Unificada de Catálogos — HIRS Ultra</h1>',
    '<div class="note">',
    `<p><strong>Esquema:</strong> <code>${esc(summary.schema)}</code> (ontologia ${esc(summary.ontology_release)})</p>`,
    `<p><strong>Recorte aplicado:</strong> ${esc(filterDescription)} (${rows.length} de ${summary.total_crosswalk_nodes} nós)</p>`,
    `<p><strong>Abstenção científica:</strong> ${esc(summary.abstention_statement)}</p>`,
    '</div>',
    '<table><thead><tr><th>Nó</th><th>Rótulo</th><th>Tipo</th><th>Macrodomínio</th><th>Cobertura</th><th>Protocolos HMAA</th><th>Registros SKAE</th><th>Famílias SKAE</th></tr></thead>',
    `<tbody>${bodyRows}</tbody></table>`,
    '</body>',
    '</html>',
  ].join('\n') + '\n'
}
