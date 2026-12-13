# Atlas integrado, pesquisa cognitiva e montagem adaptativa

## Perspectivas da investigação

O Atlas 0.19.0 oferece seis perspectivas. Elas são opções de navegação independentes do nível, dos métodos, do orçamento e da temporalidade selecionados no HMAA.

| Perspectiva | Conteúdo |
| --- | --- |
| Estrutural | Definições, classes científicas, hierarquia e relações candidatas |
| Processual | Indicadores operacionais, protocolos, métodos, condições e limitações |
| Comportamental | Registros descritivos, experimentos originais e resultados externos com proveniência declarada |
| Contextual | Observações agrupadas pelo contexto declarado, com categoria para contexto indisponível |
| Temporal | Sequência observada, método, contexto e janela operacional |
| Integrativa | Concordâncias declaradas entre registros distintos, discordâncias, lacunas, proveniência e planejamento |

As perspectivas usam o mesmo dossiê local que alimenta o grafo. Os resumos consideram o consentimento vigente e a revisão atual da característica ou de indicador diretamente associado. O histórico anterior continua no dossiê. A concordância declarada exige ao menos dois registros distintos ligados ao mesmo nó e à mesma revisão. A interface mostra separadamente a contagem de métodos. Vínculos pertinentes, contrários e inconclusivos permanecem visíveis. A ausência de registro descreve a cobertura da investigação.

A contagem de cobertura local e o filtro de lacunas usam os mesmos
elementos elegíveis na edição do catálogo exibida. Um vínculo só cobre
um elemento nessa contagem quando a API indica revisão ativa e a revisão
coincide com a que o Atlas apresenta. As linhas de revisões anteriores
ou de elementos retirados continuam na consulta histórica.

A lista completa de elementos candidatos é montada quando seu painel
é aberto. A busca do próprio Atlas por característica ou identificador
continua disponível com o painel fechado. Abra a lista para usar nela
a busca de texto do navegador.

Os links de cobertura, proveniência e temporalidade do relatório HMAA abrem
o dossiê correspondente no Atlas. Nos níveis Deep e Ultra, a seção de
temporalidade também oferece a cronologia dos nós com vínculos. O retorno
foca o título do relatório e recupera sua área, inclusive após recarga e
quando a área difere do foco de planejamento salvo. O Atlas apresenta os
metadados das evidências e a narrativa permanece no Histórico autorizado.
Um dossiê de macrodomínio segue o recorte do Atlas e pode ficar sem
observações quando o relatório inclui evidência em nós descendentes.

A cronologia mostra data, revisão, método, contexto e tipo de resultado. Os
filtros selecionam metadados dos vínculos fornecidos pelo HIIE. A contagem
indica vínculos exibidos e mantém visíveis as diferenças de método e contexto
quando os filtros estão abertos. A comparação longitudinal segue os critérios
vigentes do HMAA para consentimento, protocolo, revisão, contexto e intervalo.
[Acompanhamento longitudinal](hmaa.md)

A perspectiva processual abre a ficha do protocolo no HMAA sem alterar o plano. O participante pode selecionar o escopo na configuração se desejar executá-lo. Os relatórios HMAA vinculam o escopo às perspectivas estrutural e temporal. Valores instrumentais externos continuam sob as regras de proveniência existentes. A integração de resultados heterogêneos se abstém de produzir um escore psicológico.

A perspectiva estrutural conserva a regra de observação do indicador
quando o dossiê é aberto. A regra vem da mesma revisão da definição
exibida.

## Margem da jornada Deep em WebKit

Na revisão `4b097d9`, quatro execuções locais sintéticas repetiram a
jornada Deep no WebKit em ordem sem trace, com trace, com trace, sem
trace. O limite permaneceu em 30 s, com um trabalhador, sem novas
tentativas automáticas. Três execuções atingiram o limite e a quarta
terminou em uma asserção da matriz responsiva aos 29,8 s. Nenhuma
concluiu a jornada neste ensaio. Os registros disponíveis da quarta
rodada identificam a etapa, sem identificar falha de largura.

