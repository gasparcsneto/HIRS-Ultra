import { useState } from 'react'
import type { Foundation } from './api'
import { planningMethods } from './assessment'
import { atlasHref } from './evidence-integration'

const examples = [
  { id: 'rotina_uma_atividade', observation: 'Uma leitura fictícia foi registrada como atividade de estudo.' },
  { id: 'tempo_de_estudo', observation: 'Um bloco fictício de leitura durou 8 minutos segundo o registro ilustrativo.' },
  { id: 'entrevista_identidade', observation: 'O roteiro fictício separou a ação relatada da interpretação dada depois.' },
  { id: 'comparar_confianca_com_retorno', observation: 'Em dois registros fictícios, a confiança declarada foi semelhante e o desfecho descrito foi diferente.' },
  { id: 'revisitar_a_propria_narrativa', observation: 'Dois relatos fictícios do mesmo episódio diferiram sobre o motivo atribuído à ação.' },
]

export function DemonstrationReports({ foundation }: { foundation: Foundation }) {
  const [level, setLevel] = useState(1)
  const { levels, protocols } = foundation.hmaa_library
  const sample = examples[level - 1]
  const activity = protocols.find((protocol) => protocol.id === sample.id)
  const protocol = activity?.protocol
  if (!activity || !protocol) return null
  const name = foundation.ontology.nodes.find((node) => node.id === protocol.atlas_node)?.label ?? protocol.atlas_node

  return <details className="card panel">
    <summary>Relatórios sintéticos de demonstração</summary>
    <p>Exemplos fictícios para explorar a apresentação dos cinco níveis. Eles não entram no histórico nem na cobertura da investigação pessoal.</p>
    <label>Nível do relatório de demonstração<select value={level} onChange={(event) => setLevel(Number(event.target.value))}>
      {levels.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <h2>{levels.find((item) => item.id === level)?.name} · demonstração sintética</h2>
    <dl>
      <dt>Atividade de exemplo</dt><dd>{activity.title} · {activity.minutes} min estimados</dd>
      <dt>Registro fictício</dt><dd>{sample.observation}</dd>
      <dt>Definição no Atlas</dt><dd><a href={atlasHref(protocol.atlas_node, 'processual')}>{name}</a></dd>
      {level >= 2 && <><dt>Método e contexto ilustrados</dt><dd>{planningMethods[activity.method]} · Estudo · um exemplo localizado</dd></>}
      {level >= 3 && <><dt>Proveniência</dt><dd>Exemplo editorial fictício para o protocolo {activity.edition}, roteiro {protocol.execution.version}.</dd></>}
      {level >= 4 && <><dt>Temporalidade e discordância</dt><dd>Dois registros ilustrativos, sem estimativa longitudinal. A diferença é exibida como ponto para revisão.</dd></>}
      {level === 5 && <><dt>Lacuna e abstenção</dt><dd>Faltam medidas comparáveis e critérios de calibração. A incerteza psicométrica fica indeterminada.</dd></>}
      <dt>Limitação do protocolo</dt><dd>{protocol.limitation}</dd>
    </dl>
  </details>
}
