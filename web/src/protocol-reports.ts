// Utilitários determinísticos para fatias descritivas da Biblioteca de Protocolos
// e relatórios estruturados de Avaliações Modulares (HMAA), com digest SHA-256 WebCrypto.
// Estritamente descritivo: zero escores, índices, normas ou inferência clínica; zero PII.

import type { Activity, Level, Snapshot } from './assessment'
import { planningMethods } from './api'

export const PROTOCOL_SLICE_SCHEMA = 'hirs-ultra.hmaa.protocol-catalog-slice/v1'
export const HMAA_REPORT_SCHEMA = 'hirs-ultra.hmaa.descriptive-report/v1'
export const PRIVATE_FIELDS_EXCLUDED = [
  'personal_entries.narrative',
  'personal_profile.alias',
] as const

export const PROTOCOL_SLICE_ABSTENTION =
  'Fatia estritamente descritiva do catálogo de protocolos HMAA existentes. ' +
  'Contém apenas metadados estruturais e contagens inteiras; não representa escore, ' +
  'índice, norma, precisão psicométrica, tendência, ranking ou inferência clínica.'

export const HMAA_REPORT_ABSTENTION =
  'Relatório descritivo estruturado da investigação modular HMAA. ' +
  'Consolida exclusivamente contagens inteiras, estados observados, proveniência e janelas operacionais; ' +
  'não constitui escore, índice, norma, estimativa de confiabilidade, diagnóstico ou inferência clínica.'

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

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export type ProtocolSliceFilters = {
  level: string
  method: string
  mode: string
  scope: string
  query: string
  construct?: string
}

export async function buildProtocolSlicePayload(
  activities: Activity[],
  totalCatalogCount: number,
  filters: ProtocolSliceFilters,
  scopeLabels: Map<string, string>,
) {
  const byLevel: Record<string, number> = {}
  const byMethod: Record<string, number> = {}
  const byMode: Record<string, number> = {}
  for (const act of activities) {
    const lvl = String(act.level)
    byLevel[lvl] = (byLevel[lvl] ?? 0) + 1
    byMethod[act.method] = (byMethod[act.method] ?? 0) + 1
    const mode = act.protocol?.execution.mode ?? 'desconhecido'
    byMode[mode] = (byMode[mode] ?? 0) + 1
  }
  const base = {
    schema: PROTOCOL_SLICE_SCHEMA,
    version: '1.0.0',
    filters,
    summary: {
      total_catalog_protocols: totalCatalogCount,
      filtered_protocols: activities.length,
      unique_scopes: new Set(activities.map((a) => a.scope).filter(Boolean)).size,
      by_level: byLevel,
      by_method: byMethod,
      by_execution_mode: byMode,
    },
    protocols: activities
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id, 'en'))
      .map((a) => ({
        id: a.id,
        title: a.title,
        edition: a.edition,
        level: a.level,
        method: a.method,
        execution_mode: a.protocol?.execution.mode ?? 'desconhecido',
        eligibility: a.eligibility,
        minutes: a.minutes,
        effort: a.effort,
        reuse_days: a.reuse_days,
        scope_id: a.scope ?? '',
        scope_label: a.scope ? (scopeLabels.get(a.scope) ?? a.scope) : '',
        atlas_node: a.protocol?.atlas_node ?? '',
      })),
    private_fields_excluded: [...PRIVATE_FIELDS_EXCLUDED],
    abstention_statement: PROTOCOL_SLICE_ABSTENTION,
  }
  const slice_sha256 = await sha256CanonicalHex(base)
  return { ...base, slice_sha256 }
}

export function buildProtocolSliceCsv(
  activities: Activity[],
  scopeLabels: Map<string, string>,
): string {
  const header = [
    'protocol_id', 'title', 'edition', 'level', 'method', 'execution_mode',
    'eligibility', 'minutes', 'effort', 'reuse_days', 'scope_id', 'scope_label', 'atlas_node',
  ].join(',')
  const rows = activities
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id, 'en'))
    .map((a) => [
      a.id,
      a.title,
      a.edition,
      a.level,
      a.method,
      a.protocol?.execution.mode ?? 'desconhecido',
      a.eligibility,
      a.minutes,
      a.effort,
      a.reuse_days,
      a.scope ?? '',
      a.scope ? (scopeLabels.get(a.scope) ?? a.scope) : '',
      a.protocol?.atlas_node ?? '',
    ].map(escapeCsvCell).join(','))
  return '\uFEFF' + [header, ...rows].join('\r\n') + '\r\n'
}

