import { analysisHref, atlasHref, normalizeAtlasSearch } from './atlas-links'
import { ModularAssessment, ProtocolLibrary } from './assessment'
import { ParticipantDashboard } from './participant-dashboard'
import { DesktopNavigation, MobileNavigation, currentPage } from './navigation'
import { DemonstrationReports } from './demonstration-reports'
import { Adaptation } from './adaptation'
import { lazy, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownToLine, ArrowRight, BookOpen, CircleCheck, Network, Search,
} from 'lucide-react'
import { api, latestOntologyNodes, send, type Foundation, type Session, type Questionnaire, type Report } from './api'
import { CurationReview } from './curation'
import { SkaeLineageExplorer } from './skae-lineage-explorer'
import { DeferredView } from './deferred'
import { DigitalSources } from './digital'
import { AdaptivePlanning } from './asie'
import { IdentityGraph } from './identity-graph'
import { OwnerAccess } from './access'
import './style.css'

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

const ModelComparison = lazy(() => import('./dchim').then(({ DchimComparison }) => ({ default: DchimComparison })))
const PersonalResearch = lazy(() => import('./personal').then(({ PersonalResearch }) => ({ default: PersonalResearch })))
const AdvancedAnalysis = lazy(() => import('./analysis').then(({ AdvancedAnalysis }) => ({ default: AdvancedAnalysis })))
const EvidenceIntegration = lazy(() => import('./evidence-integration').then(({ EvidenceIntegration }) => ({ default: EvidenceIntegration })))
const UnifiedMatrixExplorer = lazy(() => import('./unified-matrix-explorer').then(({ UnifiedMatrixExplorer }) => ({ default: UnifiedMatrixExplorer })))

