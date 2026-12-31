import type { Activity, Level } from './assessment'

export const planningMethods = { reflexao: 'Autorreflexão', observacao: 'Observação descritiva', estudo: 'Estudo de métodos e fontes' }
export type PlanningMethod = keyof typeof planningMethods

type CoverageCounts = { catalogued: number; operationalized: number; with_activity: number; with_experiment: number; with_automated_experiment: number; documented_psychometrics: number }

export interface Foundation {
  app_version: string
  protocol: { version: string; text: string }
  personal_research: {
    version: string; text: string; max_bytes: number
    assessment_import_consent_version: string
    activities: { id: string; version: string; category: string; name: string; prompt: string }[]
  }
  digital_consent: { version: string; text: string; max_bytes: number }
  registry: {
    instruments: CatalogEntry[]
    development_fixtures: CatalogEntry[]
  }
  tpae: {
    source: string
    stages: { id: string; label: string }[]
    examples: { id: string; edition: string; reason: string }[]
    pilot_requirements: string[]
  }
  scientific_coverage: {
    version: string; ontology_release: string; labels: Record<string, string>
    method_coverage: {
      all: Record<string, number>
      macros: Record<string, Record<string, number>>
      multi_method_targets?: { all: number; macros: Record<string, number> }
    }
    all: Record<string, CoverageCounts>
    macros: Record<string, Record<string, CoverageCounts>>
  }
  ontology: {
    release: string
    nodes: { id: string; version: number; kind: string; label: string; status: string; definition?: string; operationalization?: string }[]
    relations: { predicate: string; from: { id: string; version: number }; to: { id: string; version: number } }[]
  }
  skae: {
    version: string
    candidates: DiscoveryCandidate[]
  }
  skae_expansion: { version: string; candidates: DiscoveryCandidate[] }
  skae_ota: { version: string; candidates: DiscoveryCandidate[] }
  skae_lineage?: SkaeLineage
  modules: { id: string; name: string; stage: 'inicial' | 'previsto'; scope: string }[]
  curriculum: { name: string; practice: string; exercise?: string; deliverable?: string }[]
  reading: { title: string; url: string; purpose: string }[]
  hmaa_library: { levels: Level[]; protocols: Activity[] }
}

export function latestOntologyNodes(nodes: Foundation['ontology']['nodes']) {
  const latest = new Map<string, Foundation['ontology']['nodes'][number]>()
  for (const node of nodes) {
    const previous = latest.get(node.id)
    if (!previous || node.version > previous.version) latest.set(node.id, node)
  }
  return latest
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export interface SkaeLineageIdentity {
  label: string
  source: string
}

export interface SkaeLineageRecord {
  canonical_id: string
  relation: string
  source: string
  note?: string
}

export interface SkaeLineage {
  version: string
  identities: Record<string, SkaeLineageIdentity>
  records: Record<string, SkaeLineageRecord>
}

export interface DiscoveryCandidate {
  id: string
  title: string
  source: string
  construct_ids: string[]
  language?: string
  evidence?: string
  status?: string
  publication_year?: number
  kind: 'instrumento' | 'versao' | 'familia'
}

export interface CatalogEntry {
  id: string
  name: string
  version: string
  edition?: string
  source: string
  construct_ids?: string[]
  license: string
  language: string
  administration: { status: string; restrictions: string }
  brazilian_validation: { evidence: string[] }
  satepsi: { status: string }
  scoring: { method: string | null; uncertainty: string }
}

export interface Questionnaire {
  id: string
  version: string
  instruction: string
  items: {
    id: string
    shapes: ('circulo' | 'triangulo')[]
    options: number[]
  }[]
}

export interface Report {
  id: string
  fixture_version: string
  scoring_version: string
  protocol_version: string
  recorded_at: string
  context: string
  answers: { item_id: string; value: number }[]
  item_results: { item_id: string; submitted: number; expected: number; correct: boolean }[] | null
  exact_count: number
  item_count: number
  source: string
  uncertainty: string
}

export interface Session {
  consent_active: boolean
  runs: Report[]
}

export function isAbortError(error: unknown): boolean {
  return (
    (typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  )
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError')
  }
  const response = await fetch('/api' + path, options)
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('hirs-session-ended'))
    const details: { error?: string } = await response.json().catch(() => ({}))
    throw new ApiError(details.error ?? 'Falha ao acessar o laboratório local.', response.status)
  }
  return response.status === 204 ? undefined as T : response.json()
}

export function send<T>(path: string, body: object | string): Promise<T> {
  return api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}
