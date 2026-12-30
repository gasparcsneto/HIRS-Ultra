import { useState } from 'react'
import { api, type Foundation } from './api'

interface Review {
  version: string
  input: string
  sire_version: string
  reviewed_on: string
  records: {
    candidate: { id: string; name: string; source: string; rights_source: string; note: string; construct_ids: string[]; rights: string; edition_match: string; scoring: string; validation: string; regulatory: string }
    steps: { role: string; rule_version: string; findings: string[] }[]
    decision: 'bloqueado' | 'aguarda_revisao_humana'
    dossier: {
      edition: string
      references: { title: string; url: string; doi: string | null }[]
      fields: Record<string, { status: string; detail: string; source: string | null }>
    } | null
  }[]
}

const roles: Record<string, string> = {
  proveniencia: 'Proveniência', metodologia: 'Metodologia', conformidade: 'Conformidade', revisao_critica: 'Revisão crítica',
}
const findings: Record<string, string> = {
  fonte_invalida: 'Fonte inválida',
  fonte_de_direitos_invalida: 'Fonte de direitos inválida',
  direitos_nao_confirmados_para_a_finalidade: 'Direitos pendentes para esta finalidade',
  edicao_sem_correspondencia_verificada: 'Edição sem correspondência verificada',
  pontuacao_pendente: 'Pontuação pendente', validade_pendente: 'Validade pendente',
  revisao_regulatoria_pendente: 'Revisão regulatória pendente',
  abster_se_de_aplicacao: 'Aplicação bloqueada',
  decisao_humana_obrigatoria: 'Decisão humana obrigatória',
  dossie_ausente: 'Dossiê ausente', artigo_primario_pendente: 'Artigo primário pendente',
  referencia_documental_invalida: 'Referência documental inválida',
  reproducao_pendente: 'Direitos de reprodução pendentes', aplicacao_pendente: 'Aplicação pendente',
  equivalencia_digital_pendente: 'Equivalência digital pendente', escopo_profissional_pendente: 'Escopo profissional pendente',
  edicao_brasileira_pendente: 'Edição brasileira pendente', validade_documental_pendente: 'Evidências de validade pendentes',
  confiabilidade_pendente: 'Confiabilidade pendente', normas_ou_justificativa_pendente: 'Normas ou justificativa pendentes',
  regra_documental_de_pontuacao_pendente: 'Regra documentada de pontuação pendente', situacao_regulatoria_pendente: 'Situação regulatória pendente',
}

const fieldLabels: Record<string, string> = {
  pt_br: 'Edição em português brasileiro', reproduction: 'Licença e reprodução', scoring: 'Pontuação',
  validity: 'Validade', reliability: 'Confiabilidade', population_norms: 'Normas populacionais',
  application: 'Restrições de aplicação', brazilian_regulation: 'Situação regulatória',
  digital_equivalence: 'Equivalência digital', psychologist: 'Participação profissional',
}

const decisions = {
  rights: 'Direitos e reprodução', edition: 'Edição e correspondência documental',
  evidence: 'Evidência e pontuação', digital: 'Modalidade digital', professional: 'Enquadramento profissional',
} as const
type Decision = keyof typeof decisions

const firstReviews = [
  { id: 'ipip-bffm-50-en', owner: 'Curadoria e autores', next: 'Cotejar a edição de 50 itens usada no estudo brasileiro com o formulário, a chave e os direitos.' },
  { id: 'bfi-original-ptbr-2022', owner: 'Curadoria, titulares e psicometrista', next: 'Conferir a forma eletrônica usada no estudo, a chave e o direito de reprodução digital para esta finalidade.' },
  { id: 'erq-ptbr', owner: 'Psicometrista, curadoria e titular', next: 'Cotejar a forma de dez itens, a chave e a precisão para uso descritivo individual.' },
  { id: 'who-5-oms-2024-pt', owner: 'Curadoria, revisão jurídica e psicólogo', next: 'Cotejar a edição portuguesa de 2024 com a brasileira estudada e conferir a licença na modalidade digital.' },
]
const followingReviews = ['mini-ipip-20-en', 'ipip-neo-120-johnson', 'ipip-neo-120-maples', 'ipip-neo-300-goldberg']
const decisionPriorities = [...firstReviews.map((entry) => entry.id), ...followingReviews]
const priorityOf = (id: string) => decisionPriorities.includes(id) ? decisionPriorities.indexOf(id) : decisionPriorities.length

function pending(record: Review['records'][number], category: Decision) {
  const candidate = record.candidate
  const fields = record.dossier?.fields
  const unresolved = (key: string) => !fields || !['confirmado', 'nao_aplicavel'].includes(fields[key]?.status)
  switch (category) {
    case 'rights': return candidate.rights !== 'confirmado' || unresolved('reproduction')
    case 'edition': return candidate.edition_match !== 'confirmado' || unresolved('pt_br')
    case 'evidence': return candidate.validation !== 'confirmado' || candidate.scoring !== 'confirmado'
      || ['validity', 'reliability', 'scoring', 'population_norms'].some(unresolved)
    case 'digital': return unresolved('digital_equivalence')
    case 'professional': return candidate.regulatory !== 'confirmado'
      || ['application', 'brazilian_regulation', 'psychologist'].some(unresolved)
  }
}

