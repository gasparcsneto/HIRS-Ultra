# Calibração multimétodo com cargas estimadas

O ensaio sintético cruza correlações residuais de 0, 0,45 e 0,80
com 16, 64 e 128 pares. Dois métodos observam o mesmo fator em
escala unitária. Em cada réplica, 128 observações independentes com
fator conhecido por desenho identificam e estimam os interceptos,
cargas e covariância dos métodos. A amostra pareada estima o
deslocamento comparando os métodos a uma referência de erro
aleatório com desvio-padrão assumido de 0,12. Uma terceira amostra
fornece a observação-alvo fora do ajuste. Uma âncora de escala em dados reais exige sustentação própria,
independente do tamanho da amostra.
[Ensaio anterior e motivação multimétodo](confiabilidade-multimetodo.md)

O protocolo de simulação fixou as sementes de desenvolvimento e
validação, o intervalo nominal de 90%, o deslocamento positivo de
0,20 e as duas caudas a partir de ±1,5. O diagnóstico de contraste
usa corte bilateral de 5%, com aproximação t e erro-padrão que
inclui a referência e a estimação de cargas. A regra mais
conservadora exige ainda procedência comparável documentada.
O desenho simula essa documentação como premissa externa
independente, inclusive um cenário sem documentação sob
compatibilidade. O contraste mede apenas a diferença relativa
entre os métodos e a referência. A sensibilidade expande cada extremidade em 0,20
sob uma hipótese explícita sobre viés residual. As quatro sementes de validação avaliam o limite e o corte
fixados no protocolo.

## Intervalos e seleção

Os pesos de mínimos quadrados generalizados satisfazem
\(w^T\widehat L=1\), com cargas \(\widehat L\) estimadas nos
dados etiquetados. A diferença entre alvo e média dos pares
elimina o intercepto comum do ajuste. Sua variância aproximada
inclui o erro dos dois métodos, o da média da referência e a
incerteza da carga por aproximação delta. Os intervalos são
aproximados. A estimação da covariância e do operador entra nos
valores ajustados, sem integração posterior completa.

Exemplo com 64 pares, correlação residual 0,80 e 2.048 réplicas.
A cobertura usa toda a amostra na primeira coluna e somente as
réplicas retidas na segunda. Os denominadores das duas caudas
são 125 e 133 antes da seleção.

| Desenho e método | Cobertura antes | Cobertura retida | Retenção | Largura média antes / retida |
| --- | ---: | ---: | ---: | ---: |
| Compatível, covariância diagonal | 77,3% | 77,3% | 96,0% | 0,604 / 0,604 |
| Compatível, ajuste pareado e procedência | 88,8% | 89,0% | 96,0% | 0,716 / 0,717 |
| Viés na referência e nos métodos, só contraste | 74,2% | 74,3% | 95,8% | 0,716 / 0,717 |
| Viés na referência e nos métodos, com procedência | 74,2% | — | 0% | 0,716 / — |
| Mesmo viés, sensibilidade com procedência | 94,7% | — | 0% | 1,116 / — |

No cenário compatível, a cobertura retida do ajuste foi 109/121
na cauda inferior e 116/127 na superior. Com viés comum também
na referência e só o contraste, caiu para 98/120 e 92/127. A
correção limitou o viés quando apenas os métodos foram deslocados.
Ainda assim, entre os 259/2.048 retidos com 16 pares nesse desenho
a cobertura foi 210/259 (81,1%), ante 88,7% antes da seleção.
Com 128 pares nenhuma réplica desse braço passou pelo contraste;
a cobertura retida fica indeterminada. Os resultados preservam
esse custo da seleção. As duas caudas desse braço com 16 pares
retiveram só 15 observações cada.

Se a localização do fator for livre na transferência, é possível
deslocá-la e compensar a mudança nos interceptos dos métodos e
da referência, preservando a distribuição observável. A cobertura
da análise de sensibilidade depende do limite assumido, e o
centro e o RMSE permanecem iguais. A calibração por faixa requer verificação própria mesmo com
referência compatível. O ensaio está restrito à simulação
unifatorial. A validação psicométrica e a generalização para
MTMM multidimensional exigem outros desenhos.

## Reprodução

Use NumPy e SciPy. O ensaio compara o ajuste de regressão e o
operador GLS com soluções independentes de mínimos quadrados em
SciPy (SVD e QR com pivotamento) na tolerância de 10⁻¹². Em
validação, os RMSEs das cargas ficaram entre 0,019 e 0,024 e os
da correlação entre 0,032 e 0,089. O JSON contém vieses, RMSEs,
larguras, cobertura, retenção e números de casos por braço,
marginal e por cauda, antes e após seleção.

```sh
python3 scripts/compare_multimethod_calibration.py --output /tmp/hirs-multimetodo.json
```

[Código do ensaio](../scripts/compare_multimethod_calibration.py)

## Transferência com viés de escala

O seguimento compara correção só de nível com transferência afim
por erro de medição na referência. Cada réplica usa quatro amostras
disjuntas. Uma amostra de 128 observações de fator conhecido estima
o operador dos métodos com correlação residual de 0,80. A segunda
ajusta a transferência com 16, 64 ou 128 pares. A terceira fornece
o alvo fora do ajuste. A quarta audita a referência com 128 fatores
conhecidos e erro aleatório de desvio-padrão 0,20. A experimentação
varia o ganho multiplicativo de 1 a 1,25 nos métodos e na referência,
com deslocamentos comuns de 0 ou 0,20. Há duas sementes de
desenvolvimento e quatro distintas de validação, com 512 réplicas
por semente e condições pareadas dentro de cada fase.

