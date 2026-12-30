import visualStimuli from '../../catalog/hmaa-visual-structure.json'
import verbalInterference from '../../catalog/hmaa-verbal-interference.json'
import simpleCue from '../../catalog/hmaa-simple-cue.json'
import { useEffect, useState, type FormEvent } from 'react'
import { api, send, type Foundation } from './api'
import { ResearchSessions, type SessionPlan } from './research-sessions'
import { ProfessionalResults } from './professional-results'
import { analysisHref } from './evidence-integration'
import priorListDesign from '../../catalog/hmaa-prior-list-intrusion.json'
import { lengthOptions, spatialOrderDesign, binaryDesign, confidenceLabels, priorListStimulus, verbalWords, type ExperimentReport } from './cognitive-activity'

type Context = 'estudo' | 'trabalho' | 'cotidiano'
interface Notebook {
  sessions: SessionPlan[]
  profile: { alias: string; active: boolean; revoked_at: string | null } | null
  entries: {
    id: string; activity_id: string; activity_label: string | null; activity_version: string; protocol_guide_version: string | null; context: Context | null
    recorded_at: string; narrative: string; experiment?: ExperimentReport
  }[]
}
const contexts: Record<Context, string> = { estudo: 'Estudo', trabalho: 'Trabalho', cotidiano: 'Cotidiano' }
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function PersonalResearch({ protocol, historyOnly = false }: { protocol: Foundation['personal_research']; historyOnly?: boolean }) {
  const [notebook, setNotebook] = useState<Notebook>()
  const [activityId, setActivityId] = useState(protocol.activities[0]?.id)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [entryId, setEntryId] = useState<string>()
  const activity = protocol.activities.find(({ id }) => id === activityId)
  const returnRoute = new URLSearchParams(location.hash.split('?')[1]).get('voltar') ?? ''
  const showReturn = notebook?.profile?.active
    && (returnRoute === '#avaliacoes-modulares' || returnRoute.startsWith('#avaliacoes-modulares?'))
  const returnToReport = historyOnly && new URLSearchParams(returnRoute.split('?')[1]).get('ir') === 'relatorio'

  async function load() {
    setNotebook(await api<Notebook>('/personal'))
  }
  async function perform(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Falha na pesquisa pessoal.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => { void perform(load) }, [])

  function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    void perform(async () => {
      await send('/personal/profile', {
        alias: values.get('alias'), consent_version: protocol.version, accepted: consent,
      })
      setConsent(false)
      await load()
    })
  }
  function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activity) return
    const form = event.currentTarget
    const values = new FormData(form)
    const narrative = String(values.get('narrative') ?? '').trim()
    void perform(async () => {
      if (!narrative || new TextEncoder().encode(narrative).length > protocol.max_bytes) {
        throw new Error('Escreva um registro dentro do limite de 4 KiB.')
      }
      const id = entryId ?? crypto.randomUUID()
      setEntryId(id)
      await send('/personal/entries', {
        id, activity_id: activity.id, activity_version: activity.version, context: values.get('context') || null, narrative,
      })
      form.reset()
      setEntryId(undefined)
      await load()
    })
  }
  function remove(path: string, message: string, revoke = false) {
    if (!window.confirm(message)) return
    void perform(async () => {
      if (revoke) await send(path, {})
      else await api(path, { method: 'DELETE' })
      await load()
    })
  }

  return <>
    <div className="heading">
      <h1>{historyOnly ? 'Histórico e acompanhamento' : 'Pesquisa pessoal'}</h1>
      <p>{historyOnly ? 'Consulte sessões, registros descritivos e resultados externos com sua proveniência.' : 'Faça registros voluntários e acompanhe sua investigação neste dispositivo.'}</p>
    </div>
    {error && <p role="alert" className="alert">{error}</p>}
    {showReturn && <a className="button" href={returnRoute}>
      {returnToReport ? 'Voltar ao relatório da área' : 'Voltar ao meu plano'}
    </a>}
    {!notebook && busy && <p role="status">Carregando registros…</p>}
    {historyOnly && notebook?.profile?.active && (
      <p className="analysis-shortcut">
        <a className="text-link" href={analysisHref({ secao: 'auditoria-longitudinal' })}>
          Abrir auditoria longitudinal na Análise
        </a>
      </p>
    )}
    {historyOnly && notebook?.profile?.active && (
      <p className="analysis-shortcut">
        <a className="text-link" href={analysisHref({ secao: 'registros-pessoais' })}>
          Abrir auditoria de registros pessoais na Análise
        </a>
      </p>
    )}
    {historyOnly && notebook && !notebook.profile && <p>O histórico aparece após o cadastro local. <a href="#pesquisa-pessoal">Abrir cadastro</a></p>}
    {!historyOnly && notebook && !notebook.profile?.active && <form className="card panel" onSubmit={register}>
      <h2>{notebook.profile ? 'Renovar consentimento' : 'Cadastro local'}</h2>
      <p>{protocol.text}</p>
      <fieldset className="digital-fields" disabled={busy}>
        <legend>Consentimento {protocol.version}</legend>
        <label>Apelido<input name="alias" defaultValue={notebook.profile?.alias} maxLength={60} autoComplete="off" required /></label>
        <label className="checkbox">
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          Aceito o registro local da pesquisa pessoal
        </label>
        <button className="button" disabled={!consent}>Confirmar cadastro e consentimento</button>
      </fieldset>
    </form>}
    {!historyOnly && notebook?.profile?.active && activity && <form className="card panel" onSubmit={record} onChange={() => setEntryId(undefined)}>
      <h2>Novo registro</h2>
      <p>Atividades originais de autorrelato e autorreflexão, sem pontuação ou diagnóstico.</p>
      <fieldset className="digital-fields" disabled={busy}>
        <legend>Atividade e contexto</legend>
        <label>Atividade<select value={activity.id} onChange={(event) => setActivityId(event.target.value)}>
          {protocol.activities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <p>{activity.prompt}</p>
        <label>Contexto<select name="context">
          <option value="">Sem contexto informado</option>
          {Object.entries(contexts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Meu registro<textarea name="narrative" rows={5} autoComplete="off" spellCheck={false} required /></label>
        <button className="button">Salvar registro</button>
      </fieldset>
    </form>}
    {notebook?.profile && <>
      <ResearchSessions plans={notebook.sessions} canWrite={notebook.profile.active} refresh={load} />
      <ProfessionalResults canWrite={notebook.profile.active} consentVersion={protocol.assessment_import_consent_version} />
      <section className="history">
        <h2>Relatório descritivo</h2>
        <p>{notebook.entries.length} {notebook.entries.length === 1 ? "registro local" : "registros locais"}. As contagens descrevem sua atividade neste laboratório.</p>
        <ul>
          {protocol.activities.map((item) => <li key={item.id}>
            {item.name} · {notebook.entries.filter((entry) => entry.activity_id === item.id).length}
          </li>)}
        </ul>
        <div className="actions">
          <a className="button secondary" href="/api/export" download>Exportar dados locais</a>
          {notebook.profile.active && <button className="button secondary" disabled={busy}
            onClick={() => remove('/personal/revoke', 'Revogar o consentimento para novos registros de pesquisa?', true)}>Revogar pesquisa pessoal</button>}
          <button className="button secondary" disabled={busy}
            onClick={() => remove('/personal', 'Excluir o cadastro e todos os registros da pesquisa pessoal?')}>Excluir pesquisa pessoal</button>
        </div>
      </section>
      <section className="history">
        <h2>Histórico pessoal</h2>
        {notebook.entries.length === 0 && <p>Nenhum registro pessoal salvo.</p>}
        {notebook.entries.map((entry) => <details className="card panel" key={entry.id}>
          <summary>{entry.activity_label ?? entry.activity_id} · {date.format(new Date(entry.recorded_at))}</summary>
          <p>{entry.context ? contexts[entry.context] : 'Sem contexto informado'} · Versão {entry.activity_version}
            {entry.protocol_guide_version && ` · Roteiro ${entry.protocol_guide_version}`}</p>
          {entry.experiment ? <ExperimentResult report={entry.experiment} /> : <p className="narrative">{entry.narrative}</p>}
          <button className="button secondary" disabled={busy}
            onClick={() => remove('/personal/entries/' + entry.id, 'Excluir este registro de pesquisa?')}>Excluir registro</button>
        </details>)}
      </section>
    </>}
    <section className="history">
      <h2>Outras formas de observar</h2>
      <div className="actions">
        <a className="button secondary" href="#dados-digitais">Importar texto voluntariamente</a>
        <a className="button secondary" href="#academy">Estudar na HIRS Academy</a>
        {historyOnly && !showReturn && <a className="button secondary" href="#avaliacoes-modulares">Voltar às avaliações modulares</a>}
      </div>
    </section>
  </>
}


function ExperimentResult({ report }: { report: ExperimentReport }) {
  const { draft, summary } = report
  const reaction = draft.block.kind === 'escolha_visual'
  const simpleReaction = draft.block.kind === 'sinal_visual_unico'
  const detection = summary.detection
  const verbal = draft.block.kind === 'memoria_verbal'
  const structure = summary.structure
  const design = binaryDesign(draft.block.kind)
  const conditions = summary.conditions ?? structure?.map((counts, i) => ({
    counts, label: i === 0 ? 'Figura inteira' : 'Símbolos pequenos', recognition: undefined, information: undefined, prospective: undefined, length_dispositions: undefined,
  }))
  const serial = draft.block.kind === 'evocacao_interferencia_verbal'
  const previewLabel = draft.block.kind === 'aviso_temporal' ? 'Janela anterior' : 'Exposição anterior'
  const recognizedFormat = draft.block.kind === 'pares_figura_palavra' ? 'pares' : 'padrões'
  const node = design?.indicator ?? (summary.prior_list ? priorListDesign.indicator
    : summary.spatial_order ? spatialOrderDesign.indicator : serial ? verbalInterference.indicator : structure ? 'hirs28-visual-global' : simpleReaction ? simpleCue.indicator : reaction ? 'hirs23-reacao-latencia' : detection ? 'hirs24-deteccao-resposta' : verbal ? 'hirs25-palavras-ordem' : 'hirs23-memoria-ordem')
  const ms = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
  const inputs: Record<string, string> = { teclado: 'Teclado', mouse: 'Mouse', toque: 'Toque', outro: 'Outro ou misto' }
  return <div className="cognitive-task">
    <p>{summary.trials} tentativas · {draft.interruptions} {draft.interruptions === 1 ? 'interrupção' : 'interrupções'} · {ms.format(draft.duration_ms / 1000)} s registrados · Dispositivo {({ computador: 'Computador', celular: 'Celular', tablet: 'Tablet', indefinido: 'Não informado' })[draft.device]}</p>
    {summary.prior_list ? <>
      <dl>{summary.prior_list.map((row, index) => <div key={index}>
        <dt>{index === 0 ? 'Menor semelhança ortográfica' : 'Maior semelhança ortográfica'}</dt>
        <dd>{row.valid} de {row.planned} janelas válidas · {row.timed_out} encerradas por tempo
          {' · '}{row.refused} recusas · {row.interrupted} interrupções</dd>
        {row.positions > 0 ? <dd>{row.earlier_choices} de {row.positions} posições com escolha da lista anterior
          {' · '}{row.unseen_choices} inéditas · {row.exact} em ordem · {row.misplaced} fora de ordem · {row.omissions} omitidas</dd>
          : <dd>Sem posições válidas nesta condição.</dd>}
      </div>)}</dl>
      {summary.prior_list.some((row) => row.valid === 0) && <p>Comparação indisponível. É preciso registrar ao menos uma janela válida em cada condição.</p>}
    </> : summary.spatial_order ? <dl>{(['direta', 'inversa'] as const).map((condition, index) => {
      const row = summary.spatial_order?.[index]
      return row && <div key={condition}>
        <dt>{spatialOrderDesign.labels[condition]}</dt>
        <dd>{row.completed} completas · {row.timed_out} encerradas por tempo · {row.refused} recusas · {row.interrupted} interrupções</dd>
        <dd>{row.positions.exact} de {row.positions.positions} posições esperadas em oportunidades completas
          {' · '}{row.positions.misplaced} fora de ordem · {row.positions.intrusions} fora do conjunto · {row.positions.omissions} omitidas</dd>
      </div>
    })}</dl> : summary.serial_recall ? <dl>{(['visual', 'verbal'] as const).map((condition, index) => {
      const count = summary.serial_recall?.[index]
      return count && <div key={condition}>
        <dt>{verbalInterference.labels[condition]}</dt>
        <dd>{count.exact} de {count.positions} palavras em ordem · {count.misplaced} fora de posição · {count.intrusions} intrusões · {count.omissions} omissões</dd>
      </div>
    })}</dl> : conditions ? <dl>{conditions.map(({ label, counts: condition, recognition, information, prospective, length_dispositions }) => <div key={label}>
      <dt>{label}</dt>
      {prospective ? <dd>{condition.correct} classificações esperadas · {condition.errors} divergências
        {' · '}{prospective.full_classification_omissions} omissões da classificação em janelas completas
        {' · '}{prospective.complete_marked} janelas completas com marca · {prospective.complete_unmarked} sem marca
        {' · '}{prospective.skipped} puladas · {prospective.interrupted} interrompidas · {prospective.partial_marked} marcas em janelas parciais</dd>
        : length_dispositions ? <dd>{condition.correct} de {condition.correct + condition.errors} escolhas compatíveis com a geometria
          {' · '}{length_dispositions.indeterminate} indeterminações · {length_dispositions.refused} recusas
          {' · '}{condition.omissions} omissões por tempo</dd>
        : information ? <dd>{condition.correct} respostas compatíveis com as premissas · {condition.errors} outras respostas
        {' · '}{information.insufficient_information} seleções de informação insuficiente
        {' · '}{information.voluntary_abstentions} recusas · {information.timed_omissions} omissões por tempo
        {' · '}{information.justifications} justificativas · {condition.confidence_responses} registros de confiança</dd>
        : <dd>{recognition
        ? `${recognition.hits} reconhecimentos corretos · ${recognition.false_alarms} falsos reconhecimentos · ${recognition.misses} ${recognizedFormat} vistos rejeitados · ${recognition.correct_rejections} distratores rejeitados`
        : `${condition.correct} ${draft.block.kind === 'previsao_com_retorno' ? 'previsões coincidentes com o retorno' : 'respostas esperadas'} · ${condition.errors} divergências`}
        {' · '}{condition.omissions} omissões · {condition.confidence_responses} registros de confiança</dd>}
    </div>)}</dl> : <p>{simpleReaction ? `${summary.exact} respostas na janela · ${summary.omissions} omissões · ${summary.early} acionamentos precoces · ${summary.long_frames} quadros demorados`
      : reaction ? `${summary.exact} escolhas exatas · ${summary.omissions} omissões · ${summary.early} acionamentos precoces · ${summary.long_frames} quadros longos`
      : detection ? `${detection.hits} detecções · ${detection.false_alarms} alarmes falsos · ${detection.misses} sinais perdidos · ${detection.correct_rejections} rejeições corretas · ${summary.omissions} omissões · ${detection.confidence_responses} registros de confiança`
      : verbal ? `${summary.exact} palavras em ordem · ${summary.misplaced} palavras lembradas fora da ordem`
      : `${summary.exact} posições em ordem · ${summary.misplaced} posições lembradas fora da ordem`}</p>}
    {(reaction || simpleReaction) && <p>Mediana descritiva de latência nas respostas elegíveis {summary.median_correct_latency_ms === null
      ? 'indisponível' : ms.format(summary.median_correct_latency_ms) + ' ms'}.</p>}
    {summary.confidence_accuracy && <p>Confiança registrada em {summary.confidence_accuracy.stated} respostas.
      {' '}{summary.confidence_accuracy.missing_among_answers} respostas sem confiança declarada.
      {' '}Erro quadrático médio das probabilidades de acerto nesta execução (Brier)
      {' '}{summary.confidence_accuracy.brier === null ? 'indisponível' : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(summary.confidence_accuracy.brier)}.</p>}
    {summary.rule_switch && <>
      <p>Trocas em que as regras dariam respostas diferentes · Apenas regra atual {summary.rule_switch.current_only}
        {' · '}Apenas regra anterior {summary.rule_switch.prior_only} · Omissões {summary.rule_switch.omitted_when_distinct}.</p>
      <p>Trocas em que as duas regras dariam a mesma resposta {summary.rule_switch.same_expected_answer}. Nesses casos, o registro não permite saber qual regra foi usada.</p>
    </>}
    <details>
      <summary>Condições por tentativa</summary>
      <ol>{draft.block.trials.map((trial, index) => {
        if ('planned_wait_ms' in trial) {
          return <li key={index}>Espera programada {ms.format(trial.planned_wait_ms)} ms · {trial.onset_ms === null
            ? `Acionamento antes da marca de apresentação, em ${ms.format(trial.end_ms)} ms`
            : `Apresentação registrada em ${ms.format(trial.onset_ms)} ms · ${trial.input
              ? `Resposta em ${ms.format(trial.end_ms - trial.onset_ms)} ms` : 'Sem resposta na janela'}`}
            {trial.frame_ms !== null && ` · Quadro ${ms.format(trial.frame_ms)} ms`}
            {trial.input && ` · ${inputs[trial.input]}`}
          </li>
        }
        if ('earlier_ms' in trial) {
          const end = { completa: 'Completa', tempo: 'Encerrada por tempo', recusa: 'Recusa voluntária', interrompida: 'Interrompida' }[trial.end]
          const knownFixture = draft.block.kind === 'reconstrucao_lista_recente'
            && draft.block.fixture_version === priorListDesign.version && index < priorListDesign.banks.length
          const condition = knownFixture && draft.block.kind === 'reconstrucao_lista_recente'
            ? (priorListStimulus(draft.block.form, index).close ? 'Maior semelhança ortográfica' : 'Menor semelhança ortográfica')
            : 'Condição da fixture indisponível'
          return <li key={index}>{condition} · {end}
            {trial.earlier_ms !== null && ' · Lista anterior ' + ms.format(trial.earlier_ms) + ' ms'}
            {trial.gap_ms !== null && ' · Pausa ' + ms.format(trial.gap_ms) + ' ms'}
            {trial.recent_ms !== null && ' · Lista recente ' + ms.format(trial.recent_ms) + ' ms'}
            {trial.recall_ms !== null && ' · Janela observada ' + ms.format(trial.recall_ms) + ' ms'}
            {trial.input && ' · ' + inputs[trial.input]}
          </li>
        }
        if ('shown_cells' in trial) {
          const rule = spatialOrderDesign.trials[index].condition
          const end = { completa: 'Completa', tempo: 'Encerrada por tempo', recusa: 'Recusa voluntária', interrompida: 'Interrompida' }[trial.end]
          return <li key={index}>{trial.rule_delay_ms === null ? 'Regra ainda não apresentada' : spatialOrderDesign.labels[rule]}
            {' · '}{end} · {trial.shown_cells} posições exibidas · Exposição de software {ms.format(trial.presentation_ms)} ms
            {trial.rule_delay_ms !== null && ' · Intervalo ' + ms.format(trial.rule_delay_ms) + ' ms'}
            {trial.recall_ms !== null && ' · Janela observada ' + ms.format(trial.recall_ms) + ' ms'}
            {' · '}{trial.choice.length ? 'Seleção ' + trial.choice.map((cell) => cell + 1).join(', ') : 'Sem seleção registrada'}
            {trial.input && ' · ' + inputs[trial.input]}
          </li>
        }
        const length = design?.trials[index].length_case
        if (design && length && 'signal_present' in trial) {
          const option = trial.object_choice === undefined ? undefined : length.options[trial.object_choice]
          const decision = option ? lengthOptions[option] : trial.length_disposition === 'indeterminacao' ? 'Não conseguiu determinar'
            : trial.length_disposition === 'recusa' ? 'Recusa voluntária' : 'Omissão por tempo'
          return <li key={index}>{design.labels[design.trials[index].condition]} · {decision}
            {' · '}Apresentação de software {ms.format(trial.onset_ms)} ms
            {trial.response_ms !== null && ' · Resposta em ' + ms.format(trial.response_ms - trial.onset_ms) + ' ms'}
            {trial.input && ' · ' + inputs[trial.input]}
          </li>
        }
        const information = design?.trials[index].information_case
        const window = 'prospective_window' in trial ? trial.prospective_window : undefined
        if (design && window && 'signal_present' in trial) {
          const end = { completa: 'Janela completa', pulada: 'Cartão pulado', interrompida: 'Exposição interrompida' }[window.end]
          const choice = trial.response === null ? 'Sem classificação registrada' : trial.response ? design.yes : design.no
          const action = window.action
          return <li key={index}>{design.labels[design.trials[index].condition]} · {choice} · {end}
            {' · '}{action ? 'Marca em ' + ms.format(action.at_ms - trial.onset_ms) + ' ms · ' + inputs[action.input]
              : window.end === 'completa' ? 'Sem marca' : 'Sem marca na parte observada'}
            {' · '}Janela de software {ms.format(window.ended_ms - trial.onset_ms)} ms
            {trial.response_ms !== null && ' · Classificação em ' + ms.format(trial.response_ms - trial.onset_ms) + ' ms'}
            {trial.input && ' · ' + inputs[trial.input]}
          </li>
        }
        const chosen = information && 'object_choice' in trial && trial.object_choice !== undefined
          ? information.options[trial.object_choice] : undefined
        return <li key={index}>
        {'latency_ms' in trial
          ? `Sinal ${trial.target === 0 ? 'esquerdo' : 'direito'} · ${trial.latency_ms === null ? 'Omissão' : (trial.choice === 0 ? 'Escolheu esquerda' : 'Escolheu direita') + ' em ' + ms.format(trial.latency_ms) + ' ms'} · Quadro ${trial.frame_ms} ms`
          : 'signal_present' in trial
            ? `${design && information ? `${design.labels[design.trials[index].condition]} · ${trial.information_detail?.kind === 'abstention' ? 'Recusa voluntária'
              : chosen === 'local_anterior' ? information.previous_place : chosen === 'local_atual' ? information.updated_place
                : chosen === 'informacao_insuficiente' ? 'Informação insuficiente' : 'Omissão por tempo'}`
              : design ? `${design.labels[design.trials[index].condition]} · ${design.trials[index].preview?.join(' / ') ? 'Material apresentado ' + design.trials[index].preview?.join(' / ') + ' · ' : ''}${design.trials[index].display} · ${trial.response === null ? 'Omissão' : trial.response ? design.yes : design.no}${draft.block.kind === 'previsao_com_retorno' ? ' · Retorno ' + (trial.signal_present ? 'círculo' : 'quadrado') : ''}`
              : structure
              ? `${visualStimuli[index].focus === 'global' ? 'Figura inteira' : 'Símbolos pequenos'} · Forma pedida ${trial.signal_present ? 'cruz' : 'quadrado'} · ${trial.response === null ? 'Omissão' : trial.response ? 'Respondeu cruz' : 'Respondeu quadrado'}`
              : `Triângulo ${trial.signal_present ? 'presente' : 'ausente'} · ${trial.response === null ? 'Omissão' : trial.response ? 'Respondeu presente' : 'Respondeu ausente'}`} · Apresentação de software ${trial.onset_ms} ms${trial.preview_ms === undefined ? '' : ' · ' + previewLabel + ' ' + trial.preview_ms + ' ms'} · ${trial.response_ms === null ? 'Sem evento de resposta' : 'Latência de software ' + (trial.response_ms - trial.onset_ms) + ' ms'} · Quadro ${trial.frame_ms} ms · Confiança ${trial.confidence === null ? 'não declarada' : confidenceLabels(draft.block.kind)[trial.confidence - 1]}`
          : 'pair' in trial
            ? `Par ${trial.pair} · ${verbalInterference.labels[trial.condition]} · Palavras ${trial.target.map((i) => verbalInterference.word_bank[i]).join(', ')} · Resposta ${trial.choice.map((i) => i === null ? 'omissão' : verbalInterference.word_bank[i] ?? 'intrusão não transcrita').join(', ')} · Exposição ${trial.presentation_ms} ms · Intervalo ${trial.interval_ms} ms · Evocação ${trial.recall_ms} ms`
          : 'option_order' in trial
            ? `Palavras ${trial.target.map((i) => verbalWords[i]).join(', ')} · Resposta ${trial.choice.map((i) => verbalWords[i]).join(', ')} · Ordem das opções ${trial.option_order.map((i) => verbalWords[i]).join(', ')} · Exposição ${trial.presentation_ms} ms · Seleção ${trial.recall_ms} ms`
          : `Posições ${trial.target.map((cell) => cell + 1).join(', ')} · Resposta ${trial.choice.map((cell) => cell + 1).join(', ')} · Exposição ${trial.presentation_ms} ms`}
        {trial.input && ' · ' + inputs[trial.input]}
        {'preview_slots_ms' in trial && trial.preview_slots_ms && ` · Janelas do navegador ${trial.preview_slots_ms.join(' e ')} ms`}
        {!information && 'object_choice' in trial && trial.object_choice !== undefined && ` · Escolheu figura ${trial.object_choice + 1}`}
      </li>})}</ol>
      {!!draft.interruption_events?.length && <ul>{draft.interruption_events.map((event, index) => <li key={index}>
        {({ pagina_oculta: 'Página oculta', perda_de_foco: 'Perda de foco', manual: 'Interrupção manual ou pausa',
          temporizacao_irregular: 'Temporização fora da janela do navegador' })[event.reason]}
        {' após ' + ms.format(event.elapsed_ms / 1000) + ' s de atividade'}
      </li>)}</ul>}
    </details>
    <p>{summary.interpretation}</p>
    <a href={'#atlas?caracteristica=' + node}>Consultar indicador no Atlas</a>
  </div>
}
