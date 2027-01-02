// Lote Accelerated 11: anexos descritivos de matrizes de catálogo ao pacote arquivável (HIAE)
// e leitura desses anexos pelo comparador descritivo de snapshots (HIDE).
//
// Esquema novo e versionado: hirs-ultra.analysis.archival-catalog-attachment-bundle/v1.
// O pacote arquivável hirs-ultra.analysis.archival-dossier-bundle/v1 permanece inalterado e
// continua sendo exportado pelo botão existente. O envelope novo apenas envolve esse pacote
// e acrescenta anexos verificados (unified-matrix-summary/v1 e curriculum-matrix/v1).
//
// Estritamente descritivo: registra presença, esquema e digests SHA-256 dos anexos.
// Nunca produz escore, índice, tendência, ranking ou inferência conjunta/clínica.

export const ARCHIVAL_CATALOG_ATTACHMENT_BUNDLE_SCHEMA =
  'hirs-ultra.analysis.archival-catalog-attachment-bundle/v1'
export const ARCHIVAL_CATALOG_ATTACHMENT_BUNDLE_VERSION = '1.0.0'
export const ARCHIVAL_BUNDLE_SCHEMA_V1 = 'hirs-ultra.analysis.archival-dossier-bundle/v1'
export const ARCHIVAL_MANIFEST_SCHEMA_V1 = 'hirs-ultra.evidence.archival-dossier-manifest/v1'

export const ATTACHABLE_CATALOG_SCHEMAS = {
  'hirs-ultra.catalog.unified-matrix-summary/v1': {
    attachment_kind: 'unified_matrix_summary',
    digest_field: 'summary_sha256',
  },
  'hirs-ultra.catalog.unified-matrix-summary/v2': {
    attachment_kind: 'unified_matrix_summary',
    digest_field: 'summary_sha256',
  },
  'hirs-ultra.catalog.unified-matrix-summary/v3': {
    attachment_kind: 'unified_matrix_summary',
    digest_field: 'summary_sha256',
  },
  'hirs-ultra.catalog.curriculum-matrix/v1': {
    attachment_kind: 'curriculum_matrix',
    digest_field: 'matrix_sha256',
  },
} as const

export const ARCHIVAL_CATALOG_ATTACHMENT_ABSTENTION =
  'Anexo estritamente descritivo de matrizes determinísticas de catálogos ao pacote arquivável. ' +
  'Registra apenas presença, esquema e digests SHA-256 verificados via WebCrypto. ' +
  'Não representa escore, índice, confiabilidade, norma, tendência, ranking, diagnóstico ' +
  'nem inferência conjunta ou clínica.'

export type AttachableCatalogSchema = keyof typeof ATTACHABLE_CATALOG_SCHEMAS

export interface CatalogAttachmentCheck {
  attachment_kind: string
  schema: string
  digest_field: string
  declared_sha256: string
  recomputed_sha256: string
  digest_valid: boolean
  abstention_present: boolean
  privacy_ok: boolean
  valid: boolean
  errors: string[]
}

export interface CatalogAttachmentEntry {
  attachment_kind: string
  schema: string
  digest_field: string
  declared_sha256: string
  artifact: Record<string, unknown>
}

export interface ArchivalCatalogAttachmentBundle {
  schema: typeof ARCHIVAL_CATALOG_ATTACHMENT_BUNDLE_SCHEMA
  version: typeof ARCHIVAL_CATALOG_ATTACHMENT_BUNDLE_VERSION
  exported_at: string
  descriptive_only: true
  archival_bundle: Record<string, unknown>
  catalog_attachments: CatalogAttachmentEntry[]
  attachment_index_sha256: string
  abstention_statement: string
  private_fields_excluded: string[]
}

export interface ArchivalCatalogAttachmentBundleVerification {
  schema: typeof ARCHIVAL_CATALOG_ATTACHMENT_BUNDLE_SCHEMA
  archival_manifest_sha256: string
  attachments: CatalogAttachmentCheck[]
  attachment_count: number
  declared_index_sha256: string
  recomputed_index_sha256: string
  index_valid: boolean
  valid: boolean
  errors: string[]
}

export type AttachmentComparisonStatus =
  | 'presente_identico'
  | 'presente_divergente'
  | 'ausente_em_a'
  | 'ausente_em_b'
  | 'ausente_em_ambos'

export interface AttachmentComparisonRow {
  attachment_kind: string
  schema: string
  status: AttachmentComparisonStatus
  sha256_a: string | null
  sha256_b: string | null
  valid_a: boolean | null
  valid_b: boolean | null
}

