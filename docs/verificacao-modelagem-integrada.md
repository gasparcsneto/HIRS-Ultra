# Verificação da engenharia preventiva e modelagem integrada

## Modelagem

Cada uma das três condições usou seis sementes fixadas, com intervalos de
1, 2 e 3 unidades, dois métodos ancorados e observações ausentes. Houve
160 ocasiões de treino e 120 de avaliação temporal. A alteração das
observações futuras preservou as estimativas de taxa e o intervalo de
treino, e mudou a pontuação preditiva.

| Condição sintética | Apoio condicional | Abstenção |
| --- | ---: | --- |
| Taxas diferentes por contexto | 3/6 | 3/6 por ganho preditivo instável |
| Taxas constantes | 0/6 | 6/6 por ganho preditivo instável |
| Sem variação de contexto | 0/6 | 6/6 por suporte insuficiente |

Na condição contextual, as seis estimativas preservaram a ordenação
das taxas. O erro absoluto máximo do traço estimado foi 0,044 nas
unidades sintéticas. A metade dos casos contextuais sem ganho estável
justifica manter a abstenção. A sensibilidade varia a carga do segundo
método. A grade, as variâncias ancoradas e o intervalo condicional
limitam a inferência sobre parâmetros livres. A comparação não testa
uma população ou um participante. [Método](modelos-matematicos.md)

## Catálogo e operação

A triagem cruzou 100 selecionados do Open Test Archive com a resposta
DataCite, em um inventário total de 135 registros de descoberta que
inclui famílias, versões e sobreposições. O Atlas 0.7.0 contém 50
macrodomínios, 5 subdomínios, 18 construtos, 13 facetas, 2 nuances e
2 indicadores. A expansão usa conceitos e relações vinculados a fonte.
A redundância conceitual ainda exige revisão humana. Nenhum dos nove
dossiês SIRE autoriza aplicação. O PDF oficial e os métodos de Pinto et al.
identificam a edição de Boian, Soares e Lima (2009). A coleta online
de Pinto et al. incluiu 813 adultos voluntários. O estudo sustenta
dois fatores nessa amostra. Gouveia et al. apresentam uma estrutura
de três fatores em amostras universitárias. Reprodução em software,
equivalência digital para o HIRS e situação regulatória permanecem
em revisão. [Documento da edição](https://spl.stanford.edu/sites/g/files/sbiybj19321/files/media/file/portuguese_brazilian.pdf) · [Pinto et al.](https://doi.org/10.47626/2237-6089-2020-0015) · [Gouveia et al.](https://doi.org/10.1590/1413-82712018230306)

O ASIE individual usa contagens locais com consentimento ativo.
A recusa anterior ao agendamento permanece na tela. A interrupção de
uma sessão e a recusa de uma avaliação planejada persistem no
histórico. O DPE registra blocos de texto, sem armazenar o conteúdo.
A importação de resultados externos valida o lote inteiro antes de
gravar, preservando a proveniência declarada e sem reproduzir itens.

A auditoria do npm retornou zero vulnerabilidades nas dependências
consultadas. O cargo-audit examinou 159 dependências com a base local de
avisos e sinalizou `paste 1.0.15` como descontinuado, sem upgrade
corretivo disponível. [RUSTSEC-2024-0436](https://rustsec.org/advisories/RUSTSEC-2024-0436)

## Identificabilidade de localização e pareamento temporal

Considere a observação de método `m` como
`y[m,t] = a[m] + T + lambda[m] * S[t] + e[m,t]`, com traço
constante `T`, estado transitório `S[t]` e intercepto `a[m]`.
O deslocamento `T + c` e `a[m] - c`, incluindo o deslocamento
coerente do centro a priori de `T`, preserva a verossimilhança
preditiva. Ancorar a escala em uma carga resolve uma restrição
diferente. O novo ensaio repete essa transformação em três
sementes, acompanha a diferença máxima de log-densidade em treino
e teste temporal e tabula os pares de métodos por contexto e
intervalo. A decisão é abstenção sobre a localização do traço
sem uma âncora documentada. As checagens anteriores de priors,
missingness, pareamento, estabilidade e desempenho das referências
permanecem no relatório.

Nas sementes 31, 56 e 84, com deslocamento de 0,8, a diferença
máxima foi de aproximadamente 1,33 × 10⁻¹⁴ no período reservado.
O resultado preserva as previsões dentro da precisão numérica
e reproduz a falta de identificação separada dos interceptos e
da localização do traço.

## Contrastes de identificação no bloco de medição

O ensaio preserva o modelo dinâmico anterior e isola um bloco
gaussiano de dois métodos para comparar restrições. As duas
linhas de desenho são (1, 1, 0) e (1, 0, 1). Nos três cenários
com suporte completo, a verossimilhança sem restrições tem posto
2 para três parâmetros. Fixar o primeiro intercepto em zero ou
centrar os interceptos resolve a simetria por convenção. Os dois
ajustes têm parâmetros absolutos distintos e as mesmas previsões
no período reservado. A penalização quadrática aumenta a
curvatura do ajuste e conserva o posto 2 da verossimilhança.

A calibração externa simulada acrescenta 24 observações
independentes de um intercepto e eleva o posto a 3. Nos
três cenários pareados de suporte baixo, apenas uma observação
do segundo método entra no treino. O posto permanece 3 e a
curvatura prática mínima fica abaixo do limiar operacional 12.
O relatório conserva a abstenção para localização absoluta.
Mostra espectro de verossimilhança, erro de recuperação e RMSE
por método no período reservado. Um teste separado de escala
compara `lambda * fator` e `(lambda / c) * (c * fator)`, que
preservam invariância dentro da precisão numérica.

Esses resultados se referem ao bloco de medição simulado, com
variâncias conhecidas e uma calibração cuja fonte é independente
por desenho. A identificação prática em outros modelos depende
do suporte, da parametrização, das cargas, do contexto e da
realização das âncoras. Hierarquias, escores individuais e
validade psicológica exigem evidências adicionais.

A referência independente NumPy 2.3.5 reconstruiu as matrizes
a partir do suporte, das médias de treino e da calibração
simulada. A diferença máxima dos coeficientes foi de
2,05 × 10⁻¹⁴ e a dos autovalores foi de 1,26 × 10⁻¹².
O menor autovalor com calibração foi 35,90 com suporte
completo e 1,75 quando o segundo método tinha uma observação.
O maior erro absoluto de recuperação do traço entre as três
sementes com suporte completo foi 0,232 na escala simulada.
