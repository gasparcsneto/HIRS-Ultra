import { useEffect, useLayoutEffect, useMemo, useRef, useState , type ChangeEvent } from 'react'
import { api, latestOntologyNodes, type Foundation } from './api'
import {
  ATTACHMENT_STATUS_LABELS,
  ARCHIVAL_CATALOG_ATTACHMENT_ABSTENTION,
  buildArchivalCatalogAttachmentBundle,
  compareSnapshotCatalogAttachments,
  unwrapSnapshotForComparator,
  verifyCatalogAttachment,
  type CatalogAttachmentCheck,
  type SnapshotAttachmentComparison,
} from './archival-catalog-attachments'
import {
  analysisHref, atlasHref, auditLocalSnapshotSeries, buildPrintableArchivalHtml, buildPrintableReproducibilityBundleHtml, buildPrintableSnapshotDiffHtml, buildPrintableSnapshotSeriesHtml, buildSnapshotSeriesSvg, compareConsolidatedDossierSnapshots, compareLocalSnapshotsOffline, fetchArchivalDossierManifest, fetchAtlasDomainCoverage, fetchConsentGovernanceAudit, fetchConsolidatedDossier, fetchDigitalSourcesAudit, fetchInvestigationPlansAudit, fetchPersonalEntriesAudit, fetchReproducibilityBundle, fetchStructuralIntegrityAudit, observationDateOrigin, resultKinds, verifyConsolidatedDossier, verifyReproducibilityBundleOffline,
  CUSTODY_ABSTENTION_TEXT,
  appendCustodyLedgerOffline,
  buildCustodyLedgerOffline,
  buildCustodyLedgerSvg,
  buildPrintableCustodyLedgerHtml,
  fetchCustodyLedger,
  loadCustodyLedgerOffline,
  compareCustodyLedgersOffline,
  buildPrintableCustodyLedgerComparisonHtml,
  custodyLedgerComparisonRelationshipLabel,
  sha256HexRawText,
  verifyCustodyLedgerOffline,
  buildComplianceAttestationSvg,
  buildPrintableComplianceAttestationHtml,
  fetchComplianceAttestation,
  verifyComplianceAttestationOffline,
  isSupportedConsolidatedDomainCount,
  PROVENANCE_RECONCILIATION_ABSTENTION_TEXT,
  buildPrintableProvenanceReconciliationHtml,
  reconcileArtifactsOffline,
  verifyCatalogAuditOffline,
  buildCatalogAuditVerificationCsv,
  buildPrintableCatalogAuditVerificationHtml,
  type LocalCatalogAuditVerification,
  type ProvenanceReconciliationReport,
  type LocalReconciliationArtifactInput,
  type ComplianceAttestation,
  type LocalComplianceAttestationVerification,
  type CustodyLedger,
  type CustodyLedgerVerification,
  type CustodyLedgerComparison,
  type CustodyLedgerComparisonEntryRef,
  type LocalCustodyArtifactInput,
  type ArchivalDossierManifest,
  type LocalReproducibilityBundleVerification,
  type LocalSnapshotDiffReport,
  type ReproducibilityBundle,
  type ReproducibilitySchemaCategory,
  type SnapshotSeriesAuditReport,
  type AtlasDomainCoverage, type AtlasNodeCoverageStatus, type ConsentGovernanceAudit, type ConsolidatedDossier, type ConsolidatedDossierVerification, type Coverage, type SnapshotPairComparisonResult, type DigitalSourcesAudit, type EvidenceTimeline, type ExternalAssessmentsAudit, type InvestigationPlansAudit, type MultimethodCalibrationAudit, type OperationalCoverageAudit, type PersonalEntriesAudit, type ProvenanceAudit, type ReadinessAudit, type StructuralIntegrityAudit, type StructuralIntegrityCategory, type StructuralIntegrityStatus, type TimelineEntry,
} from './evidence-integration'
import {
  distributionFromLoadedSummary,
  UnifiedMacroCoverageDistribution,
} from './unified-matrix-distribution'
export { analysisHref }

const methodLabels: Record<string, string> = {
  dpe: 'Observação digital', caderno: 'Caderno ou entrevista', avaliacao_externa: 'Avaliação externa',
  sessao: 'Sessão concluída',
}
const canonicalMethods = ['dpe', 'caderno', 'avaliacao_externa', 'sessao'] as const
const methodLabel = (method: string) => methodLabels[method] ?? method

type DirectionFilter = 'todos' | 'relacionada' | 'contraria' | 'inconclusiva'
type RevisionStatusFilter = 'todas' | 'vigente' | 'revisao_anterior' | 'no_ausente_no_catalogo'
type OperationalGapCategoryFilter = 'todas' | 'lacuna_sem_observacao_com_protocolo' | 'cobertura_metodo_unico' | 'sem_indicador_catalogado_hmaa'
type CalibrationDateCompletenessFilter = 'todas' | 'ambos_datados' | 'data_ausente_em_um_ou_ambos'
type CalibrationSharedSourceFilter = 'todas' | 'com_origem_compartilhada' | 'sem_origem_compartilhada'

const CALIBRATION_ABSTENTION_NOTE =
  'Auditoria estritamente descritiva: não calcula coeficientes de confiabilidade, concordância ou calibração sobre registros individuais.'

type ExternalLinkageFilter = 'todas' | 'vinculada_ao_atlas' | 'sem_vinculo_no_atlas'
type ExternalDateFilter = 'todas' | 'datada' | 'sem_data'

const EXTERNAL_AUDIT_ABSTENTION_NOTE =
  'Inventário estritamente descritivo: não converte escores externos em normas, percentis, equivalências entre instrumentos ou diagnósticos.'

const EXTERNAL_CURATION_PAGE_SIZE = 15

type InvestigationPlanAuthFilter = 'todos' | 'autorizado_em_escopo_descritivo' | 'aguarda_autorizacao'
type InvestigationSessionStatusFilter = 'todas' | 'ativa' | 'concluida' | 'interrompida'
type InvestigationReuseFilter = 'todas' | 'com_reaproveitamento' | 'sem_reaproveitamento'

const INVESTIGATION_PLANS_ABSTENTION_NOTE =
  'Auditoria estritamente descritiva: contabiliza planos de investigação, sessões guiadas e reaproveitamento contextual mantendo autorização e consentimento separados, com 0 regras de parada adaptativa, 0 estimativas de precisão/confiabilidade e 0 recomendações clínicas.'

type DigitalSourceStatusFilter = 'todos' | 'ativa' | 'indisponivel' | 'revogada'
type DigitalSourceChannelFilter = 'todos' | 'arquivo_csv' | 'arquivo_json' | 'arquivo_txt' | 'texto_colado'

type ConsolidatedStatusFilter = 'todos' | 'povoados' | 'vazios' | 'com_revogacoes'
type ConsolidatedLinksFilter = 'todos' | 'com_vinculos' | 'sem_vinculos'

function normalizeConsolidatedQuery(value: string) {
  return value.trim().toLocaleLowerCase('pt-BR')
}

function consolidatedDomainMatchesQuery(domain: ConsolidatedDossier['domains'][number], query: string) {
  if (query === '') return true
  const haystack = [domain.phase_code, domain.domain_key, domain.label, domain.section_anchor, ...domain.tables]
    .join(' ')
    .toLocaleLowerCase('pt-BR')
  return haystack.includes(query)
}

function filterConsolidatedDomains(
  dossier: ConsolidatedDossier,
  status: ConsolidatedStatusFilter,
  links: ConsolidatedLinksFilter,
  query: string,
) {
  return dossier.domains.filter((domain) => {
    if (status === 'povoados' && !domain.has_records) return false
    if (status === 'vazios' && domain.has_records) return false
    if (status === 'com_revogacoes' && domain.revoked_or_inactive_count <= 0) return false
    if (links === 'com_vinculos' && domain.evidence_link_count <= 0) return false
    if (links === 'sem_vinculos' && domain.evidence_link_count > 0) return false
    return consolidatedDomainMatchesQuery(domain, query)
  })
}

function filterConsolidatedTables(
  dossier: ConsolidatedDossier,
  status: ConsolidatedStatusFilter,
  links: ConsolidatedLinksFilter,
  query: string,
) {
  const domainsMatchingQuery = dossier.domains.filter((domain) => consolidatedDomainMatchesQuery(domain, query))
  return dossier.table_counts.filter((table) => {
    const listedBy = dossier.domains.filter((domain) => domain.tables.includes(table.table_name))
    if (query !== '') {
      const nameMatch = table.table_name.toLocaleLowerCase('pt-BR').includes(query)
      const domainMatch = domainsMatchingQuery.some((domain) => domain.tables.includes(table.table_name))
      if (!nameMatch && !domainMatch) return false
    }
    if (status === 'povoados' && table.row_count <= 0) return false
    if (status === 'vazios' && table.row_count > 0) return false
    if (status === 'com_revogacoes' && !listedBy.some((domain) => domain.revoked_or_inactive_count > 0)) return false
    if (links === 'com_vinculos' && !listedBy.some((domain) => domain.evidence_link_count > 0) && !(table.table_name === 'evidence_links' && table.row_count > 0)) return false
    if (links === 'sem_vinculos' && (listedBy.some((domain) => domain.evidence_link_count > 0) || (table.table_name === 'evidence_links' && table.row_count > 0))) return false
    return true
  })
}

type ConsentGovernanceActionFilter = 'todos' | 'aceitos' | 'revogados'

const CONSENT_GOVERNANCE_SCOPE_LABELS: Record<string, string> = {
  pesquisa_pessoal: 'Pesquisa pessoal',
  protocolo_laboratorio: 'Protocolo de laboratório',
}

function consentGovernanceScopeLabel(scope: string) {
  return CONSENT_GOVERNANCE_SCOPE_LABELS[scope] ?? scope
}

function normalizeConsentGovernanceQuery(value: string) {
  return value.trim().toLocaleLowerCase('pt-BR')
}

function consentGovernanceHaystackMatches(parts: (string | number)[], query: string) {
  if (query === '') return true
  return parts.join(' ').toLocaleLowerCase('pt-BR').includes(query)
}

function consentGovernanceScopeOptions(audit: ConsentGovernanceAudit) {
  const scopes = new Set<string>()
  for (const item of audit.by_scope) scopes.add(item.scope)
  for (const ev of audit.events) scopes.add(ev.scope)
  return [...scopes].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

function consentGovernanceVersionOptions(audit: ConsentGovernanceAudit) {
  const versions = new Set<string>()
  for (const item of audit.by_version) versions.add(item.version)
  for (const ev of audit.events) versions.add(ev.version)
  return [...versions].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))
}

function filterConsentGovernanceEvents(
  audit: ConsentGovernanceAudit,
  scope: string,
  action: ConsentGovernanceActionFilter,
  version: string,
  query: string,
) {
  return audit.events.filter((ev) => {
    if (scope !== 'todos' && ev.scope !== scope) return false
    if (action === 'aceitos' && ev.action !== 'aceito') return false
    if (action === 'revogados' && ev.action !== 'revogado') return false
    if (version !== 'todas' && ev.version !== version) return false
    return consentGovernanceHaystackMatches(
      [ev.event_id, ev.source_table, ev.scope, consentGovernanceScopeLabel(ev.scope), ev.action, ev.version, ev.recorded_at],
      query,
    )
  })
}

function filterConsentGovernanceScopes(
  audit: ConsentGovernanceAudit,
  scope: string,
  action: ConsentGovernanceActionFilter,
  version: string,
  query: string,
) {
  return audit.by_scope.filter((item) => {
    if (scope !== 'todos' && item.scope !== scope) return false
    if (action === 'aceitos' && item.granted_count <= 0) return false
    if (action === 'revogados' && item.revoked_count <= 0) return false
    if (version !== 'todas' && item.latest_version !== version && !item.versions_seen.includes(version)) return false
    if (query === '') return true
    const ownMetadata = consentGovernanceHaystackMatches(
      [
        item.scope,
        consentGovernanceScopeLabel(item.scope),
        item.current_status,
        item.latest_version,
        ...item.versions_seen,
        item.first_event_at,
        item.last_event_at,
      ],
      query,
    )
    if (ownMetadata) return true
    // Identificador ou instante de evento: mantém o escopo quando algum de seus eventos corresponde.
    return audit.events.some(
      (ev) =>
        ev.scope === item.scope &&
        consentGovernanceHaystackMatches([ev.event_id, ev.recorded_at, ev.action, ev.version, ev.source_table], query),
    )
  })
}

function filterConsentGovernanceVersions(
  audit: ConsentGovernanceAudit,
  scope: string,
  action: ConsentGovernanceActionFilter,
  version: string,
  query: string,
  visibleEvents: ConsentGovernanceAudit['events'],
) {
  const unrestricted = scope === 'todos' && action === 'todos' && query === ''
  return audit.by_version.filter((item) => {
    if (version !== 'todas' && item.version !== version) return false
    if (scope !== 'todos' && !item.scopes.includes(scope)) return false
    if (unrestricted) return true
    return visibleEvents.some((ev) => ev.version === item.version)
  })
}

const DIGITAL_SOURCES_ABSTENTION_NOTE =
  'Auditoria estritamente descritiva de fontes digitais, proveniência de extratores, versões de consentimento e revogação: computa 0 inferências de personalidade, 0 inferências de sentimento ou afeto, 0 escores lexicais ou psicométricos, 0 rankings e nunca expõe texto bruto ou conteúdo privado.'

const digitalSourceStatusLabels: Record<string, string> = {
  ativa: 'Ativa',
  indisponivel: 'Indisponível',
  revogada: 'Revogada',
}

const digitalSourceChannelLabels: Record<string, string> = {
  arquivo_csv: 'Arquivo CSV',
  arquivo_json: 'Arquivo JSON',
  arquivo_txt: 'Arquivo TXT',
  texto_colado: 'Texto colado',
}

const digitalSourceContextLabels: Record<string, string> = {
  cotidiano: 'Cotidiano',
  estudo: 'Estudo',
  sem_contexto: 'Sem contexto declarado',
  trabalho: 'Trabalho',
}

type PersonalEntryAlignmentFilter = 'todos' | 'consentimento_vigente' | 'consentimento_anterior'

const PERSONAL_ENTRIES_ABSTENTION_NOTE =
  'Auditoria estritamente descritiva de registros pessoais, versões de atividade, alinhamento de consentimento e vínculos de evidência: computa 0 inferências de personalidade, 0 inferências de sentimento ou afeto, 0 inferências clínicas, 0 rankings e nunca expõe texto narrativo nem apelido do perfil.'

const personalEntryAlignmentLabels: Record<string, string> = {
  consentimento_anterior: 'Consentimento anterior',
  consentimento_vigente: 'Consentimento vigente',
}

const personalEntryActivityLabels: Record<string, string> = {
  contextos: 'Autorreflexão sobre contextos',
  diario: 'Diário de pesquisa',
  trajetoria: 'Entrevista autobiográfica',
}

const digitalSourceThemeLabels: Record<string, string> = {
  aprendizagem: 'Aprendizagem',
  comunicacao: 'Comunicação',
  projeto: 'Projeto',
  rotina: 'Rotina',
  sem_tema: 'Sem tema declarado',
}

const OPERATIONAL_ABSTENTION_NOTE =
  'Ausência de vínculo não indica ausência de característica; contagens estritamente descritivas sem pontuação, prioridade ou inferência.'

const operationalGapCategoryLabels: Record<string, string> = {
  lacuna_sem_observacao_com_protocolo: 'Sem observação (com protocolo HMAA)',
  cobertura_metodo_unico: 'Observado em método único',
  sem_indicador_catalogado_hmaa: 'Sem indicador HMAA catalogado',
}

type ProvenanceVerificationResult =
  | {
      status: 'confirmed'
      declaredHash: string
      computedHash: string
      schema: string
      ontologyRelease: string
    }
  | {
      status: 'mismatch'
      declaredHash: string
      computedHash: string
      schema: string
      ontologyRelease: string
    }
  | {
      status: 'invalid'
      message: string
    }

const SHA256_HEX_RE = /^[0-9a-f]{64}$/i

async function sha256HexUtf8(text: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto (crypto.subtle) indisponível neste navegador.')
  }
  const bytes = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function verifyProvenanceBundleJson(rawJson: string): Promise<ProvenanceVerificationResult> {
  const trimmed = rawJson.trim()
  if (!trimmed) {
    return { status: 'invalid', message: 'Informe ou selecione um arquivo JSON de auditoria de proveniência.' }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return { status: 'invalid', message: 'Conteúdo não é um JSON válido.' }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { status: 'invalid', message: 'Objeto JSON raiz ausente ou inválido.' }
  }
  const doc = parsed as Record<string, unknown>
  const isExportedBundle = doc.schema === 'hirs-ultra.analysis.provenance-audit/v1'
  const isRawAudit = doc.schema === 'hirs-ultra.evidence.provenance-audit/v1'
  if (!isExportedBundle && !isRawAudit) {
    return {
      status: 'invalid',
      message: 'Esquema JSON não reconhecido. Esperado pacote HIPA (hirs-ultra.analysis.provenance-audit/v1 ou hirs-ultra.evidence.provenance-audit/v1).',
    }
  }
  const meta = isExportedBundle
    ? (doc.provenance && typeof doc.provenance === 'object' && !Array.isArray(doc.provenance)
      ? doc.provenance as Record<string, unknown>
      : null)
    : doc
  if (!meta) {
    return { status: 'invalid', message: 'Metadados de proveniência ausentes no pacote JSON.' }
  }
  const version = isExportedBundle ? meta.audit_version : meta.version
  const schema = isExportedBundle ? meta.audit_schema : meta.schema
  const ontologyRelease = meta.ontology_release
  const consentVersion = meta.consent_version
  const consentAcceptedAt = meta.consent_accepted_at
  const inference = meta.inference
  const independence = meta.independence
  const declaredHash = meta.canonical_sha256

  if (
    typeof version !== 'string'
    || typeof schema !== 'string'
    || ontologyRelease === undefined
    || typeof consentVersion !== 'string'
    || typeof consentAcceptedAt !== 'string'
    || typeof inference !== 'string'
    || typeof independence !== 'string'
    || typeof declaredHash !== 'string'
    || !SHA256_HEX_RE.test(declaredHash)
  ) {
    return { status: 'invalid', message: 'Campos obrigatórios de proveniência ou SHA-256 canônico ausentes ou malformados.' }
  }

  const s = doc.summary && typeof doc.summary === 'object' && !Array.isArray(doc.summary)
    ? doc.summary as Record<string, unknown>
    : null
  const revList = Array.isArray(doc.revision_audit) ? doc.revision_audit : null
  const sharedList = Array.isArray(doc.shared_sources) ? doc.shared_sources : null
  const protoList = Array.isArray(doc.protocol_provenance) ? doc.protocol_provenance : null

  if (!s || !revList || !sharedList || !protoList) {
    return { status: 'invalid', message: 'Seções estruturais (summary, revision_audit, shared_sources, protocol_provenance) incompletas.' }
  }

  const summaryFields = [
    'total_consented_links',
    'active_revision_links',
    'superseded_revision_links',
    'missing_catalog_node_links',
    'distinct_sources',
    'exclusive_sources',
    'shared_sources',
    'links_in_shared_sources',
    'links_with_protocol_version',
    'links_matching_current_protocol',
    'links_with_protocol_drift',
    'links_missing_context',
  ] as const
  for (const field of summaryFields) {
    if (typeof s[field] !== 'number' || !Number.isFinite(s[field])) {
      return { status: 'invalid', message: `Campo numérico obrigatório ausente em summary: ${field}.` }
    }
  }

  try {
    const canonical = {
      version,
      schema,
      ontology_release: ontologyRelease,
      consent_version: consentVersion,
      consent_accepted_at: consentAcceptedAt,
      inference,
      independence,
      summary: {
        total_consented_links: s.total_consented_links,
        active_revision_links: s.active_revision_links,
        superseded_revision_links: s.superseded_revision_links,
        missing_catalog_node_links: s.missing_catalog_node_links,
        distinct_sources: s.distinct_sources,
        exclusive_sources: s.exclusive_sources,
        shared_sources: s.shared_sources,
        links_in_shared_sources: s.links_in_shared_sources,
        links_with_protocol_version: s.links_with_protocol_version,
        links_matching_current_protocol: s.links_matching_current_protocol,
        links_with_protocol_drift: s.links_with_protocol_drift,
        links_missing_context: s.links_missing_context,
      },
      revision_audit: revList.map((item) => {
        const r = item as Record<string, unknown>
        return {
          node_id: r.node_id,
          linked_revision: r.linked_revision,
          current_revision: r.current_revision,
          status: r.status,
          link_count: r.link_count,
          methods: r.methods,
          first_observed: r.first_observed,
          last_observed: r.last_observed,
        }
      }),
      shared_sources: sharedList.map((item) => {
        const src = item as Record<string, unknown>
        return {
          method: src.method,
          source_id: src.source_id,
          result_kind: src.result_kind,
          observed_at: src.observed_at,
          context: src.context,
          link_count: src.link_count,
          distinct_nodes: src.distinct_nodes,
          node_ids: src.node_ids,
          directions: src.directions,
          note: src.note,
        }
      }),
      protocol_provenance: protoList.map((item) => {
        const p = item as Record<string, unknown>
        return {
          activity_id: p.activity_id,
          recorded_activity_version: p.recorded_activity_version,
          recorded_guide_version: p.recorded_guide_version,
          current_activity_version: p.current_activity_version,
          current_guide_version: p.current_guide_version,
          status: p.status,
          link_count: p.link_count,
          node_ids: p.node_ids,
        }
      }),
    }
    const computedHash = await sha256HexUtf8(JSON.stringify(canonical))
    const normalizedDeclared = declaredHash.toLowerCase()
    return {
      status: computedHash === normalizedDeclared ? 'confirmed' : 'mismatch',
      declaredHash: normalizedDeclared,
      computedHash,
      schema: String(doc.schema),
      ontologyRelease: String(ontologyRelease),
    }
  } catch (err) {
    return {
      status: 'invalid',
      message: err instanceof Error ? err.message : 'Falha ao calcular SHA-256 local.',
    }
  }
}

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

const PROVENANCE_ABSTENTION_NOTE =
  'Auditoria estritamente descritiva de proveniência, revisões ontológicas, origem comum de fontes e versões de protocolo (/api/personal/evidence/provenance-audit). O SHA-256 canônico verifica apenas a integridade determinística do inventário exportado; não representa escore, qualidade psicométrica, independência entre observações, concordância nem diagnóstico.'

const REVISION_STATUS_LABELS: Record<string, string> = {
  vigente: 'Revisão vigente',
  revisao_anterior: 'Revisão anterior',
  no_ausente_no_catalogo: 'Nó ausente no catálogo',
}

const PROTOCOL_STATUS_LABELS: Record<string, string> = {
  vigente: 'Edição vigente',
  edicao_anterior: 'Edição anterior',
  sem_protocolo_catalogado: 'Sem protocolo catalogado',
}

const LONGITUDINAL_ABSTENTION_NOTE =
  'Linha do tempo e contagens de ocasiões estritamente descritivas dos vínculos da revisão atual. Repetição de datas ou múltiplos tipos de registro não provam estabilidade, mudança psicológica, tendência longitudinal, independência entre fontes nem ganho de precisão psicométrica.'

const RESULT_KIND_NON_HIERARCHY_NOTE =
  'Tipos de registro refletem apenas a proveniência declarada do método na revisão atual. Não estabelecem hierarquia de evidência, peso psicométrico nem equivalência entre métodos.'

const CONTEXT_EPISODES_ABSTENTION_NOTE =
  'Agrupamento estritamente descritivo por elemento e contexto declarado na revisão atual. A coexistência ou ausência de vínculos relacionados e contrários no mesmo contexto não estima concordância, confiabilidade, estabilidade temporal nem validade clínica.'

const directionBadgeLabels: Record<string, string> = {
  relacionada: 'Relacionada',
  contraria: 'Contrária',
  inconclusiva: 'Inconclusiva',
}

const resultKindLabel = (kind: string) => resultKinds[kind] ?? kind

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

interface ResultKindCount {
  kind: string
  label: string
  observations: number
}

interface RepetitionAuditRow {
  nodeId: string
  label: string
  revision: number
  observations: number
  distinctDates: number
  distinctSources: number
  methods: string[]
  missingContext: number
  firstObserved: string
  lastObserved: string
  spanDays: number
  occasionBand: '1 ocasião' | '2 ocasiões' | '3+ ocasiões distintas'
}

interface DeclaredContextEpisode {
  key: string
  nodeId: string
  label: string
  revision: number
  context: string | null
  contextLabel: string
  related: number
  contrary: number
  inconclusive: number
  observations: number
  distinctMethods: number
  methods: string[]
  distinctDates: number
  hasDeclaredCoexistence: boolean
  firstObserved: string
  lastObserved: string
}

interface AnalysisFilterState {
  methodFilter: string
  macroFilter: string
  contextFilter: string
  dateOriginFilter: string
  directionFilter: DirectionFilter
  resultKindFilter: string
  dateFrom: string
  dateTo: string
  elementQuery: string
  targetSection: string
}

const isIsoDate = (value: string | null): value is string =>
  Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value))

function parseAnalysisHash(hash: string): AnalysisFilterState {
  const queryIndex = hash.indexOf('?')
  const params = queryIndex >= 0 ? new URLSearchParams(hash.slice(queryIndex + 1)) : new URLSearchParams()
  const rawDir = params.get('direcao')
  const directionFilter: DirectionFilter =
    rawDir === 'relacionada' || rawDir === 'contraria' || rawDir === 'inconclusiva' ? rawDir : 'todos'
  const rawDe = params.get('de')
  const rawAte = params.get('ate')
  return {
    methodFilter: params.get('metodo') || 'todos',
    macroFilter: params.get('macro') || 'todos',
    contextFilter: params.get('contexto') || 'todos',
    dateOriginFilter: params.get('origem') || 'todos',
    directionFilter,
    resultKindFilter: params.get('tipo') || 'todos',
    dateFrom: isIsoDate(rawDe) ? rawDe : '',
    dateTo: isIsoDate(rawAte) ? rawAte : '',
    elementQuery: params.get('busca') || '',
    // Lote Accelerated 21: 'governanca-catalogos' era o destino do atalho da linhagem SKAE, mas nenhuma
    // seção da Análise tem esse id; a verificação de governança de catálogos fica em 'auditoria-catalogos'.
    targetSection: (params.get('secao') || '') === 'governanca-catalogos' ? 'auditoria-catalogos' : (params.get('secao') || ''),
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

type HiasSeriesItem = { id: string; label: string; raw: unknown }
const HIAS_CLI_COMMAND = 'python3 scripts/verify_consolidated_dossier.py --series snapshot-1.json snapshot-2.json snapshot-3.json --html-report series-report.html'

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
  const [timeline, setTimeline] = useState<EvidenceTimeline>()
  const [provenanceAudit, setProvenanceAudit] = useState<ProvenanceAudit>()
  const [provenanceExportStatus, setProvenanceExportStatus] = useState('')
  const [readinessAudit, setReadinessAudit] = useState<ReadinessAudit>()
  const [readinessExportStatus, setReadinessExportStatus] = useState('')
  const [readinessMultiplicityFilter, setReadinessMultiplicityFilter] = useState<'todos' | 'unico' | 'multiplo'>('todos')
  const [readinessProtocolFilter, setReadinessProtocolFilter] = useState<'todos' | 'com_protocolo' | 'sem_protocolo'>('todos')
  const [readinessBlockerFilter, setReadinessBlockerFilter] = useState<string>('todos')
  const [operationalCoverage, setOperationalCoverage] = useState<OperationalCoverageAudit>()
  const [operationalExportStatus, setOperationalExportStatus] = useState('')
  const [multimethodCalibration, setMultimethodCalibration] = useState<MultimethodCalibrationAudit>()
  const [calibrationDateFilter, setCalibrationDateFilter] = useState<CalibrationDateCompletenessFilter>('todas')
  const [calibrationSharedFilter, setCalibrationSharedFilter] = useState<CalibrationSharedSourceFilter>('todas')
  const [calibrationPairFilter, setCalibrationPairFilter] = useState<string>('todos')
  const [calibrationOverlapQuery, setCalibrationOverlapQuery] = useState<string>('')
  const [calibrationExportStatus, setCalibrationExportStatus] = useState('')
  const [externalAssessmentsAudit, setExternalAssessmentsAudit] = useState<ExternalAssessmentsAudit>()
  const [externalLinkageFilter, setExternalLinkageFilter] = useState<ExternalLinkageFilter>('todas')
  const [externalDateFilter, setExternalDateFilter] = useState<ExternalDateFilter>('todas')
  const [externalInstrumentFilter, setExternalInstrumentFilter] = useState<string>('todos')
  const [externalAssessmentQuery, setExternalAssessmentQuery] = useState<string>('')
  const [externalCurationLimit, setExternalCurationLimit] = useState<number>(EXTERNAL_CURATION_PAGE_SIZE)
  const [externalExportStatus, setExternalExportStatus] = useState('')
  const [investigationPlansAudit, setInvestigationPlansAudit] = useState<InvestigationPlansAudit>()
  const [planAuthFilter, setPlanAuthFilter] = useState<InvestigationPlanAuthFilter>('todos')
  const [sessionStatusFilter, setSessionStatusFilter] = useState<InvestigationSessionStatusFilter>('todas')
  const [investigationProtocolFilter, setInvestigationProtocolFilter] = useState<string>('todos')
  const [investigationReuseFilter, setInvestigationReuseFilter] = useState<InvestigationReuseFilter>('todas')
  const [investigationPlansQuery, setInvestigationPlansQuery] = useState<string>('')
  const [investigationPlansExportStatus, setInvestigationPlansExportStatus] = useState('')
  const [digitalSourcesAudit, setDigitalSourcesAudit] = useState<DigitalSourcesAudit>()
  const [digitalSourceStatusFilter, setDigitalSourceStatusFilter] = useState<DigitalSourceStatusFilter>('todos')
  const [digitalSourceChannelFilter, setDigitalSourceChannelFilter] = useState<DigitalSourceChannelFilter>('todos')
  const [digitalSourceDateFrom, setDigitalSourceDateFrom] = useState<string>('')
  const [digitalSourceDateTo, setDigitalSourceDateTo] = useState<string>('')
  const [digitalSourceExtractorFilter, setDigitalSourceExtractorFilter] = useState<string>('todos')
  const [digitalSourceContextFilter, setDigitalSourceContextFilter] = useState<string>('todos')
  const [digitalSourcesQuery, setDigitalSourcesQuery] = useState<string>('')
  const [digitalSourcesExportStatus, setDigitalSourcesExportStatus] = useState('')
  const [personalEntriesAudit, setPersonalEntriesAudit] = useState<PersonalEntriesAudit>()
  const [consolidatedDossier, setConsolidatedDossier] = useState<ConsolidatedDossier>()
  const [consolidatedDossierExportStatus, setConsolidatedDossierExportStatus] = useState('')
  const [dossierVerification, setDossierVerification] = useState<ConsolidatedDossierVerification | null>(null)
  const [dossierVerifyBusy, setDossierVerifyBusy] = useState(false)
  const [dossierVerifyError, setDossierVerifyError] = useState<string | null>(null)
  const [dossierSnapshotInput, setDossierSnapshotInput] = useState('')
  const [dossierVerifyExportStatus, setDossierVerifyExportStatus] = useState('')
  const [offlineCliCopyStatus, setOfflineCliCopyStatus] = useState('')
  const [snapshotPairInputA, setSnapshotPairInputA] = useState('')
  const [snapshotPairInputB, setSnapshotPairInputB] = useState('')
  const [snapshotPairDiff, setSnapshotPairDiff] = useState<SnapshotPairComparisonResult | null>(null)
  const [snapshotPairError, setSnapshotPairError] = useState<string | null>(null)
  const [consentGovernanceAudit, setConsentGovernanceAudit] = useState<ConsentGovernanceAudit>()
  const [consentGovernanceExportStatus, setConsentGovernanceExportStatus] = useState('')
  const [consentGovernanceScopeFilter, setConsentGovernanceScopeFilter] = useState<string>('todos')
  const [consentGovernanceActionFilter, setConsentGovernanceActionFilter] = useState<ConsentGovernanceActionFilter>('todos')
  const [consentGovernanceVersionFilter, setConsentGovernanceVersionFilter] = useState<string>('todas')
  const [consentGovernanceQuery, setConsentGovernanceQuery] = useState('')
  const [structuralIntegrityAudit, setStructuralIntegrityAudit] = useState<StructuralIntegrityAudit>()
  const [structuralCategoryFilter, setStructuralCategoryFilter] = useState<'todas' | StructuralIntegrityCategory>('todas')
  const [structuralStatusFilter, setStructuralStatusFilter] = useState<'todos' | StructuralIntegrityStatus>('todos')
  const [structuralQuery, setStructuralQuery] = useState('')
  const [structuralExportStatus, setStructuralExportStatus] = useState('')
  const [atlasDomainCoverage, setAtlasDomainCoverage] = useState<AtlasDomainCoverage>()
  const [atlasPerspectiveFilter, setAtlasPerspectiveFilter] = useState<string>('todas')
  const [atlasStatusFilter, setAtlasStatusFilter] = useState<'todos' | AtlasNodeCoverageStatus>('todos')
  const [atlasQuery, setAtlasQuery] = useState('')
  const [atlasExportStatus, setAtlasExportStatus] = useState('')
  const [archivalManifest, setArchivalManifest] = useState<ArchivalDossierManifest>()
  const [catalogAttachments, setCatalogAttachments] = useState<{ name: string; check: CatalogAttachmentCheck; raw: unknown }[]>([])
  const [catalogAttachmentError, setCatalogAttachmentError] = useState('')
  const [catalogAttachmentStatus, setCatalogAttachmentStatus] = useState('')
  const [hideAttachmentComparison, setHideAttachmentComparison] = useState<SnapshotAttachmentComparison | null>(null)
  const [hideSnapA, setHideSnapA] = useState<unknown>(null)
  const [hideSnapALabel, setHideSnapALabel] = useState('')
  const [hideSnapB, setHideSnapB] = useState<unknown>(null)
  const [hideSnapBLabel, setHideSnapBLabel] = useState('')
  const [hideDiffReport, setHideDiffReport] = useState<LocalSnapshotDiffReport | null>(null)
  const [hideDiffBusy, setHideDiffBusy] = useState(false)
  const [hideDiffError, setHideDiffError] = useState('')
  const [hideDiffStatus, setHideDiffStatus] = useState('')
  const hideInputARef = useRef<HTMLInputElement | null>(null)
  const hideInputBRef = useRef<HTMLInputElement | null>(null)
  const [reproBundle, setReproBundle] = useState<ReproducibilityBundle | null>(null)
  const [reproCategoryFilter, setReproCategoryFilter] = useState<'todos' | ReproducibilitySchemaCategory>('todos')
  const [reproVerifyResult, setReproVerifyResult] = useState<LocalReproducibilityBundleVerification | null>(null)
  const [reproVerifyError, setReproVerifyError] = useState('')
  const [reproVerifyBusy, setReproVerifyBusy] = useState(false)
  const [reproStatus, setReproStatus] = useState('')
  const [custodyInputs, setCustodyInputs] = useState<LocalCustodyArtifactInput[]>([])
  const [liveCustodyLedger, setLiveCustodyLedger] = useState<CustodyLedger | null>(null)
  const [liveCustodyVerifyResult, setLiveCustodyVerifyResult] = useState<CustodyLedgerVerification | null>(null)
  const [liveCustodyVerifyBusy, setLiveCustodyVerifyBusy] = useState(false)
  const [custodyAppendBaseRaw, setCustodyAppendBaseRaw] = useState<unknown | null>(null)
  const [custodyAppendBaseName, setCustodyAppendBaseName] = useState('')
  const [custodyAppendArtifacts, setCustodyAppendArtifacts] = useState<LocalCustodyArtifactInput[]>([])
  const [custodyAppendBusy, setCustodyAppendBusy] = useState(false)
  const [custodyAppendError, setCustodyAppendError] = useState<string | null>(null)
  const custodyAppendBaseInputRef = useRef<HTMLInputElement | null>(null)
  const custodyAppendArtifactsInputRef = useRef<HTMLInputElement | null>(null)
  const [custodyLedger, setCustodyLedger] = useState<CustodyLedger | null>(null)
  const [custodyBusy, setCustodyBusy] = useState(false)
  const [custodyError, setCustodyError] = useState('')
  const [custodyStatus, setCustodyStatus] = useState('')
  const [custodyVerifyResult, setCustodyVerifyResult] = useState<CustodyLedgerVerification | null>(null)
  const [custodyVerifyError, setCustodyVerifyError] = useState('')
  const [custodyVerifyBusy, setCustodyVerifyBusy] = useState(false)
  const custodyFilesInputRef = useRef<HTMLInputElement | null>(null)
  const custodyVerifyInputRef = useRef<HTMLInputElement | null>(null)
  const [custodyLoadRaw, setCustodyLoadRaw] = useState<unknown | null>(null)
  const [custodyLoadName, setCustodyLoadName] = useState('')
  const [custodyLoadBusy, setCustodyLoadBusy] = useState(false)
  const [custodyLoadError, setCustodyLoadError] = useState<string | null>(null)
  const [custodyLoadedSource, setCustodyLoadedSource] = useState<string | null>(null)
  const custodyLoadInputRef = useRef<HTMLInputElement | null>(null)
  const [custodyCompareARaw, setCustodyCompareARaw] = useState<unknown | null>(null)
  const [custodyCompareAName, setCustodyCompareAName] = useState('')
  const [custodyCompareBRaw, setCustodyCompareBRaw] = useState<unknown | null>(null)
  const [custodyCompareBName, setCustodyCompareBName] = useState('')
  const [custodyCompareUseScreenA, setCustodyCompareUseScreenA] = useState(false)
  const [custodyCompareBusy, setCustodyCompareBusy] = useState(false)
  const [custodyCompareError, setCustodyCompareError] = useState<string | null>(null)
  const [custodyCompareResult, setCustodyCompareResult] = useState<CustodyLedgerComparison | null>(null)
  const custodyCompareAInputRef = useRef<HTMLInputElement | null>(null)
  const custodyCompareBInputRef = useRef<HTMLInputElement | null>(null)
  const [complianceAttestation, setComplianceAttestation] = useState<ComplianceAttestation | null>(null)
  const [attestationVerifyResult, setAttestationVerifyResult] = useState<LocalComplianceAttestationVerification | null>(null)
  const [attestationVerifyError, setAttestationVerifyError] = useState('')
  const [attestationVerifyBusy, setAttestationVerifyBusy] = useState(false)
  const [attestationStatus, setAttestationStatus] = useState('')
  const [sectionGroupFilter, setSectionGroupFilter] = useState<'todas' | 'cobertura' | 'dominios' | 'integridade'>('todas')
  const [sectionSearch, setSectionSearch] = useState('')
  // Lote Accelerated 18: em telas estreitas (até 480 px) a lista de seções começa recolhida.
  const [sectionListOpen, setSectionListOpen] = useState(
    () => typeof window === 'undefined' || typeof window.matchMedia !== 'function' || !window.matchMedia('(max-width: 480px)').matches,
  )
  const sectionListRef = useRef<HTMLDetailsElement>(null)
  // O evento toggle de <details> é assíncrono. Se o usuário fecha a lista e filtra antes de o evento
  // atualizar sectionListOpen, a propriedade open do React continua verdadeira e não altera o DOM.
  useLayoutEffect(() => {
    if ((sectionGroupFilter !== 'todas' || sectionSearch.trim() !== '') && sectionListRef.current) {
      sectionListRef.current.open = true
    }
  }, [sectionGroupFilter, sectionSearch])
  const [custodyKindFilter, setCustodyKindFilter] = useState<'todos' | 'consolidated_dossier' | 'archival_manifest' | 'reproducibility_bundle' | 'compliance_attestation' | 'atlas_domain_coverage' | 'consent_governance_audit' | 'structural_integrity_audit' | 'ontology_integrity_audit' | 'scientific_reference_audit' | 'protocol_indicator_audit' | 'unified_matrix_summary' | 'curriculum_matrix'>('todos')
  const [reconciliationReport, setReconciliationReport] = useState<ProvenanceReconciliationReport | null>(null)
  const [catalogAuditVer, setCatalogAuditVer] = useState<LocalCatalogAuditVerification | null>(null)
  const [catalogAuditRaw, setCatalogAuditRaw] = useState<unknown | null>(null)
  const [catalogAuditFileName, setCatalogAuditFileName] = useState<string>('')
  const [catalogAuditStatus, setCatalogAuditStatus] = useState<string | null>(null)
  const [catalogAuditError, setCatalogAuditError] = useState<string | null>(null)
  const [catalogAuditBusy, setCatalogAuditBusy] = useState(false)
  const [reconciliationSourceLabel, setReconciliationSourceLabel] = useState('')
  const [reconciliationBusy, setReconciliationBusy] = useState(false)
  const [reconciliationError, setReconciliationError] = useState('')
  const [reconciliationStatus, setReconciliationStatus] = useState('')
  const reconciliationInputRef = useRef<HTMLInputElement | null>(null)
  const [custodyValidityFilter, setCustodyValidityFilter] = useState<'todos' | 'validos' | 'invalidos'>('todos')
  const [custodySearch, setCustodySearch] = useState('')
  const [attestationStatusFilter, setAttestationStatusFilter] = useState<'todos' | 'atendido' | 'pendente' | 'observacao_descritiva'>('todos')
  const [attestationRequiredOnly, setAttestationRequiredOnly] = useState(false)
  const attestationInputRef = useRef<HTMLInputElement | null>(null)
  const reproInputRef = useRef<HTMLInputElement | null>(null)
  const [hiasItems, setHiasItems] = useState<HiasSeriesItem[]>([])
  const [hiasReport, setHiasReport] = useState<SnapshotSeriesAuditReport | null>(null)
  const [hiasBusy, setHiasBusy] = useState(false)
  const [hiasError, setHiasError] = useState('')
  const [hiasStatus, setHiasStatus] = useState('')
  const hiasItemsRef = useRef<HiasSeriesItem[]>([])
  const hiasNextIdRef = useRef(1)
  const hiasInputRef = useRef<HTMLInputElement | null>(null)
  const [archivalExportStatus, setArchivalExportStatus] = useState('')
  const [consolidatedStatusFilter, setConsolidatedStatusFilter] = useState<ConsolidatedStatusFilter>('todos')
  const [consolidatedLinksFilter, setConsolidatedLinksFilter] = useState<ConsolidatedLinksFilter>('todos')
  const [consolidatedDossierQuery, setConsolidatedDossierQuery] = useState('')
  const [personalEntryAlignmentFilter, setPersonalEntryAlignmentFilter] = useState<PersonalEntryAlignmentFilter>('todos')
  const [personalEntryActivityFilter, setPersonalEntryActivityFilter] = useState<string>('todos')
  const [personalEntryDateFrom, setPersonalEntryDateFrom] = useState<string>('')
  const [personalEntryDateTo, setPersonalEntryDateTo] = useState<string>('')
  const [personalEntryVersionFilter, setPersonalEntryVersionFilter] = useState<string>('todos')
  const [personalEntryContextFilter, setPersonalEntryContextFilter] = useState<string>('todos')
  const [personalEntriesQuery, setPersonalEntriesQuery] = useState<string>('')
  const [personalEntriesExportStatus, setPersonalEntriesExportStatus] = useState('')
  const [operationalGapCategoryFilter, setOperationalGapCategoryFilter] = useState<OperationalGapCategoryFilter>('todas')
  const [operationalMacroFilter, setOperationalMacroFilter] = useState<string>('todos')
  const [operationalClassFilter, setOperationalClassFilter] = useState<string>('todas')
  const [operationalGapQuery, setOperationalGapQuery] = useState<string>('')
  const [operationalGapVisibleCount, setOperationalGapVisibleCount] = useState<number>(50)
  const [hashCopyStatus, setHashCopyStatus] = useState('')
  const [revisionStatusFilter, setRevisionStatusFilter] = useState<RevisionStatusFilter>('todas')
  const [onlySharedSourceElements, setOnlySharedSourceElements] = useState(false)
  const [verifierInput, setVerifierInput] = useState('')
  const [verifierFileName, setVerifierFileName] = useState('')
  const [verifierResult, setVerifierResult] = useState<ProvenanceVerificationResult | null>(null)
  const [verifierBusy, setVerifierBusy] = useState(false)
  const [error, setError] = useState('')
  const [methodFilter, setMethodFilter] = useState(initialFilters.methodFilter)
  const [macroFilter, setMacroFilter] = useState(initialFilters.macroFilter)
  const [contextFilter, setContextFilter] = useState(initialFilters.contextFilter)
  const [dateOriginFilter, setDateOriginFilter] = useState(initialFilters.dateOriginFilter)
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>(initialFilters.directionFilter)
  const [resultKindFilter, setResultKindFilter] = useState(initialFilters.resultKindFilter)
  const [dateFrom, setDateFrom] = useState(initialFilters.dateFrom)
  const [dateTo, setDateTo] = useState(initialFilters.dateTo)
  const [elementQuery, setElementQuery] = useState(initialFilters.elementQuery)
  const [targetSection, setTargetSection] = useState(initialFilters.targetSection)
  const [exportStatus, setExportStatus] = useState('')
  const [timelineExportStatus, setTimelineExportStatus] = useState('')
  const [showAllTimeline, setShowAllTimeline] = useState(false)

  useEffect(() => {
    if (!route || !route.startsWith('#analise')) return
    const parsed = parseAnalysisHash(route)
    setMethodFilter(parsed.methodFilter)
    setMacroFilter(parsed.macroFilter)
    setContextFilter(parsed.contextFilter)
    setDateOriginFilter(parsed.dateOriginFilter)
    setDirectionFilter(parsed.directionFilter)
    setResultKindFilter(parsed.resultKindFilter)
    setDateFrom(parsed.dateFrom)
    setDateTo(parsed.dateTo)
    setElementQuery(parsed.elementQuery)
    setTargetSection(parsed.targetSection)
    // Lote Accelerated 21: o endereço antigo 'secao=governanca-catalogos' é levado ao canônico aqui, onde o
    // endereço recebido é lido. A sincronização abaixo só roda quando algum filtro muda; se a Análise já está
    // aberta em 'auditoria-catalogos' e o endereço passa a ser o antigo, nenhum filtro muda e ela não rodaria.
    const queryIndex = route.indexOf('?')
    if (queryIndex >= 0 && new URLSearchParams(route.slice(queryIndex + 1)).get('secao') === 'governanca-catalogos') {
      const canonical = analysisHref({
        metodo: parsed.methodFilter,
        macro: parsed.macroFilter,
        contexto: parsed.contextFilter,
        direcao: parsed.directionFilter,
        origem: parsed.dateOriginFilter,
        tipo: parsed.resultKindFilter,
        de: parsed.dateFrom,
        ate: parsed.dateTo,
        busca: parsed.elementQuery,
        secao: parsed.targetSection,
      })
      if (window.location.hash !== canonical) window.history.replaceState(null, '', canonical)
    }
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
      tipo: resultKindFilter,
      de: dateFrom,
      ate: dateTo,
      busca: elementQuery,
      secao: targetSection,
    })
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash)
    }
  }, [methodFilter, macroFilter, contextFilter, dateOriginFilter, directionFilter, resultKindFilter, dateFrom, dateTo, elementQuery, targetSection])

  useEffect(() => {
    if (targetSection === 'auditoria-longitudinal' && timeline) {
      const section = document.getElementById('auditoria-longitudinal')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
      }
    } else if (targetSection === 'auditoria-proveniencia' && provenanceAudit) {
      const section = document.getElementById('auditoria-proveniencia')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
      }
    } else if (targetSection === 'prontidao-multimetodo' && readinessAudit) {
      const section = document.getElementById('prontidao-multimetodo')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
      }
    } else if (targetSection === 'cobertura-operacional' && operationalCoverage) {
      const section = document.getElementById('cobertura-operacional')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'calibracao-multimetodo' && multimethodCalibration) {
      const section = document.getElementById('calibracao-multimetodo')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'avaliacoes-externas' && externalAssessmentsAudit) {
      const section = document.getElementById('avaliacoes-externas')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'planos-investigacao' && investigationPlansAudit) {
      const section = document.getElementById('planos-investigacao')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'fontes-digitais' && digitalSourcesAudit) {
      const section = document.getElementById('fontes-digitais')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'registros-pessoais' && personalEntriesAudit) {
      const section = document.getElementById('registros-pessoais')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'dossie-consolidado' && consolidatedDossier) {
      const section = document.getElementById('dossie-consolidado')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'governanca-consentimento' && consentGovernanceAudit) {
      const section = document.getElementById('governanca-consentimento')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'integridade-estrutural' && structuralIntegrityAudit) {
      const section = document.getElementById('integridade-estrutural')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'cobertura-atlas-dominios' && atlasDomainCoverage) {
      const section = document.getElementById('cobertura-atlas-dominios')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'pacote-arquivavel' && archivalManifest) {
      const section = document.getElementById('pacote-arquivavel')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'cadeia-custodia' && (reproBundle || archivalManifest || consolidatedDossier)) {
      const section = document.getElementById('cadeia-custodia')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'conformidade-cientifica' && complianceAttestation) {
      const section = document.getElementById('conformidade-cientifica')
      section?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      section?.focus()
    } else if (targetSection === 'auditoria-catalogos') {
      const section = document.getElementById('auditoria-catalogos')
      section?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      section?.focus()
    } else if (targetSection === 'reconciliacao-proveniencia' && (reproBundle || archivalManifest || consolidatedDossier || complianceAttestation || atlasDomainCoverage)) {
      const section = document.getElementById('reconciliacao-proveniencia')
      section?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      section?.focus()
    } else if (targetSection === 'pacote-reprodutibilidade' && reproBundle) {
      const section = document.getElementById('pacote-reprodutibilidade')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'serie-snapshots' && (archivalManifest || consolidatedDossier)) {
      const section = document.getElementById('serie-snapshots')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'comparador-snapshots' && (archivalManifest || consolidatedDossier)) {
      const section = document.getElementById('comparador-snapshots')
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
        section.focus()
        window.requestAnimationFrame(() => section.focus())
      }
    } else if (targetSection === 'cobertura') {
      const heading = document.getElementById('analysis-page-title')
      heading?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [targetSection, timeline, provenanceAudit, readinessAudit, operationalCoverage, multimethodCalibration, externalAssessmentsAudit, investigationPlansAudit, digitalSourcesAudit, personalEntriesAudit, consolidatedDossier, consentGovernanceAudit, structuralIntegrityAudit, atlasDomainCoverage, archivalManifest])

  useEffect(() => {
    const controller = new AbortController()
    const abort = () => controller.abort()
    window.addEventListener('pagehide', abort)
    window.addEventListener('beforeunload', abort)
    void Promise.all([
      api<Coverage[]>('/personal/evidence/coverage', { signal: controller.signal }),
      api<EvidenceTimeline>('/personal/evidence/timeline', { signal: controller.signal }),
      api<ProvenanceAudit>('/personal/evidence/provenance-audit', { signal: controller.signal }),
      api<ReadinessAudit>('/personal/evidence/readiness-audit', { signal: controller.signal }),
      api<OperationalCoverageAudit>('/personal/evidence/operational-coverage', { signal: controller.signal }),
      api<MultimethodCalibrationAudit>('/personal/evidence/multimethod-calibration', { signal: controller.signal }),
      api<ExternalAssessmentsAudit>('/personal/evidence/external-assessments-audit', { signal: controller.signal }),
      fetchInvestigationPlansAudit(controller.signal),
      fetchDigitalSourcesAudit(controller.signal),
      fetchPersonalEntriesAudit(controller.signal),
      fetchConsolidatedDossier(controller.signal),
      fetchConsentGovernanceAudit(controller.signal),
      fetchStructuralIntegrityAudit(controller.signal),
      fetchAtlasDomainCoverage(controller.signal),
      fetchArchivalDossierManifest(controller.signal),
      fetchReproducibilityBundle(controller.signal),
      fetchComplianceAttestation(controller.signal),
      fetchCustodyLedger(controller.signal),
    ])
      .then(([cov, tl, audit, readiness, operational, calibration, externalAudit, plansAudit, sourcesAudit, entriesAudit, dossier, governanceAudit, structuralAudit, atlasCoverage, archival, bundle, attestation, liveLedger]) => {
        setCoverage(cov)
        setTimeline(tl)
        setProvenanceAudit(audit)
        setReadinessAudit(readiness)
        setOperationalCoverage(operational)
        setMultimethodCalibration(calibration)
        setExternalAssessmentsAudit(externalAudit)
        setInvestigationPlansAudit(plansAudit)
        setDigitalSourcesAudit(sourcesAudit)
        setPersonalEntriesAudit(entriesAudit)
        setConsolidatedDossier(dossier)
        setConsentGovernanceAudit(governanceAudit)
        setStructuralIntegrityAudit(structuralAudit)
        setAtlasDomainCoverage(atlasCoverage)
        setArchivalManifest(archival)
        setReproBundle(bundle)
        setComplianceAttestation(attestation)
        setLiveCustodyLedger(liveLedger)
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Falha ao carregar a cobertura.')
      })
    return () => {
      window.removeEventListener('pagehide', abort)
      window.removeEventListener('beforeunload', abort)
      controller.abort()
    }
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
    if (resultKindFilter !== 'todos' && timeline) {
      const hasMatchingKind = timeline.entries.some(
        (entry) => entry.node_id === row.node_id
          && entry.node_revision === row.revision
          && entry.result_kind === resultKindFilter,
      )
      if (!hasMatchingKind) return false
    }
    return true
  }), [active, methodFilter, macroFilter, contextFilter, dateOriginFilter, directionFilter, resultKindFilter, timeline, macrosByNode])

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

  const invalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo)

  const hasActiveFilters =
    methodFilter !== 'todos'
    || macroFilter !== 'todos'
    || contextFilter !== 'todos'
    || dateOriginFilter !== 'todos'
    || directionFilter !== 'todos'
    || resultKindFilter !== 'todos'
    || dateFrom !== ''
    || dateTo !== ''
    || elementQuery.trim() !== ''

  const clearFilters = () => {
    setMethodFilter('todos')
    setMacroFilter('todos')
    setContextFilter('todos')
    setDateOriginFilter('todos')
    setDirectionFilter('todos')
    setResultKindFilter('todos')
    setDateFrom('')
    setDateTo('')
    setElementQuery('')
  }

  const toggleResultKind = (kind: string) =>
    setResultKindFilter((current) => (current === kind ? 'todos' : kind))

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
    if (resultKindFilter !== 'todos') {
      chips.push({ key: 'resultKind', text: `Tipo de registro: ${resultKindLabel(resultKindFilter)}`, clear: () => setResultKindFilter('todos') })
    }
    if (dateFrom) {
      chips.push({ key: 'dateFrom', text: `De: ${shortDate(dateFrom)}`, clear: () => setDateFrom('') })
    }
    if (dateTo) {
      chips.push({ key: 'dateTo', text: `Até: ${shortDate(dateTo)}`, clear: () => setDateTo('') })
    }
    if (elementQuery.trim() !== '') {
      chips.push({ key: 'query', text: `Busca: "${elementQuery.trim()}"`, clear: () => setElementQuery('') })
    }
    return chips
  }, [methodFilter, macroFilter, contextFilter, dateOriginFilter, directionFilter, resultKindFilter, dateFrom, dateTo, elementQuery, macroOptions, contextOptions])

  const filteredTimelineEntries = useMemo<TimelineEntry[]>(() => {
    if (!timeline || invalidDateRange) return []
    const needle = elementQuery.trim().toLowerCase()
    return timeline.entries.filter((entry) => {
      const observedDay = entry.observed_at.slice(0, 10)
      if (dateFrom && observedDay < dateFrom) return false
      if (dateTo && observedDay > dateTo) return false
      if (methodFilter !== 'todos' && entry.method !== methodFilter) return false
      if (macroFilter !== 'todos') {
        const macros = macrosByNode.get(`${entry.node_id}:${entry.node_revision}`) ?? []
        if (macroFilter === NO_MACRO_ID) {
          if (macros.length > 0) return false
        } else if (!macros.some((m) => m.id === macroFilter)) {
          return false
        }
      }
      if (contextFilter !== 'todos') {
        if (contextFilter === NO_CONTEXT_ID) {
          if (entry.context !== null) return false
        } else if (entry.context !== contextFilter) {
          return false
        }
      }
      if (dateOriginFilter !== 'todos') {
        const origin = observationDateOrigin(entry.observed_at) || NO_DATE_ORIGIN
        if (origin !== dateOriginFilter) return false
      }
      if (directionFilter !== 'todos' && entry.direction !== directionFilter) return false
      if (resultKindFilter !== 'todos' && entry.result_kind !== resultKindFilter) return false
      if (needle) {
        const nodeLabel = (nodeLabels.get(`${entry.node_id}:${entry.node_revision}`) ?? entry.node_id).toLowerCase()
        if (
          !nodeLabel.includes(needle)
          && !entry.node_id.toLowerCase().includes(needle)
          && !entry.evidence.toLowerCase().includes(needle)
        ) {
          return false
        }
      }
      return true
    })
  }, [timeline, invalidDateRange, dateFrom, dateTo, methodFilter, macroFilter, contextFilter, dateOriginFilter, directionFilter, resultKindFilter, elementQuery, macrosByNode, nodeLabels])

  const byResultKind = useMemo<ResultKindCount[]>(() => {
    const map = new Map<string, number>()
    filteredTimelineEntries.forEach((entry) => {
      map.set(entry.result_kind, (map.get(entry.result_kind) ?? 0) + 1)
    })
    return Array.from(map.entries())
      .map(([kind, observations]) => ({ kind, label: resultKindLabel(kind), observations }))
      .sort((a, b) => b.observations - a.observations || a.label.localeCompare(b.label, 'pt-BR'))
  }, [filteredTimelineEntries])

  const longitudinalSummary = useMemo(() => {
    const sources = new Set<string>()
    const dates = new Set<string>()
    let missingContext = 0
    for (const entry of filteredTimelineEntries) {
      sources.add(`${entry.method}:${entry.source_id}`)
      if (entry.observed_at.length >= 10) dates.add(entry.observed_at.slice(0, 10))
      if (!entry.context) missingContext += 1
    }
    return {
      observations: filteredTimelineEntries.length,
      distinctSources: sources.size,
      distinctDates: dates.size,
      missingContext,
    }
  }, [filteredTimelineEntries])

  const repetitionAudit = useMemo<RepetitionAuditRow[]>(() => {
    const grouped = new Map<string, TimelineEntry[]>()
    for (const entry of filteredTimelineEntries) {
      const list = grouped.get(entry.node_id) ?? []
      list.push(entry)
      grouped.set(entry.node_id, list)
    }
    const rows: RepetitionAuditRow[] = []
    for (const [nodeId, entries] of grouped) {
      const revision = entries[0].node_revision
      const nodeLabel = nodeLabels.get(`${nodeId}:${revision}`) ?? nodeId
      const dates = new Set<string>()
      const sources = new Set<string>()
      const methods = new Set<string>()
      let missingContext = 0
      let earliest = entries[0].observed_at
      let latest = entries[0].observed_at
      let minMs = parseDayMs(earliest)
      let maxMs = parseDayMs(latest)
      for (const entry of entries) {
        if (entry.observed_at.length >= 10) dates.add(entry.observed_at.slice(0, 10))
        sources.add(`${entry.method}:${entry.source_id}`)
        methods.add(entry.method)
        if (!entry.context) missingContext += 1
        const ms = parseDayMs(entry.observed_at)
        if (ms < minMs) { minMs = ms; earliest = entry.observed_at }
        if (ms > maxMs) { maxMs = ms; latest = entry.observed_at }
      }
      const distinctDates = dates.size
      const spanDays = Number.isFinite(minMs) && Number.isFinite(maxMs) && maxMs >= minMs
        ? Math.round((maxMs - minMs) / 86_400_000)
        : 0
      const occasionBand: RepetitionAuditRow['occasionBand'] =
        distinctDates >= 3 ? '3+ ocasiões distintas' : distinctDates === 2 ? '2 ocasiões' : '1 ocasião'
      rows.push({
        nodeId,
        label: nodeLabel,
        revision,
        observations: entries.length,
        distinctDates,
        distinctSources: sources.size,
        methods: Array.from(methods).sort(),
        missingContext,
        firstObserved: earliest,
        lastObserved: latest,
        spanDays,
        occasionBand,
      })
    }
    return rows.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR') || a.nodeId.localeCompare(b.nodeId))
  }, [filteredTimelineEntries, nodeLabels])

  const declaredContextEpisodes = useMemo<DeclaredContextEpisode[]>(() => {
    const grouped = new Map<string, TimelineEntry[]>()
    for (const entry of filteredTimelineEntries) {
      const key = `${entry.node_id}:${entry.node_revision}::${entry.context ?? NO_CONTEXT_ID}`
      const list = grouped.get(key) ?? []
      list.push(entry)
      grouped.set(key, list)
    }
    const rows: DeclaredContextEpisode[] = []
    for (const [key, entries] of grouped) {
      const first = entries[0]
      const nodeLabel = nodeLabels.get(`${first.node_id}:${first.node_revision}`) ?? first.node_id
      const contextLabel = first.context ?? 'Sem contexto declarado'
      let related = 0
      let contrary = 0
      let inconclusive = 0
      const methods = new Set<string>()
      const dates = new Set<string>()
      let earliest = first.observed_at
      let latest = first.observed_at
      let minMs = parseDayMs(earliest)
      let maxMs = parseDayMs(latest)
      for (const entry of entries) {
        if (entry.direction === 'relacionada') related += 1
        else if (entry.direction === 'contraria') contrary += 1
        else inconclusive += 1
        methods.add(entry.method)
        if (entry.observed_at.length >= 10) dates.add(entry.observed_at.slice(0, 10))
        const ms = parseDayMs(entry.observed_at)
        if (ms < minMs) { minMs = ms; earliest = entry.observed_at }
        if (ms > maxMs) { maxMs = ms; latest = entry.observed_at }
      }
      rows.push({
        key,
        nodeId: first.node_id,
        label: nodeLabel,
        revision: first.node_revision,
        context: first.context,
        contextLabel,
        related,
        contrary,
        inconclusive,
        observations: entries.length,
        distinctMethods: methods.size,
        methods: Array.from(methods).sort(),
        distinctDates: dates.size,
        hasDeclaredCoexistence: related > 0 && contrary > 0,
        firstObserved: earliest,
        lastObserved: latest,
      })
    }
    return rows.sort((a, b) =>
      a.label.localeCompare(b.label, 'pt-BR')
      || a.contextLabel.localeCompare(b.contextLabel, 'pt-BR')
      || a.nodeId.localeCompare(b.nodeId),
    )
  }, [filteredTimelineEntries, nodeLabels])

  const exportTimelineJson = () => {
    if (!timeline) return
    const exportedAt = new Date().toISOString()
    const payload = {
      schema: 'hirs-ultra.analysis.longitudinal-timeline/v1',
      exported_at: exportedAt,
      provenance: {
        endpoint: '/api/personal/evidence/timeline',
        timeline_version: timeline.version,
        ontology_release: timeline.ontology_release,
        inference: timeline.inference,
        independence: timeline.independence,
        total_active_links: timeline.active_revision_links,
        omitted_previous_revisions: timeline.omitted_previous_revisions,
      },
      scientific_abstention: LONGITUDINAL_ABSTENTION_NOTE,
      active_filters: {
        method: methodFilter,
        macrodomain: macroFilter,
        context: contextFilter,
        date_origin: dateOriginFilter,
        direction: directionFilter,
        result_kind: resultKindFilter,
        date_from: dateFrom || null,
        date_to: dateTo || null,
        element_query: elementQuery.trim() || null,
      },
      descriptive_summary: {
        exported_observations: longitudinalSummary.observations,
        distinct_sources: longitudinalSummary.distinctSources,
        distinct_observation_dates: longitudinalSummary.distinctDates,
        missing_context_observations: longitudinalSummary.missingContext,
        result_kinds: Object.fromEntries(byResultKind.map((r) => [r.kind, r.observations])),
      },
      repetition_audit: repetitionAudit.map((row) => ({
        node_id: row.nodeId,
        label: row.label,
        revision: row.revision,
        observations: row.observations,
        distinct_observation_dates: row.distinctDates,
        occasion_band: row.occasionBand,
        distinct_sources: row.distinctSources,
        methods: row.methods,
        missing_context_observations: row.missingContext,
        first_observed: row.firstObserved,
        last_observed: row.lastObserved,
        observed_span_days: row.spanDays,
      })),
      declared_context_episodes: declaredContextEpisodes.map((ep) => ({
        node_id: ep.nodeId,
        label: ep.label,
        revision: ep.revision,
        context: ep.context,
        context_label: ep.contextLabel,
        observations: ep.observations,
        related_links: ep.related,
        contrary_links: ep.contrary,
        inconclusive_links: ep.inconclusive,
        distinct_methods: ep.distinctMethods,
        methods: ep.methods,
        distinct_observation_dates: ep.distinctDates,
        declared_coexistence_related_and_contrary: ep.hasDeclaredCoexistence,
        first_observed: ep.firstObserved,
        last_observed: ep.lastObserved,
      })),
      entries: filteredTimelineEntries.map((entry) => ({
        link_id: entry.link_id,
        node_id: entry.node_id,
        label: nodeLabels.get(`${entry.node_id}:${entry.node_revision}`) ?? entry.node_id,
        node_revision: entry.node_revision,
        observed_at: entry.observed_at,
        date_origin: observationDateOrigin(entry.observed_at) || NO_DATE_ORIGIN,
        linked_at: entry.linked_at,
        method: entry.method,
        result_kind: entry.result_kind,
        direction: entry.direction,
        context: entry.context,
        source_id: entry.source_id,
        evidence: entry.evidence,
      })),
    }
    const stamp = exportedAt.slice(0, 10)
    triggerDownload(
      `hirs-linha-do-tempo-descritiva-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    setTimelineExportStatus(`Linha do tempo JSON exportada (${filteredTimelineEntries.length} ${filteredTimelineEntries.length === 1 ? 'observação' : 'observações'}).`)
  }

  const exportTimelineCsv = () => {
    if (!timeline) return
    const exportedAt = new Date().toISOString()
    const header = [
      'link_id', 'node_id', 'label', 'node_revision', 'observed_at', 'date_origin',
      'linked_at', 'method', 'result_kind', 'direction', 'context', 'source_id', 'evidence',
    ]
    const lines = [
      `# schema=hirs-ultra.analysis.longitudinal-timeline/v1; exported_at=${exportedAt}; endpoint=/api/personal/evidence/timeline; ontology_release=${timeline.ontology_release}; inference=${timeline.inference}; independence=${timeline.independence}; omitted_previous_revisions=${timeline.omitted_previous_revisions}; date_from=${dateFrom || 'none'}; date_to=${dateTo || 'none'}`,
      `# abstention=${LONGITUDINAL_ABSTENTION_NOTE}`,
      header.join(','),
      ...filteredTimelineEntries.map((entry) => [
        entry.link_id,
        entry.node_id,
        nodeLabels.get(`${entry.node_id}:${entry.node_revision}`) ?? entry.node_id,
        entry.node_revision,
        entry.observed_at,
        observationDateOrigin(entry.observed_at) || NO_DATE_ORIGIN,
        entry.linked_at,
        entry.method,
        entry.result_kind,
        entry.direction,
        entry.context ?? '',
        entry.source_id,
        entry.evidence,
      ].map(escapeCsvCell).join(',')),
    ]
    const stamp = exportedAt.slice(0, 10)
    triggerDownload(
      `hirs-linha-do-tempo-descritiva-${stamp}.csv`,
      lines.join('\r\n') + '\r\n',
      'text/csv;charset=utf-8',
    )
    setTimelineExportStatus(`Linha do tempo CSV exportada (${filteredTimelineEntries.length} ${filteredTimelineEntries.length === 1 ? 'observação' : 'observações'}).`)
  }

  const copyCanonicalHash = async () => {
    if (!provenanceAudit) return
    try {
      await navigator.clipboard.writeText(provenanceAudit.canonical_sha256)
      setHashCopyStatus('SHA-256 canônico copiado para a área de transferência.')
    } catch {
      setHashCopyStatus('Não foi possível copiar automaticamente; selecione o SHA-256 exibido.')
    }
  }

  const runLocalIntegrityCheck = async (rawJson: string) => {
    setVerifierBusy(true)
    try {
      const result = await verifyProvenanceBundleJson(rawJson)
      setVerifierResult(result)
    } finally {
      setVerifierBusy(false)
    }
  }

  const handleVerifierFileChange = async (file: File | null) => {
    if (!file) return
    setVerifierFileName(file.name)
    try {
      const text = await file.text()
      setVerifierInput(text)
      await runLocalIntegrityCheck(text)
    } catch {
      setVerifierResult({ status: 'invalid', message: 'Não foi possível ler o arquivo JSON selecionado.' })
    }
  }

  const exportProvenanceJson = () => {
    if (!provenanceAudit) return
    const exportedAt = new Date().toISOString()
    const payload = {
      schema: 'hirs-ultra.analysis.provenance-audit/v1',
      exported_at: exportedAt,
      provenance: {
        endpoint: '/api/personal/evidence/provenance-audit',
        audit_version: provenanceAudit.version,
        audit_schema: provenanceAudit.schema,
        ontology_release: provenanceAudit.ontology_release,
        consent_version: provenanceAudit.consent_version,
        consent_accepted_at: provenanceAudit.consent_accepted_at,
        canonical_sha256: provenanceAudit.canonical_sha256,
        inference: provenanceAudit.inference,
        independence: provenanceAudit.independence,
      },
      scientific_abstention: PROVENANCE_ABSTENTION_NOTE,
      summary: provenanceAudit.summary,
      revision_audit: provenanceAudit.revision_audit.map((entry) => ({
        ...entry,
        label: nodeLabels.get(`${entry.node_id}:${entry.linked_revision}`) ?? entry.node_id,
      })),
      shared_sources: provenanceAudit.shared_sources.map((entry) => ({
        ...entry,
        node_labels: entry.node_ids.map((id) => {
          const rev = provenanceAudit.revision_audit.find((r) => r.node_id === id)?.linked_revision
          return (rev !== undefined ? nodeLabels.get(`${id}:${rev}`) : undefined) ?? id
        }),
      })),
      protocol_provenance: provenanceAudit.protocol_provenance,
    }
    const stamp = exportedAt.slice(0, 10)
    triggerDownload(
      `hirs-auditoria-proveniencia-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    setProvenanceExportStatus(`Pacote de auditoria de proveniência JSON exportado (SHA-256 ${provenanceAudit.canonical_sha256.slice(0, 12)}…).`)
  }

  const exportProvenanceCsv = () => {
    if (!provenanceAudit) return
    const exportedAt = new Date().toISOString()
    const header = [
      'section', 'item_id', 'label_or_method', 'recorded_version', 'current_version',
      'status_or_note', 'link_count', 'related_nodes', 'context_or_methods', 'observed_range',
    ]
    const revisionRows = provenanceAudit.revision_audit.map((entry) => [
      'revision_audit',
      entry.node_id,
      nodeLabels.get(`${entry.node_id}:${entry.linked_revision}`) ?? entry.node_id,
      String(entry.linked_revision),
      entry.current_revision !== null ? String(entry.current_revision) : '',
      entry.status,
      String(entry.link_count),
      entry.node_id,
      entry.methods.join(' | '),
      `${entry.first_observed} .. ${entry.last_observed}`,
    ])
    const sharedRows = provenanceAudit.shared_sources.map((entry) => [
      'shared_source',
      entry.source_id,
      entry.method,
      entry.result_kind,
      '',
      entry.note,
      String(entry.link_count),
      entry.node_ids.join(' | '),
      entry.context ?? 'Sem contexto declarado',
      entry.observed_at,
    ])
    const protocolRows = provenanceAudit.protocol_provenance.map((entry) => [
      'protocol_provenance',
      entry.activity_id,
      'caderno',
      `${entry.recorded_activity_version ?? ''}/${entry.recorded_guide_version ?? ''}`,
      `${entry.current_activity_version ?? ''}/${entry.current_guide_version ?? ''}`,
      entry.status,
      String(entry.link_count),
      entry.node_ids.join(' | '),
      '',
      '',
    ])
    const lines = [
      `# schema=hirs-ultra.analysis.provenance-audit/v1; exported_at=${exportedAt}; endpoint=/api/personal/evidence/provenance-audit; ontology_release=${provenanceAudit.ontology_release}; consent_version=${provenanceAudit.consent_version}; canonical_sha256=${provenanceAudit.canonical_sha256}; inference=${provenanceAudit.inference}; independence=${provenanceAudit.independence}`,
      `# abstention=${PROVENANCE_ABSTENTION_NOTE}`,
      header.join(','),
      ...[...revisionRows, ...sharedRows, ...protocolRows].map((row) => row.map(escapeCsvCell).join(',')),
    ]
    const stamp = exportedAt.slice(0, 10)
    triggerDownload(
      `hirs-auditoria-proveniencia-${stamp}.csv`,
      lines.join('\r\n') + '\r\n',
      'text/csv;charset=utf-8',
    )
    setProvenanceExportStatus(`Pacote de auditoria de proveniência CSV exportado (SHA-256 ${provenanceAudit.canonical_sha256.slice(0, 12)}…).`)
  }

  const READINESS_ABSTENTION_NOTE =
    'Abstenção científica explícita: contagens de cobertura multimétodo, coocorrência de métodos e bloqueios estruturais são exclusivamente descritivas. Não constituem índice de prontidão, escore combinado, estimativa de precisão ou confiabilidade psicométrica, calibração nem autorização inferencial.'

  const readinessBlockerLabels: Record<string, string> = {
    metodo_unico_observado: 'Método único observado',
    origem_comum_nao_independente: 'Origem comum não independente',
    sem_protocolo_calibrado_autorizado: 'Sem protocolo calibrado autorizado',
    sem_protocolo_catalogado_hmaa: 'Sem protocolo HMAA catalogado',
    sem_contexto_declarado: 'Sem contexto declarado em ao menos um vínculo',
    revisao_anterior_presente: 'Revisão anterior presente nos vínculos',
  }

  const hmaaMethodLabels: Record<string, string> = {
    reflexao: 'Reflexão',
    observacao: 'Observação',
    estudo: 'Estudo',
  }

  const exportReadinessJson = () => {
    if (!readinessAudit) return
    const exportedAt = new Date().toISOString()
    const payload = {
      schema: 'hirs-ultra.analysis.readiness-audit/v1',
      exported_at: exportedAt,
      provenance: {
        endpoint: '/api/personal/evidence/readiness-audit',
        ontology_release: readinessAudit.ontology_release,
        consent_version: readinessAudit.consent_version,
        consent_accepted_at: readinessAudit.consent_accepted_at,
      },
      scientific_abstention: READINESS_ABSTENTION_NOTE,
      inference: readinessAudit.inference,
      independence: readinessAudit.independence,
      readiness_policy: readinessAudit.readiness_policy,
      summary: readinessAudit.summary,
      elements: readinessAudit.elements,
      method_pairs: readinessAudit.method_pairs,
    }
    const stamp = exportedAt.slice(0, 10)
    triggerDownload(
      `hirs-auditoria-prontidao-multimetodo-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    setReadinessExportStatus(`Pacote de prontidão multimétodo JSON exportado (${readinessAudit.summary.observed_elements} elementos observados).`)
  }

  const exportReadinessCsv = () => {
    if (!readinessAudit) return
    const exportedAt = new Date().toISOString()
    const header = [
      'secao',
      'elemento_ou_par',
      'revisao',
      'metodos_observados',
      'contagem_metodos_ou_elementos',
      'fontes_distintas',
      'vinculos_origem_comum',
      'protocolos_hmaa',
      'bloqueios_estruturais_ou_nota',
    ]
    const elementRows = readinessAudit.elements.map((entry) => [
      'elemento',
      entry.node_id,
      String(entry.revision),
      entry.observed_methods.join('; '),
      String(entry.distinct_observed_methods),
      String(entry.distinct_sources),
      String(entry.shared_source_links),
      entry.catalog_protocols.map((p) => `${p.activity_id} (${p.eligibility} v${p.edition})`).join('; ') || 'sem_protocolo_catalogado',
      entry.documented_blockers.join('; ') || 'nenhum',
    ])
    const pairRows = readinessAudit.method_pairs.map((pair) => [
      'coocorrencia_metodos',
      `${pair.method_a} + ${pair.method_b}`,
      '',
      `${pair.method_a}; ${pair.method_b}`,
      String(pair.element_count),
      '',
      '',
      '',
      pair.note,
    ])
    const lines = [
      `# schema: hirs-ultra.analysis.readiness-audit/v1`,
      `# exported_at: ${exportedAt}`,
      `# ontology_release: ${readinessAudit.ontology_release}`,
      `# inference: ${readinessAudit.inference}`,
      `# independence: ${readinessAudit.independence}`,
      `# readiness_policy: ${readinessAudit.readiness_policy}`,
      `# scientific_abstention: ${READINESS_ABSTENTION_NOTE}`,
      header.join(','),
      ...[...elementRows, ...pairRows].map((row) => row.map(escapeCsvCell).join(',')),
    ]
    const stamp = exportedAt.slice(0, 10)
    triggerDownload(
      `hirs-auditoria-prontidao-multimetodo-${stamp}.csv`,
      lines.join('\r\n') + '\r\n',
      'text/csv;charset=utf-8',
    )
    setReadinessExportStatus(`Pacote de prontidão multimétodo CSV exportado (${readinessAudit.summary.observed_elements} elementos observados).`)
  }

  const exportOperationalCoverageJson = () => {
    if (!operationalCoverage) return
    const stamp = new Date().toISOString().slice(0, 10)
    const payload = {
      schema: 'hirs-ultra.analysis.operational-coverage/v1',
      exported_at: new Date().toISOString(),
      source_endpoint: '/api/personal/evidence/operational-coverage',
      provenance: {
        ontology_release: operationalCoverage.ontology_release,
        consent_version: operationalCoverage.consent_version,
        consent_accepted_at: operationalCoverage.consent_accepted_at,
      },
      inference: operationalCoverage.inference,
      independence: operationalCoverage.independence,
      gap_policy: operationalCoverage.gap_policy,
      summary: operationalCoverage.summary,
      by_macrodomain: operationalCoverage.by_macrodomain,
      by_scientific_class: operationalCoverage.by_scientific_class,
      investigable_gaps: operationalCoverage.investigable_gaps,
    }
    triggerDownload(
      `hirs-auditoria-cobertura-operacional-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    setOperationalExportStatus(
      `Pacote de cobertura operacional JSON exportado (${operationalCoverage.summary.active_atlas_elements} elementos ativos, ${operationalCoverage.investigable_gaps.length} lacunas factuais).`,
    )
  }

  const exportOperationalCoverageCsv = () => {
    if (!operationalCoverage) return
    const stamp = new Date().toISOString().slice(0, 10)
    const header = [
      'tipo_registro',
      'identificador',
      'rotulo',
      'revisao',
      'macrodominios',
      'classe_cientifica',
      'categoria_lacuna',
      'metodos_observados',
      'protocolos_hmaa',
      'total_elementos',
      'investigaveis',
      'observados',
      'multimetodo',
      'lacunas_investigaveis',
      'sem_protocolo_hmaa',
    ]
    const macroRows = operationalCoverage.by_macrodomain.map((entry) => [
      'macrodominio',
      entry.macrodomain_id,
      entry.label,
      '',
      entry.macrodomain_id,
      '',
      '',
      '',
      '',
      entry.total_elements,
      entry.investigable_elements,
      entry.observed_elements,
      entry.multimethod_elements,
      entry.unobserved_investigable_elements,
      entry.unmapped_elements,
    ])
    const classRows = operationalCoverage.by_scientific_class.map((entry) => [
      'classe_cientifica',
      entry.scientific_class,
      entry.label,
      '',
      '',
      entry.scientific_class,
      '',
      '',
      '',
      entry.total_elements,
      entry.investigable_elements,
      entry.observed_elements,
      entry.multimethod_elements,
      entry.unobserved_investigable_elements,
      entry.unmapped_elements,
    ])
    const gapRows = operationalCoverage.investigable_gaps.map((entry) => [
      'lacuna_factual',
      entry.node_id,
      entry.label,
      entry.revision,
      entry.macrodomains.join(';'),
      entry.scientific_class,
      entry.gap_category,
      entry.observed_methods.join(';'),
      entry.catalog_protocol_count,
      '',
      '',
      '',
      '',
      '',
      '',
    ])
    const lines = [
      '# schema: hirs-ultra.analysis.operational-coverage/v1',
      `# ontology_release: ${operationalCoverage.ontology_release}`,
      `# inference: ${operationalCoverage.inference}`,
      `# independence: ${operationalCoverage.independence}`,
      `# gap_policy: ${operationalCoverage.gap_policy}`,
      `# exported_at: ${new Date().toISOString()}`,
      header.map(escapeCsvCell).join(','),
      ...[...macroRows, ...classRows, ...gapRows].map((row) => row.map(escapeCsvCell).join(',')),
    ]
    triggerDownload(
      `hirs-auditoria-cobertura-operacional-${stamp}.csv`,
      lines.join('\n'),
      'text/csv;charset=utf-8',
    )
    setOperationalExportStatus(
      `Pacote de cobertura operacional CSV exportado (${operationalCoverage.summary.active_atlas_elements} elementos ativos, ${operationalCoverage.investigable_gaps.length} lacunas factuais).`,
    )
  }

  const handleExportMultimethodCalibrationJson = () => {
    if (!multimethodCalibration) return
    const stamp = new Date().toISOString().slice(0, 10)
    const payload = {
      schema: 'hirs-ultra.analysis.multimethod-calibration/v1',
      exported_at: new Date().toISOString(),
      provenance: {
        endpoint: '/api/personal/evidence/multimethod-calibration',
        audit_version: multimethodCalibration.version,
        audit_schema: multimethodCalibration.schema,
        ontology_release: multimethodCalibration.ontology_release,
        consent_version: multimethodCalibration.consent_version,
        consent_accepted_at: multimethodCalibration.consent_accepted_at,
      },
      inference: multimethodCalibration.inference,
      independence: multimethodCalibration.independence,
      calibration_policy: multimethodCalibration.calibration_policy,
      summary: multimethodCalibration.summary,
      by_method_pair: multimethodCalibration.by_method_pair,
      method_pair_overlaps: multimethodCalibration.method_pair_overlaps,
    }
    triggerDownload(
      `hirs-auditoria-calibracao-multimetodo-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    setCalibrationExportStatus(
      `Pacote de calibração multimétodo JSON exportado (${multimethodCalibration.summary.total_method_pair_overlaps} sobreposições factuais, 0 estimativas de calibração).`,
    )
  }

  const handleExportMultimethodCalibrationCsv = () => {
    if (!multimethodCalibration) return
    const stamp = new Date().toISOString().slice(0, 10)
    const header = [
      'section',
      'node_id',
      'label',
      'revision',
      'method_a',
      'method_b',
      'links_method_a',
      'links_method_b',
      'earliest_date_a',
      'latest_date_a',
      'earliest_date_b',
      'latest_date_b',
      'temporal_overlap_days',
      'date_completeness',
      'shared_source_present',
      'catalog_protocols_count',
      'elements_with_overlap',
      'dated_elements',
      'shared_source_elements',
      'abstention_or_note',
    ]
    const pairRows = multimethodCalibration.by_method_pair.map((row) => [
      'by_method_pair',
      '',
      '',
      '',
      row.method_a,
      row.method_b,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      String(row.elements_with_overlap),
      String(row.dated_elements),
      String(row.shared_source_elements),
      row.note,
    ])
    const overlapRows = multimethodCalibration.method_pair_overlaps.map((row) => [
      'method_pair_overlap',
      row.node_id,
      row.label,
      String(row.revision),
      row.method_a,
      row.method_b,
      String(row.links_method_a),
      String(row.links_method_b),
      row.earliest_date_a ?? '',
      row.latest_date_a ?? '',
      row.earliest_date_b ?? '',
      row.latest_date_b ?? '',
      row.temporal_overlap_days === null ? '' : String(row.temporal_overlap_days),
      row.date_completeness,
      row.shared_source_present ? 'true' : 'false',
      String(row.catalog_protocols_count),
      '',
      '',
      '',
      row.abstention_reason,
    ])
    const lines = [
      '# schema: hirs-ultra.analysis.multimethod-calibration/v1',
      `# ontology_release: ${multimethodCalibration.ontology_release}`,
      `# consent_version: ${multimethodCalibration.consent_version}`,
      `# consent_accepted_at: ${multimethodCalibration.consent_accepted_at}`,
      `# inference: ${multimethodCalibration.inference}`,
      `# independence: ${multimethodCalibration.independence}`,
      `# calibration_policy: ${multimethodCalibration.calibration_policy}`,
      `# calibration_estimates_computed: ${multimethodCalibration.summary.calibration_estimates_computed}`,
      `# exported_at: ${new Date().toISOString()}`,
      header.map(escapeCsvCell).join(','),
      ...[...pairRows, ...overlapRows].map((row) => row.map(escapeCsvCell).join(',')),
    ]
    triggerDownload(
      `hirs-auditoria-calibracao-multimetodo-${stamp}.csv`,
      lines.join('\n') + '\n',
      'text/csv;charset=utf-8',
    )
    setCalibrationExportStatus(
      `Pacote de calibração multimétodo CSV exportado (${multimethodCalibration.summary.total_method_pair_overlaps} sobreposições factuais, 0 estimativas de calibração).`,
    )
  }


  function exportExternalAssessmentsJson() {
    if (!externalAssessmentsAudit) return
    const generatedAt = new Date().toISOString()
    const stamp = generatedAt.slice(0, 10)
    const payload = {
      schema: 'hirs-ultra.analysis.external-assessments-audit/v1',
      generated_at: generatedAt,
      provenance: {
        endpoint: '/api/personal/evidence/external-assessments-audit',
        audit_schema: externalAssessmentsAudit.schema,
        audit_version: externalAssessmentsAudit.version,
        ontology_release: externalAssessmentsAudit.ontology_release,
        curation_version: externalAssessmentsAudit.curation_version,
        lineage_version: externalAssessmentsAudit.lineage_version,
        consent_version: externalAssessmentsAudit.consent_version,
        consent_accepted_at: externalAssessmentsAudit.consent_accepted_at,
      },
      inference: externalAssessmentsAudit.inference,
      independence: externalAssessmentsAudit.independence,
      normative_policy: externalAssessmentsAudit.normative_policy,
      abstention_note: EXTERNAL_AUDIT_ABSTENTION_NOTE,
      summary: externalAssessmentsAudit.summary,
      by_instrument: externalAssessmentsAudit.by_instrument,
      recorded_assessments: externalAssessmentsAudit.recorded_assessments,
      catalog_curation: externalAssessmentsAudit.catalog_curation,
    }
    triggerDownload(
      `hirs-auditoria-avaliacoes-externas-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    setExternalExportStatus(`Auditoria de avaliações externas exportada em JSON (${externalAssessmentsAudit.recorded_assessments.length} registro(s), ${externalAssessmentsAudit.catalog_curation.length} candidato(s) de curadoria).`)
  }

  function exportExternalAssessmentsCsv() {
    if (!externalAssessmentsAudit) return
    const generatedAt = new Date().toISOString()
    const stamp = generatedAt.slice(0, 10)
    const lines = [
      '# schema: hirs-ultra.analysis.external-assessments-audit/v1',
      `# generated_at: ${generatedAt}`,
      `# ontology_release: ${externalAssessmentsAudit.ontology_release}`,
      `# curation_version: ${externalAssessmentsAudit.curation_version}`,
      `# lineage_version: ${externalAssessmentsAudit.lineage_version}`,
      `# consent_version: ${externalAssessmentsAudit.consent_version}`,
      `# inference: ${externalAssessmentsAudit.inference}`,
      `# independence: ${externalAssessmentsAudit.independence}`,
      `# normative_policy: ${externalAssessmentsAudit.normative_policy}`,
      `# normative_conversions_computed: ${externalAssessmentsAudit.summary.normative_conversions_computed}`,
      'section,id_or_instrument,label_or_measure,edition_or_rights,value_or_validation,unit_or_regulatory,date_or_lineage,status,linked_count,notes',
      ...externalAssessmentsAudit.recorded_assessments.map((row) => [
        'recorded_assessment',
        row.instrument,
        row.measure,
        row.edition,
        String(row.reported_value),
        row.unit,
        row.assessed_on,
        `${row.linkage_status}|${row.date_status}`,
        String(row.linked_nodes.length),
        row.linked_nodes.map((n) => n.node_id).join(';'),
      ].map(escapeCsvCell).join(',')),
      ...externalAssessmentsAudit.by_instrument.map((agg) => [
        'by_instrument',
        agg.instrument,
        '',
        '',
        String(agg.records_count),
        String(agg.dated_records),
        `${agg.earliest_date ?? ''}|${agg.latest_date ?? ''}`,
        `linked:${agg.linked_records}`,
        String(agg.distinct_nodes_linked),
        agg.note,
      ].map(escapeCsvCell).join(',')),
      ...externalAssessmentsAudit.catalog_curation.map((cur) => [
        'catalog_curation',
        cur.instrument_id,
        cur.name,
        cur.rights,
        cur.validation,
        cur.regulatory,
        cur.lineage_canonical_id ?? '',
        cur.curation_status,
        String(cur.linked_construct_count),
        `edition:${cur.edition_match}|scoring:${cur.scoring}`,
      ].map(escapeCsvCell).join(',')),
    ]
    triggerDownload(
      `hirs-auditoria-avaliacoes-externas-${stamp}.csv`,
      lines.join('\n'),
      'text/csv;charset=utf-8',
    )
    setExternalExportStatus(`Auditoria de avaliações externas exportada em CSV (${externalAssessmentsAudit.recorded_assessments.length} registro(s), ${externalAssessmentsAudit.catalog_curation.length} candidato(s) de curadoria).`)
  }

  const exportInvestigationPlansAuditJson = () => {
    if (!investigationPlansAudit) return
    const stamp = new Date().toISOString().slice(0, 10)
    const bundle = {
      schema: 'hirs-ultra.analysis.investigation-plans-audit/v1',
      exported_at: new Date().toISOString(),
      provenance: {
        endpoint: '/api/personal/evidence/investigation-plans-audit',
        source_schema: investigationPlansAudit.schema,
        source_version: investigationPlansAudit.version,
        ontology_release: investigationPlansAudit.ontology_release,
        consent_version: investigationPlansAudit.consent_version,
        consent_accepted_at: investigationPlansAudit.consent_accepted_at,
        inference: investigationPlansAudit.inference,
        independence: investigationPlansAudit.independence,
        stopping_policy: investigationPlansAudit.stopping_policy,
      },
      summary: investigationPlansAudit.summary,
      by_protocol: investigationPlansAudit.by_protocol,
      plans: investigationPlansAudit.plans,
      sessions: investigationPlansAudit.sessions,
    }
    triggerDownload(
      `hirs-auditoria-planos-investigacao-${stamp}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8',
    )
    setInvestigationPlansExportStatus(`Auditoria de planos de investigação exportada em JSON (${investigationPlansAudit.summary.recorded_plans} plano(s), ${investigationPlansAudit.summary.guided_sessions_total} sessão(ões)).`)
  }

  const exportInvestigationPlansAuditCsv = () => {
    if (!investigationPlansAudit) return
    const stamp = new Date().toISOString().slice(0, 10)
    const linesOut: string[] = [
      '# schema: hirs-ultra.analysis.investigation-plans-audit/v1',
      `# source_schema: ${investigationPlansAudit.schema}`,
      `# ontology_release: ${investigationPlansAudit.ontology_release}`,
      `# stopping_policy: ${investigationPlansAudit.stopping_policy}`,
      `# adaptive_stopping_computed: ${investigationPlansAudit.summary.adaptive_stopping_computed}`,
      `# clinical_recommendations_computed: ${investigationPlansAudit.summary.clinical_recommendations_computed}`,
      'record_type,id,protocol_id,protocol_label,status,authorization_state,contextual_reuse,evidence_links_count,started_or_created_at,ended_or_updated_at',
    ]
    const esc = (val: string) => `"${val.replace(/"/g, '""')}"`
    for (const plan of investigationPlansAudit.plans) {
      linesOut.push([
        'plan',
        esc(plan.id),
        esc(plan.protocol_id),
        esc(plan.protocol_label),
        esc(plan.status),
        esc(plan.authorization_state),
        'false',
        '0',
        esc(plan.created_at),
        esc(plan.updated_at),
      ].join(','))
    }
    for (const session of investigationPlansAudit.sessions) {
      linesOut.push([
        'session',
        esc(session.id),
        esc(session.protocol_id),
        esc(session.protocol_label),
        esc(session.status),
        esc(session.authorization_state),
        String(session.contextual_reuse),
        String(session.evidence_links_count),
        esc(session.started_at),
        esc(session.ended_at ?? ''),
      ].join(','))
    }
    triggerDownload(
      `hirs-auditoria-planos-investigacao-${stamp}.csv`,
      linesOut.join('\n'),
      'text/csv;charset=utf-8',
    )
    setInvestigationPlansExportStatus(`Auditoria de planos de investigação exportada em CSV (${investigationPlansAudit.summary.recorded_plans} plano(s), ${investigationPlansAudit.summary.guided_sessions_total} sessão(ões)).`)
  }

  const exportDigitalSourcesAuditJson = () => {
    if (!digitalSourcesAudit) return
    const stamp = new Date().toISOString().slice(0, 10)
    const bundle = {
      schema: 'hirs-ultra.analysis.digital-sources-audit/v1',
      exported_at: new Date().toISOString(),
      provenance: {
        endpoint: '/api/personal/evidence/digital-sources-audit',
        source_schema: digitalSourcesAudit.schema,
        source_version: digitalSourcesAudit.version,
        ontology_release: digitalSourcesAudit.ontology_release,
        consent_version: digitalSourcesAudit.consent_version,
        consent_accepted_at: digitalSourcesAudit.consent_accepted_at,
        generated_at: digitalSourcesAudit.generated_at,
        inference: digitalSourcesAudit.inference,
        independence: digitalSourcesAudit.independence,
      },
      epistemic_limits: digitalSourcesAudit.epistemic_limits,
      summary: digitalSourcesAudit.summary,
      by_status: digitalSourcesAudit.by_status,
      by_channel: digitalSourcesAudit.by_channel,
      by_context: digitalSourcesAudit.by_context,
      by_theme: digitalSourcesAudit.by_theme,
      by_extractor_version: digitalSourcesAudit.by_extractor_version,
      by_consent_version: digitalSourcesAudit.by_consent_version,
      inventory: digitalSourcesAudit.inventory,
    }
    triggerDownload(
      `hirs-auditoria-fontes-digitais-${stamp}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8',
    )
    setDigitalSourcesExportStatus(`Auditoria de fontes digitais exportada em JSON (${digitalSourcesAudit.summary.total_sources} fonte(s), 0 texto bruto exposto).`)
  }

  const exportDigitalSourcesAuditCsv = () => {
    if (!digitalSourcesAudit) return
    const stamp = new Date().toISOString().slice(0, 10)
    const linesOut: string[] = [
      '# schema: hirs-ultra.analysis.digital-sources-audit/v1',
      `# source_schema: ${digitalSourcesAudit.schema}`,
      `# ontology_release: ${digitalSourcesAudit.ontology_release}`,
      `# personality_inference_computed: ${digitalSourcesAudit.epistemic_limits.personality_inference_computed}`,
      `# sentiment_inference_computed: ${digitalSourcesAudit.epistemic_limits.sentiment_inference_computed}`,
      `# lexical_scores_computed: ${digitalSourcesAudit.epistemic_limits.lexical_scores_computed}`,
      `# raw_text_exposed: ${digitalSourcesAudit.epistemic_limits.raw_text_exposed}`,
      `# ranking_computed: ${digitalSourcesAudit.epistemic_limits.ranking_computed}`,
      'id,status,channel,context,theme,consent_version,extractor_version,recorded_at,revoked_at,missing_reason,characters,words,distinct_words,nonempty_lines,document_units,linked_evidence_count,linked_targets',
    ]
    const esc = (val: string) => `"${val.replace(/"/g, '""')}"`
    for (const entry of digitalSourcesAudit.inventory) {
      linesOut.push([
        esc(entry.id),
        esc(entry.status),
        esc(entry.channel),
        esc(entry.context ?? ''),
        esc(entry.theme ?? ''),
        esc(entry.consent_version),
        esc(entry.extractor_version),
        esc(entry.recorded_at),
        esc(entry.revoked_at ?? ''),
        esc(entry.missing_reason ?? ''),
        entry.characters !== null ? String(entry.characters) : '',
        entry.words !== null ? String(entry.words) : '',
        entry.distinct_words !== null ? String(entry.distinct_words) : '',
        entry.nonempty_lines !== null ? String(entry.nonempty_lines) : '',
        entry.document_units !== null ? String(entry.document_units) : '',
        String(entry.linked_evidence_count),
        esc(entry.linked_targets.join(';')),
      ].join(','))
    }
    triggerDownload(
      `hirs-auditoria-fontes-digitais-${stamp}.csv`,
      linesOut.join('\n'),
      'text/csv;charset=utf-8',
    )
    setDigitalSourcesExportStatus(`Auditoria de fontes digitais exportada em CSV (${digitalSourcesAudit.summary.total_sources} fonte(s), 0 texto bruto exposto).`)
  }

  const exportPersonalEntriesAuditJson = () => {
    if (!personalEntriesAudit) return
    const stamp = new Date().toISOString().slice(0, 10)
    const bundle = {
      schema: 'hirs-ultra.analysis.personal-entries-audit/v1',
      exported_at: new Date().toISOString(),
      provenance: {
        endpoint: '/api/personal/evidence/personal-entries-audit',
        source_schema: personalEntriesAudit.schema,
        source_version: personalEntriesAudit.version,
        ontology_release: personalEntriesAudit.ontology_release,
        generated_at: personalEntriesAudit.generated_at,
        inference: personalEntriesAudit.inference,
        independence: personalEntriesAudit.independence,
      },
      epistemic_limits: personalEntriesAudit.epistemic_limits,
      profile_state: personalEntriesAudit.profile_state,
      summary: personalEntriesAudit.summary,
      by_consent_alignment: personalEntriesAudit.by_consent_alignment,
      by_activity: personalEntriesAudit.by_activity,
      by_activity_version: personalEntriesAudit.by_activity_version,
      by_context: personalEntriesAudit.by_context,
      by_consent_version: personalEntriesAudit.by_consent_version,
      inventory: personalEntriesAudit.inventory,
    }
    triggerDownload(
      `hirs-auditoria-registros-pessoais-${stamp}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8',
    )
    setPersonalEntriesExportStatus(`Auditoria de registros pessoais exportada em JSON (${personalEntriesAudit.summary.total_entries} registro(s), 0 narrativa e 0 apelido expostos).`)
  }

  const exportPersonalEntriesAuditCsv = () => {
    if (!personalEntriesAudit) return
    const stamp = new Date().toISOString().slice(0, 10)
    const linesOut: string[] = [
      '# schema: hirs-ultra.analysis.personal-entries-audit/v1',
      `# source_schema: ${personalEntriesAudit.schema}`,
      `# ontology_release: ${personalEntriesAudit.ontology_release}`,
      `# narrative_text_exposed: ${personalEntriesAudit.epistemic_limits.narrative_text_exposed}`,
      `# alias_exposed: ${personalEntriesAudit.epistemic_limits.alias_exposed}`,
      `# personality_inference_computed: ${personalEntriesAudit.epistemic_limits.personality_inference_computed}`,
      `# sentiment_inference_computed: ${personalEntriesAudit.epistemic_limits.sentiment_inference_computed}`,
      `# clinical_inference_computed: ${personalEntriesAudit.epistemic_limits.clinical_inference_computed}`,
      `# ranking_computed: ${personalEntriesAudit.epistemic_limits.ranking_computed}`,
      'id,activity_id,activity_version,context,consent_version,consent_accepted_at,consent_alignment,recorded_at,linked_evidence_count,linked_targets',
    ]
    const esc = (val: string) => `"${val.replace(/"/g, '""')}"`
    for (const entry of personalEntriesAudit.inventory) {
      linesOut.push([
        esc(entry.id),
        esc(entry.activity_id),
        esc(entry.activity_version),
        esc(entry.context ?? ''),
        esc(entry.consent_version),
        esc(entry.consent_accepted_at),
        esc(entry.consent_alignment),
        esc(entry.recorded_at),
        String(entry.linked_evidence_count),
        esc(entry.linked_targets.join(';')),
      ].join(','))
    }
    triggerDownload(
      `hirs-auditoria-registros-pessoais-${stamp}.csv`,
      linesOut.join('\n'),
      'text/csv;charset=utf-8',
    )
    setPersonalEntriesExportStatus(`Auditoria de registros pessoais exportada em CSV (${personalEntriesAudit.summary.total_entries} registro(s), 0 narrativa e 0 apelido expostos).`)
  }

  const jumpToAuditSection = (anchor: string) => {
    setTargetSection(anchor)
    const targetId = anchor === 'cobertura' ? 'analysis-page-title' : anchor
    const el = document.getElementById(targetId)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (anchor !== 'cobertura') el?.focus()
  }

  const exportConsolidatedDossierJson = () => {
    if (!consolidatedDossier) return
    const stamp = new Date().toISOString().slice(0, 10)
    const bundle = {
      schema: 'hirs-ultra.analysis.consolidated-dossier/v1',
      exported_at: new Date().toISOString(),
      provenance: {
        endpoint: '/api/personal/evidence/consolidated-dossier',
        source_schema: consolidatedDossier.schema,
        source_version: consolidatedDossier.version,
        ontology_release: consolidatedDossier.ontology_release,
        generated_at: consolidatedDossier.generated_at,
        master_sha256: consolidatedDossier.master_sha256,
      },
      abstention: consolidatedDossier.abstention,
      total_domains: consolidatedDossier.total_domains,
      populated_domains: consolidatedDossier.populated_domains,
      empty_domains: consolidatedDossier.empty_domains,
      total_table_rows: consolidatedDossier.total_table_rows,
      integrity_hygiene: consolidatedDossier.integrity_hygiene,
      active_filters: {
        status: consolidatedStatusFilter,
        links: consolidatedLinksFilter,
        query: consolidatedDossierQuery.trim(),
      },
      displayed_domains: filterConsolidatedDomains(consolidatedDossier, consolidatedStatusFilter, consolidatedLinksFilter, normalizeConsolidatedQuery(consolidatedDossierQuery)).length,
      displayed_tables: filterConsolidatedTables(consolidatedDossier, consolidatedStatusFilter, consolidatedLinksFilter, normalizeConsolidatedQuery(consolidatedDossierQuery)).length,
      table_counts: filterConsolidatedTables(consolidatedDossier, consolidatedStatusFilter, consolidatedLinksFilter, normalizeConsolidatedQuery(consolidatedDossierQuery)),
      domains: filterConsolidatedDomains(consolidatedDossier, consolidatedStatusFilter, consolidatedLinksFilter, normalizeConsolidatedQuery(consolidatedDossierQuery)),
    }
    triggerDownload(
      `hirs-dossie-consolidado-${stamp}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8',
    )
    setConsolidatedDossierExportStatus(`Dossiê consolidado exportado em JSON (${consolidatedDossier.total_domains} domínios, SHA-256 mestre ${consolidatedDossier.master_sha256.slice(0, 12)}…).`)
  }

  const executeDossierVerification = async (payload: unknown) => {
    setDossierVerifyBusy(true)
    setDossierVerifyError(null)
    setDossierVerifyExportStatus('')
    try {
      const result = await verifyConsolidatedDossier(payload)
      setDossierVerification(result)
    } catch (err) {
      setDossierVerification(null)
      setDossierVerifyError(err instanceof Error ? err.message : 'Falha ao verificar o snapshot do dossiê consolidado.')
    } finally {
      setDossierVerifyBusy(false)
    }
  }

  const runSelfVerifyConsolidatedDossier = async () => {
    if (!consolidatedDossier) return
    await executeDossierVerification(consolidatedDossier)
  }

  const runSnapshotVerifyConsolidatedDossier = async () => {
    const trimmed = dossierSnapshotInput.trim()
    if (!trimmed) {
      setDossierVerifyError('Cole um JSON de dossiê consolidado ou carregue um arquivo .json antes de verificar.')
      return
    }
    try {
      const parsed: unknown = JSON.parse(trimmed)
      await executeDossierVerification(parsed)
    } catch {
      setDossierVerification(null)
      setDossierVerifyError('JSON inválido. Verifique a sintaxe do snapshot colado ou exportado.')
    }
  }

  const handleSnapshotFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      setDossierSnapshotInput(text)
      const parsed: unknown = JSON.parse(text)
      await executeDossierVerification(parsed)
    } catch {
      setDossierVerification(null)
      setDossierVerifyError('Não foi possível ler o arquivo como JSON válido de dossiê consolidado.')
    } finally {
      event.target.value = ''
    }
  }

  const exportDossierVerificationJson = () => {
    if (!dossierVerification) return
    const stamp = new Date().toISOString().slice(0, 10)
    const report = {
      schema: 'hirs-ultra.analysis.consolidated-dossier-verification/v1',
      exported_at: new Date().toISOString(),
      provenance: {
        endpoint: '/api/personal/evidence/consolidated-dossier/verify',
        source_schema: dossierVerification.schema,
        source_version: dossierVerification.version,
        ontology_release: dossierVerification.ontology_release,
        verified_at: dossierVerification.verified_at,
      },
      verification: dossierVerification,
    }
    triggerDownload(
      `hirs-verificacao-dossie-${stamp}.json`,
      JSON.stringify(report, null, 2),
      'application/json;charset=utf-8',
    )
    setDossierVerifyExportStatus(`Relatório de verificação exportado em JSON (SHA-256 mestre recalculado ${dossierVerification.recomputed_master_sha256.slice(0, 12)}…).`)
  }

  const clearDossierVerification = () => {
    setDossierVerification(null)
    setDossierVerifyError(null)
    setDossierSnapshotInput('')
    setDossierVerifyExportStatus('')
  }

  const formatSignedDelta = (delta: number) => (delta > 0 ? `+${delta}` : String(delta))

  const verificationStatusLabel = (status: ConsolidatedDossierVerification['domain_diffs'][number]['status']) => {
    if (status === 'unchanged') return 'Inalterado'
    if (status === 'modified') return 'Alterado'
    if (status === 'added_in_live') return 'Novo no banco atual'
    return 'Ausente no banco atual'
  }

  const OFFLINE_VERIFY_CLI_SNIPPET = [
    'python3 scripts/verify_consolidated_dossier.py dossie.json',
    'python3 scripts/verify_consolidated_dossier.py snapshot-a.json --diff snapshot-b.json --json',
  ].join('\n')

  const copyOfflineCliCommands = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(OFFLINE_VERIFY_CLI_SNIPPET)
        setOfflineCliCopyStatus('Comandos do verificador offline copiados para a área de transferência.')
      } else {
        setOfflineCliCopyStatus('Área de transferência indisponível neste navegador; selecione e copie o bloco de código acima.')
      }
    } catch {
      setOfflineCliCopyStatus('Não foi possível copiar automaticamente; selecione e copie o bloco de código acima.')
    }
  }

  const loadLiveAsSnapshotA = () => {
    if (!consolidatedDossier) return
    setSnapshotPairInputA(JSON.stringify(consolidatedDossier, null, 2))
    setSnapshotPairError(null)
  }

  const handleSnapshotPairFile = (slot: 'A' | 'B') => async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      if (slot === 'A') setSnapshotPairInputA(text)
      else setSnapshotPairInputB(text)
      setSnapshotPairError(null)
    } catch {
      setSnapshotPairError(`Não foi possível ler o arquivo do Snapshot ${slot}.`)
    } finally {
      event.target.value = ''
    }
  }

  const runLocalSnapshotPairDiff = () => {
    const trimmedA = snapshotPairInputA.trim()
    const trimmedB = snapshotPairInputB.trim()
    if (!trimmedA || !trimmedB) {
      setSnapshotPairDiff(null)
      setSnapshotPairError('Informe o JSON do Snapshot A e do Snapshot B antes de comparar localmente.')
      return
    }
    try {
      const parsedA: unknown = JSON.parse(trimmedA)
      const parsedB: unknown = JSON.parse(trimmedB)
      const result = compareConsolidatedDossierSnapshots(parsedA, parsedB)
      setSnapshotPairDiff(result)
      setSnapshotPairError(null)
    } catch (err) {
      setSnapshotPairDiff(null)
      setSnapshotPairError(
        err instanceof Error
          ? err.message
          : 'JSON inválido em um dos snapshots. Verifique o formato exportado.',
      )
    }
  }

  const clearLocalSnapshotPairDiff = () => {
    setSnapshotPairInputA('')
    setSnapshotPairInputB('')
    setSnapshotPairDiff(null)
    setSnapshotPairError(null)
  }

  const pairDiffStatusLabel = (status: SnapshotPairComparisonResult['domain_diffs'][number]['status']) => {
    if (status === 'unchanged') return 'Inalterado'
    if (status === 'modified') return 'Alterado'
    if (status === 'added') return 'Adicionado em B'
    return 'Removido em B'
  }

    const exportConsolidatedDossierCsv = () => {
    if (!consolidatedDossier) return
    const stamp = new Date().toISOString().slice(0, 10)
    const linesOut: string[] = [
      '# schema: hirs-ultra.analysis.consolidated-dossier/v1',
      `# source_schema: ${consolidatedDossier.schema}`,
      `# ontology_release: ${consolidatedDossier.ontology_release}`,
      `# master_sha256: ${consolidatedDossier.master_sha256}`,
      `# total_table_rows: ${consolidatedDossier.total_table_rows}`,
      `# personal_entries_narrative_exposed: ${consolidatedDossier.integrity_hygiene.personal_entries_narrative_exposed}`,
      `# personal_profile_alias_exposed: ${consolidatedDossier.integrity_hygiene.personal_profile_alias_exposed}`,
      `# status_filter: ${consolidatedStatusFilter}`,
      `# links_filter: ${consolidatedLinksFilter}`,
      `# search_query: ${consolidatedDossierQuery.trim()}`,
      'domain_key,phase_code,label,section_anchor,tables,record_count,evidence_link_count,revoked_or_inactive_count,earliest_recorded_at,latest_recorded_at,has_records,redacted_fields,domain_sha256',
    ]
    const esc = (val: string) => `"${val.replace(/"/g, '""')}"`
    const exportedDomains = filterConsolidatedDomains(consolidatedDossier, consolidatedStatusFilter, consolidatedLinksFilter, normalizeConsolidatedQuery(consolidatedDossierQuery))
    const exportedTables = filterConsolidatedTables(consolidatedDossier, consolidatedStatusFilter, consolidatedLinksFilter, normalizeConsolidatedQuery(consolidatedDossierQuery))
    for (const domain of exportedDomains) {
      linesOut.push([
        esc(domain.domain_key),
        esc(domain.phase_code),
        esc(domain.label),
        esc(domain.section_anchor),
        esc(domain.tables.join(';')),
        String(domain.record_count),
        String(domain.evidence_link_count),
        String(domain.revoked_or_inactive_count),
        esc(domain.earliest_recorded_at ?? ''),
        esc(domain.latest_recorded_at ?? ''),
        String(domain.has_records),
        esc(domain.redacted_fields.join(';')),
        esc(domain.domain_sha256),
      ].join(','))
    }
    linesOut.push('')
    linesOut.push('table_name,row_count')
    for (const table of exportedTables) {
      linesOut.push([esc(table.table_name), String(table.row_count)].join(','))
    }
    triggerDownload(
      `hirs-dossie-consolidado-${stamp}.csv`,
      linesOut.join('\n'),
      'text/csv;charset=utf-8',
    )
    setConsolidatedDossierExportStatus(`Dossiê consolidado exportado em CSV (${consolidatedDossier.total_domains} domínios, SHA-256 mestre ${consolidatedDossier.master_sha256.slice(0, 12)}…).`)
  }

  const consentGovernanceSlice = () => {
    if (!consentGovernanceAudit) return undefined
    const query = normalizeConsentGovernanceQuery(consentGovernanceQuery)
    const events = filterConsentGovernanceEvents(
      consentGovernanceAudit,
      consentGovernanceScopeFilter,
      consentGovernanceActionFilter,
      consentGovernanceVersionFilter,
      query,
    )
    return {
      query,
      events,
      scopes: filterConsentGovernanceScopes(
        consentGovernanceAudit,
        consentGovernanceScopeFilter,
        consentGovernanceActionFilter,
        consentGovernanceVersionFilter,
        query,
      ),
      versions: filterConsentGovernanceVersions(
        consentGovernanceAudit,
        consentGovernanceScopeFilter,
        consentGovernanceActionFilter,
        consentGovernanceVersionFilter,
        query,
        events,
      ),
    }
  }

  const exportConsentGovernanceJson = () => {
    if (!consentGovernanceAudit) return
    const slice = consentGovernanceSlice()
    if (!slice) return
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const payload = {
      schema: 'hirs-ultra.evidence.consent-governance-audit-export/v1',
      source_schema: consentGovernanceAudit.schema,
      source_version: consentGovernanceAudit.version,
      ontology_release: consentGovernanceAudit.ontology_release,
      generated_at: consentGovernanceAudit.generated_at,
      exported_at: new Date().toISOString(),
      governance_sha256: consentGovernanceAudit.governance_sha256,
      abstention: consentGovernanceAudit.abstention,
      consent_events_table_rows: consentGovernanceAudit.consent_events_table_rows,
      total_events: consentGovernanceAudit.total_events,
      distinct_scopes: consentGovernanceAudit.distinct_scopes,
      distinct_versions: consentGovernanceAudit.distinct_versions,
      granted_events: consentGovernanceAudit.granted_events,
      revoked_events: consentGovernanceAudit.revoked_events,
      active_scopes_count: consentGovernanceAudit.active_scopes_count,
      revoked_scopes_count: consentGovernanceAudit.revoked_scopes_count,
      earliest_event_at: consentGovernanceAudit.earliest_event_at,
      latest_event_at: consentGovernanceAudit.latest_event_at,
      active_filters: {
        scope: consentGovernanceScopeFilter,
        action: consentGovernanceActionFilter,
        version: consentGovernanceVersionFilter,
        query: consentGovernanceQuery.trim(),
      },
      displayed_scopes: slice.scopes.length,
      displayed_versions: slice.versions.length,
      displayed_events: slice.events.length,
      by_scope: slice.scopes,
      by_version: slice.versions,
      events: slice.events,
    }
    triggerDownload(
      `hirs-governanca-consentimento-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    setConsentGovernanceExportStatus(`Governança de consentimento exportada em JSON (${slice.events.length} de ${consentGovernanceAudit.total_events} eventos, SHA-256 ${consentGovernanceAudit.governance_sha256.slice(0, 12)}…).`)
  }

  const exportConsentGovernanceCsv = () => {
    if (!consentGovernanceAudit) return
    const slice = consentGovernanceSlice()
    if (!slice) return
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const esc = (value: string) => `"${value.replace(/"/g, '""')}"`
    const linesOut = [
      '# schema: hirs-ultra.evidence.consent-governance-audit-export/v1',
      `# source_schema: ${consentGovernanceAudit.schema}`,
      `# ontology_release: ${consentGovernanceAudit.ontology_release}`,
      `# governance_sha256: ${consentGovernanceAudit.governance_sha256}`,
      `# total_events: ${consentGovernanceAudit.total_events}`,
      `# consent_events_table_rows: ${consentGovernanceAudit.consent_events_table_rows}`,
      `# abstention: ${consentGovernanceAudit.abstention}`,
      `# scope_filter: ${consentGovernanceScopeFilter}`,
      `# action_filter: ${consentGovernanceActionFilter}`,
      `# version_filter: ${consentGovernanceVersionFilter}`,
      `# search_query: ${consentGovernanceQuery.trim()}`,
      `# displayed_events: ${slice.events.length}`,
      'event_id,source_table,scope,action,version,recorded_at,linked_runs_count',
      ...slice.events.map((ev) => [
        esc(ev.event_id),
        esc(ev.source_table),
        esc(ev.scope),
        esc(ev.action),
        esc(ev.version),
        esc(ev.recorded_at),
        String(ev.linked_runs_count),
      ].join(',')),
    ]
    triggerDownload(
      `hirs-governanca-consentimento-${stamp}.csv`,
      linesOut.join('\n'),
      'text/csv;charset=utf-8',
    )
    setConsentGovernanceExportStatus(`Governança de consentimento exportada em CSV (${slice.events.length} de ${consentGovernanceAudit.total_events} eventos, SHA-256 ${consentGovernanceAudit.governance_sha256.slice(0, 12)}…).`)
  }

  const structuralCategoryLabels: Record<StructuralIntegrityCategory, string> = {
    referential: 'Referencial',
    temporal: 'Temporal',
    schema_version: 'Versões de esquema',
    privacy_hygiene: 'Higiene de privacidade',
  }

  const structuralStatusLabels: Record<StructuralIntegrityStatus, string> = {
    ok: 'Sem achados',
    finding: 'Com achados',
    not_applicable: 'Não aplicável',
  }

  const filteredStructuralChecks = useMemo(() => {
    if (!structuralIntegrityAudit) return []
    const q = structuralQuery.trim().toLocaleLowerCase('pt-BR')
    return structuralIntegrityAudit.checks.filter((check) => {
      if (structuralCategoryFilter !== 'todas' && check.category !== structuralCategoryFilter) return false
      if (structuralStatusFilter !== 'todos' && check.status !== structuralStatusFilter) return false
      if (q !== '') {
        const hay = [
          check.check_key,
          check.label,
          check.category,
          structuralCategoryLabels[check.category],
          structuralStatusLabels[check.status],
          check.detail,
          ...check.tables_inspected,
        ]
          .join(' ')
          .toLocaleLowerCase('pt-BR')
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [structuralIntegrityAudit, structuralCategoryFilter, structuralStatusFilter, structuralQuery])

  const exportStructuralIntegrityJson = () => {
    if (!structuralIntegrityAudit) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    const payload = {
      schema: 'hirs-ultra.analysis.structural-integrity-audit/v1',
      source_schema: structuralIntegrityAudit.schema,
      source_version: structuralIntegrityAudit.version,
      ontology_release: structuralIntegrityAudit.ontology_release,
      generated_at: structuralIntegrityAudit.generated_at,
      exported_at: exportedAt,
      structural_integrity_sha256: structuralIntegrityAudit.structural_integrity_sha256,
      abstention: structuralIntegrityAudit.abstention,
      tables_covered_count: structuralIntegrityAudit.tables_covered_count,
      tables_covered: structuralIntegrityAudit.tables_covered,
      total_checks: structuralIntegrityAudit.total_checks,
      checks_ok: structuralIntegrityAudit.checks_ok,
      checks_with_findings: structuralIntegrityAudit.checks_with_findings,
      checks_not_applicable: structuralIntegrityAudit.checks_not_applicable,
      total_findings_count: structuralIntegrityAudit.total_findings_count,
      personal_entries_narrative_read: structuralIntegrityAudit.personal_entries_narrative_read,
      personal_profile_alias_read: structuralIntegrityAudit.personal_profile_alias_read,
      active_filters: {
        category: structuralCategoryFilter,
        status: structuralStatusFilter,
        query: structuralQuery.trim(),
      },
      checks: filteredStructuralChecks,
      version_diversity: structuralIntegrityAudit.version_diversity,
    }
    triggerDownload(
      `hirs-integridade-estrutural-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    setStructuralExportStatus(`Auditoria de integridade estrutural exportada em JSON (${filteredStructuralChecks.length} de ${structuralIntegrityAudit.total_checks} verificações, SHA-256 ${structuralIntegrityAudit.structural_integrity_sha256.slice(0, 12)}…).`)
  }

  const exportStructuralIntegrityCsv = () => {
    if (!structuralIntegrityAudit) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
    const linesOut = [
      '# schema: hirs-ultra.analysis.structural-integrity-audit/v1',
      `# source_schema: ${structuralIntegrityAudit.schema}`,
      `# ontology_release: ${structuralIntegrityAudit.ontology_release}`,
      `# structural_integrity_sha256: ${structuralIntegrityAudit.structural_integrity_sha256}`,
      `# tables_covered_count: ${structuralIntegrityAudit.tables_covered_count}`,
      `# total_checks: ${structuralIntegrityAudit.total_checks}`,
      `# checks_with_findings: ${structuralIntegrityAudit.checks_with_findings}`,
      `# total_findings_count: ${structuralIntegrityAudit.total_findings_count}`,
      `# abstention: ${structuralIntegrityAudit.abstention}`,
      'check_key,category,label,tables_inspected,status,inspected_count,finding_count,detail',
      ...filteredStructuralChecks.map((check) => [
        esc(check.check_key),
        esc(check.category),
        esc(check.label),
        esc(check.tables_inspected.join(';')),
        esc(check.status),
        String(check.inspected_count),
        String(check.finding_count),
        esc(check.detail),
      ].join(',')),
    ]
    triggerDownload(
      `hirs-integridade-estrutural-${stamp}.csv`,
      linesOut.join('\n'),
      'text/csv;charset=utf-8',
    )
    setStructuralExportStatus(`Auditoria de integridade estrutural exportada em CSV (${filteredStructuralChecks.length} de ${structuralIntegrityAudit.total_checks} verificações, SHA-256 ${structuralIntegrityAudit.structural_integrity_sha256.slice(0, 12)}…).`)
  }

  const atlasPerspectiveLabelByKey = useMemo(() => {
    const map = new Map<string, string>()
    if (!atlasDomainCoverage) return map
    for (const p of atlasDomainCoverage.perspectives) {
      map.set(p.perspective_key, p.perspective_label)
    }
    return map
  }, [atlasDomainCoverage])

  const atlasChartPerspectives = useMemo(() => {
    if (!atlasDomainCoverage) return []
    return [...atlasDomainCoverage.perspectives]
      .sort((a, b) =>
        b.evidence_link_count - a.evidence_link_count
        || b.nodes_with_links - a.nodes_with_links
        || b.total_nodes - a.total_nodes
        || a.perspective_key.localeCompare(b.perspective_key),
      )
      .slice(0, 16)
  }, [atlasDomainCoverage])

  const filteredAtlasPerspectives = useMemo(() => {
    if (!atlasDomainCoverage) return []
    if (atlasPerspectiveFilter === 'todas') return atlasDomainCoverage.perspectives
    return atlasDomainCoverage.perspectives.filter((p) => p.perspective_key === atlasPerspectiveFilter)
  }, [atlasDomainCoverage, atlasPerspectiveFilter])

  const filteredAtlasNodes = useMemo(() => {
    if (!atlasDomainCoverage) return []
    const q = atlasQuery.trim().toLocaleLowerCase('pt-BR')
    return atlasDomainCoverage.nodes
      .filter((node) => {
        if (atlasPerspectiveFilter !== 'todas' && node.perspective_key !== atlasPerspectiveFilter) return false
        if (atlasStatusFilter !== 'todos' && node.coverage_status !== atlasStatusFilter) return false
        if (!q) return true
        return (
          node.node_id.toLocaleLowerCase('pt-BR').includes(q)
          || node.node_label.toLocaleLowerCase('pt-BR').includes(q)
          || node.perspective_key.toLocaleLowerCase('pt-BR').includes(q)
          || node.distinct_methods.some((m) => m.toLocaleLowerCase('pt-BR').includes(q))
        )
      })
      .sort((a, b) =>
        b.evidence_link_count - a.evidence_link_count
        || a.node_id.localeCompare(b.node_id),
      )
  }, [atlasDomainCoverage, atlasPerspectiveFilter, atlasStatusFilter, atlasQuery])

  const visibleAtlasNodes = useMemo(() => filteredAtlasNodes.slice(0, 120), [filteredAtlasNodes])

  const exportAtlasDomainCoverageJson = () => {
    if (!atlasDomainCoverage) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    const payload = {
      schema: 'hirs-ultra.analysis.atlas-domain-coverage/v1',
      source_schema: atlasDomainCoverage.schema,
      exported_at: exportedAt,
      ontology_release: atlasDomainCoverage.ontology_release,
      atlas_coverage_sha256: atlasDomainCoverage.atlas_coverage_sha256,
      privacy_hygiene: atlasDomainCoverage.privacy_hygiene,
      abstention: atlasDomainCoverage.abstention,
      active_filters: {
        perspective: atlasPerspectiveFilter,
        coverage_status: atlasStatusFilter,
        query: atlasQuery.trim(),
      },
      summary: atlasDomainCoverage.summary,
      perspectives: filteredAtlasPerspectives,
      domain_bridge: atlasDomainCoverage.domain_bridge,
      filtered_nodes_count: filteredAtlasNodes.length,
      nodes: filteredAtlasNodes,
    }
    triggerDownload(
      `hirs-cobertura-atlas-dominios-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    setAtlasExportStatus(`Mapa de cobertura Atlas ↔ 12 domínios exportado em JSON (${filteredAtlasNodes.length} nós no recorte, SHA-256 ${atlasDomainCoverage.atlas_coverage_sha256.slice(0, 12)}…).`)
  }

  const exportAtlasDomainCoverageCsv = () => {
    if (!atlasDomainCoverage) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
    const linesOut = [
      '# schema: hirs-ultra.analysis.atlas-domain-coverage/v1',
      `# source_schema: ${atlasDomainCoverage.schema}`,
      `# ontology_release: ${atlasDomainCoverage.ontology_release}`,
      `# atlas_coverage_sha256: ${atlasDomainCoverage.atlas_coverage_sha256}`,
      `# total_atlas_perspectives: ${atlasDomainCoverage.summary.total_atlas_perspectives}`,
      `# total_atlas_nodes: ${atlasDomainCoverage.summary.total_atlas_nodes}`,
      `# nodes_with_links: ${atlasDomainCoverage.summary.nodes_with_links}`,
      `# total_evidence_links: ${atlasDomainCoverage.summary.total_evidence_links}`,
      `# abstention: ${atlasDomainCoverage.abstention}`,
      'node_id,node_label,perspective_key,perspective_label,coverage_status,evidence_link_count,distinct_methods',
      ...filteredAtlasNodes.map((node) => [
        esc(node.node_id),
        esc(node.node_label),
        esc(node.perspective_key),
        esc(atlasPerspectiveLabelByKey.get(node.perspective_key) ?? node.perspective_key),
        esc(node.coverage_status),
        String(node.evidence_link_count),
        esc(node.distinct_methods.join(';')),
      ].join(',')),
    ]
    triggerDownload(
      `hirs-cobertura-atlas-dominios-${stamp}.csv`,
      linesOut.join('\n'),
      'text/csv;charset=utf-8',
    )
    setAtlasExportStatus(`Mapa de cobertura Atlas ↔ 12 domínios exportado em CSV (${filteredAtlasNodes.length} nós no recorte, SHA-256 ${atlasDomainCoverage.atlas_coverage_sha256.slice(0, 12)}…).`)
  }

  const handleCatalogAttachmentSelected = async (file: File | null) => {
    if (!file) return
    setCatalogAttachmentError('')
    setCatalogAttachmentStatus('')
    try {
      const raw: unknown = JSON.parse(await file.text())
      const check = await verifyCatalogAttachment(raw, file.name)
      if (!check.valid) {
        setCatalogAttachmentError(`Anexo ${file.name} inválido: ${check.errors.join(' ')}`)
        return
      }
      setCatalogAttachments((prev) => [...prev.filter((a) => a.check.attachment_kind !== check.attachment_kind), { name: file.name, check, raw }])
      setCatalogAttachmentStatus(`Anexo ${check.attachment_kind} verificado via WebCrypto (${check.digest_field} ${check.declared_sha256.slice(0, 12)}…).`)
    } catch (err) {
      setCatalogAttachmentError(err instanceof Error ? err.message : 'Arquivo JSON inválido.')
    }
  }

  const exportArchivalCatalogAttachmentBundle = async () => {
    if (!archivalManifest || catalogAttachments.length === 0) return
    try {
      const exportedAt = new Date().toISOString()
      const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
      const envelope = await buildArchivalCatalogAttachmentBundle(
        archivalManifest as unknown as Record<string, unknown>,
        catalogAttachments.map((a) => a.raw),
        exportedAt,
      )
      triggerDownload(
        `hirs-pacote-arquivavel-com-anexos-${stamp}.json`,
        JSON.stringify(envelope, null, 2),
        'application/json;charset=utf-8',
      )
      setCatalogAttachmentStatus(`Pacote arquivável com ${envelope.catalog_attachments.length} anexo(s) de catálogo exportado (índice SHA-256 ${envelope.attachment_index_sha256.slice(0, 12)}…).`)
    } catch (err) {
      setCatalogAttachmentError(err instanceof Error ? err.message : 'Falha ao montar o pacote com anexos.')
    }
  }

  const clearCatalogAttachments = () => {
    setCatalogAttachments([])
    setCatalogAttachmentError('')
    setCatalogAttachmentStatus('Anexos de catálogo removidos. A exportação padrão do pacote arquivável não muda.')
  }

  const exportArchivalBundleJson = () => {
    if (!archivalManifest) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    const bundle = {
      schema: 'hirs-ultra.analysis.archival-dossier-bundle/v1',
      version: '1.0.0',
      exported_at: exportedAt,
      ontology_release: archivalManifest.ontology_release,
      manifest: archivalManifest,
    }
    triggerDownload(
      `hirs-pacote-arquivavel-${stamp}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8',
    )
    setArchivalExportStatus(`Pacote arquivável JSON exportado (${archivalManifest.total_domains} domínios, manifesto SHA-256 ${archivalManifest.manifest_sha256.slice(0, 12)}…).`)
  }

  const exportArchivalPrintableHtml = () => {
    if (!archivalManifest) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    const htmlDoc = buildPrintableArchivalHtml(archivalManifest, exportedAt)
    triggerDownload(
      `hirs-relatorio-arquivavel-${stamp}.html`,
      htmlDoc,
      'text/html;charset=utf-8',
    )
    setArchivalExportStatus(`Relatório imprimível offline HTML exportado (${archivalManifest.total_domains} domínios, manifesto SHA-256 ${archivalManifest.manifest_sha256.slice(0, 12)}…).`)
  }

  const copyArchivalCliCommands = async () => {
    const commands = [
      'python3 scripts/verify_consolidated_dossier.py hirs-pacote-arquivavel.json',
      'python3 scripts/verify_consolidated_dossier.py hirs-pacote-arquivavel.json --html-report relatorio-arquivavel.html',
    ].join('\n')
    try {
      await navigator.clipboard.writeText(commands)
      setArchivalExportStatus('Comandos CLI de verificação arquivável copiados.')
    } catch {
      setArchivalExportStatus('Não foi possível acessar a área de transferência; copie os comandos diretamente do bloco acima.')
    }
  }

  const runHideComparison = async (rawA: unknown, rawB: unknown) => {
    if (!rawA || !rawB) {
      setHideDiffReport(null)
      return
    }
    setHideDiffBusy(true)
    setHideDiffError('')
    try {
      const report = await compareLocalSnapshotsOffline(unwrapSnapshotForComparator(rawA), unwrapSnapshotForComparator(rawB))
      setHideDiffReport(report)
      setHideAttachmentComparison(
        await compareSnapshotCatalogAttachments(rawA, rawB, hideSnapALabel || 'Snapshot A', hideSnapBLabel || 'Snapshot B'),
      )
      setHideDiffStatus(
        report.both_self_integrity_valid
          ? `Comparação local concluída com integridade SHA-256 verificada para A e B (${report.domains_modified_count + report.domains_added_count + report.domains_removed_count} domínios alterados, ${report.tables_modified_count} tabelas com variação).`
          : 'Comparação concluída, mas ao menos um snapshot apresentou divergência de SHA-256 ou salvaguarda.',
      )
    } catch (err) {
      setHideDiffReport(null)
      setHideAttachmentComparison(null)
      setHideDiffError(err instanceof Error ? err.message : 'Falha ao comparar snapshots localmente.')
    } finally {
      setHideDiffBusy(false)
    }
  }

  const handleHideFileSelected = async (slot: 'a' | 'b', file: File | null) => {
    if (!file) return
    setHideDiffError('')
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      if (slot === 'a') {
        setHideSnapA(parsed)
        setHideSnapALabel(file.name)
        if (hideSnapB) await runHideComparison(parsed, hideSnapB)
        else setHideDiffStatus(`Snapshot A carregado localmente (${file.name}). Selecione o Snapshot B ou use o dossiê atual.`)
      } else {
        setHideSnapB(parsed)
        setHideSnapBLabel(file.name)
        if (hideSnapA) await runHideComparison(hideSnapA, parsed)
        else setHideDiffStatus(`Snapshot B carregado localmente (${file.name}). Selecione o Snapshot A para comparar.`)
      }
    } catch (err) {
      setHideDiffReport(null)
      setHideDiffError(
        err instanceof Error
          ? `Falha ao ler ${slot === 'a' ? 'Snapshot A' : 'Snapshot B'}: ${err.message}`
          : 'Arquivo JSON inválido.',
      )
    }
  }

  const useCurrentDossierAsSnapshotB = async () => {
    const live = archivalManifest ?? consolidatedDossier
    if (!live) return
    const label = archivalManifest ? 'Manifesto arquivável atual (HIAE)' : 'Dossiê consolidado atual (HICP)'
    setHideSnapB(live)
    setHideSnapBLabel(label)
    setHideDiffError('')
    if (hideSnapA) {
      await runHideComparison(hideSnapA, live)
    } else {
      setHideDiffStatus(`${label} definido como Snapshot B. Carregue um Snapshot A (JSON) para comparar.`)
    }
  }

  const loadBaselineCurrentComparison = async () => {
    const live = archivalManifest ?? consolidatedDossier
    if (!live) return
    const label = archivalManifest ? 'Manifesto arquivável atual (HIAE)' : 'Dossiê consolidado atual (HICP)'
    setHideSnapA(live)
    setHideSnapALabel(`${label} (A)`)
    setHideSnapB(live)
    setHideSnapBLabel(`${label} (B)`)
    setHideDiffError('')
    await runHideComparison(live, live)
  }

  const clearSnapshotComparison = () => {
    setHideSnapA(null)
    setHideSnapALabel('')
    setHideSnapB(null)
    setHideSnapBLabel('')
    setHideDiffReport(null)
    setHideAttachmentComparison(null)
    setHideDiffError('')
    setHideDiffStatus('Comparação de snapshots limpa.')
    if (hideInputARef.current) hideInputARef.current.value = ''
    if (hideInputBRef.current) hideInputBRef.current.value = ''
  }

  const exportSnapshotDiffJson = () => {
    if (!hideDiffReport) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    const payload = {
      ...hideDiffReport,
      exported_at: exportedAt,
      snapshot_a_label: hideSnapALabel || 'Snapshot A',
      snapshot_b_label: hideSnapBLabel || 'Snapshot B',
    }
    triggerDownload(
      `hirs-comparador-snapshots-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    setHideDiffStatus('Diff descritivo exportado em JSON (hirs-ultra.analysis.snapshot-diff-report/v1).')
  }

  const exportSnapshotDiffHtml = () => {
    if (!hideDiffReport) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    const htmlDoc = buildPrintableSnapshotDiffHtml(
      hideDiffReport,
      hideSnapALabel || 'Snapshot A',
      hideSnapBLabel || 'Snapshot B',
      exportedAt,
    )
    triggerDownload(
      `hirs-comparador-snapshots-${stamp}.html`,
      htmlDoc,
      'text/html;charset=utf-8',
    )
    setHideDiffStatus('Relatório de diff imprimível offline exportado em HTML.')
  }

  const copySnapshotDiffCliCommand = async () => {
    const cmd = 'python3 scripts/verify_consolidated_dossier.py --diff snapshot-a.json snapshot-b.json --html-report diff-report.html'
    try {
      await navigator.clipboard.writeText(cmd)
      setHideDiffStatus('Comando CLI de comparação offline copiado.')
    } catch {
      setHideDiffStatus('Não foi possível acessar a área de transferência; copie o comando diretamente do bloco acima.')
    }
  }

  const recomputeSeriesAudit = async (items: HiasSeriesItem[]) => {
    if (items.length < 2) {
      setHiasReport(null)
      if (items.length === 1) setHiasStatus('1 snapshot na série local. Adicione ao menos mais um snapshot para auditar a série.')
      return
    }
    setHiasBusy(true)
    setHiasError('')
    try {
      const report = await auditLocalSnapshotSeries(items.map((item) => ({ label: item.label, raw: item.raw })))
      setHiasReport(report)
      setHiasStatus(
        report.all_snapshots_valid
          ? `Auditoria local da série concluída: ${report.snapshot_count} snapshots, ${report.valid_snapshot_count}/${report.snapshot_count} com integridade SHA-256 verificada, ${report.transition_count} transições.`
          : `Auditoria concluída, mas ${report.invalid_snapshot_count} snapshot(s) da série apresentaram divergência de SHA-256 ou salvaguarda.`,
      )
    } catch (err) {
      setHiasReport(null)
      setHiasError(err instanceof Error ? err.message : 'Falha ao auditar a série de snapshots localmente.')
    } finally {
      setHiasBusy(false)
    }
  }

  const handleHiasFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setHiasError('')
    const added: HiasSeriesItem[] = []
    const failures: string[] = []
    for (const file of Array.from(files)) {
      try {
        const parsed: unknown = JSON.parse(await file.text())
        added.push({ id: `hias-${hiasNextIdRef.current++}`, label: file.name, raw: parsed })
      } catch (err) {
        failures.push(`${file.name}: ${err instanceof Error ? err.message : 'JSON inválido'}`)
      }
    }
    const next = [...hiasItemsRef.current, ...added]
    hiasItemsRef.current = next
    setHiasItems(next)
    if (failures.length > 0) setHiasError(`Falha ao ler arquivo(s) da série — ${failures.join('; ')}`)
    await recomputeSeriesAudit(next)
  }

  const addCurrentDossierToSeries = async () => {
    const live = archivalManifest ?? consolidatedDossier
    if (!live) return
    const label = archivalManifest ? 'Manifesto arquivável atual (HIAE)' : 'Dossiê consolidado atual (HICP)'
    const next = [...hiasItemsRef.current, { id: `hias-${hiasNextIdRef.current++}`, label, raw: live }]
    hiasItemsRef.current = next
    setHiasItems(next)
    setHiasError('')
    await recomputeSeriesAudit(next)
  }

  const clearSnapshotSeries = () => {
    hiasItemsRef.current = []
    setHiasItems([])
    setHiasReport(null)
    setHiasError('')
    setHiasStatus('Série de snapshots limpa.')
    if (hiasInputRef.current) hiasInputRef.current.value = ''
  }

  const exportSnapshotSeriesJson = () => {
    if (!hiasReport) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    triggerDownload(
      `hirs-serie-snapshots-${stamp}.json`,
      JSON.stringify({ ...hiasReport, exported_at: exportedAt }, null, 2),
      'application/json;charset=utf-8',
    )
    setHiasStatus('Auditoria de série exportada em JSON (hirs-ultra.analysis.snapshot-series-audit/v1).')
  }

  const exportSnapshotSeriesHtml = () => {
    if (!hiasReport) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    triggerDownload(
      `hirs-serie-snapshots-${stamp}.html`,
      buildPrintableSnapshotSeriesHtml(hiasReport, exportedAt),
      'text/html;charset=utf-8',
    )
    setHiasStatus('Relatório de série imprimível offline exportado em HTML.')
  }

  const copySnapshotSeriesCliCommand = async () => {
    try {
      await navigator.clipboard.writeText(HIAS_CLI_COMMAND)
      setHiasStatus('Comando CLI de auditoria de série offline copiado.')
    } catch {
      setHiasStatus('Não foi possível acessar a área de transferência; copie o comando diretamente do bloco acima.')
    }
  }

  const HIRP_CLI_COMMAND = [
  '# Reconciliar 2+ artefatos (HICP, HIAE, HIAB JSON/ZIP, HIAT, HIAC, HIAG) offline:',
  'python3 scripts/verify_consolidated_dossier.py --reconcile-artifacts dossie.json manifesto.json pacote.json atestado.json hiac.json cadeia.json --json --html-report reconciliacao.html',
  '# Verificar mapa HIAC isoladamente offline:',
  'python3 scripts/verify_consolidated_dossier.py --verify-atlas-coverage hiac.json --json --html-report hiac.html',
].join('\n')

const HIAT_CLI_COMMAND = [
    'python3 scripts/verify_consolidated_dossier.py --verify-attestation hirs-atestado-conformidade.json --json --html-report relatorio-conformidade.html',
    'python3 scripts/verify_consolidated_dossier.py --batch-audit dossie.json manifesto.json pacote.json hirs-atestado-conformidade.json --json',
  ].join('\n')

  const exportComplianceAttestationJson = () => {
    if (!complianceAttestation) return
    const stamp = complianceAttestation.generated_at.slice(0, 19).replace(/[:T]/g, '-')
    triggerDownload(
      `hirs-atestado-conformidade-${stamp}.json`,
      JSON.stringify(complianceAttestation, null, 2),
      'application/json;charset=utf-8',
    )
    setAttestationStatus('Atestado de conformidade exportado em JSON (hirs-ultra.analysis.compliance-attestation/v1).')
  }

  const exportComplianceAttestationHtml = () => {
    if (!complianceAttestation) return
    const stamp = complianceAttestation.generated_at.slice(0, 19).replace(/[:T]/g, '-')
    const html = buildPrintableComplianceAttestationHtml(complianceAttestation, new Date().toISOString())
    triggerDownload(
      `hirs-atestado-conformidade-${stamp}.html`,
      html,
      'text/html;charset=utf-8',
    )
    setAttestationStatus('Relatório imprimível de conformidade exportado em HTML autocontido (zero <script>).')
  }

  const exportComplianceAttestationCsv = () => {
    if (!complianceAttestation) return
    const stamp = complianceAttestation.generated_at.slice(0, 19).replace(/[:T]/g, '-')
    const header = [
      'invariant_id',
      'title_pt',
      'required',
      'status',
      'evidence_summary_pt',
      'observed_counts',
      'attestation_sha256',
    ]
    const rows = complianceAttestation.invariants.map((inv) => {
      const countsSummary = Object.entries(inv.observed_counts)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${v}`)
        .join('; ')
      return [
        inv.invariant_id,
        inv.title_pt,
        inv.required ? 'sim' : 'nao',
        inv.status,
        inv.evidence_summary_pt,
        countsSummary,
        complianceAttestation.integrity.attestation_sha256,
      ]
    })
    const csv = [
      header.map(escapeCsvCell).join(','),
      ...rows.map((row) => row.map(escapeCsvCell).join(',')),
    ].join('\n')
    triggerDownload(
      `hirs-invariantes-conformidade-${stamp}.csv`,
      csv,
      'text/csv;charset=utf-8',
    )
    setAttestationStatus('Invariantes descritivos de conformidade exportados em CSV (sem PII e sem escores).')
  }

  const handleComplianceAttestationVerifyFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setAttestationVerifyBusy(true)
    setAttestationVerifyError('')
    setAttestationVerifyResult(null)
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      const result = await verifyComplianceAttestationOffline(parsed, file.name)
      setAttestationVerifyResult(result)
      setAttestationStatus(
        result.valid
          ? `Atestado "${file.name}" verificado localmente via WebCrypto: íntegro.`
          : `Atestado "${file.name}" verificado localmente via WebCrypto: adulteração ou inconsistência detectada.`,
      )
    } catch (failure: unknown) {
      setAttestationVerifyError(
        failure instanceof Error ? failure.message : 'Falha ao verificar arquivo JSON de atestado.',
      )
    } finally {
      setAttestationVerifyBusy(false)
    }
  }

  const clearComplianceAttestationVerification = () => {
    setAttestationVerifyResult(null)
    setAttestationVerifyError('')
    if (attestationInputRef.current) attestationInputRef.current.value = ''
    setAttestationStatus('Verificação local de atestado limpa.')
  }

  const copyComplianceAttestationCliCommand = async () => {
    try {
      await navigator.clipboard.writeText(HIAT_CLI_COMMAND)
      setAttestationStatus('Comandos CLI de verificação do atestado copiados.')
    } catch {
      setAttestationStatus('Selecione e copie os comandos CLI exibidos abaixo.')
    }
  }

    const HIAG_CLI_COMMAND = [
    'python3 scripts/verify_consolidated_dossier.py --batch-audit dossie.json manifesto.json pacote.json pacote.zip --json --html-report cadeia-custodia.html',
    'python3 scripts/verify_consolidated_dossier.py --append-ledger hirs-livro-razao-vivo.json novo-dossie.json novo-atestado.json --json --html-report cadeia-estendida.html',
    'python3 scripts/verify_consolidated_dossier.py --verify-ledger hirs-cadeia-custodia.json --json --html-report verificacao-livro-razao.html',
  ].join('\n')

  const handleVerifyLiveCustodyLedger = async () => {
    if (!liveCustodyLedger) return
    setLiveCustodyVerifyBusy(true)
    setCustodyError('')
    try {
      const res = await verifyCustodyLedgerOffline(liveCustodyLedger, 'hirs-livro-razao-vivo.json')
      setLiveCustodyVerifyResult(res)
    } catch (err) {
      setCustodyError(err instanceof Error ? err.message : 'Falha ao verificar livro-razão vivo via WebCrypto.')
    } finally {
      setLiveCustodyVerifyBusy(false)
    }
  }

  const exportLiveCustodyLedgerJson = () => {
    if (!liveCustodyLedger) return
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    triggerDownload(
      `hirs-livro-razao-vivo-${stamp}.json`,
      JSON.stringify(liveCustodyLedger, null, 2),
      'application/json;charset=utf-8',
    )
    setCustodyStatus('Livro-razão vivo (HIAL) exportado em JSON.')
  }

  const exportLiveCustodyLedgerHtml = () => {
    if (!liveCustodyLedger) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.replace(/[:.]/g, '-')
    triggerDownload(
      `hirs-livro-razao-vivo-${stamp}.html`,
      buildPrintableCustodyLedgerHtml(liveCustodyLedger, exportedAt),
      'text/html;charset=utf-8',
    )
    setCustodyStatus('Relatório imprimível do livro-razão vivo (HIAL) exportado em HTML.')
  }

  const handleCustodyAppendBaseChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setCustodyAppendError(null)
    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      setCustodyAppendBaseRaw(parsed)
      setCustodyAppendBaseName(file.name)
    } catch {
      setCustodyAppendBaseRaw(null)
      setCustodyAppendBaseName('')
      setCustodyAppendError(`Arquivo base "${file.name}" não contém um JSON válido.`)
    }
  }

  const handleCustodyAppendArtifactsChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (!files || files.length === 0) return
    setCustodyAppendError(null)
    try {
      const parsedInputs: LocalCustodyArtifactInput[] = []
      for (const file of Array.from(files)) {
        const text = await file.text()
        const raw = JSON.parse(text)
        const rawSha = await sha256HexRawText(text)
        parsedInputs.push({ label: file.name, raw, rawFileSha256: rawSha })
      }
      setCustodyAppendArtifacts(parsedInputs)
    } catch (err) {
      setCustodyAppendArtifacts([])
      setCustodyAppendError(err instanceof Error ? err.message : 'Falha ao ler artefatos JSON para anexação.')
    }
  }

  const handleRunIncrementalAppend = async () => {
    if (!custodyAppendBaseRaw || custodyAppendArtifacts.length === 0) {
      setCustodyAppendError('Selecione o livro-razão base (JSON) e ao menos 1 novo artefato JSON.')
      return
    }
    setCustodyAppendBusy(true)
    setCustodyAppendError(null)
    try {
      const extended = await appendCustodyLedgerOffline(
        custodyAppendBaseRaw,
        custodyAppendBaseName || 'livro-razao-base.json',
        custodyAppendArtifacts,
      )
      setCustodyLedger(extended)
      setCustodyLoadedSource(null)
      setCustodyStatus(
        `Cadeia estendida de forma incremental (HIAL): ${extended.summary.total_artifacts} artefatos encadeados preservando gênesis e hashes anteriores.`,
      )
    } catch (err) {
      setCustodyAppendError(err instanceof Error ? err.message : 'Falha ao estender a cadeia de custódia.')
    } finally {
      setCustodyAppendBusy(false)
    }
  }

  // HICL — Comparação offline descritiva entre dois livros-razão de custódia. Ambos os
  // lados são verificados via WebCrypto antes da comparação; um lado reprovado bloqueia a
  // comparação. O lado A pode ser a cadeia atualmente exibida em tela.
  const readCustodyCompareFile = async (
    file: File,
    side: 'a' | 'b',
  ) => {
    const setRaw = side === 'a' ? setCustodyCompareARaw : setCustodyCompareBRaw
    const setName = side === 'a' ? setCustodyCompareAName : setCustodyCompareBName
    setCustodyCompareError(null)
    setCustodyCompareResult(null)
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      setRaw(parsed)
      setName(file.name)
    } catch {
      setRaw(null)
      setName('')
      setCustodyCompareError(`Arquivo "${file.name}" (lado ${side.toUpperCase()}) não contém um JSON válido. Comparação bloqueada.`)
    }
  }

  const handleCompareCustodyLedgers = async () => {
    setCustodyCompareError(null)
    setCustodyCompareResult(null)
    let rawA: unknown
    let labelA: string
    if (custodyCompareUseScreenA) {
      if (!custodyLedger) {
        setCustodyCompareError('Não há cadeia de custódia em tela para usar como lado A.')
        return
      }
      rawA = custodyLedger
      labelA = 'cadeia-de-custodia-em-tela.json'
    } else {
      if (custodyCompareARaw === null) {
        setCustodyCompareError('Selecione o livro-razão do lado A (JSON) ou use a cadeia em tela como lado A.')
        return
      }
      rawA = custodyCompareARaw
      labelA = custodyCompareAName || 'livro-razao-a.json'
    }
    if (custodyCompareBRaw === null) {
      setCustodyCompareError('Selecione o livro-razão do lado B (JSON).')
      return
    }
    setCustodyCompareBusy(true)
    try {
      const result = await compareCustodyLedgersOffline(
        rawA,
        labelA,
        custodyCompareBRaw,
        custodyCompareBName || 'livro-razao-b.json',
      )
      setCustodyCompareResult(result)
      if (!result.comparison_performed) {
        setCustodyCompareError(
          'Comparação bloqueada (HICL): ao menos um livro-razão foi reprovado na verificação WebCrypto. Apenas a validade de cada lado é relatada.',
        )
      }
    } catch (err) {
      setCustodyCompareError(err instanceof Error ? err.message : 'Falha ao comparar os livros-razão de custódia.')
    } finally {
      setCustodyCompareBusy(false)
    }
  }

  const clearCustodyComparison = () => {
    setCustodyCompareARaw(null)
    setCustodyCompareAName('')
    setCustodyCompareBRaw(null)
    setCustodyCompareBName('')
    setCustodyCompareUseScreenA(false)
    setCustodyCompareResult(null)
    setCustodyCompareError(null)
    if (custodyCompareAInputRef.current) custodyCompareAInputRef.current.value = ''
    if (custodyCompareBInputRef.current) custodyCompareBInputRef.current.value = ''
  }

  const exportCustodyComparisonJson = () => {
    if (!custodyCompareResult) return
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    triggerDownload(
      `hirs-comparacao-livros-razao-${stamp}.json`,
      JSON.stringify(custodyCompareResult, null, 2),
      'application/json;charset=utf-8',
    )
  }

  const exportCustodyComparisonHtml = () => {
    if (!custodyCompareResult) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    triggerDownload(
      `hirs-comparacao-livros-razao-${stamp}.html`,
      buildPrintableCustodyLedgerComparisonHtml(custodyCompareResult, exportedAt),
      'text/html;charset=utf-8',
    )
  }

  // HILC — Carregamento de livro-razão exportado como cadeia em tela, após verificação
  // WebCrypto e sem anexar artefato. Um livro-razão reprovado não altera a cadeia exibida.
  const handleCustodyLoadFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setCustodyLoadError(null)
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      setCustodyLoadRaw(parsed)
      setCustodyLoadName(file.name)
    } catch {
      setCustodyLoadRaw(null)
      setCustodyLoadName('')
      setCustodyLoadError(`Arquivo "${file.name}" não contém um JSON válido.`)
    }
  }

  const handleLoadCustodyLedgerAsChain = async () => {
    if (custodyLoadRaw === null) {
      setCustodyLoadError('Selecione um livro-razão de custódia exportado (JSON) para carregar como cadeia em tela.')
      return
    }
    const fileName = custodyLoadName || 'livro-razao-exportado.json'
    setCustodyLoadBusy(true)
    setCustodyLoadError(null)
    try {
      const loaded = await loadCustodyLedgerOffline(custodyLoadRaw, fileName)
      setCustodyLedger(loaded)
      setCustodyInputs([])
      setCustodyError('')
      setCustodyLoadedSource(fileName)
      setCustodyStatus(
        `Livro-razão "${fileName}" verificado via WebCrypto e carregado como cadeia em tela (HILC): ${loaded.summary.total_artifacts} artefato(s) encadeado(s), com entradas e hashes preservados. Os controles HIAG e a extensão incremental passam a anexar à cauda desta cadeia.`,
      )
    } catch (err) {
      setCustodyLoadError(
        err instanceof Error ? err.message : 'Falha ao carregar o livro-razão como cadeia em tela.',
      )
    } finally {
      setCustodyLoadBusy(false)
    }
  }

  const clearCustodyLoad = () => {
    setCustodyLoadRaw(null)
    setCustodyLoadName('')
    setCustodyLoadError(null)
    if (custodyLoadInputRef.current) custodyLoadInputRef.current.value = ''
  }

  const clearCustodyAppend = () => {
    setCustodyAppendBaseRaw(null)
    setCustodyAppendBaseName('')
    setCustodyAppendArtifacts([])
    setCustodyAppendError(null)
    if (custodyAppendBaseInputRef.current) custodyAppendBaseInputRef.current.value = ''
    if (custodyAppendArtifactsInputRef.current) custodyAppendArtifactsInputRef.current.value = ''
  }

  // HIUA — Anexação unificada: quando já existe uma cadeia em tela (inclusive uma cadeia
  // estendida incrementalmente pela HIAL), os controles HIAG anexam os novos artefatos à
  // cauda dessa cadeia via appendCustodyLedgerOffline, que verifica a base com WebCrypto
  // antes de anexar e preserva todas as entradas e hashes anteriores. Sem cadeia em tela,
  // a montagem inicial HIAG (ordenação determinística) é mantida sem alterações.
  const addArtifactsToCustodyChain = async (
    added: LocalCustodyArtifactInput[],
    messages: { appended: (total: number) => string; built: (total: number) => string },
  ) => {
    const currentLedger = custodyLedger
    if (currentLedger) {
      setCustodyBusy(true)
      setCustodyError('')
      try {
        const extended = await appendCustodyLedgerOffline(
          currentLedger,
          'cadeia-de-custodia-em-tela.json',
          added,
        )
        setCustodyLedger(extended)
        setCustodyInputs((previous) => [...previous, ...added])
        setCustodyStatus(messages.appended(extended.summary.total_artifacts))
      } catch (err) {
        setCustodyError(
          err instanceof Error
            ? err.message
            : 'Falha ao anexar artefatos à cadeia de custódia em tela.',
        )
      } finally {
        setCustodyBusy(false)
      }
      return
    }
    const nextInputs = [...custodyInputs, ...added]
    await rebuildCustodyChain(nextInputs, messages.built(nextInputs.length))
  }

  const rebuildCustodyChain = async (nextInputs: LocalCustodyArtifactInput[], statusMsg: string) => {
    setCustodyInputs(nextInputs)
    if (nextInputs.length === 0) {
      setCustodyLedger(null)
      setCustodyError('')
      setCustodyStatus(statusMsg)
      return
    }
    setCustodyBusy(true)
    setCustodyError('')
    try {
      const ledger = await buildCustodyLedgerOffline(nextInputs)
      setCustodyLedger(ledger)
      setCustodyStatus(statusMsg)
    } catch (err) {
      setCustodyError(err instanceof Error ? err.message : 'Falha ao montar cadeia de custódia local.')
    } finally {
      setCustodyBusy(false)
    }
  }

  const handleCustodyFilesChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (!files || files.length === 0) return
    setCustodyBusy(true)
    setCustodyError('')
    try {
      const added: LocalCustodyArtifactInput[] = []
      for (const file of Array.from(files)) {
        const text = await file.text()
        const raw = JSON.parse(text) as unknown
        const rawFileSha256 = await sha256HexRawText(text)
        added.push({ label: file.name, raw, rawFileSha256 })
      }
      await addArtifactsToCustodyChain(added, {
        appended: (total) =>
          `${added.length} arquivo(s) anexado(s) à cadeia de custódia em tela (HIUA): ${total} artefato(s) encadeado(s), preservando as entradas e os hashes anteriores.`,
        built: (total) =>
          `${added.length} arquivo(s) adicionado(s) localmente à cadeia de custódia (${total} no total).`,
      })
    } catch (err) {
      setCustodyError(err instanceof Error ? err.message : 'Não foi possível ler ou verificar um ou mais arquivos JSON.')
      setCustodyBusy(false)
    } finally {
      if (custodyFilesInputRef.current) custodyFilesInputRef.current.value = ''
    }
  }

  const handleAddLiveBundleToCustody = async () => {
    setCustodyBusy(true)
    setCustodyError('')
    try {
      const liveBundle = await fetchReproducibilityBundle()
      const text = JSON.stringify(liveBundle)
      const rawFileSha256 = await sha256HexRawText(text)
      const stamp = liveBundle.generated_at.slice(0, 19).replace(/[:T]/g, '-')
      const added: LocalCustodyArtifactInput[] = [
        {
          label: `pacote-hiab-atual-${stamp}.json`,
          raw: liveBundle,
          rawFileSha256,
        },
      ]
      await addArtifactsToCustodyChain(added, {
        appended: (total) =>
          `Pacote de reprodutibilidade atual anexado à cadeia de custódia em tela (HIUA): ${total} artefato(s) encadeado(s), preservando as entradas e os hashes anteriores.`,
        built: (total) =>
          `Pacote de reprodutibilidade atual adicionado à cadeia (${total} artefato(s)).`,
      })
    } catch (err) {
      setCustodyError(err instanceof Error ? err.message : 'Falha ao obter o pacote atual para a cadeia de custódia.')
      setCustodyBusy(false)
    }
  }

  const handleAddLiveAttestationToCustody = async (scrollToCustody = false) => {
    setCustodyBusy(true)
    setCustodyError('')
    try {
      const liveAttestation = await fetchComplianceAttestation()
      const text = JSON.stringify(liveAttestation)
      const rawFileSha256 = await sha256HexRawText(text)
      const stamp = liveAttestation.generated_at.slice(0, 19).replace(/[:T]/g, '-')
      const added: LocalCustodyArtifactInput[] = [
        {
          label: `atestado-hiat-atual-${stamp}.json`,
          raw: liveAttestation,
          rawFileSha256,
        },
      ]
      await addArtifactsToCustodyChain(added, {
        appended: (total) =>
          `Atestado de conformidade científica HIAT anexado à cadeia de custódia em tela (HIUA): ${total} artefato(s) encadeado(s), preservando as entradas e os hashes anteriores.`,
        built: (total) =>
          `Atestado de conformidade científica HIAT adicionado à cadeia (${total} artefato(s)).`,
      })
      if (scrollToCustody) {
        jumpToAnalysisSection('cadeia-custodia')
      }
    } catch (err) {
      setCustodyError(err instanceof Error ? err.message : 'Falha ao obter o atestado HIAT atual para a cadeia de custódia.')
      setCustodyBusy(false)
    }
  }

  const handleAddLiveAtlasCoverageToCustody = async (scrollToCustody = false) => {
    setCustodyBusy(true)
    setCustodyError('')
    try {
      const liveHiac = await fetchAtlasDomainCoverage()
      const text = JSON.stringify(liveHiac)
      const rawFileSha256 = await sha256HexRawText(text)
      const stamp = liveHiac.generated_at.slice(0, 19).replace(/[:T]/g, '-')
      const added: LocalCustodyArtifactInput[] = [
        {
          label: `mapa-hiac-atual-${stamp}.json`,
          raw: liveHiac,
          rawFileSha256,
        },
      ]
      await addArtifactsToCustodyChain(added, {
        appended: (total) =>
          `Mapa de cobertura ontológica HIAC anexado à cadeia de custódia em tela (HIUA): ${total} artefato(s) encadeado(s), preservando as entradas e os hashes anteriores.`,
        built: (total) =>
          `Mapa de cobertura ontológica HIAC adicionado à cadeia (${total} artefato(s)).`,
      })
      if (scrollToCustody) {
        jumpToAnalysisSection('cadeia-custodia')
      }
    } catch (err) {
      setCustodyError(err instanceof Error ? err.message : 'Falha ao obter o mapa HIAC atual para a cadeia de custódia.')
      setCustodyBusy(false)
    }
  }

  const handleAddLiveConsentGovernanceToCustody = async () => {
    setCustodyBusy(true)
    setCustodyError('')
    try {
      const liveHicg = await fetchConsentGovernanceAudit()
      const text = JSON.stringify(liveHicg)
      const rawFileSha256 = await sha256HexRawText(text)
      const stamp = liveHicg.generated_at.slice(0, 19).replace(/[:T]/g, '-')
      const added: LocalCustodyArtifactInput[] = [
        {
          label: `governanca-hicg-${stamp}.json`,
          raw: liveHicg,
          rawFileSha256,
        },
      ]
      await addArtifactsToCustodyChain(added, {
        appended: (total) => `Auditoria HICG anexada à cadeia de custódia (HIUA): ${total} artefato(s) encadeado(s).`,
        built: (total) => `Auditoria HICG adicionada à cadeia (${total} artefato(s)).`,
      })
    } catch (err) {
      setCustodyError(err instanceof Error ? err.message : 'Falha ao obter a auditoria HICG atual para a cadeia de custódia.')
      setCustodyBusy(false)
    }
  }

  const handleAddLiveStructuralIntegrityToCustody = async () => {
    setCustodyBusy(true)
    setCustodyError('')
    try {
      const liveHisi = await fetchStructuralIntegrityAudit()
      const text = JSON.stringify(liveHisi)
      const rawFileSha256 = await sha256HexRawText(text)
      const stamp = liveHisi.generated_at.slice(0, 19).replace(/[:T]/g, '-')
      const added: LocalCustodyArtifactInput[] = [
        {
          label: `integridade-hisi-${stamp}.json`,
          raw: liveHisi,
          rawFileSha256,
        },
      ]
      await addArtifactsToCustodyChain(added, {
        appended: (total) => `Auditoria HISI anexada à cadeia de custódia (HIUA): ${total} artefato(s) encadeado(s).`,
        built: (total) => `Auditoria HISI adicionada à cadeia (${total} artefato(s)).`,
      })
    } catch (err) {
      setCustodyError(err instanceof Error ? err.message : 'Falha ao obter a auditoria HISI atual para a cadeia de custódia.')
      setCustodyBusy(false)
    }
  }

  const handleReconcileLiveKit = async () => {
    setReconciliationBusy(true)
    setReconciliationError('')
    setReconciliationStatus('')
    try {
      const [liveBundle, liveHiac, liveHicg, liveHisi] = await Promise.all([
        fetchReproducibilityBundle(),
        fetchAtlasDomainCoverage(),
        fetchConsentGovernanceAudit(),
        fetchStructuralIntegrityAudit(),
      ])
      const liveDossier = liveBundle.consolidated_dossier
      const liveManifest = liveBundle.manifest
      const liveAttestation = liveBundle.compliance_attestation ?? (await fetchComplianceAttestation())

      const baseItems: LocalCustodyArtifactInput[] = [
        { label: 'dossie-hicp-vivo.json', raw: liveDossier, rawFileSha256: await sha256HexRawText(JSON.stringify(liveDossier)) },
        { label: 'manifesto-hiae-vivo.json', raw: liveManifest, rawFileSha256: await sha256HexRawText(JSON.stringify(liveManifest)) },
        { label: 'pacote-hiab-vivo.json', raw: liveBundle, rawFileSha256: await sha256HexRawText(JSON.stringify(liveBundle)) },
        { label: 'atestado-hiat-vivo.json', raw: liveAttestation, rawFileSha256: await sha256HexRawText(JSON.stringify(liveAttestation)) },
        { label: 'cobertura-hiac-vivo.json', raw: liveHiac, rawFileSha256: await sha256HexRawText(JSON.stringify(liveHiac)) },
        { label: 'governanca-hicg-viva.json', raw: liveHicg, rawFileSha256: await sha256HexRawText(JSON.stringify(liveHicg)) },
        { label: 'integridade-hisi-viva.json', raw: liveHisi, rawFileSha256: await sha256HexRawText(JSON.stringify(liveHisi)) },
      ]
      const kitLedger = await buildCustodyLedgerOffline(baseItems)
      const reconcileInputs: LocalReconciliationArtifactInput[] = [
        ...baseItems.map((item) => ({ label: item.label, raw: item.raw })),
        { label: 'cadeia-hiag-viva.json', raw: kitLedger },
      ]
      const report = await reconcileArtifactsOffline(reconcileInputs)
      setReconciliationReport(report)
      setReconciliationSourceLabel('Kit vivo completo (HICP + HIAE + HIAB + HIAT + HIAC + HICG + HISI + HIAG)')
      setReconciliationStatus(
        report.reconciliation_valid
          ? `Reconciliação concluída via WebCrypto: ${report.summary.valid_artifacts}/${report.summary.total_artifacts} artefatos válidos e ${report.summary.reconciled_anchors} âncoras SHA-256 conciliadas.`
          : `Reconciliação concluída com divergências (${report.errors.length} achado(s)).`,
      )
    } catch (err) {
      setReconciliationError(err instanceof Error ? err.message : 'Falha ao reconciliar o kit vivo de artefatos.')
    } finally {
      setReconciliationBusy(false)
    }
  }

  const handleReconcileLocalFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : []
    if (files.length === 0) return
    if (files.length < 2) {
      setReconciliationError('Selecione pelo menos 2 arquivos JSON de artefatos HIRS Ultra para reconciliação cruzada.')
      return
    }
    setReconciliationBusy(true)
    setReconciliationError('')
    setReconciliationStatus('')
    try {
      const inputs: LocalReconciliationArtifactInput[] = []
      for (const file of files) {
        const text = await file.text()
        inputs.push({ label: file.name, raw: JSON.parse(text) })
      }
      const report = await reconcileArtifactsOffline(inputs)
      setReconciliationReport(report)
      setReconciliationSourceLabel(files.map((f) => f.name).join(', '))
      setReconciliationStatus(
        report.reconciliation_valid
          ? `Reconciliação local concluída: ${report.summary.valid_artifacts}/${report.summary.total_artifacts} artefatos válidos, ${report.summary.reconciled_anchors} âncoras conciliadas.`
          : `Reconciliação local concluída com divergências (${report.errors.length} achado(s)).`,
      )
    } catch (err) {
      setReconciliationError(err instanceof Error ? err.message : 'Falha ao ler ou reconciliar os arquivos JSON selecionados.')
    } finally {
      setReconciliationBusy(false)
    }
  }
  async function handleCatalogAuditFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setCatalogAuditBusy(true)
    setCatalogAuditError(null)
    setCatalogAuditStatus(null)
    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      const result = await verifyCatalogAuditOffline(parsed, file.name)
      setCatalogAuditVer(result)
      setCatalogAuditRaw(parsed)
      setCatalogAuditFileName(file.name)
      setCatalogAuditStatus(
        result.catalog_audit_valid
          ? `Auditoria de catálogo verificada offline via WebCrypto (audit_sha256 ${result.recomputed_audit_sha256.slice(0, 12)}…).`
          : 'Divergência criptográfica ou estrutural detectada na auditoria de catálogo.',
      )
    } catch (err) {
      setCatalogAuditVer(null)
      setCatalogAuditRaw(null)
      setCatalogAuditFileName('')
      setCatalogAuditError(err instanceof Error ? err.message : 'Falha ao verificar auditoria de catálogo.')
    } finally {
      setCatalogAuditBusy(false)
    }
  }

  async function handleAppendCatalogAuditToCustody() {
    if (!catalogAuditVer || catalogAuditRaw === null) return
    setCustodyBusy(true)
    setCustodyError('')
    try {
      const text = JSON.stringify(catalogAuditRaw)
      const rawFileSha256 = await sha256HexRawText(text)
      const label = catalogAuditFileName || `auditoria-catalogo-${catalogAuditVer.recomputed_audit_sha256.slice(0, 12)}.json`
      await addArtifactsToCustodyChain(
        [{ label, raw: catalogAuditRaw, rawFileSha256 }],
        {
          appended: (total) =>
            `Auditoria de catálogo (${catalogAuditVer.detected_schema}) anexada à cadeia de custódia (HIUA): ${total} artefato(s) encadeado(s).`,
          built: (total) =>
            `Auditoria de catálogo (${catalogAuditVer.detected_schema}) adicionada à cadeia (${total} artefato(s)).`,
        },
      )
      setCatalogAuditStatus('Auditoria de catálogo anexada à cadeia de custódia HIAG.')
      jumpToAnalysisSection('cadeia-custodia')
    } catch (err) {
      setCustodyError(err instanceof Error ? err.message : 'Falha ao anexar auditoria de catálogo à cadeia.')
      setCustodyBusy(false)
    }
  }

  function exportCatalogAuditVerificationJson() {
    if (!catalogAuditVer) return
    const blob = new Blob([JSON.stringify(catalogAuditVer, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `hirs-verificacao-auditoria-catalogo-${catalogAuditVer.recomputed_audit_sha256.slice(0, 12)}.json`
    link.click()
    URL.revokeObjectURL(url)
    setCatalogAuditStatus('Relatório JSON de verificação de catálogo exportado.')
  }

  function exportCatalogAuditVerificationHtml() {
    if (!catalogAuditVer) return
    const html = buildPrintableCatalogAuditVerificationHtml(catalogAuditVer)
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `hirs-verificacao-auditoria-catalogo-${catalogAuditVer.recomputed_audit_sha256.slice(0, 12)}.html`
    link.click()
    URL.revokeObjectURL(url)
    setCatalogAuditStatus('Relatório HTML autocontido de verificação de catálogo exportado.')
  }

  function exportCatalogAuditVerificationCsv() {
    if (!catalogAuditVer) return
    const csv = buildCatalogAuditVerificationCsv(catalogAuditVer)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `hirs-verificacao-auditoria-catalogo-${catalogAuditVer.recomputed_audit_sha256.slice(0, 12)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    setCatalogAuditStatus('Relatório CSV descritivo de verificação de catálogo exportado.')
  }


  const clearReconciliation = () => {
    setReconciliationReport(null)
    setReconciliationSourceLabel('')
    setReconciliationError('')
    setReconciliationStatus('Reconciliação em tela limpa.')
    if (reconciliationInputRef.current) reconciliationInputRef.current.value = ''
  }

  const exportReconciliationJson = () => {
    if (!reconciliationReport) return
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    const blob = new Blob([JSON.stringify(reconciliationReport, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `hirs-reconciliacao-proveniencia-${stamp}.json`
    link.click()
    URL.revokeObjectURL(url)
    setReconciliationStatus(`Relatório de reconciliação JSON exportado (reconciliation_sha256 ${reconciliationReport.reconciliation_sha256.slice(0, 12)}…).`)
  }

  const exportReconciliationHtml = () => {
    if (!reconciliationReport) return
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    const htmlDoc = buildPrintableProvenanceReconciliationHtml(
      reconciliationReport,
      reconciliationSourceLabel || 'artefatos-locais',
    )
    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `hirs-reconciliacao-proveniencia-${stamp}.html`
    link.click()
    URL.revokeObjectURL(url)
    setReconciliationStatus(`Relatório HTML imprimível de reconciliação exportado (reconciliation_sha256 ${reconciliationReport.reconciliation_sha256.slice(0, 12)}…).`)
  }

  const copyReconciliationCliCommand = async () => {
    try {
      await navigator.clipboard.writeText(HIRP_CLI_COMMAND)
      setReconciliationStatus('Comandos CLI de reconciliação offline copiados.')
    } catch {
      setReconciliationStatus('Não foi possível acessar a área de transferência; copie o comando CLI diretamente do bloco exibido.')
    }
  }

  const copyCanonicalDigest = async (
    label: string,
    digest: string,
    onStatus: (message: string) => void,
  ) => {
    try {
      await navigator.clipboard.writeText(digest)
      onStatus(`Digest ${label} copiado (${digest.slice(0, 12)}…).`)
    } catch {
      onStatus(`Não foi possível acessar a área de transferência; copie o digest ${label} diretamente do campo exibido.`)
    }
  }

  const jumpToAnalysisSection = (sectionId: string) => {
    setTargetSection(sectionId)
    try {
      const nextHash = sectionId ? `#analise?secao=${encodeURIComponent(sectionId)}` : '#analise'
      window.history.replaceState(null, '', nextHash)
    } catch {
      // Ambientes sem suporte a replaceState mantêm a navegação local sem falha.
    }
    const targetEl = document.getElementById(sectionId || 'analysis-page-title')
    targetEl?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    targetEl?.focus()
  }

  const analysisSectionLinks = useMemo(() => {
    const items: Array<{
      id: string
      label: string
      group: 'cobertura' | 'dominios' | 'integridade'
      available: boolean
    }> = [
      { id: '', label: 'Cobertura descritiva', group: 'cobertura', available: true },
      { id: 'auditoria-longitudinal', label: 'Auditoria longitudinal', group: 'cobertura', available: Boolean(timeline) },
      { id: 'auditoria-proveniencia', label: 'Proveniência e reprodutibilidade', group: 'cobertura', available: Boolean(provenanceAudit) },
      { id: 'prontidao-multimetodo', label: 'Prontidão multimétodo', group: 'cobertura', available: Boolean(readinessAudit) },
      { id: 'cobertura-operacional', label: 'Cobertura operacional', group: 'cobertura', available: Boolean(operationalCoverage) },
      { id: 'calibracao-multimetodo', label: 'Calibração multimétodo', group: 'cobertura', available: Boolean(multimethodCalibration) },
      { id: 'avaliacoes-externas', label: 'Avaliações externas', group: 'dominios', available: Boolean(externalAssessmentsAudit) },
      { id: 'planos-investigacao', label: 'Planos e sessões', group: 'dominios', available: Boolean(investigationPlansAudit) },
      { id: 'fontes-digitais', label: 'Fontes digitais', group: 'dominios', available: Boolean(digitalSourcesAudit) },
      { id: 'registros-pessoais', label: 'Registros pessoais', group: 'dominios', available: Boolean(personalEntriesAudit) },
      { id: 'dossie-consolidado', label: 'Dossiê consolidado', group: 'dominios', available: Boolean(consolidatedDossier) },
      { id: 'governanca-consentimento', label: 'Governança e consentimento', group: 'dominios', available: Boolean(consentGovernanceAudit) },
      { id: 'integridade-estrutural', label: 'Integridade estrutural', group: 'integridade', available: Boolean(structuralIntegrityAudit) },
      { id: 'cobertura-atlas-dominios', label: 'Cobertura Atlas ↔ 12 domínios', group: 'cobertura', available: Boolean(atlasDomainCoverage) },
      { id: 'pacote-arquivavel', label: 'Pacote arquivável', group: 'integridade', available: Boolean(archivalManifest) },
      { id: 'comparador-snapshots', label: 'Comparador de snapshots', group: 'integridade', available: Boolean(consolidatedDossier || archivalManifest) },
      { id: 'serie-snapshots', label: 'Série de snapshots', group: 'integridade', available: Boolean(consolidatedDossier || archivalManifest) },
      { id: 'pacote-reprodutibilidade', label: 'Pacote de reprodutibilidade', group: 'integridade', available: Boolean(reproBundle) },
      { id: 'cadeia-custodia', label: 'Cadeia de custódia', group: 'integridade', available: Boolean(reproBundle || archivalManifest || consolidatedDossier) },
      { id: 'conformidade-cientifica', label: 'Conformidade científica', group: 'integridade', available: Boolean(complianceAttestation) },
      { id: 'reconciliacao-proveniencia', label: 'Reconciliação de proveniência', group: 'integridade', available: Boolean(reproBundle || archivalManifest || consolidatedDossier || complianceAttestation || atlasDomainCoverage) },
      { id: 'auditoria-catalogos', label: 'Auditoria de catálogos (offline)', group: 'integridade', available: true },
    ]
    return items.filter((item) => item.available)
  }, [
    timeline, provenanceAudit, readinessAudit, operationalCoverage, multimethodCalibration,
    externalAssessmentsAudit, investigationPlansAudit, digitalSourcesAudit, personalEntriesAudit,
    consolidatedDossier, consentGovernanceAudit, structuralIntegrityAudit, atlasDomainCoverage,
    archivalManifest, reproBundle, complianceAttestation,
  ])

  const currentAnalysisSectionIndex = analysisSectionLinks.findIndex((item) => item.id === targetSection)

  const filteredAnalysisSectionLinks = useMemo(() => {
    const query = sectionSearch.trim().toLocaleLowerCase('pt-BR')
    return analysisSectionLinks.filter((item) => {
      if (sectionGroupFilter !== 'todas' && item.group !== sectionGroupFilter) return false
      if (!query) return true
      return (
        item.label.toLocaleLowerCase('pt-BR').includes(query)
        || item.id.toLocaleLowerCase('pt-BR').includes(query)
      )
    })
  }, [analysisSectionLinks, sectionGroupFilter, sectionSearch])

  const filteredCustodyEntries = useMemo(() => {
    if (!custodyLedger) return []
    const query = custodySearch.trim().toLocaleLowerCase('pt-BR')
    return custodyLedger.entries.filter((entry) => {
      if (custodyKindFilter !== 'todos' && entry.artifact_kind !== custodyKindFilter) return false
      if (custodyValidityFilter === 'validos' && !entry.valid) return false
      if (custodyValidityFilter === 'invalidos' && entry.valid) return false
      if (!query) return true
      return (
        entry.artifact_label.toLocaleLowerCase('pt-BR').includes(query)
        || entry.detected_schema.toLocaleLowerCase('pt-BR').includes(query)
        || entry.canonical_sha256.toLocaleLowerCase('pt-BR').includes(query)
        || entry.entry_sha256.toLocaleLowerCase('pt-BR').includes(query)
        || entry.prev_entry_sha256.toLocaleLowerCase('pt-BR').includes(query)
      )
    })
  }, [custodyLedger, custodyKindFilter, custodyValidityFilter, custodySearch])

  const filteredComplianceInvariants = useMemo(() => {
    if (!complianceAttestation) return []
    return complianceAttestation.invariants.filter((inv) => {
      if (attestationStatusFilter !== 'todos' && inv.status !== attestationStatusFilter) return false
      if (attestationRequiredOnly && !inv.required) return false
      return true
    })
  }, [complianceAttestation, attestationStatusFilter, attestationRequiredOnly])

  const clearCustodyChain = (startNewChain = false) => {
    setCustodyInputs([])
    setCustodyLedger(null)
    setCustodyError('')
    setCustodyStatus(
      startNewChain
        ? 'Nova cadeia de custódia iniciada (HIUA). O próximo artefato adicionado pelos controles HIAG formará uma nova gênesis.'
        : 'Cadeia de custódia local limpa.',
    )
    setCustodyLoadedSource(null)
    setCustodyKindFilter('todos')
    setCustodyValidityFilter('todos')
    setCustodySearch('')
    if (custodyFilesInputRef.current) custodyFilesInputRef.current.value = ''
  }

  const exportCustodyLedgerJson = () => {
    if (!custodyLedger) return
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    triggerDownload(
      `hirs-cadeia-custodia-${stamp}.json`,
      JSON.stringify(custodyLedger, null, 2),
      'application/json;charset=utf-8',
    )
    setCustodyStatus('Cadeia de custódia exportada em JSON (hirs-ultra.analysis.custody-ledger/v1).')
  }

  const exportCustodyLedgerHtml = () => {
    if (!custodyLedger) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    triggerDownload(
      `hirs-cadeia-custodia-${stamp}.html`,
      buildPrintableCustodyLedgerHtml(custodyLedger, exportedAt),
      'text/html;charset=utf-8',
    )
    setCustodyStatus('Relatório imprimível da cadeia de custódia exportado em HTML offline.')
  }

  const handleCustodyLedgerVerifyFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setCustodyVerifyBusy(true)
    setCustodyVerifyError('')
    setCustodyVerifyResult(null)
    try {
      const text = await file.text()
      const raw = JSON.parse(text) as unknown
      const res = await verifyCustodyLedgerOffline(raw, file.name)
      setCustodyVerifyResult(res)
    } catch (err) {
      setCustodyVerifyError(err instanceof Error ? err.message : 'Falha ao verificar livro-razão de custódia.')
    } finally {
      setCustodyVerifyBusy(false)
    }
  }

  const clearCustodyLedgerVerification = () => {
    setCustodyVerifyResult(null)
    setCustodyVerifyError('')
    if (custodyVerifyInputRef.current) custodyVerifyInputRef.current.value = ''
  }

  const copyCustodyCliCommand = async () => {
    try {
      await navigator.clipboard.writeText(HIAG_CLI_COMMAND)
      setCustodyStatus('Comandos CLI da cadeia de custódia copiados.')
    } catch {
      setCustodyStatus('Copie os comandos CLI diretamente do bloco de código acima.')
    }
  }

  const HIAB_CLI_COMMAND = [
    'python3 scripts/verify_consolidated_dossier.py --verify-bundle hirs-pacote-reprodutibilidade.json --json --html-report relatorio-pacote.html',
    'python3 scripts/verify_consolidated_dossier.py --export-zip hirs-pacote-reprodutibilidade.json hirs-pacote-reprodutibilidade.zip',
    'python3 scripts/verify_consolidated_dossier.py --verify-zip hirs-pacote-reprodutibilidade.zip --json',
  ].join('\n')

  const filteredReproSchemas = useMemo(() => {
    if (!reproBundle) return []
    if (reproCategoryFilter === 'todos') return reproBundle.schema_registry
    return reproBundle.schema_registry.filter((entry) => entry.category === reproCategoryFilter)
  }, [reproBundle, reproCategoryFilter])

  const exportReproducibilityBundleJson = () => {
    if (!reproBundle) return
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    triggerDownload(
      `hirs-pacote-reprodutibilidade-${stamp}.json`,
      JSON.stringify(reproBundle, null, 2),
      'application/json;charset=utf-8',
    )
    setReproStatus('Pacote de reprodutibilidade exportado em JSON (hirs-ultra.analysis.reproducibility-bundle/v1).')
  }

  const exportReproducibilityBundleHtml = () => {
    if (!reproBundle) return
    const exportedAt = new Date().toISOString()
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-')
    triggerDownload(
      `hirs-pacote-reprodutibilidade-${stamp}.html`,
      buildPrintableReproducibilityBundleHtml(reproBundle, exportedAt),
      'text/html;charset=utf-8',
    )
    setReproStatus('Relatório imprimível offline do pacote exportado em HTML.')
  }

  const copyReproducibilityCliCommand = async () => {
    try {
      await navigator.clipboard.writeText(HIAB_CLI_COMMAND)
      setReproStatus('Comandos CLI offline do pacote HIAB copiados.')
    } catch {
      setReproStatus('Não foi possível acessar a área de transferência; copie os comandos diretamente do bloco acima.')
    }
  }

  const handleReproducibilityBundleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setReproVerifyBusy(true)
    setReproVerifyError('')
    setReproVerifyResult(null)
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      const result = await verifyReproducibilityBundleOffline(parsed, file.name)
      setReproVerifyResult(result)
      setReproStatus(
        result.valid
          ? `Verificação local WebCrypto aprovada para "${file.name}".`
          : `Falha de integridade detectada por WebCrypto em "${file.name}".`,
      )
    } catch (failure: unknown) {
      setReproVerifyError(
        failure instanceof Error ? failure.message : 'Falha ao ler ou verificar o arquivo JSON do pacote.',
      )
    } finally {
      setReproVerifyBusy(false)
    }
  }

  const clearReproducibilityBundleVerification = () => {
    setReproVerifyResult(null)
    setReproVerifyError('')
    setReproStatus('Verificação local de pacote limpa.')
    if (reproInputRef.current) reproInputRef.current.value = ''
  }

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
          <div className="section-jump-toolbar" data-testid="analysis-section-toolbar">
            <div className="section-jump-groups" role="group" aria-label="Filtrar grupo de seções da análise">
              {([
                { id: 'todas', label: 'Todas' },
                { id: 'cobertura', label: 'Cobertura e métodos' },
                { id: 'dominios', label: 'Domínios e registros' },
                { id: 'integridade', label: 'Integridade e custódia' },
              ] as const).map((group) => (
                <button
                  key={group.id}
                  type="button"
                  className="section-jump-chip"
                  data-testid={`analysis-section-group-${group.id}`}
                  aria-pressed={sectionGroupFilter === group.id}
                  onClick={() => setSectionGroupFilter(group.id)}
                >
                  {group.label}
                </button>
              ))}
            </div>
            <div className="section-jump-search-row">
              <input
                type="search"
                className="section-jump-search-input"
                data-testid="analysis-section-search"
                aria-label="Filtrar seções da análise"
                placeholder="Filtrar seções (ex.: custódia, dossiê, snapshots…)"
                value={sectionSearch}
                onChange={(event) => setSectionSearch(event.target.value)}
              />
              {(sectionGroupFilter !== 'todas' || sectionSearch.trim() !== '') && (
                <button
                  type="button"
                  className="button secondary"
                  data-testid="analysis-section-clear"
                  onClick={() => {
                    setSectionGroupFilter('todas')
                    setSectionSearch('')
                  }}
                >
                  Limpar filtro
                </button>
              )}
              <span className="muted small" data-testid="analysis-section-count" role="status">
                {filteredAnalysisSectionLinks.length} de {analysisSectionLinks.length} seções
              </span>
            </div>
          </div>
          <div className="analysis-section-compact" role="group" aria-label="Ir diretamente para uma seção da análise" data-testid="analysis-section-compact">
            <label className="analysis-section-compact-label">
              Ir para a seção
              <select
                data-testid="analysis-section-select"
                value={analysisSectionLinks.some((item) => item.id === targetSection) ? targetSection : ''}
                onChange={(event) => jumpToAnalysisSection(event.target.value)}
              >
                {analysisSectionLinks.map((item) => (
                  <option key={item.id || 'cobertura-descritiva'} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
            <div className="analysis-section-step">
              <button
                type="button"
                className="button secondary"
                data-testid="analysis-section-prev"
                disabled={currentAnalysisSectionIndex <= 0}
                onClick={() => jumpToAnalysisSection(analysisSectionLinks[currentAnalysisSectionIndex - 1].id)}
              >
                Seção anterior
              </button>
              <button
                type="button"
                className="button secondary"
                data-testid="analysis-section-next"
                disabled={currentAnalysisSectionIndex < 0 || currentAnalysisSectionIndex >= analysisSectionLinks.length - 1}
                onClick={() => jumpToAnalysisSection(analysisSectionLinks[currentAnalysisSectionIndex + 1].id)}
              >
                Próxima seção
              </button>
            </div>
            <p className="muted small analysis-section-position" role="status" data-testid="analysis-section-position">
              {currentAnalysisSectionIndex >= 0
                ? 'Seção ' + (currentAnalysisSectionIndex + 1) + ' de ' + analysisSectionLinks.length + ': ' + analysisSectionLinks[currentAnalysisSectionIndex].label
                : 'Seção indicada no endereço não está disponível nesta visão.'}
            </p>
          </div>
          <details
            ref={sectionListRef}
            className="section-jump-disclosure"
            data-testid="analysis-section-list-disclosure"
            open={sectionListOpen || sectionGroupFilter !== 'todas' || sectionSearch.trim() !== ''}
            onToggle={(event) => {
              const isOpen = event.currentTarget.open
              if (sectionGroupFilter === 'todas' && sectionSearch.trim() === '' && isOpen !== sectionListOpen) setSectionListOpen(isOpen)
            }}
          >
            <summary data-testid="analysis-section-list-summary">
              Lista de seções ({filteredAnalysisSectionLinks.length} de {analysisSectionLinks.length})
            </summary>
          <nav className="section-jump-nav" aria-label="Seções da análise descritiva">
            {filteredAnalysisSectionLinks.map((item) => {
              const active = targetSection === item.id
              return (
                <a
                  key={item.id || 'cobertura-descritiva'}
                  className={active ? 'section-jump-link active' : 'section-jump-link'}
                  href={item.id ? `#analise?secao=${item.id}` : '#analise'}
                  aria-current={active ? 'location' : undefined}
                  onClick={(e) => {
                    e.preventDefault()
                    jumpToAnalysisSection(item.id)
                  }}
                >
                  {item.label}
                </a>
              )
            })}
            {filteredAnalysisSectionLinks.length === 0 && (
              <p className="muted small" role="status">Nenhuma seção corresponde ao filtro informado.</p>
            )}
          </nav>
          </details>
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

          {timeline && (
            <section className="section-card" id="auditoria-longitudinal" tabIndex={-1} aria-labelledby="longitudinal-audit-title" aria-describedby="longitudinal-audit-note">
              <h2 id="longitudinal-audit-title">Auditoria longitudinal e multimétodo das observações</h2>
              <p className="muted small">
                Visão por observação vinculada na revisão atual do Atlas (<code>/api/personal/evidence/timeline</code>), sincronizada com os filtros acima.
              </p>

              <div className="filters longitudinal-date-filters" role="group" aria-label="Filtro de intervalo de datas da linha do tempo">
                <label>De (data inicial)
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(event) => setDateFrom(event.target.value)}
                  />
                </label>
                <label>Até (data final)
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(event) => setDateTo(event.target.value)}
                  />
                </label>
                {(dateFrom || dateTo) && (
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => { setDateFrom(''); setDateTo('') }}
                  >
                    Limpar datas
                  </button>
                )}
              </div>

              {invalidDateRange && (
                <div className="alert" role="alert">
                  Intervalo de datas inválido na linha do tempo: a data inicial ({shortDate(dateFrom)}) é posterior à data final ({shortDate(dateTo)}). Ajuste as datas ou limpe o filtro.
                </div>
              )}

              <dl className="summary longitudinal-summary">
                <dt>Observações vinculadas no recorte</dt>
                <dd>{longitudinalSummary.observations}</dd>
                <dt>Fontes distintas no recorte</dt>
                <dd>{longitudinalSummary.distinctSources}</dd>
                <dt>Datas distintas de observação</dt>
                <dd>{longitudinalSummary.distinctDates}</dd>
                <dt>Observações sem contexto declarado</dt>
                <dd>{longitudinalSummary.missingContext}</dd>
              </dl>

              {byResultKind.length > 0 && (
                <figure className="chart-card" aria-labelledby="chart-result-kind-title" aria-describedby="chart-result-kind-note">
                  <figcaption><h3 id="chart-result-kind-title">Tipo de registro por proveniência declarada</h3></figcaption>
                  <ul className="chart-bars">
                    {byResultKind.map((entry) => {
                      const activeBar = resultKindFilter === entry.kind
                      return (
                        <li key={entry.kind}>
                          <button
                            type="button"
                            className="chart-bar-button"
                            aria-pressed={activeBar}
                            onClick={() => toggleResultKind(entry.kind)}
                          >
                            <span className="chart-bar-label">
                              {entry.label}
                              {activeBar && <span className="chart-bar-active-tag">Filtrado</span>}
                            </span>
                            <svg className="coverage-chart" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                              <rect x="0" y="0" width="100" height="8" fill="var(--line)" rx="1.5" />
                              <rect x="0" y="0" width={(entry.observations / Math.max(1, longitudinalSummary.observations)) * 100} height="8" className="bar-accent" rx="1.5" />
                            </svg>
                            <span className="chart-count">{entry.observations} de {longitudinalSummary.observations} {longitudinalSummary.observations === 1 ? 'observação' : 'observações'}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  <p id="chart-result-kind-note" className="muted small">{RESULT_KIND_NON_HIERARCHY_NOTE}</p>
                </figure>
              )}

              {repetitionAudit.length > 0 && (
                <div className="longitudinal-subsection">
                  <h3>Auditoria de repetições e ocasiões por elemento</h3>
                  <p className="muted small">
                    Ordem estritamente alfabética (sem ranking ou escore). O marco descritivo de 3+ ocasiões distintas registra apenas cobertura temporal de coleta; não indica estabilidade, mudança ou significância clínica.
                  </p>
                  <div className="matrix-scroll" role="region" aria-label="Auditoria descritiva de repetições por elemento" tabIndex={0}>
                    <table className="repetition-table">
                      <caption>Contagens descritivas de ocasiões, fontes e intervalo observado por elemento (ordem alfabética)</caption>
                      <thead>
                        <tr>
                          <th scope="col">Elemento do Atlas</th>
                          <th scope="col">Ocasiões distintas</th>
                          <th scope="col">Observações</th>
                          <th scope="col">Fontes distintas</th>
                          <th scope="col">Sem contexto</th>
                          <th scope="col">Intervalo observado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {repetitionAudit.map((row) => (
                          <tr key={row.nodeId}>
                            <th scope="row">
                              <a href={atlasHref(row.nodeId)}>{row.label}</a>
                            </th>
                            <td className="matrix-num">
                              <span className="occasion-tag">{row.distinctDates} · {row.occasionBand}</span>
                            </td>
                            <td className="matrix-num">{row.observations}</td>
                            <td className="matrix-num">{row.distinctSources}</td>
                            <td className="matrix-num">{row.missingContext}</td>
                            <td className="matrix-num">{row.spanDays === 0 ? 'Mesma data (0 dias)' : `${row.spanDays} ${row.spanDays === 1 ? 'dia' : 'dias'}`}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {declaredContextEpisodes.length > 0 && (
                <div
                  className="longitudinal-subsection"
                  id="episodios-declarados"
                  aria-labelledby="context-episodes-title"
                  aria-describedby="context-episodes-note"
                >
                  <h3 id="context-episodes-title">Episódios declarados por elemento e contexto</h3>
                  <p className="muted small">
                    Ordem estritamente alfabética por elemento e contexto declarado (sem ranking ou escore).
                  </p>
                  <div className="matrix-scroll" role="region" aria-label="Episódios declarados por elemento e contexto" tabIndex={0}>
                    <table className="repetition-table">
                      <caption>Contagens descritivas de vínculos relacionados, contrários e inconclusivos por elemento e contexto declarado</caption>
                      <thead>
                        <tr>
                          <th scope="col">Elemento do Atlas</th>
                          <th scope="col">Contexto declarado</th>
                          <th scope="col">Relacionadas</th>
                          <th scope="col">Contrárias</th>
                          <th scope="col">Inconclusivas</th>
                          <th scope="col">Métodos distintos</th>
                          <th scope="col">Datas distintas</th>
                          <th scope="col">Situação descritiva</th>
                        </tr>
                      </thead>
                      <tbody>
                        {declaredContextEpisodes.map((ep) => (
                          <tr key={ep.key}>
                            <th scope="row">
                              <a href={atlasHref(ep.nodeId)}>{ep.label}</a>
                            </th>
                            <td>{ep.contextLabel}</td>
                            <td className="matrix-num">{ep.related}</td>
                            <td className="matrix-num">{ep.contrary}</td>
                            <td className="matrix-num">{ep.inconclusive}</td>
                            <td className="matrix-num">{ep.distinctMethods}</td>
                            <td className="matrix-num">{ep.distinctDates}</td>
                            <td>
                              {ep.hasDeclaredCoexistence ? (
                                <span className="direction-badge direction-coexistence">
                                  Coexistência declarada de vínculos relacionados e contrários
                                </span>
                              ) : ep.contrary > 0 ? (
                                'Vínculos contrários declarados'
                              ) : ep.related > 0 && ep.inconclusive > 0 ? (
                                'Vínculos relacionados e inconclusivos declarados'
                              ) : ep.related > 0 ? (
                                'Sem discordância declarada neste contexto'
                              ) : (
                                'Apenas vínculos inconclusivos declarados'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p id="context-episodes-note" className="muted small">{CONTEXT_EPISODES_ABSTENTION_NOTE}</p>
                </div>
              )}

              <div className="longitudinal-subsection">
                <h3>Linha do tempo descritiva das observações</h3>
                {filteredTimelineEntries.length === 0 ? (
                  <p role="status">Nenhuma observação vinculada corresponde aos filtros atuais.</p>
                ) : (
                  <>
                    <ol className="timeline-list">
                      {(showAllTimeline ? filteredTimelineEntries : filteredTimelineEntries.slice(0, 25)).map((entry) => {
                        const nodeLabel = nodeLabels.get(`${entry.node_id}:${entry.node_revision}`) ?? entry.node_id
                        const dateOrigin = observationDateOrigin(entry.observed_at) || NO_DATE_ORIGIN
                        return (
                          <li key={entry.link_id} className="timeline-entry">
                            <div className="timeline-entry-head">
                              <a href={atlasHref(entry.node_id)} className="timeline-node-link">{nodeLabel}</a>
                              <span className={`direction-badge direction-${entry.direction}`}>
                                {directionBadgeLabels[entry.direction] ?? entry.direction}
                              </span>
                            </div>
                            <p className="timeline-meta">
                              <span><strong>Data:</strong> {shortDate(entry.observed_at)} ({dateOrigin})</span>
                              <span><strong>Método:</strong> {methodLabel(entry.method)}</span>
                              <span><strong>Tipo:</strong> {resultKindLabel(entry.result_kind)}</span>
                              <span><strong>Contexto:</strong> {entry.context ?? 'Sem contexto declarado'}</span>
                            </p>
                            <p className="muted small timeline-provenance">
                              Registro: {entry.evidence} · Fonte {entry.source_id.slice(0, 8)} · Vinculada em {shortDate(entry.linked_at)} · Revisão {entry.node_revision}
                            </p>
                          </li>
                        )
                      })}
                    </ol>
                    {filteredTimelineEntries.length > 25 && (
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() => setShowAllTimeline((prev) => !prev)}
                      >
                        {showAllTimeline
                          ? 'Recolher linha do tempo para as 25 mais recentes'
                          : `Mostrar todas as ${filteredTimelineEntries.length} observações`}
                      </button>
                    )}
                  </>
                )}
              </div>

              <div className="analysis-export-bar" role="group" aria-label="Exportação descritiva da linha do tempo">
                <button type="button" className="button secondary" onClick={exportTimelineJson} disabled={filteredTimelineEntries.length === 0}>
                  Exportar linha do tempo (JSON)
                </button>
                <button type="button" className="button secondary" onClick={exportTimelineCsv} disabled={filteredTimelineEntries.length === 0}>
                  Exportar linha do tempo (CSV)
                </button>
              </div>
              {timelineExportStatus && <p className="muted small" role="status">{timelineExportStatus}</p>}
              <p id="longitudinal-audit-note" className="muted small">{LONGITUDINAL_ABSTENTION_NOTE}</p>
            </section>
          )}

          {provenanceAudit && (() => {
            const ps = provenanceAudit.summary
            const structuralBars = [
              { id: 'rev-vigente', label: 'Vínculos em revisão vigente', count: ps.active_revision_links },
              { id: 'rev-anterior', label: 'Vínculos em revisão anterior', count: ps.superseded_revision_links },
              { id: 'src-exclusiva', label: 'Fontes vinculadas a 1 elemento', count: ps.exclusive_sources },
              { id: 'src-compartilhada', label: 'Fontes com origem comum (2+ elementos)', count: ps.shared_sources },
              { id: 'proto-vigente', label: 'Protocolo em edição vigente', count: ps.links_matching_current_protocol },
              { id: 'proto-anterior', label: 'Protocolo em edição anterior', count: ps.links_with_protocol_drift },
            ]
            const maxStruct = Math.max(1, ...structuralBars.map((b) => b.count))
            const sortedRevisions = [...provenanceAudit.revision_audit].sort((a, b) => {
              const la = nodeLabels.get(`${a.node_id}:${a.linked_revision}`) ?? a.node_id
              const lb = nodeLabels.get(`${b.node_id}:${b.linked_revision}`) ?? b.node_id
              return la.localeCompare(lb, 'pt-BR') || a.linked_revision - b.linked_revision
            })
            const sortedShared = [...provenanceAudit.shared_sources].sort((a, b) =>
              a.method.localeCompare(b.method, 'pt-BR') || a.source_id.localeCompare(b.source_id, 'pt-BR'),
            )
            const sharedSourceNodeIds = new Set(sortedShared.flatMap((entry) => entry.node_ids))
            const revisionCounts = {
              todas: sortedRevisions.length,
              vigente: sortedRevisions.filter((r) => r.status === 'vigente').length,
              revisao_anterior: sortedRevisions.filter((r) => r.status === 'revisao_anterior').length,
              no_ausente_no_catalogo: sortedRevisions.filter((r) => r.status === 'no_ausente_no_catalogo').length,
              shared: sortedRevisions.filter((r) => sharedSourceNodeIds.has(r.node_id)).length,
            }
            const filteredRevisions = sortedRevisions.filter((entry) => {
              if (revisionStatusFilter !== 'todas' && entry.status !== revisionStatusFilter) return false
              if (onlySharedSourceElements && !sharedSourceNodeIds.has(entry.node_id)) return false
              return true
            })
            const sortedProtocols = [...provenanceAudit.protocol_provenance].sort((a, b) =>
              a.activity_id.localeCompare(b.activity_id, 'pt-BR'),
            )
            return (
              <section
                className="section-card"
                id="auditoria-proveniencia"
                tabIndex={-1}
                aria-labelledby="provenance-audit-title"
                aria-describedby="provenance-audit-note"
              >
                <h2 id="provenance-audit-title">Auditoria de proveniência, revisões e reprodutibilidade</h2>
                <p className="muted">
                  Inventário determinístico derivado de <code>/api/personal/evidence/provenance-audit</code> (esquema <code>{provenanceAudit.schema}</code>, ontologia <code>{provenanceAudit.ontology_release}</code>, consentimento <code>{provenanceAudit.consent_version}</code>). Expõe revisões ontológicas, fontes com origem comum (não independência explícita) e versões de protocolo registradas.
                </p>

                <div className="provenance-hash-box" role="region" aria-label="Integridade determinística do inventário">
                  <div className="provenance-hash-meta">
                    <span className="muted small">SHA-256 canônico do inventário de proveniência (verificação de integridade, não é escore):</span>
                    <code className="provenance-hash-value" data-testid="provenance-canonical-sha256">{provenanceAudit.canonical_sha256}</code>
                  </div>
                  <button type="button" className="button secondary" onClick={copyCanonicalHash}>
                    Copiar SHA-256
                  </button>
                </div>
                {hashCopyStatus && <p className="muted small" role="status">{hashCopyStatus}</p>}

                <dl className="longitudinal-kpis">
                  <div>
                    <dt>Vínculos sob consentimento ativo</dt>
                    <dd>{ps.total_consented_links}</dd>
                  </div>
                  <div>
                    <dt>Revisão vigente / anterior</dt>
                    <dd>{ps.active_revision_links} / {ps.superseded_revision_links}</dd>
                  </div>
                  <div>
                    <dt>Fontes distintas (exclusivas / origem comum)</dt>
                    <dd>{ps.distinct_sources} ({ps.exclusive_sources} / {ps.shared_sources})</dd>
                  </div>
                  <div>
                    <dt>Vínculos em fontes com origem comum</dt>
                    <dd>{ps.links_in_shared_sources}</dd>
                  </div>
                  <div>
                    <dt>Protocolos registrados (vigentes / edição anterior)</dt>
                    <dd>{ps.links_with_protocol_version} ({ps.links_matching_current_protocol} / {ps.links_with_protocol_drift})</dd>
                  </div>
                  <div>
                    <dt>Vínculos sem contexto declarado</dt>
                    <dd>{ps.links_missing_context}</dd>
                  </div>
                </dl>

                <div className="analysis-chart-block">
                  <h3 id="provenance-structure-chart-title">Distribuição estrutural de proveniência</h3>
                  <svg
                    className="analysis-svg-chart"
                    role="img"
                    aria-labelledby="provenance-structure-chart-title"
                    aria-describedby="provenance-structure-chart-note"
                    viewBox={`0 0 560 ${structuralBars.length * 42 + 16}`}
                  >
                    {structuralBars.map((bar, idx) => {
                      const y = idx * 42 + 8
                      const barWidth = Math.max(bar.count > 0 ? 10 : 0, Math.round((bar.count / maxStruct) * 240))
                      return (
                        <g key={bar.id} transform={`translate(0, ${y})`}>
                          <text x="0" y="16" className="analysis-bar-label">{bar.label}</text>
                          <rect x="260" y="4" width="240" height="18" rx="4" className="analysis-bar-track" />
                          {barWidth > 0 && (
                            <rect x="260" y="4" width={barWidth} height="18" rx="4" className="analysis-bar-fill" />
                          )}
                          <text x="510" y="17" className="analysis-bar-value">{bar.count}</text>
                        </g>
                      )
                    })}
                  </svg>
                  <p id="provenance-structure-chart-note" className="muted small">
                    Contagens estruturais brutas de revisão, compartilhamento de fonte e versão de protocolo. Não representam pontuação, validade, confiabilidade nem hierarquia científica.
                  </p>
                </div>

                <div className="provenance-subsection">
                  <h3>Fontes com origem comum (não independência explícita)</h3>
                  {sortedShared.length === 0 ? (
                    <p className="muted small">
                      Nenhuma fonte vinculada a dois ou mais elementos distintos no conjunto atual. Mesmo quando cada fonte se vincula a um único elemento, a independência estatística entre observações permanece não estabelecida pela proveniência.
                    </p>
                  ) : (
                    <>
                      <p className="muted small">
                        Quando a mesma observação (método + identificador de fonte) sustenta vínculos em dois ou mais elementos do Atlas, esses registros compartilham origem comum e não são observações independentes.
                      </p>
                      <div className="matrix-scroll" role="region" aria-label="Tabela de fontes com origem comum" tabIndex={0}>
                        <table className="provenance-table" aria-label="Tabela de fontes com origem comum">
                          <thead>
                            <tr>
                              <th scope="col">Método e fonte</th>
                              <th scope="col">Tipo</th>
                              <th scope="col">Data / Contexto</th>
                              <th scope="col">Elementos vinculados</th>
                              <th scope="col">Situações</th>
                              <th scope="col">Condição</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sortedShared.map((entry) => (
                              <tr key={`${entry.method}:${entry.source_id}`}>
                                <td>
                                  <strong>{methodLabel(entry.method)}</strong>
                                  <div className="muted small"><code>{entry.source_id}</code></div>
                                </td>
                                <td>{resultKindLabel(entry.result_kind)}</td>
                                <td>
                                  <span>{entry.observed_at.slice(0, 10) || 'Sem data'}</span>
                                  <div className="muted small">{entry.context ?? 'Sem contexto declarado'}</div>
                                </td>
                                <td>
                                  <ul className="provenance-node-list">
                                    {entry.node_ids.map((nid) => {
                                      const rev = provenanceAudit.revision_audit.find((r) => r.node_id === nid)?.linked_revision
                                      const text = (rev !== undefined ? nodeLabels.get(`${nid}:${rev}`) : undefined) ?? nid
                                      return (
                                        <li key={nid}>
                                          <a href={atlasHref(nid)}>{text}</a>
                                        </li>
                                      )
                                    })}
                                  </ul>
                                </td>
                                <td>{entry.directions.join(', ')} ({entry.link_count})</td>
                                <td><span className="provenance-status-badge warning">Origem comum (não independente)</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>

                <div className="provenance-subsection">
                  <h3>Auditoria de revisões ontológicas</h3>
                  {sortedRevisions.length === 0 ? (
                    <p className="muted small">Nenhum vínculo registrado sob o consentimento ativo.</p>
                  ) : (
                    <>
                      <div className="provenance-filter-bar" role="group" aria-label="Filtrar revisões ontológicas por situação">
                        {([
                          ['todas', 'Todas', revisionCounts.todas],
                          ['vigente', 'Vigentes', revisionCounts.vigente],
                          ['revisao_anterior', 'Revisão anterior', revisionCounts.revisao_anterior],
                          ['no_ausente_no_catalogo', 'Ausente no catálogo', revisionCounts.no_ausente_no_catalogo],
                        ] as const).map(([value, label, count]) => (
                          <button
                            key={value}
                            type="button"
                            className={`provenance-filter-chip${revisionStatusFilter === value ? ' active' : ''}`}
                            aria-pressed={revisionStatusFilter === value}
                            onClick={() => setRevisionStatusFilter(value)}
                          >
                            {label} ({count})
                          </button>
                        ))}
                        <button
                          type="button"
                          className={`provenance-filter-chip${onlySharedSourceElements ? ' active' : ''}`}
                          aria-pressed={onlySharedSourceElements}
                          onClick={() => setOnlySharedSourceElements((prev) => !prev)}
                        >
                          Apenas elementos em fontes compartilhadas ({revisionCounts.shared})
                        </button>
                      </div>
                      <p className="muted small" role="status" data-testid="provenance-revision-count">
                        Exibindo {filteredRevisions.length} de {sortedRevisions.length} {sortedRevisions.length === 1 ? 'registro de revisão ontológica' : 'registros de revisão ontológica'}
                        {onlySharedSourceElements ? ' vinculados a fontes com origem comum (não independentes).' : '.'}
                      </p>
                      {filteredRevisions.length === 0 ? (
                        <div className="provenance-empty-filter">
                          <p className="muted small">Nenhum registro de revisão corresponde aos filtros selecionados.</p>
                          <button
                            type="button"
                            className="button secondary"
                            onClick={() => {
                              setRevisionStatusFilter('todas')
                              setOnlySharedSourceElements(false)
                            }}
                          >
                            Limpar filtros de revisão
                          </button>
                        </div>
                      ) : (
                        <div className="matrix-scroll" role="region" aria-label="Tabela de auditoria de revisões ontológicas" tabIndex={0}>
                          <table className="provenance-table" aria-label="Tabela de auditoria de revisões ontológicas">
                            <thead>
                              <tr>
                                <th scope="col">Elemento (ordem alfabética)</th>
                                <th scope="col">Revisão vinculada</th>
                                <th scope="col">Revisão atual</th>
                                <th scope="col">Situação</th>
                                <th scope="col">Vínculos</th>
                                <th scope="col">Métodos</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredRevisions.map((entry) => {
                                const nodeLabel = nodeLabels.get(`${entry.node_id}:${entry.linked_revision}`) ?? entry.node_id
                                const isSharedNode = sharedSourceNodeIds.has(entry.node_id)
                                return (
                                  <tr key={`${entry.node_id}:${entry.linked_revision}`}>
                                    <td>
                                      <a href={atlasHref(entry.node_id)}>{nodeLabel}</a>
                                      <div className="muted small">
                                        <code>{entry.node_id}</code>
                                        {isSharedNode ? ' · origem comum' : ''}
                                      </div>
                                    </td>
                                    <td>v{entry.linked_revision}</td>
                                    <td>{entry.current_revision !== null ? `v${entry.current_revision}` : 'Indisponível'}</td>
                                    <td>
                                      <span className={`provenance-status-badge ${entry.status === 'vigente' ? 'active' : 'warning'}`}>
                                        {REVISION_STATUS_LABELS[entry.status] ?? entry.status}
                                      </span>
                                    </td>
                                    <td>{entry.link_count}</td>
                                    <td>{entry.methods.map(methodLabel).join(', ')}</td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="provenance-subsection">
                  <h3>Proveniência de versões de protocolo</h3>
                  {sortedProtocols.length === 0 ? (
                    <p className="muted small">
                      Nenhum vínculo de caderno com metadados de versão de protocolo HMAA registrado neste conjunto.
                    </p>
                  ) : (
                    <div className="matrix-scroll" role="region" aria-label="Tabela de proveniência de versões de protocolo" tabIndex={0}>
                      <table className="provenance-table" aria-label="Tabela de proveniência de versões de protocolo">
                        <thead>
                          <tr>
                            <th scope="col">Atividade</th>
                            <th scope="col">Versão registrada</th>
                            <th scope="col">Versão atual no catálogo</th>
                            <th scope="col">Situação</th>
                            <th scope="col">Vínculos</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sortedProtocols.map((entry) => (
                            <tr key={`${entry.activity_id}:${entry.recorded_activity_version ?? 'none'}:${entry.recorded_guide_version ?? 'none'}`}>
                              <td><code>{entry.activity_id}</code></td>
                              <td>{entry.recorded_activity_version ?? '—'} / guia {entry.recorded_guide_version ?? '—'}</td>
                              <td>{entry.current_activity_version ?? '—'} / guia {entry.current_guide_version ?? '—'}</td>
                              <td>
                                <span className={`provenance-status-badge ${entry.status === 'vigente' ? 'active' : 'warning'}`}>
                                  {PROTOCOL_STATUS_LABELS[entry.status] ?? entry.status}
                                </span>
                              </td>
                              <td>{entry.link_count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="analysis-export-bar" role="group" aria-label="Exportação do pacote de auditoria de proveniência">
                  <button type="button" className="button secondary" onClick={exportProvenanceJson}>
                    Exportar pacote de proveniência (JSON)
                  </button>
                  <button type="button" className="button secondary" onClick={exportProvenanceCsv}>
                    Exportar pacote de proveniência (CSV)
                  </button>
                </div>
                {provenanceExportStatus && <p className="muted small" role="status">{provenanceExportStatus}</p>}

                <details className="provenance-verifier">
                  <summary>Verificação local de integridade (SHA-256)</summary>
                  <div className="provenance-verifier-body">
                    <p className="muted small">
                      Recalcula o SHA-256 localmente no navegador (<code>crypto.subtle.digest</code>) sobre a estrutura canônica do pacote JSON exportado para conferir integridade e reprodutibilidade determinística. Esta verificação não representa escore, precisão psicométrica nem inferência.
                    </p>
                    <label className="provenance-verifier-file">
                      <span>Selecionar arquivo JSON exportado</span>
                      <input
                        type="file"
                        accept=".json,application/json"
                        aria-label="Selecionar arquivo JSON de auditoria de proveniência"
                        onChange={(event) => {
                          const file = event.target.files?.[0] ?? null
                          void handleVerifierFileChange(file)
                        }}
                      />
                    </label>
                    {verifierFileName && (
                      <p className="muted small">Arquivo carregado: <code>{verifierFileName}</code></p>
                    )}
                    <label className="provenance-verifier-text">
                      <span>Ou cole o conteúdo JSON do pacote exportado</span>
                      <textarea
                        rows={5}
                        value={verifierInput}
                        onChange={(event) => setVerifierInput(event.target.value)}
                        placeholder='{"schema":"hirs-ultra.analysis.provenance-audit/v1",...}'
                        spellCheck={false}
                      />
                    </label>
                    <div className="provenance-verifier-actions">
                      <button
                        type="button"
                        className="button secondary"
                        disabled={verifierBusy}
                        onClick={() => void runLocalIntegrityCheck(verifierInput)}
                      >
                        {verifierBusy ? 'Verificando…' : 'Verificar integridade local'}
                      </button>
                      <button
                        type="button"
                        className="button secondary"
                        disabled={verifierBusy && !verifierInput && !verifierResult}
                        onClick={() => {
                          setVerifierInput('')
                          setVerifierFileName('')
                          setVerifierResult(null)
                        }}
                      >
                        Limpar
                      </button>
                    </div>
                    {verifierResult && verifierResult.status === 'confirmed' && (
                      <div
                        className="provenance-verifier-result confirmed"
                        role="status"
                        data-testid="provenance-verifier-result"
                      >
                        <strong>Integridade confirmada</strong>
                        <p className="small">
                          O SHA-256 calculado localmente coincide exatamente com o <code>canonical_sha256</code> declarado no pacote ({verifierResult.schema}, ontologia {verifierResult.ontologyRelease}).
                        </p>
                        <p className="small">
                          <strong>SHA-256 verificado:</strong> <code className="provenance-hash-value">{verifierResult.computedHash}</code>
                        </p>
                        <p className="muted small">
                          Confirma apenas a integridade estrutural e a reprodutibilidade determinística do inventário exportado; não é escore psicométrico, medida de precisão, independência nem inferência.
                        </p>
                      </div>
                    )}
                    {verifierResult && verifierResult.status === 'mismatch' && (
                      <div
                        className="provenance-verifier-result divergent"
                        role="alert"
                        data-testid="provenance-verifier-result"
                      >
                        <strong>Divergência de integridade detectada</strong>
                        <p className="small">
                          O SHA-256 recalculado localmente difere do <code>canonical_sha256</code> declarado no pacote. O conteúdo estrutural do JSON foi alterado ou não corresponde ao inventário canônico original.
                        </p>
                        <p className="small">
                          <strong>Declarado:</strong> <code className="provenance-hash-value">{verifierResult.declaredHash}</code>
                        </p>
                        <p className="small">
                          <strong>Calculado localmente:</strong> <code className="provenance-hash-value">{verifierResult.computedHash}</code>
                        </p>
                        <p className="muted small">
                          Verificação estritamente estrutural de integridade; não representa avaliação psicométrica nem inferência.
                        </p>
                      </div>
                    )}
                    {verifierResult && verifierResult.status === 'invalid' && (
                      <div
                        className="provenance-verifier-result divergent"
                        role="alert"
                        data-testid="provenance-verifier-result"
                      >
                        <strong>Divergência de integridade detectada: formato inválido</strong>
                        <p className="small">{verifierResult.message}</p>
                        <p className="muted small">
                          Verificação estritamente estrutural de integridade; não representa avaliação psicométrica nem inferência.
                        </p>
                      </div>
                    )}
                  </div>
                </details>

                <p id="provenance-audit-note" className="muted small">{PROVENANCE_ABSTENTION_NOTE}</p>
              </section>
            )
          })()}

          {readinessAudit && (() => {
            const rSummary = readinessAudit.summary
            const rBars = [
              { label: '1 método observado', value: rSummary.elements_single_method },
              { label: '2+ métodos observados', value: rSummary.elements_multi_method },
              { label: 'Com bloqueios estruturais documentados', value: rSummary.elements_with_blockers },
            ]
            const rMax = Math.max(1, ...rBars.map((bar) => bar.value))
            const rChartHeight = rBars.length * 36 + 18
            const nodeLabelById = (nodeId: string, revision: number) =>
              nodeLabels.get(`${nodeId}:${revision}`) ?? nodeId
            const availableReadinessBlockers = Array.from(
              new Set(readinessAudit.elements.flatMap((entry) => entry.documented_blockers)),
            ).sort((a, b) => a.localeCompare(b, 'pt-BR'))
            const filteredReadinessElements = readinessAudit.elements.filter((entry) => {
              if (readinessMultiplicityFilter === 'unico' && entry.distinct_observed_methods !== 1) return false
              if (readinessMultiplicityFilter === 'multiplo' && entry.distinct_observed_methods < 2) return false
              if (readinessProtocolFilter === 'com_protocolo' && entry.catalog_protocols.length === 0) return false
              if (readinessProtocolFilter === 'sem_protocolo' && entry.catalog_protocols.length > 0) return false
              if (readinessBlockerFilter !== 'todos' && !entry.documented_blockers.includes(readinessBlockerFilter)) return false
              return true
            })
            const hasReadinessFilters =
              readinessMultiplicityFilter !== 'todos' ||
              readinessProtocolFilter !== 'todos' ||
              readinessBlockerFilter !== 'todos'
            const clearReadinessFilters = () => {
              setReadinessMultiplicityFilter('todos')
              setReadinessProtocolFilter('todos')
              setReadinessBlockerFilter('todos')
            }

            return (
              <section
                className="section-card"
                id="prontidao-multimetodo"
                tabIndex={-1}
                aria-labelledby="readiness-audit-title"
                aria-describedby="readiness-audit-note"
              >
                <h2 id="readiness-audit-title">Auditoria de cobertura multimétodo e prontidão instrumental</h2>
                <p className="muted">
                  Inventário estrutural derivado de <code>/api/personal/evidence/readiness-audit</code> (ontologia {readinessAudit.ontology_release}): contagens descritivas de multiplicidade de métodos, protocolos HMAA catalogados e bloqueios estruturais documentados, sem escore ou índice de prontidão.
                </p>

                <dl className="summary-grid">
                  <div>
                    <dt>Elementos ativos no Atlas</dt>
                    <dd>{rSummary.active_atlas_elements}</dd>
                  </div>
                  <div>
                    <dt>Elementos com evidência consentida</dt>
                    <dd>{rSummary.observed_elements}</dd>
                  </div>
                  <div>
                    <dt>Elementos com 1 método observado</dt>
                    <dd>{rSummary.elements_single_method}</dd>
                  </div>
                  <div>
                    <dt>Elementos com 2+ métodos observados</dt>
                    <dd>{rSummary.elements_multi_method}</dd>
                  </div>
                  <div>
                    <dt>Elementos com protocolo HMAA catalogado</dt>
                    <dd>{rSummary.elements_with_catalog_protocols}</dd>
                  </div>
                  <div>
                    <dt>Elementos sem protocolo HMAA catalogado</dt>
                    <dd>{rSummary.elements_without_catalog_protocols}</dd>
                  </div>
                  <div>
                    <dt>Bloqueios estruturais documentados</dt>
                    <dd>{rSummary.total_documented_blockers}</dd>
                  </div>
                  <div>
                    <dt>Pares distintos de métodos em coocorrência</dt>
                    <dd>{rSummary.distinct_method_pairs}</dd>
                  </div>
                </dl>

                <div className="chart-card readiness-chart-card">
                  <h3 id="readiness-chart-title">Distribuição estrutural por multiplicidade de métodos e bloqueios</h3>
                  <svg
                    className="coverage-chart readiness-chart"
                    viewBox={`0 0 640 ${rChartHeight}`}
                    role="img"
                    aria-label={`Distribuição descritiva dos elementos observados: ${rSummary.elements_single_method} com 1 método observado, ${rSummary.elements_multi_method} com 2 ou mais métodos observados e ${rSummary.elements_with_blockers} com bloqueios estruturais documentados.`}
                  >
                    <title>Distribuição estrutural de elementos observados por multiplicidade de métodos</title>
                    <desc>Contagens descritivas puras sem escore combinado, confiabilidade ou inferência.</desc>
                    {rBars.map((bar, index) => {
                      const y = index * 36 + 10
                      const barWidth = Math.round((bar.value / rMax) * 260)
                      return (
                        <g key={bar.label} transform={`translate(0, ${y})`}>
                          <text x="0" y="16" className="chart-label">{bar.label}</text>
                          <rect x="290" y="4" width="260" height="16" rx="4" className="bar-track" />
                          <rect x="290" y="4" width={barWidth} height="16" rx="4" className="bar-accent" />
                          <text x="562" y="16" className="chart-value">{bar.value}</text>
                        </g>
                      )
                    })}
                  </svg>
                </div>

                <div className="analysis-export-bar" role="group" aria-label="Exportação da auditoria de prontidão multimétodo">
                  <button type="button" className="button secondary" onClick={exportReadinessJson}>
                    Exportar auditoria de prontidão (JSON)
                  </button>
                  <button type="button" className="button secondary" onClick={exportReadinessCsv}>
                    Exportar auditoria de prontidão (CSV)
                  </button>
                </div>
                {readinessExportStatus && (
                  <p className="muted small" role="status">{readinessExportStatus}</p>
                )}

                <div className="readiness-subsection">
                  <h3>Elementos observados, protocolos HMAA e bloqueios estruturais</h3>
                  {readinessAudit.elements.length === 0 ? (
                    <p className="muted small">Nenhum elemento ativo do Atlas possui vínculos de evidência consentidos no momento.</p>
                  ) : (
                    <>
                      <div className="readiness-filters" aria-label="Filtros descritivos de prontidão multimétodo">
                        <div className="readiness-filter-group">
                          <span className="readiness-filter-label">Multiplicidade de métodos</span>
                          <div className="provenance-filter-bar" role="group" aria-label="Multiplicidade de métodos observados">
                            <button
                              type="button"
                              className={`provenance-filter-chip${readinessMultiplicityFilter === 'todos' ? ' active' : ''}`}
                              aria-pressed={readinessMultiplicityFilter === 'todos'}
                              onClick={() => setReadinessMultiplicityFilter('todos')}
                            >
                              Todos
                            </button>
                            <button
                              type="button"
                              className={`provenance-filter-chip${readinessMultiplicityFilter === 'unico' ? ' active' : ''}`}
                              aria-pressed={readinessMultiplicityFilter === 'unico'}
                              onClick={() => setReadinessMultiplicityFilter('unico')}
                            >
                              1 método observado
                            </button>
                            <button
                              type="button"
                              className={`provenance-filter-chip${readinessMultiplicityFilter === 'multiplo' ? ' active' : ''}`}
                              aria-pressed={readinessMultiplicityFilter === 'multiplo'}
                              onClick={() => setReadinessMultiplicityFilter('multiplo')}
                            >
                              2+ métodos observados
                            </button>
                          </div>
                        </div>

                        <div className="readiness-filter-group">
                          <span className="readiness-filter-label">Protocolos HMAA catalogados</span>
                          <div className="provenance-filter-bar" role="group" aria-label="Filtro de protocolos HMAA catalogados">
                            <button
                              type="button"
                              className={`provenance-filter-chip${readinessProtocolFilter === 'todos' ? ' active' : ''}`}
                              aria-pressed={readinessProtocolFilter === 'todos'}
                              onClick={() => setReadinessProtocolFilter('todos')}
                            >
                              Todos
                            </button>
                            <button
                              type="button"
                              className={`provenance-filter-chip${readinessProtocolFilter === 'com_protocolo' ? ' active' : ''}`}
                              aria-pressed={readinessProtocolFilter === 'com_protocolo'}
                              onClick={() => setReadinessProtocolFilter('com_protocolo')}
                            >
                              Com protocolo HMAA
                            </button>
                            <button
                              type="button"
                              className={`provenance-filter-chip${readinessProtocolFilter === 'sem_protocolo' ? ' active' : ''}`}
                              aria-pressed={readinessProtocolFilter === 'sem_protocolo'}
                              onClick={() => setReadinessProtocolFilter('sem_protocolo')}
                            >
                              Sem protocolo HMAA
                            </button>
                          </div>
                        </div>

                        <div className="readiness-filter-controls">
                          <label className="readiness-blocker-filter" htmlFor="readiness-blocker-select">
                            <span className="readiness-filter-label">Bloqueio estrutural documentado</span>
                            <select
                              id="readiness-blocker-select"
                              className="readiness-filter-select"
                              value={readinessBlockerFilter}
                              onChange={(e) => setReadinessBlockerFilter(e.target.value)}
                            >
                              <option value="todos">Todos os bloqueios</option>
                              {availableReadinessBlockers.map((blocker) => (
                                <option key={blocker} value={blocker}>
                                  {readinessBlockerLabels[blocker] ?? blocker}
                                </option>
                              ))}
                            </select>
                          </label>

                          {hasReadinessFilters && (
                            <button
                              type="button"
                              className="provenance-filter-chip"
                              onClick={clearReadinessFilters}
                            >
                              Limpar filtros de prontidão
                            </button>
                          )}
                        </div>

                        <p className="muted small readiness-filter-status" role="status" data-testid="readiness-element-count">
                          Exibindo {filteredReadinessElements.length} de {readinessAudit.elements.length} {readinessAudit.elements.length === 1 ? 'elemento observado' : 'elementos observados'}.
                        </p>
                      </div>

                      <div className="matrix-scroll" role="region" aria-label="Elementos observados, protocolos HMAA e bloqueios estruturais" tabIndex={0}>
                        <table className="provenance-table readiness-table" aria-label="Elementos observados, protocolos HMAA e bloqueios estruturais">
                          <thead>
                            <tr>
                              <th scope="col">Elemento do Atlas</th>
                              <th scope="col">Métodos observados</th>
                              <th scope="col">Protocolos HMAA catalogados</th>
                              <th scope="col">Bloqueios estruturais documentados</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredReadinessElements.length === 0 ? (
                              <tr className="readiness-empty-row">
                                <td colSpan={4}>
                                  <div className="provenance-empty-filter">
                                    <span className="muted small">Nenhum elemento observado corresponde aos filtros descritivos selecionados.</span>
                                    {hasReadinessFilters && (
                                      <button
                                        type="button"
                                        className="provenance-filter-chip"
                                        onClick={clearReadinessFilters}
                                      >
                                        Limpar filtros de prontidão
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ) : filteredReadinessElements.map((entry) => (
                            <tr key={entry.node_id}>
                              <th scope="row">
                                <a href={atlasHref(entry.node_id)}>{nodeLabelById(entry.node_id, entry.revision)}</a>
                                <div className="muted small">
                                  <code>{entry.node_id}</code> · rev. {entry.revision} · {entry.distinct_sources} {entry.distinct_sources === 1 ? 'fonte' : 'fontes'}
                                </div>
                              </th>
                              <td>
                                <ul className="readiness-list">
                                  {entry.observed_methods.map((method) => (
                                    <li key={method}>
                                      <span className="provenance-status-badge active">{methodLabels[method] ?? method}</span>
                                    </li>
                                  ))}
                                </ul>
                              </td>
                              <td>
                                {entry.catalog_protocols.length === 0 ? (
                                  <span className="muted small">Sem protocolo HMAA catalogado</span>
                                ) : (
                                  <ul className="readiness-list">
                                    {entry.catalog_protocols.map((protocol) => (
                                      <li key={protocol.activity_id}>
                                        <strong>{protocol.title}</strong>
                                        <div className="muted small">
                                          <code>{protocol.activity_id}</code> · {hmaaMethodLabels[protocol.method] ?? protocol.method} · {protocol.eligibility} · ed. {protocol.edition} ({protocol.execution_mode})
                                        </div>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </td>
                              <td>
                                <ul className="readiness-list">
                                  {entry.documented_blockers.map((blocker) => (
                                    <li key={blocker}>
                                      <span className="provenance-status-badge warning">
                                        {readinessBlockerLabels[blocker] ?? blocker}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </td>
                            </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>

                <div className="readiness-subsection">
                  <h3>Coocorrência descritiva entre pares de métodos</h3>
                  {readinessAudit.method_pairs.length === 0 ? (
                    <p className="muted small">Nenhum par de métodos coocorreu no mesmo elemento ativo até o momento.</p>
                  ) : (
                    <div className="matrix-scroll" role="region" aria-label="Coocorrência descritiva entre pares de métodos" tabIndex={0}>
                      <table className="provenance-table readiness-table" aria-label="Coocorrência descritiva entre pares de métodos">
                        <thead>
                          <tr>
                            <th scope="col">Método A</th>
                            <th scope="col">Método B</th>
                            <th scope="col">Elementos em coocorrência</th>
                            <th scope="col">Estatuto metodológico</th>
                          </tr>
                        </thead>
                        <tbody>
                          {readinessAudit.method_pairs.map((pair) => (
                            <tr key={`${pair.method_a}::${pair.method_b}`}>
                              <td>{methodLabels[pair.method_a] ?? pair.method_a}</td>
                              <td>{methodLabels[pair.method_b] ?? pair.method_b}</td>
                              <td className="matrix-num">{pair.element_count}</td>
                              <td className="muted small">Coocorrência descritiva sem inferência de concordância</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <p id="readiness-audit-note" className="muted small">{READINESS_ABSTENTION_NOTE}</p>
              </section>
            )
          })()}

          {operationalCoverage && (() => {
            const oSummary = operationalCoverage.summary
            const oMacros = operationalCoverage.by_macrodomain
            const oClasses = operationalCoverage.by_scientific_class
            const oMaxMacro = Math.max(1, ...oMacros.map((entry) => entry.total_elements))
            const oRowHeight = 26
            const oChartHeight = oMacros.length * oRowHeight + 28
            const normalizedOperationalQuery = operationalGapQuery.trim().toLocaleLowerCase('pt-BR')
            const filteredOperationalGaps = operationalCoverage.investigable_gaps.filter((entry) => {
              if (operationalGapCategoryFilter !== 'todas' && entry.gap_category !== operationalGapCategoryFilter) return false
              if (operationalMacroFilter !== 'todos' && !entry.macrodomains.includes(operationalMacroFilter)) return false
              if (operationalClassFilter !== 'todas' && entry.scientific_class !== operationalClassFilter) return false
              if (normalizedOperationalQuery !== '') {
                const haystack = `${entry.node_id} ${entry.label}`.toLocaleLowerCase('pt-BR')
                if (!haystack.includes(normalizedOperationalQuery)) return false
              }
              return true
            })
            const visibleOperationalGaps = filteredOperationalGaps.slice(0, operationalGapVisibleCount)
            const hasOperationalFilters =
              operationalGapCategoryFilter !== 'todas' ||
              operationalMacroFilter !== 'todos' ||
              operationalClassFilter !== 'todas' ||
              operationalGapQuery.trim() !== ''
            const resetOperationalFilters = () => {
              setOperationalGapCategoryFilter('todas')
              setOperationalMacroFilter('todos')
              setOperationalClassFilter('todas')
              setOperationalGapQuery('')
              setOperationalGapVisibleCount(50)
            }
            const macroLabelMap = new Map(oMacros.map((m) => [m.macrodomain_id, m.label]))
            const classLabelMap = new Map(oClasses.map((c) => [c.scientific_class, c.label]))

            return (
              <section
                className="section-card"
                id="cobertura-operacional"
                tabIndex={-1}
                aria-labelledby="operational-coverage-title"
                aria-describedby="operational-coverage-note"
              >
                <h2 id="operational-coverage-title">Auditoria de cobertura operacional e lacunas investigáveis</h2>
                <p className="muted">
                  Inventário descritivo derivado de <code>/api/personal/evidence/operational-coverage</code> (ontologia {operationalCoverage.ontology_release}): contagens factuais de elementos ativos por macrodomínio, classe científica e categoria de lacuna operacional, sem escore, nota de cobertura ou ordenação por prioridade.
                </p>

                <dl className="summary-grid">
                  <div>
                    <dt>Elementos ativos no Atlas</dt>
                    <dd>{oSummary.active_atlas_elements}</dd>
                  </div>
                  <div>
                    <dt>Com protocolo HMAA catalogado</dt>
                    <dd>{oSummary.elements_with_catalog_protocols}</dd>
                  </div>
                  <div>
                    <dt>Sem protocolo HMAA catalogado</dt>
                    <dd>{oSummary.elements_without_catalog_protocols}</dd>
                  </div>
                  <div>
                    <dt>Observados (1 método)</dt>
                    <dd>{oSummary.observed_single_method_elements}</dd>
                  </div>
                  <div>
                    <dt>Observados (2+ métodos)</dt>
                    <dd>{oSummary.observed_multi_method_elements}</dd>
                  </div>
                  <div>
                    <dt>Lacunas investigáveis sem observação</dt>
                    <dd>{oSummary.unobserved_investigable_elements}</dd>
                  </div>
                  <div>
                    <dt>Lacunas de método único</dt>
                    <dd>{oSummary.single_method_elements}</dd>
                  </div>
                  <div>
                    <dt>Sem indicador HMAA catalogado (não observados)</dt>
                    <dd>{oSummary.unmapped_catalog_elements}</dd>
                  </div>
                </dl>

                <div className="analysis-export-bar">
                  <button
                    type="button"
                    className="button secondary"
                    onClick={exportOperationalCoverageJson}
                  >
                    Exportar cobertura operacional (JSON)
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={exportOperationalCoverageCsv}
                  >
                    Exportar cobertura operacional (CSV)
                  </button>
                  {operationalExportStatus && (
                    <span className="muted small" role="status" aria-live="polite">
                      {operationalExportStatus}
                    </span>
                  )}
                </div>

                <div className="readiness-subsection">
                  <h3>Distribuição descritiva por macrodomínio (ordem alfabética)</h3>
                  <p className="muted small">
                    Barras proporcionais ao total de elementos ativos em cada macrodomínio: observados, investigáveis sem observação (com protocolo HMAA) e sem indicador HMAA catalogado.
                  </p>
                  <div className="operational-chart-scroll" role="region" aria-label="Gráfico da distribuição descritiva por macrodomínio" tabIndex={0}>
                    <svg
                      className="operational-chart"
                      role="img"
                      aria-label="Distribuição descritiva de elementos ativos por macrodomínio em ordem alfabética"
                      viewBox={`0 0 680 ${oChartHeight}`}
                    >
                      <title>Cobertura operacional descritiva por macrodomínio</title>
                      {oMacros.map((entry, idx) => {
                        const y = 10 + idx * oRowHeight
                        const barWidthMax = 360
                        const observedW = Math.round((entry.observed_elements / oMaxMacro) * barWidthMax)
                        const unobservedInvW = Math.round((entry.unobserved_investigable_elements / oMaxMacro) * barWidthMax)
                        const unmappedNotObs = Math.max(
                          0,
                          entry.total_elements - entry.observed_elements - entry.unobserved_investigable_elements,
                        )
                        const unmappedW = Math.round((unmappedNotObs / oMaxMacro) * barWidthMax)
                        const shortLabel = entry.label.length > 26 ? `${entry.label.slice(0, 25)}…` : entry.label
                        return (
                          <g key={entry.macrodomain_id} transform={`translate(0, ${y})`}>
                            <text x="0" y="14" className="operational-chart-label">
                              {entry.macrodomain_id} · {shortLabel}
                            </text>
                            <rect x="240" y="3" width={observedW} height="14" className="operational-bar-observed" />
                            <rect x={240 + observedW} y="3" width={unobservedInvW} height="14" className="operational-bar-investigable" />
                            <rect x={240 + observedW + unobservedInvW} y="3" width={unmappedW} height="14" className="operational-bar-unmapped" />
                            <text x="610" y="14" className="operational-chart-count">
                              {entry.observed_elements}/{entry.total_elements}
                            </text>
                          </g>
                        )
                      })}
                    </svg>
                  </div>
                </div>

                <div className="readiness-subsection">
                  <h3>Cobertura operacional por macrodomínio (ordem alfabética)</h3>
                  <div className="matrix-scroll" role="region" aria-label="Cobertura operacional por macrodomínio" tabIndex={0}>
                    <table className="provenance-table readiness-table" aria-label="Cobertura operacional por macrodomínio">
                      <thead>
                        <tr>
                          <th scope="col">Macrodomínio</th>
                          <th scope="col">Total de elementos</th>
                          <th scope="col">Investigáveis (HMAA)</th>
                          <th scope="col">Observados</th>
                          <th scope="col">Multimétodo (2+)</th>
                          <th scope="col">Investigáveis sem observação</th>
                          <th scope="col">Sem protocolo HMAA</th>
                        </tr>
                      </thead>
                      <tbody>
                        {oMacros.map((entry) => (
                          <tr key={entry.macrodomain_id}>
                            <td>
                              <strong>{entry.label}</strong>
                              <div className="muted small"><code>{entry.macrodomain_id}</code></div>
                            </td>
                            <td className="matrix-num">{entry.total_elements}</td>
                            <td className="matrix-num">{entry.investigable_elements}</td>
                            <td className="matrix-num">{entry.observed_elements}</td>
                            <td className="matrix-num">{entry.multimethod_elements}</td>
                            <td className="matrix-num">{entry.unobserved_investigable_elements}</td>
                            <td className="matrix-num">{entry.unmapped_elements}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="readiness-subsection">
                  <h3>Cobertura operacional por classe científica (ordem alfabética)</h3>
                  <div className="matrix-scroll" role="region" aria-label="Cobertura operacional por classe científica" tabIndex={0}>
                    <table className="provenance-table readiness-table" aria-label="Cobertura operacional por classe científica">
                      <thead>
                        <tr>
                          <th scope="col">Classe científica</th>
                          <th scope="col">Total de elementos</th>
                          <th scope="col">Investigáveis (HMAA)</th>
                          <th scope="col">Observados</th>
                          <th scope="col">Multimétodo (2+)</th>
                          <th scope="col">Investigáveis sem observação</th>
                          <th scope="col">Sem protocolo HMAA</th>
                        </tr>
                      </thead>
                      <tbody>
                        {oClasses.map((entry) => (
                          <tr key={entry.scientific_class}>
                            <td>
                              <strong>{entry.label}</strong>
                              <div className="muted small"><code>{entry.scientific_class}</code></div>
                            </td>
                            <td className="matrix-num">{entry.total_elements}</td>
                            <td className="matrix-num">{entry.investigable_elements}</td>
                            <td className="matrix-num">{entry.observed_elements}</td>
                            <td className="matrix-num">{entry.multimethod_elements}</td>
                            <td className="matrix-num">{entry.unobserved_investigable_elements}</td>
                            <td className="matrix-num">{entry.unmapped_elements}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="readiness-subsection">
                  <h3>Fila factual alfabética de lacunas investigáveis</h3>
                  <div className="operational-filters" role="group" aria-label="Filtros descritivos de lacunas operacionais">
                    <div className="readiness-filter-group">
                      <span className="readiness-filter-label">Categoria factual da lacuna</span>
                      <div className="readiness-filter-controls">
                        {([
                          ['todas', 'Todas'],
                          ['lacuna_sem_observacao_com_protocolo', 'Sem observação (HMAA)'],
                          ['cobertura_metodo_unico', 'Método único'],
                          ['sem_indicador_catalogado_hmaa', 'Sem indicador HMAA'],
                        ] as const).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            className="button secondary"
                            aria-pressed={operationalGapCategoryFilter === value}
                            onClick={() => {
                              setOperationalGapCategoryFilter(value)
                              setOperationalGapVisibleCount(50)
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="readiness-filter-group readiness-blocker-filter">
                      <label htmlFor="operational-macro-filter" className="readiness-filter-label">
                        Macrodomínio
                      </label>
                      <select
                        id="operational-macro-filter"
                        className="readiness-filter-select"
                        value={operationalMacroFilter}
                        onChange={(e) => {
                          setOperationalMacroFilter(e.target.value)
                          setOperationalGapVisibleCount(50)
                        }}
                      >
                        <option value="todos">Todos os macrodomínios</option>
                        {oMacros.map((macro) => (
                          <option key={macro.macrodomain_id} value={macro.macrodomain_id}>
                            {macro.macrodomain_id} — {macro.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="readiness-filter-group readiness-blocker-filter">
                      <label htmlFor="operational-class-filter" className="readiness-filter-label">
                        Classe científica
                      </label>
                      <select
                        id="operational-class-filter"
                        className="readiness-filter-select"
                        value={operationalClassFilter}
                        onChange={(e) => {
                          setOperationalClassFilter(e.target.value)
                          setOperationalGapVisibleCount(50)
                        }}
                      >
                        <option value="todas">Todas as classes científicas</option>
                        {[...oClasses]
                          .sort((a, b) => a.scientific_class.localeCompare(b.scientific_class))
                          .map((item) => (
                            <option key={item.scientific_class} value={item.scientific_class}>
                              {item.label} ({item.scientific_class})
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="readiness-filter-group readiness-blocker-filter">
                      <label htmlFor="operational-gap-search" className="readiness-filter-label">
                        Buscar lacuna por identificador ou rótulo
                      </label>
                      <input
                        id="operational-gap-search"
                        data-testid="operational-gap-search"
                        type="search"
                        className="operational-filter-input"
                        placeholder="Ex.: bem-estar ou identificador"
                        value={operationalGapQuery}
                        onChange={(e) => {
                          setOperationalGapQuery(e.target.value)
                          setOperationalGapVisibleCount(50)
                        }}
                      />
                    </div>

                    {hasOperationalFilters && (
                      <div className="readiness-filter-group">
                        <button
                          type="button"
                          className="button secondary"
                          onClick={resetOperationalFilters}
                        >
                          Restaurar recorte operacional
                        </button>
                      </div>
                    )}
                  </div>

                  <p
                    className="muted small readiness-filter-status"
                    data-testid="operational-gap-count"
                    role="status"
                    aria-live="polite"
                  >
                    Exibindo {filteredOperationalGaps.length} de {operationalCoverage.investigable_gaps.length}{' '}
                    {operationalCoverage.investigable_gaps.length === 1 ? 'lacuna factual' : 'lacunas factuais'}
                    {filteredOperationalGaps.length > visibleOperationalGaps.length
                      ? ` (primeiras ${visibleOperationalGaps.length} em ordem alfabética)`
                      : '.'}
                  </p>

                  <div className="matrix-scroll" role="region" aria-label="Fila factual alfabética de lacunas investigáveis" tabIndex={0}>
                    <table className="provenance-table readiness-table" aria-label="Fila factual alfabética de lacunas investigáveis">
                      <thead>
                        <tr>
                          <th scope="col">Elemento</th>
                          <th scope="col">Macrodomínios</th>
                          <th scope="col">Classe científica</th>
                          <th scope="col">Categoria factual</th>
                          <th scope="col">Métodos observados</th>
                          <th scope="col">Protocolos HMAA</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleOperationalGaps.length === 0 ? (
                          <tr className="readiness-empty-row">
                            <td colSpan={6} className="muted small">
                              Nenhuma lacuna factual corresponde ao recorte selecionado.
                            </td>
                          </tr>
                        ) : visibleOperationalGaps.map((entry) => (
                          <tr key={entry.node_id}>
                            <td>
                              <a href={atlasHref(entry.node_id)}><strong>{entry.label}</strong></a>
                              <div className="muted small"><code>{entry.node_id}</code> · rev. {entry.revision}</div>
                            </td>
                            <td>
                              {entry.macrodomains.map((macroId) => macroLabelMap.get(macroId) ?? macroId).join(', ')}
                            </td>
                            <td>
                              {classLabelMap.get(entry.scientific_class) ?? entry.scientific_class}
                            </td>
                            <td>
                              <span className="operational-gap-badge">
                                {operationalGapCategoryLabels[entry.gap_category] ?? entry.gap_category}
                              </span>
                            </td>
                            <td>
                              {entry.observed_methods.length === 0
                                ? <span className="muted small">Nenhum</span>
                                : entry.observed_methods.map((method) => methodLabels[method] ?? method).join(', ')}
                            </td>
                            <td className="matrix-num">{entry.catalog_protocol_count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {filteredOperationalGaps.length > visibleOperationalGaps.length && (
                    <div className="analysis-export-bar">
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() => setOperationalGapVisibleCount((prev) => prev + 50)}
                      >
                        Mostrar mais 50 lacunas
                      </button>
                    </div>
                  )}
                </div>

                <p id="operational-coverage-note" className="muted small">{OPERATIONAL_ABSTENTION_NOTE}</p>
              </section>
            )
          })()}

          {multimethodCalibration && (() => {
            const normalizedCalibrationQuery = calibrationOverlapQuery.trim().toLocaleLowerCase('pt-BR')
            const sortedCalibrationPairs = [...multimethodCalibration.by_method_pair].sort((a, b) =>
              `${a.method_a}|${a.method_b}`.localeCompare(`${b.method_a}|${b.method_b}`),
            )
            const filteredCalibrationOverlaps = multimethodCalibration.method_pair_overlaps.filter((entry) => {
              if (calibrationDateFilter !== 'todas' && entry.date_completeness !== calibrationDateFilter) return false
              if (calibrationSharedFilter === 'com_origem_compartilhada' && !entry.shared_source_present) return false
              if (calibrationSharedFilter === 'sem_origem_compartilhada' && entry.shared_source_present) return false
              if (calibrationPairFilter !== 'todos' && `${entry.method_a}|${entry.method_b}` !== calibrationPairFilter) return false
              if (normalizedCalibrationQuery !== '') {
                const haystack = `${entry.node_id} ${entry.label}`.toLocaleLowerCase('pt-BR')
                if (!haystack.includes(normalizedCalibrationQuery)) return false
              }
              return true
            })
            const hasActiveCalibrationFilters =
              calibrationDateFilter !== 'todas' ||
              calibrationSharedFilter !== 'todas' ||
              calibrationPairFilter !== 'todos' ||
              calibrationOverlapQuery.trim() !== ''
            const resetCalibrationFilters = () => {
              setCalibrationDateFilter('todas')
              setCalibrationSharedFilter('todas')
              setCalibrationPairFilter('todos')
              setCalibrationOverlapQuery('')
            }
            const maxPairElements = Math.max(
              1,
              ...multimethodCalibration.by_method_pair.map((pair) => pair.elements_with_overlap),
            )
            const pairRowHeight = 32
            const pairChartHeight = Math.max(64, multimethodCalibration.by_method_pair.length * pairRowHeight + 24)
            const formatWindow = (earliest: string | null, latest: string | null) => {
              if (!earliest && !latest) return 'Sem data'
              if (earliest && latest && earliest !== latest) return `${shortDate(earliest)} a ${shortDate(latest)}`
              return shortDate(earliest ?? latest ?? '')
            }

            return (
              <section
                id="calibracao-multimetodo"
                tabIndex={-1}
                className="section-card"
                aria-labelledby="multimethod-calibration-title"
                aria-describedby="multimethod-calibration-note"
              >
                <h2 id="multimethod-calibration-title">Calibração e confiabilidade multimétodo</h2>
                <p id="multimethod-calibration-note" className="muted">
                  {CALIBRATION_ABSTENTION_NOTE}
                </p>

                <dl>
                  <dt>Elementos observados sob consentimento</dt>
                  <dd>{multimethodCalibration.summary.observed_elements}</dd>
                  <dt>Elementos com dois ou mais métodos distintos</dt>
                  <dd>{multimethodCalibration.summary.multimethod_elements}</dd>
                  <dt>Sobreposições observadas por par de métodos</dt>
                  <dd>{multimethodCalibration.summary.total_method_pair_overlaps}</dd>
                  <dt>Pares distintos de métodos observados</dt>
                  <dd>{multimethodCalibration.summary.distinct_method_pairs}</dd>
                  <dt>Pares com datas registradas em ambos os métodos</dt>
                  <dd>{multimethodCalibration.summary.dated_method_pair_overlaps}</dd>
                  <dt>Pares com data ausente em um ou ambos os métodos</dt>
                  <dd>{multimethodCalibration.summary.undated_method_pair_overlaps}</dd>
                  <dt>Pares com origem compartilhada identificada</dt>
                  <dd>{multimethodCalibration.summary.shared_source_pair_overlaps}</dd>
                  <dt>Pares em elementos com protocolos HMAA catalogados</dt>
                  <dd>{multimethodCalibration.summary.pairs_with_catalog_protocols}</dd>
                  <dt>Estimativas de confiabilidade ou calibração calculadas</dt>
                  <dd>{multimethodCalibration.summary.calibration_estimates_computed} (abstenção explícita)</dd>
                </dl>

                <div className="analysis-export-bar" role="group" aria-label="Exportação de calibração multimétodo">
                  <button
                    type="button"
                    className="button secondary"
                    onClick={handleExportMultimethodCalibrationJson}
                  >
                    Exportar calibração multimétodo (JSON)
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={handleExportMultimethodCalibrationCsv}
                  >
                    Exportar calibração multimétodo (CSV)
                  </button>
                </div>
                {calibrationExportStatus && (
                  <p className="muted small" role="status">{calibrationExportStatus}</p>
                )}

                <div className="chart-card">
                  <h3>Sobreposições descritivas por par de métodos</h3>
                  <p className="muted small">
                    Barras proporcionais à quantidade factual de elementos com sobreposição em cada par de métodos (ordem alfabética), separando pares datados em ambos os métodos dos pares com data ausente. Não representa coeficiente de confiabilidade ou concordância.
                  </p>
                  {multimethodCalibration.by_method_pair.length === 0 ? (
                    <p className="muted small">Nenhum par de métodos observado sob o consentimento atual.</p>
                  ) : (
                    <>
                      <svg
                        className="calibration-chart-svg"
                        viewBox={`0 0 640 ${pairChartHeight}`}
                        role="img"
                        aria-label="Sobreposições descritivas observadas por par de métodos"
                      >
                        {multimethodCalibration.by_method_pair.map((pair, idx) => {
                          const y = 12 + idx * pairRowHeight
                          const undated = Math.max(0, pair.elements_with_overlap - pair.dated_elements)
                          const barMaxWidth = 310
                          const datedWidth = (pair.dated_elements / maxPairElements) * barMaxWidth
                          const undatedWidth = (undated / maxPairElements) * barMaxWidth
                          const pairLabel = `${methodLabel(pair.method_a)} × ${methodLabel(pair.method_b)}`
                          return (
                            <g key={`${pair.method_a}:${pair.method_b}`} transform={`translate(0, ${y})`}>
                              <text x="4" y="16" fontSize="12" fill="currentColor">
                                {pairLabel.length > 34 ? pairLabel.slice(0, 33) + '…' : pairLabel}
                              </text>
                              <rect x="240" y="4" width={barMaxWidth} height="16" rx="3" fill="var(--line, #e2e8f0)" opacity="0.45" />
                              {datedWidth > 0 && (
                                <rect x="240" y="4" width={datedWidth} height="16" rx="3" fill="var(--accent, #2563eb)" />
                              )}
                              {undatedWidth > 0 && (
                                <rect x={240 + datedWidth} y="4" width={undatedWidth} height="16" rx="3" fill="var(--ink-muted, #64748b)" />
                              )}
                              <text x="558" y="16" fontSize="12" fill="currentColor">
                                {pair.elements_with_overlap} ({pair.dated_elements} dat.)
                              </text>
                            </g>
                          )
                        })}
                      </svg>
                      <p className="muted small">
                        Legenda: barra principal = elementos com ambos os métodos datados; barra secundária = elementos com data ausente em ao menos um método.
                      </p>
                    </>
                  )}
                </div>

                <div className="matrix-scroll" role="region" aria-label="Resumo descritivo por par de métodos" tabIndex={0}>
                  <h3>Resumo descritivo por par de métodos</h3>
                  <table aria-label="Resumo descritivo por par de métodos">
                    <thead>
                      <tr>
                        <th scope="col">Par de métodos</th>
                        <th scope="col">Elementos com sobreposição</th>
                        <th scope="col">Ambos datados</th>
                        <th scope="col">Origem compartilhada</th>
                        <th scope="col">Política descritiva</th>
                      </tr>
                    </thead>
                    <tbody>
                      {multimethodCalibration.by_method_pair.length === 0 ? (
                        <tr className="readiness-empty-row">
                          <td colSpan={5} className="muted small">
                            Nenhum par de métodos observado sob consentimento ativo.
                          </td>
                        </tr>
                      ) : multimethodCalibration.by_method_pair.map((pair) => (
                        <tr key={`agg:${pair.method_a}:${pair.method_b}`}>
                          <td>
                            <strong>{methodLabel(pair.method_a)} × {methodLabel(pair.method_b)}</strong>
                            <div className="muted small"><code>{pair.method_a}</code> × <code>{pair.method_b}</code></div>
                          </td>
                          <td className="matrix-num">{pair.elements_with_overlap}</td>
                          <td className="matrix-num">{pair.dated_elements}</td>
                          <td className="matrix-num">{pair.shared_source_elements}</td>
                          <td className="muted small">Sobreposição descritiva sem coeficiente de confiabilidade</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="operational-gaps-block">
                  <h3>Inventário factual de sobreposições por elemento e par de métodos</h3>
                  <div className="calibration-filters" role="group" aria-label="Filtros descritivos de calibração multimétodo">
                    <div className="readiness-filter-group" role="group" aria-label="Filtro por completude de datas">
                      <span className="muted small">Completude de datas:</span>
                      <button
                        type="button"
                        className={`chip-btn ${calibrationDateFilter === 'todas' ? 'active' : ''}`}
                        aria-pressed={calibrationDateFilter === 'todas'}
                        onClick={() => setCalibrationDateFilter('todas')}
                      >
                        Todas
                      </button>
                      <button
                        type="button"
                        className={`chip-btn ${calibrationDateFilter === 'ambos_datados' ? 'active' : ''}`}
                        aria-pressed={calibrationDateFilter === 'ambos_datados'}
                        onClick={() => setCalibrationDateFilter('ambos_datados')}
                      >
                        Ambos datados
                      </button>
                      <button
                        type="button"
                        className={`chip-btn ${calibrationDateFilter === 'data_ausente_em_um_ou_ambos' ? 'active' : ''}`}
                        aria-pressed={calibrationDateFilter === 'data_ausente_em_um_ou_ambos'}
                        onClick={() => setCalibrationDateFilter('data_ausente_em_um_ou_ambos')}
                      >
                        Data ausente em um ou ambos
                      </button>
                    </div>

                    <div className="readiness-filter-group" role="group" aria-label="Filtro por origem compartilhada">
                      <span className="muted small">Origem compartilhada:</span>
                      <button
                        type="button"
                        className={`chip-btn ${calibrationSharedFilter === 'todas' ? 'active' : ''}`}
                        aria-pressed={calibrationSharedFilter === 'todas'}
                        onClick={() => setCalibrationSharedFilter('todas')}
                      >
                        Todas
                      </button>
                      <button
                        type="button"
                        className={`chip-btn ${calibrationSharedFilter === 'com_origem_compartilhada' ? 'active' : ''}`}
                        aria-pressed={calibrationSharedFilter === 'com_origem_compartilhada'}
                        onClick={() => setCalibrationSharedFilter('com_origem_compartilhada')}
                      >
                        Com origem compartilhada
                      </button>
                      <button
                        type="button"
                        className={`chip-btn ${calibrationSharedFilter === 'sem_origem_compartilhada' ? 'active' : ''}`}
                        aria-pressed={calibrationSharedFilter === 'sem_origem_compartilhada'}
                        onClick={() => setCalibrationSharedFilter('sem_origem_compartilhada')}
                      >
                        Sem origem compartilhada
                      </button>
                    </div>

                    <div className="readiness-filter-group readiness-blocker-filter">
                      <label htmlFor="calibration-pair-filter" className="readiness-filter-label">
                        Par observado
                      </label>
                      <select
                        id="calibration-pair-filter"
                        className="readiness-filter-select"
                        value={calibrationPairFilter}
                        onChange={(e) => setCalibrationPairFilter(e.target.value)}
                      >
                        <option value="todos">Todos os pares de métodos</option>
                        {sortedCalibrationPairs.map((pair) => {
                          const pairValue = `${pair.method_a}|${pair.method_b}`
                          return (
                            <option key={pairValue} value={pairValue}>
                              {methodLabel(pair.method_a)} × {methodLabel(pair.method_b)} ({pair.method_a} × {pair.method_b})
                            </option>
                          )
                        })}
                      </select>
                    </div>

                    <div className="readiness-filter-group readiness-blocker-filter">
                      <label htmlFor="calibration-overlap-search" className="readiness-filter-label">
                        Buscar sobreposição por identificador ou rótulo
                      </label>
                      <input
                        id="calibration-overlap-search"
                        data-testid="calibration-overlap-search"
                        type="search"
                        className="operational-filter-input"
                        placeholder="Ex.: bem-estar ou identificador"
                        value={calibrationOverlapQuery}
                        onChange={(e) => setCalibrationOverlapQuery(e.target.value)}
                      />
                    </div>

                    {hasActiveCalibrationFilters && (
                      <button
                        type="button"
                        className="button secondary"
                        onClick={resetCalibrationFilters}
                      >
                        Restaurar recorte de calibração
                      </button>
                    )}
                  </div>

                  <p className="muted small" data-testid="calibration-overlap-count" role="status" aria-live="polite">
                    Exibindo {filteredCalibrationOverlaps.length} de {multimethodCalibration.method_pair_overlaps.length} sobreposições factuais por par de métodos.
                  </p>

                  <div className="matrix-scroll" role="region" aria-label="Inventário factual de sobreposições por elemento e par de métodos" tabIndex={0}>
                    <table aria-label="Inventário factual de sobreposições por elemento e par de métodos">
                      <thead>
                        <tr>
                          <th scope="col">Elemento</th>
                          <th scope="col">Par de métodos</th>
                          <th scope="col">Vínculos (A / B)</th>
                          <th scope="col">Janelas observadas</th>
                          <th scope="col">Distância entre janelas</th>
                          <th scope="col">Origem compartilhada</th>
                          <th scope="col">Protocolos HMAA</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCalibrationOverlaps.length === 0 ? (
                          <tr className="readiness-empty-row">
                            <td colSpan={7} className="muted small">
                              Nenhuma sobreposição factual corresponde ao recorte selecionado.
                            </td>
                          </tr>
                        ) : filteredCalibrationOverlaps.map((entry) => (
                          <tr key={`${entry.node_id}:${entry.method_a}:${entry.method_b}`}>
                            <td>
                              <a href={atlasHref(entry.node_id)}><strong>{entry.label}</strong></a>
                              <div className="muted small"><code>{entry.node_id}</code> · rev. {entry.revision}</div>
                            </td>
                            <td>
                              {methodLabel(entry.method_a)} × {methodLabel(entry.method_b)}
                              <div className="muted small"><code>{entry.method_a}</code> × <code>{entry.method_b}</code></div>
                            </td>
                            <td className="matrix-num">{entry.links_method_a} / {entry.links_method_b}</td>
                            <td className="muted small">
                              <div>A: {formatWindow(entry.earliest_date_a, entry.latest_date_a)}</div>
                              <div>B: {formatWindow(entry.earliest_date_b, entry.latest_date_b)}</div>
                            </td>
                            <td>
                              {entry.temporal_overlap_days === null
                                ? <span className="muted small">Indisponível (data ausente)</span>
                                : entry.temporal_overlap_days === 0
                                  ? '0 dias (janelas sobrepostas)'
                                  : `${entry.temporal_overlap_days} ${entry.temporal_overlap_days === 1 ? 'dia' : 'dias'}`}
                            </td>
                            <td>
                              <span className={`calibration-badge ${entry.shared_source_present ? 'shared' : ''}`}>
                                {entry.shared_source_present ? 'Sim (não independência)' : 'Não'}
                              </span>
                            </td>
                            <td className="matrix-num">{entry.catalog_protocols_count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <p className="muted small">
                  Proveniência: inventário factual de <code>/api/personal/evidence/multimethod-calibration</code> (ontologia {multimethodCalibration.ontology_release}, consentimento {multimethodCalibration.consent_version}). Política: {multimethodCalibration.calibration_policy}.
                </p>
              </section>
            )
          })()}

          {externalAssessmentsAudit && (() => {
            const normalizedExternalQuery = externalAssessmentQuery.trim().toLocaleLowerCase('pt-BR')
            const registeredExternalInstruments = Array.from(
              new Set([
                ...externalAssessmentsAudit.by_instrument.map((item) => item.instrument),
                ...externalAssessmentsAudit.recorded_assessments.map((entry) => entry.instrument),
              ]),
            ).sort((a, b) => a.localeCompare(b, 'pt-BR'))
            const filteredExternalAssessments = externalAssessmentsAudit.recorded_assessments.filter((entry) => {
              if (externalLinkageFilter !== 'todas' && entry.linkage_status !== externalLinkageFilter) return false
              if (externalDateFilter !== 'todas' && entry.date_status !== externalDateFilter) return false
              if (externalInstrumentFilter !== 'todos' && entry.instrument !== externalInstrumentFilter) return false
              if (normalizedExternalQuery !== '') {
                const haystack = [
                  entry.instrument,
                  entry.edition,
                  entry.measure,
                  String(entry.reported_value),
                  entry.reported_value.toLocaleString('pt-BR', { maximumSignificantDigits: 15 }),
                  entry.unit,
                  entry.professional_reference,
                  ...entry.linked_nodes.flatMap((node) => [node.node_id, node.label]),
                ].join(' ').toLocaleLowerCase('pt-BR')
                if (!haystack.includes(normalizedExternalQuery)) return false
              }
              return true
            })
            const filteredExternalCuration = externalAssessmentsAudit.catalog_curation.filter((cur) => {
              if (normalizedExternalQuery === '') return true
              const haystack = [
                cur.instrument_id,
                cur.name,
                cur.rights,
                cur.edition_match,
                cur.scoring,
                cur.validation,
                cur.regulatory,
                cur.lineage_canonical_id ?? '',
                cur.lineage_relation ?? '',
                cur.curation_status,
              ].join(' ').toLocaleLowerCase('pt-BR')
              return haystack.includes(normalizedExternalQuery)
            })
            const hasActiveExternalFilters =
              externalLinkageFilter !== 'todas' ||
              externalDateFilter !== 'todas' ||
              externalInstrumentFilter !== 'todos' ||
              externalAssessmentQuery.trim() !== ''
            const resetExternalFilters = () => {
              setExternalLinkageFilter('todas')
              setExternalDateFilter('todas')
              setExternalInstrumentFilter('todos')
              setExternalAssessmentQuery('')
            }
            const maxInstrumentRecords = Math.max(
              1,
              ...externalAssessmentsAudit.by_instrument.map((item) => item.records_count),
            )
            const instRowHeight = 32
            const instChartHeight = Math.max(64, externalAssessmentsAudit.by_instrument.length * instRowHeight + 24)
            const visibleCuration = filteredExternalCuration.slice(0, externalCurationLimit)

            return (
              <section
                id="avaliacoes-externas"
                tabIndex={-1}
                className="section-card"
                aria-labelledby="external-assessments-audit-title"
                aria-describedby="external-assessments-audit-note"
              >
                <h2 id="external-assessments-audit-title">Auditoria de avaliações externas e curadoria documental</h2>
                <p id="external-assessments-audit-note" className="muted">
                  {EXTERNAL_AUDIT_ABSTENTION_NOTE}
                </p>

                <dl>
                  <dt>Avaliações externas registradas sob consentimento</dt>
                  <dd>{externalAssessmentsAudit.summary.recorded_assessments}</dd>
                  <dt>Instrumentos distintos registrados</dt>
                  <dd>{externalAssessmentsAudit.summary.distinct_instruments}</dd>
                  <dt>Registros com data / sem data</dt>
                  <dd>{externalAssessmentsAudit.summary.dated_assessments} / {externalAssessmentsAudit.summary.undated_assessments}</dd>
                  <dt>Registros vinculados ao Atlas / sem vínculo</dt>
                  <dd>{externalAssessmentsAudit.summary.linked_assessments} / {externalAssessmentsAudit.summary.unlinked_assessments}</dd>
                  <dt>Registros com referência profissional declarada</dt>
                  <dd>{externalAssessmentsAudit.summary.assessments_with_reference}</dd>
                  <dt>Registros com hash SHA-256 de documento</dt>
                  <dd>{externalAssessmentsAudit.summary.assessments_with_document_hash}</dd>
                  <dt>Vínculos ativos no método avaliação externa</dt>
                  <dd>{externalAssessmentsAudit.summary.total_external_evidence_links}</dd>
                  <dt>Candidatos de curadoria no catálogo (versão {externalAssessmentsAudit.curation_version})</dt>
                  <dd>{externalAssessmentsAudit.summary.catalog_curation_candidates}</dd>
                  <dt>Identidades / registros de linhagem (versão {externalAssessmentsAudit.lineage_version})</dt>
                  <dd>{externalAssessmentsAudit.summary.catalog_lineage_identities} / {externalAssessmentsAudit.summary.catalog_lineage_records}</dd>
                  <dt>Conversões normativas ou diagnósticos calculados</dt>
                  <dd>{externalAssessmentsAudit.summary.normative_conversions_computed} (abstenção explícita)</dd>
                </dl>

                <div className="analysis-export-bar" role="group" aria-label="Exportar auditoria de avaliações externas">
                  <button
                    type="button"
                    className="button secondary"
                    onClick={exportExternalAssessmentsJson}
                  >
                    Exportar avaliações externas (JSON)
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={exportExternalAssessmentsCsv}
                  >
                    Exportar avaliações externas (CSV)
                  </button>
                </div>
                {externalExportStatus && (
                  <p className="muted small" role="status">{externalExportStatus}</p>
                )}

                {externalAssessmentsAudit.by_instrument.length > 0 && (
                  <div className="chart-card">
                    <h3>Registros externos por instrumento (ordem alfabética)</h3>
                    <p className="muted small">
                      Barras descritivas: total de registros por instrumento (vinculados ao Atlas em destaque, sem vínculo em tom neutro), sem equivalência normativa.
                    </p>
                    <svg
                      role="img"
                      aria-label="Gráfico descritivo de avaliações externas registradas por instrumento, separando registros vinculados ao Atlas e sem vínculo"
                      viewBox={`0 0 640 ${instChartHeight}`}
                      className="external-audit-chart-svg"
                    >
                      {externalAssessmentsAudit.by_instrument.map((item, idx) => {
                        const y = 12 + idx * instRowHeight
                        const totalW = Math.max(4, Math.round((item.records_count / maxInstrumentRecords) * 260))
                        const linkedW = Math.round((item.linked_records / maxInstrumentRecords) * 260)
                        const labelText = item.instrument.length > 34
                          ? `${item.instrument.slice(0, 33)}…`
                          : item.instrument
                        return (
                          <g key={item.instrument} transform={`translate(0, ${y})`}>
                            <text x="0" y="16" fontSize="12" fill="currentColor">{labelText}</text>
                            <rect x="255" y="4" width={totalW} height="16" rx="3" fill="var(--line, #cbd5e1)" />
                            {linkedW > 0 && (
                              <rect x="255" y="4" width={linkedW} height="16" rx="3" fill="var(--accent, #2563eb)" />
                            )}
                            <text x={263 + totalW} y="16" fontSize="11" fill="currentColor">
                              {item.records_count} ({item.linked_records} vinc.)
                            </text>
                          </g>
                        )
                      })}
                    </svg>
                  </div>
                )}

                <h3>Agregado descritivo por instrumento registrado</h3>
                {externalAssessmentsAudit.by_instrument.length === 0 ? (
                  <p className="muted">Nenhuma avaliação externa registrada sob o consentimento ativo.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table" aria-label="Agregado descritivo por instrumento registrado">
                      <thead>
                        <tr>
                          <th scope="col">Instrumento</th>
                          <th scope="col">Registros</th>
                          <th scope="col">Datados</th>
                          <th scope="col">Vinculados ao Atlas</th>
                          <th scope="col">Elementos distintos</th>
                          <th scope="col">Janela de datas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {externalAssessmentsAudit.by_instrument.map((item) => (
                          <tr key={item.instrument}>
                            <td>{item.instrument}</td>
                            <td>{item.records_count}</td>
                            <td>{item.dated_records}</td>
                            <td>{item.linked_records}</td>
                            <td>{item.distinct_nodes_linked}</td>
                            <td>
                              {item.earliest_date && item.latest_date
                                ? item.earliest_date === item.latest_date
                                  ? shortDate(item.earliest_date)
                                  : `${shortDate(item.earliest_date)} a ${shortDate(item.latest_date)}`
                                : 'Sem data'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <h3>Inventário factual de avaliações externas registradas</h3>
                <div className="external-audit-filters" role="group" aria-label="Filtros descritivos de avaliações externas">
                  <button
                    type="button"
                    className={`chip-btn ${externalLinkageFilter === 'todas' ? 'active' : ''}`}
                    aria-pressed={externalLinkageFilter === 'todas'}
                    onClick={() => setExternalLinkageFilter('todas')}
                  >
                    Todos os vínculos
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${externalLinkageFilter === 'vinculada_ao_atlas' ? 'active' : ''}`}
                    aria-pressed={externalLinkageFilter === 'vinculada_ao_atlas'}
                    onClick={() => setExternalLinkageFilter('vinculada_ao_atlas')}
                  >
                    Vinculadas ao Atlas
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${externalLinkageFilter === 'sem_vinculo_no_atlas' ? 'active' : ''}`}
                    aria-pressed={externalLinkageFilter === 'sem_vinculo_no_atlas'}
                    onClick={() => setExternalLinkageFilter('sem_vinculo_no_atlas')}
                  >
                    Sem vínculo no Atlas
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${externalDateFilter === 'todas' ? 'active' : ''}`}
                    aria-pressed={externalDateFilter === 'todas'}
                    onClick={() => setExternalDateFilter('todas')}
                  >
                    Todas as datas
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${externalDateFilter === 'datada' ? 'active' : ''}`}
                    aria-pressed={externalDateFilter === 'datada'}
                    onClick={() => setExternalDateFilter('datada')}
                  >
                    Datadas
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${externalDateFilter === 'sem_data' ? 'active' : ''}`}
                    aria-pressed={externalDateFilter === 'sem_data'}
                    onClick={() => setExternalDateFilter('sem_data')}
                  >
                    Sem data
                  </button>
                  <div className="readiness-filter-group readiness-blocker-filter">
                    <label htmlFor="external-instrument-filter" className="readiness-filter-label">
                      Instrumento registrado
                    </label>
                    <select
                      id="external-instrument-filter"
                      className="readiness-filter-select"
                      value={externalInstrumentFilter}
                      onChange={(e) => setExternalInstrumentFilter(e.target.value)}
                    >
                      <option value="todos">Todos os instrumentos registrados</option>
                      {registeredExternalInstruments.map((instrument) => (
                        <option key={instrument} value={instrument}>{instrument}</option>
                      ))}
                    </select>
                  </div>

                  <div className="readiness-filter-group readiness-blocker-filter">
                    <label htmlFor="external-assessment-search" className="readiness-filter-label">
                      Buscar avaliação externa ou curadoria
                    </label>
                    <input
                      id="external-assessment-search"
                      data-testid="external-assessment-search"
                      type="search"
                      className="operational-filter-input"
                      placeholder="Ex.: instrumento, edição, medida, referência ou candidato"
                      value={externalAssessmentQuery}
                      onChange={(e) => setExternalAssessmentQuery(e.target.value)}
                    />
                  </div>

                  {hasActiveExternalFilters && (
                    <button
                      type="button"
                      className="button secondary"
                      onClick={resetExternalFilters}
                    >
                      Restaurar recorte de avaliações externas
                    </button>
                  )}
                </div>

                <p className="muted small" role="status" aria-live="polite" data-testid="external-audit-count">
                  Exibindo {filteredExternalAssessments.length} de {externalAssessmentsAudit.recorded_assessments.length} avaliação(ões) externa(s) registrada(s).
                </p>

                <div className="table-wrap">
                  <table className="data-table" aria-label="Inventário factual de avaliações externas registradas">
                    <thead>
                      <tr>
                        <th scope="col">Instrumento e edição</th>
                        <th scope="col">Medida e valor declarado</th>
                        <th scope="col">Data</th>
                        <th scope="col">Referência e hash</th>
                        <th scope="col">Vínculos no Atlas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredExternalAssessments.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="muted">
                            Nenhuma avaliação externa corresponde ao recorte selecionado.
                          </td>
                        </tr>
                      ) : (
                        filteredExternalAssessments.map((entry) => (
                          <tr key={entry.id}>
                            <td>
                              <strong>{entry.instrument}</strong>
                              <div className="muted small">{entry.edition}</div>
                            </td>
                            <td>
                              {entry.measure}: <strong>{entry.reported_value}</strong> {entry.unit}
                            </td>
                            <td>
                              <span className="external-audit-badge">
                                {entry.date_status === 'datada' ? shortDate(entry.assessed_on) : 'Sem data'}
                              </span>
                            </td>
                            <td>
                              <div>{entry.professional_reference}</div>
                              <div className="muted small">
                                {entry.document_sha256 ? `SHA-256: ${entry.document_sha256.slice(0, 12)}…` : 'Sem hash informado'}
                              </div>
                            </td>
                            <td>
                              {entry.linked_nodes.length === 0 ? (
                                <span className="external-audit-badge">Sem vínculo no Atlas</span>
                              ) : (
                                <ul className="compact-list">
                                  {entry.linked_nodes.map((node) => (
                                    <li key={node.node_id}>
                                      <a href={atlasHref(node.node_id)}>{node.label}</a>{' '}
                                      <span className="muted small">({node.node_id})</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <h3>Curadoria e cotejo documental do catálogo (ordem alfabética)</h3>
                <p className="muted small">
                  Manifesto de curadoria {externalAssessmentsAudit.curation_version} e linhagem {externalAssessmentsAudit.lineage_version}. A tabela é bibliográfica e não habilita aplicação ou pontuação automática.
                </p>
                <div className="table-wrap">
                  <table className="data-table" aria-label="Curadoria e cotejo documental do catálogo (ordem alfabética)">
                    <thead>
                      <tr>
                        <th scope="col">ID e instrumento</th>
                        <th scope="col">Direitos</th>
                        <th scope="col">Edição / Chave</th>
                        <th scope="col">Validação / Regulação</th>
                        <th scope="col">Construtos</th>
                        <th scope="col">Linhagem</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredExternalCuration.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="muted">
                            Nenhum candidato de curadoria corresponde à busca selecionada.
                          </td>
                        </tr>
                      ) : visibleCuration.map((cur) => (
                        <tr key={cur.instrument_id}>
                          <td>
                            <strong>{cur.instrument_id}</strong>
                            <div className="muted small">{cur.name}</div>
                          </td>
                          <td><span className="external-audit-badge">{cur.rights}</span></td>
                          <td>{cur.edition_match} / {cur.scoring}</td>
                          <td>{cur.validation} / {cur.regulatory}</td>
                          <td>{cur.linked_construct_count}</td>
                          <td>
                            {cur.lineage_canonical_id
                              ? `${cur.lineage_canonical_id} (${cur.lineage_relation ?? 'registro'})`
                              : 'Sem vínculo de linhagem'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="muted small" role="status" aria-live="polite" data-testid="external-curation-count">
                  Exibindo {visibleCuration.length} de {filteredExternalCuration.length} candidato(s) de curadoria no recorte ({externalAssessmentsAudit.catalog_curation.length} no catálogo).
                </p>
                {visibleCuration.length < filteredExternalCuration.length && (
                  <p>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => setExternalCurationLimit((prev) => prev + EXTERNAL_CURATION_PAGE_SIZE)}
                    >
                      Mostrar mais candidatos de curadoria ({visibleCuration.length} de {filteredExternalCuration.length})
                    </button>
                  </p>
                )}

                <p className="muted small">
                  Proveniência: <code>{externalAssessmentsAudit.schema}</code> v{externalAssessmentsAudit.version} (ontologia {externalAssessmentsAudit.ontology_release}, curadoria {externalAssessmentsAudit.curation_version}, consentimento {externalAssessmentsAudit.consent_version}). Política: {externalAssessmentsAudit.normative_policy}.
                </p>
              </section>
            )
          })()}

          {investigationPlansAudit && (() => {
            const normalizedInvestigationQuery = investigationPlansQuery.trim().toLocaleLowerCase('pt-BR')
            const protocolLabelById = new Map<string, string>()
            for (const row of investigationPlansAudit.by_protocol) protocolLabelById.set(row.protocol_id, row.protocol_label)
            for (const plan of investigationPlansAudit.plans) if (!protocolLabelById.has(plan.protocol_id)) protocolLabelById.set(plan.protocol_id, plan.protocol_label)
            for (const session of investigationPlansAudit.sessions) if (!protocolLabelById.has(session.protocol_id)) protocolLabelById.set(session.protocol_id, session.protocol_label)
            const registeredInvestigationProtocols = Array.from(protocolLabelById.entries())
              .map(([id, label]) => ({ id, label }))
              .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR') || a.id.localeCompare(b.id, 'pt-BR'))
            const matchesInvestigationQuery = (parts: Array<string | null | undefined>) =>
              normalizedInvestigationQuery === '' ||
              parts.filter((part): part is string => Boolean(part)).join(' ').toLocaleLowerCase('pt-BR').includes(normalizedInvestigationQuery)
            const filteredPlans = investigationPlansAudit.plans.filter((item) => {
              if (planAuthFilter !== 'todos' && item.authorization_state !== planAuthFilter) return false
              if (investigationProtocolFilter !== 'todos' && item.protocol_id !== investigationProtocolFilter) return false
              if (!matchesInvestigationQuery([item.title, item.protocol_id, item.protocol_label, item.plan_source, item.status, item.declared_context, item.temporality_mode])) return false
              return true
            })
            const filteredSessions = investigationPlansAudit.sessions.filter((item) => {
              if (sessionStatusFilter !== 'todas' && item.status !== sessionStatusFilter) return false
              if (investigationProtocolFilter !== 'todos' && item.protocol_id !== investigationProtocolFilter) return false
              if (investigationReuseFilter === 'com_reaproveitamento' && !item.contextual_reuse) return false
              if (investigationReuseFilter === 'sem_reaproveitamento' && item.contextual_reuse) return false
              if (!matchesInvestigationQuery([item.protocol_id, item.protocol_label, item.session_source, item.scope_id, item.status, item.declared_context])) return false
              return true
            })
            const hasActivePlanFilters =
              planAuthFilter !== 'todos' ||
              sessionStatusFilter !== 'todas' ||
              investigationProtocolFilter !== 'todos' ||
              investigationReuseFilter !== 'todas' ||
              investigationPlansQuery.trim() !== ''
            const resetInvestigationFilters = () => {
              setPlanAuthFilter('todos')
              setSessionStatusFilter('todas')
              setInvestigationProtocolFilter('todos')
              setInvestigationReuseFilter('todas')
              setInvestigationPlansQuery('')
            }
            const protoRows = investigationPlansAudit.by_protocol
            const maxProtoSessions = Math.max(1, ...protoRows.map((row) => Math.max(row.sessions_count, row.plans_count)))
            const chartHeight = Math.max(120, protoRows.length * 40 + 48)
            return (
              <section
                id="planos-investigacao"
                tabIndex={-1}
                className="section-card"
                aria-labelledby="investigation-plans-audit-title"
                aria-describedby="investigation-plans-audit-note"
              >
                <h2 id="investigation-plans-audit-title">Auditoria de planos de investigação, sessões guiadas e reaproveitamento contextual</h2>
                <p id="investigation-plans-audit-note" className="muted">
                  {INVESTIGATION_PLANS_ABSTENTION_NOTE}
                </p>

                <dl>
                  <dt>Planos de investigação registrados</dt>
                  <dd>{investigationPlansAudit.summary.recorded_plans}</dd>
                  <dt>Planos autorizados em escopo descritivo (consentimento ativo)</dt>
                  <dd>{investigationPlansAudit.summary.authorized_plans}</dd>
                  <dt>Planos que aguardam autorização profissional (consentimento separado)</dt>
                  <dd>{investigationPlansAudit.summary.awaiting_authorization_plans}</dd>
                  <dt>Sessões guiadas e de pesquisa (total / ativas / concluídas / interrompidas)</dt>
                  <dd>
                    {investigationPlansAudit.summary.guided_sessions_total} ({investigationPlansAudit.summary.active_sessions} ativa(s), {investigationPlansAudit.summary.completed_sessions} concluída(s), {investigationPlansAudit.summary.stopped_sessions} interrompida(s))
                  </dd>
                  <dt>Protocolos distintos referenciados</dt>
                  <dd>{investigationPlansAudit.summary.distinct_protocols}</dd>
                  <dt>Registros com reaproveitamento contextual</dt>
                  <dd>{investigationPlansAudit.summary.contextual_reuse_count}</dd>
                  <dt>Vínculos de evidência originados de sessões</dt>
                  <dd>{investigationPlansAudit.summary.evidence_links_total}</dd>
                  <dt>Lacunas documentadas de indicador / autorização</dt>
                  <dd>{investigationPlansAudit.summary.documented_indicator_gaps}</dd>
                  <dt>Regras de parada adaptativa / recomendações clínicas computadas</dt>
                  <dd>
                    {investigationPlansAudit.summary.adaptive_stopping_computed} parada(s) adaptativa(s) · {investigationPlansAudit.summary.clinical_recommendations_computed} recomendação(ões) clínica(s)
                  </dd>
                </dl>

                <div className="analysis-export-bar" role="group" aria-label="Exportação da auditoria de planos de investigação">
                  <button
                    type="button"
                    className="button secondary"
                    onClick={exportInvestigationPlansAuditJson}
                  >
                    Exportar planos de investigação (JSON)
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={exportInvestigationPlansAuditCsv}
                  >
                    Exportar planos de investigação (CSV)
                  </button>
                </div>
                {investigationPlansExportStatus && (
                  <p className="muted small" role="status" aria-live="polite" data-testid="investigation-plans-export-status">
                    {investigationPlansExportStatus}
                  </p>
                )}

                <h3>Distribuição descritiva por protocolo (ordem alfabética)</h3>
                {protoRows.length === 0 ? (
                  <p className="muted">Nenhum plano de investigação ou sessão guiada registrado sob o consentimento atual.</p>
                ) : (
                  <figure>
                    <svg
                      className="investigation-plans-chart-svg"
                      viewBox={`0 0 680 ${chartHeight}`}
                      role="img"
                      aria-label={`Gráfico descritivo de sessões por protocolo em ordem alfabética: ${protoRows.map((row) => `${row.protocol_label}: ${row.completed_sessions} concluída(s), ${row.active_sessions + row.stopped_sessions} ativa(s) ou interrompida(s)`).join('; ')}`}
                    >
                      <title>Sessões por protocolo (ordem alfabética)</title>
                      {protoRows.map((row, idx) => {
                        const y = 18 + idx * 40
                        const completedW = Math.round((row.completed_sessions / maxProtoSessions) * 320)
                        const otherCount = row.active_sessions + row.stopped_sessions
                        const otherW = Math.round((otherCount / maxProtoSessions) * 320)
                        const shortLabel = row.protocol_label.length > 30 ? `${row.protocol_label.slice(0, 29)}…` : row.protocol_label
                        return (
                          <g key={row.protocol_id} transform={`translate(0,${y})`}>
                            <text x="4" y="16" fontSize="12" fill="currentColor">{shortLabel}</text>
                            <rect x="240" y="3" width={Math.max(0, completedW)} height="16" rx="3" fill="var(--accent, #2563eb)" />
                            <rect x={240 + completedW} y="3" width={Math.max(0, otherW)} height="16" rx="3" fill="var(--muted-bar, #94a3b8)" />
                            <text x={248 + completedW + otherW} y="16" fontSize="11" fill="currentColor">
                              {row.completed_sessions} concl. / {otherCount} ativa·interr.
                            </text>
                          </g>
                        )
                      })}
                    </svg>
                    <figcaption className="muted small">
                      Barras descritivas por protocolo em ordem alfabética: sessões concluídas versus sessões ativas ou interrompidas. Sem escore, ranking ou parada adaptativa.
                    </figcaption>
                  </figure>
                )}

                {protoRows.length > 0 && (
                  <div className="table-scroll">
                    <table className="data-table">
                      <caption>Agregação factual por protocolo (ordem alfabética)</caption>
                      <thead>
                        <tr>
                          <th scope="col">Protocolo</th>
                          <th scope="col">Planos</th>
                          <th scope="col">Sessões</th>
                          <th scope="col">Concluídas</th>
                          <th scope="col">Ativas / Interrompidas</th>
                          <th scope="col">Reaproveitamento</th>
                          <th scope="col">Vínculos</th>
                          <th scope="col">Janela de datas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {protoRows.map((row) => (
                          <tr key={row.protocol_id}>
                            <td>
                              <strong>{row.protocol_label}</strong>
                              <div className="muted small"><code>{row.protocol_id}</code></div>
                            </td>
                            <td>{row.plans_count}</td>
                            <td>{row.sessions_count}</td>
                            <td>{row.completed_sessions}</td>
                            <td>{row.active_sessions} / {row.stopped_sessions}</td>
                            <td>{row.contextual_reuse_count}</td>
                            <td>{row.evidence_links_count}</td>
                            <td>
                              {row.earliest_date && row.latest_date
                                ? row.earliest_date === row.latest_date
                                  ? row.earliest_date
                                  : `${row.earliest_date} a ${row.latest_date}`
                                : 'Sem data'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <h3>Recorte descritivo de planos e sessões</h3>
                <div className="investigation-plans-filters" role="group" aria-label="Filtros descritivos de planos de investigação e sessões">
                  <div role="group" aria-label="Estado de autorização dos planos">
                    <span className="muted small">Autorização do plano: </span>
                    <button
                      type="button"
                      className={`chip-btn${planAuthFilter === 'todos' ? ' active' : ''}`}
                      aria-pressed={planAuthFilter === 'todos'}
                      onClick={() => setPlanAuthFilter('todos')}
                    >
                      Todos os planos
                    </button>
                    <button
                      type="button"
                      className={`chip-btn${planAuthFilter === 'autorizado_em_escopo_descritivo' ? ' active' : ''}`}
                      aria-pressed={planAuthFilter === 'autorizado_em_escopo_descritivo'}
                      onClick={() => setPlanAuthFilter('autorizado_em_escopo_descritivo')}
                    >
                      Autorizados (escopo descritivo)
                    </button>
                    <button
                      type="button"
                      className={`chip-btn${planAuthFilter === 'aguarda_autorizacao' ? ' active' : ''}`}
                      aria-pressed={planAuthFilter === 'aguarda_autorizacao'}
                      onClick={() => setPlanAuthFilter('aguarda_autorizacao')}
                    >
                      Aguarda autorização
                    </button>
                  </div>

                  <div role="group" aria-label="Estado das sessões guiadas">
                    <span className="muted small">Estado da sessão: </span>
                    <button
                      type="button"
                      className={`chip-btn${sessionStatusFilter === 'todas' ? ' active' : ''}`}
                      aria-pressed={sessionStatusFilter === 'todas'}
                      onClick={() => setSessionStatusFilter('todas')}
                    >
                      Todas as sessões
                    </button>
                    <button
                      type="button"
                      className={`chip-btn${sessionStatusFilter === 'ativa' ? ' active' : ''}`}
                      aria-pressed={sessionStatusFilter === 'ativa'}
                      onClick={() => setSessionStatusFilter('ativa')}
                    >
                      Ativas
                    </button>
                    <button
                      type="button"
                      className={`chip-btn${sessionStatusFilter === 'concluida' ? ' active' : ''}`}
                      aria-pressed={sessionStatusFilter === 'concluida'}
                      onClick={() => setSessionStatusFilter('concluida')}
                    >
                      Concluídas
                    </button>
                    <button
                      type="button"
                      className={`chip-btn${sessionStatusFilter === 'interrompida' ? ' active' : ''}`}
                      aria-pressed={sessionStatusFilter === 'interrompida'}
                      onClick={() => setSessionStatusFilter('interrompida')}
                    >
                      Interrompidas
                    </button>
                  </div>

                  <div className="readiness-filter-group readiness-blocker-filter">
                    <label htmlFor="investigation-protocol-filter" className="readiness-filter-label">
                      Protocolo registrado
                    </label>
                    <select
                      id="investigation-protocol-filter"
                      className="readiness-filter-select"
                      value={investigationProtocolFilter}
                      onChange={(e) => setInvestigationProtocolFilter(e.target.value)}
                    >
                      <option value="todos">Todos os protocolos registrados</option>
                      {registeredInvestigationProtocols.map((protocol) => (
                        <option key={protocol.id} value={protocol.id}>{protocol.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="readiness-filter-group readiness-blocker-filter">
                    <label htmlFor="investigation-reuse-filter" className="readiness-filter-label">
                      Reaproveitamento contextual
                    </label>
                    <select
                      id="investigation-reuse-filter"
                      className="readiness-filter-select"
                      value={investigationReuseFilter}
                      onChange={(e) => setInvestigationReuseFilter(e.target.value as InvestigationReuseFilter)}
                    >
                      <option value="todas">Todas as sessões quanto ao reaproveitamento</option>
                      <option value="com_reaproveitamento">Com reaproveitamento contextual</option>
                      <option value="sem_reaproveitamento">Sem reaproveitamento contextual</option>
                    </select>
                  </div>

                  <div className="readiness-filter-group readiness-blocker-filter">
                    <label htmlFor="investigation-plans-search" className="readiness-filter-label">
                      Buscar plano, protocolo ou contexto
                    </label>
                    <input
                      id="investigation-plans-search"
                      data-testid="investigation-plans-search"
                      type="search"
                      className="operational-filter-input"
                      placeholder="Ex.: título do plano, protocolo, origem ou contexto declarado"
                      value={investigationPlansQuery}
                      onChange={(e) => setInvestigationPlansQuery(e.target.value)}
                    />
                  </div>

                  <button
                    type="button"
                    className="button secondary"
                    disabled={!hasActivePlanFilters}
                    onClick={resetInvestigationFilters}
                  >
                    Restaurar recorte de planos e sessões
                  </button>
                </div>

                <h3>Inventário factual de planos de investigação</h3>
                <p className="muted small" role="status" aria-live="polite" data-testid="investigation-plans-count">
                  Exibindo {filteredPlans.length} de {investigationPlansAudit.plans.length} plano(s) de investigação registrado(s){normalizedInvestigationQuery !== '' ? ` para a busca “${investigationPlansQuery.trim()}”` : ''}.
                </p>
                {filteredPlans.length === 0 ? (
                  <p className="muted">Nenhum plano de investigação corresponde ao recorte selecionado.</p>
                ) : (
                  <div className="table-scroll">
                    <table className="data-table">
                      <caption>Planos de investigação registrados (ordem alfabética por protocolo e título)</caption>
                      <thead>
                        <tr>
                          <th scope="col">Plano / Protocolo</th>
                          <th scope="col">Autorização vs. Consentimento</th>
                          <th scope="col">Estado</th>
                          <th scope="col">Orçamento / Nível</th>
                          <th scope="col">Datas (criação / atualização)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPlans.map((plan) => (
                          <tr key={plan.id}>
                            <td>
                              <strong>{plan.title}</strong>
                              <div className="muted small"><code>{plan.protocol_id}</code> · {plan.protocol_label}</div>
                            </td>
                            <td>
                              <span className="investigation-plans-badge">
                                {plan.authorization_state === 'aguarda_autorizacao' ? 'Aguarda autorização' : 'Autorizado (descritivo)'}
                              </span>
                              <div className="muted small">Consentimento: {plan.consent_active ? 'ativo' : 'inativo'}</div>
                            </td>
                            <td>{plan.status}</td>
                            <td>
                              {plan.budget_minutes !== null
                                ? `${plan.budget_minutes} min · esforço ${plan.budget_effort ?? '—'} · nível ${plan.depth_level ?? '—'}`
                                : `${plan.protocol_count} protocolo · ${plan.session_count} sessão`}
                            </td>
                            <td>
                              {plan.created_at.slice(0, 10)} / {plan.updated_at.slice(0, 10)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <h3>Inventário factual de sessões guiadas e de pesquisa</h3>
                <p className="muted small" role="status" aria-live="polite" data-testid="investigation-sessions-count">
                  Exibindo {filteredSessions.length} de {investigationPlansAudit.sessions.length} sessão(ões) registrada(s){normalizedInvestigationQuery !== '' ? ` para a busca “${investigationPlansQuery.trim()}”` : ''}.
                </p>
                {filteredSessions.length === 0 ? (
                  <p className="muted">Nenhuma sessão corresponde ao recorte selecionado.</p>
                ) : (
                  <div className="table-scroll">
                    <table className="data-table">
                      <caption>Sessões guiadas e de pesquisa registradas (ordem alfabética por protocolo e início)</caption>
                      <thead>
                        <tr>
                          <th scope="col">Protocolo / Origem</th>
                          <th scope="col">Estado</th>
                          <th scope="col">Autorização</th>
                          <th scope="col">Reaproveitamento contextual</th>
                          <th scope="col">Vínculos</th>
                          <th scope="col">Janela (início / fim)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSessions.map((session) => (
                          <tr key={session.id}>
                            <td>
                              <strong>{session.protocol_label}</strong>
                              <div className="muted small"><code>{session.protocol_id}</code> · {session.session_source}</div>
                            </td>
                            <td>{session.status}</td>
                            <td>
                              <span className="investigation-plans-badge">
                                {session.authorization_state === 'aguarda_autorizacao' ? 'Aguarda autorização' : 'Autorizado (descritivo)'}
                              </span>
                            </td>
                            <td>{session.contextual_reuse ? 'Sim (reaproveitamento registrado)' : 'Não'}</td>
                            <td>{session.evidence_links_count}</td>
                            <td>
                              {session.started_at.slice(0, 10)}{session.ended_at ? ` a ${session.ended_at.slice(0, 10)}` : ' (em aberto)'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <p className="muted small">
                  Proveniência: <code>{investigationPlansAudit.schema}</code> v{investigationPlansAudit.version} (ontologia {investigationPlansAudit.ontology_release}, consentimento {investigationPlansAudit.consent_version}). Política: {investigationPlansAudit.stopping_policy}.
                </p>
              </section>
            )
          })()}


          {digitalSourcesAudit && (() => {
            const sortDigitalSourcesBreakdown = (rows: DigitalSourcesAudit['by_context']) =>
              [...rows].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR') || a.code.localeCompare(b.code, 'pt-BR'))
            const digitalSourceExtractorOptions = sortDigitalSourcesBreakdown(digitalSourcesAudit.by_extractor_version)
            const digitalSourceContextOptions = sortDigitalSourcesBreakdown(digitalSourcesAudit.by_context)
            const normalizedDigitalSourcesQuery = digitalSourcesQuery.trim().toLocaleLowerCase('pt-BR')
            const matchesDigitalSourcesQuery = (item: DigitalSourcesAudit['inventory'][number]) => {
              if (normalizedDigitalSourcesQuery === '') return true
              const haystack = [
                item.id,
                item.channel,
                digitalSourceChannelLabels[item.channel] ?? '',
                item.context ?? 'sem_contexto',
                item.context ? (digitalSourceContextLabels[item.context] ?? '') : digitalSourceContextLabels.sem_contexto,
                item.theme ?? 'sem_tema',
                item.theme ? (digitalSourceThemeLabels[item.theme] ?? '') : digitalSourceThemeLabels.sem_tema,
                item.extractor_version,
                item.consent_version,
                item.status,
                digitalSourceStatusLabels[item.status] ?? '',
                ...item.linked_targets,
              ].join(' ').toLocaleLowerCase('pt-BR')
              return haystack.includes(normalizedDigitalSourcesQuery)
            }

            const hasDigitalSourcesFilter =
              digitalSourceStatusFilter !== 'todos'
              || digitalSourceChannelFilter !== 'todos'
              || digitalSourceExtractorFilter !== 'todos'
              || digitalSourceContextFilter !== 'todos'
              || normalizedDigitalSourcesQuery !== ''
              || digitalSourceDateFrom !== ''
              || digitalSourceDateTo !== ''

            const filteredDigitalSources = digitalSourcesAudit.inventory.filter((item) => {
              if (digitalSourceStatusFilter !== 'todos' && item.status !== digitalSourceStatusFilter) return false
              if (digitalSourceChannelFilter !== 'todos' && item.channel !== digitalSourceChannelFilter) return false
              if (digitalSourceExtractorFilter !== 'todos' && item.extractor_version !== digitalSourceExtractorFilter) return false
              if (digitalSourceContextFilter !== 'todos' && (item.context ?? 'sem_contexto') !== digitalSourceContextFilter) return false
              if (!matchesDigitalSourcesQuery(item)) return false
              const itemDate = item.recorded_at.slice(0, 10)
              if (digitalSourceDateFrom !== '' && itemDate < digitalSourceDateFrom) return false
              if (digitalSourceDateTo !== '' && itemDate > digitalSourceDateTo) return false
              return true
            })

            const chartRows = [
              ...digitalSourcesAudit.by_channel.map((row) => ({ key: `canal-${row.code}`, label: `Canal: ${row.label}`, count: row.count, kind: 'canal' as const })),
              ...digitalSourcesAudit.by_status.map((row) => ({ key: `estado-${row.code}`, label: `Estado: ${row.label}`, count: row.count, kind: 'estado' as const })),
            ]
            const maxChartCount = Math.max(1, ...chartRows.map((r) => r.count))
            const chartHeight = Math.max(140, chartRows.length * 32 + 44)

            return (
              <section id="fontes-digitais" className="section-card" tabIndex={-1} aria-labelledby="digital-sources-audit-title">
                <h2 id="digital-sources-audit-title">Fontes digitais, extratores e revogação</h2>
                <p className="muted" role="note">
                  {DIGITAL_SOURCES_ABSTENTION_NOTE} ({digitalSourcesAudit.epistemic_limits.abstention_statement})
                </p>

                <div className="analysis-export-bar" role="group" aria-label="Exportação descritiva da auditoria de fontes digitais">
                  <button type="button" className="button secondary" onClick={exportDigitalSourcesAuditJson}>
                    Exportar fontes digitais (JSON)
                  </button>
                  <button type="button" className="button secondary" onClick={exportDigitalSourcesAuditCsv}>
                    Exportar fontes digitais (CSV)
                  </button>
                </div>
                {digitalSourcesExportStatus && <p className="muted small" role="status">{digitalSourcesExportStatus}</p>}

                <dl className="summary">
                  <dt>Fontes registradas</dt>
                  <dd>{digitalSourcesAudit.summary.total_sources}</dd>
                  <dt>Ativas</dt>
                  <dd>{digitalSourcesAudit.summary.active_sources}</dd>
                  <dt>Indisponíveis</dt>
                  <dd>{digitalSourcesAudit.summary.unavailable_sources}</dd>
                  <dt>Revogadas</dt>
                  <dd>{digitalSourcesAudit.summary.revoked_sources}</dd>
                  <dt>Vinculadas a evidências</dt>
                  <dd>{digitalSourcesAudit.summary.linked_sources} ({digitalSourcesAudit.summary.total_evidence_links} vínculo(s))</dd>
                  <dt>Versões de extrator</dt>
                  <dd>{digitalSourcesAudit.summary.distinct_extractors}</dd>
                </dl>

                <p className="muted small">
                  Somas descritivas em fontes ativas: {digitalSourcesAudit.summary.total_characters} caractere(s) · {digitalSourcesAudit.summary.total_words} palavra(s) · {digitalSourcesAudit.summary.total_distinct_words} palavra(s) distinta(s) · {digitalSourcesAudit.summary.total_nonempty_lines} linha(s) não vazia(s) · {digitalSourcesAudit.summary.total_document_units} unidade(s) documental(is). Versões de consentimento distintas: {digitalSourcesAudit.summary.distinct_consent_versions}.
                </p>

                <figure className="chart-card" aria-labelledby="digital-sources-chart-title" aria-describedby="digital-sources-chart-note">
                  <figcaption><h3 id="digital-sources-chart-title">Distribuição descritiva por canal e estado (ordem alfabética)</h3></figcaption>
                  <svg
                    className="digital-sources-chart-svg"
                    role="img"
                    aria-label="Distribuição descritiva de fontes digitais por canal e estado em ordem alfabética"
                    viewBox={`0 0 640 ${chartHeight}`}
                    focusable="false"
                  >
                    <title>Fontes digitais por canal e estado em ordem alfabética</title>
                    {chartRows.map((row, idx) => {
                      const y = 20 + idx * 32
                      const barWidth = Math.round((row.count / maxChartCount) * 340)
                      return (
                        <g key={row.key} transform={`translate(0, ${y})`}>
                          <text x="8" y="16" fontSize="12" fill="currentColor">{row.label}</text>
                          <rect x="230" y="4" width="340" height="16" rx="3" fill="var(--line)" />
                          {row.count > 0 && (
                            <rect
                              x="230"
                              y="4"
                              width={Math.max(4, barWidth)}
                              height="16"
                              rx="3"
                              fill={row.kind === 'canal' ? 'var(--accent)' : 'var(--accent-strong, var(--accent))'}
                            />
                          )}
                          <text x="580" y="16" fontSize="12" fill="currentColor">{row.count}</text>
                        </g>
                      )
                    })}
                  </svg>
                  <p id="digital-sources-chart-note" className="muted small">
                    Barras horizontais estritamente descritivas em ordem alfabética por canal e estado; sem ranking, sem escores lexicais e sem inferência de personalidade ou afeto.
                  </p>
                </figure>

                <h3>Detalhamento descritivo por dimensão (ordem alfabética)</h3>
                <div className="digital-sources-breakdowns">
                  <div className="table-scroll">
                    <table className="data-table">
                      <caption>Fontes digitais por canal e estado</caption>
                      <thead>
                        <tr>
                          <th scope="col">Dimensão</th>
                          <th scope="col">Código</th>
                          <th scope="col">Rótulo</th>
                          <th scope="col">Fontes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {digitalSourcesAudit.by_channel.map((row) => (
                          <tr key={`ch-${row.code}`}>
                            <td>Canal</td>
                            <td><code>{row.code}</code></td>
                            <td>{row.label}</td>
                            <td>{row.count}</td>
                          </tr>
                        ))}
                        {digitalSourcesAudit.by_status.map((row) => (
                          <tr key={`st-${row.code}`}>
                            <td>Estado</td>
                            <td><code>{row.code}</code></td>
                            <td>{row.label}</td>
                            <td>{row.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="table-scroll">
                    <table className="data-table">
                      <caption>Fontes digitais por contexto e tema declarados</caption>
                      <thead>
                        <tr>
                          <th scope="col">Dimensão</th>
                          <th scope="col">Código</th>
                          <th scope="col">Rótulo</th>
                          <th scope="col">Fontes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {digitalSourcesAudit.by_context.map((row) => (
                          <tr key={`ctx-${row.code}`}>
                            <td>Contexto</td>
                            <td><code>{row.code}</code></td>
                            <td>{row.label}</td>
                            <td>{row.count}</td>
                          </tr>
                        ))}
                        {digitalSourcesAudit.by_theme.map((row) => (
                          <tr key={`thm-${row.code}`}>
                            <td>Tema</td>
                            <td><code>{row.code}</code></td>
                            <td>{row.label}</td>
                            <td>{row.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="table-scroll">
                    <table className="data-table">
                      <caption>Proveniência por versão de extrator e versão de consentimento</caption>
                      <thead>
                        <tr>
                          <th scope="col">Dimensão</th>
                          <th scope="col">Versão</th>
                          <th scope="col">Fontes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {digitalSourcesAudit.by_extractor_version.length === 0 && digitalSourcesAudit.by_consent_version.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="muted">Nenhuma fonte digital registrada ainda.</td>
                          </tr>
                        ) : (
                          <>
                            {digitalSourcesAudit.by_extractor_version.map((row) => (
                              <tr key={`ext-${row.code}`}>
                                <td>Extrator</td>
                                <td><code>{row.label}</code></td>
                                <td>{row.count}</td>
                              </tr>
                            ))}
                            {digitalSourcesAudit.by_consent_version.map((row) => (
                              <tr key={`con-${row.code}`}>
                                <td>Consentimento</td>
                                <td><code>{row.label}</code></td>
                                <td>{row.count}</td>
                              </tr>
                            ))}
                          </>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <h3>Recorte descritivo do inventário de fontes digitais</h3>
                <div className="digital-sources-filters" role="group" aria-label="Filtros descritivos de fontes digitais">
                  <div>
                    <label htmlFor="digital-sources-status-filter" className="muted small">Estado da fonte digital</label>
                    <select
                      id="digital-sources-status-filter"
                      value={digitalSourceStatusFilter}
                      onChange={(e) => setDigitalSourceStatusFilter(e.target.value as DigitalSourceStatusFilter)}
                    >
                      <option value="todos">Todos os estados</option>
                      <option value="ativa">Ativa</option>
                      <option value="indisponivel">Indisponível</option>
                      <option value="revogada">Revogada</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="digital-sources-channel-filter" className="muted small">Canal da fonte digital</label>
                    <select
                      id="digital-sources-channel-filter"
                      value={digitalSourceChannelFilter}
                      onChange={(e) => setDigitalSourceChannelFilter(e.target.value as DigitalSourceChannelFilter)}
                    >
                      <option value="todos">Todos os canais</option>
                      <option value="arquivo_csv">Arquivo CSV</option>
                      <option value="arquivo_json">Arquivo JSON</option>
                      <option value="arquivo_txt">Arquivo TXT</option>
                      <option value="texto_colado">Texto colado</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="digital-sources-extractor-filter" className="muted small">Versão de extrator das fontes digitais</label>
                    <select
                      id="digital-sources-extractor-filter"
                      value={digitalSourceExtractorFilter}
                      onChange={(e) => setDigitalSourceExtractorFilter(e.target.value)}
                    >
                      <option value="todos">Todas as versões de extrator</option>
                      {digitalSourceExtractorOptions.map((row) => (
                        <option key={row.code} value={row.code}>{row.label} ({row.count})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="digital-sources-context-filter" className="muted small">Âmbito contextual das fontes digitais</label>
                    <select
                      id="digital-sources-context-filter"
                      value={digitalSourceContextFilter}
                      onChange={(e) => setDigitalSourceContextFilter(e.target.value)}
                    >
                      <option value="todos">Todos os contextos declarados</option>
                      {digitalSourceContextOptions.map((row) => (
                        <option key={row.code} value={row.code}>{row.label} ({row.count})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="digital-sources-search" className="muted small">Buscar no recorte de fontes digitais</label>
                    <input
                      id="digital-sources-search"
                      data-testid="digital-sources-search"
                      type="search"
                      placeholder="Ex.: identificador, canal, contexto, tema, extrator, consentimento, estado ou vínculo"
                      value={digitalSourcesQuery}
                      onChange={(e) => setDigitalSourcesQuery(e.target.value)}
                    />
                  </div>

                  <div>
                    <label htmlFor="digital-sources-date-from" className="muted small">Registro digital a partir de</label>
                    <input
                      id="digital-sources-date-from"
                      type="date"
                      value={digitalSourceDateFrom}
                      onChange={(e) => setDigitalSourceDateFrom(e.target.value)}
                    />
                  </div>

                  <div>
                    <label htmlFor="digital-sources-date-to" className="muted small">Registro digital até</label>
                    <input
                      id="digital-sources-date-to"
                      type="date"
                      value={digitalSourceDateTo}
                      onChange={(e) => setDigitalSourceDateTo(e.target.value)}
                    />
                  </div>

                  <button
                    type="button"
                    className="button secondary"
                    disabled={!hasDigitalSourcesFilter}
                    onClick={() => {
                      setDigitalSourceStatusFilter('todos')
                      setDigitalSourceChannelFilter('todos')
                      setDigitalSourceExtractorFilter('todos')
                      setDigitalSourceContextFilter('todos')
                      setDigitalSourcesQuery('')
                      setDigitalSourceDateFrom('')
                      setDigitalSourceDateTo('')
                    }}
                  >
                    Restaurar recorte de fontes digitais
                  </button>
                </div>

                <h3>Inventário factual de fontes digitais</h3>
                <p className="muted small" role="status" aria-live="polite" data-testid="digital-sources-inventory-count">
                  Exibindo {filteredDigitalSources.length} de {digitalSourcesAudit.inventory.length} fonte(s) digital(is) registrada(s){normalizedDigitalSourcesQuery !== '' ? ` para a busca “${digitalSourcesQuery.trim()}”` : ''}.
                </p>
                {filteredDigitalSources.length === 0 ? (
                  <p className="muted">Nenhuma fonte digital corresponde ao recorte selecionado.</p>
                ) : (
                  <div className="table-scroll">
                    <table className="data-table">
                      <caption>Inventário factual de fontes digitais (registro mais recente primeiro, sem texto bruto)</caption>
                      <thead>
                        <tr>
                          <th scope="col">Estado / Registro</th>
                          <th scope="col">Canal</th>
                          <th scope="col">Contexto / Tema</th>
                          <th scope="col">Extrator / Consentimento</th>
                          <th scope="col">Contagens descritivas</th>
                          <th scope="col">Vínculos de evidência</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDigitalSources.map((entry) => (
                          <tr key={entry.id}>
                            <td>
                              <span className="digital-sources-badge">
                                {digitalSourceStatusLabels[entry.status] ?? entry.status}
                              </span>
                              <div className="muted small">
                                {entry.recorded_at.slice(0, 10)}
                                {entry.revoked_at ? ` · revogada em ${entry.revoked_at.slice(0, 10)}` : ''}
                                {entry.missing_reason ? ` · motivo: ${entry.missing_reason}` : ''}
                              </div>
                            </td>
                            <td>
                              {digitalSourceChannelLabels[entry.channel] ?? entry.channel}
                              <div className="muted small"><code>{entry.channel}</code></div>
                            </td>
                            <td>
                              {entry.context ? (digitalSourceContextLabels[entry.context] ?? entry.context) : 'Sem contexto declarado'}
                              <div className="muted small">
                                {entry.theme ? (digitalSourceThemeLabels[entry.theme] ?? entry.theme) : 'Sem tema declarado'}
                              </div>
                            </td>
                            <td>
                              <code>{entry.extractor_version}</code>
                              <div className="muted small">Consentimento <code>{entry.consent_version}</code></div>
                            </td>
                            <td>
                              {entry.status === 'ativa' ? (
                                <span className="small">
                                  {entry.characters ?? 0} car. · {entry.words ?? 0} pal. · {entry.distinct_words ?? 0} dist. · {entry.nonempty_lines ?? 0} lin. · {entry.document_units ?? 0} unid.
                                </span>
                              ) : (
                                <span className="muted small">Sem contagens ({digitalSourceStatusLabels[entry.status] ?? entry.status})</span>
                              )}
                            </td>
                            <td>
                              {entry.linked_evidence_count}
                              {entry.linked_targets.length > 0 && (
                                <div className="muted small">
                                  {entry.linked_targets.map((target) => (
                                    <code key={target}>{target} </code>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <p className="muted small">
                  Proveniência: <code>{digitalSourcesAudit.schema}</code> v{digitalSourcesAudit.version} (ontologia {digitalSourcesAudit.ontology_release}, consentimento {digitalSourcesAudit.consent_version}, gerado em {digitalSourcesAudit.generated_at}). Guardrails: {digitalSourcesAudit.epistemic_limits.personality_inference_computed} inferência(s) de personalidade, {digitalSourcesAudit.epistemic_limits.sentiment_inference_computed} de sentimento/afeto, {digitalSourcesAudit.epistemic_limits.lexical_scores_computed} escore(s) lexical(is), {digitalSourcesAudit.epistemic_limits.raw_text_exposed} texto(s) bruto(s) exposto(s), {digitalSourcesAudit.epistemic_limits.ranking_computed} ranking(s).
                </p>
              </section>
            )
          })()}

          {personalEntriesAudit && (() => {
            const sortPersonalEntriesBreakdown = (rows: PersonalEntriesAudit['by_activity']) =>
              [...rows].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR') || a.code.localeCompare(b.code, 'pt-BR'))
            const personalEntryActivityOptions = sortPersonalEntriesBreakdown(personalEntriesAudit.by_activity)
            const personalEntryVersionOptions = sortPersonalEntriesBreakdown(personalEntriesAudit.by_activity_version)
            const personalEntryContextOptions = sortPersonalEntriesBreakdown(personalEntriesAudit.by_context)
            const normalizedPersonalEntriesQuery = personalEntriesQuery.trim().toLocaleLowerCase('pt-BR')
            // Busca restrita a metadados estruturados: nunca alcança narrativa nem apelido.
            const matchesPersonalEntriesQuery = (entry: PersonalEntriesAudit['inventory'][number]) => {
              if (normalizedPersonalEntriesQuery === '') return true
              const contextCode = entry.context ?? 'sem_contexto'
              const haystack = [
                entry.id,
                entry.activity_id,
                personalEntryActivityLabels[entry.activity_id] ?? '',
                entry.activity_version,
                `${entry.activity_id}@${entry.activity_version}`,
                contextCode,
                digitalSourceContextLabels[contextCode] ?? '',
                entry.consent_version,
                entry.consent_alignment,
                personalEntryAlignmentLabels[entry.consent_alignment] ?? '',
                ...entry.linked_targets,
              ].join(' ').toLocaleLowerCase('pt-BR')
              return haystack.includes(normalizedPersonalEntriesQuery)
            }

            const filteredPersonalEntries = personalEntriesAudit.inventory.filter((entry) => {
              if (personalEntryAlignmentFilter !== 'todos' && entry.consent_alignment !== personalEntryAlignmentFilter) return false
              if (personalEntryActivityFilter !== 'todos' && entry.activity_id !== personalEntryActivityFilter) return false
              if (personalEntryVersionFilter !== 'todos' && `${entry.activity_id}@${entry.activity_version}` !== personalEntryVersionFilter) return false
              if (personalEntryContextFilter !== 'todos' && (entry.context ?? 'sem_contexto') !== personalEntryContextFilter) return false
              if (!matchesPersonalEntriesQuery(entry)) return false
              const entryDate = entry.recorded_at.slice(0, 10)
              if (personalEntryDateFrom && entryDate < personalEntryDateFrom) return false
              if (personalEntryDateTo && entryDate > personalEntryDateTo) return false
              return true
            })

            const resetPersonalEntriesFilters = () => {
              setPersonalEntryAlignmentFilter('todos')
              setPersonalEntryActivityFilter('todos')
              setPersonalEntryVersionFilter('todos')
              setPersonalEntryContextFilter('todos')
              setPersonalEntriesQuery('')
              setPersonalEntryDateFrom('')
              setPersonalEntryDateTo('')
            }

            const chartRows: { key: string; label: string; count: number; kind: 'atividade' | 'alinhamento' }[] = [
              ...personalEntriesAudit.by_activity.map((row) => ({
                key: `atividade-${row.code}`,
                label: `Atividade: ${row.label}`,
                count: row.count,
                kind: 'atividade' as const,
              })),
              ...personalEntriesAudit.by_consent_alignment.map((row) => ({
                key: `alinhamento-${row.code}`,
                label: `Consentimento: ${row.label}`,
                count: row.count,
                kind: 'alinhamento' as const,
              })),
            ]
            const maxChartCount = Math.max(1, ...chartRows.map((row) => row.count))
            const chartHeight = Math.max(140, chartRows.length * 32 + 44)

            return (
              <section id="registros-pessoais" className="section-card" tabIndex={-1} aria-labelledby="personal-entries-audit-title">
                <h2 id="personal-entries-audit-title">Registros pessoais, versões de atividade e vínculos</h2>
                <p className="muted" role="note">
                  {PERSONAL_ENTRIES_ABSTENTION_NOTE} ({personalEntriesAudit.epistemic_limits.abstention_statement})
                </p>

                <div className="analysis-export-bar" role="group" aria-label="Exportação descritiva da auditoria de registros pessoais">
                  <button type="button" className="button secondary" onClick={exportPersonalEntriesAuditJson}>
                    Exportar registros pessoais (JSON)
                  </button>
                  <button type="button" className="button secondary" onClick={exportPersonalEntriesAuditCsv}>
                    Exportar registros pessoais (CSV)
                  </button>
                </div>
                {personalEntriesExportStatus && <p className="muted small" role="status">{personalEntriesExportStatus}</p>}

                <dl className="summary">
                  <dt>Registros pessoais</dt>
                  <dd>{personalEntriesAudit.summary.total_entries}</dd>
                  <dt>Consentimento vigente</dt>
                  <dd>{personalEntriesAudit.summary.active_consent_entries}</dd>
                  <dt>Consentimento anterior</dt>
                  <dd>{personalEntriesAudit.summary.prior_consent_entries}</dd>
                  <dt>Vinculados a evidências</dt>
                  <dd>{personalEntriesAudit.summary.linked_entries} ({personalEntriesAudit.summary.total_evidence_links} vínculo(s))</dd>
                  <dt>Atividades distintas</dt>
                  <dd>{personalEntriesAudit.summary.distinct_activities}</dd>
                  <dt>Versões de atividade</dt>
                  <dd>{personalEntriesAudit.summary.distinct_activity_versions}</dd>
                </dl>

                <p className="muted small">
                  Metadados descritivos de proveniência: {personalEntriesAudit.summary.unlinked_entries} registro(s) sem vínculo no Atlas · {personalEntriesAudit.summary.distinct_contexts} contexto(s) distinto(s) observado(s) · {personalEntriesAudit.summary.distinct_consent_versions} versão(ões) de consentimento distinta(s) · consentimento vigente <code>{personalEntriesAudit.profile_state.active_consent_version}</code> aceito em <code>{personalEntriesAudit.profile_state.active_consent_accepted_at}</code>.
                </p>

                <figure className="chart-card" aria-labelledby="personal-entries-chart-title" aria-describedby="personal-entries-chart-note">
                  <figcaption><h3 id="personal-entries-chart-title">Distribuição descritiva por atividade e alinhamento de consentimento (ordem alfabética)</h3></figcaption>
                  <svg
                    className="personal-entries-chart-svg"
                    role="img"
                    aria-label="Distribuição descritiva de registros pessoais por atividade e alinhamento de consentimento em ordem alfabética"
                    viewBox={`0 0 640 ${chartHeight}`}
                    focusable="false"
                  >
                    <title>Registros pessoais por atividade e alinhamento de consentimento em ordem alfabética</title>
                    {chartRows.map((row, idx) => {
                      const y = 20 + idx * 32
                      const barWidth = Math.round((row.count / maxChartCount) * 320)
                      return (
                        <g key={row.key} transform={`translate(0, ${y})`}>
                          <text x="8" y="16" fontSize="12" fill="currentColor">{row.label}</text>
                          <rect x="255" y="4" width="320" height="16" rx="3" fill="var(--line)" />
                          {row.count > 0 && (
                            <rect
                              x="255"
                              y="4"
                              width={Math.max(4, barWidth)}
                              height="16"
                              rx="3"
                              fill={row.kind === 'atividade' ? 'var(--accent)' : 'var(--accent-strong, var(--accent))'}
                            />
                          )}
                          <text x="585" y="16" fontSize="12" fill="currentColor">{row.count}</text>
                        </g>
                      )
                    })}
                  </svg>
                  <p id="personal-entries-chart-note" className="muted small">
                    Barras horizontais estritamente descritivas em ordem alfabética por atividade e alinhamento de consentimento; sem ranking, sem inferência de personalidade, sem inferência clínica ou afetiva e sem exposição de narrativas ou apelido.
                  </p>
                </figure>

                <h3>Detalhamento descritivo por dimensão (ordem alfabética)</h3>
                <div className="personal-entries-breakdowns">
                  <div className="table-scroll">
                    <table className="data-table">
                      <caption>Contagens por versão de atividade (ordem alfabética)</caption>
                      <thead>
                        <tr>
                          <th scope="col">Versão de atividade</th>
                          <th scope="col">Código</th>
                          <th scope="col">Registros</th>
                        </tr>
                      </thead>
                      <tbody>
                        {personalEntriesAudit.by_activity_version.length === 0 ? (
                          <tr><td colSpan={3} className="muted">Nenhum registro pessoal encontrado.</td></tr>
                        ) : personalEntriesAudit.by_activity_version.map((row) => (
                          <tr key={row.code}>
                            <td>{row.label}</td>
                            <td><code>{row.code}</code></td>
                            <td>{row.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="table-scroll">
                    <table className="data-table">
                      <caption>Contagens por contexto declarado (ordem alfabética)</caption>
                      <thead>
                        <tr>
                          <th scope="col">Contexto</th>
                          <th scope="col">Código</th>
                          <th scope="col">Registros</th>
                        </tr>
                      </thead>
                      <tbody>
                        {personalEntriesAudit.by_context.map((row) => (
                          <tr key={row.code}>
                            <td>{row.label}</td>
                            <td><code>{row.code}</code></td>
                            <td>{row.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="table-scroll">
                    <table className="data-table">
                      <caption>Contagens por versão de consentimento (ordem alfabética)</caption>
                      <thead>
                        <tr>
                          <th scope="col">Versão de consentimento</th>
                          <th scope="col">Registros</th>
                        </tr>
                      </thead>
                      <tbody>
                        {personalEntriesAudit.by_consent_version.length === 0 ? (
                          <tr><td colSpan={2} className="muted">Nenhuma versão de consentimento registrada.</td></tr>
                        ) : personalEntriesAudit.by_consent_version.map((row) => (
                          <tr key={row.code}>
                            <td><code>{row.label}</code></td>
                            <td>{row.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <h3>Inventário de registros pessoais (metadados estruturados)</h3>
                <div className="personal-entries-filters" role="group" aria-label="Filtros do inventário de registros pessoais">
                  <div>
                    <label htmlFor="personal-entries-alignment-filter" className="muted small">Alinhamento de consentimento dos registros pessoais</label>
                    <select
                      id="personal-entries-alignment-filter"
                      value={personalEntryAlignmentFilter}
                      onChange={(e) => setPersonalEntryAlignmentFilter(e.target.value as PersonalEntryAlignmentFilter)}
                    >
                      <option value="todos">Todos os alinhamentos</option>
                      <option value="consentimento_vigente">Consentimento vigente</option>
                      <option value="consentimento_anterior">Consentimento anterior</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="personal-entries-activity-filter" className="muted small">Atividade dos registros pessoais</label>
                    <select
                      id="personal-entries-activity-filter"
                      value={personalEntryActivityFilter}
                      onChange={(e) => setPersonalEntryActivityFilter(e.target.value)}
                    >
                      <option value="todos">Todas as atividades</option>
                      {personalEntryActivityOptions.map((row) => (
                        <option key={row.code} value={row.code}>{row.label} ({row.count})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="personal-entries-version-filter" className="muted small">Versão de atividade dos registros pessoais</label>
                    <select
                      id="personal-entries-version-filter"
                      value={personalEntryVersionFilter}
                      onChange={(e) => setPersonalEntryVersionFilter(e.target.value)}
                    >
                      <option value="todos">Todas as versões de atividade</option>
                      {personalEntryVersionOptions.map((row) => (
                        <option key={row.code} value={row.code}>{row.label} ({row.count})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="personal-entries-context-filter" className="muted small">Âmbito contextual dos registros pessoais</label>
                    <select
                      id="personal-entries-context-filter"
                      value={personalEntryContextFilter}
                      onChange={(e) => setPersonalEntryContextFilter(e.target.value)}
                    >
                      <option value="todos">Todos os contextos declarados</option>
                      {personalEntryContextOptions.map((row) => (
                        <option key={row.code} value={row.code}>{row.label} ({row.count})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="personal-entries-search" className="muted small">Buscar no recorte de registros pessoais</label>
                    <input
                      id="personal-entries-search"
                      data-testid="personal-entries-search"
                      type="search"
                      placeholder="Ex.: identificador, atividade, versão, contexto, consentimento ou vínculo"
                      value={personalEntriesQuery}
                      onChange={(e) => setPersonalEntriesQuery(e.target.value)}
                    />
                  </div>

                  <div>
                    <label htmlFor="personal-entries-date-from" className="muted small">Registro pessoal a partir de</label>
                    <input
                      id="personal-entries-date-from"
                      type="date"
                      value={personalEntryDateFrom}
                      onChange={(e) => setPersonalEntryDateFrom(e.target.value)}
                    />
                  </div>

                  <div>
                    <label htmlFor="personal-entries-date-to" className="muted small">Registro pessoal até</label>
                    <input
                      id="personal-entries-date-to"
                      type="date"
                      value={personalEntryDateTo}
                      onChange={(e) => setPersonalEntryDateTo(e.target.value)}
                    />
                  </div>

                  <div>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={resetPersonalEntriesFilters}
                    >
                      Restaurar recorte de registros pessoais
                    </button>
                  </div>
                </div>

                <p className="muted small" data-testid="personal-entries-inventory-count">
                  Exibindo {filteredPersonalEntries.length} de {personalEntriesAudit.inventory.length} registro(s) pessoal(is) em ordem cronológica determinística{normalizedPersonalEntriesQuery !== '' ? ` para a busca “${personalEntriesQuery.trim()}”` : ''} (zero narrativas e zero apelido expostos).
                </p>

                {filteredPersonalEntries.length === 0 ? (
                  <p className="muted">Nenhum registro pessoal corresponde aos filtros aplicados.</p>
                ) : (
                  <div className="table-scroll">
                    <table className="data-table">
                      <caption>Inventário de registros pessoais com versão de atividade, alinhamento de consentimento e vínculos</caption>
                      <thead>
                        <tr>
                          <th scope="col">Identificador e data</th>
                          <th scope="col">Atividade e versão</th>
                          <th scope="col">Contexto</th>
                          <th scope="col">Consentimento</th>
                          <th scope="col">Vínculos no Atlas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPersonalEntries.map((entry) => (
                          <tr key={entry.id}>
                            <td>
                              <code>{entry.id.slice(0, 8)}</code>
                              <div className="muted small">{entry.recorded_at}</div>
                            </td>
                            <td>
                              {personalEntryActivityLabels[entry.activity_id] ?? entry.activity_id}
                              <div className="muted small"><code>{entry.activity_id}@{entry.activity_version}</code></div>
                            </td>
                            <td>
                              {entry.context ? (digitalSourceContextLabels[entry.context] ?? entry.context) : 'Sem contexto declarado'}
                            </td>
                            <td>
                              <span className="personal-entries-badge">
                                {personalEntryAlignmentLabels[entry.consent_alignment] ?? entry.consent_alignment}
                              </span>
                              <div className="muted small">Versão <code>{entry.consent_version}</code></div>
                            </td>
                            <td>
                              {entry.linked_evidence_count}
                              {entry.linked_targets.length > 0 && (
                                <div className="muted small">
                                  {entry.linked_targets.map((target) => (
                                    <code key={target}>{target} </code>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <p className="muted small">
                  Proveniência: <code>{personalEntriesAudit.schema}</code> v{personalEntriesAudit.version} (ontologia {personalEntriesAudit.ontology_release}, consentimento ativo {personalEntriesAudit.profile_state.active_consent_version}, gerado em {personalEntriesAudit.generated_at}). Guardrails: {personalEntriesAudit.epistemic_limits.narrative_text_exposed} narrativa(s) exposta(s), {personalEntriesAudit.epistemic_limits.alias_exposed} apelido(s) exposto(s), {personalEntriesAudit.epistemic_limits.personality_inference_computed} inferência(s) de personalidade, {personalEntriesAudit.epistemic_limits.sentiment_inference_computed} de sentimento/afeto, {personalEntriesAudit.epistemic_limits.clinical_inference_computed} clínica(s), {personalEntriesAudit.epistemic_limits.ranking_computed} ranking(s).
                </p>
              </section>
            )
          })()}

          {consolidatedDossier && (() => {
            const normalizedConsolidatedQuery = normalizeConsolidatedQuery(consolidatedDossierQuery)
            const visibleDomains = filterConsolidatedDomains(consolidatedDossier, consolidatedStatusFilter, consolidatedLinksFilter, normalizedConsolidatedQuery)
            const visibleTables = filterConsolidatedTables(consolidatedDossier, consolidatedStatusFilter, consolidatedLinksFilter, normalizedConsolidatedQuery)
            const maxDomainCount = Math.max(1, ...visibleDomains.map((d) => d.record_count))
            const chartRowHeight = 32
            const chartHeight = Math.max(1, visibleDomains.length) * chartRowHeight + 20
            return (
              <section id="dossie-consolidado" className="section-card" tabIndex={-1} aria-labelledby="consolidated-dossier-title">
                <div className="section-header-row">
                  <div>
                    <h2 id="consolidated-dossier-title">Dossiê consolidado de auditoria descritiva</h2>
                    <p className="muted">
                      Manifesto canônico SHA-256 por domínio de auditoria e inventário estrutural das 12 tabelas SQLCipher sob consentimento ativo.
                    </p>
                  </div>
                </div>

                <p className="epistemic-banner" role="note">
                  {consolidatedDossier.abstention}
                </p>

                <div className="consolidated-dossier-kpis" aria-label="Indicadores descritivos do dossiê consolidado">
                  <div className="kpi-card">
                    <span className="kpi-label">Domínios auditados</span>
                    <strong className="kpi-value">{consolidatedDossier.total_domains}</strong>
                  </div>
                  <div className="kpi-card">
                    <span className="kpi-label">Domínios com registros</span>
                    <strong className="kpi-value">{consolidatedDossier.populated_domains}</strong>
                  </div>
                  <div className="kpi-card">
                    <span className="kpi-label">Total de linhas (12 tabelas)</span>
                    <strong className="kpi-value">{consolidatedDossier.total_table_rows}</strong>
                  </div>
                  <div className="kpi-card consolidated-dossier-sha-card">
                    <span className="kpi-label">Manifesto SHA-256 mestre</span>
                    <strong className="kpi-value consolidated-dossier-sha-code" title={consolidatedDossier.master_sha256}>
                      <code>{consolidatedDossier.master_sha256.slice(0, 16)}…</code>
                    </strong>
                    <span className="muted small consolidated-dossier-sha-full">
                      <code>{consolidatedDossier.master_sha256}</code>
                    </span>
                  </div>
                </div>

                <div className="consolidated-dossier-filters" role="group" aria-label="Recorte descritivo do dossiê consolidado">
                  <div>
                    <label htmlFor="consolidated-dossier-status-filter" className="muted small">Situação dos domínios consolidados</label>
                    <select
                      id="consolidated-dossier-status-filter"
                      value={consolidatedStatusFilter}
                      onChange={(e) => setConsolidatedStatusFilter(e.target.value as ConsolidatedStatusFilter)}
                    >
                      <option value="todos">Todos os domínios</option>
                      <option value="povoados">Com registros</option>
                      <option value="vazios">Sem registros</option>
                      <option value="com_revogacoes">Com revogações ou inativos</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="consolidated-dossier-links-filter" className="muted small">Vínculos no dossiê consolidado</label>
                    <select
                      id="consolidated-dossier-links-filter"
                      value={consolidatedLinksFilter}
                      onChange={(e) => setConsolidatedLinksFilter(e.target.value as ConsolidatedLinksFilter)}
                    >
                      <option value="todos">Todos os vínculos</option>
                      <option value="com_vinculos">Com vínculos de evidência</option>
                      <option value="sem_vinculos">Sem vínculos de evidência</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="consolidated-dossier-search" className="muted small">Buscar no dossiê consolidado</label>
                    <input
                      id="consolidated-dossier-search"
                      type="search"
                      placeholder="Ex.: fase, domínio, rótulo ou tabela"
                      value={consolidatedDossierQuery}
                      onChange={(e) => setConsolidatedDossierQuery(e.target.value)}
                    />
                  </div>
                  <div>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => {
                        setConsolidatedStatusFilter('todos')
                        setConsolidatedLinksFilter('todos')
                        setConsolidatedDossierQuery('')
                      }}
                    >
                      Restaurar recorte do dossiê consolidado
                    </button>
                  </div>
                </div>
                <p className="muted small" role="status">
                  Exibindo {visibleDomains.length} de {consolidatedDossier.domains.length} domínios · Exibindo {visibleTables.length} de {consolidatedDossier.table_counts.length} tabelas{normalizedConsolidatedQuery !== '' ? ` para a busca “${consolidatedDossierQuery.trim()}”` : ''} (somente metadados; zero narrativas e zero apelido).
                </p>

                <div className="chart-card consolidated-dossier-chart-card">
                  <h3>Contagem descritiva de registros por domínio de auditoria</h3>
                  <p className="muted small">
                    Selecione ou acione qualquer barra de domínio para navegar diretamente até a seção correspondente em Análise.
                  </p>
                  <svg
                    className="consolidated-dossier-svg"
                    viewBox={`0 0 640 ${chartHeight}`}
                    role="img"
                    aria-label="Gráfico descritivo de barras horizontais mostrando a contagem exata de registros por domínio de auditoria"
                  >
                    {visibleDomains.map((domain, idx) => {
                      const y = 10 + idx * chartRowHeight
                      const barMaxWidth = 340
                      const barWidth = domain.record_count === 0 ? 2 : Math.max(8, Math.round((domain.record_count / maxDomainCount) * barMaxWidth))
                      return (
                        <g
                          key={domain.domain_key}
                          className="consolidated-dossier-bar-row"
                          role="button"
                          tabIndex={0}
                          aria-label={`Ir para ${domain.phase_code} — ${domain.label} (${domain.record_count} registros)`}
                          onClick={() => jumpToAuditSection(domain.section_anchor)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              jumpToAuditSection(domain.section_anchor)
                            }
                          }}
                        >
                          <rect x="0" y={y} width="640" height={chartRowHeight} fill="transparent" />
                          <text x="6" y={y + 18} className="consolidated-dossier-bar-label">
                            {domain.phase_code} · {domain.domain_key}
                          </text>
                          <rect
                            x="230"
                            y={y + 5}
                            width={barWidth}
                            height="18"
                            rx="3"
                            className={domain.has_records ? 'consolidated-dossier-bar-active' : 'consolidated-dossier-bar-empty'}
                          />
                          <text x={238 + barWidth} y={y + 18} className="consolidated-dossier-bar-count">
                            {domain.record_count}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                  {visibleDomains.length === 0 && (
                    <p className="muted small">Nenhum domínio corresponde ao recorte atual.</p>
                  )}
                </div>

                <h3>Manifesto por domínio de auditoria</h3>
                <div className="matrix-scroll" role="region" aria-label="Manifesto por domínio de auditoria" tabIndex={0}>
                  <table className="data-table consolidated-dossier-table" aria-label="Manifesto por domínio de auditoria">
                    <thead>
                      <tr>
                        <th scope="col">Fase</th>
                        <th scope="col">Domínio</th>
                        <th scope="col">Tabelas SQLCipher</th>
                        <th scope="col">Registros</th>
                        <th scope="col">Vínculos</th>
                        <th scope="col">Intervalo temporal</th>
                        <th scope="col">SHA-256 do domínio</th>
                        <th scope="col">Ação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleDomains.map((domain) => (
                        <tr key={domain.domain_key}>
                          <td><code>{domain.phase_code}</code></td>
                          <td>
                            <strong>{domain.label}</strong>
                            <div className="muted small"><code>{domain.domain_key}</code></div>
                          </td>
                          <td className="consolidated-dossier-tables-cell">
                            {domain.tables.map((t) => (
                              <code key={t}>{t} </code>
                            ))}
                          </td>
                          <td>{domain.record_count}</td>
                          <td>{domain.evidence_link_count}</td>
                          <td className="small">
                            {domain.earliest_recorded_at
                              ? `${domain.earliest_recorded_at.slice(0, 10)} → ${(domain.latest_recorded_at ?? domain.earliest_recorded_at).slice(0, 10)}`
                              : 'Sem registros'}
                          </td>
                          <td>
                            <code title={domain.domain_sha256}>{domain.domain_sha256.slice(0, 12)}…</code>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="button secondary small"
                              aria-label={`Abrir seção ${domain.label}`}
                              onClick={() => jumpToAuditSection(domain.section_anchor)}
                            >
                              Abrir seção
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="consolidated-dossier-hygiene-grid">
                  <div className="card">
                    <h3>Inventário das 12 tabelas SQLCipher</h3>
                    <div className="matrix-scroll" role="region" aria-label="Inventário das 12 tabelas SQLCipher" tabIndex={0}>
                      <table className="data-table" aria-label="Inventário das 12 tabelas SQLCipher">
                        <thead>
                          <tr>
                            <th scope="col">Tabela</th>
                            <th scope="col">Linhas</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleTables.map((tc) => (
                            <tr key={tc.table_name}>
                              <td><code>{tc.table_name}</code></td>
                              <td>{tc.row_count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="card">
                    <h3>Higiene referencial e salvaguardas de privacidade</h3>
                    <dl>
                      <dt>Eventos de consentimento aceitos</dt>
                      <dd>{consolidatedDossier.integrity_hygiene.active_consent_events}</dd>
                      <dt>Eventos de consentimento revogados</dt>
                      <dd>{consolidatedDossier.integrity_hygiene.revoked_consent_events}</dd>
                      <dt>Total de vínculos de evidência</dt>
                      <dd>{consolidatedDossier.integrity_hygiene.evidence_links_total}</dd>
                      <dt>Vínculos órfãos (sem fonte ativa em hiie_sources)</dt>
                      <dd>{consolidatedDossier.integrity_hygiene.orphan_evidence_links_count}</dd>
                      <dt>Exposição de personal_entries.narrative</dt>
                      <dd>{consolidatedDossier.integrity_hygiene.personal_entries_narrative_exposed ? 'Sim' : 'Não (0 narrativas expostas)'}</dd>
                      <dt>Exposição de personal_profile.alias</dt>
                      <dd>{consolidatedDossier.integrity_hygiene.personal_profile_alias_exposed ? 'Sim' : 'Não (0 apelidos expostos)'}</dd>
                    </dl>
                  </div>
                </div>

                <div className="analysis-export-bar" role="group" aria-label="Exportação do dossiê consolidado">
                  <button type="button" className="button secondary" onClick={exportConsolidatedDossierJson}>
                    Exportar dossiê consolidado (JSON)
                  </button>
                  <button type="button" className="button secondary" onClick={exportConsolidatedDossierCsv}>
                    Exportar dossiê consolidado (CSV)
                  </button>
                </div>
                {consolidatedDossierExportStatus && (
                  <p className="muted small" role="status">{consolidatedDossierExportStatus}</p>
                )}

                <div className="card consolidated-dossier-verify-card" id="dossie-verificacao" aria-labelledby="consolidated-dossier-verify-title">
                  <h3 id="consolidated-dossier-verify-title">Verificação criptográfica e comparação de snapshot (HIVC)</h3>
                  <p className="muted small">
                    Recalcula deterministicamente o <code>domain_sha256</code> de cada domínio e o <code>master_sha256</code> de um dossiê consolidado exportado (JSON da API ou da interface) e compara apenas contagens estruturais e higiene referencial contra o banco SQLCipher atual — sem armazenar o snapshot, sem ler narrativas ou apelidos e sem inferência conjunta.
                  </p>
                  <div className="consolidated-dossier-verify-actions" role="group" aria-label="Ações de verificação do dossiê consolidado">
                    <button
                      type="button"
                      className="button primary"
                      onClick={runSelfVerifyConsolidatedDossier}
                      disabled={dossierVerifyBusy}
                    >
                      {dossierVerifyBusy ? 'Verificando…' : 'Verificar estado atual (auto-auditoria)'}
                    </button>
                    <label className="consolidated-dossier-verify-file-label" htmlFor="consolidated-dossier-verify-file">
                      <span>Carregar arquivo JSON de dossiê consolidado</span>
                      <input
                        id="consolidated-dossier-verify-file"
                        className="consolidated-dossier-verify-file"
                        type="file"
                        accept="application/json,.json"
                        onChange={handleSnapshotFileChange}
                        disabled={dossierVerifyBusy}
                      />
                    </label>
                  </div>

                  <div className="consolidated-dossier-verify-input-wrap">
                    <label htmlFor="consolidated-dossier-verify-input">Colar JSON de snapshot do dossiê consolidado</label>
                    <textarea
                      id="consolidated-dossier-verify-input"
                      className="consolidated-dossier-verify-textarea"
                      rows={4}
                      value={dossierSnapshotInput}
                      onChange={(e) => setDossierSnapshotInput(e.target.value)}
                      placeholder='{"schema":"hirs-ultra.evidence.consolidated-dossier/v1", ...}'
                      spellCheck={false}
                    />
                  </div>

                  <div className="consolidated-dossier-verify-actions" role="group" aria-label="Executar ou limpar verificação de snapshot">
                    <button
                      type="button"
                      className="button secondary"
                      onClick={runSnapshotVerifyConsolidatedDossier}
                      disabled={dossierVerifyBusy}
                    >
                      Verificar e comparar com o banco atual
                    </button>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={clearDossierVerification}
                      disabled={dossierVerifyBusy && !dossierVerification && !dossierSnapshotInput}
                    >
                      Limpar verificação
                    </button>
                  </div>

                  {dossierVerifyError && (
                    <p className="error-message" role="alert">{dossierVerifyError}</p>
                  )}

                  {dossierVerification && (
                    <div className="consolidated-dossier-verify-result" data-testid="consolidated-dossier-verification-result">
                      <p className="note" role="note">{dossierVerification.abstention}</p>
                      <div className="consolidated-dossier-kpis">
                        <div className="card">
                          <span className="muted small">Integridade do snapshot</span>
                          <strong>{dossierVerification.self_integrity_valid ? 'Válido (SHA-256)' : 'Divergente / Adulterado'}</strong>
                        </div>
                        <div className="card">
                          <span className="muted small">Correspondência com o banco atual</span>
                          <strong>{dossierVerification.matches_live_master_sha256 ? 'Idêntico ao banco atual' : 'Alterado em relação ao banco atual'}</strong>
                        </div>
                        <div className="card">
                          <span className="muted small">Domínios alterados</span>
                          <strong>
                            {dossierVerification.domains_modified_count + dossierVerification.domains_added_in_live_count + dossierVerification.domains_missing_from_live_count} de {dossierVerification.live_domain_count}
                          </strong>
                        </div>
                        <div className="card">
                          <span className="muted small">Tabelas alteradas</span>
                          <strong>{dossierVerification.tables_modified_count} de {dossierVerification.live_table_count}</strong>
                        </div>
                      </div>

                      <dl className="consolidated-dossier-verify-hashes">
                        <dt>SHA-256 mestre declarado no snapshot</dt>
                        <dd><code className="consolidated-dossier-sha-full">{dossierVerification.claimed_master_sha256}</code></dd>
                        <dt>SHA-256 mestre recalculado do snapshot</dt>
                        <dd>
                          <code className="consolidated-dossier-sha-full">{dossierVerification.recomputed_master_sha256}</code>{' '}
                          <span className="muted small">({dossierVerification.master_sha256_valid ? 'válido' : 'divergente'})</span>
                        </dd>
                        <dt>SHA-256 mestre do banco atual</dt>
                        <dd><code className="consolidated-dossier-sha-full">{dossierVerification.live_master_sha256}</code></dd>
                        <dt>Salvaguardas de privacidade (narrative/alias)</dt>
                        <dd>{dossierVerification.privacy_guards_intact ? 'Íntegras (0 narrativas e 0 apelidos expostos)' : 'Violação detectada no snapshot'}</dd>
                      </dl>

                      <h4>Comparação descritiva por domínio ({dossierVerification.domain_diffs.length})</h4>
                      <div className="matrix-scroll" role="region" aria-label="Comparação descritiva por domínio do dossiê" tabIndex={0}>
                        <table className="data-table" aria-label="Comparação descritiva por domínio do dossiê">
                          <thead>
                            <tr>
                              <th scope="col">Fase</th>
                              <th scope="col">Domínio</th>
                              <th scope="col">SHA-256 do snapshot</th>
                              <th scope="col">Δ Registros</th>
                              <th scope="col">Δ Vínculos</th>
                              <th scope="col">Δ Rev./Inat.</th>
                              <th scope="col">Situação</th>
                            </tr>
                          </thead>
                          <tbody>
                            {dossierVerification.domain_diffs.map((diff) => (
                              <tr key={diff.domain_key}>
                                <td><code>{diff.phase_code}</code></td>
                                <td>{diff.label}</td>
                                <td>
                                  {diff.domain_sha256_valid === null
                                    ? 'Ausente'
                                    : diff.domain_sha256_valid
                                      ? 'Válido'
                                      : 'Divergente'}
                                </td>
                                <td>{formatSignedDelta(diff.record_count_delta)}</td>
                                <td>{formatSignedDelta(diff.evidence_link_count_delta)}</td>
                                <td>{formatSignedDelta(diff.revoked_or_inactive_count_delta)}</td>
                                <td>{verificationStatusLabel(diff.status)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <h4>Comparação descritiva das tabelas SQLCipher ({dossierVerification.table_diffs.length})</h4>
                      <div className="matrix-scroll" role="region" aria-label="Comparação descritiva das tabelas SQLCipher do dossiê" tabIndex={0}>
                        <table className="data-table" aria-label="Comparação descritiva das tabelas SQLCipher do dossiê">
                          <thead>
                            <tr>
                              <th scope="col">Tabela</th>
                              <th scope="col">Snapshot</th>
                              <th scope="col">Banco atual</th>
                              <th scope="col">Δ Linhas</th>
                            </tr>
                          </thead>
                          <tbody>
                            {dossierVerification.table_diffs.map((td) => (
                              <tr key={td.table_name}>
                                <td><code>{td.table_name}</code></td>
                                <td>{td.snapshot_row_count ?? '—'}</td>
                                <td>{td.live_row_count ?? '—'}</td>
                                <td>{formatSignedDelta(td.row_delta)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="analysis-export-bar" role="group" aria-label="Exportação do relatório de verificação">
                        <button type="button" className="button secondary" onClick={exportDossierVerificationJson}>
                          Exportar relatório de verificação (JSON)
                        </button>
                      </div>
                      {dossierVerifyExportStatus && (
                        <p className="muted small" role="status">{dossierVerifyExportStatus}</p>
                      )}
                    </div>
                  )}

                  <details className="consolidated-dossier-offline-details" id="dossie-verificacao-offline">
                    <summary>Verificação offline (CLI) e comparação local de dois snapshots (HIVO)</summary>
                    <div className="consolidated-dossier-offline-body">
                      <p className="muted small">
                        Para auditar qualquer snapshot exportado fora do servidor (com paridade byte a byte de SHA-256 em Python 3 stdlib, sem dependências externas), execute:
                      </p>
                      <pre className="consolidated-dossier-cli-code"><code>{OFFLINE_VERIFY_CLI_SNIPPET}</code></pre>
                      <div className="consolidated-dossier-verify-actions" role="group" aria-label="Ações do verificador offline CLI">
                        <button type="button" className="button secondary" onClick={copyOfflineCliCommands}>
                          Copiar comandos CLI
                        </button>
                      </div>
                      {offlineCliCopyStatus && (
                        <p className="muted small" role="status">{offlineCliCopyStatus}</p>
                      )}

                      <h4>Comparação local Snapshot A vs Snapshot B (somente leitura no navegador)</h4>
                      <p className="muted small">
                        Compara deltas descritivos (<code>B − A</code>) entre dois snapshots JSON exportados do dossiê consolidado diretamente no navegador, sem escrita no banco e sem inferência conjunta.
                      </p>
                      <div className="consolidated-dossier-verify-actions" role="group" aria-label="Carregar dossiê atual como Snapshot A">
                        <button type="button" className="button secondary" onClick={loadLiveAsSnapshotA}>
                          Usar dossiê atual como Snapshot A
                        </button>
                      </div>

                      <div className="consolidated-dossier-pair-grid">
                        <div className="consolidated-dossier-verify-input-wrap">
                          <label htmlFor="consolidated-dossier-pair-a">Snapshot A (referência anterior)</label>
                          <input
                            id="consolidated-dossier-pair-a-file"
                            className="consolidated-dossier-verify-file"
                            type="file"
                            accept="application/json,.json"
                            aria-label="Carregar arquivo JSON do Snapshot A"
                            onChange={handleSnapshotPairFile('A')}
                          />
                          <textarea
                            id="consolidated-dossier-pair-a"
                            className="consolidated-dossier-verify-textarea"
                            rows={3}
                            value={snapshotPairInputA}
                            onChange={(e) => setSnapshotPairInputA(e.target.value)}
                            placeholder='Cole o JSON do Snapshot A...'
                            spellCheck={false}
                          />
                        </div>
                        <div className="consolidated-dossier-verify-input-wrap">
                          <label htmlFor="consolidated-dossier-pair-b">Snapshot B (estado comparado)</label>
                          <input
                            id="consolidated-dossier-pair-b-file"
                            className="consolidated-dossier-verify-file"
                            type="file"
                            accept="application/json,.json"
                            aria-label="Carregar arquivo JSON do Snapshot B"
                            onChange={handleSnapshotPairFile('B')}
                          />
                          <textarea
                            id="consolidated-dossier-pair-b"
                            className="consolidated-dossier-verify-textarea"
                            rows={3}
                            value={snapshotPairInputB}
                            onChange={(e) => setSnapshotPairInputB(e.target.value)}
                            placeholder='Cole o JSON do Snapshot B...'
                            spellCheck={false}
                          />
                        </div>
                      </div>

                      <div className="consolidated-dossier-verify-actions" role="group" aria-label="Executar ou limpar comparação local entre dois snapshots">
                        <button type="button" className="button secondary" onClick={runLocalSnapshotPairDiff}>
                          Comparar Snapshot A vs Snapshot B (local)
                        </button>
                        <button type="button" className="button secondary" onClick={clearLocalSnapshotPairDiff}>
                          Limpar comparação local
                        </button>
                      </div>

                      {snapshotPairError && (
                        <p className="error-message" role="alert">{snapshotPairError}</p>
                      )}

                      {snapshotPairDiff && (
                        <div className="consolidated-dossier-verify-result" data-testid="consolidated-dossier-pair-diff-result">
                          <p className="note" role="note">{snapshotPairDiff.abstention}</p>
                          <div className="consolidated-dossier-kpis">
                            <div className="card">
                              <span className="muted small">SHA-256 mestre (A vs B)</span>
                              <strong>{snapshotPairDiff.master_sha256_identical ? 'Idênticos' : 'Diferentes'}</strong>
                            </div>
                            <div className="card">
                              <span className="muted small">Domínios alterados (B − A)</span>
                              <strong>
                                {snapshotPairDiff.domains_modified_count + snapshotPairDiff.domains_added_count + snapshotPairDiff.domains_removed_count} de {snapshotPairDiff.domain_diffs.length}
                              </strong>
                            </div>
                            <div className="card">
                              <span className="muted small">Tabelas alteradas (B − A)</span>
                              <strong>{snapshotPairDiff.tables_modified_count} de {snapshotPairDiff.table_diffs.length}</strong>
                            </div>
                            <div className="card">
                              <span className="muted small">Privacidade (narrative/alias)</span>
                              <strong>
                                {snapshotPairDiff.privacy_guards_intact_a && snapshotPairDiff.privacy_guards_intact_b
                                  ? 'Íntegras em A e B'
                                  : 'Violação detectada'}
                              </strong>
                            </div>
                          </div>

                          <dl className="consolidated-dossier-verify-hashes">
                            <dt>SHA-256 mestre do Snapshot A</dt>
                            <dd><code className="consolidated-dossier-sha-full">{snapshotPairDiff.snapshot_a_master_sha256}</code></dd>
                            <dt>SHA-256 mestre do Snapshot B</dt>
                            <dd><code className="consolidated-dossier-sha-full">{snapshotPairDiff.snapshot_b_master_sha256}</code></dd>
                          </dl>

                          <h5>Diferenças descritivas por domínio (B − A)</h5>
                          <div className="matrix-scroll" role="region" aria-label="Diferenças descritivas por domínio entre snapshots" tabIndex={0}>
                            <table className="data-table" aria-label="Diferenças descritivas por domínio entre snapshots">
                              <thead>
                                <tr>
                                  <th scope="col">Fase</th>
                                  <th scope="col">Domínio</th>
                                  <th scope="col">Δ Registros</th>
                                  <th scope="col">Δ Vínculos</th>
                                  <th scope="col">Δ Rev./Inat.</th>
                                  <th scope="col">Situação</th>
                                </tr>
                              </thead>
                              <tbody>
                                {snapshotPairDiff.domain_diffs.map((diff) => (
                                  <tr key={diff.domain_key}>
                                    <td><code>{diff.phase_code}</code></td>
                                    <td>{diff.label}</td>
                                    <td>{formatSignedDelta(diff.record_count_delta)}</td>
                                    <td>{formatSignedDelta(diff.evidence_link_count_delta)}</td>
                                    <td>{formatSignedDelta(diff.revoked_or_inactive_count_delta)}</td>
                                    <td>{pairDiffStatusLabel(diff.status)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          <h5>Diferenças descritivas das tabelas SQLCipher (B − A)</h5>
                          <div className="matrix-scroll" role="region" aria-label="Diferenças descritivas das tabelas SQLCipher entre snapshots" tabIndex={0}>
                            <table className="data-table" aria-label="Diferenças descritivas das tabelas SQLCipher entre snapshots">
                              <thead>
                                <tr>
                                  <th scope="col">Tabela</th>
                                  <th scope="col">Snapshot A</th>
                                  <th scope="col">Snapshot B</th>
                                  <th scope="col">Δ Linhas</th>
                                </tr>
                              </thead>
                              <tbody>
                                {snapshotPairDiff.table_diffs.map((td) => (
                                  <tr key={td.table_name}>
                                    <td><code>{td.table_name}</code></td>
                                    <td>{td.row_count_a ?? '—'}</td>
                                    <td>{td.row_count_b ?? '—'}</td>
                                    <td>{formatSignedDelta(td.row_delta)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  </details>
                </div>

                <p className="muted small">
                  Proveniência: <code>{consolidatedDossier.schema}</code> v{consolidatedDossier.version} (ontologia {consolidatedDossier.ontology_release}, gerado em {consolidatedDossier.generated_at}, domínios populados {consolidatedDossier.populated_domains}/{consolidatedDossier.total_domains}).
                </p>
              </section>
            )
          })()}

          {consentGovernanceAudit && (() => {
            const scopeLabels = CONSENT_GOVERNANCE_SCOPE_LABELS
            const normalizedGovernanceQuery = normalizeConsentGovernanceQuery(consentGovernanceQuery)
            const visibleEvents = filterConsentGovernanceEvents(
              consentGovernanceAudit,
              consentGovernanceScopeFilter,
              consentGovernanceActionFilter,
              consentGovernanceVersionFilter,
              normalizedGovernanceQuery,
            )
            const visibleScopes = filterConsentGovernanceScopes(
              consentGovernanceAudit,
              consentGovernanceScopeFilter,
              consentGovernanceActionFilter,
              consentGovernanceVersionFilter,
              normalizedGovernanceQuery,
            )
            const visibleVersions = filterConsentGovernanceVersions(
              consentGovernanceAudit,
              consentGovernanceScopeFilter,
              consentGovernanceActionFilter,
              consentGovernanceVersionFilter,
              normalizedGovernanceQuery,
              visibleEvents,
            )
            const scopeOptions = consentGovernanceScopeOptions(consentGovernanceAudit)
            const versionOptions = consentGovernanceVersionOptions(consentGovernanceAudit)
            const maxScopeEvents = Math.max(1, ...visibleScopes.map((s) => s.total_events))
            const chartHeight = Math.max(84, visibleScopes.length * 46 + 24)
            return (
              <section id="governanca-consentimento" className="section-card" tabIndex={-1} aria-labelledby="consent-governance-title">
                <h2 id="consent-governance-title">Governança de consentimento, versões de termos e trilha de revogações (HICG)</h2>
                <p className="muted small" role="note">
                  {consentGovernanceAudit.abstention}
                </p>

                <div className="consent-governance-kpis" role="region" aria-label="Indicadores descritivos da governança de consentimento">
                  <div className="kpi-card">
                    <span className="kpi-label">Eventos de consentimento</span>
                    <strong className="kpi-value">{consentGovernanceAudit.total_events}</strong>
                    <span className="muted small">
                      {consentGovernanceAudit.granted_events} aceitos · {consentGovernanceAudit.revoked_events} revogados
                    </span>
                  </div>
                  <div className="kpi-card">
                    <span className="kpi-label">Escopos distintos</span>
                    <strong className="kpi-value">{consentGovernanceAudit.distinct_scopes}</strong>
                    <span className="muted small">
                      {consentGovernanceAudit.active_scopes_count} ativos · {consentGovernanceAudit.revoked_scopes_count} revogados
                    </span>
                  </div>
                  <div className="kpi-card">
                    <span className="kpi-label">Versões de termo registradas</span>
                    <strong className="kpi-value">{consentGovernanceAudit.distinct_versions}</strong>
                    <span className="muted small">
                      {consentGovernanceAudit.consent_events_table_rows} linhas em consent_events
                    </span>
                  </div>
                  <div className="kpi-card consent-governance-sha-card">
                    <span className="kpi-label">Manifesto SHA-256 de governança</span>
                    <code className="consent-governance-sha-code" title={consentGovernanceAudit.governance_sha256}>
                      {consentGovernanceAudit.governance_sha256.slice(0, 16)}…
                    </code>
                    <span className="muted small consent-governance-sha-full">{consentGovernanceAudit.governance_sha256}</span>
                  </div>
                </div>

                <div className="consent-governance-filters" role="group" aria-label="Recorte descritivo da governança de consentimento">
                  <div>
                    <label htmlFor="consent-governance-scope-filter" className="muted small">Escopo de consentimento</label>
                    <select
                      id="consent-governance-scope-filter"
                      value={consentGovernanceScopeFilter}
                      onChange={(e) => setConsentGovernanceScopeFilter(e.target.value)}
                    >
                      <option value="todos">Todos os escopos</option>
                      {scopeOptions.map((scope) => (
                        <option key={scope} value={scope}>{scopeLabels[scope] ?? scope}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="consent-governance-action-filter" className="muted small">Ação de consentimento</label>
                    <select
                      id="consent-governance-action-filter"
                      value={consentGovernanceActionFilter}
                      onChange={(e) => setConsentGovernanceActionFilter(e.target.value as ConsentGovernanceActionFilter)}
                    >
                      <option value="todos">Todas as ações</option>
                      <option value="aceitos">Somente concessões</option>
                      <option value="revogados">Somente revogações</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="consent-governance-version-filter" className="muted small">Versão do termo de consentimento</label>
                    <select
                      id="consent-governance-version-filter"
                      value={consentGovernanceVersionFilter}
                      onChange={(e) => setConsentGovernanceVersionFilter(e.target.value)}
                    >
                      <option value="todas">Todas as versões</option>
                      {versionOptions.map((version) => (
                        <option key={version} value={version}>{version}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="consent-governance-search" className="muted small">Buscar na governança de consentimento</label>
                    <input
                      id="consent-governance-search"
                      type="search"
                      placeholder="Ex.: escopo, ação, versão, identificador ou instante"
                      value={consentGovernanceQuery}
                      onChange={(e) => setConsentGovernanceQuery(e.target.value)}
                    />
                  </div>
                  <div>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => {
                        setConsentGovernanceScopeFilter('todos')
                        setConsentGovernanceActionFilter('todos')
                        setConsentGovernanceVersionFilter('todas')
                        setConsentGovernanceQuery('')
                      }}
                    >
                      Restaurar recorte de governança de consentimento
                    </button>
                  </div>
                </div>
                <p className="muted small" role="status" id="consent-governance-slice-summary">
                  Exibindo {visibleScopes.length} de {consentGovernanceAudit.by_scope.length} escopos · {visibleEvents.length} de {consentGovernanceAudit.events.length} eventos{normalizedGovernanceQuery !== '' ? ` para a busca “${consentGovernanceQuery.trim()}”` : ''} (somente metadados; zero narrativas e zero apelido).
                </p>

                {visibleScopes.length > 0 && (
                  <div className="consent-governance-chart-card">
                    <h3>Distribuição descritiva de eventos por escopo</h3>
                    <svg
                      className="consent-governance-svg"
                      viewBox={`0 0 640 ${chartHeight}`}
                      role="img"
                      aria-label="Gráfico descritivo de eventos de consentimento aceitos e revogados por escopo"
                    >
                      {visibleScopes.map((item, idx) => {
                        const y = 14 + idx * 46
                        const barMax = 340
                        const grantedW = Math.round((item.granted_count / maxScopeEvents) * barMax)
                        const revokedW = Math.round((item.revoked_count / maxScopeEvents) * barMax)
                        const label = scopeLabels[item.scope] ?? item.scope
                        return (
                          <g key={item.scope} transform={`translate(0, ${y})`}>
                            <text x="0" y="16" fontSize="13" fill="currentColor">{label}</text>
                            <rect x="190" y="4" width={Math.max(grantedW, item.granted_count > 0 ? 4 : 0)} height="18" rx="3" fill="var(--accent)" />
                            {item.revoked_count > 0 && (
                              <rect
                                x={190 + Math.max(grantedW, item.granted_count > 0 ? 4 : 0) + 2}
                                y="4"
                                width={Math.max(revokedW, 4)}
                                height="18"
                                rx="3"
                                fill="var(--muted)"
                              />
                            )}
                            <text x="542" y="17" fontSize="12" fill="currentColor">
                              {item.granted_count}A / {item.revoked_count}R ({item.total_events})
                            </text>
                          </g>
                        )
                      })}
                    </svg>
                    <p className="muted small">Legenda descritiva: A = eventos aceitos; R = eventos revogados; valor entre parênteses = total de eventos no escopo.</p>
                  </div>
                )}

                <div className="table-scroll">
                  <h3>Estado atual por escopo de consentimento</h3>
                  <table aria-label="Estado atual por escopo de consentimento">
                    <thead>
                      <tr>
                        <th scope="col">Escopo</th>
                        <th scope="col">Situação atual</th>
                        <th scope="col">Eventos</th>
                        <th scope="col">Aceitos</th>
                        <th scope="col">Revogados</th>
                        <th scope="col">Última versão</th>
                        <th scope="col">Versões observadas</th>
                        <th scope="col">Intervalo temporal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleScopes.length === 0 && (
                        <tr>
                          <td colSpan={8} className="muted">Nenhum escopo corresponde ao recorte atual.</td>
                        </tr>
                      )}
                      {visibleScopes.map((item) => (
                        <tr key={item.scope}>
                          <td>
                            <strong>{scopeLabels[item.scope] ?? item.scope}</strong>{' '}
                            <code className="small">{item.scope}</code>
                          </td>
                          <td>{item.current_status}</td>
                          <td>{item.total_events}</td>
                          <td>{item.granted_count}</td>
                          <td>{item.revoked_count}</td>
                          <td><code>{item.latest_version}</code></td>
                          <td>{item.versions_seen.join(', ')}</td>
                          <td className="small">{item.first_event_at} — {item.last_event_at}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="table-scroll">
                  <h3>Resumo por versão de termo</h3>
                  <table aria-label="Resumo por versão de termo">
                    <thead>
                      <tr>
                        <th scope="col">Versão do termo</th>
                        <th scope="col">Eventos</th>
                        <th scope="col">Aceitos</th>
                        <th scope="col">Revogados</th>
                        <th scope="col">Escopos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleVersions.length === 0 && (
                        <tr>
                          <td colSpan={5} className="muted">Nenhuma versão de termo corresponde ao recorte atual.</td>
                        </tr>
                      )}
                      {visibleVersions.map((ver) => (
                        <tr key={ver.version}>
                          <td><code>{ver.version}</code></td>
                          <td>{ver.total_events}</td>
                          <td>{ver.granted_count}</td>
                          <td>{ver.revoked_count}</td>
                          <td>{ver.scopes.map((s) => scopeLabels[s] ?? s).join(', ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="table-scroll">
                  <h3>Trilha cronológica de eventos de consentimento</h3>
                  <table aria-label="Trilha cronológica de eventos de consentimento">
                    <thead>
                      <tr>
                        <th scope="col">Identificador</th>
                        <th scope="col">Escopo</th>
                        <th scope="col">Ação</th>
                        <th scope="col">Versão do termo</th>
                        <th scope="col">Registrado em</th>
                        <th scope="col">Execuções vinculadas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleEvents.length === 0 && (
                        <tr>
                          <td colSpan={6} className="muted">Nenhum evento corresponde ao recorte atual.</td>
                        </tr>
                      )}
                      {visibleEvents.map((ev) => (
                        <tr key={ev.event_id}>
                          <td><code>{ev.event_id}</code></td>
                          <td>{scopeLabels[ev.scope] ?? ev.scope}</td>
                          <td>{ev.action}</td>
                          <td><code>{ev.version}</code></td>
                          <td className="small">{ev.recorded_at}</td>
                          <td>{ev.linked_runs_count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="analysis-export-bar" role="group" aria-label="Exportação da governança de consentimento">
                  <button type="button" className="button secondary" onClick={exportConsentGovernanceJson}>
                    Exportar governança de consentimento (JSON)
                  </button>
                  <button type="button" className="button secondary" onClick={exportConsentGovernanceCsv}>
                    Exportar governança de consentimento (CSV)
                  </button>
                </div>
                {consentGovernanceExportStatus && (
                  <p className="muted small" role="status">{consentGovernanceExportStatus}</p>
                )}

                <p className="muted small">
                  Proveniência: <code>{consentGovernanceAudit.schema}</code> v{consentGovernanceAudit.version} (ontologia {consentGovernanceAudit.ontology_release}, gerado em {consentGovernanceAudit.generated_at}, intervalo {consentGovernanceAudit.earliest_event_at ?? '—'} até {consentGovernanceAudit.latest_event_at ?? '—'}).
                </p>
              </section>
            )
          })()}

          {structuralIntegrityAudit && (
            <section id="integridade-estrutural" className="section-card" tabIndex={-1} aria-labelledby="structural-integrity-title">
              <h2 id="structural-integrity-title">Integridade estrutural, proveniência referencial e coerência temporal (HISI)</h2>
              <p className="muted small" role="note">
                {structuralIntegrityAudit.abstention}
              </p>

              <div className="structural-integrity-kpis" role="region" aria-label="Indicadores descritivos da integridade estrutural">
                <div className="kpi-card">
                  <span className="kpi-label">Verificações executadas</span>
                  <strong className="kpi-value">{structuralIntegrityAudit.total_checks}</strong>
                  <span className="muted small">
                    {structuralIntegrityAudit.checks_not_applicable} não aplicáveis
                  </span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Sem achados</span>
                  <strong className="kpi-value">{structuralIntegrityAudit.checks_ok}</strong>
                  <span className="muted small">Invariantes consistentes</span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Com achados estruturais</span>
                  <strong className="kpi-value">{structuralIntegrityAudit.checks_with_findings}</strong>
                  <span className="muted small">
                    {structuralIntegrityAudit.total_findings_count} ocorrências registradas
                  </span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Tabelas auditadas</span>
                  <strong className="kpi-value">{structuralIntegrityAudit.tables_covered_count}</strong>
                  <span className="muted small">
                    SQLCipher · alias/narrative: {structuralIntegrityAudit.personal_profile_alias_read || structuralIntegrityAudit.personal_entries_narrative_read ? 'consultados' : 'não consultados'}
                  </span>
                </div>
                <div className="kpi-card structural-integrity-sha-card">
                  <span className="kpi-label">SHA-256 estrutural</span>
                  <code className="structural-integrity-sha-code" title={structuralIntegrityAudit.structural_integrity_sha256}>
                    {structuralIntegrityAudit.structural_integrity_sha256.slice(0, 16)}…
                  </code>
                  <span className="muted small structural-integrity-sha-full">
                    {structuralIntegrityAudit.structural_integrity_sha256}
                  </span>
                </div>
              </div>

              <div className="structural-integrity-filters" role="group" aria-label="Filtros descritivos da auditoria de integridade estrutural">
                <div>
                  <label htmlFor="structural-category-filter" className="muted small">Categoria</label>
                  <select
                    id="structural-category-filter"
                    value={structuralCategoryFilter}
                    onChange={(e) => setStructuralCategoryFilter(e.target.value as 'todas' | StructuralIntegrityCategory)}
                  >
                    <option value="todas">Todas</option>
                    <option value="referential">Referencial</option>
                    <option value="temporal">Temporal</option>
                    <option value="schema_version">Versões de esquema</option>
                    <option value="privacy_hygiene">Higiene de privacidade</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="structural-status-filter" className="muted small">Status estrutural</label>
                  <select
                    id="structural-status-filter"
                    value={structuralStatusFilter}
                    onChange={(e) => setStructuralStatusFilter(e.target.value as 'todos' | StructuralIntegrityStatus)}
                  >
                    <option value="todos">Todos</option>
                    <option value="ok">Sem achados</option>
                    <option value="finding">Com achados</option>
                    <option value="not_applicable">Não aplicável</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="structural-search-input" className="muted small">Buscar verificação ou tabela</label>
                  <input
                    id="structural-search-input"
                    type="search"
                    value={structuralQuery}
                    onChange={(e) => setStructuralQuery(e.target.value)}
                    placeholder="Ex.: evidence_links, temporal..."
                  />
                </div>
                <div>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => {
                      setStructuralCategoryFilter('todas')
                      setStructuralStatusFilter('todos')
                      setStructuralQuery('')
                    }}
                  >
                    Limpar recorte estrutural
                  </button>
                </div>
              </div>

              <p className="muted small" role="status" data-testid="structural-integrity-count">
                Exibindo {filteredStructuralChecks.length} de {structuralIntegrityAudit.total_checks} verificações estruturais.
              </p>

              <div className="table-scroll">
                <h3>Invariantes estruturais cross-domain</h3>
                <table aria-label="Invariantes estruturais cross-domain">
                  <thead>
                    <tr>
                      <th scope="col">Verificação</th>
                      <th scope="col">Categoria</th>
                      <th scope="col">Tabelas</th>
                      <th scope="col">Status</th>
                      <th scope="col">Inspecionados</th>
                      <th scope="col">Achados</th>
                      <th scope="col">Detalhe factual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStructuralChecks.length === 0 && (
                      <tr>
                        <td colSpan={7} className="muted">Nenhuma verificação estrutural corresponde ao recorte atual.</td>
                      </tr>
                    )}
                    {filteredStructuralChecks.map((check) => (
                      <tr key={check.check_key}>
                        <td>
                          <strong>{check.label}</strong>
                          <div className="muted small"><code>{check.check_key}</code></div>
                        </td>
                        <td>{structuralCategoryLabels[check.category]}</td>
                        <td className="small"><code>{check.tables_inspected.join(', ')}</code></td>
                        <td>{structuralStatusLabels[check.status]}</td>
                        <td>{check.inspected_count}</td>
                        <td>{check.finding_count}</td>
                        <td className="small">{check.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="table-scroll">
                <h3>Diversidade descritiva de versões de esquema</h3>
                <table aria-label="Diversidade descritiva de versões de esquema">
                  <thead>
                    <tr>
                      <th scope="col">Tabela</th>
                      <th scope="col">Coluna</th>
                      <th scope="col">Registros</th>
                      <th scope="col">Versões distintas</th>
                      <th scope="col">Versões observadas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {structuralIntegrityAudit.version_diversity.map((row) => (
                      <tr key={`${row.table_name}.${row.column_name}`}>
                        <td><code>{row.table_name}</code></td>
                        <td><code>{row.column_name}</code></td>
                        <td>{row.row_count}</td>
                        <td>{row.distinct_versions_count}</td>
                        <td className="small">
                          {row.versions.length > 0 ? <code>{row.versions.join(', ')}</code> : <span className="muted">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="analysis-export-bar" role="group" aria-label="Exportação da auditoria de integridade estrutural">
                <button type="button" className="button secondary" onClick={exportStructuralIntegrityJson}>
                  Exportar integridade estrutural (JSON)
                </button>
                <button type="button" className="button secondary" onClick={exportStructuralIntegrityCsv}>
                  Exportar integridade estrutural (CSV)
                </button>
              </div>
              {structuralExportStatus && (
                <p className="muted small" role="status">{structuralExportStatus}</p>
              )}

              <p className="muted small">
                Proveniência: <code>{structuralIntegrityAudit.schema}</code> v{structuralIntegrityAudit.version} (ontologia {structuralIntegrityAudit.ontology_release}, gerado em {structuralIntegrityAudit.generated_at}, {structuralIntegrityAudit.tables_covered_count} tabelas SQLCipher auditadas).
              </p>
            </section>
          )}

          {atlasDomainCoverage && (
            <section id="cobertura-atlas-dominios" className="section-card" tabIndex={-1} aria-labelledby="atlas-domain-coverage-title">
              <h2 id="atlas-domain-coverage-title">Mapa descritivo de cobertura ontológica Atlas ↔ 12 domínios</h2>
              <p className="muted">
                Inventário puramente descritivo conectando as <strong>{atlasDomainCoverage.summary.total_atlas_perspectives}</strong> perspectivas (macrodomínios) e os <strong>{atlasDomainCoverage.summary.total_atlas_nodes}</strong> nós ativos da ontologia do Atlas aos vínculos em <code>evidence_links</code> e aos <strong>{atlasDomainCoverage.summary.consolidated_domains_total}</strong> domínios consolidados do dossiê.
              </p>

              <div className="abstention-banner" role="note" aria-label="Abstenção científica da cobertura Atlas ↔ 12 domínios">
                <strong>Abstenção científica explícita:</strong> {atlasDomainCoverage.abstention}
              </div>

              <div className="atlas-coverage-kpis" role="region" aria-label="Indicadores descritivos de cobertura Atlas ↔ 12 domínios">
                <div className="card">
                  <div className="muted small">Perspectivas com vínculos</div>
                  <strong>{atlasDomainCoverage.summary.perspectives_with_links} / {atlasDomainCoverage.summary.total_atlas_perspectives}</strong>
                </div>
                <div className="card">
                  <div className="muted small">Nós com vínculos</div>
                  <strong>{atlasDomainCoverage.summary.nodes_with_links} / {atlasDomainCoverage.summary.total_atlas_nodes}</strong>
                </div>
                <div className="card">
                  <div className="muted small">Vínculos de evidência</div>
                  <strong>{atlasDomainCoverage.summary.total_evidence_links}</strong>
                </div>
                <div className="card">
                  <div className="muted small">Métodos distintos vinculados</div>
                  <strong>{atlasDomainCoverage.summary.distinct_source_methods_linked}</strong>
                </div>
                <div className="card">
                  <div className="muted small">Domínios consolidados com registros</div>
                  <strong>{atlasDomainCoverage.summary.consolidated_domains_with_records} / {atlasDomainCoverage.summary.consolidated_domains_total}</strong>
                </div>
              </div>

              <div className="card atlas-coverage-sha-card">
                <div className="muted small">Digest SHA-256 canônico da cobertura Atlas ↔ 12 domínios (exclui <code>generated_at</code>)</div>
                <code className="atlas-coverage-sha-code" data-testid="atlas-coverage-sha256">{atlasDomainCoverage.atlas_coverage_sha256}</code>
                <p className="muted small">
                  Higiene de privacidade: <code>personal_entries.narrative</code> = {atlasDomainCoverage.privacy_hygiene.personal_entries_narrative_read ? 'lido' : 'não lido'} · <code>personal_profile.alias</code> = {atlasDomainCoverage.privacy_hygiene.personal_profile_alias_read ? 'lido' : 'não lido'}.
                </p>
              </div>

              <div className="card atlas-coverage-chart-card">
                <h3>Perspectivas do Atlas (principais por vínculos e volume de nós — clique em uma barra para filtrar)</h3>
                {(() => {
                  const rowHeight = 28
                  const chartHeight = Math.max(1, atlasChartPerspectives.length) * rowHeight + 16
                  const maxNodes = Math.max(1, ...atlasChartPerspectives.map((p) => p.total_nodes))
                  return (
                    <svg
                      className="atlas-coverage-svg"
                      viewBox={`0 0 640 ${chartHeight}`}
                      role="group"
                      aria-label="Gráfico descritivo de cobertura por perspectiva do Atlas"
                    >
                      {atlasChartPerspectives.map((p, idx) => {
                        const y = idx * rowHeight + 8
                        const trackWidth = Math.max(8, Math.round((p.total_nodes / maxNodes) * 260))
                        const linkedWidth = p.nodes_with_links > 0
                          ? Math.max(6, Math.round((p.nodes_with_links / maxNodes) * 260))
                          : 0
                        const isSelected = atlasPerspectiveFilter === p.perspective_key
                        const shortLabel = p.perspective_label.length > 22
                          ? `${p.perspective_label.slice(0, 21)}…`
                          : p.perspective_label
                        return (
                          <g
                            key={p.perspective_key}
                            className="atlas-coverage-bar-row"
                            role="button"
                            tabIndex={0}
                            aria-label={`Filtrar nós por perspectiva ${p.perspective_key} — ${p.perspective_label} (${p.evidence_link_count} vínculos, ${p.nodes_with_links} de ${p.total_nodes} nós)`}
                            onClick={() => setAtlasPerspectiveFilter(p.perspective_key)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                setAtlasPerspectiveFilter(p.perspective_key)
                              }
                            }}
                          >
                            <rect x="0" y={y} width="640" height={rowHeight} fill="transparent" />
                            <text x="6" y={y + 18} className="atlas-coverage-bar-label">
                              {p.perspective_key} · {shortLabel}
                            </text>
                            <rect
                              x="230"
                              y={y + 5}
                              width={trackWidth}
                              height="16"
                              rx="3"
                              className="atlas-coverage-bar-track"
                            />
                            {linkedWidth > 0 && (
                              <rect
                                x="230"
                                y={y + 5}
                                width={linkedWidth}
                                height="16"
                                rx="3"
                                className={isSelected ? 'atlas-coverage-bar-selected' : 'atlas-coverage-bar-linked'}
                              />
                            )}
                            <text x="500" y={y + 18} className="atlas-coverage-bar-count">
                              {p.nodes_with_links}/{p.total_nodes} nós · {p.evidence_link_count} v.
                            </text>
                          </g>
                        )
                      })}
                    </svg>
                  )
                })()}
              </div>

              <div className="atlas-coverage-filters" role="group" aria-label="Filtros da cobertura Atlas ↔ 12 domínios">
                <div>
                  <label htmlFor="atlas-coverage-perspective-filter">Perspectiva</label>
                  <select
                    id="atlas-coverage-perspective-filter"
                    value={atlasPerspectiveFilter}
                    onChange={(e) => setAtlasPerspectiveFilter(e.target.value)}
                  >
                    <option value="todas">Todas ({atlasDomainCoverage.summary.total_atlas_perspectives})</option>
                    {atlasDomainCoverage.perspectives.map((p) => (
                      <option key={p.perspective_key} value={p.perspective_key}>
                        {p.perspective_key} — {p.perspective_label} ({p.nodes_with_links}/{p.total_nodes})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="atlas-coverage-status-filter">Status de cobertura</label>
                  <select
                    id="atlas-coverage-status-filter"
                    value={atlasStatusFilter}
                    onChange={(e) => setAtlasStatusFilter(e.target.value as 'todos' | AtlasNodeCoverageStatus)}
                  >
                    <option value="todos">Todos</option>
                    <option value="com_vinculos">Com vínculos</option>
                    <option value="sem_vinculos">Sem vínculos</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="atlas-coverage-search">Buscar nó ou método</label>
                  <input
                    id="atlas-coverage-search"
                    type="search"
                    value={atlasQuery}
                    onChange={(e) => setAtlasQuery(e.target.value)}
                    placeholder="Ex.: bem-estar, caderno, macro-45…"
                  />
                </div>
                <div>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => {
                      setAtlasPerspectiveFilter('todas')
                      setAtlasStatusFilter('todos')
                      setAtlasQuery('')
                    }}
                  >
                    Limpar recorte Atlas
                  </button>
                </div>
              </div>

              <p className="muted small" data-testid="atlas-coverage-slice-summary">
                Recorte atual: <strong>{filteredAtlasNodes.length}</strong> de {atlasDomainCoverage.summary.total_atlas_nodes} nós ontológicos ({filteredAtlasPerspectives.length} de {atlasDomainCoverage.summary.total_atlas_perspectives} perspectivas listadas).
                {filteredAtlasNodes.length > visibleAtlasNodes.length ? ` Exibindo os primeiros ${visibleAtlasNodes.length} nós (ordenados por número de vínculos).` : ''}
              </p>

              <div className="table-scroll">
                <h3>Perspectivas do Atlas</h3>
                <table aria-label="Perspectivas do Atlas">
                  <thead>
                    <tr>
                      <th scope="col">Perspectiva</th>
                      <th scope="col">Total de nós</th>
                      <th scope="col">Com vínculos</th>
                      <th scope="col">Sem vínculos</th>
                      <th scope="col">Vínculos</th>
                      <th scope="col">Métodos distintos</th>
                      <th scope="col">Domínios relacionados</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAtlasPerspectives.map((p) => (
                      <tr key={p.perspective_key}>
                        <td>
                          <strong>{p.perspective_label}</strong>
                          <div className="muted small"><code>{p.perspective_key}</code></div>
                        </td>
                        <td>{p.total_nodes}</td>
                        <td>{p.nodes_with_links}</td>
                        <td>{p.nodes_without_links}</td>
                        <td>{p.evidence_link_count}</td>
                        <td className="small">
                          {p.distinct_methods.length > 0 ? <code>{p.distinct_methods.join(', ')}</code> : <span className="muted">—</span>}
                        </td>
                        <td className="small">
                          {p.related_domain_codes.length > 0 ? <code>{p.related_domain_codes.join(', ')}</code> : <span className="muted">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="table-scroll">
                <h3>Ponte dos 12 domínios consolidados</h3>
                <table aria-label="Ponte dos 12 domínios consolidados">
                  <thead>
                    <tr>
                      <th scope="col">Fase</th>
                      <th scope="col">Domínio</th>
                      <th scope="col">Registros</th>
                      <th scope="col">Vínculos</th>
                      <th scope="col">Perspectivas cobertas</th>
                      <th scope="col">Seção</th>
                    </tr>
                  </thead>
                  <tbody>
                    {atlasDomainCoverage.domain_bridge.map((dom) => (
                      <tr key={dom.domain_key}>
                        <td><code>{dom.phase_code}</code></td>
                        <td><code>{dom.domain_key}</code></td>
                        <td>{dom.record_count}</td>
                        <td>{dom.evidence_link_count}</td>
                        <td className="small">
                          {dom.covered_perspectives.length > 0 ? <code>{dom.covered_perspectives.join(', ')}</code> : <span className="muted">—</span>}
                        </td>
                        <td className="small">
                          <a
                            className="text-link"
                            href={`#analise?secao=${dom.section_anchor}`}
                            onClick={(e) => {
                              e.preventDefault()
                              setTargetSection(dom.section_anchor)
                              // 'cobertura' é tratada pelo título da Análise, que não tem o id 'cobertura'.
                              const el = document.getElementById(
                                dom.section_anchor === 'cobertura' ? 'analysis-page-title' : dom.section_anchor,
                              )
                              el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                              if (dom.section_anchor !== 'cobertura') el?.focus()
                            }}
                          >
                            #{dom.section_anchor}
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="table-scroll">
                <h3>Nós ontológicos filtrados</h3>
                <table data-testid="atlas-coverage-nodes-table" aria-label="Nós ontológicos filtrados">
                  <thead>
                    <tr>
                      <th scope="col">Nó ontológico</th>
                      <th scope="col">Perspectiva</th>
                      <th scope="col">Status</th>
                      <th scope="col">Vínculos</th>
                      <th scope="col">Métodos distintos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleAtlasNodes.length === 0 && (
                      <tr>
                        <td colSpan={5} className="muted">Nenhum nó ontológico corresponde ao recorte atual.</td>
                      </tr>
                    )}
                    {visibleAtlasNodes.map((node) => (
                      <tr key={node.node_id}>
                        <td>
                          <strong>{node.node_label}</strong>
                          <div className="muted small"><code>{node.node_id}</code></div>
                        </td>
                        <td className="small"><code>{node.perspective_key}</code></td>
                        <td>{node.coverage_status === 'com_vinculos' ? 'Com vínculos' : 'Sem vínculos'}</td>
                        <td>{node.evidence_link_count}</td>
                        <td className="small">
                          {node.distinct_methods.length > 0 ? <code>{node.distinct_methods.join(', ')}</code> : <span className="muted">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="analysis-export-bar" role="group" aria-label="Exportação da cobertura Atlas ↔ 12 domínios">
                <button type="button" className="button secondary" onClick={exportAtlasDomainCoverageJson}>
                  Exportar cobertura Atlas ↔ 12 domínios (JSON)
                </button>
                <button type="button" className="button secondary" onClick={exportAtlasDomainCoverageCsv}>
                  Exportar cobertura Atlas ↔ 12 domínios (CSV)
                </button>
              </div>
              {atlasExportStatus && (
                <p className="muted small" role="status">{atlasExportStatus}</p>
              )}

              <p className="muted small">
                Proveniência: <code>{atlasDomainCoverage.schema}</code> v{atlasDomainCoverage.version} (ontologia {atlasDomainCoverage.ontology_release}, gerado em {atlasDomainCoverage.generated_at}).
              </p>
            </section>
          )}

          {archivalManifest && (
            <section id="pacote-arquivavel" className="section-card" tabIndex={-1} aria-labelledby="archival-manifest-title">
              <div className="section-head">
                <div>
                  <h2 id="archival-manifest-title">Pacote arquivável imprimível e manifesto SHA-256 (HIAE)</h2>
                  <p className="muted small">
                    Empacotamento estritamente descritivo dos {archivalManifest.total_domains} domínios consolidados e das {archivalManifest.total_tables} tabelas SQLCipher com manifesto criptográfico verificável offline.
                  </p>
                </div>
              </div>

              <div className="archival-manifest-kpis">
                <div className="card">
                  <div className="muted small">Domínios no manifesto</div>
                  <strong data-testid="archival-kpi-domains">{archivalManifest.total_domains}</strong>
                  <div className="muted small">{archivalManifest.populated_domains} populados · {archivalManifest.empty_domains} vazios</div>
                </div>
                <div className="card">
                  <div className="muted small">Tabelas SQLCipher</div>
                  <strong data-testid="archival-kpi-tables">{archivalManifest.total_tables}</strong>
                </div>
                <div className="card">
                  <div className="muted small">Digests de componentes</div>
                  <strong data-testid="archival-kpi-components">{archivalManifest.component_digests.length}</strong>
                </div>
                <div className="card archival-manifest-sha-card">
                  <div className="muted small">Manifesto SHA-256</div>
                  <code className="archival-sha-code" data-testid="archival-manifest-sha256">{archivalManifest.manifest_sha256}</code>
                </div>
              </div>

              <div className="table-scroll">
                <h3>Digests de componentes no manifesto</h3>
                <table data-testid="archival-component-digests-table" aria-label="Digests de componentes no manifesto">
                  <thead>
                    <tr>
                      <th scope="col">Componente</th>
                      <th scope="col">Fase</th>
                      <th scope="col">SHA-256 canônico</th>
                    </tr>
                  </thead>
                  <tbody>
                    {archivalManifest.component_digests.map((comp) => (
                      <tr key={comp.component_key}>
                        <td><code>{comp.component_key}</code></td>
                        <td>{comp.phase_code}</td>
                        <td><code className="archival-sha-code">{comp.sha256}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="muted small">
                Garantias de privacidade: <code>personal_entries.narrative</code> lido = <strong>{String(archivalManifest.privacy_guarantees.personal_entries_narrative_read)}</strong>, <code>personal_profile.alias</code> lido = <strong>{String(archivalManifest.privacy_guarantees.personal_profile_alias_read)}</strong> (campos redigidos: <code>{archivalManifest.privacy_guarantees.redacted_fields.join(', ')}</code>).
              </p>

              <div className="analysis-export-bar archival-manifest-actions" role="group" aria-label="Exportação do pacote arquivável">
                <button type="button" className="button secondary" onClick={exportArchivalBundleJson}>
                  Exportar pacote arquivável (JSON + manifesto SHA-256)
                </button>
                <button type="button" className="button secondary" onClick={exportArchivalPrintableHtml}>
                  Exportar relatório imprimível offline (HTML)
                </button>
              </div>

              <div className="card archival-manifest-cli">
                <h3>Verificação offline e geração de relatório HTML via CLI (Python stdlib)</h3>
                <div className="archival-manifest-code-wrap">
                  <pre><code>{
`python3 scripts/verify_consolidated_dossier.py hirs-pacote-arquivavel.json
python3 scripts/verify_consolidated_dossier.py hirs-pacote-arquivavel.json --html-report relatorio-arquivavel.html`
                  }</code></pre>
                </div>
                <div className="analysis-export-bar">
                  <button type="button" className="button secondary" onClick={() => void copyArchivalCliCommands()}>
                    Copiar comandos de verificação arquivável
                  </button>
                </div>
              </div>

              <div className="card archival-catalog-attachments" data-testid="archival-catalog-attachments">
                <h3>Anexos descritivos de matrizes de catálogo (archival-catalog-attachment-bundle/v1)</h3>
                <p className="muted small">
                  Carregue localmente o resumo unificado (<code>unified-matrix-summary/v1</code>, gerado por <code>scripts/build_unified_catalog_matrix.py</code>) e/ou a matriz de currículo, questionário e curadoria (<code>curriculum-matrix/v1</code>, gerada por <code>scripts/build_curriculum_matrix.py</code>). Cada anexo é verificado aqui via WebCrypto SHA-256, sem envio ao servidor. A exportação gera um envelope novo que envolve, sem alterar, o pacote arquivável <code>archival-dossier-bundle/v1</code>; o botão padrão acima continua exportando o pacote v1.
                </p>
                <label htmlFor="archival-catalog-attachment-input"><strong>Anexar matriz de catálogo (JSON)</strong></label>
                <input
                  id="archival-catalog-attachment-input"
                  className="archival-catalog-attachment-file"
                  data-testid="archival-catalog-attachment-input"
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleCatalogAttachmentSelected(e.target.files?.[0] ?? null)}
                />
                {catalogAttachments.length > 0 && (
                  <div className="table-scroll">
                    <table data-testid="archival-catalog-attachments-table" aria-label="Anexos descritivos de matrizes de catálogo (archival-catalog-attachment-bundle/v1)">
                      <thead>
                        <tr>
                          <th scope="col">Anexo</th>
                          <th scope="col">Esquema</th>
                          <th scope="col">Campo de digest</th>
                          <th scope="col">SHA-256 declarado</th>
                          <th scope="col">WebCrypto</th>
                        </tr>
                      </thead>
                      <tbody>
                        {catalogAttachments.map((a) => (
                          <tr key={a.check.attachment_kind}>
                            <td><code>{a.check.attachment_kind}</code></td>
                            <td><code>{a.check.schema}</code></td>
                            <td><code>{a.check.digest_field}</code></td>
                            <td><code className="archival-sha-code">{a.check.declared_sha256}</code></td>
                            <td>{a.check.valid ? 'íntegro' : 'divergente'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="analysis-export-bar" role="group" aria-label="Exportação do pacote arquivável com anexos de catálogo">
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="archival-catalog-attachment-export"
                    disabled={catalogAttachments.length === 0}
                    onClick={() => void exportArchivalCatalogAttachmentBundle()}
                  >
                    Exportar pacote arquivável com anexos de catálogo (JSON)
                  </button>
                  <button type="button" className="button secondary" onClick={clearCatalogAttachments} disabled={catalogAttachments.length === 0}>
                    Remover anexos de catálogo
                  </button>
                </div>
                {catalogAttachmentError && <p className="alert" role="alert" data-testid="archival-catalog-attachment-error">{catalogAttachmentError}</p>}
                {catalogAttachmentStatus && <p className="muted small" role="status" data-testid="archival-catalog-attachment-status">{catalogAttachmentStatus}</p>}
                <div className="archival-manifest-code-wrap">
                  <pre><code>python3 scripts/verify_archival_catalog_attachments.py hirs-pacote-arquivavel-com-anexos.json</code></pre>
                </div>
                <p className="muted small">{ARCHIVAL_CATALOG_ATTACHMENT_ABSTENTION}</p>
                <div className="panel-links">
                  <a className="text-link" href="#matriz-unificada" data-testid="archival-unified-explorer-link">
                    Explorar a matriz unificada de catálogos
                  </a>
                </div>
              </div>

              {archivalExportStatus && (
                <p className="muted small" role="status">{archivalExportStatus}</p>
              )}

              <p className="muted small">{archivalManifest.abstention}</p>
              <p className="muted small">
                Proveniência: <code>{archivalManifest.schema}</code> v{archivalManifest.version} (ontologia {archivalManifest.ontology_release}, gerado em {archivalManifest.generated_at}).
              </p>
            </section>
          )}

          {(archivalManifest || consolidatedDossier) && (
            <section id="comparador-snapshots" className="section-card" tabIndex={-1} aria-labelledby="snapshot-comparator-title">
              <div className="section-head">
                <div>
                  <h2 id="snapshot-comparator-title">Comparador descritivo de snapshots locais (HIDE)</h2>
                  <p className="muted small">
                    Compare dois arquivos JSON locais (dossiê consolidado HICP ou pacote/manifesto arquivável HIAE) 100% no navegador via WebCrypto SHA-256, sem enviar arquivos ao servidor e sem leitura de narrativas ou apelidos.
                  </p>
                  <p className="muted small">
                    <a className="text-link" href="#matriz-unificada" data-testid="comparator-unified-explorer-link">
                      Explorar a matriz unificada de catálogos
                    </a>
                  </p>
                </div>
              </div>

              <div className="snapshot-comparator-inputs">
                <div className="card snapshot-comparator-input-card">
                  <label htmlFor="snapshot-diff-input-a"><strong>Snapshot A (JSON)</strong></label>
                  <input
                    ref={hideInputARef}
                    id="snapshot-diff-input-a"
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void handleHideFileSelected('a', e.target.files?.[0] ?? null)}
                  />
                  <span className="muted small" data-testid="snapshot-diff-label-a">
                    {hideSnapALabel ? `Carregado: ${hideSnapALabel}` : 'Nenhum arquivo selecionado.'}
                  </span>
                </div>

                <div className="card snapshot-comparator-input-card">
                  <label htmlFor="snapshot-diff-input-b"><strong>Snapshot B (JSON)</strong></label>
                  <input
                    ref={hideInputBRef}
                    id="snapshot-diff-input-b"
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void handleHideFileSelected('b', e.target.files?.[0] ?? null)}
                  />
                  <span className="muted small" data-testid="snapshot-diff-label-b">
                    {hideSnapBLabel ? `Carregado: ${hideSnapBLabel}` : 'Nenhum arquivo selecionado.'}
                  </span>
                </div>
              </div>

              <div className="snapshot-comparator-actions" role="group" aria-label="Ações do comparador de snapshots">
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => void useCurrentDossierAsSnapshotB()}
                  disabled={hideDiffBusy}
                >
                  Usar dossiê atual como Snapshot B
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => void loadBaselineCurrentComparison()}
                  disabled={hideDiffBusy}
                >
                  Carregar comparação com estado atual (A = B)
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={clearSnapshotComparison}
                  disabled={hideDiffBusy && !hideDiffReport}
                >
                  Limpar comparação de snapshots
                </button>
              </div>

              {hideDiffError && <p className="alert" role="alert" data-testid="snapshot-diff-error">{hideDiffError}</p>}
              {hideDiffStatus && <p className="muted small" role="status" data-testid="snapshot-diff-status">{hideDiffStatus}</p>}

              {hideDiffReport && (
                <>
                  <div className="snapshot-comparator-kpis">
                    <div className="card">
                      <div className="muted small">Domínios alterados</div>
                      <strong data-testid="snapshot-diff-kpi-changed">
                        {hideDiffReport.domains_modified_count + hideDiffReport.domains_added_count + hideDiffReport.domains_removed_count}
                      </strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Domínios inalterados</div>
                      <strong data-testid="snapshot-diff-kpi-unchanged">{hideDiffReport.domains_unchanged_count}</strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Tabelas com variação</div>
                      <strong data-testid="snapshot-diff-kpi-tables">{hideDiffReport.tables_modified_count}</strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Integridade A / B</div>
                      <strong data-testid="snapshot-diff-kpi-integrity">
                        {hideDiffReport.snapshot_a.integrity_verified ? 'A válido' : 'A inválido'} · {hideDiffReport.snapshot_b.integrity_verified ? 'B válido' : 'B inválido'}
                      </strong>
                    </div>
                  </div>

                  <div className="table-scroll">
                    <h3>Resumo de integridade SHA-256 (A vs B)</h3>
                    <table data-testid="snapshot-diff-meta-table" aria-label="Resumo de integridade SHA-256 (A vs B)">
                      <thead>
                        <tr>
                          <th scope="col">Campo</th>
                          <th scope="col">Snapshot A</th>
                          <th scope="col">Snapshot B</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>Esquema</td>
                          <td><code>{hideDiffReport.snapshot_a.snapshot_schema}</code></td>
                          <td><code>{hideDiffReport.snapshot_b.snapshot_schema}</code></td>
                        </tr>
                        <tr>
                          <td>Master SHA-256 recalculado</td>
                          <td><code className="archival-sha-code">{hideDiffReport.snapshot_a.recomputed_master_sha256}</code></td>
                          <td><code className="archival-sha-code">{hideDiffReport.snapshot_b.recomputed_master_sha256}</code></td>
                        </tr>
                        {(hideDiffReport.snapshot_a.manifest_sha256 || hideDiffReport.snapshot_b.manifest_sha256) && (
                          <tr>
                            <td>Manifesto SHA-256</td>
                            <td><code className="archival-sha-code">{hideDiffReport.snapshot_a.manifest_sha256 ?? '—'}</code></td>
                            <td><code className="archival-sha-code">{hideDiffReport.snapshot_b.manifest_sha256 ?? '—'}</code></td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="table-scroll">
                    <h3>Diferenças descritivas por domínio ({hideDiffReport.domain_diffs.length})</h3>
                    <table data-testid="snapshot-diff-domains-table" aria-label="Diferenças descritivas por domínio">
                      <thead>
                        <tr>
                          <th scope="col">Fase</th>
                          <th scope="col">Domínio</th>
                          <th scope="col">Situação</th>
                          <th scope="col">Registros A → B (Δ)</th>
                          <th scope="col">Vínculos A → B (Δ)</th>
                          <th scope="col">SHA-256 A → B</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hideDiffReport.domain_diffs.map((d) => (
                          <tr key={d.domain_key}>
                            <td>{d.phase_code}</td>
                            <td>
                              <code>{d.domain_key}</code>
                              <div className="muted small">{d.label}</div>
                            </td>
                            <td>{d.status === 'unchanged' ? 'Inalterado' : d.status === 'modified' ? 'Alterado' : d.status === 'added' ? 'Adicionado' : 'Removido'}</td>
                            <td>
                              {d.record_count_a ?? '—'} → {d.record_count_b ?? '—'} ({d.record_count_delta > 0 ? `+${d.record_count_delta}` : d.record_count_delta})
                            </td>
                            <td>
                              {d.evidence_link_count_a ?? '—'} → {d.evidence_link_count_b ?? '—'} ({d.evidence_link_count_delta > 0 ? `+${d.evidence_link_count_delta}` : d.evidence_link_count_delta})
                            </td>
                            <td>
                              <code className="archival-sha-code">{(d.domain_sha256_a ?? '—').slice(0, 12)} → {(d.domain_sha256_b ?? '—').slice(0, 12)}</code>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="table-scroll">
                    <h3>Variação de contagens nas tabelas SQLCipher ({hideDiffReport.table_diffs.length})</h3>
                    <table data-testid="snapshot-diff-tables-table" aria-label="Variação de contagens nas tabelas SQLCipher">
                      <thead>
                        <tr>
                          <th scope="col">Tabela</th>
                          <th scope="col">Linhas A</th>
                          <th scope="col">Linhas B</th>
                          <th scope="col">Δ (B − A)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hideDiffReport.table_diffs.map((t) => (
                          <tr key={t.table_name}>
                            <td><code>{t.table_name}</code></td>
                            <td>{t.row_count_a ?? '—'}</td>
                            <td>{t.row_count_b ?? '—'}</td>
                            <td>{t.row_delta > 0 ? `+${t.row_delta}` : t.row_delta}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {hideDiffReport.component_digests_diffs.length > 0 && (
                    <div className="table-scroll">
                      <h3>Digests de componentes ({hideDiffReport.component_digests_diffs.length})</h3>
                      <table data-testid="snapshot-diff-components-table" aria-label="Digests de componentes">
                        <thead>
                          <tr>
                            <th scope="col">Componente</th>
                            <th scope="col">Fase</th>
                            <th scope="col">Situação</th>
                            <th scope="col">SHA-256 A → B</th>
                          </tr>
                        </thead>
                        <tbody>
                          {hideDiffReport.component_digests_diffs.map((c) => (
                            <tr key={c.component_key}>
                              <td><code>{c.component_key}</code></td>
                              <td>{c.phase_code}</td>
                              <td>{c.status === 'unchanged' ? 'Inalterado' : c.status === 'modified' ? 'Alterado' : c.status === 'added' ? 'Adicionado' : 'Removido'}</td>
                              <td>
                                <code className="archival-sha-code">{(c.sha256_a ?? '—').slice(0, 12)} → {(c.sha256_b ?? '—').slice(0, 12)}</code>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Exportação do diff de snapshots">
                    <button type="button" className="button secondary" onClick={exportSnapshotDiffJson}>
                      Exportar diff descritivo (JSON)
                    </button>
                    <button type="button" className="button secondary" onClick={exportSnapshotDiffHtml}>
                      Exportar relatório de diff imprimível (HTML)
                    </button>
                  </div>
                </>
              )}

              {hideAttachmentComparison && (
                <div className="card" data-testid="snapshot-attachment-comparison">
                  <h3>Anexos de matrizes de catálogo nos snapshots comparados</h3>
                  <p className="muted small" data-testid="snapshot-attachment-envelope-a">
                    Snapshot A ({hideAttachmentComparison.a.label}): {hideAttachmentComparison.a.envelope
                      ? `envelope com anexos, ${hideAttachmentComparison.a.envelope_valid ? 'íntegro' : 'com divergência'} (${hideAttachmentComparison.a.attachments.length} anexo(s))`
                      : 'sem envelope de anexos'}
                  </p>
                  <p className="muted small" data-testid="snapshot-attachment-envelope-b">
                    Snapshot B ({hideAttachmentComparison.b.label}): {hideAttachmentComparison.b.envelope
                      ? `envelope com anexos, ${hideAttachmentComparison.b.envelope_valid ? 'íntegro' : 'com divergência'} (${hideAttachmentComparison.b.attachments.length} anexo(s))`
                      : 'sem envelope de anexos'}
                  </p>
                  {[...hideAttachmentComparison.a.errors.map((e) => `A: ${e}`), ...hideAttachmentComparison.b.errors.map((e) => `B: ${e}`)].length > 0 && (
                    <ul className="small" data-testid="snapshot-attachment-errors">
                      {[...hideAttachmentComparison.a.errors.map((e) => `A: ${e}`), ...hideAttachmentComparison.b.errors.map((e) => `B: ${e}`)].map((e) => <li key={e}>{e}</li>)}
                    </ul>
                  )}
                  <div className="table-scroll">
                    <table data-testid="snapshot-attachment-comparison-table" aria-label="Anexos de matrizes de catálogo nos snapshots comparados">
                      <thead>
                        <tr>
                          <th scope="col">Anexo</th>
                          <th scope="col">Situação descritiva</th>
                          <th scope="col">SHA-256 em A</th>
                          <th scope="col">SHA-256 em B</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hideAttachmentComparison.rows.map((row) => (
                          <tr key={row.attachment_kind} data-testid={`snapshot-attachment-row-${row.attachment_kind}`}>
                            <td><code>{row.attachment_kind}</code></td>
                            <td>{ATTACHMENT_STATUS_LABELS[row.status]}</td>
                            <td><code className="archival-sha-code">{row.sha256_a ?? '—'}</code></td>
                            <td><code className="archival-sha-code">{row.sha256_b ?? '—'}</code></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="archival-manifest-code-wrap">
                    <pre><code>python3 scripts/verify_archival_catalog_attachments.py --compare snapshot-a.json snapshot-b.json</code></pre>
                  </div>
                  <p className="muted small">{hideAttachmentComparison.abstention_statement}</p>
                </div>
              )}

              <div className="card snapshot-comparator-cli">
                <div className="muted small">Verificação e diff offline equivalente via CLI Python (zero dependências externas):</div>
                <div className="archival-manifest-code-wrap">
                  <pre><code>python3 scripts/verify_consolidated_dossier.py --diff snapshot-a.json snapshot-b.json --html-report diff-report.html</code></pre>
                </div>
                <button type="button" className="button secondary" onClick={() => void copySnapshotDiffCliCommand()}>
                  Copiar comando CLI de diff offline
                </button>
              </div>

              <p className="muted small">
                <strong>Abstenção científica explícita:</strong> Esta seção realiza exclusivamente uma comparação descritiva estrutural, de contagens e de hashes SHA-256 entre dois snapshots locais. Diferenças observadas nunca implicam evolução clínica, melhora, piora, escore psicométrico ou diagnóstico.
              </p>
            </section>
          )}

            {(archivalManifest || consolidatedDossier) && (
            <section id="serie-snapshots" className="section-card" tabIndex={-1} aria-labelledby="snapshot-series-title">
              <div className="section-head">
                <div>
                  <h2 id="snapshot-series-title">Auditoria descritiva de série multi-snapshot local (HIAS)</h2>
                  <p className="muted small">
                    Carregue dois ou mais arquivos JSON locais (dossiê consolidado HICP ou pacote/manifesto arquivável HIAE) e, opcionalmente, o dossiê atual. O navegador recalcula o SHA-256 de cada snapshot via WebCrypto, ordena a série cronologicamente por <code>snapshot_generated_at</code> e descreve as transições consecutivas e a variação líquida — sem enviar arquivos ao servidor e sem leitura de narrativas ou apelidos.
                  </p>
                </div>
              </div>

              <div className="snapshot-series-inputs">
                <div className="card snapshot-comparator-input-card">
                  <label htmlFor="snapshot-series-input"><strong>Carregar snapshots da série (JSON)</strong></label>
                  <input
                    ref={hiasInputRef}
                    id="snapshot-series-input"
                    type="file"
                    multiple
                    accept=".json,application/json"
                    onChange={(e) => void handleHiasFilesSelected(e.target.files)}
                  />
                  <span className="muted small" data-testid="snapshot-series-loaded-count">
                    {hiasItems.length === 0 ? 'Nenhum snapshot na série local.' : `${hiasItems.length} snapshot(s) na série local (ordem de inclusão).`}
                  </span>
                </div>
              </div>

              <div className="snapshot-comparator-actions" role="group" aria-label="Ações da série de snapshots">
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => void addCurrentDossierToSeries()}
                  disabled={hiasBusy}
                >
                  Adicionar dossiê atual à série
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={clearSnapshotSeries}
                >
                  Limpar série de snapshots
                </button>
              </div>

              {hiasError && <p className="alert" role="alert" data-testid="snapshot-series-error">{hiasError}</p>}
              {hiasStatus && <p className="muted small" role="status" data-testid="snapshot-series-status">{hiasStatus}</p>}

              {hiasItems.length > 0 && (
                <ul className="snapshot-series-list" data-testid="snapshot-series-items">
                  {hiasItems.map((item, idx) => (
                    <li key={item.id}><code>#{idx + 1}</code> {item.label}</li>
                  ))}
                </ul>
              )}

              {hiasReport && (
                <>
                  <div className="snapshot-comparator-kpis snapshot-series-kpis">
                    <div className="card">
                      <div className="muted small">Snapshots na série</div>
                      <strong data-testid="snapshot-series-kpi-count">{hiasReport.snapshot_count}</strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Integridade SHA-256</div>
                      <strong data-testid="snapshot-series-kpi-integrity">{hiasReport.valid_snapshot_count}/{hiasReport.snapshot_count} válidos</strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Transições com mudança</div>
                      <strong data-testid="snapshot-series-kpi-changed">{hiasReport.changed_transition_count}/{hiasReport.transition_count}</strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Variação líquida de linhas</div>
                      <strong data-testid="snapshot-series-kpi-net">{hiasReport.net_total_row_delta > 0 ? `+${hiasReport.net_total_row_delta}` : hiasReport.net_total_row_delta}</strong>
                    </div>
                  </div>

                  <div className="table-scroll">
                    <h3>Snapshots ordenados cronologicamente ({hiasReport.snapshot_count})</h3>
                    <table data-testid="snapshot-series-snapshots-table" aria-label="Snapshots ordenados cronologicamente">
                      <thead>
                        <tr>
                          <th scope="col">Posição</th>
                          <th scope="col">Origem</th>
                          <th scope="col">Gerado em</th>
                          <th scope="col">Integridade</th>
                          <th scope="col">Master SHA-256</th>
                          <th scope="col">Linhas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hiasReport.snapshots.map((s) => (
                          <tr key={`${s.position}-${s.input_index}`}>
                            <td>S{s.position}</td>
                            <td>{s.label}</td>
                            <td>{s.generated_at ?? '—'}</td>
                            <td>{s.self_integrity_valid ? 'Válido' : 'Inválido'}</td>
                            <td><code className="archival-sha-code">{s.master_sha256.slice(0, 16)}…</code></td>
                            <td>{s.total_table_rows}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="table-scroll">
                    <h3>Transições consecutivas ({hiasReport.transition_count})</h3>
                    <table data-testid="snapshot-series-transitions-table" aria-label="Transições consecutivas">
                      <thead>
                        <tr>
                          <th scope="col">Transição</th>
                          <th scope="col">Master idêntico</th>
                          <th scope="col">Domínios alterados</th>
                          <th scope="col">Tabelas alteradas</th>
                          <th scope="col">Δ linhas</th>
                          <th scope="col">Tabelas com variação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hiasReport.transitions.map((t) => (
                          <tr key={`${t.from_position}-${t.to_position}`}>
                            <td>S{t.from_position} → S{t.to_position}</td>
                            <td>{t.identical_master_sha256 ? 'Sim' : 'Não'}</td>
                            <td>{t.changed_domain_count}</td>
                            <td>{t.changed_table_count}</td>
                            <td>{t.total_row_delta > 0 ? `+${t.total_row_delta}` : t.total_row_delta}</td>
                            <td>{t.table_deltas.filter((tb) => tb.changed).map((tb) => `${tb.table_name} ${tb.row_delta > 0 ? '+' : ''}${tb.row_delta}`).join(', ') || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="table-scroll">
                    <h3>Matriz de linhas das tabelas SQLCipher — S1 → S{hiasReport.net_span.to_position}</h3>
                    <table data-testid="snapshot-series-matrix-table" aria-label="Matriz de linhas das tabelas SQLCipher">
                      <thead>
                        <tr>
                          <th scope="col">Tabela</th>
                          <th scope="col">1º snapshot</th>
                          <th scope="col">Último snapshot</th>
                          <th scope="col">Δ líquido</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hiasReport.net_span.table_deltas.map((t) => (
                          <tr key={t.table_name}>
                            <td><code>{t.table_name}</code></td>
                            <td>{t.first_row_count ?? '—'}</td>
                            <td>{t.last_row_count ?? '—'}</td>
                            <td>{t.net_delta > 0 ? `+${t.net_delta}` : t.net_delta}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <figure className="snapshot-series-chart" data-testid="snapshot-series-chart">
                    <figcaption className="muted small">Total descritivo de linhas SQLCipher por snapshot (S1 … S{hiasReport.snapshot_count})</figcaption>
                    <div dangerouslySetInnerHTML={{ __html: buildSnapshotSeriesSvg(hiasReport.snapshots) }} />
                  </figure>

                  <p className="muted small" data-testid="snapshot-series-abstention">
                    <strong>Abstenção científica explícita:</strong> {hiasReport.abstention}
                  </p>

                  <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Exportação da auditoria de série">
                    <button type="button" className="button secondary" onClick={exportSnapshotSeriesJson}>
                      Exportar auditoria de série (JSON)
                    </button>
                    <button type="button" className="button secondary" onClick={exportSnapshotSeriesHtml}>
                      Exportar relatório de série imprimível (HTML)
                    </button>
                  </div>
                </>
              )}

              <div className="card snapshot-comparator-cli">
                <div className="muted small">Auditoria de série offline equivalente via CLI Python (zero dependências externas):</div>
                <div className="archival-manifest-code-wrap">
                  <pre><code>{HIAS_CLI_COMMAND}</code></pre>
                </div>
                <button type="button" className="button secondary" onClick={() => void copySnapshotSeriesCliCommand()}>
                  Copiar comando CLI de série offline
                </button>
              </div>

              <p className="muted small">
                <strong>Abstenção científica explícita:</strong> Esta seção realiza exclusivamente uma auditoria descritiva estrutural, de contagens e de hashes SHA-256 ao longo de uma série de snapshots locais. Variações observadas nunca implicam tendência, evolução clínica, melhora, piora, escore psicométrico ou diagnóstico.
              </p>
            </section>
            )}


            {reproBundle && (
            <section id="pacote-reprodutibilidade" className="section-card" tabIndex={-1} aria-labelledby="reproducibility-bundle-title">
              <h2 id="reproducibility-bundle-title">Pacote de reprodutibilidade científica (HIAB)</h2>
              <p className="muted">{reproBundle.scope_notice}</p>
              <p className="muted small" data-testid="repro-bundle-abstention">
                <strong>Abstenção científica explícita:</strong> {reproBundle.abstention_statement}
              </p>

              <div className="repro-bundle-kpis" role="region" aria-label="Indicadores criptográficos do pacote">
                <div className="card">
                  <div className="muted small">bundle_sha256 (canônico)</div>
                  <code className="repro-bundle-hash" title={reproBundle.integrity.bundle_sha256} data-testid="repro-bundle-sha256">
                    {reproBundle.integrity.bundle_sha256.slice(0, 16)}… ({reproBundle.integrity.bundle_sha256})
                  </code>
                </div>
                <div className="card">
                  <div className="muted small">manifest_sha256 (HIAE)</div>
                  <code className="repro-bundle-hash" title={reproBundle.integrity.manifest_sha256} data-testid="repro-manifest-sha256">
                    {reproBundle.integrity.manifest_sha256.slice(0, 16)}… ({reproBundle.integrity.manifest_sha256})
                  </code>
                </div>
                <div className="card">
                  <div className="muted small">dossier_sha256 (HICP)</div>
                  <code className="repro-bundle-hash" title={reproBundle.integrity.dossier_sha256} data-testid="repro-dossier-sha256">
                    {reproBundle.integrity.dossier_sha256.slice(0, 16)}… ({reproBundle.integrity.dossier_sha256})
                  </code>
                </div>
                <div className="card">
                  <div className="muted small">Verificação cruzada</div>
                  <strong data-testid="repro-crosscheck-summary">
                    {reproBundle.integrity_cross_check.manifest_matches_dossier_sha256 ? 'Íntegro' : 'Divergente'} ·{' '}
                    {reproBundle.integrity_cross_check.domain_count} domínios ·{' '}
                    {reproBundle.integrity_cross_check.table_count} tabelas ·{' '}
                    {reproBundle.integrity_cross_check.schema_registry_count} esquemas
                  </strong>
                </div>
              </div>

              <h3>Matriz de Verificação Cruzada</h3>
              <div className="table-scroll">
                <table className="data-table" data-testid="repro-crosscheck-table" aria-label="Matriz de Verificação Cruzada">
                  <thead>
                    <tr>
                      <th scope="col">Eixo de verificação</th>
                      <th scope="col">Status</th>
                      <th scope="col">Referência / Digest</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Pacote canônico (<code>{reproBundle.integrity.canonicalization}</code>)</td>
                      <td>OK</td>
                      <td><code>{reproBundle.integrity.bundle_sha256}</code></td>
                    </tr>
                    <tr>
                      <td>Manifesto arquivável (HIAE) ↔ Pacote</td>
                      <td>{reproBundle.integrity.manifest_sha256 === reproBundle.manifest.manifest_sha256 ? 'OK' : 'Divergente'}</td>
                      <td><code>{reproBundle.integrity.manifest_sha256}</code></td>
                    </tr>
                    <tr>
                      <td>Dossiê consolidado (HICP) ↔ Manifesto</td>
                      <td>{reproBundle.integrity_cross_check.manifest_matches_dossier_sha256 ? 'OK' : 'Divergente'}</td>
                      <td><code>{reproBundle.integrity.dossier_sha256}</code></td>
                    </tr>
                    <tr>
                      <td>Domínios consolidados</td>
                      <td>{isSupportedConsolidatedDomainCount(reproBundle.integrity_cross_check.domain_count) ? 'OK' : 'Atenção'}</td>
                      <td>{reproBundle.integrity_cross_check.domain_count} domínios</td>
                    </tr>
                    <tr>
                      <td>Tabelas SQLCipher cobertas</td>
                      <td>{reproBundle.integrity_cross_check.table_count === 12 ? 'OK' : 'Atenção'}</td>
                      <td>{reproBundle.integrity_cross_check.table_count} tabelas</td>
                    </tr>
                    <tr>
                      <td>Exclusão de PII (campos privados)</td>
                      <td>OK</td>
                      <td><code>{reproBundle.integrity_cross_check.private_fields_excluded.join(', ')}</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="card repro-bundle-embedded-attestation" data-testid="repro-embedded-attestation">
                <h3>Atestado de conformidade científica embutido (HIAT)</h3>
                {reproBundle.compliance_attestation ? (
                  <>
                    <p className="muted small">
                      Atestado HIAT derivado do mesmo estado vivo do pacote. Registra somente contagens inteiras de invariantes factuais e digests SHA-256 de origem, com abstenção explícita de inferência conjunta ou clínica.
                    </p>
                    <div className="repro-bundle-kpis" role="region" aria-label="Resumo do atestado HIAT embutido no pacote">
                      <div className="card">
                        <div className="muted small">Invariantes (atendidos / pendentes / observações descritivas)</div>
                        <strong data-testid="repro-embedded-attestation-summary">
                          {reproBundle.compliance_attestation.summary.met_count} / {reproBundle.compliance_attestation.summary.pending_count} / {reproBundle.compliance_attestation.summary.descriptive_observation_count}{' '}
                          (total: {reproBundle.compliance_attestation.summary.total_invariants})
                        </strong>
                      </div>
                      <div className="card">
                        <div className="muted small">attestation_sha256 (canônico)</div>
                        <code className="repro-bundle-hash" data-testid="repro-embedded-attestation-sha256">
                          {reproBundle.compliance_attestation.integrity.attestation_sha256}
                        </code>
                      </div>
                      <div className="card">
                        <div className="muted small">Esquemas no catálogo (schema_registry)</div>
                        <strong data-testid="repro-embedded-schema-count">{reproBundle.schema_registry.length} esquemas</strong>
                      </div>
                    </div>
                    <div className="table-scroll">
                      <table className="data-table" data-testid="repro-embedded-attestation-digests" aria-label="Atestado de conformidade científica embutido (HIAT)">
                        <thead>
                          <tr>
                            <th scope="col">Digest de origem (HIAT)</th>
                            <th scope="col">Referência no pacote</th>
                            <th scope="col">Cruzamento</th>
                          </tr>
                        </thead>
                        <tbody>
                          {([
                            ['master_sha256', reproBundle.consolidated_dossier.master_sha256, 'consolidated_dossier.master_sha256'],
                            ['manifest_sha256', reproBundle.manifest.manifest_sha256, 'manifest.manifest_sha256'],
                            ['governance_sha256', reproBundle.manifest.component_digests.find((c) => c.component_key === 'hicg_governance')?.sha256 ?? null, 'hicg_governance'],
                            ['structural_integrity_sha256', reproBundle.manifest.component_digests.find((c) => c.component_key === 'hisi_structural_integrity')?.sha256 ?? null, 'hisi_structural_integrity'],
                            ['atlas_coverage_sha256', reproBundle.manifest.component_digests.find((c) => c.component_key === 'hiac_atlas_coverage')?.sha256 ?? null, 'hiac_atlas_coverage'],
                          ] as Array<[keyof typeof reproBundle.compliance_attestation.source_digests, string | null, string]>).map(([key, ref, label]) => (
                            <tr key={key}>
                              <td><code>{key}</code>: <code>{reproBundle.compliance_attestation?.source_digests[key]}</code></td>
                              <td><code>{label}</code></td>
                              <td>{ref !== null && ref === reproBundle.compliance_attestation?.source_digests[key] ? 'OK' : 'Divergente'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className="muted small" data-testid="repro-embedded-attestation-absent">
                    Este pacote não embute o atestado HIAT (formato legado). A verificação permanece compatível.
                  </p>
                )}
              </div>

              <h3>Catálogo de Esquemas ({filteredReproSchemas.length} de {reproBundle.schema_registry.length})</h3>
              <div className="repro-bundle-filter-row">
                <label>
                  Categoria de esquema{' '}
                  <select
                    aria-label="Filtrar catálogo de esquemas por categoria"
                    value={reproCategoryFilter}
                    onChange={(e) => setReproCategoryFilter(e.target.value as 'todos' | ReproducibilitySchemaCategory)}
                  >
                    <option value="todos">Todas ({reproBundle.schema_registry.length})</option>
                    <option value="bundle">bundle</option>
                    <option value="manifest">manifest</option>
                    <option value="dossier">dossier</option>
                    <option value="comparator">comparator</option>
                    <option value="series">series</option>
                    <option value="domain">domain</option>
                    <option value="attestation">attestation</option>
                      <option value="custody">Custódia</option>
                  </select>
                </label>
              </div>
              <div className="table-scroll">
                <table className="data-table" data-testid="repro-schema-catalog" aria-label="Catálogo de Esquemas">
                  <thead>
                    <tr>
                      <th scope="col">Schema ID</th>
                      <th scope="col">Categoria</th>
                      <th scope="col">Campo Hash Canônico</th>
                      <th scope="col">Política PII</th>
                      <th scope="col">Descrição</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReproSchemas.map((entry) => (
                      <tr key={entry.schema_id}>
                        <td><code>{entry.schema_id}</code></td>
                        <td>{entry.category}</td>
                        <td><code>{entry.canonical_hash_field ?? '—'}</code></td>
                        <td><code>{entry.pii_policy}</code></td>
                        <td>{entry.description_pt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="card repro-bundle-verifier">
                <h3>Verificador Local de Pacote JSON (WebCrypto)</h3>
                <p className="muted small">
                  Recalcula <code>bundle_sha256</code>, <code>manifest_sha256</code>, <code>dossier_sha256</code> e os hashes de domínio (14 domínios, ou 13 em pacotes legados) diretamente no navegador via <code>crypto.subtle.digest('SHA-256')</code>, sem enviar o arquivo ao servidor. Quando o pacote embute o atestado HIAT, confere também <code>attestation_sha256</code> e o cruzamento dos 5 digests de origem; pacotes legados sem o atestado continuam aceitos.
                </p>
                <div className="repro-bundle-filter-row">
                  <label>
                    Selecionar pacote HIAB (JSON){' '}
                    <input
                      ref={reproInputRef}
                      type="file"
                      accept=".json,application/json"
                      aria-label="Selecionar arquivo JSON de pacote de reprodutibilidade para verificação local"
                      onChange={(e) => void handleReproducibilityBundleFileChange(e)}
                    />
                  </label>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={clearReproducibilityBundleVerification}
                  >
                    Limpar verificação de pacote
                  </button>
                </div>
                {reproVerifyBusy && <p className="muted small" role="status">Verificando pacote via WebCrypto…</p>}
                {reproVerifyError && <p className="error-text small" role="alert">{reproVerifyError}</p>}
                {reproVerifyResult && (
                  <div className="card" data-testid="repro-webcrypto-result" role="status">
                    <p>
                      <strong>
                        {reproVerifyResult.valid ? 'Pacote íntegro (WebCrypto OK)' : 'Pacote adulterado ou inválido (WebCrypto FALHA)'}
                      </strong>{' '}
                      — arquivo: <code>{reproVerifyResult.file_name}</code>
                    </p>
                    <p className="muted small">
                      bundle_sha256: {reproVerifyResult.bundle_sha256_valid ? 'OK' : 'FALHA'} | manifest_sha256: {reproVerifyResult.manifest_sha256_valid ? 'OK' : 'FALHA'} | dossier_sha256: {reproVerifyResult.dossier_sha256_valid ? 'OK' : 'FALHA'} | domínios: {reproVerifyResult.all_domain_hashes_valid ? 'OK' : 'FALHA'} | cruzada: {reproVerifyResult.cross_check_valid ? 'OK' : 'FALHA'} | zero PII: {reproVerifyResult.privacy_guards_intact ? 'OK' : 'FALHA'}
                    </p>
                    <p className="muted small" data-testid="repro-webcrypto-attestation">
                      {reproVerifyResult.compliance_attestation.compliance_attestation_present
                        ? `Atestado HIAT embutido: ${reproVerifyResult.compliance_attestation.compliance_attestation_valid ? 'OK' : 'FALHA'} | attestation_sha256: ${reproVerifyResult.compliance_attestation.attestation_sha256_valid ? 'OK' : 'FALHA'} | digests de origem cruzados: ${reproVerifyResult.compliance_attestation.source_digests_cross_match ? 'OK' : 'FALHA'} | invariantes: ${reproVerifyResult.compliance_attestation.total_invariants ?? '—'}`
                        : 'Atestado HIAT embutido: ausente (pacote legado — compatível)'}
                    </p>
                    {reproVerifyResult.reasons.length > 0 && (
                      <ul>
                        {reproVerifyResult.reasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Exportação do pacote de reprodutibilidade">
                <button type="button" className="button secondary" onClick={exportReproducibilityBundleJson}>
                  Baixar pacote de reprodutibilidade (JSON)
                </button>
                <button type="button" className="button secondary" onClick={exportReproducibilityBundleHtml}>
                  Exportar relatório do pacote (HTML)
                </button>
              </div>
              {reproStatus && <p className="muted small" role="status">{reproStatus}</p>}

              <div className="card snapshot-comparator-cli">
                <div className="muted small">Verificação e empacotamento ZIP determinístico offline via CLI Python (zero dependências externas):</div>
                <div className="archival-manifest-code-wrap">
                  <pre><code>{HIAB_CLI_COMMAND}</code></pre>
                </div>
                <button type="button" className="button secondary" onClick={() => void copyReproducibilityCliCommand()}>
                  Copiar comandos CLI do pacote offline
                </button>
              </div>
            </section>
            )}

            {(reproBundle || archivalManifest || consolidatedDossier) && (
            <section id="cadeia-custodia" className="section-card" tabIndex={-1} aria-labelledby="custody-ledger-title">
              <div className="section-heading-row">
                <h2 id="custody-ledger-title">Cadeia de custódia criptográfica &amp; auditoria em lote (HIAG)</h2>
                <button
                  type="button"
                  className="button secondary"
                  data-testid="custody-back-to-top"
                  onClick={() => jumpToAnalysisSection('')}
                >
                  Voltar ao topo
                </button>
              </div>
              <p className="muted">
                Encadeamento local SHA-256 (<code>prev_entry_sha256</code> → <code>entry_sha256</code> → <code>ledger_sha256</code>) de artefatos HICP, HIAE, HIAB e das matrizes de catálogo (resumo unificado <code>unified-matrix-summary/v1</code> ou <code>v2</code> e matriz de currículo <code>curriculum-matrix/v1</code>) diretamente no navegador via WebCrypto, sem envio de arquivos ao servidor e com zero exposição de campos privados (PII).
              </p>
              <p className="muted small" data-testid="custody-ledger-abstention">
                <strong>Abstenção científica explícita:</strong> {CUSTODY_ABSTENTION_TEXT}
              </p>

              {liveCustodyLedger && (
                <div className="card custody-ledger-live" data-testid="live-custody-ledger-card">
                  <h3>Livro-razão vivo do snapshot atual (HIAL)</h3>
                  <p className="muted small">
                    Cadeia gênesis de 4 artefatos canônicos gerada atomicamente a partir do estado SQLCipher atual (HICP → HIAE → HIAB → HIAT), com paridade criptográfica com <code>--verify-ledger</code> e <code>--append-ledger</code>.
                  </p>
                  <div className="custody-ledger-kpis" role="region" aria-label="Indicadores do livro-razão vivo">
                    <div className="card">
                      <div className="muted small">Artefatos no snapshot vivo</div>
                      <strong data-testid="live-custody-total">
                        {liveCustodyLedger.summary.valid_artifacts} / {liveCustodyLedger.summary.total_artifacts} válidos
                      </strong>
                    </div>
                    <div className="card">
                      <div className="muted small">ledger_sha256 (vivo)</div>
                      <code data-testid="live-custody-sha256">{liveCustodyLedger.ledger_sha256}</code>
                      <div>
                        <button
                          type="button"
                          className="button secondary digest-copy-btn"
                          data-testid="copy-live-custody-sha256"
                          aria-label="Copiar digest ledger_sha256 do livro-razão vivo"
                          onClick={() => void copyCanonicalDigest('ledger_sha256 (vivo)', liveCustodyLedger.ledger_sha256, setCustodyStatus)}
                        >
                          Copiar digest SHA-256
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="table-scroll">
                    <table className="data-table" data-testid="live-custody-table" aria-label="Livro-razão vivo do snapshot atual (HIAL)">
                      <thead>
                        <tr>
                          <th scope="col">#</th>
                          <th scope="col">Artefato canônico</th>
                          <th scope="col">Esquema</th>
                          <th scope="col">canonical_sha256</th>
                          <th scope="col">entry_sha256</th>
                        </tr>
                      </thead>
                      <tbody>
                        {liveCustodyLedger.entries.map((entry) => (
                          <tr key={entry.sequence_index}>
                            <td>{entry.sequence_index}</td>
                            <td><code>{entry.artifact_label}</code></td>
                            <td><code>{entry.detected_schema}</code></td>
                            <td><code>{entry.canonical_sha256.slice(0, 16)}…</code></td>
                            <td><code>{entry.entry_sha256.slice(0, 16)}…</code></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Ações do livro-razão vivo">
                    <button
                      type="button"
                      className="button secondary"
                      disabled={liveCustodyVerifyBusy}
                      onClick={() => void handleVerifyLiveCustodyLedger()}
                    >
                      Verificar livro-razão vivo (WebCrypto)
                    </button>
                    <button type="button" className="button secondary" onClick={exportLiveCustodyLedgerJson}>
                      Exportar livro-razão vivo (JSON)
                    </button>
                    <button type="button" className="button secondary" onClick={exportLiveCustodyLedgerHtml}>
                      Exportar relatório vivo (HTML)
                    </button>
                  </div>
                  {liveCustodyVerifyResult && (
                    <div className="card" data-testid="live-custody-verify-result" role="status">
                      <strong>
                        {liveCustodyVerifyResult.ledger_valid
                          ? 'Livro-razão vivo íntegro (WebCrypto OK)'
                          : 'Livro-razão vivo inválido (WebCrypto FALHA)'}
                      </strong>{' '}
                      — {liveCustodyVerifyResult.valid_artifacts}/{liveCustodyVerifyResult.total_artifacts} artefatos válidos, cadeia {liveCustodyVerifyResult.chain_intact ? 'íntegra' : 'quebrada'}.
                    </div>
                  )}
                </div>
              )}

              <div className="card custody-ledger-controls">
                <div className="custody-ledger-control-row">
                  <label>
                    Adicionar snapshots JSON locais (HICP / HIAE / HIAB / matrizes de catálogo){' '}
                    <input
                      ref={custodyFilesInputRef}
                      type="file"
                      multiple
                      accept=".json,application/json"
                      aria-label="Adicionar snapshots JSON à cadeia de custódia local"
                      onChange={(e) => void handleCustodyFilesChange(e)}
                    />
                  </label>
                </div>
                <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Ações da cadeia de custódia">
                  <button
                    type="button"
                    className="button secondary"
                    disabled={custodyBusy}
                    onClick={() => void handleAddLiveBundleToCustody()}
                  >
                    Adicionar pacote atual à cadeia
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="custody-add-live-attestation-btn"
                    disabled={custodyBusy}
                    onClick={() => void handleAddLiveAttestationToCustody(false)}
                  >
                    Adicionar atestado HIAT atual à cadeia
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="custody-add-live-hiac-btn"
                    disabled={custodyBusy}
                    onClick={() => void handleAddLiveAtlasCoverageToCustody(false)}
                  >
                    Adicionar mapa HIAC atual à cadeia
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="custody-add-live-hicg-btn"
                    disabled={custodyBusy}
                    onClick={() => void handleAddLiveConsentGovernanceToCustody()}
                  >
                    Adicionar governança HICG atual à cadeia
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="custody-add-live-hisi-btn"
                    disabled={custodyBusy}
                    onClick={() => void handleAddLiveStructuralIntegrityToCustody()}
                  >
                    Adicionar integridade HISI atual à cadeia
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => clearCustodyChain()}
                  >
                    Limpar cadeia de custódia
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="custody-start-new-chain-btn"
                    disabled={custodyBusy || !custodyLedger}
                    onClick={() => clearCustodyChain(true)}
                  >
                    Iniciar nova cadeia
                  </button>
                </div>
                <p className="muted small" data-testid="custody-unified-append-note">
                  Anexação unificada (HIUA): quando há uma cadeia em tela — inclusive uma cadeia estendida incrementalmente (HIAL) — os controles acima anexam os novos artefatos à cauda dessa cadeia, verificando antes a cadeia atual via WebCrypto e preservando as entradas e os elos <code>prev_entry_sha256</code> anteriores. Se a cadeia em tela falhar na verificação, a anexação é bloqueada e a cadeia exibida permanece inalterada. Use <strong>Iniciar nova cadeia</strong> para descartar a cadeia em tela e começar uma nova gênesis.
                </p>
                {custodyBusy && <p className="muted small" role="status">Calculando cadeia de custódia via WebCrypto…</p>}
                {custodyError && <p className="error-text small" role="alert">{custodyError}</p>}
              </div>

              {custodyLedger && (
                <>
                  <div className="custody-ledger-kpis" role="region" aria-label="Indicadores da cadeia de custódia">
                    <div className="card">
                      <div className="muted small">Total de artefatos</div>
                      <strong data-testid="custody-ledger-total">{custodyLedger.summary.total_artifacts}</strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Válidos / Inválidos</div>
                      <strong>
                        {custodyLedger.summary.valid_artifacts} / {custodyLedger.summary.invalid_artifacts}
                      </strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Integridade do encadeamento</div>
                      <strong>
                        {custodyLedger.summary.all_artifacts_valid ? 'Íntegra (100% válidos)' : 'Atenção: há artefato inválido'}
                      </strong>
                    </div>
                    <div className="card">
                      <div className="muted small">ledger_sha256</div>
                      <code data-testid="custody-ledger-sha256">{custodyLedger.ledger_sha256}</code>
                      <div>
                        <button
                          type="button"
                          className="button secondary digest-copy-btn"
                          data-testid="copy-custody-sha256"
                          aria-label="Copiar digest ledger_sha256 da cadeia em tela"
                          onClick={() => void copyCanonicalDigest('ledger_sha256 (em tela)', custodyLedger.ledger_sha256, setCustodyStatus)}
                        >
                          Copiar digest SHA-256
                        </button>
                      </div>
                    </div>
                  </div>

                  <div
                    className="card custody-ledger-svg-wrap"
                    data-testid="custody-ledger-svg"
                    dangerouslySetInnerHTML={{ __html: buildCustodyLedgerSvg(custodyLedger.entries) }}
                  />

                  <div className="custody-table-filters" role="group" aria-label="Filtros descritivos da cadeia de custódia em tela">
                    <label>
                      Tipo de artefato
                      <select
                        data-testid="custody-filter-kind"
                        value={custodyKindFilter}
                        onChange={(e) => setCustodyKindFilter(e.target.value as typeof custodyKindFilter)}
                      >
                        <option value="todos">Todos os tipos</option>
                        <option value="consolidated_dossier">Dossiê consolidado (HICP)</option>
                        <option value="archival_manifest">Manifesto arquivável (HIAE)</option>
                        <option value="reproducibility_bundle">Pacote de reprodutibilidade (HIAB)</option>
                        <option value="compliance_attestation">Atestado de conformidade (HIAT)</option>
                        <option value="atlas_domain_coverage">Mapa de cobertura Atlas (HIAC)</option>
                        <option value="consent_governance_audit">Governança de consentimento (HICG)</option>
                        <option value="structural_integrity_audit">Integridade estrutural (HISI)</option>
                        <option value="ontology_integrity_audit">Auditoria da ontologia</option>
                        <option value="scientific_reference_audit">Auditoria de referências científicas</option>
                        <option value="protocol_indicator_audit">Auditoria de protocolos e indicadores</option>
                        <option value="unified_matrix_summary">Resumo unificado de matrizes de catálogos</option>
                        <option value="curriculum_matrix">Matriz de currículo, questionário e curadoria</option>
                      </select>
                    </label>
                    <label>
                      Estado de verificação
                      <select
                        data-testid="custody-filter-validity"
                        value={custodyValidityFilter}
                        onChange={(e) => setCustodyValidityFilter(e.target.value as typeof custodyValidityFilter)}
                      >
                        <option value="todos">Todos os estados</option>
                        <option value="validos">Somente válidos (OK)</option>
                        <option value="invalidos">Somente inválidos (FALHA)</option>
                      </select>
                    </label>
                    <label>
                      Buscar artefato ou hash
                      <input
                        type="search"
                        data-testid="custody-filter-search"
                        placeholder="Arquivo, esquema ou SHA-256…"
                        value={custodySearch}
                        onChange={(e) => setCustodySearch(e.target.value)}
                      />
                    </label>
                    {(custodyKindFilter !== 'todos' || custodyValidityFilter !== 'todos' || custodySearch.trim() !== '') && (
                      <button
                        type="button"
                        className="button secondary"
                        data-testid="custody-filter-clear"
                        onClick={() => {
                          setCustodyKindFilter('todos')
                          setCustodyValidityFilter('todos')
                          setCustodySearch('')
                        }}
                      >
                        Limpar filtro da cadeia
                      </button>
                    )}
                  </div>
                  <p className="muted small" data-testid="custody-filter-count" role="status">
                    Exibindo {filteredCustodyEntries.length} de {custodyLedger.entries.length} entrada(s) da cadeia em tela (as exportações JSON e HTML preservam a cadeia completa).
                  </p>

                  <div className="table-scroll">
                    <table className="data-table" data-testid="custody-ledger-table" aria-label="Cadeia em tela carregada do livro-razão exportado (HILC)">
                      <thead>
                        <tr>
                          <th scope="col">#</th>
                          <th scope="col">Artefato</th>
                          <th scope="col">Esquema</th>
                          <th scope="col">generated_at</th>
                          <th scope="col">Hash canônico</th>
                          <th scope="col">prev_entry_sha256</th>
                          <th scope="col">entry_sha256</th>
                          <th scope="col">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCustodyEntries.map((entry) => (
                          <tr key={`${entry.sequence_index}-${entry.entry_sha256}`}>
                            <td>#{entry.sequence_index}</td>
                            <td>{entry.artifact_label}</td>
                            <td><code>{entry.detected_schema}</code></td>
                            <td>{entry.generated_at ?? '—'}</td>
                            <td><code>{entry.canonical_sha256}</code></td>
                            <td><code>{entry.prev_entry_sha256}</code></td>
                            <td><code>{entry.entry_sha256}</code></td>
                            <td>
                              <strong>{entry.valid ? 'OK' : 'FALHA'}</strong>
                              {entry.errors.length > 0 && (
                                <div className="muted small">{entry.errors.join('; ')}</div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Exportação da cadeia de custódia">
                    <button type="button" className="button secondary" onClick={exportCustodyLedgerJson}>
                      Exportar cadeia de custódia (JSON)
                    </button>
                    <button type="button" className="button secondary" onClick={exportCustodyLedgerHtml}>
                      Exportar relatório da cadeia (HTML)
                    </button>
                  </div>
                </>
              )}
              {custodyStatus && <p className="muted small" role="status">{custodyStatus}</p>}

              <div className="card custody-ledger-load" data-testid="custody-load-card">
                <h3>Carregar Livro-Razão Exportado como Cadeia em Tela (HILC)</h3>
                <p className="muted small" data-testid="custody-load-note">
                  Carregue um livro-razão de custódia previamente exportado (pela interface, pelo livro-razão vivo HIAL ou pela CLI) para retomá-lo como a cadeia atualmente exibida, sem precisar anexar um novo artefato. O arquivo é verificado antes via WebCrypto; se a verificação falhar, o carregamento é bloqueado e a cadeia em tela permanece inalterada. As entradas, os <code>entry_sha256</code> e os elos <code>prev_entry_sha256</code> são preservados exatamente como exportados. Se já houver uma cadeia em tela, ela é substituída pela cadeia carregada somente após a verificação ser aprovada.
                </p>
                <div className="custody-ledger-control-row">
                  <label>
                    Livro-razão exportado (JSON){' '}
                    <input
                      ref={custodyLoadInputRef}
                      type="file"
                      accept=".json,application/json"
                      data-testid="custody-load-input"
                      aria-label="Selecionar livro-razão de custódia exportado para carregar como cadeia em tela"
                      onChange={(e) => void handleCustodyLoadFileChange(e)}
                    />
                  </label>
                </div>
                {custodyLoadName && (
                  <p className="muted small" data-testid="custody-load-selected">
                    Arquivo selecionado: <code>{custodyLoadName}</code>
                  </p>
                )}
                <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Ações de carregamento do livro-razão exportado">
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="custody-load-btn"
                    disabled={custodyLoadBusy || custodyBusy || custodyLoadRaw === null}
                    onClick={() => void handleLoadCustodyLedgerAsChain()}
                  >
                    Carregar como cadeia em tela
                  </button>
                  <button type="button" className="button secondary" onClick={clearCustodyLoad}>
                    Limpar seleção de livro-razão
                  </button>
                </div>
                {custodyLoadBusy && <p className="muted small" role="status">Verificando livro-razão via WebCrypto antes de carregar…</p>}
                {custodyLoadError && <p className="error-text small" role="alert" data-testid="custody-load-error">{custodyLoadError}</p>}
                {custodyLedger && custodyLoadedSource && (
                  <p className="muted small" role="status" data-testid="custody-loaded-source">
                    Cadeia em tela carregada de <code>{custodyLoadedSource}</code> (HILC), verificada via WebCrypto.
                  </p>
                )}
              </div>

              <div className="card custody-ledger-compare" data-testid="custody-compare-card">
                <h3>Comparação Offline de Livros-Razão de Custódia (HICL)</h3>
                <p className="muted small" data-testid="custody-compare-note">
                  Compare dois livros-razão de custódia (<code>hirs-ultra.analysis.custody-ledger/v1</code>) diretamente no navegador. Ambos os lados são verificados antes via WebCrypto; se qualquer lado for reprovado, a comparação é bloqueada e apenas a validade de cada lado é relatada. O resultado registra somente fatos descritivos: prefixo compartilhado de <code>entry_sha256</code>, primeira divergência posicional (rótulo, tipo e hash de cada lado), contagens de entradas e se um lado é prefixo ou extensão estrita do outro. Nenhum arquivo é enviado ao servidor.
                </p>
                <div className="custody-ledger-control-row">
                  <label className="custody-compare-checkbox">
                    <input
                      type="checkbox"
                      data-testid="custody-compare-use-screen-a"
                      checked={custodyCompareUseScreenA}
                      disabled={!custodyLedger}
                      onChange={(e) => {
                        setCustodyCompareUseScreenA(e.target.checked)
                        setCustodyCompareResult(null)
                        setCustodyCompareError(null)
                      }}
                    />{' '}
                    Usar a cadeia em tela como lado A{custodyLedger ? ` (${custodyLedger.summary.total_artifacts} artefato(s))` : ' (nenhuma cadeia em tela)'}
                  </label>
                </div>
                <div className="custody-ledger-control-row">
                  <label>
                    Livro-razão do lado A (JSON){' '}
                    <input
                      ref={custodyCompareAInputRef}
                      type="file"
                      accept=".json,application/json"
                      data-testid="custody-compare-a-input"
                      disabled={custodyCompareUseScreenA}
                      aria-label="Selecionar livro-razão de custódia do lado A para comparação"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) void readCustodyCompareFile(file, 'a')
                      }}
                    />
                  </label>
                  <label>
                    Livro-razão do lado B (JSON){' '}
                    <input
                      ref={custodyCompareBInputRef}
                      type="file"
                      accept=".json,application/json"
                      data-testid="custody-compare-b-input"
                      aria-label="Selecionar livro-razão de custódia do lado B para comparação"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) void readCustodyCompareFile(file, 'b')
                      }}
                    />
                  </label>
                </div>
                <p className="muted small" data-testid="custody-compare-selected">
                  Lado A: <code>{custodyCompareUseScreenA ? 'cadeia em tela' : custodyCompareAName || 'nenhum arquivo'}</code> · Lado B: <code>{custodyCompareBName || 'nenhum arquivo'}</code>
                </p>
                <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Ações de comparação de livros-razão de custódia">
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="custody-compare-btn"
                    disabled={custodyCompareBusy}
                    onClick={() => void handleCompareCustodyLedgers()}
                  >
                    Comparar livros-razão (WebCrypto)
                  </button>
                  <button type="button" className="button secondary" onClick={clearCustodyComparison}>
                    Limpar comparação
                  </button>
                  {custodyCompareResult && (
                    <>
                      <button type="button" className="button secondary" data-testid="custody-compare-export-json" onClick={exportCustodyComparisonJson}>
                        Exportar comparação (JSON)
                      </button>
                      <button type="button" className="button secondary" data-testid="custody-compare-export-html" onClick={exportCustodyComparisonHtml}>
                        Exportar comparação (HTML offline)
                      </button>
                    </>
                  )}
                </div>
                {custodyCompareBusy && <p className="muted small" role="status">Verificando ambos os livros-razão via WebCrypto e comparando…</p>}
                {custodyCompareError && <p className="error-text small" role="alert" data-testid="custody-compare-error">{custodyCompareError}</p>}
                {custodyCompareResult && (
                  <div className="card" data-testid="custody-compare-result" role="status">
                    <div className="table-scroll">
                      <table className="data-table" data-testid="custody-compare-sides" aria-label="Comparação Offline de Livros-Razão de Custódia (HICL)">
                        <thead>
                          <tr>
                            <th scope="col">Lado</th>
                            <th scope="col">Origem</th>
                            <th scope="col">Validade (WebCrypto)</th>
                            <th scope="col">Entradas</th>
                            <th scope="col">ledger_sha256</th>
                            <th scope="col">Motivos</th>
                          </tr>
                        </thead>
                        <tbody>
                          {([['A', custodyCompareResult.side_a], ['B', custodyCompareResult.side_b]] as Array<[string, CustodyLedgerComparison['side_a']]>).map(([name, side]) => (
                            <tr key={name}>
                              <td>{name}</td>
                              <td><code>{side.source_label}</code></td>
                              <td data-testid={`custody-compare-valid-${name.toLowerCase()}`}><strong>{side.ledger_valid ? 'VÁLIDO' : 'REPROVADO'}</strong></td>
                              <td>{side.entry_count ?? '—'}</td>
                              <td><code>{side.ledger_sha256 ?? '—'}</code></td>
                              <td>{side.reasons.length > 0 ? side.reasons.join('; ') : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="muted small" data-testid="custody-compare-relationship" data-relationship={custodyCompareResult.relationship}>
                      <strong>Relação descritiva:</strong> {custodyLedgerComparisonRelationshipLabel(custodyCompareResult.relationship)}
                    </p>
                    {custodyCompareResult.comparison_performed && (
                      <>
                        <div className="custody-ledger-kpis" role="region" aria-label="Fatos descritivos da comparação de livros-razão">
                          <div className="card">
                            <div className="muted small">Prefixo compartilhado (entradas)</div>
                            <strong data-testid="custody-compare-prefix">{custodyCompareResult.shared_prefix_length}</strong>
                          </div>
                          <div className="card">
                            <div className="muted small">Primeira divergência (índice)</div>
                            <strong data-testid="custody-compare-divergence-index">{custodyCompareResult.first_divergence_index ?? 'Nenhuma'}</strong>
                          </div>
                          <div className="card">
                            <div className="muted small">Entradas no lado A</div>
                            <strong data-testid="custody-compare-count-a">{custodyCompareResult.side_a.entry_count}</strong>
                          </div>
                          <div className="card">
                            <div className="muted small">Entradas no lado B</div>
                            <strong data-testid="custody-compare-count-b">{custodyCompareResult.side_b.entry_count}</strong>
                          </div>
                          <div className="card">
                            <div className="muted small">Entradas apenas no lado A</div>
                            <strong data-testid="custody-compare-only-a">{custodyCompareResult.entries_only_in_a}</strong>
                          </div>
                          <div className="card">
                            <div className="muted small">Entradas apenas no lado B</div>
                            <strong data-testid="custody-compare-only-b">{custodyCompareResult.entries_only_in_b}</strong>
                          </div>
                        </div>
                        {custodyCompareResult.first_divergence && (
                          <div className="table-scroll">
                            <table className="data-table" data-testid="custody-compare-divergence" aria-label="Primeira divergência posicional entre livros-razão">
                              <thead>
                                <tr>
                                  <th scope="col">Índice</th>
                                  <th scope="col">Lado A: rótulo · tipo · entry_sha256</th>
                                  <th scope="col">Lado B: rótulo · tipo · entry_sha256</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td>#{custodyCompareResult.first_divergence.index}</td>
                                  {([custodyCompareResult.first_divergence.side_a, custodyCompareResult.first_divergence.side_b] as CustodyLedgerComparisonEntryRef[]).map((ref, i) => (
                                    <td key={i} data-testid={i === 0 ? 'custody-compare-divergence-a' : 'custody-compare-divergence-b'}>
                                      {ref.present ? (
                                        <>
                                          <div>{ref.artifact_label}</div>
                                          <div><code>{ref.artifact_kind}</code></div>
                                          <code>{ref.entry_sha256}</code>
                                        </>
                                      ) : (
                                        'Sem entrada neste índice (fim da cadeia)'
                                      )}
                                    </td>
                                  ))}
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    )}
                    <p className="muted small" data-testid="custody-compare-abstention">
                      <strong>Abstenção científica explícita:</strong> {custodyCompareResult.abstention_statement}
                    </p>
                  </div>
                )}
              </div>

              <div className="card custody-ledger-append" data-testid="custody-append-card">
                <h3>Extensão Incremental da Cadeia de Custódia (HIAL)</h3>
                <p className="muted small">
                  Carregue um livro-razão verificado (por exemplo, o livro-razão vivo exportado acima) e anexe 1 ou mais novos artefatos JSON (HICP, HIAE, HIAB ou HIAT). Todas as entradas e hashes anteriores são verificados via WebCrypto e preservados intactos a partir da gênesis.
                </p>
                <div className="custody-ledger-control-row">
                  <label>
                    Livro-razão base (JSON){' '}
                    <input
                      ref={custodyAppendBaseInputRef}
                      type="file"
                      accept=".json,application/json"
                      data-testid="custody-append-base-input"
                      aria-label="Selecionar livro-razão base JSON para extensão incremental"
                      onChange={(e) => void handleCustodyAppendBaseChange(e)}
                    />
                  </label>
                </div>
                <div className="custody-ledger-control-row">
                  <label>
                    Novos artefatos a anexar (JSON){' '}
                    <input
                      ref={custodyAppendArtifactsInputRef}
                      type="file"
                      multiple
                      accept=".json,application/json"
                      data-testid="custody-append-artifacts-input"
                      aria-label="Selecionar novos artefatos JSON para anexar à cadeia de custódia"
                      onChange={(e) => void handleCustodyAppendArtifactsChange(e)}
                    />
                  </label>
                </div>
                <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Ações da extensão incremental da cadeia">
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="custody-append-btn"
                    disabled={custodyAppendBusy || !custodyAppendBaseRaw || custodyAppendArtifacts.length === 0}
                    onClick={() => void handleRunIncrementalAppend()}
                  >
                    Anexar à cadeia de custódia (offline)
                  </button>
                  <button type="button" className="button secondary" onClick={clearCustodyAppend}>
                    Limpar extensão incremental
                  </button>
                </div>
                {custodyAppendBusy && <p className="muted small" role="status">Verificando base e anexando artefatos via WebCrypto…</p>}
                {custodyAppendError && <p className="error-text small" role="alert" data-testid="custody-append-error">{custodyAppendError}</p>}
              </div>

              <div className="card custody-ledger-verifier">
                <h3>Verificador Local de Livro-Razão (<code>custody-ledger.json</code>)</h3>
                <p className="muted small">
                  Recalcula cada <code>entry_sha256</code>, valida o encadeamento <code>prev_entry_sha256</code> a partir do gênesis (64 zeros) e verifica <code>ledger_sha256</code> localmente via WebCrypto.
                </p>
                <div className="repro-bundle-filter-row">
                  <label>
                    Selecionar livro-razão HIAG (JSON){' '}
                    <input
                      ref={custodyVerifyInputRef}
                      type="file"
                      accept=".json,application/json"
                      aria-label="Selecionar arquivo JSON de livro-razão de custódia para verificação local"
                      onChange={(e) => void handleCustodyLedgerVerifyFileChange(e)}
                    />
                  </label>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={clearCustodyLedgerVerification}
                  >
                    Limpar verificação de livro-razão
                  </button>
                </div>
                {custodyVerifyBusy && <p className="muted small" role="status">Verificando livro-razão via WebCrypto…</p>}
                {custodyVerifyError && <p className="error-text small" role="alert">{custodyVerifyError}</p>}
                {custodyVerifyResult && (
                  <div className="card" data-testid="custody-ledger-verify-result" role="status">
                    <p>
                      <strong>
                        {custodyVerifyResult.ledger_valid
                          ? 'Livro-razão íntegro (WebCrypto OK)'
                          : 'Livro-razão adulterado ou inválido (WebCrypto FALHA)'}
                      </strong>{' '}
                      — arquivo: <code>{custodyVerifyResult.file_name}</code>
                    </p>
                    <p className="muted small">
                      Encadeamento: {custodyVerifyResult.chain_intact ? 'OK' : 'QUEBRADO'} | ledger_sha256: {custodyVerifyResult.ledger_sha256_valid ? 'OK' : 'DIVERGENTE'} | Artefatos válidos: {custodyVerifyResult.valid_artifacts}/{custodyVerifyResult.total_artifacts}
                    </p>
                    {custodyVerifyResult.reasons.length > 0 && (
                      <ul>
                        {custodyVerifyResult.reasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="card snapshot-comparator-cli">
                <div className="muted small">Auditoria em lote (incluindo arquivos ZIP HIAB) e verificação offline de livro-razão via CLI Python (zero dependências externas):</div>
                <div className="archival-manifest-code-wrap">
                  <pre><code>{HIAG_CLI_COMMAND}</code></pre>
                </div>
                <button type="button" className="button secondary" onClick={() => void copyCustodyCliCommand()}>
                  Copiar comandos CLI da cadeia de custódia
                </button>
              </div>
            </section>
            )}

            {complianceAttestation && (
            <section id="conformidade-cientifica" className="section-card" tabIndex={-1} aria-labelledby="compliance-attestation-title">
              <div className="section-heading-row">
                <h2 id="compliance-attestation-title">Atestado descritivo de conformidade científica (HIAT)</h2>
                <button
                  type="button"
                  className="button secondary"
                  data-testid="compliance-back-to-top"
                  onClick={() => jumpToAnalysisSection('')}
                >
                  Voltar ao topo
                </button>
              </div>
              <p className="muted" data-testid="compliance-attestation-abstention">
                <strong>Abstenção científica explícita:</strong> {complianceAttestation.abstention_statement}
              </p>
              <p className="muted small">
                {complianceAttestation.scope_notice}
              </p>

              <div className="compliance-attestation-kpis">
                <div className="card">
                  <div className="muted small">attestation_sha256 (canônico)</div>
                  <code data-testid="compliance-attestation-sha256">{complianceAttestation.integrity.attestation_sha256}</code>
                  <div>
                    <button
                      type="button"
                      className="button secondary digest-copy-btn"
                      data-testid="copy-attestation-sha256"
                      aria-label="Copiar digest attestation_sha256 do atestado HIAT"
                      onClick={() => void copyCanonicalDigest('attestation_sha256', complianceAttestation.integrity.attestation_sha256, setAttestationStatus)}
                    >
                      Copiar digest SHA-256
                    </button>
                  </div>
                </div>
                <div className="card">
                  <div className="muted small">manifest_sha256 (HIAE)</div>
                  <code>{complianceAttestation.source_digests.manifest_sha256}</code>
                </div>
                <div className="card">
                  <div className="muted small">master_sha256 (HICP)</div>
                  <code>{complianceAttestation.source_digests.master_sha256}</code>
                </div>
                <div className="card">
                  <div className="muted small">Invariantes (atendidos / pendentes / obs.)</div>
                  <strong data-testid="compliance-attestation-summary">
                    {complianceAttestation.summary.met_count} / {complianceAttestation.summary.pending_count} / {complianceAttestation.summary.descriptive_observation_count}
                  </strong>
                  <div className="muted small">
                    Obrigatórios atendidos: {complianceAttestation.summary.all_required_invariants_met ? 'Sim' : 'Não'} (total: {complianceAttestation.summary.total_invariants})
                  </div>
                </div>
              </div>

              <div
                className="compliance-attestation-svg-wrap"
                data-testid="compliance-attestation-svg"
                dangerouslySetInnerHTML={{ __html: buildComplianceAttestationSvg(complianceAttestation.invariants) }}
              />

              <div className="compliance-table-filters" role="group" aria-label="Filtros descritivos dos invariantes de conformidade">
                <label>
                  Estado do invariante
                  <select
                    data-testid="compliance-filter-status"
                    value={attestationStatusFilter}
                    onChange={(e) => setAttestationStatusFilter(e.target.value as typeof attestationStatusFilter)}
                  >
                    <option value="todos">Todos os estados</option>
                    <option value="atendido">Atendido</option>
                    <option value="pendente">Pendente</option>
                    <option value="observacao_descritiva">Observação descritiva</option>
                  </select>
                </label>
                <label className="compliance-required-toggle">
                  <input
                    type="checkbox"
                    data-testid="compliance-filter-required"
                    checked={attestationRequiredOnly}
                    onChange={(e) => setAttestationRequiredOnly(e.target.checked)}
                  />
                  <span>Somente invariantes obrigatórios</span>
                </label>
                {(attestationStatusFilter !== 'todos' || attestationRequiredOnly) && (
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="compliance-filter-clear"
                    onClick={() => {
                      setAttestationStatusFilter('todos')
                      setAttestationRequiredOnly(false)
                    }}
                  >
                    Limpar filtro de invariantes
                  </button>
                )}
              </div>
              <p className="muted small" data-testid="compliance-filter-count" role="status">
                Exibindo {filteredComplianceInvariants.length} de {complianceAttestation.invariants.length} invariantes observados.
              </p>

              <div className="table-wrap">
                <table className="data-table" data-testid="compliance-attestation-table" aria-label="Atestado descritivo de conformidade científica (HIAT)">
                  <thead>
                    <tr>
                      <th scope="col">Invariante</th>
                      <th scope="col">Tipo</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Evidência factual observada</th>
                      <th scope="col">Contagens</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredComplianceInvariants.map((inv) => {
                      const countsSummary = Object.entries(inv.observed_counts)
                        .sort(([a], [b]) => a.localeCompare(b))
                        .map(([k, v]) => `${k}=${v}`)
                        .join(', ')
                      return (
                        <tr key={inv.invariant_id}>
                          <td>
                            <strong>{inv.title_pt}</strong>
                            <div><code>{inv.invariant_id}</code></div>
                          </td>
                          <td>{inv.required ? 'Obrigatório' : 'Observação empírica'}</td>
                          <td><code>{inv.status}</code></td>
                          <td>{inv.evidence_summary_pt}</td>
                          <td><code>{countsSummary}</code></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="analysis-export-bar" role="group" aria-label="Exportação do atestado de conformidade científica">
                <button type="button" className="button primary" onClick={exportComplianceAttestationJson}>
                  Baixar atestado de conformidade (JSON)
                </button>
                <button type="button" className="button secondary" onClick={exportComplianceAttestationHtml}>
                  Exportar relatório de conformidade (HTML)
                </button>
                <button type="button" className="button secondary" data-testid="compliance-export-csv-btn" onClick={exportComplianceAttestationCsv}>
                  Exportar invariantes (CSV)
                </button>
                <button
                  type="button"
                  className="button secondary"
                  data-testid="compliance-append-to-custody-btn"
                  disabled={custodyBusy}
                  onClick={() => void handleAddLiveAttestationToCustody(true)}
                >
                  Anexar atestado à cadeia de custódia
                </button>
              </div>
              {attestationStatus && <p className="muted small" role="status">{attestationStatus}</p>}

              <div className="card compliance-attestation-verifier">
                <h3>Verificador local de atestado JSON (WebCrypto — sem envio ao servidor)</h3>
                <p className="muted small">
                  Recalcula o <code>attestation_sha256</code> canônico (RFC 8785 sorted keys UTF-8) e confere as contagens dos 7 invariantes localmente no navegador.
                </p>
                <label>
                  Selecionar arquivo JSON de atestado de conformidade para verificação local
                  <input
                    ref={attestationInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void handleComplianceAttestationVerifyFileChange(e)}
                  />
                </label>
                <div className="analysis-export-bar">
                  <button
                    type="button"
                    className="button secondary"
                    onClick={clearComplianceAttestationVerification}
                  >
                    Limpar verificação de atestado
                  </button>
                </div>
                {attestationVerifyBusy && <p className="muted small" role="status">Verificando atestado via WebCrypto…</p>}
                {attestationVerifyError && <p className="error-text small" role="alert">{attestationVerifyError}</p>}
                {attestationVerifyResult && (
                  <div className="card" data-testid="compliance-attestation-verify-result" role="status">
                    <p>
                      <strong>
                        {attestationVerifyResult.valid
                          ? 'Atestado íntegro (WebCrypto OK)'
                          : 'Atestado adulterado ou inválido (WebCrypto FALHA)'}
                      </strong>{' '}
                      — arquivo: <code>{attestationVerifyResult.file_name}</code>
                    </p>
                    <p className="muted small">
                      attestation_sha256: {attestationVerifyResult.attestation_sha256_valid ? 'OK' : 'DIVERGENTE'} | Resumo consistente: {attestationVerifyResult.summary_consistent ? 'OK' : 'DIVERGENTE'} | Invariantes: {attestationVerifyResult.met_count}/{attestationVerifyResult.total_invariants} atendidos
                    </p>
                    {attestationVerifyResult.reasons.length > 0 && (
                      <ul>
                        {attestationVerifyResult.reasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="card snapshot-comparator-cli">
                <div className="muted small">Verificação offline do atestado e inclusão em cadeia de custódia via CLI Python (zero dependências externas):</div>
                <div className="archival-manifest-code-wrap">
                  <pre><code>{HIAT_CLI_COMMAND}</code></pre>
                </div>
                <button type="button" className="button secondary" onClick={() => void copyComplianceAttestationCliCommand()}>
                  Copiar comandos CLI de conformidade
                </button>
              </div>
            </section>
            )}

            {(reproBundle || archivalManifest || consolidatedDossier || complianceAttestation || atlasDomainCoverage) && (
            <section id="reconciliacao-proveniencia" className="section-card" tabIndex={-1} aria-labelledby="provenance-reconciliation-title">
              <div className="section-heading-row">
                <h2 id="provenance-reconciliation-title">Reconciliação determinística de proveniência e cobertura (HIRP)</h2>
                <button
                  type="button"
                  className="button secondary"
                  data-testid="reconciliation-back-to-top"
                  onClick={() => jumpToAnalysisSection('')}
                >
                  Voltar ao topo
                </button>
              </div>
              <p className="muted">
                Cruza offline via WebCrypto os digests SHA-256 canônicos, contagens de cobertura ontológica e inclusão em cadeia de custódia entre até 11 tipos de artefatos (HICP, HIAE, HIAB, HIAT, HIAC, HICG, HISI, HIAG e as 3 auditorias determinísticas de catálogos), com paridade byte a byte com a CLI Python e zero exposição de PII.
              </p>
              <p className="muted small" data-testid="reconciliation-abstention">
                <strong>Abstenção científica explícita:</strong> {PROVENANCE_RECONCILIATION_ABSTENTION_TEXT}
              </p>

              <div className="card">
                <div className="analysis-export-bar" role="group" aria-label="Ações de reconciliação determinística de proveniência">
                  <button
                    type="button"
                    className="button primary"
                    data-testid="reconciliation-run-live-btn"
                    disabled={reconciliationBusy}
                    onClick={() => void handleReconcileLiveKit()}
                  >
                    Reconciliar kit vivo atual (HICP + HIAE + HIAB + HIAT + HIAC + HIAG)
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    disabled={reconciliationBusy || !reconciliationReport}
                    onClick={clearReconciliation}
                  >
                    Limpar reconciliação
                  </button>
                </div>

                <label className="reconciliation-file-label">
                  Ou selecionar 2+ arquivos JSON locais para reconciliação offline (sem envio ao servidor)
                  <input
                    ref={reconciliationInputRef}
                    data-testid="reconciliation-files-input"
                    type="file"
                    accept=".json,application/json"
                    multiple
                    onChange={(e) => void handleReconcileLocalFiles(e)}
                  />
                </label>

                {reconciliationBusy && <p className="muted small" role="status">Executando reconciliação determinística via WebCrypto…</p>}
                {reconciliationError && <p className="error-text small" role="alert">{reconciliationError}</p>}
                {reconciliationStatus && <p className="muted small" role="status" data-testid="reconciliation-status">{reconciliationStatus}</p>}
              </div>

              {reconciliationReport && (
                <>
                  <div className="custody-ledger-kpis" role="region" aria-label="Indicadores factuais de reconciliação">
                    <div className="card">
                      <div className="muted small">Estado global</div>
                      <strong data-testid="reconciliation-valid-state">
                        {reconciliationReport.reconciliation_valid ? 'CONCILIADO (100% consistente)' : 'DIVERGENTE / INVÁLIDO'}
                      </strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Artefatos válidos</div>
                      <strong data-testid="reconciliation-artifact-count">
                        {reconciliationReport.summary.valid_artifacts} / {reconciliationReport.summary.total_artifacts}
                      </strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Âncoras SHA-256 conciliadas</div>
                      <strong data-testid="reconciliation-anchors-count">
                        {reconciliationReport.summary.reconciled_anchors} conciliadas / {reconciliationReport.summary.divergent_anchors} divergentes
                      </strong>
                    </div>
                    <div className="card">
                      <div className="muted small">reconciliation_sha256</div>
                      <code data-testid="reconciliation-sha256">{reconciliationReport.reconciliation_sha256}</code>
                      <div>
                        <button
                          type="button"
                          className="button secondary digest-copy-btn"
                          data-testid="copy-reconciliation-sha256"
                          aria-label="Copiar digest reconciliation_sha256"
                          onClick={() => void copyCanonicalDigest('reconciliation_sha256', reconciliationReport.reconciliation_sha256, setReconciliationStatus)}
                        >
                          Copiar digest SHA-256
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="table-wrap">
                    <table data-testid="reconciliation-anchors-table" aria-label="Âncoras SHA-256 conciliadas">
                      <thead>
                        <tr>
                          <th scope="col">Âncora SHA-256</th>
                          <th scope="col">Fontes</th>
                          <th scope="col">Estado</th>
                          <th scope="col">Digests distintos</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reconciliationReport.anchor_checks.map((check) => (
                          <tr key={check.anchor_key}>
                            <td><code>{check.anchor_key}</code></td>
                            <td>{check.sources_checked}</td>
                            <td>{check.status}</td>
                            <td>
                              {check.distinct_digests.length > 0
                                ? check.distinct_digests.map((d) => <div key={d}><code>{d}</code></div>)
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="table-wrap">
                    <table data-testid="reconciliation-coverage-table" aria-label="Checagens estruturais e de cobertura">
                      <thead>
                        <tr>
                          <th scope="col">Checagem estrutural / cobertura</th>
                          <th scope="col">Estado</th>
                          <th scope="col">Evidência factual</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reconciliationReport.coverage_checks.map((check) => (
                          <tr key={check.check_id}>
                            <td><code>{check.check_id}</code></td>
                            <td>{check.status}</td>
                            <td>{check.detail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="analysis-export-bar" role="group" aria-label="Exportação da reconciliação de proveniência">
                    <button
                      type="button"
                      className="button primary"
                      data-testid="reconciliation-export-json-btn"
                      onClick={exportReconciliationJson}
                    >
                      Baixar reconciliação (JSON)
                    </button>
                    <button
                      type="button"
                      className="button secondary"
                      data-testid="reconciliation-export-html-btn"
                      onClick={exportReconciliationHtml}
                    >
                      Exportar relatório de reconciliação (HTML)
                    </button>
                  </div>
                </>
              )}

              <div className="card snapshot-comparator-cli">
                <div className="muted small">Reconciliação cruzada e verificação HIAC offline via CLI Python (zero dependências externas):</div>
                <div className="archival-manifest-code-wrap">
                  <pre><code>{HIRP_CLI_COMMAND}</code></pre>
                </div>
                <button type="button" className="button secondary" onClick={() => void copyReconciliationCliCommand()}>
                  Copiar comandos CLI de reconciliação
                </button>
              </div>
            </section>
            )}

          <section id="auditoria-catalogos" className="section-card" tabIndex={-1} aria-labelledby="catalog-audit-verifier-title">
            <h2 id="catalog-audit-verifier-title">Verificação offline de auditorias de catálogos (WebCrypto)</h2>
            <p className="muted small">
              Verifica no navegador via WebCrypto SHA-256 (RFC 8785, zero envio ao servidor) os relatórios JSON das auditorias determinísticas de catálogos científicos (ontologia, referências científicas, protocolos/indicadores, catálogos auxiliares, resumo composto catalog-governance-summary/v1, resumo unificado unified-matrix-summary/v1 ou unified-matrix-summary/v2 (com a matriz de currículo como componente) e matriz de currículo, questionário e curadoria curriculum-matrix/v1). Estritamente descritivo; sem escores, rankings ou inferência clínica.
            </p>
            <div className="analysis-export-bar" role="group" aria-label="Carregar auditoria de catálogo JSON">
              <label className="button secondary">
                Selecionar auditoria de catálogo (JSON)
                <input
                  type="file"
                  accept="application/json,.json"
                  hidden
                  data-testid="catalog-audit-file-input"
                  onChange={(e) => void handleCatalogAuditFileChange(e)}
                  disabled={catalogAuditBusy}
                />
              </label>
              {catalogAuditVer && (
                <>
                  <button type="button" className="button secondary" data-testid="catalog-audit-export-json-btn" onClick={exportCatalogAuditVerificationJson}>
                    Exportar verificação (JSON)
                  </button>
                  <button type="button" className="button secondary" data-testid="catalog-audit-export-html-btn" onClick={exportCatalogAuditVerificationHtml}>
                    Exportar verificação (HTML)
                  </button>
                  <button type="button" className="button secondary" data-testid="catalog-audit-export-csv-btn" onClick={exportCatalogAuditVerificationCsv}>
                    Exportar verificação (CSV)
                  </button>
                  <button
                    type="button"
                    className="button primary"
                    data-testid="catalog-audit-append-custody-btn"
                    onClick={() => void handleAppendCatalogAuditToCustody()}
                    disabled={custodyBusy || catalogAuditRaw === null}
                  >
                    Anexar à cadeia de custódia (HIAG)
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => { setCatalogAuditVer(null); setCatalogAuditRaw(null); setCatalogAuditFileName(''); setCatalogAuditStatus(null); setCatalogAuditError(null) }}
                  >
                    Limpar verificação de catálogo
                  </button>
                </>
              )}
            </div>
            {catalogAuditStatus && <p className="muted small" role="status">{catalogAuditStatus}</p>}
            {catalogAuditError && <p className="error small" role="alert" data-testid="catalog-audit-error">{catalogAuditError}</p>}
            {catalogAuditVer && (
              <div className="card" data-testid="catalog-audit-result">
                <dl>
                  <dt>Estado criptográfico</dt>
                  <dd data-testid="catalog-audit-status">
                    {catalogAuditVer.catalog_audit_valid ? 'Auditoria íntegra (WebCrypto OK)' : 'Auditoria adulterada ou inválida (WebCrypto FALHA)'}
                  </dd>
                  <dt>Esquema auditado</dt>
                  <dd><code>{catalogAuditVer.detected_schema}</code></dd>
                  <dt>SHA-256 canônico recalculado</dt>
                  <dd><code data-testid="catalog-audit-sha256">{catalogAuditVer.recomputed_audit_sha256}</code></dd>
                  <dt>Integridade estrutural reportada</dt>
                  <dd>{catalogAuditVer.structural_integrity_valid ? 'Íntegro' : 'Com inconsistências'} ({catalogAuditVer.structural_errors_count} erros)</dd>
                  <dt>Higiene de privacidade (zero PII)</dt>
                  <dd>{catalogAuditVer.privacy_hygiene_ok ? 'Confirmada (narrative e alias excluídos)' : 'Incompleta'}</dd>
                </dl>
                {catalogAuditVer.governance_details && (
                  <div data-testid="catalog-governance-details">
                    <h3>Detalhes do resumo composto de governança (catalog-governance-summary/v1)</h3>
                    <dl>
                      <dt>Cadeia de custódia HIAG (SHA-256)</dt>
                      <dd><code data-testid="catalog-gov-custody-sha">{catalogAuditVer.governance_details.custody_ledger_sha256}</code></dd>
                      <dt>Reconciliação HIRP (SHA-256)</dt>
                      <dd><code data-testid="catalog-gov-reconciliation-sha">{catalogAuditVer.governance_details.reconciliation_sha256}</code></dd>
                      <dt>Auditorias componentes</dt>
                      <dd>{catalogAuditVer.governance_details.audits.length}</dd>
                      <dt>Checagens cruzadas HIRP</dt>
                      <dd>{catalogAuditVer.governance_details.cross_checks.length}</dd>
                    </dl>
                    <div className="table-wrap">
                      <table aria-label="Detalhes do resumo composto de governança (catalog-governance-summary/v1)">
                        <thead>
                          <tr>
                            <th scope="col">Tipo</th>
                            <th scope="col">Esquema</th>
                            <th scope="col">SHA-256</th>
                            <th scope="col">Estado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {catalogAuditVer.governance_details.audits.map((a, idx) => (
                            <tr key={idx}>
                              <td><code>{a.artifact_kind}</code></td>
                              <td><code>{a.schema}</code></td>
                              <td><code>{a.audit_sha256.slice(0, 16)}…</code></td>
                              <td>{a.verification_valid && a.structural_integrity_valid ? 'Íntegro' : 'Divergente'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {catalogAuditVer.unified_matrix_details && (
                  <div data-testid="catalog-unified-matrix-details">
                    <h3>Detalhes da matriz unificada de catálogos ({catalogAuditVer.unified_matrix_details.summary_schema})</h3>
                    <dl>
                      <dt>Matrizes componentes verificadas</dt>
                      <dd>{catalogAuditVer.unified_matrix_details.matrices.length}</dd>
                      <dt>Nós ontológicos no cruzamento</dt>
                      <dd>{catalogAuditVer.unified_matrix_details.ontology_nodes_in_crosswalk}</dd>
                      <dt>Nós com protocolo HMAA + SKAE</dt>
                      <dd>{catalogAuditVer.unified_matrix_details.nodes_with_protocol_and_skae}</dd>
                    </dl>
                    <div className="table-wrap">
                      <table aria-label="Detalhes da matriz unificada de catálogos">
                        <thead>
                          <tr>
                            <th scope="col">Matriz</th>
                            <th scope="col">Esquema</th>
                            <th scope="col">Itens</th>
                            <th scope="col">Famílias</th>
                            <th scope="col">SHA-256</th>
                          </tr>
                        </thead>
                        <tbody>
                          {catalogAuditVer.unified_matrix_details.matrices.map((m, idx) => (
                            <tr key={idx}>
                              <td><code>{m.matrix_id}</code></td>
                              <td><code>{m.schema}</code></td>
                              <td>{m.total_items}</td>
                              <td>{m.total_families ?? 'não declarado'}</td>
                              <td><code>{m.matrix_sha256.slice(0, 16)}…</code></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {catalogAuditVer.unified_matrix_details.curriculum_matrix_counts && (
                      <dl data-testid="catalog-unified-matrix-v2-curriculum-counts">
                        <dt>Entradas declaradas na matriz de currículo, questionário e curadoria</dt>
                        <dd>{catalogAuditVer.unified_matrix_details.curriculum_matrix_counts.entries_total ?? 0}</dd>
                        <dt>Entradas de currículo</dt>
                        <dd>{catalogAuditVer.unified_matrix_details.curriculum_matrix_counts.curriculum_entries ?? 0}</dd>
                        <dt>Itens de questionário</dt>
                        <dd>{catalogAuditVer.unified_matrix_details.curriculum_matrix_counts.questionnaire_items ?? 0}</dd>
                        <dt>Candidatos de curadoria</dt>
                        <dd>{catalogAuditVer.unified_matrix_details.curriculum_matrix_counts.curation_candidates ?? 0}</dd>
                        <dt>Referências resolvidas / não resolvidas</dt>
                        <dd>
                          {catalogAuditVer.unified_matrix_details.curriculum_matrix_counts.resolved_references ?? 0} /{' '}
                          {catalogAuditVer.unified_matrix_details.curriculum_matrix_counts.unresolved_references ?? 0}
                        </dd>
                      </dl>
                    )}
                    {catalogAuditVer.unified_matrix_details.curriculum_ontology_crosswalk_counts && (
                      <div data-testid="catalog-unified-matrix-v3-curriculum-crosswalk-counts">
                        <h4>Cruzamento estrutural currículo ↔ ontologia (v3)</h4>
                        <dl>
                          <dt>Entradas com vínculo declarado</dt>
                          <dd data-testid="catalog-unified-v3-linked-entries">
                            {catalogAuditVer.unified_matrix_details.curriculum_ontology_crosswalk_counts.entries_with_declared_links ?? 0}
                          </dd>
                          <dt>Entradas ligadas à ontologia</dt>
                          <dd data-testid="catalog-unified-v3-ontology-entries">
                            {catalogAuditVer.unified_matrix_details.curriculum_ontology_crosswalk_counts.entries_with_ontology_links ?? 0}
                          </dd>
                          <dt>Entradas sem vínculo (não declarado)</dt>
                          <dd data-testid="catalog-unified-v3-unlinked-entries">
                            {catalogAuditVer.unified_matrix_details.curriculum_ontology_crosswalk_counts.entries_without_declared_links ?? 0}{' '}
                            ({catalogAuditVer.unified_matrix_details.unlinked_entries_status ?? 'não declarado'})
                          </dd>
                          <dt>Referências à ontologia (resolvidas / não resolvidas)</dt>
                          <dd data-testid="catalog-unified-v3-ontology-refs">
                            {catalogAuditVer.unified_matrix_details.curriculum_ontology_crosswalk_counts.resolved_ontology_references ?? 0} /{' '}
                            {catalogAuditVer.unified_matrix_details.curriculum_ontology_crosswalk_counts.unresolved_ontology_references ?? 0}
                          </dd>
                          <dt>Nós ontológicos cruzados</dt>
                          <dd data-testid="catalog-unified-v3-ontology-nodes">
                            {catalogAuditVer.unified_matrix_details.curriculum_ontology_crosswalk_counts.distinct_ontology_nodes_linked ?? 0}{' '}
                            ({catalogAuditVer.unified_matrix_details.curriculum_ontology_crosswalk_counts.nodes_also_in_construct_crosswalk ?? 0} também no cruzamento principal,{' '}
                            {catalogAuditVer.unified_matrix_details.curriculum_ontology_crosswalk_counts.nodes_only_in_curriculum_matrix ?? 0} apenas na matriz de currículo)
                          </dd>
                        </dl>
                        <p className="muted small">
                          Cruzamento estritamente descritivo derivado apenas de campos estruturais de identificador e referência já declarados (<code>linkage_policy</code>). Entradas sem vínculo permanecem como &ldquo;não declarado&rdquo;; abstenção explícita de inferência conjunta ou clínica.
                        </p>
                      </div>
                    )}
                    <p className="muted small">
                      Os resumos <code>unified-matrix-summary/v1</code> e <code>unified-matrix-summary/v2</code> continuam legíveis e verificáveis. O{' '}
                      <code>unified-matrix-summary/v2</code>, gerado por <code>scripts/build_unified_catalog_matrix.py --include-curriculum</code>,
                      acrescenta a matriz de currículo como componente; o <code>unified-matrix-summary/v3</code>, gerado por{' '}
                      <code>scripts/build_unified_catalog_matrix.py --cross-curriculum-ontology</code>, cruza apenas os vínculos estruturais declarados com a ontologia.
                    </p>
                  </div>
                )}
                {catalogAuditVer.unified_matrix_details && (
                  <>
                      {(() => {
                        if (!catalogAuditVer.catalog_audit_valid) {
                          return (
                            <p className="muted small" role="note" data-testid="catalog-unified-distribution-withheld">
                              A distribuição descritiva por macrodomínio só é exibida quando o resumo carregado está íntegro.
                            </p>
                          )
                        }
                        const loaded = distributionFromLoadedSummary(catalogAuditRaw)
                        if (loaded.kind !== 'ok') {
                          return (
                            <p className="muted small" role="note" data-testid="catalog-unified-distribution-missing">
                              O resumo carregado não traz a lista <code>construct_crosswalk</code>; a distribuição por macrodomínio não pode ser exibida.
                            </p>
                          )
                        }
                        const d = loaded.distribution
                        const mismatch = loaded.declared_nodes !== null && loaded.declared_nodes !== d.nodes_counted + d.rows_ignored
                        return (
                          <div className="catalog-unified-distribution" data-testid="catalog-unified-distribution-panel">
                            <p className="unified-dist-title" id="catalog-unified-distribution-title"><strong>Distribuição descritiva dos nós do cruzamento por macrodomínio</strong></p>
                            <p className="muted small">
                              Contagem dos nós da lista <code>construct_crosswalk</code> do resumo carregado (<code>{loaded.schema}</code>),
                              por macrodomínio e categoria de cobertura observada.
                              {loaded.filters_applied && ' O resumo foi gerado com filtro de cobertura ou de busca; a distribuição descreve apenas esse recorte.'}
                            </p>
                            <UnifiedMacroCoverageDistribution
                              distribution={d}
                              idPrefix="catalog-unified"
                              explorerHrefForMacro={(macroId) => '#matriz-unificada?macro=' + encodeURIComponent(macroId)}
                            />
                            <p className="muted small" data-testid="catalog-unified-explorer-macro-note">
                              O atalho "Abrir no explorador" de cada linha abre a matriz unificada de catálogos desta edição
                              já filtrada por aquele macrodomínio. As contagens do explorador vêm dos catálogos carregados na edição
                              e podem diferir das contagens do arquivo carregado aqui.
                            </p>
                            <p className="muted small" data-testid="catalog-unified-distribution-check">
                              Nós na lista do cruzamento: {d.nodes_counted + d.rows_ignored}
                              {loaded.declared_nodes !== null && <> · nós declarados no resumo: {loaded.declared_nodes}</>}
                              {d.rows_ignored > 0 && <> · linhas sem macrodomínio ou categoria reconhecível, não contadas: {d.rows_ignored}</>}
                              {mismatch && ' · a contagem da lista difere da contagem declarada no resumo.'}
                            </p>
                            <p className="muted small" role="note">
                              Contagens inteiras em ordem alfabética de macrodomínio. Não é ranking, escore, índice nem medida de qualidade,
                              e não sustenta inferência conjunta ou clínica.
                            </p>
                            <div className="panel-links">
                              <a className="text-link" href="#matriz-unificada" data-testid="catalog-unified-explorer-link">
                                Abrir a matriz unificada de catálogos
                              </a>
                            </div>
                          </div>
                        )
                      })()}
                  </>
                )}
                {catalogAuditVer.curriculum_matrix_details && (
                  <div data-testid="catalog-curriculum-matrix-details">
                    <h3>Detalhes da matriz de currículo, questionário e curadoria (curriculum-matrix/v1)</h3>
                    <dl>
                      <dt>Entradas da matriz</dt>
                      <dd data-testid="catalog-curriculum-entries-total">{catalogAuditVer.curriculum_matrix_details.entries_total}</dd>
                      <dt>Entradas do currículo</dt>
                      <dd>{catalogAuditVer.curriculum_matrix_details.curriculum_entries}</dd>
                      <dt>Itens do questionário</dt>
                      <dd>{catalogAuditVer.curriculum_matrix_details.questionnaire_items}</dd>
                      <dt>Candidatos de curadoria</dt>
                      <dd>{catalogAuditVer.curriculum_matrix_details.curation_candidates}</dd>
                      <dt>Entradas com vínculo declarado</dt>
                      <dd>{catalogAuditVer.curriculum_matrix_details.entries_with_declared_links}</dd>
                      <dt>Entradas sem vínculo declarado</dt>
                      <dd>{catalogAuditVer.curriculum_matrix_details.entries_without_declared_links}</dd>
                      <dt>Referências encontradas</dt>
                      <dd>{catalogAuditVer.curriculum_matrix_details.resolved_references}</dd>
                      <dt>Referências não encontradas</dt>
                      <dd>{catalogAuditVer.curriculum_matrix_details.unresolved_references}</dd>
                    </dl>
                    <p className="muted small">Contagens descritivas declaradas na matriz carregada. A verificação confere o digest, a estrutura, a abstenção e a exclusão de campos privados; não compara a matriz com os catálogos atuais (use <code>scripts/build_curriculum_matrix.py --verify ARQUIVO --expect-current-catalogs</code> para essa comparação).</p>
                  </div>
                )}
                {catalogAuditVer.errors.length > 0 && (
                  <ul>
                    {catalogAuditVer.errors.map((err, idx) => <li key={idx}>{err}</li>)}
                  </ul>
                )}
              </div>
            )}
          </section>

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
