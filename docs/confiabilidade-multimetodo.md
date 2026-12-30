# Cobertura operacional e confiabilidade multimétodo

## Atlas 0.25.0

O lote versionado acrescenta descritores sobre humor, identificação
grupal, autoeficácia situada, apreciação estética, busca de sentido,
divergências interpessoais, interrupções digitais e geração de
alternativas. Referências, definições, métodos, janelas de observação e
limitações acompanham os novos relacionamentos. Os 18 macrodomínios
sem atividade na versão anterior ganharam ao menos um vínculo
descritivo. Essa cobertura nominal por macrodomínio ainda pode
representar uma única ocasião ou um único método.

| Medida | 0.24.0 | 0.25.0 | Marco intermediário |
| --- | ---: | ---: | ---: |
| Macrodomínios | 50 | 50 | 50 |
| Subdomínios | 215 | 223 | 250 |
| Características candidatas | 1.035 | 1.056 | 1.200 |
| Indicadores candidatos | 428 | 450 | 500 |
| Elementos distintos | 1.728 | 1.779 | — |
| Elementos com indicador diretamente ligado | 412 | 429 | 600 |
| Elementos com atividade associada | 172 | 214 | 250 |
| Elementos com associação experimental | 28 | 34 | — |
| Elementos com associação a experimento automatizado | 22 | 28 | — |
| Elementos com validade confirmada por edição no SIRE | 0 | 0 | — |
| Macrodomínios sem atividade associada | 18 | 0 | 0 |

A cobertura operacional inclui 208 classes de atividade com
indicadores da taxonomia de uso do tempo. Em capacidades cognitivas,
53 de 108 registros têm indicador direto, 27 têm atividade e 11
têm vínculo com automação. Contagens de catálogo e vínculos não
estimam precisão, confiabilidade e validade de medidas individuais.
A tabela original 0.24.0 está preservada. Use
`python3 scripts/audit_scientific_coverage.py FUNDACAO.json`
sobre a resposta autenticada de uma instância sintética para
reproduzir o CSV. [CSV 0.25.0](auditoria-cobertura-atlas-0.25.0.csv) · [Lote científico](../catalog/sources/hio-multimetodo.tsv)

O mesmo auditor agora gera duas listas em JSON a partir do retrato
sintético versionado de `/api/foundation`.

```sh
python3 scripts/audit_scientific_coverage.py fundacao-sintetica.json --lacunas
```

Cada célula representa um macrodomínio e uma classe científica. As
listas ordenam a quantidade sem indicador direto e a quantidade
sem atividade associada, respectivamente. Cada entrada inclui
denominador e taxa, usada no desempate. Células sem elementos
ficam agrupadas à parte. O total do Atlas vem dos contadores
deduplicados da fundação, porque um elemento pode pertencer a mais
de um macrodomínio. A cobertura psicométrica documentada tem sua
própria seção e segue as definições do SIRE.

No Atlas 0.25.0, foram encontrados 1.350 de 1.779 elementos sem
indicador direto e 1.565 de 1.779 sem atividade associada. O relatório
lista 218 células com lacunas de indicadores, 232 com lacunas de
atividades e 540 combinações sem elementos catalogados. Entre
facetas de Personalidade, ambas as lacunas abrangem 65 de 65
registros. Em Valores, 48 de 49 facetas ainda não têm atividade
associada. As listas orientam a revisão conceitual e operacional.
A pertinência de um indicador ou atividade requer avaliação própria
para cada classe e contexto. [Auditor](../scripts/audit_scientific_coverage.py)

Para preparar a curadoria por nó e revisão vigente, use a
classificação que acompanha a mesma versão da fundação.

```sh
python3 scripts/audit_scientific_coverage.py fundacao-sintetica.json \
  --fila catalog/ontology-scientific-classes.json \
  --macrodominio macro-17 --classe capacidade_cognitiva
```

A fila separa os nós sem indicador direto dos nós com indicador
direto e sem atividade. Apresenta fontes do nó, do indicador e
da relação. Uma atividade já associada a um nó sem indicador
direto aparece como tal. Antes de emitir a fila, o auditor
reconstrói os contadores de catálogo, indicador e atividade e
confere cada classe, no total deduplicado e em cada macrodomínio.
As revisões vigentes de ambos os extremos determinam se a relação
entra na contagem. Filtros limitam a apresentação da fila.

A saída inclui contagens por classe científica e atribuições por
macrodomínio dentro da seleção. Um registro com dois macrodomínios
conta uma vez no total e uma vez em cada atribuição. Em uma seleção
de macrodomínio específico, a contagem cobre o macrodomínio solicitado.
As classes ajudam a distinguir, por exemplo, indicadores operacionais
e agrupamentos já catalogados de características que ainda precisam
de uma ficha de observação.

Na fundação sintética do Atlas 0.25.0, **324 nós** tinham
indicador direto e careciam de atividade e 1.350 careciam de
indicador direto. O filtro do exemplo seleciona oito capacidades
com indicador sem atividade e onze sem indicador direto. Entre as
oito, o circuito fonológico tem um vínculo vigente ao indicador
candidato de evocação verbal. A adequação do desenho, a implementação
de uma atividade e a validação psicométrica exigem revisão própria.

### Evocação serial após interferência verbal

O HMAA oferece uma atividade original de nível 3 para o indicador
`hirs24-recall-verbal`, revisão 1. Ela reaproveita o banco autoral de
palavras da tarefa anterior e acrescenta evocação sem alternativas.
O desenho tem quatro pares de tentativas com listas distintas, duração
nominal idêntica e comprimentos pareados. Duas duplas começam com
símbolos visuais e duas com pseudopalavras. As oito apresentações
usam ordem fixa. As contagens por condição distinguem acertos em
ordem, respostas fora de posição, intrusões e omissões.

O servidor confere a sequência, as condições e a coerência dos tempos.
A entrada de texto é convertida em códigos no navegador, incluindo um
código único para palavras fora do banco. O registro mantém a edição,
o indicador, o consentimento e o contexto pelos fluxos já usados para
rascunho, pausa, retomada e exclusão. Os tempos são observados no
navegador. Digitação, prática, vocabulário e diferenças entre símbolos
e pseudopalavras limitam a interpretação. A diferença entre condições
permanece descritiva e o desenho não estima escores psicométricos.
[Estímulos e condições](../catalog/hmaa-verbal-interference.json)

### Ensaio de contrabalanceamento da evocação

A bancada offline compara a ordem vigente com seu espelho de
condições e com 16 formas cruzadas. As formas usam os mesmos alvos,
intervalos e comprimentos pareados. Cada par passa pelas quatro
posições de bloco, e cada alvo aparece em ambas as condições em cada
posição serial, quando todas as formas são usadas com o mesmo peso.
As transições dentro dos pares sempre trocam de condição. A alternância
da condição inicial entre pares conserva a condição nas três fronteiras
entre pares, reduzindo a diferença entre repetições e trocas consecutivas.

O contraste simulado é a média de posições corretas no intervalo verbal
menos a do visual. O desenho fixa um efeito arbitrário de −0,18 e
acrescenta separadamente prática não linear, fadiga, interação de
material com posição e efeito da condição anterior. A tabela mostra o
viés do contraste simples, em número esperado de posições, sem dados
de participantes nem erro amostral estimado.

| Ordem simulada | Prática | Fadiga | Material e posição | Condição anterior |
| --- | ---: | ---: | ---: | ---: |
| Vigente | +0,0217 | +0,0550 | −0,3585 | +0,0500 |
| Espelho | 0 | 0 | 0 | +0,0750 |
| 16 formas cruzadas | 0 | 0 | 0 | +0,0250 |
| Cruzado com uma forma ausente | +0,0018 | −0,0037 | +0,0154 | +0,0233 |

