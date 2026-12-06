# Modelos matemáticos

## Em execução

Seja `x_i` a alternativa escolhida para a sequência `i` e `c_i` o total
de círculos calculado da especificação. A regra determinística soma
`1[x_i = c_i]` para as quatro sequências. O resultado é um inteiro entre
zero e quatro. A regra exige todas as respostas e registra sua versão ao
lado do total. A execução fornece somente uma contagem descritiva e nenhuma
estimativa de erro de medida.

## Modelos candidatos

- **Medição.** Examine se um modelo de resposta ao item, por exemplo
  `logit P(Y_ijt=1) = a_j (theta_it - b_j)`, é apropriado para uma
  aplicação autorizada. Identifique a escala latente, examine ajuste,
  independência local, calibração externa e invariância. Repetições de um
  indivíduo por si só não estabelecem normas para uma população.
- **Dinâmica e contexto.** Um modelo de estado candidato distingue a evolução
  latente `z_t = A z_(t-1) + B c_t + eta_t` da observação
  `y_t = h(z_t, c_t) + epsilon_t`. O vetor `c_t` contém contextos
  operacionalizados e pré-registrados. A escolha de `A`, do intervalo
  temporal e das distribuições de erro exige verificação de identificabilidade,
  perdas, autocorrelação, efeitos de prática e sensibilidade.
- **Incerteza.** Defina a verossimilhança, razões para as priors e verificações
  preditivas antes de interpretar a posterior. Use validação temporal e
  análise de sensibilidade. Relate cobertura, dependências e limitações
  junto de estimativas quando houver referência suficiente.
- **Desenho experimental individual.** Para inferência de efeito, considere
  atribuição aleatória e regras prévias para tendências, latências e efeitos
  residuais, quando viável e eticamente aceitável. Análises observacionais são
  adequadas para descrever associação e orientar hipóteses.

A tarefa de contagem permanece uma observação descritiva. O laboratório
DCHIM usa uma segunda demonstração, com dados simulados independentes.

## DCHIM · comparação sintética de baselines gaussianos

A versão 1.0.0 do protocolo usa uma série de um gerador conhecido. O alvo
contínuo é simulado em unidades arbitrárias, com contexto binário sorteado pelo
gerador, dependência de primeira ordem e ruído normal com desvio 0,6. O método
digital é constante. A observação é marcada ausente em ticks previstos pelo
gerador. Um valor ausente e o primeiro tick depois de uma lacuna ficam fora da
comparação pareada, inclusive para os baselines que dispensariam a defasagem.
Essa regra cria alvos iguais entre famílias. Nenhum ajuste usa a parte retida.

| Modelo | Vetor de desenho |
| --- | --- |
| Média gaussiana | `[1]` |
| Contexto gaussiano | `[1, c_t]` |
| Contexto e defasagem | `[1, c_t, (y_(t-1) - m) / s]` |

`m` e `s` são média e desvio populacional das defasagens elegíveis de treino.
O primeiro componente é uma constante regressiva. Sua evidência não sustenta
um traço psicológico. Cada modelo usa a hierarquia simples
`y | beta ~ Normal(X beta, sigma² I)`, com precisão diagonal da prior
`P = diag(0,25; 1; …)` e média zero. O desvio de medição é fixado ao valor
conhecido do gerador. A posterior tem
`V = (X'X/sigma² + P)^(-1)` e `mu = V X'y/sigma²`.
A previsão é normal com média `x'mu` e variância
`sigma² + x'Vx`. O intervalo central de 90% usa o quantil normal
`1,6448536269514722`. Os intervalos marginais dos coeficientes usam `V` e
o mesmo nível. A escala fixa favorece a recuperação do modelo gerador. Nos
baselines simplificados, variação omitida pode aparecer como subcobertura.

O corte principal separa 260 ticks de treino e 100 posteriores de avaliação.
A previsão é de um passo. O contexto corrente é conhecido antes da previsão.
A observação anterior, quando disponível, pode alimentar a previsão mesmo
depois do corte, sem reajustar o modelo. As métricas são RMSE, log densidade
preditiva média (maior é melhor) e cobertura empírica de 90%. As verificações
preditivas posteriores comparam somas de resíduos quadráticos padronizados do
treino observado e de réplicas gaussianas, condicionadas ao desenho de treino
e a 256 sorteios conjuntos de coeficientes. Esse diagnóstico condicional
não testa a trajetória temporal inteira. Cobertura e discrepância são
diagnósticos, sem aprovação clínica ou seleção automática.

