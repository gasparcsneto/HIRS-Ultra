# Pesquisa bibliográfica e revisão em lote

O SIRE consulta Crossref, Europe PMC e OpenAlex a partir dos oito planos
versionados em `catalog/sire-search.json`. O operador executa a busca
explicitamente, fora do servidor do laboratório. As requisições levam apenas
consultas bibliográficas públicas fixas e DOIs já registrados nos planos.
O processo dispensa acesso ao banco, ao navegador e aos arquivos de
participantes. O lote é limitado à primeira página de cada fonte.

| Fonte | Uso nesta revisão |
| --- | --- |
| Crossref | Busca, consulta exata de DOI e metadados de licença da publicação. [API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) |
| Europe PMC | Busca de referências biomédicas com identificadores da fonte, incluindo os registros MED quando retornados. [API](https://europepmc.org/RestfulWebService) |
| OpenAlex | Busca complementar na primeira página, sem chave. Paginação e limites de volume dependem da modalidade de acesso. [Autenticação](https://help.openalex.org/api/authentication/) |
| PubMed direto | E-utilities é o caminho para filtros MeSH e consultas PMID. Esta revisão recupera registros MED pela Europe PMC. [E-utilities](https://www.ncbi.nlm.nih.gov/books/NBK25501/) |
| SciELO | Fonte prioritária para conferência de versões brasileiras no portal e nas coleções oficiais. Os conectores generalistas também podem retornar artigos SciELO por DOI. [Portal de pesquisa](https://search.scielo.org/) |
| OSF | Fonte candidata para protocolos, pré-registros e materiais. Acesso e permissão de reuso devem ser avaliados por objeto. [API](https://developer.osf.io/) |

## Procedimento reproduzível

```sh
python3 scripts/sire_search.py mini-ipip-20-en whoqol-bref-ptbr > busca.json
python3 scripts/sire_review.py busca.json > revisao.json
python3 scripts/sire_review.py busca.json --review revisao.json --import-dir /pasta/de/revisoes
```

1. Guarde a captura com a versão e o SHA256 do plano, a data, a consulta,
   os provedores, os códigos de resposta e os identificadores. Registros
   são agrupados por DOI normalizado. Títulos iguais podem sugerir vínculo
   quando há um único DOI associado. Esse vínculo permanece provisório no
   registro de origem. DOIs conflitantes ficam em registros distintos.
2. O painel Rust valida a **sintaxe** HTTPS. O coletor registra recuperação
   de metadados e testa se o resolvedor DOI oferece uma rota, sem visitar
   o destino. Registra em campos próprios a disponibilidade do serviço e
   a correspondência do DOI no Crossref. O **conteúdo** fica pendente
   até a conferência do artigo pela equipe de curadoria.
3. No arquivo de revisão, preencha os registros efetivamente analisados.
   Identifique estudo primário, secundário ou documento oficial, grau de
   correspondência com a edição, desenho, amostra e limitações. Atribua
   domínio, direção e localização verificável para cada evidência. Inclua
   resultados contrários ou inconclusivos quando encontrados. Traduções
   precisam identificar a administração, a amostra e as alterações.
4. Registre a função e um identificador organizacional do revisor
   qualificado. O importador confere estrutura e integridade, vincula
   o lote ao SHA256 da captura e à edição do catálogo e recusa sobrescrita.
   A instituição confere a qualificação do responsável. A importação
   preserva a revisão fora do catálogo oficial, cuja alteração exige revisão
   humana e PR.

A licença retornada pelo Crossref refere-se à publicação e à versão
de conteúdo indicada. Investigue separadamente os direitos sobre o
formulário, interface de aplicação, tradução, pontuação e reprodução.
O tipo bibliográfico do indexador orienta a triagem. Rótulos de estudos de
validação e observacionais sinalizam possível estudo primário. A decisão sobre
origem primária, qualidade, validade e pertinência pertence ao revisor.

## Primeira bateria

A prioridade de investigação permanece na Mini-IPIP, pelo material
original e chave de pontuação disponibilizados pelo IPIP. Ainda é preciso
fechar a edição brasileira para a finalidade pretendida, a equivalência
digital e o enquadramento ético e profissional. O WHOQOL-BREF e o PROMIS
continuam com verificação de edição e direitos. Uma finalidade interna
descritiva, sem referência populacional, pode justificar a dispensa de
normas. A conformidade exige propósito, justificativa científica e
registro de revisão profissional. Comparações normativas e decisões
baseadas em população continuam dependentes das normas correspondentes.
[IPIP](https://ipip.ori.org/newPermission.htm) · [CFP/SATEPSI](https://satepsi.cfp.org.br/faq.cfm)

| Atividade | Finalidade na alpha |
| --- | --- |
| Educacional | Estudo de métodos e simulações na Academy |
| Autorreflexão | Diário e narrativa contextual com escopo próprio |
| Experimento | Observações do protocolo sintético e planejamento de desenho |
| Instrumento de pesquisa | Curadoria da edição e do protocolo pretendido antes de qualquer coleta |
| Teste psicológico privativo | Revisão de requisitos profissionais e regulatórios antes de qualquer aplicação |

As oito fichas continuam bloqueadas para aplicação. A seleção de artigos
e o registro de evidências servem à revisão humana.

A consulta versionada da forma curta do Mini-IPIP retornou oito
resultados no Crossref e um no Europe PMC. Os dois DOIs do
dossiê tinham redirecionamento registrado e metadados
correspondentes no Crossref. A consulta é uma triagem e a
equivalência brasileira permanece em avaliação por edição.
[Plano versionado do SIRE](../catalog/sire-search.json)