A inclinação afim usa a covariância método–referência dividida pela
variância da referência corrigida pela variância do seu erro,
conhecida por desenho. A inversão fornece um valor na escala da
referência. Os intervalos de 90% propagam a variância do alvo e a
incerteza do ajuste por aproximação delta dos momentos dos pares.
A correção de nível usa a variância das diferenças pareadas. O
ensaio supõe erros aditivos independentes entre referência e métodos,
condicionados ao fator. O cálculo usa a covariância estimada dos
métodos e trata o operador ajustado como fixo nos intervalos.

O protocolo fixa margens de equivalência de ±0,10 para o intercepto
da referência em torno de zero e para sua inclinação em torno de
um. Dois intervalos t simultâneos de pelo menos 95% por Bonferroni
precisam ficar inteiramente nas margens. A transferência afim ainda
exige variância de sinal da referência superior a 0,10 e inclinação
estimada superior a 0,25. As taxas de retenção usam todos os casos
tentados. Antes da seleção, as métricas usam os casos estimáveis.
O braço de auditoria desatualizada simula uma referência compatível
na auditoria que sofreu deriva durante a transferência.

Com 64 pares e sem deslocamento comum, em 2.048 réplicas de
validação por braço, foram observados os seguintes resultados.

| Condição | Ajuste | Cobertura antes | Cobertura retida | Retenção | Largura antes |
| --- | --- | ---: | ---: | ---: | ---: |
| Escalas compatíveis | Nível | 89,1% | 89,0% | 99,7% | 0,716 |
| Escala dos métodos alterada | Nível | 72,0% | 72,0% | 99,7% | 0,723 |
| Escala dos métodos alterada | Afim | 89,5% | 89,4% | 99,7% | 0,586 |
| Escala da referência alterada | Afim | 78,2% | — | 0% | 0,905 |
| Escala da referência alterada, auditoria desatualizada | Afim | 78,2% | 78,2% | 99,7% | 0,905 |

Com auditoria desatualizada e alterações combinadas de nível e
escala da referência, o ajuste afim reteve 2.041 de 2.048 casos.
A cobertura retida foi 1.453/2.041 no total, 111/144 na cauda
inferior e 33/134 na superior. A auditoria contemporânea levou à
abstenção nesse braço. A localização e a escala compartilhadas
seguem indistinguíveis por comparação relativa quando as duas
medições mudam juntas. A recuperação do fator é condicionada à
escala identificada fora da transferência. O método, os limiares e
as amostras pertencem ao ensaio sintético.

A verificação reproduz uma transferência exata, detecta ausência de
sinal e compara a solução fechada com as equações de momentos
resolvidas numericamente pelo SciPy. O JSON contém denominadores,
viés, RMSE, largura, cobertura e retenção para os 120 braços,
marginalmente e por cauda.

```sh
python3 scripts/compare_multimethod_calibration.py --scale-study --output /tmp/hirs-escala.json
```

## Incerteza das estimativas de cobertura

Na consolidação, os contadores dos dois ensaios foram reanalisados
sem repetir simulações. O recorte usa as quatro sementes de validação,
64 pares e correlação residual de 0,80. Os intervalos binomiais
exatos de 95% quantificam a variabilidade Monte Carlo de proporções
de cobertura em cada cenário. As condições compartilham réplicas.
Um teste da diferença entre estratégias exige as observações pareadas.

| Cenário e recorte | Cobertas / consideradas | Cobertura | Intervalo Monte Carlo |
| --- | ---: | ---: | ---: |
| Referência compatível, após seleção, marginal | 1.749 / 1.966 | 89,0% | 87,5% a 90,3% |
| Referência compatível, após seleção, cauda inferior | 109 / 121 | 90,1% | 83,3% a 94,8% |
| Referência compatível, após seleção, cauda superior | 116 / 127 | 91,3% | 85,0% a 95,6% |
| Viés comum à referência, antes da seleção, marginal | 1.519 / 2.048 | 74,2% | 72,2% a 76,1% |
| Viés comum, limite de sensibilidade, antes da seleção, marginal | 1.939 / 2.048 | 94,7% | 93,6% a 95,6% |
| Auditoria desatualizada, deriva de nível e escala, retidos, cauda inferior | 111 / 144 | 77,1% | 69,3% a 83,7% |
| Auditoria desatualizada, deriva de nível e escala, retidos, cauda superior | 33 / 134 | 24,6% | 17,6% a 32,8% |

Nos braços com referência incompatível e auditoria contemporânea,
a abstenção total deixa a cobertura retida indefinida. No braço
de sensibilidade sob viés comum, a largura média antes da seleção
passou de 0,716 para 1,116 e a indicação de abstenção permaneceu.
Os pontos acima de 90% nas caudas da condição compatível têm faixas
com limites inferiores de 83,3% e 85,0%. Uma auditoria de calibração
deve identificar a edição e as condições da referência no momento
da transferência. A generalização para medições individuais permanece
em aberto.

Os contadores `covered` e `n` ficam em `statistics` por cauda e
estado de seleção. Para `n > 0`, o cálculo é
`scipy.stats.binomtest(covered, n).proportion_ci(0.95)`. Os limites
foram conferidos pelos quantis da distribuição beta nas mesmas
contagens. [Código e sementes](../scripts/compare_multimethod_calibration.py)

## Curvatura da referência e custo da abstenção

O ensaio suplementar acrescenta à referência `γ(θ² − 1)`, com
fator gerador `θ` normal padrão. O termo tem média e covariância
com `θ` iguais a zero na população. A regressão linear pode
preservar intercepto e inclinação enquanto a referência se afasta
do fator em regiões específicas. O braço usa apenas dados
sintéticos, 64 pares para transferência, dois conjuntos de
sementes independentes e uma auditoria com 128 ou 384 observações.

