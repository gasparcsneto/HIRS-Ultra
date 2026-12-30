import { useEffect, useState, type FormEvent } from 'react'
import fieldCatalogue from '../../catalog/dpe-indicator-fields.json'
import { api, send, type Foundation } from './api'
import { analysisHref, atlasHref } from './evidence-integration'

type Channel = 'arquivo_txt' | 'arquivo_json' | 'arquivo_csv' | 'texto_colado'
type Observation = {
  id: string
  channel: Channel
  context: 'estudo' | 'trabalho' | 'cotidiano' | null
  consent_version: string
  extractor_version: string
  recorded_at: string
  revoked_at: string | null
  missing_reason: 'indisponivel' | null
  characters: number | null
  words: number | null
  distinct_words: number | null
  nonempty_lines: number | null
  document_units: number | null
  punctuation_marks: number | null
  paragraph_blocks: number | null
  mattr20: number | null
  theme: keyof typeof themes | null
}
const names = { arquivo_txt: 'Arquivo TXT', arquivo_json: 'Arquivo JSON', arquivo_csv: 'Arquivo CSV', texto_colado: 'Texto colado' }
const themes = { aprendizagem: 'Aprendizagem', projeto: 'Projeto', rotina: 'Rotina', comunicacao: 'Comunicação' }
const accepts = { arquivo_txt: '.txt,text/plain', arquivo_json: '.json,application/json', arquivo_csv: '.csv,text/csv' }
const ratio = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const contexts = { estudo: 'Estudo', trabalho: 'Trabalho', cotidiano: 'Cotidiano' }
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

function fieldLabel(source: Observation, field: keyof typeof fieldCatalogue.fields, label: string) {
  if (source.extractor_version !== fieldCatalogue.extractor_version || source[field] === null) return label
  return <a href={atlasHref(fieldCatalogue.fields[field], 'processual')}>{label}</a>
}

