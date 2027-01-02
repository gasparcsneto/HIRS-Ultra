# Lote Accelerated 30 — Decisões do proprietário sobre as 3 fontes sem referência e os 6 indicadores sem operacionalização

**Data:** 2027-01-02 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `3a1c4d7af484a77471e20bfbdf643c18c34d6715` (após o Lote 29, PR #104).
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos. Nenhuma referência foi inventada.

As decisões ficam registradas neste documento e nos documentos de auditoria, porque os arquivos de governança (`AGENTS.md`, `docs/plano-diretor.md`, `docs/haes*.md`, `docs/perfil-accelerated-haes.md`, `scripts/haes*.py` e `HUMAN_ACTION_REQUIRED.md`) estão sendo editados em paralelo por outro agente e não foram tocados.

## 1. Decisão 1 — as 3 fontes sem referência (2027-01-02, 00:50 UTC-3)

O proprietário, Gaspar da Silveira Neto, decidiu: ligar cada fonte, como proveniência adicional (`source_ids`), ao nó ou aos nós que ela documenta claramente, sem mudar rótulos, definições ou outro conteúdo; se não houvesse nó claro, registrar a fonte como fonte de contexto intencional em lista versionada.

As 3 fontes apontadas por `scripts/audit_scientific_references.py` (`unused_source_ids`) tinham nó claro, e todas foram ligadas. Nenhuma ficou como fonte de contexto.

| Fonte | Conteúdo registrado da fonte | Nós ligados (revisão 2) | Justificativa descritiva |
| --- | --- | --- | --- |
| `nih-pattern-comparison` | "NIH Toolbox. Pattern Comparison Processing Speed Test.", `https://nihtoolbox.org/test/pattern-comparison-processing-speed/` | `nih-velocidade-comparacao-visual`, `nih-comparacao-correta-indicador` | `nih-velocidade-comparacao-visual` ("Velocidade de comparação visual") é o construto do NIH Toolbox cuja definição descreve a rapidez para indicar se dois estímulos correspondem ou são diferentes, e é `parte_de` `nih-processamento-rapido`. `nih-comparacao-correta-indicador` ("Comparações visuais corretas no tempo da tarefa") `operacionaliza` esse construto, e sua definição fala da "janela cronometrada da comparação de padrões". |
| `nih-toolbox-motor-domain-index-2026` | "NIH Toolbox. Motor Assessments. Classificação exibida no índice oficial...", `https://nihtoolbox.org/domain/motor/` | `nih-tbm-destreza`, `nih-tbm-forca`, `nih-tbm-equilibrio`, `nih-tbm-locomocao`, `nih-tbm-resistencia` | Os cinco subdomínios têm rótulo "… no domínio motor NIH Toolbox" e, na folha `catalog/sources/hio-dominios-afetivo-e-motor-nih-toolbox.tsv`, registram a categoria da fonte (Dexterity, Strength, Balance, Locomotion, Endurance). A fonte foi cadastrada no mesmo lote desses nós (`catalog/ontology-nih-emotion-and-motor-batch.json`). É o paralelo do índice de emoção `nih-toolbox-emotion-domain-index-2026`, já citado pelas facetas `nih-tbe-*`. |
| `patrick-curtin-tellegen-mpq-bf-2002` | "Patrick, Curtin e Tellegen (2002). Development and validation of a brief form of the Multidimensional Personality Questionnaire...", `https://doi.org/10.1037/1040-3590.14.2.150` | `mpq-bf-recorte-documentado`, `mpq-bf-sp`, `mpq-bf-sr`, `mpq-bf-con`, `mpq-bf-sc`, `mpq-bf-ha`, `mpq-bf-abs`, `mpq-bf-ag` | O agrupamento e as sete facetas têm rótulos "… da forma breve do MPQ" ou "… no MPQ-BF", e a fonte é a referência bibliográfica dessa edição da forma breve. Ela foi cadastrada no mesmo lote desses nós (`catalog/ontology-mpq-bf-documented-facets-batch.json`), ao lado de `white-et-al-mpq-bf-2023`, que já era citada por eles. |

Não foram ligados, por conservadorismo:

- `nih-processamento-rapido` ("Velocidade de processamento em tarefas"): a definição abrange comparação **ou** associação de estímulos, e o subdomínio também contém `nih-velocidade-associacao-simbolo-digito`, que corresponde a outro teste.
- Os indicadores `hirs127-*` ligados aos subdomínios motores e os indicadores `hirs148-*` ligados às facetas do MPQ-BF: são registros observacionais redigidos pelo HIRS, com fonte própria já registrada, e não documentam diretamente o índice do domínio motor nem a edição de 2002.
- `hirs80-comparacao-pareada-de-padroes-simples`: pares autorais baseados no codebook CHC, sem relação registrada com o teste do NIH Toolbox.

Em cada nó, a fonte foi acrescentada ao fim de `source_ids`; as fontes já citadas foram mantidas na mesma ordem.

### Lista de fontes de contexto intencionais

`catalog/intentional-unused-sources.json` (esquema `hirs-ultra.catalog.intentional-unused-sources/v1`, versão 1.0.0) segue o padrão de `catalog/intentional-shared-locators.json` do Lote 29. Registra a data `2027-01-02`, a nota "decisão do proprietário" e o contexto da decisão. Como as 3 fontes foram ligadas, `entries` está vazio.

A auditoria de referências passou à versão `1.2.0`, mantendo o esquema `hirs-ultra.analysis.scientific-reference-audit/v1`. Ela agora separa as fontes sem referência em:

- `intentional_unused_source_ids_count` e `intentional_unused_sources`: fontes sem referência registradas como contexto intencional;
- `unreviewed_unused_source_ids_count` e `unreviewed_unused_source_ids`: fontes sem referência não revisadas.

`unused_source_ids_count` continua sendo o total. Uma entrada da lista que corresponda a uma fonte já citada aparece em `intentional_unused_sources_registry.unmatched_entries`. Lista ausente: todas as fontes sem referência contam como não revisadas. Lista inválida: erro estrutural.

## 2. Decisão 2 — os 6 indicadores sem operacionalização (2027-01-02, 00:51 UTC-3)

O proprietário decidiu: preencher `operationalization` de 4 indicadores somente com o texto já presente na `definition` de cada um, mantendo o status `candidato` e sem informação nova; registrar os 2 indicadores do ERQ como pendência intencional até a revisão de edição e licença do ERQ.

| Indicador | `operationalization` gravada (igual à `definition`) | Status |
| --- | --- | --- |
| `nih-lista-ordenada-total` | "Soma de itens recordados na posição correta nas duas condições da edição publicada de List Sorting. Unidade: itens; conservar condição, lista e tentativa." | `candidato` |
| `nih-psmt-pares-adjacentes` | "Contagem de pares apresentados consecutivamente que aparecem adjacentes e na mesma ordem na reconstrução. Unidade: pares por tentativa; registrar a extensão da sequência." | `candidato` |
| `nih-simbolo-digito-acertos` | "Contagem de respostas orais corretas em 120 segundos na edição do manual 1.23. Registrar edição, duração e condições de aplicação." | `candidato` |
| `simon-contraste-latencia` | "Diferença, em milissegundos, entre os tempos médios das tentativas incompatíveis e compatíveis conforme o protocolo. Registrar modalidade, condição, erros e tempos esgotados separadamente." | `candidato` |

O precedente é `flanker-latencia-por-condicao`, cuja operacionalização repete a definição.

Pendência intencional registrada em `catalog/intentional-pending-operationalizations.json` (esquema `hirs-ultra.catalog.intentional-pending-operationalizations/v1`, versão 1.0.0), com data `2027-01-02`, nota "decisão do proprietário" e motivo "pendência intencional até a revisão de edição e licença do ERQ":

- `erq-episodio-reavaliacao`
- `erq-episodio-supressao`

`scripts/audit_ontology_integrity.py` passou à versão `1.1.0`, mantendo o esquema `hirs-ultra.analysis.ontology-integrity-audit/v1`. Ele lê a lista no diretório `catalog/` do repositório, de modo que os consumidores existentes (governança de catálogos, auditorias auxiliares e operacionais) recebem a mesma classificação. Ele agora separa:

- `intentional_pending_operationalizations_count` e `intentional_pending_operationalizations`;
- `unreviewed_indicators_without_operationalization_count` e `unreviewed_indicators_without_operationalization`.

`indicators_without_operationalization_count` continua sendo o total. Uma entrada da lista cujo indicador já tenha operacionalização aparece em `intentional_pending_operationalizations_registry.unmatched_entries`. Lista ausente: todos contam como não revisados. Lista inválida: erro estrutural.

## 3. Versionamento

A regra do repositório (`docs/revisao-ontologia.md` e `scripts/review_ontology.py`) exige que versões publicadas de nós permaneçam intactas e que a edição seja incrementada. Por isso as mudanças foram publicadas como revisão 2 dos nós, na nova edição `0.201.0`, pelo lote aditivo `catalog/ontology-owner-decisions-provenance-batch.json` (`base_release` 0.200.0). As revisões 1 continuam no catálogo sem alteração.

- 19 nós em revisão 2: 15 com proveniência adicional e 4 com operacionalização preenchida.
- 38 relações reemitidas com a extremidade revisada apontando para a versão 2, com o mesmo predicado e as mesmas fontes. Isso é necessário porque a cobertura científica e o servidor só consideram relações cujas extremidades estão na versão mais recente de cada nó, como já ocorreu nas revisões de `chc21-ga-um` e `rdoc-acao-tempo-inicio`.
- `scripts/review_ontology.py` (`assess`) aceita a proposta: 19 revisões adicionadas, sem erro de preservação.
- `catalog/ontology-scientific-classes.json`: `ontology_release` passou a 0.201.0 e `revision` passou a 2 nos 19 nós, com a mesma classe e a mesma base. O conteúdo foi gerado por `scripts/classify_ontology.py` (`manifest`), mantendo a ordem original das chaves.
- `catalog/ontology-observation-guides.json`: apenas `ontology_release` passou a 0.201.0, porque o teste de expansão exige que ele coincida com a edição da ontologia.
- `catalog/hmaa-guide-family.json`: 8 variantes de guias apontavam para a revisão 1 de características revisadas (`nih-tbm-destreza`, `nih-tbm-locomocao`, `nih-tbm-resistencia`, `nih-tbm-forca`, `nih-tbm-equilibrio`, `mpq-bf-sp`, `mpq-bf-con`, `mpq-bf-abs`). `scripts/materialize_hmaa_guides.py` exige que o ponteiro coincida com a revisão vigente, então esses 8 ponteiros `characteristic.version` passaram a 2. As atividades materializadas em `catalog/hmaa-protocols.json` não mudaram, porque não registram a revisão da característica.
- `tests/test_ontology_expansion.py`: as folhas de curadoria declaram revisão 1 para os 5 subdomínios motores e os 8 nós do MPQ-BF. Como no caso já existente de `chc21-ga-um` revisão 2, a revisão 2 desses 13 nós foi declarada com a mesma classe, sem alterar as folhas históricas.

## 4. Auditorias antes e depois

| Auditoria | Antes (main 3a1c4d7a) | Depois |
| --- | --- | --- |
| Referências, versão | 1.1.0 | 1.2.0 |
| Fontes da ontologia sem referência | 3 (`nih-pattern-comparison`, `nih-toolbox-motor-domain-index-2026`, `patrick-curtin-tellegen-mpq-bf-2002`) | 0 |
| Sem referência, contexto intencional / não revisadas | não distinguia | 0 / 0 |
| `audit_sha256` de referências | `ce0a25d46aa2d595a8198c4a61710f4ddcb3c2b99af6d754f3820199db455f49` | `c43a7fd12183d355b96501a250a33db2e525ef863077a404ac1935d04c37f483` |
| Integridade, versão | 1.0.0 | 1.1.0 |
| Edição da ontologia | 0.200.0 | 0.201.0 |
| Entradas versionadas / nós únicos | 4567 / 4559 | 4586 / 4559 |
| Relações | 4883 | 4921 |
| IDs com múltiplas versões | 8 | 27 |
| Indicadores sem operacionalização | 6 | 2 (`erq-episodio-reavaliacao`, `erq-episodio-supressao`) |
| Sem operacionalização, pendência intencional / não revisados | não distinguia | 2 / 0 |
| `audit_sha256` de integridade | `c6660d3fcc824aa02047729c1ef784b50cd92aad98f8d3350591c02001a6f3c8` | `e73d433b87fff567f4d6bf98ff610992f334bebc47bd5940f85697f769f85cf2` |

Os `audit_sha256` mudaram porque o conteúdo auditado mudou (edição, entradas versionadas, relações e campos novos dos relatórios) e porque as versões das auditorias mudaram. As contagens de entradas versionadas (+19), relações (+38) e IDs com múltiplas versões (+19) refletem exatamente as revisões 2 e as relações reemitidas. Erros estruturais continuam em 0 nas duas auditorias.

## 5. Testes de regressão

- `tests/test_scientific_references.py`: 6 testes novos — ligações exatas das 3 fontes em revisão 2 sem outra mudança de conteúdo; relações reemitidas do lote; lista de contexto intencional vazia com a decisão registrada; catálogo real com 0 sem referência e 0 não revisadas; separação entre intencional e não revisada em catálogo sintético, incluindo entrada sem correspondência; lista inválida como erro estrutural. A expectativa de versão do teste do Lote 29 foi atualizada de 1.1.0 para 1.2.0.
- `tests/test_ontology_integrity.py`: 6 testes novos — os 4 indicadores repetem a definição em revisão 2, com status `candidato`; os 2 do ERQ continuam sem operacionalização; lista de pendências com a decisão registrada; catálogo real com 2 intencionais e 0 não revisados; separação em ontologia sintética; lista inválida como erro estrutural.

## 6. Verificação integral local

Bloco integral único, de 2027-01-02 15:55:51 a 16:14:44 (UTC-3), em 1133 s. O Playwright usou as portas 3419 e 3420 e `--retries=0`.

| Etapa | Tempo (s) | Código de saída e resultado |
| --- | ---: | --- |
| `git diff --check` | 0,08 | 0 |
| `npx tsc --noEmit` | 9,18 | 0 |
| `npx vite build` | 2,90 | 0 |
| `cargo fmt --all -- --check` | 0,59 | 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 13,74 | 0 |
| `cargo build --locked` | 20,45 | 0 |
| `cargo test --locked` | 137,85 | 0 — 157 aprovados; 0 falhas |
| Python `unittest` | 152,91 | 0 — 435 aprovados (423 da base + 12 novos) |
| `gitleaks dir` | 1,63 | 0 — sem vazamentos |
| `gitleaks git` | 5,64 | 0 — sem vazamentos |
| `actionlint` | 0,01 | 0 |
| Playwright integral | 787,68 | 0 — 284 aprovados; 0 falhas; 0 ignorados; 0 instáveis |

Durante o lote, `scripts/testes_afetados.py` selecionou todas as suítes, porque os catálogos mudaram. A primeira execução da suíte Python apontou os ponteiros desatualizados de `catalog/hmaa-guide-family.json`, corrigidos antes do bloco integral.

## 7. Itens preservados

Nenhum teste foi removido, nenhuma asserção foi enfraquecida, nenhum prazo foi aumentado e nenhuma repetição automática foi adicionada. Não foram alterados IPIP, conteúdo do TPAE, pilotos com dados reais nem a regra de vínculo entre a matriz curricular e a ontologia (Lote 31).
