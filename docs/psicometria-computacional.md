# Laboratório computacional de psicometria

O HPCL está disponível em **Comparação de modelos**. O primeiro ensaio
gera seis itens binários de um modelo Rasch com quatro sementes. Cada
ajuste recebe 1.400 vetores de treino. A comparação usa 450 vetores
gerados com semente distinta. Os parâmetros e resultados são
sintéticos. A API disponibiliza agregados e mantém os vetores fora
do banco do participante.

## Métodos e critérios de abstenção

- Teoria clássica. O alfa usa as variâncias amostrais dos itens e
  do escore total. Um total sem variância leva à abstenção.
- Rasch. A probabilidade de resposta positiva é
  `logística(θ − bᵢ)`. A verossimilhança condicional usa o total
  para eliminar o parâmetro da pessoa. Os coeficientes do
  polinômio de resposta são calculados em log por programação
  dinâmica e comparados com a enumeração exata das 64 respostas.
  Diferenças finitas conferem o gradiente. A soma das dificuldades
  fica em zero. O ajuste exige 80 vetores informativos e
  discordância observada nos dois sentidos para cada par de itens.
  Falta de suporte ou de convergência produz abstenção.
- Previsão. A grade com prior normal integra o parâmetro de pessoa
  usando os outros cinco itens, com as dificuldades do treino
  tratadas como fixas. O escore de Brier avalia o item omitido em
  pessoas da amostra de avaliação. A referência usa a frequência
  positiva por item no treino. Esse ensaio informa desempenho
  preditivo no simulador. A incerteza dos parâmetros dos itens
  exige uma etapa adicional.
- DIF. A razão comum de chances de Mantel–Haenszel é apresentada na
  escala logarítmica, estratificada pelo total dos outros cinco
  itens. O controle usa a mesma dificuldade. O grupo deslocado
  recebe uma diferença de 1,2 na dificuldade do primeiro item.
  Estratos que não têm observações suficientes são excluídos.
  O contraste é descritivo e a aplicação a grupos exige desenho,
  tamanho amostral e revisão próprios.

O alfa descreve consistência interna nesse ensaio. Invariância,
unidimensionalidade e validade de interpretações exigem
evidências próprias. A comparação numérica inicial usa enumeração
exaustiva e diferenças finitas independentes. O roteiro mantém a
comparação futura com implementações como eRm, mirt e lavaan.

## Integração científica e limites

A Academy usa o ensaio para discutir precisão, identificação e
previsão. O TPAE conserva os artefatos de adaptação para que
resultados futuros sejam vinculados à edição. O SIRE permanece
responsável pela evidência e pela decisão de elegibilidade.
O HIO identifica os processos, o HIIE registra vínculos declarados
e o DCHIM compara séries sintéticas. Parâmetros de instrumentos
só podem atravessar essas fronteiras após autorização, adequação
ao desenho e validação da versão pertinente.

MIRT, EFA, CFA, SEM, ESEM, generalizabilidade,
calibração bayesiana conjunta, redes psicométricas e modelos
idiográficos continuam no roteiro. A testagem adaptativa depende
de um banco calibrado, desenho de medição e análises de erro,
exposição e interrupção. A revisão atual entrega um primeiro
ensaio binário controlado. [Resultados](verificacao-psicometria.md)

A versão 1.1 do ensaio estima intervalos percentis aproximados de
95% para o alfa por 399 reamostragens dos vetores de treino
com reposição. A semente de reamostragem é fixa por ensaio. Se
menos de 90% das amostras tiverem variância total positiva, o
laboratório se abstém de mostrar o intervalo. Esse cálculo estima
a variabilidade amostral no simulador. A cobertura intervalar
em outros desenhos e populações ainda precisa de avaliação.

### Ensaios da versão 1.2

O ensaio 2PL simula seis itens binários com discriminações positivas.
As habilidades seguem normal padrão. Essa distribuição fixa a origem
e a escala, e a parametrização exponencial fixa o sinal das cargas.
A verossimilhança marginal usa 51 pontos igualmente espaçados com
pesos normais e penalizações gaussianas no intercepto e no log da
discriminação. A calibração aplica BFGS com busca linear e se abstém
sob suporte reduzido, gradiente persistente ou falha de convergência.
A análise de itens mostra proporção positiva e correlação com a soma
dos itens restantes. O Brier usa respostas de novas pessoas e integra
a habilidade pelos demais itens, preservando Rasch como referência.
A sensibilidade aumenta o raio da grade de 5 para 6.

