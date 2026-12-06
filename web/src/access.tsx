import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { api, send } from './api'

export function OwnerAccess({ children }: { children: (logout: () => Promise<void>) => ReactNode }) {
  const [session, setSession] = useState<'checking' | 'open' | 'locked'>('checking')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const request = new AbortController()
    const lock = () => setSession('locked')
    window.addEventListener('hirs-session-ended', lock)
    api('/auth/status', { signal: request.signal }).then(() => setSession('open')).catch(() => {
      if (!request.signal.aborted) lock()
    })
    return () => {
      request.abort()
      window.removeEventListener('hirs-session-ended', lock)
    }
  }, [])

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const secret = String(new FormData(form).get('secret') ?? '').trim()
    form.reset()
    setBusy(true)
    setError('')
    try {
      await send('/auth/login', { secret })
      setSession('open')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Entrada indisponível.')
    } finally {
      setBusy(false)
    }
  }

  async function leave() {
    await send('/auth/logout', {})
    setSession('locked')
  }

  if (session === 'open') return children(leave)
  return <main className="card panel access-panel">
    <h1>Acesso ao HIRS Ultra</h1>
    {session === 'checking' ? <p role="status">Verificando sessão local…</p> : <form onSubmit={enter} className="digital-fields">
      <label>Chave de acesso local
        <input name="secret" type="password" autoComplete="current-password" maxLength={64} required />
      </label>
      {error && <p className="alert" role="alert">{error}</p>}
      <button className="button" disabled={busy}>Entrar</button>
    </form>}
  </main>
}
