import { useEffect, useState, type FormEvent } from 'react'
import { api, send } from './api'
import { analysisHref } from './evidence-integration'

interface Result {
  id: string
  instrument: string
  edition: string
  measure: string
  reported_value: number
  unit: string
  assessed_on: string
  professional_reference: string
  document_sha256: string | null
}
const route = '/personal/assessments'
const numeric = new Intl.NumberFormat('pt-BR', { maximumSignificantDigits: 15 })

export function ProfessionalResults({ canWrite, consentVersion }: { canWrite: boolean; consentVersion: string }) {
  const [results, setResults] = useState<Result[]>([])
  const [busy, setBusy] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [failure, setFailure] = useState('')
  const [retryIds, setRetryIds] = useState<string[]>()

  async function load() { setResults(await api<Result[]>(route)) }
  async function perform(action: () => Promise<unknown>) {
    setBusy(true)
    setFailure('')
    try { await action(); await load() }
    catch (error) { setFailure(error instanceof Error ? error.message : 'Não foi possível atualizar os resultados.') }
    finally { setBusy(false) }
  }
  useEffect(() => { void perform(async () => {}) }, [])

  function importResult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const file = new FormData(form).get('file')
    void perform(async () => {
      if (!(file instanceof File) || file.size === 0 || file.size > 16 * 1024) {
        throw new Error('Escolha um arquivo JSON de até 16 KiB.')
      }
      const payload: unknown = JSON.parse(await file.text())
      const records = Array.isArray(payload) ? payload : [payload]
      if (records.length < 1 || records.length > 12 || records.some((record) => !record || typeof record !== 'object' || Array.isArray(record))) {
        throw new Error('O arquivo deve conter de um a doze objetos de resultado.')
      }
      const ids = retryIds ?? records.map(() => crypto.randomUUID())
      setRetryIds(ids)
      await send(route + '/batch', records.map((result, index) => ({ id: ids[index], result, accepted, consent_version: consentVersion })))
      form.reset()
      setAccepted(false)
      setRetryIds(undefined)
    })
  }

  return <section className="history">
    <h2>Resultados de avaliações externas</h2>
    <p>Guarde o valor informado por um profissional junto à edição e à referência de origem. A identificação é declarada no registro.</p>
    <p className="analysis-shortcut">
      <a className="text-link" href={analysisHref({ secao: 'avaliacoes-externas' })}>
        Abrir auditoria de avaliações externas na Análise
      </a>
    </p>
    {failure && <p role="alert" className="alert">{failure}</p>}
    {canWrite && <form onSubmit={importResult} className="card panel" onChange={(event) => {
      if (event.target instanceof HTMLInputElement && event.target.name === 'file') {
        setAccepted(false)
        setRetryIds(undefined)
      }
    }}>
      <fieldset className="digital-fields" disabled={busy}>
        <legend>Importar resultado estruturado</legend>
        <label>Arquivo de resultado JSON<input type="file" name="file" accept=".json,application/json" required /></label>
        <details>
          <summary>Campos do arquivo</summary>
          <p><code>instrument</code>, <code>edition</code>, <code>measure</code>, <code>reported_value</code> (numérico),
            {' '}<code>unit</code>, <code>assessed_on</code> (AAAA-MM-DD), <code>professional_reference</code> e
            {' '}<code>document_sha256</code> (opcional). Use um objeto ou uma lista de até doze medidas agregadas com procedência.</p>
        </details>
        <label className="checkbox">
          <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
          Autorizo o armazenamento local cifrado deste resultado
        </label>
        <button className="button" disabled={!accepted}>Importar resultado</button>
      </fieldset>
    </form>}
    {results.map((result) => <article className="card panel" key={result.id}>
      <h3>{result.instrument} · {result.edition}</h3>
      <p>{result.measure} · {numeric.format(result.reported_value)} {result.unit}</p>
      <p>{result.assessed_on} · Referência profissional declarada {result.professional_reference}</p>
      {result.document_sha256 && <p className="narrative">SHA256 declarado {result.document_sha256}</p>}
      <button className="button secondary" disabled={busy} onClick={() => {
        if (window.confirm('Excluir este resultado do laboratório?')) void perform(() => api(route + '/' + result.id, { method: 'DELETE' }))
      }}>Excluir resultado</button>
    </article>)}
  </section>
}
