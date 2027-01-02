import { useEffect, useMemo, useState, type FormEvent, type ReactElement } from 'react'
import { api, latestOntologyNodes, planningMethods, send, type Foundation, type PlanningMethod } from './api'
import { PersonalPlanner } from './personal-planner'

import {
  analysisHref, assessmentProtocolHref, assessmentReportHref, atlasHref, contexts, normalizeAtlasSearch,
  observationContext, observationDateOrigin, observationVersions, perspectives, resultKinds,
  type Coverage, type Perspective, type RecordedProtocolVersions,
} from './atlas-links'

export {
  analysisHref, assessmentProtocolHref, assessmentReportHref, atlasHref, normalizeAtlasSearch,
  observationContext, observationDateOrigin, observationVersions, perspectives, resultKinds,
  type Coverage, type Perspective, type RecordedProtocolVersions,
}

type Node = Foundation['ontology']['nodes'][number]
type Observation = { method: string; id: string; context: string | null; observed_at: string; evidence: string }
export interface TimelineEntry {
  link_id: string
  node_id: string
  node_revision: number
  direction: 'relacionada' | 'contraria' | 'inconclusiva' | string
  method: string
  result_kind: string
  source_id: string
  context: string | null
  observed_at: string
  linked_at: string
  evidence: string
}
export interface EvidenceTimeline {
  version: string
  ontology_release: string
  inference: string
  independence: string
  total_links: number
  active_revision_links: number
  omitted_previous_revisions: number
  distinct_sources: number
  distinct_observation_dates: number
  missing_context_links: number
  result_kinds: Record<string, number>
  entries: TimelineEntry[]
}
export interface ProvenanceAuditSummary {
  total_consented_links: number
  active_revision_links: number
  superseded_revision_links: number
  missing_catalog_node_links: number
  distinct_sources: number
  exclusive_sources: number
  shared_sources: number
  links_in_shared_sources: number
  links_with_protocol_version: number
  links_matching_current_protocol: number
  links_with_protocol_drift: number
  links_missing_context: number
}
export interface RevisionAuditEntry {
  node_id: string
  linked_revision: number
  current_revision: number | null
  status: 'vigente' | 'revisao_anterior' | 'no_ausente_no_catalogo' | string
  link_count: number
  methods: string[]
  first_observed: string
  last_observed: string
}
export interface SharedSourceEntry {
  method: string
  source_id: string
  result_kind: string
  observed_at: string
  context: string | null
  link_count: number
  distinct_nodes: number
  node_ids: string[]
  directions: string[]
  note: string
}
export interface ProtocolProvenanceEntry {
  activity_id: string
  recorded_activity_version: string | null
  recorded_guide_version: string | null
  current_activity_version: string | null
  current_guide_version: string | null
  status: 'vigente' | 'edicao_anterior' | 'sem_protocolo_catalogado' | string
  link_count: number
  node_ids: string[]
}
export interface ReadinessAuditSummary {
  active_atlas_elements: number
  observed_elements: number
  elements_single_method: number
  elements_multi_method: number
  elements_with_catalog_protocols: number
  elements_without_catalog_protocols: number
  elements_with_blockers: number
  total_documented_blockers: number
  distinct_method_pairs: number
}
export interface ReadinessCatalogProtocol {
  activity_id: string
  title: string
  method: string
  eligibility: string
  edition: string
  guide_version: string
  execution_mode: string
  atlas_node: string
}
export interface ReadinessElementEntry {
  node_id: string
  revision: number
  observed_methods: string[]
  distinct_observed_methods: number
  distinct_sources: number
  shared_source_links: number
  catalog_protocols: ReadinessCatalogProtocol[]
  documented_blockers: string[]
}
export interface MethodCooccurrenceEntry {
  method_a: string
  method_b: string
  element_count: number
  note: string
}
export interface ReadinessAudit {
  version: string
  schema: string
  ontology_release: string
  consent_version: string
  consent_accepted_at: string
  inference: string
  independence: string
  readiness_policy: string
  summary: ReadinessAuditSummary
  elements: ReadinessElementEntry[]
  method_pairs: MethodCooccurrenceEntry[]
}
export interface OperationalCoverageSummary {
  active_atlas_elements: number
  elements_with_catalog_protocols: number
  elements_without_catalog_protocols: number
  observed_elements: number
  observed_single_method_elements: number
  observed_multi_method_elements: number
  unobserved_investigable_elements: number
  single_method_elements: number
  unmapped_catalog_elements: number
}
export interface MacrodomainOperationalCoverage {
  macrodomain_id: string
  label: string
  total_elements: number
  investigable_elements: number
  observed_elements: number
  multimethod_elements: number
  unobserved_investigable_elements: number
  unmapped_elements: number
}
export interface ScientificClassOperationalCoverage {
  scientific_class: string
  label: string
  total_elements: number
  investigable_elements: number
  observed_elements: number
  multimethod_elements: number
  unobserved_investigable_elements: number
  unmapped_elements: number
}
export interface OperationalGapEntry {
  node_id: string
  label: string
  revision: number
  macrodomains: string[]
  scientific_class: string
  gap_category: 'lacuna_sem_observacao_com_protocolo' | 'cobertura_metodo_unico' | 'sem_indicador_catalogado_hmaa' | string
  observed_methods: string[]
  catalog_protocol_count: number
}
export interface OperationalCoverageAudit {
  version: string
  schema: string
  ontology_release: string
  consent_version: string
  consent_accepted_at: string
  inference: string
  independence: string
  gap_policy: string
  summary: OperationalCoverageSummary
  by_macrodomain: MacrodomainOperationalCoverage[]
  by_scientific_class: ScientificClassOperationalCoverage[]
  investigable_gaps: OperationalGapEntry[]
}
export interface MultimethodCalibrationSummary {
  observed_elements: number
  multimethod_elements: number
  total_method_pair_overlaps: number
  distinct_method_pairs: number
  dated_method_pair_overlaps: number
  undated_method_pair_overlaps: number
  shared_source_pair_overlaps: number
  pairs_with_catalog_protocols: number
  pairs_without_catalog_protocols: number
  calibration_estimates_computed: number
}
export interface MethodPairOverlapEntry {
  node_id: string
  label: string
  revision: number
  method_a: string
  method_b: string
  links_method_a: number
  links_method_b: number
  earliest_date_a: string | null
  latest_date_a: string | null
  earliest_date_b: string | null
  latest_date_b: string | null
  temporal_overlap_days: number | null
  date_completeness: 'ambos_datados' | 'data_ausente_em_um_ou_ambos' | string
  shared_source_present: boolean
  catalog_protocols_count: number
  abstention_reason: string
}
export interface MethodPairAggregateEntry {
  method_a: string
  method_b: string
  elements_with_overlap: number
  dated_elements: number
  shared_source_elements: number
  note: string
}
export interface MultimethodCalibrationAudit {
  version: string
  schema: string
  ontology_release: string
  consent_version: string
  consent_accepted_at: string
  inference: string
  independence: string
  calibration_policy: string
  summary: MultimethodCalibrationSummary
  method_pair_overlaps: MethodPairOverlapEntry[]
  by_method_pair: MethodPairAggregateEntry[]
}
export interface ExternalAssessmentsAuditSummary {
  recorded_assessments: number
  distinct_instruments: number
  dated_assessments: number
  undated_assessments: number
  linked_assessments: number
  unlinked_assessments: number
  assessments_with_reference: number
  assessments_with_document_hash: number
  total_external_evidence_links: number
  catalog_curation_candidates: number
  catalog_lineage_identities: number
  catalog_lineage_records: number
  normative_conversions_computed: number
}
export interface ExternalAssessmentLinkedNode {
  node_id: string
  label: string
}
export interface RecordedExternalAssessmentEntry {
  id: string
  instrument: string
  edition: string
  measure: string
  reported_value: number
  unit: string
  assessed_on: string
  professional_reference: string
  document_sha256: string | null
  imported_at: string
  provenance: string
  linked_nodes: ExternalAssessmentLinkedNode[]
  date_status: 'datada' | 'sem_data' | string
  linkage_status: 'vinculada_ao_atlas' | 'sem_vinculo_no_atlas' | string
}
export interface ExternalInstrumentAggregateEntry {
  instrument: string
  records_count: number
  dated_records: number
  linked_records: number
  distinct_nodes_linked: number
  earliest_date: string | null
  latest_date: string | null
  note: string
}
export interface CatalogCurationAuditEntry {
  instrument_id: string
  name: string
  rights: string
  edition_match: string
  scoring: string
  validation: string
  regulatory: string
  linked_construct_count: number
  lineage_canonical_id: string | null
  lineage_relation: string | null
  curation_status: string
}
export interface ExternalAssessmentsAudit {
  version: string
  schema: string
  ontology_release: string
  curation_version: string
  lineage_version: string
  consent_version: string
  consent_accepted_at: string
  inference: string
  independence: string
  normative_policy: string
  summary: ExternalAssessmentsAuditSummary
  by_instrument: ExternalInstrumentAggregateEntry[]
  recorded_assessments: RecordedExternalAssessmentEntry[]
  catalog_curation: CatalogCurationAuditEntry[]
}
export interface InvestigationPlansAuditSummary {
  recorded_plans: number
  authorized_plans: number
  awaiting_authorization_plans: number
  guided_sessions_total: number
  active_sessions: number
  completed_sessions: number
  stopped_sessions: number
  distinct_protocols: number
  contextual_reuse_count: number
  evidence_links_total: number
  documented_indicator_gaps: number
  adaptive_stopping_computed: number
  clinical_recommendations_computed: number
  abstention_reason: string
}
export interface InvestigationProtocolSummary {
  protocol_id: string
  protocol_label: string
  plans_count: number
  sessions_count: number
  active_sessions: number
  completed_sessions: number
  stopped_sessions: number
  contextual_reuse_count: number
  evidence_links_count: number
  earliest_date: string | null
  latest_date: string | null
}
export interface RecordedInvestigationPlanEntry {
  id: string
  plan_source: 'hmaa_plan' | 'research_session'
  title: string
  protocol_id: string
  protocol_label: string
  authorization_state: 'autorizado_em_escopo_descritivo' | 'aguarda_autorizacao'
  consent_active: boolean
  status: string
  protocol_count: number
  session_count: number
  budget_minutes: number | null
  budget_effort: number | null
  depth_level: number | null
  temporality_mode: string | null
  declared_context: string | null
  objective_declared: boolean
  created_at: string
  updated_at: string
}
export interface RecordedGuidedSessionEntry {
  id: string
  session_source: 'hmaa_guided' | 'research_session'
  protocol_id: string
  protocol_label: string
  scope_id: string | null
  status: 'ativa' | 'concluida' | 'interrompida'
  authorization_state: 'autorizado_em_escopo_descritivo' | 'aguarda_autorizacao'
  contextual_reuse: boolean
  has_draft: boolean
  evidence_links_count: number
  started_at: string
  ended_at: string | null
  declared_context: string | null
}
export interface InvestigationPlansAudit {
  version: string
  schema: string
  ontology_release: string
  consent_version: string
  consent_accepted_at: string
  inference: string
  independence: string
  stopping_policy: string
  summary: InvestigationPlansAuditSummary
  by_protocol: InvestigationProtocolSummary[]
  plans: RecordedInvestigationPlanEntry[]
  sessions: RecordedGuidedSessionEntry[]
}
export function fetchInvestigationPlansAudit(signal?: AbortSignal): Promise<InvestigationPlansAudit> {
  return api<InvestigationPlansAudit>('/personal/evidence/investigation-plans-audit', { signal })
}
export interface DigitalSourcesEpistemicLimits {
  abstention_statement: string
  personality_inference_computed: number
  sentiment_inference_computed: number
  lexical_scores_computed: number
  raw_text_exposed: number
  ranking_computed: number
}
export interface DigitalSourcesAuditSummary {
  total_sources: number
  active_sources: number
  unavailable_sources: number
  revoked_sources: number
  linked_sources: number
  unlinked_sources: number
  total_evidence_links: number
  distinct_channels: number
  distinct_extractors: number
  distinct_consent_versions: number
  total_characters: number
  total_words: number
  total_distinct_words: number
  total_nonempty_lines: number
  total_document_units: number
}
export interface DigitalSourcesBreakdownEntry {
  code: string
  label: string
  count: number
}
export interface DigitalSourceAuditEntry {
  id: string
  status: 'ativa' | 'indisponivel' | 'revogada'
  channel: string
  context: string | null
  theme: string | null
  consent_version: string
  extractor_version: string
  recorded_at: string
  revoked_at: string | null
  missing_reason: string | null
  characters: number | null
  words: number | null
  distinct_words: number | null
  nonempty_lines: number | null
  document_units: number | null
  linked_evidence_count: number
  linked_targets: string[]
}
export interface DigitalSourcesAudit {
  version: string
  schema: string
  ontology_release: string
  consent_version: string
  consent_accepted_at: string
  generated_at: string
  inference: string
  independence: string
  epistemic_limits: DigitalSourcesEpistemicLimits
  summary: DigitalSourcesAuditSummary
  by_status: DigitalSourcesBreakdownEntry[]
  by_channel: DigitalSourcesBreakdownEntry[]
  by_context: DigitalSourcesBreakdownEntry[]
  by_theme: DigitalSourcesBreakdownEntry[]
  by_extractor_version: DigitalSourcesBreakdownEntry[]
  by_consent_version: DigitalSourcesBreakdownEntry[]
  inventory: DigitalSourceAuditEntry[]
}
export function fetchDigitalSourcesAudit(signal?: AbortSignal): Promise<DigitalSourcesAudit> {
  return api<DigitalSourcesAudit>('/personal/evidence/digital-sources-audit', { signal })
}
export interface PersonalEntriesEpistemicLimits {
  abstention_statement: string
  narrative_text_exposed: number
  alias_exposed: number
  personality_inference_computed: number
  sentiment_inference_computed: number
  clinical_inference_computed: number
  ranking_computed: number
}
export interface PersonalEntriesProfileState {
  active_consent_version: string
  active_consent_accepted_at: string
  consent_active: boolean
}
export interface PersonalEntriesAuditSummary {
  total_entries: number
  active_consent_entries: number
  prior_consent_entries: number
  linked_entries: number
  unlinked_entries: number
  total_evidence_links: number
  distinct_activities: number
  distinct_activity_versions: number
  distinct_contexts: number
  distinct_consent_versions: number
}
export interface PersonalEntriesBreakdownEntry {
  code: string
  label: string
  count: number
}
export interface PersonalEntryAuditItem {
  id: string
  activity_id: string
  activity_version: string
  context: string | null
  consent_version: string
  consent_accepted_at: string
  consent_alignment: 'consentimento_vigente' | 'consentimento_anterior'
  recorded_at: string
  linked_evidence_count: number
  linked_targets: string[]
}
export interface PersonalEntriesAudit {
  version: string
  schema: string
  ontology_release: string
  generated_at: string
  inference: string
  independence: string
  epistemic_limits: PersonalEntriesEpistemicLimits
  profile_state: PersonalEntriesProfileState
  summary: PersonalEntriesAuditSummary
  by_consent_alignment: PersonalEntriesBreakdownEntry[]
  by_activity: PersonalEntriesBreakdownEntry[]
  by_activity_version: PersonalEntriesBreakdownEntry[]
  by_context: PersonalEntriesBreakdownEntry[]
  by_consent_version: PersonalEntriesBreakdownEntry[]
  inventory: PersonalEntryAuditItem[]
}
export function fetchPersonalEntriesAudit(signal?: AbortSignal): Promise<PersonalEntriesAudit> {
  return api<PersonalEntriesAudit>('/personal/evidence/personal-entries-audit', { signal })
}
export interface ConsolidatedTableCount {
  table_name: string
  row_count: number
}
export interface ConsolidatedIntegrityHygiene {
  active_consent_events: number
  revoked_consent_events: number
  evidence_links_total: number
  orphan_evidence_links_count: number
  personal_entries_narrative_exposed: boolean
  personal_profile_alias_exposed: boolean
}
export interface ConsolidatedDomainManifest {
  domain_key: string
  phase_code: string
  label: string
  section_anchor: string
  tables: string[]
  record_count: number
  evidence_link_count: number
  revoked_or_inactive_count: number
  earliest_recorded_at: string | null
  latest_recorded_at: string | null
  has_records: boolean
  redacted_fields: string[]
  source_audit_sha256: string | null
  domain_sha256: string
}
export interface ConsolidatedDossier {
  version: string
  schema: string
  ontology_release: string
  generated_at: string
  total_domains: number
  populated_domains: number
  empty_domains: number
  total_table_rows: number
  table_counts: ConsolidatedTableCount[]
  integrity_hygiene: ConsolidatedIntegrityHygiene
  domains: ConsolidatedDomainManifest[]
  master_sha256: string
  abstention: string
}
export function fetchConsolidatedDossier(signal?: AbortSignal): Promise<ConsolidatedDossier> {
  return api<ConsolidatedDossier>('/personal/evidence/consolidated-dossier', { signal })
}
export interface ConsolidatedDomainVerificationDiff {
  domain_key: string
  phase_code: string
  label: string
  section_anchor: string
  status: 'unchanged' | 'modified' | 'added_in_live' | 'removed_in_live'
  snapshot_present: boolean
  live_present: boolean
  claimed_domain_sha256: string | null
  recomputed_domain_sha256: string | null
  live_domain_sha256: string | null
  domain_sha256_valid: boolean | null
  domain_sha256_matches_live: boolean
  source_audit_sha256_changed: boolean
  snapshot_record_count: number | null
  live_record_count: number | null
  record_count_delta: number
  snapshot_evidence_link_count: number | null
  live_evidence_link_count: number | null
  evidence_link_count_delta: number
  snapshot_revoked_or_inactive_count: number | null
  live_revoked_or_inactive_count: number | null
  revoked_or_inactive_count_delta: number
}
export interface ConsolidatedTableVerificationDiff {
  table_name: string
  snapshot_row_count: number | null
  live_row_count: number | null
  row_delta: number
  changed: boolean
}
export interface ConsolidatedHygieneVerificationDiff {
  active_consent_events_delta: number
  revoked_consent_events_delta: number
  evidence_links_total_delta: number
  orphan_evidence_links_delta: number
  snapshot_privacy_guards_intact: boolean
  live_privacy_guards_intact: boolean
  changed: boolean
}
export interface ConsolidatedDossierVerification {
  version: string
  schema: string
  ontology_release: string
  verified_at: string
  snapshot_schema: string
  snapshot_generated_at: string | null
  claimed_master_sha256: string
  recomputed_master_sha256: string
  live_master_sha256: string
  master_sha256_valid: boolean
  all_domain_hashes_valid: boolean
  privacy_guards_intact: boolean
  self_integrity_valid: boolean
  matches_live_master_sha256: boolean
  duplicate_domain_keys: string[]
  duplicate_table_names: string[]
  snapshot_domain_count: number
  live_domain_count: number
  snapshot_table_count: number
  live_table_count: number
  domains_unchanged_count: number
  domains_modified_count: number
  domains_added_in_live_count: number
  domains_missing_from_live_count: number
  tables_unchanged_count: number
  tables_modified_count: number
  domain_diffs: ConsolidatedDomainVerificationDiff[]
  table_diffs: ConsolidatedTableVerificationDiff[]
  hygiene_diff: ConsolidatedHygieneVerificationDiff
  abstention: string
}
export function verifyConsolidatedDossier(snapshot: unknown, signal?: AbortSignal): Promise<ConsolidatedDossierVerification> {
  return api<ConsolidatedDossierVerification>('/personal/evidence/consolidated-dossier/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(snapshot),
    signal,
  })
}
export interface ConsentGovernanceScopeSummary {
  scope: string
  current_status: 'ativo' | 'revogado'
  total_events: number
  granted_count: number
  revoked_count: number
  latest_version: string
  versions_seen: string[]
  first_event_at: string
  last_event_at: string
}
export interface ConsentGovernanceVersionSummary {
  version: string
  total_events: number
  granted_count: number
  revoked_count: number
  scopes: string[]
}
export interface ConsentGovernanceEventItem {
  event_id: string
  source_table: string
  scope: string
  action: 'aceito' | 'revogado' | string
  version: string
  recorded_at: string
  linked_runs_count: number
}
export interface ConsentGovernanceAudit {
  version: string
  schema: string
  ontology_release: string
  generated_at: string
  consent_events_table_rows: number
  total_events: number
  distinct_scopes: number
  distinct_versions: number
  granted_events: number
  revoked_events: number
  active_scopes_count: number
  revoked_scopes_count: number
  earliest_event_at: string | null
  latest_event_at: string | null
  by_scope: ConsentGovernanceScopeSummary[]
  by_version: ConsentGovernanceVersionSummary[]
  events: ConsentGovernanceEventItem[]
  governance_sha256: string
  abstention: string
}
export function fetchConsentGovernanceAudit(signal?: AbortSignal): Promise<ConsentGovernanceAudit> {
  return api<ConsentGovernanceAudit>('/personal/evidence/consent-governance-audit', { signal })
}
export interface ProvenanceAudit {
  version: string
  schema: string
  ontology_release: string
  consent_version: string
  consent_accepted_at: string
  inference: string
  independence: string
  canonical_sha256: string
  summary: ProvenanceAuditSummary
  revision_audit: RevisionAuditEntry[]
  shared_sources: SharedSourceEntry[]
  protocol_provenance: ProtocolProvenanceEntry[]
}
type StudyNode = {
  id: string; label: string; version: number; kind: string; operation: string | null
  guide: { method: string; context: string; window: string; limitation: string } | null
}
type AtlasObservation = RecordedProtocolVersions & {
  link_id: string; node: string; revision: number; method: string; direction: string
  context: string | null; observed_at: string; result_kind: string
  recorded_protocol?: { id: string; title: string; method: PlanningMethod }
}
type Graph = {
  version: string; ontology_release: string; root: string; coverage: string[]; inference: string; evaluated_psychometrically: boolean
  nodes: Record<string, { kind: string; label: string; revision: string; reference: string | null; scientific_class: string | null }>
  edges: { from: string; to: string; relation: string; provenance: string[]; assertion: string }[]
}

type DirectionSummary = { records: number; methods: string[]; contexts: string[]; missing_context: number }

interface Dossier {
  node: Node
  sources: { id: string; citation: string; locator: string }[]
  instruments: { id: string; name: string; source: string; lineage: { canonical_id: string | null; relation: string } | null }[]
  study: {
    indicators: StudyNode[]
    related: { predicate: string; direction: string; node: StudyNode }[]
    protocols: {
      id: string; title: string; level: number; minutes: number; scope: string; atlas_node: string; method: string; result_kind: string
      matched_outputs?: { indicator: string; revision: number; label: string }[]
    }[]
  }
  graph: Graph
  atlas_evidence: {
    observations: AtlasObservation[]
    declared_agreement: { node: string; revision: number; distinct_sources: number; methods: number
      contexts?: string[]; missing_context?: number }[]
    declared_disagreement: {
      node: string; revision: number; related: DirectionSummary; contrary: DirectionSummary
    }[]
    supporting: number; contrary: number; inconclusive: number; missing_context: number
    source_groups: { method: string; records: number; result_kinds?: Record<string, number> }[]
    independence: 'nao_estabelecida_pela_proveniencia'
  }
  links: { id: string; node_version: number; direction: string; observation: Observation }[]
  available: Observation[]
  uncertainty: string
  next_activity: string
}

const methods: Record<string, string> = {
  dpe: 'Observação digital', caderno: 'Caderno ou entrevista', avaliacao_externa: 'Avaliação externa',
  sessao: 'Sessão concluída',
}
const directions: Record<string, string> = {
  relacionada: 'Relação declarada', contraria: 'Contrária na opinião do participante', inconclusiva: 'Inconclusiva',
}
function observationLabel(row: Observation) {
  const date = `${observationDateOrigin(row.method)} ${row.observed_at.slice(0, 10).split('-').reverse().join('/')}`
  return [methods[row.method], date, row.context && contexts[row.context]].filter(Boolean).join(' · ')
}

const atlasSearchPageSize = 30

export function EvidenceIntegration({ nodes, relations, initialNode, initialPerspective, requestedReport, classLabels }: {
  nodes: Node[]; relations: Foundation['ontology']['relations']; initialNode: string
  initialPerspective: string | null; requestedReport: string | null; classLabels: Record<string, string>
}) {
  const [perspective, setPerspective] = useState<Perspective>(() =>
    initialPerspective && Object.hasOwn(perspectives, initialPerspective) ? initialPerspective as Perspective : 'integrativa')
  const [query, setQuery] = useState(initialNode)
  const [node, setNode] = useState(initialNode)
  const [dossier, setDossier] = useState<Dossier>()
  const [busy, setBusy] = useState(Boolean(requestedReport && initialNode))
  const [error, setError] = useState('')
  const [coverage, setCoverage] = useState<Coverage[]>()
  const [filter, setFilter] = useState('todas')
  const [resultLimit, setResultLimit] = useState(atlasSearchPageSize)
  const { latest, candidates, investigable, searchKeys, byRevision, indicatorsByTarget } = useMemo(() => {
    const latest = latestOntologyNodes(nodes)
    const candidates = [...latest.values()].filter((item) => item.status !== 'descontinuado')
    const investigable = new Map(candidates.filter((item) => item.kind !== 'macrodominio')
      .map((item) => [item.id, item.version]))
    const searchKeys = new Map([...latest].map(([id, item]) => [id, normalizeAtlasSearch(item.label + ' ' + id)]))
    const byRevision = new Map(nodes.map((item) => [`${item.id}:${item.version}`, item]))
    const indicatorsByTarget = new Map<string, Set<string>>()
    for (const edge of relations) {
      if (edge.predicate !== 'operacionaliza' || latest.get(edge.from.id)?.kind !== 'indicador'
          || investigable.get(edge.from.id) !== edge.from.version || investigable.get(edge.to.id) !== edge.to.version) continue
      const indicators = indicatorsByTarget.get(edge.to.id) ?? new Set<string>()
      indicators.add(edge.from.id)
      indicatorsByTarget.set(edge.to.id, indicators)
    }
    return { latest, candidates, investigable, searchKeys, byRevision, indicatorsByTarget }
  }, [nodes, relations])
  const { covered, indicatorGaps } = useMemo(() => {
    const current = coverage?.filter((row) => row.active_revision && investigable.get(row.node_id) === row.revision)
    const covered = new Set(current?.map((row) => row.node_id))
    const indicatorGaps = new Set<string>()
    if (coverage) {
      for (const [target, indicators] of indicatorsByTarget) {
        if (!covered.has(target) && ![...indicators].some((indicator) => covered.has(indicator))) {
          indicatorGaps.add(target)
        }
      }
    }
    return { covered, indicatorGaps }
  }, [coverage, investigable, indicatorsByTarget])
  const gapFilter = filter === 'lacunas' || filter === 'lacunas-indicadores'
  const term = normalizeAtlasSearch(query.trim())
  const matches = candidates.filter((item) => searchKeys.get(item.id)?.includes(term)
    && (filter !== 'lacunas' || (investigable.has(item.id) && !covered.has(item.id)))
    && (filter !== 'lacunas-indicadores' || indicatorGaps.has(item.id)))
  const visibleResults = matches.slice(0, resultLimit)
  const selected = candidates.find((item) => item.id === node)
  const options = selected && !visibleResults.some((item) => item.id === node)
    ? [selected, ...visibleResults]
    : visibleResults
  const rows = coverage?.filter((row) => filter !== 'discordancias' || row.contrary > 0)
    .filter((row) => {
      const recorded = byRevision.get(`${row.node_id}:${row.revision}`)
      return !gapFilter && ((searchKeys.get(row.node_id) ?? normalizeAtlasSearch(row.node_id)).includes(term)
        || (recorded && normalizeAtlasSearch(recorded.label).includes(term)))
    })
  const olderRevisions = dossier ? [...new Set(dossier.links.map((link) => link.node_version))]
    .filter((version) => version !== dossier.node.version)
    .sort((a, b) => b - a) : []
  const returnScope = candidates.find(({ id, kind }) => id === requestedReport &&
    (kind === 'macrodominio' || kind === 'subdominio'))

  useEffect(() => {
    if (!returnScope || !initialNode) {
      setBusy(false)
      return
    }
    const controller = new AbortController()
    void api<Dossier>('/personal/evidence/' + encodeURIComponent(initialNode), { signal: controller.signal })
      .then(setDossier)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Dossiê indisponível.')
      })
      .finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [returnScope, initialNode])

  async function refresh(id: string) {
    setDossier(await api<Dossier>('/personal/evidence/' + encodeURIComponent(id)))
    if (coverage) setCoverage(await api<Coverage[]>('/personal/evidence/coverage'))
  }
  async function run(operation: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await operation() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Dossiê indisponível.') }
    finally { setBusy(false) }
  }
  function link(event: FormEvent<HTMLFormElement>, current: Dossier) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const source = current.available[Number(data.get('source'))]
    if (!source) return
    void run(async () => {
      await send('/personal/evidence', {
        node_id: current.node.id, node_version: current.node.version, source_id: source.id, method: source.method,
        direction: data.get('direction'), accepted: data.get('accepted') === 'on',
      })
      form.reset()
      await refresh(current.node.id)
    })
  }

  return <section className="history">
    <h2>Integração de evidências</h2>
    {returnScope && <a className="button secondary" href={assessmentReportHref(returnScope.id)}>Voltar ao relatório da área</a>}
    <div className="digital-fields">
      <label>Perspectiva científica<select value={perspective} onChange={(event) => setPerspective(event.target.value as Perspective)}>
        {Object.entries(perspectives).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>
    <div className="card panel">
      <button className="button secondary" disabled={busy} onClick={() => void run(async () => {
        setCoverage(await api<Coverage[]>('/personal/evidence/coverage'))
      })}>{coverage ? 'Atualizar cobertura' : 'Ver cobertura local'}</button>
      {coverage && <div>
        <h3>Cobertura da investigação</h3>
        <p>{covered.size} {covered.size === 1 ? 'elemento' : 'elementos'} com vínculos na edição atual · {investigable.size - covered.size} lacunas de registro</p>
        <p>{indicatorGaps.size} elementos com indicador direto e sem vínculo vigente no elemento ou nos seus indicadores.</p>
        <label>Filtrar cobertura<select value={filter} onChange={(event) => {
          setFilter(event.target.value); setResultLimit(atlasSearchPageSize); setNode(''); setDossier(undefined)
        }}>
          <option value="todas">Todas as características</option>
          <option value="discordancias">Histórico com discordância</option>
          <option value="lacunas">Sem vínculo na edição atual</option>
          <option value="lacunas-indicadores">Com indicador direto e sem registro vinculado</option>
        </select></label>
        {!gapFilter && rows?.length === 0 && <p>Nenhum histórico correspondente.</p>}
        <ul>{rows?.map((row) => {
          const current = latest.get(row.node_id)
          const canOpen = current !== undefined && current.status !== 'descontinuado'
          const historical = !row.active_revision || investigable.get(row.node_id) !== row.revision
          const recorded = byRevision.get(`${row.node_id}:${row.revision}`)
          const displayLabel = (canOpen ? recorded?.label : current?.label)
            ?? current?.label ?? recorded?.label ?? row.node_id
          return <li key={row.node_id + ':' + row.revision}>
            <button type="button" disabled={busy || !canOpen}
              onClick={() => void run(async () => {
                if (historical) setPerspective('integrativa')
                setNode(row.node_id)
                await refresh(row.node_id)
              })}>
              {historical && canOpen && 'Abrir dossiê com histórico de '}
              {displayLabel}</button>
            <p>Revisão {row.revision}{historical ? ' · histórica' : ''} · {row.links} vínculo(s) · {row.contrary} discordância(s) · {row.inconclusive} inconclusivo(s)</p>
            <p>{row.methods.map((method) => methods[method]).join(', ')} · {row.contexts.map((context) => contexts[context]).join(', ') || 'Contexto indisponível'}
              {' · '}Datas disponíveis das fontes de {row.first_observed.slice(0, 10)} a {row.last_observed.slice(0, 10)}</p>
          </li>
        })}</ul>
      </div>}
      <fieldset className="digital-fields" disabled={busy}>
        <legend>Escolha uma característica para consultar</legend>
        <label>Buscar característica ou identificador<input type="search" value={query}
          onChange={(event) => {
            setQuery(event.target.value); setResultLimit(atlasSearchPageSize); setNode(''); setDossier(undefined); setError('')
          }} /></label>
        <p aria-live="polite">{matches.length === 0 ? 'Nenhum resultado no catálogo.'
          : `${visibleResults.length} de ${matches.length} resultados da busca no catálogo.`}</p>
        <label>Característica<select value={node} onChange={(event) => { setNode(event.target.value); setDossier(undefined); setError('') }}>
          <option value="">Selecione um resultado</option>
          {options.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>
        {visibleResults.length < matches.length && <button type="button" className="button secondary"
          onClick={() => setResultLimit((previous) => previous + atlasSearchPageSize)}>Mostrar mais resultados da busca</button>}
        {selected?.definition && <p>{selected.definition}</p>}
        {selected?.kind === 'indicador' && selected.operationalization && !dossier && <p>{selected.operationalization}</p>}
        <button className="button secondary" disabled={!selected} onClick={() => void run(() => refresh(node))}>Consultar evidências locais</button>
      </fieldset>
      {error && <p role="alert" className="alert">{error}</p>}
      {dossier && <>
        <h3>{dossier.node.label}</h3>
        <p>Revisão {dossier.node.version} · {dossier.node.id}</p>
        <p><a href={dossier.node.kind === 'macrodominio' ? analysisHref({ macro: dossier.node.id }) : analysisHref({ busca: dossier.node.label })}>Abrir na Análise descritiva</a></p>
        <p>{dossier.uncertainty}</p>
        <PerspectiveView dossier={dossier} perspective={perspective} reportScope={returnScope?.id}
          label={(id) => latest.get(id)?.label ?? id} />
        <h4>Proveniência e instrumentos candidatos</h4>
        <ul>
          {dossier.sources.map((source) => <li key={source.id}>{source.locator.startsWith('https://')
            ? <a href={source.locator}>{source.citation}</a> : source.citation}</li>)}
          {dossier.instruments.map((item) => <li key={item.id}>
            <a href={item.source} target="_blank" rel="noreferrer">{item.name}</a> · Aplicação sob revisão
            {item.lineage?.canonical_id && <> · Linhagem {item.lineage.canonical_id} ({item.lineage.relation.replaceAll('_', ' ')})</>}
          </li>)}
        </ul>
        <ScientificGraph key={dossier.graph.root} graph={dossier.graph} classLabels={classLabels} navigate={(id) => {
          setQuery(id); setNode(id); void run(() => refresh(id))
        }} />
        {perspective === 'integrativa' && <>
        <h4>Histórico vinculado</h4>
        {olderRevisions.length > 0 && <p>A definição do dossiê é da revisão atual. O histórico guarda a revisão de cada vínculo.</p>}
        {olderRevisions.map((version) => {
          const previous = byRevision.get(`${dossier.node.id}:${version}`)
          return <details key={version}>
            <summary>Definição na revisão histórica {version}</summary>
            {previous?.label && <p>{previous.label}</p>}
            <p>{previous?.definition ?? 'Definição histórica indisponível.'}</p>
          </details>
        })}
        <details className="panel">
          <summary>Operacionalização da característica</summary>
          {dossier.node.definition && <p>{dossier.node.definition}</p>}
          {dossier.study.indicators.length === 0 && <p>O Atlas ainda não registra um indicador candidato diretamente vinculado.</p>}
          {dossier.study.indicators.map((item) => <section key={item.id}>
            <h4>{item.id === dossier.node.id ? item.label : <a href={atlasHref(item.id, perspective, returnScope?.id)}>{item.label}</a>}</h4>
            <p>{item.operation}</p>
            {item.guide ? <dl>
              <dt>Método proposto</dt><dd>{item.guide.method}</dd>
              <dt>Contexto</dt><dd>{item.guide.context}</dd>
              <dt>Janela de observação</dt><dd>{item.guide.window}</dd>
              <dt>Limitação</dt><dd>{item.guide.limitation}</dd>
            </dl> : <p>O guia estruturado de contexto e temporalidade ainda está em curadoria.</p>}
          </section>)}
          {dossier.study.related.length > 0 && <ul>{dossier.study.related.map((relation) => <li key={relation.predicate + relation.direction + relation.node.id}>
            {relation.predicate.replaceAll('_', ' ')} · {relation.direction === 'entrada' ? 'recebida' : 'declarada'}
            {' · '}{relation.node.kind === 'macrodominio' ? relation.node.label : <a href={atlasHref(relation.node.id, perspective, returnScope?.id)}>{relation.node.label}</a>}
          </li>)}</ul>}
          {dossier.study.protocols.length > 0 && <>
            <h4>Protocolos originais disponíveis na biblioteca</h4>
            <LinkedProtocols protocols={dossier.study.protocols} />
          </>}
        </details>
        {dossier.links.length === 0 && <p>Nenhum vínculo para esta característica.</p>}
        <ul>{dossier.links.map((item) => <li key={item.id}>
          {observationLabel(item.observation)} · {directions[item.direction]} · revisão {item.node_version}
          {item.node_version !== dossier.node.version && ' · histórica'}
          <button type="button" disabled={busy} onClick={() => void run(async () => {
            await api('/personal/evidence/links/' + item.id, { method: 'DELETE' })
            await refresh(dossier.node.id)
          })}>Remover vínculo</button>
        </li>)}</ul>
        {dossier.node.kind !== 'macrodominio' && dossier.available.length > 0 && <form onSubmit={(event) => link(event, dossier)}>
          <fieldset className="digital-fields" disabled={busy}>
            <legend>Vincular um registro recente</legend>
            <label>Registro local<select name="source" required defaultValue="">
              <option value="" disabled>Selecione uma fonte</option>
              {dossier.available.map((item, index) =>
                <option key={item.method + item.id} value={index}>{observationLabel(item)} · {item.id.slice(0, 8)}</option>)}
            </select></label>
            <label>Interpretação declarada<select name="direction">
              {Object.entries(directions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label className="checkbox"><input type="checkbox" name="accepted" required />Autorizo este vínculo local</label>
            <button className="button secondary">Vincular registro</button>
          </fieldset>
        </form>}
        <h4>Próxima atividade</h4>
        <p>{dossier.next_activity}</p>
        {dossier.node.kind !== 'macrodominio' && <PersonalPlanner key={dossier.node.id + dossier.links.map((entry) => entry.id + entry.direction).join()} nodeId={dossier.node.id} />}
        </>}
      </>}
    </div>
  </section>
}


function LinkedProtocols({ protocols }: { protocols: Dossier['study']['protocols'] }) {
  return <ul>{protocols.map((protocol) => <li key={protocol.id}>
    <a href={assessmentProtocolHref(protocol.scope, protocol.id)}>{protocol.title}</a>
    {' · '}{resultKinds[protocol.result_kind]} · {protocol.minutes} min · Nível de acesso {protocol.level}
    {protocol.matched_outputs?.length ? <div className="observation-meta">
      Campos descritivos da mesma atividade{' · '}{protocol.matched_outputs.map((output) => output.label).join(' · ')}
    </div> : null}
  </li>)}</ul>
}

function DirectionDetails({ label, group }: { label: string; group: DirectionSummary }) {
  return <div className="observation-meta">
    {label} · {group.records} {group.records === 1 ? 'registro' : 'registros'}
    {' · '}{group.methods.map(method => methods[method] ?? method).join(', ')}
    {group.contexts.length > 0 && <> · {group.contexts.map(observationContext).join(', ')}</>}
    {group.missing_context > 0 && <> · Contexto indisponível em {group.missing_context} {group.missing_context === 1 ? 'registro' : 'registros'}</>}
  </div>
}

function PerspectiveView({ dossier, perspective, label, reportScope }: {
  dossier: Dossier; perspective: Perspective; label: (id: string) => string; reportScope?: string
}) {
  const records = dossier.atlas_evidence
  const distinctRecords = records.source_groups.reduce((total, group) => total + group.records, 0)
  const study = dossier.study
  const observationRow = (entry: AtlasObservation) => <li key={entry.link_id}>
    <div className="observation-kind">{resultKinds[entry.result_kind]}</div>
    <a href={atlasHref(entry.node, perspective, reportScope)}>{label(entry.node)}</a> · Revisão {entry.revision}
    <div className="observation-meta">{methods[entry.method]} · {directions[entry.direction]}</div>
    <div className="observation-meta">{observationDateOrigin(entry.method)} <time dateTime={entry.observed_at.slice(0, 10)}>
      {entry.observed_at.slice(0, 10).split('-').reverse().join('/')}</time>
      {' · '}{observationContext(entry.context)}</div>
    {entry.recorded_protocol && <div className="observation-meta">
      {entry.recorded_protocol.title} · Método previsto no roteiro {planningMethods[entry.recorded_protocol.method]}
    </div>}
    {perspective === 'temporal' && <div className="observation-meta">{observationVersions(entry)}</div>}
  </li>
  const empty = <p>Sem vínculos vigentes nesta edição e nos indicadores diretamente associados.</p>
  const groups = [...Object.keys(contexts), 'ausente']
  return <section className="panel atlas-perspective" aria-label={perspectives[perspective]}>
    <h4>{perspectives[perspective]}</h4>
    {perspective === 'estrutural' && <>
      {dossier.node.definition && <p>{dossier.node.definition}</p>}
      {dossier.node.kind === 'indicador' && dossier.node.operationalization && <dl>
        <dt>Como observar</dt><dd>{dossier.node.operationalization}</dd>
      </dl>}
      <p>Tipo no catálogo {dossier.node.kind}. As relações indicam hierarquia, associação, sobreposição ou operacionalização candidata.</p>
      {study.related.length ? <ul>{study.related.map(({ node, predicate, direction }) =>
        <li key={node.id + predicate + direction}><a href={atlasHref(node.id, perspective, reportScope)}>{node.label}</a>
          {' · '}{relationshipLabels[predicate] ?? predicate} · {direction === 'entrada' ? 'Recebida' : 'Declarada'}</li>)}</ul>
        : <p>Sem relações estruturais disponíveis nesta edição.</p>}
    </>}
    {perspective === 'processual' && <>
      {study.protocols.length ? <LinkedProtocols protocols={study.protocols} />
        : <p>Sem protocolos ligados diretamente a este registro.</p>}
      {study.indicators.length > 0 && <ul className="observation-list">
        {study.indicators.map((item) => <li key={item.id}>
          <a href={atlasHref(item.id, perspective, reportScope)}>{item.label}</a>
          {item.operation && <p>{item.operation}</p>}
          {item.guide && <details>
            <summary>Condições de observação</summary>
            <dl>
              <dt>Método</dt><dd>{item.guide.method}</dd>
              <dt>Contexto</dt><dd>{item.guide.context}</dd>
              <dt>Janela de observação</dt><dd>{item.guide.window}</dd>
              <dt>Limitações</dt><dd>{item.guide.limitation}</dd>
            </dl>
          </details>}
        </li>)}
      </ul>}
    </>}
    {perspective === 'comportamental' && <>
      <p>Registros autorizados por tipo de resultado. A existência de um registro não estabelece precisão psicométrica.</p>
      {records.observations.length ? <ul className="observation-list">{records.observations.map(observationRow)}</ul> : empty}
      {(dossier.graph.evaluated_psychometrically)
        ? <p>Avaliação psicométrica autorizada registrada.</p> : <p>Avaliação psicométrica autorizada indisponível.</p>}
    </>}
    {perspective === 'contextual' && <>
      <p>{records.missing_context} vínculos com contexto indisponível.</p>
      {records.observations.length ? groups.map((group) => {
        const entries = records.observations.filter((row) => (row.context ?? 'ausente') === group)
        return entries.length ? <details key={group}><summary>{contexts[group] ?? 'Contexto indisponível'} · {entries.length}</summary>
          <ul className="observation-list">{entries.map(observationRow)}</ul></details> : null
      }) : empty}
      {study.indicators.filter((item) => item.guide).map((item) => <p key={item.id}>{item.label} · {item.guide?.context}</p>)}
    </>}
    {perspective === 'temporal' && <>
      <p>Cronologia pelas datas disponíveis em cada fonte. Uma entrada salva hoje pode descrever um episódio anterior.</p>
      {records.observations.length > 0
        ? <Timeline key={dossier.node.id} entries={records.observations} row={observationRow} />
        : empty}
      {study.indicators.filter((item) => item.guide).map((item) => <p key={item.id}>{item.label} · {item.guide?.window}</p>)}
    </>}
    {perspective === 'integrativa' && <>
      <p>{records.supporting} {records.supporting === 1 ? 'vínculo relacionado' : 'vínculos relacionados'}
        {' · '}{records.contrary} {records.contrary === 1 ? 'contrário' : 'contrários'}
        {' · '}{records.inconclusive} {records.inconclusive === 1 ? 'inconclusivo' : 'inconclusivos'}.</p>
      {distinctRecords < records.observations.length && <p>
        {records.observations.length} vínculos em {distinctRecords} {distinctRecords === 1 ? 'registro distinto' : 'registros distintos'}.
      </p>}
      {records.declared_agreement.length ? <ul>{records.declared_agreement.map((group) => <li key={group.node + group.revision}>
        <a href={atlasHref(group.node, 'comportamental', reportScope)}>{label(group.node)}</a> · {group.distinct_sources} registros distintos com relação declarada na revisão {group.revision}
        {' · '}{group.methods} tipos de registro
        {group.contexts && <p className="observation-meta">
          Contextos declarados · {group.contexts.map(observationContext).join(', ') || 'indisponíveis'}
          {!!group.missing_context && <> · {group.missing_context} {group.missing_context === 1 ? 'registro' : 'registros'} sem contexto</>}
        </p>}
      </li>)}</ul> : <p>Sem convergência declarada entre registros distintos para a mesma revisão do catálogo.</p>}
      {records.declared_disagreement.length > 0 && <details>
        <summary>Registros com direções opostas</summary>
        <p>As direções foram declaradas para a mesma característica ou indicador e revisão. Consulte os contextos e tipos de registro antes de interpretar as diferenças.</p>
        <ul className="observation-list">{records.declared_disagreement.map(group => <li key={group.node + group.revision}>
          <a href={atlasHref(group.node, 'contextual', reportScope)}>{label(group.node)}</a> · Revisão {group.revision}
          <DirectionDetails label="Relação declarada" group={group.related} />
          <DirectionDetails label="Contrária na opinião do participante" group={group.contrary} />
        </li>)}</ul>
      </details>}
      {records.source_groups.length > 0 && <details>
        <summary>Métodos e possível origem comum</summary>
        <ul>{records.source_groups.map(({ method, records: count, result_kinds }) =>
          <li key={method}>
            <span>{methods[method]} · {count} {count === 1 ? 'registro distinto' : 'registros distintos'}</span>
            {method === 'caderno' && result_kinds && <ul>
              {Object.entries(result_kinds).map(([kind, subtotal]) =>
                <li key={kind}>{resultKinds[kind] ?? kind} · {subtotal}</li>)}
            </ul>}
          </li>)}</ul>
        <p>Registros do mesmo tipo podem compartilhar influências. Tipos diferentes também podem partir da mesma pessoa, situação ou instrumento.</p>
        <p>Independência das fontes ainda não estabelecida. A confirmação de uma característica exige evidências de medição apropriadas.</p>
      </details>}
      {!study.indicators.length && <p>Lacuna de catálogo · operacionalização direta indisponível.</p>}
      {!records.observations.length && empty}
    </>}
  </section>
}

function Timeline({ entries, row }: { entries: AtlasObservation[]; row: (entry: AtlasObservation) => ReactElement }) {
  const [method, setMethod] = useState('')
  const [context, setContext] = useState('')
  const [resultKind, setResultKind] = useState('')
  const [protocol, setProtocol] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const invalidPeriod = Boolean(startDate && endDate && startDate > endDate)
  const storedKinds = new Set(entries.map((entry) => entry.result_kind))
  const kinds = Object.entries(resultKinds).filter(([kind]) => storedKinds.has(kind))
  const kindFilter = kinds.length > 1 && storedKinds.has(resultKind) ? resultKind : ''
  const protocolKey = (entry: AtlasObservation) => entry.recorded_protocol?.id
    ? JSON.stringify([entry.recorded_protocol.id, entry.activity_version, entry.protocol_guide_version]) : 'ausente'
  const protocols = new Map(entries.map((entry) => [
    protocolKey(entry), entry.recorded_protocol?.id
      ? `${entry.recorded_protocol.title} · ${observationVersions(entry)}` : 'Protocolo identificado indisponível',
  ]))
  const protocolFilter = protocols.size > 1 && protocols.has(protocol) ? protocol : ''
  const visible = (invalidPeriod ? [] : entries)
    .filter((entry) => {
      const day = entry.observed_at.slice(0, 10)
      return (!method || entry.method === method) && (!context || (entry.context ?? 'ausente') === context)
        && (!kindFilter || entry.result_kind === kindFilter)
        && (!protocolFilter || protocolKey(entry) === protocolFilter)
        && (!startDate || day >= startDate) && (!endDate || day <= endDate)
    })
    .sort((a, b) => a.observed_at.localeCompare(b.observed_at))
  const months = new Map<string, number>()
  let maxLinksInMonth = 1
  for (const entry of visible) {
    const month = entry.observed_at.slice(0, 7)
    const count = (months.get(month) ?? 0) + 1
    months.set(month, count)
    maxLinksInMonth = Math.max(maxLinksInMonth, count)
  }
  return <>
    <fieldset className="digital-fields">
      <legend>Filtros da cronologia</legend>
      <label>Método do registro<select value={method} onChange={(event) => setMethod(event.target.value)}>
        <option value="">Todos os métodos</option>
        {Object.entries(methods).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
      </select></label>
      {kinds.length > 1 && <label>Tipo de resultado<select value={kindFilter}
        onChange={(event) => setResultKind(event.target.value)}>
        <option value="">Todos os tipos</option>
        {kinds.map(([kind, title]) => <option key={kind} value={kind}>{title}</option>)}
      </select></label>}
      {protocols.size > 1 && <label>Protocolo e edição<select value={protocolFilter}
        onChange={(event) => setProtocol(event.target.value)}>
        <option value="">Todos os protocolos</option>
        {[...protocols].map(([key, title]) => <option key={key} value={key}>{title}</option>)}
      </select></label>}
      <label>Contexto do registro<select value={context} onChange={(event) => setContext(event.target.value)}>
        <option value="">Todos os contextos</option>
        {Object.entries(contexts).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
        <option value="ausente">Contexto indisponível</option>
      </select></label>
      <label>Data inicial<input type="date" value={startDate} aria-invalid={invalidPeriod}
        onChange={(event) => setStartDate(event.target.value)} /></label>
      <label>Data final<input type="date" value={endDate} aria-invalid={invalidPeriod}
        onChange={(event) => setEndDate(event.target.value)} /></label>
    </fieldset>
    <p role="status">{visible.length} de {entries.length} vínculos exibidos.</p>
    {months.size > 1 && <details>
      <summary>Vínculos exibidos por mês</summary>
      <p>A contagem usa as datas disponíveis. Um registro pode ter mais de um vínculo.</p>
      <ul className="timeline-months">{[...months].map(([month, count]) => <li key={month}>
        <time dateTime={month}>{month.split('-').reverse().join('/')}</time>
        <meter aria-hidden="true" min={0} max={maxLinksInMonth} value={count} />
        <span>{count} {count === 1 ? 'vínculo' : 'vínculos'}</span>
      </li>)}</ul>
    </details>}
    {invalidPeriod ? <p role="alert">A data inicial deve ser anterior ou igual à data final.</p>
      : visible.length ? <ol className="observation-list timeline">{visible.map(row)}</ol>
      : <p>Sem vínculos para a combinação de filtros.</p>}
    <p>O acompanhamento longitudinal depende de observações com protocolo, revisão, contexto e janela compatíveis. A cronologia documenta as condições de cada registro.</p>
  </>
}

const coverageLabels: Record<string, string> = {
  catalogada: 'Catalogada', operacionalizada: 'Com operacionalização candidata',
  observada: 'Com observação vinculada', evidencias_contraditorias: 'Direções declaradas opostas no mesmo nó e revisão',
  evidencia_insuficiente_para_inferencia: 'Evidência insuficiente para inferência psicológica',
}

const relationshipLabels: Record<string, string> = {
  parte_de: 'Parte de', sobrepoe: 'Sobreposição candidata', relacionado: 'Associação catalogada',
  equivalencia_candidata: 'Equivalência candidata', operacionaliza: 'Operacionalização candidata',
  cita: 'Cita a fonte', adaptacao_em_curadoria: 'Adaptação em curadoria', propoe_metodo: 'Método proposto', propoe_contexto: 'Contexto proposto',
  propoe_janela: 'Janela proposta', instrumento_candidato: 'Instrumento candidato',
  protocolo_observa: 'Protocolo registra', protocolo_campo_descritivo: 'Campo descritivo do protocolo',
  usa_metodo: 'Usa o método', registrada_por: 'Método de registro',
  registrada_em: 'Data de registro', contexto_declarado: 'Contexto declarado', ...directions,
}

function ScientificGraph({ graph, navigate, classLabels }: { graph: Graph; navigate: (id: string) => void; classLabels: Record<string, string> }) {
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(12)
  const types = [...new Set(graph.edges.map((edge) => edge.relation))].sort()
  const edges = graph.edges.filter((edge) => !filter || edge.relation === filter)
  const endpoint = (key: string) => {
    const entry = graph.nodes[key]
    if (!entry) return key
    if (key.startsWith('hio:') && key !== graph.root && entry.reference) {
      const id = entry.reference
      return <button type="button" onClick={() => navigate(id)}>{entry.label}</button>
    }
    if (entry.reference?.startsWith('https://')) {
      return <a href={entry.reference} target="_blank" rel="noreferrer">{entry.label}</a>
    }
    return entry.label
  }
  const scientificClass = graph.nodes[graph.root]?.scientific_class
  return <details className="panel scientific-graph">
    <summary>Grafo científico da característica</summary>
    {scientificClass && <p>Classe científica · {classLabels[scientificClass]}.</p>}
    <p>{graph.coverage.map((status) => coverageLabels[status] ?? status).join(' · ')}.</p>
    <p>{graph.evaluated_psychometrically ? 'Avaliação psicométrica autorizada registrada' : 'Avaliação psicométrica autorizada indisponível'}.</p>
    <p>Ontologia {graph.ontology_release} · Grafo {graph.version} · {graph.edges.length} relações documentadas.
      Relações catalogadas orientam a navegação e a investigação. A aplicação instrumental segue revisão específica.</p>
    <label>Tipo de relação<select value={filter} onChange={(event) => { setFilter(event.target.value); setLimit(12) }}>
      <option value="">Todas as relações</option>
      {types.map((type) => <option key={type} value={type}>{relationshipLabels[type] ?? type}</option>)}
    </select></label>
    <ul>{edges.slice(0, limit).map((edge) => <li key={edge.from + edge.to + edge.relation}>
      {endpoint(edge.from)} · {relationshipLabels[edge.relation] ?? edge.relation} · {endpoint(edge.to)}
      <small> · Proveniência {edge.provenance.join(', ')}</small>
    </li>)}</ul>
    {edges.length > limit && <button className="button secondary" type="button"
      onClick={() => setLimit((current) => current + 12)}>Mostrar mais relações</button>}
  </details>
}


export interface ParsedConsolidatedSnapshot {
  schema: string
  generated_at: string | null
  master_sha256: string
  table_counts: ConsolidatedTableCount[]
  integrity_hygiene: ConsolidatedIntegrityHygiene
  domains: ConsolidatedDomainManifest[]
}

export interface SnapshotPairDomainDiff {
  domain_key: string
  phase_code: string
  label: string
  status: 'unchanged' | 'modified' | 'added' | 'removed'
  domain_sha256_a: string | null
  domain_sha256_b: string | null
  source_audit_sha256_changed: boolean
  record_count_a: number | null
  record_count_b: number | null
  record_count_delta: number
  evidence_link_count_a: number | null
  evidence_link_count_b: number | null
  evidence_link_count_delta: number
  revoked_or_inactive_count_a: number | null
  revoked_or_inactive_count_b: number | null
  revoked_or_inactive_count_delta: number
}

export interface SnapshotPairTableDiff {
  table_name: string
  row_count_a: number | null
  row_count_b: number | null
  row_delta: number
  changed: boolean
}

export interface SnapshotPairHygieneDiff {
  active_consent_events_delta: number
  revoked_consent_events_delta: number
  evidence_links_total_delta: number
  orphan_evidence_links_delta: number
  privacy_guards_intact_a: boolean
  privacy_guards_intact_b: boolean
  changed: boolean
}

export interface SnapshotPairComparisonResult {
  snapshot_a_schema: string
  snapshot_b_schema: string
  snapshot_a_generated_at: string | null
  snapshot_b_generated_at: string | null
  snapshot_a_master_sha256: string
  snapshot_b_master_sha256: string
  master_sha256_identical: boolean
  privacy_guards_intact_a: boolean
  privacy_guards_intact_b: boolean
  domains_unchanged_count: number
  domains_modified_count: number
  domains_added_count: number
  domains_removed_count: number
  tables_unchanged_count: number
  tables_modified_count: number
  domain_diffs: SnapshotPairDomainDiff[]
  table_diffs: SnapshotPairTableDiff[]
  hygiene_diff: SnapshotPairHygieneDiff
  abstention: string
}

const CONSOLIDATED_API_SCHEMA = 'hirs-ultra.evidence.consolidated-dossier/v1'
const CONSOLIDATED_UI_SCHEMA = 'hirs-ultra.analysis.consolidated-dossier/v1'

export function parseConsolidatedDossierSnapshot(raw: unknown, label: string): ParsedConsolidatedSnapshot {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${label}: esperado um objeto JSON de dossiê consolidado.`)
  }
  const obj = raw as Record<string, unknown>
  const schema = typeof obj.schema === 'string' ? obj.schema : ''
  const provenance =
    obj.provenance && typeof obj.provenance === 'object' && !Array.isArray(obj.provenance)
      ? (obj.provenance as Record<string, unknown>)
      : null

  if (schema === CONSOLIDATED_API_SCHEMA) {
    // OK
  } else if (schema === CONSOLIDATED_UI_SCHEMA) {
    if (provenance && typeof provenance.source_schema === 'string' && provenance.source_schema !== CONSOLIDATED_API_SCHEMA) {
      throw new Error(`${label}: provenance.source_schema inválido (${provenance.source_schema}).`)
    }
  } else {
    throw new Error(`${label}: esquema não suportado ("${schema || 'ausente'}"). Use JSON da API ou exportado pela interface.`)
  }

  const rawMaster =
    typeof obj.master_sha256 === 'string' && obj.master_sha256.trim()
      ? obj.master_sha256.trim()
      : provenance && typeof provenance.master_sha256 === 'string' && provenance.master_sha256.trim()
        ? provenance.master_sha256.trim()
        : ''
  if (!rawMaster) {
    throw new Error(`${label}: campo master_sha256 ausente.`)
  }

  const generatedAt =
    typeof obj.generated_at === 'string'
      ? obj.generated_at
      : provenance && typeof provenance.generated_at === 'string'
        ? provenance.generated_at
        : null

  if (!Array.isArray(obj.domains) || !Array.isArray(obj.table_counts)) {
    throw new Error(`${label}: campos domains e table_counts devem ser listas.`)
  }
  if (!obj.integrity_hygiene || typeof obj.integrity_hygiene !== 'object' || Array.isArray(obj.integrity_hygiene)) {
    throw new Error(`${label}: campo integrity_hygiene ausente.`)
  }

  return {
    schema,
    generated_at: generatedAt,
    master_sha256: rawMaster,
    table_counts: obj.table_counts as ConsolidatedTableCount[],
    integrity_hygiene: obj.integrity_hygiene as ConsolidatedIntegrityHygiene,
    domains: obj.domains as ConsolidatedDomainManifest[],
  }
}

export function compareConsolidatedDossierSnapshots(
  rawA: unknown,
  rawB: unknown,
): SnapshotPairComparisonResult {
  const snapA = parseConsolidatedDossierSnapshot(rawA, 'Snapshot A')
  const snapB = parseConsolidatedDossierSnapshot(rawB, 'Snapshot B')

  const mapA = new Map<string, ConsolidatedDomainManifest>()
  for (const d of snapA.domains) {
    if (!mapA.has(d.domain_key)) mapA.set(d.domain_key, d)
  }
  const mapB = new Map<string, ConsolidatedDomainManifest>()
  for (const d of snapB.domains) {
    if (!mapB.has(d.domain_key)) mapB.set(d.domain_key, d)
  }

  const allDomainKeys = Array.from(new Set([...mapA.keys(), ...mapB.keys()])).sort()
  const domainDiffs: SnapshotPairDomainDiff[] = []
  let domainsUnchanged = 0
  let domainsModified = 0
  let domainsAdded = 0
  let domainsRemoved = 0

  for (const key of allDomainKeys) {
    const a = mapA.get(key)
    const b = mapB.get(key)
    if (a && b) {
      const recDelta = b.record_count - a.record_count
      const linkDelta = b.evidence_link_count - a.evidence_link_count
      const revDelta = b.revoked_or_inactive_count - a.revoked_or_inactive_count
      const auditChanged = (a.source_audit_sha256 ?? null) !== (b.source_audit_sha256 ?? null)
      const shaMatches = a.domain_sha256 === b.domain_sha256
      const status =
        shaMatches && recDelta === 0 && linkDelta === 0 && revDelta === 0 && !auditChanged
          ? 'unchanged'
          : 'modified'
      if (status === 'unchanged') domainsUnchanged += 1
      else domainsModified += 1
      domainDiffs.push({
        domain_key: key,
        phase_code: b.phase_code,
        label: b.label,
        status,
        domain_sha256_a: a.domain_sha256,
        domain_sha256_b: b.domain_sha256,
        source_audit_sha256_changed: auditChanged,
        record_count_a: a.record_count,
        record_count_b: b.record_count,
        record_count_delta: recDelta,
        evidence_link_count_a: a.evidence_link_count,
        evidence_link_count_b: b.evidence_link_count,
        evidence_link_count_delta: linkDelta,
        revoked_or_inactive_count_a: a.revoked_or_inactive_count,
        revoked_or_inactive_count_b: b.revoked_or_inactive_count,
        revoked_or_inactive_count_delta: revDelta,
      })
    } else if (b) {
      domainsAdded += 1
      domainDiffs.push({
        domain_key: key,
        phase_code: b.phase_code,
        label: b.label,
        status: 'added',
        domain_sha256_a: null,
        domain_sha256_b: b.domain_sha256,
        source_audit_sha256_changed: (b.source_audit_sha256 ?? null) !== null,
        record_count_a: null,
        record_count_b: b.record_count,
        record_count_delta: b.record_count,
        evidence_link_count_a: null,
        evidence_link_count_b: b.evidence_link_count,
        evidence_link_count_delta: b.evidence_link_count,
        revoked_or_inactive_count_a: null,
        revoked_or_inactive_count_b: b.revoked_or_inactive_count,
        revoked_or_inactive_count_delta: b.revoked_or_inactive_count,
      })
    } else if (a) {
      domainsRemoved += 1
      domainDiffs.push({
        domain_key: key,
        phase_code: a.phase_code,
        label: a.label,
        status: 'removed',
        domain_sha256_a: a.domain_sha256,
        domain_sha256_b: null,
        source_audit_sha256_changed: (a.source_audit_sha256 ?? null) !== null,
        record_count_a: a.record_count,
        record_count_b: null,
        record_count_delta: -a.record_count,
        evidence_link_count_a: a.evidence_link_count,
        evidence_link_count_b: null,
        evidence_link_count_delta: -a.evidence_link_count,
        revoked_or_inactive_count_a: a.revoked_or_inactive_count,
        revoked_or_inactive_count_b: null,
        revoked_or_inactive_count_delta: -a.revoked_or_inactive_count,
      })
    }
  }

  const tablesA = new Map<string, number>()
  for (const t of snapA.table_counts) tablesA.set(t.table_name, t.row_count)
  const tablesB = new Map<string, number>()
  for (const t of snapB.table_counts) tablesB.set(t.table_name, t.row_count)
  const allTables = Array.from(new Set([...tablesA.keys(), ...tablesB.keys()])).sort()
  const tableDiffs: SnapshotPairTableDiff[] = []
  let tablesUnchanged = 0
  let tablesModified = 0

  for (const tableName of allTables) {
    const ra = tablesA.has(tableName) ? (tablesA.get(tableName) ?? null) : null
    const rb = tablesB.has(tableName) ? (tablesB.get(tableName) ?? null) : null
    const delta = (rb ?? 0) - (ra ?? 0)
    const changed = ra !== rb
    if (changed) tablesModified += 1
    else tablesUnchanged += 1
    tableDiffs.push({
      table_name: tableName,
      row_count_a: ra,
      row_count_b: rb,
      row_delta: delta,
      changed,
    })
  }

  const ha = snapA.integrity_hygiene
  const hb = snapB.integrity_hygiene
  const privacyA = !ha.personal_entries_narrative_exposed && !ha.personal_profile_alias_exposed
  const privacyB = !hb.personal_entries_narrative_exposed && !hb.personal_profile_alias_exposed
  const hygieneDiff: SnapshotPairHygieneDiff = {
    active_consent_events_delta: hb.active_consent_events - ha.active_consent_events,
    revoked_consent_events_delta: hb.revoked_consent_events - ha.revoked_consent_events,
    evidence_links_total_delta: hb.evidence_links_total - ha.evidence_links_total,
    orphan_evidence_links_delta: hb.orphan_evidence_links_count - ha.orphan_evidence_links_count,
    privacy_guards_intact_a: privacyA,
    privacy_guards_intact_b: privacyB,
    changed:
      ha.active_consent_events !== hb.active_consent_events ||
      ha.revoked_consent_events !== hb.revoked_consent_events ||
      ha.evidence_links_total !== hb.evidence_links_total ||
      ha.orphan_evidence_links_count !== hb.orphan_evidence_links_count ||
      privacyA !== privacyB,
  }

  return {
    snapshot_a_schema: snapA.schema,
    snapshot_b_schema: snapB.schema,
    snapshot_a_generated_at: snapA.generated_at,
    snapshot_b_generated_at: snapB.generated_at,
    snapshot_a_master_sha256: snapA.master_sha256,
    snapshot_b_master_sha256: snapB.master_sha256,
    master_sha256_identical: snapA.master_sha256 === snapB.master_sha256,
    privacy_guards_intact_a: privacyA,
    privacy_guards_intact_b: privacyB,
    domains_unchanged_count: domainsUnchanged,
    domains_modified_count: domainsModified,
    domains_added_count: domainsAdded,
    domains_removed_count: domainsRemoved,
    tables_unchanged_count: tablesUnchanged,
    tables_modified_count: tablesModified,
    domain_diffs: domainDiffs,
    table_diffs: tableDiffs,
    hygiene_diff: hygieneDiff,
    abstention:
      'Comparação estritamente descritiva entre dois snapshots exportados (B − A) executada localmente no navegador, sem escrita no banco e sem inferência conjunta. Para recálculo criptográfico independente de cada SHA-256 fora do servidor, utilize o verificador offline Python (scripts/verify_consolidated_dossier.py).',
  }
}

export type StructuralIntegrityCategory =
  | 'referential'
  | 'temporal'
  | 'schema_version'
  | 'privacy_hygiene'

export type StructuralIntegrityStatus = 'ok' | 'finding' | 'not_applicable'

export type StructuralIntegrityCheck = {
  check_key: string
  category: StructuralIntegrityCategory
  label: string
  tables_inspected: string[]
  status: StructuralIntegrityStatus
  inspected_count: number
  finding_count: number
  detail: string
}

export type VersionDiversitySummary = {
  table_name: string
  column_name: string
  row_count: number
  distinct_versions_count: number
  versions: string[]
}

export type StructuralIntegrityAudit = {
  version: string
  schema: string
  ontology_release: string
  generated_at: string
  tables_covered_count: number
  tables_covered: string[]
  total_checks: number
  checks_ok: number
  checks_with_findings: number
  checks_not_applicable: number
  total_findings_count: number
  personal_entries_narrative_read: boolean
  personal_profile_alias_read: boolean
  checks: StructuralIntegrityCheck[]
  version_diversity: VersionDiversitySummary[]
  structural_integrity_sha256: string
  abstention: string
}

export function fetchStructuralIntegrityAudit(signal?: AbortSignal) {
  return api<StructuralIntegrityAudit>('/personal/evidence/structural-integrity-audit', { signal })
}

export type AtlasNodeCoverageStatus = 'com_vinculos' | 'sem_vinculos'

export type AtlasDomainCoverageSummary = {
  total_atlas_perspectives: number
  perspectives_with_links: number
  perspectives_without_links: number
  total_atlas_nodes: number
  nodes_with_links: number
  nodes_without_links: number
  total_evidence_links: number
  distinct_source_methods_linked: number
  consolidated_domains_total: number
  consolidated_domains_with_records: number
}

export type AtlasPerspectiveCoverage = {
  perspective_key: string
  perspective_label: string
  total_nodes: number
  nodes_with_links: number
  nodes_without_links: number
  evidence_link_count: number
  distinct_methods: string[]
  related_domain_codes: string[]
}

export type AtlasNodeCoverage = {
  node_id: string
  node_label: string
  perspective_key: string
  evidence_link_count: number
  distinct_methods: string[]
  has_links: boolean
  coverage_status: AtlasNodeCoverageStatus
}

export type AtlasDomainBridgeEntry = {
  phase_code: string
  domain_key: string
  section_anchor: string
  record_count: number
  evidence_link_count: number
  covered_perspectives: string[]
}

export type AtlasCoveragePrivacyHygiene = {
  personal_entries_narrative_read: boolean
  personal_profile_alias_read: boolean
}

export type AtlasDomainCoverage = {
  version: string
  schema: string
  ontology_release: string
  generated_at: string
  consent_version: string
  consent_accepted_at: string
  summary: AtlasDomainCoverageSummary
  perspectives: AtlasPerspectiveCoverage[]
  nodes: AtlasNodeCoverage[]
  domain_bridge: AtlasDomainBridgeEntry[]
  privacy_hygiene: AtlasCoveragePrivacyHygiene
  atlas_coverage_sha256: string
  abstention: string
}

export function fetchAtlasDomainCoverage(signal?: AbortSignal) {
  return api<AtlasDomainCoverage>('/personal/evidence/atlas-domain-coverage', { signal })
}


export type ArchivalComponentDigest = {
  component_key: string
  phase_code: string
  sha256: string
}

export type ArchivalPrivacyGuarantees = {
  personal_entries_narrative_read: boolean
  personal_profile_alias_read: boolean
  redacted_fields: string[]
}

export type ArchivalDossierManifest = {
  version: string
  schema: string
  ontology_release: string
  generated_at: string
  total_domains: number
  populated_domains: number
  empty_domains: number
  total_tables: number
  master_sha256: string
  component_digests: ArchivalComponentDigest[]
  table_counts: ConsolidatedTableCount[]
  integrity_hygiene: ConsolidatedIntegrityHygiene
  domains: ConsolidatedDomainManifest[]
  privacy_guarantees: ArchivalPrivacyGuarantees
  manifest_sha256: string
  abstention: string
}

export function fetchArchivalDossierManifest(signal?: AbortSignal) {
  return api<ArchivalDossierManifest>('/personal/evidence/archival-dossier-manifest', { signal })
}

function escapeArchivalHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function buildPrintableArchivalHtml(manifest: ArchivalDossierManifest, exportedAt: string): string {
  const esc = escapeArchivalHtml
  const compRows = manifest.component_digests
    .map(
      (c) =>
        `<tr><td><code>${esc(c.component_key)}</code></td><td>${esc(c.phase_code)}</td><td><code>${esc(c.sha256)}</code></td></tr>`,
    )
    .join('')
  const domainRows = manifest.domains
    .map(
      (d) =>
        `<tr><td>${esc(d.phase_code)}</td><td><code>${esc(d.domain_key)}</code><div class="sub">${esc(d.label)}</div></td><td>${esc(d.record_count)}</td><td>${esc(d.evidence_link_count)}</td><td><code>${esc(d.domain_sha256)}</code></td></tr>`,
    )
    .join('')
  const tableRows = manifest.table_counts
    .map((t) => `<tr><td><code>${esc(t.table_name)}</code></td><td>${esc(t.row_count)}</td></tr>`)
    .join('')
  const privacyOk =
    !manifest.privacy_guarantees.personal_entries_narrative_read &&
    !manifest.privacy_guarantees.personal_profile_alias_read

  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>HIRS Ultra — Relatório Arquivável Descritivo Offline</title>',
    '<style>',
    'body{font-family:system-ui,-apple-system,Segoe UI,Roboto,DejaVu Sans,sans-serif;color:#111827;background:#ffffff;margin:24px;line-height:1.45;}',
    'h1,h2{color:#0f172a;margin:0 0 8px 0;}',
    'h2{margin-top:20px;font-size:1.1rem;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}',
    'table{width:100%;border-collapse:collapse;margin-top:8px;font-size:0.86rem;}',
    'th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;word-break:break-word;}',
    'th{background:#f8fafc;}',
    'code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.8rem;word-break:break-all;}',
    '.sub{color:#475569;font-size:0.8rem;}',
    '.abstention{margin-top:20px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:0.86rem;}',
    '@media print{body{margin:12mm;} section{break-inside:avoid;}}',
    '</style>',
    '</head>',
    '<body>',
    '<header>',
    '<h1>HIRS Ultra — Relatório Arquivável Descritivo Offline (HIAE)</h1>',
    `<p class="sub">Exportado em ${esc(exportedAt)} | Ontologia ${esc(manifest.ontology_release)} | Esquema <code>${esc(manifest.schema)}</code> v${esc(manifest.version)}</p>`,
    '</header>',
    '<section>',
    '<h2>Resumo do manifesto SHA-256</h2>',
    '<table><tbody>',
    `<tr><th>Manifesto SHA-256</th><td><code>${esc(manifest.manifest_sha256)}</code></td></tr>`,
    `<tr><th>Master SHA-256</th><td><code>${esc(manifest.master_sha256)}</code></td></tr>`,
    `<tr><th>Gerado pelo servidor em</th><td>${esc(manifest.generated_at)}</td></tr>`,
    `<tr><th>Domínios no manifesto</th><td>${esc(manifest.total_domains)} (${esc(manifest.populated_domains)} populados / ${esc(manifest.empty_domains)} vazios)</td></tr>`,
    `<tr><th>Tabelas SQLCipher</th><td>${esc(manifest.total_tables)}</td></tr>`,
    `<tr><th>Salvaguardas de privacidade</th><td>${privacyOk ? 'Íntegras (personal_entries.narrative e personal_profile.alias nunca lidos)' : 'ATENÇÃO: revisão necessária'}</td></tr>`,
    `<tr><th>Campos redigidos</th><td><code>${esc(manifest.privacy_guarantees.redacted_fields.join(', '))}</code></td></tr>`,
    '</tbody></table>',
    '</section>',
    '<section>',
    `<h2>Digests de componentes (${esc(manifest.component_digests.length)})</h2>`,
    '<table><thead><tr><th>Componente</th><th>Fase</th><th>SHA-256</th></tr></thead>',
    `<tbody>${compRows}</tbody></table>`,
    '</section>',
    '<section>',
    `<h2>Domínios consolidados (${esc(manifest.domains.length)})</h2>`,
    '<table><thead><tr><th>Fase</th><th>Domínio</th><th>Registros</th><th>Vínculos</th><th>SHA-256 do domínio</th></tr></thead>',
    `<tbody>${domainRows}</tbody></table>`,
    '</section>',
    '<section>',
    `<h2>Contagens das tabelas SQLCipher (${esc(manifest.table_counts.length)})</h2>`,
    '<table><thead><tr><th>Tabela</th><th>Linhas</th></tr></thead>',
    `<tbody>${tableRows}</tbody></table>`,
    '</section>',
    `<section class="abstention"><strong>Abstenção científica explícita:</strong> ${esc(manifest.abstention)}</section>`,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}


// === HIDE: Verificação offline SHA-256 via WebCrypto e comparador descritivo local (A vs B) ===

const HIDE_CONSOLIDATED_API_SCHEMA = 'hirs-ultra.evidence.consolidated-dossier/v1'
const HIDE_CONSOLIDATED_UI_SCHEMA = 'hirs-ultra.analysis.consolidated-dossier/v1'
const HIDE_CONSOLIDATED_UI_SNAPSHOT_SCHEMA = 'hirs-ultra.analysis.consolidated-dossier-snapshot/v1'
const HIDE_ARCHIVAL_MANIFEST_SCHEMA = 'hirs-ultra.evidence.archival-dossier-manifest/v1'
const HIDE_ARCHIVAL_BUNDLE_SCHEMA = 'hirs-ultra.analysis.archival-dossier-bundle/v1'
export const SNAPSHOT_DIFF_REPORT_SCHEMA = 'hirs-ultra.analysis.snapshot-diff-report/v1'

const HIDE_ABSTENTION_TEXT =
  'Comparação estritamente descritiva de manifestos de domínio, contagens das 12 tabelas SQLCipher, ' +
  'digests de componentes e higiene referencial entre dois snapshots locais verificados por SHA-256 no navegador. ' +
  'Mantém abstenção explícita de inferência conjunta ou clínica e nunca implica evolução clínica, melhora, ' +
  'piora, escore psicométrico, índice global, confiabilidade, ranking ou diagnóstico.'

export interface LocalSnapshotComponentCheck {
  component_key: string
  phase_code: string
  sha256: string
  valid: boolean
}

export interface LocalSnapshotDomainCheck {
  domain_key: string
  phase_code: string
  label: string
  claimed_domain_sha256: string
  recomputed_domain_sha256: string
  domain_sha256_valid: boolean
  source_audit_sha256: string | null
  record_count: number
  evidence_link_count: number
  revoked_or_inactive_count: number
}

export interface LocalSnapshotVerification {
  snapshot_schema: string
  snapshot_generated_at: string | null
  is_archival_manifest: boolean
  claimed_master_sha256: string
  recomputed_master_sha256: string
  master_sha256_valid: boolean
  claimed_manifest_sha256: string | null
  recomputed_manifest_sha256: string | null
  manifest_sha256_valid: boolean | null
  all_domain_hashes_valid: boolean
  component_digests_valid: boolean | null
  privacy_guards_intact: boolean
  self_integrity_valid: boolean
  domain_count: number
  table_count: number
  domains: LocalSnapshotDomainCheck[]
  table_counts: ConsolidatedTableCount[]
  integrity_hygiene: ConsolidatedIntegrityHygiene
  component_digests: LocalSnapshotComponentCheck[]
}

export interface LocalDomainDiff {
  domain_key: string
  phase_code: string
  label: string
  status: 'unchanged' | 'modified' | 'added' | 'removed'
  domain_sha256_a: string | null
  domain_sha256_b: string | null
  domain_sha256_valid_a: boolean | null
  domain_sha256_valid_b: boolean | null
  source_audit_sha256_changed: boolean
  record_count_a: number | null
  record_count_b: number | null
  record_count_delta: number
  total_items_a: number | null
  total_items_b: number | null
  delta_items: number
  evidence_link_count_a: number | null
  evidence_link_count_b: number | null
  evidence_link_count_delta: number
  revoked_or_inactive_count_a: number | null
  revoked_or_inactive_count_b: number | null
  revoked_or_inactive_count_delta: number
}

export interface LocalTableDiff {
  table_name: string
  row_count_a: number | null
  row_count_b: number | null
  row_delta: number
  delta: number
  changed: boolean
}

export interface LocalComponentDigestDiff {
  component_key: string
  phase_code: string
  status: 'unchanged' | 'modified' | 'added' | 'removed'
  sha256_a: string | null
  sha256_b: string | null
  valid_a: boolean | null
  valid_b: boolean | null
}

export interface LocalSnapshotSummaryMeta {
  schema: string
  snapshot_schema: string
  snapshot_generated_at: string | null
  is_archival_manifest: boolean
  master_sha256: string
  claimed_master_sha256: string
  recomputed_master_sha256: string
  manifest_sha256: string | null
  manifest_sha256_valid: boolean | null
  integrity_verified: boolean
  self_integrity_valid: boolean
  privacy_guards_intact: boolean
  domain_count: number
  table_count: number
}

export interface LocalSnapshotDiffReport {
  schema: string
  descriptive_only: true
  both_self_integrity_valid: boolean
  master_sha256_identical: boolean
  manifest_sha256_identical: boolean | null
  snapshot_a: LocalSnapshotSummaryMeta
  snapshot_b: LocalSnapshotSummaryMeta
  domains_unchanged_count: number
  domains_modified_count: number
  domains_added_count: number
  domains_removed_count: number
  tables_unchanged_count: number
  tables_modified_count: number
  components_unchanged_count: number
  components_modified_count: number
  components_added_count: number
  components_removed_count: number
  domain_diffs: LocalDomainDiff[]
  table_diffs: LocalTableDiff[]
  component_digests_diffs: LocalComponentDigestDiff[]
  hygiene_diff: SnapshotPairHygieneDiff
  abstention: string
}

async function sha256HexUtf8(payload: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function asRecord(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${field}: esperado um objeto JSON.`)
  }
  return value as Record<string, unknown>
}

export async function verifyLocalSnapshotOffline(raw: unknown, label: string): Promise<LocalSnapshotVerification> {
  const root = asRecord(raw, label)
  const schema = typeof root.schema === 'string' ? root.schema : ''
  let obj = root
  let isArchival = false

  if (schema === HIDE_CONSOLIDATED_API_SCHEMA) {
    // OK
  } else if (schema === HIDE_CONSOLIDATED_UI_SCHEMA || schema === HIDE_CONSOLIDATED_UI_SNAPSHOT_SCHEMA) {
    const nested = root.dossier ?? root.snapshot
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      obj = nested as Record<string, unknown>
    }
    const prov = root.provenance
    if (prov && typeof prov === 'object' && !Array.isArray(prov)) {
      const src = (prov as Record<string, unknown>).source_schema
      if (typeof src === 'string' && src !== HIDE_CONSOLIDATED_API_SCHEMA) {
        throw new Error(`${label}: provenance.source_schema inválido (${src}).`)
      }
    }
  } else if (schema === HIDE_ARCHIVAL_MANIFEST_SCHEMA) {
    isArchival = true
  } else if (schema === HIDE_ARCHIVAL_BUNDLE_SCHEMA) {
    isArchival = true
    if (root.manifest !== undefined && root.manifest !== null) {
      obj = asRecord(root.manifest, `${label}.manifest`)
      if (obj.schema !== HIDE_ARCHIVAL_MANIFEST_SCHEMA) {
        throw new Error(`${label}: manifest.schema inválido.`)
      }
    }
  } else {
    throw new Error(
      `${label}: esquema não suportado ("${schema || 'ausente'}"). Use dossiê consolidado (API/UI) ou pacote/manifesto arquivável (HIAE).`,
    )
  }

  const provenance =
    obj.provenance && typeof obj.provenance === 'object' && !Array.isArray(obj.provenance)
      ? (obj.provenance as Record<string, unknown>)
      : null

  const rawMaster =
    typeof obj.master_sha256 === 'string' && obj.master_sha256.trim()
      ? obj.master_sha256.trim()
      : provenance && typeof provenance.master_sha256 === 'string' && provenance.master_sha256.trim()
        ? provenance.master_sha256.trim()
        : ''
  if (!rawMaster) {
    throw new Error(`${label}: campo obrigatório master_sha256 ausente.`)
  }

  const generatedAt =
    typeof obj.generated_at === 'string'
      ? obj.generated_at
      : provenance && typeof provenance.generated_at === 'string'
        ? provenance.generated_at
        : null

  if (!Array.isArray(obj.domains) || !Array.isArray(obj.table_counts)) {
    throw new Error(`${label}: campos domains e table_counts devem ser listas.`)
  }
  const hygiene = asRecord(obj.integrity_hygiene, `${label}.integrity_hygiene`) as unknown as ConsolidatedIntegrityHygiene
  const domainsRaw = obj.domains as ConsolidatedDomainManifest[]
  const tableCounts = obj.table_counts as ConsolidatedTableCount[]

  const seenDomains = new Set<string>()
  let hasDuplicateDomains = false
  const recomputedPairs: { domain_key: string; domain_sha256: string }[] = []
  const domainChecks: LocalSnapshotDomainCheck[] = []

  for (const d of domainsRaw) {
    if (seenDomains.has(d.domain_key)) hasDuplicateDomains = true
    else seenDomains.add(d.domain_key)

    const recomputed = await sha256HexUtf8({
      domain_key: d.domain_key,
      phase_code: d.phase_code,
      label: d.label,
      section_anchor: d.section_anchor,
      tables: d.tables,
      record_count: d.record_count,
      evidence_link_count: d.evidence_link_count,
      revoked_or_inactive_count: d.revoked_or_inactive_count,
      earliest_recorded_at: d.earliest_recorded_at ?? null,
      latest_recorded_at: d.latest_recorded_at ?? null,
      has_records: d.has_records,
      redacted_fields: d.redacted_fields,
      source_audit_sha256: d.source_audit_sha256 ?? null,
    })
    const valid = recomputed === d.domain_sha256
    recomputedPairs.push({ domain_key: d.domain_key, domain_sha256: recomputed })
    domainChecks.push({
      domain_key: d.domain_key,
      phase_code: d.phase_code,
      label: d.label,
      claimed_domain_sha256: d.domain_sha256,
      recomputed_domain_sha256: recomputed,
      domain_sha256_valid: valid,
      source_audit_sha256: d.source_audit_sha256 ?? null,
      record_count: d.record_count,
      evidence_link_count: d.evidence_link_count,
      revoked_or_inactive_count: d.revoked_or_inactive_count,
    })
  }

  const seenTables = new Set<string>()
  let hasDuplicateTables = false
  for (const tc of tableCounts) {
    if (seenTables.has(tc.table_name)) hasDuplicateTables = true
    else seenTables.add(tc.table_name)
  }

  const recomputedMaster = await sha256HexUtf8({
    schema: HIDE_CONSOLIDATED_API_SCHEMA,
    domains: recomputedPairs,
    table_counts: tableCounts.map((tc) => ({ table_name: tc.table_name, row_count: tc.row_count })),
    integrity_hygiene: {
      active_consent_events: hygiene.active_consent_events,
      revoked_consent_events: hygiene.revoked_consent_events,
      evidence_links_total: hygiene.evidence_links_total,
      orphan_evidence_links_count: hygiene.orphan_evidence_links_count,
      personal_entries_narrative_exposed: hygiene.personal_entries_narrative_exposed,
      personal_profile_alias_exposed: hygiene.personal_profile_alias_exposed,
    },
  })

  const allDomainHashesValid =
    domainsRaw.length > 0 && !hasDuplicateDomains && domainChecks.every((d) => d.domain_sha256_valid)
  const masterSha256Valid = recomputedMaster === rawMaster
  let privacyGuardsIntact =
    hygiene.personal_entries_narrative_exposed === false && hygiene.personal_profile_alias_exposed === false

  let claimedManifestSha: string | null = null
  let recomputedManifestSha: string | null = null
  let manifestShaValid: boolean | null = null
  let componentDigestsValid: boolean | null = null
  const componentDigestsOut: LocalSnapshotComponentCheck[] = []
  let privacyGuaranteesValid: boolean | null = null

  if (isArchival) {
    const manifestObj = obj as unknown as ArchivalDossierManifest
    claimedManifestSha = typeof manifestObj.manifest_sha256 === 'string' ? manifestObj.manifest_sha256.trim() : ''
    if (!claimedManifestSha) {
      throw new Error(`${label}: campo manifest_sha256 ausente no manifesto arquivável.`)
    }
    const compList = Array.isArray(manifestObj.component_digests) ? manifestObj.component_digests : []
    const pg = manifestObj.privacy_guarantees
    if (!pg || typeof pg !== 'object') {
      throw new Error(`${label}: campo privacy_guarantees ausente no manifesto arquivável.`)
    }

    recomputedManifestSha = await sha256HexUtf8({
      schema: HIDE_ARCHIVAL_MANIFEST_SCHEMA,
      version: manifestObj.version,
      total_domains: manifestObj.total_domains,
      populated_domains: manifestObj.populated_domains,
      empty_domains: manifestObj.empty_domains,
      total_tables: manifestObj.total_tables,
      master_sha256: recomputedMaster,
      component_digests: compList.map((cd) => ({
        component_key: cd.component_key,
        phase_code: cd.phase_code,
        sha256: cd.sha256,
      })),
      table_counts: tableCounts.map((tc) => ({ table_name: tc.table_name, row_count: tc.row_count })),
      domains: recomputedPairs,
      privacy_guarantees: {
        personal_entries_narrative_read: pg.personal_entries_narrative_read,
        personal_profile_alias_read: pg.personal_profile_alias_read,
        redacted_fields: pg.redacted_fields,
      },
    })
    manifestShaValid = recomputedManifestSha === claimedManifestSha

    const sourceByDomain = new Map<string, string | null>(
      domainChecks.map((d) => [d.domain_key, d.source_audit_sha256]),
    )
    const expectedComponents: Record<string, [string, string | null]> = {
      consolidated_dossier_master: ['HICP', recomputedMaster],
      hicg_governance: ['HICG', sourceByDomain.get('governanca-consentimento') ?? null],
      hisi_structural_integrity: ['HISI', sourceByDomain.get('integridade-estrutural') ?? null],
      hiac_atlas_coverage: ['HIAC', sourceByDomain.get('cobertura-atlas-dominios') ?? null],
    }
    const seenComp = new Set<string>()
    let allCompOk = true
    for (const cd of compList) {
      const exp = expectedComponents[cd.component_key]
      const dup = seenComp.has(cd.component_key)
      seenComp.add(cd.component_key)
      const ok = !dup && exp !== undefined && cd.phase_code === exp[0] && exp[1] !== null && cd.sha256 === exp[1]
      if (!ok) allCompOk = false
      componentDigestsOut.push({
        component_key: cd.component_key,
        phase_code: cd.phase_code,
        sha256: cd.sha256,
        valid: ok,
      })
    }
    for (const key of Object.keys(expectedComponents)) {
      if (!seenComp.has(key)) allCompOk = false
    }
    componentDigestsValid = allCompOk

    const redactedSet = new Set(pg.redacted_fields ?? [])
    privacyGuaranteesValid =
      pg.personal_entries_narrative_read === false &&
      pg.personal_profile_alias_read === false &&
      redactedSet.has('personal_entries.narrative') &&
      redactedSet.has('personal_profile.alias')
    privacyGuardsIntact = privacyGuardsIntact && privacyGuaranteesValid
  }

  const selfIntegrityValid =
    allDomainHashesValid &&
    masterSha256Valid &&
    privacyGuardsIntact &&
    !hasDuplicateDomains &&
    !hasDuplicateTables &&
    manifestShaValid !== false &&
    componentDigestsValid !== false &&
    privacyGuaranteesValid !== false

  return {
    snapshot_schema: schema,
    snapshot_generated_at: generatedAt,
    is_archival_manifest: isArchival,
    claimed_master_sha256: rawMaster,
    recomputed_master_sha256: recomputedMaster,
    master_sha256_valid: masterSha256Valid,
    claimed_manifest_sha256: claimedManifestSha,
    recomputed_manifest_sha256: recomputedManifestSha,
    manifest_sha256_valid: manifestShaValid,
    all_domain_hashes_valid: allDomainHashesValid,
    component_digests_valid: componentDigestsValid,
    privacy_guards_intact: privacyGuardsIntact,
    self_integrity_valid: selfIntegrityValid,
    domain_count: domainsRaw.length,
    table_count: tableCounts.length,
    domains: domainChecks,
    table_counts: tableCounts,
    integrity_hygiene: hygiene,
    component_digests: componentDigestsOut,
  }
}

export async function compareLocalSnapshotsOffline(
  rawA: unknown,
  rawB: unknown,
): Promise<LocalSnapshotDiffReport> {
  const [verA, verB] = await Promise.all([
    verifyLocalSnapshotOffline(rawA, 'Snapshot A'),
    verifyLocalSnapshotOffline(rawB, 'Snapshot B'),
  ])

  const domA = new Map<string, LocalSnapshotDomainCheck>()
  for (const d of verA.domains) if (!domA.has(d.domain_key)) domA.set(d.domain_key, d)
  const domB = new Map<string, LocalSnapshotDomainCheck>()
  for (const d of verB.domains) if (!domB.has(d.domain_key)) domB.set(d.domain_key, d)

  const allDomainKeys = Array.from(new Set([...domA.keys(), ...domB.keys()])).sort()
  const domainDiffs: LocalDomainDiff[] = []
  let domainsUnchanged = 0
  let domainsModified = 0
  let domainsAdded = 0
  let domainsRemoved = 0

  for (const key of allDomainKeys) {
    const a = domA.get(key)
    const b = domB.get(key)
    if (a && b) {
      const recDelta = b.record_count - a.record_count
      const linkDelta = b.evidence_link_count - a.evidence_link_count
      const revDelta = b.revoked_or_inactive_count - a.revoked_or_inactive_count
      const auditChanged = (a.source_audit_sha256 ?? null) !== (b.source_audit_sha256 ?? null)
      const shaMatches =
        a.recomputed_domain_sha256 === b.recomputed_domain_sha256 &&
        a.domain_sha256_valid &&
        b.domain_sha256_valid
      const status =
        shaMatches && recDelta === 0 && linkDelta === 0 && revDelta === 0 && !auditChanged
          ? 'unchanged'
          : 'modified'
      if (status === 'unchanged') domainsUnchanged += 1
      else domainsModified += 1
      domainDiffs.push({
        domain_key: key,
        phase_code: b.phase_code,
        label: b.label,
        status,
        domain_sha256_a: a.recomputed_domain_sha256,
        domain_sha256_b: b.recomputed_domain_sha256,
        domain_sha256_valid_a: a.domain_sha256_valid,
        domain_sha256_valid_b: b.domain_sha256_valid,
        source_audit_sha256_changed: auditChanged,
        record_count_a: a.record_count,
        record_count_b: b.record_count,
        record_count_delta: recDelta,
        total_items_a: a.record_count,
        total_items_b: b.record_count,
        delta_items: recDelta,
        evidence_link_count_a: a.evidence_link_count,
        evidence_link_count_b: b.evidence_link_count,
        evidence_link_count_delta: linkDelta,
        revoked_or_inactive_count_a: a.revoked_or_inactive_count,
        revoked_or_inactive_count_b: b.revoked_or_inactive_count,
        revoked_or_inactive_count_delta: revDelta,
      })
    } else if (b) {
      domainsAdded += 1
      domainDiffs.push({
        domain_key: key,
        phase_code: b.phase_code,
        label: b.label,
        status: 'added',
        domain_sha256_a: null,
        domain_sha256_b: b.recomputed_domain_sha256,
        domain_sha256_valid_a: null,
        domain_sha256_valid_b: b.domain_sha256_valid,
        source_audit_sha256_changed: (b.source_audit_sha256 ?? null) !== null,
        record_count_a: null,
        record_count_b: b.record_count,
        record_count_delta: b.record_count,
        total_items_a: null,
        total_items_b: b.record_count,
        delta_items: b.record_count,
        evidence_link_count_a: null,
        evidence_link_count_b: b.evidence_link_count,
        evidence_link_count_delta: b.evidence_link_count,
        revoked_or_inactive_count_a: null,
        revoked_or_inactive_count_b: b.revoked_or_inactive_count,
        revoked_or_inactive_count_delta: b.revoked_or_inactive_count,
      })
    } else if (a) {
      domainsRemoved += 1
      domainDiffs.push({
        domain_key: key,
        phase_code: a.phase_code,
        label: a.label,
        status: 'removed',
        domain_sha256_a: a.recomputed_domain_sha256,
        domain_sha256_b: null,
        domain_sha256_valid_a: a.domain_sha256_valid,
        domain_sha256_valid_b: null,
        source_audit_sha256_changed: (a.source_audit_sha256 ?? null) !== null,
        record_count_a: a.record_count,
        record_count_b: null,
        record_count_delta: -a.record_count,
        total_items_a: a.record_count,
        total_items_b: null,
        delta_items: -a.record_count,
        evidence_link_count_a: a.evidence_link_count,
        evidence_link_count_b: null,
        evidence_link_count_delta: -a.evidence_link_count,
        revoked_or_inactive_count_a: a.revoked_or_inactive_count,
        revoked_or_inactive_count_b: null,
        revoked_or_inactive_count_delta: -a.revoked_or_inactive_count,
      })
    }
  }

  const tblA = new Map<string, number>(verA.table_counts.map((t) => [t.table_name, t.row_count]))
  const tblB = new Map<string, number>(verB.table_counts.map((t) => [t.table_name, t.row_count]))
  const allTables = Array.from(new Set([...tblA.keys(), ...tblB.keys()])).sort()
  const tableDiffs: LocalTableDiff[] = []
  let tablesUnchanged = 0
  let tablesModified = 0
  for (const tname of allTables) {
    const ra = tblA.has(tname) ? (tblA.get(tname) ?? 0) : null
    const rb = tblB.has(tname) ? (tblB.get(tname) ?? 0) : null
    const delta = (rb ?? 0) - (ra ?? 0)
    const changed = ra !== rb
    if (changed) tablesModified += 1
    else tablesUnchanged += 1
    tableDiffs.push({ table_name: tname, row_count_a: ra, row_count_b: rb, row_delta: delta, delta, changed })
  }

  const compA = new Map<string, LocalSnapshotComponentCheck>(verA.component_digests.map((c) => [c.component_key, c]))
  const compB = new Map<string, LocalSnapshotComponentCheck>(verB.component_digests.map((c) => [c.component_key, c]))
  const allCompKeys = Array.from(new Set([...compA.keys(), ...compB.keys()])).sort()
  const componentDiffs: LocalComponentDigestDiff[] = []
  let compUnchanged = 0
  let compModified = 0
  let compAdded = 0
  let compRemoved = 0
  for (const ckey of allCompKeys) {
    const a = compA.get(ckey)
    const b = compB.get(ckey)
    if (a && b) {
      const same = a.sha256 === b.sha256 && a.valid && b.valid
      const status = same ? 'unchanged' : 'modified'
      if (same) compUnchanged += 1
      else compModified += 1
      componentDiffs.push({
        component_key: ckey,
        phase_code: b.phase_code,
        status,
        sha256_a: a.sha256,
        sha256_b: b.sha256,
        valid_a: a.valid,
        valid_b: b.valid,
      })
    } else if (b) {
      compAdded += 1
      componentDiffs.push({
        component_key: ckey,
        phase_code: b.phase_code,
        status: 'added',
        sha256_a: null,
        sha256_b: b.sha256,
        valid_a: null,
        valid_b: b.valid,
      })
    } else if (a) {
      compRemoved += 1
      componentDiffs.push({
        component_key: ckey,
        phase_code: a.phase_code,
        status: 'removed',
        sha256_a: a.sha256,
        sha256_b: null,
        valid_a: a.valid,
        valid_b: null,
      })
    }
  }

  const ha = verA.integrity_hygiene
  const hb = verB.integrity_hygiene
  const hygieneDiff: SnapshotPairHygieneDiff = {
    active_consent_events_delta: hb.active_consent_events - ha.active_consent_events,
    revoked_consent_events_delta: hb.revoked_consent_events - ha.revoked_consent_events,
    evidence_links_total_delta: hb.evidence_links_total - ha.evidence_links_total,
    orphan_evidence_links_delta: hb.orphan_evidence_links_count - ha.orphan_evidence_links_count,
    privacy_guards_intact_a: verA.privacy_guards_intact,
    privacy_guards_intact_b: verB.privacy_guards_intact,
    changed:
      ha.active_consent_events !== hb.active_consent_events ||
      ha.revoked_consent_events !== hb.revoked_consent_events ||
      ha.evidence_links_total !== hb.evidence_links_total ||
      ha.orphan_evidence_links_count !== hb.orphan_evidence_links_count ||
      verA.privacy_guards_intact !== verB.privacy_guards_intact,
  }

  const masterIdentical =
    verA.self_integrity_valid &&
    verB.self_integrity_valid &&
    verA.recomputed_master_sha256 === verB.recomputed_master_sha256

  const manifestIdentical =
    verA.is_archival_manifest && verB.is_archival_manifest
      ? verA.self_integrity_valid &&
        verB.self_integrity_valid &&
        verA.recomputed_manifest_sha256 === verB.recomputed_manifest_sha256
      : null

  const toMeta = (v: LocalSnapshotVerification): LocalSnapshotSummaryMeta => ({
    schema: v.snapshot_schema,
    snapshot_schema: v.snapshot_schema,
    snapshot_generated_at: v.snapshot_generated_at,
    is_archival_manifest: v.is_archival_manifest,
    master_sha256: v.recomputed_master_sha256,
    claimed_master_sha256: v.claimed_master_sha256,
    recomputed_master_sha256: v.recomputed_master_sha256,
    manifest_sha256: v.recomputed_manifest_sha256,
    manifest_sha256_valid: v.manifest_sha256_valid,
    integrity_verified: v.self_integrity_valid,
    self_integrity_valid: v.self_integrity_valid,
    privacy_guards_intact: v.privacy_guards_intact,
    domain_count: v.domain_count,
    table_count: v.table_count,
  })

  return {
    schema: SNAPSHOT_DIFF_REPORT_SCHEMA,
    descriptive_only: true,
    both_self_integrity_valid: verA.self_integrity_valid && verB.self_integrity_valid,
    master_sha256_identical: masterIdentical,
    manifest_sha256_identical: manifestIdentical,
    snapshot_a: toMeta(verA),
    snapshot_b: toMeta(verB),
    domains_unchanged_count: domainsUnchanged,
    domains_modified_count: domainsModified,
    domains_added_count: domainsAdded,
    domains_removed_count: domainsRemoved,
    tables_unchanged_count: tablesUnchanged,
    tables_modified_count: tablesModified,
    components_unchanged_count: compUnchanged,
    components_modified_count: compModified,
    components_added_count: compAdded,
    components_removed_count: compRemoved,
    domain_diffs: domainDiffs,
    table_diffs: tableDiffs,
    component_digests_diffs: componentDiffs,
    hygiene_diff: hygieneDiff,
    abstention: HIDE_ABSTENTION_TEXT,
  }
}

export function buildPrintableSnapshotDiffHtml(
  report: LocalSnapshotDiffReport,
  labelA: string,
  labelB: string,
  exportedAt: string,
): string {
  const esc = (value: unknown) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  const fmtDelta = (n: number) => (n > 0 ? `+${n}` : String(n))

  const changedDomains =
    report.domains_modified_count + report.domains_added_count + report.domains_removed_count
  const statusLabel = report.both_self_integrity_valid
    ? 'AMBOS OS SNAPSHOTS ÍNTEGROS (SHA-256 VERIFICADO)'
    : 'ATENÇÃO: INTEGRIDADE COMPROMETIDA EM PELO MENOS UM SNAPSHOT'
  const statusClass = report.both_self_integrity_valid ? 'ok' : 'bad'

  const manifestRow =
    report.snapshot_a.manifest_sha256 || report.snapshot_b.manifest_sha256
      ? `<tr><th>Manifesto SHA-256</th><td><code>${esc(report.snapshot_a.manifest_sha256 ?? '—')}</code></td><td><code>${esc(report.snapshot_b.manifest_sha256 ?? '—')}</code></td></tr>`
      : ''

  const compSection =
    report.component_digests_diffs.length > 0
      ? [
          '<section>',
          `<h2>Digests de componentes (${esc(report.component_digests_diffs.length)})</h2>`,
          '<table><thead><tr><th>Componente</th><th>Fase</th><th>Situação</th><th>SHA-256 A</th><th>SHA-256 B</th></tr></thead><tbody>',
          ...report.component_digests_diffs.map(
            (c) =>
              `<tr><td><code>${esc(c.component_key)}</code></td><td>${esc(c.phase_code)}</td><td>${esc(c.status)}</td><td><code>${esc(c.sha256_a ?? '—')}</code></td><td><code>${esc(c.sha256_b ?? '—')}</code></td></tr>`,
          ),
          '</tbody></table>',
          '</section>',
        ].join('')
      : ''

  const domainRows = report.domain_diffs
    .map(
      (d) =>
        `<tr><td>${esc(d.phase_code)}</td><td><code>${esc(d.domain_key)}</code><div class="sub">${esc(d.label)}</div></td><td>${esc(d.status)}</td><td>${esc(d.record_count_a ?? '—')}</td><td>${esc(d.record_count_b ?? '—')}</td><td>${esc(fmtDelta(d.record_count_delta))}</td><td><code>${esc((d.domain_sha256_a ?? '—').slice(0, 16))}</code> → <code>${esc((d.domain_sha256_b ?? '—').slice(0, 16))}</code></td></tr>`,
    )
    .join('')

  const tableRows = report.table_diffs
    .map(
      (t) =>
        `<tr><td><code>${esc(t.table_name)}</code></td><td>${esc(t.row_count_a ?? '—')}</td><td>${esc(t.row_count_b ?? '—')}</td><td>${esc(fmtDelta(t.row_delta))}</td><td>${t.changed ? 'Alterada' : 'Inalterada'}</td></tr>`,
    )
    .join('')

  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>HIRS Ultra — Relatório Descritivo de Comparação de Snapshots (Offline)</title>',
    '<style>',
    'body{font-family:system-ui,-apple-system,Segoe UI,Roboto,DejaVu Sans,sans-serif;color:#111827;background:#ffffff;margin:24px;line-height:1.45;}',
    'h1,h2{color:#0f172a;margin:0 0 8px 0;}',
    'h2{margin-top:20px;font-size:1.1rem;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}',
    '.badge{display:inline-block;padding:4px 10px;border-radius:4px;font-weight:600;font-size:0.9rem;}',
    '.badge.ok{background:#dcfce7;color:#166534;border:1px solid #86efac;}',
    '.badge.bad{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;}',
    '.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin:12px 0;}',
    '.kpi{border:1px solid #cbd5e1;padding:10px;border-radius:6px;background:#f8fafc;}',
    '.kpi strong{display:block;font-size:1.15rem;margin-top:4px;}',
    'table{width:100%;border-collapse:collapse;margin-top:8px;font-size:0.86rem;}',
    'th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;word-break:break-word;}',
    'th{background:#f8fafc;}',
    'code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.78rem;word-break:break-all;}',
    '.sub{color:#475569;font-size:0.8rem;}',
    '.abstention{margin-top:20px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:0.86rem;}',
    '@media print{body{margin:12mm;} section{break-inside:avoid;}}',
    '</style>',
    '</head>',
    '<body>',
    '<header>',
    '<h1>HIRS Ultra — Comparação Descritiva Offline de Snapshots (B − A)</h1>',
    `<p><span class="badge ${statusClass}">${esc(statusLabel)}</span> · Exportado em ${esc(exportedAt)}</p>`,
    '</header>',
    '<section class="kpis">',
    `<div class="kpi"><span>Domínios alterados</span><strong>${esc(changedDomains)}</strong></div>`,
    `<div class="kpi"><span>Domínios inalterados</span><strong>${esc(report.domains_unchanged_count)}</strong></div>`,
    `<div class="kpi"><span>Tabelas com variação</span><strong>${esc(report.tables_modified_count)}</strong></div>`,
    `<div class="kpi"><span>Integridade A / B</span><strong>${report.snapshot_a.integrity_verified ? 'A válido' : 'A inválido'} · ${report.snapshot_b.integrity_verified ? 'B válido' : 'B inválido'}</strong></div>`,
    '</section>',
    '<section>',
    '<h2>Metadados e integridade criptográfica (Snapshot A vs Snapshot B)</h2>',
    '<table><thead><tr><th>Campo</th><th>Snapshot A</th><th>Snapshot B</th></tr></thead><tbody>',
    `<tr><th>Origem</th><td><code>${esc(labelA)}</code></td><td><code>${esc(labelB)}</code></td></tr>`,
    `<tr><th>Esquema</th><td><code>${esc(report.snapshot_a.snapshot_schema)}</code></td><td><code>${esc(report.snapshot_b.snapshot_schema)}</code></td></tr>`,
    `<tr><th>Gerado em</th><td>${esc(report.snapshot_a.snapshot_generated_at ?? '—')}</td><td>${esc(report.snapshot_b.snapshot_generated_at ?? '—')}</td></tr>`,
    `<tr><th>Integridade SHA-256</th><td>${report.snapshot_a.integrity_verified ? 'VÁLIDO' : 'INVÁLIDO'}</td><td>${report.snapshot_b.integrity_verified ? 'VÁLIDO' : 'INVÁLIDO'}</td></tr>`,
    `<tr><th>Salvaguardas de privacidade</th><td>${report.snapshot_a.privacy_guards_intact ? 'Íntegras' : 'VIOLADAS'}</td><td>${report.snapshot_b.privacy_guards_intact ? 'Íntegras' : 'VIOLADAS'}</td></tr>`,
    `<tr><th>Master SHA-256 recalculado</th><td><code>${esc(report.snapshot_a.recomputed_master_sha256)}</code></td><td><code>${esc(report.snapshot_b.recomputed_master_sha256)}</code></td></tr>`,
    manifestRow,
    '</tbody></table>',
    '</section>',
    compSection,
    '<section>',
    `<h2>Diferenças descritivas por domínio (${esc(report.domain_diffs.length)})</h2>`,
    '<table><thead><tr><th>Fase</th><th>Domínio</th><th>Situação</th><th>Registros A</th><th>Registros B</th><th>Δ</th><th>SHA-256 (16 hex)</th></tr></thead>',
    `<tbody>${domainRows}</tbody></table>`,
    '</section>',
    '<section>',
    `<h2>Variação de contagens nas tabelas SQLCipher (${esc(report.table_diffs.length)})</h2>`,
    '<table><thead><tr><th>Tabela</th><th>Linhas A</th><th>Linhas B</th><th>Δ (B − A)</th><th>Situação</th></tr></thead>',
    `<tbody>${tableRows}</tbody></table>`,
    '</section>',
    `<section class="abstention"><strong>Abstenção científica explícita:</strong> ${esc(report.abstention)}</section>`,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}


// ---------------------------------------------------------------------------
// HIAS — Auditoria descritiva de série multi-snapshot local (100% no navegador)
// ---------------------------------------------------------------------------

export const SNAPSHOT_SERIES_AUDIT_SCHEMA = 'hirs-ultra.analysis.snapshot-series-audit/v1'

export const SNAPSHOT_SERIES_ABSTENTION =
  'Auditoria estritamente descritiva de uma série temporal de snapshots locais exportados: registra apenas integridade SHA-256, ordem cronológica por snapshot_generated_at, contagens de linhas das tabelas SQLCipher e diferenças estruturais entre snapshots consecutivos e entre o primeiro e o último snapshot. Não lê nem expõe personal_entries.narrative ou personal_profile.alias. Mantém abstenção explícita de inferência longitudinal clínica ou psicométrica: variações de contagem, estrutura ou hash nunca representam tendência, melhora, piora, escore, índice, ranking ou diagnóstico.'

export interface SnapshotSeriesInput {
  label: string
  raw: unknown
}

export interface SnapshotSeriesSnapshotEntry {
  position: number
  input_index: number
  label: string
  snapshot_schema: string
  generated_at: string | null
  master_sha256: string
  claimed_master_sha256: string
  manifest_sha256: string | null
  self_integrity_valid: boolean
  privacy_guards_intact: boolean
  domain_count: number
  table_count: number
  total_table_rows: number
}

export interface SnapshotSeriesChangedDomain {
  domain_key: string
  phase_code: string
  status: 'unchanged' | 'modified' | 'added' | 'removed'
  record_count_delta: number
  evidence_link_count_delta: number
}

export interface SnapshotSeriesTransition {
  from_position: number
  to_position: number
  from_label: string
  to_label: string
  identical_master_sha256: boolean
  both_self_integrity_valid: boolean
  changed_domain_count: number
  changed_table_count: number
  total_row_delta: number
  has_structural_change: boolean
  changed_domains: SnapshotSeriesChangedDomain[]
  table_deltas: {
    table_name: string
    row_count_from: number | null
    row_count_to: number | null
    row_delta: number
    changed: boolean
  }[]
}

export interface SnapshotSeriesNetTable {
  table_name: string
  first_row_count: number | null
  last_row_count: number | null
  net_delta: number
  changed: boolean
}

export interface SnapshotSeriesAuditReport {
  schema: string
  descriptive_only: true
  ordering: string
  snapshot_count: number
  valid_snapshot_count: number
  invalid_snapshot_count: number
  all_snapshots_valid: boolean
  distinct_master_sha256_count: number
  duplicate_transition_count: number
  changed_transition_count: number
  transition_count: number
  net_total_row_delta: number
  snapshots: SnapshotSeriesSnapshotEntry[]
  transitions: SnapshotSeriesTransition[]
  net_span: {
    from_position: number
    to_position: number
    identical_master_sha256: boolean
    changed_domain_count: number
    changed_table_count: number
    net_total_row_delta: number
    changed_domains: (SnapshotSeriesChangedDomain & { record_count_first: number | null; record_count_last: number | null })[]
    table_deltas: SnapshotSeriesNetTable[]
  }
  abstention: string
}

function seriesSortValue(generatedAt: string | null): { missing: number; time: number; text: string } {
  if (!generatedAt) return { missing: 1, time: 0, text: '' }
  const parsed = Date.parse(generatedAt)
  if (Number.isNaN(parsed)) return { missing: 0, time: Number.POSITIVE_INFINITY, text: generatedAt }
  return { missing: 0, time: parsed, text: '' }
}

export async function auditLocalSnapshotSeries(inputs: SnapshotSeriesInput[]): Promise<SnapshotSeriesAuditReport> {
  if (inputs.length < 2) {
    throw new Error('A auditoria de série requer ao menos 2 snapshots.')
  }
  const verified: { inputIndex: number; label: string; raw: unknown; ver: LocalSnapshotVerification }[] = []
  for (let i = 0; i < inputs.length; i += 1) {
    const ver = await verifyLocalSnapshotOffline(inputs[i].raw, `Snapshot #${i + 1} (${inputs[i].label})`)
    verified.push({ inputIndex: i, label: inputs[i].label, raw: inputs[i].raw, ver })
  }
  verified.sort((a, b) => {
    const ka = seriesSortValue(a.ver.snapshot_generated_at)
    const kb = seriesSortValue(b.ver.snapshot_generated_at)
    if (ka.missing !== kb.missing) return ka.missing - kb.missing
    if (ka.time !== kb.time) return ka.time - kb.time
    if (ka.text !== kb.text) return ka.text < kb.text ? -1 : 1
    return a.inputIndex - b.inputIndex
  })

  const snapshots: SnapshotSeriesSnapshotEntry[] = verified.map((item, idx) => ({
    position: idx + 1,
    input_index: item.inputIndex,
    label: item.label,
    snapshot_schema: item.ver.snapshot_schema,
    generated_at: item.ver.snapshot_generated_at,
    master_sha256: item.ver.recomputed_master_sha256,
    claimed_master_sha256: item.ver.claimed_master_sha256,
    manifest_sha256: item.ver.recomputed_manifest_sha256,
    self_integrity_valid: item.ver.self_integrity_valid,
    privacy_guards_intact: item.ver.privacy_guards_intact,
    domain_count: item.ver.domain_count,
    table_count: item.ver.table_count,
    total_table_rows: item.ver.table_counts.reduce((acc, tc) => acc + tc.row_count, 0),
  }))

  const transitions: SnapshotSeriesTransition[] = []
  let duplicateTransitions = 0
  let changedTransitions = 0
  for (let i = 0; i < verified.length - 1; i += 1) {
    const diff = await compareLocalSnapshotsOffline(verified[i].raw, verified[i + 1].raw)
    const identical = verified[i].ver.recomputed_master_sha256 === verified[i + 1].ver.recomputed_master_sha256
    if (identical) duplicateTransitions += 1
    const changedDomains = diff.domain_diffs
      .filter((d) => d.status !== 'unchanged')
      .map((d) => ({
        domain_key: d.domain_key,
        phase_code: d.phase_code,
        status: d.status,
        record_count_delta: d.record_count_delta,
        evidence_link_count_delta: d.evidence_link_count_delta,
      }))
    const tableDeltas = diff.table_diffs.map((t) => ({
      table_name: t.table_name,
      row_count_from: t.row_count_a,
      row_count_to: t.row_count_b,
      row_delta: t.row_delta,
      changed: t.changed,
    }))
    const changedTables = tableDeltas.filter((t) => t.changed).length
    const hasChange = !identical || changedDomains.length > 0 || changedTables > 0
    if (hasChange) changedTransitions += 1
    transitions.push({
      from_position: i + 1,
      to_position: i + 2,
      from_label: `S${i + 1}`,
      to_label: `S${i + 2}`,
      identical_master_sha256: identical,
      both_self_integrity_valid: diff.both_self_integrity_valid,
      changed_domain_count: changedDomains.length,
      changed_table_count: changedTables,
      total_row_delta: tableDeltas.reduce((acc, t) => acc + t.row_delta, 0),
      has_structural_change: hasChange,
      changed_domains: changedDomains,
      table_deltas: tableDeltas,
    })
  }

  const netDiff = await compareLocalSnapshotsOffline(verified[0].raw, verified[verified.length - 1].raw)
  const netChangedDomains = netDiff.domain_diffs
    .filter((d) => d.status !== 'unchanged')
    .map((d) => ({
      domain_key: d.domain_key,
      phase_code: d.phase_code,
      status: d.status,
      record_count_delta: d.record_count_delta,
      evidence_link_count_delta: d.evidence_link_count_delta,
      record_count_first: d.record_count_a,
      record_count_last: d.record_count_b,
    }))
  const netTables: SnapshotSeriesNetTable[] = netDiff.table_diffs.map((t) => ({
    table_name: t.table_name,
    first_row_count: t.row_count_a,
    last_row_count: t.row_count_b,
    net_delta: t.row_delta,
    changed: t.changed,
  }))
  const netTotal = netTables.reduce((acc, t) => acc + t.net_delta, 0)
  const validCount = snapshots.filter((s) => s.self_integrity_valid).length

  return {
    schema: SNAPSHOT_SERIES_AUDIT_SCHEMA,
    descriptive_only: true,
    ordering: 'snapshot_generated_at asc, input_index asc',
    snapshot_count: snapshots.length,
    valid_snapshot_count: validCount,
    invalid_snapshot_count: snapshots.length - validCount,
    all_snapshots_valid: validCount === snapshots.length,
    distinct_master_sha256_count: new Set(snapshots.map((s) => s.master_sha256)).size,
    duplicate_transition_count: duplicateTransitions,
    changed_transition_count: changedTransitions,
    transition_count: transitions.length,
    net_total_row_delta: netTotal,
    snapshots,
    transitions,
    net_span: {
      from_position: 1,
      to_position: snapshots.length,
      identical_master_sha256: snapshots[0].master_sha256 === snapshots[snapshots.length - 1].master_sha256,
      changed_domain_count: netChangedDomains.length,
      changed_table_count: netTables.filter((t) => t.changed).length,
      net_total_row_delta: netTotal,
      changed_domains: netChangedDomains,
      table_deltas: netTables,
    },
    abstention: SNAPSHOT_SERIES_ABSTENTION,
  }
}

function fmtSeriesDelta(value: number): string {
  return value > 0 ? `+${value}` : String(value)
}

export function buildSnapshotSeriesSvg(snapshots: SnapshotSeriesSnapshotEntry[]): string {
  const esc = escapeArchivalHtml
  const count = Math.max(snapshots.length, 1)
  const barW = 48
  const gap = 28
  const left = 44
  const top = 16
  const chartH = 140
  const width = left + count * (barW + gap) + 12
  const height = top + chartH + 40
  const maxRows = Math.max(...snapshots.map((s) => s.total_table_rows), 1)
  const parts: string[] = [
    `<svg role="img" aria-label="Total descritivo de linhas SQLCipher por snapshot" viewBox="0 0 ${width} ${height}" width="100%" style="max-width:${width}px;height:auto;">`,
    `<line x1="${left}" y1="${top + chartH}" x2="${width - 8}" y2="${top + chartH}" stroke="#64748b" stroke-width="1"/>`,
  ]
  snapshots.forEach((s, idx) => {
    const h = Math.round((chartH * s.total_table_rows) / maxRows)
    const x = left + idx * (barW + gap) + gap / 2
    const y = top + chartH - h
    const fill = s.self_integrity_valid ? '#2563eb' : '#b91c1c'
    parts.push(`<rect x="${x}" y="${y}" width="${barW}" height="${h}" fill="${fill}"/>`)
    parts.push(`<text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" font-size="11" fill="#0f172a">${esc(s.total_table_rows)}</text>`)
    parts.push(`<text x="${x + barW / 2}" y="${top + chartH + 16}" text-anchor="middle" font-size="11" fill="#0f172a">S${esc(s.position)}</text>`)
    parts.push(`<text x="${x + barW / 2}" y="${top + chartH + 30}" text-anchor="middle" font-size="9" fill="#475569">${esc(s.generated_at ?? '—')}</text>`)
  })
  parts.push('</svg>')
  return parts.join('')
}

export function buildPrintableSnapshotSeriesHtml(report: SnapshotSeriesAuditReport, exportedAt: string): string {
  const esc = escapeArchivalHtml
  const statusLabel = report.all_snapshots_valid
    ? 'TODOS OS SNAPSHOTS DA SÉRIE ÍNTEGROS (SHA-256 VERIFICADO)'
    : 'ATENÇÃO: INTEGRIDADE COMPROMETIDA EM PELO MENOS UM SNAPSHOT DA SÉRIE'
  const snapRows = report.snapshots
    .map(
      (s) =>
        `<tr><td>S${esc(s.position)}</td><td><code>${esc(s.label)}</code></td><td><code>${esc(s.snapshot_schema)}</code></td><td>${esc(s.generated_at ?? '—')}</td><td>${s.self_integrity_valid ? 'VÁLIDO' : 'INVÁLIDO'}</td><td><code>${esc(s.master_sha256)}</code></td><td><code>${esc(s.manifest_sha256 ?? '—')}</code></td><td>${esc(s.domain_count)}</td><td>${esc(s.total_table_rows)}</td></tr>`,
    )
    .join('')
  const transRows = report.transitions
    .map(
      (t) =>
        `<tr><td>S${esc(t.from_position)} → S${esc(t.to_position)}</td><td>${t.identical_master_sha256 ? 'Sim' : 'Não'}</td><td>${esc(t.changed_domain_count)}</td><td>${esc(t.changed_table_count)}</td><td>${esc(fmtSeriesDelta(t.total_row_delta))}</td><td>${esc(t.changed_domains.map((d) => `${d.phase_code}:${d.domain_key} (${d.status})`).join(', ') || '—')}</td><td>${esc(t.table_deltas.filter((tb) => tb.changed).map((tb) => `${tb.table_name} ${fmtSeriesDelta(tb.row_delta)}`).join(', ') || '—')}</td></tr>`,
    )
    .join('')
  const netRows = report.net_span.table_deltas
    .map(
      (t) =>
        `<tr><td><code>${esc(t.table_name)}</code></td><td>${esc(t.first_row_count ?? '—')}</td><td>${esc(t.last_row_count ?? '—')}</td><td>${esc(fmtSeriesDelta(t.net_delta))}</td></tr>`,
    )
    .join('')
  const netDomains = esc(
    report.net_span.changed_domains.map((d) => `${d.phase_code}:${d.domain_key} (${d.status})`).join(', ') || '—',
  )
  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>HIRS Ultra — Auditoria Descritiva de Série Multi-Snapshot (Offline)</title>',
    '<style>',
    'body{font-family:system-ui,-apple-system,Segoe UI,Roboto,DejaVu Sans,sans-serif;color:#111827;background:#ffffff;margin:24px;line-height:1.45;}',
    'h1,h2{color:#0f172a;margin:0 0 8px 0;}',
    'h2{margin-top:20px;font-size:1.1rem;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}',
    '.badge{display:inline-block;padding:4px 10px;border-radius:4px;font-weight:600;font-size:0.9rem;}',
    '.badge.ok{background:#dcfce7;color:#166534;border:1px solid #86efac;}',
    '.badge.bad{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;}',
    '.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin:12px 0;}',
    '.kpi{border:1px solid #cbd5e1;padding:10px;border-radius:6px;background:#f8fafc;}',
    '.kpi strong{display:block;font-size:1.15rem;margin-top:4px;}',
    'table{width:100%;border-collapse:collapse;margin-top:8px;font-size:0.86rem;}',
    'th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;word-break:break-word;}',
    'th{background:#f8fafc;}',
    'code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.78rem;word-break:break-all;}',
    '.chart{margin-top:8px;overflow-x:auto;}',
    '.abstention{margin-top:20px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:0.86rem;}',
    '@media print{body{margin:12mm;} section{break-inside:avoid;}}',
    '</style>',
    '</head>',
    '<body>',
    '<header>',
    '<h1>HIRS Ultra — Auditoria Descritiva de Série Multi-Snapshot Local (HIAS)</h1>',
    `<p class="sub">Exportado em ${esc(exportedAt)}</p>`,
    `<p><span class="badge ${report.all_snapshots_valid ? 'ok' : 'bad'}">${esc(statusLabel)}</span></p>`,
    '</header>',
    '<section class="kpis">',
    `<div class="kpi"><span>Snapshots na série</span><strong>${esc(report.snapshot_count)}</strong></div>`,
    `<div class="kpi"><span>Integridade SHA-256</span><strong>${esc(report.valid_snapshot_count)}/${esc(report.snapshot_count)} válidos</strong></div>`,
    `<div class="kpi"><span>Transições com mudança</span><strong>${esc(report.changed_transition_count)}/${esc(report.transition_count)}</strong></div>`,
    `<div class="kpi"><span>Variação líquida de linhas</span><strong>${esc(fmtSeriesDelta(report.net_total_row_delta))}</strong></div>`,
    '</section>',
    '<section>',
    `<h2>Snapshots ordenados cronologicamente (${esc(report.snapshot_count)})</h2>`,
    '<table><thead><tr><th>Posição</th><th>Origem</th><th>Esquema</th><th>Gerado em</th><th>Integridade</th><th>Master SHA-256</th><th>Manifesto SHA-256</th><th>Domínios</th><th>Linhas</th></tr></thead>',
    `<tbody>${snapRows}</tbody></table>`,
    '</section>',
    '<section>',
    '<h2>Total descritivo de linhas SQLCipher por snapshot</h2>',
    `<div class="chart">${buildSnapshotSeriesSvg(report.snapshots)}</div>`,
    '</section>',
    '<section>',
    `<h2>Transições consecutivas (${esc(report.transition_count)})</h2>`,
    '<table><thead><tr><th>Transição</th><th>Master idêntico</th><th>Domínios alterados</th><th>Tabelas alteradas</th><th>Δ linhas</th><th>Domínios</th><th>Tabelas</th></tr></thead>',
    `<tbody>${transRows}</tbody></table>`,
    '</section>',
    '<section>',
    `<h2>Variação líquida S1 → S${esc(report.net_span.to_position)} por tabela SQLCipher</h2>`,
    `<p>Domínios alterados no intervalo: ${netDomains}</p>`,
    '<table><thead><tr><th>Tabela</th><th>1º snapshot</th><th>Último snapshot</th><th>Δ líquido</th></tr></thead>',
    `<tbody>${netRows}</tbody></table>`,
    '</section>',
    `<section class="abstention"><strong>Abstenção científica explícita:</strong> ${esc(report.abstention)}</section>`,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

// === HIAB: Pacote Portátil de Reprodutibilidade Científica ===

export const REPRODUCIBILITY_BUNDLE_SCHEMA = 'hirs-ultra.analysis.reproducibility-bundle/v1'

export type ReproducibilitySchemaCategory =
  | 'bundle'
  | 'manifest'
  | 'dossier'
  | 'comparator'
  | 'series'
  | 'domain'
  | 'attestation'
  | 'custody'

export interface ReproducibilitySchemaEntry {
  schema_id: string
  category: ReproducibilitySchemaCategory
  canonical_hash_field: string | null
  pii_policy: string
  description_pt: string
}

export interface ReproducibilityIntegrityCrossCheck {
  manifest_matches_dossier_sha256: boolean
  domain_count: number
  table_count: number
  schema_registry_count: number
  private_fields_excluded: string[]
}

export interface ReproducibilityBundleIntegrity {
  hash_algorithm: string
  canonicalization: string
  bundle_sha256: string
  manifest_sha256: string
  dossier_sha256: string
}

export interface ReproducibilityBundle {
  schema: string
  generated_at: string
  scope_notice: string
  abstention_statement: string
  manifest: ArchivalDossierManifest
  consolidated_dossier: ConsolidatedDossier
  schema_registry: ReproducibilitySchemaEntry[]
  integrity_cross_check: ReproducibilityIntegrityCrossCheck
  /** HIAR: atestado HIAT embutido (ausente em pacotes legados PR #59/#60). */
  compliance_attestation?: ComplianceAttestation
  integrity: ReproducibilityBundleIntegrity
}

export interface BundleComplianceDigestCheck {
  digest_key: string
  bundle_reference: string
  attested_sha256: string | null
  bundle_sha256: string | null
  match: boolean
}

export interface BundleComplianceAttestationCheck {
  compliance_attestation_present: boolean
  compliance_attestation_valid: boolean | null
  attestation_sha256_valid: boolean | null
  source_digests_cross_match: boolean | null
  declared_attestation_sha256: string | null
  recomputed_attestation_sha256: string | null
  total_invariants: number | null
  met_count: number | null
  pending_count: number | null
  descriptive_observation_count: number | null
  source_digest_checks: BundleComplianceDigestCheck[]
  reasons: string[]
}

export interface LocalReproducibilityBundleVerification {
  valid: boolean
  file_name: string
  bundle_schema: string
  generated_at: string
  bundle_sha256_valid: boolean
  manifest_sha256_valid: boolean
  dossier_sha256_valid: boolean
  all_domain_hashes_valid: boolean
  cross_check_valid: boolean
  schema_registry_valid: boolean
  privacy_guards_intact: boolean
  claimed_bundle_sha256: string
  recomputed_bundle_sha256: string
  claimed_manifest_sha256: string
  recomputed_manifest_sha256: string
  claimed_dossier_sha256: string
  recomputed_dossier_sha256: string
  domain_count: number
  table_count: number
  schema_registry_count: number
  compliance_attestation: BundleComplianceAttestationCheck
  reasons: string[]
}

export function fetchReproducibilityBundle(signal?: AbortSignal): Promise<ReproducibilityBundle> {
  return api<ReproducibilityBundle>('/personal/evidence/reproducibility-bundle', { signal })
}

function sortJsonKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortJsonKeysDeep)
  }
  if (value !== null && typeof value === 'object') {
    const src = value as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(src).sort()) {
      out[key] = sortJsonKeysDeep(src[key])
    }
    return out
  }
  return value
}

export async function computeReproducibilityBundleSha256(bundle: ReproducibilityBundle): Promise<string> {
  const payload = {
    schema: bundle.schema,
    generated_at: bundle.generated_at,
    scope_notice: bundle.scope_notice,
    abstention_statement: bundle.abstention_statement,
    manifest: bundle.manifest,
    consolidated_dossier: bundle.consolidated_dossier,
    schema_registry: bundle.schema_registry,
    integrity_cross_check: bundle.integrity_cross_check,
  } as Record<string, unknown>
  // HIAR: o atestado HIAT embutido integra o bundle_sha256; pacotes legados sem o campo mantêm o payload anterior.
  if (bundle.compliance_attestation !== undefined) {
    payload.compliance_attestation = bundle.compliance_attestation
  }
  return sha256HexUtf8(sortJsonKeysDeep(payload))
}

function bundleDomainSourceAudit(bundle: ReproducibilityBundle, domainKey: string): unknown {
  const domains = bundle.consolidated_dossier?.domains
  if (!Array.isArray(domains)) return null
  const found = domains.find((d) => d && d.domain_key === domainKey) as unknown as Record<string, unknown> | undefined
  return found?.source_audit_sha256 ?? null
}

function bundleComponentDigest(bundle: ReproducibilityBundle, componentKey: string, domainKey: string): unknown {
  const components = (bundle.manifest as unknown as { component_digests?: unknown })?.component_digests
  if (Array.isArray(components)) {
    const found = components.find(
      (c) => c && typeof c === 'object' && (c as Record<string, unknown>).component_key === componentKey,
    ) as Record<string, unknown> | undefined
    if (found && typeof found.sha256 === 'string') return found.sha256
  }
  return bundleDomainSourceAudit(bundle, domainKey)
}

/** HIAR: confere o atestado HIAT embutido e o cruzamento 1-a-1 dos 5 digests de origem com os artefatos do pacote. */
export async function verifyBundleComplianceAttestation(
  bundle: ReproducibilityBundle,
  fileName: string,
): Promise<BundleComplianceAttestationCheck> {
  const embedded = (bundle as unknown as Record<string, unknown>).compliance_attestation
  if (embedded === undefined || embedded === null) {
    return {
      compliance_attestation_present: false,
      compliance_attestation_valid: null,
      attestation_sha256_valid: null,
      source_digests_cross_match: null,
      declared_attestation_sha256: null,
      recomputed_attestation_sha256: null,
      total_invariants: null,
      met_count: null,
      pending_count: null,
      descriptive_observation_count: null,
      source_digest_checks: [],
      reasons: [],
    }
  }
  const reasons: string[] = []
  let attValid = false
  let shaValid = false
  let declared: string | null = null
  let recomputed: string | null = null
  let total: number | null = null
  let met: number | null = null
  let pending: number | null = null
  let obs: number | null = null
  try {
    const ver = await verifyComplianceAttestationOffline(embedded, `${fileName}#compliance_attestation`)
    attValid = ver.valid
    shaValid = ver.attestation_sha256_valid
    declared = ver.declared_attestation_sha256
    recomputed = ver.recomputed_attestation_sha256
    total = ver.total_invariants
    met = ver.met_count
    pending = ver.pending_count
    obs = ver.descriptive_observation_count
    reasons.push(...ver.reasons.map((r) => `Atestado HIAT embutido: ${r}`))
  } catch (failure: unknown) {
    reasons.push(
      `Atestado HIAT embutido estruturalmente inválido: ${failure instanceof Error ? failure.message : 'erro desconhecido'}`,
    )
  }
  const digests =
    embedded && typeof embedded === 'object' && !Array.isArray(embedded)
      ? ((embedded as Record<string, unknown>).source_digests as Record<string, unknown> | undefined)
      : undefined
  const refs: Array<[string, string, unknown]> = [
    ['master_sha256', 'consolidated_dossier.master_sha256', bundle.consolidated_dossier?.master_sha256 ?? null],
    ['manifest_sha256', 'manifest.manifest_sha256', bundle.manifest?.manifest_sha256 ?? null],
    ['governance_sha256', 'hicg_governance', bundleComponentDigest(bundle, 'hicg_governance', 'governanca-consentimento')],
    [
      'structural_integrity_sha256',
      'hisi_structural_integrity',
      bundleComponentDigest(bundle, 'hisi_structural_integrity', 'integridade-estrutural'),
    ],
    ['atlas_coverage_sha256', 'hiac_atlas_coverage', bundleComponentDigest(bundle, 'hiac_atlas_coverage', 'cobertura-atlas-dominios')],
  ]
  const checks: BundleComplianceDigestCheck[] = refs.map(([digestKey, reference, refValue]) => {
    const attested = digests && typeof digests === 'object' ? digests[digestKey] : undefined
    const match = isLowerSha256Hex(attested) && isLowerSha256Hex(refValue) && attested === refValue
    if (!match) {
      reasons.push(
        `Digest de origem divergente: compliance_attestation.source_digests.${digestKey} não corresponde a ${reference} do pacote.`,
      )
    }
    return {
      digest_key: digestKey,
      bundle_reference: reference,
      attested_sha256: typeof attested === 'string' ? attested : null,
      bundle_sha256: typeof refValue === 'string' ? refValue : null,
      match,
    }
  })
  const crossMatch = checks.length === 5 && checks.every((c) => c.match)
  return {
    compliance_attestation_present: true,
    compliance_attestation_valid: attValid && crossMatch,
    attestation_sha256_valid: shaValid,
    source_digests_cross_match: crossMatch,
    declared_attestation_sha256: declared,
    recomputed_attestation_sha256: recomputed,
    total_invariants: total,
    met_count: met,
    pending_count: pending,
    descriptive_observation_count: obs,
    source_digest_checks: checks,
    reasons,
  }
}

/**
 * Contagens de domínios aceitas na verificação cruzada do pacote HIAB: 14 (dossiê atual com o domínio
 * HIAT integrado) e 13 (pacotes legados anteriores à integração da HIAT como 14º domínio).
 */
export const SUPPORTED_CONSOLIDATED_DOMAIN_COUNTS: readonly number[] = [13, 14]

export function isSupportedConsolidatedDomainCount(count: number): boolean {
  return SUPPORTED_CONSOLIDATED_DOMAIN_COUNTS.includes(count)
}

export async function verifyReproducibilityBundleOffline(
  raw: unknown,
  fileName: string,
): Promise<LocalReproducibilityBundleVerification> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('O arquivo enviado não contém um objeto JSON válido de pacote HIAB.')
  }
  const obj = raw as Record<string, unknown>
  if (obj.schema !== REPRODUCIBILITY_BUNDLE_SCHEMA) {
    throw new Error(
      `Esquema inválido: "${String(obj.schema ?? 'ausente')}" (esperado "${REPRODUCIBILITY_BUNDLE_SCHEMA}").`,
    )
  }
  if (
    typeof obj.generated_at !== 'string' ||
    typeof obj.scope_notice !== 'string' ||
    typeof obj.abstention_statement !== 'string' ||
    !obj.manifest ||
    typeof obj.manifest !== 'object' ||
    !obj.consolidated_dossier ||
    typeof obj.consolidated_dossier !== 'object' ||
    !Array.isArray(obj.schema_registry) ||
    !obj.integrity_cross_check ||
    typeof obj.integrity_cross_check !== 'object' ||
    !obj.integrity ||
    typeof obj.integrity !== 'object'
  ) {
    throw new Error('Estrutura incompleta no pacote HIAB: campos obrigatórios ausentes.')
  }

  const bundle = obj as unknown as ReproducibilityBundle
  const recomputedBundleSha = await computeReproducibilityBundleSha256(bundle)
  const bundleShaValid =
    bundle.integrity.hash_algorithm === 'sha256' &&
    bundle.integrity.canonicalization === 'rfc8785_sorted_keys_utf8' &&
    recomputedBundleSha === bundle.integrity.bundle_sha256

  const [manifestVer, dossierVer] = await Promise.all([
    verifyLocalSnapshotOffline(bundle.manifest, `${fileName}#manifest`),
    verifyLocalSnapshotOffline(bundle.consolidated_dossier, `${fileName}#dossier`),
  ])

  const recomputedManifestSha = manifestVer.recomputed_manifest_sha256 ?? ''
  const recomputedDossierSha = dossierVer.recomputed_master_sha256

  const manifestShaValid =
    manifestVer.manifest_sha256_valid === true &&
    bundle.integrity.manifest_sha256 === manifestVer.claimed_manifest_sha256 &&
    bundle.integrity.manifest_sha256 === recomputedManifestSha

  const dossierShaValid =
    dossierVer.master_sha256_valid &&
    bundle.integrity.dossier_sha256 === dossierVer.claimed_master_sha256 &&
    bundle.integrity.dossier_sha256 === recomputedDossierSha

  const allDomainHashesValid =
    manifestVer.all_domain_hashes_valid && dossierVer.all_domain_hashes_valid

  const mDomains = bundle.manifest.domains ?? []
  const dDomains = bundle.consolidated_dossier.domains ?? []
  const domainsCrossMatch =
    mDomains.length === dDomains.length &&
    mDomains.every(
      (m, idx) =>
        m.domain_key === dDomains[idx]?.domain_key &&
        m.domain_sha256 === dDomains[idx]?.domain_sha256,
    )

  const cross = bundle.integrity_cross_check
  const crossCheckValid =
    cross.manifest_matches_dossier_sha256 === true &&
    manifestVer.recomputed_master_sha256 === recomputedDossierSha &&
    domainsCrossMatch &&
    isSupportedConsolidatedDomainCount(cross.domain_count) &&
    cross.domain_count === dossierVer.domain_count &&
    cross.domain_count === manifestVer.domain_count &&
    cross.table_count === 12 &&
    dossierVer.table_count === 12 &&
    manifestVer.table_count === 12

  const schemaRegistryValid =
    bundle.schema_registry.length > 0 &&
    cross.schema_registry_count === bundle.schema_registry.length &&
    bundle.schema_registry.every(
      (entry) =>
        typeof entry.schema_id === 'string' &&
        entry.schema_id.length > 0 &&
        entry.pii_policy === 'zero_pii_descriptive_only' &&
        typeof entry.description_pt === 'string',
    )

  const excluded = new Set(Array.isArray(cross.private_fields_excluded) ? cross.private_fields_excluded : [])
  const privacyGuardsIntact =
    excluded.has('personal_entries.narrative') &&
    excluded.has('personal_profile.alias') &&
    manifestVer.privacy_guards_intact &&
    dossierVer.privacy_guards_intact

  const attestationCheck = await verifyBundleComplianceAttestation(bundle, fileName)
  const attestationOk =
    !attestationCheck.compliance_attestation_present || attestationCheck.compliance_attestation_valid === true

  const reasons: string[] = []
  if (!bundleShaValid) reasons.push('bundle_sha256 divergente do conteúdo canônico recalculado.')
  if (!manifestShaValid || !manifestVer.self_integrity_valid) reasons.push('manifest_sha256 ou integridade do manifesto HIAE inválida.')
  if (!dossierShaValid || !dossierVer.self_integrity_valid) reasons.push('dossier_sha256 ou integridade do dossiê HICP inválida.')
  if (!allDomainHashesValid) reasons.push('Um ou mais hashes de domínio (domain_sha256) estão adulterados.')
  if (!crossCheckValid) reasons.push(`Verificação cruzada Manifesto ↔ Dossiê (${cross.domain_count} domínios / 12 tabelas; aceitos 14 domínios ou 13 em pacotes legados) falhou.`)
  if (!schemaRegistryValid) reasons.push('Catálogo de esquemas analíticos inconsistente.')
  if (!privacyGuardsIntact) reasons.push('Salvaguardas de exclusão de campos privados (PII) violadas.')
  if (!attestationOk) reasons.push(...attestationCheck.reasons)

  const valid =
    bundleShaValid &&
    manifestShaValid &&
    dossierShaValid &&
    manifestVer.self_integrity_valid &&
    dossierVer.self_integrity_valid &&
    allDomainHashesValid &&
    crossCheckValid &&
    schemaRegistryValid &&
    privacyGuardsIntact &&
    attestationOk

  return {
    valid,
    file_name: fileName,
    bundle_schema: bundle.schema,
    generated_at: bundle.generated_at,
    bundle_sha256_valid: bundleShaValid,
    manifest_sha256_valid: manifestShaValid,
    dossier_sha256_valid: dossierShaValid,
    all_domain_hashes_valid: allDomainHashesValid,
    cross_check_valid: crossCheckValid,
    schema_registry_valid: schemaRegistryValid,
    privacy_guards_intact: privacyGuardsIntact,
    claimed_bundle_sha256: bundle.integrity.bundle_sha256,
    recomputed_bundle_sha256: recomputedBundleSha,
    claimed_manifest_sha256: bundle.integrity.manifest_sha256,
    recomputed_manifest_sha256: recomputedManifestSha,
    claimed_dossier_sha256: bundle.integrity.dossier_sha256,
    recomputed_dossier_sha256: recomputedDossierSha,
    domain_count: dossierVer.domain_count,
    table_count: dossierVer.table_count,
    schema_registry_count: bundle.schema_registry.length,
    compliance_attestation: attestationCheck,
    reasons,
  }
}

export function buildPrintableReproducibilityBundleHtml(
  bundle: ReproducibilityBundle,
  exportedAt: string,
): string {
  const esc = escapeArchivalHtml
  const crossRows = [
    ['Pacote canônico (bundle_sha256)', bundle.integrity.bundle_sha256, `${bundle.integrity.hash_algorithm} / ${bundle.integrity.canonicalization}`],
    ['Manifesto arquivável (manifest_sha256)', bundle.integrity.manifest_sha256, 'HIAE embutido'],
    ['Dossiê consolidado (dossier_sha256)', bundle.integrity.dossier_sha256, 'HICP embutido'],
    ['Paridade Manifesto ↔ Dossiê', bundle.integrity_cross_check.manifest_matches_dossier_sha256 ? 'OK' : 'FALHA', `${bundle.integrity_cross_check.domain_count} domínios · ${bundle.integrity_cross_check.table_count} tabelas`],
    ['Catálogo de esquemas analíticos', String(bundle.integrity_cross_check.schema_registry_count), 'zero_pii_descriptive_only'],
    ['Campos privados excluídos (zero PII)', bundle.integrity_cross_check.private_fields_excluded.join(', '), 'nunca lidos ou serializados'],
  ]
    .map(
      ([label, value, detail]) =>
        `<tr><td>${esc(label)}</td><td><code>${esc(value)}</code></td><td>${esc(detail)}</td></tr>`,
    )
    .join('')

  const registryRows = bundle.schema_registry
    .map(
      (entry) =>
        `<tr><td><code>${esc(entry.schema_id)}</code></td><td>${esc(entry.category)}</td><td><code>${esc(entry.canonical_hash_field ?? '—')}</code></td><td><code>${esc(entry.pii_policy)}</code></td><td>${esc(entry.description_pt)}</td></tr>`,
    )
    .join('')

  const domainRows = bundle.consolidated_dossier.domains
    .map(
      (d) =>
        `<tr><td>${esc(d.phase_code)}</td><td><code>${esc(d.domain_key)}</code></td><td>${esc(d.record_count)}</td><td><code>${esc(d.domain_sha256)}</code></td></tr>`,
    )
    .join('')

  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>HIRS Ultra — Relatório Offline do Pacote de Reprodutibilidade (HIAB)</title>',
    '<style>',
    'body{font-family:system-ui,-apple-system,Segoe UI,Roboto,DejaVu Sans,sans-serif;color:#111827;background:#ffffff;margin:24px;line-height:1.45;}',
    'h1,h2{color:#0f172a;margin:0 0 8px 0;}',
    'h2{margin-top:20px;font-size:1.1rem;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}',
    'table{width:100%;border-collapse:collapse;margin-top:8px;font-size:0.86rem;}',
    'th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;word-break:break-word;}',
    'th{background:#f8fafc;}',
    'code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.8rem;word-break:break-all;}',
    '.sub{color:#475569;font-size:0.84rem;}',
    '.abstention{margin-top:20px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:0.86rem;}',
    '@media print{body{margin:12mm;} section{break-inside:avoid;}}',
    '</style>',
    '</head>',
    '<body>',
    '<header>',
    '<h1>HIRS Ultra — Pacote Portátil de Reprodutibilidade Científica (HIAB)</h1>',
    `<p class="sub">Exportado em ${esc(exportedAt)} | Gerado pelo servidor em ${esc(bundle.generated_at)} | Esquema <code>${esc(bundle.schema)}</code></p>`,
    `<p>${esc(bundle.scope_notice)}</p>`,
    '</header>',
    '<section>',
    '<h2>Matriz de Verificação Cruzada</h2>',
    '<table><thead><tr><th>Item</th><th>Valor / SHA-256</th><th>Observação</th></tr></thead>',
    `<tbody>${crossRows}</tbody></table>`,
    '</section>',
    '<section>',
    `<h2>Catálogo de Esquemas Analíticos (${esc(bundle.schema_registry.length)})</h2>`,
    '<table><thead><tr><th>Schema ID</th><th>Categoria</th><th>Campo Hash Canônico</th><th>Política PII</th><th>Descrição</th></tr></thead>',
    `<tbody>${registryRows}</tbody></table>`,
    '</section>',
    '<section>',
    `<h2>Domínios Consolidados (${esc(bundle.consolidated_dossier.domains.length)})</h2>`,
    '<table><thead><tr><th>Fase</th><th>Domínio</th><th>Registros</th><th>domain_sha256</th></tr></thead>',
    `<tbody>${domainRows}</tbody></table>`,
    '</section>',
    `<section class="abstention"><strong>Abstenção científica explícita:</strong> ${esc(bundle.abstention_statement)}</section>`,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

// === HIAG: Cadeia de Custódia Criptográfica & Auditoria em Lote (WebCrypto offline) ===

export const CUSTODY_LEDGER_SCHEMA = 'hirs-ultra.analysis.custody-ledger/v1'
export const CUSTODY_LEDGER_VERIFICATION_SCHEMA = 'hirs-ultra.analysis.custody-ledger-verification/v1'
export const CUSTODY_LEDGER_VERSION = 1
export const CUSTODY_GENESIS_SHA256 = '0'.repeat(64)
export const CUSTODY_ABSTENTION_TEXT =
  'Livro-razão criptográfico estritamente descritivo de cadeia de custódia para auditoria ' +
  'e reprodutibilidade offline de artefatos HIRS Ultra. Registra exclusivamente hashes ' +
  'SHA-256 encadeados, esquemas declarados e status de verificação estrutural, mantendo ' +
  'abstenção explícita de inferência conjunta ou clínica e nunca representando escore ' +
  'composto, tendência, progressão clínica, confiabilidade, ranking ou diagnóstico.'

export type CustodyArtifactKind =
  | 'consolidated_dossier'
  | 'archival_manifest'
  | 'reproducibility_bundle'
  | 'reproducibility_zip'
  | 'compliance_attestation'
  | 'atlas_domain_coverage'
  | 'consent_governance_audit'
  | 'structural_integrity_audit'
  | 'ontology_integrity_audit'
  | 'scientific_reference_audit'
  | 'protocol_indicator_audit'
  | 'auxiliary_catalog_audit'
  | 'operational_catalog_audit'
  | 'catalog_governance_summary'
  | 'unified_matrix_summary'
  | 'curriculum_matrix'

const ONTOLOGY_INTEGRITY_AUDIT_SCHEMA = 'hirs-ultra.analysis.ontology-integrity-audit/v1'
const SCIENTIFIC_REFERENCE_AUDIT_SCHEMA = 'hirs-ultra.analysis.scientific-reference-audit/v1'
const PROTOCOL_INDICATOR_AUDIT_SCHEMA = 'hirs-ultra.analysis.protocol-indicator-audit/v1'
const AUXILIARY_CATALOG_AUDIT_SCHEMA = 'hirs-ultra.analysis.auxiliary-catalog-audit/v1'
const OPERATIONAL_CATALOG_AUDIT_SCHEMA = 'hirs-ultra.analysis.operational-catalogs-audit/v1'
const CATALOG_GOVERNANCE_SUMMARY_SCHEMA = 'hirs-ultra.analysis.catalog-governance-summary/v1'
const UNIFIED_MATRIX_SUMMARY_SCHEMA = 'hirs-ultra.catalog.unified-matrix-summary/v1'
const UNIFIED_MATRIX_SUMMARY_SCHEMA_V2 = 'hirs-ultra.catalog.unified-matrix-summary/v2'
const UNIFIED_MATRIX_SUMMARY_SCHEMA_V3 = 'hirs-ultra.catalog.unified-matrix-summary/v3'
const UNIFIED_UNLINKED_STATUS = 'não declarado'
const CURRICULUM_COMPONENT_MATRIX_ID = 'curriculum_questionnaire_curation'
const CURRICULUM_MATRIX_SCHEMA = 'hirs-ultra.catalog.curriculum-matrix/v1'
const CATALOG_AUDIT_SCHEMA_TO_KIND: Record<string, CustodyArtifactKind> = {
  [ONTOLOGY_INTEGRITY_AUDIT_SCHEMA]: 'ontology_integrity_audit',
  [SCIENTIFIC_REFERENCE_AUDIT_SCHEMA]: 'scientific_reference_audit',
  [PROTOCOL_INDICATOR_AUDIT_SCHEMA]: 'protocol_indicator_audit',
  [AUXILIARY_CATALOG_AUDIT_SCHEMA]: 'auxiliary_catalog_audit',
  [OPERATIONAL_CATALOG_AUDIT_SCHEMA]: 'operational_catalog_audit',
  [CATALOG_GOVERNANCE_SUMMARY_SCHEMA]: 'catalog_governance_summary',
}

export interface CustodyLedgerEntry {
  sequence_index: number
  artifact_label: string
  artifact_kind: CustodyArtifactKind
  detected_schema: string
  generated_at: string | null
  canonical_sha256: string
  raw_file_sha256: string | null
  valid: boolean
  errors: string[]
  prev_entry_sha256: string
  entry_sha256: string
}

export interface CustodyLedgerSummary {
  total_artifacts: number
  valid_artifacts: number
  invalid_artifacts: number
  all_artifacts_valid: boolean
}

export interface CustodyLedger {
  schema: typeof CUSTODY_LEDGER_SCHEMA
  version: number
  hash_algorithm: 'sha256'
  canonicalization: 'rfc8785_sorted_keys_utf8'
  genesis_sha256: string
  abstention_statement: string
  summary: CustodyLedgerSummary
  entries: CustodyLedgerEntry[]
  ledger_sha256: string
}

export interface CustodyLedgerEntryCheck {
  sequence_index: number
  expected_sequence_index: number
  sequence_index_valid: boolean
  artifact_label: string
  artifact_kind: string
  detected_schema: string
  generated_at: string | null
  canonical_sha256: string
  artifact_valid: boolean
  claimed_prev_entry_sha256: string
  expected_prev_entry_sha256: string
  prev_link_valid: boolean
  claimed_entry_sha256: string
  recomputed_entry_sha256: string
  entry_sha256_valid: boolean
  entry_intact: boolean
}

export interface CustodyLedgerVerification {
  schema: typeof CUSTODY_LEDGER_VERIFICATION_SCHEMA
  file_name: string
  ledger_schema: string
  version: number
  ledger_valid: boolean
  chain_intact: boolean
  all_artifacts_valid: boolean
  summary_counts_valid: boolean
  claimed_ledger_sha256: string
  recomputed_ledger_sha256: string
  ledger_sha256_valid: boolean
  total_artifacts: number
  valid_artifacts: number
  invalid_artifacts: number
  entry_checks: CustodyLedgerEntryCheck[]
  reasons: string[]
  abstention_statement: string
}

export interface LocalCustodyArtifactInput {
  label: string
  raw: unknown
  rawFileSha256?: string | null
}

function custodyEntryHashPayload(entry: {
  sequence_index: number
  artifact_label: string
  artifact_kind: string
  detected_schema: string
  generated_at: string | null
  canonical_sha256: string
  valid: boolean
  prev_entry_sha256: string
}): Record<string, unknown> {
  return {
    sequence_index: entry.sequence_index,
    artifact_label: entry.artifact_label,
    artifact_kind: entry.artifact_kind,
    detected_schema: entry.detected_schema,
    generated_at: entry.generated_at,
    canonical_sha256: entry.canonical_sha256,
    valid: entry.valid,
    prev_entry_sha256: entry.prev_entry_sha256,
  }
}

export async function computeCustodyEntrySha256(entry: {
  sequence_index: number
  artifact_label: string
  artifact_kind: string
  detected_schema: string
  generated_at: string | null
  canonical_sha256: string
  valid: boolean
  prev_entry_sha256: string
}): Promise<string> {
  return sha256HexUtf8(sortJsonKeysDeep(custodyEntryHashPayload(entry)))
}

export async function computeCustodyLedgerSha256(ledger: {
  schema: string
  version: number
  abstention_statement: string
  summary: CustodyLedgerSummary
  entries: Array<{
    sequence_index: number
    artifact_label: string
    artifact_kind: string
    detected_schema: string
    generated_at: string | null
    canonical_sha256: string
    valid: boolean
    prev_entry_sha256: string
    entry_sha256: string
  }>
}): Promise<string> {
  const payload = {
    schema: ledger.schema,
    version: ledger.version,
    abstention_statement: ledger.abstention_statement,
    summary: {
      total_artifacts: ledger.summary.total_artifacts,
      valid_artifacts: ledger.summary.valid_artifacts,
      invalid_artifacts: ledger.summary.invalid_artifacts,
      all_artifacts_valid: ledger.summary.all_artifacts_valid,
    },
    entries: ledger.entries.map((e) => ({
      ...custodyEntryHashPayload(e),
      entry_sha256: e.entry_sha256,
    })),
  }
  return sha256HexUtf8(sortJsonKeysDeep(payload))
}

export async function sha256HexRawText(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function buildCustodyLedgerOffline(
  inputs: LocalCustodyArtifactInput[],
): Promise<CustodyLedger> {
  if (inputs.length === 0) {
    throw new Error('Adicione ao menos 1 artefato JSON válido para montar a cadeia de custódia.')
  }

  const collected: Array<{
    input_index: number
    artifact_label: string
    artifact_kind: CustodyArtifactKind
    detected_schema: string
    generated_at: string | null
    canonical_sha256: string
    raw_file_sha256: string | null
    valid: boolean
    errors: string[]
  }> = []

  for (let i = 0; i < inputs.length; i += 1) {
    const item = inputs[i]
    const obj = item.raw && typeof item.raw === 'object' && !Array.isArray(item.raw)
      ? (item.raw as Record<string, unknown>)
      : null
    if (!obj) {
      throw new Error(`Artefato "${item.label}" não contém um objeto JSON válido.`)
    }

    if (obj.schema === REPRODUCIBILITY_BUNDLE_SCHEMA) {
      const ver = await verifyReproducibilityBundleOffline(item.raw, item.label)
      collected.push({
        input_index: i,
        artifact_label: item.label,
        artifact_kind: 'reproducibility_bundle',
        detected_schema: REPRODUCIBILITY_BUNDLE_SCHEMA,
        generated_at: ver.generated_at,
        canonical_sha256: ver.recomputed_bundle_sha256,
        raw_file_sha256: item.rawFileSha256 ?? null,
        valid: ver.valid,
        errors: ver.reasons,
      })
    } else if (obj.schema === COMPLIANCE_ATTESTATION_SCHEMA) {
      const ver = await verifyComplianceAttestationOffline(item.raw, item.label)
      collected.push({
        input_index: i,
        artifact_label: item.label,
        artifact_kind: 'compliance_attestation',
        detected_schema: COMPLIANCE_ATTESTATION_SCHEMA,
        generated_at: ver.generated_at,
        canonical_sha256: ver.recomputed_attestation_sha256,
        raw_file_sha256: item.rawFileSha256 ?? null,
        valid: ver.valid,
        errors: ver.reasons,
      })
    } else if (obj.schema === ATLAS_DOMAIN_COVERAGE_SCHEMA) {
      const ver = await verifyAtlasDomainCoverageOffline(item.raw, item.label)
      collected.push({
        input_index: i,
        artifact_label: item.label,
        artifact_kind: 'atlas_domain_coverage',
        detected_schema: ATLAS_DOMAIN_COVERAGE_SCHEMA,
        generated_at: ver.generated_at,
        canonical_sha256: ver.recomputed_atlas_coverage_sha256,
        raw_file_sha256: item.rawFileSha256 ?? null,
        valid: ver.atlas_coverage_valid,
        errors: ver.errors,
      })
    } else if (obj.schema === CONSENT_GOVERNANCE_SCHEMA) {
      const ver = await verifyConsentGovernanceOffline(item.raw, item.label)
      collected.push({
        input_index: i,
        artifact_label: item.label,
        artifact_kind: 'consent_governance_audit',
        detected_schema: CONSENT_GOVERNANCE_SCHEMA,
        generated_at: ver.generated_at,
        canonical_sha256: ver.recomputed_governance_sha256,
        raw_file_sha256: item.rawFileSha256 ?? null,
        valid: ver.governance_valid,
        errors: ver.errors,
      })
    } else if (obj.schema === STRUCTURAL_INTEGRITY_SCHEMA) {
      const ver = await verifyStructuralIntegrityOffline(item.raw, item.label)
      collected.push({
        input_index: i,
        artifact_label: item.label,
        artifact_kind: 'structural_integrity_audit',
        detected_schema: STRUCTURAL_INTEGRITY_SCHEMA,
        generated_at: ver.generated_at,
        canonical_sha256: ver.recomputed_structural_integrity_sha256,
        raw_file_sha256: item.rawFileSha256 ?? null,
        valid: ver.structural_integrity_valid,
        errors: ver.errors,
      })
    } else if (
      obj.schema === UNIFIED_MATRIX_SUMMARY_SCHEMA ||
      obj.schema === UNIFIED_MATRIX_SUMMARY_SCHEMA_V2 ||
      obj.schema === UNIFIED_MATRIX_SUMMARY_SCHEMA_V3 ||
      obj.schema === CURRICULUM_MATRIX_SCHEMA
    ) {
      // Lote Accelerated 13: matrizes de catálogo como tipos de artefato da cadeia de custódia.
      // Mesma verificação WebCrypto da auditoria de catálogos (digest, abstenção, privacidade, estrutura).
      const ver = await verifyCatalogAuditOffline(item.raw, item.label)
      collected.push({
        input_index: i,
        artifact_label: item.label,
        artifact_kind: obj.schema === CURRICULUM_MATRIX_SCHEMA ? 'curriculum_matrix' : 'unified_matrix_summary',
        detected_schema: ver.detected_schema,
        generated_at: typeof obj.generated_at === 'string' ? obj.generated_at : null,
        canonical_sha256: ver.recomputed_audit_sha256,
        raw_file_sha256: item.rawFileSha256 ?? null,
        valid: ver.catalog_audit_valid,
        errors: ver.errors,
      })
    } else if (typeof obj.schema === 'string' && obj.schema in CATALOG_AUDIT_SCHEMA_TO_KIND) {
      const ver = await verifyCatalogAuditOffline(item.raw, item.label)
      collected.push({
        input_index: i,
        artifact_label: item.label,
        artifact_kind: CATALOG_AUDIT_SCHEMA_TO_KIND[obj.schema],
        detected_schema: ver.detected_schema,
        generated_at: typeof obj.generated_at === 'string' ? obj.generated_at : null,
        canonical_sha256: ver.recomputed_audit_sha256,
        raw_file_sha256: item.rawFileSha256 ?? null,
        valid: ver.catalog_audit_valid,
        errors: ver.errors,
      })
    } else {
      const ver = await verifyLocalSnapshotOffline(item.raw, item.label)
      const isArchival = ver.is_archival_manifest
      const errs: string[] = []
      if (!ver.master_sha256_valid) errs.push('master_sha256 inválido')
      if (!ver.all_domain_hashes_valid) errs.push('divergência em domain_sha256')
      if (!ver.privacy_guards_intact) errs.push('violação de salvaguarda de privacidade')
      if (isArchival) {
        if (ver.manifest_sha256_valid === false) errs.push('manifest_sha256 inválido')
        if (ver.component_digests_valid === false) errs.push('component_digests inválido')
      }
      collected.push({
        input_index: i,
        artifact_label: item.label,
        artifact_kind: isArchival ? 'archival_manifest' : 'consolidated_dossier',
        detected_schema: ver.snapshot_schema,
        generated_at: ver.snapshot_generated_at,
        canonical_sha256: isArchival
          ? (ver.recomputed_manifest_sha256 ?? ver.recomputed_master_sha256)
          : ver.recomputed_master_sha256,
        raw_file_sha256: item.rawFileSha256 ?? null,
        valid: ver.self_integrity_valid,
        errors: errs,
      })
    }
  }

  collected.sort((a, b) => {
    const ka = a.generated_at ?? ''
    const kb = b.generated_at ?? ''
    if (ka !== kb) return ka < kb ? -1 : 1
    return a.input_index - b.input_index
  })

  const entries: CustodyLedgerEntry[] = []
  let prevHash = CUSTODY_GENESIS_SHA256
  for (let i = 0; i < collected.length; i += 1) {
    const item = collected[i]
    const draftEntry = {
      sequence_index: i + 1,
      artifact_label: item.artifact_label,
      artifact_kind: item.artifact_kind,
      detected_schema: item.detected_schema,
      generated_at: item.generated_at,
      canonical_sha256: item.canonical_sha256,
      raw_file_sha256: item.raw_file_sha256,
      valid: item.valid,
      errors: item.errors,
      prev_entry_sha256: prevHash,
    }
    const entrySha = await computeCustodyEntrySha256(draftEntry)
    entries.push({ ...draftEntry, entry_sha256: entrySha })
    prevHash = entrySha
  }

  const totalArtifacts = entries.length
  const validArtifacts = entries.filter((e) => e.valid).length
  const invalidArtifacts = totalArtifacts - validArtifacts
  const summary: CustodyLedgerSummary = {
    total_artifacts: totalArtifacts,
    valid_artifacts: validArtifacts,
    invalid_artifacts: invalidArtifacts,
    all_artifacts_valid: invalidArtifacts === 0 && totalArtifacts > 0,
  }

  const baseLedger = {
    schema: CUSTODY_LEDGER_SCHEMA as typeof CUSTODY_LEDGER_SCHEMA,
    version: CUSTODY_LEDGER_VERSION,
    hash_algorithm: 'sha256' as const,
    canonicalization: 'rfc8785_sorted_keys_utf8' as const,
    genesis_sha256: CUSTODY_GENESIS_SHA256,
    abstention_statement: CUSTODY_ABSTENTION_TEXT,
    summary,
    entries,
  }
  const ledgerSha = await computeCustodyLedgerSha256(baseLedger)
  return { ...baseLedger, ledger_sha256: ledgerSha }
}

export function fetchCustodyLedger(signal?: AbortSignal): Promise<CustodyLedger> {
  return api<CustodyLedger>('/personal/evidence/custody-ledger', { signal })
}

export async function appendCustodyLedgerOffline(
  baseLedgerRaw: unknown,
  baseFileName: string,
  newInputs: LocalCustodyArtifactInput[],
): Promise<CustodyLedger> {
  if (newInputs.length === 0) {
    throw new Error('Selecione ao menos 1 novo artefato JSON para anexar ao livro-razão.')
  }
  const baseCheck = await verifyCustodyLedgerOffline(baseLedgerRaw, baseFileName)
  if (!baseCheck.ledger_valid) {
    const details = baseCheck.reasons.length > 0 ? ` (${baseCheck.reasons.join('; ')})` : ''
    throw new Error(`Livro-razão base "${baseFileName}" falhou na verificação WebCrypto${details}. Anexação bloqueada para preservar a integridade da cadeia.`)
  }
  const baseObj = baseLedgerRaw as Record<string, unknown>
  const rawBaseEntries = baseObj.entries as Array<Record<string, unknown>>
  const baseEntries: CustodyLedgerEntry[] = rawBaseEntries.map((e) => ({
    sequence_index: Number(e.sequence_index),
    artifact_label: String(e.artifact_label),
    artifact_kind: String(e.artifact_kind) as CustodyArtifactKind,
    detected_schema: String(e.detected_schema),
    generated_at: typeof e.generated_at === 'string' ? e.generated_at : null,
    canonical_sha256: String(e.canonical_sha256),
    raw_file_sha256: typeof e.raw_file_sha256 === 'string' ? e.raw_file_sha256 : null,
    valid: Boolean(e.valid),
    errors: Array.isArray(e.errors) ? e.errors.map(String) : [],
    prev_entry_sha256: String(e.prev_entry_sha256),
    entry_sha256: String(e.entry_sha256),
  }))

  const newLedger = await buildCustodyLedgerOffline(newInputs)
  const entries: CustodyLedgerEntry[] = [...baseEntries]
  let prevHash = baseEntries[baseEntries.length - 1].entry_sha256
  let nextSeq = baseEntries.length + 1

  for (const item of newLedger.entries) {
    const draftEntry = {
      sequence_index: nextSeq,
      artifact_label: item.artifact_label,
      artifact_kind: item.artifact_kind,
      detected_schema: item.detected_schema,
      generated_at: item.generated_at,
      canonical_sha256: item.canonical_sha256,
      raw_file_sha256: item.raw_file_sha256,
      valid: item.valid,
      errors: item.errors,
      prev_entry_sha256: prevHash,
    }
    const entrySha = await computeCustodyEntrySha256(draftEntry)
    entries.push({ ...draftEntry, entry_sha256: entrySha })
    prevHash = entrySha
    nextSeq += 1
  }

  const totalArtifacts = entries.length
  const validArtifacts = entries.filter((e) => e.valid).length
  const invalidArtifacts = totalArtifacts - validArtifacts
  const summary: CustodyLedgerSummary = {
    total_artifacts: totalArtifacts,
    valid_artifacts: validArtifacts,
    invalid_artifacts: invalidArtifacts,
    all_artifacts_valid: invalidArtifacts === 0 && totalArtifacts > 0,
  }

  const abstention =
    typeof baseObj.abstention_statement === 'string' && baseObj.abstention_statement.trim() !== ''
      ? baseObj.abstention_statement
      : CUSTODY_ABSTENTION_TEXT

  const extendedBase = {
    schema: CUSTODY_LEDGER_SCHEMA as typeof CUSTODY_LEDGER_SCHEMA,
    version: CUSTODY_LEDGER_VERSION,
    hash_algorithm: 'sha256' as const,
    canonicalization: 'rfc8785_sorted_keys_utf8' as const,
    genesis_sha256: CUSTODY_GENESIS_SHA256,
    abstention_statement: abstention,
    summary,
    entries,
  }
  const ledgerSha = await computeCustodyLedgerSha256(extendedBase)
  return { ...extendedBase, ledger_sha256: ledgerSha }
}

// HILC — Carrega um livro-razão de custódia previamente exportado como cadeia em tela,
// sem exigir a anexação de um novo artefato. O arquivo é verificado antes via WebCrypto
// (verifyCustodyLedgerOffline); se falhar, o carregamento é bloqueado. As entradas são
// copiadas exatamente como registradas (mesmos sequence_index, entry_sha256 e
// prev_entry_sha256), sem reordenar nem recalcular hashes, e o ledger_sha256 declarado
// é preservado porque coincide com o valor recalculado quando a verificação é aprovada.
export async function loadCustodyLedgerOffline(
  ledgerRaw: unknown,
  fileName: string,
): Promise<CustodyLedger> {
  const check = await verifyCustodyLedgerOffline(ledgerRaw, fileName)
  if (!check.ledger_valid) {
    const details = check.reasons.length > 0 ? ` (${check.reasons.join('; ')})` : ''
    throw new Error(`Livro-razão "${fileName}" falhou na verificação WebCrypto${details}. Carregamento bloqueado; a cadeia em tela permanece inalterada.`)
  }
  const obj = ledgerRaw as Record<string, unknown>
  const rawEntries = obj.entries as Array<Record<string, unknown>>
  const entries: CustodyLedgerEntry[] = rawEntries.map((e) => ({
    sequence_index: Number(e.sequence_index),
    artifact_label: String(e.artifact_label),
    artifact_kind: String(e.artifact_kind) as CustodyArtifactKind,
    detected_schema: String(e.detected_schema),
    generated_at: typeof e.generated_at === 'string' ? e.generated_at : null,
    canonical_sha256: String(e.canonical_sha256),
    raw_file_sha256: typeof e.raw_file_sha256 === 'string' ? e.raw_file_sha256 : null,
    valid: Boolean(e.valid),
    errors: Array.isArray(e.errors) ? e.errors.map(String) : [],
    prev_entry_sha256: String(e.prev_entry_sha256),
    entry_sha256: String(e.entry_sha256),
  }))
  const summary = obj.summary as Record<string, unknown>
  return {
    schema: CUSTODY_LEDGER_SCHEMA as typeof CUSTODY_LEDGER_SCHEMA,
    version: CUSTODY_LEDGER_VERSION,
    hash_algorithm: 'sha256',
    canonicalization: 'rfc8785_sorted_keys_utf8',
    genesis_sha256: CUSTODY_GENESIS_SHA256,
    abstention_statement: String(obj.abstention_statement),
    summary: {
      total_artifacts: Number(summary.total_artifacts),
      valid_artifacts: Number(summary.valid_artifacts),
      invalid_artifacts: Number(summary.invalid_artifacts),
      all_artifacts_valid: Boolean(summary.all_artifacts_valid),
    },
    entries,
    ledger_sha256: String(obj.ledger_sha256),
  }
}

export async function verifyCustodyLedgerOffline(
  raw: unknown,
  fileName: string,
): Promise<CustodyLedgerVerification> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('O arquivo enviado não contém um objeto JSON válido de livro-razão HIAG.')
  }
  const obj = raw as Record<string, unknown>
  if (obj.schema !== CUSTODY_LEDGER_SCHEMA) {
    throw new Error(
      `Esquema inválido: "${String(obj.schema ?? 'ausente')}" (esperado "${CUSTODY_LEDGER_SCHEMA}").`,
    )
  }
  if (obj.version !== CUSTODY_LEDGER_VERSION) {
    throw new Error(`Versão não suportada: ${String(obj.version ?? 'ausente')} (esperada ${CUSTODY_LEDGER_VERSION}).`)
  }
  if (
    typeof obj.abstention_statement !== 'string' ||
    typeof obj.ledger_sha256 !== 'string' ||
    !obj.summary ||
    typeof obj.summary !== 'object' ||
    !Array.isArray(obj.entries) ||
    obj.entries.length === 0
  ) {
    throw new Error('Estrutura incompleta no livro-razão HIAG: campos obrigatórios ausentes.')
  }

  const summary = obj.summary as Record<string, unknown>
  if (
    typeof summary.total_artifacts !== 'number' ||
    typeof summary.valid_artifacts !== 'number' ||
    typeof summary.invalid_artifacts !== 'number' ||
    typeof summary.all_artifacts_valid !== 'boolean'
  ) {
    throw new Error('Resumo (summary) inválido no livro-razão HIAG.')
  }

  const parsedEntries: Array<{
    sequence_index: number
    artifact_label: string
    artifact_kind: string
    detected_schema: string
    generated_at: string | null
    canonical_sha256: string
    valid: boolean
    prev_entry_sha256: string
    entry_sha256: string
  }> = []

  for (let i = 0; i < obj.entries.length; i += 1) {
    const rawItem = obj.entries[i]
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      throw new Error(`Entrada entries[${i}] inválida no livro-razão HIAG.`)
    }
    const e = rawItem as Record<string, unknown>
    if (
      typeof e.sequence_index !== 'number' ||
      typeof e.artifact_label !== 'string' ||
      typeof e.artifact_kind !== 'string' ||
      typeof e.detected_schema !== 'string' ||
      (e.generated_at !== null && typeof e.generated_at !== 'string') ||
      typeof e.canonical_sha256 !== 'string' ||
      typeof e.valid !== 'boolean' ||
      typeof e.prev_entry_sha256 !== 'string' ||
      typeof e.entry_sha256 !== 'string'
    ) {
      throw new Error(`Campos obrigatórios ausentes ou inválidos em entries[${i}].`)
    }
    parsedEntries.push({
      sequence_index: e.sequence_index,
      artifact_label: e.artifact_label,
      artifact_kind: e.artifact_kind,
      detected_schema: e.detected_schema,
      generated_at: e.generated_at as string | null,
      canonical_sha256: e.canonical_sha256,
      valid: e.valid,
      prev_entry_sha256: e.prev_entry_sha256,
      entry_sha256: e.entry_sha256,
    })
  }

  const entryChecks: CustodyLedgerEntryCheck[] = []
  const reasons: string[] = []
  let allEntriesIntact = true

  for (let i = 0; i < parsedEntries.length; i += 1) {
    const entry = parsedEntries[i]
    const expectedSeq = i + 1
    const expectedPrev = i === 0 ? CUSTODY_GENESIS_SHA256 : parsedEntries[i - 1].entry_sha256
    const seqOk = entry.sequence_index === expectedSeq
    const prevOk = entry.prev_entry_sha256 === expectedPrev
    const recomputedEntrySha = await computeCustodyEntrySha256(entry)
    const entryShaOk = entry.entry_sha256 === recomputedEntrySha
    const entryIntact = seqOk && prevOk && entryShaOk
    if (!entryIntact) {
      allEntriesIntact = false
      if (!seqOk) reasons.push(`Entrada #${i + 1}: sequence_index divergente (${entry.sequence_index} != ${expectedSeq}).`)
      if (!prevOk) reasons.push(`Entrada #${i + 1} (${entry.artifact_label}): elo prev_entry_sha256 quebrado.`)
      if (!entryShaOk) reasons.push(`Entrada #${i + 1} (${entry.artifact_label}): entry_sha256 divergente.`)
    }
    if (!entry.valid) {
      reasons.push(`Entrada #${i + 1} (${entry.artifact_label}): artefato marcado como inválido.`)
    }
    entryChecks.push({
      sequence_index: entry.sequence_index,
      expected_sequence_index: expectedSeq,
      sequence_index_valid: seqOk,
      artifact_label: entry.artifact_label,
      artifact_kind: entry.artifact_kind,
      detected_schema: entry.detected_schema,
      generated_at: entry.generated_at,
      canonical_sha256: entry.canonical_sha256,
      artifact_valid: entry.valid,
      claimed_prev_entry_sha256: entry.prev_entry_sha256,
      expected_prev_entry_sha256: expectedPrev,
      prev_link_valid: prevOk,
      claimed_entry_sha256: entry.entry_sha256,
      recomputed_entry_sha256: recomputedEntrySha,
      entry_sha256_valid: entryShaOk,
      entry_intact: entryIntact,
    })
  }

  const expectedTotal = parsedEntries.length
  const expectedValid = parsedEntries.filter((e) => e.valid).length
  const expectedInvalid = expectedTotal - expectedValid
  const expectedAllValid = expectedInvalid === 0 && expectedTotal > 0

  const summaryCountsValid =
    summary.total_artifacts === expectedTotal &&
    summary.valid_artifacts === expectedValid &&
    summary.invalid_artifacts === expectedInvalid &&
    summary.all_artifacts_valid === expectedAllValid
  if (!summaryCountsValid) {
    reasons.push('Contagens do resumo (summary) divergem das entradas listadas.')
  }

  const recomputedLedgerSha = await computeCustodyLedgerSha256({
    schema: CUSTODY_LEDGER_SCHEMA,
    version: CUSTODY_LEDGER_VERSION,
    abstention_statement: obj.abstention_statement,
    summary: {
      total_artifacts: summary.total_artifacts,
      valid_artifacts: summary.valid_artifacts,
      invalid_artifacts: summary.invalid_artifacts,
      all_artifacts_valid: summary.all_artifacts_valid,
    },
    entries: parsedEntries,
  })
  const ledgerShaValid = obj.ledger_sha256 === recomputedLedgerSha
  if (!ledgerShaValid) {
    reasons.push('ledger_sha256 de topo diverge do valor recalculado via WebCrypto.')
  }

  const chainIntact = allEntriesIntact && summaryCountsValid && ledgerShaValid
  const ledgerValid = chainIntact && expectedAllValid

  return {
    schema: CUSTODY_LEDGER_VERIFICATION_SCHEMA,
    file_name: fileName,
    ledger_schema: CUSTODY_LEDGER_SCHEMA,
    version: CUSTODY_LEDGER_VERSION,
    ledger_valid: ledgerValid,
    chain_intact: chainIntact,
    all_artifacts_valid: expectedAllValid,
    summary_counts_valid: summaryCountsValid,
    claimed_ledger_sha256: obj.ledger_sha256,
    recomputed_ledger_sha256: recomputedLedgerSha,
    ledger_sha256_valid: ledgerShaValid,
    total_artifacts: expectedTotal,
    valid_artifacts: expectedValid,
    invalid_artifacts: expectedInvalid,
    entry_checks: entryChecks,
    reasons,
    abstention_statement: obj.abstention_statement,
  }
}

export function buildCustodyLedgerSvg(entries: CustodyLedgerEntry[]): string {
  if (entries.length === 0) return ''
  const esc = (v: unknown) =>
    String(v ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  const nodeW = 156
  const nodeH = 68
  const gap = 34
  const padX = 16
  const padY = 14
  const totalW = padX * 2 + entries.length * nodeW + Math.max(0, entries.length - 1) * gap
  const totalH = padY * 2 + nodeH
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="100%" height="${totalH}" role="img" aria-label="Diagrama da cadeia de custódia criptográfica">`,
    '<defs><marker id="hiag-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,1 L7,4 L0,7 Z" fill="#475569"/></marker></defs>',
  ]
  entries.forEach((entry, i) => {
    const x = padX + i * (nodeW + gap)
    const y = padY
    const stroke = entry.valid ? '#166534' : '#991b1b'
    const fill = entry.valid ? '#f0fdf4' : '#fef2f2'
    const shortLabel = entry.artifact_label.length <= 18
      ? entry.artifact_label
      : `${entry.artifact_label.slice(0, 15)}...`
    parts.push(
      `<rect x="${x}" y="${y}" width="${nodeW}" height="${nodeH}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`,
      `<text x="${x + 10}" y="${y + 20}" font-size="11" font-weight="700" fill="${stroke}">#${esc(entry.sequence_index)} · ${entry.valid ? 'OK' : 'FALHA'}</text>`,
      `<text x="${x + 10}" y="${y + 38}" font-size="10" fill="#1e293b">${esc(shortLabel)}</text>`,
      `<text x="${x + 10}" y="${y + 55}" font-size="9" font-family="monospace" fill="#475569">${esc(entry.entry_sha256.slice(0, 12))}…</text>`,
    )
    if (i < entries.length - 1) {
      const x1 = x + nodeW
      const x2 = x + nodeW + gap - 4
      const ym = y + Math.floor(nodeH / 2)
      parts.push(
        `<line x1="${x1}" y1="${ym}" x2="${x2}" y2="${ym}" stroke="#475569" stroke-width="1.5" marker-end="url(#hiag-arrow)"/>`,
      )
    }
  })
  parts.push('</svg>')
  return parts.join('')
}

export function buildPrintableCustodyLedgerHtml(ledger: CustodyLedger, exportedAt: string): string {
  const esc = (v: unknown) =>
    String(v ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  const svg = buildCustodyLedgerSvg(ledger.entries)
  const rows = ledger.entries
    .map(
      (e) =>
        `<tr><td>#${esc(e.sequence_index)}</td><td>${esc(e.artifact_label)}</td><td><code>${esc(e.detected_schema)}</code></td><td>${esc(e.generated_at ?? '—')}</td><td><code>${esc(e.canonical_sha256)}</code></td><td><code>${esc(e.prev_entry_sha256)}</code></td><td><code>${esc(e.entry_sha256)}</code></td><td><strong>${e.valid ? 'OK' : 'FALHA'}</strong></td></tr>`,
    )
    .join('')

  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>HIRS Ultra — Relatório Offline da Cadeia de Custódia (HIAG)</title>',
    '<style>',
    'body{font-family:system-ui,-apple-system,Segoe UI,Roboto,DejaVu Sans,sans-serif;color:#111827;background:#ffffff;margin:24px;line-height:1.45;}',
    'h1,h2{color:#0f172a;margin:0 0 8px 0;}',
    'h2{margin-top:20px;font-size:1.1rem;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}',
    'table{width:100%;border-collapse:collapse;margin-top:8px;font-size:0.84rem;}',
    'th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;word-break:break-word;}',
    'th{background:#f8fafc;}',
    'code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.78rem;word-break:break-all;}',
    '.sub{color:#475569;font-size:0.84rem;}',
    '.diagram{border:1px solid #cbd5e1;border-radius:8px;padding:10px;margin:14px 0;overflow-x:auto;}',
    '.abstention{margin-top:20px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:0.86rem;}',
    '@media print{body{margin:12mm;} section{break-inside:avoid;}}',
    '</style>',
    '</head>',
    '<body>',
    '<header>',
    '<h1>HIRS Ultra — Cadeia de Custódia Criptográfica (HIAG)</h1>',
    `<p class="sub">Exportado em ${esc(exportedAt)} | Esquema <code>${esc(ledger.schema)}</code> | ledger_sha256: <code>${esc(ledger.ledger_sha256)}</code></p>`,
    `<p>Resumo: ${esc(ledger.summary.total_artifacts)} artefatos (${esc(ledger.summary.valid_artifacts)} válidos, ${esc(ledger.summary.invalid_artifacts)} inválidos).</p>`,
    '</header>',
    `<section class="diagram">${svg}</section>`,
    '<section>',
    '<h2>Entradas encadeadas (SHA-256)</h2>',
    '<table><thead><tr><th>#</th><th>Artefato</th><th>Esquema</th><th>generated_at</th><th>canonical_sha256</th><th>prev_entry_sha256</th><th>entry_sha256</th><th>Status</th></tr></thead>',
    `<tbody>${rows}</tbody></table>`,
    '</section>',
    `<section class="abstention"><strong>Abstenção científica explícita:</strong> ${esc(ledger.abstention_statement)}</section>`,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

// HICL — Comparação offline descritiva entre dois livros-razão de custódia
// (hirs-ultra.analysis.custody-ledger/v1). Ambos os lados são verificados antes via
// WebCrypto (verifyCustodyLedgerOffline). Se qualquer lado for reprovado, a comparação
// é bloqueada e apenas a validade de cada lado é relatada. Quando ambos são válidos, o
// resultado registra somente fatos descritivos: comprimento do prefixo compartilhado
// (entradas com entry_sha256 idêntico, posição a posição), índice da primeira divergência
// e, nesse índice, rótulo, tipo e hash de cada lado, contagens de entradas e quantas
// entradas existem apenas em um lado. Nenhum escore, ranking ou inferência é produzido.
export const CUSTODY_LEDGER_COMPARISON_SCHEMA = 'hirs-ultra.analysis.custody-ledger-comparison/v1'
export const CUSTODY_LEDGER_COMPARISON_VERSION = 1
export const CUSTODY_COMPARISON_ABSTENTION_TEXT =
  'Comparação offline estritamente descritiva entre dois livros-razão de custódia HIRS Ultra. ' +
  'Registra exclusivamente a validade de cada livro-razão, o prefixo compartilhado de hashes ' +
  'entry_sha256, a primeira divergência posicional e contagens de entradas, mantendo abstenção ' +
  'explícita de inferência conjunta ou clínica e nunca representando escore, similaridade, ' +
  'tendência, progressão clínica, confiabilidade, ranking ou diagnóstico.'

export type CustodyLedgerComparisonRelationship =
  | 'identical'
  | 'a_strict_prefix_of_b'
  | 'b_strict_prefix_of_a'
  | 'divergent'
  | 'not_compared'

export interface CustodyLedgerComparisonSide {
  source_label: string
  ledger_valid: boolean
  chain_intact: boolean | null
  entry_count: number | null
  ledger_sha256: string | null
  reasons: string[]
}

export interface CustodyLedgerComparisonEntryRef {
  present: boolean
  sequence_index: number | null
  artifact_label: string | null
  artifact_kind: string | null
  entry_sha256: string | null
}

export interface CustodyLedgerComparisonDivergence {
  index: number
  side_a: CustodyLedgerComparisonEntryRef
  side_b: CustodyLedgerComparisonEntryRef
}

export interface CustodyLedgerComparison {
  schema: typeof CUSTODY_LEDGER_COMPARISON_SCHEMA
  version: number
  abstention_statement: string
  side_a: CustodyLedgerComparisonSide
  side_b: CustodyLedgerComparisonSide
  both_ledgers_valid: boolean
  comparison_performed: boolean
  shared_prefix_length: number | null
  first_divergence_index: number | null
  first_divergence: CustodyLedgerComparisonDivergence | null
  entries_only_in_a: number | null
  entries_only_in_b: number | null
  identical: boolean | null
  a_is_strict_prefix_of_b: boolean | null
  b_is_strict_prefix_of_a: boolean | null
  relationship: CustodyLedgerComparisonRelationship
}

interface CustodyComparisonParsedEntry {
  sequence_index: number
  artifact_label: string
  artifact_kind: string
  entry_sha256: string
}

async function verifyCustodyComparisonSide(
  raw: unknown,
  sourceLabel: string,
): Promise<{ side: CustodyLedgerComparisonSide; entries: CustodyComparisonParsedEntry[] }> {
  try {
    const check = await verifyCustodyLedgerOffline(raw, sourceLabel)
    const obj = raw as Record<string, unknown>
    const entries = Array.isArray(obj.entries)
      ? (obj.entries as Array<Record<string, unknown>>).map((e) => ({
          sequence_index: Number(e.sequence_index),
          artifact_label: String(e.artifact_label),
          artifact_kind: String(e.artifact_kind),
          entry_sha256: String(e.entry_sha256),
        }))
      : []
    return {
      side: {
        source_label: sourceLabel,
        ledger_valid: check.ledger_valid,
        chain_intact: check.chain_intact,
        entry_count: entries.length,
        ledger_sha256: typeof obj.ledger_sha256 === 'string' ? obj.ledger_sha256 : null,
        reasons: [...check.reasons],
      },
      entries,
    }
  } catch (err) {
    return {
      side: {
        source_label: sourceLabel,
        ledger_valid: false,
        chain_intact: null,
        entry_count: null,
        ledger_sha256: null,
        reasons: [err instanceof Error ? err.message : 'Falha ao verificar o livro-razão via WebCrypto.'],
      },
      entries: [],
    }
  }
}

function custodyComparisonEntryRef(
  entries: CustodyComparisonParsedEntry[],
  zeroBasedIndex: number,
): CustodyLedgerComparisonEntryRef {
  if (zeroBasedIndex >= entries.length) {
    return { present: false, sequence_index: null, artifact_label: null, artifact_kind: null, entry_sha256: null }
  }
  const e = entries[zeroBasedIndex]
  return {
    present: true,
    sequence_index: e.sequence_index,
    artifact_label: e.artifact_label,
    artifact_kind: e.artifact_kind,
    entry_sha256: e.entry_sha256,
  }
}

export async function compareCustodyLedgersOffline(
  rawA: unknown,
  labelA: string,
  rawB: unknown,
  labelB: string,
): Promise<CustodyLedgerComparison> {
  const a = await verifyCustodyComparisonSide(rawA, labelA)
  const b = await verifyCustodyComparisonSide(rawB, labelB)
  const bothValid = a.side.ledger_valid && b.side.ledger_valid
  const base = {
    schema: CUSTODY_LEDGER_COMPARISON_SCHEMA as typeof CUSTODY_LEDGER_COMPARISON_SCHEMA,
    version: CUSTODY_LEDGER_COMPARISON_VERSION,
    abstention_statement: CUSTODY_COMPARISON_ABSTENTION_TEXT,
    side_a: a.side,
    side_b: b.side,
    both_ledgers_valid: bothValid,
  }
  if (!bothValid) {
    return {
      ...base,
      comparison_performed: false,
      shared_prefix_length: null,
      first_divergence_index: null,
      first_divergence: null,
      entries_only_in_a: null,
      entries_only_in_b: null,
      identical: null,
      a_is_strict_prefix_of_b: null,
      b_is_strict_prefix_of_a: null,
      relationship: 'not_compared',
    }
  }
  const ea = a.entries
  const eb = b.entries
  let prefix = 0
  while (prefix < ea.length && prefix < eb.length && ea[prefix].entry_sha256 === eb[prefix].entry_sha256) {
    prefix += 1
  }
  const identical = prefix === ea.length && prefix === eb.length
  const aPrefixOfB = prefix === ea.length && ea.length < eb.length
  const bPrefixOfA = prefix === eb.length && eb.length < ea.length
  const relationship: CustodyLedgerComparisonRelationship = identical
    ? 'identical'
    : aPrefixOfB
      ? 'a_strict_prefix_of_b'
      : bPrefixOfA
        ? 'b_strict_prefix_of_a'
        : 'divergent'
  const divergenceIndex = identical ? null : prefix + 1
  return {
    ...base,
    comparison_performed: true,
    shared_prefix_length: prefix,
    first_divergence_index: divergenceIndex,
    first_divergence:
      divergenceIndex === null
        ? null
        : {
            index: divergenceIndex,
            side_a: custodyComparisonEntryRef(ea, prefix),
            side_b: custodyComparisonEntryRef(eb, prefix),
          },
    entries_only_in_a: ea.length - prefix,
    entries_only_in_b: eb.length - prefix,
    identical,
    a_is_strict_prefix_of_b: aPrefixOfB,
    b_is_strict_prefix_of_a: bPrefixOfA,
    relationship,
  }
}

export function custodyLedgerComparisonRelationshipLabel(rel: CustodyLedgerComparisonRelationship): string {
  switch (rel) {
    case 'identical':
      return 'Livros-razão idênticos (todas as entradas com entry_sha256 coincidente)'
    case 'a_strict_prefix_of_b':
      return 'O lado A é prefixo estrito do lado B (B é extensão estrita de A)'
    case 'b_strict_prefix_of_a':
      return 'O lado B é prefixo estrito do lado A (A é extensão estrita de B)'
    case 'divergent':
      return 'Divergência: nenhum lado é prefixo do outro'
    default:
      return 'Comparação não realizada: ao menos um livro-razão foi reprovado na verificação WebCrypto'
  }
}

export function buildPrintableCustodyLedgerComparisonHtml(
  result: CustodyLedgerComparison,
  exportedAt: string,
): string {
  const esc = (v: unknown) =>
    String(v ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  const sideRow = (name: string, s: CustodyLedgerComparisonSide) =>
    `<tr><td>${esc(name)}</td><td>${esc(s.source_label)}</td><td><strong>${s.ledger_valid ? 'VÁLIDO' : 'REPROVADO'}</strong></td><td>${esc(s.entry_count ?? '—')}</td><td><code>${esc(s.ledger_sha256 ?? '—')}</code></td><td>${esc(s.reasons.length > 0 ? s.reasons.join('; ') : '—')}</td></tr>`
  const refCell = (r: CustodyLedgerComparisonEntryRef) =>
    r.present
      ? `${esc(r.artifact_label)}<br><code>${esc(r.artifact_kind)}</code><br><code>${esc(r.entry_sha256)}</code>`
      : 'Sem entrada neste índice (fim da cadeia)'
  const div = result.first_divergence
  const facts = result.comparison_performed
    ? [
        '<table><tbody>',
        `<tr><th>Relação descritiva</th><td data-rel="${esc(result.relationship)}">${esc(custodyLedgerComparisonRelationshipLabel(result.relationship))}</td></tr>`,
        `<tr><th>Prefixo compartilhado (entradas)</th><td>${esc(result.shared_prefix_length)}</td></tr>`,
        `<tr><th>Índice da primeira divergência</th><td>${esc(result.first_divergence_index ?? 'Nenhuma (livros-razão idênticos)')}</td></tr>`,
        `<tr><th>Entradas apenas no lado A</th><td>${esc(result.entries_only_in_a)}</td></tr>`,
        `<tr><th>Entradas apenas no lado B</th><td>${esc(result.entries_only_in_b)}</td></tr>`,
        '</tbody></table>',
        div
          ? [
              '<h2>Primeira divergência</h2>',
              '<table><thead><tr><th>Índice</th><th>Lado A (rótulo, tipo, entry_sha256)</th><th>Lado B (rótulo, tipo, entry_sha256)</th></tr></thead><tbody>',
              `<tr><td>#${esc(div.index)}</td><td>${refCell(div.side_a)}</td><td>${refCell(div.side_b)}</td></tr>`,
              '</tbody></table>',
            ].join('\n')
          : '',
      ].join('\n')
    : `<p><strong>Comparação bloqueada:</strong> ${esc(custodyLedgerComparisonRelationshipLabel(result.relationship))}.</p>`

  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>HIRS Ultra — Comparação Offline de Livros-Razão de Custódia (HICL)</title>',
    '<style>',
    'body{font-family:system-ui,-apple-system,Segoe UI,Roboto,DejaVu Sans,sans-serif;color:#111827;background:#ffffff;margin:24px;line-height:1.45;}',
    'h1,h2{color:#0f172a;margin:0 0 8px 0;}',
    'h2{margin-top:20px;font-size:1.1rem;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}',
    'table{width:100%;border-collapse:collapse;margin-top:8px;font-size:0.84rem;}',
    'th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;word-break:break-word;}',
    'th{background:#f8fafc;}',
    'code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.78rem;word-break:break-all;}',
    '.sub{color:#475569;font-size:0.84rem;}',
    '.abstention{margin-top:20px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:0.86rem;}',
    '@media print{body{margin:12mm;} section{break-inside:avoid;}}',
    '</style>',
    '</head>',
    '<body>',
    '<h1>Comparação Offline de Livros-Razão de Custódia (HICL)</h1>',
    `<p class="sub">Exportado em ${esc(exportedAt)} | Esquema <code>${esc(result.schema)}</code></p>`,
    '<h2>Verificação prévia via WebCrypto</h2>',
    '<table><thead><tr><th>Lado</th><th>Origem</th><th>Validade</th><th>Entradas</th><th>ledger_sha256</th><th>Motivos</th></tr></thead><tbody>',
    sideRow('A', result.side_a),
    sideRow('B', result.side_b),
    '</tbody></table>',
    '<h2>Fatos descritivos da comparação</h2>',
    facts,
    `<section class="abstention"><strong>Abstenção científica explícita:</strong> ${esc(result.abstention_statement)}</section>`,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

// ── HIAT: Atestado Descritivo de Conformidade Científica ──────────────────────

export const COMPLIANCE_ATTESTATION_SCHEMA = 'hirs-ultra.analysis.compliance-attestation/v1'
export const COMPLIANCE_ATTESTATION_VERSION = '1.0.0'
export const COMPLIANCE_ATTESTATION_REQUIRED_INVARIANT_IDS = [
  'consent_governance_active',
  'zero_pii_exposure_contract',
  'structural_referential_integrity',
  'ontology_atlas_coverage',
  'multidomain_cryptographic_completeness',
  'non_inferential_abstention_present',
  'reproducibility_offline_verifiable',
] as const

export type ComplianceInvariantStatus = 'atendido' | 'pendente' | 'observacao_descritiva'

export interface ComplianceAttestationSourceDigests {
  master_sha256: string
  manifest_sha256: string
  governance_sha256: string
  structural_integrity_sha256: string
  atlas_coverage_sha256: string
}

export interface ComplianceAttestationSummary {
  total_invariants: number
  met_count: number
  pending_count: number
  descriptive_observation_count: number
  all_required_invariants_met: boolean
}

export interface ComplianceInvariantItem {
  invariant_id: string
  title_pt: string
  status: ComplianceInvariantStatus
  required: boolean
  evidence_summary_pt: string
  observed_counts: Record<string, number>
}

export interface ComplianceAttestationIntegrity {
  hash_algorithm: string
  canonicalization: string
  attestation_sha256: string
}

export interface ComplianceAttestation {
  schema: string
  version: string
  generated_at: string
  scope_notice: string
  abstention_statement: string
  source_digests: ComplianceAttestationSourceDigests
  summary: ComplianceAttestationSummary
  invariants: ComplianceInvariantItem[]
  private_fields_excluded: string[]
  integrity: ComplianceAttestationIntegrity
}

export interface LocalComplianceAttestationVerification {
  file_name: string
  valid: boolean
  generated_at: string | null
  declared_attestation_sha256: string
  recomputed_attestation_sha256: string
  attestation_sha256_valid: boolean
  summary_consistent: boolean
  all_required_invariant_ids_present: boolean
  private_fields_excluded_valid: boolean
  source_digests_valid: boolean
  total_invariants: number
  met_count: number
  pending_count: number
  descriptive_observation_count: number
  reasons: string[]
}

export function fetchComplianceAttestation(signal?: AbortSignal): Promise<ComplianceAttestation> {
  return api<ComplianceAttestation>('/personal/evidence/compliance-attestation', { signal })
}

export async function computeComplianceAttestationSha256(
  attestation: Pick<
    ComplianceAttestation,
    | 'schema'
    | 'version'
    | 'generated_at'
    | 'scope_notice'
    | 'abstention_statement'
    | 'source_digests'
    | 'summary'
    | 'invariants'
    | 'private_fields_excluded'
  >,
): Promise<string> {
  const payload = {
    schema: attestation.schema,
    version: attestation.version,
    generated_at: attestation.generated_at,
    scope_notice: attestation.scope_notice,
    abstention_statement: attestation.abstention_statement,
    source_digests: attestation.source_digests,
    summary: attestation.summary,
    invariants: attestation.invariants,
    private_fields_excluded: attestation.private_fields_excluded,
  }
  return sha256HexUtf8(sortJsonKeysDeep(payload))
}

function isLowerSha256Hex(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
}

export async function verifyComplianceAttestationOffline(
  raw: unknown,
  fileName: string,
): Promise<LocalComplianceAttestationVerification> {
  const reasons: string[] = []
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('O arquivo selecionado não contém um objeto JSON válido de atestado HIAT.')
  }
  const obj = raw as Record<string, unknown>
  if (obj.schema !== COMPLIANCE_ATTESTATION_SCHEMA) {
    throw new Error(
      `Esquema inválido: esperado '${COMPLIANCE_ATTESTATION_SCHEMA}', recebido '${String(obj.schema ?? 'ausente')}'.`,
    )
  }

  const version = typeof obj.version === 'string' ? obj.version : ''
  const generatedAt = typeof obj.generated_at === 'string' ? obj.generated_at : null
  const scopeNotice = typeof obj.scope_notice === 'string' ? obj.scope_notice : ''
  const abstention = typeof obj.abstention_statement === 'string' ? obj.abstention_statement : ''
  const sourceDigests =
    obj.source_digests && typeof obj.source_digests === 'object' && !Array.isArray(obj.source_digests)
      ? (obj.source_digests as Record<string, unknown>)
      : null
  const summary =
    obj.summary && typeof obj.summary === 'object' && !Array.isArray(obj.summary)
      ? (obj.summary as Record<string, unknown>)
      : null
  const invariants = Array.isArray(obj.invariants) ? (obj.invariants as Array<Record<string, unknown>>) : null
  const privateFields = Array.isArray(obj.private_fields_excluded)
    ? (obj.private_fields_excluded as unknown[]).filter((f): f is string => typeof f === 'string')
    : null
  const integrity =
    obj.integrity && typeof obj.integrity === 'object' && !Array.isArray(obj.integrity)
      ? (obj.integrity as Record<string, unknown>)
      : null

  if (!generatedAt || !sourceDigests || !summary || !invariants || !privateFields || !integrity) {
    throw new Error('Atestado HIAT incompleto: campos estruturais obrigatórios ausentes.')
  }

  if (version !== COMPLIANCE_ATTESTATION_VERSION) {
    reasons.push(`Versão inesperada: '${version}' (esperada '${COMPLIANCE_ATTESTATION_VERSION}').`)
  }
  if (integrity.hash_algorithm !== 'sha256') {
    reasons.push(`Algoritmo de hash inválido: '${String(integrity.hash_algorithm ?? '')}'.`)
  }
  if (integrity.canonicalization !== 'rfc8785_sorted_keys_utf8') {
    reasons.push(`Canonicalização inválida: '${String(integrity.canonicalization ?? '')}'.`)
  }
  if (!scopeNotice.trim()) reasons.push('Campo scope_notice vazio.')
  if (!abstention.trim()) reasons.push('Campo abstention_statement vazio.')

  const digestKeys = [
    'master_sha256',
    'manifest_sha256',
    'governance_sha256',
    'structural_integrity_sha256',
    'atlas_coverage_sha256',
  ] as const
  let sourceDigestsValid = true
  for (const key of digestKeys) {
    if (!isLowerSha256Hex(sourceDigests[key])) {
      sourceDigestsValid = false
      reasons.push(`Digest de origem inválido ou ausente: source_digests.${key}.`)
    }
  }

  const privateFieldsValid =
    privateFields.includes('personal_entries.narrative') &&
    privateFields.includes('personal_profile.alias')
  if (!privateFieldsValid) {
    reasons.push(
      "private_fields_excluded deve declarar 'personal_entries.narrative' e 'personal_profile.alias'.",
    )
  }

  const validStatuses = new Set(['atendido', 'pendente', 'observacao_descritiva'])
  const seenIds: string[] = []
  let expectedMet = 0
  let expectedPending = 0
  let expectedObs = 0
  let expectedAllReq = true

  for (let i = 0; i < invariants.length; i += 1) {
    const inv = invariants[i]
    if (!inv || typeof inv !== 'object') {
      reasons.push(`Invariante na posição ${i} inválido.`)
      continue
    }
    const id = typeof inv.invariant_id === 'string' ? inv.invariant_id : ''
    const status = typeof inv.status === 'string' ? inv.status : ''
    const required = Boolean(inv.required)
    seenIds.push(id)
    if (!validStatuses.has(status)) {
      reasons.push(`Estado inválido '${status}' no invariante '${id}'.`)
    }
    if (status === 'atendido') expectedMet += 1
    else if (status === 'pendente') expectedPending += 1
    else if (status === 'observacao_descritiva') expectedObs += 1
    if (required && status !== 'atendido') expectedAllReq = false
  }

  const allReqIdsPresent =
    seenIds.length === COMPLIANCE_ATTESTATION_REQUIRED_INVARIANT_IDS.length &&
    new Set(seenIds).size === COMPLIANCE_ATTESTATION_REQUIRED_INVARIANT_IDS.length &&
    COMPLIANCE_ATTESTATION_REQUIRED_INVARIANT_IDS.every((reqId) => seenIds.includes(reqId))
  if (!allReqIdsPresent) {
    reasons.push('Conjunto de 7 invariant_ids obrigatórios incompleto ou duplicado.')
  }

  const summaryConsistent =
    summary.total_invariants === invariants.length &&
    summary.met_count === expectedMet &&
    summary.pending_count === expectedPending &&
    summary.descriptive_observation_count === expectedObs &&
    summary.all_required_invariants_met === expectedAllReq
  if (!summaryConsistent) {
    reasons.push('Contagens do resumo (summary) divergem dos 7 invariantes listados.')
  }

  const declaredSha = typeof integrity.attestation_sha256 === 'string' ? integrity.attestation_sha256 : ''
  const recomputedSha = await computeComplianceAttestationSha256(obj as unknown as ComplianceAttestation)
  const shaValid = declaredSha.length === 64 && declaredSha === recomputedSha
  if (!shaValid) {
    reasons.push('Divergência no attestation_sha256 canônico (conteúdo adulterado ou hash inválido).')
  }

  return {
    file_name: fileName,
    valid:
      shaValid &&
      summaryConsistent &&
      allReqIdsPresent &&
      privateFieldsValid &&
      sourceDigestsValid &&
      reasons.length === 0,
    generated_at: generatedAt,
    declared_attestation_sha256: declaredSha,
    recomputed_attestation_sha256: recomputedSha,
    attestation_sha256_valid: shaValid,
    summary_consistent: summaryConsistent,
    all_required_invariant_ids_present: allReqIdsPresent,
    private_fields_excluded_valid: privateFieldsValid,
    source_digests_valid: sourceDigestsValid,
    total_invariants: invariants.length,
    met_count: expectedMet,
    pending_count: expectedPending,
    descriptive_observation_count: expectedObs,
    reasons,
  }
}

export function buildComplianceAttestationSvg(invariants: ComplianceInvariantItem[]): string {
  const width = 700
  const height = 76
  const count = Math.max(invariants.length, 1)
  const pad = 12
  const gap = 6
  const cellW = (width - 2 * pad - gap * (count - 1)) / count
  const colorMap: Record<string, string> = {
    atendido: '#166534',
    observacao_descritiva: '#1d4ed8',
    pendente: '#991b1b',
  }
  const shortMap: Record<string, string> = {
    atendido: 'ATEND.',
    observacao_descritiva: 'OBS.',
    pendente: 'PEND.',
  }
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Barra descritiva dos 7 invariantes de conformidade científica" class="compliance-attestation-svg">`,
  ]
  invariants.forEach((inv, idx) => {
    const x = pad + idx * (cellW + gap)
    const cx = x + cellW / 2
    const fill = colorMap[inv.status] ?? '#6b7280'
    const shortLbl = shortMap[inv.status] ?? '?'
    const label = escapeArchivalHtml(inv.invariant_id.slice(0, 12))
    parts.push(`<rect x="${x.toFixed(1)}" y="14" width="${cellW.toFixed(1)}" height="32" rx="4" fill="${fill}" />`)
    parts.push(
      `<text x="${cx.toFixed(1)}" y="34" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="11" font-weight="bold">#${idx + 1} ${shortLbl}</text>`,
    )
    parts.push(
      `<text x="${cx.toFixed(1)}" y="62" text-anchor="middle" fill="#334155" font-family="monospace" font-size="9">${label}</text>`,
    )
  })
  parts.push('</svg>')
  return parts.join('')
}

export function buildPrintableComplianceAttestationHtml(
  attestation: ComplianceAttestation,
  exportedAt: string,
): string {
  const s = attestation.summary
  const svg = buildComplianceAttestationSvg(attestation.invariants)
  const rows = attestation.invariants
    .map((inv) => {
      const counts = Object.entries(inv.observed_counts)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${v}`)
        .join(', ')
      const tipo = inv.required ? 'Obrigatório' : 'Observação empírica'
      return (
        '<tr>' +
        `<td><strong>${escapeArchivalHtml(inv.title_pt)}</strong><br /><code>${escapeArchivalHtml(inv.invariant_id)}</code></td>` +
        `<td>${escapeArchivalHtml(tipo)}</td>` +
        `<td><code>${escapeArchivalHtml(inv.status)}</code></td>` +
        `<td>${escapeArchivalHtml(inv.evidence_summary_pt)}</td>` +
        `<td><code>${escapeArchivalHtml(counts)}</code></td>` +
        '</tr>'
      )
    })
    .join('')

  const d = attestation.source_digests
  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<title>HIRS Ultra — Atestado Descritivo de Conformidade Científica (HIAT)</title>',
    '<style>',
    'body{font-family:system-ui,-apple-system,sans-serif;color:#111827;margin:24px;line-height:1.45;}',
    'h1,h2{margin:0 0 10px;} .box{border:1px solid #d1d5db;border-radius:8px;padding:12px 14px;margin:14px 0;}',
    '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:12px 0;}',
    '.kpi{border:1px solid #e5e7eb;border-radius:6px;padding:8px 10px;background:#ffffff;}',
    'code{font-family:ui-monospace,monospace;font-size:12px;word-break:break-all;}',
    'table{width:100%;border-collapse:collapse;margin:10px 0;font-size:13px;}',
    'th,td{border:1px solid #d1d5db;padding:6px 8px;text-align:left;vertical-align:top;}',
    'th{background:#f3f4f6;}',
    '@media print{body{margin:10mm;} .box,table{page-break-inside:avoid;}}',
    '</style>',
    '</head>',
    '<body>',
    '<h1>HIRS Ultra — Atestado Descritivo de Conformidade Científica (HIAT)</h1>',
    `<div class="box"><strong>Esquema:</strong> <code>${escapeArchivalHtml(attestation.schema)}</code> (v${escapeArchivalHtml(attestation.version)}) · <strong>Gerado em:</strong> <code>${escapeArchivalHtml(attestation.generated_at)}</code> · <strong>Exportado em:</strong> <code>${escapeArchivalHtml(exportedAt)}</code></div>`,
    `<div class="box"><strong>Escopo:</strong> ${escapeArchivalHtml(attestation.scope_notice)}</div>`,
    `<div class="box"><strong>Abstenção científica:</strong> ${escapeArchivalHtml(attestation.abstention_statement)}</div>`,
    '<div class="grid">' +
      `<div class="kpi"><div>Invariantes totais</div><strong>${s.total_invariants}</strong></div>` +
      `<div class="kpi"><div>Atendidos</div><strong>${s.met_count}</strong></div>` +
      `<div class="kpi"><div>Pendentes</div><strong>${s.pending_count}</strong></div>` +
      `<div class="kpi"><div>Observações descritivas</div><strong>${s.descriptive_observation_count}</strong></div>` +
      `<div class="kpi"><div>Todos obrigatórios atendidos</div><strong>${s.all_required_invariants_met ? 'Sim' : 'Não'}</strong></div>` +
      '</div>',
    `<section><h2>Barra descritiva dos 7 invariantes</h2>${svg}</section>`,
    '<section><h2>Checklist descritivo dos 7 invariantes</h2>' +
      '<table><thead><tr><th>Invariante</th><th>Tipo</th><th>Estado</th><th>Evidência factual observada</th><th>Contagens</th></tr></thead>' +
      `<tbody>${rows}</tbody></table></section>`,
    '<section><h2>Digests SHA-256 canônicos</h2>' +
      '<table><thead><tr><th>Digest</th><th>Valor SHA-256</th></tr></thead><tbody>' +
      `<tr><td><code>attestation_sha256</code></td><td><code>${escapeArchivalHtml(attestation.integrity.attestation_sha256)}</code></td></tr>` +
      `<tr><td><code>manifest_sha256</code></td><td><code>${escapeArchivalHtml(d.manifest_sha256)}</code></td></tr>` +
      `<tr><td><code>master_sha256</code></td><td><code>${escapeArchivalHtml(d.master_sha256)}</code></td></tr>` +
      `<tr><td><code>governance_sha256</code></td><td><code>${escapeArchivalHtml(d.governance_sha256)}</code></td></tr>` +
      `<tr><td><code>structural_integrity_sha256</code></td><td><code>${escapeArchivalHtml(d.structural_integrity_sha256)}</code></td></tr>` +
      `<tr><td><code>atlas_coverage_sha256</code></td><td><code>${escapeArchivalHtml(d.atlas_coverage_sha256)}</code></td></tr>` +
      '</tbody></table></section>',
    '</body>',
    '</html>',
  ].join('\n') + '\n'
}


// ── HIAC + HIRP: Verificação Offline Canônica HIAC e Reconciliação Cruzada ────

export const ATLAS_DOMAIN_COVERAGE_SCHEMA = 'hirs-ultra.evidence.atlas-domain-coverage/v1'
export const ATLAS_COVERAGE_VERIFICATION_SCHEMA = 'hirs-ultra.analysis.atlas-coverage-verification/v1'
export const PROVENANCE_RECONCILIATION_SCHEMA = 'hirs-ultra.analysis.provenance-reconciliation/v1'
export const PROVENANCE_RECONCILIATION_VERSION = '1.0.0'

export const PROVENANCE_RECONCILIATION_ANCHOR_KEYS = [
  'master_sha256',
  'manifest_sha256',
  'governance_sha256',
  'structural_integrity_sha256',
  'atlas_coverage_sha256',
  'attestation_sha256',
] as const

export type ProvenanceReconciliationAnchorKey = (typeof PROVENANCE_RECONCILIATION_ANCHOR_KEYS)[number]

export const ATLAS_COVERAGE_ABSTENTION_TEXT =
  'Verificação offline estritamente descritiva do Mapa de Cobertura Ontológica Atlas ↔ 12 domínios (HIAC). ' +
  'Confere exclusivamente contagens inteiras de perspectivas, nós e vínculos, exclusão estrutural de PII e ' +
  'integridade SHA-256 canônica, mantendo abstenção explícita de inferência conjunta ou clínica e nunca ' +
  'representando intensidade de traço, confiabilidade psicométrica, índice composto, ranking ou diagnóstico.'

export const PROVENANCE_RECONCILIATION_ABSTENTION_TEXT =
  'Reconciliação determinística offline estritamente descritiva de proveniência criptográfica (SHA-256), ' +
  'contagens de cobertura e inclusão em cadeia de custódia entre artefatos HIRS Ultra. Mantém abstenção ' +
  'explícita de inferência conjunta ou clínica e nunca produz escore psicométrico, índice composto, ' +
  'confiabilidade, tendência longitudinal, progressão clínica, ranking ou diagnóstico.'

const RECONCILIATION_PRIVATE_FIELDS = ['personal_entries.narrative', 'personal_profile.alias'] as const

export interface AtlasCoverageVerification {
  schema: typeof ATLAS_COVERAGE_VERIFICATION_SCHEMA
  file_name: string
  atlas_coverage_schema: string
  atlas_coverage_version: string
  generated_at: string
  atlas_coverage_valid: boolean
  atlas_coverage_sha256_valid: boolean
  summary_counts_valid: boolean
  privacy_hygiene_valid: boolean
  abstention_present: boolean
  declared_atlas_coverage_sha256: string
  recomputed_atlas_coverage_sha256: string
  summary: AtlasDomainCoverage['summary']
  private_fields_excluded: string[]
  errors: string[]
  abstention_statement: string
}

function asNonNegInt(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(`Campo '${field}' deve ser um inteiro não negativo.`)
  }
  return value
}

function asStrictString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Campo '${field}' deve ser uma string.`)
  }
  return value
}

function asStrictBool(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`Campo '${field}' deve ser booleano.`)
  }
  return value
}

function asStrictStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`Campo '${field}' deve ser uma lista de strings.`)
  }
  return value as string[]
}

function buildAtlasCoverageHashPayload(obj: Record<string, unknown>) {
  const schema = asStrictString(obj.schema, 'schema')
  if (!('ontology_release' in obj)) {
    throw new Error("Campo obrigatório 'ontology_release' ausente no artefato HIAC.")
  }
  const summaryRaw = obj.summary
  if (!summaryRaw || typeof summaryRaw !== 'object' || Array.isArray(summaryRaw)) {
    throw new Error("Campo 'summary' inválido no artefato HIAC.")
  }
  const sr = summaryRaw as Record<string, unknown>
  const summary = {
    total_atlas_perspectives: asNonNegInt(sr.total_atlas_perspectives, 'summary.total_atlas_perspectives'),
    perspectives_with_links: asNonNegInt(sr.perspectives_with_links, 'summary.perspectives_with_links'),
    perspectives_without_links: asNonNegInt(sr.perspectives_without_links, 'summary.perspectives_without_links'),
    total_atlas_nodes: asNonNegInt(sr.total_atlas_nodes, 'summary.total_atlas_nodes'),
    nodes_with_links: asNonNegInt(sr.nodes_with_links, 'summary.nodes_with_links'),
    nodes_without_links: asNonNegInt(sr.nodes_without_links, 'summary.nodes_without_links'),
    total_evidence_links: asNonNegInt(sr.total_evidence_links, 'summary.total_evidence_links'),
    distinct_source_methods_linked: asNonNegInt(sr.distinct_source_methods_linked, 'summary.distinct_source_methods_linked'),
    consolidated_domains_total: asNonNegInt(sr.consolidated_domains_total, 'summary.consolidated_domains_total'),
    consolidated_domains_with_records: asNonNegInt(sr.consolidated_domains_with_records, 'summary.consolidated_domains_with_records'),
  }

  if (!Array.isArray(obj.perspectives)) {
    throw new Error("Campo 'perspectives' inválido no artefato HIAC.")
  }
  const perspectives = obj.perspectives.map((p, idx) => {
    if (!p || typeof p !== 'object' || Array.isArray(p)) {
      throw new Error(`Campo 'perspectives[${idx}]' deve ser objeto.`)
    }
    const pd = p as Record<string, unknown>
    return {
      perspective_key: asStrictString(pd.perspective_key, `perspectives[${idx}].perspective_key`),
      perspective_label: asStrictString(pd.perspective_label, `perspectives[${idx}].perspective_label`),
      total_nodes: asNonNegInt(pd.total_nodes, `perspectives[${idx}].total_nodes`),
      nodes_with_links: asNonNegInt(pd.nodes_with_links, `perspectives[${idx}].nodes_with_links`),
      nodes_without_links: asNonNegInt(pd.nodes_without_links, `perspectives[${idx}].nodes_without_links`),
      evidence_link_count: asNonNegInt(pd.evidence_link_count, `perspectives[${idx}].evidence_link_count`),
      distinct_methods: asStrictStringArray(pd.distinct_methods, `perspectives[${idx}].distinct_methods`),
      related_domain_codes: asStrictStringArray(pd.related_domain_codes, `perspectives[${idx}].related_domain_codes`),
    }
  })

  if (!Array.isArray(obj.nodes)) {
    throw new Error("Campo 'nodes' inválido no artefato HIAC.")
  }
  const nodes = obj.nodes.map((n, idx) => {
    if (!n || typeof n !== 'object' || Array.isArray(n)) {
      throw new Error(`Campo 'nodes[${idx}]' deve ser objeto.`)
    }
    const nd = n as Record<string, unknown>
    return {
      node_id: asStrictString(nd.node_id, `nodes[${idx}].node_id`),
      node_label: asStrictString(nd.node_label, `nodes[${idx}].node_label`),
      perspective_key: asStrictString(nd.perspective_key, `nodes[${idx}].perspective_key`),
      evidence_link_count: asNonNegInt(nd.evidence_link_count, `nodes[${idx}].evidence_link_count`),
      distinct_methods: asStrictStringArray(nd.distinct_methods, `nodes[${idx}].distinct_methods`),
      has_links: asStrictBool(nd.has_links, `nodes[${idx}].has_links`),
      coverage_status: asStrictString(nd.coverage_status, `nodes[${idx}].coverage_status`),
    }
  })

  if (!Array.isArray(obj.domain_bridge)) {
    throw new Error("Campo 'domain_bridge' inválido no artefato HIAC.")
  }
  const domain_bridge = obj.domain_bridge.map((b, idx) => {
    if (!b || typeof b !== 'object' || Array.isArray(b)) {
      throw new Error(`Campo 'domain_bridge[${idx}]' deve ser objeto.`)
    }
    const bd = b as Record<string, unknown>
    return {
      phase_code: asStrictString(bd.phase_code, `domain_bridge[${idx}].phase_code`),
      domain_key: asStrictString(bd.domain_key, `domain_bridge[${idx}].domain_key`),
      section_anchor: asStrictString(bd.section_anchor, `domain_bridge[${idx}].section_anchor`),
      record_count: asNonNegInt(bd.record_count, `domain_bridge[${idx}].record_count`),
      evidence_link_count: asNonNegInt(bd.evidence_link_count, `domain_bridge[${idx}].evidence_link_count`),
      covered_perspectives: asStrictStringArray(bd.covered_perspectives, `domain_bridge[${idx}].covered_perspectives`),
    }
  })

  const privacyRaw = obj.privacy_hygiene
  if (!privacyRaw || typeof privacyRaw !== 'object' || Array.isArray(privacyRaw)) {
    throw new Error("Campo 'privacy_hygiene' inválido no artefato HIAC.")
  }
  const pr = privacyRaw as Record<string, unknown>
  const privacy_hygiene = {
    personal_entries_narrative_read: asStrictBool(pr.personal_entries_narrative_read, 'privacy_hygiene.personal_entries_narrative_read'),
    personal_profile_alias_read: asStrictBool(pr.personal_profile_alias_read, 'privacy_hygiene.personal_profile_alias_read'),
  }
  const abstention = asStrictString(obj.abstention, 'abstention')

  return {
    schema,
    ontology_release: obj.ontology_release,
    summary,
    perspectives,
    nodes,
    domain_bridge,
    privacy_hygiene,
    abstention,
  }
}

export async function computeAtlasDomainCoverageSha256(raw: Record<string, unknown>): Promise<string> {
  const payload = buildAtlasCoverageHashPayload(raw)
  return sha256HexRawText(JSON.stringify(payload))
}

export async function verifyAtlasDomainCoverageOffline(
  raw: unknown,
  fileName: string,
): Promise<AtlasCoverageVerification> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('O arquivo selecionado não contém um objeto JSON válido de cobertura HIAC.')
  }
  const obj = raw as Record<string, unknown>
  const schema = asStrictString(obj.schema, 'schema')
  if (schema !== ATLAS_DOMAIN_COVERAGE_SCHEMA) {
    throw new Error(`Esquema HIAC não suportado: '${schema}'. Esperado '${ATLAS_DOMAIN_COVERAGE_SCHEMA}'.`)
  }
  const version = asStrictString(obj.version, 'version')
  const generated_at = asStrictString(obj.generated_at, 'generated_at')
  const declaredSha = asStrictString(obj.atlas_coverage_sha256, 'atlas_coverage_sha256')
  const payload = buildAtlasCoverageHashPayload(obj)
  const recomputedSha = await sha256HexRawText(JSON.stringify(payload))

  const errors: string[] = []
  const shaValid = declaredSha === recomputedSha
  if (!shaValid) {
    errors.push(`atlas_coverage_sha256 divergente: declarado='${declaredSha}', recalculado='${recomputedSha}'.`)
  }

  const { summary, perspectives, nodes, domain_bridge, privacy_hygiene, abstention } = payload
  let summaryValid = true
  if (summary.total_atlas_perspectives !== perspectives.length) {
    summaryValid = false
    errors.push(`summary.total_atlas_perspectives (${summary.total_atlas_perspectives}) difere de len(perspectives) (${perspectives.length}).`)
  }
  if (summary.perspectives_with_links + summary.perspectives_without_links !== summary.total_atlas_perspectives) {
    summaryValid = false
    errors.push('Soma perspectives_with_links + perspectives_without_links difere de total_atlas_perspectives.')
  }
  const actualPerspLinked = perspectives.filter((p) => p.nodes_with_links > 0).length
  if (actualPerspLinked !== summary.perspectives_with_links) {
    summaryValid = false
    errors.push(`Contagem efetiva de perspectivas com vínculos (${actualPerspLinked}) difere de summary.perspectives_with_links (${summary.perspectives_with_links}).`)
  }
  for (const p of perspectives) {
    if (p.nodes_with_links + p.nodes_without_links !== p.total_nodes) {
      summaryValid = false
      errors.push(`Perspectiva '${p.perspective_key}': nodes_with_links + nodes_without_links != total_nodes.`)
    }
  }
  if (summary.total_atlas_nodes !== nodes.length) {
    summaryValid = false
    errors.push(`summary.total_atlas_nodes (${summary.total_atlas_nodes}) difere de len(nodes) (${nodes.length}).`)
  }
  if (summary.nodes_with_links + summary.nodes_without_links !== summary.total_atlas_nodes) {
    summaryValid = false
    errors.push('Soma nodes_with_links + nodes_without_links difere de total_atlas_nodes.')
  }
  const actualNodesLinked = nodes.filter((n) => n.has_links).length
  if (actualNodesLinked !== summary.nodes_with_links) {
    summaryValid = false
    errors.push(`Contagem efetiva de nós com vínculos (${actualNodesLinked}) difere de summary.nodes_with_links (${summary.nodes_with_links}).`)
  }
  for (const n of nodes) {
    const expectedHasLinks = n.evidence_link_count > 0
    const expectedStatus = expectedHasLinks ? 'com_vinculos' : 'sem_vinculos'
    if (n.has_links !== expectedHasLinks || n.coverage_status !== expectedStatus) {
      summaryValid = false
      errors.push(`Nó '${n.node_id}': inconsistência entre evidence_link_count=${n.evidence_link_count}, has_links=${n.has_links} e coverage_status='${n.coverage_status}'.`)
    }
  }
  if (summary.consolidated_domains_total !== domain_bridge.length) {
    summaryValid = false
    errors.push(`summary.consolidated_domains_total (${summary.consolidated_domains_total}) difere de len(domain_bridge) (${domain_bridge.length}).`)
  }
  const actualDomainsWithRecords = domain_bridge.filter((d) => d.record_count > 0).length
  if (actualDomainsWithRecords !== summary.consolidated_domains_with_records) {
    summaryValid = false
    errors.push(`Contagem efetiva de domínios com registros (${actualDomainsWithRecords}) difere de summary.consolidated_domains_with_records (${summary.consolidated_domains_with_records}).`)
  }

  const privacyValid =
    privacy_hygiene.personal_entries_narrative_read === false &&
    privacy_hygiene.personal_profile_alias_read === false
  if (!privacyValid) {
    errors.push('Violação de higiene de privacidade HIAC: personal_entries_narrative_read e personal_profile_alias_read devem ser false.')
  }

  const abstentionPresent = abstention.trim().length > 0
  if (!abstentionPresent) {
    errors.push('Declaração de abstenção científica ausente ou vazia no artefato HIAC.')
  }

  const valid = shaValid && summaryValid && privacyValid && abstentionPresent && errors.length === 0

  return {
    schema: ATLAS_COVERAGE_VERIFICATION_SCHEMA,
    file_name: fileName,
    atlas_coverage_schema: schema,
    atlas_coverage_version: version,
    generated_at,
    atlas_coverage_valid: valid,
    atlas_coverage_sha256_valid: shaValid,
    summary_counts_valid: summaryValid,
    privacy_hygiene_valid: privacyValid,
    abstention_present: abstentionPresent,
    declared_atlas_coverage_sha256: declaredSha,
    recomputed_atlas_coverage_sha256: recomputedSha,
    summary,
    private_fields_excluded: [...RECONCILIATION_PRIVATE_FIELDS],
    errors,
    abstention_statement: ATLAS_COVERAGE_ABSTENTION_TEXT,
  }
}

export interface LocalReconciliationArtifactInput {
  label: string
  raw: unknown
}

export interface ProvenanceReconciliationArtifactItem {
  artifact_label: string
  artifact_kind: string
  detected_schema: string
  generated_at: string | null
  canonical_sha256: string
  valid: boolean
  zero_pii: boolean
  errors: string[]
}

export interface ProvenanceReconciliationAnchorObservation {
  artifact_label: string
  artifact_kind: string
  field_path: string
  digest: string
}

export interface ProvenanceReconciliationAnchorCheck {
  anchor_key: ProvenanceReconciliationAnchorKey
  sources_checked: number
  distinct_digests: string[]
  status: 'conciliado' | 'divergente' | 'fonte_unica' | 'ausente'
  consistent: boolean
  observations: ProvenanceReconciliationAnchorObservation[]
}

export interface ProvenanceReconciliationCoverageCheck {
  check_id: string
  status: 'conciliado' | 'divergente' | 'nao_aplicavel'
  consistent: boolean
  detail: string
}

export interface ProvenanceReconciliationCustodyItem {
  artifact_label: string
  artifact_kind: string
  canonical_sha256: string
  in_ledger: boolean
  matching_ledgers: string[]
}

export interface ProvenanceReconciliationReport {
  schema: typeof PROVENANCE_RECONCILIATION_SCHEMA
  version: typeof PROVENANCE_RECONCILIATION_VERSION
  hash_algorithm: 'sha256'
  canonicalization: 'rfc8785_sorted_keys_utf8'
  reconciliation_valid: boolean
  abstention_statement: string
  private_fields_excluded: string[]
  summary: {
    total_artifacts: number
    valid_artifacts: number
    invalid_artifacts: number
    reconciled_anchors: number
    divergent_anchors: number
    single_source_anchors: number
    absent_anchors: number
    coverage_checks_divergent: number
    all_artifacts_valid: boolean
    all_anchors_consistent: boolean
    all_coverage_checks_consistent: boolean
    all_zero_pii: boolean
    reconciliation_valid: boolean
  }
  artifacts: ProvenanceReconciliationArtifactItem[]
  anchor_checks: ProvenanceReconciliationAnchorCheck[]
  coverage_checks: ProvenanceReconciliationCoverageCheck[]
  custody_inclusion: {
    ledgers_provided: number
    non_ledger_artifacts_total: number
    covered_in_ledger: number
    missing_from_ledger: number
    all_covered: boolean
    items: ProvenanceReconciliationCustodyItem[]
  }
  errors: string[]
  reconciliation_sha256: string
}

function cmpAscii(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export const CONSENT_GOVERNANCE_SCHEMA = 'hirs-ultra.evidence.consent-governance-audit/v1'
export const CONSENT_GOVERNANCE_VERIFICATION_SCHEMA = 'hirs-ultra.analysis.consent-governance-verification/v1'
export const STRUCTURAL_INTEGRITY_SCHEMA = 'hirs-ultra.evidence.structural-integrity-audit/v1'
export const STRUCTURAL_INTEGRITY_VERIFICATION_SCHEMA = 'hirs-ultra.analysis.structural-integrity-verification/v1'

const CONSENT_GOVERNANCE_ABSTENTION_TEXT =
  'Verificação offline estritamente descritiva da Trilha de Governança de Consentimento (HICG). ' +
  'Confere exclusivamente contagens inteiras de eventos, escopos e versões, exclusão estrutural de PII e ' +
  'integridade SHA-256 canônica, mantendo abstenção explícita de inferência conjunta ou clínica e nunca ' +
  'implicando certificação jurídica, escore de confiança, ranking ou diagnóstico.'

const STRUCTURAL_INTEGRITY_ABSTENTION_TEXT =
  'Verificação offline estritamente descritiva da Auditoria de Integridade Estrutural (HISI). ' +
  'Confere exclusivamente contagens inteiras de tabelas, checagens e achados técnicos, exclusão estrutural ' +
  'de PII e integridade SHA-256 canônica, mantendo abstenção explícita de inferência conjunta ou clínica e ' +
  'nunca implicando confiabilidade psicométrica, validade clínica, índice composto, ranking ou diagnóstico.'

export interface ConsentGovernanceVerificationReport {
  schema: string
  version: string
  governance_schema: string
  governance_version: string
  generated_at: string
  source_label: string
  declared_governance_sha256: string
  recomputed_governance_sha256: string
  governance_sha256_valid: boolean
  counts_consistent: boolean
  privacy_hygiene_valid: boolean
  abstention_present: boolean
  governance_valid: boolean
  summary: {
    consent_events_table_rows: number
    total_events: number
    distinct_scopes: number
    distinct_versions: number
    granted_events: number
    revoked_events: number
    active_scopes_count: number
    revoked_scopes_count: number
  }
  private_fields_excluded: string[]
  abstention_statement: string
  errors: string[]
}

export interface StructuralIntegrityVerificationReport {
  schema: string
  version: string
  structural_integrity_schema: string
  structural_integrity_version: string
  generated_at: string
  source_label: string
  declared_structural_integrity_sha256: string
  recomputed_structural_integrity_sha256: string
  structural_integrity_sha256_valid: boolean
  counts_consistent: boolean
  privacy_hygiene_valid: boolean
  abstention_present: boolean
  structural_integrity_valid: boolean
  summary: {
    tables_covered_count: number
    total_checks: number
    checks_ok: number
    checks_with_findings: number
    checks_not_applicable: number
    total_findings_count: number
    version_diversity_entries: number
  }
  private_fields_excluded: string[]
  abstention_statement: string
  errors: string[]
}

export async function verifyConsentGovernanceOffline(
  raw: unknown,
  sourceLabel = 'hicg.json',
): Promise<ConsentGovernanceVerificationReport> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Artefato HICG deve ser um objeto JSON válido.')
  }
  const obj = raw as Record<string, unknown>
  const schema = typeof obj.schema === 'string' ? obj.schema : ''
  if (schema !== CONSENT_GOVERNANCE_SCHEMA) {
    throw new Error(`Esquema HICG não suportado: '${schema}'. Esperado '${CONSENT_GOVERNANCE_SCHEMA}'.`)
  }
  const version = typeof obj.version === 'string' ? obj.version : '1.0.0'
  const generated_at = typeof obj.generated_at === 'string' ? obj.generated_at : ''
  const declared_sha = typeof obj.governance_sha256 === 'string' ? obj.governance_sha256 : ''
  const abstention = typeof obj.abstention === 'string' ? obj.abstention : ''

  const byScopeRaw = Array.isArray(obj.by_scope) ? obj.by_scope : []
  const by_scope = byScopeRaw.map((item) => {
    const m = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    return {
      scope: String(m.scope ?? ''),
      current_status: String(m.current_status ?? ''),
      total_events: Number(m.total_events ?? 0),
      granted_count: Number(m.granted_count ?? 0),
      revoked_count: Number(m.revoked_count ?? 0),
      latest_version: String(m.latest_version ?? ''),
      versions_seen: Array.isArray(m.versions_seen) ? m.versions_seen.map(String) : [],
      first_event_at: String(m.first_event_at ?? ''),
      last_event_at: String(m.last_event_at ?? ''),
    }
  })

  const byVersionRaw = Array.isArray(obj.by_version) ? obj.by_version : []
  const by_version = byVersionRaw.map((item) => {
    const m = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    return {
      version: String(m.version ?? ''),
      total_events: Number(m.total_events ?? 0),
      granted_count: Number(m.granted_count ?? 0),
      revoked_count: Number(m.revoked_count ?? 0),
      scopes: Array.isArray(m.scopes) ? m.scopes.map(String) : [],
    }
  })

  const eventsRaw = Array.isArray(obj.events) ? obj.events : []
  const events = eventsRaw.map((ev) => {
    const m = (ev && typeof ev === 'object' ? ev : {}) as Record<string, unknown>
    return {
      event_id: String(m.event_id ?? ''),
      source_table: String(m.source_table ?? ''),
      scope: String(m.scope ?? ''),
      action: String(m.action ?? ''),
      version: String(m.version ?? ''),
      recorded_at: String(m.recorded_at ?? ''),
      linked_runs_count: Number(m.linked_runs_count ?? 0),
    }
  })

  const payload = {
    schema,
    consent_events_table_rows: Number(obj.consent_events_table_rows ?? 0),
    total_events: Number(obj.total_events ?? 0),
    distinct_scopes: Number(obj.distinct_scopes ?? 0),
    distinct_versions: Number(obj.distinct_versions ?? 0),
    granted_events: Number(obj.granted_events ?? 0),
    revoked_events: Number(obj.revoked_events ?? 0),
    active_scopes_count: Number(obj.active_scopes_count ?? 0),
    revoked_scopes_count: Number(obj.revoked_scopes_count ?? 0),
    earliest_event_at: typeof obj.earliest_event_at === 'string' ? obj.earliest_event_at : null,
    latest_event_at: typeof obj.latest_event_at === 'string' ? obj.latest_event_at : null,
    by_scope,
    by_version,
    events,
  }

  const recomputed_sha = await sha256HexRawText(JSON.stringify(payload))
  const errors: string[] = []
  const sha_valid = declared_sha === recomputed_sha
  if (!sha_valid) {
    errors.push(`governance_sha256 divergente: declarado='${declared_sha}', recalculado='${recomputed_sha}'.`)
  }

  let counts_valid = true
  if (payload.total_events !== events.length) {
    counts_valid = false
    errors.push(`total_events (${payload.total_events}) difere de len(events) (${events.length}).`)
  }
  if (payload.distinct_scopes !== by_scope.length) {
    counts_valid = false
    errors.push(`distinct_scopes (${payload.distinct_scopes}) difere de len(by_scope) (${by_scope.length}).`)
  }
  if (payload.distinct_versions !== by_version.length) {
    counts_valid = false
    errors.push(`distinct_versions (${payload.distinct_versions}) difere de len(by_version) (${by_version.length}).`)
  }
  if (payload.active_scopes_count + payload.revoked_scopes_count !== payload.distinct_scopes) {
    counts_valid = false
    errors.push('active_scopes_count + revoked_scopes_count difere de distinct_scopes.')
  }
  if (by_scope.reduce((acc, s) => acc + s.total_events, 0) !== payload.total_events) {
    counts_valid = false
    errors.push('Soma de by_scope[].total_events difere de total_events.')
  }
  if (by_version.reduce((acc, v) => acc + v.total_events, 0) !== payload.total_events) {
    counts_valid = false
    errors.push('Soma de by_version[].total_events difere de total_events.')
  }

  const privacy_valid = !('alias' in obj) && !('narrative' in obj)
  if (!privacy_valid) {
    errors.push("Violação de higiene de privacidade HICG: campos proibidos ('alias'/'narrative') detectados.")
  }

  const abstention_present = abstention.trim().length > 0
  if (!abstention_present) {
    errors.push('Declaração de abstenção científica ausente ou vazia no artefato HICG.')
  }

  return {
    schema: CONSENT_GOVERNANCE_VERIFICATION_SCHEMA,
    version: '1.0.0',
    governance_schema: schema,
    governance_version: version,
    generated_at,
    source_label: sourceLabel,
    declared_governance_sha256: declared_sha,
    recomputed_governance_sha256: recomputed_sha,
    governance_sha256_valid: sha_valid,
    counts_consistent: counts_valid,
    privacy_hygiene_valid: privacy_valid,
    abstention_present,
    governance_valid: sha_valid && counts_valid && privacy_valid && abstention_present && errors.length === 0,
    summary: {
      consent_events_table_rows: payload.consent_events_table_rows,
      total_events: payload.total_events,
      distinct_scopes: payload.distinct_scopes,
      distinct_versions: payload.distinct_versions,
      granted_events: payload.granted_events,
      revoked_events: payload.revoked_events,
      active_scopes_count: payload.active_scopes_count,
      revoked_scopes_count: payload.revoked_scopes_count,
    },
    private_fields_excluded: ['personal_entries.narrative', 'personal_profile.alias'],
    abstention_statement: CONSENT_GOVERNANCE_ABSTENTION_TEXT,
    errors,
  }
}

export async function verifyStructuralIntegrityOffline(
  raw: unknown,
  sourceLabel = 'hisi.json',
): Promise<StructuralIntegrityVerificationReport> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Artefato HISI deve ser um objeto JSON válido.')
  }
  const obj = raw as Record<string, unknown>
  const schema = typeof obj.schema === 'string' ? obj.schema : ''
  if (schema !== STRUCTURAL_INTEGRITY_SCHEMA) {
    throw new Error(`Esquema HISI não suportado: '${schema}'. Esperado '${STRUCTURAL_INTEGRITY_SCHEMA}'.`)
  }
  const version = typeof obj.version === 'string' ? obj.version : '1.0.0'
  const generated_at = typeof obj.generated_at === 'string' ? obj.generated_at : ''
  const declared_sha = typeof obj.structural_integrity_sha256 === 'string' ? obj.structural_integrity_sha256 : ''
  const abstention = typeof obj.abstention === 'string' ? obj.abstention : ''

  const tables_covered = Array.isArray(obj.tables_covered) ? obj.tables_covered.map(String) : []
  const checksRaw = Array.isArray(obj.checks) ? obj.checks : []
  const checks = checksRaw.map((c) => {
    const m = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>
    return {
      check_key: String(m.check_key ?? ''),
      category: String(m.category ?? ''),
      label: String(m.label ?? ''),
      tables_inspected: Array.isArray(m.tables_inspected) ? m.tables_inspected.map(String) : [],
      status: String(m.status ?? ''),
      inspected_count: Number(m.inspected_count ?? 0),
      finding_count: Number(m.finding_count ?? 0),
      detail: String(m.detail ?? ''),
    }
  })

  const vdRaw = Array.isArray(obj.version_diversity) ? obj.version_diversity : []
  const version_diversity = vdRaw.map((v) => {
    const m = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
    return {
      table_name: String(m.table_name ?? ''),
      column_name: String(m.column_name ?? ''),
      row_count: Number(m.row_count ?? 0),
      distinct_versions_count: Number(m.distinct_versions_count ?? 0),
      versions: Array.isArray(m.versions) ? m.versions.map(String) : [],
    }
  })

  const payload = {
    schema,
    tables_covered_count: Number(obj.tables_covered_count ?? 0),
    tables_covered,
    total_checks: Number(obj.total_checks ?? 0),
    checks_ok: Number(obj.checks_ok ?? 0),
    checks_with_findings: Number(obj.checks_with_findings ?? 0),
    checks_not_applicable: Number(obj.checks_not_applicable ?? 0),
    total_findings_count: Number(obj.total_findings_count ?? 0),
    personal_entries_narrative_read: Boolean(obj.personal_entries_narrative_read),
    personal_profile_alias_read: Boolean(obj.personal_profile_alias_read),
    checks,
    version_diversity,
  }

  const recomputed_sha = await sha256HexRawText(JSON.stringify(payload))
  const errors: string[] = []
  const sha_valid = declared_sha === recomputed_sha
  if (!sha_valid) {
    errors.push(`structural_integrity_sha256 divergente: declarado='${declared_sha}', recalculado='${recomputed_sha}'.`)
  }

  let counts_valid = true
  if (payload.tables_covered_count !== tables_covered.length) {
    counts_valid = false
    errors.push(`tables_covered_count (${payload.tables_covered_count}) difere de len(tables_covered) (${tables_covered.length}).`)
  }
  if (payload.total_checks !== checks.length) {
    counts_valid = false
    errors.push(`total_checks (${payload.total_checks}) difere de len(checks) (${checks.length}).`)
  }
  if (payload.checks_ok + payload.checks_with_findings + payload.checks_not_applicable !== payload.total_checks) {
    counts_valid = false
    errors.push('Soma checks_ok + checks_with_findings + checks_not_applicable difere de total_checks.')
  }
  const actualFindings = checks.reduce((acc, c) => acc + c.finding_count, 0)
  if (actualFindings !== payload.total_findings_count) {
    counts_valid = false
    errors.push(`Soma de checks[].finding_count (${actualFindings}) difere de total_findings_count (${payload.total_findings_count}).`)
  }

  const privacy_valid =
    payload.personal_entries_narrative_read === false && payload.personal_profile_alias_read === false
  if (!privacy_valid) {
    errors.push(
      'Violação de higiene de privacidade HISI: personal_entries_narrative_read e personal_profile_alias_read devem ser false.',
    )
  }

  const abstention_present = abstention.trim().length > 0
  if (!abstention_present) {
    errors.push('Declaração de abstenção científica ausente ou vazia no artefato HISI.')
  }

  return {
    schema: STRUCTURAL_INTEGRITY_VERIFICATION_SCHEMA,
    version: '1.0.0',
    structural_integrity_schema: schema,
    structural_integrity_version: version,
    generated_at,
    source_label: sourceLabel,
    declared_structural_integrity_sha256: declared_sha,
    recomputed_structural_integrity_sha256: recomputed_sha,
    structural_integrity_sha256_valid: sha_valid,
    counts_consistent: counts_valid,
    privacy_hygiene_valid: privacy_valid,
    abstention_present,
    structural_integrity_valid: sha_valid && counts_valid && privacy_valid && abstention_present && errors.length === 0,
    summary: {
      tables_covered_count: payload.tables_covered_count,
      total_checks: payload.total_checks,
      checks_ok: payload.checks_ok,
      checks_with_findings: payload.checks_with_findings,
      checks_not_applicable: payload.checks_not_applicable,
      total_findings_count: payload.total_findings_count,
      version_diversity_entries: version_diversity.length,
    },
    private_fields_excluded: ['personal_entries.narrative', 'personal_profile.alias'],
    abstention_statement: STRUCTURAL_INTEGRITY_ABSTENTION_TEXT,
    errors,
  }
}

function sortIntTuples<T extends number[]>(tuples: T[]): T[] {
  const seen = new Map<string, T>()
  for (const t of tuples) {
    seen.set(t.join(','), t)
  }
  return Array.from(seen.values()).sort((a, b) => {
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
      if (a[i] !== b[i]) return a[i] - b[i]
    }
    return a.length - b.length
  })
}

function formatPyTuples(tuples: number[][]): string {
  return `[${tuples.map((t) => `(${t.join(', ')})`).join(', ')}]`
}

function extractDossierAnchorsWeb(
  rawJson: Record<string, unknown>,
  artifactLabel: string,
  artifactKind: string,
  prefix: string,
  anchors: Record<ProvenanceReconciliationAnchorKey, ProvenanceReconciliationAnchorObservation[]>,
) {
  const container =
    rawJson.dossier && typeof rawJson.dossier === 'object' && !Array.isArray(rawJson.dossier)
      ? (rawJson.dossier as Record<string, unknown>)
      : rawJson
  const meta: {
    domain_count: number | null
    hiac_record_count: number | null
    hiac_evidence_link_count: number | null
    hicg_record_count: number | null
    hicg_revoked_count: number | null
    hisi_record_count: number | null
    hisi_tables_covered_count: number | null
  } = {
    domain_count: null,
    hiac_record_count: null,
    hiac_evidence_link_count: null,
    hicg_record_count: null,
    hicg_revoked_count: null,
    hisi_record_count: null,
    hisi_tables_covered_count: null,
  }
  if (typeof container.master_sha256 === 'string' && container.master_sha256) {
    anchors.master_sha256.push({
      artifact_label: artifactLabel,
      artifact_kind: artifactKind,
      field_path: `${prefix}master_sha256`,
      digest: container.master_sha256,
    })
  }
  if (Array.isArray(container.domains)) {
    meta.domain_count = container.domains.length
    const phaseToAnchor: Record<string, ProvenanceReconciliationAnchorKey> = {
      HICG: 'governance_sha256',
      HISI: 'structural_integrity_sha256',
      HIAC: 'atlas_coverage_sha256',
    }
    for (const d of container.domains) {
      if (!d || typeof d !== 'object' || Array.isArray(d)) continue
      const dm = d as Record<string, unknown>
      const pcode = typeof dm.phase_code === 'string' ? dm.phase_code : ''
      const srcSha = typeof dm.source_audit_sha256 === 'string' ? dm.source_audit_sha256 : ''
      if (pcode in phaseToAnchor && srcSha) {
        anchors[phaseToAnchor[pcode]].push({
          artifact_label: artifactLabel,
          artifact_kind: artifactKind,
          field_path: `${prefix}domains[${pcode}].source_audit_sha256`,
          digest: srcSha,
        })
      }
      if (pcode === 'HIAC') {
        if (typeof dm.record_count === 'number' && Number.isInteger(dm.record_count)) {
          meta.hiac_record_count = dm.record_count
        }
        if (typeof dm.evidence_link_count === 'number' && Number.isInteger(dm.evidence_link_count)) {
          meta.hiac_evidence_link_count = dm.evidence_link_count
        }
      } else if (pcode === 'HICG') {
        if (typeof dm.record_count === 'number' && Number.isInteger(dm.record_count)) {
          meta.hicg_record_count = dm.record_count
        }
        if (typeof dm.revoked_count === 'number' && Number.isInteger(dm.revoked_count)) {
          meta.hicg_revoked_count = dm.revoked_count
        }
      } else if (pcode === 'HISI') {
        if (typeof dm.record_count === 'number' && Number.isInteger(dm.record_count)) {
          meta.hisi_record_count = dm.record_count
        }
        if (Array.isArray(dm.tables_covered)) {
          meta.hisi_tables_covered_count = dm.tables_covered.length
        }
      }
    }
  }
  return meta
}

function extractManifestAnchorsWeb(
  rawJson: Record<string, unknown>,
  artifactLabel: string,
  artifactKind: string,
  prefix: string,
  anchors: Record<ProvenanceReconciliationAnchorKey, ProvenanceReconciliationAnchorObservation[]>,
) {
  const container =
    rawJson.manifest && typeof rawJson.manifest === 'object' && !Array.isArray(rawJson.manifest)
      ? (rawJson.manifest as Record<string, unknown>)
      : rawJson
  const meta: { domain_count: number | null } = { domain_count: null }
  if (typeof container.master_sha256 === 'string' && container.master_sha256) {
    anchors.master_sha256.push({
      artifact_label: artifactLabel,
      artifact_kind: artifactKind,
      field_path: `${prefix}master_sha256`,
      digest: container.master_sha256,
    })
  }
  if (typeof container.manifest_sha256 === 'string' && container.manifest_sha256) {
    anchors.manifest_sha256.push({
      artifact_label: artifactLabel,
      artifact_kind: artifactKind,
      field_path: `${prefix}manifest_sha256`,
      digest: container.manifest_sha256,
    })
  }
  if (Array.isArray(container.domains)) {
    meta.domain_count = container.domains.length
  }
  const compToAnchor: Record<string, ProvenanceReconciliationAnchorKey> = {
    consolidated_dossier_master: 'master_sha256',
    hicg_governance: 'governance_sha256',
    hisi_structural_integrity: 'structural_integrity_sha256',
    hiac_atlas_coverage: 'atlas_coverage_sha256',
  }
  if (Array.isArray(container.component_digests)) {
    for (const c of container.component_digests) {
      if (!c || typeof c !== 'object' || Array.isArray(c)) continue
      const cm = c as Record<string, unknown>
      const ckey = typeof cm.component_key === 'string' ? cm.component_key : ''
      const csha = typeof cm.sha256 === 'string' ? cm.sha256 : ''
      if (ckey in compToAnchor && csha) {
        anchors[compToAnchor[ckey]].push({
          artifact_label: artifactLabel,
          artifact_kind: artifactKind,
          field_path: `${prefix}component_digests[${ckey}].sha256`,
          digest: csha,
        })
      }
    }
  }
  return meta
}

function extractAttestationAnchorsWeb(
  rawAtt: Record<string, unknown>,
  artifactLabel: string,
  artifactKind: string,
  prefix: string,
  anchors: Record<ProvenanceReconciliationAnchorKey, ProvenanceReconciliationAnchorObservation[]>,
) {
  const meta: {
    ontology_invariant_status: string | null
    consent_invariant_counts: [number, number, number] | null
    structural_invariant_counts: [number, number, number, number] | null
  } = {
    ontology_invariant_status: null,
    consent_invariant_counts: null,
    structural_invariant_counts: null,
  }
  const srcKeys: ProvenanceReconciliationAnchorKey[] = [
    'master_sha256',
    'manifest_sha256',
    'governance_sha256',
    'structural_integrity_sha256',
    'atlas_coverage_sha256',
  ]
  if (rawAtt.source_digests && typeof rawAtt.source_digests === 'object' && !Array.isArray(rawAtt.source_digests)) {
    const sd = rawAtt.source_digests as Record<string, unknown>
    for (const key of srcKeys) {
      const val = sd[key]
      if (typeof val === 'string' && val) {
        anchors[key].push({
          artifact_label: artifactLabel,
          artifact_kind: artifactKind,
          field_path: `${prefix}source_digests.${key}`,
          digest: val,
        })
      }
    }
  }
  if (rawAtt.integrity && typeof rawAtt.integrity === 'object' && !Array.isArray(rawAtt.integrity)) {
    const integ = rawAtt.integrity as Record<string, unknown>
    if (typeof integ.attestation_sha256 === 'string' && integ.attestation_sha256) {
      anchors.attestation_sha256.push({
        artifact_label: artifactLabel,
        artifact_kind: artifactKind,
        field_path: `${prefix}integrity.attestation_sha256`,
        digest: integ.attestation_sha256,
      })
    }
  }
  if (Array.isArray(rawAtt.invariants)) {
    for (const inv of rawAtt.invariants) {
      if (inv && typeof inv === 'object' && !Array.isArray(inv)) {
        const im = inv as Record<string, unknown>
        if (im.invariant_id === 'ontology_atlas_coverage' && typeof im.status === 'string') {
          meta.ontology_invariant_status = im.status
        } else if (im.invariant_id === 'consent_governance_active' && im.observed_counts && typeof im.observed_counts === 'object' && !Array.isArray(im.observed_counts)) {
          const c = im.observed_counts as Record<string, unknown>
          if (
            typeof c.total_events === 'number' && Number.isInteger(c.total_events) &&
            typeof c.active_scopes_count === 'number' && Number.isInteger(c.active_scopes_count) &&
            typeof c.distinct_versions === 'number' && Number.isInteger(c.distinct_versions)
          ) {
            meta.consent_invariant_counts = [c.total_events, c.active_scopes_count, c.distinct_versions]
          }
        } else if (im.invariant_id === 'structural_referential_integrity' && im.observed_counts && typeof im.observed_counts === 'object' && !Array.isArray(im.observed_counts)) {
          const c = im.observed_counts as Record<string, unknown>
          if (
            typeof c.tables_audited_count === 'number' && Number.isInteger(c.tables_audited_count) &&
            typeof c.structural_checks_total === 'number' && Number.isInteger(c.structural_checks_total) &&
            typeof c.structural_checks_ok === 'number' && Number.isInteger(c.structural_checks_ok) &&
            typeof c.structural_findings_count === 'number' && Number.isInteger(c.structural_findings_count)
          ) {
            meta.structural_invariant_counts = [
              c.tables_audited_count,
              c.structural_checks_total,
              c.structural_checks_ok,
              c.structural_findings_count,
            ]
          }
        }
      }
    }
  }
  return meta
}

export async function computeProvenanceReconciliationSha256(
  report: Omit<ProvenanceReconciliationReport, 'reconciliation_sha256'>,
): Promise<string> {
  const canonicalPayload = {
    schema: report.schema,
    version: report.version,
    abstention_statement: report.abstention_statement,
    private_fields_excluded: report.private_fields_excluded,
    summary: report.summary,
    artifacts: report.artifacts,
    anchor_checks: report.anchor_checks,
    coverage_checks: report.coverage_checks,
    custody_inclusion: report.custody_inclusion,
  }
  return sha256HexRawText(JSON.stringify(sortJsonKeysDeep(canonicalPayload)))
}

export async function reconcileArtifactsOffline(
  inputs: LocalReconciliationArtifactInput[],
): Promise<ProvenanceReconciliationReport> {
  if (inputs.length < 2) {
    throw new Error('Uso inválido de reconciliação: informe pelo menos 2 artefatos HIRS Ultra.')
  }

  const anchors: Record<ProvenanceReconciliationAnchorKey, ProvenanceReconciliationAnchorObservation[]> = {
    master_sha256: [],
    manifest_sha256: [],
    governance_sha256: [],
    structural_integrity_sha256: [],
    atlas_coverage_sha256: [],
    attestation_sha256: [],
  }

  const artifactsOut: ProvenanceReconciliationArtifactItem[] = []
  const ledgerCanonicalSets: Array<[string, Set<string>]> = []
  const hiacSummaries: Array<[string, AtlasDomainCoverage['summary']]> = []
  const hicgSummaries: Array<[string, ConsentGovernanceVerificationReport['summary']]> = []
  const hisiSummaries: Array<[string, StructuralIntegrityVerificationReport['summary']]> = []
  const ontologyAuditSummaries: Array<[string, Record<string, unknown>]> = []
  const referenceAuditSummaries: Array<[string, Record<string, unknown>]> = []
  const protocolAuditSummaries: Array<[string, Record<string, unknown>]> = []
  const auxiliaryAuditSummaries: Array<[string, Record<string, unknown>]> = []
  const operationalAuditSummaries: Array<[string, Record<string, unknown>]> = []
  const hicpHiacCounts: Array<[string, number, number]> = []
  const hicpHicgCounts: Array<[string, number, number]> = []
  const hicpHisiCounts: Array<[string, number, number]> = []
  const hiatOntologyStatuses: Array<[string, string]> = []
  const hiatConsentCounts: Array<[string, number, number, number]> = []
  const hiatStructuralCounts: Array<[string, number, number, number, number]> = []
  const domainCountObservations: Array<[string, string, number]> = []
  const globalErrors: string[] = []
  let allZeroPii = true

  for (let i = 0; i < inputs.length; i += 1) {
    const item = inputs[i]
    if (!item.raw || typeof item.raw !== 'object' || Array.isArray(item.raw)) {
      throw new Error(`Artefato '${item.label}' não contém um objeto JSON válido.`)
    }
    const rawJson = item.raw as Record<string, unknown>
    const schema = rawJson.schema

    let artifactKind: string
    let detectedSchema: string
    let generatedAt: string | null
    let canonicalSha: string
    let valid: boolean
    let zeroPii: boolean
    let errors: string[]

    if (schema === REPRODUCIBILITY_BUNDLE_SCHEMA) {
      const ver = await verifyReproducibilityBundleOffline(rawJson, item.label)
      artifactKind = 'reproducibility_bundle'
      detectedSchema = REPRODUCIBILITY_BUNDLE_SCHEMA
      generatedAt = ver.generated_at
      canonicalSha = ver.recomputed_bundle_sha256
      valid = ver.valid
      zeroPii = ver.privacy_guards_intact
      errors = [...ver.reasons]
    } else if (schema === COMPLIANCE_ATTESTATION_SCHEMA) {
      const ver = await verifyComplianceAttestationOffline(rawJson, item.label)
      artifactKind = 'compliance_attestation'
      detectedSchema = COMPLIANCE_ATTESTATION_SCHEMA
      generatedAt = ver.generated_at
      canonicalSha = ver.recomputed_attestation_sha256
      valid = ver.valid
      zeroPii = ver.private_fields_excluded_valid
      errors = [...ver.reasons]
    } else if (schema === ATLAS_DOMAIN_COVERAGE_SCHEMA) {
      const ver = await verifyAtlasDomainCoverageOffline(rawJson, item.label)
      artifactKind = 'atlas_domain_coverage'
      detectedSchema = ver.atlas_coverage_schema
      generatedAt = ver.generated_at
      canonicalSha = ver.recomputed_atlas_coverage_sha256
      valid = ver.atlas_coverage_valid
      zeroPii = ver.privacy_hygiene_valid
      errors = [...ver.errors]
    } else if (schema === CONSENT_GOVERNANCE_SCHEMA) {
      const ver = await verifyConsentGovernanceOffline(rawJson, item.label)
      artifactKind = 'consent_governance_audit'
      detectedSchema = ver.governance_schema
      generatedAt = ver.generated_at
      canonicalSha = ver.recomputed_governance_sha256
      valid = ver.governance_valid
      zeroPii = ver.privacy_hygiene_valid
      errors = [...ver.errors]
      hicgSummaries.push([item.label, ver.summary])
    } else if (schema === STRUCTURAL_INTEGRITY_SCHEMA) {
      const ver = await verifyStructuralIntegrityOffline(rawJson, item.label)
      artifactKind = 'structural_integrity_audit'
      detectedSchema = ver.structural_integrity_schema
      generatedAt = ver.generated_at
      canonicalSha = ver.recomputed_structural_integrity_sha256
      valid = ver.structural_integrity_valid
      zeroPii = ver.privacy_hygiene_valid
      errors = [...ver.errors]
      hisiSummaries.push([item.label, ver.summary])
    } else if (typeof schema === 'string' && schema in CATALOG_AUDIT_SCHEMA_TO_KIND) {
      const ver = await verifyCatalogAuditOffline(rawJson, item.label)
      artifactKind = CATALOG_AUDIT_SCHEMA_TO_KIND[schema]
      detectedSchema = ver.detected_schema
      generatedAt = typeof rawJson.generated_at === 'string' ? rawJson.generated_at : null
      canonicalSha = ver.recomputed_audit_sha256
      valid = ver.catalog_audit_valid
      zeroPii = ver.privacy_hygiene_ok
      errors = [...ver.errors]
      if (rawJson.summary && typeof rawJson.summary === 'object' && !Array.isArray(rawJson.summary)) {
        const sObj = rawJson.summary as Record<string, unknown>
        if (artifactKind === 'ontology_integrity_audit') ontologyAuditSummaries.push([item.label, sObj])
        else if (artifactKind === 'scientific_reference_audit') referenceAuditSummaries.push([item.label, sObj])
        else if (artifactKind === 'protocol_indicator_audit') protocolAuditSummaries.push([item.label, sObj])
        else if (artifactKind === 'auxiliary_catalog_audit') auxiliaryAuditSummaries.push([item.label, sObj])
        else if (artifactKind === 'operational_catalog_audit') operationalAuditSummaries.push([item.label, sObj])
      }
    } else if (schema === CUSTODY_LEDGER_SCHEMA) {
      const ver = await verifyCustodyLedgerOffline(rawJson, item.label)
      artifactKind = 'custody_ledger'
      detectedSchema = ver.ledger_schema
      generatedAt = null
      canonicalSha = ver.recomputed_ledger_sha256
      valid = ver.ledger_valid
      zeroPii = true
      errors = [...ver.reasons]
      if (valid) {
        ledgerCanonicalSets.push([
          item.label,
          new Set(ver.entry_checks.map((e) => e.canonical_sha256)),
        ])
      }
    } else {
      const ver = await verifyLocalSnapshotOffline(rawJson, item.label)
      const isArchival = ver.is_archival_manifest
      artifactKind = isArchival ? 'archival_manifest' : 'consolidated_dossier'
      detectedSchema = ver.snapshot_schema
      generatedAt = ver.snapshot_generated_at
      canonicalSha = isArchival
        ? (ver.recomputed_manifest_sha256 ?? ver.recomputed_master_sha256)
        : ver.recomputed_master_sha256
      valid = ver.self_integrity_valid
      zeroPii = ver.privacy_guards_intact
      const errs: string[] = []
      if (!ver.master_sha256_valid) errs.push('master_sha256 inválido')
      if (!ver.all_domain_hashes_valid) errs.push('divergência em domain_sha256')
      if (!ver.privacy_guards_intact) errs.push('violação de salvaguarda de privacidade')
      if (isArchival) {
        if (ver.manifest_sha256_valid === false) errs.push('manifest_sha256 inválido')
        if (ver.component_digests_valid === false) errs.push('component_digests inválido')
      }
      errors = errs
    }

    if (!zeroPii) allZeroPii = false

    if (artifactKind === 'consolidated_dossier') {
      const dmeta = extractDossierAnchorsWeb(rawJson, item.label, artifactKind, '', anchors)
      if (dmeta.domain_count !== null) domainCountObservations.push([item.label, artifactKind, dmeta.domain_count])
      if (dmeta.hiac_record_count !== null && dmeta.hiac_evidence_link_count !== null) {
        hicpHiacCounts.push([item.label, dmeta.hiac_record_count, dmeta.hiac_evidence_link_count])
      }
      if (dmeta.hicg_record_count !== null && dmeta.hicg_revoked_count !== null) {
        hicpHicgCounts.push([item.label, dmeta.hicg_record_count, dmeta.hicg_revoked_count])
      }
      if (dmeta.hisi_record_count !== null && dmeta.hisi_tables_covered_count !== null) {
        hicpHisiCounts.push([item.label, dmeta.hisi_record_count, dmeta.hisi_tables_covered_count])
      }
    } else if (artifactKind === 'archival_manifest') {
      const mmeta = extractManifestAnchorsWeb(rawJson, item.label, artifactKind, '', anchors)
      if (mmeta.domain_count !== null) domainCountObservations.push([item.label, artifactKind, mmeta.domain_count])
    } else if (artifactKind === 'reproducibility_bundle') {
      if (rawJson.consolidated_dossier && typeof rawJson.consolidated_dossier === 'object' && !Array.isArray(rawJson.consolidated_dossier)) {
        const dmeta = extractDossierAnchorsWeb(
          rawJson.consolidated_dossier as Record<string, unknown>,
          item.label,
          artifactKind,
          'consolidated_dossier.',
          anchors,
        )
        if (dmeta.domain_count !== null) domainCountObservations.push([item.label, `${artifactKind}.dossier`, dmeta.domain_count])
        if (dmeta.hiac_record_count !== null && dmeta.hiac_evidence_link_count !== null) {
          hicpHiacCounts.push([`${item.label} (consolidated_dossier)`, dmeta.hiac_record_count, dmeta.hiac_evidence_link_count])
        }
        if (dmeta.hicg_record_count !== null && dmeta.hicg_revoked_count !== null) {
          hicpHicgCounts.push([`${item.label} (consolidated_dossier)`, dmeta.hicg_record_count, dmeta.hicg_revoked_count])
        }
        if (dmeta.hisi_record_count !== null && dmeta.hisi_tables_covered_count !== null) {
          hicpHisiCounts.push([`${item.label} (consolidated_dossier)`, dmeta.hisi_record_count, dmeta.hisi_tables_covered_count])
        }
      }
      if (rawJson.manifest && typeof rawJson.manifest === 'object' && !Array.isArray(rawJson.manifest)) {
        const mmeta = extractManifestAnchorsWeb(
          rawJson.manifest as Record<string, unknown>,
          item.label,
          artifactKind,
          'manifest.',
          anchors,
        )
        if (mmeta.domain_count !== null) domainCountObservations.push([item.label, `${artifactKind}.manifest`, mmeta.domain_count])
      }
      if (rawJson.compliance_attestation && typeof rawJson.compliance_attestation === 'object' && !Array.isArray(rawJson.compliance_attestation)) {
        const ameta = extractAttestationAnchorsWeb(
          rawJson.compliance_attestation as Record<string, unknown>,
          item.label,
          artifactKind,
          'compliance_attestation.',
          anchors,
        )
        if (ameta.ontology_invariant_status !== null) {
          hiatOntologyStatuses.push([`${item.label} (compliance_attestation)`, ameta.ontology_invariant_status])
        }
        if (ameta.consent_invariant_counts !== null) {
          hiatConsentCounts.push([`${item.label} (compliance_attestation)`, ...ameta.consent_invariant_counts])
        }
        if (ameta.structural_invariant_counts !== null) {
          hiatStructuralCounts.push([`${item.label} (compliance_attestation)`, ...ameta.structural_invariant_counts])
        }
      }
    } else if (artifactKind === 'compliance_attestation') {
      const ameta = extractAttestationAnchorsWeb(rawJson, item.label, artifactKind, '', anchors)
      if (ameta.ontology_invariant_status !== null) {
        hiatOntologyStatuses.push([item.label, ameta.ontology_invariant_status])
      }
      if (ameta.consent_invariant_counts !== null) {
        hiatConsentCounts.push([item.label, ...ameta.consent_invariant_counts])
      }
      if (ameta.structural_invariant_counts !== null) {
        hiatStructuralCounts.push([item.label, ...ameta.structural_invariant_counts])
      }
    } else if (artifactKind === 'atlas_domain_coverage') {
      if (typeof rawJson.atlas_coverage_sha256 === 'string' && rawJson.atlas_coverage_sha256) {
        anchors.atlas_coverage_sha256.push({
          artifact_label: item.label,
          artifact_kind: artifactKind,
          field_path: 'atlas_coverage_sha256',
          digest: rawJson.atlas_coverage_sha256,
        })
      }
      if (rawJson.summary && typeof rawJson.summary === 'object' && !Array.isArray(rawJson.summary)) {
        hiacSummaries.push([item.label, rawJson.summary as AtlasDomainCoverage['summary']])
      }
    } else if (artifactKind === 'consent_governance_audit') {
      if (typeof rawJson.governance_sha256 === 'string' && rawJson.governance_sha256) {
        anchors.governance_sha256.push({
          artifact_label: item.label,
          artifact_kind: artifactKind,
          field_path: 'governance_sha256',
          digest: rawJson.governance_sha256,
        })
      }
    } else if (artifactKind === 'structural_integrity_audit') {
      if (typeof rawJson.structural_integrity_sha256 === 'string' && rawJson.structural_integrity_sha256) {
        anchors.structural_integrity_sha256.push({
          artifact_label: item.label,
          artifact_kind: artifactKind,
          field_path: 'structural_integrity_sha256',
          digest: rawJson.structural_integrity_sha256,
        })
      }
    }

    artifactsOut.push({
      artifact_label: item.label,
      artifact_kind: artifactKind,
      detected_schema: detectedSchema,
      generated_at: generatedAt,
      canonical_sha256: canonicalSha,
      valid,
      zero_pii: zeroPii,
      errors: [...errors].sort(cmpAscii),
    })
  }

  artifactsOut.sort((a, b) =>
    cmpAscii(a.artifact_kind, b.artifact_kind)
    || cmpAscii(a.detected_schema, b.detected_schema)
    || cmpAscii(a.canonical_sha256, b.canonical_sha256)
    || cmpAscii(a.artifact_label, b.artifact_label),
  )

  const anchor_checks: ProvenanceReconciliationAnchorCheck[] = PROVENANCE_RECONCILIATION_ANCHOR_KEYS.map((anchorKey) => {
    const obs = [...anchors[anchorKey]].sort((a, b) =>
      cmpAscii(a.artifact_kind, b.artifact_kind)
      || cmpAscii(a.artifact_label, b.artifact_label)
      || cmpAscii(a.field_path, b.field_path)
      || cmpAscii(a.digest, b.digest),
    )
    const distinctDigests = Array.from(new Set(obs.map((o) => o.digest))).sort(cmpAscii)
    const sourcesChecked = obs.length
    let status: ProvenanceReconciliationAnchorCheck['status']
    let consistent: boolean
    if (sourcesChecked === 0) {
      status = 'ausente'
      consistent = true
    } else if (sourcesChecked === 1) {
      status = 'fonte_unica'
      consistent = true
    } else if (distinctDigests.length === 1) {
      status = 'conciliado'
      consistent = true
    } else {
      status = 'divergente'
      consistent = false
      globalErrors.push(
        `Âncora criptográfica '${anchorKey}' divergente entre ${sourcesChecked} observações (${distinctDigests.length} digests distintos).`,
      )
    }
    return {
      anchor_key: anchorKey,
      sources_checked: sourcesChecked,
      distinct_digests: distinctDigests,
      status,
      consistent,
      observations: obs,
    }
  })

  const coverage_checks: ProvenanceReconciliationCoverageCheck[] = []

  // 1. HIAC vs HICP counts
  if (hiacSummaries.length > 0 && hicpHiacCounts.length > 0) {
    const hiacVals = Array.from(new Set(hiacSummaries.map(([, s]) => `(${s.total_atlas_nodes}, ${s.total_evidence_links})`))).sort(cmpAscii)
    const hicpVals = Array.from(new Set(hicpHiacCounts.map(([, n, e]) => `(${n}, ${e})`))).sort(cmpAscii)
    const consistent = hiacVals.length === 1 && hicpVals.length === 1 && hiacVals[0] === hicpVals[0]
    if (!consistent) {
      globalErrors.push('Divergência de cobertura entre HIAC (total_atlas_nodes/total_evidence_links) e domínio HIAC no HICP.')
    }
    coverage_checks.push({
      check_id: 'hiac_vs_hicp_counts',
      status: consistent ? 'conciliado' : 'divergente',
      consistent,
      detail: `HIAC=[${hiacVals.join(', ')}], HICP[HIAC]=[${hicpVals.join(', ')}] (tuplas [total_atlas_nodes, total_evidence_links]).`,
    })
  } else {
    coverage_checks.push({
      check_id: 'hiac_vs_hicp_counts',
      status: 'nao_aplicavel',
      consistent: true,
      detail: 'Requer ao menos um artefato HIAC e um artefato HICP/HIAB no conjunto.',
    })
  }

  // 2. HIAC vs HIAT ontology_atlas_coverage invariant
  if (hiacSummaries.length > 0 && hiatOntologyStatuses.length > 0) {
    const expectedStatuses = Array.from(
      new Set(hiacSummaries.map(([, s]) => (s.nodes_with_links > 0 ? 'atendido' : 'observacao_descritiva'))),
    ).sort(cmpAscii)
    const observedStatuses = Array.from(new Set(hiatOntologyStatuses.map(([, st]) => st))).sort(cmpAscii)
    const consistent =
      expectedStatuses.length === 1 &&
      observedStatuses.length === 1 &&
      expectedStatuses[0] === observedStatuses[0]
    if (!consistent) {
      globalErrors.push(
        `Invariante HIAT ontology_atlas_coverage ([${observedStatuses.map((s) => `'${s}'`).join(', ')}]) diverge da cobertura HIAC ([${expectedStatuses.map((s) => `'${s}'`).join(', ')}]).`,
      )
    }
    coverage_checks.push({
      check_id: 'hiac_vs_hiat_ontology_invariant',
      status: consistent ? 'conciliado' : 'divergente',
      consistent,
      detail: `Esperado por HIAC=[${expectedStatuses.map((s) => `'${s}'`).join(', ')}], observado em HIAT=[${observedStatuses.map((s) => `'${s}'`).join(', ')}].`,
    })
  } else {
    coverage_checks.push({
      check_id: 'hiac_vs_hiat_ontology_invariant',
      status: 'nao_aplicavel',
      consistent: true,
      detail: 'Requer ao menos um artefato HIAC e um artefato HIAT/HIAB no conjunto.',
    })
  }

  // 3. Multidomain count alignment
  if (domainCountObservations.length >= 2) {
    const distinctCounts = Array.from(new Set(domainCountObservations.map(([, , cnt]) => cnt))).sort((a, b) => a - b)
    const consistent = distinctCounts.length === 1
    if (!consistent) {
      globalErrors.push(`Contagem de domínios consolidados divergente entre artefatos: [${distinctCounts.join(', ')}].`)
    }
    coverage_checks.push({
      check_id: 'multidomain_count_alignment',
      status: consistent ? 'conciliado' : 'divergente',
      consistent,
      detail: `Contagens observadas em ${domainCountObservations.length} fontes: [${distinctCounts.join(', ')}].`,
    })
  } else {
    coverage_checks.push({
      check_id: 'multidomain_count_alignment',
      status: 'nao_aplicavel',
      consistent: true,
      detail: 'Requer pelo menos 2 fontes de domínios consolidados (HICP/HIAE/HIAB).',
    })
  }

  // 4-7. Checagens cruzadas HICG e HISI (emitidas somente quando HICG ou HISI estão presentes)
  if (hicgSummaries.length > 0) {
    if (hicpHicgCounts.length > 0) {
      const hicgVals = sortIntTuples(hicgSummaries.map(([, s]) => [s.total_events, s.revoked_events]))
      const hicpVals = sortIntTuples(hicpHicgCounts.map(([, r, rev]) => [r, rev]))
      const consistent =
        hicgVals.length === 1 &&
        hicpVals.length === 1 &&
        hicgVals[0][0] === hicpVals[0][0] &&
        hicgVals[0][1] === hicpVals[0][1]
      if (!consistent) {
        globalErrors.push('Divergência de governança entre HICG (total_events/revoked_events) e domínio HICG no HICP.')
      }
      coverage_checks.push({
        check_id: 'hicg_vs_hicp_counts',
        status: consistent ? 'conciliado' : 'divergente',
        consistent,
        detail: `HICG=${formatPyTuples(hicgVals)}, HICP[HICG]=${formatPyTuples(hicpVals)} (tuplas [total_events, revoked_events]).`,
      })
    } else {
      coverage_checks.push({
        check_id: 'hicg_vs_hicp_counts',
        status: 'nao_aplicavel',
        consistent: true,
        detail: 'Requer ao menos um artefato HICG e um artefato HICP/HIAB no conjunto.',
      })
    }

    if (hiatConsentCounts.length > 0) {
      const hicgInvVals = sortIntTuples(
        hicgSummaries.map(([, s]) => [s.total_events, s.active_scopes_count, s.distinct_versions]),
      )
      const hiatInvVals = sortIntTuples(hiatConsentCounts.map(([, t, a, v]) => [t, a, v]))
      const consistent =
        hicgInvVals.length === 1 &&
        hiatInvVals.length === 1 &&
        hicgInvVals[0].every((val, idx) => val === hiatInvVals[0][idx])
      if (!consistent) {
        globalErrors.push('Divergência entre contagens HICG e invariante HIAT consent_governance_active.')
      }
      coverage_checks.push({
        check_id: 'hicg_vs_hiat_consent_invariant',
        status: consistent ? 'conciliado' : 'divergente',
        consistent,
        detail: `HICG=${formatPyTuples(hicgInvVals)}, HIAT=${formatPyTuples(hiatInvVals)} (tuplas [total_events, active_scopes_count, distinct_versions]).`,
      })
    } else {
      coverage_checks.push({
        check_id: 'hicg_vs_hiat_consent_invariant',
        status: 'nao_aplicavel',
        consistent: true,
        detail: 'Requer ao menos um artefato HICG e um artefato HIAT/HIAB no conjunto.',
      })
    }
  }

  if (hisiSummaries.length > 0) {
    if (hicpHisiCounts.length > 0) {
      const hisiVals = sortIntTuples(hisiSummaries.map(([, s]) => [s.total_checks, s.tables_covered_count]))
      const hicpVals = sortIntTuples(hicpHisiCounts.map(([, chk, tbl]) => [chk, tbl]))
      const consistent =
        hisiVals.length === 1 &&
        hicpVals.length === 1 &&
        hisiVals[0][0] === hicpVals[0][0] &&
        hisiVals[0][1] === hicpVals[0][1]
      if (!consistent) {
        globalErrors.push('Divergência estrutural entre HISI (total_checks/tables_covered_count) e domínio HISI no HICP.')
      }
      coverage_checks.push({
        check_id: 'hisi_vs_hicp_counts',
        status: consistent ? 'conciliado' : 'divergente',
        consistent,
        detail: `HISI=${formatPyTuples(hisiVals)}, HICP[HISI]=${formatPyTuples(hicpVals)} (tuplas [total_checks, tables_covered_count]).`,
      })
    } else {
      coverage_checks.push({
        check_id: 'hisi_vs_hicp_counts',
        status: 'nao_aplicavel',
        consistent: true,
        detail: 'Requer ao menos um artefato HISI e um artefato HICP/HIAB no conjunto.',
      })
    }

    if (hiatStructuralCounts.length > 0) {
      const hisiInvVals = sortIntTuples(
        hisiSummaries.map(([, s]) => [s.tables_covered_count, s.total_checks, s.checks_ok, s.total_findings_count]),
      )
      const hiatInvVals = sortIntTuples(hiatStructuralCounts.map(([, tbl, tot, ok, fnd]) => [tbl, tot, ok, fnd]))
      const consistent =
        hisiInvVals.length === 1 &&
        hiatInvVals.length === 1 &&
        hisiInvVals[0].every((val, idx) => val === hiatInvVals[0][idx])
      if (!consistent) {
        globalErrors.push('Divergência entre contagens HISI e invariante HIAT structural_referential_integrity.')
      }
      coverage_checks.push({
        check_id: 'hisi_vs_hiat_structural_invariant',
        status: consistent ? 'conciliado' : 'divergente',
        consistent,
        detail: `HISI=${formatPyTuples(hisiInvVals)}, HIAT=${formatPyTuples(hiatInvVals)} (tuplas [tables_covered_count, total_checks, checks_ok, total_findings_count]).`,
      })
    } else {
      coverage_checks.push({
        check_id: 'hisi_vs_hiat_structural_invariant',
        status: 'nao_aplicavel',
        consistent: true,
        detail: 'Requer ao menos um artefato HISI e um artefato HIAT/HIAB no conjunto.',
      })
    }
  }

  // 3b. Cross-checks aditivos de auditorias determinísticas de catálogos (emitidos somente quando presentes)
  if (ontologyAuditSummaries.length > 0 && protocolAuditSummaries.length > 0) {
    const ontProtVals = sortIntTuples(
      ontologyAuditSummaries.map(([, s]) => [
        typeof s.unique_node_ids === 'number' ? Math.trunc(s.unique_node_ids) : -1,
        typeof s.total_indicators === 'number' ? Math.trunc(s.total_indicators) : -1,
      ]),
    )
    const protVals = sortIntTuples(
      protocolAuditSummaries.map(([, s]) => [
        typeof s.ontology_nodes_indexed === 'number' ? Math.trunc(s.ontology_nodes_indexed) : -1,
        typeof s.ontology_indicators_indexed === 'number' ? Math.trunc(s.ontology_indicators_indexed) : -1,
      ]),
    )
    const consistent =
      ontProtVals.length === 1 &&
      protVals.length === 1 &&
      ontProtVals[0][0] === protVals[0][0] &&
      ontProtVals[0][1] === protVals[0][1]
    if (!consistent) {
      globalErrors.push(
        'Divergência de contagem ontológica entre auditoria de integridade da ontologia e auditoria de protocolos/indicadores.',
      )
    }
    coverage_checks.push({
      check_id: 'ontology_vs_protocol_audit_counts',
      status: consistent ? 'conciliado' : 'divergente',
      consistent,
      detail: `Ontologia=${formatPyTuples(ontProtVals)}, Protocolos=${formatPyTuples(protVals)} (tuplas [unique_node_ids, total_indicators]).`,
    })
  }

  if (ontologyAuditSummaries.length > 0 && referenceAuditSummaries.length > 0) {
    const ontSrcVals = Array.from(
      new Set(
        ontologyAuditSummaries.map(([, s]) =>
          typeof s.total_sources === 'number' ? Math.trunc(s.total_sources) : -1,
        ),
      ),
    ).sort((a, b) => a - b)
    const refSrcVals = Array.from(
      new Set(
        referenceAuditSummaries.map(([, s]) =>
          typeof s.ontology_sources_total === 'number' ? Math.trunc(s.ontology_sources_total) : -1,
        ),
      ),
    ).sort((a, b) => a - b)
    const consistent =
      ontSrcVals.length === 1 && refSrcVals.length === 1 && ontSrcVals[0] === refSrcVals[0]
    if (!consistent) {
      globalErrors.push(
        'Divergência de contagem de fontes entre auditoria da ontologia e auditoria de referências científicas.',
      )
    }
    coverage_checks.push({
      check_id: 'ontology_vs_reference_audit_sources',
      status: consistent ? 'conciliado' : 'divergente',
      consistent,
      detail: `Ontologia=[${ontSrcVals.join(', ')}], Referências=[${refSrcVals.join(', ')}] (valores [total_sources]).`,
    })
  }

  if (ontologyAuditSummaries.length > 0 && auxiliaryAuditSummaries.length > 0) {
    const ontAuxVals = Array.from(
      new Set(
        ontologyAuditSummaries.map(([, s]) =>
          typeof s.unique_node_ids === 'number' ? Math.trunc(s.unique_node_ids) : -1,
        ),
      ),
    ).sort((a, b) => a - b)
    const auxNodeVals = Array.from(
      new Set(
        auxiliaryAuditSummaries.map(([, s]) =>
          typeof s.ontology_nodes_indexed === 'number' ? Math.trunc(s.ontology_nodes_indexed) : -1,
        ),
      ),
    ).sort((a, b) => a - b)
    const consistent =
      ontAuxVals.length === 1 && auxNodeVals.length === 1 && ontAuxVals[0] === auxNodeVals[0]
    if (!consistent) {
      globalErrors.push(
        'Divergência de contagem de nós entre auditoria da ontologia (unique_node_ids) e auditoria de catálogos auxiliares (ontology_nodes_indexed).',
      )
    }
    coverage_checks.push({
      check_id: 'ontology_vs_auxiliary_catalog_nodes',
      status: consistent ? 'conciliado' : 'divergente',
      consistent,
      detail: `Ontologia=[${ontAuxVals.join(', ')}], Auxiliares=[${auxNodeVals.join(', ')}] (valores [ontology_nodes_indexed]).`,
    })
  }

  if (ontologyAuditSummaries.length > 0 && operationalAuditSummaries.length > 0) {
    const ontOpVals = Array.from(
      new Set(
        ontologyAuditSummaries.map(([, s]) =>
          typeof s.unique_node_ids === 'number' ? Math.trunc(s.unique_node_ids) : -1,
        ),
      ),
    ).sort((a, b) => a - b)
    const opNodeVals = Array.from(
      new Set(
        operationalAuditSummaries.map(([, s]) =>
          typeof s.ontology_nodes_indexed === 'number' ? Math.trunc(s.ontology_nodes_indexed) : -1,
        ),
      ),
    ).sort((a, b) => a - b)
    const consistent =
      ontOpVals.length === 1 && ontOpVals.length === opNodeVals.length && ontOpVals[0] === opNodeVals[0]
    if (!consistent) {
      globalErrors.push(
        'Divergência de contagem de nós entre auditoria da ontologia (unique_node_ids) e auditoria de catálogos operacionais (ontology_nodes_indexed).',
      )
    }
    coverage_checks.push({
      check_id: 'ontology_vs_operational_catalog_nodes',
      status: consistent ? 'conciliado' : 'divergente',
      consistent,
      detail: `Ontologia=[${ontOpVals.join(', ')}], Catálogos Operacionais=[${opNodeVals.join(', ')}] (valores [unique_node_ids vs ontology_nodes_indexed]).`,
    })
  }

  if (ontologyAuditSummaries.length > 0 && hiacSummaries.length > 0) {
    const ontNodeVals = Array.from(
      new Set(
        ontologyAuditSummaries.map(([, s]) =>
          typeof s.unique_node_ids === 'number' ? Math.trunc(s.unique_node_ids) : -1,
        ),
      ),
    ).sort((a, b) => a - b)
    const hiacNodeVals = Array.from(
      new Set(
        hiacSummaries.map(([, s]) =>
          typeof s.total_atlas_nodes === 'number' ? Math.trunc(s.total_atlas_nodes) : -1,
        ),
      ),
    ).sort((a, b) => a - b)
    const consistent =
      ontNodeVals.length === 1 && hiacNodeVals.length === 1 && ontNodeVals[0] === hiacNodeVals[0]
    if (!consistent) {
      globalErrors.push(
        'Divergência de contagem de nós entre auditoria da ontologia (unique_node_ids) e mapa HIAC (total_atlas_nodes).',
      )
    }
    coverage_checks.push({
      check_id: 'ontology_audit_vs_hiac_nodes',
      status: consistent ? 'conciliado' : 'divergente',
      consistent,
      detail: `AuditoriaOntologia=[${ontNodeVals.join(', ')}], HIAC=[${hiacNodeVals.join(', ')}] (valores [total_atlas_nodes]).`,
    })
  }

  // 4. Custody ledger inclusion
  ledgerCanonicalSets.sort((a, b) => cmpAscii(a[0], b[0]))
  const nonLedgerArtifacts = artifactsOut.filter((a) => a.artifact_kind !== 'custody_ledger')
  let coveredCount = 0
  let missingCount = 0
  const inclusionItems: ProvenanceReconciliationCustodyItem[] = nonLedgerArtifacts.map((a) => {
    const matching = ledgerCanonicalSets
      .filter(([, hset]) => hset.has(a.canonical_sha256))
      .map(([lbl]) => lbl)
    const inLedger = matching.length > 0
    if (ledgerCanonicalSets.length > 0) {
      if (inLedger) {
        coveredCount += 1
      } else {
        missingCount += 1
        globalErrors.push(
          `Artefato '${a.artifact_label}' (${a.artifact_kind}) não encontrado em nenhum livro-razão HIAG fornecido.`,
        )
      }
    }
    return {
      artifact_label: a.artifact_label,
      artifact_kind: a.artifact_kind,
      canonical_sha256: a.canonical_sha256,
      in_ledger: inLedger,
      matching_ledgers: matching,
    }
  })

  const ledgersProvided = artifactsOut.filter((a) => a.artifact_kind === 'custody_ledger').length
  const allCovered = ledgersProvided === 0 || (missingCount === 0 && ledgerCanonicalSets.length === ledgersProvided)
  const custody_inclusion = {
    ledgers_provided: ledgersProvided,
    non_ledger_artifacts_total: nonLedgerArtifacts.length,
    covered_in_ledger: coveredCount,
    missing_from_ledger: missingCount,
    all_covered: allCovered,
    items: inclusionItems,
  }

  const totalArtifacts = artifactsOut.length
  const validArtifacts = artifactsOut.filter((a) => a.valid).length
  const invalidArtifacts = totalArtifacts - validArtifacts
  const reconciledAnchors = anchor_checks.filter((c) => c.status === 'conciliado').length
  const divergentAnchors = anchor_checks.filter((c) => c.status === 'divergente').length
  const singleSourceAnchors = anchor_checks.filter((c) => c.status === 'fonte_unica').length
  const absentAnchors = anchor_checks.filter((c) => c.status === 'ausente').length
  const divergentCoverage = coverage_checks.filter((c) => !c.consistent).length

  for (const a of artifactsOut) {
    if (!a.valid) {
      globalErrors.push(`Artefato inválido '${a.artifact_label}' (${a.artifact_kind}): ${a.errors.join('; ')}`)
    }
  }
  if (!allZeroPii) {
    globalErrors.push('Contrato zero-PII violado em ao menos um artefato do conjunto reconciliado.')
  }

  const reconciliationValid =
    invalidArtifacts === 0 &&
    divergentAnchors === 0 &&
    divergentCoverage === 0 &&
    allCovered &&
    allZeroPii &&
    globalErrors.length === 0

  const baseReport: Omit<ProvenanceReconciliationReport, 'reconciliation_sha256'> = {
    schema: PROVENANCE_RECONCILIATION_SCHEMA,
    version: PROVENANCE_RECONCILIATION_VERSION,
    hash_algorithm: 'sha256',
    canonicalization: 'rfc8785_sorted_keys_utf8',
    reconciliation_valid: reconciliationValid,
    abstention_statement: PROVENANCE_RECONCILIATION_ABSTENTION_TEXT,
    private_fields_excluded: [...RECONCILIATION_PRIVATE_FIELDS],
    summary: {
      total_artifacts: totalArtifacts,
      valid_artifacts: validArtifacts,
      invalid_artifacts: invalidArtifacts,
      reconciled_anchors: reconciledAnchors,
      divergent_anchors: divergentAnchors,
      single_source_anchors: singleSourceAnchors,
      absent_anchors: absentAnchors,
      coverage_checks_divergent: divergentCoverage,
      all_artifacts_valid: invalidArtifacts === 0,
      all_anchors_consistent: divergentAnchors === 0,
      all_coverage_checks_consistent: divergentCoverage === 0,
      all_zero_pii: allZeroPii,
      reconciliation_valid: reconciliationValid,
    },
    artifacts: artifactsOut,
    anchor_checks,
    coverage_checks,
    custody_inclusion,
    errors: Array.from(new Set(globalErrors)).sort(cmpAscii),
  }

  const reconciliation_sha256 = await computeProvenanceReconciliationSha256(baseReport)
  return { ...baseReport, reconciliation_sha256 }
}

export function buildPrintableProvenanceReconciliationHtml(
  report: ProvenanceReconciliationReport,
  sourceLabel: string,
): string {
  const esc = escapeArchivalHtml
  const statusLabel = report.reconciliation_valid ? 'CONCILIADO' : 'DIVERGENTE / INVÁLIDO'
  const s = report.summary
  const artRows = report.artifacts
    .map(
      (a) =>
        `<tr><td>${esc(a.artifact_label)}</td><td><code>${esc(a.artifact_kind)}</code></td>` +
        `<td><code>${esc(a.detected_schema)}</code></td>` +
        `<td class='${a.valid ? 'ok' : 'fail'}'>${a.valid ? 'OK' : 'FALHA'}</td>` +
        `<td><code>${esc(a.canonical_sha256)}</code></td></tr>`,
    )
    .join('')
  const anchorRows = report.anchor_checks
    .map(
      (c) =>
        `<tr><td><code>${esc(c.anchor_key)}</code></td><td>${c.sources_checked}</td>` +
        `<td class='${c.consistent ? 'ok' : 'fail'}'>${esc(c.status)}</td>` +
        `<td>${c.distinct_digests.map((d) => `<code>${esc(d)}</code>`).join('<br>') || '—'}</td></tr>`,
    )
    .join('')
  const covRows = report.coverage_checks
    .map(
      (c) =>
        `<tr><td><code>${esc(c.check_id)}</code></td>` +
        `<td class='${c.consistent ? 'ok' : 'fail'}'>${esc(c.status)}</td>` +
        `<td>${esc(c.detail)}</td></tr>`,
    )
    .join('')
  const ci = report.custody_inclusion
  const ciRows = ci.items
    .map(
      (item) =>
        `<tr><td>${esc(item.artifact_label)}</td><td><code>${esc(item.artifact_kind)}</code></td>` +
        `<td>${item.in_ledger ? `Sim (${esc(item.matching_ledgers.join(', '))})` : ci.ledgers_provided > 0 ? 'Não' : 'Sem livro-razão'}</td>` +
        `<td><code>${esc(item.canonical_sha256)}</code></td></tr>`,
    )
    .join('')
  const errHtml =
    report.errors.length > 0
      ? `<section><h2>Divergências e achados</h2><ul>${report.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></section>`
      : '<section><h2>Divergências e achados</h2><p>Nenhuma divergência detectada entre os artefatos.</p></section>'

  return (
    [
      '<!DOCTYPE html>',
      '<html lang="pt-BR">',
      '<head>',
      '<meta charset="utf-8">',
      '<title>HIRS Ultra — Reconciliação Determinística de Proveniência (HIRP)</title>',
      '<style>',
      'body{font-family:system-ui,-apple-system,sans-serif;max-width:1040px;margin:2rem auto;padding:0 1rem;color:#111827;line-height:1.5}',
      'h1,h2{color:#0f172a}table{width:100%;border-collapse:collapse;margin:1rem 0}',
      'th,td{border:1px solid #cbd5e1;padding:0.5rem;text-align:left;word-break:break-word}',
      'th{background:#f1f5f9}code{font-family:ui-monospace,monospace;font-size:0.88em}',
      '.ok{color:#065f46;font-weight:700}.fail{color:#991b1b;font-weight:700}',
      '</style>',
      '</head>',
      '<body>',
      '<h1>HIRS Ultra — Reconciliação Determinística de Proveniência e Cobertura (HIRP)</h1>',
      `<p><strong>Entradas:</strong> ${esc(sourceLabel)} | <strong>Estado:</strong> <span class='${report.reconciliation_valid ? 'ok' : 'fail'}'>${statusLabel}</span></p>`,
      `<p><strong>reconciliation_sha256:</strong> <code>${esc(report.reconciliation_sha256)}</code></p>`,
      `<p><strong>Abstenção científica explícita:</strong> ${esc(report.abstention_statement)}</p>`,
      `<p><strong>Resumo factual:</strong> ${s.valid_artifacts}/${s.total_artifacts} artefatos válidos | ${s.reconciled_anchors} âncoras conciliadas | ${s.divergent_anchors} âncoras divergentes | zero PII: ${s.all_zero_pii ? 'sim' : 'não'}.</p>`,
      '<section><h2>Artefatos auditados</h2><table><thead><tr><th>Artefato</th><th>Tipo</th><th>Esquema</th><th>Estado</th><th>SHA-256 canônico</th></tr></thead><tbody>' + artRows + '</tbody></table></section>',
      '<section><h2>Âncoras criptográficas cruzadas</h2><table><thead><tr><th>Âncora</th><th>Fontes</th><th>Estado</th><th>Digests observados</th></tr></thead><tbody>' + anchorRows + '</tbody></table></section>',
      '<section><h2>Checagens de cobertura e alinhamento estrutural</h2><table><thead><tr><th>Checagem</th><th>Estado</th><th>Detalhe factual</th></tr></thead><tbody>' + covRows + '</tbody></table></section>',
      `<section><h2>Inclusão na cadeia de custódia (HIAG)</h2><p>Livros-razão fornecidos: ${ci.ledgers_provided} | Cobertos: ${ci.covered_in_ledger} | Ausentes: ${ci.missing_from_ledger}</p><table><thead><tr><th>Artefato</th><th>Tipo</th><th>Presente na cadeia</th><th>SHA-256 canônico</th></tr></thead><tbody>${ciRows}</tbody></table></section>`,
      errHtml,
      '</body>',
      '</html>',
    ].join('\n') + '\n'
  )
}


export const CATALOG_AUDIT_SCHEMAS = [
  'hirs-ultra.analysis.ontology-integrity-audit/v1',
  'hirs-ultra.analysis.scientific-reference-audit/v1',
  'hirs-ultra.analysis.protocol-indicator-audit/v1',
  'hirs-ultra.analysis.auxiliary-catalog-audit/v1',
  'hirs-ultra.analysis.operational-catalogs-audit/v1',
  'hirs-ultra.analysis.catalog-governance-summary/v1',
  'hirs-ultra.catalog.unified-matrix-summary/v1',
  'hirs-ultra.catalog.unified-matrix-summary/v2',
  'hirs-ultra.catalog.unified-matrix-summary/v3',
  'hirs-ultra.catalog.curriculum-matrix/v1',
] as const

export type CatalogAuditSchema = (typeof CATALOG_AUDIT_SCHEMAS)[number]

export interface CatalogGovernanceAuditRef {
  artifact_kind: string
  schema: string
  audit_sha256: string
  verification_valid: boolean
  structural_integrity_valid: boolean
  structural_errors_count: number
}

export interface CatalogGovernanceCrossCheckRef {
  check_id: string
  status: string
  consistent: boolean
  detail: string
}

export interface CatalogGovernanceVerificationDetails {
  custody_ledger_sha256: string
  reconciliation_sha256: string
  governance_valid: boolean
  audits: CatalogGovernanceAuditRef[]
  cross_checks: CatalogGovernanceCrossCheckRef[]
}

export interface UnifiedMatrixComponentRef {
  matrix_id: string
  schema: string
  matrix_sha256: string
  total_items: number
  total_families: number | null
}

export interface UnifiedMatrixVerificationDetails {
  matrices: UnifiedMatrixComponentRef[]
  ontology_nodes_in_crosswalk: number
  nodes_with_protocol_and_skae: number
  summary_schema: string
  curriculum_matrix_counts?: Record<string, number>
  curriculum_ontology_crosswalk_counts?: Record<string, number>
  unlinked_entries_status?: string
}

export interface CurriculumMatrixVerificationDetails {
  entries_total: number
  curriculum_entries: number
  questionnaire_items: number
  curation_candidates: number
  entries_with_declared_links: number
  entries_without_declared_links: number
  resolved_references: number
  unresolved_references: number
}

export interface LocalCatalogAuditVerification {
  schema: 'hirs-ultra.analysis.catalog-audit-verification/v1'
  version: '1.0.0'
  source_label: string
  detected_schema: string
  catalog_audit_valid: boolean
  hash_match: boolean
  declared_audit_sha256: string
  recomputed_audit_sha256: string
  structural_integrity_valid: boolean
  structural_errors_count: number
  abstention_present: boolean
  privacy_hygiene_ok: boolean
  private_fields_excluded: string[]
  abstention_statement: string
  summary_entries: Array<{ key: string; value: string }>
  governance_details?: CatalogGovernanceVerificationDetails
  unified_matrix_details?: UnifiedMatrixVerificationDetails
  curriculum_matrix_details?: CurriculumMatrixVerificationDetails
  errors: string[]
  verification_sha256: string
}

function isSha256Hex64(val: unknown): val is string {
  return typeof val === 'string' && /^[a-f0-9]{64}$/i.test(val.trim())
}

export async function verifyCatalogAuditOffline(
  raw: unknown,
  sourceLabel: string,
): Promise<LocalCatalogAuditVerification> {
  const root = asRecord(raw, sourceLabel)
  const detectedSchema = typeof root.schema === 'string' ? root.schema.trim() : ''
  if (!CATALOG_AUDIT_SCHEMAS.includes(detectedSchema as CatalogAuditSchema)) {
    throw new Error(
      `Esquema de auditoria de catálogo não suportado: '${detectedSchema}'. Esperado ontology-integrity-audit/v1, scientific-reference-audit/v1, protocol-indicator-audit/v1, auxiliary-catalog-audit/v1, operational-catalogs-audit/v1, catalog-governance-summary/v1, unified-matrix-summary/v1, unified-matrix-summary/v2, unified-matrix-summary/v3 ou curriculum-matrix/v1.`,
    )
  }
  const isGovSummary = detectedSchema === CATALOG_GOVERNANCE_SUMMARY_SCHEMA
  const isUnifiedMatrixV2 = detectedSchema === UNIFIED_MATRIX_SUMMARY_SCHEMA_V2
  const isUnifiedMatrixV3 = detectedSchema === UNIFIED_MATRIX_SUMMARY_SCHEMA_V3
  const isUnifiedMatrix =
    detectedSchema === UNIFIED_MATRIX_SUMMARY_SCHEMA || isUnifiedMatrixV2 || isUnifiedMatrixV3
  const isCurriculumMatrix = detectedSchema === CURRICULUM_MATRIX_SCHEMA
  const hashField = isCurriculumMatrix
    ? 'matrix_sha256'
    : isGovSummary || isUnifiedMatrix
      ? 'summary_sha256'
      : 'audit_sha256'
  const declaredSha = typeof root[hashField] === 'string' ? (root[hashField] as string).trim() : ''
  if (!isSha256Hex64(declaredSha)) {
    throw new Error(`Campo '${hashField}' ausente ou inválido na auditoria de catálogo.`)
  }

  const payloadWithoutHash: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(root)) {
    if (k !== hashField) payloadWithoutHash[k] = v
  }
  const recomputedSha = await sha256HexUtf8(sortJsonKeysDeep(payloadWithoutHash))
  const hashMatch = recomputedSha === declaredSha

  const abstention = typeof root.abstention_statement === 'string' ? root.abstention_statement.trim() : ''
  const abstentionPresent = abstention.length > 0
  const forbiddenPiiKeys = new Set(['personal_entries.narrative', 'personal_profile.alias'])
  const hasForbiddenPiiKey = (val: unknown): boolean => {
    if (Array.isArray(val)) return val.some(hasForbiddenPiiKey)
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (forbiddenPiiKeys.has(k) || hasForbiddenPiiKey(v)) return true
      }
    }
    return false
  }
  const noPiiKeys = !hasForbiddenPiiKey(root)
  const privRaw = Array.isArray(root.private_fields_excluded)
    ? root.private_fields_excluded.filter((v): v is string => typeof v === 'string')
    : []
  const privacyOk =
    detectedSchema === ONTOLOGY_INTEGRITY_AUDIT_SCHEMA && root.private_fields_excluded === undefined
      ? noPiiKeys
      : noPiiKeys &&
        privRaw.includes('personal_entries.narrative') &&
        privRaw.includes('personal_profile.alias')

  const summaryObj =
    root.summary && typeof root.summary === 'object' && !Array.isArray(root.summary)
      ? (root.summary as Record<string, unknown>)
      : {}

  const summaryEntries = Object.keys(summaryObj)
    .sort()
    .map((k) => {
      const v = summaryObj[k]
      // Objetos de contagens declaradas (ex.: curriculum_matrix_counts do resumo v2) são exibidos como JSON canônico.
      const value = v && typeof v === 'object' ? JSON.stringify(sortJsonKeysDeep(v)) : String(v)
      return { key: k, value }
    })

  const errors: string[] = []
  if (!hashMatch) {
    errors.push(
      `Digest ${hashField} divergente: declarado='${declaredSha}', recalculado='${recomputedSha}'.`,
    )
  }
  if (!abstentionPresent) errors.push('Declaração de abstenção científica ausente.')
  if (!privacyOk) {
    errors.push('Exclusão declarada de campos privados (narrative/alias) ausente ou incompleta.')
  }

  let structuralValid = Boolean(summaryObj.structural_integrity_valid)
  let structuralErrorsCount =
    typeof summaryObj.structural_errors_count === 'number' ? summaryObj.structural_errors_count : 0
  let governanceStructureOk = true
  let governanceDetails: CatalogGovernanceVerificationDetails | undefined
  let unifiedMatrixDetails: UnifiedMatrixVerificationDetails | undefined
  let curriculumMatrixDetails: CurriculumMatrixVerificationDetails | undefined

  if (isGovSummary) {
    structuralValid = Boolean(summaryObj.governance_valid)
    structuralErrorsCount = Array.isArray(root.errors) ? root.errors.length : 0
    const custodySha = typeof root.custody_ledger_sha256 === 'string' ? root.custody_ledger_sha256.trim() : ''
    const recSha = typeof root.reconciliation_sha256 === 'string' ? root.reconciliation_sha256.trim() : ''
    if (!isSha256Hex64(custodySha)) {
      governanceStructureOk = false
      errors.push("Campo 'custody_ledger_sha256' ausente ou inválido no resumo de governança.")
    }
    if (!isSha256Hex64(recSha)) {
      governanceStructureOk = false
      errors.push("Campo 'reconciliation_sha256' ausente ou inválido no resumo de governança.")
    }
    const auditsOut: CatalogGovernanceAuditRef[] = []
    if (!Array.isArray(root.audits) || root.audits.length === 0) {
      governanceStructureOk = false
      errors.push("Lista 'audits' ausente ou vazia no resumo de governança.")
    } else {
      root.audits.forEach((entry, idx) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
          governanceStructureOk = false
          errors.push(`Entrada audits[${idx}] com 'audit_sha256' inválido no resumo de governança.`)
          return
        }
        const rec = entry as Record<string, unknown>
        const asha = typeof rec.audit_sha256 === 'string' ? rec.audit_sha256.trim() : ''
        if (!isSha256Hex64(asha)) {
          governanceStructureOk = false
          errors.push(`Entrada audits[${idx}] com 'audit_sha256' inválido no resumo de governança.`)
        }
        auditsOut.push({
          artifact_kind: String(rec.artifact_kind ?? ''),
          schema: String(rec.schema ?? ''),
          audit_sha256: asha,
          verification_valid: Boolean(rec.verification_valid),
          structural_integrity_valid: Boolean(rec.structural_integrity_valid),
          structural_errors_count:
            typeof rec.structural_errors_count === 'number' ? rec.structural_errors_count : 0,
        })
      })
    }
    const crossOut: CatalogGovernanceCrossCheckRef[] = []
    if (!Array.isArray(root.cross_checks)) {
      governanceStructureOk = false
      errors.push("Lista 'cross_checks' ausente no resumo de governança.")
    } else {
      for (const item of root.cross_checks) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          const c = item as Record<string, unknown>
          crossOut.push({
            check_id: String(c.check_id ?? ''),
            status: String(c.status ?? ''),
            consistent: Boolean(c.consistent),
            detail: String(c.detail ?? ''),
          })
        }
      }
    }
    governanceDetails = {
      custody_ledger_sha256: custodySha,
      reconciliation_sha256: recSha,
      governance_valid: Boolean(summaryObj.governance_valid),
      audits: auditsOut,
      cross_checks: crossOut,
    }
  } else if (isUnifiedMatrix) {
    const matricesOut: UnifiedMatrixComponentRef[] = []
    if (!Array.isArray(root.matrices) || root.matrices.length === 0) {
      governanceStructureOk = false
      errors.push("Lista 'matrices' ausente ou vazia no resumo unificado de matrizes.")
    } else {
      root.matrices.forEach((entry, idx) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
          governanceStructureOk = false
          errors.push(`Entrada matrices[${idx}] inválida no resumo unificado.`)
          return
        }
        const rec = entry as Record<string, unknown>
        const msha = typeof rec.matrix_sha256 === 'string' ? rec.matrix_sha256.trim() : ''
        if (!isSha256Hex64(msha)) {
          governanceStructureOk = false
          errors.push(`Entrada matrices[${idx}] com 'matrix_sha256' inválido no resumo unificado.`)
        }
        matricesOut.push({
          matrix_id: String(rec.matrix_id ?? ''),
          schema: String(rec.schema ?? ''),
          matrix_sha256: msha,
          total_items: typeof rec.total_items === 'number' ? rec.total_items : 0,
          total_families: typeof rec.total_families === 'number' ? rec.total_families : null,
        })
      })
    }
    let curriculumComponentSha = ''
    if (isUnifiedMatrixV2 || isUnifiedMatrixV3) {
      const expectedVersion = isUnifiedMatrixV3 ? '3.0.0' : '2.0.0'
      const verLabel = isUnifiedMatrixV3 ? 'v3' : 'v2'
      if (root.version !== expectedVersion) {
        governanceStructureOk = false
        errors.push(
          "Versão inesperada para unified-matrix-summary/" + verLabel + ": '" + String(root.version ?? '') + "'.",
        )
      }
      const curriculumRefs = root.matrices && Array.isArray(root.matrices)
        ? root.matrices.filter(
            (m) =>
              m && typeof m === 'object' && !Array.isArray(m) &&
              (m as Record<string, unknown>).matrix_id === CURRICULUM_COMPONENT_MATRIX_ID,
          ) as Array<Record<string, unknown>>
        : []
      if (curriculumRefs.length !== 1) {
        governanceStructureOk = false
        errors.push(
          `Resumo ${verLabel} deve referenciar exatamente 1 matriz componente '${CURRICULUM_COMPONENT_MATRIX_ID}'.`,
        )
      } else if (curriculumRefs[0].schema !== CURRICULUM_MATRIX_SCHEMA) {
        governanceStructureOk = false
        errors.push(
          `Matriz componente '${CURRICULUM_COMPONENT_MATRIX_ID}' com esquema inesperado: '${String(curriculumRefs[0].schema ?? '')}'.`,
        )
      } else if (typeof curriculumRefs[0].matrix_sha256 === 'string') {
        curriculumComponentSha = curriculumRefs[0].matrix_sha256.trim()
      }
    }
    let unlinkedEntriesStatus: string | undefined
    if (isUnifiedMatrixV3) {
      const cocRaw = root.curriculum_ontology_crosswalk
      if (!cocRaw || typeof cocRaw !== 'object' || Array.isArray(cocRaw)) {
        governanceStructureOk = false
        errors.push("Objeto 'curriculum_ontology_crosswalk' ausente ou inválido no resumo v3.")
      } else {
        const coc = cocRaw as Record<string, unknown>
        if (typeof coc.linkage_policy !== 'string' || !coc.linkage_policy.trim()) {
          governanceStructureOk = false
          errors.push("Política 'linkage_policy' ausente em 'curriculum_ontology_crosswalk'.")
        }
        if (coc.source_matrix_id !== CURRICULUM_COMPONENT_MATRIX_ID) {
          governanceStructureOk = false
          errors.push(
            `Campo 'source_matrix_id' inesperado em 'curriculum_ontology_crosswalk': '${String(coc.source_matrix_id ?? '')}'.`,
          )
        }
        if (coc.source_matrix_schema !== CURRICULUM_MATRIX_SCHEMA) {
          governanceStructureOk = false
          errors.push(
            `Campo 'source_matrix_schema' inesperado em 'curriculum_ontology_crosswalk': '${String(coc.source_matrix_schema ?? '')}'.`,
          )
        }
        const srcSha = typeof coc.source_matrix_sha256 === 'string' ? coc.source_matrix_sha256.trim() : ''
        if (!isSha256Hex64(srcSha)) {
          governanceStructureOk = false
          errors.push("Digest 'source_matrix_sha256' inválido em 'curriculum_ontology_crosswalk'.")
        } else if (curriculumComponentSha && srcSha !== curriculumComponentSha) {
          governanceStructureOk = false
          errors.push("Digest 'source_matrix_sha256' em 'curriculum_ontology_crosswalk' difere da matriz componente.")
        }
        if (!coc.summary || typeof coc.summary !== 'object' || Array.isArray(coc.summary)) {
          governanceStructureOk = false
          errors.push("Objeto 'summary' ausente em 'curriculum_ontology_crosswalk'.")
        }
        if (!Array.isArray(coc.nodes)) {
          governanceStructureOk = false
          errors.push("Lista 'nodes' ausente em 'curriculum_ontology_crosswalk'.")
        }
        const cocEntries = coc.entries
        if (!Array.isArray(cocEntries)) {
          governanceStructureOk = false
          errors.push("Lista 'entries' ausente em 'curriculum_ontology_crosswalk'.")
        }
        const unlinkedRaw = coc.unlinked_entries
        if (
          !unlinkedRaw ||
          typeof unlinkedRaw !== 'object' ||
          Array.isArray(unlinkedRaw) ||
          (unlinkedRaw as Record<string, unknown>).status !== UNIFIED_UNLINKED_STATUS ||
          !Array.isArray((unlinkedRaw as Record<string, unknown>).entries)
        ) {
          governanceStructureOk = false
          errors.push(
            `Objeto 'unlinked_entries' inválido em 'curriculum_ontology_crosswalk' (esperado status='${UNIFIED_UNLINKED_STATUS}' e lista 'entries').`,
          )
        } else {
          unlinkedEntriesStatus = UNIFIED_UNLINKED_STATUS
          if (Array.isArray(cocEntries)) {
            const byId = new Map<string, Record<string, unknown>>()
            for (const entryItem of cocEntries) {
              if (entryItem && typeof entryItem === 'object' && !Array.isArray(entryItem)) {
                const rec = entryItem as Record<string, unknown>
                if (typeof rec.entry === 'string' && rec.entry) byId.set(rec.entry, rec)
              }
            }
            for (const uid of (unlinkedRaw as Record<string, unknown>).entries as unknown[]) {
              const rec = byId.get(String(uid))
              if (!rec) {
                governanceStructureOk = false
                errors.push(`Entrada sem vínculo '${String(uid)}' ausente em 'curriculum_ontology_crosswalk.entries'.`)
              } else if (
                rec.link_status !== UNIFIED_UNLINKED_STATUS ||
                rec.ontology_link_status !== UNIFIED_UNLINKED_STATUS ||
                rec.ontology_node_ids !== UNIFIED_UNLINKED_STATUS
              ) {
                governanceStructureOk = false
                errors.push(
                  `Entrada sem vínculo '${String(uid)}' deve permanecer marcada como '${UNIFIED_UNLINKED_STATUS}' sem inferência.`,
                )
              }
            }
          }
        }
      }
    }
    const curriculumCountsRaw = summaryObj.curriculum_matrix_counts
    const curriculumCounts =
      (isUnifiedMatrixV2 || isUnifiedMatrixV3) &&
      curriculumCountsRaw &&
      typeof curriculumCountsRaw === 'object' &&
      !Array.isArray(curriculumCountsRaw)
        ? Object.fromEntries(
            Object.entries(curriculumCountsRaw as Record<string, unknown>).filter(
              (pair): pair is [string, number] => typeof pair[1] === 'number',
            ),
          )
        : undefined
    const crosswalkCountsRaw = summaryObj.curriculum_ontology_crosswalk_counts
    const crosswalkCounts =
      isUnifiedMatrixV3 &&
      crosswalkCountsRaw &&
      typeof crosswalkCountsRaw === 'object' &&
      !Array.isArray(crosswalkCountsRaw)
        ? Object.fromEntries(
            Object.entries(crosswalkCountsRaw as Record<string, unknown>).filter(
              (pair): pair is [string, number] => typeof pair[1] === 'number',
            ),
          )
        : undefined
    unifiedMatrixDetails = {
      matrices: matricesOut,
      summary_schema: detectedSchema,
      ...(curriculumCounts ? { curriculum_matrix_counts: curriculumCounts } : {}),
      ...(crosswalkCounts ? { curriculum_ontology_crosswalk_counts: crosswalkCounts } : {}),
      ...(unlinkedEntriesStatus ? { unlinked_entries_status: unlinkedEntriesStatus } : {}),
      ontology_nodes_in_crosswalk:
        typeof summaryObj.ontology_nodes_in_crosswalk === 'number' ? summaryObj.ontology_nodes_in_crosswalk : 0,
      nodes_with_protocol_and_skae:
        typeof summaryObj.nodes_with_protocol_and_skae === 'number' ? summaryObj.nodes_with_protocol_and_skae : 0,
    }
  }

  if (isCurriculumMatrix) {
    const structureErrors: string[] = []
    if (root.version !== '1.0.0') {
      structureErrors.push("Versão inesperada na matriz de currículo: '" + String(root.version ?? '') + "'.")
    }
    if (!Array.isArray(root.entries)) structureErrors.push("Lista 'entries' ausente ou inválida na matriz de currículo.")
    if (!root.summary || typeof root.summary !== 'object' || Array.isArray(root.summary)) {
      structureErrors.push("Objeto 'summary' ausente ou inválido na matriz de currículo.")
    }
    if (structureErrors.length > 0) {
      governanceStructureOk = false
      errors.push(...structureErrors)
    }
    structuralValid = structureErrors.length === 0
    structuralErrorsCount = structureErrors.length
    const count = (key: string) => (typeof summaryObj[key] === 'number' ? (summaryObj[key] as number) : 0)
    curriculumMatrixDetails = {
      entries_total: count('entries_total'),
      curriculum_entries: count('curriculum_entries'),
      questionnaire_items: count('questionnaire_items'),
      curation_candidates: count('curation_candidates'),
      entries_with_declared_links: count('entries_with_declared_links'),
      entries_without_declared_links: count('entries_without_declared_links'),
      resolved_references: count('resolved_references'),
      unresolved_references: count('unresolved_references'),
    }
  }

  const baseResult = {
    schema: 'hirs-ultra.analysis.catalog-audit-verification/v1' as const,
    version: '1.0.0' as const,
    detected_schema: detectedSchema,
    catalog_audit_valid: hashMatch && abstentionPresent && privacyOk && governanceStructureOk,
    hash_match: hashMatch,
    declared_audit_sha256: declaredSha,
    recomputed_audit_sha256: recomputedSha,
    structural_integrity_valid: structuralValid,
    structural_errors_count: structuralErrorsCount,
    abstention_present: abstentionPresent,
    privacy_hygiene_ok: privacyOk,
    private_fields_excluded: ['personal_entries.narrative', 'personal_profile.alias'],
    abstention_statement:
      'Verificação criptográfica offline (SHA-256 canônico RFC 8785) de auditoria determinística de catálogo. Estritamente descritiva; não gera escores, rankings ou inferência clínica.',
    errors,
  }
  const verificationSha = await sha256HexUtf8(sortJsonKeysDeep(baseResult))
  return {
    ...baseResult,
    source_label: sourceLabel,
    summary_entries: summaryEntries,
    ...(governanceDetails ? { governance_details: governanceDetails } : {}),
    ...(unifiedMatrixDetails ? { unified_matrix_details: unifiedMatrixDetails } : {}),
    ...(curriculumMatrixDetails ? { curriculum_matrix_details: curriculumMatrixDetails } : {}),
    verification_sha256: verificationSha,
  }
}

export function buildCatalogAuditVerificationCsv(
  result: LocalCatalogAuditVerification,
): string {
  const csvEsc = (v: string) => `"${v.replaceAll('"', '""')}"`
  const lines: string[] = ['section,key,value']
  lines.push(['meta', 'source_label', result.source_label].map(csvEsc).join(','))
  lines.push(['meta', 'detected_schema', result.detected_schema].map(csvEsc).join(','))
  lines.push(['meta', 'catalog_audit_valid', String(result.catalog_audit_valid)].map(csvEsc).join(','))
  lines.push(['meta', 'hash_match', String(result.hash_match)].map(csvEsc).join(','))
  lines.push(['meta', 'declared_audit_sha256', result.declared_audit_sha256].map(csvEsc).join(','))
  lines.push(['meta', 'recomputed_audit_sha256', result.recomputed_audit_sha256].map(csvEsc).join(','))
  lines.push(['meta', 'structural_integrity_valid', String(result.structural_integrity_valid)].map(csvEsc).join(','))
  lines.push(['meta', 'structural_errors_count', String(result.structural_errors_count)].map(csvEsc).join(','))
  lines.push(['meta', 'privacy_hygiene_ok', String(result.privacy_hygiene_ok)].map(csvEsc).join(','))
  for (const e of result.summary_entries) {
    lines.push(['summary', e.key, e.value].map(csvEsc).join(','))
  }
  if (result.governance_details) {
    lines.push(['governance', 'custody_ledger_sha256', result.governance_details.custody_ledger_sha256].map(csvEsc).join(','))
    lines.push(['governance', 'reconciliation_sha256', result.governance_details.reconciliation_sha256].map(csvEsc).join(','))
    for (const a of result.governance_details.audits) {
      lines.push(['governance_audit', a.artifact_kind, `${a.schema} | ${a.audit_sha256} | valid=${a.verification_valid}`].map(csvEsc).join(','))
    }
    for (const c of result.governance_details.cross_checks) {
      lines.push(['governance_cross_check', c.check_id, `${c.status} | ${c.detail}`].map(csvEsc).join(','))
    }
  }
  if (result.curriculum_matrix_details) {
    for (const [k, v] of Object.entries(result.curriculum_matrix_details)) {
      lines.push(['curriculum_matrix', k, String(v)].map(csvEsc).join(','))
    }
  }
  if (result.unified_matrix_details) {
    for (const m of result.unified_matrix_details.matrices) {
      lines.push(['unified_matrix', m.matrix_id, `${m.schema} | ${m.matrix_sha256} | items=${m.total_items} | families=${m.total_families ?? 'não declarado'}`].map(csvEsc).join(','))
    }
  }
  return lines.join('\n') + '\n'
}

export function buildPrintableCatalogAuditVerificationHtml(
  result: LocalCatalogAuditVerification,
): string {
  const esc = (s: string) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  const statusLabel = result.catalog_audit_valid ? 'VÁLIDO (WebCrypto OK)' : 'INVÁLIDO / ADULTERADO'
  const rows = result.summary_entries
    .map((e) => `<tr><td><code>${esc(e.key)}</code></td><td>${esc(e.value)}</td></tr>`)
    .join('')
  const errs =
    result.errors.length > 0
      ? result.errors.map((e) => `<li>${esc(e)}</li>`).join('')
      : '<li>Nenhuma divergência detectada.</li>'
  const govBlocks: string[] = []
  if (result.unified_matrix_details) {
    const uRows = result.unified_matrix_details.matrices
      .map(
        (m) =>
          `<tr><td><code>${esc(m.matrix_id)}</code></td><td><code>${esc(m.schema)}</code></td><td>${m.total_items}</td><td>${m.total_families ?? 'não declarado'}</td><td><code>${esc(m.matrix_sha256)}</code></td></tr>`,
      )
      .join('')
    govBlocks.push(
      `<h2>Matrizes componentes (${esc(result.unified_matrix_details.summary_schema || 'unified-matrix-summary/v1')})</h2>`,
      `<table><thead><tr><th>Matriz</th><th>Esquema</th><th>Itens</th><th>Famílias</th><th>SHA-256</th></tr></thead><tbody>${uRows}</tbody></table>`,
    )
  }
  if (result.governance_details) {
    const g = result.governance_details
    const auditRows = g.audits
      .map(
        (a) =>
          `<tr><td><code>${esc(a.artifact_kind)}</code></td><td><code>${esc(a.schema)}</code></td><td><code>${esc(a.audit_sha256)}</code></td><td>${a.verification_valid && a.structural_integrity_valid ? 'Íntegro' : 'Divergente'}</td></tr>`,
      )
      .join('')
    const checkRows = g.cross_checks
      .map(
        (c) =>
          `<tr><td><code>${esc(c.check_id)}</code></td><td>${esc(c.status)}</td><td>${esc(c.detail)}</td></tr>`,
      )
      .join('')
    govBlocks.push(
      '<h2>Âncoras do resumo composto de governança</h2>',
      '<div class="box">',
      `<p><strong>Cadeia HIAG (SHA-256):</strong> <code>${esc(g.custody_ledger_sha256)}</code></p>`,
      `<p><strong>Reconciliação HIRP (SHA-256):</strong> <code>${esc(g.reconciliation_sha256)}</code></p>`,
      '</div>',
      '<h2>Auditorias componentes verificadas</h2>',
      `<table><thead><tr><th>Tipo</th><th>Esquema</th><th>SHA-256</th><th>Estado</th></tr></thead><tbody>${auditRows}</tbody></table>`,
      '<h2>Checagens cruzadas HIRP</h2>',
      `<table><thead><tr><th>Checagem</th><th>Estado</th><th>Detalhe</th></tr></thead><tbody>${checkRows}</tbody></table>`,
    )
  }
  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>Verificação Offline de Auditoria de Catálogo — HIRS Ultra</title>',
    '<style>',
    'body { font-family: system-ui, -apple-system, sans-serif; margin: 1.5rem; color: #1b2430; background: #fff; line-height: 1.5; }',
    '.box { border: 1px solid #d9e2ec; border-radius: 8px; padding: 1rem; margin: 1rem 0; background: #f8fafc; }',
    '.ok { color: #166534; font-weight: 600; } .fail { color: #991b1b; font-weight: 600; }',
    'table { border-collapse: collapse; width: 100%; margin: 0.75rem 0; font-size: 0.92rem; }',
    'th, td { border: 1px solid #d9e2ec; padding: 0.45rem 0.6rem; text-align: left; word-break: break-word; }',
    'th { background: #f0f4f8; } code { font-family: ui-monospace, monospace; font-size: 0.88em; word-break: break-all; }',
    '</style>',
    '</head>',
    '<body>',
    '<h1>Verificação Offline de Auditoria de Catálogo (HIRS Ultra)</h1>',
    '<div class="box">',
    `<p><strong>Arquivo:</strong> <code>${esc(result.source_label)}</code></p>`,
    `<p><strong>Esquema auditado:</strong> <code>${esc(result.detected_schema)}</code></p>`,
    `<p><strong>Estado criptográfico:</strong> <span class="${result.catalog_audit_valid ? 'ok' : 'fail'}">${statusLabel}</span></p>`,
    `<p><strong>SHA-256 declarado:</strong> <code>${esc(result.declared_audit_sha256)}</code></p>`,
    `<p><strong>SHA-256 recalculado:</strong> <code>${esc(result.recomputed_audit_sha256)}</code></p>`,
    `<p><strong>Abstenção:</strong> ${esc(result.abstention_statement)}</p>`,
    '</div>',
    '<h2>Resumo descritivo</h2>',
    `<table><thead><tr><th>Chave</th><th>Valor</th></tr></thead><tbody>${rows}</tbody></table>`,
    ...govBlocks,
    `<h2>Observações</h2><ul>${errs}</ul>`,
    '</body>',
    '</html>',
  ].join('\n') + '\n'
}