A demonstração exige 24 pares de treino e 12 pares fora da amostra. Nos
modelos com contexto, exige seis pares de treino por nível. Com defasagem,
exige variância positiva para escalá-la. Após a escala, o menor valor singular
do desenho precisa atingir 5% do maior. Verifique o posto antes de adicionar
a precisão da prior. Uma prior própria pode tornar o cálculo possível mesmo
com parâmetros indistinguíveis no desenho. Por isso, insuficiência de dados,
posto inadequado e falhas numéricas geram abstenção e motivo explícito.

## Famílias candidatas e condições de comparação

| Família | Especificação candidata e condição de identificação |
| --- | --- |
| Mensuração hierárquica | `y_itm = alpha_m + lambda_m z_it + erro_itm`. Fixar escala, direção e referência de método. Repetir ou cruzar métodos para separar variância de método e do componente comum |
| Espaço de estados e dinâmica estocástica | `z_t = A z_(t-1) + B c_t + eta_t`, com equação de observação própria. Fixar unidade, condição inicial e observabilidade. Recuperar ruído de processo e medida em simulação antes de estimar ambos |
| MIRT | `logit P(Y_jt=1) = a_j' theta_t - b_j`. Usar calibração externa conferida, escala e rotação ancoradas, versão, invariância e evidência adequada para a população. Sem ajuste exploratório de itens em uma pessoa |
| MTMM | Cargas de traço e método em observações repetidas e cruzadas, com escalas e estrutura residual definidas. Evitar confundir contexto, instrumento e método |
| SEM dinâmica | Estrutura longitudinal de mensuração com relações defasadas e erro explícito. Testar invariância, efeitos de método e recuperação com a frequência e a duração propostas |
| Interações traço–contexto | Interações esparsas ou produto de baixo posto, com escala e orientação definidas e penalização explícita. Uma pessoa com traço constante não identifica o termo traço–contexto separadamente do efeito contextual |
| Redes bayesianas dinâmicas | Dependências condicionais com defasagem e ordem, regularização de arestas e suporte temporal. Diferenciar equivalência observacional de hipóteses causais |
| Processos gaussianos | Kernel temporal e contextual com parâmetros regularizados. Separar escala temporal, variação de medida e tendência a partir da densidade amostral e da janela |
| Redes multicamadas | Camadas de métodos ou contextos, pesos, regras de agregação e arestas com vigência. Relatar sensibilidade a amostragem, densidade e agregação |
| Modelos de regimes | Estados discretos e transições com restrições de identificação e revisão da persistência. Estimar regimes apenas com transições suficientes e estabilidade sob permutação |

Todo avanço requer simulação com recuperação de parâmetros, comparação temporal
com referência simples, análise de ausências e efeitos de método, quantificação
de incerteza e registro dos casos de abstenção. Repetir verificações entre
janelas e cenários antes de atribuir estabilidade ou usar o modelo em dados reais.

### Estabilidade preditiva em janelas anteriores

A revisão 1.1.0 mantém a avaliação final `[260, 360)` reservada. Um
diagnóstico adicional repete o mesmo protocolo em três partições anteriores,
com treino expansivo e janelas de teste `[120, 160)`, `[165, 205)` e
`[210, 250)`. Cada janela usa as mesmas regras de elegibilidade para os
modelos, reestima somente com o treino corrente e relata erro, log densidade
e cobertura ou motivo de abstenção. Os intervalos de teste são disjuntos
e ficam antes da avaliação final. Os treinos são sobrepostos, então a
dispersão entre janelas é descritiva. Esse diagnóstico trata estabilidade
preditiva no cenário simulado. Estabilidade estrutural de estados latentes
e invariância entre métodos ainda exigem experimentos específicos.

## Espaço de estados com parâmetros sintéticos conhecidos

Um segundo experimento separa uma referência estável fixada pelo gerador,
um estado transitório e uma condição observável. A referência é uma constante
computacional, sem interpretação de traço. O estado segue
`s_t = 0,72 s_(t-1) + eta_t`, com desvio de processo 0,28. A medida segue
`y_t = 0,4 + 0,75 c_t + s_t + e_t`, com condição binária conhecida antes da
previsão e desvio de medida 0,50. As duas perturbações e a condição são
geradas separadamente. A distribuição inicial do estado é estacionária
com média zero e variância `Q/(1 - 0,72²)`.

