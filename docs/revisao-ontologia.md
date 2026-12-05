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
