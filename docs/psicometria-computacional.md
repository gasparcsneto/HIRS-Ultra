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