O critério experimental estima o erro da referência em `−2, −1,
0, 1, 2` pela regressão quadrática. Os cinco intervalos t, com
ajuste de Bonferroni, devem caber na margem de ±0,10. Os pontos
extremos do conjunto precisam estar dentro da faixa observada na
auditoria. A decisão vale nos cinco pontos sob a forma quadrática.
A estimativa afim e seus intervalos continuam os mesmos nos dois
critérios. A solução da regressão foi conferida com SVD do SciPy.

| Referência na transferência | Observações de auditoria | Passaram pela auditoria linear | Passaram pela auditoria em cinco pontos |
| --- | ---: | ---: | ---: |
| Compatível | 128 | 2.042 / 2.048 | 0 / 2.048 |
| Compatível | 384 | 2.048 / 2.048 | 367 / 2.048 |
| Curvatura 0,06, auditoria contemporânea | 384 | 2.048 / 2.048 | 0 / 2.048 |
| Curvatura 0,12, auditoria contemporânea | 384 | 2.043 / 2.048 | 0 / 2.048 |
| Curvatura 0,12, auditoria da referência anterior | 384 | 2.048 / 2.048 | 367 / 2.048 |

Na condição compatível com 384 observações, a cobertura marginal
foi de 1.839/2.048 após o critério linear e 327/367 após o
critério em cinco pontos. A forte perda de retenção e os poucos
casos retidos nas caudas deixam a utilidade preditiva em aberto.
O critério baseado em cinco pontos detectou a curvatura nos braços
contemporâneos ao custo de abster-se também em muitos casos
compatíveis. Na auditoria anterior, ambos os critérios continuam
dependentes da correspondência temporal entre as referências.
Os resultados sustentam cautela sobre a procedência da auditoria
e a retenção. Validade e aplicação individuais seguem em revisão.

```sh
python3 scripts/compare_multimethod_calibration.py --curvature-study --output /tmp/hirs-curvatura.json
```

### Erro compartilhado entre a referência e um método

A auditoria marginal pode verificar localização e escala da referência
e ainda deixar indeterminada a covariância de seus erros com os do
método. Em pares sintéticos, a referência conserva seu próprio desvio
padrão de erro (0,20). O ensaio varia a correlação desse erro com o do
primeiro método entre −0,60, zero e +0,60. Usa pontes com desvio do
estado conhecido de 0,60 e 1, 64 ou 128 pares e sementes separadas de
desenvolvimento e validação. O alvo fora da amostra continua na escala
original.

A inclinação do ajuste afim usa a covariância amostral entre referência
e método projetado, deduzida da covariância dos erros, e divide pelo
sinal estimado da referência. Com os mesmos pares, um braço assume
covariância zero e outro recebe a covariância geradora. O segundo é um
comparador que dispõe de informação indisponível numa aplicação real.
O cálculo foi conferido também pelas equações de estimação resolvidas
com SciPy. A saída anterior de transferência afim foi reproduzida byte
a byte e os braços coincidiram exatamente no controle de correlação zero.

Na validação da ponte mais estreita com 128 pares, a auditoria marginal
reteve 2.040 de 2.048 réplicas em cada braço. A cobertura dos intervalos
nominais de 90% entre as retidas foi a seguinte.

| Correlação geradora | Hipótese sobre os erros | Viés na inclinação | Cobertura marginal | Cauda inferior | Cauda superior | Largura média | RMSE |
|---:|---|---:|---:|---:|---:|---:|---:|
| −0,60 | Independência | −0,068 | 87,3% | 82,5% | 87,2% | 0,799 | 0,266 |
| −0,60 | Covariância conhecida | +0,004 | 88,8% | 88,1% | 85,1% | 0,741 | 0,235 |
| 0 | Ambos os ajustes | +0,003 | 88,5% | 90,2% | 83,7% | 0,727 | 0,231 |
| +0,60 | Independência | +0,073 | 87,0% | 81,8% | 80,1% | 0,667 | 0,222 |
| +0,60 | Covariância conhecida | +0,001 | 88,1% | 90,2% | 83,7% | 0,714 | 0,226 |

Com correlação positiva, assumir independência reduziu o RMSE marginal
nesse recorte, junto com intervalos mais estreitos e pior cobertura nas
duas extremidades. Mesmo com a covariância geradora, a cobertura ficou
abaixo da nominal na cauda superior. A aprovação marginal da referência
não justifica a fusão se a origem conjunta dos erros for desconhecida.
Na aplicação, mantenha a abstenção para essa fusão até que a dependência
seja defensavelmente limitada ou avaliada em uma calibração pareada
independente. Nenhuma estimativa individual usa este ensaio.

```bash
python3 scripts/compare_multimethod_calibration.py --reference-dependence --output /tmp/hirs-dependencia-referencia.json
```

### Limites para a dependência desconhecida

O ensaio de sensibilidade preserva os 48 braços anteriores e reaproveita
os mesmos pares e sementes em 48 braços adicionais. A correlação entre
o erro da referência e o do primeiro método varia no gerador. Os novos
braços usam somente um limite simétrico para essa correlação, de 0,30
ou 0,65. Esses limites servem ao ensaio sintético. Seu uso com dados
individuais exigiria justificação e calibração independentes.

