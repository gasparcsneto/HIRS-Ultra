import { useState } from 'react'
import { api } from './api'

interface Report {
  version: string
  seed: number
  cutoff: number
  decision: string
  fits: { design: string; context: [number, number]; interval: [[number, number], [number, number]];
    rmse: number; coverage: number; joint_log_density: number }[]
}
const labels: Record<string, string> = {
  independente: 'Referência independente',
  hierarquico: 'Compartilhamento parcial',
  hierarquico_prior_amplo: 'Compartilhamento com prior mais amplo',
}
const verdict: Record<string, string> = {
  apoio_no_ensaio: 'Ganho de previsão nas duas configurações hierárquicas deste ensaio.',
  abstencao_ganho_instavel: 'Abstenção. O ganho variou entre configurações.',
  suporte_insuficiente: 'Abstenção. Suporte contextual insuficiente.',
  falha_numerica: 'Abstenção. Falha numérica.',
}
const format = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })

export function MultilevelExperiment() {
  const [data, setData] = useState<Report>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function load() {
    setBusy(true)
    setError('')
    try { setData(await api('/research/multilevel-demo')) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Ensaio indisponível.') }
    finally { setBusy(false) }
  }

  return <section className="history">
    <h2>Estados em modelo multinível</h2>
    <p>Dois canais sintéticos compartilham informação sobre o efeito contextual. Cada canal pode ter observações ausentes.</p>
    {!data && <button className="button secondary" onClick={load} disabled={busy}>Consultar experimento multinível</button>}
    {error && <p role="alert" className="alert">{error}</p>}
    {data && <>
      <p>Protocolo {data.version} · Semente {data.seed} · Teste a partir do instante {data.cutoff}</p>
      <p role="status">{verdict[data.decision]}</p>
      {data.fits.map((fit) => <details className="card panel" key={fit.design}>
        <summary>{labels[fit.design]}</summary>
        <dl>
          <dt>Log-densidade</dt><dd>{format.format(fit.joint_log_density)}</dd>
          <dt>RMSE</dt><dd>{format.format(fit.rmse)}</dd>
          <dt>Cobertura marginal</dt><dd>{format.format(100 * fit.coverage)}%</dd>
          <dt>Efeitos contextuais e intervalos de 90%</dt><dd>{fit.context.map((effect, index) =>
            format.format(effect) + ' [' + fit.interval[index].map((x) => format.format(x)).join(' a ') + ']'
          ).join(' · ')}</dd>
        </dl>
      </details>)}
    </>}
  </section>
}
