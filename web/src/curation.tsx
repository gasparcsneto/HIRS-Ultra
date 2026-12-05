import { useState } from 'react'
import { api, type Foundation } from './api'

interface Review {
  version: string
  input: string
  records: {
    candidate: { id: string; name: string; source: string; rights_source: string; note: string; construct_ids: string[] }
    steps: { role: string; rule_version: string; findings: string[] }[]
    decision: 'bloqueado' | 'aguarda_revisao_humana'
  }[]
}

const roles: Record<string, string> = {
  proveniencia: 'Proveniência', metodologia: 'Metodologia', revisao_critica: 'Revisão crítica',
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
}

export function CurationReview({ nodes }: { nodes: Foundation['ontology']['nodes'] }) {
  const [report, setReport] = useState<Review>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function review() {
    setBusy(true)
    setError('')
    try { setReport(await api('/research/curation-review')) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Curadoria indisponível.') }
    finally { setBusy(false) }
  }
  return <section className="history">
    <h2>Curadoria de instrumentos</h2>
    <p>Três agentes locais aplicam critérios de proveniência, método e revisão crítica às fichas públicas.</p>
    {!report && <button className="button secondary" disabled={busy} onClick={review}>Consultar revisão de curadoria</button>}
    {error && <p role="alert" className="alert">{error}</p>}
    {report && <>
      <p>{report.input} · Versão {report.version}</p>
      {report.records.map(({ candidate, steps, decision }) => <details className="card panel" key={candidate.id}>
        <summary>{candidate.name}</summary>
        <p>{candidate.note}</p>
        {candidate.construct_ids.length > 0 && <p>Construtos candidatos no Atlas. {candidate.construct_ids.map((id) =>
          nodes.find((node) => node.id === id)?.label ?? id).join(' · ')}</p>}
        <p><a href={candidate.source}>Fonte científica</a> · <a href={candidate.rights_source}>Condições de uso</a></p>
        <h3>{decision === 'bloqueado' ? 'Aplicação bloqueada' : 'Aguarda revisão humana'}</h3>
        <ul>{steps.map((step) => <li key={step.role}>
          {roles[step.role] ?? step.role} v{step.rule_version} · {step.findings.map((code) => findings[code] ?? code).join(' · ') || 'Sem pendências neste passo'}
        </li>)}</ul>
      </details>)}
    </>}
  </section>
}