Com momentos de erro fixos, a inclinação afim varia linearmente com a
covariância assumida. O centro preditivo é linear no inverso da
inclinação, e o vetor dos termos de incerteza é quadrático nesse
inverso. Calculamos o desvio padrão nos dois extremos e no ponto médio
do inverso. A soma dos módulos dos três pesos da interpolação quadrática
é no máximo 1,25. Multiplicar o maior desvio por esse fator e acrescentar
a meia amplitude dos centros produz um intervalo conservador que contém
os intervalos condicionais do método afim para a faixa assumida. O limite
zero coincide com o ajuste original. Inclinações insuficientes nos
extremos mantêm a abstenção. O ponto médio serve apenas para representar
o intervalo.

Na validação com desvio de 0,60 na ponte, 128 pares e correlação geradora
+0,60, a auditoria marginal reteve 2.040 de 2.048 réplicas em cada braço.
As larguras usam a escala sintética do alvo.

| Hipótese de calibração | Cobertura marginal | Cauda inferior | Cauda superior | Largura média |
| --- | ---: | ---: | ---: | ---: |
| Independência | 87,0% | 81,8% | 80,1% | 0,667 |
| Covariância geradora fornecida | 88,1% | 90,2% | 83,7% | 0,714 |
| Envelope com limite 0,30 | 96,2% | 95,8% | 93,6% | 0,913 |
| Envelope com limite 0,65 | 97,6% | 97,9% | 97,9% | 1,010 |

O intervalo mais largo ganhou cobertura nesse cenário a um custo de
precisão. A correlação geradora fica fora do limite de 0,30. Sua
cobertura observada permanece específica da simulação. A construção
protege contra a variação dos ajustes dentro da faixa, sujeita à
aproximação de cada intervalo condicional. Para verificar o cálculo,
o script testa contenção em 41 covariâncias fixas e três alvos,
coincidência sem amplitude e abstenção quando o sinal da transferência
fica insuficiente. A fusão pessoal permanece sujeita à revisão e à
abstenção estabelecidas anteriormente.

```bash
python3 scripts/compare_multimethod_calibration.py --reference-bounds --output /tmp/hirs-limites-referencia.json
```

### Limite polinomial da variância

A variância da previsão afim é um polinômio de grau até quatro no
inverso da inclinação. Avaliações em cinco pontos igualmente espaçados
nesse inverso determinam seus coeficientes na base de Bernstein. Como
os pesos dessa base são positivos ou zero e somam um dentro do
intervalo, o maior coeficiente fornece um limite superior de variância.
O cálculo adiciona uma margem numérica e conserva a meia amplitude dos
centros e a regra de inclinação mínima. O intervalo continua condicionado
à faixa de covariâncias e à aproximação de incerteza do ajuste afim.

Os 96 braços anteriores foram preservados. O ensaio incluiu 48 braços
do novo limite sob as condições anteriores e 72 braços de confirmação,
com quatro sementes adicionais que não foram usadas no piloto. A
checagem numérica compara os limites com 41 ajustes condicionais por
três valores de alvo, verifica o limite zero e exige abstenção sem
sinal suficiente ou sem inclinação admissível.

Nos 12 braços confirmatórios com limite de 0,65, a largura média caiu
entre 17,6% e 19,1% em relação ao envelope anterior. Entre os braços
retidos, a menor cobertura marginal foi 90,9% e a menor cobertura de
cauda foi 90,3%. Houve cobertura de cauda de 87,1% na etapa de
desenvolvimento sob esse mesmo limite. No cenário confirmatório com
correlação geradora de +0,60 e limite assumido de 0,30, a cobertura da
cauda superior foi 87,9% para a ponte de desvio 0,60 e 128 pares.
O limite assumido excluía a correlação geradora nesse cenário. Os
resultados sustentam a comparação sintética de largura e cobertura.
A identificação da dependência e a abstenção seguem determinantes na
avaliação de uma possível transferência individual.

```bash
python3 scripts/compare_multimethod_calibration.py --reference-bernstein --output /tmp/hirs-limite-bernstein.json
```

### Variância heterogênea no alvo da transferência

O ensaio usa duas sementes de desenvolvimento e quatro de validação.
Em cada braço, a calibração, a ponte, a auditoria independente e a
avaliação têm fluxos de sorteio separados. Os braços pareados conservam
o alvo, os erros gaussianos de base e os dados da ponte. Variam somente
a distribuição do erro no alvo. A correlação de referência é 0,60,
dentro do limite assumido de 0,65.

O contraste usa erros normais, mistura Student com cinco graus de
liberdade padronizada para manter a variância e erros normais
condicionais com desvio-padrão 1,80 vezes maior nas regiões extremas.
No caso condicional, o desvio-padrão na região central é multiplicado
por aproximadamente 0,809 para conservar a variância marginal. O
comparador oracular usa o fator gerador da variância e serve para
diagnosticar a diferença de cobertura. O fator é desconhecido em uma
avaliação individual.

Na validação, com 2.043 alvos retidos por braço e 133 e 141 alvos
retidos nas duas caudas, a variância nominal no cenário heterogêneo
produziu cobertura marginal de 93,2% a 95,2%. A cobertura nas caudas
ficou entre 69,5% e 81,2%. A variância oracular elevou a cobertura
das caudas para 91,5% a 97,0%. A largura média dos intervalos nas
caudas passou de 0,819–1,036 para 1,382–1,586 na escala simulada.
O erro do ponto central e a retenção foram iguais entre esses dois
braços pareados. Com erros Student e variância nominal, a menor
cobertura de cauda foi 90,8% nesses cenários. A auditoria da referência
tem outro alvo estatístico e pode aprovar mesmo sob heterogeneidade
de erro na população alvo. A transferência individual continua
condicionada a uma calibração aplicável ao alvo e à abstenção diante
de incerteza incompatível com a finalidade.

```bash
python3 scripts/compare_multimethod_calibration.py --reference-target-variance --output /tmp/hirs-variancia-alvo.json
```

