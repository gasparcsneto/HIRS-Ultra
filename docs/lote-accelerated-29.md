# Lote Accelerated 29 — Decisão do proprietário sobre os 6 localizadores compartilhados

**Data:** 2027-01-02 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `a42fc976621a2525249536869adeb7bb96e7c3a2` (após o Lote 28, PR #103).
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos. Nenhuma referência foi inventada.

## 1. Decisão aplicada

Em 2027-01-02, às 00:48 (UTC-3), o proprietário, Gaspar da Silveira Neto, decidiu sobre os 6 localizadores normalizados compartilhados por múltiplos IDs apontados por `scripts/audit_scientific_references.py`:

**A. Mantidos como IDs separados** (seções distintas do mesmo documento; compartilhamento intencional), registrados em `catalog/intentional-shared-locators.json`:

| Localizador normalizado | IDs de fonte |
| --- | --- |
| `doi:10.3389/fpsyg.2017.00422` | `panadero-revisao-srl-2017-pintrich`, `panadero-revisao-srl-2017-zimmerman` |
| `https://selfdeterminationtheory.org/questionnaires` | `sdt-acta-descricao-institucional`, `sdt-diretorio-aspiracoes-e-condutas-treinador` |
| `https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/auditory-perception` | `nimh-rdoc-auditory-perception-behavior-2026`, `nimh-rdoc-auditory-perception-paradigms-2026` |
| `https://www.who.int/docs/default-source/classification/icf/icfchecklist.pdf` | `oms-cif-checklist-2003`, `oms-cif-lista-2-1a` |

O arquivo registra a data `2027-01-02`, a nota "decisão do proprietário" e o motivo "seções distintas do mesmo documento".

**B. Fundidos em um único ID:**

| Par | ID mantido | ID removido | Motivo da escolha |
| --- | --- | --- | --- |
| HEXACO | `hexaco-descricoes` | `hexaco-official-facets` | `hexaco-descricoes` é o mais antigo (presente na base 0.7.0) e é o único cuja remoção alteraria a base 0.7.0 e a edição 0.8.0, cujos hashes estão registrados no arquivo histórico `catalog/sources/hio-0.8-legacy-onet-history.json`. `hexaco-official-facets` é mais referenciado (291 ocorrências contra 34), mas mantê-lo exigiria reescrever esse registro histórico. |
| RDoC definições | `nimh-rdoc-definitions` | `nimh-rdoc-matriz-definicoes` | É o mais antigo (edição 0.8.0, contra 0.14.0) e o mais referenciado (1145 ocorrências contra 378). |

As entradas mantidas conservam a própria citação, o localizador e a data de acesso, sem alteração:

- `hexaco-descricoes`: "Lee e Ashton. Descrições das escalas HEXACO-PI-R.", `https://hexaco.org/scaledescriptions`, acesso em 2026-12-05. A entrada removida tinha a mesma data de acesso.
- `nimh-rdoc-definitions`: "National Institute of Mental Health. Definitions of the RDoC Domains and Constructs. Rótulos traduzidos e definições de curadoria do HIRS.", acesso em 2026-12-05, a data mais antiga do par (a entrada removida registrava 2026-12-06).

## 2. Referências repontadas por arquivo

Contagem de ocorrências do ID removido substituídas pelo ID mantido. As definições de fonte removidas não entram nessa contagem e aparecem na última coluna. Nenhum nó ou relação citava os dois IDs do mesmo par, então nenhuma lista `source_ids` precisou ser deduplicada.

| Arquivo | `hexaco-official-facets` → `hexaco-descricoes` | `nimh-rdoc-matriz-definicoes` → `nimh-rdoc-definitions` | Total | Definições removidas |
| --- | ---: | ---: | ---: | --- |
| `catalog/hmaa-guide-family.json` | 9 | 2 | 11 | — |
| `catalog/hmaa-protocols.json` | 9 | 3 | 12 | — |
| `catalog/ontology-actions-by-condition-batch.json` | 0 | 2 | 2 | — |
| `catalog/ontology-aesthetic-cognitive-observables-batch.json` | 0 | 2 | 2 | — |
| `catalog/ontology-affect-values-observation-batch.json` | 10 | 0 | 10 | — |
| `catalog/ontology-balanced-batch.json` | 1 | 1 | 2 | — |
| `catalog/ontology-cognitive-atlas-memory-and-language-batch.json` | 0 | 2 | 2 | — |
| `catalog/ontology-cognitive-conditions-and-identity-batch.json` | 0 | 2 | 2 | — |
| `catalog/ontology-cognitive-context-batch.json` | 15 | 0 | 15 | definição de `hexaco-official-facets` removida |
| `catalog/ontology-cognitive-social-source-observables-batch.json` | 0 | 4 | 4 | — |
| `catalog/ontology-conditional-experiment-outcomes-batch.json` | 0 | 6 | 6 | — |
| `catalog/ontology-context-and-response-contrast-batch.json` | 0 | 6 | 6 | — |
| `catalog/ontology-differentiated-experiment-fields-batch.json` | 0 | 2 | 2 | — |
| `catalog/ontology-direct-indicators-batch.json` | 0 | 6 | 6 | — |
| `catalog/ontology-expanded-coverage-batch.json` | 0 | 2 | 2 | — |
| `catalog/ontology-focused-cognitive-batch.json` | 8 | 0 | 8 | — |
| `catalog/ontology-functioning-batch.json` | 0 | 31 | 31 | definição de `nimh-rdoc-matriz-definicoes` removida |
| `catalog/ontology-interest-function-context-observables-batch.json` | 4 | 0 | 4 | — |
| `catalog/ontology-method-diverse-observables-batch.json` | 2 | 0 | 2 | — |
| `catalog/ontology-mf-processes-and-dispositions-batch.json` | 0 | 1 | 1 | — |
| `catalog/ontology-mpq-bf-documented-facets-batch.json` | 0 | 1 | 1 | — |
| `catalog/ontology-multimethod-batch.json` | 0 | 2 | 2 | — |
| `catalog/ontology-observation-batch.json` | 0 | 59 | 59 | — |
| `catalog/ontology-operational-coverage-batch.json` | 0 | 8 | 8 | — |
| `catalog/ontology-personality-motivation-affect-batch.json` | 39 | 0 | 39 | — |
| `catalog/ontology-personality-values-situated-batch.json` | 14 | 0 | 14 | — |
| `catalog/ontology-plans-and-context-batch.json` | 2 | 0 | 2 | — |
| `catalog/ontology-processes-batch.json` | 0 | 1 | 1 | — |
| `catalog/ontology-rdoc-referent-overlap-batch.json` | 0 | 3 | 3 | — |
| `catalog/ontology-reference-learning-observables-batch.json` | 4 | 0 | 4 | — |
| `catalog/ontology-self-action-and-participation-observables-batch.json` | 0 | 4 | 4 | — |
| `catalog/ontology-social-emotion-learning-batch.json` | 1 | 0 | 1 | — |
| `catalog/ontology-social-signal-context-observables-batch.json` | 2 | 0 | 2 | — |
| `catalog/ontology-strategy-and-response-conditions-batch.json` | 0 | 2 | 2 | — |
| `catalog/ontology-support-and-reward-conditions-batch.json` | 0 | 2 | 2 | — |
| `catalog/ontology-temperament-motivation-observables-batch.json` | 10 | 0 | 10 | — |
| `catalog/ontology.json` | 112 | 149 | 261 | definição de `hexaco-official-facets` removida; definição de `nimh-rdoc-matriz-definicoes` removida |
| `catalog/sources/hio-acoes-em-condicoes-distintas.tsv` | 0 | 1 | 1 | — |
| `catalog/sources/hio-campos-experimentais-diferenciados.tsv` | 0 | 1 | 1 | — |
| `catalog/sources/hio-cobertura-ampliada.tsv` | 0 | 1 | 1 | — |
| `catalog/sources/hio-cobertura-operacional.tsv` | 0 | 4 | 4 | — |
| `catalog/sources/hio-condicoes-cognitivas-e-identidade.tsv` | 0 | 1 | 1 | — |
| `catalog/sources/hio-condicoes-de-apoio-e-recompensa.tsv` | 0 | 1 | 1 | — |
| `catalog/sources/hio-contextos-e-respostas-candidatas.tsv` | 0 | 3 | 3 | — |
| `catalog/sources/hio-desfechos-secundarios-por-condicao.tsv` | 0 | 3 | 3 | — |
| `catalog/sources/hio-funcionalidade-fontes.json` | 0 | 0 | 0 | definição de `nimh-rdoc-matriz-definicoes` removida |
| `catalog/sources/hio-funcionalidade.tsv` | 0 | 13 | 13 | — |
| `catalog/sources/hio-indicadores-afeto-valores.tsv` | 5 | 0 | 5 | — |
| `catalog/sources/hio-indicadores-situados.tsv` | 0 | 3 | 3 | — |
| `catalog/sources/hio-multimetodo.tsv` | 0 | 1 | 1 | — |
| `catalog/sources/hio-observaveis-cognitivo-sociais.tsv` | 0 | 2 | 2 | — |
| `catalog/sources/hio-observaveis-de-apreciacao-e-cognicao.tsv` | 0 | 1 | 1 | — |
| `catalog/sources/hio-observaveis-de-autodescricao-acao-e-participacao.tsv` | 0 | 2 | 2 | — |
| `catalog/sources/hio-observaveis-de-interesse-funcao-e-contexto.tsv` | 2 | 0 | 2 | — |
| `catalog/sources/hio-observaveis-de-observacao-de-estrategias.tsv` | 0 | 1 | 1 | — |
| `catalog/sources/hio-observaveis-de-referencia-e-aprendizagem.tsv` | 2 | 0 | 2 | — |
| `catalog/sources/hio-observaveis-de-sinal-social-e-contexto.tsv` | 1 | 0 | 1 | — |
| `catalog/sources/hio-observaveis-de-temperamento-e-motivacao.tsv` | 5 | 0 | 5 | — |
| `catalog/sources/hio-observaveis-metodos-distintos.tsv` | 1 | 0 | 1 | — |
| `catalog/sources/hio-observaveis-planos-contextos.tsv` | 1 | 0 | 1 | — |
| `catalog/sources/hio-operacionalizacao.tsv` | 0 | 27 | 27 | — |
| `catalog/sources/hio-personalidade-e-valores-situados.tsv` | 7 | 0 | 7 | — |
| `catalog/sources/hio-personalidade-motivacao-afeto.tsv` | 13 | 0 | 13 | — |
| `catalog/sources/hio-taxonomia-cognitiva-curada.tsv` | 4 | 0 | 4 | — |
| `tests/test_ontology_expansion.py` | 6 | 7 | 13 | — |
| **Total** | **289** | **375** | **664** | 5 definições |

Em `catalog/hmaa-protocols.json`, parte das ocorrências está no texto de justificativa ("Fonte <id>"), gerado a partir do campo `source`; todas foram repontadas junto com o campo. Os arquivos foram alterados por substituição textual, preservando a formatação original. Não há menção aos IDs removidos em `docs/`, `web/src/`, `server/src/` ou `schemas/`.

## 3. Auditoria de referências antes e depois

| Contagem | Antes (`a42fc976`) | Depois |
| --- | ---: | ---: |
| Fontes em `catalog/ontology.json` | 201 | 199 |
| Fontes da ontologia referenciadas | 198 | 196 |
| Fontes da ontologia não referenciadas | 3 | 3 |
| Entradas em `catalog/sources/*.json` | 164 | 163 |
| IDs só na ontologia | 37 | 36 |
| Localizadores compartilhados (total) | 6 | 4 |
| Compartilhamentos intencionais registrados | — (não distinguido) | 4 |
| Compartilhamentos não revisados | — (não distinguido) | 0 |
| Erros estruturais | 0 | 0 |

- O total de fontes caiu de 201 para 199 porque as duas definições duplicadas foram removidas. As fontes não referenciadas continuam 3: são as mesmas 3 fontes sem referência, que dependem de outra decisão e não foram tocadas.
- As entradas em `catalog/sources/*.json` caíram de 164 para 163 porque a definição de `nimh-rdoc-matriz-definicoes` foi removida de `catalog/sources/hio-funcionalidade-fontes.json`.
- `audit_sha256` da auditoria: `759da9b4d51af9b36a7e23d7c1164fe2e1cfab93eb3ed22e9a5afaf8cbea649d` antes e `ce0a25d46aa2d595a8198c4a61710f4ddcb3c2b99af6d754f3820199db455f49` depois. A mudança vem das duas fontes removidas, das referências repontadas e dos novos campos de classificação.
- Os hashes históricos de `catalog/sources/hio-0.8-legacy-onet-history.json` não mudaram, e o teste de replay legado passou.

A auditoria passou à versão `1.1.0` e manteve o esquema `hirs-ultra.analysis.scientific-reference-audit/v1`, para que exportações anteriores continuem aceitas pela verificação offline da CLI e do navegador. Um compartilhamento só é classificado como intencional quando o localizador e o conjunto exato de IDs coincidem com a lista; um ID novo no mesmo localizador volta a aparecer como não revisado. Detalhes em `docs/auditoria-referencias-e-protocolos.md`.

## 4. Dados persistidos e compatibilidade

As tabelas SQLite guardam identificadores de observações do usuário (UUIDs), não IDs de fontes bibliográficas da ontologia. A ontologia e os protocolos HMAA são incorporados ao servidor em tempo de compilação. Não foi encontrado dado persistido nem migração que referencie os IDs removidos, então não foi criado mapeamento de compatibilidade nem migração.

## 5. Testes de regressão

Cinco testes novos em `tests/test_scientific_references.py`:

1. a lista registra os 4 pares, a data e a nota da decisão;
2. o catálogo real tem 4 compartilhados, 4 intencionais e 0 não revisados, com esquema v1, versão 1.1.0 e verificação offline válida;
3. em catálogo sintético, o par registrado é intencional, um terceiro ID no mesmo localizador volta a ser não revisado, e sem lista tudo é não revisado;
4. lista inválida (JSON malformado ou esquema inesperado) gera erro estrutural;
5. os IDs removidos não aparecem em `catalog/`, e os mantidos conservam citação, localizador e data.

## 6. Verificação integral local

Bloco integral único, de 2027-01-02 00:58:17 a 01:16:44 (UTC-3), em 1107 s. O Playwright usou as portas 3419 e 3420 e `--retries=0`.

| Etapa | Tempo (s) | Código de saída e resultado |
| --- | ---: | --- |
| `git diff --check` | 0,12 | 0 |
| `npx tsc --noEmit` | 9,75 | 0 |
| `npx vite build` | 2,80 | 0 |
| `cargo fmt --all -- --check` | 0,61 | 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 13,53 | 0 |
| `cargo build --locked` | 21,77 | 0 |
| `cargo test --locked` | 131,99 | 0 — 157 aprovados; 0 falhas |
| Python `unittest` | 151,67 | 0 — 423 aprovados (418 da base + 5 novos) |
| `gitleaks dir` | 1,68 | 0 — sem vazamentos |
| `gitleaks git` | 5,67 | 0 — sem vazamentos |
| `actionlint` | 0,01 | 0 |
| Playwright integral | 767,72 | 0 — 284 aprovados; 0 falhas; 0 ignorados; 0 instáveis |

Durante o lote, `scripts/testes_afetados.py` selecionou todas as suítes, porque os catálogos mudaram. A suíte Python foi executada antes dos testes novos (418 aprovados) e de novo no bloco integral.

## 7. Itens preservados

Nenhum teste foi removido, nenhuma asserção foi enfraquecida, nenhum prazo foi aumentado e nenhuma repetição automática foi adicionada. Não foram alterados `AGENTS.md`, `docs/haes.md` nem `docs/haes-retomada.md`. Continuam pendentes, sem alteração: as 3 fontes sem referência, os 6 indicadores sem operacionalização, o IPIP, o TPAE, a regra de vínculo entre a matriz curricular e a ontologia e a ampliação de agentes. O item dos 6 localizadores compartilhados foi marcado como decidido pelo proprietário em 2027-01-02 em `docs/revisao-estrategica-lotes-21-25.md`.