O equilíbrio é uma propriedade da alocação completa. A condição
anterior ainda pode afetar o contraste e a perda de uma forma
reintroduz desequilíbrio. Antes de um piloto, é preciso definir
alocação, registro persistente da forma, exclusões, interrupções e
análise da condição anterior. A bancada preserva a edição vigente e
vincula o relatório ao SHA-256 do arquivo de estímulos usado.

```sh
python3 scripts/compare_serial_order.py --output /tmp/hirs-ordem.json
```

### Adaptações de roteiros guiados a novas lacunas

Três atividades reaproveitam a estrutura de coleta de roteiros
existentes, com identificação própria e observáveis específicos.
Cada vínculo abaixo usa o indicador e a característica na revisão 1.

| Novo observável | Característica e indicador no Atlas | Roteiro de origem, edição 1.0.0 | Fonte já catalogada |
| --- | --- | --- | --- |
| Extensão lida, duração e interrupções | `chc21-grw-rs` · `chs-palavras-lidas` | `tempo_de_estudo` | `mcgrew-chc-codebook-2014` |
| Ordem e transições entre categorias de uma prática | `dun-mistura` · `hirs25-ordem-materiais` | `registrar_preparo_e_troca` | `dunlosky-aprendizagem-2013` |
| Valores por repetição na mesma unidade e mudanças de condição | `newell-ganho-repeticao` · `hirs25-pratica-repeticoes` | `planejar_pratica_espacada` | `newell-rosenbloom-1981` |

As variantes exigem nova coleta e consentimento. A observação de uma
leitura depende do texto e da modalidade. A ordem observada da prática
descreve a sessão. A diferença entre repetições depende das condições
de execução e da unidade registrada. Os resultados antigos mantêm sua
edição e seu vínculo de origem. A inferência de equivalência de medida
e a aplicação instrumental continuam sujeitas às próprias verificações.

### Família de observação justificada

A família parametriza três etapas de autoria, situar o material,
justificar a resposta e qualificar a evidência. A variante de leitura
liga a resposta à localização verificável de uma passagem e preserva a
distinção entre omissão, ambiguidade e falta de apoio. A variante de
dedução documenta premissas, passos em ordem e hipóteses adicionais.
Os alvos são `chc21-grw-rc` e `chc21-gf-rg`, com os respectivos
indicadores `chs-compreensao-evidencia` e `chs-deducao-passo` na
revisão 1 do Atlas e fonte `mcgrew-chc-codebook-2014`.

Cada variante declara seu roteiro-base por edição, suas perguntas, o
contexto, a finalidade, o consentimento e a limitação. O gerador local
aceita apenas roteiros originais guiados e confere a relação versionada
com a fonte no catálogo. O HMAA recebe atividades materializadas com
identidades próprias e exige nova coleta. A verificação de catálogo
confere que a configuração reproduz exatamente as atividades existentes.

```sh
python3 scripts/materialize_hmaa_guides.py
# Para materializar variantes inéditas já revisadas:
python3 scripts/materialize_hmaa_guides.py --write
```

[Configuração da família](../catalog/hmaa-guide-family.json)

A mesma família inclui evocação por pista em pares autorais, com
registro da resposta antes da conferência, para `chc21-glr-aprender-ma`
e `chs-associacoes-lembradas`. A atividade de reconhecimento oferece
opções e permanece separada. A variante de ancoragem liga
`hj-ancoragem` a `hirs23-ancora-estimativa`, registrando estimativas
antes e após uma referência declarada, na mesma unidade. As fontes
catalogadas são `mcgrew-chc-codebook-2014` e `tversky-kahneman-1974`,
com ambos os vínculos na revisão 1. Os protocolos produzem registros
descritivos com coleta e consentimento próprios.

O registro de oportunidades de conversa relaciona
`diamonds-sociabilidade` ao indicador `diamonds-interacao-registrada`,
ambos na revisão 1 e com fonte `rauthmann-diamonds-2014`. O roteiro
delimita um episódio, separa oportunidade presente, ausente ou sem
observação e registra participação somente quando aplicável. Utiliza
um contexto geral e pede que nomes, falas e locais específicos de
outras pessoas fiquem fora do registro. A descrição se refere à
oportunidade percebida naquela situação. Na fundação sintética, os
elementos com atividade passaram de 232 para 234. A fila perdeu
somente o nó da característica, de 315 para 314 lacunas.

### Roteiros situados em sete macrodomínios

Cada roteiro usa o vínculo de indicador e característica na revisão
1 do Atlas. A biblioteca registra separadamente as fontes, o
consentimento e as condições de cada coleta.

| Registro | Característica e indicador | Fonte catalogada |
| --- | --- | --- |
| Alternativas examinadas antes de uma escolha identitária | `marcia-exploracao` · `hirs23-opcoes-identitarias` | `marcia-identidade-1966` |
| Compromisso enunciado, domínio e ocasião | `marcia-compromisso` · `hirs23-compromisso-relatado` | `marcia-identidade-1966` |
| Consequência observada ou esperada de uma transição | `luhmann-impacto` · `hirs28-evento-impacto` | `luhmann-eventos-2021` |
| Ativação percebida em ocasião declarada, separada do agrado | `russell-ativacao` · `hirs24-ativacao-contextual` | `russell-afeto-1980` |
| Intenção prospectiva e revisões datadas | `tpb-intencao` · `hirs24-intencao-acao` | `ajzen-planejado-1991` |
| Incentivo percebido, ação inicial e continuidade | `cw-impulso` · `hirs24-incentivo-acao` | `carver-white-1994` |
| Ação observada, apoio interpretado e explicação alternativa | `mayer-benevolencia-percebida` · `hirs27-benevolencia-incidente` | `mayer-davis-schoorman-1995` |
| Motivo em registro livre prévio ou declarado após pergunta | `schwartz21-autodirecao-acao` · `schwartz21-motivo-declarado` | `schwartz-refinado-2012` |

O registro de Schwartz conserva a origem da menção. Sem anotação
anterior às perguntas, a menção inicial fica indeterminada. O registro
de Ajzen conserva a intenção declarada e as revisões que o participante
informa. O episódio de Carver e White separa incentivo percebido de
ação, continuidade e interrupção. Episódios compartilhados entre
roteiros podem produzir evidências dependentes. As atividades geram
observações situadas, sem estimar traços ou confirmar intenção alheia.
A fundação sintética confirmou 250 elementos com atividade, ante
234 no lote anterior. A fila de elementos com indicador direto e
sem atividade passou de 314 para 306. Os indicadores candidatos e
seus vínculos diretos mantêm as contagens de 450 e 429, respectivamente.
[Configuração dos roteiros](../catalog/hmaa-guide-family.json)

## Protocolos e Atlas individual

A biblioteca inclui 140 protocolos, dos quais 127 originais
(108 roteiros e 19 experimentos automatizados) e 13 externos. A
produção divergente segue um roteiro livre com contexto,
restrições, alternativas e justificativas. Para automação dessa
atividade, ainda seria necessário um desenho que preserve
respostas abertas e critérios de avaliação auditáveis.

Os três experimentos novos são escolha de direção sob conflito
simbólico, previsão com retorno e confiança em decisões lógicas.
A escolha com conflito mede respostas em condições congruentes e
incongruentes nesta sequência. Cancelamento motor pede desenho
próprio. A previsão registra previsão, condição, omissão, confiança
e retorno apresentado depois da resposta. A frequência é fixa
nesta edição, com oito tentativas por caixa e proporções 6/8 e 2/8
de círculos. No experimento lógico, 50%, 70% e 90% são probabilidades
de acerto declaradas. A média do erro quadrático, ou Brier, usa
somente respostas com probabilidade. Respostas sem confiança e
omissões ficam em contagens próprias. Nenhuma dessas tarefas
estima um traço ou fornece uma avaliação clínica.