A reanálise preservou os 48 braços e acrescentou contagens pareadas e
intervalos binomiais exatos de 95% por estrato. Na cauda superior do
cenário heterogêneo com desvio 1,0 e 128 pares, 31 dos 141 alvos
passaram de descobertos a cobertos na comparação oracular e nenhum
mudou na direção oposta. O intervalo da proporção de cobertura nominal
foi de 61,2% a 77,0%. Para a cobertura oracular, ficou entre 85,6%
e 95,5%, ainda abrangendo valores abaixo de 90%. A incerteza refere-se
às réplicas retidas de cada cenário. As estimativas preservam o
pareamento e não agregam cenários que reutilizam as mesmas sementes.

### Calibração sintética com uma condição observável

O ensaio complementar estima a variância do erro usando um conjunto
independente com referência conhecida pelo desenho sintético. A
condição observável está disponível antes da previsão. Em um cenário,
ela determina a variância condicional. No outro, o erro depende da
posição latente e a condição oferece informação incompleta. A posição
latente do novo alvo entra somente na geração e na avaliação.

Duas sementes de desenvolvimento e quatro de validação usam fluxos
distintos para calibração de medida, ponte, auditoria da referência,
calibração dos erros e alvo. Os braços comparam variância nominal,
variância agregada e variância estimada na condição do alvo. A última
exige 12 observações de calibração na condição correspondente. As
comparações pareadas usam somente alvos elegíveis em todos os braços.

| Cenário com 256 registros de calibração | Variância | Cobertura marginal | Cobertura nas caudas inferior e superior | Largura média | RMSE |
| --- | --- | ---: | ---: | ---: | ---: |
| Condição suficiente | Agregada | 92,5% | 83,6% e 86,6% | 0,762 | 0,216 |
| Condição suficiente | Por condição | 92,0% | 92,1% e 92,3% | 0,718 | 0,216 |
| Condição incompleta | Agregada | 93,0% | 69,1% e 73,2% | 0,762 | 0,220 |
| Condição incompleta | Por condição | 91,4% | 73,0% e 76,1% | 0,749 | 0,220 |

Com 256 registros, a validação reteve 2.043 alvos por braço, com
152 e 142 nas caudas. Com 32 registros, a retenção da calibração
por condição caiu para 76,7%. Entre os alvos comparáveis, a cobertura
de cauda no cenário incompleto ainda ficou abaixo de 70% com essa
calibração. O ponto central permanece igual nas comparações pareadas.
Os intervalos usam a variância estimada no cenário e ainda exigem
estudo de incerteza dessa estimativa. A hipótese de referência
independente da calibração de alvo e a disponibilidade de uma condição
informativa limitam a transferência para aplicações reais.

```bash
python3 scripts/compare_multimethod_calibration.py --reference-target-quality --output /tmp/hirs-qualidade-alvo.json
```

Um braço suplementar usa o limite unilateral superior de 90% da
variância estimada no grupo. Sob erro normal independente de média
zero, com `n` resíduos disponíveis, o limite é a soma dos quadrados
dividida pelo quantil 0,10 de uma qui-quadrado com `n` graus de liberdade.
O cenário de condição incompleta tem uma mistura de escalas. Nele o
mesmo cálculo serve à análise de sensibilidade. A cobertura do limite
de variância e a cobertura preditiva são propriedades distintas.

Na validação com 256 registros, a largura média aumentou de 0,718
para 0,782 na condição suficiente e de 0,749 para 0,812 na incompleta.
A cobertura das caudas passou para 95,4% e 95,1% na condição suficiente.
Na incompleta chegou a 78,9% nas duas caudas, abaixo dos 90% nominais.
Usar 32 registros manteve 76,7% dos alvos e ampliou a largura média
na condição incompleta de 0,678 para 0,838. O aumento de largura
mantém o mesmo conjunto de alvos, o mesmo viés e a mesma RMSE
nos braços pareados. A incompatibilidade com a finalidade continua
critério de abstenção na eventual transferência individual.

```bash
python3 scripts/compare_multimethod_calibration.py --reference-target-quality-with-scale-bound --output /tmp/hirs-limite-variancia.json
```

### Intervalos empíricos após a transferência

O ensaio fixa a ponte e estima o raio do intervalo a partir de erros
absolutos num conjunto de calibração independente, com a referência
conhecida pelo desenho sintético. O quantil é a estatística de ordem
`ceil(0,90 × (n + 1))` dos erros do grupo, se esse posto existir e
houver pelo menos 12 casos. Os braços empíricos usam todos os registros
ou somente os que compartilham a condição conhecida do alvo. Sob
permutabilidade, a garantia de posto vale marginalmente na população
ou na condição selecionada. As caudas latentes são estratos de avaliação
e ficam fora do cálculo do raio.

As sementes de desenvolvimento e validação são novas e disjuntas.
Os três cenários alteram a suficiência do rótulo ou a distribuição
dos erros do alvo. No cenário com mudança, o desvio-padrão nas duas
caudas aumenta 35% somente na etapa de previsão. A comparação mantém
o ponto central e os alvos pareados.

| Cenário com 256 registros de calibração | Intervalo | Cobertura marginal | Caudas inferior e superior | Largura média |
| --- | --- | ---: | ---: | ---: |
| Rótulo suficiente | Variância por condição | 92,9% | 94,1% e 93,0% | 0,725 |
| Rótulo suficiente | Empírico por condição | 91,6% | 92,1% e 89,1% | 0,685 |
| Rótulo incompleto | Variância por condição | 92,7% | 71,7% e 78,1% | 0,753 |
| Rótulo incompleto | Empírico por condição | 91,1% | 68,4% e 76,6% | 0,701 |
| Mudança nas caudas | Variância por condição | 91,3% | 64,5% e 64,8% | 0,753 |
| Mudança nas caudas | Empírico por condição | 89,3% | 58,6% e 60,2% | 0,701 |

