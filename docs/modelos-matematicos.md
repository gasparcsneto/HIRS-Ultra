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

Nenhum modelo latente, contextual, normativo, preditivo ou causal está habilitado
na demonstração.