export interface SnapshotAttachmentSide {
  label: string
  envelope: boolean
  envelope_valid: boolean | null
  attachments: CatalogAttachmentCheck[]
  errors: string[]
}

export interface SnapshotAttachmentComparison {
  a: SnapshotAttachmentSide
  b: SnapshotAttachmentSide
  rows: AttachmentComparisonRow[]
  abstention_statement: string
}

const PRIVATE_FIELDS_EXCLUDED = ['personal_entries.narrative', 'personal_profile.alias']

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isSha256Hex64(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
}

function sortJsonKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJsonKeysDeep)
  if (isRecord(value)) {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value).sort()) out[key] = sortJsonKeysDeep(value[key])
    return out
  }
  return value
}

export async function sha256CanonicalJson(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(sortJsonKeysDeep(value)))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function hasForbiddenPrivateKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasForbiddenPrivateKey)
  if (isRecord(value)) {
    for (const [k, v] of Object.entries(value)) {
      if (k === 'personal_entries.narrative' || k === 'personal_profile.alias') return true
      if (hasForbiddenPrivateKey(v)) return true
    }
  }
  return false
}

export function isAttachableCatalogSchema(schema: unknown): schema is AttachableCatalogSchema {
  return typeof schema === 'string' && schema in ATTACHABLE_CATALOG_SCHEMAS
}

export async function verifyCatalogAttachment(raw: unknown, label: string): Promise<CatalogAttachmentCheck> {
  if (!isRecord(raw)) throw new Error(`${label}: o anexo deve ser um objeto JSON.`)
  const schema = typeof raw.schema === 'string' ? raw.schema.trim() : ''
  if (!isAttachableCatalogSchema(schema)) {
    throw new Error(
      `${label}: esquema não anexável ("${schema || 'ausente'}"). Use unified-matrix-summary/v1, unified-matrix-summary/v2, unified-matrix-summary/v3 ou curriculum-matrix/v1.`,
    )
  }
  const spec = ATTACHABLE_CATALOG_SCHEMAS[schema]
  const errors: string[] = []
  const declared = typeof raw[spec.digest_field] === 'string' ? (raw[spec.digest_field] as string).trim() : ''
  if (!isSha256Hex64(declared)) {
    errors.push(`Campo '${spec.digest_field}' ausente ou inválido.`)
  }
  const payload: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (k !== spec.digest_field) payload[k] = v
  }
  const recomputed = await sha256CanonicalJson(payload)
  const digestValid = isSha256Hex64(declared) && recomputed === declared
  if (isSha256Hex64(declared) && !digestValid) {
    errors.push(`Digest ${spec.digest_field} divergente: declarado='${declared}', recalculado='${recomputed}'.`)
  }
  const abstentionPresent = typeof raw.abstention_statement === 'string' && raw.abstention_statement.trim().length > 0
  if (!abstentionPresent) errors.push('Declaração de abstenção científica ausente.')
  const priv = Array.isArray(raw.private_fields_excluded)
    ? raw.private_fields_excluded.filter((v): v is string => typeof v === 'string')
    : []
  const privacyOk =
    !hasForbiddenPrivateKey(raw) &&
    PRIVATE_FIELDS_EXCLUDED.every((field) => priv.includes(field))
  if (!privacyOk) errors.push('Exclusão declarada de campos privados (narrative/alias) ausente ou incompleta.')
  return {
    attachment_kind: spec.attachment_kind,
    schema,
    digest_field: spec.digest_field,
    declared_sha256: declared,
    recomputed_sha256: recomputed,
    digest_valid: digestValid,
    abstention_present: abstentionPresent,
    privacy_ok: privacyOk,
    valid: errors.length === 0,
    errors,
  }
}

function indexPayload(entries: { attachment_kind: string; schema: string; digest_field: string; declared_sha256: string }[]) {
  return entries
    .map((e) => ({
      attachment_kind: e.attachment_kind,
      schema: e.schema,
      digest_field: e.digest_field,
      declared_sha256: e.declared_sha256,
    }))
    .sort((x, y) => (x.attachment_kind < y.attachment_kind ? -1 : x.attachment_kind > y.attachment_kind ? 1 : 0))
}

export function buildArchivalBundleV1(manifest: Record<string, unknown>, exportedAt: string): Record<string, unknown> {
  return {
    schema: ARCHIVAL_BUNDLE_SCHEMA_V1,
    version: '1.0.0',
    exported_at: exportedAt,
    ontology_release: manifest.ontology_release,
    manifest,
  }
}