Cada linha de 256 registros contém 2.045 alvos retidos, 152 na cauda
inferior e 128 na superior. Com 32 registros, a estratégia empírica por
condição retém 1.550 de 2.048 alvos e pode produzir cobertura abaixo de
90% nas caudas mesmo no cenário de rótulo suficiente. A redução de
largura no ensaio acompanha perdas de cobertura. A transportabilidade
dos resíduos e a existência de suporte para a condição do alvo continuam
requisitos para uma aplicação, com abstenção diante de incompatibilidade.
O resultado do ensaio anterior com limite de variância permaneceu
idêntico byte a byte.

```bash
OPENBLAS_NUM_THREADS=1 python3 scripts/compare_multimethod_calibration.py --reference-target-quality-empirical --output /tmp/hirs-intervalos-empiricos.json
```

### Auditoria pareada de mudança na variância dos erros

Com duas cargas conhecidas, o contraste entre os métodos divididos
por suas cargas elimina o fator comum. Um segundo contraste compara a
estimativa linear com uma referência externa pareada. O ensaio usa
calibração, auditoria e alvo em fluxos independentes, repetidos em
sementes de desenvolvimento e validação disjuntas. Cada contraste tem
teste F unilateral de aumento de variância a 2,5%. A regra conjunta
se abstém se algum teste ultrapassar o limite. O controle familiar de
5% usa Bonferroni sob as hipóteses gaussianas do ensaio.

Os braços perturbados recebem o mesmo acréscimo no erro da estimativa.
A perturbação afeta um método, acompanha as cargas nos dois métodos ou
acompanha também a referência. Na direção das cargas, o erro é invisível
no contraste entre métodos porque se cancela. Quando também atinge a
referência, o segundo contraste igualmente perde capacidade de detecção.
As igualdades algébricas foram verificadas no código.

| Condição na validação com 128 pares | Rejeições entre métodos | Rejeições pela referência | Rejeições conjuntas em 2.048 |
| --- | ---: | ---: | ---: |
| Compatível | 42 | 59 | 99 |
| Aumento em um método | 2.025 | 1.848 | 2.043 |
| Aumento compartilhado | 42 | 1.848 | 1.853 |
| Aumento compartilhado com a referência | 42 | 59 | 99 |

Antes da seleção, a cobertura caiu de 90,1% no controle a 70,9% nos
três braços perturbados, com a mesma largura média de 0,709. A RMSE
subiu de 0,213 a 0,327. O aumento compartilhado inclusive pela referência
preservou o padrão de rejeição do controle e a cobertura dos 1.949
alvos retidos ficou em 71,0%. Na condição específica de um método,
restaram cinco alvos, quantidade insuficiente para interpretar cobertura
pós-seleção. O ensaio usa cargas e variâncias conhecidas pelo desenho
e deixa em aberto o comportamento sob cargas incertas ou erros não
gaussianos. Concordância e aceitação da auditoria não demonstram
independência da referência. A aplicação individual segue sujeita a
abstenção quando faltar suporte independente.

```bash
OPENBLAS_NUM_THREADS=1 python3 scripts/compare_multimethod_calibration.py --paired-variance-shifts --output /tmp/hirs-contrastes-variancia.json
```

### Sensibilidade da auditoria de dispersão a caudas pesadas

O ensaio compara a razão F nominal, a mesma razão com limiares
estimados somente em desenvolvimento e a comparação unilateral por
postos dos resíduos absolutos em torno do centro conhecido no desenho.
O último critério detecta mudanças na distribuição da magnitude dos
resíduos. Os dois contrastes mantêm 2,5% de nível nominal cada.
As simulações usam 16, 64 e 128 pares, com sementes disjuntas para
desenvolvimento e validação. Um fator de escala por observação gera
erros t com três graus de liberdade e preserva suas variâncias
marginais. A escala compartilhada entre métodos e referência pode
induzir dependência entre magnitudes mesmo quando os erros têm
covariância zero. A perturbação extra mantém o mesmo desvio projetado
entre os braços.

| Condição na validação com 128 pares | F nominal | Razão calibrada no desenvolvimento | Postos absolutos |
| --- | ---: | ---: | ---: |
| Gaussiana compatível | 108/2.048 | 91/2.048 | 101/2.048 |
| Gaussiana com aumento comum aos métodos | 1.841/2.048 | 1.848/2.048 | 1.468/2.048 |
| t compatível | 743/2.048 | 98/2.048 | 106/2.048 |
| t com aumento comum aos métodos | 1.671/2.048 | 251/2.048 | 2.019/2.048 |

Os postos rejeitaram 5,2% dos braços t compatíveis, contra 36,3% do
F usual. Com 16 pares, os postos detectaram 611 de 2.048 aumentos
comuns nessa condição, o que evidencia a dependência do tamanho da
auditoria. Sob erros gaussianos, a razão de variâncias detectou mais
aumentos comuns do que os postos. O limiar da razão calibrada depende
da distribuição observada no desenvolvimento.

Quando o acréscimo também atinge a referência na mesma direção, os
três critérios reproduzem exatamente as rejeições do braço compatível.
Sob caudas pesadas, os postos retiveram 1.942 alvos, com cobertura
marginal de 74,8% e cobertura de 66,4% na cauda superior. A largura
média foi 0,709 e a RMSE retida foi 0,329. O centro e as cargas são
conhecidos na simulação. A experiência preserva a abstenção sem
referência independente e deixa em aberto centros e cargas
estimados.
[Implementação SciPy de Mann–Whitney](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.mannwhitneyu.html)