export function DigitalSources({ protocol }: { protocol: Foundation['digital_consent'] }) {
  const [channel, setChannel] = useState<Channel>('texto_colado')
  const [missing, setMissing] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sources, setSources] = useState<Observation[]>()
  const [retryId, setRetryId] = useState<string>()
  const [contextFilter, setContextFilter] = useState('todos')

  async function load() {
    setSources(await api<Observation[]>('/dpe/sources'))
  }
  async function perform(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Falha ao processar a fonte.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => { void perform(load) }, [])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    void perform(async () => {
      let text = String(values.get('text') ?? '')
      if (!missing && channel !== 'texto_colado') {
        const file = values.get('file')
        if (!(file instanceof File) || file.size < 1 || file.size > protocol.max_bytes) {
          throw new Error('Escolha um arquivo UTF-8 dentro do limite.')
        }
        text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      }
      if (!missing && (text.trim() === '' || new TextEncoder().encode(text).length > protocol.max_bytes)) {
        throw new Error('Informe um texto não vazio dentro do limite.')
      }
      const id = retryId ?? crypto.randomUUID()
      setRetryId(id)
      await send('/dpe/import', {
        id, channel, accepted, consent_version: protocol.version, context: values.get('context') || null, theme: values.get('theme') || null,
        content: missing ? { kind: 'indisponivel' } : { kind: 'texto', text },
      })
      form.reset()
      setAccepted(false)
      setMissing(false)
      setRetryId(undefined)
      await load()
    })
  }

  function remove(source: Observation, revoke: boolean) {
    const action = revoke ? 'Revogar o consentimento e remover as contagens desta fonte?' : 'Excluir o registro desta fonte?'
    if (!window.confirm(action)) return
    void perform(async () => {
      const route = '/dpe/sources/' + source.id
      await (revoke ? send(route + '/revoke', {}) : api(route, { method: 'DELETE' }))
      await load()
    })
  }

  const days = new Map<string, { available: number; missing: number; words: number; lines: number; measuredLines: number; marks: number; measuredMarks: number; punctuation: number; punctuationWords: number }>()
  const topicDays = new Map<string, Set<string>>()
  for (const source of sources ?? []) {
    if (source.revoked_at) continue
    if (contextFilter !== 'todos' && contextFilter !== (source.context ?? 'sem_contexto')) continue
    const day = source.recorded_at.slice(0, 10)
    const label = [day, source.context ? contexts[source.context] : 'Sem contexto', names[source.channel], 'Método ' + source.extractor_version].join(' · ')
    const counts = days.get(label) ?? { available: 0, missing: 0, words: 0, lines: 0, measuredLines: 0, marks: 0, measuredMarks: 0, punctuation: 0, punctuationWords: 0 }
    if (source.missing_reason) counts.missing += 1
    else {
      counts.available += 1
      counts.words += source.words ?? 0
      if (source.nonempty_lines !== null) {
        counts.lines += source.nonempty_lines
        counts.measuredLines += 1
      }
      if (source.punctuation_marks !== null) {
        counts.marks += source.punctuation_marks
        counts.measuredMarks += 1
        if (source.words !== null && source.words > 0) {
          counts.punctuation += source.punctuation_marks
          counts.punctuationWords += source.words
        }
      }
    }
    days.set(label, counts)
    if (source.theme && !source.missing_reason) {
      const topic = themes[source.theme]
      const dated = topicDays.get(topic) ?? new Set<string>()
      dated.add(day)
      topicDays.set(topic, dated)
    }
  }

  return <>
    <div className="heading">
      <h1>Observações digitais</h1>
      <p>Importe voluntariamente um texto para observar contagens, contexto declarado e histórico local.</p>
    </div>
    <p className="analysis-shortcut">
      <a className="text-link" href={analysisHref({ secao: 'fontes-digitais' })}>
        Abrir auditoria de fontes digitais na Análise
      </a>
    </p>
    {error && <div className="alert" role="alert">{error}</div>}
    <form className="card panel" onSubmit={submit} onChange={(event) => {
      setRetryId(undefined)
      if (!event.target.matches('[name=accepted]')) setAccepted(false)
    }}>
      <h2>Registrar fonte</h2>
      <fieldset className="digital-fields" disabled={busy}>
        <legend>Dados da fonte</legend>
        <label>Origem
          <select value={channel} onChange={(event) => setChannel(event.target.value as Channel)}>
            {Object.entries(names).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Contexto declarado
          <select name="context">
            <option value="">Sem contexto informado</option>
            {Object.entries(contexts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Tema declarado<select name="theme">
          <option value="">Sem tema informado</option>
          {Object.entries(themes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label className="checkbox">
          <input type="checkbox" checked={missing} onChange={(event) => setMissing(event.target.checked)} />
          Fonte indisponível
        </label>
        {!missing && (channel !== 'texto_colado'
          ? <label>{names[channel]} em UTF-8<input type="file" key={channel} name="file" accept={accepts[channel]} required /></label>
          : <label>Texto<textarea name="text" rows={4} autoComplete="off" spellCheck={false} required /></label>)}
        {channel === 'arquivo_json' && <p>Use uma lista de objetos, cada um com um único campo de texto chamado <code>texto</code>.</p>}
        {channel === 'arquivo_csv' && <p>Use um CSV com cabeçalho <code>texto</code> e uma única coluna.</p>}
        <p>Limite de {protocol.max_bytes / 1024} KiB por fonte. {protocol.text}</p>
        <label className="checkbox">
          <input type="checkbox" name="accepted" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
          Consentir com o processamento desta fonte
        </label>
        <button className="button" disabled={!accepted || busy}>Registrar observação</button>
      </fieldset>
    </form>
    {sources?.some((source) => !source.revoked_at) && <section className="history">
      <h2>Histórico diário por contexto</h2>
      <p>Dia da ingestão em UTC. Os totais agrupam fontes do mesmo contexto, formato e método de extração. Fontes revogadas saem do resumo.</p>
      <label>Filtrar histórico por contexto <select value={contextFilter} onChange={(event) => setContextFilter(event.target.value)}>
        <option value="todos">Todos os contextos</option>
        <option value="sem_contexto">Sem contexto</option>
        {Object.entries(contexts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {days.size === 0 && <p>Sem registros para este contexto.</p>}
      <ul>{[...days].sort(([a], [b]) => b.localeCompare(a)).map(([label, counts]) => <li key={label}>
        {label} · Disponíveis {counts.available} · Ausentes {counts.missing}
        {counts.available > 0 && ` · ${counts.words} palavras nas fontes disponíveis`}
        {counts.measuredLines > 0 && ` · ${counts.lines} linhas não vazias em ${counts.measuredLines} fonte(s)`}
        {counts.measuredMarks > 0 && ` · ${counts.marks} sinais de pontuação em ${counts.measuredMarks} fonte(s)`}
        {counts.punctuationWords > 0 && ` · ${ratio.format(100 * counts.punctuation / counts.punctuationWords)} sinais por 100 palavras (em ${counts.punctuationWords} palavras)`}
      </li>)}</ul>
    </section>}
    {topicDays.size > 0 && <section className="history">
      <h2>Recorrência de temas declarados</h2>
      <p>Dias com pelo menos uma fonte disponível marcada com o tema.</p>
      <ul>{[...topicDays].map(([theme, dated]) => <li key={theme}>{theme} · {dated.size} dia(s) · {[...dated].join(', ')}</li>)}</ul>
    </section>}
    <section className="history">
      <h2>Fontes registradas</h2>
      {sources?.length === 0 && <p>Nenhuma fonte registrada.</p>}
      {sources?.map((source) => <article className="card panel" key={source.id}>
        <h3>{names[source.channel]}</h3>
        <p>{date.format(new Date(source.recorded_at))} · Consentimento {source.consent_version} · Método {source.extractor_version}</p>
        <p className="muted">Fonte {source.id}</p>
        {source.revoked_at
          ? <p>Consentimento revogado em {date.format(new Date(source.revoked_at))}.</p>
          : <>
            <p>Contexto {source.context ? contexts[source.context] : 'não informado'}.</p>
            {source.theme && <p>Tema {themes[source.theme]}.</p>}
            {source.missing_reason ? <p>Texto indisponível. Contagens ausentes.</p> : <dl>
              <dt>{fieldLabel(source, 'characters', 'Caracteres')}</dt><dd>{source.characters}</dd>
              <dt>{fieldLabel(source, 'words', 'Palavras')}</dt><dd>{source.words}</dd>
              <dt>{fieldLabel(source, 'distinct_words', 'Formas distintas')}</dt><dd>{source.distinct_words}</dd>
              <dt>Formas por palavra</dt><dd>{source.words && source.distinct_words !== null ? ratio.format(source.distinct_words / source.words) : 'Indisponível'}</dd>
              <dt>{fieldLabel(source, 'document_units', 'Unidades importadas')}</dt><dd>{source.document_units ?? 'Não medido nesta versão'}</dd>
              <dt>{fieldLabel(source, 'punctuation_marks', 'Marcas de pontuação')}</dt><dd>{source.punctuation_marks ?? 'Não medido nesta versão'}</dd>
              <dt>Sinais por 100 palavras</dt><dd>{source.words !== null && source.words > 0 && source.punctuation_marks !== null ? ratio.format(100 * source.punctuation_marks / source.words) : 'Indisponível'}</dd>
              <dt>{fieldLabel(source, 'paragraph_blocks', 'Blocos separados por linhas vazias')}</dt><dd>{source.paragraph_blocks ?? 'Não medido nesta versão'}</dd>
              <dt>{fieldLabel(source, 'mattr20', 'Diversidade lexical em janelas de 20 palavras')}</dt><dd>{source.mattr20 == null ? "Indisponível" : ratio.format(source.mattr20)}</dd>
              <dt>Palavras por bloco</dt><dd>{source.paragraph_blocks && source.words !== null ? ratio.format(source.words / source.paragraph_blocks) : 'Indisponível'}</dd>
              <dt>{fieldLabel(source, 'nonempty_lines', 'Linhas não vazias')}</dt><dd>{source.nonempty_lines ?? 'Não medido nesta versão'}</dd>
            </dl>}
          </>}
        <div className="actions">
          {!source.revoked_at && <button className="button secondary" disabled={busy} onClick={() => remove(source, true)}>Revogar fonte</button>}
          <button className="button secondary" disabled={busy} onClick={() => remove(source, false)}>Excluir fonte</button>
        </div>
      </article>)}
    </section>
  </>
}
