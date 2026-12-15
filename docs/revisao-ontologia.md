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

## Lote 0.15.0 e guias de observação

O Atlas tem **50 macrodomínios, 135 subdomínios, 603 características
e 75 indicadores candidatos**. A expansão adiciona 38 subdomínios,
110 construtos, 64 facetas e 35 indicadores. O lote distingue as
facetas e rótulos provisórios do AB5C, os cinco domínios e 15 facetas
do BFI-2 e a taxonomia CHC do guia de 2014. A curadoria mantém as
distinções entre as versões CHC de longa duração e os agrupamentos
existentes no Atlas. RDoC, COM-B, Schwartz, Gross, Reese, Little,
Brief COPE e Frederick ampliam a cobertura de afeto, cognição,
valores, identidade, enfrentamento, motivação e decisão. Os rótulos
e definições não incluem itens de avaliação.
[AB5C](https://ipip.ori.org/newAB5CTable.htm) · [BFI-2](https://doi.org/10.1037/pspp0000096) · [CHC](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf) · [RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs) · [Schwartz](https://doi.org/10.1037/a0029393) · [Gross](https://pubmed.ncbi.nlm.nih.gov/25581242/) · [Reese](https://pubmed.ncbi.nlm.nih.gov/22754399/) · [COM-B](https://doi.org/10.1186/1748-5908-6-42)

Cada indicador novo tem operação, método proposto, contexto, janela
de observação e limitação. Exemplos incluem tempo e lugar em relatos
pessoais, proporções de acerto e falsos reconhecimentos em material
visual próprio, e comparação entre uma previsão e um resultado em
unidades iguais. A indicação de um método descreve como coletar o
observável. O uso para investigar traços depende de um desenho de
medida e das evidências que o sustentam.

O HIIE mostra a definição, relações vigentes, fontes, guias,
instrumentos candidatos e protocolos aplicáveis de cada nó
investigável. Características sem um indicador diretamente vinculado
mostram a lacuna. O ASIE inclui indicadores candidatos na resposta
do planejamento por característica. A estatística de cobertura do
HMAA conta separadamente indicadores com vínculos no escopo. Cada
vínculo conserva o método e contexto declarado do registro.
[HMAA](hmaa.md) · [Integração](integracao-identidade.md)

O próximo marco é 150 subdomínios, 750 características e 250
indicadores candidatos. Faltam respectivamente 15, 147 e 175 para
o marco atual. Prioridade de curadoria é aumentar a cobertura de
domínios pouco representados e definir métodos operacionais onde
faltam. Os 603 registros disponíveis incluem construtos, facetas e
nuances candidatos. A classificação e sobreposição editoriais exigem
revisão antes de inferir equivalência.

```sh
git show a7612e250759df0d229ca800cbe3f301fd59f680:catalog/ontology.json > /tmp/hirs-ontology-0.14.0.json
python3 scripts/acquire_ontology.py --base /tmp/hirs-ontology-0.14.0.json \
  --descriptors catalog/sources/hio-operacionalizacao.tsv \
  --sources catalog/sources/hio-operacionalizacao-fontes.json --release 0.15.0
python3 scripts/review_ontology.py catalog/ontology-observation-batch.json \
  --base /tmp/hirs-ontology-0.14.0.json --batch
```

O SHA256 do par base e proposta é
`b6d09a2ef1741937f18a7c5f89d3aca2ac1cce2c91e6dc1f473505ee873a3f3b`.
Os testes recompõem ambos os lotes e verificam os 35 guias e o
vínculo indicador–escopo na biblioteca de protocolos.

## Atlas 0.16.0 e indicadores de uso do tempo

| Unidade do catálogo | 0.15.0 | 0.16.0 | Meta final |
| --- | ---: | ---: | ---: |
| Macrodomínios | 50 | 50 | 50 |
| Subdomínios | 135 | 152 | 300+ |
| Características candidatas | 603 | 826 | 2.000+ |
| Indicadores candidatos | 75 | 283 | 10.000+ |

O lote alcança os marcos intermediários de 150, 750 e 250. Ele
adiciona 17 subdomínios e 208 classes de atividades principais
extraídas do léxico ATUS 2024, além de 15 descritores funcionais
da CIF. As classes entram como facetas descritivas de uso do tempo.
Elas cobrem trabalho, educação, lazer, participação cívica,
autocuidado, comunicação, alimentação, cuidado de outras pessoas
e outros domínios de atividade. Os descritores da CIF ampliam
a cobertura de sono, atenção, memória, emoção, linguagem e
funcionamento sensorial e motor. As quatro sobreposições explícitas
entre CIF e RDoC são propostas de curadoria.
[Léxico ATUS 2024](https://www.bls.gov/tus/lexicons/lexiconnoex2024.pdf) · [Variáveis ATUS](https://www.bls.gov/tus/other-documentation/howto.htm) · [CIF, lista de verificação 2.1a](https://www.who.int/docs/default-source/classification/icf/icfchecklist.pdf)

O acréscimo dos 208 indicadores compartilha uma operação de medida.
Cada um agrega a variável de duração dos episódios principais
(`TUACTDUR24`) para um código distinto. A receita local usa janelas
contíguas de 1.440 minutos. Um zero significa ausência da categoria
em um diário completo. Lacunas, sobreposição ou códigos
indeterminados impedem a totalização. O marcador `outra` representa
um episódio classificado fora da seleção. As contagens não
estabelecem dimensionalidade, intensidade psicológica, diagnóstico,
adequação cultural da classificação ou normas brasileiras.
A ATUS concentra o crescimento desta edição. A cobertura de
construtos psicológicos permanece desigual entre os 50 domínios.

A receita confere o digest de cada PDF, valida códigos na edição
fixada, exige proveniência e rejeita identificadores ou rótulos
redundantes. As traduções curtas dos rótulos e o mapeamento aos
macrodomínios são decisões editoriais do HIRS. O digest da revisão
é `4661cd3fddb04600c7777796bcbb939f3e8a29cc6fbfae383bd0eb214426de82`.

```sh
git show b279753d88188829d3af49fcd537ce2d4f171617:catalog/ontology.json > /tmp/hirs-ontology-0.15.0.json
python3 scripts/atus_ontology.py /tmp/hirs-ontology-0.15.0.json /pasta/atus-2024.pdf /pasta/cif.pdf > /tmp/hirs-ontology-0.16.0-batch.json
python3 scripts/review_ontology.py /tmp/hirs-ontology-0.16.0-batch.json --base /tmp/hirs-ontology-0.15.0.json --batch
```

## Atlas 0.17.0 e classificação científica transversal

| Catálogo | Atlas 0.16.0 | Atlas 0.17.0 | Próximo marco |
| --- | ---: | ---: | ---: |
| Macrodomínios | 50 | 50 | 50 |
| Subdomínios candidatos | 152 | 166 | 200 |
| Características candidatas | 826 | 889 | 1.200 |
| Indicadores candidatos | 283 | 294 | 500 |
| Identidades instrumentais documentadas | 65 | 99 | 150 |

O lote adiciona 14 subdomínios, 24 construtos, 39 facetas e 11
indicadores. As fontes sustentam a taxonomia psicobiológica do TCI,
as forças de caráter do VIA, os agrupamentos socioemocionais da
OCDE, a percepção social no RDoC, os estados de identidade de
Marcia, heurísticas de julgamento e critérios de produto criativo.
Os cruzamentos com Big Five, HEXACO, VIA, ATQ, CHC e TCI indicam
sobreposição candidata. Onde ela existe, a edição e o contexto do
modelo continuam disponíveis para revisão.
[TCI](https://pubmed.ncbi.nlm.nih.gov/8250684/) · [VIA](https://www.viacharacter.org/character-strengths) · [OCDE SSES](https://doi.org/10.1787/35ca7b7c-en) · [RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/rdoc-matrix) · [Marcia](https://doi.org/10.1037/h0023281) · [Heurísticas](https://doi.org/10.1126/science.185.4157.1124) · [Criatividade](https://doi.org/10.1080/10400419.2012.650092)

O tipo hierárquico da ontologia permanece estável. A nova
classificação transversal registra classe, revisão e fundamento.
Ela distingue traços candidatos, facetas, estados, capacidades,
preferências, crenças, comportamentos, atividades, contextos,
indicadores e condições funcionais. Classificações incertas
permanecem em revisão. As relações e as evidências têm classes
no grafo e os parâmetros permanecem artefatos de modelagem.
O Atlas mostra a contagem por macrodomínio e classe, a quantidade
operacionalizada por um indicador direto e o total global de
nós distintos. Os recortes por macrodomínio podem se sobrepor.
Os 208 registros de classes detalhadas da ATUS aparecem como
atividades, com os respectivos indicadores em classe separada.

A aquisição usa fichas versionadas de curadoria e valida
duplicidades, revisões e fontes por meio do fluxo existente.
A ontologia preserva ATUS, O*NET e CIF. Atenção, memória e
retomada de protocolos ganham indicadores operacionais específicos.
A ampliação de inteligência, neuropsicologia, emoções e valores
ainda tem cobertura desigual. As metas de longo prazo permanecem
300+ subdomínios, 2.000+ características, 10.000+ indicadores e
400+ instrumentos.

```sh
git show aa580e93f37485ee25614e9996eacac30d252475:catalog/ontology.json > /tmp/hirs-ontology-0.16.0.json
python3 scripts/classify_ontology.py /tmp/hirs-ontology-0.16.0.json catalog/sources/hio-equilibrio.tsv \
  --release 0.17.0 --sources catalog/sources/hio-equilibrio-fontes.json > /tmp/hirs-ontology-0.17.0-batch.json
python3 scripts/review_ontology.py /tmp/hirs-ontology-0.17.0-batch.json --base /tmp/hirs-ontology-0.16.0.json --batch
python3 scripts/classify_ontology.py catalog/ontology.json catalog/sources/hio-equilibrio.tsv
```

O digest da revisão da ontologia é
`8990244ede624a2f73486590ea7690c282cc1a1256da8319c867e92a7858f818`.

## Técnicas de mudança comportamental na BCTO

O Atlas 0.120.0 incorpora um recorte da Behaviour Change Technique
Ontology do Human Behaviour Change Project. A edição de origem é
v2026-11-10. A curadoria conferiu o Git blob
`299bd4e0cc736e64acc711c402ec044385f6a8cd` e o SHA-256
`764eec11410da13f3013678db201e7ebeb93367d5cb67a60cce04da822ded206`.
O arquivo declara o mesmo identificador de versão internamente. A
licença do repositório nesse tag é CC BY 4.0. As fichas em português
contêm seleção e adaptação descritiva próprias, com o IRI de cada
classe e de seu pai na fonte. [Artefato BCTO](https://github.com/HumanBehaviourChangeProject/ontologies/blob/v2026-11-10/BehaviourChangeTechniques/bcto.owl) · [Licença do tag](https://github.com/HumanBehaviourChangeProject/ontologies/blob/v2026-11-10/LICENSE) · [Marques et al., versão 2](https://doi.org/10.12688/wellcomeopenres.19363.2)

A seleção cobre seis agrupamentos e 40 classes de atividade de
intervenção nas áreas de metas, monitoramento, apoio e ambiente.
Essas classes aparecem como atividades na classificação transversal.
A pessoa pode consultar a distinção entre observar e registrar,
execução e desfecho, planejar e executar e combinar e fornecer apoio.
Os agrupamentos ligados aos macrodomínios do HIRS preservam a
hierarquia interna selecionada da BCTO. As ligações a referentes
próximos em outras taxonomias indicam sobreposição candidata.

As 14 fichas de indicadores são operacionalizações propostas pelo
HIRS. Cada ficha especifica uma condição de observação, janela e
limitação. O lote trata a técnica como contexto para descrever
registros ou atividades, sem autorizar prescrição de intervenções
ou aplicação instrumental. Eficácia, validade de medidas e
comparabilidade individual permanecem questões empíricas.
[Fichas de origem](../catalog/sources/hio-metodos-bcto-v20261110.tsv) ·
[Lote versionado](../catalog/ontology-bcto-methods-batch.json)

## Metas, motivação e ambiente social no BCIO

O Atlas 0.121.0 acrescenta três agrupamentos, 25 referentes e
11 indicadores candidatos a partir de um recorte da Mechanism of
Action Ontology do Human Behaviour Change Project. A versão
v2026-11-10 do arquivo tem Git blob
`994d0012e3020416fe17a8fb019ea5bf3e9bd7e3` e SHA-256
`61e53a6d3908cd16be20058cdfd2de2ac8785a89834cc2bbca1dddf889f1ab4e`.
As descrições em português são adaptações próprias sob atribuição
ao projeto, com os IRIs de origem e o vínculo ao agrupamento
referido. [Artefato da ontologia](https://github.com/HumanBehaviourChangeProject/ontologies/blob/v2026-11-10/MechanismOfAction/bcio_moa.owl) · [Licença CC BY 4.0](https://github.com/HumanBehaviourChangeProject/ontologies/blob/v2026-11-10/LICENSE)

A curadoria mantém metas atribuídas separadas de metas aceitas,
metas em busca ativa separadas das que ficam em segundo plano,
e motivações declaradas separadas do ambiente social. Os sistemas
sociais selecionados têm classificação de contexto. Os conceitos
de motivação automática e reflexiva e de regulação externa já
têm representantes no Atlas, que permanecem em uso. Esses termos
próximos do arquivo BCIO foram mantidos fora deste lote para evitar
duplicação antes de estudar suas correspondências.

As operacionalizações do HIRS especificam a fonte do relato, a
janela e os limites da observação. A classificação da fonte como
ontologia de mecanismos situa o trabalho científico de origem.
Uma relação do Atlas, um relato ou uma sequência temporal não
identifica o mecanismo responsável por uma mudança.
[Fichas de origem](../catalog/sources/hio-referentes-bcio-moa-v20261110.tsv) ·
[Lote versionado](../catalog/ontology-bcio-moa-referents-batch.json) ·
[Estudo de ligação entre técnicas e mecanismos](https://doi.org/10.12688/wellcomeopenres.23879.2)

## Unidades comportamentais de atenção e memória no RDoC

O Atlas 0.122.0 agrega sete facetas e sete indicadores candidatos
a partir das unidades Behavior de atenção, memória declarativa
e seleção, atualização, representação e manutenção de metas.
As definições e os procedimentos de registro são elaboração
do HIRS com vínculo às unidades de origem. A lista de exemplos
do NIMH contém métodos e tarefas. A disponibilidade da lista
não autoriza reproduzir instrumentos ou inferir capacidade a
partir de um único resultado.
[Atenção](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/attention#behavior_200) ·
[Memória declarativa](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/declarative-memory#behavior_205) ·
[Operações sobre metas](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/goal-selection-updating-representation-and-maintenance#behavior_282)

As fichas separam relato de lapso, resposta em blocos, propriedade
solicitada, familiaridade e recuperação de origem, exposições e
evocação, e ação concorrente sob meta vigente. A classificação
transversal distingue estado, comportamento e faceta.
[Fichas de origem](../catalog/sources/hio-observacoes-cognitivas-rdoc-behavior.tsv) ·
[Lote](../catalog/ontology-rdoc-cognitive-behavior-batch.json)

## Experiência afetiva e funcionamento mental no OBO

O Atlas 0.123.0 amplia seis agrupamentos, 36 referentes e 16
indicadores candidatos. As edições dos artefatos são MFOEM
2025-07-31 e MF 2025-07-08. As próprias publicações OWL declaram
CC BY 3.0, assim como o registro OBO. As fichas preservam os IRIs
e as relações de origem. Os rótulos e as descrições em português
são adaptações próprias com atribuição a Hastings e colaboradores.
A edição interna e o SHA-256 foram conferidos nos arquivos
obtidos pelos endereços de publicação abaixo.
[Emotion Ontology](https://purl.obolibrary.org/obo/mfoem.owl) ·
[Mental Functioning Ontology](https://purl.obolibrary.org/obo/mf.owl) ·
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

O recorte mantém experiências subjetivas e humor distintos de
comportamentos corporais ou vocais. A experiência consciente de
um estímulo fica separada das capacidades sensoriais e da medição
do estímulo. O domínio científico, o tipo de fonte, a janela e a
origem de cada observação acompanham o indicador. Inferências
clínicas e atribuição de emoções a partir de voz ou movimento
ficam fora do uso dessas fichas.
[Fichas de origem](../catalog/sources/hio-experiencia-afetiva-e-funcionamento-obo.tsv) ·
[Lote versionado](../catalog/ontology-obo-affect-and-experience-batch.json)

### Percepção visual e auditiva no RDoC

O lote Atlas 0.124.0 acrescenta oito facetas candidatas com classificação
transversal de comportamento e oito indicadores vinculados diretamente.
Os exemplos da unidade Behavior orientam as formulações autorais sob as
modalidades visual e auditiva já catalogadas. A captura de cada página,
sua âncora e o SHA-256 do HTML foram registrados no manifesto do lote.
O digest aplicado na base 0.123.0 foi
`e1d2e7c41d103a7c364b60d19820bcc778ec7929fc91c35432707adc7bf0f3fe`.

Os registros mantêm separadas apresentação, referência, resposta,
omissão, equipamento e condições de observação. Localização espacial
com uma fonte física e lateralização em canais são observações
com condições diferentes. Diferenças entre blocos ou estímulos podem
refletir dificuldade, ordem, familiaridade ou condições do equipamento.
[Percepção visual, Behavior](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/visual-perception#behavior_202) · [Percepção auditiva, Behavior](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/auditory-perception#behavior_203)

### Operacionalização de facetas do AB5C

A edição 0.125.0 acrescenta 18 indicadores candidatos para facetas
já catalogadas que careciam de operacionalização direta. A referência
AB5C é a tabela de escalas preliminares do IPIP. As operações são
formulações próprias de coleta descritiva. Conservam separadas escolha,
oportunidade, duração, autoria, interpretação e ausência de observação.
A associação a uma faceta indica a pergunta que motivou a proposta.
As escalas, seus itens e os escores continuam fora dos roteiros.

O lote aditivo foi revisado sobre a edição 0.124.0 com o digest
`ffc950b0554cae243f33f83c17705ee8b1d89971659b86938bb61d012f934dc1`.
A tabela de proveniência e o guia de cada indicador registram condições,
janela e limitações. [Fonte já catalogada no Atlas](https://ipip.ori.org/newAB5CTable.htm)

### Operações, comunicação e avaliação nas ontologias OBO

O Atlas 0.126.0 acrescenta dez agrupamentos, 42 características
candidatas e 26 indicadores propostos com base nas edições CC BY 3.0
já registradas da MF e da MFOEM. A folha de curadoria preserva a IRI,
a origem do vínculo e se a fonte fornecia definição textual. Quando
fornecia somente rótulo e posição, a ficha apresenta uma descrição
limitada ao que essa estrutura permite. Os grupos distribuem o recorte
entre operações cognitivas, resolução de problemas, música, linguagem,
comunicação e experiência afetiva.

As fichas distinguem comunicação em uma língua de sinais e gestos
não linguísticos. Capacidades musicais que dependem de execução e
coordenação ficam com classe transversal em revisão. As avaliações
de causalidade e intenção são crenças declaradas nas fichas. Os
registros corporais conservam suas condições, fonte e eventuais
lacunas e não identificam o estado emocional. O lote passou pela
revisão aditiva na base 0.125.0 com o digest
`70e6da61c16952ba9193db59f784d996f9393c72de22b15fa9a618ef82c3adba`.
[MF](https://purl.obolibrary.org/obo/mf.owl) · [MFOEM](https://purl.obolibrary.org/obo/mfoem.owl) · [Licença](https://creativecommons.org/licenses/by/3.0/)

### Domínios afetivos e motores no NIH Toolbox

A edição 0.127.0 preserva os quatro agrupamentos do domínio de emoções
publicados por Salsman e colaboradores e os cinco agrupamentos motores
descritos por Reuben e colaboradores. A curadoria conferiu os resumos
primários e os índices oficiais de classificação. A folha registra
o rótulo de origem. Os metadados dos artigos e índices sustentam a
curadoria taxonômica. Direitos, aplicação de formas e validade de
interpretações no HIRS permanecem como decisões por edição.
[Salsman e colaboradores](https://doi.org/10.1212/WNL.0b013e3182872e11) · [Reuben e colaboradores](https://doi.org/10.1212/WNL.0b013e3182872e01) · [Índice de emoções](https://nihtoolbox.org/domain/emotion/) · [Índice motor](https://nihtoolbox.org/domain/motor/)

O lote acrescenta nove subdomínios, 12 características candidatas e
17 indicadores próprios. Cinco relações registram sobreposição
candidata com classes já catalogadas da CIF ou de Ryff. Os indicadores
motores usam registros de atividades cotidianas que já ocorreram.
As relações não estabelecem equivalência de medidas. O digest do lote
aditivo sobre a edição 0.126.0 é
`35d99c835d304a97b7e8649a56b2aa8575c292efbb78c58e0d626f6e9739f256`.
[Ficha com proveniência](../catalog/sources/hio-dominios-afetivo-e-motor-nih-toolbox.tsv)

### Discriminação auditiva pareada

O Atlas 0.128.0 vincula a resposta a repetição ou mudança de altura
à discriminação auditiva pareada. A família igual/diferente consta
na seção Paradigms da fonte RDoC. A operação candidata é original e
conserva separada a tarefa de indicar a direção da mudança. A
aplicação documenta escolha e condições de apresentação, sem inferir
limiares ou capacidade auditiva clínica. O digest do lote sobre a
edição 0.127.0 é
`29e62ce84ff5304986d0d75954a7b300326b8610cd9dde3ea367307d737123d3`.
[Proveniência RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/auditory-perception#paradigm_203)

### Facetas e candidatos do SPI-27

O Atlas 0.129.0 completa a cobertura documental dos 27 rótulos da
Tabela 25 do manuscrito de Condon. O lote preserva as seis facetas já
catalogadas e acrescenta 21 registros candidatos. A folha conserva a
referência de cada fator, 19 operacionalizações próprias e dez relações
de sobreposição candidata. Sobreposição entre taxonomias mantém a
identidade de cada faceta e sua procedência. Os dois referentes de
posições sensíveis ficam catalogados sem indicador de coleta.

O recorte usa rótulos e descrições descritivas próprias. A versão
instrumental, os itens, as chaves de pontuação e as normas permanecem
fora dos roteiros. A captura do PDF tem SHA-256
`8f7a7a4fed3c1ede8c2daad73fa9ef4d51d95e7fb899d78e0b0914986544f5da`.
O digest do lote aditivo na base 0.128.0 é
`b289b515e155546a5c2589c35e1363ff015b0fb837d923ddaed55d4ef9fe782a`.
[Condon, preprint](https://doi.org/10.31234/osf.io/sc4p9) · [Documentação do projeto SAPA](https://www.sapa-project.org/research/SPI/)

### Previsões em sequências com frequência recorrente

O Atlas 0.130.0 liga o indicador de previsões e retornos em três
trechos ao referente já catalogado de aprendizagem probabilística.
A unidade Paradigms do RDoC registra métodos com retorno que varia
no tempo. A sequência de símbolos do HIRS é autoral e fornece
retornos programados independentes das respostas. O registro
separa a previsão da figura exibida, com omissões e condições da
execução. O digest da revisão aditiva na base 0.129.0 foi
`2ea4684aeb10ad3a5eca1306af246faf103125fdf383bc62e6ddc68daca94555`.
[Proveniência RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/probabilistic-and-reinforcement-learning#paradigm_474)

### Atlas 0.131.0. Crenças sobre capacidade, consequência e plausibilidade

O segundo recorte da ontologia BCIO de mecanismos de ação usa a mesma edição
2026-11-10 sob CC BY 4.0. A [folha de curadoria](../catalog/sources/hio-crencas-de-consequencia-e-capacidade-bcio.tsv)
retém as IRIs e a filiação primária. Os três agrupamentos vertem a distinção
entre o desfecho esperado de uma ação, a plausibilidade que lhe é atribuída
e a crença na capacidade de executar a ação. Os 13 descritores são crenças
candidatas. O vínculo de sobreposição com conceitos do HIRS permanece em
revisão e não implica equivalência.

Nove indicadores originais registram crenças em situações voluntárias de baixo
risco. Eles separam o conteúdo da expectativa, sua plausibilidade verbal, seu
horizonte temporal e a capacidade declarada. Quatro características sobre consequências
de saúde e finanças permanecem apenas catalogadas. Os roteiros usam relatos
ou cenários fictícios, preservam a natureza da fonte da expectativa e dispensam
intervenções, dados sensíveis e registros de terceiros. A declaração de
plausibilidade não constitui probabilidade calibrada.

### Atlas 0.132.0. Comparação de sequências de formas

O indicador descreve julgamentos de correspondência após codificação serial,
com extensão e tipo de alteração programados. A unidade [Paradigms do RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/limited-capacity#paradigm_314)
documenta detecção de mudanças e codificação de sequências. Estímulos e
procedimento foram construídos para o HIRS. O contraste admite efeitos de
exposição, visão e familiaridade e não oferece medida validada de memória.

### Atlas 0.133.0. Facetas AB5C em episódios delimitados

O recorte usa a edição preliminar do AB5C já registrada como fonte. A
[folha de curadoria](../catalog/sources/hio-indicadores-observacionais-em-facetas-ab5c.tsv)
liga 14 registros observáveis inéditos a facetas que ainda não tinham
indicador direto. Cada linha delimita critérios de observação, e a ficha
registra janela, contexto, método e limitação. O episódio observado, a
interpretação retrospectiva e o cenário fictício conservam procedências
distintas. Os roteiros que acompanham o recorte têm coleta e consentimento
próprios. O AB5C segue como fonte conceitual sem aplicação instrumental.

### Atlas 0.134.0. Letramento, numeracia e resolução adaptativa

O recorte usa os três capítulos primários da avaliação de adultos da
OCDE. Quatro subdomínios mantêm as demandas de leitura e numeracia
separadas das operações cognitivas e metacognitivas de resolução de
problemas. A [folha de curadoria](../catalog/sources/hio-competencias-adultas-piaac-c2.tsv)
mantém cada operação ligada ao capítulo, à revisão do Atlas e a eventuais
sobreposições candidatas. Essas operações descrevem demandas de uma
atividade e não estabelecem traços independentes.

De 21 facetas, 18 receberam indicadores descritivos. A recuperação de
conhecimento anterior, a atribuição de metas e a reflexão entre
instâncias permanecem apenas catalogadas. O próprio quadro discute
limitações para avaliá-las em seu desenho de larga escala. Os oito
roteiros do HIRS empregam cenários e perguntas próprios. O acesso ao
quadro conceitual permite verificar a procedência das descrições.
Itens, parâmetros, formulários, níveis de proficiência e normas da
OCDE ficam fora da coleta e da interpretação do laboratório.
[Quadro conceitual da OCDE](https://doi.org/10.1787/4bc2342d-en)

### Atlas 0.135.0. Julgamentos originais em numeracia e regulação

Dois indicadores acrescentam coleta experimental de escolhas contextualizadas.
Um descreve a resposta diante de unidades iguais ou diferentes, mantendo
as dimensões físicas pareadas. Outro descreve a resposta após um aviso
relevante ou alheio à rota planejada. As tarefas adotam cenários originais,
chaves verificadas no servidor e referências conceituais separadas.
O julgamento de rota não registra uma decisão anterior nem uma mudança
de ação real. Nenhuma conclusão sobre proficiência ou traço deriva das
respostas isoladas. [Quadro conceitual da OCDE](https://doi.org/10.1787/4bc2342d-en)

### Atlas 0.136.0. Condição da contagem e escopo da afirmação

Dois indicadores experimentais distinguem a condição que define a
maioria e o dia que torna comparáveis os avisos. Os materiais são
originais. O servidor verifica as chaves usando as contagens e os
campos de cada aviso. A mesma tabela pode sustentar respostas
diferentes quando a pergunta muda. Uma incompatibilidade textual
tampouco decide qual fonte está correta. As relações do Atlas
continuam candidatas e circunscritas às operações descritas.

### Atlas 0.137.0. Atualização por grupo e seleção de documento

A unidade de atualização flexível do RDoC situa o acompanhamento do
último conteúdo de cada grupo. A seleção de um documento que contém
um dado situa-se no capítulo de letramento do PIAAC. Os dois novos
indicadores têm operações, contraste e materiais originais, com
procedência e consentimento próprios. O registro distingue organização
dos estímulos, escolha do participante e condição de observação.
[Unidade de atualização flexível do NIMH](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/flexible-updating#paradigm_313) · [Quadro da OCDE](https://doi.org/10.1787/4bc2342d-en)

### Atlas 0.138.0. Duração visual e viabilidade de ação

A comparação de durações tem referência na revisão de percepção
temporal de Simon Grondin. As janelas programadas do HIRS e sua tolerância
são condições do protocolo original. Os timestamps são marcas do
agendamento do navegador. A viabilidade de uma meta usa casos originais
de duas contagens e um conjunto finito de ações, com referência
conceitual à avaliação de ações sob restrições do PIAAC. Ambos seguem
com indicadores candidatos, sem normas, diagnóstico ou inferência
individual de capacidade. [Revisão de Grondin](https://doi.org/10.3758/APP.72.3.561) · [Quadro da OCDE](https://doi.org/10.1787/4bc2342d-en)

### Atlas 0.139.0. Estados afetivos e avaliações situadas

O recorte MFOEM preserva as IRIs, a filiação declarada pela fonte e a
licença CC BY 3.0. Distingue 28 estados e crenças candidatos em suas
respectivas classes, além de dois agrupamentos. A
[folha de curadoria](../catalog/sources/hio-avaliacoes-e-afetos-situados-mfoem.tsv)
liga 20 observáveis originais às respectivas definições e às condições
de observação. As sobreposições com referentes de realização, contexto
social e emoções epistêmicas permanecem candidatas.

A avaliação afetiva atribuída a si, ao acaso ou a outra pessoa registra
uma explicação declarada. O vínculo não estabelece causalidade.
Classificações sobre culpa, vergonha, apreço, nojo interpessoal, nojo
moral, fronteiras corporais e crença sobrenatural foram catalogadas
sem coleta específica nesta edição. Os oito roteiros voluntários
preservam enquadramento, origem da informação e opção de omissão.

### Atlas 0.140.0. Processos e disposições na Mental Functioning Ontology

O recorte licenciado da MF liga percepção, recordação, imaginação,
planejamento, comunicação e experiência imediata do tempo a referentes
com filiação nativa conferida. Cinco agrupamentos e 18 referentes
candidatos conservam as classes transversais. A
[folha de curadoria](../catalog/sources/hio-processos-e-disposicoes-na-ontologia-mf.tsv)
explicita 14 propostas de observação e suas limitações.

Memória como disposição e recordação ocorrida têm referentes próprios.
Nocicepção, modalidade intencional, vínculo duradouro e disposição de
memória ficam catalogados sem indicador direto neste recorte. Os
registros sensoriais são voluntários, partem de ocasiões já vividas e
distinguem pistas concomitantes. Eles não medem limiares sensoriais ou
função neurológica. [Mental Functioning Ontology](https://purl.obolibrary.org/obo/mf.owl)

### Atlas 0.141.0. Atenção, afeto e criatividade em ocasiões delimitadas

Onze indicadores documentam relatos de episódios, propostas e
contextos em referentes que já constavam do Atlas. A atenção retomada
preserva a pista relatada. A ação retida registra se houve oportunidade
de agir. Antecipação, desânimo, prazer e tonalidade afetiva trazem
janelas próprias. São observações candidatas. A interpretação de uma
disposição exige evidências que esses relatos, isoladamente, não fornecem.

Na criatividade, os contextos cotidiano, acadêmico e expressivo podem
coexistir. A releitura do mesmo material mantém as restrições do
problema. Na surpresa estética, o detalhe percebido, a expectativa
e a valência têm campos distintos. Seis roteiros descritivos reaproveitam
famílias existentes e têm consentimentos próprios. Preservamos o vínculo
entre energização e o indicador já catalogado, pois as duas descrições de
vitalidade exigem cotejo conceitual antes de uma nova operação. [Folha de curadoria](../catalog/sources/hio-sinais-situados-de-atencao-criatividade-e-afeto.tsv) · [ATQ](https://doi.org/10.1016/j.jrp.2006.11.002) · [Amabile](https://www.hbs.edu/ris/Publication%20Files/12-096.pdf) · [Kaufman](https://doi.org/10.1037/a0029751) · [Schindler et al.](https://doi.org/10.1371/journal.pone.0178899)

### Atlas 0.142.0. Processos cognitivos com identidade documental

A API pública do Cognitive Atlas retornou 918 identidades e 914
rótulos distintos após normalização de caixa e espaços. Foram curados
17 termos, com identificador de origem em cada linha. Os seis
agrupamentos seguem a estrutura local do HIRS. A seleção preserva
as diferenças entre análise sonora, morfológica e sintática, entre
facilitação por associação e por significado, e entre orientação
espacial e identificação de alvos sucessivos. [Procedência](../catalog/sources/hio-cognitive-atlas-processos-fontes.json) · [Folha de curadoria](../catalog/sources/hio-cognitive-atlas-processos.tsv) · [Cognitive Atlas](https://doi.org/10.3389/fninf.2011.00017)

A documentação oficial da API exibe licença CC BY-SA 3.0 US.
Este recorte usa identificadores e referências. As descrições em
português e as operações têm redação própria. O arquivo bruto,
as definições textuais de origem e os campos de colaboradores
ficaram no ambiente privado de curadoria. [Documentação da API](https://www.cognitiveatlas.org/api/) · [Licença exibida](https://creativecommons.org/licenses/by-sa/3.0/us/)

Onze observáveis candidatos detalham condições e limitações. Três
roteiros originais cobrem explicações alternativas, morfologia e
função de um material. Os observáveis temporizados são propostas de
desenho sujeitas a verificação de temporização e apresentação. A
reconsolidação, a rivalidade binocular e o pós-efeito de movimento
permanecem no catálogo conceitual. [Lacuna atencional](https://doi.org/10.1037/0096-1523.18.3.849) · [Detecção de mudança](https://doi.org/10.1111/j.1467-9280.1997.tb00427.x) · [Análise sintática](https://doi.org/10.1016/0010-0285(82)90008-1) · [Incubação](https://doi.org/10.1037/a0014212)

### Atlas 0.143.0. Apoio relatado, regulação e reconciliação narrativa

Oito indicadores operacionais candidatos distinguem revisão de
significado, alteração de uma resposta em curso, atenção durante
uma dificuldade, modalidades de apoio, demanda e expectativa. Os
quatro roteiros reutilizam famílias existentes. Cada coleta preserva
sua finalidade, limitações e consentimento. As observações de apoio
guardam separadamente disponibilidade percebida, pedido e recebimento.
[Folha de curadoria](../catalog/sources/hio-regulacao-apoio-e-contexto-narrativo.tsv)

O mesmo artigo fundamenta duas representações da sequência de
contaminação narrativa. O grafo registra equivalência candidata
dessa sequência e sobreposição para redenção e elaboração de
significado, cujos recortes diferem. Os vínculos conservam as
revisões e a procedência. Abrir um conceito vizinho mantém os
registros individuais no nó ao qual foram vinculados. Relações
conceituais ficam fora das contagens de operacionalização direta e
das regras de reutilização de evidências. [Identidade narrativa](https://doi.org/10.1177/0963721413475622)

### Atlas 0.144.0. Memória, aprendizagem e organização do discurso

O segundo recorte do Cognitive Atlas incorpora 19 características
candidatas, quatro agrupamentos locais e treze observáveis. A
interferência proativa e a retroativa têm direções distintas na ordem
das exposições. O reconhecimento de alternativas inéditas restringe
a conclusão ao conjunto usado na tarefa. A comparação entre transferência
e explicitação da regra conserva as duas observações. A escrita e a
fala preservam etapas distintas de planejamento, produção e interpretação.
[Proveniência](../catalog/sources/hio-cognitive-atlas-processos-fontes.json) · [Folha de curadoria](../catalog/sources/hio-cognitive-atlas-memoria-linguagem-e-aprendizagem.tsv)

Três novos roteiros situam a busca por alternativas, a atribuição de
referentes linguísticos e a comparação entre esboço e texto próprio.
Os componentes de armazenamento fonológico, grafêmico e da leitura
sublexical permanecem conceitos teóricos no catálogo. Estudos futuros
requerem desenhos que distingam esses mecanismos de alternativas
observacionalmente próximas.

### Atlas 0.145.0. Observação complementar a roteiros de autorreflexão

A busca por alternativas, a correferência e o planejamento de texto
ganham roteiros de observação de artefatos. Cada roteiro tem indicador
e consentimento próprios. Os participantes podem usar material de
demonstração e guardar os artefatos localmente. O laboratório registra
ordem, elementos observados e procedência por meio das respostas
autorizadas. O relato reflexivo continua associado ao seu indicador.
Uma comparação entre as duas formas de investigação exige avaliar
a origem, o contexto e a comparabilidade dos registros. [Folha de curadoria](../catalog/sources/hio-artefatos-e-observacao-complementar.tsv)

### Atlas 0.146.0. Autorregulação, metas e papéis no BCIO

Seis agrupamentos e 16 características candidatas separam capacidade,
processo observado, crença sobre consequências e contexto de interação.
Os identificadores oficiais e as filiações do arquivo original acompanham
o recorte em português. Papéis sociais permanecem contextos. Capacidades
disposicionais e motivação automática permanecem conceitos teóricos no
catálogo nesta etapa. [Arquivo versionado](https://github.com/HumanBehaviourChangeProject/ontologies/blob/v2026-11-10/MechanismOfAction/bcio_moa.owl) · [Folha de curadoria](../catalog/sources/hio-autorregulacao-metas-e-papeis-bcio.tsv)

Onze observáveis e seis roteiros tratam, entre outros casos, de
mudança realizada, ajuste por valor declarado, expectativa condicional
a uma meta, emoção prevista e papel assumido. A previsão e o desfecho
recebem procedências temporais próprias. Motivos declarados não
confirmam um mecanismo causal. As atividades sobre interação solicitam
papéis gerais ou cenários fictícios e preservam a privacidade de terceiros.

### Atlas 0.147.0. Facetas candidatas documentadas do TCI-R

As 29 facetas candidatas foram identificadas pelo código e pela
denominação da Tabela 1 do estudo espanhol de Gutiérrez-Zotes e
colaboradores. Os códigos preservam a identidade da edição TCI-R e
as descrições próprias em português servem à organização do Atlas.
As sete famílias já catalogadas têm vínculos de organização
conceitual com essas facetas. O catálogo mantém separadas identidade,
estrutura proposta e evidência psicométrica. [Artigo e Tabela 1](https://doi.org/10.7717/peerj.1481) · [Folha de curadoria](../catalog/sources/hio-tci-r-facetas-e-observaveis.tsv)

Doze observáveis são propostas de registro situado. Quatro roteiros
originais abordam alocação fictícia, informação incerta, ações após
um obstáculo e perspectivas diferentes. A licença CC BY 4.0 do artigo
fundamenta a citação da publicação. O formulário, a pontuação e a
reprodução do instrumento continuam sujeitos aos critérios de
elegibilidade aplicáveis. A aplicação permanece bloqueada. Os valores
normativos da amostra espanhola ficam fora do catálogo e dos relatórios.

### Atlas 0.148.0. Facetas documentadas da forma breve do MPQ

Sete facetas candidatas mantêm os códigos do MPQ-BF usados nos métodos
e na Tabela 3 do Estudo 1 de White et al. O agrupamento é editorial. O
Atlas conserva a precedência da edição de Patrick, Curtin e Tellegen
e registra sobreposições parciais com outras taxonomias. A comparação
com as escalas análogas IPIP permanece uma questão de correspondência
documental e empírica. Os 39 participantes da análise de traços desse
estudo não sustentam validação brasileira ou equivalência de medidas.
[Estudo primário](https://doi.org/10.3389/fpsyg.2023.1060877) ·
[Metadados da edição](https://doi.org/10.1037/1040-3590.14.2.150)

Sete indicadores em redação própria separam, entre outros referentes,
proposta e adoção de uma coordenação, plano escrito e ação registrada,
além de envolvimento relatado e interrupção percebida. Três roteiros
originais preservam a procedência, a recusa e os limites da observação.
O recorte mantém a identidade instrumental separada de observações
situadas. Não inclui formulários, pontuação ou liberação de aplicação.
[Folha de curadoria](../catalog/sources/hio-mpq-bf-facetas-e-observaveis.tsv)

### Atlas 0.149.0. Inferência, referência temporal e compromissos

Sete conceitos do Cognitive Atlas têm identificadores da edição já
curada. O lote separa conclusões condicionais, regularidades inferidas,
explicações causais propostas, detecção de discrepâncias, certeza
declarada e julgamentos de distância ou posição no tempo. As relações
com outras taxonomias representam sobreposição candidata. Os roteiros
originais guardam condições da cena e observações que poderiam
enfraquecer uma hipótese. [Cognitive Atlas](https://doi.org/10.3389/fninf.2011.00017)

A reconsideração de um compromisso no recorte de Crocetti e colegas
recebe dois indicadores. O primeiro registra uma alternativa considerada.
O segundo exige duas anotações sobre o mesmo compromisso e registra
continuidade, substituição documentada ou informação insuficiente. O
histórico preserva a janela, a autorização e a separação entre métodos.
A fonte primária estudou adolescentes. As atividades originais servem a
registros descritivos localizados e preservam os bloqueios instrumentais.
[Crocetti et al., 2008](https://doi.org/10.1016/j.adolescence.2007.09.002) ·
[Folha de curadoria](../catalog/sources/hio-inferencia-tempo-e-compromisso.tsv)

### Atlas 0.150.0. Referentes de episódios afetivos

O lote incorpora 17 classes da edição MFOEM já identificada, com a
classe de origem e o pai publicados na folha de curadoria. A hierarquia
do Atlas conserva distinções entre humor na janela, emoção situada,
disposição para agir e avaliação. São 13 operações próprias de registro
com origem, método, contexto, janela e limitações. O recorte de raiva
e a disposição para agir ficam como fichas conceituais.
[Emotion Ontology](https://purl.obolibrary.org/obo/mfoem.owl) ·
[Folha de curadoria](../catalog/sources/hio-mfoem-afetos-e-referentes.tsv)

Cinco roteiros originais separam incômodo e resposta, expectativa escrita
e desfecho registrado, interesse e exploração, desejabilidade e chance
percebida, além de experiência agradável e avaliação posterior. O registro
da diferença entre previsão e desfecho preserva a reação como declaração
facultativa. As atividades mantêm o consentimento e evitam inferência
automática de emoção a partir de comportamento ou expressão facial.

### Atlas 0.151.0. Alvo, direção e resultado na regulação afetiva

As quatro dimensões nomeadas no estudo original do EROS distinguem
o alvo próprio ou alheio e a melhora ou piora pretendida. As relações
com o modelo de regulação interpessoal de Zaki e Williams indicam
sobreposição. As fichas de observação registram a procedência da
intenção, a ação ocorrida e o resultado disponível em campos distintos.
As dimensões de piora usam descrição ficcional, sem atividade de
indução. O HMAA oferece três roteiros voluntários de autorreflexão
e observação, incluindo um novo vínculo de conforto associado ao IERQ.
[Niven et al., 2011](https://doi.org/10.1007/s12144-011-9099-9) ·
[Folha de curadoria](../catalog/sources/hio-eros-alvo-e-direcao.tsv)

### Atlas 0.152.0. Aspectos interoceptivos autorrelatados

O Atlas documenta as oito dimensões da MAIA-2 e oito propostas de
observação descritiva. Os campos distinguem sensação percebida,
direção da atenção, preocupação, intenção de regular e consequência
atribuída. Três roteiros registram ocorrências cotidianas já vividas.
O relato e a precisão de um sinal fisiológico exigem métodos
distintos. Os roteiros preservam recusa, omissão e limitações.
[Mehling et al., 2018](https://doi.org/10.1371/journal.pone.0208034) ·
[Folha de curadoria](../catalog/sources/hio-maia2-dimensoes-e-observaveis.tsv)

### Atlas 0.153.0. Crenças sobre ações, mensagens e consequências

O Atlas acrescenta 20 descritores com identificadores do BCIO, quatro
agrupamentos editoriais e 18 candidatos a indicadores diretos. O recorte
preserva as diferenças entre frequência atribuída e expectativa normativa,
gravidade e chance percebida, alvo próprio e alheio, credibilidade da origem
e confiabilidade de uma afirmação. Os agrupamentos do Atlas preservam os
identificadores e pais da ontologia de origem na folha de curadoria.
[BCIO v2026-11-10](https://github.com/HumanBehaviourChangeProject/ontologies/blob/v2026-11-10/MechanismOfAction/bcio_moa.owl) ·
[Folha de curadoria](../catalog/sources/hio-julgamentos-para-agir-e-comunicar-bcio.tsv)

Seis roteiros registram fontes de aviso, alternativas antes da escolha,
impacto condicional, janela de atividade e apoio percebido ou observado.
Cada ficha preserva fonte, contexto, janela e limitações. As respostas são
descritivas e as relações ontológicas se restringem à organização,
à sobreposição e à operacionalização candidata.

### Atlas 0.154.0. Oito setores de dificuldades interpessoais no CSIP

O Atlas registra os códigos PA, BC, DE, FG, HI, JK, LM e NO da edição
original do CSIP, sob o referencial de agência e comunhão. As fichas
descrevem dificuldades candidatas. Observações originais situadas
separam oportunidade de interação, ação ocorrida, limite expresso,
efeito relatado e interpretação. Quatro roteiros estão disponíveis
com consentimento e procedência próprios, incluindo cenas voluntárias
de baixa intensidade. As relações entre setores e outros construtos
são documentais e o fluxo preserva os bloqueios instrumentais.
[Estudo primário](https://doi.org/10.1037/pas0000505) ·
[Folha de curadoria](../catalog/sources/hio-csip-setores-e-observaveis.tsv)

### Atlas 0.155.0. Estruturas original e brasileira da BIS-11

A proposta original distingue três fatores de segunda ordem e seis
primários. A análise brasileira de Vasconcelos e colegas encontrou dois
fatores em uma amostra de conveniência com 897 estudantes. O Atlas
preserva modelos, referências e agrupamentos próprios. As oito propostas
de observação são situadas e os quatro roteiros originais distinguem
o planejamento prévio, a ação, a revisão de regra e a procedência.
Os rótulos taxonômicos não determinam um escore do participante.
[Original](https://pubmed.ncbi.nlm.nih.gov/8778124/) ·
[Análise brasileira](https://doi.org/10.1590/1678-7153.201528111) ·
[Folha de curadoria](../catalog/sources/hio-bis11-modelos-e-observaveis.tsv)

### Atlas 0.156.0. Identificação grupal e avaliação da pertença

A curadoria explicita os dois agrupamentos superiores de Leach et al. Autodefinição
reúne o uso de atributos típicos para se descrever e a homogeneidade percebida.
Investimento reúne solidariedade, satisfação e centralidade. Os cinco nós originais
mantêm suas revisões e atividades. A organização hierárquica reproduz a estrutura
proposta no estudo. As relações de sobreposição da CSE com satisfação e centralidade
são candidatas e preservam os limites de comparabilidade entre instrumentos.
[Estudo primário, PMID 18605857](https://pubmed.ncbi.nlm.nih.gov/18605857/) · [Luhtanen e Crocker](https://doi.org/10.1177/0146167292183006)

Duas atividades originais distinguem o que a pessoa relata ter feito da avaliação
que faz da própria contribuição e separam uma avaliação atribuída a terceiros de
uma comunicação diretamente percebida. É possível declarar que a fonte ou a
avaliação é desconhecida. Cada roteiro tem consentimento próprio. A evidência
produzida é descritiva, situada e de fonte declarada pela própria pessoa.
[Folha de curadoria e operações](../catalog/sources/hio-identificacao-e-autoestima-grupais.tsv)

### Atlas 0.157.0. Forma longa e breve de dificuldades de regulação emocional

A descrição dos métodos da DERS-16 documenta seis domínios na forma de
36 itens e explica a retirada do domínio de consciência emocional na forma
breve. Os sete nós conceituais documentam esse recorte e as sobreposições
candidatas com a formulação teórica já catalogada. A ausência de um domínio
na edição breve precisa ser considerada antes de comparar resultados.
[Gratz e Roemer](https://doi.org/10.1023/b:joba.0000007455.08539.94) · [Bjureberg et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC4882111/)

Quatro roteiros materializam operações já catalogadas para percepção,
distinção, aceitação de uma experiência e realização de uma ação pretendida.
Um novo indicador separa a opção percebida como disponível de seu uso
relatado. Os cinco roteiros são originais, com consentimento próprio e
possibilidade de omissão. Os registros se referem à ocasião descrita.
[Folha de curadoria](../catalog/sources/hio-ders-edicoes-e-episodios.tsv)

### Reprodução histórica do Atlas 0.8.0

A edição publicada em `cfa54df` acrescentou o lote revisado e a importação
O*NET 30.3 na mesma publicação. O lote revisado isolado não contém a cauda
ocupacional de 161 nós, 164 relações e uma fonte. A regressão verifica os
resumos SHA-256 do catálogo publicado, do suplemento e da base 0.7.0.
A reconstrução mantém os nós originais e os descritores ocupacionais em
conjuntos rastreáveis, sem duplicar os registros no repositório.
[Manifesto de reprodução](../catalog/sources/hio-0.8-legacy-onet-history.json) · [Publicação histórica](https://github.com/gasparcsneto/HIRS-Ultra/commit/cfa54dfa9c49c607268da30fada405ae294a590e)

### Atlas 0.158.0. Orientações motivacionais e curso dos pensamentos repetitivos

A GCOS propõe orientações autônoma, controlada e impessoal que podem coexistir.
Os roteiros das três orientações documentam a informação que a pessoa
considerou na escolha, uma exigência externa e uma ação percebida como
disponível. As relações com outros modelos motivacionais são sobreposições
candidatas. Uma ocasião isolada não informa a força de uma orientação.
[Deci e Ryan](https://doi.org/10.1016/0092-6566(85)90023-6) · [Diretório institucional](https://selfdeterminationtheory.org/general-causality-orientations-scale/)

A estrutura original do PTQ distingue um fator superior e três agrupamentos
inferiores. A curadoria preserva repetitividade, aparecimento involuntário e
dificuldade de se desvincular como qualidades do primeiro agrupamento. Cinco
roteiros originais solicitam apenas condições genéricas ou categorias
declaradas e dispensam o conteúdo dos pensamentos. Cada atividade tem
consentimento próprio. Os relatos são situados, facultativos e descritivos.
[Ehring et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC3042595/) · [Folha de curadoria](../catalog/sources/hio-orientacoes-motivacionais-e-perseveracao.tsv)

### Atlas 0.159.0. Leitura, escrita e orientação visual

Cinco características CHC já catalogadas recebem suas primeiras operações
diretas. Os roteiros registram respostas diferentes em uma janela temporal,
tentativas de leitura de formas inventadas, grafia antes e depois de consulta,
elementos de um texto cotejados com o plano e produção escrita por tempo
registrado. Contagens, material, interrupções, fontes e condições declaradas
permanecem separadas. Cada resultado descreve a atividade realizada.
[Folha de curadoria e procedência](../catalog/sources/hio-observaveis-leitura-escrita-e-orientacao.tsv) · [Quadro CHC de McGrew](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

A classe MF:0000009 contribui com a definição de determinação da orientação
de um objeto. O roteiro original separa uma referência solidária ao objeto
de outra fixa no ambiente, antes e depois de um giro. Esse recorte é um
processo de julgamento, classificado como atividade. O registro conserva
a referência utilizada e a possibilidade de declarar incerteza.
[Mental Functioning Ontology](https://purl.obolibrary.org/obo/mf.owl)

### Atlas 0.160.0. Humor, referentes sociais e sensações

Seis estados já catalogados recebem indicadores diretos e roteiros originais.
O registro distingue prazer associado à companhia e à atividade, inquietude
e ação realizada, calma e movimento, bem-estar geral e episódio delimitado,
extensão do desalento e evento atribuído, sensação já percebida e hipótese de
origem. Cada roteiro usa consentimento próprio. Os campos preservam o período,
a origem do relato e a possibilidade de omitir ou manter uma resposta incerta.
O resultado é descritivo e a avaliação clínica permanece fora do protocolo.
[Folha de curadoria](../catalog/sources/hio-humor-e-referentes-de-experiencia-mfoem.tsv) · [Emotion Ontology (MFOEM)](https://purl.obolibrary.org/obo/mfoem.owl)

### Atlas 0.161.0. Expressão e movimentos observáveis

Os indicadores distinguem movimento facial, trajetória e características
audíveis em condições declaradas. A observação pode marcar mudanças
visíveis e manter o trecho como indeterminado quando houver corte,
oclusão ou captação insuficiente. Cinco roteiros originais têm consentimento
próprio e guardam apenas as marcas descritivas. A investigação das
expressões preserva a incerteza sobre emoções, intenções e causas.
[Folha de curadoria](../catalog/sources/hio-expressao-movimento-e-fala-mfoem.tsv) · [Emotion Ontology (MFOEM)](https://purl.obolibrary.org/obo/mfoem.owl)

### Atlas 0.162.0. Um sinal visual e uma resposta

O indicador direto de reação simples registra um único acionamento
combinado e a marca de apresentação de um sinal visual depois de uma
espera variável. O Atlas mantém a tarefa de escolha entre duas respostas
com seu registro próprio. A relação com a taxonomia CHC é candidata.
Variações de renderização, acionamento, antecipação e condições de visão
permitem descrever a execução local. A verificação da tela e do controle
em relação ao tempo físico exige instrumentação independente.
[Folha de curadoria](../catalog/sources/hio-observavel-sinal-visual-unico.tsv) · [Registros de tarefas do Cognitive Atlas](https://www.cognitiveatlas.org/api/v-alpha/task)

### Atlas 0.163.0. Operações cognitivas situadas

Dez construtos e facetas existentes recebem um primeiro indicador
direto em sete macrodomínios. Os registros distinguem leitura de
notação, aplicação e verificação de uma operação, separação sonora
percebida, meta definida, condição de transferência, conhecimento
recordado, ação social descrita, autodescrição, hipóteses sobre estados
mentais e tentativa de expressão vocal. A folha de cada indicador
aponta para sua referência, seu contexto, janela e limitação.
[Folha de curadoria](../catalog/sources/hio-observaveis-cognitivos-situados.tsv)

Os roteiros são originais do HIRS e cada coleta exige consentimento
próprio. Os relatos sustentam descrições das situações escolhidas.
O laboratório oferece indeterminação e ausência de observação e
preserva a diferença entre ação descrita e hipótese.

### Atlas 0.164.0. Competências digitais situadas

A curadoria do DigComp 3.0 inclui as cinco áreas e as 21 competências
da quinta edição no macrodomínio de comportamento digital. Os códigos
e rótulos de origem permanecem rastreáveis. A classe transversal é
agrupamento de competência. Uso de tecnologia, oportunidade de acesso,
conhecimento, ação observada e autopercepção são informações distintas.
O recorte usa as denominações atuais de busca, avaliação e gestão de
informação e de identificação e atendimento de necessidades de
aprendizagem. A errata foi conferida no nível das áreas e competências.
[Publicação do JRC](https://doi.org/10.2760/0001149) · [Errata oficial](https://joint-research-centre.ec.europa.eu/scientific-activities/key-competences-lifelong-learning/digital-competence-framework-digcomp/digcomp-30-resources/digcomp-30-errata_en)

O HIRS Ultra responde pela adaptação dos rótulos e pelos resumos em
português brasileiro, sem endosso da Comissão Europeia. A referência
do JRC é reutilizada sob CC BY 4.0. Os 21 indicadores e os dez roteiros
são originais e descrevem operações delimitadas, como cotejar uma
afirmação com uma fonte, identificar a audiência de um perfil ou
minimizar os campos de um formulário. As atividades usam registros
neutros ou cenários fictícios e preservam consentimento, procedência,
contexto e recusa. Os resultados não fornecem nível DigComp, norma ou
escore psicométrico.
[Orientações de reutilização](https://joint-research-centre.ec.europa.eu/projects-and-activities/education-and-training/digital-transformation-education/digital-competence-framework-digcomp/digcomp-30-resources_en) · [Folha de curadoria](../catalog/sources/hio-digcomp30-competencias-e-observaveis.tsv)

### Atlas 0.165.0. Motivos, juízos e rotinas em situação

Dezesseis características já catalogadas têm um primeiro indicador
direto em seis macrodomínios. Atribuição de motivo, apreciação privada
de um grupo, relevância identitária, revisão de juízo e limite da
contribuição têm referentes próprios. A curadoria preserva os
instrumentos CSE e TCI-R bloqueados e não utiliza seus itens.
[Folha de curadoria e referências por indicador](../catalog/sources/hio-observaveis-de-motivacao-juizo-e-rotina.tsv)

Doze roteiros têm consentimentos próprios e mantêm disponíveis a recusa
e a indeterminação. Os cenários de recompensa usam pontos fictícios e
separam prazo, esforço, previsão e retorno. O roteiro de previsão
depende do relato sobre a ordem e guarda as duas marcas declaradas.
Uma escolha, um retorno ou a ordem entre uma pista e uma ação não
demonstram mecanismo cognitivo, disposição estável ou causalidade.

### Atlas 0.168.0. Experiência, narrativa e aprendizagem

Dezenove características já catalogadas recebem um primeiro indicador
direto em nove macrodomínios. Os registros de experiência sensorial
separam a percepção relatada da expectativa. O acompanhamento da
aprendizagem distingue tipos de exemplo, intervalos e mudanças no
ambiente de estudo. As metas preservam a direção da intenção e a
referência usada. Na narrativa, o episódio descrito e o sentido
atribuído pela própria pessoa ficam em campos distintos.
[Folha de curadoria e referências por indicador](../catalog/sources/hio-observaveis-de-experiencia-e-aprendizagem.tsv)

Dez roteiros usam a família existente, com consentimento próprio e
possibilidade de omissão ou recusa. Os registros de fala e percepção
admitem indeterminação e dispensam gravações, endereços ou nomes de
outras pessoas. O catálogo guarda datas e contextos declarados quando
fazem parte da observação. As ocorrências não fornecem diagnóstico,
escore psicométrico ou confirmação de uma característica individual.

### Atlas 0.170.0. Traços, metas e interação em situação

Dezesseis características de seis macrodomínios recebem um primeiro
indicador direto. A curadoria usa as definições dos aspectos BFAS,
os termos de metas e flexibilidade da BCIO e as referências registradas
para perspectiva, atenção e percepção de ação contingente. O catálogo
mantém a aplicação formal do BFAS bloqueada. Os indicadores usam
situações originais e dispensam itens, escalas e pontuação do instrumento.
[Folha de curadoria e referências por indicador](../catalog/sources/hio-observaveis-de-tracos-metas-e-interacao.tsv)

Oito roteiros preservam consentimento, recusa e indicação da origem.
O ajuste proposto em um cenário e a ação efetivamente relatada ocupam
campos e atividades distintos. Frequência, estabilidade entre contextos
e validade de medida exigem evidência adicional. Um episódio relatado
ou uma resposta hipotética descrevem somente o contexto registrado.

### Atlas 0.171.0. Experiência afetiva, voz e contextos sociais

Dezessete referentes já catalogados recebem um primeiro indicador direto.
A curadoria distingue retorno retirado de impedimento de acesso, forma
vocal percebida de duração aproximada, credibilidade atribuída de origem
anunciada e função comunicativa pretendida de interpretação por terceiros.
Papéis domésticos, de amizade e profissionais descrevem contextos de
interação fictícios, com preservação da privacidade de terceiros.
[Folha de curadoria e referências por indicador](../catalog/sources/hio-observaveis-de-experiencia-voz-e-redes.tsv)

Seis roteiros permitem recusar, informar indeterminação ou registrar
somente as partes que a pessoa escolher. A leitura registra a
familiaridade declarada com formas escritas, sem classificação de
capacidade de leitura. As atividades de voz dispensam gravação.
A duração aproximada e a intensidade percebida têm limitações
próprias e não fornecem uma medida acústica calibrada. As atividades
de pontos são fictícias, sem incentivos reais.

### Atlas 0.172.0. Condições de procedimentos e planejamento

Vinte e dois indicadores descrevem componentes de procedimentos
catalogados a partir da Behaviour Change Technique Ontology (BCTO).
Cada candidato aponta para o referente e mantém o identificador e a
edição da fonte. A descrição separa formulação, compromisso e mudança
de meta. Também distingue atribuição de benefício, ação prevista e
resultado registrado.
[Folha de curadoria e condições de observação](../catalog/sources/hio-observaveis-de-condicoes-de-procedimentos.tsv) · [Edição da BCTO, CC BY 4.0](https://github.com/HumanBehaviourChangeProject/ontologies/blob/v2026-11-10/BehaviourChangeTechniques/bcto.owl)

Quatro roteiros usam exemplos originais fictícios para registrar uma
barreira e sua estratégia, duas metas associadas a uma ação, a
devolutiva sobre execução e uma mudança de acesso. A classificação
identifica como o procedimento está descrito no exemplo. Presença de
componente, fidelidade de execução e efeito da intervenção exigem
observações distintas. A participação é voluntária, com consentimento
por atividade e sem observação de terceiros.

### Atlas 0.173.0. Respostas que distinguem regras após a troca

Na tarefa original de decidir paridade ou divisibilidade por três, uma
mesma resposta às vezes satisfaz as duas regras. O resumo de uma nova
execução separa as trocas com resposta esperada coincidente, as respostas
compatíveis somente com uma das regras e as omissões nas trocas com
respostas esperadas distintas. A ordem e os estímulos originais permanecem
iguais. O Atlas referencia esse campo descritivo com a atribuição ao
protocolo e à edição, sem criar um segundo vínculo pessoal automático.
[Folha de curadoria](../catalog/sources/hio-observavel-de-troca-de-regra.tsv) · [Miyake et al., 2000](https://doi.org/10.1006/cogp.1999.0734)

As contagens são específicas da execução. Uma resposta compatível com a
regra anterior também pode decorrer de erro aritmético, leitura ou outra
estratégia. A ordem fixa, o pequeno número de oportunidades e a ausência
de linha de base adequada impedem atribuir um efeito causal à troca.
Registros anteriores podem ter o campo indisponível.

### Atlas 0.174.0. Situações de aprendizagem digital

Vinte indicadores autorais ligados a 18 grupos existentes descrevem
campos observáveis em situações fictícias de aprendizagem digital. A
folha guarda os identificadores dos resultados de aprendizagem do
Anexo 2 do DigComp 3.0 que motivaram cada proposta. Os recortes
LO4.3.18, LO5.2.12 e LO5.4.13 consideram a errata sobre escolhas
induzidas, assistência digital e resolução de problemas, respectivamente.
[Folha de curadoria](../catalog/sources/hio-observaveis-de-aprendizagem-digital-digcomp30.tsv) · [DigComp 3.0, Anexo 2, CC BY 4.0](https://doi.org/10.2760/0001149) · [Errata do JRC](https://joint-research-centre.ec.europa.eu/scientific-activities/key-competences-lifelong-learning/digital-competence-framework-digcomp/digcomp-30-resources/digcomp-30-errata_en)

Cinco roteiros usam material original em português brasileiro para
examinar atribuição de origem, produção automática de campos,
representação de unidades, acessibilidade de entrada e controles de
recusa. Cada roteiro registra somente as escolhas voluntárias que o
participante autoriza. As propostas descrevem desempenho ou raciocínio
em um exemplo e deixam em aberto a transferência para outros contextos.
A adaptação dos termos é de responsabilidade do HIRS Ultra.

### Atlas 0.175.0. Contexto, juízo e expressão

Vinte e cinco referentes em onze macrodomínios recebem um primeiro
indicador direto. O recorte distingue a plausibilidade atribuída a
uma consequência de seu conteúdo, percepção de origem suposta, ação
cogitada de ação relatada e expressão produzida de seu efeito pretendido.
As definições e fontes por referente preservam a classificação
transversal e os limites de cada método.
[Folha de curadoria e referências](../catalog/sources/hio-observaveis-de-contexto-juizo-e-expressao.tsv)

Sete roteiros originais usam exemplos de baixa exposição, incluindo
decisões fictícias, descrição de perspectiva, expressão e observação
voluntária de uma ocasião cotidiana. O recorte TCI-R usa a descrição
publicada das facetas e preserva o bloqueio de aplicação. As atividades
dispensam itens, chaves de pontuação e comparações normativas. Um
referente ligado diretamente ao macrodomínio recebeu indicador, sem
roteiro dependente de um subdomínio que o catálogo ainda não estabelece.

### Atlas 0.176.0. Temperamento, motivação e decisão

Vinte e dois candidatos acrescentam um primeiro indicador a referentes
de personalidade, temperamento, motivação, caráter e decisão. A
curadoria separa interesse na atividade, consequência externa e
cobrança própria quando a razão é explicitada. Outros registros tratam
de oportunidades de escolha, condições que acompanham uma decisão e
sequências narradas em uma ocasião delimitada.
[Folha de curadoria e referências](../catalog/sources/hio-observaveis-de-temperamento-e-motivacao.tsv)

Sete roteiros usam cenários de baixo impacto e permitem deixar a
interpretação em aberto. Os modelos teóricos orientam a descrição;
os exemplos dispensam itens de instrumentos, chaves e classificações.
As respostas não permitem estimar escores, classificar necessidades
psicológicas ou atribuir um traço persistente. HEXACO, TCI-R e MDMQ
preservam a situação de aplicação registrada no SIRE.

### Atlas 0.177.0. Aprendizagem e participação situada

Dezoito indicadores originais acrescentam uma forma de registro a
referentes de oito macrodomínios. O recorte de aprendizagem explicita
a sequência entre requisitos, meta, ação, retorno e explicação
atribuída. Na participação, os campos guardam condições de uso,
delegação, cuidado prestado ou recebido e informações ainda ausentes.
[Folha de curadoria e referências](../catalog/sources/hio-observaveis-de-aprendizagem-participacao-e-reflexao.tsv)

Seis roteiros usam situações fictícias e a família guiada existente.
Os participantes podem omitir campos e deixar hipóteses em aberto.
Os exemplos não aplicam os instrumentos SSES, VIA ou WHOQOL, não medem
acesso real e não identificam um mecanismo a partir de um episódio.

### Atlas 0.178.0. Sinais sociais e reflexão situada

Dezessete candidatos oferecem um primeiro registro a referentes de
oito macrodomínios. Em situações sociais, o roteiro separa sinal
descrito, alvo atribuído e intenção inferida. Na reflexão, preserva
a distinção entre explicação declarada e vínculo entre crenças. Os
registros de sono tratam duração estimada, experiência percebida ao
despertar e marcos narrados em campos distintos.
[Folha de curadoria e referências](../catalog/sources/hio-observaveis-de-sinais-sociais-e-metacognicao.tsv)

### Atlas 0.179.0. Condições de tarefa e ações situadas

A revisão acrescenta 17 primeiros indicadores diretos em nove
macrodomínios. Os campos inspirados em CogPO distinguem evento
apresentado, regra comunicada e ação emitida, incluindo omissão e
registro indisponível. Pistas concorrentes, atualização de informação e
ordem sonora ficam vinculadas às condições do exemplo. Os registros de
criatividade situam a proposta em uma finalidade cotidiana ou em um
critério de prática especializada. As vinhetas interpessoais registram
atribuições e a ordem dos temas. Relatos de autoria, significado ou
perda preservam o contexto declarado e admitem informação insuficiente.

Cinco roteiros originais usam a família guiada existente e têm
consentimentos próprios. Os observáveis pertencem ao cenário, à tentativa
ou ao relato. A pista de animacidade foi vinculada à versão específica
da matriz RDoC. O alerta de possível sobreposição com a entrada anterior
continua em revisão e as duas fontes não contam como confirmações
independentes. Os materiais resultantes são descritivos.
[Folha de curadoria e referências](../catalog/sources/hio-observaveis-de-papeis-tarefas-e-acoes.tsv)

### Atlas 0.180.0. Preferências situadas, planos e aprendizagem

Dezoito indicadores iniciam a operacionalização de facetas AB5C e BFAS,
finalidades sociais, planos contingentes, participação ocupacional na CIF
e contrastes de apresentação no Cognitive Atlas. Os registros distinguem
capacidade atribuída, interesse declarado e desempenho observado. A
oportunidade prevista e o primeiro passo formam um plano cuja execução
requer registro próprio. Os possíveis experimentos de memória distinguem
relações de significado e pareamento por exposição em desenhos candidatos.

Cinco atividades descritivas reaproveitam a família guiada, cada uma com
seus vínculos e consentimento. Os contrastes da memória permanecem como
propostas de desenho com controles explícitos. As versões instrumentais
continuam sujeitas às verificações de direitos, evidência e finalidade.
[Folha de curadoria e referências](../catalog/sources/hio-observaveis-de-reconhecimento-e-preferencias.tsv)

### Atlas 0.181.0. Estratégias e condições de resposta

Dezenove indicadores em sete macrodomínios documentam requisitos para
agir, juízos situados, distinções afetivas, estratégias de estudo e
respostas em desenhos candidatos de memória e decisão. A curadoria
preserva a diferença entre requisito, apoio, intenção e ação. Os
contrastes de memória indicam condições de apresentação, recuperação
e exposição, que devem ser consideradas antes de interpretar diferenças.
A primeira resposta e uma revisão posterior são eventos distintos.

Cinco atividades originais preservam consentimento próprio e reutilizam o
fluxo guiado. Os exemplos fictícios evitam recolher relatos sensíveis
para ilustrar dificuldades. DERS, CRT e A-DMC são referências conceituais,
com a aplicação e a pontuação dos instrumentos fora dessas atividades.
[Folha de curadoria e referências](../catalog/sources/hio-observaveis-de-observacao-de-estrategias.tsv)

### Atlas 0.182.0. Campos de relatórios cognitivos

Doze indicadores têm proveniência nos relatórios já produzidos por seis
protocolos originais. As operações descrevem janelas concluídas ou
puladas, uma recusa explícita, tipos de resposta visual, erros de posição,
as condições técnicas do quadro e da latência, e a disponibilidade e o
erro quadrático das declarações de confiança. As janelas e os
denominadores acompanham cada campo. Os campos adicionais são vínculos
catalogados no Atlas. Um vínculo de evidência individual exige seu fluxo
de consentimento, que permanece distinto da disponibilidade do campo.
[Folha de curadoria e referências](../catalog/sources/hio-campos-cognitivos-observaveis.tsv)

### Atlas 0.183.0. Metamemória cotidiana

O Atlas acrescenta um subdomínio em metacognição, três características
candidatas e nove indicadores descritivos. A taxonomia documentada
do MMQ dá procedência a satisfação referida, funcionamento percebido
e uso declarado de estratégias. O roteiro original permite observar um
esquecimento relatado e a origem do indício em um cenário voluntário.
O HIIE mantém a diferença entre autoconceito, ocorrência documentada
e desempenho em tarefas. O SIRE e o SKAE apontam para as três
características com a edição brasileira ainda bloqueada.
[Folha de curadoria](../catalog/sources/hio-metamemoria-cotidiana.tsv) · [Estudo brasileiro](https://pmc.ncbi.nlm.nih.gov/articles/PMC5642402/)

### Atlas 0.184.0. Contextos e contrastes de resposta

Vinte e três indicadores candidatos em seis macrodomínios distinguem
avaliações atribuídas em vinhetas, natureza das pistas e a ordem de
eventos e respostas. O recorte de comunicação separa modalidade,
volume relativo, duração e taxa de fala. Os desenhos candidatos de
aprendizagem e percepção especificam condições de comparação e
omissões. A medida de tempo físico depende de calibração externa.

Os registros de contexto descrevem as vinhetas e as condições de
observação, com finalidade e limitações próprias. As propostas
experimentais aguardam implementação e verificação antes de uso em
investigações. A curadoria de instrumentos continua em seu fluxo de
elegibilidade.
[Folha de curadoria e referências](../catalog/sources/hio-contextos-e-respostas-candidatas.tsv)

### Atlas 0.185.0. Conhecimento e mudança percebida na memória

O estudo brasileiro do MIA fundamenta cinco recortes adicionais no
subdomínio existente de metamemória. Quinze indicadores distinguem
mudança percebida, condições consideradas ajustáveis, importância
da meta, preocupação situada e conhecimento declarado de exigências.
As sobreposições com características anteriores permanecem candidatas.

O roteiro original acompanha a mesma tarefa em duas ocasiões. Ele
conserva o registro inicial, as condições em cada ocasião, a origem do
indício e a possibilidade de abstenção quando falta comparabilidade.
O dossiê aponta para a referência do MIA, com a aplicação instrumental
bloqueada durante curadoria.
[Folha de curadoria](../catalog/sources/hio-metamemoria-conhecimento-e-mudanca.tsv) · [Estudo brasileiro](https://doi.org/10.1590/S0102-79722005000100011)

Cinco roteiros permitem omitir observações ou indicar informação
insuficiente. Os exemplos de risco e repouso são fictícios e dispensam
exposições, sensores, dados de saúde ou formulários PROMIS. As
atividades não identificam estágio fisiológico, intenção alheia
ou tipo metacognitivo pessoal.

### Atlas 0.186.0. Facetas de personalidade em episódios delimitados

A estrutura de facetas do BFI-2 orienta doze primeiros vínculos a
observáveis candidatos. Os recortes distinguem posição de concordância,
intenção esperada de conduta observada, trechos previstos de concluídos
e propriedade sensorial descrita de apreciação pessoal. As ocasiões,
as fontes e os dados em aberto delimitam cada observação.

Quatro roteiros originais oferecem coleta voluntária independente em
contextos de baixo impacto. A referência fundamenta o mapa de facetas.
A equivalência com itens, escalas ou medidas do BFI-2 exigiria estudos
próprios. A edição instrumental segue no fluxo de elegibilidade.
[Folha de curadoria](../catalog/sources/hio-facetas-bfi2-observaveis.tsv) · [Artigo de desenvolvimento do BFI-2](https://doi.org/10.1037/pspp0000096)

### Atlas 0.187.0. Ações observáveis e condições da tarefa

Dezesseis primeiros indicadores cobrem oito macrodomínios. Distinguem
semelhança sonora, correspondência escrita e som, origem do acionamento,
execução musical, critérios de criatividade e comportamentos situados.
Os desenhos de percepção e agência documentam as condições que teriam
de ser controladas. A temporização nominal pertence ao software e a
latência física requer calibração independente.

Três roteiros originais registram tentativas após um obstáculo, um padrão
escolhido antes de agir e a abertura e continuidade de um contato.
Preservam origem, contexto e as situações em que faltou oportunidade.
Descrições corporais usam cenas fictícias sem indução de sintomas.
[Folha de curadoria e fontes por indicador](../catalog/sources/hio-acoes-em-condicoes-distintas.tsv)

### Atlas 0.188.0. Critérios de escolha e resposta situada

Vinte e cinco observáveis candidatos dão primeiros vínculos a conceitos
de valores, respostas situadas, enfrentamento descrito em ficção e
condições sociais de uma prática. As definições distinguem a regra
vigente, o contexto de execução, a razão invocada e o que foi possível
observar. Os registros voluntários sobre terceiros omitem informações
identificáveis. Os roteiros também aceitam cenas fictícias.

Quatro roteiros originais registram continuidade de uma prática,
alcance esperado de uma escolha comum, respostas em duas situações
e apoio social fora da janela de execução. Mantêm condições, origem e
lacunas de comparação. O roteiro de duas situações pode usar o
acompanhamento longitudinal com as permissões e cadência do HMAA.
Os instrumentos de origem seguem a curadoria de edição e elegibilidade.
[Folha de curadoria e fontes por indicador](../catalog/sources/hio-criterios-e-respostas-situadas.tsv)

### Atlas 0.189.0. Desfechos condicionais de experimentos originais

Dezoito indicadores candidatos descrevem campos já registrados em sete
experimentos. O Atlas vincula a omissão verbal, recusa e interrupção
espacial, condições da janela prospectiva, os quatro tipos de resposta
de reconhecimento, abstenção voluntária, justificativas, procedimentos
aritméticos reportados e escolhas após troca de regra.

As fichas indicam o campo, a edição, a oportunidade de resposta, o
denominador pertinente e a procedência do dado. Os indicadores
do mesmo experimento podem compartilhar origem e entram no Atlas
pessoal por vínculo autorizado. Os registros descrevem a tarefa.
A medição de características psicológicas exige validação própria.
[Folha de curadoria e fontes por indicador](../catalog/sources/hio-desfechos-secundarios-por-condicao.tsv)

### Atlas 0.190.0. Condições de apoio e retorno

Dezoito primeiros observáveis tratam de condições de recompensa,
reação descrita em ficção, apoio social, participação no trabalho e
orientação em cenas esquemáticas. As fichas distinguem escolha e
retorno, oportunidade e uso de apoio, resposta e condição narrativa.
As observações de âmbito funcional mantêm o contexto da CIF. Avaliar
funções ou características exige procedimentos e evidências próprios.

Três roteiros permitem comparar espera ou esforço em uma vinheta,
registrar a oferta e o uso de apoio de pares e situar uma etapa de
trabalho. O relato preserva contexto, proveniência, consentimento
e opção de omitir detalhes pessoais.
[Folha de curadoria e fontes por indicador](../catalog/sources/hio-condicoes-de-apoio-e-recompensa.tsv)

### Atlas 0.191.0. Comparações longitudinais e fontes

Dezenove observáveis candidatos permitem cotejar versões de narrativas,
fontes de estudo, condições de criatividade e oportunidades de contato.
Dois conceitos recebem seu primeiro indicador. As demais fichas
complementam operações existentes com registros de execução, critérios
prévios, documentos ou ocasiões adicionais. O desenho de cada comparação
delimita o que se pode observar e de onde vem a informação.

Quatro roteiros permitem registrar mudança de sentido em uma história
fictícia, cotejar resumo e localização na fonte, registrar critério e
checagem de solução e comparar oportunidade de conversa e ocorrência
de contato. A pessoa pode indicar comparações em aberto. Dois registros
podem vir da mesma origem. Examinar independência e validade requer
evidência própria.
[Folha de curadoria e fontes por indicador](../catalog/sources/hio-comparacoes-longitudinais-e-fontes.tsv)

### Atlas 0.192.0. Execução observada e condições do delineamento

Vinte e um indicadores candidatos descrevem intervalos de tarefa,
interferência, atribuição de origem, planos, expressão afetiva,
julgamento e seleção de alvos. O novo subdomínio de seleção de alvos
distingue a amplitude e a largura nominal, ambas de delineamento,
do tempo registrado, da dispersão de pontos finais e das seleções
fora da região. A relação entre tempo e dificuldade é uma hipótese
a examinar em condições e modalidades comparáveis.
[Fitts, 1954](https://doi.org/10.1037/h0055392) · [MacKenzie, 1992, seções 2, 3.3 e 3.4](https://www.yorku.ca/mack/hci1992.html)

Os campos de seleção de alvos descrevem um desenho candidato em
coordenadas da interface. A instalação atual registra tempos de
software nas tarefas existentes. Medições físicas exigem instrumentos
e procedimento de calibração próprios. Dois novos roteiros voluntários
guardam um plano e sua execução e descrevem informações usadas em
uma estimativa fictícia. Ambos preservam o consentimento da coleta.
[Folha de curadoria](../catalog/sources/hio-execucao-e-delineamento-de-tarefas.tsv)

### Atlas 0.194.0. Trajetórias de prática e oportunidades situadas

Dezoito indicadores candidatos documentam repetições e pausas, alternativas
consideradas, oportunidades de agir, transições em diálogos fictícios e
condições de participação. Três recebem um primeiro vínculo direto com a
característica de origem. Os demais preservam os indicadores anteriores.
As fichas distinguem resultados contemporâneos, recordações posteriores,
hipóteses e oportunidades em aberto.

Dois roteiros originais, com consentimentos próprios, registram uma série
de prática e aspectos compartilhados e distintos em um grupo. Uma série
curta descreve o que aconteceu nas ocasiões escolhidas. Inferir a melhor
família de curvas, a contribuição causal da prática ou a intensidade da
pertença exige outro desenho.
[Folha de curadoria e fontes por indicador](../catalog/sources/hio-trajetorias-e-oportunidades.tsv)

### Atlas 0.195.0. Condições cognitivas e escolhas situadas

Vinte observáveis candidatos preservam o denominador da atenção sustentada,
as exposições de tarefas de memória, a versão do material linguístico
e a separação entre condição, resposta e interpretação. As propostas de
memória usam materiais originais. O contraste sobre concordância parte de
pesquisa em inglês e exige verificação própria na variedade de português
investigada. As condições de laboratório ainda precisam ser implementadas
quando a ficha descreve somente um desenho candidato.

Dois roteiros com consentimentos independentes documentam opções de
um plano em dois momentos e a interpretação de condições fictícias de
acesso a um recurso. As fichas preservam incerteza e lacunas e não
classificam a identidade, a competência ou a motivação da pessoa.
[Folha de curadoria e fontes por indicador](../catalog/sources/hio-condicoes-cognitivas-e-identidade.tsv)

### Atlas 0.196.0. Contexto, alternativas e mudança observada

Vinte e quatro indicadores candidatos descrevem condições de acesso,
recursos, regras de escolha, interrupções, revisões de entendimento e
mudanças contextuais em mais de dez macrodomínios. Preservam a origem e
as oportunidades que ficaram em aberto. Um novo vínculo direto enquadra
uma posição fictícia de profissional sobre participação cultural na CIF
sem converter a observação em medida funcional.

Dois roteiros originais com consentimento próprio situam uma releitura
após um evento e a descrição de uma alternativa de acesso a atividades
de convivência. O registro prospectivo e a lembrança posterior têm
procedências distintas. A mesma pessoa e o mesmo episódio podem
produzir registros dependentes.
[Folha de curadoria e fontes por indicador](../catalog/sources/hio-contexto-e-mudanca.tsv)

### Atlas 0.197.0. Campos descritivos de experimentos existentes

Vinte e dois indicadores candidatos vinculam campos registrados em
onze experimentos originais. O catálogo preserva os indicadores
principais, as edições e os consentimentos. O roteiro e a seção
processual do Atlas apontam para a condição e para o campo que
originam a observação. Conferir o denominador da condição e as
oportunidades omitidas antecede qualquer comparação.

Os campos incluem rejeições explícitas e respostas a recombinações,
trocas com chaves iguais ou diferentes e escolhas em dilemas de
formato, ordem e contexto. Vários campos de uma tarefa compartilham
origem. Referenciá-los no catálogo não cria vínculos de evidência
individual nem pontua uma característica psicológica.
[Folha de curadoria e fontes por indicador](../catalog/sources/hio-saidas-experimentais-compativeis.tsv)

### Atlas 0.198.0. Orientação da execução e prática

A edição da BCTO de 10 de novembro de 2026 fornece três agrupamentos e sete
procedimentos candidatos. A classificação transversal mantém os procedimentos
como classes de atividade. A hierarquia da fonte e a posição dos agrupamentos
nos macrodomínios do Atlas aparecem em colunas distintas. A folha conserva os
IRIs e a edição, e o manifesto da fonte conserva o digest do OWL e a licença.

Quatro operações do HIRS distinguem o acordo sobre um procedimento, a demonstração
de uma execução, a recomendação de prática e a recomendação para um contexto
semelhante. Outras duas separam o convite a imaginar a própria execução do
convite a lembrar um episódio de execução bem-sucedida. Em cada operação,
artefatos fictícios situam o agente, o referente, a janela e as condições de
observação. O registro separa ausência, indeterminação, omissão e recusa. A
operação documenta o que aparece no material e deixa em aberto seu efeito.

A classe BCTO de instrução da execução foi incluída com sua origem original.
Uma ficha que só retirasse a checagem de compreensão do indicador existente
`hirs110-instrucao-fornecida-com-checagem-de-entendimento` foi descartada por
sobreposição operacional. Os seis vínculos novos são candidatos. A edição
acrescenta três subdomínios, sete características e seis indicadores, com seis
primeiros vínculos diretos de natureza documental.
[Folha de curadoria](../catalog/sources/hio-procedimentos-de-orientacao-e-pratica-bcto.tsv) · [Fonte e edição](../catalog/sources/hio-metodos-bcto-v20261110-fontes.json)

### Atlas 0.199.0. Referentes e pistas em procedimentos documentados

A mesma edição da BCTO sustenta quatro agrupamentos e nove procedimentos
candidatos ligados a consequências, referências sociais, estímulos externos e
atenção à conduta. A indicação de ancestralidade no arquivo de origem é distinta
da localização num macrodomínio do Atlas. A operação proposta em cada nova ficha
é a leitura de uma situação fictícia com referente, ocasião e contraste definidos.

Uma matriz de consequências e um roteiro pareado de imaginação registram ações
diferentes. Na referência social, o expediente distingue o convite à comparação,
a avaliação atribuída e comunicada, a regra transmitida e a comunicação de mudança
de reação do mesmo grupo. Na atenção à conduta, distingue uma ação recém-apresentada
de uma opção já conhecida. Uma intenção que precede um lembrete deixa um registro
temporal diferente da associação anterior exigida para reconhecer a reapresentação
de uma pista. As operações não aferem efeito, memória ou propensão individual.

Os candidatos `007023` e `007027` foram excluídos neste recorte. O primeiro se
sobrepõe ao indicador de conteúdo e momento de devolutiva da execução. O segundo
descreve devolutiva de desfecho, cuja inclusão dependeria de revisão da distinção
entre execução e resultado no pai vigente. A ficha de opção oferecida `051020`
também ficou fora por sobreposição com alternativas já presentes no Atlas. O
lote acrescenta nove primeiros vínculos candidatos a procedimentos documentais.
[Folha de curadoria](../catalog/sources/hio-referentes-e-pistas-bcto.tsv) · [Fonte e edição](../catalog/sources/hio-metodos-bcto-v20261110-fontes.json)

### Atlas 0.200.0 e condições documentais no PIAAC C2

Três agrupamentos e nove condições documentais descrevem a configuração da
tarefa, as alterações da situação e o ambiente informacional no capítulo 4
sobre resolução adaptativa. A folha versionada aponta para os descritores
1a–1d, 2a, 2c, 2d, 3b e 3d. O arquivo arquivado do capítulo foi conferido pelo
SHA-256 já registrado na fonte `ocde-piaac-c2-2021-problema`. Os conceitos são
paráfrases da curadoria e os cenários são autorais. Itens, exemplos e escalas
do PIAAC ficam fora do lote.

Cada condição tem classe transversal `contexto` e um indicador de metadados
próprio. Os agrupamentos não recebem indicadores diretos. O cotejo preserva
as operações cognitivas vigentes de modelar situações, selecionar informação,
monitorar mudanças e deliberar sobre rotas. A nova transcrição documental
verifica estados, atributos, requisitos explícitos, disponibilidade e origem
antes de interpretar qualquer resposta. Alteração pertinente e impasse são
questões distintas. A segunda requer uma via antes viável que se torna
incompatível, enquanto a primeira pode ser observada sem plano prévio. O
contador de fontes distingue canais de apresentação e origens documentadas.
As condições e indicadores continuam candidatos. A cobertura documental deixa
em aberto dificuldade pessoal e parâmetros psicométricos.
[Lote reproduzível](../catalog/ontology-piaac-adaptive-task-contexts-batch.json) · [Ficha de curadoria](../catalog/sources/hio-condicoes-documentais-piaac-c2.tsv) · [Edição científica](https://doi.org/10.1787/4bc2342d-en)