O ômega é estimado separadamente em cinco itens contínuos de um
desenho congenericamente unidimensional. O procedimento de eixos
principais começa com comunalidades iniciais obtidas da matriz de
correlações e usa cargas positivas orientadas pelo primeiro item.
Há abstenção para matriz singular, cargas inadmissíveis, resíduo
fora do limite do ensaio ou falta de convergência. O coeficiente
é calculado para a soma dos itens padronizados.

Nas quatro sementes do 2PL, o RMSE ficou entre 0,040 e 0,074 para
dificuldades e entre 0,058 e 0,106 para discriminações. O Brier
fora da amostra foi inferior ao de Rasch nas quatro sementes.
O ômega variou de 0,828 a 0,839 no ensaio contínuo. As verificações
sintéticas cobrem gradientes, estabilidade da grade, recuperação
e abstenção. Análise fatorial confirmatória, MIRT, DIF com invariância e
calibração bayesiana conjunta permanecem etapas posteriores.

Para comparar o relatório sintético de `GET /api/research/hpcl-demo`
com SciPy e NumPy em uma instalação com esses pacotes, salve o
JSON do ensaio e execute:

```sh
python3 scripts/compare_hpcl.py /pasta/privada/hpcl-demo.json
```

A implementação independente usa diferenças centrais no BFGS
e a decomposição espectral do SciPy. A equivalência numérica
verifica os cálculos para esses desenhos e conjuntos sintéticos.

A execução com NumPy 2.3.5 e SciPy 1.17.0 observou diferenças
máximas de 2,34 × 10⁻⁶ nos interceptos e log-discriminações
e 1,11 × 10⁻¹⁵ no ômega. As tolerâncias do comparador são
10⁻⁴ e 10⁻⁸, respectivamente.

## Respostas politômicas e CAT sintético

Em **Comparação de modelos**, o ensaio politômico mostra curvas de
categoria, a frequências no treino,
informação e perda logarítmica preditiva. O GRM usa probabilidades
acumuladas (P(Y≥k|θ) = σ(a(θ-b_k))) e obtém as categorias pelas
diferenças entre acumuladas. Exige limiares ordenados. PCM e GPCM
usam softmax com logitos (a Σ_{s≤k}(θ-b_s)) e logito zero para
a primeira categoria. O PCM fixa (a=1). O GPCM admite passos
cruzados, como no cenário simulado.

A habilidade de treino é conhecida no simulador, o que fixa origem
e escala. As discriminações são positivas. Cada família se ajusta
com verossimilhança condicional, usando 80 respostas em cada
um de 41 pontos fixos e três sementes. A busca se abstém por
categoria sem suporte, solução perto das fronteiras ou limite
de iterações. A avaliação usa 500 respostas novas por ajuste,
em habilidades sintéticas normais, e compara a perda com um item
fixo da mesma família. Esse desenho testa a recuperação com
âncoras conhecidas. A calibração conjunta de itens e pessoas
requer outro desenho e outra análise de identificabilidade.

