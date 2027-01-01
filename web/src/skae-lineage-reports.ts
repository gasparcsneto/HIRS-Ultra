// Motor determinístico de matriz parametrizada de linhagem e instrumentos SKAE
// no navegador (hirs-ultra.catalog.skae-lineage-matrix/v1), com digest SHA-256 WebCrypto.
// Estritamente descritivo: zero escores, índices, normas, recomendações ou PII.

import { latestOntologyNodes, type Foundation } from './api'

export const SKAE_LINEAGE_MATRIX_SCHEMA = 'hirs-ultra.catalog.skae-lineage-matrix/v1'
export const SKAE_LINEAGE_MATRIX_VERSION = '1.0.0'
export const PRIVATE_FIELDS_EXCLUDED = [
  'personal_entries.narrative',
  'personal_profile.alias',
] as const

export const SKAE_LINEAGE_ABSTENTION =
  'Matriz estritamente descritiva gerada de forma determinística a partir dos catálogos ' +
  'existentes (skae-lineage.json, skae-instruments.json, skae-ota.json, skae-expansion.json, ' +
  'registry.json e ontology.json). Contém apenas metadados bibliográficos, agrupamentos de ' +
  'linhagem documental e contagens inteiras; não equivale a validação psicométrica, equivalência ' +
  'entre edições, autorização de uso clínico, ranking ou recomendação de instrumento.'

export const RELATION_LABELS: Record<string, string> = {
  edicao: 'Edição',
  traducao: 'Tradução',
  implementacao: 'Implementação',
  forma_curta: 'Forma curta',
  traducao_de_forma_curta: 'Tradução de forma curta',
  forma_longa: 'Forma longa',
  adaptacao_populacional: 'Adaptação populacional',
  biblioteca: 'Biblioteca',
  familia: 'Família',
  versao: 'Versão',
  dossie: 'Dossiê',
}

export const SOURCE_CATALOG_LABELS: Record<string, string> = {
  skae: 'SKAE (IPIP e base)',
  skae_ota: 'Open Test Archive (OTA)',
  skae_expansion: 'Expansão SKAE',
  registry: 'Registro principal',
  somente_linhagem: 'Linhagem documental (SIRE)',
}

export const KIND_LABELS: Record<string, string> = {
  instrumento: 'Instrumento',
  versao: 'Versão',
  familia: 'Família',
  nao_informado: 'Não informado',
}

export interface SkaeLineageConstructRef {
  id: string
  label: string
  kind: string
}

export interface SkaeLineageRow {
  id: string
  title: string
  source_catalog: string
  source: string
  language: string
  kind: string
  evidence: string
  status: string
  publication_year: number | null
  lineage_status: 'vinculado' | 'sem_linhagem_canonica'
  canonical_id: string | null
  canonical_label: string | null
  canonical_source: string | null
  relation: string | null
  lineage_note: string | null
  construct_ids: string[]
  constructs: SkaeLineageConstructRef[]
  construct_count: number
}

export interface SkaeCanonicalFamily {
  canonical_id: string
  label: string
  source: string
  member_count: number
  member_ids: string[]
  relations: Record<string, number>
  languages: Record<string, number>
  source_catalogs: Record<string, number>
  construct_ids: string[]
  construct_count: number
}

export interface SkaeLineageFilters {
  relation?: string
  language?: string
  source_catalog?: string
  kind?: string
  lineage_status?: '' | 'vinculado' | 'sem_linhagem_canonica'
  query?: string
  // Lote Accelerated 18: constructo do Atlas declarado na ficha (mesmo critério de --construct na CLI).
  construct?: string
}

export interface SkaeLineageMatrix {
  schema: typeof SKAE_LINEAGE_MATRIX_SCHEMA
  schema_version: typeof SKAE_LINEAGE_MATRIX_VERSION
  abstencao_inferencia: string
  campos_privados_excluidos: readonly string[]
  fontes_catalogo: {
    skae_version: string
    skae_ota_version: string
    skae_expansion_version: string
    skae_lineage_version: string | null
    ontology_release: string
  }
  parametros: {
    relation: string | null
    language: string | null
    source_catalog: string | null
    kind: string | null
    lineage_status: string | null
    query: string | null
  }
  resumo: {
    total_registros_catalogo: number
    registros_filtrados: number
    familias_canonicas_catalogo: number
    familias_canonicas_filtradas: number
    familias_com_multiplos_membros: number
    registros_sem_linhagem_canonica: number
    registros_com_vinculo_atlas: number
    constructos_atlas_distintos: number
    por_relacao: Record<string, number>
    por_idioma: Record<string, number>
    por_catalogo_origem: Record<string, number>
    por_tipo: Record<string, number>
    por_status_linhagem: Record<string, number>
  }
  familias: SkaeCanonicalFamily[]
  registros: SkaeLineageRow[]
  matrix_sha256: string
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const entry = (value as Record<string, unknown>)[key]
      if (entry !== undefined) out[key] = canonicalize(entry)
    }
    return out
  }
  return value
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value))
}

