# Cobertura operacional e confiabilidade de modelos

A revisão consolida os PRs #28 e #29 e os incrementos desta etapa
contra a branch do PR #27. O conteúdo da prévia estável permanece
fixado em 1b19ef39aaa82bb8b7fc5f3eabd48ebdbf03cc68. A operação usa
portal privado, autenticação do laboratório e banco sintético
isolado. A candidata usa os procedimentos versionados de instalação,
atualização e retorno com cópia prévia.
[Referência da prévia](https://github.com/gasparcsneto/HIRS-Ultra/pull/27) · [Procedimento de atualização](expansao-cientifica-alpha.md)

## Auditoria do Atlas

Confira a tabela por macrodomínio e classe científica no CSV.
Ela vem dos contadores do mesmo endpoint do Atlas. O script de
auditoria recebe uma cópia local de uma resposta autenticada de
/api/foundation obtida em um laboratório sintético e grava somente
identificadores, rótulos e contadores de catálogo.
[Auditoria em CSV](auditoria-cobertura-atlas.csv) · [Gerador](../scripts/audit_scientific_coverage.py)

Para revisar possíveis sobreposições, execute
`python3 scripts/audit_scientific_coverage.py fundacao.json --sobreposicoes`.
O relatório agrupa os rótulos, definições e descrições operacionais
repetidos entre indicadores vigentes, ignorando caixa e espaços. Cada
entrada inclui revisão, procedência, alvos e atividades ligados
diretamente ao indicador. Um formulário comum pode registrar fenômenos
distintos. Use os agrupamentos para revisar o observável, o contexto,
o método e a fonte antes de propor uma revisão da ontologia.
Na sonda autenticada do Atlas 0.140.0, entre 1.254 indicadores
vigentes, nenhum rótulo se repetiu. Dez grupos compartilham uma
definição textual e cinco grupos, com 44 indicadores, compartilham
uma descrição operacional. A triagem preserva as edições e os vínculos.

| Medida | Atlas 0.23.0 | Atlas 0.24.0 | Próximo marco |
| --- | ---: | ---: | ---: |
| Macrodomínios | 50 | 50 | 50 |
| Subdomínios | 211 | 215 | 250 |
| Características candidatas | 1.025 | 1.035 | 1.200 |
| Indicadores candidatos | 392 | 428 | 500 |
| Elementos catalogados distintos | 1.678 | 1.728 | — |
| Elementos com indicador diretamente ligado | 377 | 412 | 600 |
| Elementos com atividade associada | 129 | 172 | 250 |
| Elementos com experimento original associado | — | 28 | — |
| Elementos com experimento automatizado associado | — | 22 | — |
| Elementos com validade confirmada no SIRE para a edição | 0 | 0 | — |
| Protocolos | 75 | 97 | 75 alcançado |
| Tarefas automatizadas | 7 | 11 | 15 |

Cobertura **conceitual** conta registros ativos da ontologia. A
**operacional** conta alvos de relações diretas de operacionalização
na revisão vigente. A cobertura de **atividades** conta o indicador
referenciado pelo protocolo e o alvo direto desse indicador.
A cobertura **experimental** exige a classificação explícita de
experimento original. O subconjunto automatizado exige execução
versionada pelo navegador. A cobertura **psicométrica** exige o
campo de validade confirmado para a edição no SIRE. Os contadores
são distintos e podem se sobrepor. O total global deduplica nós,
pois um elemento pode pertencer a mais de um macrodomínio.

Dos 24 macrodomínios que tinham zero atividades ligadas no início,
seis ganharam o primeiro vínculo, a saber Personalidade,
Temperamento, Autoconceito, Linguagem, Cooperação e Bem-estar
subjetivo. A expansão não altera elegibilidade, profundidade,
orçamento, consentimento e escopo calculados pelo HMAA e ASIE.
Os demais macrodomínios sem atividade permanecem lacunas
explícitas no CSV. Os novos guias situam cada indicador no tempo,
método e contexto, com origem e limitações. Impactos qualitativos,
contagens de respostas e estudos documentais mantêm naturezas
distintas. As metas finais de 300+ subdomínios, 2.000+
características, 10.000+ indicadores e 400+ instrumentos permanecem
registradas. [Lote de curadoria](../catalog/sources/hio-cobertura-operacional.tsv)

## Execução cognitiva pela interface existente

Foram preservados os 75 protocolos do PR #29. Entre os novos, há
quatro tarefas automatizadas de monitoramento breve de sequência,
manutenção e atualização de números, reconhecimento verbal de
pares e alternância de regra. A biblioteca totaliza 73 roteiros
guiados, 11 tarefas automatizadas e 13 atividades externas.

As tarefas usam condições e chaves versionadas, respostas
observadas, confiança opcional, omissões, contexto, interrupções
e latência de software. O servidor valida a chave e, quando há
exposição prévia, a duração declarada compatível com o desenho.
Rascunho, pausa, retomada, conclusão, exportação e exclusão seguem
o fluxo existente. A tela principal preserva a navegação móvel
e desktop, os cinco níveis HMAA, as seis perspectivas e os cinco
relatórios fictícios.

Os resultados têm interpretação experimental delimitada. O
monitoramento é de poucos segundos e demanda também retenção.
Reconhecimento de pares não separa familiaridade e recordação.
Atualização numérica depende de leitura e aritmética. A troca de
regra é autoiniciada entre tentativas e tem ordem fixa, o que
impede inferir um custo causal puro. Controle inibitório, escolha
probabilística e atividades de criatividade com geração livre
pedem desenhos próprios antes da automação. Uma omissão e uma
resposta inibida não são classificadas como a mesma observação.
[Estímulos autorais](../catalog/hmaa-binary-stimuli.json) · [Reconhecimento](https://doi.org/10.1006/jmla.2002.2864) · [Memória prospectiva](https://doi.org/10.1037/0278-7393.16.4.717) · [Monitoramento de fonte](https://doi.org/10.1037/0033-2909.114.1.3)

## Aprendizagem dinâmica sob desenho desconhecido no ajuste

O filtro Beta–Bernoulli com reinícios e o demonstrador HPCL anterior
foram preservados. A bancada independente comparou esse filtro, a
referência estacionária, a deriva local em grade e dois regimes
recorrentes com posições de emissão fixadas pelo desenho. Em
cada método, o hiperparâmetro foi selecionado pelo log loss das
três sementes de desenvolvimento combinadas entre cenários. Os
rótulos do cenário não foram usados para selecionar o parâmetro
de cada série. Quatro sementes de validação diferentes receberam
monitoramento preditivo nas últimas 80 tentativas, sem retorno
contemporâneo na previsão.

| Desenho | Cobertura Beta estacionária | Reinícios | Deriva local | Dois regimes ancorados |
| --- | ---: | ---: | ---: | ---: |
| Estável | 84,4% | 93,4% | 98,1% | 100,0% |
| Abrupto | 23,4% | 88,8% | 94,4% | 99,1% |
| Gradual | 8,8% | 95,6% | 99,1% | 83,8% |
| Recorrente | 0% | 80,6% | 86,3% | 96,6% |

No cenário recorrente, os log losses dos reinícios, da deriva e
dos dois regimes foram 0,634, 0,620 e 0,594. As emissões fixas
já abrangiam a dupla geradora, conferindo vantagem à última
referência. Na mudança gradual, reinícios tiveram menor RMSE da
probabilidade que a deriva, 0,107 contra 0,121. Refinar a grade
de 41 para 81 pontos alterou a cobertura recorrente da deriva
de 86,3% para 86,9%. O ajuste conjunto selecionou taxa de
reinício de 0,025 e escala de deriva de 0,10. Os resultados
não demonstram recuperação da taxa latente em uma série
individual. O ensaio anterior, repetido no mesmo script,
continua estimando 0,12 para taxa geradora de 0,22 com margem
de log-verossimilhança de 0,18 para a alternativa seguinte.
Delineamento, ancoragem, recuperação e interpretação precisam
ser verificados separadamente. HGF, volatilidade hierárquica,
ESEM, MIRT plenamente bayesiana e IRT de tempo de resposta
permanecem frentes progressivas.
[Ensaio de aprendizagem reproduzível](../scripts/compare_dynamic_learning.py)

## HC3LM e robustez a transferência

A bancada acrescentou uma segunda referência independente,
com erro aleatório conhecido, na mesma escala. A decisão de
abstenção usa diferença padronizada com corte bilateral de 5%.
Em 8.000 réplicas por condição, com 64 pares, detectou 7.998
deslocamentos diferenciais de 0,20. Das duas réplicas retidas,
não foi estimada uma cobertura. Quando as duas referências
sofreram o mesmo desvio de 0,20, a taxa de abstenção foi 4,3%
e a cobertura entre as retidas foi 19,1%. Na transferência
correta, a cobertura retida foi 90,1%. Um intervalo de sensibilidade
com desvio limitado a 0,20 cobriu 94,9% no cenário comum. Esse
resultado depende da hipótese de limite. A concordância relativa
não identifica erros compartilhados.
[Simulação de compatibilidade entre referências](../scripts/compare_atlas_research.py)

No braço CAT/MCAT de formas fixas de 16 itens sob caudas t4,
erro de transferência de −0,20 reduziu a cobertura marginal de
89,6% para 87,3% e deixou a cauda superior em 75,5%.
Aumentar o intervalo pelo limite de sensibilidade elevou a marginal
a 93,2% e a superior a 83,0%, com largura média de 2,26 em vez de
1,86 e o mesmo RMSE de 0,62 para a estimativa enviesada. A direção
positiva gerou outro padrão de viés e cobertura. O desenho preserva
a exposição máxima de 50%, as cotas e as sementes anteriores.
O script repete os cenários de 8 e 16 itens, registra informação,
viés, RMSE, largura, exposição e coberturas por faixa. Os cenários
anteriores foram reproduzidos sem diferença. Os critérios originais
de abstenção e o bloqueio real de CAT e MCAT permanecem.
[Ensaios pareados de caudas](../scripts/compare_tail_calibration.py)

## Curadoria e decisão humana

O SKAE passou a 216 identidades rastreáveis, 211 documentadas
e cinco provisórias. O FAHW, a SDS de Satow e o ISAK tiveram
formas longas e breves distinguidas nos depósitos DataCite.
As fichas de MMQ e MFQ usam os estudos originais como procedência.
O documento de ação humana prioriza a primeira bateria, com
edições, evidências, termos, decisões, dependências externas
e minutas para revisão pelo proprietário. Os formulários e
rascunhos privados continuam fora do repositório.
[Ações do proprietário](../HUMAN_ACTION_REQUIRED.md) · [Linhagem](../catalog/skae-lineage.json) · [MMQ](https://doi.org/10.1093/geronb/57.1.P19) · [MFQ](https://doi.org/10.1037/0882-7974.5.4.482)

Na fundação sintética autenticada da edição 0.160.0, a normalização
examinou 1.422 indicadores vigentes e encontrou 10 grupos de definição
repetida e cinco grupos de operação repetida. Os rótulos normalizados
eram distintos. Textos genéricos de registro aparecem em operações com
alvos e procedências diferentes. O relatório preserva esses casos para
revisão, com a definição, a operação e o vínculo vigentes de cada item.
