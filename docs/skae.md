# Scientific Knowledge Acquisition Engine

O SKAE consulta fontes para triagem e mantém um cache bibliográfico separado
do laboratório. Esta edição lê planos versionados do SIRE e 26 registros
adicionais de inventários, versões ou famílias de escalas identificados no
índice público do IPIP. São 34 registros de descoberta incluindo os oito
dossiês anteriores. Essa contagem inclui edições distintas e famílias.
A prioridade é chegar a pelo menos 100 candidatos documentados antes do
marco de 400+. [Índice IPIP](https://www.ipip.ori.org/newMultipleconstructs.htm)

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

O Atlas 0.6.0 acrescenta os dez aspectos candidatos do BFAS sob um
subdomínio com fonte identificada. As traduções são rótulos de curadoria.
A equipe revisa sobreposições com a taxonomia anterior e conserva os 50
macrodomínios e as metas de expansão. [Tabela BFAS](https://www.ipip.ori.org/BFASTable.htm)