export async function sha256CanonicalHex(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(value))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function sortedCounts(values: (string | null | undefined)[]): Record<string, number> {
  const counts = new Map<string, number>()
  for (const v of values) {
    if (!v) continue
    counts.set(v, (counts.get(v) ?? 0) + 1)
  }
  const out: Record<string, number> = {}
  for (const key of [...counts.keys()].sort()) {
    out[key] = counts.get(key) ?? 0
  }
  return out
}

export function collectSkaeLineageRows(foundation: Foundation): SkaeLineageRow[] {
  const latestNodes = latestOntologyNodes(foundation.ontology.nodes)
  const identities = foundation.skae_lineage?.identities ?? {}
  const lineageRecords = foundation.skae_lineage?.records ?? {}

  type SourceItem = {
    source_catalog: string
    id: string
    title: string
    source: string
    language?: string
    kind?: string
    evidence?: string
    status?: string
    publication_year?: number
    construct_ids?: string[]
  }

  const catalogIndex = new Map<string, SourceItem>()
  for (const item of foundation.skae.candidates) {
    catalogIndex.set(item.id, { ...item, source_catalog: 'skae' })
  }
  for (const item of foundation.skae_ota.candidates) {
    if (!catalogIndex.has(item.id)) catalogIndex.set(item.id, { ...item, source_catalog: 'skae_ota' })
  }
  for (const item of foundation.skae_expansion.candidates) {
    if (!catalogIndex.has(item.id)) catalogIndex.set(item.id, { ...item, source_catalog: 'skae_expansion' })
  }
  for (const item of foundation.registry.instruments) {
    if (!catalogIndex.has(item.id)) {
      catalogIndex.set(item.id, {
        source_catalog: 'registry',
        id: item.id,
        title: item.name,
        source: item.source,
        language: item.language,
        kind: 'instrumento',
        status: item.administration.status,
        construct_ids: item.construct_ids ?? [],
      })
    }
  }

  const allIds = [...new Set([...catalogIndex.keys(), ...Object.keys(lineageRecords)])].sort()
  return allIds.map((id) => {
    const item = catalogIndex.get(id)
    const lin = lineageRecords[id]
    const canonicalId = lin?.canonical_id ?? null
    const identity = canonicalId ? identities[canonicalId] : undefined
    const constructIds = [...new Set(item?.construct_ids ?? [])].sort()
    const constructs: SkaeLineageConstructRef[] = constructIds.map((cid) => {
      const node = latestNodes.get(cid)
      return {
        id: cid,
        label: node?.label ?? cid,
        kind: node?.kind ?? 'ausente',
      }
    })
    return {
      id,
      title: item?.title ?? id,
      source_catalog: item?.source_catalog ?? 'somente_linhagem',
      source: item?.source ?? lin?.source ?? '',
      language: item?.language ?? 'nao_informado',
      kind: item?.kind ?? 'nao_informado',
      evidence: item?.evidence ?? 'nao_informado',
      status: item?.status ?? 'nao_informado',
      publication_year: typeof item?.publication_year === 'number' ? item.publication_year : null,
      lineage_status: lin ? 'vinculado' : 'sem_linhagem_canonica',
      canonical_id: canonicalId,
      canonical_label: identity?.label ?? null,
      canonical_source: identity?.source ?? null,
      relation: lin?.relation ?? null,
      lineage_note: lin?.note ?? null,
      construct_ids: constructIds,
      constructs,
      construct_count: constructIds.length,
    }
  })
}

