# Processos cognitivos, cobertura científica e viabilidade de testagem

## Tarefas do participante

O HMAA oferece 38 protocolos originais. A tarefa de formas do nível Standard apresenta oito tentativas balanceadas, com ordem sorteada e retomada a partir do rascunho cifrado. O participante indica se viu um triângulo. Expirar o prazo gera uma omissão. Declarar que não viu um triângulo presente gera um sinal perdido. O relatório mantém separadas detecções, alarmes falsos, rejeições corretas, omissões, acionamentos precoces, quadros longos e confiança opcional. O vínculo ao Atlas apresenta a proveniência sem copiar as respostas para o grafo. Consentimento e exclusão usam as operações existentes. As tarefas de escolha visual e retenção visuoespacial permanecem disponíveis.

Os cinco roteiros adicionais cobrem afeto em contexto, ação planejada, mudança de regra, recuperação após intervalo e revisão de decisão. A recuperação orientada registra material e ocasiões declarados pelo participante. Ela não controla exposição, intervalo ou comparação experimental. As três tarefas automatizadas têm resultados descritivos. Os modelos sintéticos do HPCL não recebem resultados do participante.

### Tempos e interrupções

O evento de apresentação do software é a segunda marca de `requestAnimationFrame` após a atualização do estímulo. A resposta usa `performance.now()` na rotina de entrada. A tarefa de formas conserva as duas marcas relativas ao início da tentativa. A diferença mede um intervalo observado pelo software. A distância entre quadros sinaliza atrasos no agendamento. A precisão do relógio pode ser reduzida pelo navegador.

Ocultar a página, perder foco ou interromper manualmente cancela a tentativa ativa. O rascunho registra o total de interrupções e até 12 eventos com razão e tempo acumulado. Eventos disparados depois da conclusão, repetição de tecla e chamadas atrasadas de uma tentativa cancelada não geram respostas. O dispositivo é declarado pelo participante, sem identificação automática de hardware. O contexto e o método de entrada são conservados por suas unidades de observação.

Quando o navegador sai dos limites já definidos para apresentação,
intervalo ou resposta, o histórico registra desvio de temporização de
software. A interface explica a interrupção e permite outra tentativa.
As medições físicas do dispositivo dependem de instrumentação própria.