Cada trace registrou 14 leituras do snapshot HMAA pelo navegador, com
medianas de 1.012 e 1.011 ms. O tempo mediano de espera pela resposta
foi de 1.008 e 1.009 ms. A mesma leitura da fixture durou de 1,76 a
2,00 s nas quatro rodadas. As leituras podem se sobrepor. Esses tempos
localizam a investigação no snapshot HMAA e ainda não isolam sua
operação interna mais custosa.

O HMAA passou a indexar as características por escopo a partir do
catálogo público em memória. A comparação com a varredura anterior
confere pertencimento e ordem em todos os escopos. Em oito rodadas
alternadas com dois perfis sintéticos e bancos cifrados equivalentes,
os snapshots completos dos 361 escopos coincidiram para cada perfil
e recorte. A ausência de sessão continuou produzindo HTTP 401 e a
revogação do consentimento, HTTP 403. A mediana de 24 leituras
aquecidas por variante caiu de 1.017,08 para 49,19 ms no executor local.
Os resultados dependem do catálogo e do ambiente desse ensaio.

No pareamento seguinte da jornada Deep em WebKit, a base atingiu o
prazo em uma rodada e completou a outra em 29,6 s. A revisão concluiu
as duas rodadas em 8,0 e 8,2 s sob o mesmo limite local de 30 s.
Esse ganho foi observado em emulação sintética. A CI desta revisão
segue pendente.

## Cobertura e curadoria

A classificação transversal conserva traços, estados, capacidades, atividades, contextos, parâmetros e indicadores em classes próprias. O lote curado acrescenta 23 subdomínios, 55 construtos e 23 indicadores. Os agrupamentos incluem controle executivo, monitoramento de aprendizagem, raciocínio condicional, busca de decisão, valência narrativa, confiança epistêmica e criatividade. As relações de sobreposição são candidatas. As fontes, definições, critérios operacionais e revisões acompanham os registros.

| Marco | Atlas 0.19.0 | Meta intermediária |
| --- | ---: | ---: |
| Macrodomínios | 50 | 50 |
| Subdomínios | 200 | 200 |
| Construtos, facetas e nuances candidatos | 976 | 1.200 |
| Indicadores candidatos | 333 | 500 |
| Identidades instrumentais documentadas | 150 | 150 |
| Protocolos originais | 50 | 50 |

As metas finais de 300+ subdomínios, 2.000+ características, 10.000+ indicadores e 400+ instrumentos permanecem no plano diretor. [Lote e proveniência](../catalog/ontology-integrated-batch.json)

O SKAE mantém 211 identidades rastreáveis, das quais 61 são provisórias. A revisão de 12 entradas do Open Test Archive conferiu a correspondência entre o título, o tipo de recurso, a descrição da edição e a origem DataCite. Um exemplo é o PSQ arquivado, cuja descrição distingue as formas de 30 e 20 itens. Ele mantém uma identidade diferente do PSS. A documentação do depósito é um estágio de curadoria. A fila SIRE oferece filtros por direitos, edição, evidência e pontuação, modalidade digital e enquadramento profissional. Ela herda as pendências dos dossiês e não libera instrumentos. A bancada e os rascunhos privados do TPAE continuam sob seus controles anteriores. [Linhagem instrumental](../catalog/skae-lineage.json)

## Protocolos e condições

A biblioteca inclui 11 novos roteiros originais e uma quarta tarefa automatizada. Os roteiros cobrem atenção e vigilância, controle de ação, mudança de regra, raciocínio condicional, prática distribuída, confiança, criatividade e identidade narrativa. O participante conserva os relatos e a proveniência de suas observações. Roteiros retrospectivos têm alcance descritivo.

