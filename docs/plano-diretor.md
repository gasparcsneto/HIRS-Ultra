# Plano diretor

A revisão de aceleração preserva o escopo global. Acrescenta a busca e
revisão bibliográfica do SIRE, o ASIE para desenhos sintéticos e a
calibração avançada do DCHIM. A catalogação em escala avança por lotes
com proveniência e verificação humana. [Verificação](verificacao-aceleracao.md)

O HIRS Ultra organiza perguntas e observações individuais ao longo do tempo.
A unidade de análise futura pode ser uma resposta, sessão, evento ou série
intraindividual, conforme a pergunta, o contexto e as condições de medida.

| Catálogo | Meta de engenharia | Situação na Fase 0 |
| --- | --- | --- |
| Macrodomínios | 50 iniciais | 50 agrupamentos candidatos |
| Subdomínios | Mais de 300 candidatos | Esquema disponível, curadoria pendente |
| Construtos, facetas e nuances | Mais de 2.000 candidatos | Esquema e primeiro construto candidato, curadoria em andamento |
| Indicadores | Mais de 10.000 potenciais | Esquema disponível, operacionalização pendente |
| Instrumentos | Mais de 400 registros | Contrato disponível, duas fichas bibliográficas bloqueadas para aplicação |
| Itens | Banco potencial de 30.000 | Desenho de armazenamento pendente de licenças e curadoria |

Essas quantidades descrevem o tamanho planejado dos catálogos. Os catálogos podem
conter sobreposições, relações muitos-para-muitos, conceitos rivais e lacunas.
A dimensionalidade de um modelo específico depende de dados, identificação,
amostragem e evidência adequada ao uso.

## Núcleos transversais da arquitetura

A psicologia digital orienta a definição de contexto, canal, método e qualidade
nas observações. O DPE é a fronteira de preparação e validação de dados digitais.
O DCHIM organiza a comparação entre modelos e separa traços, estados, contexto,
histórico, grafo dinâmico e incerteza. A relação entre esses núcleos e os 24
módulos está no [protocolo DPE e DCHIM](dpe-dchim.md). O tensor indexa os dados,
com máscara de ausência e metadados. Cada modelo declara seu próprio mecanismo
estatístico e os limites de interpretação.

## Fronteiras dos módulos

O manifesto [modules.json](../catalog/modules.json) atribui responsabilidades e
estágio a CORE, ONTOLOGY, PSYCHOMETRICS, NUANCES, COGNITION, DIGITAL, LANGUAGE,
BEHAVIOR, IDENTITY, EXPERIMENTS, GRAPH, BAYESIAN, DYNAMICS, CONTEXT, LONGITUDINAL,
MULTIAGENT, VALIDATION, EVIDENCE, RESEARCH, ACADEMY, PRIVACY, AUDIT, REPORT e
DASHBOARD. Um monólito modular implementa a fatia inicial, com contratos de
catálogo, HTTP, persistência e apresentação. O Atlas navega por macrodomínios e consulta anotações temporais sintéticas
com origem e revisão. A incorporação de relações de pesquisa depende de
fontes e protocolo de validação. Python valida os catálogos na CI. R e
processos científicos em Python entram quando houver método, dependência e
protocolo reproduzível que os justifiquem.

## Roteiro

| Fase | Entrega incremental | Critério de passagem |
| --- | --- | --- |
| 0 · Fundação | Protocolos, ontologia e registro, consentimento, exercício, relatório, Academy introdutória e CI | Fluxo testado com dados sintéticos e limites documentados |
| 0 · Extensão DPE/DCHIM | Fronteira digital sintética, arquitetura de comparação e baselines gaussianos de nível, contexto e defasagem | Recuperação de parâmetros, validação temporal, diagnóstico preditivo, abstenção e preservação do fluxo da Issue #1 |
| 0 · Auditoria cumulativa | Verificação de CI por SHA, chave por arquivo privado, backup cifrado, ficha WHO-5, grafo sintético no Atlas, prática na Academy e filtro de estados | Regredir o fluxo original, testar restauração, checar cortes temporais e documentar limites de aplicação |
| 0 · Consolidação | Histórico de remediação, texto voluntário, curadoria IPIP e estimação da dinâmica escalar | Garantir consentimento por fonte, migração, recuperação sintética e abstenção |
| 0 · Prontidão pessoal e expansão | Caderno cifrado, autorreflexão, agentes locais de curadoria e DCHIM de dois estados | Aceite separado, regressão de migração, recuperação e sensibilidade do modelo |
| 0 · Alpha operacional | Instalação local, SIRE, ontologia revisável, DPE estruturado, sessões e espaço de estados multinível | Verificar migração, recuperação cifrada, controles de origem e os ensaios sintéticos |
| 0 · Engenharia preventiva e modelagem integrada | Preflight, memória das falhas, seleção rastreável de 100 instrumentos, ensaio de traço e estado ancorados e planejamento individual | Verificar as duas origens de CI por SHA, migração, consentimento e comparação temporal. Manter aplicação instrumental sob revisão |
| 0 · Integração de identidade | Ontologia por fontes, HIIE, ASIE contextualizado e TPAE | Rastrear edições, direitos, consentimento, divergências e abstenção antes de considerar mensuração e aplicação |
| 0 · Avaliações modulares | Cinco níveis cumulativos, escopos HIO e planejamento local HMAA | Reutilização auditável, relatórios proporcionais e bloqueio de instrumentos sem elegibilidade |
| 0 · Psicometria computacional | Ampliação equilibrada da ontologia, bancada TPAE, HPCL binário e carga de método no HC3LM | Revisar direitos, testar identificação e abstenção, comparar resultados numéricos e preservar a instalação privada |
| 1 · Curadoria | Revisão de subdomínios e construtos; inventário de fontes e permissões; primeiras avaliações do Atlas | Evidências e restrições revisadas para cada inclusão e uso proposto |
| 2 · Laboratórios | Protocolos cognitivos e comportamentais, contexto, dados ausentes e repetições | Precisão temporal por dispositivo quando relevante e estudos de viabilidade |
| 3 · Modelos | Mensuração hierárquica e espaço de estados de baixa dimensão. Famílias temporais e relacionais adicionais conforme desenho e evidência | Identificabilidade, recuperação, calibração, métricas temporais e ganho demonstrado frente aos baselines |
| 4 · Integração | Multiagente supervisionado, Atlas em grafo e trilhas ampliadas da Academy | Revisões de privacidade, direitos, segurança, validade e supervisão |

A ingestão de dados reais e a habilitação de itens dependem dos critérios de
revisão documentados. As fases descrevem dependências técnicas e científicas, sem
fixar datas de liberação.

### Consolidação científica e arquitetural

A etapa inicia no SHA `50dc1c621e80892e6f7cbe4df4f34c46577d457e`.
A auditoria inclui a cadeia do PR #33 e os fluxos individuais,
multimétodo e longitudinais. A expansão prioriza ligações entre
referentes, métodos, atividades e evidências já rastreáveis.

| Elemento | Próximo marco candidato |
| --- | ---: |
| Subdomínios | 350 |
| Características | 2.000 |
| Indicadores | 2.000 |
| Elementos com indicador direto | 1.500 |
| Elementos com atividade associada | 750 |
| Protocolos originais | 300 |
| Experimentos automatizados | 50 |

As contagens descrevem o catálogo e a capacidade de investigação.
A evidência de validade de cada uso depende de desenho, método e
revisão próprios.

## Candidata 0.2.0-alpha

A revisão acumula o histórico até o PR #19 e a expansão atual.
O Atlas 0.14.0 mantém 50 macrodomínios e reúne 97 subdomínios,
429 características e 40 indicadores candidatos. São 210 registros
bibliográficos ou instrumentais, com famílias e versões em revisão.
Os marcos intermediários de 100 subdomínios, 500 características,
1.000 indicadores e 200 instrumentos distintos guiam a próxima
curadoria. Permanecem as metas finais de 300+, 2.000+, 10.000+,
400+ e capacidade potencial para 30.000 itens.
[Revisão ontológica](revisao-ontologia.md) · [Cobertura instrumental](skae.md)

A revisão operacional é de uma alpha descritiva e experimental,
com verificações sintéticas e funções privadas. As decisões de
elegibilidade instrumental e validade psicométrica são específicas
de edição, finalidade, contexto e evidência.
[Consolidação](alpha-operacao.md) · [Revisão dos instrumentos](prontidao-instrumental.md)

## Escala de conteúdo e prontidão operacional

A revisão amplia o Atlas para 135 subdomínios, 603 características
e 75 indicadores candidatos, preservando os 50 macrodomínios. A
próxima meta inclui 150 subdomínios, 750 características e 250
indicadores observáveis. O catálogo contabiliza 205 identidades
bibliograficamente rastreáveis, das quais 148 provisórias. O
progresso de catalogação inclui reconciliação adicional antes de
tratar as identidades como documentalmente confirmadas. Permanecem
as metas finais de 300+, 2.000+, 10.000+ e 400+ instrumentos, além
da capacidade potencial de 30.000 itens.
[Atlas](revisao-ontologia.md) · [SKAE](skae.md)

## Operacionalização científica e protocolos interativos

O Atlas 0.16.0 alcança 152 subdomínios, 826 características
candidatas e 283 indicadores nos 50 macrodomínios. A expansão
numérica concentra-se no diário de uso do tempo. A edição
mantém aberta a operacionalização dos demais domínios.
O trabalho continua em direção a 300+ subdomínios, 2.000+
características, 10.000+ indicadores e 400+ instrumentos,
com capacidade de catálogo para 30.000 itens.
[Revisão ontológica](revisao-ontologia.md)

As prioridades de integração são o roteiro privado em todos os
níveis do HMAA, a navegação entre protocolos e evidências no Atlas,
a confirmação documental das identidades instrumentais provisórias
e a verificação da alpha descritiva. A investigação matemática
permanece organizada em torno dos modelos e referências existentes.
[HMAA](hmaa.md) · [Integração de identidade](integracao-identidade.md) · [SKAE](skae.md)

## Ontologia equilibrada, pesquisa cognitiva e identificação

O próximo marco do Atlas é 200 subdomínios, 1.200 características,
500 indicadores e 150 identidades instrumentais documentalmente
confirmadas. A edição 0.17.0 alcança 166, 889, 294 e 99,
respectivamente, com 50 macrodomínios. A classificação transversal
separa classes de atividade, fenômenos, capacidade, medida e
estado de revisão. A expansão prioriza lacunas de personalidade,
temperamento, cognição, emoções, valores, identidade, decisão e
comportamento interpessoal. As metas finais preservam 300+
subdomínios, 2.000+ características, 10.000+ indicadores e 400+
instrumentos.
[Atlas](revisao-ontologia.md) · [Curadoria](skae.md) · [Protocolos](hmaa.md)

### Cognitive Process Modeling, Scientific Coverage and Adaptive Testing Feasibility

A etapa acrescenta detecção visual original, roteiros guiados, modelos sintéticos
de difusão, detecção de sinal e aprendizagem, e análise de capacidade de formas
adaptativas. A cobertura do Atlas mantém classes científicas distintas. A cadeia
de revisão parte do PR #23 e mantém as onze migrações. O planejamento preserva
os critérios de abstenção e os marcos de 200 subdomínios, 1.200 características
candidatas, 500 indicadores candidatos, 150 identidades documentadas e 50
protocolos originais. [Métodos e limites da etapa](processos-cognitivos.md)

### Integrated Human Identity Atlas, Cognitive Research and Robust Assessment Optimization

A etapa integra seis perspectivas do Atlas ao fluxo de evidências e relatórios modulares, com a profundidade do HMAA preservada como configuração independente. Introduz uma tarefa verbal original, aprendizagem bayesiana em regimes simulados, sensibilidade de transferência da calibração externa e reserva de cotas para alocação adaptativa sintética. O catálogo alcança os marcos de 200 subdomínios, 150 identidades documentadas e 50 protocolos. A expansão mantém as metas de características, indicadores e instrumentos. [Métodos e cobertura](atlas-integrado.md)

### Prévia privada e experiência do participante

O incremento acrescenta a visão geral da investigação, biblioteca e histórico com rotas próprias, preparação de protocolos e cinco exemplos fictícios de relatório. A revisão do Atlas mantém seis perspectivas independentes do HMAA e atualiza o catálogo de regulação emocional. O inventário cobre os 50 protocolos. As metas de 1.200 características, 500 indicadores e os marcos finais permanecem no plano. [Auditoria da prévia](auditoria-previa-alpha.md)

