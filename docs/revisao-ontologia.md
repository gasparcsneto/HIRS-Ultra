# Revisão e importação da ontologia

O catálogo JSON público mantém a edição, a versão de cada nó, a origem e
as relações tipadas. A edição 0.5.0 acrescenta uma família de qualidade
de vida do WHOQOL ao Atlas, preserva os 50 macrodomínios e torna a
cobertura por macrodomínio mensurável. O SIRE associa os domínios propostos
ao instrumento candidato. O manual e a família representam uma fonte de
curadoria. A classificação continua candidata. [Manual WHOQOL](https://iris.who.int/bitstream/handle/10665/66584/WHO_MSD_MSB_00.2b.pdf)

Prepare uma proposta pública em JSON fora do checkout. Preserve os
registros publicados e incremente a edição. Para alterar um conceito,
adicione a nova versão e conserve a anterior. Use o ambiente Python
dos testes para executar:

```sh
python3 scripts/review_ontology.py /pasta/privada/proposta.json
python3 scripts/review_ontology.py /pasta/privada/proposta.json --apply-review SHA256_DA_REVISAO
```

A primeira etapa valida o esquema, integridade de referências,
preservação do histórico, ciclos e rótulos normalizados repetidos no mesmo
contexto hierárquico. A saída traz cobertura estrutural dos 50
macrodomínios e um SHA256 para revisão humana do par base/proposta.
Na segunda etapa, o SHA256 é comparado novamente e a instalação do JSON
é atômica. Revise o diff e abra PR antes de publicar. O serviço recompila
o catálogo ao incorporar o código. O relatório de cobertura conta
descendentes vinculados e não certifica validade do construto.

Redundâncias semânticas com rótulos diferentes exigem curadoria
especializada e fonte. As metas de 300+ subdomínios, 2.000+
características candidatas, 10.000+ indicadores e 400+ instrumentos
continuam como metas de engenharia.

Para propor um lote aditivo, use um objeto com `base_release`, `release`
e as três listas `sources`, `nodes` e `relations`. Use o mesmo comando com
`--batch`. A validação expande o lote sobre a edição declarada e aplica
as mesmas verificações e o mesmo SHA256 do catálogo completo. A promoção
com `--apply-review` continua condicionada ao par base/proposta conferido.

A edição 0.10.0 inclui quatro nós candidatos do domínio de ativação
e regulação do RDoC vinculados a Sono e repouso. O lote acrescenta
um subdomínio e três construtos. A revisão encontrou os três
construtos de ameaça do RDoC já cadastrados e preservou seus
identificadores. O vínculo do Atlas define a navegação de pesquisa.
A mensuração dos construtos requer métodos e evidência próprios.
[NIMH · definições dos domínios e construtos do RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs#regulatory)

A edição 0.11.0 adiciona 45 nós candidatos em percepção, comunicação
social, memória, processamento, motivação, sono, participação social,
atividade física, alimentação e suporte interpessoal. O lote inclui
nove subdomínios, 34 construtos e facetas e dois indicadores. A cobertura
publicada chega a **50 macrodomínios, 54 subdomínios, 302 características
e 12 indicadores candidatos**. As três modalidades restantes da
rubrica perceptiva do RDoC foram detalhadas como candidatas. Esse
desdobramento não demonstra independência psicométrica. A janela do
indicador de comparação visual pertence à edição citada no manual.
[RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs) · [NIH Toolbox](https://nihtoolbox.org/domain/cognition/) · [HealthMeasures](https://healthmeasures.net/promis-basics/promis-domains/) · [PhenX](https://phenxtoolkit.org/protocols)

A edição 0.12.0 acrescenta dois subdomínios e sete características
candidatas de educação e trabalho do capítulo d8 da CIF. Os
indicadores novos são diferenças de latência nos protocolos Stroop
e Flanker. Eles permanecem vinculados aos protocolos e ao contexto
de observação. O lote preserva as edições anteriores e eleva o Atlas
a **50 macrodomínios, 56 subdomínios, 309 características e 14
indicadores candidatos**. A verificação estrutural do lote retornou
11 novas revisões e nenhuma nova sobreposição declarada. As metas
intermediárias de 100 subdomínios, 500 características, 1.000
indicadores e 200 instrumentos distintos continuam abertas.
[CIF](https://iris.who.int/bitstream/handle/10665/42407/9241545429-eng.pdf) · [Stroop](https://www.psytoolkit.org/experiment-library/stroop.html) · [Flanker](https://www.psytoolkit.org/experiment-library/flanker.html)

A edição 0.13.0 adiciona **uma faceta e quatro indicadores**. A
operacionalização inclui ordenação de listas, pares adjacentes
lembrados, associações símbolo–dígito corretas em janela definida
e contraste de latência por compatibilidade no protocolo Simon.
As fontes mantêm distintos os métodos, condições, unidades e edições.
A revisão incremental conferiu cinco nós e nenhuma sobreposição
nova. O Atlas chega a **50 macrodomínios, 56 subdomínios,
310 características e 18 indicadores candidatos**.
[NIH Toolbox—List Sorting](https://pmc.ncbi.nlm.nih.gov/articles/PMC4426848/) · [Memória de sequências](https://pmc.ncbi.nlm.nih.gov/articles/PMC3950959/) · [Símbolo–dígito](https://nihtoolbox.org/test/oral-symbol-digit-test/) · [PsyToolkit Simon](https://www.psytoolkit.org/experiment-library/simon.html)


## Lote 0.14.0

A ficha do lote acrescenta 182 nós candidatos. O Atlas chega a
**50 macrodomínios, 97 subdomínios, 429 características e 40
indicadores candidatos**. São 41 novos subdomínios, 100 construtos,
19 facetas e 22 indicadores. A revisão declarou 17 vínculos de
sobreposição. A CIF dá suporte à cobertura de atividades,
participação e ambiente. O ATQ amplia temperamento, o RDoC amplia
memória, afiliação e hábitos e o ATUS informa a estrutura de
diário por episódio. Os componentes do A-DMC, o MFQ-2 e o
quadro PISA ampliam decisão, juízo moral e criatividade.
[CIF 2.1a](https://www.who.int/docs/default-source/classification/icf/icfchecklist.pdf) · [ATQ](https://doi.org/10.1016/j.jrp.2006.11.002) · [RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs) · [ATUS](https://www.bls.gov/tus/atususersguide.pdf) · [A-DMC](https://doi.org/10.1037/0022-3514.92.5.938) · [MFQ-2](https://doi.org/10.1037/pspp0000470) · [PISA](https://www.oecd.org/en/publications/pisa-2022-assessment-and-analytical-framework_dfe0bf9c-en/full-report/component-5.html)

Os indicadores são propostas observáveis com procedimento de registro
e preservam o contexto do episódio. Incluem medidas descritivas de
duração e ambiente, registro prospectivo de confiança e comparação
entre duas versões de um artefato. Sobreposição exige revisão
conceitual antes de qualquer equivalência. A aquisição usa metadados,
códigos e definições em redação própria. As dimensões do MFQ-2
têm correspondência com o estudo original e a curadoria registra
resultados estruturais divergentes na replicação. Indicadores locais
continuam sujeitos a verificação de repetibilidade e adequação.
[Replicação independente do MFQ-2](https://doi.org/10.1016/j.paid.2023.112339)

Para reproduzir o lote a partir da edição 0.13.0, use o catálogo de
base em arquivo separado e confira o JSON e o digest da revisão.

```sh
git show 1cdf05989b850f026b6f5b5b99248e6b031deb47:catalog/ontology.json > /tmp/hirs-ontology-0.13.0.json
python3 scripts/acquire_ontology.py --base /tmp/hirs-ontology-0.13.0.json   --descriptors catalog/sources/hio-funcionalidade.tsv   --sources catalog/sources/hio-funcionalidade-fontes.json --release 0.14.0
python3 scripts/review_ontology.py catalog/ontology-functioning-batch.json   --base /tmp/hirs-ontology-0.13.0.json --batch
```

O SHA256 do par base e proposta é
`0aa5715053b62d3e45b24d8e246c11f7bd71d492506557e64cd6422322e4d8af`.
O teste recompõe o lote integral e recusa identificador repetido ou
indicador sem descrição operacional. Os marcos de 100, 500 e 1.000
ainda estão abertos. Têm prioridade a operacionalização e o equilíbrio
em inteligência, neuropsicologia, motivação, identidade e valores.