export function buildSkaeLineageMatrixBody(
  foundation: Foundation,
  allRows: SkaeLineageRow[],
  filters: SkaeLineageFilters,
): Omit<SkaeLineageMatrix, 'matrix_sha256'> {
  const q = (filters.query ?? '').trim().toLocaleLowerCase()
  const filtered = allRows.filter((row) => {
    if (filters.relation && row.relation !== filters.relation) return false
    if (filters.language && row.language !== filters.language) return false
    if (filters.source_catalog && row.source_catalog !== filters.source_catalog) return false
    if (filters.kind && row.kind !== filters.kind) return false
    if (filters.lineage_status && row.lineage_status !== filters.lineage_status) return false
    if (filters.construct && !row.construct_ids.includes(filters.construct)) return false
    if (q) {
      const haystack = [
        row.id,
        row.title,
        row.canonical_id ?? '',
        row.canonical_label ?? '',
        row.relation ?? '',
        row.language,
        ...row.constructs.map((c) => c.label),
      ]
        .join(' ')
        .toLocaleLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  })

  const identities = foundation.skae_lineage?.identities ?? {}
  const familyBuckets = new Map<string, SkaeLineageRow[]>()
  let unlinkedCount = 0
  for (const row of filtered) {
    if (row.canonical_id) {
      const list = familyBuckets.get(row.canonical_id)
      if (list) list.push(row)
      else familyBuckets.set(row.canonical_id, [row])
    } else {
      unlinkedCount += 1
    }
  }

  const familias: SkaeCanonicalFamily[] = [...familyBuckets.keys()].sort().map((cid) => {
    const members = (familyBuckets.get(cid) ?? []).slice().sort((a, b) => a.id.localeCompare(b.id))
    const ident = identities[cid]
    const constructUnion = [...new Set(members.flatMap((m) => m.construct_ids))].sort()
    return {
      canonical_id: cid,
      label: ident?.label ?? cid,
      source: ident?.source ?? '',
      member_count: members.length,
      member_ids: members.map((m) => m.id),
      relations: sortedCounts(members.map((m) => m.relation)),
      languages: sortedCounts(members.map((m) => m.language)),
      source_catalogs: sortedCounts(members.map((m) => m.source_catalog)),
      construct_ids: constructUnion,
      construct_count: constructUnion.length,
    }
  })

  const recordsWithConstructs = filtered.filter((r) => r.construct_count > 0).length
  const uniqueConstructs = new Set(filtered.flatMap((r) => r.construct_ids))
  const multiMemberFamilies = familias.filter((f) => f.member_count > 1).length

  return {
    schema: SKAE_LINEAGE_MATRIX_SCHEMA,
    schema_version: SKAE_LINEAGE_MATRIX_VERSION,
    abstencao_inferencia: SKAE_LINEAGE_ABSTENTION,
    campos_privados_excluidos: [...PRIVATE_FIELDS_EXCLUDED],
    fontes_catalogo: {
      skae_version: foundation.skae.version,
      skae_ota_version: foundation.skae_ota.version,
      skae_expansion_version: foundation.skae_expansion.version,
      skae_lineage_version: foundation.skae_lineage?.version ?? null,
      ontology_release: foundation.ontology.release,
    },
    parametros: {
      relation: filters.relation || null,
      language: filters.language || null,
      source_catalog: filters.source_catalog || null,
      kind: filters.kind || null,
      lineage_status: filters.lineage_status || null,
      query: filters.query?.trim() ? filters.query.trim() : null,
      // Registrado apenas quando o recorte por constructo está ativo, para manter inalteradas as exportações sem esse recorte.
      ...(filters.construct ? { construct: filters.construct } : {}),
    },
    resumo: {
      total_registros_catalogo: allRows.length,
      registros_filtrados: filtered.length,
      familias_canonicas_catalogo: Object.keys(identities).length,
      familias_canonicas_filtradas: familias.length,
      familias_com_multiplos_membros: multiMemberFamilies,
      registros_sem_linhagem_canonica: unlinkedCount,
      registros_com_vinculo_atlas: recordsWithConstructs,
      constructos_atlas_distintos: uniqueConstructs.size,
      por_relacao: sortedCounts(filtered.map((r) => r.relation)),
      por_idioma: sortedCounts(filtered.map((r) => r.language)),
      por_catalogo_origem: sortedCounts(filtered.map((r) => r.source_catalog)),
      por_tipo: sortedCounts(filtered.map((r) => r.kind)),
      por_status_linhagem: sortedCounts(filtered.map((r) => r.lineage_status)),
    },
    familias,
    registros: filtered,
  }
}

export async function buildSkaeLineageMatrix(
  foundation: Foundation,
  allRows: SkaeLineageRow[],
  filters: SkaeLineageFilters,
): Promise<SkaeLineageMatrix> {
  const body = buildSkaeLineageMatrixBody(foundation, allRows, filters)
  const matrix_sha256 = await sha256CanonicalHex(body)
  return { ...body, matrix_sha256 }
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value)
  if (/[",\r\n]/.test(text)) return '"' + text.replaceAll('"', '""') + '"'
  return text
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function renderSkaeLineageCsv(matrix: SkaeLineageMatrix): string {
  const header = [
    'id',
    'title',
    'source_catalog',
    'lineage_status',
    'canonical_id',
    'canonical_label',
    'relation',
    'language',
    'kind',
    'evidence',
    'publication_year',
    'construct_count',
    'construct_ids',
    'source',
  ]
  const lines = [header.join(',')]
  for (const row of matrix.registros) {
    lines.push(
      [
        row.id,
        row.title,
        row.source_catalog,
        row.lineage_status,
        row.canonical_id ?? '',
        row.canonical_label ?? '',
        row.relation ?? '',
        row.language,
        row.kind,
        row.evidence,
        row.publication_year === null ? '' : row.publication_year,
        row.construct_count,
        row.construct_ids.join(';'),
        row.source,
      ]
        .map(escapeCsvCell)
        .join(','),
    )
  }
  return lines.join('\n') + '\n'
}

export function renderSkaeLineageHtml(matrix: SkaeLineageMatrix): string {
  const r = matrix.resumo
  const familyRows = matrix.familias
    .map(
      (f) =>
        '<tr>' +
        '<td><code>' + escapeHtml(f.canonical_id) + '</code></td>' +
        '<td>' + escapeHtml(f.label) + '</td>' +
        '<td>' + f.member_count + '</td>' +
        '<td>' + escapeHtml(Object.entries(f.relations).map(([k, v]) => (RELATION_LABELS[k] ?? k) + ': ' + v).join(', ')) + '</td>' +
        '<td>' + escapeHtml(Object.entries(f.languages).map(([k, v]) => k + ': ' + v).join(', ')) + '</td>' +
        '<td>' + f.construct_count + '</td>' +
        '</tr>',
    )
    .join('')
  return (
    '<!DOCTYPE html>\n' +
    '<html lang="pt-BR">\n' +
    '<head>\n' +
    '  <meta charset="utf-8">\n' +
    '  <title>Matriz descritiva de linhagem e instrumentos SKAE — HIRS Ultra</title>\n' +
    '</head>\n' +
    '<body>\n' +
    '  <main>\n' +
    '    <h1>Matriz descritiva de linhagem e instrumentos SKAE</h1>\n' +
    '    <p>' + escapeHtml(matrix.abstencao_inferencia) + '</p>\n' +
    '    <dl>\n' +
    '      <dt>Esquema</dt><dd><code>' + escapeHtml(matrix.schema) + '</code> (' + escapeHtml(matrix.schema_version) + ')</dd>\n' +
    '      <dt>Digest SHA-256</dt><dd><code>' + escapeHtml(matrix.matrix_sha256) + '</code></dd>\n' +
    '      <dt>Registros filtrados</dt><dd>' + r.registros_filtrados + ' de ' + r.total_registros_catalogo + '</dd>\n' +
    '      <dt>Famílias canônicas filtradas</dt><dd>' + r.familias_canonicas_filtradas + ' (com múltiplos membros: ' + r.familias_com_multiplos_membros + ')</dd>\n' +
    '      <dt>Registros com vínculo ao Atlas</dt><dd>' + r.registros_com_vinculo_atlas + ' (' + r.constructos_atlas_distintos + ' constructos distintos)</dd>\n' +
    '    </dl>\n' +
    '    <h2>Famílias canônicas</h2>\n' +
    '    <table>\n' +
    '      <thead><tr><th>ID canônico</th><th>Rótulo</th><th>Membros</th><th>Relações</th><th>Idiomas</th><th>Constructos</th></tr></thead>\n' +
    '      <tbody>' + familyRows + '</tbody>\n' +
    '    </table>\n' +
    '  </main>\n' +
    '</body>\n' +
    '</html>\n'
  )
}
