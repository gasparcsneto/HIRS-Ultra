# Lote Accelerated 31 — Cruzamento estrutural entre matriz de currículo e ontologia no resumo unificado (`unified-matrix-summary/v3`)

**Data:** 2027-01-02 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `375b87af832321441f09537945b0f0355af53cce` (após o Lote 30, PR #106).
**Decisão humana aplicada:** registrada em 2027-01-02 às 00:52 (America/Sao_Paulo, UTC-3): *"Cruze só os vínculos estruturais já declarados; as 11 entradas sem vínculo ficam como não declarado."*
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

---

## 1. Esquema versionado `hirs-ultra.catalog.unified-matrix-summary/v3`

- **Retrocompatibilidade byte a byte:** os esquemas `hirs-ultra.catalog.unified-matrix-summary/v1` (padrão) e `hirs-ultra.catalog.unified-matrix-summary/v2` (`--include-curriculum`) permanecem inalterados. Os digests SHA-256 canônicos e os arquivos JSON, CSV e HTML gerados para `v1` e `v2` foram conferidos contra a base `375b87af` e permanecem **byte a byte idênticos**:
  - `v1`: `summary_sha256` = `bee76a70a13f484502c6aab4d3f11f2429729b2dbd771e9ce0a7bbce255d66b4` (JSON `be04c27d…`, CSV `8d8e5866…`, HTML `784fcb39…`).
  - `v2`: `summary_sha256` = `0a38569ad6d2c0a8e737ff7e1085aba4b37945edf1c512d8d322152ab88c5a25` (JSON `97857ea3…`, CSV `8d8e5866…`, HTML `8fa64c4e…`).
- **Geração do `v3`:** `python3 scripts/build_unified_catalog_matrix.py --cross-curriculum-ontology --json-out resumo-v3.json` (aceita também `--csv-out`, `--html-out` e `--bundle-dir`).
- **Estrutura do `v3` (`version: "3.0.0"`):**
  - Preserva as 4 matrizes componentes do `v2`, o `construct_crosswalk` principal (1.120 nós com categorias de cobertura protocolo HMAA / SKAE preservadas) e `summary.curriculum_matrix_counts`.
  - Acrescenta o objeto `curriculum_ontology_crosswalk`, derivado exclusivamente de `curriculum-matrix/v1` e `catalog/ontology.json`, obedecendo integralmente à `linkage_policy` da matriz de currículo (somente campos estruturais de identificador e referência; nunca nomes, textos livres, URLs ou construtos compartilhados):
    - `source_matrix_id`, `source_matrix_schema`, `source_matrix_sha256` (vinculado ao digest da componente `curriculum_questionnaire_curation`) e `linkage_policy`;
    - `summary`: contagens inteiras descritivas do cruzamento;
    - `nodes`: lista ordenada dos 136 nós ontológicos ligados, com rótulo, tipo, macrodomínio, presença no `construct_crosswalk` principal (`in_construct_crosswalk` e `construct_crosswalk_coverage`), contagem/lista de entradas da matriz de currículo e campos de referência (`construct_ids`);
    - `entries`: todas as 57 entradas de `curriculum-matrix/v1` em ordem determinística, distinguindo vínculos declarados à ontologia, vínculos declarados apenas a outros catálogos e entradas sem vínculo (marcadas como `"não declarado"` em `link_status`, `ontology_link_status`, `linked_catalogs` e `ontology_node_ids`);
    - `unlinked_entries`: registro explícito (`status: "não declarado"`, `count: 11`, lista das 11 entradas).
  - Acrescenta `summary.curriculum_ontology_crosswalk_counts` e declaração de abstenção própria do `v3`.
  - Digest `summary_sha256` determinístico na edição atual: `7720c9174602028ab490c80c3da8713fcf7b3cee09cf01f0b40db7d0b2298004`.

---

## 2. Contagens exatas (antes e depois)

| Indicador descritivo | Antes (`v2`) | Depois (`v3`) |
| --- | ---: | ---: |
| Entradas totais em `curriculum-matrix/v1` | 57 (apenas componente) | 57 (cruzadas estruturalmente) |
| Entradas com vínculo estrutural declarado (`link_status = "declarado"`) | não cruzado | 46 |
| — das quais ligadas a `catalog/ontology.json` (`construct_ids`) | não cruzado | 38 (candidatos de curadoria) |
| — das quais ligadas apenas a outros catálogos (`ontology_link_status = "não declarado"`) | não cruzado | 8 (1 `questionnaire` → `registry.json`; 7 `curation` → `skae-lineage`/`skae-expansion`) |
| Entradas sem vínculo declarado (`"não declarado"`, sem inferência) | não cruzado | 11 (7 módulos `curriculum.json` + 4 itens `questionnaire.json`) |
| Referências à ontologia (resolvidas / não resolvidas) | não cruzado | 198 / 0 |
| Nós ontológicos distintos cruzados com a matriz de currículo | 0 | 136 (todos `kind = "construto"`) |
| — também presentes em `construct_crosswalk` (`apenas_skae`) | — | 101 |
| — presentes apenas na matriz de currículo | — | 35 |
| Nós em `construct_crosswalk` principal (protocolo HMAA / SKAE / famílias HMAA) | 1.120 | 1.120 (inalterado) |

---

## 3. Paridade de verificação, anexos arquiváveis, cadeia de custódia e interface

- **Verificador CLI Python (`scripts/build_unified_catalog_matrix.py --verify`):** detecta e valida `v1`, `v2` e `v3`. Para `v3`, exige `version == "3.0.0"`, exatamente uma componente `curriculum_questionnaire_curation`, `curriculum_ontology_crosswalk` íntegro com `source_matrix_sha256` coincidente com a componente, `unlinked_entries.status == "não declarado"` e verificação de que nenhuma entrada listada em `unlinked_entries` tenha vínculo inferido.
- **Verificador WebCrypto no navegador (`web/src/evidence-integration.tsx`):** paridade integral com a CLI Python para `v3` (mesmo digest SHA-256 canônico e mesmas validações estruturais e de não inferência).
- **Anexos do pacote arquivável (`scripts/verify_archival_catalog_attachments.py` e `web/src/archival-catalog-attachments.ts`):** `unified-matrix-summary/v3` aceito como `unified_matrix_summary` (`summary_sha256`); duplicidade com `v1` ou `v2` no mesmo envelope continua rejeitada.
- **Cadeia de custódia HIAG (`scripts/verify_consolidated_dossier.py` e `web/src/evidence-integration.tsx`):** `unified-matrix-summary/v3` aceito como artefato do tipo `unified_matrix_summary` em `--batch-audit`, `--append-ledger` e na seção `#analise?secao=cadeia-custodia`.
- **Interface (`web/src/analysis.tsx`, `web/src/unified-matrix-distribution.tsx`, `web/src/unified-matrix-explorer.tsx`):**
  - `#analise?secao=auditoria-catalogos` exibe as contagens do cruzamento estrutural `v3` (46 declarados, 38 ligados à ontologia, 11 `não declarado`, 198/0 referências, 136 nós cruzados) e renderiza a distribuição por macrodomínio do `construct_crosswalk` sem linhas ignoradas.
  - `#matriz-unificada` documenta `--cross-curriculum-ontology` e `unified-matrix-summary/v3` ao lado de `v1` e `v2`, sem alterar o cruzamento principal da página e sem transbordamento horizontal em 320 px.

---

## 4. Testes e medições da verificação integral

Tempos reais de relógio no computador do agente (bateria integral executada em bloco único ao final do lote):

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,08 | Exit 0 |
| `npx tsc --noEmit` | 9,12 | Exit 0 |
| `npm --prefix web run build` (vite) | 11,48 | Exit 0 |
| `cargo fmt --all -- --check` | 0,59 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 13,05 | Exit 0 |
| `cargo build --locked` | 0,16 | Exit 0 |
| `cargo test --locked` | 129,29 | **157/157** (baseline 157) |
| Python `unittest` (`/workspace/hirs-signoff/venv/bin/python`) | 162,58 | **440/440** (+5 sobre baseline 435) |
| `gitleaks dir` | 1,68 | Exit 0, sem vazamentos |
| `gitleaks git` | 5,40 | Exit 0, sem vazamentos |
| `actionlint` | 0,01 | Exit 0 |
| Playwright integral (`--retries=0`, portas 3419/3420) | 786,99 | **286/286** (+2 sobre baseline 284) |

Durante o desenvolvimento, os testes afetados indicados por `scripts/testes_afetados.py` foram executados de forma direcionada (82 testes Python aprovados; specs `unified-matrix-v3-crosswalk.spec.ts` e `unified-matrix-custody.spec.ts` aprovados). Nenhum teste foi removido, ignorado ou enfraquecido; `--retries=0` foi mantido.

Arquivos protegidos intactos: `AGENTS.md`, `docs/plano-diretor.md`, `docs/haes*.md`, `scripts/haes*.py` e `HUMAN_ACTION_REQUIRED.md`.