export function buildProtocolSliceHtml(
  payload: Awaited<ReturnType<typeof buildProtocolSlicePayload>>,
): string {
  const rowsHtml = payload.protocols.map((p) =>
    '<tr><td><code>' + escapeHtml(p.id) + '</code></td><td>' + escapeHtml(p.title) + '</td><td>' + p.level + '</td>' +
    '<td>' + escapeHtml(planningMethods[p.method as keyof typeof planningMethods] ?? p.method) + '</td>' +
    '<td>' + escapeHtml(p.execution_mode) + '</td><td>' + p.minutes + ' min</td><td>' + escapeHtml(p.scope_label) + '</td></tr>',
  ).join('')
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>HIRS Ultra — Fatia Descritiva de Protocolos HMAA</title>' +
    '<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:960px;margin:24px auto;padding:0 16px;color:#0f172a;line-height:1.5}' +
    'table{width:100%;border-collapse:collapse;margin:16px 0;font-size:.9rem}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}' +
    '.note{background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:6px;margin:12px 0}code{font-family:ui-monospace,monospace;font-size:.85rem;word-break:break-all}</style>' +
    '</head><body>' +
    '<h1>HIRS Ultra — Fatia Descritiva de Protocolos HMAA</h1>' +
    '<p class="note">' + escapeHtml(payload.abstention_statement) + '</p>' +
    '<p><strong>Esquema:</strong> <code>' + escapeHtml(payload.schema) + '</code> · <strong>SHA-256 canônico:</strong> <code>' + escapeHtml(payload.slice_sha256) + '</code></p>' +
    '<p><strong>Contagem:</strong> ' + payload.summary.filtered_protocols + ' de ' + payload.summary.total_catalog_protocols + ' protocolos · ' + payload.summary.unique_scopes + ' escopos únicos.</p>' +
    '<table><thead><tr><th>ID</th><th>Título</th><th>Nível</th><th>Método</th><th>Modo</th><th>Duração</th><th>Escopo</th></tr></thead>' +
    '<tbody>' + rowsHtml + '</tbody></table></body></html>'
}

export async function buildHmaaReportPayload(data: Snapshot, level?: Level) {
  const scope = data.scopes.find((entry) => entry.id === data.report.scope)
  const activeMacros = data.scopes
    .filter((entry) => entry.kind === 'macrodominio' && entry.level > 0)
    .sort((a, b) => a.id.localeCompare(b.id, 'en'))
  const base = {
    schema: HMAA_REPORT_SCHEMA,
    version: '1.0.0',
    plan: {
      revision: data.revision,
      status: data.status,
      level_id: data.report.level,
      level_name: level?.name ?? null,
      temporality_mode: data.settings.temporality.mode,
      completed_activities: data.completed_activities,
      budget: {
        measured_activities: data.budget.measured_activities,
        measured_estimate_minutes: data.budget.measured_estimate_minutes,
        measured_actual_minutes: data.budget.measured_actual_minutes,
        remaining_daily_minutes: data.budget.remaining_daily_minutes,
      },
    },
    scope_report: scope ? {
      scope_id: scope.id,
      scope_label: scope.label,
      scope_kind: scope.kind,
      protocol_count: scope.protocol_count,
      reused_count: scope.reused,
      refused_count: scope.refused,
      candidate_indicators: scope.candidate_indicators,
      observed_indicators: scope.observed_indicators,
      candidate_nodes: scope.candidate_nodes,
      observed_nodes: data.report.observed_nodes,
      evidence_links: scope.links,
      characteristics: data.report.characteristics
        .slice()
        .sort((a, b) => a.id.localeCompare(b.id, 'en'))
        .map((c) => ({ id: c.id, label: c.label })),
      timing: data.report.timing ? {
        first: data.report.timing.first,
        last: data.report.timing.last,
        contrary: data.report.timing.contrary,
        inconclusive: data.report.timing.inconclusive,
        methods: [...data.report.timing.methods].sort(),
        contexts: [...data.report.timing.contexts].sort(),
      } : null,
    } : null,
    eligibility_summary: {
      instruments_allowed: data.eligibility.instruments_allowed,
      registered_instruments: data.eligibility.registered_instruments,
      criterion: data.eligibility.criterion,
    },
    active_macrodomains_count: activeMacros.length,
    private_fields_excluded: [...PRIVATE_FIELDS_EXCLUDED],
    abstention_statement: HMAA_REPORT_ABSTENTION,
  }
  const report_sha256 = await sha256CanonicalHex(base)
  return { ...base, report_sha256 }
}

