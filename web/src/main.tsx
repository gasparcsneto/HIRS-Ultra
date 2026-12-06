import { EvidenceIntegration } from './evidence-integration'
import { ModularAssessment } from './assessment'
import { Adaptation } from './adaptation'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownToLine, ArrowRight, BookOpen, ChevronRight, CircleCheck, ClipboardList,
  ChartNoAxesCombined, Database, FlaskConical, Layers3, LayoutGrid, Network, Search, ShieldCheck,
} from 'lucide-react'
import { api, send, type Foundation, type Session, type Questionnaire, type Report } from './api'
import { CurationReview } from './curation'
import { PersonalResearch } from './personal'
import { DigitalSources } from './digital'
import { DchimComparison } from './dchim'
import { AdaptivePlanning } from './asie'
import { IdentityGraph } from './identity-graph'
import { OwnerAccess } from './access'
import './style.css'

const navigation = [
  { id: 'painel', label: 'Visão geral', icon: LayoutGrid },
  { id: 'laboratorio', label: 'Laboratório', icon: FlaskConical },
  { id: 'pesquisa-pessoal', label: 'Pesquisa pessoal', icon: BookOpen },
  { id: 'avaliacoes-modulares', label: 'Avaliações modulares', icon: ClipboardList },
  { id: 'dados-digitais', label: 'Observações digitais', icon: Database },
  { id: 'modelos', label: 'Comparação de modelos', icon: ChartNoAxesCombined },
  { id: 'planejamento', label: 'Planejamento adaptativo', icon: Layers3 },
  { id: 'catalogo', label: 'Registro de instrumentos', icon: ClipboardList },
  { id: 'atlas', label: 'Human Identity Atlas', icon: Network },
  { id: 'academy', label: 'HIRS Academy', icon: BookOpen },
  { id: 'privacidade', label: 'Privacidade', icon: ShieldCheck },
] as const

type Page = typeof navigation[number]['id']
const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

function currentPage(): Page {
  return navigation.find(({ id }) => location.hash.split('?')[0] === '#' + id)?.id ?? 'painel'
}