export async function buildArchivalCatalogAttachmentBundle(
  manifest: Record<string, unknown>,
  attachments: unknown[],
  exportedAt: string,
): Promise<ArchivalCatalogAttachmentBundle> {
  if (attachments.length === 0) throw new Error('Carregue ao menos um anexo de matriz de catálogo.')
  const entries: CatalogAttachmentEntry[] = []
  const seen = new Set<string>()
  for (const [idx, raw] of attachments.entries()) {
    const check = await verifyCatalogAttachment(raw, `Anexo ${idx + 1}`)
    if (!check.valid) throw new Error(`Anexo ${idx + 1} inválido: ${check.errors.join(' ')}`)
    if (seen.has(check.attachment_kind)) throw new Error(`Anexo duplicado: ${check.attachment_kind}.`)
    seen.add(check.attachment_kind)
    entries.push({
      attachment_kind: check.attachment_kind,
      schema: check.schema,
      digest_field: check.digest_field,
      declared_sha256: check.declared_sha256,
      artifact: raw as Record<string, unknown>,
    })
  }
  entries.sort((x, y) => (x.attachment_kind < y.attachment_kind ? -1 : x.attachment_kind > y.attachment_kind ? 1 : 0))
  return {
    schema: ARCHIVAL_CATALOG_ATTACHMENT_BUNDLE_SCHEMA,
    version: ARCHIVAL_CATALOG_ATTACHMENT_BUNDLE_VERSION,
    exported_at: exportedAt,
    descriptive_only: true,
    archival_bundle: buildArchivalBundleV1(manifest, exportedAt),
    catalog_attachments: entries,
    attachment_index_sha256: await sha256CanonicalJson(indexPayload(entries)),
    abstention_statement: ARCHIVAL_CATALOG_ATTACHMENT_ABSTENTION,
    private_fields_excluded: [...PRIVATE_FIELDS_EXCLUDED],
  }
}

export function isArchivalCatalogAttachmentBundle(raw: unknown): boolean {
  return isRecord(raw) && raw.schema === ARCHIVAL_CATALOG_ATTACHMENT_BUNDLE_SCHEMA
}

export async function verifyArchivalCatalogAttachmentBundle(
  raw: unknown,
): Promise<ArchivalCatalogAttachmentBundleVerification> {
  if (!isRecord(raw) || raw.schema !== ARCHIVAL_CATALOG_ATTACHMENT_BUNDLE_SCHEMA) {
    throw new Error('O arquivo não é um envelope archival-catalog-attachment-bundle/v1.')
  }
  const errors: string[] = []
  const inner = raw.archival_bundle
  let manifestSha = ''
  if (!isRecord(inner) || inner.schema !== ARCHIVAL_BUNDLE_SCHEMA_V1) {
    errors.push('archival_bundle ausente ou com esquema diferente de archival-dossier-bundle/v1.')
  } else if (!isRecord(inner.manifest) || inner.manifest.schema !== ARCHIVAL_MANIFEST_SCHEMA_V1) {
    errors.push('archival_bundle.manifest ausente ou com esquema diferente de archival-dossier-manifest/v1.')
  } else {
    manifestSha = typeof inner.manifest.manifest_sha256 === 'string' ? inner.manifest.manifest_sha256 : ''
  }
  const list = Array.isArray(raw.catalog_attachments) ? raw.catalog_attachments : null
  if (!list || list.length === 0) errors.push('catalog_attachments ausente ou vazio.')
  const checks: CatalogAttachmentCheck[] = []
  const indexEntries: { attachment_kind: string; schema: string; digest_field: string; declared_sha256: string }[] = []
  const seen = new Set<string>()
  for (const [idx, entry] of (list ?? []).entries()) {
    if (!isRecord(entry)) {
      errors.push(`catalog_attachments[${idx}] não é um objeto.`)
      continue
    }
    let check: CatalogAttachmentCheck
    try {
      check = await verifyCatalogAttachment(entry.artifact, `catalog_attachments[${idx}].artifact`)
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err))
      continue
    }
    for (const field of ['attachment_kind', 'schema', 'digest_field', 'declared_sha256'] as const) {
      if (entry[field] !== check[field]) {
        check = { ...check, valid: false, errors: [...check.errors, `Campo '${field}' do anexo não corresponde ao artefato.`] }
      }
    }
    if (seen.has(check.attachment_kind)) {
      check = { ...check, valid: false, errors: [...check.errors, 'Anexo duplicado.'] }
    }
    seen.add(check.attachment_kind)
    if (!check.valid) errors.push(`catalog_attachments[${idx}] inválido: ${check.errors.join(' ')}`)
    checks.push(check)
    indexEntries.push({
      attachment_kind: typeof entry.attachment_kind === 'string' ? entry.attachment_kind : '',
      schema: typeof entry.schema === 'string' ? entry.schema : '',
      digest_field: typeof entry.digest_field === 'string' ? entry.digest_field : '',
      declared_sha256: typeof entry.declared_sha256 === 'string' ? entry.declared_sha256 : '',
    })
  }
  const declaredIndex = typeof raw.attachment_index_sha256 === 'string' ? raw.attachment_index_sha256 : ''
  const recomputedIndex = await sha256CanonicalJson(indexPayload(indexEntries))
  const indexValid = isSha256Hex64(declaredIndex) && declaredIndex === recomputedIndex
  if (!indexValid) errors.push('attachment_index_sha256 divergente ou ausente.')
  return {
    schema: ARCHIVAL_CATALOG_ATTACHMENT_BUNDLE_SCHEMA,
    archival_manifest_sha256: manifestSha,
    attachments: checks,
    attachment_count: checks.length,
    declared_index_sha256: declaredIndex,
    recomputed_index_sha256: recomputedIndex,
    index_valid: indexValid,
    valid: errors.length === 0,
    errors,
  }
}

