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

MIRT, modelos politômicos, EFA, CFA, SEM, ESEM, generalizabilidade,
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
e abstenção. O Graded Response Model, Partial Credit Model,
análise fatorial confirmatória, MIRT, DIF com invariância e
calibração bayesiana mais ampla permanecem etapas posteriores.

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
