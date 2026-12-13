# ASIE · Planejamento adaptativo de investigação

O plano HMAA abre o ensaio sintético do ASIE e oferece retorno ao mesmo
escopo de relatório. Esse identificador serve para navegação. A requisição
do cenário consulta `/api/research/asie-demo` sem os registros individuais
e aceitar, recusar ou interromper nesse ensaio altera apenas a tela.
Os laboratórios de psicometria e de modelos temporais e contextuais
continuam disponíveis para examinar informação, calibração e abstenção
em dados simulados. No plano pessoal, as justificativas descrevem a
cobertura disponível e as condições operacionais da sugestão.

O ensaio público enumera os subconjuntos de cinco atividades simuladas.
Cada atividade declara sinais cobertos, qualidade presumida da evidência,
precisão hipotética, minutos, esforço, disponibilidade e autorização.
Três perfis sintéticos permitem mudar as preferências e o orçamento.
O plano vazio concorre com todos os subconjuntos elegíveis.

O desenho usa dois sinais gaussianos independentes com variâncias iniciais
de 1,8 e 0,9. Para o eixo `j`, as precisões das atividades no conjunto
somam `P[j]` após ponderar pela qualidade sintética. A variância posterior
prevista é `1/(1/V[j] + P[j])`. A redução esperada de entropia é
`0,5 log(1 + V[j] P[j])` em nats, que equivale à divergência de
Kullback–Leibler esperada entre posterior e prior nesse modelo. A função
cresce mais lentamente ao adicionar medidas redundantes ao mesmo eixo.
O peso de preferência prioriza eixos declarados no cenário. A utilidade
desconta tempo e o quadrado do esforço para representar fadiga cumulativa.
Os limites de tempo e esforço, a disponibilidade e a autorização são
verificados antes da comparação.

O ensaio usa cobertura e variância dos sinais simulados como representação
da incerteza. Os pesos e custos são parâmetros da demonstração. A qualidade
atribuída às atividades carece de calibração empírica. A demonstração
oferece desenho experimental e planejamento de sessões sem selecionar itens
de uma escala. Ela dispensa cadastro e registros do participante.
[Bayesian Experimental Design](https://doi.org/10.1214/ss/1177009939)

A revisão 1.1 acrescenta um segundo planejamento que recebe a variância
posterior da primeira observação sintética e retira a atividade já
executada da lista de opções. A tela mostra variância de entrada e saída,
ganho, utilidade e consumo do orçamento. É possível aceitar, recusar ou
interromper o ensaio. O participante pode parar a qualquer momento. O plano
expõe os limites de tempo, esforço e elegibilidade como critérios de
interrupção. As decisões desta tela
duram apenas durante a demonstração.

## Planejamento pelo histórico local

Com sessão autenticada e consentimento pessoal ativo, o participante
pode propor uma etapa de autorreflexão, observação ou experimento.
O planejador consulta contagens de sessões e de registros do caderno
por tipo, vinculadas à aceitação vigente. Desde o esquema 12, cada
sessão nova registra a versão e o instante da aceitação. Sessões
legadas com consentimento de origem desconhecido ficam no histórico
e fora das contagens. O caderno usa identificador, edição e versão
do roteiro para classificar seus registros.
Ao renovar o consentimento, o relógio local precisa indicar um
instante posterior ao da aceitação anterior. Empates e retrocessos
mantêm a revogação em vigor. O participante pode confirmar novamente
quando a data e a hora do laboratório permitirem distinguir as duas
aceitações. A renovação conserva os registros anteriores no histórico.
Os registros sem correspondência nessa classificação ficam em uma
contagem separada. A consulta usa só metadados e o histórico pode
continuar disponível para controle local e exportação.
Usa prioridade declarada, tempo de 1 a 120 minutos
e esforço de 1 a 10. Uma alternativa planejada do mesmo tipo, orçamento
insuficiente ou utilidade não positiva leva à exclusão da alternativa.

A utilidade divide o peso de prioridade (2 se escolhida, 1 nos demais casos)
por 1 mais as contagens de sessões concluídas e interrompidas/recusadas
e de registros do caderno daquele tipo. Em seguida,
subtrai 0,025 por minuto e 0,035 por unidade de esforço. A interface mostra
cobertura, custos e coincidência com a prioridade. Esses pesos são
parâmetros operacionais. A proposta exige confirmação e pode ser recusada
na tela. Uma sessão já planejada pode ser interrompida e uma avaliação que
aguarda autorização pode ser recusada com registro no histórico local.
Instrumentos e escores ficam fora da seleção. Nenhum registro pessoal
alimenta o ensaio sintético do ASIE ou os ajustes do DCHIM.