O filtro usa `m^- = 0,72 m` e `P^- = 0,72² P + Q`. A inovação tem
variância `S = P^- + R`. Quando há medida, a correção usa ganho
`K = P^-/S`, média corrigida `m^- + K (y - E[y])` e variância
`(1 - K) P^-`. Quando a medida está ausente, propague a previsão sem
corrigir o estado. A comparação usa a mesma média contextual e a variância
marginal estacionária em uma referência sem memória. Ambos são avaliados
nos mesmos instantes observados. As métricas seguem RMSE, log-densidade e
cobertura central de 90%. Pontue cada previsão antes de incorporar a medida
do instante.

Na demonstração, os primeiros 200 instantes inicializam o filtro e os 200
seguintes avaliam suas previsões. Nenhum parâmetro estrutural é estimado.
A separação é identificável por construção e depende de fixar a referência,
a escala e os desvios de processo e medida. O teste confronta previsão e
estado simulado e verifica propagação em lacunas e invariância a medidas
futuras. Em dados reais, identifique ou ancore esses componentes por desenho,
instrumento e informação externa, e abstenha-se quando forem indistinguíveis.

## Estimação bayesiana da dinâmica em grade

A primeira extensão com parâmetros desconhecidos estima a persistência
`phi`, o desvio de processo `sqrt(Q)` e o desvio de medida `sqrt(R)`.
Mantém fixados a escala de observação, o intercepto e o efeito binário do
contexto do gerador. Os estados latentes são integrados pelo filtro de
Kalman. A priori é discreta uniforme sobre a grade cartesiana declarada.
A posterior de cada ponto é proporcional ao produto das densidades das
inovações observadas no treino. Instantes ausentes propagam o estado sem
entrar no produto. As médias e quantis da grade são aproximações e dependem
de sua resolução e limites. A grade restringe o modelo à dinâmica positiva
e estacionária.

Com estado estacionário, escreva `V = Q/(1-phi²)` e retire o contexto
conhecido da série. As covariâncias teóricas são `gamma_0=V+R`,
`gamma_1=phi V` e `gamma_2=phi² V`. A distinção entre processo e erro exige
um primeiro atraso informativo. Quando `phi=0`, a série identifica apenas
`Q+R`. A demonstração exige 200 medidas de treino, 150 pares adjacentes e
50 medidas no trecho retido. Abstenha-se se o quantil posterior inferior de
`phi` for menor ou igual a 0,05, ou se o intervalo central de 90% de
`phi` tiver largura superior a 0,45. Esses limites são critérios do ensaio,
sem significado clínico.

A avaliação usa 900 instantes de treino e 300 posteriores. Pesos de
parâmetros ficam congelados após o treino. Cada ponto da grade propaga e
atualiza seu estado conforme as medidas chegam. A densidade preditiva é a
mistura ponderada. A cobertura usa a aproximação normal por dois momentos
da mistura, incluindo a variância entre pontos da grade. A referência usa
os mesmos pesos, contexto e variâncias marginais, sem memória. Relate RMSE,
log densidade e cobertura nos mesmos alvos. Os testes repetem a recuperação
em sementes distintas e verificam que medidas futuras não alteram os pesos.

Antes de expandir o número de estados, compare com esse baseline e avalie
separação de métodos, estabilidade espectral da transição, posto de
observabilidade e recuperação das matrizes `Q` e `R`. Um modelo
multidimensional candidato usa `z_t=A z_(t-1)+B c_t+eta_t` e
`y_t=Lambda z_t+Gamma c_t+e_t`, com matrizes de covariância
semidefinidas positivas. Cargas precisam de âncoras para escala e rotação.
Interações de contexto devem usar redução de posto ou penalização e ser
comparadas com efeitos aditivos em janelas independentes. Essas famílias
continuam condicionadas a resultados estáveis e dados suficientes.

## Experimento de dois estados ancorados

O primeiro modelo multidimensional usa `z_t ∈ R²`, `y_t = z_t + beta c_t + e_t`
e `z_t = A z_(t-1) + eta_t`. As duas cargas de observação são fixadas em
`H=I` e a origem de observação em zero. A escala e a ordem dos canais vêm
do desenho do simulador. Essa âncora evita que rotação e escala latentes
fiquem livres. Cada canal é apenas um indicador sintético.