A informação do item é (Σ_k P'_k(θ)^2/P_k(θ)). A informação
do teste soma as informações dos itens sob independência condicional.
Com prior normal padrão em uma grade de 61 pontos, a média e os
quantis posteriores produzem a estimativa EAP e um intervalo de 90%.
O erro-padrão de medição (1/√I(θ)) usa a informação no EAP.
O desvio-padrão posterior incorpora o prior.

A demonstração acessível em **Avaliações modulares → Planejamento
de investigação** usa um banco sintético de 15 itens GPCM com três
grupos de conteúdo. Compara duas baterias fixas de 6 e 15 itens,
seleção por informação no EAP e seleção por redução esperada da
variância posterior após todas as respostas possíveis. As quatro
estratégias usam as mesmas 192 pessoas e respostas potenciais por
semente. As adaptativas cobrem os três grupos e param após pelo menos
quatro itens quando o desvio-padrão posterior chega a 0,48, ou ao
atingir o limite de 12 itens. O painel é separado do plano pessoal
e do motor de elegibilidade. Os parâmetros do banco vêm do
simulador. Aplicação em instrumento real exige banco autorizado,
calibração, adequação à população e investigação própria de
exposição, cobertura e precisão.

O comparador independente usa SciPy com BFGS e diferenças finitas
para ajustar os itens e NumPy para recalcular a distribuição posterior
das trajetórias. Salve o JSON sintético de
`GET /api/research/polytomous-demo` em uma pasta privada e execute:

```sh
python3 scripts/compare_polytomous.py /pasta/privada/polytomous-demo.json
```

Os nove ajustes convergiram. O maior erro absoluto de recuperação
foi 0,125 nos passos ou na discriminação, e a perda preditiva foi
menor que a referência fixa nos nove ajustes. NumPy 2.3.5 e SciPy
1.17.0 reproduziram os parâmetros com diferença máxima de
1,42 × 10⁻⁵, a informação com 8,89 × 10⁻¹¹ e o desvio-padrão
posterior do CAT com 7,78 × 10⁻¹⁶.

| Estratégia | Itens médios por semente | RMSE | Cobertura do intervalo nominal de 90% |
| --- | ---: | ---: | ---: |
| Fixa de 6 itens | 6 | 0,519–0,559 | 88,0–92,2% |
| Fixa de 15 itens | 15 | 0,357–0,391 | 85,4–92,2% |
| Informação de Fisher | 4,42–4,67 | 0,462–0,525 | 85,4–91,1% |
| Redução de variância | 4,44–4,65 | 0,467–0,510 | 85,9–90,6% |

As quatro estratégias cobriram os três grupos de conteúdo. Entre as
adaptativas, de uma a seis pessoas por semente encerraram pelo
limite de itens. A ordem entre Fisher e redução de variância variou
entre sementes. A bateria completa teve o menor RMSE, e os
intervalos ficaram abaixo da cobertura nominal em parte dos
ensaios. São resultados sob o banco, prior e distribuição de
habilidade simulados.

## Duas dimensões latentes

O MIRT usa oito itens dicotômicos com
`P(Yᵢ=1|θ)=σ(dᵢ+aᵢᵀθ)`. Estima interceptos, cargas e correlação
entre fatores conjuntamente, integrando as habilidades no ajuste
marginal. Fixa médias zero, variâncias unitárias e cargas principais
positivas. Três itens de cada eixo têm a carga secundária fixada
em zero. As duas cargas secundárias restantes são livres e
regularizadas. As âncoras determinam a orientação e a escala.
O ensaio mede curvatura local da verossimilhança sem a penalização
e repete o ajuste com grades de 9 e 13 nós de Gauss–Hermite por eixo
e penalizações diferentes sobre as cargas cruzadas. A EAP de uma
resposta sintética ilustra a inferência posterior condicional aos
itens estimados. Ela não incorpora incerteza da calibração dos itens.

Nas duas sementes, o erro quadrático médio das cargas ficou entre
0,071 e 0,086. As correlações estimadas foram de 0,405 a 0,406
para 0,42 simulado. A perda em 1.000 pessoas novas por semente
foi menor com as cargas cruzadas que na referência simples
em ambas as sementes. A maior mudança em parâmetros sob variação
de quadratura foi 0,00354. Sob alteração da penalização cruzada
foi 0,026. Esses valores se referem aos parâmetros na escala
usada para otimização.

Em dados contínuos, a EFA de dois fatores usa eixos principais
e rotação Varimax ortogonal, que não altera a covariância comum.
A CFA oblíqua compara estrutura simples com duas cargas secundárias
predefinidas. Ajusta as correlações fora da diagonal por mínimos
quadrados não ponderados, com unicidades implícitas positivas.
A maior precisão fora da amostra observada nesta semente foi
da CFA com cruzamentos (resíduo 0,036), seguida da EFA (0,038)
e da CFA simples (0,068). Apenas a CFA estima correlação entre
fatores, e a EFA depende da orientação escolhida para exibição.

A verificação por SciPy e NumPy ajusta independentemente os modelos
usando BFGS de diferenças centrais, mínimos quadrados e
decomposição espectral. As diferenças máximas foram de
2,02 × 10⁻⁶ nos parâmetros MIRT e 2,47 × 10⁻⁷ nas covariâncias
comuns de EFA e CFA. A reprodução usa somente dados sintéticos.

```sh
python3 scripts/compare_multidimensional.py /pasta/privada/multidimensional-psychometrics-demo.json \
  --cat-original /pasta/privada/polytomous-demo.json
```

## Precisão adaptativa multidimensional

As políticas comparam a bateria fixa de 8 itens e o banco completo
de 16 com três estratégias adaptativas. Fisher usa redução
aproximada da soma das variâncias com a informação no EAP.
A segunda política calcula a redução da variância condicionando
cada resposta possível. A terceira usa a informação mútua
`H(Y|dados) − E[H(Y|θ)]`. As adaptativas usam pelo menos
dois itens de cada grupo de conteúdo e verificam o desvio-padrão
posterior em ambos os eixos. Quando o alvo não é satisfeito,
encerram no limite de 12 itens. O teste no banco de baixa
discriminação detecta essa condição. As estratégias usam o mesmo
banco e as mesmas respostas potenciais por coorte.

A análise do CAT original encontrou quatro estimativas
adaptativas abaixo de 90%. Os intervalos binomiais exatos
individuais de 95% incluíam 90% nos quatro casos. O menor
resultado foi 164/192, com intervalo 0,796–0,901. Isso
quantifica a incerteza Monte Carlo sob o simulador.

No CAT multidimensional, os cenários com o prior normal
compatível tiveram cobertura adaptativa marginal de
87,5% a 93,8% na grade de 19 pontos. Mesmo nesse desenho,
as extremidades tiveram cobertura menor que a observada na
amostra completa. Com caudas ampliadas ou médias deslocadas
e prior fixo, a cobertura marginal adaptativa chegou a 78,9%.
Refinar a grade de 19 para 29 no cenário pareado inicial
mudou alguns intervalos, mas não o RMSE reportado a três casas
decimais. A observação de que a meta posterior foi atingida
cedo coexistiu com menor cobertura diante do prior mal
especificado. Um item teve exposição de 100% nas políticas
determinísticas avaliadas. A exposição é medida, sem haver
controle adaptativo de segurança do banco. Os cenários
separam viés, RMSE, cobertura, comprimento e precisão
posterior na amostra toda, no centro e nas extremidades.
O intervalo simultâneo usa duas marginais de 95% por
Bonferroni no modelo assumido.

A próxima etapa metodológica deve avaliar invariância com grupos
e âncoras definidos antes da coleta. ESEM, SEM com relações
estruturais, modelos bifatoriais e hierárquicos, MIRT plenamente
bayesiana e IRT dinâmica continuam como desenhos experimentais
a comparar. O ensaio atual não habilita modelos psicométricos
para uso pessoal. [Preferências e elegibilidade](hmaa.md)

## Robustez, propagação e comparação entre grupos

O relatório multidimensional 1.1 usa uma aproximação local de Laplace
sobre os 19 parâmetros livres do MIRT marginal já identificado. A
matriz de precisão combina curvatura da verossimilhança total e
penalização explícita. Uma cubatura simétrica de 39 pontos de peso
positivo representa sua covariância. As massas são atualizadas pela
verossimilhança do padrão de resposta novo antes da composição da
distribuição de habilidade. A variância total soma a variância
condicional média e a variância das médias condicionais. Há abstenção
se a precisão não for positiva e bem condicionada ou se a cubatura
ultrapassar a região admissível do ajuste.

A variância entre calibrações ficou entre 0,00107 e 0,00169 nos
quatro pares de semente e eixo do exemplo. A comparação com
SciPy/NumPy reestimou separadamente a curvatura por diferenças
centrais no objetivo. A maior diferença para média e componentes
da variância foi 2,97 × 10⁻¹⁰. A comparação anterior preservou as
diferenças máximas de 2,02 × 10⁻⁶ nos parâmetros MIRT e
2,46 × 10⁻⁷ na covariância comum EFA/CFA. A propagação é uma
aproximação local em um exemplo sintético e ainda não integra
a seleção adaptativa de itens ou uma cadeia MCMC.

A comparação fatorial de dois grupos fixa a escala das variáveis
latentes, a estrutura de zeros e o sinal das cargas principais.
Compara ajuste compartilhado e ajuste separado usando covariâncias
fora da amostra. Para uma mudança simulada de 0,25, estimou
0,274 e 0,230 em duas sementes. Sem mudança, os contrastes foram
0,023 e −0,019. Em uma das sementes sem mudança, o ajuste separado
melhorou o resíduo em um grupo e piorou no outro. O ensaio é uma
triagem métrica com âncoras conhecidas. Invariância configural,
escalar e residual, ESEM, SEM estrutural, modelos bifatoriais,
hierárquicos e dinâmicos continuam em investigação.

### CAT e MCAT sob deslocamento, caudas e baixa discriminação

Os novos ensaios comparam um prior normal com uma mistura fixa de
65% normal e 35% Student t de quatro graus de liberdade na grade.
O MCAT registra o peso posterior do componente de cauda pesada.
A seleção determinística por redução esperada de variância é
comparada com um sorteio uniforme entre até três itens elegíveis.
Todos os métodos compartilham as respostas potenciais dentro de
cada cenário. As regras de parada e os requisitos de cobertura de
conteúdo são preservados. A exposição é a proporção de pessoas que
receberam um item. A seleção aleatória é um controle brando. Limites
duros de exposição e Shadow Testing permanecem pendentes.

| Estudo e condição | Cobertura nominal 90%, estratégia normal | Com prior robusto | Com prior robusto e sorteio | Exposição máxima, normal → sorteio |
| --- | --- | --- | --- | --- |
| CAT, caudas ampliadas, n=256 | 83,2% | 86,3% | 83,2% | 100% → 88,3% |
| CAT, média deslocada, n=256 | 85,2% | 87,5% | 91,0% | 100% → 89,1% |
| CAT, banco de baixa discriminação, n=320 | 89,1% | 89,7% | 89,4% | 100% → 99,4% |
| MCAT, caudas ampliadas, n=256 | 85,5% / 84,4% | 85,9% / 86,3% | 86,3% / 87,1% | 100% → 91,4% |
| MCAT, média deslocada, n=256 | 84,0% / 86,7% | 87,1% / 91,4% | 87,9% / 86,7% | 100% → 89,5% |
| MCAT, banco centrado, n=256 | 92,2% / 89,1% | 94,1% / 89,8% | 92,6% / 90,6% | 100% → 84,4% |
| MCAT, banco de baixa discriminação, n=360 | 85,3% / 86,4% | 89,4% / 90,8% | 89,7% / 91,7% | 100% → 98,9% |

No CAT com caudas ampliadas, a cobertura nas extremidades passou
de 60,3% a 76,7% com o prior robusto e ficou em 74,0% com sorteio.
O MCAT nesse cenário passou de 4,54 para 7,76 itens em média com
prior robusto e sorteio. Em baixa discriminação, o MCAT chegou ao
limite de 12 itens. Os relatórios mantêm cobertura fixa de
referência, viés, RMSE, erros ou desvios posteriores, comprimento e
resultados do centro e das caudas. Esses resultados deixam abertos
calibração simulada em mais bancos e sementes, sensibilidade a
grades mais amplas sob caudas pesadas e impacto da incerteza da
calibração na política adaptativa. As avaliações pessoais não usam
parâmetros sintéticos.

```sh
OPENBLAS_NUM_THREADS=1 python3 scripts/compare_multidimensional.py relatorio-mirt.json --cat-original relatorio-cat.json
OPENBLAS_NUM_THREADS=1 python3 scripts/compare_polytomous.py relatorio-cat.json
```

## Forma sombra com admissão probabilística e SEM ancorado

O CAT e o MCAT sintéticos 1.2 acrescentam uma montagem sombra
com cotas disjuntas de conteúdo. O objetivo aditivo usa a redução
esperada de variância para remontar uma forma após cada resposta.
Após preservar o que já foi aplicado, selecionar o topo de cada
cota é ótimo para este caso separável. Durante a aplicação, o piso
de conteúdo tem precedência e os critérios de precisão e comprimento
permanecem os anteriores. O CAT reserva quatro itens de cada grupo.
o MCAT reserva seis por grupo para a forma de comprimento máximo.

A máscara probabilística rejeita itens antes da aplicação. Para
preservar viabilidade, o desenho limita a quantidade de rejeições
por grupo à capacidade excedente. Portanto, as probabilidades são
propostas de admissão, sem garantia de um teto de exposição. Um
teste com banco inviável exige abstenção. Os bancos publicados no
ensaio preservaram as cotas em todos os participantes simulados.
Para conjuntos com restrições de conteúdo sobrepostas, é preciso
investigar uma montagem com restrições inteiras e validar a solução
separadamente.

| Cenário sintético | Cobertura da forma sombra | Exposição máxima com redução de variância robusta → forma sombra |
| --- | --- | --- |
| CAT, caudas ampliadas, n=256 | 89,5% | 100% → 75,8% |
| CAT, média deslocada, n=256 | 87,1% | 100% → 71,9% |
| CAT, caudas ampliadas e baixa discriminação, n=384 | 88,5% | 100% → 93,8% |
| MCAT, caudas ampliadas, n=256 | 85,9% / 84,8% | 100% → 80,9% |
| MCAT, baixa discriminação, n=360 | 89,2% / 89,7% | 100% → 94,4% |
| MCAT, banco heterogêneo e média deslocada, n=384 | 88,3% / 92,4% | 100% → 78,1% |

A cobertura marginal nominal de 90% permanece incompleta. No
MCAT com caudas ampliadas, a forma sombra reduziu exposição e a
cobertura do segundo eixo caiu de 86,3% a 84,8% frente à redução
de variância robusta sem máscara. Os resultados preservam
comparações fixas, precisão condicional e taxas marginal e
simultânea. Falta calibrar limites de exposição e avaliar mais
bancos e populações simuladas.

O SEM sintético novo usa três fatores com três medidas ancoradas
em carga unitária por fator. As covariâncias fora da diagonal
identificam a covariância latente sob erros de medida independentes.
Uma cadeia é comparada ao modelo com caminho direto após controlar
o mediador. Para caminho direto simulado de 0,28, as estimativas
foram 0,283 e 0,289. O RMSE fora da amostra caiu de 0,140 para
0,066 e de 0,077 para 0,048. Sem caminho direto, ambas as
estimativas foram próximas de zero e o ajuste mais flexível não
melhorou a previsão. A referência NumPy, por mínimos quadrados
sobre a matriz de projeto das covariâncias, concordou com diferença
máxima de 6,27 × 10⁻¹⁶. O ensaio mantém as âncoras conhecidas e
serve à comparação estrutural sintética. ESEM, bifator,
modelos hierárquicos, MIRT bayesiana plena, invariância completa,
IRT dinâmica e calibração de aplicação real continuam em aberto.

## Contrastes pareados de CAT e MCAT

Os relatórios 1.3.0 mantêm todos os bancos, distribuições, sementes
e políticas pré-existentes. Para cada cenário, o contraste usa as
mesmas habilidades simuladas e respostas potenciais de cada pessoa.
Ele registra a diferença média de cobertura do intervalo marginal
de 90%, erro quadrático, quantidade de itens e cobertura de conteúdo,
com erro-padrão Monte Carlo calculado sobre diferenças individuais.
A diferença de exposição máxima compara o maior valor observado
de cada política no cenário. Centro e extremidades têm resultados
próprios e número de pessoas explícito. Os contrastes distinguem
prior robusto, seleção entre melhores itens e forma sombra com
admissão probabilística. A forma sombra é comparada também com a
bateria fixa curta.

As condições de simultaneidade do MCAT e as regras de parada,
cobertura de conteúdo, exposição e precisão dos ensaios anteriores
continuam disponíveis. Os contrastes são descritivos de simulação.
A incerteza de banco, a equivalência digital e as evidências
empíricas de validade continuam como exigências para eventual
uso real. ESEM, modelos bifatoriais, modelos dinâmicos e
invariância completa permanecem em investigação.

Na semente CAT 81501 (256 pessoas), a forma sombra reduziu a
exposição máxima em 24,22 p.p. frente à redução de variância com
prior robusto, com 0,77 item adicional em média. A diferença de
cobertura marginal foi +3,12 p.p. (EP 1,83). Nas extremidades,
foi +1,37 p.p. (EP 3,08). Na semente MCAT 81110 (256 pessoas),
a exposição máxima caiu 23,44 p.p. e o segundo eixo perdeu
5,47 p.p. de cobertura marginal (EP 1,62) e 8,74 p.p. nas
extremidades (EP 2,80). Os resultados mantêm explícito o custo
em precisão em parte dos cenários.

A comparação independente usou NumPy 2.3.5 e SciPy 1.17.0. As
diferenças máximas foram 2,017 × 10⁻⁶ nos parâmetros MIRT,
6,270 × 10⁻¹⁶ no SEM ancorado e 1,416 × 10⁻⁵ nos parâmetros
politômicos. As comparações verificam a implementação numérica.

## Fronteira de compromissos em CAT e MCAT

A versão 1.4.0 conserva os 24 cenários, estratégias e contrastes
pareados anteriores. A fronteira compara conjuntamente cobertura
mínima por dimensão, cobertura nas extremidades, cobertura de
conteúdo, exposição máxima, quantidade de itens, erro quadrático
e variância posterior média. O critério exploratório de
suficiência exige atingir a cobertura nominal marginal e nas
extremidades em cada eixo, além de cobertura completa de conteúdo.
As estimativas pareadas e o suporte por cenário continuam visíveis.
Reduzir exposição pode colocar uma política na fronteira sem
fazê-la atingir os limiares. A fronteira compara compromissos
observados por condição e serve à comparação de desenho.

A referência independente NumPy/SciPy continua cobrindo
calibração politômica, EAP, MIRT, EFA/CFA, SEM ancorado e
propagação de incerteza de itens. O código mantém os limites
anteriores de recuperação e estabilidade. Modelos bifatoriais,
ESEM, IRT dinâmica e invariância abrangente continuam em
investigação, com aplicação pessoal bloqueada.

Na reprodução pareada, os agregados e os contrastes dos 24
cenários anteriores permaneceram idênticos. A forma sombra
ficou na fronteira observada nos dez cenários em que foi
ensaiada. Em nenhum deles atingiu simultaneamente os limiares
de cobertura marginal, cobertura nas extremidades e conteúdo.
Ao menos uma política atingiu os limiares em 4 dos 24 cenários.

## Sensibilidade das caudas por semente de montagem

Uma auditoria descritiva reaproveita as 74 montagens reservadas já
avaliadas. O cálculo considera todas as montagens, antes de escolher
qualquer uma pela cobertura marginal. Mantém as formas, respostas,
sementes e limiares existentes. Para cada prior, a auditoria recompõe
a cobertura marginal por eixo a partir das contagens dos três estratos
e confere separadamente as quatro caudas dos dois eixos. O cálculo deixa
a condição indeterminada se algum estrato estiver sem observações.

| Semente | Prior | Montagens | Marginal de 90% nos dois eixos | 90% em cada cauda | Ambos |
| ---: | --- | ---: | ---: | ---: | ---: |
| 37 | Normal nominal | 37 | 0 | 0 | 0 |
| 37 | Normal ampliada | 37 | 17 | 3 | 0 |
| 37 | Student t3 | 37 | 2 | 1 | 0 |
| 91 | Normal nominal | 37 | 18 | 0 | 0 |
| 91 | Normal ampliada | 37 | 33 | 3 | 3 |
| 91 | Student t3 | 37 | 25 | 1 | 1 |

O menor grupo de cauda teve sete observações na semente 37 e cinco
na semente 91. Nas quatro combinações que cumpriram ambos os critérios,
alterar uma única inclusão de cobertura em alguma cauda bastaria para
falhar no diagnóstico. Essa perturbação é aritmética. As formas de
comprimentos distintos reutilizam pessoas e respostas, de modo que
os 74 resultados não são replicações independentes. O exame por semente
preserva a evidência de cobertura insuficiente e a abstenção. CAT e
MCAT permanecem bloqueados para avaliações pessoais.
[Comparação reproduzível](../scripts/compare_atlas_research.py)
