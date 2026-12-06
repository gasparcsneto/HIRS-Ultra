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
interpretações. A alpha executa regras determinísticas de curadoria em memória.
O processo de curadoria carece de conectores externos e opera sobre fontes
públicas incorporadas à compilação.

## Integração prevista com DPE e DCHIM

O DPE produz observações autorizadas com método, proveniência e escopo de uso.
O DCHIM executa ajustes reproduzíveis e retorna evidências, diagnósticos,
intervalos, comparação e abstenção. Agentes de métodos e evidência podem
propor desenhos, revisar efeitos de método e explicar limitações do relatório.
O acesso a entradas digitais, a promoção de uma família e a autorização de
inferência permanecem sujeitos à revisão humana. Uma saída de agente não
altera os resultados calculados nem habilita fontes. [Arquitetura científica](dpe-dchim.md)

O SIRE encadeia quatro agentes de curadoria com regras versionadas e entradas
públicas. Proveniência examina fontes e direitos. Metodologia examina edição,
pontuação, validade e situação regulatória. Conformidade verifica os campos e
referências do dossiê. Revisão crítica consolida os achados e emite abstenção ou
encaminha para decisão humana. A API publica a versão das regras e os códigos de
pendência. Os contratos recebem apenas registros públicos tipados. [SIRE](sire.md)

Na revisão de aceleração, a busca bibliográfica executa em processo
separado e produz JSON com consulta, versão, fontes e registros candidatos.
A revisão metodológica e psicométrica registra correspondência de edição,
desenho, população e limites em um lote vinculado à captura. A revisão
crítica e ética mantém o bloqueio quando o uso carece de permissão
ou avaliação qualificada. Os experimentos de estatística e modelagem
geram diagnósticos rastreáveis em Rust e a decisão sintética de abstenção.
Cada contrato preserva o acesso público ou sintético da entrada.
[Pipeline](sire-pipeline.md)

No SKAE, o coletor recebe só planos bibliográficos versionados e conserva
metadados e hashes de páginas em base separada. O estágio de resolução
preserva identificadores e alerta para coincidências de títulos. O
estágio de revisão valida a vinculação ao lote, à edição e aos trechos
citados. A associação de características usa mapeamentos públicos do
Atlas. Nenhuma dessas etapas tem acesso ao banco do laboratório.
[SKAE](skae.md)

A verificação de metadados do Open Test Archive usa um contrato de lote
público com DOI, título, tipo de recurso e fonte. Ela alimenta a triagem
bibliográfica. O revisor humano continua responsável por resolver
redundâncias conceituais, relacionar edições brasileiras e conferir
direitos e evidências por finalidade. O planejador individual é uma
operação local do servidor com consentimento e sessão. Seu contrato de
contagens fica fora dos processos de curadoria.

A matriz de 18 papéis está em [scientific-roles.json](../catalog/scientific-roles.json).
O estado ativo identifica código existente nos subsistemas. O estado
contrato identifica um papel que requer execução humana ou ambiente
de tradução autorizado. Os contratos do TPAE exigem entradas e
saídas vinculadas à edição, segregação entre os tradutores e
parecer humano qualificado nas etapas críticas. O HIIE e o
planejamento têm acesso ao mínimo local necessário e registram
abstenção quando falta base de medição. Os módulos estatísticos
comparativos recebem simulações. [TPAE](tpae.md) · [HIIE](integracao-identidade.md)
