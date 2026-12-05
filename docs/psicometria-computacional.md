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
