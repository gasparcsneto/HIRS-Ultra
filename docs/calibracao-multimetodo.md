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