function App({ logout }: { logout: () => Promise<void> }) {
  const [page, setPage] = useState(currentPage)
  const [foundation, setFoundation] = useState<Foundation>()
  const [session, setSession] = useState<Session>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load() {
    const [data, state] = await Promise.all([
      api<Foundation>('/foundation'), api<Session>('/session'),
    ])
    setFoundation(data)
    setSession(state)
  }

  async function perform(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : 'Não foi possível concluir a ação.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void perform(load)
    function navigate() {
      setPage(currentPage())
      setNotice('')
      setError('')
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  async function refreshSession() {
    setSession(await api<Session>('/session'))
  }

  function updateConsent(accepted: boolean) {
    if (!foundation) return
    void perform(async () => {
      await send('/consent', { accepted, protocol_version: foundation.protocol.version })
      await refreshSession()
      setNotice(accepted ? 'Consentimento registrado.' : 'Consentimento revogado.')
    })
  }

  function eraseData() {
    if (!window.confirm('Excluir todo o conteúdo local, incluindo fontes digitais, diário e registros de consentimento?')) return
    void perform(async () => {
      await api('/data', { method: 'DELETE' })
      await refreshSession()
      setNotice('Registros locais excluídos.')
    })
  }

  return (
    <div className="shell">
      <a className="skip" href="#principal" onClick={(event) => { event.preventDefault(); document.getElementById('principal')?.focus() }}>Pular para o conteúdo</a>
      <aside className="sidebar">
        <a className="brand" href="#painel" aria-label="HIRS Ultra · Visão geral">
          <span className="brand-icon"><Network aria-hidden="true" size={22} /></span>
          <span>HIRS <strong>Ultra</strong><small>Laboratório individual</small></span>
        </a>
        <nav aria-label="Navegação principal">
          {navigation.map(({ id, label, icon: Icon }) => (
            <a key={id} href={'#' + id} aria-current={page === id ? 'page' : undefined}>
              <Icon aria-hidden="true" size={19} /><span>{label}</span>
            </a>
          ))}
        </nav>
        <div className="sidebar-footer"><Database size={16} aria-hidden="true" /> Ambiente local</div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span>Fundamentação científica</span>
          <span className="phase">{foundation ? `v${foundation.app_version}` : "Fase 0"}</span>
          <button className="button secondary" disabled={busy} onClick={() => void perform(logout)}>Sair</button>
        </header>
        <main id="principal" tabIndex={-1}>
          {error && <div className="alert" role="alert">{error}</div>}
          {notice && <div className="notice" role="status">{notice}</div>}
          {foundation && session ? (
            <>
              {page === 'painel' && <Dashboard foundation={foundation} session={session} />}
              {page === 'laboratorio' && <Lab session={session} foundation={foundation} busy={busy}
                updateConsent={updateConsent} perform={perform} refreshSession={refreshSession} />}
              {page === 'pesquisa-pessoal' && <PersonalResearch protocol={foundation.personal_research} />}
              {page === 'avaliacoes-modulares' && <ModularAssessment />}
              {page === 'dados-digitais' && <DigitalSources protocol={foundation.digital_consent} />}
              {page === 'modelos' && <DchimComparison />}
              {page === 'planejamento' && <AdaptivePlanning />}
              {page === 'catalogo' && <Registry foundation={foundation} />}
              {page === 'atlas' && <Atlas foundation={foundation} />}
              {page === 'academy' && <Academy foundation={foundation} />}
              {page === 'privacidade' && <Privacy session={session} busy={busy}
                updateConsent={updateConsent} eraseData={eraseData} />}
            </>
          ) : busy ? <p role="status">Carregando o laboratório…</p>
            : <button className="button" onClick={() => void perform(load)}>Tentar novamente</button>}
        </main>
      </div>
    </div>
  )
}

function Dashboard({ foundation, session }: { foundation: Foundation; session: Session }) {
  const counts = [
    { label: 'Macrodomínios candidatos', value: foundation.ontology.nodes.filter((node) => node.kind === 'macrodominio').length, icon: Network, href: '#atlas' },
    { label: 'Módulos no plano', value: foundation.modules.length, icon: Layers3, href: '#academy' },
    { label: 'Execuções sintéticas', value: session.runs.length, icon: ClipboardList, href: '#laboratorio' },
  ]
  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <p className="eyebrow">Pesquisa longitudinal individual</p>
          <h1>Laboratório de<br />identidade humana</h1>
          <p>Explore a estrutura científica do HIRS Ultra e percorra um fluxo de pesquisa com dados sintéticos.</p>
          <a className="button hero-button" href="#laboratorio">Abrir laboratório <ArrowRight size={18} aria-hidden="true" /></a>
        </div>
        <div className="rings" aria-hidden="true"><i /><i /><i /><i /><span /><span /></div>
      </section>
      <div className="metrics">
        {counts.map(({ label, value, icon: Icon, href }) => (
          <a className="metric card" href={href} key={label}>
            <span className="tile-icon"><Icon size={21} aria-hidden="true" /></span>
            <span><strong>{value}</strong><span>{label}</span></span>
            <ChevronRight className="metric-arrow" size={17} aria-hidden="true" />
          </a>
        ))}
      </div>
      <section>
        <h2>Explore a fundação</h2>
        <div className="feature-grid">
          <a className="card feature" href="#catalogo">
            <ClipboardList size={23} aria-hidden="true" />
            <h3>Registro de instrumentos</h3>
            <p>Consulte a origem, a licença e as condições de aplicação da tarefa de desenvolvimento.</p>
            <span>Consultar registro <ArrowRight size={16} aria-hidden="true" /></span>
          </a>
          <a className="card feature" href="#atlas">
            <Network size={23} aria-hidden="true" />
            <h3>Human Identity Atlas</h3>
            <p>Navegue pelos macrodomínios candidatos da ontologia inicial.</p>
            <span>Explorar a ontologia <ArrowRight size={16} aria-hidden="true" /></span>
          </a>
          <a className="card feature" href="#privacidade">
            <ShieldCheck size={23} aria-hidden="true" />
            <h3>Controle dos dados</h3>
            <p>Gerencie o consentimento e os registros da demonstração.</p>
            <span>Gerenciar privacidade <ArrowRight size={16} aria-hidden="true" /></span>
          </a>
        </div>
      </section>
    </>
  )
}

function Heading({ title, children }: { title: string; children: string }) {
  return <div className="heading"><h1>{title}</h1><p>{children}</p></div>
}

interface LabProps {
  session: Session
  foundation: Foundation
  busy: boolean
  updateConsent: (accepted: boolean) => void
  perform: (action: () => Promise<void>) => Promise<void>
  refreshSession: () => Promise<void>
}

function Lab({ session, foundation, busy, updateConsent, perform, refreshSession }: LabProps) {
  const [agree, setAgree] = useState(false)
  const [task, setTask] = useState<Questionnaire>()
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [submissionId, setSubmissionId] = useState<string>()

  function start() {
    void perform(async () => {
      const questionnaire = await api<Questionnaire>('/questionnaire')
      setTask(questionnaire)
      setAnswers({})
      setSubmissionId(undefined)
    })
  }

  function submit() {
    if (!task) return
    void perform(async () => {
      const id = submissionId ?? crypto.randomUUID()
      setSubmissionId(id)
      await send<Report>('/runs', {
        id, fixture_version: task.version,
        answers: task.items.map(({ id: item_id }) => ({ item_id, value: answers[item_id] })),
      })
      await refreshSession()
      setTask(undefined)
      document.getElementById('historico')?.focus()
    })
  }

  return (
    <>
      <Heading title="Laboratório">Demonstração sintética de consentimento, coleta e relatório.</Heading>
      {!session.consent_active ? (
        <section className="card panel">
          <h2>Consentimento voluntário</h2>
          <p>{foundation.protocol.text}</p>
          <label className="checkbox">
            <input type="checkbox" checked={agree} onChange={(event) => setAgree(event.target.checked)} />
            Li e aceito o protocolo {foundation.protocol.version}.
          </label>
          <button className="button" disabled={!agree || busy} onClick={() => updateConsent(true)}>Registrar consentimento</button>
        </section>
      ) : task ? (
        <form className="card panel" onSubmit={(event) => { event.preventDefault(); submit() }}>
          <h2>Contagem de figuras</h2>
          <p>{task.instruction}</p>
          {task.items.map((item, index) => (
            <fieldset key={item.id} disabled={busy}>
              <legend>Sequência {index + 1}</legend>
              <p className="shapes" role="img" aria-label={item.shapes.map((shape) => shape === 'circulo' ? 'círculo' : 'triângulo').join(', ')}>
                {item.shapes.map((shape, shapeIndex) => <span aria-hidden="true" key={shapeIndex}>{shape === 'circulo' ? '●' : '▲'}</span>)}
              </p>
              <div className="choices">
                {item.options.map((option) => (
                  <label key={option}>
                    <input type="radio" name={item.id} value={option} required checked={answers[item.id] === option}
                      onChange={() => { setAnswers({ ...answers, [item.id]: option }); setSubmissionId(undefined) }} />
                    {option}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="actions">
            <button className="button" disabled={busy || Object.keys(answers).length !== task.items.length}>Registrar respostas</button>
            <button className="button secondary" disabled={busy} type="button" onClick={() => setTask(undefined)}>Cancelar tarefa</button>
          </div>
        </form>
      ) : (
        <section className="card panel">
          <p className="status"><CircleCheck size={18} aria-hidden="true" /> Consentimento ativo</p>
          <h2>Contagem de figuras</h2>
          <p>Conte círculos em quatro sequências. O relatório apresenta a contagem de respostas exatas e as condições da execução.</p>
          <button className="button" disabled={busy} onClick={start}>Iniciar tarefa <ArrowRight size={17} aria-hidden="true" /></button>
        </section>
      )}
      <section className="history">
        <h2 id="historico" tabIndex={-1}>Histórico local</h2>
        {session.runs.length ? session.runs.map((report) => (
          <details className="card report" key={report.id}>
            <summary>
              <strong>{report.exact_count} de {report.item_count} respostas exatas</strong>
              <time dateTime={report.recorded_at}>{dateFormat.format(new Date(report.recorded_at))}</time>
            </summary>
            <div className="report-body">
              <dl>
                <dt>Evidência</dt><dd>Observação descritiva em demonstração sintética</dd>
                <dt>Proveniência</dt><dd>{report.source}</dd>
                <dt>Versões</dt><dd>Tarefa {report.fixture_version} · Regra {report.scoring_version} · Consentimento {report.protocol_version}</dd>
                <dt>Respostas</dt><dd>{report.answers.map(({ value }, index) => `Sequência ${index + 1}: ${value}`).join(' · ')}</dd>
                <dt>Incerteza</dt><dd>{report.uncertainty}</dd>
              </dl>
              {report.item_results && <details>
                <summary>Conferir a pontuação por sequência</summary>
                <ol>{report.item_results.map((item) => <li key={item.item_id}>
                  Resposta {item.submitted} · Esperado {item.expected} · {item.correct ? 'Exata' : 'Divergente'}
                </li>)}</ol>
              </details>}
            </div>
          </details>
        )) : <p className="empty">As execuções concluídas aparecerão aqui.</p>}
      </section>
    </>
  )
}

function Registry({ foundation }: { foundation: Foundation }) {
  const [discoverySearch, setDiscoverySearch] = useState('')
  const [limit, setLimit] = useState(20)
  const discovery = [...foundation.skae.candidates, ...foundation.skae_ota.candidates, ...foundation.skae_expansion.candidates]
    .filter((row) => [row.title, row.language, row.id].some((value) =>
      value?.toLocaleLowerCase().includes(discoverySearch.trim().toLocaleLowerCase())))
    .sort((first, second) => Number(second.language === 'pt-BR') - Number(first.language === 'pt-BR'))
  return (
    <>
      <Heading title="Registro de instrumentos">Catálogo de fontes, licenças e condições de uso.</Heading>
      <section className="card panel">
        <h2>Instrumentos de pesquisa</h2>
        {foundation.registry.instruments.length === 0 && <p>Catálogo científico em curadoria.</p>}
        {foundation.registry.instruments.map((entry) => (
          <article className="catalog-entry" key={entry.id}>
            <h3>{entry.name}</h3>
            <p>{entry.administration.restrictions}</p>
            <dl>
              <dt>Edição</dt><dd>{entry.edition ?? entry.version}</dd>
              <dt>Fonte</dt><dd>{entry.source.startsWith('https://') ? <a href={entry.source}>Publicação de referência</a> : entry.source}</dd>
              <dt>Licença</dt><dd>{entry.license}</dd>
              <dt>SATEPSI</dt><dd>{entry.satepsi.status === 'nao_consultado' ? 'Consulta pendente' : entry.satepsi.status}</dd>
              <dt>Evidência brasileira</dt><dd>{entry.brazilian_validation.evidence.join(' · ')}</dd>
              {entry.scoring.method && <><dt>Regra publicada</dt><dd>{entry.scoring.method}</dd></>}
              <dt>Incerteza</dt><dd>{entry.scoring.uncertainty}</dd>
            </dl>
          </article>
        ))}
      </section>
      <CurationReview nodes={foundation.ontology.nodes} />
      <Adaptation protocol={foundation.tpae} />
      <details className="card panel">
        <summary>SKAE · {foundation.skae_ota.candidates.length} instrumentos candidatos do Open Test Archive</summary>
        <p>Metadados do Open Test Archive, do IPIP e de estudos brasileiros. A aplicação depende de revisão da edição e da finalidade.</p>
        <label>Buscar no SKAE <input type="search" value={discoverySearch} onChange={(event) => {
          setDiscoverySearch(event.target.value)
          setLimit(20)
        }} /></label>
        <ul>{discovery.slice(0, limit).map((candidate) => <li key={candidate.id}>
          <a href={candidate.source}>{candidate.title}</a>
                           {' · '}{candidate.kind === 'versao' ? 'Versão' : candidate.kind === 'familia' ? 'Família' : 'Instrumento'}
          {candidate.language && <span> · Idioma {candidate.language}</span>}
          {candidate.evidence === 'estudo_primario_brasileiro' && <span> · Estudo primário brasileiro</span>}
          {candidate.construct_ids.length > 0 && <span> · Atlas {candidate.construct_ids.map((id) =>
            foundation.ontology.nodes.find((node) => node.id === id)?.label ?? id).join(', ')}</span>}
        </li>)}</ul>
        {discovery.length === 0 && <p>Nenhum registro correspondente.</p>}
        {discovery.length > limit && <button className="button secondary" onClick={() => setLimit(limit + 20)}>Mostrar mais registros</button>}
      </details>
      <section className="history">
        <h2>Tarefas de desenvolvimento</h2>
        {foundation.registry.development_fixtures.map((entry) => (
          <article className="card panel" key={entry.id}>
            <h3>{entry.name}</h3>
            <p>{entry.administration.restrictions}</p>
            <dl><dt>Versão</dt><dd>{entry.version}</dd><dt>Idioma</dt><dd>{entry.language}</dd>
              <dt>Fonte</dt><dd>{entry.source}</dd><dt>Licença</dt><dd>{entry.license}</dd></dl>
            <a className="button secondary" href="#laboratorio">Ir ao laboratório <ArrowRight size={17} aria-hidden="true" /></a>
          </article>
        ))}
      </section>
    </>
  )
}

function Atlas({ foundation }: { foundation: Foundation }) {
  const [query, setQuery] = useState('')
  const [coverageScope, setCoverageScope] = useState('')
  const [atlasHash, setAtlasHash] = useState(() => location.hash)
  useEffect(() => {
    const refresh = () => setAtlasHash(location.hash)
    window.addEventListener('hashchange', refresh)
    return () => window.removeEventListener('hashchange', refresh)
  }, [])
  const search = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR')
  const macros = foundation.ontology.nodes.filter(({ kind }) => kind === 'macrodominio')
  const nodes = macros.filter(({ label }) => search(label).includes(search(query.trim())))
  const coverage = foundation.scientific_coverage
  const classCounts = coverageScope ? coverage.macros[coverageScope] : coverage.all
  const initialNode = new URLSearchParams(atlasHash.split('?')[1]).get('caracteristica') ?? ''
  const evidenceLink = (id: string) => '#atlas?caracteristica=' + encodeURIComponent(id)
  return (
    <>
      <Heading title="Human Identity Atlas">Macrodomínios candidatos da ontologia. A classificação pode mudar com a revisão de evidências.</Heading>
      <label className="search">
        <Search size={20} aria-hidden="true" />
        <input type="search" aria-label="Buscar macrodomínios" placeholder="Buscar macrodomínios" value={query}
          onChange={(event) => setQuery(event.target.value)} />
      </label>
      <p className="muted" role="status">{nodes.length} de {macros.length} macrodomínios · Ontologia {foundation.ontology.release}</p>
      <ul className="atlas-list">{nodes.map(({ id, label }) => <li className="card" key={id}><a href={evidenceLink(id)}>{label}</a></li>)}</ul>
      <details className="card panel">
        <summary>Subdomínios, construtos, facetas e nuances candidatos</summary>
        <ul>{foundation.ontology.nodes.filter(({ kind }) => kind !== 'macrodominio').map((node) =>
          <li key={node.id}><a href={evidenceLink(node.id)}>{node.label}</a> · {node.kind}</li>
        )}</ul>
      </details>
      <details className="card panel">
        <summary>Cobertura científica por classe</summary>
        <p>A contagem localiza elementos no catálogo. Uma classe de atividade descreve episódios, sem representar uma dimensão psicológica.</p>
        <div className="digital-fields">
          <label>Macrodomínio da cobertura<select value={coverageScope} onChange={(event) => setCoverageScope(event.target.value)}>
            <option value="">Todos os macrodomínios (nós distintos)</option>
            {macros.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select></label>
        </div>
        <dl>{Object.entries(classCounts).map(([name, counts]) => <div key={name}>
          <dt>{coverage.labels[name]}</dt>
          <dd>{counts.catalogued} catalogados · {counts.operationalized} com indicador diretamente ligado</dd>
        </div>)}</dl>
      </details>
      <EvidenceIntegration key={atlasHash} nodes={foundation.ontology.nodes} initialNode={initialNode} classLabels={coverage.labels} />
      <IdentityGraph nodes={foundation.ontology.nodes} />
    </>
  )
}

function ValidationExercise() {
  const [answer, setAnswer] = useState('')
  const [checked, setChecked] = useState(false)
  return (
    <section className="history">
      <h2>Prática de validação temporal</h2>
      <form className="card panel" onSubmit={(event) => { event.preventDefault(); setChecked(true) }}>
        <fieldset>
          <legend>Quais dados podem definir a escala da defasagem?</legend>
          <label className="checkbox"><input type="radio" name="training-scale" checked={answer === 'train'}
            onChange={() => { setAnswer('train'); setChecked(false) }} />Os pares elegíveis do treino</label>
          <label className="checkbox"><input type="radio" name="training-scale" checked={answer === 'all'}
            onChange={() => { setAnswer('all'); setChecked(false) }} />A série inteira, incluindo o período de avaliação</label>
        </fieldset>
        <div className="actions">
          <button className="button secondary" disabled={!answer}>Conferir resposta</button>
          <a className="button secondary" href="#modelos">Ver a comparação</a>
        </div>
        {checked && <p role="status">{answer === 'train'
          ? 'Correto. A escala calculada no treino é aplicada ao trecho futuro sem reajuste.'
          : 'Usar a série inteira deixaria informação futura influenciar o ajuste.'}</p>}
      </form>
    </section>
  )
}

function Academy({ foundation }: { foundation: Foundation }) {
  return (
    <>
      <Heading title="HIRS Academy">Currículo de estudo para planejar e avaliar pesquisas individuais.</Heading>
      <div className="curriculum">
        {foundation.curriculum.map(({ name, practice, exercise, deliverable }) => (
          <article className="card feature" key={name}>
            <BookOpen size={22} aria-hidden="true" /><h2>{name}</h2><p>{practice}</p>
            {exercise && <details><summary>Exercício de estudo</summary><p>{exercise}</p><p>{deliverable}</p></details>}
          </article>
        ))}
      </div>
      <ValidationExercise />
      <section className="history">
        <h2>Adaptação transcultural</h2>
        <ul>{foundation.tpae.pilot_requirements.map((item) => <li key={item}>{item}</li>)}</ul>
        <p>Exercício. Identifique quais evidências justificariam comparar duas versões e quais exigiriam abstenção.</p>
        <a href={foundation.tpae.source}>Consultar as diretrizes da ITC</a>
      </section>
      <section className="history">
        <h2>Estudo quantitativo e computacional</h2>
        <p>Compare modelos de estados, leia intervalos preditivos e investigue sensibilidade a pressupostos.</p>
        <div className="actions">
          <a className="button secondary" href="#modelos">Estudar modelos bayesianos</a>
          <a className="button secondary" href="#catalogo">Estudar revisão científica</a>
          <a className="button secondary" href="#dados-digitais">Estudar observações digitais</a>
        </div>
      </section>
      <section className="history">
        <h2>Biblioteca científica</h2>
        <ul className="module-list">{foundation.reading.map((entry) => <li className="card" key={entry.url}>
          <a href={entry.url}>{entry.title}</a><p>{entry.purpose}</p>
        </li>)}</ul>
      </section>
      <section className="history">
        <h2>Módulos tecnológicos</h2>
        <ul className="module-list">
          {foundation.modules.map(({ id, name, stage, scope }) => (
            <li className="card" key={id}><strong>{name}</strong><span>{stage === 'inicial' ? 'Fundação iniciada' : 'Previsto'}</span><p>{scope}</p></li>
          ))}
        </ul>
      </section>
    </>
  )
}

function Privacy({ session, busy, updateConsent, eraseData }: {
  session: Session; busy: boolean; updateConsent: (accepted: boolean) => void; eraseData: () => void
}) {
  return (
    <>
      <Heading title="Privacidade">Gerencie a demonstração sintética e as observações locais autorizadas.</Heading>
      <section className="card panel">
        <h2>Consentimento</h2>
        <p>{session.consent_active ? 'Consentimento ativo. Revogue para impedir novas coletas.' : 'Sem consentimento ativo.'}</p>
        {session.consent_active
          ? <button className="button secondary" disabled={busy} onClick={() => updateConsent(false)}>Revogar consentimento</button>
          : <a className="button secondary" href="#laboratorio">Abrir consentimento</a>}
      </section>
      <section className="card panel">
        <h2>Exportação e exclusão</h2>
        <p>O banco usa SQLCipher. A exportação JSON pode ser lida fora do aplicativo. A exclusão remove os registros deste banco. Apague separadamente as cópias que você guardou.</p>
        <div className="actions">
          <a href="/api/export" download className="button secondary"><ArrowDownToLine size={17} aria-hidden="true" /> Exportar JSON</a>
          <button className="button danger" disabled={busy} onClick={eraseData}>Excluir registros locais</button>
        </div>
      </section>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<OwnerAccess>{(logout) => <App logout={logout} />}</OwnerAccess>)
