import type { Foundation } from './api'

export function Adaptation({ protocol }: { protocol: Foundation['tpae'] }) {
  return <details className="card panel">
    <summary>Adaptação transcultural de instrumentos</summary>
    <p>Curadoria de edições e traduções para português brasileiro. A decisão de aplicação depende de revisão especializada e dos direitos para a finalidade.</p>
    <ol>{protocol.stages.map((step) => <li key={step.id}>{step.label}</li>)}</ol>
    <p>Traduções independentes, reconciliação e retrotradução precedem a revisão semântica e conceitual.</p>
    <ul>{protocol.examples.map((entry) => <li key={entry.id}>{entry.edition} · {entry.reason}</li>)}</ul>
    <a href={protocol.source}>Diretrizes da International Test Commission</a>
  </details>
}
