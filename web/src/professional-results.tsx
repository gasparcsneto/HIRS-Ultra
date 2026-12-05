import { useEffect, useState, type FormEvent } from 'react'
import { api, send } from './api'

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
  const [retryId, setRetryId] = useState<string>()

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
      if (!(file instanceof File) || file.size === 0 || file.size > 2048) {
        throw new Error('Escolha um arquivo JSON de até 2 KiB.')
      }
      const payload: unknown = JSON.parse(await file.text())
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new Error('O arquivo deve conter um único objeto de resultado.')
      }
      const id = retryId ?? crypto.randomUUID()
      setRetryId(id)
      await send(route, { id, result: payload, accepted, consent_version: consentVersion })
      form.reset()
      setAccepted(false)
      setRetryId(undefined)
    })
  }

  return <section className="history">
    <h2>Resultados de avaliações externas</h2>
    <p>Guarde o valor informado por um profissional junto à edição e à referência de origem. A identificação é declarada no registro.</p>
    {failure && <p role="alert" className="alert">{failure}</p>}
    {canWrite && <form onSubmit={importResult} className="card panel" onChange={(event) => {
      if (event.target instanceof HTMLInputElement && event.target.name === 'file') {
        setAccepted(false)
        setRetryId(undefined)
      }
    }}>
      <fieldset className="digital-fields" disabled={busy}>
        <legend>Importar resultado estruturado</legend>
        <label>Arquivo de resultado JSON<input type="file" name="file" accept=".json,application/json" required /></label>
        <details>
          <summary>Campos do arquivo</summary>
          <p><code>instrument</code>, <code>edition</code>, <code>measure</code>, <code>reported_value</code> (numérico),
            {' '}<code>unit</code>, <code>assessed_on</code> (AAAA-MM-DD), <code>professional_reference</code> e
            {' '}<code>document_sha256</code> (opcional). Transcreva apenas o resultado agregado e os dados de procedência.</p>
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