O reconhecimento visual de arranjos originais operacionaliza
`chc21-gv-mv` pelo indicador `chs-reconhecimento-visual`, ambos na revisão
1 do Atlas e com fonte `mcgrew-chc-codebook-2014`. A edição 1.0.0
apresenta dois padrões de oito círculos em sequência. Em cada condição
de distância de Hamming (2 ou 4), há dois padrões exibidos consultados
e dois distratores. A posição do padrão consultado e a posição do
padrão mais próximo do distrator ficam balanceadas. As contagens de
reconhecimento correto, falso reconhecimento, padrão conhecido
rejeitado, distrator rejeitado e omissão são apresentadas por condição.
A série usa ordem fixa, tem apenas quatro tentativas por condição e
depende da apresentação visual e do navegador. O protocolo descreve
respostas na situação observada e requer consentimento próprio.
A fundação sintética passou de 230 para 232 elementos com atividade.
A fila com indicador direto e sem atividade passou de 316 para 315.
[Estímulos e condições](../catalog/hmaa-binary-stimuli.json)

Na tarefa de orientação por pista espacial, uma seta precede dois
conjuntos autorais de símbolos. O participante indica onde apareceu
um losango preenchido. As 16 tentativas cruzam correspondência da
pista, lado e quatro posições intragrupo. Cada uma das quatro
combinações de correspondência e lado tem posição média de 8,5
na série. O protocolo guarda exposição, resposta e tempos de
software, além de omissões e confiança opcional. Usa ordem fixa
e apresenta condições descritivas. A fonte
`fan-atencao-2002` fundamenta a distinção conceitual entre pista
espacial e aviso temporal. O material foi criado para esta tarefa.
O vínculo liga `fan-orientacao` e
`hirs35-localizacao-pista-espacial` na revisão 1 do Atlas.
A fundação sintética confirma 252 elementos com atividade e 357
alvos com indicador direto ainda sem atividade.
[Estímulos e condições](../catalog/hmaa-binary-stimuli.json)

No experimento de aviso temporal, formas centrais são classificadas
como preenchidas ou em contorno. Os 16 ensaios cruzam presença do
aviso, duas formas e dois preenchimentos. Cada combinação tem duas
repetições e posição média de 8,5. A espera mantém o mesmo espaço
visual, com um sinal `+` de 900 ms somente na condição com aviso.
O intervalo nominal após a janela é de 700 ms nas duas condições.
O protocolo registra condição, respostas, omissões e marcas de
software. O tempo de início do alvo é acumulado desde o começo
da tentativa. O registro ainda carece de uma marca separada para
o fim da janela. A ordem fixa e o período repetido podem favorecer
antecipação. O vínculo usa `fan-alerta` e
`hirs35-aviso-sem-localizacao-prontidao` na revisão 1. A fonte
`fan-atencao-2002` fundamenta a distinção conceitual entre aviso
temporal e orientação espacial. A fundação sintética confirma
254 elementos com atividade e 356 alvos com indicador direto ainda
sem atividade. [Estímulos e condições](../catalog/hmaa-binary-stimuli.json)

O reconhecimento de pares apresenta duas combinações de figura e
palavra. A consulta usa componentes já exibidos, seja na
combinação original, seja recombinados. As 16 tentativas cruzam
posição consultada, recombinação e figura. Cada grupo de posição
e resposta esperada, bem como cada figura consultada, tem posição
média de 8,5. As 32 palavras escolhidas são distintas e têm quatro
letras. A edição conserva duas exposições nominais de 900 ms,
uma espera nominal de 700 ms e as contagens de reconhecimento,
falsos reconhecimentos e omissões.

Os dois formatos são apresentados visualmente. A ordem fixa,
familiaridade lexical e estratégia podem alterar a observação.
O protocolo liga `baddeley-episodico` ao indicador
`hirs35-conjuncao-temporaria-duas-modalidades` na revisão 1.
A fonte `baddeley-buffer-2000` sustenta o conceito teórico.
A tarefa produz registros situados de combinações reconhecidas.
A fundação sintética confirma 256 elementos com atividade e 362
alvos com indicador direto que ainda aguardam atividade.
[Estímulos e condições](../catalog/hmaa-binary-stimuli.json)

### Indicadores candidatos do Atlas 0.26.0

O lote acrescenta 22 indicadores para alvos vigentes sem vínculo
direto, distribuídos em 14 macrodomínios. As fichas registram fonte
conceitual, situação de observação, dados ausentes e limites de
interpretação. O catálogo mantém as revisões e classificações
anteriores. As definições de origem orientam as propostas de
observação. A aplicação instrumental segue a curadoria própria.

| Contagem da fundação sintética | 0.25.0 no ciclo anterior | 0.26.0 |
| --- | ---: | ---: |
| Indicadores candidatos | 450 | 472 |
| Elementos com indicador direto | 429 | 451 |
| Elementos com atividade | 250 | 250 |
| Alvos com indicador direto e sem atividade | 306 | 328 |
| Elementos com validade confirmada por edição no SIRE | 0 | 0 |

O aumento da fila sinaliza novos vínculos sem protocolo associado.
Os marcos de 500 indicadores e 600 elementos com indicador direto
ainda requerem curadoria. A atualização mantém separados o ato de
coordenar e a participação em grupo, a familiaridade prévia e as
exposições de estudo, a oportunidade situada e a ação observada.
A suíte de regressão reconstrói as edições anteriores pelos lotes
versionados e verifica que cada extensão corresponde ao trecho
adicionado. Os guias de observação preservam suas entradas e apontam
para a edição vigente.
[Fichas e procedência](../catalog/sources/hio-indicadores-situados.tsv) · [Lote versionado](../catalog/ontology-direct-indicators-batch.json)

### Cobertura ampliada do Atlas 0.27.0

A edição acrescenta 30 indicadores para 30 alvos sem vínculo direto,
em 22 macrodomínios. A fundação sintética confirma 502 indicadores
candidatos, 481 elementos com indicador direto e 250 com atividade.
Há 358 alvos com indicador direto e sem atividade. As contagens
registram disponibilidade de observação e seguem separadas da
evidência psicométrica.

As fichas distinguem lembrança de uma combinação depois de um
intervalo e correspondência audiovisual com estímulos disponíveis.
Também separam aviso temporal e pista espacial, enquadramentos
numericamente equivalentes e decisões diante de custo já
irrecuperável. Os procedimentos propostos têm condições explícitas
de observação. A integração de novas atividades depende de desenho,
consentimento e verificação próprios.
[Fichas e procedência](../catalog/sources/hio-cobertura-ampliada.tsv) · [Lote versionado](../catalog/ontology-expanded-coverage-batch.json)

### Taxonomias documentadas do Atlas 0.28.0