`A=[[a,c],[c,a]]` tem autovalores `a±c`. A grade conserva somente
`max(|a+c|,|a-c|)<0,95`. `Q=q²[[1,rho],[rho,1]]` e `R=r²I` são
positivas definidas no suporte adotado. Priors em grade para `a,c,q,r,rho`
e os dois componentes desconhecidos de `beta` são inteiramente
especificadas no código. O prior-base penaliza acoplamento e covariância
pelo log-peso `−(c/0,18)²/2 − (rho/0,30)²/2`; a análise de sensibilidade
estreita a escala do prior de `c` para 0,08, reduz a resolução de
`a,beta` mantendo referência aos seus extremos e fixa `rho=0` em
uma configuração alternativa. Essa última adaptação testa uma hipótese
estrutural de identificação, não uma mudança de unidade. Os dois
autovalores também dão a covariância inicial estacionária em modos
ortogonais. O filtro usa a forma de Joseph na atualização. Uma
ausência conjunta propaga o estado sem atualização. Máscaras parciais
e cargas de observação estimadas continuam fora deste ensaio.

Os pesos posteriores são obtidos conjuntamente pelas inovações no
treino. Congele os pesos antes da avaliação. Com os mesmos instantes
e valores observados, compare com estados independentes e contexto
estimável, fixando `c=rho=0`. Calcule log-densidade preditiva bivariada
por log-soma-exponencial da mistura. Cada intervalo preditivo marginal
de 90% inverte a CDF completa da mistura normal por bisseção. As duas
margens não constituem uma região conjunta de 90%. A cobertura reporta
a fração de coordenadas observadas entre seus quantis marginais.

Exija observações em ambos os níveis de contexto durante treino,
ao menos 100 vetores de treino e 30 no trecho retido. A conclusão
de acoplamento exige massa posterior acima de 80% para o mesmo sinal
em todas as configurações e ganho de log-densidade sobre a referência
em cada comparação. Em caso contrário, o relatório se abstém de
atribuir acoplamento. Testes em sementes distintas incluem um
gerador com acoplamento, outro sem acoplamento, lacunas e treino sem
variação contextual. São verificações de engenharia científica sob
âncoras explícitas, sem validação do modelo em dados humanos.

## Primeiro modelo multinível de espaço de estados

O ensaio de dois canais compartilha informação sobre efeitos contextuais
desconhecidos. Para cada canal, `s[j,t] = 0,62 s[j,t-1] + η[j,t]` e
`y[j,t] = s[j,t] + β[j] c[t] + ε[j,t]`. A carga de observação é unitária e
as variâncias de processo e medida são conhecidas pelo simulador
(desvios 0,24 e 0,48). Fixá-las identifica a escala neste ensaio.
`β[j] = μ + δ[j]`, com `μ ~ N(0, 0,7²)` e desvios independentes
`δ[j] ~ N(0, 0,25²)`. A sensibilidade usa desvio 0,55.
A referência elimina a covariância a priori entre canais, preservando
suas variâncias marginais do prior-base.

Condicionalmente a cada `β[j]`, a média de inovação de Kalman é afim.
O filtro mantém intercepto e inclinação, propaga ausência por canal e
acumula `w w'/S` e `w(y-a)/S` no treino. A posterior gaussiana é obtida
por Cholesky, sem otimização iterativa ou cadeias de Monte Carlo. A
convergência de iterações não se aplica a esse cálculo. Os testes
conferem recuperação, simetria, positividade e estabilidade das
recursões. Na avaliação, a posterior dos coeficientes fica congelada
e os estados condicionais são atualizados após cada previsão. A
distribuição preditiva integra a incerteza de coeficientes de forma
analítica. A avaliação usa log-densidade conjunta nas duas coordenadas
observadas ou marginal quando uma está ausente. O intervalo marginal
é central de 90%.

Exige pelo menos 20 medidas em cada nível contextual por canal no treino
e 50 instantes com alguma medida no trecho retido. A conclusão sobre
compartilhamento exige que as duas escolhas de prior hierárquico
superem a referência em log-densidade fora do treino. Caso contrário
há abstenção. Os experimentos anteriores continuam disponíveis.

