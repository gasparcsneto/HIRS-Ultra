# Arquitetura multiagente

| Papel previsto | Proposta de saída | Autoridade |
| --- | --- | --- |
| Curadoria | Fichas bibliográficas e fontes com identificador estável | Propor, com revisão das fontes |
| Ontologia | Alterações de revisão, relações e possíveis sobreposições | Propor diferenças para aprovação |
| Métodos | Plano de análise, simulações e verificações | Executar somente trabalhos autorizados e reprodutíveis |
| Evidência | Classificação, proveniência, ressalvas e hipóteses concorrentes | Sinalizar divergências e lacunas |
| Privacidade | Revisão de dados necessários, escopo e permissões | Bloquear saída ou solicitar revisão humana |
| Relato | Minuta com origem, limitações e versões | Apresentar minuta, sujeita a revisão |

A orquestração futura recebe uma tarefa com identificador, ator, finalidade,
permissões e versão do protocolo. A saída referencia insumos versionados,
parâmetros, modelo e execução. A fronteira de autorização separa catálogo público,
ambiente sintético e armazenamento privado. Por padrão, os papéis recebem apenas
catálogo público ou dados sintéticos. Qualquer trânsito de dados pessoais para
IA externa depende de consentimento específico e avaliação jurídica e técnica.

Trate fontes e saídas de modelo como conteúdo a ser verificado. Alterações
de comprovação científica, pontuação, acesso, exportação ou exclusão passam por
controle de autorização. Revisão humana resolve divergências e aprova
interpretações. Nesta fase, a aplicação opera sem agentes em execução e sem
chamadas a provedores de IA.

## Integração prevista com DPE e DCHIM

O DPE produz observações autorizadas com método, proveniência e escopo de uso.
O DCHIM executa ajustes reproduzíveis e retorna evidências, diagnósticos,
intervalos, comparação e abstenção. Agentes de métodos e evidência podem
propor desenhos, revisar efeitos de método e explicar limitações do relatório.
O acesso a entradas digitais, a promoção de uma família e a autorização de
inferência permanecem sujeitos à revisão humana. Uma saída de agente não
altera os resultados calculados nem habilita fontes. [Arquitetura científica](dpe-dchim.md)

O primeiro fluxo operacional executa três agentes de curadoria com regras
versionadas e entrada pública. O agente crítico emite abstenção ou encaminha
para decisão humana. Os agentes não recebem fontes DPE ou narrativas.
[Contratos e limites](curadoria-cientifica.md)