A tarefa de palavras apresenta quatro sequências de três palavras num conjunto fechado de nove. As palavras aparecem no centro, uma por vez, e as opções surgem em ordem sorteada. O registro conserva sequência apresentada, resposta, ordem das opções, exposição, tempo de seleção, contexto, tipo declarado de dispositivo e método de entrada. A posição da escolha, os elementos lembrados fora de ordem e as interrupções são medidas descritivas da tarefa. O uso do português, a estratégia, a prática e as condições de exibição afetam o resultado. A medição ocorre no relógio do navegador. [Calibração física e limites](processos-cognitivos.md)

## Modelagem sintética

O HPCL preserva os ensaios de difusão, detecção de sinal e aprendizagem por erro de previsão. Acrescenta um HMM de dois regimes com emissão binária ancorada e probabilidade simétrica de troca desconhecida. O filtro atualiza o estado após cada retorno. O treino de 360 observações determina os pesos posteriores da taxa de transição. A predição de 180 observações futuras mantém esses pesos e usa somente o histórico disponível antes de cada resposta. O desenho compara escolha e log da duração a referências estacionária e de média de treino, respectivamente. A regressão de duração usa a ambiguidade prevista e inclui abstenção se ela variar pouco. São avaliadas duas resoluções da grade, um prior alternativo e três sementes. Emissões iguais dão abstenção por simetria do desenho. A propagação é condicional às emissões ancoradas e à relação de escolha estipulada. LBA, modelos de corrida e IRT de tempo de resposta seguem em investigação. [Rabiner, filtro de Markov oculto](https://doi.org/10.1109/5.18626)

O HC3LM avalia a transferência da calibração independente em 18 braços sintéticos. Desloca a âncora em −0,35, zero ou +0,35 sem modificar os pares de treino e de avaliação. Com cargas e variâncias fixas, a localização relativa acompanha o deslocamento inverso da âncora. As predições por método permanecem iguais. Ao intervalo normal condicional de 90% soma-se uma faixa explícita de sensibilidade para a hipótese de erro sistemático limitado. Sem sustentação para a transferência entre métodos e contextos, continua a abstenção sobre a localização absoluta. A análise conserva o contraste entre identificabilidade prática, desempenho preditivo e validade psicológica.

## Viabilidade antes da montagem adaptativa

A análise acrescenta uma montagem com reserva de cotas aos 24 cenários adaptativos e às 48 combinações de capacidade anteriores. Para cada eixo, cada pessoa exige (q) itens distintos. Com (N) pessoas e capacidade residual (r_i) por item, a alocação simétrica exige (sum_i min(r_i,N) ge Nq). Na rede bipartida o lado das pessoas é homogêneo, de modo que o teste para o maior subconjunto implica os testes dos subconjuntos menores. Durante a montagem, uma escolha só é elegível quando existe um complemento da forma atual que conserve capacidade para todas as pessoas seguintes. Entre itens elegíveis, a política usa informação de Fisher.

A análise exibe o maior comprimento combinatoriamente viável, o menor comprimento com suporte local nos pontos −2, 0 e 2 e uma testemunha conservadora de informação numa mesma forma. A testemunha usa a soma dos menores valores por item nesses pontos. Ela se refere à informação nos pontos analisados, sem certificar que toda a coorte possa receber a mesma forma sob o teto de exposição. A análise também registra o menor comprimento testado que atingiu cobertura marginal de 90% nos dois eixos, quando observado. A fronteira de Pareto compara exclusivamente as alocações simuladas completas, usando comprimento, erro médio, déficit de cobertura e exposição máxima.

Nos casos incompatíveis, o sistema exibe o tamanho mínimo de banco mantendo o teto ou o teto mínimo mantendo o banco. São alternativas de desenho. As restrições aplicadas ao experimento permanecem intactas. A prova se restringe ao banco sintético de eixos independentes e cotas simétricas. Bancos reais, pré-requisitos individuais, sobreposição de conteúdos, calibração e restrições probabilísticas conjuntas exigem outro desenho. [Cenários anteriores](processos-cognitivos.md)

O script `scripts/compare_atlas_research.py` confere a atualização bayesiana com NumPy e SciPy, reconstrói a alocação via fluxo máximo, compara três instâncias com variáveis binárias via MIP e verifica as faixas de sensibilidade do HC3LM. A comparação recebe os relatórios sintéticos de `hpcl-demo`, `multidimensional-psychometrics-demo` e `context-loading-demo`. CAT e MCAT permanecem sintéticos.

## Operação privada

A candidata mantém a aplicação v0.2.0-alpha com onze migrações SQLCipher e exportação 1.15.0. A revisão consolida a cadeia do PR #24 contra a `main`, com o histórico preservado para decisão humana. A operação de referência usa acesso local e dados sintéticos, com backup anterior e posterior, restauração em diretórios distintos, recuperação da chave de acesso, exportação e exclusão. As verificações físicas em MacBook e iPhone são etapas do operador. A consulta pública da `main` indicou `protected: false`, e a consulta administrativa retornou HTTP 403. [Operação privada](alpha-operacao.md) · [Proteção administrativa](engenharia-ci.md)

## Resultados do incremento

A montagem com reserva completou as 128 formas previstas em cada uma das
74 alocações combinatoriamente viáveis. No banco de 24 itens por eixo, o
maior comprimento foi 14 itens sob o teto de 38 usos por item. No banco
com sete itens em um eixo, foi de quatro. Uma forma de 20 itens com o
banco maior exigiria pelo menos 34 itens em cada eixo sob o teto de 38,
ou pelo menos 54 usos por item com o banco atual. As alternativas não foram
aplicadas. Nenhuma condição apresentou uma testemunha robusta de informação
dentro da cota. Cinco das doze condições alcançaram 90% de cobertura
marginal nos dois eixos em pelo menos um comprimento. As cinco ocorreram
na mesma semente. A maior capacidade de montar formas não implicou
calibração generalizável. Os 24 cenários e as 48 combinações anteriores
foram reproduzidos com resultados idênticos.

Na aprendizagem em dois regimes, as previsões fora da amostra superaram as
referências de escolha e de duração nos seis casos com emissões separadas.
O intervalo de 90% incluiu a taxa geradora em cinco. Na semente 103, a taxa
de 0,04 ficou abaixo do intervalo de 0,06 a 0,14. Os três casos sem
separação das emissões geraram abstenção. A comparação independente
divergiu no máximo em `5,6e-16`. Ela também conferiu 72 alocações por
fluxo máximo e três problemas reduzidos de restrições por MIP.

Nos 18 braços HC3LM de transferência, o intervalo condicional incluiu a
localização geradora em sete. A faixa de sensibilidade incluiu a
localização em 17. As contagens são resultados da simulação e incluem
cenários pareados. O RMSE dos métodos foi invariante ao deslocamento da
âncora dentro de cada grupo. Os intervalos de seis grupos foram
reproduzidos por implementação independente.

A execução de palavras, as seis perspectivas, a pausa, a retomada, a
exclusão do registro e a fila de curadoria foram verificadas em Chromium e
em WebKit com perfil móvel. A atualização em loopback preservou o perfil
sintético e verificou o esquema SQLCipher 11, a exportação 1.15.0,
a restauração de backups cifrados, a rotação da chave de acesso e a exclusão.

O preflight inicial apontou a mudança na URL padrão de um vínculo existente
e um seletor relativo incompleto no teste do painel de alocação. A URL sem
parâmetro de perspectiva voltou a abrir a integração por padrão. O teste
do painel passou a localizar o cenário na seção correta, preservando a
asserção numérica e a matriz responsiva.

## Procedência dos registros na cronologia

A cronologia mostra contexto, revisão do Atlas e as edições de protocolo
e roteiro guardadas em cada registro autorizado, quando disponíveis.
O relatório Deep ou Ultra utiliza os mesmos metadados por vínculo. As
edições vêm do registro cifrado e continuam visíveis mesmo que o catálogo
passe a outra edição. Registros sem edição de roteiro têm ausência
explícita. A apresentação exclui os textos associados a esses vínculos e
as condições de consentimento e exclusão continuam aplicáveis.

Quando há grupos diferentes na cronologia, o filtro de protocolo e
edição restringe os vínculos pelo identificador público do protocolo,
a edição da atividade e a versão do roteiro. Registros sem
correspondência no catálogo formam a opção de protocolo indisponível,
com as versões guardadas ainda visíveis em cada linha. O filtro pode ser
combinado com contexto, método e datas. A demonstração de equivalência
entre medições exige evidência própria.

Na auditoria estática, `scripts/audit_scientific_coverage.py --sobreposicoes`
preserva as repetições textuais e apresenta separadamente rótulos que,
após normalizar caixa, acentos e pontuação, coincidem entre indicadores
ligados ao mesmo alvo e revisão vigentes. Na edição 0.181.0 foram
examinados 1.727 indicadores. A triagem encontrou dez grupos com
definição repetida e cinco com operação repetida, sem rótulos repetidos
nessa vizinhança. Os grupos são candidatos à revisão conceitual, com
fontes, vínculos, versões e atividades preservados.

Uma convergência declarada conta registros distintos vinculados à mesma
revisão. Eles podem compartilhar pessoa, ocasião, método ou outra origem.
A comparabilidade longitudinal e a independência dependem de evidências
próprias.

O grafo sinaliza direções declaradas opostas quando há vínculos
vigentes relacionados e contrários para o mesmo nó e revisão. Vínculos
em alvos diferentes, mesmo dentro do mesmo dossiê, mantêm suas direções
separadas. O contexto e o método continuam disponíveis para examinar
a comparabilidade. O marcador expressa declarações do participante.

A perspectiva integrativa mostra os registros com direções opostas por
alvo e revisão. Para cada direção, lista os tipos de registro, os contextos
declarados e a quantidade de registros sem contexto. O vínculo abre a
perspectiva contextual no mesmo escopo do relatório. Revogação e exclusão
atualizam o agrupamento a partir dos registros vigentes. As diferenças de
contexto orientam a leitura e a investigação complementar. A comparabilidade
entre esses registros e a independência das fontes permanecem indeterminadas.

No modo longitudinal dos roteiros descritivos originais, o
planejamento verifica a atividade e as duas edições gravadas antes
de selecionar uma referência ou um retorno. A cronologia ainda mostra
as evidências históricas associadas. Cada edição pode ter sua própria
linha de base. Uma edição compatível é uma condição operacional para a
comparação, cujos limites incluem a janela, o contexto e o método.

## Escopo da consulta de evidências

A consulta ao dossiê carrega vínculos do nó solicitado e dos seus
indicadores diretos. Preserva o histórico do nó e a ordem cronológica.
Consentimento e revisão vigente continuam determinando a inclusão de
registros no grafo. O HMAA e a exportação mantêm a leitura integral
necessária aos seus fluxos.

Dois ensaios sintéticos mantiveram fixas 1.201 fontes e variaram apenas
a quantidade de vínculos a um alvo alheio. Cada ensaio alternou os
binários em quatro blocos, com 24 solicitações autenticadas por bloco.
O JSON completo permaneceu idêntico nos dois binários e volumes.
O plano SQL comparativo usou o índice existente por identificador de nó.

| Ensaio | Vínculos alheios | Faixa de p50 na base | Faixa de p50 com filtro |
| --- | ---: | ---: | ---: |
| Com outra suíte em execução | 60 | 14,14–14,71 ms | 15,61–17,26 ms |
| Com outra suíte em execução | 1.200 | 21,14–23,63 ms | 14,58–17,03 ms |
| Sem a outra suíte, ordem invertida | 60 | 13,65–13,69 ms | 13,23–13,95 ms |
| Sem a outra suíte, ordem invertida | 1.200 | 21,06–21,18 ms | 13,44–13,61 ms |

Os tempos correspondem à rota HTTP em loopback na instância Cloud.
O cenário maior apresentou ganho nas duas ordens. No cenário menor,
a primeira execução teve p50 superior e a réplica apresentou faixas
próximas. O maior p95 com filtro na réplica menor foi 20,09 ms,
ante 15,62 ms na base. A dispersão entre blocos limita a estimativa
de latência de cauda para outros ambientes e cargas.

## Carregamento do catálogo da edição

O servidor serializa uma vez o catálogo fixado na compilação e
reutiliza os bytes após verificar a sessão de cada solicitação.
Consultas a registros individuais seguem pelas rotas autenticadas.
A política HTTP `Cache-Control: no-store` permanece aplicada.

Em dois processos de depuração com Atlas 0.141.0, bancos isolados e
sessões sintéticas, 24 pares alternados de solicitações em loopback
após três aquecimentos tiveram medianas de 134,29 ms na base e 1,57 ms
com a reutilização. Os 3.182.169 bytes da resposta coincidiram em
todas as solicitações. O teste também confirmou HTTP 401 após
aquecimento quando a sessão foi omitida. O ensaio mede o servidor
Cloud aquecido. Rede, primeira solicitação, distribuição de cauda e
dispositivos físicos exigem medidas próprias.

O catálogo estático aceita gzip após autenticação. O servidor negocia
o formato com `Accept-Encoding` e mantém `Cache-Control: no-store`.
A compressão está restrita à rota `GET /api/foundation`. As rotas de
registros pessoais e exportação usam respostas sem essa compressão.

Em oito pares alternados no loopback Linux, com o Atlas 0.160.0
e o servidor em perfil de depuração, as representações coincidiram
byte a byte depois de descomprimir. A transferência caiu de 3.600.129
para 883.026 bytes com a configuração rápida, redução de 75,5%.
O tempo total mediano subiu de 4,7 para 137,6 ms nesse ensaio local.
A configuração padrão obteve 570.935 bytes em 304,1 ms. A opção rápida
foi escolhida para limitar o trabalho a cada requisição. A latência
nos dispositivos físicos ainda exige medição.

No Atlas 0.178.0, o servidor passou a reutilizar em memória a resposta
gzip completa do catálogo estático. A negociação continua a cargo da
mesma camada HTTP. A primeira consulta gzip autorizada materializa a
representação do processo. Autenticação, `Vary: accept-encoding` e
`Cache-Control: no-store` continuam aplicados. O catálogo em memória
não contém dados de participantes.

Em 24 pares alternados por versão, com processos de depuração no
loopback Cloud, a mediana gzip aquecida caiu de 157,7 para 1,5 ms.
O percentil empírico de 95% passou de 180,4 para 2,3 ms. Os 993.865
bytes gzip reproduziram os 3.994.334 bytes da representação sem
compressão. A primeira consulta gzip após materializar o JSON levou
152,8 ms na versão nova. Esses tempos medem o servidor local e sua
resposta, sem caracterizar renderização, conexão externa ou aparelho
físico.

## Atividades descritivas de métodos distintos

A cobertura por macrodomínio apresenta quantos elementos têm
indicadores vigentes associados a atividades de observação e de
autorreflexão. O total global deduplica os alvos de operacionalização.
Aulas continuam na contagem de estudo. A disponibilidade das duas
formas de investigação no catálogo não estabelece comparabilidade
dos registros produzidos, independência entre fontes ou validade
de medida. [Classificação e cobertura](cobertura-operacional.md)