O intervalo observado inclui espera de agendamento e atrasos desconhecidos de vídeo, teclado, mouse ou toque. A marca de quadro do navegador não indica a chegada da luz à tela. A rotina de entrada não indica o instante físico de acionamento. Nenhuma dessas medidas separa, por si só, o processo cognitivo dos atrasos do dispositivo. O ensaio automatizado exercita mudanças de visibilidade, expiração, eventos fora de ordem, consistência dos intervalos e persistência com relógios de software. [W3C High Resolution Time Level 3](https://www.w3.org/TR/hr-time-3/)

### Comparação de altura com tom final pareado

O protocolo original acrescenta 16 tentativas. Cada uma das oito
frequências finais nominais aparece uma vez depois de um tom mais
grave e uma vez depois de um tom mais agudo. As direções e faixas
finais têm a mesma distribuição em duas seções com ordem definida.
Nessa programação, uma regra que use apenas o tom final acerta no
máximo 8 de 16 chaves. Uma regra que use apenas o inicial alcança
10 de 16, pois alguns valores iniciais são exclusivos de uma direção.

A tarefa registra classificação, omissão, confiança facultativa,
interrupção e marcas de software. Altera a distribuição dos estímulos
em relação ao primeiro protocolo, cuja edição continua disponível
no histórico. As respostas descrevem o desempenho no material usado.
A estratégia de escuta e a precisão física ficam em aberto. A
interpretação de resultados em escuta exige avaliação específica.
[Ficha de operacionalização](../catalog/sources/hio-tons-finais-pareados.tsv)

### Procedimento de calibração física

1. Use uma instalação privada com perfil sintético. Registre modelo, navegador, sistema, taxa de atualização, fonte de alimentação, zoom e modalidade de entrada por rodada.
2. Registre por uma referência externa comum o aparecimento de um marcador fotométrico na região do estímulo e o instante de acionamento do dispositivo de entrada. Use fotodiodo e disparo elétrico quando disponíveis. Uma câmera de alta velocidade pode servir se o estímulo e o acionamento puderem ser observados no mesmo quadro ou sincronizados com erro conhecido.
3. Faça no mínimo 60 acionamentos instrumentados por configuração, com séries separadas por modalidade. Repita rodadas em regime estável e com carga controlada. Exclua da comparação principal, com motivo registrado, tentativas sem sincronização e com aba oculta.
4. Compare o intervalo físico da referência com o intervalo exportado pelo navegador. Divulgue resolução da referência, incerteza de sincronização, mediana, dispersão, percentil 95 da diferença absoluta, quadros perdidos e quantidade de exclusões. Registre o sinal do erro e observe se muda entre modalidades. Um limite para comparação científica deve ser pré-especificado pela finalidade do estudo.
5. Trate diferenças sem referência física suficiente como indeterminadas. Arquive apenas metadados e registros sintéticos. MacBook e iPhone físicos ainda dependem de execução pelo operador.

## HPCL e DCHIM

- **Difusão centralizada de duas escolhas.** O início está no centro entre limites simétricos. A escala de ruído é fixada em um. Com probabilidade de cruzar o limite superior, média e variância do primeiro tempo de saída, o estimador recupera deriva, semilimiar e deslocamento não decisório constante. Examina três sementes, dois desenhos densos por semente e um braço de suporte insuficiente. Avalia Brier das escolhas, CRPS do tempo e cobertura de intervalos preditivos de 90% condicionados ao ajuste. A distribuição empírica do treino é referência para os tempos. A distribuição do deslocamento e a propagação da incerteza dos parâmetros permanecem em aberto. [Ratcliff e McKoon](https://doi.org/10.1162/neco.2008.12-06-420)
- **Detecção de sinal.** Usa duas distribuições normais de variância comum e correção log-linear nas proporções. Recupera separação e critério em três sementes com braço escasso por semente. Compara o Brier fora da amostra à referência agregada. O protocolo do participante tem oito tentativas e só exibe contagens descritivas. [Hautus](https://doi.org/10.3758/BF03203619)
- **Aprendizagem por erro de previsão.** A previsão anterior recebe uma fração fixa do erro observado, com inclinação de escolha fixada em quatro. O treino tem 300 observações e a comparação temporal usa 180. Inclui taxas geradoras de 0,16 e 0,48 em três sementes, duas resoluções de grade e referências constante e beta estacionária. A comparação usa feedback disponível até a previsão anterior. [Sutton e Barto](https://mitpress.ublish.com/book/reinforcement-learning-an-introduction-2)
- **Identificação no HC3LM.** A análise de informação no bloco gaussiano avalia 28 combinações de suporte de métodos e amostra externa, com 0 a 100 observações pareadas e 0 a 24 medidas externas. Sem calibração externa, o posto fica abaixo de três mesmo com 100 pares. Um segundo método raro pode restabelecer o posto com calibração, enquanto a curvatura mantém a abstenção. O erro-padrão para a localização usa a variância da primeira média e da calibração externa independente. Esse desenho mantém cargas e ruídos conhecidos. Ele não resolve a identificação de múltiplos estados ou métodos com cargas desconhecidas.

LBA, modelos de corrida, IRT de tempo de resposta, HMM e modelos velocidade–acurácia permanecem em investigação. A comparação independente dos métodos desta etapa usa `scripts/compare_cognitive_processes.py` sobre a exportação sintética de `/api/research/hpcl-demo`.

### Sensibilidade da difusão a atrasos de registro

O ensaio soma aos momentos do tempo de treino a média e a variância
de um atraso sintético independente do tempo de decisão. As escolhas
e as sementes são as mesmas. Na estimação por momentos, um atraso
constante e o aumento do tempo não decisório geram os mesmos momentos
e probabilidades de escolha. Um atraso variável aumenta a variância.
A fronteira estimada cresce com a quarta raiz da razão de variâncias,
e a deriva é reescalada para preservar a probabilidade de escolha.
A integração numérica da sobrevivência confirmou a expressão analítica
nos seis ajustes com suporte. Os três casos com poucas respostas em
uma das opções preservaram a abstenção em todos os cenários.

O atraso constante hipotético de 80 ms mudou apenas o tempo não
decisório, pelo mesmo valor a menos de erro numérico. A condição
equiprovável de 40 e 120 ms tinha a mesma média. Nela, a fronteira
aumentou de 0,0007 a 0,0017 e o tempo não decisório aumentou de
77,6 a 78,7 ms. A mistura de estresse de 20 e 480 ms aumentou a
fronteira de 0,0231 a 0,0497 e o tempo não decisório de 177 a 207 ms.
Os ajustes densos permaneceram dentro dos limites do estimador. A
admissibilidade numérica deixa indeterminada a origem do atraso.

Esses atrasos são valores de sensibilidade. A análise usa momentos
e assume independência entre atraso e decisão. Para interpretar
tempos de navegador como medida de processo, é preciso calibrar a
latência de registro e avaliar dependência da tarefa, dispositivo e
modalidade de resposta. A investigação individual usa os intervalos
observáveis do software e mantém essa incerteza. A saída sintética
reproduziu o SHA-256 `1b3f4ad9127fbbcfe10d05b9e5454999eafca6463db8c3ace9808f88bfb557cd`.

```bash
python3 scripts/compare_cognitive_processes.py /tmp/hirs-hpcl-demo.json --latency-sensitivity /tmp/hirs-sensibilidade-atraso.json
```

### Curvas de prática com as mesmas tentativas futuras

Comparamos uma média estacionária, um decaimento exponencial e um
decaimento de potência. As duas curvas estimam uma assíntota e um
excesso inicial não negativos, com taxa desconhecida em uma grade.
O ajuste usa as primeiras 12 ou 40 repetições. A comparação usa, nos
dois casos, as mesmas tentativas 41 a 64, com seis sementes e ruído
compartilhado entre os desenhos. A faixa de taxas próximas usa uma
tolerância de 1% no resíduo do treino. Ela descreve sensibilidade do
ajuste. Os casos de amplitude nula ou taxa na borda são sinalizados
para abstenção na interpretação da taxa.
[Newell e Rosenbloom, 1981](https://iiif.library.cmu.edu/file/Newell_box00089_fld06179_doc0001/Newell_box00089_fld06179_doc0001.pdf) · [Heathcote, Brown e Mewhort, 2000](https://doi.org/10.3758/BF03212979)

Quando o gerador era exponencial, esse modelo teve o menor RMSE em
uma das seis sementes com 12 repetições e em quatro com 40. Quando
o gerador era de potência, a potência teve menor RMSE em cinco de
seis nos dois cortes. A potência também foi melhor em todas as
sementes no corte de 40 quando a curva simulada era a média de duas
exponenciais. No controle estacionário, a média venceu ou empatou
em cinco de seis nos dois cortes. O modelo com menor erro futuro
deixa em aberto a forma do processo gerador.

Uma otimização contínua multivariada conferiu os 96 ajustes. A
diferença máxima de RMSE de treino foi de 0,057 ms. O JSON repetido
teve SHA-256 `9151399d6677b1d701554f47cceb99b2d9967511a1520f2a68712b04b9177fc5`.
O exercício usa tempos simulados e mantém a classificação das
observações pessoais como descritiva.

```bash
python3 scripts/compare_cognitive_processes.py --practice-curves /tmp/hirs-curvas-pratica.json
```

## Viabilidade de CAT e MCAT

Os 24 cenários anteriores permanecem como referência, assim como os dez resultados negativos do compromisso de montagem sombra. O relatório de viabilidade acrescenta 12 condições pareadas com 128 pessoas sintéticas por condição. Compara formas fixas, informação de Fisher e montagem sombra em comprimentos de 4, 8, 12 e 20, com cotas iguais nos dois eixos. Varia largura de dificuldade, discriminação, prior, perturbação de itens e redução de banco por eixo. Todos os braços recebem as mesmas respostas potenciais na respectiva condição. O efeito das perturbações mede erro quando os parâmetros nominais são usados como conhecidos.

Um teto de 30% em 128 pessoas permite 38 usos por item. Com 24 itens por eixo e 20 por forma, as cotas exigem 1.280 usos por eixo e a capacidade é de 912. A montagem conjunta é matematicamente inviável nesse desenho. Para formas de 12 itens, 768 usos são compatíveis com a capacidade de 912 no banco completo. Um algoritmo sequencial ainda pode esgotar as escolhas antes da última pessoa.

O envelope para as habilidades simuladas −2, 0 e 2 soma os itens de maior informação em cada eixo. A meta local usa a aproximação de curvatura com a informação do prior. Uma falha do envelope exclui a meta local naquele ponto. Satisfazer o envelope deixa em aberto a cobertura posterior, a exposição conjunta e a robustez em populações diferentes. Formas incompletas são contabilizadas e seus itens consumidos entram na exposição. Cobertura e RMSE dos que concluem podem refletir seleção. Nenhum braço habilita testagem real.

## Ontologia e identidade instrumental

O Atlas 0.18.0 reúne 50 macrodomínios, 177 subdomínios, 921 registros dos tipos construto, faceta e nuance, e 310 indicadores candidatos. O lote inclui 11 subdomínios, 32 características e 16 indicadores em 11 macrodomínios. A classificação transversal fica reproduzível com as duas folhas de curadoria e conserva as classes e registros ATUS, O*NET e CIF. Os números descrevem registros de catálogo e classes distintas. [Lote publicado](../catalog/ontology-processes-batch.json)

O SKAE reúne 250 fichas e 211 identidades rastreáveis. Das 211, 138 têm correspondência documental e 73 são provisórias. A revisão verificou o título e a descrição de implementações PhenX, edições do Center for Self-Determination Theory e artigos primários do MFQ-2, CRT de Frederick e AMBI. As pendências de autorização e uso individual continuam nas fichas. O novo dossiê do MDMQ distingue a edição brasileira de 18 itens da original de 22. Direitos, aplicação digital, compatibilidade com a finalidade e enquadramento profissional seguem em revisão. O pacote IPIP e os rascunhos privados continuam sob o fluxo de curadoria existente. [MDMQ, estudo da edição brasileira](https://doi.org/10.1590/2237-6089-2017-0062)

## Resultados reproduzidos no ambiente de desenvolvimento

O intervalo preditivo de 90% da difusão obteve cobertura de 87,2% a
93,8% nos seis braços densos. A distribuição empírica do treino teve
CRPS menor em dois braços. O modelo de detecção reduziu Brier nos três
braços com suporte. A aprendizagem superou as referências no corte temporal,
mas a taxa estimada chegou a 0,69 quando o gerador usou 0,48. Foram preservados
os casos de abstenção e a comparação de grade. A reprodução com NumPy 2.3.5
e SciPy 1.17.0 divergiu no máximo em `7,6e-13` na difusão, `1,3e-14` na
detecção e `1,2e-15` na aprendizagem.

Das 48 combinações de condição e comprimento, 16 excederam a capacidade
de exposição na montagem sombra. No braço com prior restrito, semente
37 e 12 itens, a montagem completou 128 formas. Mesmo com cotas e teto
factíveis, a cobertura marginal dos dois eixos ficou em 74,2% e 78,1%.
As saídas dos 24 cenários anteriores e os ensaios de identificação do
PR #23 foram comparados diretamente e permaneceram idênticos.

O teste de detecção passou em Chromium e WebKit com perfil móvel usando
entrada sintética. Ele verificou a interrupção por visibilidade, a retomada
do rascunho, a conclusão consentida, a exportação, o vínculo ao Atlas
e a exclusão. A primeira execução isolada havia usado o binário anterior
e expirou ao selecionar o novo subdomínio. O preflight recompila o binário
antes dos testes de navegador.

A primeira verificação completa também encontrou a contagem anterior de
dossiês no teste de curadoria. A asserção passou a exigir 25 registros.
A verificação de que todos têm dossiê e permanecem bloqueados continua ativa.
