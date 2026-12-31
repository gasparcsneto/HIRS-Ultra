// Auxiliares leves de navegação e rótulos usados pela entrada da aplicação e pelas visões.
// Ficam fora de evidence-integration para que a entrada não precise carregar essa visão pesada (HIDP).

export interface Coverage {
  node_id: string
  revision: number
  active_revision: boolean
  links: number
  contrary: number
  inconclusive: number
  methods: string[]
  contexts: string[]
  first_observed: string
  last_observed: string
}

export const perspectives = {
  estrutural: 'Estrutural', processual: 'Processual', comportamental: 'Comportamental',
  contextual: 'Contextual', temporal: 'Temporal', integrativa: 'Integrativa',
} as const
export type Perspective = keyof typeof perspectives
export function atlasHref(id: string, perspective: Perspective = 'integrativa', reportScope?: string) {
  const navigation = new URLSearchParams({ caracteristica: id })
  if (perspective !== 'integrativa') navigation.set('perspectiva', perspective)
  if (reportScope) navigation.set('relatorio', reportScope)
  return '#atlas?' + navigation.toString()
}
export function assessmentReportHref(scope: string) {
  return '#avaliacoes-modulares?' + new URLSearchParams({ escopo: scope, ir: 'relatorio' }).toString()
}
export function assessmentProtocolHref(scope: string, protocol: string) {
  return '#avaliacoes-modulares?' + new URLSearchParams({ escopo: scope, protocolo: protocol, preparar: '1' }).toString()
}
export function analysisHref(params?: {
  metodo?: string
  macro?: string
  contexto?: string
  direcao?: 'todos' | 'relacionada' | 'contraria' | 'inconclusiva'
  origem?: string
  tipo?: string
  de?: string
  ate?: string
  busca?: string
  secao?: string
}) {
  if (!params) return '#analise'
  const query = new URLSearchParams()
  if (params.metodo && params.metodo !== 'todos') query.set('metodo', params.metodo)
  if (params.macro && params.macro !== 'todos') query.set('macro', params.macro)
  if (params.contexto && params.contexto !== 'todos') query.set('contexto', params.contexto)
  if (params.direcao && params.direcao !== 'todos') query.set('direcao', params.direcao)
  if (params.origem && params.origem !== 'todos') query.set('origem', params.origem)
  if (params.tipo && params.tipo !== 'todos') query.set('tipo', params.tipo)
  if (params.de && /^\d{4}-\d{2}-\d{2}$/.test(params.de)) query.set('de', params.de)
  if (params.ate && /^\d{4}-\d{2}-\d{2}$/.test(params.ate)) query.set('ate', params.ate)
  if (params.busca && params.busca.trim()) query.set('busca', params.busca.trim())
  if (params.secao && params.secao.trim()) query.set('secao', params.secao.trim())
  const encoded = query.toString()
  return encoded ? '#analise?' + encoded : '#analise'
}
export const resultKinds: Record<string, string> = {
  observacao_descritiva: 'Registro descritivo', experimento_original: 'Experimento original',
  resultado_externo_declarado: 'Resultado externo com proveniência declarada',
}
export type RecordedProtocolVersions = {
  activity_version?: string | null
  protocol_guide_version?: string | null
}

const dateOrigins: Record<string, string> = {
  dpe: 'Importação registrada (UTC)', caderno: 'Entrada salva (UTC)',
  avaliacao_externa: 'Data declarada da avaliação', sessao: 'Encerramento registrado (UTC)',
}
export function observationDateOrigin(method: string) {
  return dateOrigins[method] ?? 'Data informada no registro'
}
export const contexts: Record<string, string> = { estudo: 'Estudo', trabalho: 'Trabalho', cotidiano: 'Cotidiano' }
export function observationContext(context?: string | null) {
  return context ? (contexts[context] ?? context) : 'Contexto indisponível'
}
export function observationVersions({ activity_version, protocol_guide_version }: RecordedProtocolVersions) {
  if (!activity_version && !protocol_guide_version) return 'Edições registradas indisponíveis'
  return [
    activity_version ? `Edição do protocolo ${activity_version}` : 'Edição do protocolo indisponível',
    protocol_guide_version ? `Versão do roteiro ${protocol_guide_version}` : 'Versão do roteiro indisponível',
  ].join(' · ')
}
export const normalizeAtlasSearch = (value: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR')
