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