export function CurationReview({ nodes }: { nodes: Foundation['ontology']['nodes'] }) {
  const [report, setReport] = useState<Review>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [decisionFilter, setDecisionFilter] = useState<Decision | ''>('')
  async function review() {
    setBusy(true)
    setError('')
    try { setReport(await api('/research/curation-review')) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Curadoria indisponível.') }
    finally { setBusy(false) }
  }
  const rows = report?.records.filter((record) => !decisionFilter || pending(record, decisionFilter))
    .sort((a, b) => priorityOf(a.candidate.id) - priorityOf(b.candidate.id))
  return <section className="history">
    <h2>Curadoria de instrumentos · SIRE</h2>
    <p>Agentes locais aplicam critérios de proveniência, método, conformidade e revisão crítica às fichas públicas.</p>
    <p>O painel confere a sintaxe dos links. A busca bibliográfica registra a disponibilidade de metadados. A verificação do conteúdo exige revisão humana da edição e do estudo.</p>
    {!report && <button className="button secondary" disabled={busy} onClick={review}>Consultar revisão de curadoria</button>}
    {error && <p role="alert" className="alert">{error}</p>}
    {report && <>
      <p>SIRE {report.sire_version} · Catálogo {report.version} · Revisão {report.reviewed_on}</p>
      <p>O início da fila reúne as verificações documentais da primeira bateria e as outras edições IPIP investigadas em paralelo.</p>
      <details className="card panel">
        <summary>Matriz de prontidão da primeira bateria</summary>
        {firstReviews.map(({ id, owner, next }) => {
          const record = report.records.find((row) => row.candidate.id === id)
          if (!record?.dossier) return null
          const sections = [
            ['Direitos', ['reproduction']], ['Evidência', ['validity', 'reliability', 'scoring']],
            ['Modalidade digital', ['digital_equivalence']], ['Enquadramento', ['application', 'brazilian_regulation', 'psychologist']],
          ] as const
          return <article key={id}>
            <h3>{record.dossier.edition}</h3>
            <dl>
              {sections.map(([label, fields]) => <div key={label} className="parameter-row">
                <dt>{label}</dt>
                <dd>{fields.map((key) => record.dossier?.fields[key]?.detail ?? 'Pendente').join(' ')}</dd>
              </div>)}
              <div className="parameter-row"><dt>Impedimento a resolver</dt><dd>{next}</dd></div>
              <div className="parameter-row"><dt>Responsáveis</dt><dd>{owner}</dd></div>
            </dl>
          </article>
        })}
      </details>
      <div className="digital-fields">
        <label>Fila de decisões humanas<select value={decisionFilter} onChange={(event) => setDecisionFilter(event.target.value as Decision | '')}>
          <option value="">Todos os dossiês</option>
          {Object.entries(decisions).map(([key, label]) =>
            <option value={key} key={key}>{label} · {report.records.filter((row) => pending(row, key as Decision)).length}</option>)}
        </select></label>
      </div>
      {rows?.length === 0 && <p>Nenhum dossiê com esta pendência.</p>}
      {rows?.map((record) => {
        const { candidate, steps, decision, dossier } = record
        const next = firstReviews.find((entry) => entry.id === candidate.id)?.next
        return <details className="card panel" key={candidate.id}>
        <summary>{candidate.name}</summary>
        <p>{candidate.note}</p>
        {next && <p><strong>Próxima decisão. </strong>{next}</p>}
        <p>Decisões pendentes · {Object.entries(decisions).filter(([key]) => pending(record, key as Decision)).map(([, label]) => label).join(' · ') || 'Revisão humana final'}.</p>
        {candidate.construct_ids.length > 0 && <p>Construtos candidatos no Atlas. {candidate.construct_ids.map((id) =>
          nodes.find((node) => node.id === id)?.label ?? id).join(' · ')}</p>}
        <p><a href={candidate.source}>Fonte científica</a> · <a href={candidate.rights_source}>Condições de uso</a></p>
        {dossier && <>
          <h3>{dossier.edition}</h3>
          <dl>{Object.entries(dossier.fields).map(([key, field]) => <div className="parameter-row" key={key}>
            <dt>{fieldLabels[key] ?? key}</dt>
            <dd>{({ confirmado: 'Documentado', pendente: 'Pendente', restrito: 'Restrito', nao_aplicavel: 'Dispensa de normas documentada' } as Record<string, string>)[field.status]} · {field.detail} {field.source?.startsWith('https://') && <a href={field.source}>Fonte</a>}</dd>
          </div>)}</dl>
          {dossier.references.length > 0 && <ul>{dossier.references.map((article) => <li key={article.url}>
            <a href={article.url}>{article.title}</a>{article.doi && ' · DOI ' + article.doi}
          </li>)}</ul>}
        </>}
        <h3>{decision === 'bloqueado' ? 'Aplicação bloqueada' : 'Aguarda revisão humana'}</h3>
        <ul>{steps.map((step) => <li key={step.role}>
          {roles[step.role] ?? step.role} v{step.rule_version} · {step.findings.map((code) => findings[code] ?? code).join(' · ') || 'Sem pendências neste passo'}
        </li>)}</ul>
      </details>})}
    </>}
  </section>
}