/** Devolve o objeto que o comparador HIDE já sabe verificar (o pacote interno, se for envelope). */
export function unwrapSnapshotForComparator(raw: unknown): unknown {
  if (isArchivalCatalogAttachmentBundle(raw) && isRecord(raw)) return raw.archival_bundle
  return raw
}

async function sideOf(raw: unknown, label: string): Promise<SnapshotAttachmentSide> {
  if (!isArchivalCatalogAttachmentBundle(raw)) {
    return { label, envelope: false, envelope_valid: null, attachments: [], errors: [] }
  }
  try {
    const ver = await verifyArchivalCatalogAttachmentBundle(raw)
    return { label, envelope: true, envelope_valid: ver.valid, attachments: ver.attachments, errors: ver.errors }
  } catch (err) {
    return { label, envelope: true, envelope_valid: false, attachments: [], errors: [err instanceof Error ? err.message : String(err)] }
  }
}

export async function compareSnapshotCatalogAttachments(
  rawA: unknown,
  rawB: unknown,
  labelA: string,
  labelB: string,
): Promise<SnapshotAttachmentComparison | null> {
  const a = await sideOf(rawA, labelA)
  const b = await sideOf(rawB, labelB)
  if (!a.envelope && !b.envelope) return null
  const kinds = new Map<string, string>()
  for (const spec of Object.values(ATTACHABLE_CATALOG_SCHEMAS)) kinds.set(spec.attachment_kind, '')
  for (const c of [...a.attachments, ...b.attachments]) kinds.set(c.attachment_kind, c.schema)
  const rows: AttachmentComparisonRow[] = []
  for (const kind of [...kinds.keys()].sort()) {
    const ca = a.attachments.find((c) => c.attachment_kind === kind)
    const cb = b.attachments.find((c) => c.attachment_kind === kind)
    let status: AttachmentComparisonStatus
    if (ca && cb) status = ca.declared_sha256 === cb.declared_sha256 ? 'presente_identico' : 'presente_divergente'
    else if (ca) status = 'ausente_em_b'
    else if (cb) status = 'ausente_em_a'
    else status = 'ausente_em_ambos'
    rows.push({
      attachment_kind: kind,
      schema: ca?.schema ?? cb?.schema ?? kinds.get(kind) ?? '',
      status,
      sha256_a: ca ? ca.declared_sha256 : null,
      sha256_b: cb ? cb.declared_sha256 : null,
      valid_a: ca ? ca.valid : null,
      valid_b: cb ? cb.valid : null,
    })
  }
  return { a, b, rows, abstention_statement: ARCHIVAL_CATALOG_ATTACHMENT_ABSTENTION }
}

export const ATTACHMENT_STATUS_LABELS: Record<AttachmentComparisonStatus, string> = {
  presente_identico: 'presente em A e B, digest idêntico',
  presente_divergente: 'presente em A e B, digest diferente',
  ausente_em_a: 'ausente em A',
  ausente_em_b: 'ausente em B',
  ausente_em_ambos: 'ausente em A e B',
}