```bash
OPENBLAS_NUM_THREADS=1 python3 scripts/compare_multimethod_calibration.py --paired-variance-robustness --output /tmp/hirs-contrastes-robustos.json
```

### Localização e dispersão com centros estimados

Cada réplica usa 32 pares separados para estimar, pela mediana, o centro
dos dois contrastes. Os pares de calibração ficam fora da amostra de
comparação. O ensaio usa seis sementes novas, duas de desenvolvimento e
quatro de validação. Compara perturbação de dispersão e deslocamento fixo
de 0,26 na projeção, com uma referência independente ou sujeita ao mesmo
erro. As cargas e a largura nominal do intervalo do alvo permanecem as
da simulação anterior.

Além dos postos absolutos em torno do centro estimado, o ensaio usa
Fligner–Killeen com centragem por mediana em cada grupo e uma regra
conjunta. A regra conjunta combina postos dos valores brutos e
Fligner–Killeen, com 1,25% de nível nominal por teste para os dois
contrastes. A interpretação do teste de postos brutos como deslocamento
é específica das condições simuladas com a mesma forma de distribuição.

| Condição com 128 pares e caudas t, em 2.048 réplicas | Postos com centro estimado | Fligner–Killeen | Regra conjunta |
| --- | ---: | ---: | ---: |
| Compatível | 96 | 93 | 87 |
| Aumento de dispersão comum aos métodos | 2.005 | 1.979 | 1.914 |
| Deslocamento comum aos métodos | 2.000 | 93 | 2.048 |
| Deslocamento comum também à referência | 96 | 93 | 87 |

Os postos absolutos em torno de um centro comum responderam ao
deslocamento mesmo com dispersão constante. A centragem por grupo
preservou exatamente as rejeições do controle sob deslocamento puro.
Na condição gaussiana com aumento de dispersão comum, Fligner–Killeen
detectou 1.541 de 2.048 casos. A regra conjunta detectou 1.354, com nível
por teste menor. A utilidade depende da forma do erro, do tamanho da
auditoria e do tipo de falha.

Quando a referência recebeu o mesmo deslocamento, a regra conjunta
reteve 1.961 alvos sob caudas t, com cobertura marginal de 73,7%,
cobertura de 67,0% na cauda inferior e viés de 0,264. A largura média
ficou em 0,709. Sob erros gaussianos, a cobertura marginal retida nessa
condição ficou em 66,3%. As rejeições dos contrastes foram iguais às do
controle em todos os tamanhos de amostra. A abstenção continua necessária
quando não houver informação independente sobre o viés compartilhado.
[Implementação SciPy de Fligner–Killeen](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.fligner.html)

```bash
OPENBLAS_NUM_THREADS=1 python3 scripts/compare_multimethod_calibration.py --paired-location-and-scale --output /tmp/hirs-localizacao-dispersao.json
```

### Cobertura após seleção em misturas sintéticas de cenários

A simulação de localização e dispersão acima usa amostras de auditoria e
alvo separadas dentro de cada cenário. Quando o tipo de perturbação é
fixo, selecionar alvos pela auditoria não corrige o erro gerado no alvo.
Em uma mistura, a auditoria pode alterar a proporção dos cenários
representados depois da seleção. Essa mudança de composição é uma
explicação distinta para a cobertura observada entre os alvos retidos.

O cálculo reaproveita as contagens de validação e a regra conjunta
predefinida. Para um cenário com peso (w_s), (n_s) alvos antes da
seleção, (a_s) admitidos e (c_s) admitidos cujos intervalos cobrem
o alvo, a cobertura após seleção é
(sum_s w_s c_s/n_s mathbin{/} sum_s w_s a_s/n_s).
O mesmo cálculo é feito dentro de cada estrato. Largura, viés e erro
quadrático são ponderados pela massa admitida. Sem alvos admitidos, a
cobertura permanece indeterminada.

As proporções de 10%, 30% e 50% são hipóteses sintéticas de sensibilidade.
Em 128 pares com 30% de perturbação de localização, os resultados
marginais foram os seguintes.

| Erro gerador | O deslocamento atinge a referência? | Admitidos | Cobertura entre admitidos | Cenário perturbado entre admitidos |
| --- | --- | ---: | ---: | ---: |
| Gaussiano | Não | 66,6% | 88,8% | 0,0% |
| Gaussiano | Sim | 95,2% | 82,1% | 30,0% |
| t com três graus de liberdade | Não | 67,0% | 93,1% | 0,0% |
| t com três graus de liberdade | Sim | 95,8% | 87,3% | 30,0% |

A largura média foi 0,709 nos quatro casos. Para a cauda inferior t,
a cobertura entre admitidos passou de 93,4% com referência independente
a 85,5% quando a mesma perturbação atingiu a referência. Com aumento de
dispersão e referência independente, as rejeições foram menos seletivas
sob erros gaussianos e 13,2% dos alvos retidos ainda provinham do
cenário perturbado. Os resultados são reponderações das mesmas simulações,
sem novas amostras independentes, estimativas de prevalência real ou
calibração para uso pessoal. Sem informação que justifique a
independência da referência, o critério de abstenção permanece vigente.

```bash
OPENBLAS_NUM_THREADS=1 python3 scripts/compare_multimethod_calibration.py --paired-location-and-scale --output /tmp/hirs-localizacao-dispersao.json
python3 scripts/compare_multimethod_calibration.py --paired-audit-mixtures /tmp/hirs-localizacao-dispersao.json --output /tmp/hirs-misturas.json
```