function App({ logout }: { logout: () => Promise<void> }) {
  const [route, setRoute] = useState(() => location.hash)
  const page = currentPage(route)
  const [collapsed, setCollapsed] = useState(false)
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
    let displayedPage = currentPage(location.hash)
    function navigate() {
      setRoute(location.hash)
      const destination = currentPage(location.hash)
      if (destination !== displayedPage) document.getElementById('principal')?.focus()
      displayedPage = destination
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
    <div className={collapsed ? "shell sidebar-collapsed" : "shell"}>
      <a className="skip" href="#principal" onClick={(event) => { event.preventDefault(); document.getElementById('principal')?.focus() }}>Pular para o conteúdo</a>
      <DesktopNavigation page={page} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
      <div className="workspace">
        <header className="topbar">
          <span className="topbar-title">HIRS <strong>Ultra</strong></span>
          <span className="phase">{foundation ? `v${foundation.app_version}` : "Fase 0"}</span>
          <button className="button secondary" disabled={busy} onClick={() => void perform(logout)}>Sair</button>
        </header>
        <main id="principal" tabIndex={-1}>
          {error && <div className="alert" role="alert">{error}</div>}
          {notice && <div className="notice" role="status">{notice}</div>}
          {foundation && session ? (
            <>
              {page === 'painel' && <ParticipantDashboard foundation={foundation} />}
              {page === 'analise' && foundation && <DeferredView pending="Carregando a análise…" failure="Não foi possível carregar a análise.">
                <AdvancedAnalysis foundation={foundation} route={route} />
              </DeferredView>}
              {page === 'laboratorio' && <Lab session={session} foundation={foundation} busy={busy}
                updateConsent={updateConsent} perform={perform} refreshSession={refreshSession} />}
              {page === 'pesquisa-pessoal' && <DeferredView pending="Carregando a pesquisa pessoal…" failure="Não foi possível carregar a pesquisa pessoal.">
                <PersonalResearch protocol={foundation.personal_research} />
              </DeferredView>}
              {page === 'avaliacoes-modulares' && <ModularAssessment key={route} />}
              {page === 'historico' && <DeferredView pending="Carregando o histórico…" failure="Não foi possível carregar o histórico.">
                <PersonalResearch protocol={foundation.personal_research} historyOnly />
              </DeferredView>}
              {page === 'biblioteca' && <>
                <Heading title="Biblioteca de atividades">Consulte os protocolos originais por nível mínimo antes de planejar uma atividade.</Heading>
                <ProtocolLibrary syncAddress activities={foundation.hmaa_library.protocols} levels={foundation.hmaa_library.levels} scopes={foundation.ontology.nodes} />
              </>}
              {page === 'dados-digitais' && <DigitalSources protocol={foundation.digital_consent} />}
              {page === 'modelos' && <DeferredView pending="Carregando a comparação de modelos…" failure="Não foi possível carregar a comparação de modelos.">
                <ModelComparison />
              </DeferredView>}
              {page === 'planejamento' && <AdaptivePlanning />}
              {page === 'catalogo' && <Registry foundation={foundation} />}
              {page === 'matriz-unificada' && <DeferredView pending="Carregando a matriz unificada…" failure="Não foi possível carregar a matriz unificada.">
                <UnifiedMatrixExplorer foundation={foundation} />
              </DeferredView>}
              {page === 'atlas' && <Atlas foundation={foundation} route={route} />}
              {page === 'academy' && <Academy foundation={foundation} />}
              {page === 'privacidade' && <Privacy session={session} busy={busy}
                updateConsent={updateConsent} eraseData={eraseData} />}
            </>
          ) : busy ? <p role="status">Carregando o laboratório…</p>
            : <button className="button" onClick={() => void perform(load)}>Tentar novamente</button>}
        </main>
      </div>
      <MobileNavigation page={page} />
    </div>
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
      document.getElementById('historico-laboratorio')?.focus()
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
        <h2 id="historico-laboratorio" tabIndex={-1}>Histórico local</h2>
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
      <SkaeLineageExplorer foundation={foundation} />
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

function Atlas({ foundation, route }: { foundation: Foundation; route: string }) {
  const [query, setQuery] = useState('')
  const [coverageScope, setCoverageScope] = useState('')
  const [catalogOpen, setCatalogOpen] = useState(false)
  const { macros, candidateNodes } = useMemo(() => {
    const current = [...latestOntologyNodes(foundation.ontology.nodes).values()]
      .filter(({ status }) => status !== 'descontinuado')
    return {
      macros: current.filter(({ kind }) => kind === 'macrodominio')
        .map(({ id, label }) => ({ id, label, searchKey: normalizeAtlasSearch(label) })),
      candidateNodes: current.filter(({ kind }) => kind !== 'macrodominio'),
    }
  }, [foundation.ontology.nodes])
  const term = normalizeAtlasSearch(query.trim())
  const nodes = macros.filter(({ searchKey }) => searchKey.includes(term))
  const catalogue = useMemo(() => catalogOpen ? <ul>{candidateNodes.map(({ id, label, kind }) =>
    <li key={id}><a href={atlasHref(id)}>{label}</a> · {kind}</li>
  )}</ul> : null, [catalogOpen, candidateNodes])
  const coverage = foundation.scientific_coverage
  const classCounts = coverageScope ? coverage.macros[coverageScope] : coverage.all
  const methodCounts = coverageScope ? coverage.method_coverage.macros[coverageScope] : coverage.method_coverage.all
  const multiMethodTargets = coverage.method_coverage.multi_method_targets
  const descriptivePairs = coverageScope ? multiMethodTargets?.macros[coverageScope] : multiMethodTargets?.all
  const navigation = new URLSearchParams(route.split('?')[1])
  return (
    <>
      <Heading title="Human Identity Atlas">Macrodomínios candidatos da ontologia. A classificação pode mudar com a revisão de evidências.</Heading>
      <p className="analysis-shortcut">
        <a className="text-link" href={analysisHref({ secao: 'cobertura-operacional' })}>
          Abrir cobertura operacional na Análise
        </a>
      </p>
      <DeferredView pending="Carregando a integração de evidências…" failure="Não foi possível carregar a integração de evidências.">
        <EvidenceIntegration key={route} nodes={foundation.ontology.nodes} relations={foundation.ontology.relations}
          initialNode={navigation.get('caracteristica') ?? ''} initialPerspective={navigation.get('perspectiva')}
          requestedReport={navigation.get('relatorio')} classLabels={coverage.labels} />
      </DeferredView>
      <DemonstrationReports foundation={foundation} />
      <label className="search">
        <Search size={20} aria-hidden="true" />
        <input type="search" aria-label="Buscar macrodomínios" placeholder="Buscar macrodomínios" value={query}
          onChange={(event) => setQuery(event.target.value)} />
      </label>
      <p className="muted" role="status">{nodes.length} de {macros.length} macrodomínios · Ontologia {foundation.ontology.release}</p>
      <ul className="atlas-list">{nodes.map(({ id, label }) => <li className="card" key={id}><a href={atlasHref(id)}>{label}</a></li>)}</ul>
      <details className="card panel" onToggle={(event) => setCatalogOpen(event.currentTarget.open)}>
        <summary>Subdomínios, construtos, facetas e nuances candidatos</summary>
        {catalogue}
      </details>
      <details className="card panel">
        <summary>Cobertura científica por classe</summary>
        <p>O catálogo conta conceitos, vínculos operacionais, atividades, experimentos e estudos documentados em colunas lógicas distintas. Uma classe de atividade descreve episódios.</p>
        <div className="digital-fields">
          <label>Macrodomínio da cobertura<select value={coverageScope} onChange={(event) => setCoverageScope(event.target.value)}>
            <option value="">Todos os macrodomínios (nós distintos)</option>
            {macros.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select></label>
        </div>
        <dl>{Object.entries(classCounts).map(([name, counts]) => <div key={name}>
          <dt>{coverage.labels[name]}</dt>
          <dd>{counts.catalogued} catalogados · {counts.operationalized} com indicador ligado · {counts.with_activity} com atividade · {counts.with_experiment} com experimento ({counts.with_automated_experiment} automatizado) · {counts.documented_psychometrics} com evidência de validade confirmada no SIRE</dd>
        </div>)}</dl>
        <h3>Indicadores vinculados a protocolos por método</h3>
        <p className="muted">Cada indicador conta uma vez no método. A ligação indica uma atividade disponível para investigação descritiva.</p>
        <dl>{Object.entries({ reflexao: 'Autorreflexão', observacao: 'Observação e experimentos', estudo: 'Estudo' }).map(([id, label]) =>
          <div key={id}><dt>{label}</dt><dd>{methodCounts[id] ?? 0}</dd></div>)}</dl>
        {descriptivePairs !== undefined && <p role="status">
          {descriptivePairs} {descriptivePairs === 1 ? 'elemento com atividades' : 'elementos com atividades'}
          {' '}de observação e autorreflexão. A comparação individual depende da compatibilidade dos registros.
        </p>}
      </details>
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
  const [personalActive, setPersonalActive] = useState(false)

  useEffect(() => {
    let active = true
    void api<{ profile: { active: boolean } | null }>('/personal')
      .then((data) => {
        if (active) setPersonalActive(Boolean(data.profile?.active))
      })
      .catch(() => {
        if (active) setPersonalActive(false)
      })
    return () => { active = false }
  }, [session.consent_active])

  return (
    <>
      <Heading title="Privacidade">Gerencie a demonstração sintética e as observações locais autorizadas.</Heading>
      {(personalActive || session.consent_active) && (
        <p className="analysis-shortcut">
          <a className="text-link" href={analysisHref({ secao: 'auditoria-proveniencia' })}>
            Abrir auditoria de proveniência na Análise
          </a>
        </p>
      )}
      {personalActive && (
        <p className="analysis-shortcut">
          <a className="text-link" href={analysisHref({ secao: 'governanca-consentimento' })}>
            Abrir auditoria de consentimento
          </a>
        </p>
      )}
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