### Famílias hierárquicas e critérios de avanço

| Família | Dependência para próximo experimento verificável |
| --- | --- |
| Fatores dinâmicos hierárquicos e esparsos | Definir âncoras de carga e de rotação por nível, com recuperação e regularização de cargas antes de aumentar a dimensão. |
| Espaço de estados multinível bayesiano | O ensaio de compartilhamento parcial acima é a primeira fatia. Estimar persistência e variâncias em conjunto exige suporte e comparação com as versões escalares e de dois estados já disponíveis. |
| Transições dependentes do contexto e regimes | Verificar suporte por condição e transição, estabilidade espectral local e global, separação de regimes e identificação de seus rótulos. |
| MTMM dinâmico | Incluir medidas cruzadas entre métodos e características para distinguir método, contexto e traço no tempo. |
| SEM em tempo contínuo | Verificar marcas temporais, janela, estabilidade do processo e equivalência sob intervalos irregulares. |
| Fatoração bayesiana de tensores | Declarar unidade e máscara de observação, restrições de identificação e teste preditivo. A estrutura de armazenamento não define o modelo. |
| Modelos gráficos dinâmicos | Separar vigência de uma relação e tempo de disponibilidade ao ajuste. Comparar contribuição de arestas com um baseline sem grafo. |

## Calibração bayesiana e combinação de modelos

A validação avançada fixa a persistência da dinâmica AR(1) em 0,55 e o
desvio das inovações em 1. O desenho alterna dois contextos. A inovação
`u[t] = y[t] − 0,55 y[t−1]` tem média `β c[t]`, com prior normal de média
zero e desvio 0,8 para `β`. A referência fixa `β=0`. A precisão posterior
soma `c[t]²` à precisão a priori, e o numerador da média soma `c[t] u[t]`.
A sensibilidade usa desvio a priori 2,0. Sem variação contextual suficiente,
o protocolo se abstém antes de ajustar.