### Viabilidade conjunta de cobertura e retenção

Usamos a mesma proporção sintética de perturbação no marginal e nas duas
caudas. Em cada estrato, a massa admitida `A(p)` e a massa admitida com
cobertura `C(p)` são afins na proporção `p`. Para uma retenção mínima
`r`, intersectamos em `[0,1]` as condições `A(p) ≥ r` e
`C(p) − 0,90 A(p) ≥ 0` dos três estratos. O cálculo usa as contagens
inteiras e aritmética racional. Um conjunto vazio indica incompatibilidade
dos critérios nas contagens observadas.

Dos 24 braços por piso de retenção, 12 admitiram alguma proporção com
piso de 60%, 12 com piso de 80% e quatro com piso de 95%. Em 128 pares sob
erro t com três graus de liberdade e piso de 80%, o deslocamento com
referência independente admitiu frações de 0 a 39/265 (14,72%). Quando o
deslocamento atingiu também a referência, o intervalo foi de 0 a 9/70
(12,86%). A largura média marginal foi 0,709 nesses extremos. Com piso
de 95%, ambos os braços ficaram sem proporção admissível.

Uma verificação independente por programação linear, com duas massas de
mistura, reproduziu os limites dos 72 casos. A comparação usou o mesmo
JSON da simulação e manteve a saída original de misturas byte a byte.
A fronteira é condicional aos cenários e às contagens finitas. Os três
pisos representam análises de sensibilidade, e o critério de abstenção
permanece aplicável a referências de independência desconhecida.

```bash
python3 scripts/compare_multimethod_calibration.py --paired-audit-frontier /tmp/hirs-localizacao-dispersao.json --output /tmp/hirs-fronteira.json
```

### Incerteza Monte Carlo da fronteira

Reutilizamos as contagens da fase de validação. Para cada braço e
estrato, calculamos limites unilaterais, inferior e superior para a
retenção `A` e inferior para `K`, a cobertura entre admitidos. Condicionar
ao número admitido permite usar limites binomiais para `K`. As 432
comparações incluem todos os braços e estratos. A correção de Bonferroni
preserva a cobertura simultânea nominal de 95% mesmo com o pareamento
entre braços e a sobreposição entre o marginal e as caudas. A garantia se
refere a repetições independentes do simulador nas condições fixadas.

O limite inferior para o excedente de cobertura é o menor produto
`A(K − 0,90)` no retângulo dos limites. Usamos a menor retenção se o
excedente for positivo e a maior se for negativo. As misturas admissíveis
satisfazem simultaneamente a retenção escolhida e excedente não negativo
no marginal e nas caudas. A análise mantém as mesmas condições e os
limites de abstenção anteriores.

As estimativas pontuais admitiram 12, 12 e quatro dos 24 braços nos pisos
de retenção de 60%, 80% e 95%. Com os limites simultâneos, nenhum braço
admitiu uma fração certificada. O resultado descreve a força da evidência
sob esse método conservador e essa quantidade de repetições. As caudas
têm menos alvos e a auditoria ainda se abstém de recomendar transferência.
Uma inversão numérica da distribuição binomial, seguida de programação
linear, reproduziu a classificação dos 72 resultados. O SHA-256 do JSON
de saída foi `31b1961810446587f5968c7fda64323e58fcb697b1379548b9357c55669756a3`.

```bash
python3 scripts/compare_multimethod_calibration.py --paired-audit-frontier-monte-carlo /tmp/hirs-localizacao-dispersao.json --output /tmp/hirs-fronteira-monte-carlo.json
```

### Planejamento da precisão Monte Carlo em um estrato fixo

Para um grupo de validação com `N` alvos independentes, seja `M` o
número admitido e `C` o número coberto entre os admitidos. Dados
parâmetros hipotéticos de retenção `r` e cobertura condicional `k`,
usamos `M ~ Bin(N, r)` e `C | M ~ Bin(M, k)`. O poder é a
probabilidade de os dois limites inferiores unilaterais atingirem
os pisos definidos. A função soma a distribuição de `M` acima do
primeiro limiar e a probabilidade condicional de superar o limiar
da cobertura, mantendo o denominador observado.

| Piso de retenção | Retenção suposta | Cobertura suposta | Primeiro N na grade com poder de 80%, dois limites | Primeiro N com o α por limite da família de 432 |
| --- | ---: | ---: | ---: | ---: |
| 60% | 63% | 93% | 4.096 | 8.192 |
| 80% | 83% | 93% | 2.048 | 4.096 |
| 95% | 98% | 93% | 1.024 | 2.048 |

A grade usa 128 a 8.192 repetições em um estrato. Com retenção e
cobertura verdadeiras apenas um ponto percentual acima de cada piso,
o desenho de dois limites atinge 80% na grade apenas com piso de
retenção de 95%. Com o ajuste de 432, nenhum desses três braços atinge
80% na grade. Se a cobertura verdadeira for exatamente 90%, a chance
de demonstrar os dois pisos permanece limitada pelo α individual.
Mais repetições reduzem o erro Monte Carlo e não corrigem subcobertura,
viés de transferência ou dependência entre alvos.

A tabela não estima amostra de participantes e não resolve a mistura
de braços. Ela avalia duas condições para um braço e um estrato
declarados antecipadamente. Usar o α da família de 432 apenas mostra
o custo do controle mais rigoroso para as mesmas duas condições.
A certificação de todos os braços e estratos exigiria um desenho
simultâneo próprio. A auditoria mantém a abstenção anterior.

```bash
python3 scripts/compare_multimethod_calibration.py --validation-count-planning --output /tmp/hirs-contagens-validacao.json
```