export function buildHmaaScopesCsv(data: Snapshot): string {
  const header = [
    'scope_id', 'label', 'kind', 'level', 'protocol_count', 'reused', 'refused',
    'candidate_indicators', 'observed_indicators', 'candidate_nodes', 'covered', 'links',
  ].join(',')
  const rows = data.scopes
    .filter((scope) => scope.level > 0)
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id, 'en'))
    .map((scope) => [
      scope.id,
      scope.label,
      scope.kind,
      scope.level,
      scope.protocol_count,
      scope.reused,
      scope.refused,
      scope.candidate_indicators,
      scope.observed_indicators,
      scope.candidate_nodes,
      scope.covered,
      scope.links,
    ].map(escapeCsvCell).join(','))
  return '\uFEFF' + [header, ...rows].join('\r\n') + '\r\n'
}

export function buildHmaaReportHtml(
  payload: Awaited<ReturnType<typeof buildHmaaReportPayload>>,
): string {
  const sr = payload.scope_report
  const scopeSection = sr
    ? '<h2>Escopo: ' + escapeHtml(sr.scope_label) + ' (<code>' + escapeHtml(sr.scope_id) + '</code>)</h2>' +
      '<ul>' +
      '<li>Protocolos com conclusão reaproveitável: <strong>' + sr.reused_count + '</strong> de <strong>' + sr.protocol_count + '</strong> (recusas: <strong>' + sr.refused_count + '</strong>)</li>' +
      '<li>Indicadores candidatos com vínculo: <strong>' + sr.observed_indicators + '</strong> de <strong>' + sr.candidate_indicators + '</strong></li>' +
      '<li>Características candidatas com vínculo: <strong>' + sr.observed_nodes + '</strong> de <strong>' + sr.candidate_nodes + '</strong> · Vínculos totais: <strong>' + sr.evidence_links + '</strong></li>' +
      (sr.timing
        ? '<li>Discordâncias declaradas: <strong>' + sr.timing.contrary + '</strong> contrários · <strong>' + sr.timing.inconclusive + '</strong> inconclusivos</li>'
        : '') +
      '</ul>'
    : '<p>Escopo atualmente desativado na configuração.</p>'
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>HIRS Ultra — Relatório Descritivo Estruturado HMAA</title>' +
    '<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:900px;margin:24px auto;padding:0 16px;color:#0f172a;line-height:1.5}' +
    '.note{background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:6px;margin:12px 0}code{font-family:ui-monospace,monospace;font-size:.85rem;word-break:break-all}</style>' +
    '</head><body>' +
    '<h1>HIRS Ultra — Relatório Descritivo Estruturado HMAA' + (payload.plan.level_name ? ' (' + escapeHtml(payload.plan.level_name) + ')' : '') + '</h1>' +
    '<p class="note">' + escapeHtml(payload.abstention_statement) + '</p>' +
    '<p><strong>Esquema:</strong> <code>' + escapeHtml(payload.schema) + '</code> · <strong>SHA-256 canônico:</strong> <code>' + escapeHtml(payload.report_sha256) + '</code></p>' +
    '<p><strong>Revisão do plano:</strong> ' + payload.plan.revision + ' · <strong>Estado:</strong> ' + escapeHtml(payload.plan.status) + ' · <strong>Conclusões vigentes:</strong> ' + payload.plan.completed_activities + '</p>' +
    scopeSection +
    '<h2>Elegibilidade instrumental</h2><p>' + payload.eligibility_summary.instruments_allowed + ' liberados de ' + payload.eligibility_summary.registered_instruments + ' registrados no SIRE. ' + escapeHtml(payload.eligibility_summary.criterion) + '</p>' +
    '</body></html>'
}