Na calibração baseada em simulação, gere parâmetros e observações do
modelo e situe cada efeito simulado entre 19 sorteios da posterior.
As 256 réplicas fornecem cinco classes de quatro postos. As checagens
preditivas a priori e a posteriori usam a soma de quadrados das inovações
no desenho de treino e 128 réplicas sob cada distribuição. O procedimento
descreve adequação à discrepância escolhida, convergência de um método
iterativo não faz parte deste ajuste conjugado.
[Talts e colaboradores](https://arxiv.org/abs/1804.06788)

Separe os instantes `[0,64)`, `[64,104)` e `[104,152)` para treino,
validação e teste. Use previsões de um passo registradas antes de revelar
cada observação. BMA calcula pesos a partir da evidência marginal acumulada
até a validação, com probabilidades iniciais iguais. Stacking explora uma
grade de pesos de 0 a 1 em passos de 0,01, maximizando a log-densidade da
mistura na validação cronológica. Ambos congelam seus pesos no teste.
Cada componente pode atualizar a posterior com observações já reveladas.
A decisão exige vantagem de 0,01 nats por passo consistente nas duas
escalas do prior para sustentar um dos modelos. Os pesos das misturas e
seus escores ficam disponíveis mesmo quando a comparação se abstém.
[Yao e colaboradores](https://doi.org/10.1214/17-BA1091)

Os cenários cruzam oito sementes com efeito nulo, fraco, forte e ausência
de variação contextual. A calibração corresponde ao modelo e aos parâmetros
simulados. A transferência para dinâmicas, ruídos, dados ausentes ou
contextos diferentes exige ensaios próprios, além dos experimentos de
espaço de estados já preservados nesta revisão.

## Transição dependente do contexto

O primeiro ensaio de coeficiente variante usa
`y[t+1] = φ[c[t]] y[t] + ε[t]`, com `ε ~ N(0,1)`. O estado é observado
em escala conhecida e o contexto é binário e exógeno no simulador.
A referência usa um único `φ`, e a alternativa um por contexto.
A grade `[-0,95, 0,95]` em passos de 0,05 garante estabilidade em cada
passo e sob alternância. Os priors gaussianos truncados na grade,
com desvio 0,45 e 0,75, regularizam a persistência.

Observações ausentes suspendem a avaliação dos pares que cruzam a lacuna.
Treino usa os instantes anteriores a 280. O teste usa o período posterior
e pontua cada previsão antes de atualizar o ajuste. A log-densidade integra
os pesos completos da grade. Estimativas e intervalos são congelados
no fim do treino. Exigem-se 30 pares válidos por contexto com energia
`Σ y[t]² ≥ 10` em cada grupo e 30 pares no teste. Para favorecer a
transição contextual, o ganho médio precisa superar 0,01 nats nos dois
priors. Se faltar suporte ou consistência, o ensaio se abstém.

O desenho usa um coeficiente bilinear escalar na interação entre estado
e contexto. A extensão para matrizes depende de âncoras de medida e
identificação, estabilidade sob sequências de contextos, recuperação e
projeções dimensionais. Dynamic Factor Models, regimes latentes, modelos em
tempo contínuo, processos gaussianos, MTMM dinâmico e redes bayesianas
esparsas continuam condicionados a evidência incremental. Os ensaios
anteriores de SBC, BMA, stacking, previsões e recuperação continuam
disponíveis.

## Traço, estado e método com intervalos irregulares

O ensaio do DCHIM usa um vetor `z(t) = [a, x(t)]`. O intercepto estável
`a` recebe prior normal de média zero e desvio 0,8. O estado transitório
`x(t)` tem transição de Ornstein–Uhlenbeck condicional ao contexto
observado. Em um intervalo de comprimento `d`, o coeficiente é
`φ = exp(-λ[c] d)` e a inovação tem variância `0,7 (1 - φ²)`.
A transição do traço permanece igual a 1. O estado transitório é estável
para taxas positivas. Os dois métodos têm cargas 1 e −0,65 para o estado,
carga 1 para o traço e interceptos 0 e 0,3, com erros independentes.
Cargas distintas e fixadas ancoram a escala e a separação das duas
componentes.

O filtro gaussiano atualiza média e covariância conjuntamente e ignora
métodos ausentes. O intervalo de 90% do traço usa o posterior do treino
com as primeiras 160 ocasiões. A previsão de cada ocasião posterior é
avaliada antes da atualização correspondente. A soma das densidades
condicionais dos métodos disponíveis na ocasião avalia a distribuição
conjunta. O ensaio compara intercepto estável, dinâmica constante e
duas dinâmicas contextuais. Uma usa taxas conhecidas como referência
sintética e a outra estima as duas taxas conjuntamente por máxima
verossimilhança penalizada. A busca examina uma grade de seis valores
por contexto no treino, com penalidade quadrática de peso 0,5 na escala
logarítmica, centrada em 0,43. A análise de sensibilidade repete a
estimação com a segunda carga em −0,78. A decisão exige pelo menos 25 observações por método e contexto
no treino, 40 observações no teste e ganho de log-densidade média acima
de 0,002 com as duas cargas. A falta de suporte ou o ganho instável gera
abstenção.

O gerador usa as taxas `[0.16, 0.93]`. Variâncias e cargas são ancoradas.
O intervalo do traço é condicional às taxas selecionadas, por isso não
incorpora a incerteza na escolha da grade. Modelos
hierárquicos e bayesianos anteriores continuam disponíveis. Estimação
conjunta de parâmetros livres, MTMM com múltiplos traços, fusão de fontes
reais e redes dinâmicas seguem na agenda de pesquisa.

## HC3LM experimental

O ensaio mantém o vetor traço–estado e as observações irregulares de
dois métodos. Cada par de taxas contextuais pertence a uma grade
positiva de seis valores por contexto. Na escala logarítmica, as
taxas têm prior discreto gaussiano condicional a um centro comum.
O centro tem massas iguais em `log(0.22)`, `log(0.43)` e
`log(0.8)`. A avaliação usa dispersões 0,35 e 0,75. Cada prior
condicional é normalizado sobre a grade antes de marginalizar o
centro. O filtro usa cargas ancoradas, variâncias conhecidas
e transição estável no estado para cada intervalo observado.

O treino fornece a distribuição posterior discreta da diferença
de taxas e seu intervalo central de 90%. O escore fora da amostra
usa a mistura preditiva dos filtros, ponderada pelo posterior
disponível imediatamente antes de cada observação. O teste de
invariância aos dados futuros verifica que mudar o período de
avaliação altera a log-densidade e preserva os resumos do treino.
Os casos de suporte insuficiente ficam sem ajuste.

A nova decomposição compara o ganho do filtro informado pelas
taxas do simulador, do estimador da etapa anterior e da segunda
carga de método. Os diagnósticos são contrafactuais à configuração
do simulador. Mudanças de carga também podem mudar a taxa escolhida.
A referência, o limiar e a decisão original continuam preservados.
O HC3LM experimental compartilha a priori informação entre
contextos. Efeitos hierárquicos entre pessoas, cargas livres,
regularização esparsa multivariada e fusão de dados reais permanecem
em investigação. A calibração e os ensaios anteriores continuam
acessíveis. [Resultados](verificacao-integracao.md)

## Carga de método estimada em grade

O ensaio adicional preserva a carga do primeiro método em +1, as
variâncias conhecidas, as observações irregulares e a transição
contextual de dois estados. Para cada carga possível do segundo
método, estima as duas taxas com os mesmos dados de treino e a
mesma penalidade nas taxas do modelo anterior. Compara dispersões
0,15 e 0,40 para a penalidade centrada na carga de referência.
O ajuste exige 25 observações pareadas de treino em cada
contexto. A avaliação compara log-densidade no período futuro e
exige ganho acima de 0,002 nas duas configurações para apoio
condicional. Modificar o período futuro altera a previsão e
preserva as cargas e taxas selecionadas no treino.

A comparação temporal cobre previsão. A separação de traço e estado
sob cargas ancoradas é uma hipótese estrutural. A recuperação da
carga e das taxas é uma questão paramétrica. Validade psicométrica
exige um modelo adequado aos itens e ao uso do escore. Generalização
contextual requer observar ambientes diversos. Generalização temporal
requer janelas e regimes distintos. Inferência causal requer
desenho e hipóteses de intervenção. Validade ecológica requer
evidências de que tarefas e métodos representam situações reais.
O simulador mede sensibilidade a pressupostos neste desenho.
Cargas livres em múltiplos estados e métodos, intervenção e dados
reais continuam na agenda. [Resultados](verificacao-psicometria.md)

### Intervalos observados e uniformes no HC3LM

O comparador preserva o mesmo filtro de traço e estado, os dois métodos,
as observações ausentes e as taxas contextuais desconhecidas. O
referencial substitui cada intervalo pela média calculada no treino
e reestima as taxas também no treino. A avaliação mantém o mesmo
corte temporal e mede a diferença de log-densidade preditiva por
observação. Um controle uniforme confirma ganho zero. Em cada
um dos desenhos contextual e constante, quatro sementes tiveram
ganho acima de 0,002 e duas ficaram em abstenção. O ganho no
desenho constante evidencia o efeito dos intervalos sob o simulador
e não indica que o contexto modula a transição.

Os parâmetros de erro e as cargas do ensaio de intervalos permanecem
ancorados. O ensaio de carga desconhecida continua separado.
Novas dimensões latentes e resultados de diferentes métodos
requerem identificação e comparabilidade próprias.

### Intercepto estimado para o segundo método

O relatório de cargas do HC3LM acrescenta seis ensaios com a mesma
estrutura de dois estados, traço e estado, e com intervalos irregulares.
O segundo método tem intercepto desconhecido no modelo de observação.
A grade estima esse intercepto conjuntamente com as taxas contextuais,
com prior normal de média 0,30 e desvio-padrão 0,50 para o intercepto.
A origem do primeiro método, as cargas e as variâncias de referência
permanecem ancoradas. O treino exige pelo menos 25 pares de métodos
em cada contexto. A comparação temporal testa densidade preditiva na
janela reservada contra a referência com intercepto fixo. Ganho
médio até 0,002 ou falta de suporte leva à abstenção. O ensaio
investiga separação de método e dinâmica nesse simulador. Os
parâmetros e a comparabilidade entre métodos reais exigem desenho
e dados próprios.

Com intercepto simulado de 0,80, duas sementes com pares de métodos
apresentaram ganhos de 0,0089 e 0,0056 na log-densidade média fora da
amostra. Os interceptos estimados foram 0,50 e 0,80, respectivamente.
Os dois ensaios pareados com intercepto igual ao da referência
tiveram ganhos de 0,0008 e −0,0010 e se abstiveram. As outras duas
configurações não tinham pares e se abstiveram antes do ajuste.
Os seis ensaios sustentam preservar a referência: mesmo um ganho
preditivo pode coexistir com erro relevante de recuperação.

### Sensibilidade do intercepto a estados e métodos

Se um único método está disponível, no modelo condicional
somar uma constante ao traço e subtraí-la do intercepto
preserva a previsão. O prior do traço pode fixar a origem
sob uma hipótese populacional. Ele não cria observações
pareadas. Com dois métodos no mesmo instante, a diferença
cancela o traço, mas retém a parte do estado ponderada pela
diferença das cargas. A média do estado no treino pode ser
diferente de zero, mesmo com dinâmica centrada.

A comparação mantém os seis ensaios e a exigência original de
ganho acima de 0,002. Com intercepto simulado de 0,80,
a semente 31 teve estado médio conhecido de 0,148 no subconjunto
pareado, diferença observável de 0,565 e estimativa de 0,50.
A semente 84 teve estado médio de 0,040, diferença de 0,718 e
estimativa de 0,80. Sem pares, ambos os ensaios da semente 210
continuaram em abstenção. Os dois cenários pareados de intercepto
0,30, que coincide com a referência, continuaram em abstenção na
configuração original.

Os novos contrafactuais variam a dispersão do prior do intercepto
de 0,15 a 1,0 e perturbam a carga do segundo método de −0,35 a
−0,95. Sob intercepto simulado de 0,80, um prior mais concentrado
reduziu o ganho da semente 31 para cerca de 0,002. A carga −0,95
reduziu o ganho da semente 84 para 0,0012. A conclusão depende
da especificação das cargas, do suporte e do deslocamento
verdadeiro. Os diagnósticos do estado verdadeiro são exclusivos
da simulação e não entram no ajuste. A regra original permanece
como referência de comparação, sem reclassificar os cenários.

### Intercepto do método e suporte contextual no HC3LM

O diagnóstico 1.3.0 mantém o simulador, o modelo de referência, a
janela de treino e avaliação temporal e o limiar prévio de ganho
0,002. Em duas sementes, compara pareamento completo disponível,
um deslocamento de +0,65 no segundo método em um contexto e o
mesmo deslocamento com o segundo método ausente nesse contexto.
O contraste pareado recupera a alteração de 0,65 sob os mesmos
choques. Os contrastes brutos de referência podem variar entre
contextos mesmo sem deslocamento, porque a diferença de carga ainda
multiplica o estado. O contraste pareado é diagnóstico de suporte,
sem interpretação de efeito causal.

O ajuste de um intercepto comum teve ganho condicional em um dos
quatro ensaios com suporte (0,00517). Nos dois ensaios com ausência
contextual houve zero pares no contexto afetado e abstenção. Os
ganhos sem deslocamento foram 0,00082 e −0,00103. Os resultados
sustentam investigar separadamente calibração entre métodos,
variabilidade do estado e cobertura contextual antes de ajustar
mais coeficientes. Identificação conjunta de diversos efeitos e
equivalência entre métodos permanecem questões empíricas.

## Calibração por pares em contextos no HC3LM

O diagnóstico 1.4 centraliza as observações pareadas dentro de
cada contexto e estima uma carga relativa de método por momentos.
A variância do primeiro método é corrigida por um erro de medida
ancorado externamente. A análise varia esse valor entre 0% e 125%
da variância de erro do simulador. A diferença entre contextos
usa médias de cada método e a carga comum estimada no treino.
São exigidos 15 pares por contexto no treino e oito no período
reservado. O diagnóstico se abstém também quando a variação da
âncora após correção é insuficiente.

Com carga verdadeira −0,90 e ruído fixado no valor do simulador,
as três sementes estimaram −1,011, −0,964 e −0,913. Com o mesmo
deslocamento 0,65, os contrastes no treino ficaram entre 0,472
e 0,957. No período reservado ficaram entre 0,519 e 0,606.
A ausência de um método em um contexto provocou abstenção nas
três sementes. Em uma semente sem deslocamento, o contraste
no treino foi 0,306 e o temporal reservado −0,037, evidenciando
a instabilidade do contraste em janela finita.

Este diagnóstico depende de uma escala ancorada, erro de método
independente e carga comum entre contextos. A autocorrelação pode
reduzir suporte efetivo. O procedimento não separa intercepto
global de traço pela simples observação dos pares. Os modelos
de referência, validação temporal e critérios originais de
abstenção foram mantidos.
