# Scientific Knowledge Acquisition Engine

O SKAE consulta fontes para triagem e mantém um cache bibliográfico separado
do laboratório. Esta edição lê planos versionados do SIRE e 26 registros
adicionais de inventários, versões ou famílias de escalas identificados no
índice público do IPIP. A base anterior tinha 34 registros de descoberta.
A edição atual acrescenta 100 candidatos do Open Test Archive e um dossiê
ERQ, chegando a 135 registros de descoberta. O total inclui famílias,
versões e sobreposições entre índices. Dentro da seleção Open Test Archive,
os 100 títulos normalizados e DOIs são distintos. A seleção tem 88 entradas
em alemão, 11 em inglês e uma em espanhol. O marco de 400+ permanece no plano. [Índice IPIP](https://www.ipip.ori.org/newMultipleconstructs.htm)

## Operação

Use uma pasta privada já existente para o cache e os arquivos de revisão.

```sh
python3 scripts/skae.py --cache /pasta/privada/skae.sqlite3 acquire ipip-bfas mini-ipip-20-en --provider crossref --pages 2
python3 scripts/skae.py --cache /pasta/privada/skae.sqlite3 queue SHA_DO_LOTE
python3 scripts/skae.py --cache /pasta/privada/skae.sqlite3 import-review SHA_DO_LOTE /pasta/privada/revisao.json
```

A aquisição usa cursores de Crossref e Europe PMC, até 20 referências por
página e dez páginas por consulta em cada chamada. Só transmite consultas
públicas dos planos. Registra provedor, consulta, versão do manifesto,
instante da captura e hash de cada página. Reaproveita páginas salvas.
Ao ocorrer falha transitória, preserva o ponto de retomada e o horário
permitido pelo provedor, conforme `Retry-After` quando disponível. Se o
provedor recusar um cursor expirado, faça uma nova captura em outro cache
para preservar o lote anterior. Alterações no manifesto geram um índice
de cache separado.

DOIs normalizados agrupam referências com as origens preservadas.
Títulos correlatos e DOIs divergentes rendem alertas de revisão, com a
deduplicação condicional documentada no SIRE. Os candidatos só recebem
ligações verificadas no catálogo público. A associação entre BFAS e Atlas
vem da tabela de aspectos do IPIP. Uma obra localizada por consulta só é
promovida após revisão de sua pertinência à edição.

A fila é derivada de um lote imutável. A importação vincula o parecer ao
seu SHA, exige localização das evidências e conserva achados favoráveis,
contrários e inconclusivos. Candidatos de descoberta requerem dossiê antes
de aceitar uma correspondência exata. A avaliação metodológica exige
revisor qualificado. O agente de descoberta resume a origem e o agente de
revisão confere o contrato, com interpretação sob responsabilidade humana.

## Fontes e limites

| Fonte | Situação nesta edição |
| --- | --- |
| Crossref e Europe PMC | Adaptadores paginados do SKAE. [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/tips-for-using-the-crossref-rest-api/) · [Europe PMC](https://europepmc.org/RestfulWebService) |
| OpenAlex e PubMed | Primeira página OpenAlex no SIRE. O SKAE pode recuperar registros MED pela Europe PMC. Cursores autenticados do OpenAlex e consulta PubMed direta permanecem para outra edição. [OpenAlex](https://help.openalex.org/api/authentication/) · [E-utilities](https://www.ncbi.nlm.nih.gov/books/NBK25501/) |
| IPIP e APA PsycTests | Descoberta de famílias documentadas no índice IPIP. Os direitos das famílias originais associadas e dos registros PsycTests exigem conferência própria. [Permissões IPIP](https://www.ipip.ori.org/newPermission.htm) · [Campos PsycTests](https://www.apa.org/pubs/databases/psyctests/field-guide.aspx) |
| SciELO e OSF | Conferência manual de artigos brasileiros, protocolos e licenças por objeto. [SciELO](https://search.scielo.org/) · [OSF](https://developer.osf.io/) |
| Cognitive Atlas e CogPO | Fontes candidatas de conceitos e paradigmas. A importação de ontologia exige verificar licença, identificadores e correspondência semântica. [Cognitive Atlas](https://www.cognitiveatlas.org/api) · [CogPO](https://bioportal.bioontology.org/ontologies/COGPO?p=summary) |
| PsyToolkit e SATEPSI | Biblioteca de tarefas e fonte de revisão profissional. Equivalência de aplicação e situação de uso continuam verificadas por edição e finalidade. [PsyToolkit](https://www.psytoolkit.org/experiment-library/) · [SATEPSI](https://satepsi.cfp.org.br/faq.cfm) |

O SIRE conserva em `reported_access` a indicação de acesso, edição,
licença e página informadas pelo OpenAlex. O texto integral continua
com verificação pendente. Na triagem da taxonomia de Scherer, o índice
indicou acesso verde e CC BY. O depósito identificado exibiu o resumo
e marcou o arquivo principal como restrito. A decisão de incorporar
material depende da versão e das condições verificadas na fonte.
[Registro indexado](https://openalex.org/W2140535904) ·
[Depósito da Universidade de Genebra](https://archive-ouverte.unige.ch/unige:97810)

O Atlas 0.6.0 acrescenta os dez aspectos candidatos do BFAS sob um
subdomínio com fonte identificada. As traduções são rótulos de curadoria.
A equipe revisa sobreposições com a taxonomia anterior e conserva os 50
macrodomínios e as metas de expansão. [Tabela BFAS](https://www.ipip.ori.org/BFASTable.htm)

## Seleção Open Test Archive

Foram consultadas seis páginas públicas do DataCite, 563 registros da
consulta `prefix:10.23668 AND types.resourceType:test` vinculados a
`gesis.psycharc`. A triagem manual excluiu anexos, variantes explícitas
e títulos ambíguos. O recorte divulgável guarda título, DOI, ano, idioma
e origem. Os metadados DataCite são CC0. Cada instrumento e seus anexos
têm condições próprias, ainda sob revisão. A edição portuguesa ou
brasileira, a evidência primária e a elegibilidade permanecem em aberto
para os registros em triagem.
[Arquivo PsychArchives](https://www.psycharchives.org/en/browse/) · [Licença dos metadados](https://support.datacite.org/docs/harvesting-datacite-doi-metadata)

O verificador reproduz o cruzamento com uma cópia guardada das seis páginas.
Execute `python3 scripts/skae_ota.py PAGINA1.json PAGINA2.json PAGINA3.json PAGINA4.json PAGINA5.json PAGINA6.json`.
Nesta captura, o verificador encontrou 100 correspondências e nenhuma
ausência. SHA256 da seleção `bbdd65aa17e48ee013cd48d46b5425219d704f66436f8709c3aad0be66128ca4`.

A expansão 1.2.0 acrescenta 40 registros de NIH Toolbox e PhenX.
Os índices de descoberta têm 177 registros, dos quais 144 são
classificados como instrumentos, 17 como versões e 16 como famílias.
Somados aos 13 dossiês SIRE, o planejador carrega 190 registros.
Esses números contam registros em seu índice. A contagem de
instrumentos únicos ainda depende da reconciliação entre edições
e catálogos. Os registros novos são bibliográficos e seguem
para revisão de edição, direitos e adequação à finalidade.
[NIH Toolbox](https://nihtoolbox.org/domain/cognition/) · [PhenX](https://phenxtoolkit.org/protocols)

Na expansão 1.3.0 as quatro tarefas do PsyToolkit são registros por
versão e preservam o identificador da família. O SIRE passa a 15
dossiês e o SKAE carrega 195 registros após conciliar o candidato
Johnson 120 entre os dois índices pela fonte e pelos construtos.
O Johnson 120, o Maples 120 e a forma de Goldberg de 300 itens
mantêm rastros distintos. A meta de 200 instrumentos distintos
segue pendente. [Biblioteca PsyToolkit](https://www.psytoolkit.org/experiment-library/) · [Prontidão instrumental](prontidao-instrumental.md)

O SKAE carrega 197 registros após catalogar as traduções de Pontarolo
e de Brockveld como versões distintas. A forma de Maples já estava
na descoberta e agora tem dossiê próprio, preservando uma única
entrada pelo identificador conciliado. O SIRE totaliza 16 dossiês.
O catálogo de descoberta vincula quatro candidatos a indicadores
operacionais do Atlas. A meta de 200 instrumentos distintos
continua em aberto. [Revisão humana do IPIP](revisao-humana-ipip.md)


## Expansão da curadoria na v0.2.0-alpha

O manifesto passa de 197 para **210 registros rastreáveis**. A
classificação publicada contém 156 registros com tipo instrumento,
24 versões, 16 famílias e 14 dossiês sem tipo explícito. Alguns
registros podem cobrir o mesmo instrumento por fontes diferentes, a
exemplo do ERQ. O marco de 200 instrumentos distintos depende da
reconciliação de edição, títulos, fonte e família. As 100 entradas
do Open Test Archive foram preservadas.

Os 13 registros novos incluem ATQ padrão e forma curta, T&P,
cinco instrumentos de desenvolvimento do temperamento, MFQ-2,
A-DMC, Youth-DMC, Decision Outcome Inventory e o protocolo de
pensamento criativo do PISA 2022. O ATQ padrão e o T&P receberam
dossiês individuais. Idade e finalidade de aplicação continuam
vinculadas à edição. A triagem infantil e escolar amplia o
catálogo e fica fora da aplicação individual adulta.
[Diretório Rothbart](https://research.bowdoin.edu/rothbart-temperament-questionnaires/instrument-descriptions/) · [T&P](https://pubmed.ncbi.nlm.nih.gov/27001022/) · [MFQ-2](https://pubmed.ncbi.nlm.nih.gov/37589704/) · [A-DMC](https://sjdm.org/dmidi/Adult_-_Decision_Making_Competence.html) · [Youth-DMC](https://sjdm.org/dmidi/Youth_-_Decision_Making_Competence.html) · [Decision Outcome Inventory](https://sjdm.org/dmidi/Decision_Outcome_Inventory.html) · [PISA](https://www.oecd.org/en/topics/sub-issues/creative-thinking/pisa-2022-creative-thinking.html)

## Reconciliação de linhagens instrumentais

`python3 scripts/skae.py reconcile` reconcilia os 246 registros de
descoberta e dossiês. Há **205 identidades rastreáveis** pelo critério
bibliográfico da implementação. São 57 identidades ligadas por decisão
documental e 148 registros autônomos com identidade provisória.
Há 20 famílias ou bibliotecas e quatro casos sem identidade resolvida.
O marco de 200 é superado no catálogo candidato. A confirmação
individual de todas as identidades provisórias permanece aberta.

Os vínculos usam identificadores estáveis, fonte, classe e edição
imediatamente relacionada quando identificada. BFI-2-S e BFI-2-XS
permanecem formas independentes, ligadas à geração BFI-2. Registros
ERQ em idiomas diferentes preservam a própria versão. Formas IPIP,
paradigmas Flanker e edições do COPE mantêm seus registros. A revisão
recusa ciclos, ausência de fonte, pai inexistente e pais de outra
linhagem. Para títulos normalizados iguais sem evidência de
correspondência, o sistema registra uma pendência e não funde
automaticamente as fichas. Direitos, população e propriedades de
medida não migram de uma forma para outra.

A expansão incluiu instrumentos de motivação, educação, trabalho,
experiência digital, atividade física e regulação emocional do
diretório SDT. As páginas dos desenvolvedores comprovam a existência
da ficha e sua origem. As finalidades dos instrumentos e as condições
específicas para aplicação permanecem vinculadas à edição.
[Diretório oficial SDT](https://selfdeterminationtheory.org/questionnaires/)

## Identidades documentadas na integração com o Atlas

O SKAE reúne 247 registros e 209 identidades rastreáveis,
com 65 documentadas e 144 provisórias. Quatro registros
provisórios ganharam identidade documental por correspondência
entre metadados DataCite e o estudo primário. São SSES, GAINS,
Personal Globe Inventory e Berlin Multi-Facet Personality
Inventory. O DataCite identifica no depósito a licença de uso
científico restrito para SSES, CC BY-SA 4.0 para GAINS e PGI
e CC BY 4.0 para o inventário de Berlim. O alcance desses termos
por arquivo, idioma, método e uso precisa de revisão.
[DataCite SSES](https://api.datacite.org/dois/10.23668/psycharchives.22295) · [DataCite GAINS](https://api.datacite.org/dois/10.23668/psycharchives.4589) · [DataCite PGI](https://api.datacite.org/dois/10.23668/psycharchives.4545) · [DataCite Berlim](https://api.datacite.org/dois/10.23668/psycharchives.4434)

Quatro registros IPIP antes sem identidade canônica receberam fichas
pela documentação oficial. O Mini-IPIP6 de 24 itens, com domínio
de Honestidade–Humildade, tem identidade própria. As formas VIA-R
de 24 escalas, Core Strengths de três escalas e a seleção Rasch
continuam distintas no catálogo. Derivação e semelhança de nomes
são evidências de linhagem, com equivalência psicométrica ainda
pendente por edição.
[Mini-IPIP6](https://ipip.ori.org/MiniIPIP6Table.htm) · [IPIP-VIA-R](https://ipip.ori.org/IPIP-VIA-R_Table.html) · [Core Strengths](https://ipip.ori.org/IPIP-VIA-R-core-strengths_Table.html) · [Rasch VIA](https://ipip.ori.org/RaschVIATable.htm)

O SIRE passa a 22 dossiês. A adaptação brasileira da SSES publicada
em 2021 foi registrada como tradução com procedência do depósito
em inglês e estudo de adaptação. O SIRE conserva o delineamento da
amostra brasileira e as pendências de confiabilidade para o uso
individual, edição, chave, direitos, modalidade digital e revisão
profissional. A autorização de aplicação permanece bloqueada.
[Estudo original](https://doi.org/10.1016/j.appet.2017.10.003) · [Adaptação brasileira](https://doi.org/10.1590/0102-311X00025321)

## Curadoria por implementação, edição e adaptação brasileira

O SKAE tem 249 fichas e 210 identidades rastreáveis. São 99
documentadas e 111 provisórias. Trinta e três identidades
provisórias foram reconciliadas com documentação dos mantenedores
ou com estudo original. O TCI-R adicionou uma identidade, e
o IMI-Teq Br foi vinculado à linhagem do IMI. A revisão incluiu
implementações de cognição NIH Toolbox, edições temperamentais
Rothbart, escalas de autodeterminação, formas do IPIP, tarefas
de decisão, GACS-24 e a avaliação educacional PISA 2022.
A idade e a implementação fazem parte da identificação. Uma
implementação NIH não torna equivalentes as formas homônimas
de outros protocolos.
[NIH Toolbox](https://nihtoolbox.org/domain/cognition/) · [Rothbart](https://research.bowdoin.edu/rothbart-temperament-questionnaires/instrument-descriptions/) · [IMI](https://selfdeterminationtheory.org/intrinsic-motivation-inventory) · [BFAS](https://doi.org/10.1037/0022-3514.93.5.880) · [PISA criatividade](https://doi.org/10.1787/471ae22e-en)

O SIRE tem 24 dossiês. As duas fichas novas identificam o TCI-R
de Gonçalves e Cloninger e o IMI-Teq Br de Nunes e Darin. A
amostra de conveniência e a exceção da faceta NS1 permanecem no
dossiê TCI-R. A ficha IMI limita o contexto a tarefas de
produtos interativos e distingue a licença do artigo dos
direitos sobre a edição e sua incorporação em software. O
TPAE acompanha as duas adaptações em curadoria. O pacote IPIP e
as formas bloqueadas continuam sujeitos aos mesmos critérios
de aplicação.
[TCI-R brasileiro](https://doi.org/10.1016/j.jad.2009.11.007) · [IMI-Teq Br](https://doi.org/10.5753/jbcs.2024.4305)

O protocolo bibliográfico do TCI-R brasileiro agora inclui o estudo
espanhol que apresenta separadamente a forma revisada completa e
a forma abreviada TCI-140. A Tabela 1 identifica as facetas usadas
na curadoria do Atlas. A consistência insuficiente relatada em parte
das facetas motiva revisão por edição e nível de análise. A aplicação
brasileira permanece bloqueada enquanto direitos, precisão individual,
modalidade digital e enquadramento profissional aguardam confirmação.
[TCI-R e TCI-140](https://doi.org/10.7717/peerj.1481) · [Estudo brasileiro](https://doi.org/10.1016/j.jad.2009.11.007)
## EROS, identificação por edição

O catálogo vinculou a edição original de 2011 e a versão em português
estudada em Portugal a uma identidade canônica. Os dois resumos primários
estão disponíveis no editor. O original relata quatro fatores e registra
convergência entre autorrelato e relatos de outras pessoas em 50 díades.
A versão portuguesa foi estudada em 390 adultos em psicoterapia e
relata invariância entre os sexos avaliados. A consulta bibliográfica
teve correspondência com a versão portuguesa. A edição brasileira,
a autorização do formulário, a pontuação, a equivalência digital e
o enquadramento profissional ficam pendentes. A aplicação segue
bloqueada para as duas versões.
[Edição original](https://doi.org/10.1007/s12144-011-9099-9) ·
[Edição portuguesa](https://doi.org/10.1007/s12144-022-04021-x)

## MAIA-2, direitos e limites da edição original

Os autores declaram domínio público para a forma original de 37 itens.
O SIRE registra a declaração e preserva a distinção entre direitos dessa
edição, condições de traduções e elegibilidade no HIRS. O CFA da metade
confirmatória da amostra de visitantes de museu teve índices RMSEA e
SRMR aceitáveis segundo o estudo. CFI e TLI ficaram aquém dos critérios
de ajuste. A consulta ao portal institucional retornou HTTP 403. O
suplemento oficial da PLOS identifica o formulário original com seis
categorias de 0 a 5 e as oito médias separadas. A conferência do DOCX
encontrou 37 posições únicas distribuídas em grupos de 4, 6, 5, 7, 5,
4, 3 e 3, com nove inversões. O SHA-256 do arquivo consultado é
`07bee278c611112f0e5b2b889db8bc5360a7989920ac96d5872c8dcd316c4c98`.
O suplemento examinado não fornece tratamento para faltantes. O estudo
original descreve questionários em tablets preenchidos por visitantes
do museu que compreendiam inglês. A equivalência digital com a
interface HIRS, a versão brasileira, a interpretação individual e o
enquadramento da finalidade ainda exigem revisão. A aplicação segue
bloqueada.
[Artigo primário e resultados confirmatórios](https://doi.org/10.1371/journal.pone.0208034) · [Formulário e instruções originais S1](https://doi.org/10.1371/journal.pone.0208034.s001)

## SCS-SF, evidência brasileira extraída da forma longa

Rocha, Pereira e Peluso analisaram 334 universitários brasileiros que
responderam on-line à SCS de 26 itens de Souza e Hutz. Os autores
selecionaram 12 respostas para a análise da forma breve. As posições
informadas no artigo correspondem aos seis pares das chaves
publicadas. A correlação de 0,97 entre os totais tem sobreposição de
itens e participantes. A análise exploratória favoreceu um fator, e
a confirmatória favoreceu o bifator entre os modelos testados. O alfa
foi 0,87 no total e variou de 0,56 a 0,75 nos fatores específicos.
Os autores recomendam o total da forma breve. A precisão para
acompanhar mudança individual permanece indeterminada.
[Estudo primário brasileiro](https://doi.org/10.34019/1982-1247.2022.v16.31549) · [Publicação original da SCS-SF](https://doi.org/10.1002/cpp.702)

A documentação da autora permite uso da forma curta original e
tradução sob as condições publicadas. Ela descreve seis inversões e
média para o total, enquanto a publicação original usou soma. Essa
documentação não resolve a reprodução da redação brasileira no
software, a regra de faltantes ou a equivalência de uma aplicação
autônoma de 12 itens. A descrição da escala preserva a decisão de
elegibilidade em revisão e os materiais permanecem fora do repositório.
[Chave e permissões da forma curta](https://self-compassion.org/wp-content/uploads/2021/03/SCS-SF-information.pdf) · [Forma longa brasileira](https://self-compassion.org/wp-content/uploads/2018/05/BrazilianPortugueseSCS.pdf)

## CSIP, edição original e adaptação brasileira

A identidade canônica existente preserva a versão alemã do Open Test
Archive. Foram incorporadas a edição original e a adaptação brasileira
do CSIP. O manuscrito original descreve um ajuste próximo ao modelo
circunplexo, com discrepâncias em algumas correspondências com outras
medidas. Os autores da adaptação brasileira relatam estrutura
circunplexa em duas amostras adultas e estabilidade em oito meses.
A licença CC BY-NC 4.0 consta no registro do artigo brasileiro. A
incorporação da edição ao software, a pontuação, a equivalência digital
e o enquadramento profissional permanecem em revisão. Os dossiês
preservam a identidade independente do IIP-C e mantêm a aplicação
bloqueada.
[Estudo original](https://doi.org/10.1037/pas0000505) ·
[Estudo brasileiro](https://doi.org/10.1027/2698-1866/a000050)

## BIS-11, estruturas e regras por edição

O SIRE reconhece a edição original e a edição brasileira estudada em
adultos. A análise brasileira de componentes e o estudo com 3.053
adultos foram mantidos como referências distintas. Neste último, a
regra alternativa de dois fatores atingiu o critério de consistência
adotado pelo estudo. A regra original apresentou resultados inferiores
segundo esse critério. O dossiê registra também o corrigendum publicado.
Direitos, formulário exato, regra de interpretação, equivalência digital
e enquadramento seguem pendentes. A aplicação permanece bloqueada.
[Estudo adulto](https://doi.org/10.1590/1516-4446-2014-1599) ·
[Corrigendum](https://doi.org/10.1590/1516-4446-2019-0002)

### Collective Self-Esteem Scale (CSE)

O DOI identifica a edição original de 1992 em inglês. O resumo do artigo primário
declara quatro subescalas e cita evidências em três estudos. A revisão do texto
integral, o formulário e a chave exatos, os direitos de reprodução e tradução,
eventuais evidências brasileiras e digitais e o enquadramento profissional estão
pendentes. O dossiê permanece com aplicação restrita. Os roteiros HMAA do Atlas
coletam registros descritivos originais com consentimento próprio.
[Publicação primária](https://doi.org/10.1177/0146167292183006)

### DERS-36 e DERS-16

A identidade canônica agrupa a forma longa de 2004, a forma breve de
Bjureberg e três registros de publicação relativos às aplicações
brasileiras. O estudo da DERS-16 incluiu amostras na Suécia e nos Estados
Unidos, com conteúdo de cinco dos seis domínios originais. As duas formas
brasileiras analisadas por Miguel e colaboradores preservam suas próprias
ligações de edição. A adaptação relatada por Cancian e colaboradores tem
registro documental próprio e correspondência de formulário a confirmar.
[Forma original](https://doi.org/10.1023/b:joba.0000007455.08539.94) · [Forma breve, métodos](https://pmc.ncbi.nlm.nih.gov/articles/PMC4882111/) · [Miguel et al., PMID 27717003](https://pubmed.ncbi.nlm.nih.gov/27717003/) · [Cancian et al., PMID 30234889](https://pubmed.ncbi.nlm.nih.gov/30234889/)

Miguel e colaboradores relatam limitação nos índices de validade e
confiabilidade do domínio de consciência na forma longa em 725 adultos
voluntários. Cancian e colaboradores relatam reprodução dos seis fatores
na sua amostra de conveniência com 377 participantes. Esses achados
permanecem vinculados aos respectivos desenhos. A licença do artigo
brasileiro e os direitos sobre o formulário requerem verificação separada.
As cinco entradas preservam o bloqueio de aplicação.
[Comparação brasileira das formas](https://doi.org/10.1002/jclp.22404) · [Adaptação brasileira e licença do artigo](https://doi.org/10.1590/2237-6089-2017-0128)

### GCOS e PTQ

A GCOS tem três subescalas na publicação de 1985. A forma original de 12
vinhetas é identificada no diretório institucional. O acesso a um formulário
público não esclarece todos os direitos de tradução, apresentação no
software e distribuição. A busca bibliográfica inicial por uma aplicação
brasileira da edição exata foi inconclusiva.
[Publicação primária](https://doi.org/10.1016/0092-6566(85)90023-6) · [Diretório institucional](https://selfdeterminationtheory.org/general-causality-orientations-scale/)

As versões alemã e inglesa do PTQ permanecem separadas na mesma linhagem.
O estudo 2 incluiu 494 pessoas e utilizou coleta web. Os autores relatam
invariância parcial entre amostras. A edição inglesa foi traduzida e
retrotraduzida no estudo. O artigo informa CC BY 3.0 e contém um apêndice
com o PTQ. As condições para incorporar cada forma requerem verificação
do artefato e da finalidade. Permanecem pendentes a confirmação de uma
edição brasileira, a equivalência digital para o HIRS e a revisão profissional.
As três entradas desta etapa permanecem bloqueadas para aplicação.
[Estudo de desenvolvimento, métodos e apêndice](https://pmc.ncbi.nlm.nih.gov/articles/PMC3042595/) · [Licença do artigo](https://creativecommons.org/licenses/by/3.0/)
## MMQ brasileiro de 2016

O estudo de Simon, Ávila, Vieira e Bottino identifica os formulários
brasileiros resultantes de duas traduções independentes, reconciliação
e retrotradução. A adaptação acompanha a mesma identidade do MMQ
original, com edição própria. São 57 itens em três subescalas de
satisfação, habilidade percebida e estratégias, com cinco categorias
de resposta e referência às últimas duas semanas. O estudo administrou
as subescalas em ordem fixa, individualmente e com entrevistador
disponível. [Estudo brasileiro](https://pmc.ncbi.nlm.nih.gov/articles/PMC5642402/) · [Estudo original](https://doi.org/10.1093/geronb/57.1.P19)

A amostra brasileira incluiu 30 pessoas de 60 a 96 anos após triagem.
Os alfas foram 0,89, 0,87 e 0,75 na ordem das subescalas. As correlações
de Pearson após três meses foram 0,80, 0,74 e 0,75. O estudo relata
associações convergentes com subescalas do MIA e ausência de associação
com os testes cognitivos aplicados. A evidência caracteriza
metamemória autorrelatada em uma amostra de conveniência. Avaliar
mudança individual e generalizar a outros adultos exigem evidências
adicionais. [Métodos e tabelas 1, 3 e 4](https://pmc.ncbi.nlm.nih.gov/articles/PMC5642402/#sec10)

A revisão de direitos deve conferir a autorização específica para
o formulário brasileiro e sua incorporação em software. O exame
profissional deve cobrir a finalidade, o suporte prestado pelo
entrevistador, a equivalência da modalidade autônoma, a chave e o
tratamento de faltantes. O dossiê mantém a aplicação bloqueada.
[Decisões humanas](../HUMAN_ACTION_REQUIRED.md#ordem-de-trabalho-e-responsabilidades)

## MIA brasileiro de 2005

O questionário MIA tem identidade própria e é a referência de
metamemória usada no estudo brasileiro para comparar o MMQ. O estudo
de Yassuda, Lasca e Neri identifica a forma brasileira de 108 questões
em sete subescalas, com tradução e retrotradução. A publicação mostra
a primeira página e indica a obtenção da forma integral com a autora.
O índice do PubMed identifica o artigo original de Dixon, Hultsch e
Hertzog. [MIA brasileiro](https://doi.org/10.1590/S0102-79722005000100011) · [Artigo original](https://pubmed.ncbi.nlm.nih.gov/3249770/)

A amostra de conveniência reuniu 33 universitários jovens e 27 pessoas
idosas vinculadas a organizações comunitárias. O alfa total informado
foi 0,79. A subescala Controle apresentou menor consistência, e as
correlações teste–reteste de três meses tiveram magnitudes variadas.
O estudo encontrou diferenças entre grupos em algumas subescalas
e associações MIA–MSEQ sem significância estatística. Os autores
discutem tamanho amostral e diferenças de operacionalização.
[Métodos e resultados](https://www.scielo.br/j/prc/a/rF3vWMDr6BXk69znYnCSsMq/?lang=pt)

A página SciELO apresenta CC BY-NC 4.0 para o artigo. O dossiê
mantém pendentes os direitos sobre o formulário completo e a chave,
a equivalência no navegador e a revisão da finalidade. A aplicação
permanece bloqueada.
[Licença publicada](https://www.scielo.br/j/prc/a/rF3vWMDr6BXk69znYnCSsMq/?lang=pt)

### Duas publicações brasileiras da PSS-10

O SKAE preserva a implementação PhenX e identifica o capítulo de Cohen
e Williamson de 1988 como referência da forma de 10 itens. As fichas
de Reis, Hino e Añez, de 2010, e da forma reduzida de Luft e colegas,
de 2007, ficam na mesma identidade instrumental com edições separadas.
A publicação de Luft também examina a forma completa de 14 questões.
[Capítulo de origem](https://www.cmu.edu/dietrich/psychology/stress-immunity-disease-lab/scales/pdf/cohen,-s.--williamson,-g.-1988.pdf) · [PhenX](https://phenxtoolkit.org/protocols/view/180801)

Reis e colegas analisaram 793 docentes de universidades federais do
sul do Brasil, com questionários por correio. Reportaram alfa total
de 0,87 e reteste de 0,86 após sete dias em 24 participantes. Nas duas
metades da amostra, a análise exploratória por componentes principais
e a confirmação comparam uma solução de dois fatores e uma de segunda
ordem. A Tabela 3 registra CFI de 0,88 e 0,92 respectivamente. O método
apresenta códigos de resposta de 1 a 5 e faixa total de 0 a 40. A
codificação aplicada e a regra de faltantes devem ser conferidas na
edição autorizada. [Estudo primário de Reis, Hino e Añez](https://doi.org/10.1177/1359105309346343)

Luft e colegas entrevistaram 76 pessoas de 60 a 84 anos. Reportaram
alfa de 0,83 para a forma de dez questões e de 0,82 para a de quatorze,
com um e dois fatores na análise exploratória, respectivamente. A
publicação descreve cinco categorias codificadas de 0 a 4 na forma
completa e procedimentos de confirmação durante a entrevista. A
forma reduzida continua dependente de conferência de chave e de
comparabilidade com uma aplicação autônoma no navegador.
[Estudo primário de Luft e colegas](https://doi.org/10.1590/S0034-89102007000400015)

O laboratório da escala direciona pedidos de permissão ao ePROVIDE
e orienta consultar os tradutores para autorizações das traduções.
A documentação do estudo e a disponibilidade da fonte permitem
identificar cada edição. A aplicação privada no HIRS depende da
correspondência do formulário, dos direitos específicos, da evidência
de modalidade e da avaliação profissional. Os 285 planos preservam
226 identidades documentadas. As duas novas fichas permanecem bloqueadas.
[Procedimento institucional de solicitação](https://www.cmu.edu/dietrich/psychology/stress-immunity-disease-lab/scales/index.html)