### Experiência móvel e confiabilidade condicional

A alpha móvel libera o topo para o plano e move os atalhos principais para uma barra inferior, com as áreas avançadas sob demanda. O catálogo amplia confiança organizacional e medidas de prática, retenção e transferência. A avaliação sintética de CAT e MCAT estratifica a cobertura e inclui sensibilidade pareada a priors e incerteza de itens. A abstenção permanece aplicável. [Relatório desta etapa](experiencia-movel-alpha.md)

### Expansão com referência alpha estável

Atlas 0.22.0, guias de observação situada, 60 protocolos, comparação
independente de caudas sintéticas e verificação da identidade de 44
depósitos. Metas intermediárias de 250 subdomínios, 1.200 características,
500 indicadores e 75 protocolos. O marco de 200 identidades instrumentais
documentadas foi alcançado no catálogo bibliográfico. As metas finais
continuam definidas como metas de catalogação e engenharia.
[Operação, resultados e decisões de curadoria](expansao-cientifica-alpha.md)

### Modelagem cognitiva dinâmica e prontidão instrumental

Atlas 0.23.0, 75 protocolos em cinco níveis, sete tarefas originais
automatizadas e comparação temporal de aprendizagem estacionária,
dinâmica e por erro de previsão. A operação mantém o SHA do PR #27
como referência estável. A expansão do SKAE segue para 300 e 400
identidades distintas e rastreáveis. Os números são metas de catálogo.
[Resultados e decisões documentais](modelagem-cognitiva-dinamica.md)

### Cobertura operacional e confiabilidade

Atlas 0.24.0, auditoria por macrodomínio e classe, 97 protocolos e
comparações sob mudança de regime e erro de transferência. Os próximos
marcos de 600 elementos com indicador, 250 com atividade e 500
indicadores permanecem no plano. O proprietário tem uma fila explícita
de decisões de direitos, edição, evidência, modalidade e enquadramento.
[Auditoria e resultados](cobertura-operacional.md) · [Decisões para a bateria](../HUMAN_ACTION_REQUIRED.md)

## Autorização permanente de desenvolvimento

Autorização permanente concedida pelo proprietário, Gaspar da Silveira Neto, e registrada em 2 de janeiro de 2027. Este registro é declarativo e não altera controles críticos de segurança, critérios de aprovação, regras de consentimento, verificações obrigatórias da CI nem a lógica do supervisor determinístico do HAES.

Na condição de proprietário do projeto HIRS Ultra, concedo autorização permanente para o desenvolvimento científico, matemático, tecnológico e operacional da plataforma, dentro das condições estabelecidas neste documento.

### Autorização 1. Autonomia de desenvolvimento

Autorizo os agentes a planejar, pesquisar, implementar, testar, revisar, corrigir, integrar e aprimorar autonomamente:

* HIO e Human Identity Atlas.
* HMAA.
* DPE.
* HPCL.
* DCHIM.
* HC3LM.
* HIIE.
* ASIE.
* SKAE.
* SIRE.
* TPAE.
* HAES e EFM, respeitando os controles críticos vigentes.
* Protocolos autorais.
* Experimentos cognitivos.
* Indicadores científicos.
* Modelos matemáticos.
* Inteligência artificial.
* Investigação longitudinal.
* Integração multimétodo.
* Interface e relatórios.
* Segurança, desempenho e estabilidade.

Não é necessária aprovação individual do proprietário para atividades rotineiras, reversíveis e compreendidas no escopo autorizado.

### Autorização 2. Finalidade da plataforma

A finalidade inicial do HIRS Ultra é constituir um laboratório pessoal, privado e experimental de investigação científica da identidade humana.

A plataforma deverá distinguir:

* Personal Research: autoinvestigação descritiva.
* Experimental Research: investigação científica experimental.
* Validated Psychometrics: avaliação psicométrica validada.

Desenvolva as três modalidades paralelamente, com critérios independentes de elegibilidade e liberação.

Não condicione o desenvolvimento das modalidades descritiva e experimental à liberação integral dos instrumentos psicométricos.

### Autorização 3. Curadoria e licenciamento

Autorizo a investigação autônoma de instrumentos científicos, direitos autorais, licenças, traduções, edições e evidências.

Priorize:

* Instrumentos em domínio público.
* Instrumentos com licenças abertas.
* Materiais de reprodução e adaptação autorizadas.
* Protocolos científicos autorais.
* Fontes científicas verificáveis.

Utilize o IPIP como uma das prioridades documentais, considerando a declaração oficial de domínio público dos materiais originais.

Investigue separadamente os direitos das traduções, a edição exata, a adequação científica e os requisitos profissionais.

Autorizo a preparação de traduções preliminares próprias quando os direitos permitirem.

Não considere a ausência de resposta de um autor como autorização.

Não libere instrumentos que ainda não atendam aos critérios aplicáveis.

### Autorização 4. TPAE e revisão profissional

Autorizo o desenvolvimento integral da infraestrutura de tradução, adaptação transcultural, comparação semântica, retrotradução, rastreabilidade e preparação de dossiês.

Execute autonomamente todas as etapas computacionais e documentais possíveis.

Prepare materiais para futura revisão de psicólogos, psicometristas e especialistas.

Pesquise universidades, pesquisadores, laboratórios e possibilidades de colaboração acadêmica gratuita.

Prepare propostas de parceria e minutas de contato.

Não envie comunicações externas sem aprovação específica.

Não fabrique pareceres profissionais, assinaturas ou validações empíricas.

### Autorização 5. Dados e investigação experimental

Autorizo:

* Geração de dados sintéticos.
* Simulações computacionais.
* Estudos de recuperação de parâmetros.
* Análises de sensibilidade.
* Investigação de vieses.
* Calibração sintética.
* Testes de hipóteses em ambientes simulados.
* Preparação de estudos intraindividuais.
* Preparação de protocolos de pesquisa.
* Preparação de consentimento informado.
* Preparação da infraestrutura de investigação pessoal privada.

Não inicie coleta de dados pessoais reais sem autorização específica e atendimento dos requisitos aplicáveis.

Não envie dados psicológicos pessoais a serviços externos.

Não apresente resultados sintéticos como evidências empíricas reais.

### Autorização 6. Desenvolvimento multiagente

Autorizo a utilização de até quatro agentes simultâneos, incluindo o Strategic Review Agent, desde que a infraestrutura e os limites da assinatura permitam.

Priorize:

* Um agente de revisão estratégica.
* Um executor científico.
* Um executor tecnológico.
* Um executor especializado adicional, ativado sob demanda.

Utilize a quantidade mínima necessária para cada lote.

Reduza automaticamente a concorrência quando houver desperdício de tokens, conflitos, retrabalho ou ausência de benefício mensurável.

Preserve o HAES como supervisor determinístico.

Utilize contexto seletivo, memória compartilhada, comunicação estruturada, reutilização de componentes e automação convencional.

Não habilite despesas adicionais.

### Autorização 7. Desenvolvimento acelerado

Autorizo o agrupamento de implementações relacionadas em lotes maiores.

Utilize testes direcionados durante a implementação e testes integrais nos checkpoints obrigatórios.

Priorize paralelização segura, compilação incremental, cache, famílias parametrizadas, processamento em lote e reutilização de resultados verificáveis.

Não reduza cobertura científica ou tecnológica.

Não ignore falhas, verificações obrigatórias ou controles críticos.

### Autorização 8. Gestão de dependências humanas

Classifique os impedimentos em:

* Bloqueio local.
* Bloqueio documental.
* Bloqueio instrumental.
* Bloqueio profissional.
* Bloqueio ético ou jurídico.
* Bloqueio de infraestrutura.
* Bloqueio global.

Uma pendência local não deverá interromper atividades independentes.

Registre decisões humanas em uma fila separada, preferencialmente no HUMAN_ACTION_REQUIRED.md.

Agrupe solicitações de autorização para evitar interrupções frequentes.

Continue trabalhando nas demais atividades elegíveis enquanto aguarda decisões humanas.

### Autorização 9. Limites da autorização

Esta autorização não substitui:

* Licenças de terceiros.
* Pareceres profissionais.
* Aprovações éticas.
* Validação psicométrica empírica.
* Consentimento de participantes.
* Requisitos legais e regulamentares.

**Decisão do proprietário em 2 de janeiro de 2027, às 15:33 (UTC-3):** Gaspar da Silveira Neto decidiu que os merges automáticos na `main` continuam após CI 100% verde. Esta decisão prevalece sobre a linha "Não faça merge automático na main", da seção 9 do documento de autorização, e mantém a regra já vigente e a permissão salva do proprietário.

Não altere unilateralmente controles críticos de segurança ou critérios de aprovação.

Não contrate serviços pagos.

Não publique dados pessoais ou materiais protegidos.

### Autorização 10. Continuidade permanente

Registre esta autorização no AGENTS.md, no plano diretor e na configuração de governança existente do HAES.

Na mesma data e hora, o proprietário autorizou editar o `AGENTS.md` e a governança do HAES para registrar esta autorização, sem alterar controles críticos.

O Strategic Review Agent deverá assumir o planejamento, a revisão, a priorização e a geração das próximas tarefas.

Não solicite novos prompts para atividades já abrangidas por esta autorização.

Não interrompa o desenvolvimento após a conclusão de lotes, versões candidatas ou entregas intermediárias.

Continue até alcançar os objetivos científicos e tecnológicos vigentes, respeitando os limites autorizados.

Interrompa somente diante de:

* Impedimento global legítimo.
* Risco crítico.
* Limite real de infraestrutura ou recursos.
* Decisão humana indispensável que impeça todas as demais atividades elegíveis.
* Solicitação expressa do proprietário.

Preserve a fila, os checkpoints, as candidatas privadas e as evidências verificáveis.

Apresente relatórios consolidados e solicite participação humana somente quando realmente indispensável.

A partir desta autorização, prossiga autonomamente com o desenvolvimento do HIRS Ultra, utilizando o máximo de capacidade científica e tecnológica disponível, com economia de recursos e sem depender de novas autorizações para tarefas rotineiras.