O lote acrescenta cinco subdomínios e dez facetas candidatas. As
três classes do OCC classificam reações com foco em eventos,
ações de agentes ou objetos. A curadoria usa a divisão publicada
no resumo da editora. [Ortony, Clore e Collins](https://doi.org/10.1017/CBO9780511571299)

O bem-estar eudaimônico inclui as seis dimensões descritas por
Ryff. Propósito registra finalidade e direção, enquanto a
característica de Steger registra significado percebido. A
autonomia de Ryff descreve a adesão a convicções na condução da
vida. A autonomia da SDT se refere ao endosso da ação. Os vínculos
entre esses conceitos registram sobreposição candidata.
[Ryff, 2014](https://doi.org/10.1159/000353263)

O modelo de Amabile registra recursos do domínio, processos
criativos, motivação intrínseca situada e ambiente social. A
classificação transversal trata o ambiente como contexto. A
ligação da motivação em tarefa criativa com a regulação intrínseca
da SDT conserva as duas fontes. [Amabile, 2012](https://www.hbs.edu/ris/Publication%20Files/12-096.pdf)

A fundação sintética confirma 228 subdomínios e 1.066 características
candidatas, com 502 indicadores, 481 elementos com indicador direto
e 252 com atividade. As fichas preservam a distinção entre classes,
contextos, facetas e sobreposições. A curadoria instrumental
continua vinculada à edição e à finalidade de cada instrumento.
[Fichas de curadoria](../catalog/sources/hio-taxonomias-documentadas.tsv) · [Lote versionado](../catalog/ontology-documented-taxonomies-batch.json)

## Curadoria conceitual do Atlas 0.30.0

O lote inclui dois agrupamentos e onze facetas candidatas em
personalidade e autoconceito. O modelo de Neff fornece três componentes
teóricos. Uma relação de sobreposição mantém a distinção entre o modelo
e o registro vinculado ao SCS-SF. As quatro facetas do HEXACO-PI-R
derivam das descrições conceituais dos autores. A modéstia já está
catalogada e foi preservada na revisão vigente.

Quatro facetas do SAPA foram selecionadas por cobertura conceitual.
A solução de 27 fatores inclui correlações com vários fatores amplos.
O agrupamento conserva essa estrutura documental sem atribuir cada
faceta exclusivamente a um dos Cinco Grandes. A introspecção e a
apreciação estética ficaram fora do lote diante das sobreposições
com fichas vigentes. A licença CC0 foi registrada para o preprint
do SAPA. A documentação oficial do HEXACO limita os formulários
à pesquisa acadêmica sem fins lucrativos e pede contato para outros
usos. Os metadados do Cognitive Atlas permanecem em triagem privada
enquanto o alcance da licença da exportação estiver indeterminado.

O lote preserva indicadores, atividades e elegibilidade instrumental.
As descrições autorais e classificações candidatas ficam vinculadas às
fontes, sem publicar itens ou regras de pontuação.
[Fichas e fontes](../catalog/sources/hio-taxonomia-cognitiva-curada.tsv) · [Lote versionado](../catalog/ontology-focused-cognitive-batch.json)

## Vínculos diretos em Linguagem e Temperamento

O Atlas 0.31.0 publica sete indicadores candidatos com método,
contexto, janela e limites documentados. Em Linguagem, o lote
separa a relação gramatical indicada, a paráfrase de mensagem oral
e a reformulação efetivamente realizada. Em Temperamento, as fichas
descrevem episódios de associação espontânea, desconforto sensorial,
prazer durante estimulação intensa e prazer em uma troca social.
Intensidade percebida, prazer ocorrido e busca antecipada ficam
em campos distintos. Ausência de resposta ou de oportunidade tem
tratamento próprio.

A triagem preservou o indicador prospectivo de Ajzen já disponível.
Participação comunitária, cultura e retorno após avisos já têm fichas
vinculadas a nós mais específicos. Os casos revisados ficaram nos
respectivos recortes. O catálogo reúne 127 protocolos originais.
As novas fichas documentam possibilidades de observação descritiva
e mantêm a avaliação psicométrica condicionada à elegibilidade instrumental.
[Ficha de observáveis](../catalog/sources/hio-observaveis-macrodominios.tsv) · [Lote versionado](../catalog/ontology-undercovered-operational-batch.json)

## Experimento autoral de concordância escrita

O participante verifica a concordância sujeito–verbo segundo uma
convenção escrita do português brasileiro, apresentada nas instruções.
Dezesseis frases de cinco palavras cruzam o número do núcleo, o
número do substantivo interveniente e a concordância formal. Cada
combinação tem dois ensaios, um núcleo de cada gênero e posição serial
média de 8,5. A ordem é fixa. Os botões mantêm as posições e a resposta
esperada distribui-se igualmente entre eles.

O relatório apresenta decisões, divergências, omissões e confiança
opcional por condição. O Atlas relaciona o registro à ficha de
relação gramatical em enunciado autoral. O laboratório guarda o
contexto, interrupções e marcas de software mediante consentimento
do protocolo. Familiaridade das palavras, práticas linguísticas,
leitura e formato de apresentação podem influenciar a execução.
O alcance é descritivo e restrito às frases apresentadas.

Wagers e colegas estudaram leitura automonitorada em inglês. Scher e
Faria estudaram produção de crianças falantes de português brasileiro.
As referências fundamentam o contraste entre os números dos substantivos.
A atividade no HIRS envolve julgamento explícito em outra modalidade,
com materiais próprios e uma janela operacional uniforme.
[Estudo de compreensão](https://doi.org/10.1016/j.jml.2009.04.002) · [Estudo de produção](https://doi.org/10.17851/2237-2083.34.2.246-266)

## Roteiros de Linguagem e Temperamento

A família de observação justificada reúne seis novas coletas. Os
roteiros em Linguagem registram uma paráfrase após apresentação oral
e comparam duas versões autorais efetivamente produzidas. Na primeira
atividade, o participante escreve a própria paráfrase e guarda a lacuna
como rascunho quando falta material oral apropriado. A coleta recebe
texto próprio, com instruções para excluir áudio, transcrições literais,
nomes e outros dados de terceiros.

Os quatro roteiros de Temperamento descrevem associação espontânea,
desconforto sensorial, intensidade percebida e prazer em episódios
cotidianos já ocorridos. O roteiro social distingue uma troca que
ocorreu, prazer ausente ou desconhecido e a inaplicabilidade da pergunta
quando faltou uma troca. O participante pode pausar ou recusar a coleta.

A estrutura de três etapas é reaproveitada, com consentimento,
registro e revisão de indicador próprios para cada roteiro. O Atlas
relaciona o diário aos indicadores em termos descritivos. A interpretação
se limita à ocasião, às condições declaradas e à procedência do registro.
[Variantes versionadas](../catalog/hmaa-guide-family.json)

## Curadoria de planejamento, identidade, temperamento e contexto executivo

O Atlas 0.32.0 inclui cinco subdomínios e onze facetas candidatas.
Em Gollwitzer, a meta assumida, a ocasião antecipada e a ação planejada
têm funções próprias no plano. O vínculo com o CAPS indica a forma
condicional compartilhada com padrões investigados nesse modelo. A ficha
de meta indica sobreposição candidata com a intenção de Ajzen. O plano
registra uma decisão anterior à ocasião. A ação efetivamente realizada
e sua possível automaticidade exigem observação própria.

O resumo de Vignoles e colegas documenta seis motivos na construção
da identidade. As fichas preservam o recorte motivacional e registram
sobreposições com conceitos vigentes. Os agrupamentos energéticos e
temporais do FCB-TI se limitam à edição original de 1993. As definições
das facetas do FCB-TI e do IRI aguardam cotejo textual da edição. Em
Zelazo e Carlson, a saliência emocional ou motivacional classifica a
condição da tarefa executiva. A neutralidade é relativa à comparação.
Os dois contextos têm classe transversal de contexto.

O lote usa descrições próprias e fontes com edição identificada.
A aplicação de instrumentos permanece sujeita à revisão científica e
de direitos. Os registros acrescentados têm status de candidato.
[Fichas conceituais](../catalog/sources/hio-taxonomias-principais.tsv) · [Lote versionado](../catalog/ontology-primary-taxonomy-batch.json)

## Observáveis de planos, motivos e contexto

O Atlas 0.33.0 documenta nove indicadores candidatos. No plano
contingente, o sinal e a ação escolhida são campos complementares
registrados antes da oportunidade. Registros retrospectivos e ações
realizadas exigem identificação própria. Os dois campos do mesmo
plano compartilham a origem da evidência.

Os motivos de continuidade, distintividade e pertencimento descrevem
razões voluntariamente declaradas para sustentar um elemento identitário.
O indicador de saliência compara a mesma tarefa em duas ocasiões e
documenta uma diferença contextual percebida. Cada ficha identifica
método, ocasião, janela e informação ausente.

As fichas complementares descrevem um ato próprio de expressão
emocional, a necessidade de amparo e um ato de cuidado consigo.
Pedido, recebimento e oferta de amparo ficam em campos separados.
A interpretação se limita à ocasião e ao conteúdo voluntário registrado.
[Observáveis e fontes](../catalog/sources/hio-observaveis-planos-contextos.tsv) · [Lote versionado](../catalog/ontology-plans-and-context-batch.json)

### Observáveis conceituais do Atlas 0.29.0

Sete fichas propõem observações situadas para facetas já
documentadas de Ryff e Amabile. Em Ryff, os registros incluem
direção declarada e ação próxima, novo uso de um recurso próprio,
ajuste de uma condição cotidiana e reconhecimento de um limite
pessoal. O uso de uma habilidade em uma tarefa aberta, a
sequência de revisão de uma produção e as oportunidades de
exploração no ambiente social descrevem alvos distintos no
modelo de Amabile.

As fichas conservam realização, intenção, oportunidade e efeito
percebido em campos descritivos. A fundação sintética confirma
509 indicadores candidatos, 488 elementos com indicador direto e
254 com atividade. A fila ganha sete vínculos candidatos que
ainda aguardam atividade.
[Fichas e procedência](../catalog/sources/hio-observaveis-conceituais.tsv) · [Lote versionado](../catalog/ontology-contextual-indicators-batch.json)

O Atlas agrupa registros distintos por tipo, mantendo as direções
declaradas, a revisão da ontologia e as restrições de consentimento.
Uma modalidade repetida torna visível a possibilidade de origem
comum. Modalidades diferentes podem compartilhar pessoa, ambiente,
informação e instrumento. A independência permanece indeterminada
pelos metadados disponíveis. O sistema se abstém de confirmar
características por concordância. Os cinco níveis e as seis
perspectivas continuam independentes. [Fundamento MTMM](https://doi.org/10.1037/h0046016)

## Roteiros de planejamento, identidade e contexto

Sete roteiros originais usam a estrutura de três etapas da família HMAA.
Cada roteiro tem finalidade, consentimento e indicador próprios. As novas
coletas chegam a planejamento, identidade, funções executivas, personalidade
e autoconceito. O plano prospectivo reúne sinal e ação pretendida em um
registro com origem comum. A ocorrência futura do sinal e a ação efetivamente
realizada exigem observação posterior.

Os roteiros de continuidade e distintividade registram razões declaradas no
contexto da identidade. O contraste de saliência usa duas ocasiões em que
tarefa e regra se repetiram. Se forem diferentes, a comparação fica incompleta.
Ato de expressão emocional, necessidade percebida de amparo e cuidado próprio
são registros de ocasiões situadas. O roteiro de amparo distingue a necessidade
do pedido que ocorreu e deixa o apoio recebido e oferecido para outros registros.
Experiências reutilizadas em roteiros distintos podem compartilhar procedência.

Rascunhos, pausas, recusas, exclusões e exportações continuam regidos pelo
consentimento de cada coleta. Os vínculos levam ao indicador versionado e à
característica correspondente no Atlas. Os registros descrevem a investigação e
deixam indeterminadas as pontuações psicológicas individuais.
[Família e edições HMAA](../catalog/hmaa-guide-family.json) · [Fichas de observação](../catalog/sources/hio-observaveis-planos-contextos.tsv)

## Curadoria de motivação, autoconceito, afeto e lapsos cotidianos

O Atlas 0.34.0 organiza sete famílias de fontes primárias em sete
macrodomínios. Higgins distingue autorregulação voltada a aspirações e
realizações daquela voltada a segurança e responsabilidades. Elliot e
McGregor cruzam domínio e desempenho comparativo com aproximação e evitação.
Essas metas descrevem o que orienta a ação. A observação de habilidade ou
desempenho realizado exige outro registro.

Fenigstein e colegas separam atenção a aspectos privados e públicos de si e
ansiedade social. Gratz e Roemer orientam a distinção entre percepção,
compreensão, aceitação, modulação da resposta emocional e ação dirigida.
São aspectos da definição apresentada no artigo. A classificação preserva
o nível conceitual, deixando a avaliação da estrutura fatorial para um
estudo de medida. Epstein e colegas distinguem uma disposição relatada para
o pensamento analítico de confiança declarada na intuição. A sobreposição
com curiosidade intelectual e estilo intuitivo tem procedência, e a
equivalência entre medidas fica indeterminada.

Os dois afetos da publicação original do PANAS são candidatos a estados
quando a janela de relato é explícita. O Atlas mantém relatos positivos e
negativos em campos separados e deixa a dependência entre eles para exame
empírico. O recorte de Broadbent e colegas distingue relatos de lapsos de
percepção, memória e ação. As categorias descrevem ocorrências. Seus vínculos
com capacidade, déficit ou estrutura de medida requerem outras evidências.

O recorte moral de Graham permanece em curadoria documental devido à
sobreposição com as categorias MFQ-2. IRI, MPQ-BF e o detalhamento do modelo
de Scherer aguardam fontes que delimitem os conceitos ou suas relações.
[Fichas do Atlas](../catalog/sources/hio-taxonomias-tracos-motivacao.tsv) · [Referências e edições](../catalog/sources/hio-taxonomias-tracos-motivacao-fontes.json)

## Observáveis de afeto, metas e lapsos cotidianos

O Atlas 0.35.0 acrescenta 17 vínculos candidatos com ocasião, método,
janela e limitações. As razões de realização e de segurança podem coexistir
na mesma coleta. O padrão de referência e a direção de uma meta permanecem
campos de um único observável. As fichas separam atenção à experiência
interna, atenção ao eu público e ansiedade identificada pela pessoa.

Na investigação emocional, a percepção inicial, a compreensão relatada da
emoção, a intenção de ajuste, a tentativa e a mudança percebida têm papéis
distintos. Nas escolhas cotidianas, a confiança informada fica vinculada ao
momento do relato. A acurácia exige evidência sobre o resultado.
Registros afetivos positivos e negativos podem compartilhar uma janela e
origem. A eventual aplicação do PANAS exige dossiê de prontidão específico
e autorização para a edição escolhida.

Para cada lapso percebido, a ficha registra a forma de detecção e uma
possível lacuna de informação. Múltiplos registros do mesmo episódio
mantêm a origem compartilhada. Causa, persistência e habilidade geral
permanecem em aberto. A seleção de futuras atividades exige finalidade
distinta, consentimento e contexto compatível com o que a ficha descreve.
[Fichas de aquisição](../catalog/sources/hio-indicadores-afeto-metas.tsv) · [Janela e método no Atlas](../catalog/ontology-observation-guides.json)

## Roteiros para lacunas operacionais do Atlas

Oito novos roteiros cobrem meta declarada, ajuste emocional, desvio
percebido de ação, autodescrição grupal, repouso, manutenção de contato,
atenção à própria apresentação e sentido atribuído à vida. A família HMAA
reaproveita as três etapas, com fonte, indicador e consentimento próprios.
Os roteiros chegam aos níveis Essential, Standard e Advanced, com acesso
pelos níveis cumulativos seguintes.

O registro de repouso coleta a impressão situada após despertar. O ato
de manter contato tem como unidade a iniciativa própria. A autodescrição
grupal registra o atributo usado em uma ocasião. O relato de sentido
liga uma ocasião ao que dá sentido à própria vida. A revisão adiou um
roteiro adicional de confiança em impressões iniciais por sobreposição
com atividades de decisão e previsão.
[Roteiros e procedimentos](../catalog/hmaa-guide-family.json) · [Fichas e contextos](../catalog/ontology-observation-guides.json)

## Capacidades específicas no CHC de 2014

O Atlas 0.36.0 amplia o recorte da edição arquivada do guia de McGrew.
A página 24 sustenta fluência de alternativas práticas e rapidez na
produção de respostas originais. A página 26 distingue variedade de
soluções desenhadas da quantidade de figuras produzidas. As relações
com PISA preservam a sobreposição de conteúdo, a unidade de tarefa e
a diferença de contexto.

A página 38 descreve formação de imagens mentais vívidas, reconhecimento
de partes apresentadas em sequência, estimativa de comprimento,
resistência a ilusões e regularidade das alternâncias perceptivas. A
formação de imagem tem recorte diferente da transformação descrita em
Vz. A apresentação sucessiva de partes especifica o alvo PI. Na página
42, reconhecimento e manutenção de ritmo têm ficha própria, e os
códigos U1 e U9 compõem a mesma ficha de discriminação e apreciação
musical, conforme o guia.

A página 41 define UM como retenção breve de padrões sonoros. A revisão
2 no Atlas 0.37.0 corrige a definição com a mesma fonte e hierarquia. A
API preserva as duas revisões e suas relações. A listagem e a busca do
Atlas exibem a revisão vigente por identificador. A correção conserva o
total de identidades catalogadas. LA e UP aguardam delimitação documental
adicional. As dez fichas novas descrevem capacidades candidatas. O
desempenho de participantes exige atividades e evidências adequadas.
[Fichas versionadas](../catalog/sources/hio-chc-2014-complemento.tsv) · [Guia CHC de 2014](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

## Estimativa visual e vividez de imagens mentais

O Atlas 0.38.0 associa dois observáveis candidatos a fichas do CHC de
2014. O roteiro autoral de nível Standard registra a estimativa visual
inicial e, quando possível, a leitura direta da mesma dimensão com uma
régua. O participante informa a ordem, a dimensão e a unidade. A mesma
grandeza e unidade permitem uma comparação descritiva na ocasião. Quando
falta referência ou as unidades divergem, a ficha recebe a lacuna.

A atividade reutiliza a família HMAA com consentimento próprio, rascunho
cifrado e vínculo com a edição vigente. O roteiro existente de ancoragem
continua servindo à análise de mudança de palpite depois de consultar uma
referência. A leitura de comprimento fornece um resultado de referência
para a comparação situada. A precisão da régua e a capacidade geral do
participante exigem outros desenhos.

A vividez visual permanece um relato candidato, registrado em palavras
próprias após uma instrução definida. Quantidade de detalhes e desempenho
visual requerem evidência própria. Uma atividade de reconhecimento breve
para UM aguarda condições que distingam audibilidade, discriminação e
retenção de padrões sonoros.
[Fichas e condições](../catalog/sources/hio-indicadores-chc-2014.tsv) · [Roteiro original](../catalog/hmaa-guide-family.json)

## Percepção social, regulação interpessoal e identidade

No Atlas 0.39.0, Epley e colegas fundamentam três componentes de um
processo proposto para estimar uma perspectiva alheia. Festinger
fundamenta a distinção entre usar a comparação social para avaliar
opiniões e para avaliar habilidades percebidas. Em Fiske e colegas,
calor humano e competência são atribuições no julgamento intergrupal.
O Atlas classifica essas atribuições como crenças e deixa as capacidades
reais das pessoas para outras fontes de evidência.

Zaki e Williams organizam episódios de regulação emocional interpessoal
pelo alvo da emoção e pela dependência de uma resposta específica.
Hofmann e colegas descrevem quatro finalidades relatadas na edição final
do IERQ. O vínculo entre os dois recortes registra sobreposição. Buscar
conforto descreve uma ação orientada à regulação, enquanto a necessidade
percebida de amparo tem como unidade a experiência declarada. A ruminação
conjunta estudada por Rose fica em vínculos interpessoais, com sobreposição
candidata à ruminação individual e recorte original de população escolar.

Campbell e colegas descrevem a clareza, consistência e estabilidade das
crenças sobre si no recorte estrutural do autoconceito. Esses aspectos
continuam reunidos na mesma família. Lang e Carstensen relacionam o
horizonte subjetivo de tempo futuro à prioridade de metas sociais. Luyckx
e colegas separam as duas formas de exploração e as duas de compromisso
do modelo de 2006. A relação com Marcia preserva as diferenças de escopo
e edição.

Lane aguarda cotejo da errata. Schraw, Zimmerman e Treynor aguardam fontes
que sustentem as definições detalhadas para esta importação. Os nove
estudos incorporados sustentam fichas candidatas de conceitos e relações.
Direitos, autorização de aplicação e evidência para o uso brasileiro
continuam vinculados à curadoria específica de cada edição instrumental.
[Fichas e vínculos](../catalog/sources/hio-taxonomias-sociais-aprendizagem.tsv) · [Fontes primárias](../catalog/sources/hio-taxonomias-sociais-aprendizagem-fontes.json)

## Observáveis sociais e identitários situados

O Atlas 0.40.0 acrescenta 17 observáveis candidatos com método, janela,
contexto e limitações. Na regulação interpessoal, ação declarada, alvo,
resposta esperada e resposta observada têm campos próprios. A alegação de
dependência entre resposta e efeito descrito permanece aberta à investigação.
A busca de conforto continua em cotejo com a coleta existente de necessidade
e pedido de amparo. As atribuições intergrupais aguardam revisão de um cenário
fictício apropriado.

No cenário fictício de revisão da perspectiva alheia, a estimativa inicial,
a informação seguinte e a estimativa final pertencem à mesma coleta. A razão
para encerrar a revisão integra esse registro. Comparar opiniões e comparar
percepções de capacidade têm unidades próprias. A descrição de ruminação em
conversas limita-se à participação relatada e preserva anonimato e lacunas.

O horizonte subjetivo e as prioridades de metas são observáveis distintos.
O registro das prioridades aceita razões coexistentes. Clareza, consistência
e continuidade de crenças sobre si exigem formulações e contextos comparáveis.
As quatro formas de exploração e compromisso preservam o momento da decisão
e a origem compartilhada quando vierem da mesma coleta. A disponibilidade de
roteiros continua indicada separadamente no Atlas.
[Fichas e condições](../catalog/sources/hio-indicadores-sociais-identidade.tsv) · [Métodos e janelas](../catalog/ontology-observation-guides.json)

## Facetas de personalidade e estados situados de motivação e aprendizagem

No Atlas 0.41.0, as descrições oficiais do HEXACO acrescentam 12 facetas
e o altruísmo intersticial, associado à taxonomia geral. As sobreposições
com BFI-2, ATQ e VIA indicam proximidade conceitual para revisão. Por
exemplo, a vivacidade no HEXACO inclui energia e entusiasmo habituais,
enquanto o afeto positivo no ATQ descreve manifestações de prazer.

Chen e colegas distinguem atribuir importância a uma necessidade de
desejar que ela seja satisfeita. A descrição oficial da BPNSFS distingue
baixa satisfação de frustração. A classificação indica estados situados
para as experiências de pressão contrária à própria vontade, insuficiência
percebida e exclusão ou rejeição percebida. A elegibilidade para aplicar a
escala segue a revisão específica de edição, finalidade e direitos.

A teoria de controle e valor de Pekrun distingue avaliações de controle
e valor e emoções relativas à atividade ou a seu resultado. A revisão de
2024 detalha a temporalidade. Esperança e ansiedade referem-se ao desfecho
ainda incerto, enquanto a desesperança se refere a um desfecho desfavorável
tido como certo. As fichas de alegria, orgulho, vergonha e raiva desta
edição tratam de resultados já percebidos. A alegria antecipatória e a
raiva durante a atividade pertencem a outros recortes da teoria.

No raciocínio motivado de Kunda, procurar uma conclusão acurada e
procurar uma conclusão preferida são orientações teóricas. A intenção
declarada, a seleção de informação e o viés demonstrado requerem
registros próprios. Os novos recortes permanecem candidatos e os usos
instrumentais continuam sujeitos aos seus próprios requisitos.
[Fichas e relações](../catalog/sources/hio-personalidade-motivacao-afeto.tsv) · [Referências e proveniência](../catalog/sources/hio-personalidade-motivacao-afeto-fontes.json)

## Observáveis situados de afeto, valores e autoavaliação

O Atlas 0.42.0 acrescenta 35 observáveis candidatos. Em Pekrun, prazer,
tédio e frustração da atividade referem-se à execução do estudo.
Esperança, ansiedade e desesperança referem-se a um desfecho futuro
identificado, com diferentes condições de incerteza. Alegria, orgulho,
vergonha e raiva retrospectivos requerem identificar o desfecho já
percebido. Expectativa, emoção e resultado permanecem em campos
distintos. Afetos relatados em uma mesma ocasião compartilham origem.

O recorte de necessidades distingue a situação, a ação observável e
a percepção declarada. Importância e desejo podem vir na mesma coleta.
O mesmo vale para os motivos de Schwartz. Em um cenário fictício, a
razão para preferir gerir recursos tem um campo próprio, assim como a
razão para preferir decidir sobre a ação de outras pessoas. A liberdade
para formular uma explicação própria tem um objeto distinto da liberdade
para escolher e executar uma ação. Os registros preservam motivos
coexistentes, falta de oportunidade, recusa e informação ausente.

A expectativa de conseguir realizar uma ação e a expectativa sobre o
que aconteceria se ela fosse realizada podem coexistir numa coleta. O
resultado posterior tem registro próprio. Em Kunda, acurácia e conclusão
preferida correspondem a metas propostas. A escolha de informação, a
justificativa e a resposta final permanecem observações distintas. A
confirmação de viés exige um desenho apropriado.

Os registros sociais e relatos de dificuldades limitam-se a material
próprio, situações voluntárias de baixo risco ou cenários autorais.
Uma nova ficha de transição na valência narrativa foi adiada porque a
operação existente já registra a valência no início e no desfecho. A
seleção preserva a distinção entre ficha operacional, atividade disponível
e evidência psicométrica.
[Fichas e condições](../catalog/sources/hio-indicadores-afeto-valores.tsv) · [Métodos e janelas](../catalog/ontology-observation-guides.json)

## Contextos, metacognição e cobertura científica

O Atlas 0.43.0 acrescenta nove subdomínios, 29 fichas candidatas de
características e 26 indicadores operacionais. A classificação das 29
fichas mantém 21 facetas, três crenças e cinco contextos em contagens
separadas. Os contextos seguem as categorias de autodescrição de
criatividade do estudo de Kaufman e permanecem associados a situações
de produção e autodescrição.

A revisão de Schraw e Moshman distingue conhecimento declarativo,
procedimental e condicional. Os observáveis descrevem passos declarados
ou condições para escolher uma estratégia. A execução efetiva tem
proveniência própria. A forma tácita ou formal das teorias metacognitivas
continua sem indicador direto até haver um desenho capaz de investigar
essa distinção.

A dissertação de Flake fundamenta os recortes de custo percebido da
atividade educacional. Tempo efetivo, esforço percebido, demandas
concorrentes e renúncia relatada podem compartilhar a mesma ocorrência.
Concordância entre esses campos requer interpretação que preserve a
proveniência. A ficha remete à dissertação de 2012 e mantém a identidade
do artigo posterior em separado.

Os recortes de Abele, Averill, Cyders e Smith, Neff e Barrett e colegas
preservam o contexto de cada formulação. O registro do afeto que antecede
uma ação descrita como precipitada limita-se a situações inócuas já
ocorridas, com possibilidade de deixar o campo vazio. Relatos de custo,
autojulgamento e isolamento são voluntários e circunscritos à situação.
Equivalência entre taxonomias, elegibilidade instrumental e avaliação
psicométrica continuam vinculadas à revisão específica de cada uso.
[Fichas e relações](../catalog/sources/hio-taxonomias-contextos-metacognicao.tsv) · [Fontes e edições](../catalog/sources/hio-taxonomias-contextos-metacognicao-fontes.json)

## Experimento sintético MTMM

O ensaio tem dois traços em escala unitária, dois métodos com um
fator de erro comum e uma referência externa somente na amostra
pareada. As cargas e a covariância residuais são conhecidas por
desenho. O ajuste usa mínimos quadrados generalizados. A solução
com Cholesky e pseudoinversa SVD reproduziu os pesos da solução
por sistema linear com tolerância de 10⁻¹². A referência mede
os mesmos dois componentes, com variância conhecida. O contraste
pareado ajusta o deslocamento e propaga a variância de calibração.
O limite de sensibilidade de 0,20 vale somente sob a hipótese
de que o erro residual de transferência esteja dentro do limite.

Na validação independente de 4.800 réplicas por cenário com 64
pares, presumir independência rendeu 82,3% e 83,3% de cobertura
nominal de 90% sem viés. Usar a covariância conhecida elevou
a cobertura para 89,6% e 89,3%. Sob viés comum aos dois métodos,
a cobertura com covariância conhecida caiu a 71,3% e 71,8%.
O contraste externo compatível recuperou 89,7% e 89,9%.
Quando a referência externa sofreu o mesmo viés, as coberturas
do contraste ficaram em 72,0% e 72,1%. O teste acusou
incompatibilidade em 5,0% das réplicas desse caso, a mesma taxa
observada sob compatibilidade. O limite de sensibilidade
produziu 94,9% e 97,2%, com aumento de 0,40 na largura. O resultado
ilustra identificação parcial e justifica a abstenção sem
referência comparável. Nenhum modelo de erros foi estimado para
registros de participantes. [Ensaio e reprodução](../scripts/compare_atlas_research.py)

O seguimento estima as cargas e covariâncias em amostra independente
e separa a cobertura antes e após a seleção, por cauda e no total.
Na checagem vetorial com SciPy, a tolerância absoluta configurada de
10⁻¹² é usada junto com a tolerância relativa padrão do NumPy.
[Calibração e abstenção](calibracao-multimetodo.md)

O seguimento de escala compara correção de nível e correção afim com
erro de medida na referência. Em validação sintética, a equivalência
avaliada em uma amostra independente protegeu contra deriva apenas
quando o procedimento de referência correspondia ao da transferência.
[Transferência com viés de escala](calibracao-multimetodo.md#transferência-com-viés-de-escala)

## Regimes cognitivos e CAT/MCAT

O filtro Beta–Bernoulli continuou equivalente à referência
independente em SciPy, com divergência máxima de 6,66 × 10⁻¹⁶.
Os resultados do demonstrador HPCL mantiveram igualdade no
JSON comparado. O novo ensaio de regimes separa quatro sementes
de ajuste de quatro sementes de validação. Com emissões
geradoras 0,20 e 0,80 e transição 0,06, a grade recuperou os
três valores. Com emissões 0,45 e 0,55 e transição 0,22, a
solução contínua atribuiu taxa 0,003 apesar de convergir
numericamente. Nesse caso, o modelo estacionário obteve RMSE
0,074, e o contínuo, 0,103. A ordem e a separação das duas emissões
em torno de 0,50 foram fixadas pelo desenho. Recuperação fraca em
emissões próximas impede interpretar a mudança individual.
[Comparação de reinícios, deriva e regimes](../scripts/compare_dynamic_learning.py)

CAT/MCAT conserva os resultados anteriores. No braço t4 com
16 itens e viés de transferência de −0,20, ampliar o intervalo
elevou a cobertura da cauda superior de 75,5% a 83,0% com RMSE
0,865 e largura 2,479. Acrescentar um contraste externo
independente em 16 pares resultou em 80,2% na mesma cauda,
largura 2,077, viés −0,368 e RMSE 0,780. A cobertura marginal
subiu a 90,1%, com exposição máxima de 50% e a informação
preservada pelo pareamento. A cauda inclui 106 observações
sintéticas e permanece abaixo do alvo. O custo de 16 pares
pertence à calibração externa. Preservam-se os conjuntos e
bloqueios de aplicação. [Comparação por cauda](../scripts/compare_tail_calibration.py)

Os três ensaios são reproduzíveis em NumPy e SciPy usando
`compare_atlas_research.py --multimethod SAIDA` com as
entradas sintéticas indicadas pelo utilitário,
`compare_dynamic_learning.py HPCL.json --unknown-regimes`
e `compare_tail_calibration.py --bridge`. HGF, LBA, modelos
de corrida, IRT temporal, ESEM, MIRT plenamente bayesiana e
MTMM com cargas e erros desconhecidos permanecem investigações.

## Curadoria e operação

O SKAE reúne 218 identidades instrumentais documentadas.
A curadoria resolveu as cinco provisórias com quatro vínculos
a instrumentos documentados e uma correção de coleção (SD:PZVS).
Somaram-se HSQ, MLQ e ROCI-II com seus estudos primários.
O depósito VIT preserva a identificação das três variantes
como formas do instrumento. A comprovação documental de
identidade não aprova aplicação. [Linhagem SKAE](../catalog/skae-lineage.json) · [Primeira bateria e decisões humanas](../HUMAN_ACTION_REQUIRED.md)

A prévia autenticada permanece no SHA do PR #27,
`1b19ef39aaa82bb8b7fc5f3eabd48ebdbf03cc68`, com armazenamento
sintético isolado. A candidata consolida os commits experimentais
para revisão humana. Em cópia sintética Linux, o instalador
atualizou do Atlas 0.24.0 para 0.25.0. Backup e restauração foram
verificados na candidata. A reversão iniciou a edição 0.24.0 com
cópia anterior restaurada em diretório separado. As duas versões
abriram o esquema SQLCipher 11 e a exportação 1.15.0. Login, sessão,
proteção de exportação e exclusão, logout e recuperação do acesso
foram verificados. Na recuperação, o teste aguardou o limite de
login antes de usar a nova chave. Os testes físicos e a decisão
sobre proteção administrativa da main dependem do proprietário.
[Operação privada](alpha-operacao.md) · [Proteção da main](engenharia-ci.md)

O Atlas 0.44.0 separa três estados epistêmicos descritos por Pekrun (2024,
tabela 2 e pp. 19–20). A surpresa tem como objeto uma expectativa
contrariada. A curiosidade se volta à informação desejada que ainda
falta. A confusão acompanha informação percebida como contraditória e
difícil de compreender. O recorte é distinto das emoções referidas
à atividade ou ao desfecho de realização. A curiosidade situada tem
janela própria. A inquisitividade no HEXACO descreve uma disposição
e a atividade de aprofundamento associada ao VIA registra uma ação.

Cada indicador tem contexto, janela, procedência e possibilidade de
ausência. Uma anotação anterior de expectativa constitui registro
temporal distinto de lembrá-la depois da surpresa. O desejo de
saber pode ser registrado antes da resposta, enquanto a busca
posterior constitui outra observação. Contradição percebida,
exatidão e compreensão declarada permanecem em campos distintos.
Quando os registros vêm da mesma pessoa ou ocasião, preserve a
possível dependência. Eventual concordância nesses relatos pode
refletir a fonte comum.

O Atlas 0.45.0 usa a seção de regulação da cognição de Schraw e
Moshman (1995, pp. 354–355). O planejamento reúne a seleção de
estratégia e a alocação de recursos antes de uma tarefa. A avaliação
posterior distingue a apreciação do produto da apreciação do
processo. O lote reutiliza o monitoramento de Flavell por meio de
sobreposição explícita entre recortes, com as duas fontes no vínculo.
As classes de planejamento e avaliação são capacidades cognitivas
candidatas.

O indicador de planejamento guarda a ação prevista, os recursos
declarados e a janela do registro. A formulação condicional sobre
quando ou por que usar uma estratégia permanece em sua ficha própria.
Uma intenção formulada como sinal e ação também permanece distinguida
do plano de recursos. O indicador posterior separa critério,
produto observado, comentário sobre o processo e eventual correção.
Registros antes e depois podem compartilhar procedência. Marque
lacunas e recordações antes de comparar as observações.

O Atlas 0.46.0 acrescenta seis indicadores candidatos para alvos com
fontes e revisões vigentes. A revisão de soluções sob restrições
interdependentes remete ao O*NET 30.3. A recepção de um sinal gráfico
usa o recorte d315 da CIF. Os outros registros descrevem reciprocidade
relatada em Ryff, interesse pela própria tarefa em Amabile, integridade
atribuída à fonte no recorte conceitual do METI e pressão social
percebida em Ajzen.

O plano provisório, a informação adicional e a revisão têm momentos
próprios. Na recepção gráfica, mantenha interpretação e escolha de
ação distinguíveis. No relato de vínculo, separe contribuição própria
e resposta percebida com origem comum. Nos demais recortes, preserve a
diferença entre motivo e desempenho, integridade e competência, pressão
percebida e intenção. As fichas registram ausência e incerteza. As fontes
fundamentam as definições de partida. Os procedimentos propostos são
candidatos e sua aplicação exigirá validação apropriada.

O Atlas 0.47.0 usa a tabela 2 e as páginas 20–22 de Pekrun (2024) para
organizar emoções sociais referidas à própria pessoa e a outras pessoas.
O orgulho tem como objeto uma ação própria. A vergonha tem como objeto um
atributo próprio percebido como desvalorizado. O registro de culpa reúne
ação, controle percebido e emoção em campos distintos. Admiração,
compaixão e inveja são situadas na ação, dificuldade ou vantagem percebida
de outra pessoa, respectivamente.

No subdomínio epistêmico vigente, a frustração se refere ao impasse anterior
à resolução, e o deleite ao esclarecimento percebido. A sobreposição
candidata com frustração pela atividade preserva a distinção de objeto. A
aproximação com a faceta de compaixão do BFI-2 preserva a diferença entre
experiência situada e disposição. As fichas permitem omitir conteúdo e
distinguem a origem do relato, a ausência e a recusa. Os cenários autorais,
quando usados, conservam sua origem hipotética. Este lote cadastra
operações candidatas e não oferece aplicação, pontuação ou validação
psicométrica. [Pekrun (2024)](https://doi.org/10.1007/s10648-024-09909-7)