[Registro no AGENTS.md](../AGENTS.md#autorização-permanente-de-desenvolvimento) · [Governança do HAES](haes.md#autorização-permanente-de-desenvolvimento) · [Fila de decisões humanas](../HUMAN_ACTION_REQUIRED.md#classificação-dos-impedimentos-e-fila-de-decisões-humanas)

## Engenharia autônoma eficiente

O HAES atua sobre as entregas do plano em dois papéis de IA.
A implementação científica e a revisão crítica compartilham
uma fila autorizada e memória de evidências. Testes, CI,
auditoria de dependências, persistência, classificação de
arquivos e limites de recurso ficam com o supervisor
determinístico e o EFM.
[Operação, limites e revisão do HAES](haes.md)

O auditor de cobertura prioriza lacunas por macrodomínio e classe
usando os totais deduplicados e metadados versionados do Atlas.
A curadoria pode selecionar células com falta de indicadores ou
de atividades separadamente e avaliar a pertinência por método e
contexto. A bancada de confiabilidade multimétodo estima cargas e
covariâncias em amostra independente e acompanha abstenção, largura
dos intervalos e cobertura por cauda sob viés comum. Os resultados
servem à investigação em dados sintéticos.
[Cobertura operacional](confiabilidade-multimetodo.md) · [Ensaio de calibração](calibracao-multimetodo.md)

A fila por nó e revisão vigente identifica lacunas de indicadores e
registros com indicação operacional que ainda aguardam atividade. A
reconciliação com os contadores do Atlas fornece a base para selecionar
experimentos originais e registrar a procedência dos vínculos. A
preparação instrumental segue o procedimento de autorização e revisão
por edição e finalidade. [Fila operacional](confiabilidade-multimetodo.md) · [Decisões instrumentais](../HUMAN_ACTION_REQUIRED.md)

O HMAA registra a evocação serial após intervalos pareados e usa
adaptações com identidade e consentimento próprios para leitura,
ordem de prática e comparações entre repetições. A seleção parte
da fila de nós com indicador direto e sem atividade. A nova coleta
exige demonstração de correspondência entre observável, método e
contexto. [Protocolos e procedência](confiabilidade-multimetodo.md)

A família de observação justificada gera roteiros materializados de
leitura e dedução a partir de uma estrutura comum. Cada atividade
declara seu próprio indicador, fonte, contexto, consentimento e etapas
de coleta. [Família e critérios](confiabilidade-multimetodo.md#família-de-observação-justificada)

A bancada de evocação compara ordens prospectivas com a condição
vigente. O desenho cruza posição, material e condição, com análise
explícita de transferência e perda de formas. Qualquer piloto deverá
registrar a alocação e passar por revisão do desenho antes de modificar
a edição em uso. [Ensaio offline](confiabilidade-multimetodo.md#ensaio-de-contrabalanceamento-da-evocação)

A família de observação justificada acrescenta evocação por pista e
registro de estimativas em torno de uma referência. A revisão estratégica
acompanha os marcos do Atlas, a elegibilidade científica e os pareceres
da CI por SHA. O HAES carrega a fila pendente entre lotes Equilibrados
dentro da sessão Cloud ativa e sinaliza revisão ampla a cada cinco lotes.
[Continuidade da fila](haes-retomada.md)

O reconhecimento de padrões visuais amplia a cobertura experimental do
Atlas com estímulos originais, distratores controlados e resultados
descritivos por condição. A curadoria seguinte prioriza atividades
situadas fora da cognição e indicadores com vínculo científico
demonstrável. [Protocolos e Atlas individual](confiabilidade-multimetodo.md#protocolos-e-atlas-individual)

O roteiro de oportunidade de conversa registra a situação e a
participação separadamente, com campos narrativos que distinguem
oportunidade ausente de observação indisponível. O Atlas conserva a
procedência DIAMONDS.
[Família de observação justificada](confiabilidade-multimetodo.md#família-de-observação-justificada)

O Atlas amplia o repertório de observações situadas em identidade,
transições, emoções, intenção, motivação, confiança e valores. A
curadoria preserva indicadores e fontes vigentes e registra variação
contextual, informação ausente e dependência entre relatos.
O marco de 250 elementos com atividade foi atingido na fundação
sintética. Isso mede disponibilidade de investigação no Atlas,
incluindo os indicadores dos protocolos. A expansão dos vínculos
diretos e a validação científica permanecem no plano.
[Roteiros situados](confiabilidade-multimetodo.md#roteiros-situados-em-sete-macrodomínios)

O Atlas 0.26.0 registra 472 indicadores candidatos e 451 elementos
com indicador direto. As novas propostas descrevem observáveis
situados e mantêm a procedência das características vigentes. A
cobertura por atividade continua em 250 elementos. A prioridade
seguinte é ampliar a cobertura direta e curar métodos compatíveis
com os indicadores que ainda aguardam protocolo.
[Indicadores candidatos](confiabilidade-multimetodo.md#indicadores-candidatos-do-atlas-0260)

O Atlas 0.27.0 ultrapassa o marco de 500 indicadores candidatos, com
502 fichas e 481 elementos com indicador direto. A cobertura de
atividade segue em 250 elementos. A etapa seguinte investiga tarefas
autorais para os novos observáveis e continua a curadoria dos
subdomínios, das características e dos vínculos diretos.
[Cobertura ampliada](confiabilidade-multimetodo.md#cobertura-ampliada-do-atlas-0270)

A tarefa autoral de orientação espacial registra respostas a um
alvo que segue uma pista de lado. O desenho balanceado distingue
a correspondência da pista de um aviso temporal. O resultado
descreve a execução no navegador. A expansão dos subdomínios
continua com fontes primárias conferidas.
[Protocolos e Atlas individual](confiabilidade-multimetodo.md#protocolos-e-atlas-individual)

O Atlas 0.28.0 chega a 228 subdomínios e 1.066 características
candidatas com curadoria de afetividade, bem-estar e criatividade.
A expansão mantém sobreposições entre teorias explicitamente ligadas
às fontes. A próxima etapa prioriza novos experimentos autorais e
vínculos de observação para características ainda sem indicador direto.
[Taxonomias documentadas](confiabilidade-multimetodo.md#taxonomias-documentadas-do-atlas-0280)

O experimento autoral de aviso temporal dispõe as duas condições
em uma espera visual equivalente e conserva respostas e registros
do navegador. A edição descreve a execução e mantém explícitas
as limitações de ordem, antecipação e dispositivo.
[Protocolos e Atlas individual](confiabilidade-multimetodo.md#protocolos-e-atlas-individual)

O Atlas 0.29.0 aprofunda a operacionalização de facetas do
bem-estar e da produção criativa. A fundação registra 509
indicadores candidatos e 488 elementos com indicador direto.
O próximo estudo explora o reconhecimento de pares formados
por uma figura e uma palavra, com materiais autorais.
[Observáveis conceituais](confiabilidade-multimetodo.md#observáveis-conceituais-do-atlas-0290)

O reconhecimento de pares de figura e palavra acrescenta uma
observação descritiva de combinações previamente expostas. O
Atlas acompanha os 19 experimentos automatizados e mantém
consentimento próprio por protocolo. A curadoria em escala segue
com revisão de fontes, direitos e equivalências conceituais.
[Protocolos e Atlas individual](confiabilidade-multimetodo.md#protocolos-e-atlas-individual)

O Atlas 0.30.0 chega a 230 subdomínios e 1.077 características
candidatas, com curadoria conceitual de Neff, HEXACO e SAPA.
A próxima etapa prioriza vínculos operacionais nos macrodomínios
com menos indicadores diretamente ligados. O acervo da API do
Cognitive Atlas aguarda confirmação das condições de reutilização.
[Curadoria conceitual](confiabilidade-multimetodo.md#curadoria-conceitual-do-atlas-0300)

O Atlas 0.31.0 registra 516 indicadores candidatos e 495 elementos
com indicador direto. Os sete observáveis novos detalham Linguagem
e Temperamento. Os métodos e os limites de cada ocasião acompanham
as fichas. A próxima etapa coteja uma tarefa original de concordância
gramatical para ampliar a cobertura experimental em Linguagem.
[Vínculos diretos](confiabilidade-multimetodo.md#vínculos-diretos-em-linguagem-e-temperamento)

O laboratório chega a 20 experimentos automatizados com a tarefa
autoral de concordância escrita. A integração do HMAA e do Atlas
acompanha decisões e omissões em duas condições de número.
As próximas atividades priorizam vincular observáveis já catalogados
a protocolos compatíveis e ampliar a cobertura direta com fontes verificadas.
[Desenho e limites](confiabilidade-multimetodo.md#experimento-autoral-de-concordância-escrita)

A biblioteca chega a 134 protocolos originais com seis roteiros de
Linguagem e Temperamento vinculados a indicadores vigentes. O próximo
incremento prioriza alvos com pouca cobertura direta e as fontes já
disponíveis, mantendo a revisão de duplicidade e o escopo descritivo.
[Roteiros e procedência](confiabilidade-multimetodo.md#roteiros-de-linguagem-e-temperamento)

O Atlas 0.32.0 chega a 235 subdomínios e 1.088 características
candidatas com curadoria de planejamento, identidade, temperamento
e contexto executivo. A próxima etapa prioriza observáveis diretamente
ligados a características com procedência e contexto de coleta definidos.
[Curadoria e limites](confiabilidade-multimetodo.md#curadoria-de-planejamento-identidade-temperamento-e-contexto-executivo)

O Atlas 0.33.0 registra 525 indicadores candidatos e 504 elementos
com vínculo direto. As fichas delimitam campos prospectivos de um
plano, motivos identitários e diferenças contextuais percebidas.
Os protocolos seguintes devem preservar a procedência compartilhada
quando os campos vierem do mesmo episódio.
[Observáveis de planos e contexto](confiabilidade-multimetodo.md#observáveis-de-planos-motivos-e-contexto)

A biblioteca oferece 141 protocolos originais. Os sete novos roteiros
permitem aplicar observáveis de planejamento, identidade, saliência e
emoção por uma estrutura comum, com consentimento, fonte e finalidade
específicos. A próxima curadoria prioriza subdomínios pouco representados
e a revisão de vínculos diretos com definições de fontes primárias.
[Roteiros e procedência](confiabilidade-multimetodo.md#roteiros-de-planejamento-identidade-e-contexto)

O Atlas 0.34.0 reúne 242 subdomínios e 1.109 características candidatas.
Sete fontes primárias sustentam novos recortes em motivação, metas,
autoconceito, regulação emocional, decisão, afetividade e comportamento
cotidiano. A etapa seguinte seleciona observáveis com unidade, janela e
condições explícitas, com revisão de redundância em cada macrodomínio.
[Curadoria conceitual](confiabilidade-multimetodo.md#curadoria-de-motivação-autoconceito-afeto-e-lapsos-cotidianos)

O Atlas 0.35.0 registra 542 indicadores candidatos e 521 elementos com
indicador direto. A nova camada distingue contexto, janela, origem e o que
cada relato pode sustentar. A próxima seleção de roteiros considera a
reutilização de atividades existentes, as lacunas por macrodomínio e a
dependência de campos derivados da mesma ocasião.
[Fichas e limites](confiabilidade-multimetodo.md#observáveis-de-afeto-metas-e-lapsos-cotidianos)

A biblioteca passa a 149 protocolos originais, dos quais 20 são
experimentos automatizados. Os oito novos roteiros usam indicadores
vigentes em áreas com pouca oferta de atividades. O conjunto mantém o
controle de consentimento, a procedência e o escopo descritivo.
[Roteiros para lacunas operacionais](confiabilidade-multimetodo.md#roteiros-para-lacunas-operacionais-do-atlas)

O Atlas 0.36.0 chega a 1.119 características candidatas com dez recortes
do CHC de 2014. O Atlas 0.37.0 corrige a ficha UM, seleciona a revisão
vigente na interface e preserva as duas revisões na API, com o mesmo total
de características.
[Capacidades e edições CHC](confiabilidade-multimetodo.md#capacidades-específicas-no-chc-de-2014)

O Atlas 0.38.0 associa observáveis candidatos à estimativa visual de
comprimento e à vividez declarada de imagem mental. A biblioteca chega
a 150 protocolos originais, incluindo 20 experimentos automatizados.
O roteiro de comprimento guarda estimativa, leitura comparável ou
lacuna no contexto da mesma ocasião.
[Observação e roteiro](confiabilidade-multimetodo.md#estimativa-visual-e-vividez-de-imagens-mentais)

O Atlas 0.39.0 chega a 250 subdomínios e 1.145 características candidatas.
As novas fichas tratam de percepção social, regulação interpessoal,
autoconceito, identidade e horizonte subjetivo. A etapa de operacionalização
deve distinguir atribuições, estratégias relatadas e ações observáveis,
preservando a procedência compartilhada e as limitações de cada método.
[Taxonomias e limites](confiabilidade-multimetodo.md#percepção-social-regulação-interpessoal-e-identidade)

O Atlas 0.40.0 registra 561 indicadores candidatos e 540 elementos com
indicador direto. As fichas sociais e identitárias distinguem ação,
expectativa, motivo declarado, hipótese e evidência ausente. As metas
seguintes priorizam novas características com definições verificáveis e
observáveis em áreas ainda pouco cobertas.
[Observáveis e limites](confiabilidade-multimetodo.md#observáveis-sociais-e-identitários-situados)

O Atlas 0.41.0 acrescenta seis subdomínios e 32 características
candidatas. As fichas completam facetas do HEXACO e distinguem
frustração de necessidades, avaliações e emoções de realização, e
orientações teóricas do raciocínio motivado. A operacionalização
seguinte deve preservar a temporalidade, a origem de cada coleta
e as diferenças entre taxonomias.
[Facetas, estados e fontes](confiabilidade-multimetodo.md#facetas-de-personalidade-e-estados-situados-de-motivação-e-aprendizagem)

O Atlas 0.42.0 acrescenta 35 observáveis candidatos. As fichas descrevem
condições para investigar emoções de realização, frustração de
necessidades, autoavaliação situada e motivos de escolhas. A próxima
curadoria deve ampliar características com fontes verificáveis e
priorizar alvos sem indicador em classes ainda pouco representadas.
[Observáveis de afeto e valores](confiabilidade-multimetodo.md#observáveis-situados-de-afeto-valores-e-autoavaliação)

O Atlas 0.43.0 amplia a cobertura de metacognição, contexto, afetividade,
custo educacional e interação social. As categorias de autodescrição
criativa têm classe de contexto. Os indicadores registram estratégias
declaradas, condições, relatos e operações em materiais autorais.
Os marcos de cobertura são aferidos em dados sintéticos e a
elegibilidade instrumental continua vinculada à revisão humana.
[Contextos e evidências](confiabilidade-multimetodo.md#contextos-metacognição-e-cobertura-científica)

### Human Identity Experience and Scientific Integration

A etapa parte da candidata privada `187289726aaed51becb462afab4c00d7dbae4dd1`.
A leitura do Atlas 0.43.0 registrou 265 subdomínios, 1.206 características,
622 indicadores candidatos, 601 elementos com indicador direto e 302 com
atividade associada. A biblioteca tem 150 protocolos originais, dos quais
20 automatizados. Os próximos marcos candidatos são 300 subdomínios,
1.500 características, 1.000 indicadores, 900 elementos com indicador direto,
450 com atividade associada, 200 protocolos originais e 30 experimentos
automatizados. A expansão prioriza indicadores já catalogados que ainda
carecem de método ou atividade apropriada.

O primeiro incremento liga os relatórios modulares à cronologia do HIIE no
Atlas e preserva o escopo do relatório no retorno. A consulta descreve os
registros vigentes por método, contexto e revisão. As decisões longitudinais
continuam sob as regras do HMAA. Os marcos de catalogação e a autorização de
medidas continuam sob seus respectivos critérios científicos.
[Atlas integrado](atlas-integrado.md)

O segundo incremento usa as razões de seleção do HMAA na visão geral e
oferece retorno ao mesmo relatório a partir do ASIE sintético. O catálogo
de protocolos 1.9.0 materializa quatro variantes da família de roteiro
existente com revisões e consentimentos próprios. São registros de
procedimento declarado, alternativa adiada para estudar, aprendizagem
percebida após uma emoção cotidiana e contribuição própria em atividade
coletiva.

O servidor em loopback reportou 154 protocolos originais, dos quais
134 são orientados e 20 automatizados, além das 13 atividades externas
preservadas. O número de elementos com atividade associada chegou a
310. Na fila por nó, os alvos com indicador direto e sem atividade
diminuíram de 452 para 448. A contagem cobre a disponibilidade de
atividades. A documentação psicométrica aplicável do Atlas segue em zero.
O cotejo do WHO-5 registrou diferenças entre formas e populações para
orientar a revisão da edição brasileira.
[HMAA](hmaa.md) · [ASIE](investigacao-adaptativa.md) · [Cotejo WHO-5](primeira-bateria-cotejo.md#triagem-de-estudos-posteriores)

A revisão 1.10.0 do HMAA operacionaliza dois indicadores vigentes no Atlas
por meio da família de roteiros guiados. Os vínculos cobrem conhecimento
condicional de estratégias de estudo e demandas concorrentes na janela de
estudo. A coleta conserva separadamente a justificativa, a informação ausente,
a procedência e o momento do relato, com consentimento próprio por atividade.

A revisão 1.11.0 do HMAA torna investigável o indicador de aprofundamento
após a primeira exposição. A atividade da família guiada registra a sequência
entre contato, oportunidade e ação relatada. A fonte e a revisão do vínculo
VIA são explícitas, assim como o consentimento próprio e os limites do relato.

A revisão 1.12.0 do HMAA acrescenta dois roteiros autorais. O primeiro
registra decisões fictícias e o critério declarado em casos comparáveis.
O segundo registra novidade emocional percebida com referência pessoal
ou ausência de comparação. As relações com o Atlas mantêm fonte, revisão,
procedência, limites e consentimento separado por atividade.

No HMAA 1.13.0, a família de tarefas binárias passa a incluir uma
comparação descritiva de regiões visuais sucessivas e simultâneas.
Os quadros e o intervalo de resposta têm as mesmas durações, com
posição temporal e posições das figuras corretas balanceadas. A escolha
entre quatro figuras precisa das duas regiões. A atividade preserva o
registro local consentido, as omissões e a abstenção sobre capacidade
cognitiva isolada.

A revisão 1.14.0 amplia a cobertura guiada do Atlas com observações
situadas de expectativa de consequência, afeto estético, adiamento de
divergência, detalhe sensorial neutro e informação potencialmente
enganosa em jogo fictício. As cinco ligações preservam fontes,
revisões e consentimentos independentes.

O Atlas 0.44.0 incorpora um subdomínio de emoções epistêmicas e
três estados candidatos descritos por Pekrun (2024). Três indicadores
situados permitem delimitar retrospectivamente a surpresa e registrar
curiosidade prospectiva e confusão durante a elaboração de informação.
O lote usa o importador de fichas existente, a mesma edição da fonte
e as revisões vigentes dos nós. As atividades, os instrumentos e as
inferências preservam suas regras de revisão e elegibilidade.
[Confiabilidade multimétodo](confiabilidade-multimetodo.md)

O Atlas 0.45.0 incorpora o recorte de regulação da cognição de
Schraw e Moshman, com duas capacidades candidatas e dois indicadores
situados. A sobreposição documentada reutiliza o monitoramento de
Flavell. O planejamento anterior, a observação durante a tarefa e
a avaliação posterior preservam janelas e procedências distintas.
[Confiabilidade multimétodo](confiabilidade-multimetodo.md)

O HMAA 1.15.0 torna investigáveis quatro indicadores em macrodomínios
menos cobertos. Os roteiros registram valência de um aspecto da transição,
exploração sob regras estáveis, elemento que sustenta uma interpretação
estética e releitura humorada de episódio leve. O vínculo com o Atlas
preserva a natureza de cada registro, sua fonte e sua janela.

O Atlas 0.46.0 liga seis indicadores candidatos a problemas complexos,
recepção de mensagens sem fala, reciprocidade, interesse pela própria
tarefa, integridade atribuída e norma subjetiva. As operações têm
fontes, janelas e limites próprios. O lote acrescenta vínculos diretos
sem mudar a classificação dos alvos, os instrumentos disponíveis ou
a biblioteca de atividades.
[Confiabilidade multimétodo](confiabilidade-multimetodo.md)

O Atlas 0.47.0 incorpora dois subdomínios de emoções sociais, oito
estados candidatos e oito indicadores diretamente vinculados. Os
registros distinguem valoração de atributos ou ações, experiência afetiva
relatada e comportamento observável. O recorte epistêmico registra
separadamente impasse informacional e esclarecimento percebido.
[Confiabilidade multimétodo](confiabilidade-multimetodo.md)

O HMAA 1.16.0 acrescenta cinco protocolos originais para indicadores
epistêmicos vigentes. Cada roteiro exige seu vínculo e consentimento próprios.
A janela e a procedência permitem distinguir surpresa, curiosidade,
confusão, impasse com frustração e deleite pelo esclarecimento percebido.
[Atividades autorizadas](hmaa.md)

O HMAA 1.17.0 incorpora seis protocolos originais em cinco macrodomínios.
As operações tratam de planejamento cognitivo, avaliação posterior,
reciprocidade percebida, resposta a perspectivas divergentes, disposição
solidária e integridade atribuída a uma fonte fictícia. Cada roteiro usa
um indicador vigente, consentimento próprio e limites de interpretação.
[Atividades autorizadas](hmaa.md)

O Atlas 0.48.0 acrescenta oito indicadores para alvos vigentes sem vínculo
direto anterior em seis macrodomínios. As fichas registram prazer e cuidado
como motivos, meta assumida, avaliação de uma ação, eficácia e sentido
na autodefinição, observação científica proposta e benevolência atribuída
a uma fonte fictícia. As janelas preservam a distinção entre relato,
ação e desfecho. Os vínculos estão versionados com suas fontes e mantêm
o estatuto de candidatos.

O Atlas 0.49.0 incorpora iniciação e inibição/término ao recorte de ações
motoras do RDoC e cataloga padrões motores inatos separadamente de hábitos
aprendidos. A sobreposição com inibição cognitiva se refere à supressão
motora, preservando o reconhecimento de término como parte distinta.
A revisão vigente da latência liga o sinal documentado ao início detectado
do movimento. O vínculo anterior com planejamento permanece no histórico.
O planejamento continua com seu indicador próprio. A observação requer
resolução, condição e método de detecção declarados. O registro indica
abstenção se houver apenas tempo de interface ou perda de informação.
[Definições do RDoC, NIMH](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

O Atlas 0.50.0 organiza funções cognitivas percebidas e repercussões
percebidas no cotidiano em dois agrupamentos de curadoria a partir da
definição pública de domínio do PROMIS. As sete características são
autoavaliações ou atribuições candidatas. Cinco indicadores descrevem
concentração, lembrança verbal e não verbal, fluência e interferência em
atividade. A percepção sobre o que outra pessoa notou e o impacto percebido
na qualidade de vida permanecem em curadoria conceitual. Os registros
preservam procedência, janela e limites de comparabilidade.
[Definições dos domínios adultos do PROMIS](https://healthmeasures.net/promis-basics/promis-domains/)

O Atlas 0.51.0 inclui um indicador de atribuição de origem sob consulta
controlada. O HMAA 1.18.0 oferece uma atividade experimental com consulta
a item já apresentado, duas fontes fictícias e condições balanceadas.
Os resultados descrevem a execução e distinguem erro de omissão. O
roteiro de relato mantém seu vínculo e sua finalidade.
[Atividades autorizadas](hmaa.md)

O Atlas 0.52.0 acrescenta dois recortes à solução SPI-27 já catalogada.
Um descreve a preferência declarada por uma imagem social comum em uma
ocasião. O outro registra a facilidade ou dificuldade de adaptação
percebida diante de uma mudança de rotina. As fichas distinguem imagem
desejada, reação alheia percebida, ajuste tentado e resultado observado.
Ambos os vínculos são candidatos situados, com janela e procedência
versionadas. [Preprint do SAPA Personality Inventory](https://doi.org/10.31234/osf.io/sc4p9)

O Atlas 0.53.0 vincula à flexibilidade de fechamento um indicador
candidato de identificação de contorno em malha. O HMAA 1.19.0 oferece
16 malhas originais com referência simultânea, procedência e
consentimento próprios. A disposição balanceada serve à descrição
experimental desta edição. A interpretação permanece condicionada à
apresentação, ao material e à estratégia utilizada. [HMAA](hmaa.md)

O HMAA 1.20.0 transforma oito indicadores candidatos de motivos
de escolha em atividades de autorreflexão disponíveis no Essential
ou no Standard. A família existente preserva consentimento e vínculos
próprios por roteiro. Quando uma mesma ocasião produz mais de
um registro, a procedência comum deve continuar visível. Os relatos
distinguem a origem do motivo informado da decisão e do desfecho
observado. [HMAA](hmaa.md) · [Schwartz et al. (2012)](https://doi.org/10.1037/a0029393)

O Atlas 0.54.0 acrescenta oito indicadores candidatos em agrupamentos CHC
já catalogados. Eles descrevem recordação de sentido, fluências associativa,
expressiva e figural, previsão de transformação visual, identificação de
figura incompleta, rastreamento de linhas e julgamento geométrico sob
variação do entorno. As fichas especificam a condição, a janela, a origem
comum e a distinção entre erro, omissão e incerteza quando aplicável. A
curadoria oferece desenhos de observação e ainda requer protocolos
específicos para disponibilização. [McGrew (2014), pp. 22–23, 26 e 36–38](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

O Atlas 0.55.0 inclui em Afetividade um subdomínio teórico de emoções
existenciais ligadas à própria saúde. Seis estados candidatos distinguem
felicidade e tristeza ligadas à saúde vivida, alívio após recuperação
percebida, esperança de melhora, ansiedade diante de um desfecho incerto
e desesperança diante de um desfecho percebido como inevitável. As
definições descrevem objetos e janelas temporais na teoria de controle e
valor. Permanecem no catálogo conceitual, sem coleta, indicadores
operacionais, rastreio clínico ou instrumentos. [Pekrun (2024), tabela 2 e seção Existential Emotions](https://doi.org/10.1007/s10648-024-09909-7)

O HMAA 1.21.0 conecta nove indicadores vigentes do Atlas a roteiros
próprios de deliberação e ação. Atividades sobre expectativa de
aprovação e pressão social preservam formulações separadas. Os
registros de projeto distinguem a previsão de um passo de sua execução
posterior, com janela e origem declaradas. A versão e o contexto da
atividade são preservados no registro local. [HMAA](hmaa.md)

O HMAA 1.22.0 liga um experimento autoral ao indicador vigente de
configuração prevista após transformações. A comparação usa duas grades
da mesma escala e propostas da ordem correta ou da ordem invertida.
O desenho e as regras geométricas são versionados. As escolhas,
omissões e condições descrevem a execução autorizada. [HMAA](hmaa.md)

O Atlas 0.56.0 acrescenta um subdomínio de antecedentes relacionais,
dois julgamentos candidatos e oito indicadores de cognição social. Os
desenhos de Fiske cruzam precedência e disputa de horário entre equipes
inventadas. Distinguem as informações da situação e os julgamentos de
posição, competição, acolhimento e competência. Os recortes de Abele
separam capacidade atribuída, iniciativa e afabilidade. O recorte de
Leach registra semelhanças e diferenças percebidas sem identificar os
grupos. As fichas registram janela, insuficiência e origem comum. São
propostas de observação no catálogo, com aplicação pendente. [Fiske et al. (2002)](https://doi.org/10.1037/0022-3514.82.6.878) · [Abele et al. (2016)](https://doi.org/10.3389/fpsyg.2016.01810) · [Leach et al. (2008)](https://doi.org/10.1037/0022-3514.95.1.144)

O HMAA 1.23.0 liga oito indicadores existentes a roteiros de estudo,
processo criativo e custo percebido. Cada roteiro produz um registro
descritivo próprio. Proveniência, contexto, consentimento e limitações
acompanham o vínculo ao Atlas. Os relatos mantêm separadas a estratégia
declarada, as condições para aplicá-la e as consequências percebidas.
[HMAA](hmaa.md)

O HMAA 1.24.0 liga o indicador de trajeto seguido ao primeiro
experimento autoral de rastreamento em linhas. A tarefa usa cruzamentos
sem junção, alterna o lado de entrada e apresenta dois destinos
plausíveis. A chave geométrica e os registros descritivos pertencem
à edição do experimento. [HMAA](hmaa.md)

O Atlas 0.57.0 acrescenta dez indicadores candidatos para facetas
vigentes de personalidade e valores. Os cenários distinguem franqueza,
resposta a uma vantagem indevida, interesse pelo prestígio, mérito
próprio e consideração de alternativas incomuns. Os registros situados
descrevem a disposição de um conjunto, o esforço até um critério e a
reação após contrariedade. Dois
indicadores tratam de imagem e reconhecimento como possíveis motivos
declarados. As fichas descrevem janela, contexto, insuficiência e origem
comum. A inclusão descreve possibilidades de observação sem ativar
protocolos ou instrumentos. [Lee e Ashton](https://hexaco.org/scaledescriptions) · [Schwartz et al. (2012)](https://doi.org/10.1037/a0029393)

O HMAA 1.25.0 liga 12 indicadores vigentes a roteiros em dez
macrodomínios. Os registros mantêm separadas impressão, observação,
interpretação e escolha imaginada. O vínculo usa a revisão do
indicador e a edição do roteiro. Tempo e condições declarados
acompanham os relatos. [HMAA](hmaa.md)

O Atlas 0.58.0 acrescenta um subdomínio sobre fases iniciais do
interesse situacional. O início e a continuidade do interesse pelo
mesmo conteúdo são estados candidatos. Novidade percebida, margem de
escolha, trabalho conjunto, manuseio de material e ligação à
experiência própria são condições contextuais. Os sete indicadores
separam condições oferecidas, ações e interesse relatado. A curadoria
preserva a possibilidade de origem comum e o escopo observacional do
estudo em oficina de ciências com oito adolescentes. A cópia
institucional declara CC BY-NC-ND 4.0. As fichas são descrições
autorais que permanecem como propostas de investigação.
[Renninger, Bachrach e Hidi (2019)](https://doi.org/10.1016/j.lcsi.2018.11.007) · [Cópia institucional consultada](https://works.swarthmore.edu/fac-education/162)

O HMAA 1.26.0 associa um experimento autoral ao indicador de
casos quantitativos resolvidos. Os 16 casos usam uma referência e
duas propostas com proporções conferidas por multiplicação cruzada.
A resposta, as marcas da interface e o procedimento declarado
compõem observações separadas. [HMAA](hmaa.md)

O HMAA 1.27.0 conecta cinco observáveis de interesse situacional
a roteiros originais de Essential a Advanced. O desenho mantém
separados interesse pelo conteúdo, condições e ações declaradas.
A continuidade refere-se a dois momentos do mesmo contato.
Os relatos preservam a procedência da anotação e a possível
dependência entre fichas da mesma ocasião. [HMAA](hmaa.md)

O Atlas 0.59.0 acrescenta cinco indicadores candidatos em cinco
macrodomínios com base nas taxonomias CHC e RDoC. Os observáveis
tratam de conhecimento prático verbal, nomeação de objetos,
manutenção de pulso musical, atribuição de um efeito a uma ação
própria e atribuição de crença a outra pessoa sob acesso limitado
à informação. As fichas especificam condições, janela, procedência
e critérios de ausência ou ambiguidade. Permanecem propostas de
observação, sem atividades habilitadas ou escores psicométricos.
[CHC Theory 101](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf) · [RDoC, Agency and Ownership](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/agency-and-ownership) · [RDoC, Understanding Mental States](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/understanding-mental-states)

O Atlas 0.60.0 acrescenta dois agrupamentos conceituais e seis
estados candidatos em Experiência estética. O primeiro reúne
fascínio, comoção, assombro e nostalgia durante a apreciação.
O segundo distingue o desafio de interpretar e o esclarecimento
percebido. Os agrupamentos organizam a curadoria de respostas
situadas. A estrutura fatorial e as subescalas investigadas no estudo
têm escopo próprio. As definições autorais preservam a distinção
entre estado afetivo, julgamento da obra e disposição estável.
[Schindler et al. (2017)](https://doi.org/10.1371/journal.pone.0178899)

O HMAA 1.28.0 liga o observável de atribuição de crença a um
experimento de acesso desigual a avisos. Seis materiais autorais
aparecem em três condições de acesso. A ordem das alternativas varia
e a chave deriva das premissas da cena no servidor. O relatório
distingue escolha de informação insuficiente, recusa e omissão por
tempo. A justificativa categórica permanece opcional. [HMAA](hmaa.md)

O Atlas 0.61.0 registra em Pertencimento um agrupamento conceitual
e três características candidatas. O acesso a um ambiente de
convivência descreve uma oportunidade. O motivo declarado para
criar conexão com um lugar e a percepção de ter lugar naquele
ambiente descrevem experiências situadas. Os registros da CIF
continuam a descrever participação. O quadro conceitual de Allen
e colaboradores descreve a interação entre esses aspectos e as
competências para pertencer. A curadoria acrescenta conceitos
ao Atlas. Indicadores e atividades seguem pendentes de desenho.
[Allen et al. (2021)](https://doi.org/10.1080/00049530.2021.1883409)

O Atlas 0.62.0 acrescenta seis fichas candidatas de observação em
Pertencimento e Experiência estética. As três primeiras distinguem
o acesso descrito a uma ocasião, a razão declarada de se aproximar
de um lugar e a percepção situada de ter lugar nele. As três
restantes distinguem atenção cativada, comoção e esclarecimento
percebido durante a apreciação. As fichas tratam separadamente
fonte, janela, informação faltante, ausência relatada e dependência
entre registros originados no mesmo episódio. A curadoria preserva
o escopo descritivo.
[Allen et al. (2021)](https://doi.org/10.1080/00049530.2021.1883409) · [Schindler et al. (2017)](https://doi.org/10.1371/journal.pone.0178899)

O HMAA 1.29.0 complementa a observação guiada de intenção adiada com uma
tarefa autoral de doze cartões. Ela distingue classificação e marca, preserva
janelas parciais e usa o indicador de ação após pista já existente. A oferta
acrescenta um experimento candidato, com o mesmo elemento operacionalizado.
A execução sintética local verifica o contrato. Generalização, interpretação
psicométrica e precisão temporal física continuam sem avaliação empírica.
[Einstein e McDaniel, 1990](https://doi.org/10.1037/0278-7393.16.4.717)

O Atlas 0.63.0 acrescenta quatro indicadores candidatos com métodos distintos
em personalidade, cognição auditiva, comunicação interpessoal e experiência
estética. As fichas registram escolha declarada de companhia, discriminação
descritiva de segmentos iniciais, produção gestual e relato de nostalgia.
Cada ficha especifica contexto, janela, observação mínima, ausência e
dependência de origem. Os quatro alvos ganham um indicador direto.
A oferta de atividades permanece a mesma. A escolha situada, a diferença
acústica percebida, o gesto emitido e a reação relatada têm interpretações
próprias e precisam de investigação adicional.
[HEXACO](https://hexaco.org/scaledescriptions) · [CHC](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf) · [RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs) · [Schindler et al., 2017](https://doi.org/10.1371/journal.pone.0178899)

O HMAA 1.30.0 acrescenta um experimento autoral para julgamento de
comprimento em uma área visual antes contemplada por ficha.
A escala de apresentação é compartilhada dentro do quadro. O
registro distingue o julgamento geométrico de indeterminação, recusa e
omissão. Os seis pares se repetem nas duas condições, com dependência
de origem. O efeito das marcas periféricas permanece uma pergunta de
investigação.
[McGrew, CHC Theory 101, 2014](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

O HMAA 1.31.0 operacionaliza um indicador de transformação da ordem
por meio da mesma grade espacial dos experimentos anteriores. Uma
regra aparece após a sequência. Janelas completas e registros parciais
têm tratamento explícito, com vínculo ao Atlas, consentimento
independente e documentação da temporização de software.
Os efeitos da regra, a generalização e a validade permanecem
objetos de investigação.
[McGrew, CHC Theory 101, 2014](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

O Atlas 0.64.0 acrescenta dez fichas candidatas em oito macrodomínios.
Os alvos incluem reação estética, regulação interpessoal, solução de
aritmética simples, reconhecimento de palavras sob ruído, atribuição de
animacidade, ajuste motor, realce na leitura e tentativa de recuperação.
Cada ficha distingue a operação observável do resultado interpretado,
com janela, retenção mínima, informação ausente e origem compartilhada.
Há dez novos vínculos diretos e a oferta anterior de atividades é
preservada. Comparações dependem da disponibilidade do contraste em
cada desenho. [Lote reproduzível e fontes](../catalog/ontology-balanced-operational-acquisition-batch.json)

O Atlas 0.65.0 cataloga três influências propostas na formação de teorias
metacognitivas em um novo subdomínio. Ensino e convivência podem transmitir
explicações sobre a cognição. A reflexão sobre a própria experiência e a
discussão entre pares também podem contribuir para elaborá-las. Essas
influências podem coexistir. A origem proposta de uma explicação é uma
questão distinta do seu tipo, do conhecimento sobre estratégias de
aprendizagem e da regulação em uma tarefa.

Ensinar a sublinhar sem discutir como isso ajudaria a compreender deixa
em aberto a transmissão de uma explicação sobre a cognição. Avaliar uma
entrega sem formular uma explicação deixa a elaboração individual
indeterminada. Dividir tarefas sem discutir como se aprende deixa em
aberto a elaboração entre pares. O lote acrescenta relações hierárquicas
candidatas. [Schraw e Moshman, seção Sources of Metacognitive Theories, pp. 362–365](https://doi.org/10.1007/BF02212307)

O Atlas 0.66.0 acrescenta dois agrupamentos e seis características
candidatas em Sono e repouso e Bem-estar subjetivo. A arquitetura
NREM e REM descreve estados fisiológicos. A profundidade percebida e
a sensação de reparação são relatos que podem divergir entre si.
Classificar os estágios exige observação fisiológica adequada. A
regulação homeostática responde à história de vigília e sono, e pode
atuar junto ao ritmo circadiano. Um horário regular, isolado, deixa
a contribuição homeostática indeterminada.

Em fadiga, a experiência de cansaço e a limitação atribuída a ela
são características distintas. Uma pessoa pode relatar cansaço e
concluir a atividade sem limitação percebida. As duas fichas são
recortes curatoriais do domínio PROMIS. O lote preserva o grafo
direto e a oferta de atividades. [RDoC, Sleep and Wakefulness](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs) · [HealthMeasures, definições dos domínios PROMIS para adultos](https://healthmeasures.net/promis-basics/promis-domains/)

O Atlas 0.67.0 acrescenta dois agrupamentos curatoriais e quatro
estados candidatos no domínio de experiência estética. Divertir-se
com uma obra pode ocorrer sem usar humor com outras pessoas.
Estar sonolento diante de um objeto deixa em aberto a experiência de
tranquilização. Um juízo de feiura pode ocorrer sem desagrado.
Entediar-se numa fila pode coexistir com envolvimento na apreciação.
Cada distinção situa o estado em seu objeto e contexto. A estrutura
de medida desses agrupamentos ainda requer investigação.
[Schindler et al., 2017](https://doi.org/10.1371/journal.pone.0178899)

O Atlas 0.68.0 oferece dois agrupamentos e seis facetas candidatas em
Motivação e Metas e planejamento. Na avaliação de valor, distingue
a atividade do resultado e as razões intrínsecas das instrumentais.
Valorizar uma consequência pode sustentar uma tarefa desagradável.
Apreciar o próprio resultado pode coexistir com indiferença às suas
consequências. Cada uma das quatro avaliações pode ser favorável
ou desfavorável. [Pekrun, 2024, pp. 4–5](https://doi.org/10.1007/s10648-024-09909-7)

Nos planos contingentes, uma ocasião pode sinalizar o primeiro passo.
Uma interferência antecipada pode sinalizar o que fazer para tentar
preservar uma ação em andamento. Prever o obstáculo deixa em aberto
a resposta escolhida. A função do plano e sua execução são registros
distintos. O lote acrescenta uma classificação candidata das funções.
[Gollwitzer, 1999, pp. 494–495](https://doi.org/10.1037/0003-066X.54.7.493)

O Atlas 0.69.0 dá vínculos diretos de observação a oito alvos em seis
macrodomínios. As fichas separam o relato de expressão facial da
recepção, a finalidade do humor sobre si de uma piada genérica, e
o cansaço da restrição que a pessoa atribui a ele. Também descrevem
a resposta prevista a uma interferência, a consequência posterior
que dá valor a um resultado e a elaboração de explicações sobre
aprender em reflexão individual ou com pares.

As fichas usam observações facultativas, janelas e critérios de
ausência ou recusa. A origem comum fica registrada quando os campos
vêm do mesmo relato ou ocasião. Os oito vínculos ampliam a cobertura
operacional candidata. [Lote, definições e fontes do Atlas](../catalog/ontology-local-operational-diversity-batch.json)

O Atlas 0.70.0 acrescenta dois agrupamentos e seis facetas em Resolução de
problemas e Comportamento digital. Explicitar a questão, obter recursos,
testar uma resposta e comunicá-la são operações distintas da resolução
criativa. Podem reaparecer em ordens diferentes. Gerar opções para um
enunciado deixa em aberto se a pessoa reformulou o problema.
[Amabile, 2012, pp. 5–6](https://www.hbs.edu/ris/Publication%20Files/12-096.pdf)

Na adoção de uma tecnologia específica, a razão para começar a usar
e a competência percebida são conceitos distintos. Começar por uma
exigência do trabalho deixa em aberto se a pessoa acredita que conseguirá
usar a tecnologia. A fonte institucional descreve o objeto de estudo.
O lote acrescenta uma referência conceitual, preservando os bloqueios
do catálogo instrumental. [Center for Self-Determination Theory, ficha ACTA](https://selfdeterminationtheory.org/questionnaires/)

O Atlas 0.71.0 acrescenta dois agrupamentos e cinco facetas candidatas
em Memória e Linguagem. Na memória declarativa, distingue formar uma
representação, sua consolidação e a recuperação. A distinção diz
respeito às operações e pode se aplicar a diferentes conteúdos.
Uma tentativa de lembrar permite descrever o que foi recuperado e
deixa em aberto quais processos estabilizaram a representação.
[RDoC, Declarative Memory](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

Na compreensão da concordância, o relato experimental em inglês
descreve atenuação da perturbação quando outro nome é compatível
com o número de um verbo que viola a concordância com o sujeito.
A competição na recuperação por pistas é a hipótese explicativa.
Investigar o contraste em português ou em uma tarefa de julgamento
requer outro desenho. A referência e a curadoria preservam o grafo
direto e os materiais da tarefa existente.
[Wagers, Lau e Phillips, 2009](https://doi.org/10.1016/j.jml.2009.04.002)

O Atlas 0.95.0 acrescenta dez primeiras ligações diretas. As
fichas de aprendizagem separam sinal, ação e contexto, com
retorno simbólico sempre presente e sem valor material. A
interpretação depende também do valor reconhecido pela pessoa.
A profundidade percebida do sono permanece um relato subjetivo.
As fichas de apreciação, ajuda e privilégio registram situações
delimitadas e preservam a recusa. A ficha de conhecimento
declarativo existente cobre o recorte já operacionalizado.
[Lote, definições e fontes](../catalog/ontology-reference-learning-observables-batch.json)

O Atlas 0.96.0 distingue combinações de atribuições intergrupais,
centralidade, expressão e contentamento ligados a elementos da
identidade, e funções de teorias metacognitivas. Quatro associações
bibliográficas ficam na classe de relações e conservam o recorte dos
estudos. A orientação do controle é um uso discutido por Schraw e
Moshman. As duas características principais enunciadas pelos autores
são integração e capacidade de explicação e previsão. A edição é
conceitual e mantém os indicadores diretos existentes.
[Lote, definições e fontes](../catalog/ontology-social-identity-metacognition-batch.json)

O Atlas 0.97.0 acrescenta 19 primeiras ligações diretas em dez
macrodomínios. Centralidade, ação relatada e contentamento mantêm
referentes próprios. Previsão metacognitiva ocorre antes do resultado.
As vinhetas CIF separam participação, acesso e resultado sem inferir
capacidade. As duas operações AB5C preservam a distinção entre manter
um arranjo e criá-lo, e comparam passos só com a mesma finalidade e
restrições. As fichas mantêm a recusa e não usam itens instrumentais.
[Lote, definições e fontes](../catalog/ontology-identity-function-observables-batch.json)

O Atlas 0.98.0 separa conteúdo de aspirações, motivos da ação e
condutas de treinadores. A edição distingue na valoração prospectiva
as referências declaradas pela fonte, as condições do estímulo e a
possibilidade de atribuir saliência de incentivo. A privação fica
somente no recorte conceitual, sem coleta ou proposta de tarefa.
A fonte institucional descreve conceitos e a edição preserva a
elegibilidade instrumental vigente.
[Lote, definições e fontes](../catalog/ontology-aspirations-and-reward-valuation-batch.json)

O Atlas 0.99.0 acrescenta 20 primeiras ligações diretas. Registra o
objeto declarado das aspirações, distingue ato descrito de oportunidade
em cenas autorais e caracteriza referências da valoração antes de
escolha ou resultado. Os guias mantêm recusa e indeterminação. A
privação permanece conceitual. A saliência de incentivo fica sem guia
até haver contraste que a distinga de preferência e previsão de retorno.
[Lote, definições e fontes](../catalog/ontology-aspiration-situated-observables-batch.json)

O Atlas 0.100.0 delimita condições sociais da avaliação de realização
e condições de busca de metas com dois subdomínios e 16 fichas
conceituais. Demanda da tarefa, expectativa externa, estrutura de
metas, retorno e composição do grupo têm referentes distintos. A
troca de meio conserva a meta, e o ensaio antecipado tem por objeto o
pareamento de ocasião e resposta. As fichas conservam as hipóteses
da literatura e o grafo direto da edição anterior.
[Lote, definições e fontes](../catalog/ontology-learning-appraisal-goal-conditions-batch.json)

O Atlas 0.101.0 acrescenta 15 primeiros vínculos diretos e alcança
903 elementos com indicador ligado na revisão local. As vinhetas
distinguem critérios, mensagens, janelas e oportunidades. Os relatos
de preparação preservam a ordem declarada e a recusa. A curadoria
mantém a ficha de escolha de procedimento existente e deixa sem novo
guia o roteiro perceptivo habitual, cuja habitualidade exigiria
observação além de uma única ocasião.
[Lote, definições e fontes](../catalog/ontology-achievement-goal-context-observables-batch.json)

O Atlas 0.102.0 distingue componentes candidatos da agência motora,
relações espaciais e temporais na memória declarativa e a finalidade
regulatória que pode receber prioridade entre as metas sociais. A
associação bibliográfica preserva a condição de horizonte percebido
como limitado na amostra de Lang e Carstensen. O refinamento por
informação sensorial já está coberto pelo nó de dinâmica. A categoria
de generatividade aguarda definição verificável. A edição é conceitual.
[Lote, definições e fontes](../catalog/ontology-agency-memory-social-goal-concepts-batch.json)

O Atlas 0.103.0 liga 17 primeiros indicadores em dez macrodomínios.
Os guias separam relação recuperada e item isolado, intenção
imediata e ação, oportunidade de assistência e apoio prestado.
Em escolhas autorais, motivo declarado ganha um referente situado.
Os registros de sequência de materiais e intervalos de estudo já
cobrem os dois recortes Dunlosky avaliados nesta rodada. A recusa,
a ausência e a dependência por origem comum continuam explícitas.
[Lote, definições e fontes](../catalog/ontology-situated-process-and-context-observables-batch.json)

O Atlas 0.104.0 separa apreciações de realização, proposições da
teoria de controle e valor e associações amostrais entre facetas
de agência e comunhão e seus correlatos. As fichas de Pekrun
conservam o referente, o contraste e a revisão da hipótese de
raiva. As fichas de Abele mantêm as diferenças e os resultados
inconclusivos por amostra. As relações bibliográficas ficam na
classificação conceitual e o grafo operacional permanece igual.
[Lote, definições e fontes](../catalog/ontology-achievement-feedback-and-agentic-literature-batch.json)

O Atlas 0.105.0 acrescenta 11 primeiras ligações diretas. As
fichas distinguem domínio atual declarado, foco sob incerteza,
composição expressiva, finalidade funcional e condições de
participação. A tarefa de conflito simbólico vigente já registra
o contraste proposto em Fan. Quatro códigos CIF permanecem sem
guia até o cotejo do capítulo integral. As hipóteses e relações
bibliográficas seguem sem aplicação individual.
[Lote, definições e fontes](../catalog/ontology-learning-social-and-context-observables-batch.json)

O Atlas 0.106.0 distingue estados referidos à ação, ao atributo e à
consequência social. As três relações epistêmicas conservam as
condições postuladas na teoria de controle e valor. A autoria de
pensamento e os juízos de capacidade e característica própria ficam
no recorte conceitual RDoC. A edição preserva os vínculos diretos e
mantém o controle percebido separado da causalidade demonstrada.
[Lote, definições e fontes](../catalog/ontology-social-referents-and-self-appraisal-batch.json)

O Atlas 0.107.0 liga 16 primeiros indicadores em 11 macrodomínios.
O lote delimita autodescrições, ações representadas e condições de
participação. Os recortes VIA tratam a estrutura de ações ou artefatos
autorais. O exemplo de orgulho conserva em fala ficcional a atribuição
a uma consequência social. As propostas de autoria da informação e
de avaliação de justificativa já têm referentes nos guias vigentes.
[Lote, definições e fontes](../catalog/ontology-self-action-and-participation-observables-batch.json)

O Atlas 0.108.0 distingue seis referentes estéticos e quatro
operações sobre teorias metacognitivas. A vitalidade descreve energia
percebida como disponível. A energização dirigida exige referência
a uma atividade ou finalidade. O recorte mantém os registros
abrangentes anteriores e não estabelece separação fatorial. A
edição local chega a 1.501 características candidatas com os
vínculos diretos preservados.
[Lote, definições e fontes](../catalog/ontology-aesthetic-referents-and-metacognitive-theory-batch.json)

O Atlas 0.109.0 acrescenta 14 primeiras ligações. As fichas de teoria
metacognitiva usam materiais distintos para separar postulado, dado,
contraprova e formalização. Os guias funcionais registram condições e
ações descritas em vinhetas. Os dois termos positivos devem conservar
referentes declarados próprios, sem escala. A surpresa e o consumo já
possuem guias com os campos observáveis pertinentes a este recorte.
[Lote, definições e fontes](../catalog/ontology-interpretation-and-functional-referents-observables-batch.json)

O Atlas 0.110.0 liga 13 primeiros indicadores a atos ou materiais
descritos em contextos autorais. A análise de fluxo é prospectiva e
a avaliação confronta medida já disponível com meta explícita. Os
exemplos de força e afeto registram ação ou fala de personagem.
O contraste auditivo aguarda controles independentes. O retorno
longitudinal a conteúdo exige desenho próprio para conservar a
distinção entre disposição relatada e ação observada.
[Lote, definições e fontes](../catalog/ontology-action-and-documentary-observables-batch.json)

O Atlas 0.111.0 acrescenta sete primeiros vínculos em alocação,
mediação e ações situadas. A curadoria deixa o recorte MDMQ sem guia
até o cotejo primário. A edição local reúne 312 subdomínios, 1.501
características candidatas, 1.002 indicadores, 981 elementos com
indicador direto, 461 com atividade, 231 protocolos originais e
30 experimentos automatizados. O inventário é estrutural. A prontidão
operacional exige a verificação da revisão exata e revisão humana.
[Lote, definições e fontes](../catalog/ontology-allocation-and-situated-action-observables-batch.json)

O Atlas 0.112.0 registra três sobreposições candidatas entre fichas RDoC
de classes diferentes. O cotejo do glossário e da matriz do NIMH
reconhece os referentes compartilhados de atribuição de estados mentais,
percepção de animacidade e diferença entre recompensa prevista e obtida.
As duas páginas têm a mesma origem institucional. As classes e definições
das fichas permitem conservar diferenças de escopo. A resposta inicial à
recompensa segue em revisão porque a primeira apresentação de um reforçador
e a obtenção de um resultado correspondem a condições distintas. O lote
é apenas relacional. As declarações do participante continuam ligadas a
seu nó e revisão. [Glossário do RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs) · [Matriz do RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/rdoc-matrix) · [Lote](../catalog/ontology-rdoc-referent-overlap-batch.json)

O Atlas 0.113.0 acrescenta descrições autorais ao agrupamento e a
cinco construtos ligados à amostra inglesa de 50 itens do IPIP.
A página oficial identifica os fatores e vincula os conjuntos de
marcadores ao estudo de Goldberg. O Crossref confirma a referência
bibliográfica. As descrições delimitam os marcadores desta edição.
Intelecto e imaginação se referem ao interesse por ideias e à
atividade imaginativa. Estabilidade emocional descreve o polo de
menor reatividade afetiva negativa nesse conjunto. O Atlas conserva
as fichas v1 e seus vínculos no histórico. As seis fichas v2 recebem
as 28 relações que continuam aplicáveis. Aplicação e interpretação
psicométrica seguem as decisões de elegibilidade por edição.
[Amostra oficial do IPIP](https://ipip.ori.org/new_ipip-50-item-scale.htm) · [Goldberg, 1992](https://doi.org/10.1037/1040-3590.4.1.26) · [Lote](../catalog/ontology-bffm-definitions-revision-batch.json)

O Atlas 0.114.0 organiza a aprendizagem autorregulada de Zimmerman
em antecipação, realização e autorreflexão, conforme a síntese
secundária consultada de Panadero. Análise da tarefa, meta, estratégia
prevista, progresso, regulação, juízo, atribuição e reação mantêm
referentes próprios. As relações com Schraw e Moshman e com Nelson
indicam sobreposição candidata. As três fichas de observação
distinguem registro prospectivo, anotação durante a tarefa e
julgamento posterior. A ordem declarada e a origem comum ficam
explícitas. A elegibilidade instrumental e a equivalência entre
métodos seguem seus critérios próprios de avaliação.
[Panadero, 2017](https://doi.org/10.3389/fpsyg.2017.00422) · [Lote](../catalog/ontology-zimmerman-self-regulation-phases-batch.json)

O Atlas 0.116.0 distingue duas áreas da aprendizagem autorregulada
de Pintrich, comportamento e contexto, descritas na síntese de
Panadero. A curadoria usa rótulos e definições próprios para sete
aspectos da Figura 10. As três sobreposições candidatas delimitam
referentes em relação ao progresso e ao envolvimento em Zimmerman
e à busca de apoio instrumental no Brief COPE.

Cinco indicadores candidatos separam a mudança da dedicação, o
pedido efetivo de auxílio, o acompanhamento de condições durante
a tarefa, a tentativa de renegociação e o juízo posterior do
ambiente. Cada ficha preserva a janela, a fonte comum quando
conhecida e a diferença entre condição, ação, desfecho e julgamento.
Os indicadores descrevem episódios. Sua relação com medidas de
aprendizagem e eventual eficácia permanece uma questão empírica.
[Panadero, 2017, Figura 10](https://doi.org/10.3389/fpsyg.2017.00422) ·
[Lote](../catalog/ontology-pintrich-context-behavior-batch.json)

O Atlas 0.119.0 acrescenta a área de motivação e afeto de Pintrich.
A curadoria relaciona nove aspectos às quatro fases da Figura 10
de Panadero. Mantém juízos prévios, relatos durante o estudo e
interpretações posteriores em suas janelas de observação. Há nove
indicadores candidatos e nove roteiros originais do Standard.
O grafo registra sobreposições com Zimmerman, Pekrun e outros
referentes sem estabelecer equivalência ou independência entre relatos.
[Panadero, 2017, Figura 10](https://doi.org/10.3389/fpsyg.2017.00422) ·
[Lote](../catalog/ontology-pintrich-motivation-affect-batch.json)

O Atlas 0.93.0 vincula dezesseis indicadores candidatos em sete
macrodomínios. A recepção gestual mantém a forma do gesto em
contextos distintos. Prosódia e vocalizações preservam a diferença
entre detecção, significado atribuído, intenção e emissão. Os
guias sonoros exigem condições de audibilidade ou de observação.

As demais fichas distinguem função física percebida, critérios
de escolha, posições comunitárias, convenções e preferências
situadas. A avaliação de probabilidade usa apenas desfechos
simbólicos descritos. O catálogo conserva os resultados de
concordância em inglês e suas hipóteses com o estado conceitual
anterior. [Lote, definições e fontes](../catalog/ontology-social-signal-context-observables-batch.json)

O Atlas 0.94.0 acrescenta dezessete fichas conceituais do RDoC.
As referências de ameaça distinguem o sinal, a avaliação da
possibilidade e a duração da exposição ou resposta. As fichas
de perda descrevem o objeto da privação. Retirada do retorno e
impedimento de obtê-lo conservam condições distintas.

Em aprendizagem por recompensa, as associações com estímulo,
ação e contexto têm fichas próprias. A edição preserva os
vínculos diretos e a biblioteca de atividades. As fichas são
referências de catálogo, com condição, crença e faceta
conceitual preservadas na classificação.
[RDoC, sistemas de valência negativa e positiva](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

O Atlas 0.72.0 acrescenta dois agrupamentos e seis facetas em Julgamento
sob incerteza e Hábitos e rotinas. As expectativas de resultado
atribuídas a condições da situação e as atribuições retrospectivas
à própria intenção ou a uma condição são crenças situadas.
Achar que um lugar silencioso permite estudar deixa em aberto se a
pessoa espera que o lugar, por si, produza aprendizado.
[Pekrun, 2024, pp. 4 e 8](https://doi.org/10.1007/s10648-024-09909-7)

No recorte sobre hábitos, distingue-se a pista ambiental, a pista
interna e a sequência cognitiva aprendida. Observar uma notificação
uma vez deixa em aberto se surgiu uma rotina estabelecida.
Pistas podem coexistir. As relações acrescentadas são hierárquicas
e descritivas, com preservação dos vínculos diretos anteriores.
[RDoC, Habit](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

O Atlas 0.73.0 acrescenta três subdomínios aninhados e seis facetas
candidatas. Para emoções de realização, separa o resultado ainda
antecipado do resultado percebido como já ocorrido. A alegria antecipada
e a tranquilidade diante de um êxito esperado são estados distintos.
Considerar provável um resultado, por si, deixa a reação afetiva
indeterminada. Contentamento e decepção são recortes retrospectivos.
[Pekrun, 2024, pp. 9–10](https://doi.org/10.1007/s10648-024-09909-7)

Na afiliação, a aproximação a uma pessoa específica pode ocorrer no
contexto de um vínculo já formado. A resposta à interrupção desse
vínculo é outro alvo. Cooperação com outras pessoas pode ocorrer sem
vínculo seletivo, e a interrupção pode suscitar respostas diferentes.
A curadoria preserva os vínculos operacionais vigentes.
[RDoC, Affiliation and Attachment](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

O Atlas 0.74.0 acrescenta dois agrupamentos e sete facetas candidatas.
No controle cognitivo, distingue escolher a meta, atualizá-la,
representá-la e mantê-la durante a ação. Dizer qual
meta já estava em vigor deixa em aberto se houve seleção naquele
momento. As quatro operações são distinções conceituais de um
subconstruto do RDoC. [NIMH, Cognitive Control](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

Na orientação funcional, o recorte do código b114 distingue as
referências de tempo, lugar e pessoa. A atenção orientada a um
estímulo ou a lembrança de um fato, isoladamente, deixa em aberto
como a pessoa se situa nesse contexto. As referências permanecem
descrições candidatas, sem qualificadores clínicos.
[OMS, ICF Checklist, b114](https://www.who.int/docs/default-source/classification/icf/icfchecklist.pdf)

O Atlas 0.75.0 acrescenta dois agrupamentos e seis facetas em
Autoconceito e Cognição social. No julgamento sobre si, distingue
o que a pessoa considera que compreendeu ou lembrou, o que interpreta
estar sentindo e uma tendência que percebe em diferentes ocasiões.
Conhecer uma estratégia geral deixa em aberto se houve compreensão
no episódio relatado.

Na atribuição a outra pessoa, são objetos distintos a ação que se
acredita que ela planeja, o resultado que se acredita que deseja
e o afeto que se atribui à ocasião. Desejar um resultado pode
coexistir com a decisão de permanecer sem agir. Os registros
descrevem interpretações situadas e o vínculo já existente de
crença atribuída é preservado.
[RDoC, Self-Knowledge e Understanding Mental States](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

O Atlas 0.76.0 acrescenta dois agrupamentos e seis facetas em
Interesses e Experiência de trabalho. A curadoria sobre exploração
separa o desafio que a pessoa percebe, uma conversa que orienta a
compreensão e a apropriação percebida de uma parte da investigação.
Ter opções de escolha deixa em aberto se algum elemento passou a
ser percebido como próprio. As distinções são apresentadas no
contexto observacional estudado. [Renninger, Bachrach e Hidi, 2019, Tabela 5](https://doi.org/10.1016/j.lcsi.2018.11.007)

No trabalho, o recorte distingue normas de crítica severa, normas
de circulação de ideias e meios de desenvolver propostas. Compartilhar
uma sugestão deixa em aberto se existe procedimento para elaborá-la.
As fichas representam condições de contexto. Seu efeito em cada
organização exige investigação. [Amabile, 2012, The Social Environment](https://www.hbs.edu/ris/Publication%20Files/12-096.pdf)

O Atlas 0.77.0 acrescenta oito indicadores candidatos para alvos
sem vínculo direto, em sete macrodomínios. As fichas distinguem a
possibilidade de elaborar propostas, a orientação oferecida e a
apropriação percebida. Também delimitam a mudança de meta, o juízo
da compreensão atual, o desejo atribuído a personagem fictícia,
a tranquilidade diante de êxito esperado e a condição citada ao
explicar um desfecho.

Os registros têm método, contexto, janela, opções de recusa e
tratamento da origem compartilhada. As atribuições a personagens
permanecem interpretações. Exemplos como trocar de estratégia
mantendo a mesma finalidade ajudam a distinguir as operações.
[Lote, definições e fontes do Atlas](../catalog/ontology-appraisal-context-observables-batch.json)

Ao abrir um dossiê pelo relatório modular, a navegação interna do Atlas
mantém o retorno para a área investigada. Relações estruturais,
indicadores e vínculos integrativos conservam a perspectiva do destino
e o escopo já verificado. O retorno leva ao cabeçalho do relatório.
A entrada direta e os escopos inválidos continuam sob consulta explícita.

Na jornada sintética Deep, seguir uma relação estrutural reproduziu
a perda do escopo em Chromium e WebKit. A verificação inclui a passagem
pelo indicador após recarregar o dossiê e a comparação da configuração
do participante antes e depois da consulta.

O Atlas 0.78.0 distingue três operações no raciocínio motivado.
A ficha registra a primeira razão declarada, a ligação proposta
entre uma razão e uma conclusão e o critério aplicado a uma
justificativa. Os registros têm janelas distintas. Listar razões
deixa a ligação em aberto. Declarar desejo de precisão deixa em
aberto qual critério foi aplicado. Registros do mesmo caso
podem compartilhar a origem.

O agrupamento leva a árvore local a 300 subdomínios candidatos.
As facetas preservam a distinção entre operações e finalidades
de raciocínio já catalogadas. Os indicadores descrevem respostas
em casos autorais e deixam indeterminados o viés e a ordem dos
processos internos. [Kunda, 1990, resumo](https://doi.org/10.1037/0033-2909.108.3.480)

O Atlas 0.79.0 acrescenta dez guias para características que
aguardavam um indicador diretamente ligado. Quatro fichas
distinguem formular o problema, preparar-se para resolvê-lo,
checar uma solução e comunicá-la. Outras duas descrevem regras
de crítica e de circulação de ideias em equipes fictícias.
[Amabile, 2012](https://www.hbs.edu/ris/Publication%20Files/12-096.pdf)

As demais fichas distinguem motivo de adoção digital, competência
percebida para uma ação específica, dificuldade percebida durante
uma exploração e valor atribuído a um desfecho por si. Cada guia
delimita uma janela, registra indisponibilidade e prevê recusa.
As observações do mesmo caso podem compartilhar origem.
[ACTA, descrição institucional](https://selfdeterminationtheory.org/questionnaires/)
· [Renninger, Bachrach e Hidi, 2019](https://doi.org/10.1016/j.lcsi.2018.11.007)
· [Pekrun, 2024](https://doi.org/10.1007/s10648-024-09909-7)

O Atlas 0.80.0 acrescenta quinze primeiros vínculos em nove
macrodomínios. Quatro guias propõem comparações autorais de
atenção sob estímulo concorrente, rotação, igualdade entre
padrões e alternativas sob restrição prática. Registre o
intervalo da interface com condição e resposta para delimitar
o que o tempo observado representa. [McGrew, CHC Theory 101](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

Os guias de retorno separam a espera, a primeira apresentação
e a observação após uma repetição. Outros guias situam o juízo
da própria experiência, a atribuição a personagens, a escolha
e a manutenção da meta e a condição interna percebida antes de
uma rotina. A expectativa sobre o que ocorrerá em uma condição
externa é registrada antes de mostrar o desfecho. Cada ficha
explicita janela, recusa e limites de interpretação. O mesmo
caso pode ser origem compartilhada de vários registros.
[RDoC, definições oficiais](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)
· [Pekrun, 2024](https://doi.org/10.1007/s10648-024-09909-7)

O Atlas 0.81.0 acrescenta doze estados candidatos e um agrupamento
social. O recorte distingue atributos, ações, consequências e a
pessoa como um todo na avaliação social. Atribuir uma consequência
à ação alheia expressa a perspectiva de quem relata. Também entram
o tédio após um impasse de compreensão, o relaxamento durante a
atividade e o alívio diante de um desfecho favorável antes tido
como adverso. São fichas conceituais. Os vínculos de observação e
os instrumentos mantêm suas revisões.
[Pekrun, 2024, Tabela 2 e pp. 20–22](https://doi.org/10.1007/s10648-024-09909-7)

O Atlas 0.82.0 separa a intensidade percebida da dor da
interferência que a pessoa atribui a ela ao participar de
atividades sociais, cognitivas, emocionais, físicas e recreativas.
Uma ocasião pode abranger mais de um referente. As fichas de
função física distinguem a capacidade percebida para movimentos
de regiões centrais e para afazeres instrumentais. A capacidade
relatada e uma tarefa concluída têm significados distintos.
As oito fichas são candidatas conceituais e preservam os vínculos
de observação existentes. [HealthMeasures, definições de domínios adultos](https://healthmeasures.net/promis-basics/promis-domains/)

A busca do dossiê do Atlas conserva em memória as chaves normalizadas
da edição carregada. O filtro usa a mesma ordem do catálogo, as
revisões vigentes e o limite de 30 resultados. O histórico continua
buscando rótulos de registros retirados e usa o identificador quando
o catálogo vigente é insuficiente. O índice deriva apenas do catálogo.

Em ensaio isolado do algoritmo no Node, com 2.442 nós, as listas
coincidiram em 592 comparações. A construção única levou cerca de
10 ms. A mediana das buscas repetidas passou de 6,72 ms para 0,13 ms
nesse ensaio. A latência de renderização da interface segue sem
estimativa dessa medição.

O Atlas 0.83.0 vincula dezesseis primeiros indicadores candidatos
a características distribuídas por oito macrodomínios. As fichas
de orientação distinguem o período, o ambiente e os papéis das
pessoas na ocasião. A função física percebida tem campos separados
para o movimento ou afazer, apoio e execução. Esses registros
preservam as categorias de ausência e indeterminação.

As fichas de afeto mantêm o atributo, a ação, o benefício, o
impasse e a etapa do resultado como referentes próprios. Os
guias de vínculo social, referência de meta em curso e sinal de
parada delimitam a ocasião e a resposta disponível. As operações
são candidatas, com alternativas de recusa e origem compartilhada
explícitas. O lote mantém a biblioteca de atividades existente.
[Definições, vínculos e fontes](../catalog/ontology-situated-observation-coverage-batch.json)

O Atlas 0.84.0 acrescenta onze fichas conceituais em três
macrodomínios. Sete descrevem condições de trabalho como
pressão temporal, liberdade para escolher meios e reconhecimento
de contribuições. Três descrevem processos de síntese, mudança
de leitura habitual e exploração sob ambiguidade. As fichas
preservam a distinção entre condições do ambiente e processos
da pessoa. [Amabile, 2012](https://www.hbs.edu/ris/Publication%20Files/12-096.pdf)

A ficha de regulação pela competência descreve a proposta de
desenvolver recursos pertinentes à tarefa antes de ocasiões
futuras de realização. A contribuição emocional desse
desenvolvimento permanece uma hipótese da teoria. O grafo de
observações e a biblioteca de atividades preservam as revisões
existentes. [Pekrun, 2024, p. 18](https://doi.org/10.1007/s10648-024-09909-7)

O Atlas 0.85.0 vincula dezesseis indicadores candidatos em nove
macrodomínios. Distinguem respostas em bloco autoavançado,
mudanças percebidas em figura estável, detalhe de episódio
recuperado sob pergunta e sequência mental relatada em rotinas.
As propostas auditivas dependem de audibilidade e de contraste
controlado. Os métodos ainda estão em fichas de curadoria.

Em avaliação e afeto, há campos próprios para expectativa,
consequência, valor do fazer e experiência declarada antes ou
depois do resultado. A recusa, a informação insuficiente e a
ausência de estímulo ou de observação têm tratamentos próprios.
Registros obtidos no mesmo cenário podem compartilhar origem.
[Lote, definições e fontes do Atlas](../catalog/ontology-perception-appraisal-observables-batch.json)

O Atlas 0.86.0 acrescenta dez características em três macrodomínios.
No plano contingente, perceber a ocasião, dedicar-lhe atenção sob
concorrência e recordar a ocasião escolhida são recortes distintos.
A ação disparada pelo encontro de uma pista mantém o conceito
existente de memória prospectiva.
[Gollwitzer, 1999, pp. 494–495](https://doi.org/10.1037/0003-066X.54.7.493)

Na corruminação, retomada, especulação conjunta e foco afetivo
podem coexistir na mesma conversa. A fonte primária estudou
participantes jovens. A ficha mantém em aberto a generalização
para adultos. [Rose, 2002, resumo](https://doi.org/10.1111/1467-8624.00509)

Em aprendizagem, a previsão de compreensão e a ordem planejada
de estratégias são prospectivas. A apreciação do resultado e a
do processo de regulação são retrospectivas. O lote conserva as
observações e atividades nas versões anteriores.
[Schraw e Moshman, 1995, pp. 354–355](https://doi.org/10.1007/BF02212307)

O Atlas 0.87.0 acrescenta quinze primeiros vínculos diretos em
seis macrodomínios. As fichas distinguem condições do trabalho,
processos de síntese, pistas de um plano, hipóteses em conversa
e decisões prospectivas de aprendizagem. A seleção de meios
e o foco afetivo já contam com operações catalogadas.
O caso pode sustentar mais de um registro com origem comum.

Cada novo guia registra método, contexto, janela e limites,
com oportunidade de recusa ou indicação de informação
insuficiente. O desenvolvimento de competência permanece
como finalidade de uma atividade futura quando foi apenas
planejado. [Lote, definições e fontes](../catalog/ontology-context-regulation-observables-batch.json)

O Atlas 0.88.0 acrescenta quatorze recortes conceituais. Na
ativação descrita pelo RDoC, a evocação e a modulação da
sensibilidade têm referentes próprios. Os ritmos circadianos
distinguem sincronização com sinais recorrentes e organização
temporal antes de demandas ambientais. A edição conserva o
grafo de observações. [RDoC, definições oficiais](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

No encontro estético, foram incluídos beleza sentida, interesse
pelo objeto, sensação de energização e alegria. Os estados de
Pekrun mantêm separados os referentes da atividade em curso,
do desfecho conhecido e da própria pessoa. Esses estados são
candidatos de catálogo. [Schindler et al., 2017](https://doi.org/10.1371/journal.pone.0178899)
· [Pekrun, 2024, Tabela 2](https://doi.org/10.1007/s10648-024-09909-7)

O Atlas 0.89.0 acrescenta vinte indicadores candidatos com
primeiro vínculo direto, em sete macrodomínios. As fichas
estéticas distinguem afeto, objeto e julgamento. Nas situações
de realização e avaliação social, as janelas separam a atividade
em curso do resultado conhecido e da avaliação referida a si.

Os guias cognitivos separam a compreensão contextual de uma
expressão falada, a disponibilidade imediata de elementos e
repercussões percebidas no cotidiano. A codificação declarativa
segue como candidata conceitual. Reconhecimento posterior deixa
em aberto qual etapa produziu a diferença. As fichas de ambiente
registram a condição disponível separadamente de uso e efeito.
[Lote, definições e fontes](../catalog/ontology-aesthetic-cognitive-observables-batch.json)

O Atlas 0.90.0 acrescenta oito fichas conceituais. A exploração
de conteúdo distingue afeto, papel reconhecido, uso de recurso
tecnológico e conhecimento disponível. A disposição a retomar
um conteúdo fica no macrodomínio de Interesses, junto às fases
iniciais já catalogadas. As condições foram estudadas em contexto
juvenil específico. [Renninger, Bachrach e Hidi, 2019](https://doi.org/10.1016/j.lcsi.2018.11.007)

Os recortes de funcionamento percebido distinguem a restauração
associada ao sono, a nitidez do pensamento e a mudança percebida
entre ocasiões. São descrições candidatas de percepções próprias.
Os vínculos de observação e a aplicação instrumental mantêm seu
estado anterior. [HealthMeasures, domínios adultos](https://healthmeasures.net/promis-basics/promis-domains/)

O Atlas 0.91.0 registra dezessete primeiros vínculos em seis
macrodomínios. A exploração de conteúdo distingue intensidade
afetiva, papel reconhecido, uso de função tecnológica, conhecimento
anterior e disposição a retomar. As fichas de funcionamento
percebido mantêm objeto e janela próprios. A observação vigente
sobre restauração associada ao sono cobre esse recorte.

Na CIF, as fichas separam produtos, disponibilidade de ajuda,
posições expressas e acesso a serviços. Em situações de decisão,
a revisão voluntária de uma posição e a verificação efetiva de uma
consequência antes de escolher são operações candidatas. Os guias
preservam recusa, informação insuficiente e origem compartilhada.
[Lote, definições e fontes](../catalog/ontology-interest-function-context-observables-batch.json)

O Atlas 0.92.0 distingue treze recortes conceituais. Gestos,
prosódia e vocalização não lexical têm fichas próprias para
recepção e produção. Configuração facial, resposta contingente
e movimento biológico são pistas possíveis de animacidade, com
referentes distintos de identidade e interpretação de intenção.
[RDoC, comunicação e percepção social](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

Na compreensão de concordância em inglês, a presença de atração
com nome não interposto e a diferença de tempo na leitura após
um atrator plural são resultados do estudo. O início da recuperação
no verbo ou após uma discrepância permanece em hipóteses alternativas.
As fichas conservam a língua, o desenho e os contextos da fonte.
[Wagers, Lau e Phillips, 2009](https://doi.org/10.1016/j.jml.2009.04.002)
