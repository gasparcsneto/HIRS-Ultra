# Lote Accelerated 06 — Particionamento E2E + Paralelização Segura na CI (A1), Verificação WebCrypto de `catalog-governance-summary/v1` (A2) e Auditoria de Catálogos Auxiliares (A3)

Este lote executa integralmente as três prioridades autônomas A1–A3 definidas na Revisão Estratégica Consolidada (`docs/revisao-estrategica-lotes-01-05.md`, seção 4A), juntamente com a mitigação de risco de execuções intermediárias de CI em `feat/*` (seção 3), seguindo rigorosamente a metodologia Accelerated no computador do agente, com dados estritamente sintéticos e abstenção explícita de inferência conjunta ou clínica.

## 1. Escopo concluído

1. **A1 — Particionamento E2E por domínio (`web/e2e/`) sem alterar asserções existentes:**
   - Extração de fixtures e auxiliares compartilhados para `web/e2e/helpers.ts` (`anonymous`, `test` com fixture `{ auto: true }` de autenticação e roteamento dual-port por `testInfo.parallelIndex % 2`, `openPage`, `visit`).
   - Divisão de `web/e2e/phase0.spec.ts` em 4 arquivos de domínio: `web/e2e/phase0.spec.ts`, `web/e2e/evidence-audits.spec.ts`, `web/e2e/custody-reconciliation.spec.ts` e `web/e2e/catalog-governance.spec.ts`.
   - Contagem verificada antes da inclusão do teste novo: **exatamente 232 testes em 4 arquivos** (`Total: 232 tests in 4 files`). Após inclusão do teste do Lote 06: **234 testes** com `--retries=0`.
2. **A1 + Mitigação de risco — Paralelização segura na CI e concorrência seletiva (`.github/workflows/ci.yml`, `docs/engenharia-ci.md`):**
   - Adição de `concurrency` com `cancel-in-progress` restrito a `push` em `refs/heads/feat/*` (nunca em `main` nem em `pull_request`).
   - Separação em job `rust-python` (compilação web + Rust + SQLCipher + Python + compartilhamento de `target/debug/hirs-server` e `web/dist` via `actions/cache/save` por execução) seguido por 4 shards paralelos de `e2e` (`chromium-desktop 1/2`, `chromium-desktop 2/2`, `webkit-iphone 1/2`, `webkit-iphone 2/2`, `HIRS_E2E_SINGLE_SERVER=1 --workers=1 --retries=0`).
   - Preservação integral dos eventos `push` e `pull_request` e dos três nomes de jobs obrigatórios (**Testes sintéticos**, **Varredura de segredos** e **Resultado da verificação**); **Testes sintéticos** só aprova quando `rust-python` e todos os 4 shards de `e2e` aprovam.
   - Validado imediatamente com `actionlint` (exit 0).
3. **A2 — Verificação offline WebCrypto de `catalog-governance-summary/v1` em `#auditoria-catalogos` (`web/src/evidence-integration.tsx`, `web/src/analysis.tsx`, `scripts/audit_catalog_governance.py`, `scripts/verify_consolidated_dossier.py`):**
   - Paridade criptográfica canônica SHA-256 (RFC 8785) entre `scripts/audit_catalog_governance.py` (`verify_catalog_governance_summary`), `scripts/verify_consolidated_dossier.py` (`verify_catalog_audit`) e `web/src/evidence-integration.tsx` (`verifyCatalogAuditOffline`).
   - Exibição descritiva em `#auditoria-catalogos` dos digests `custody_ledger_sha256` e `reconciliation_sha256`, tabela de sub-auditorias componentes e checagens cruzadas HIRP, com rejeição de adulteração e de chaves PII (`personal_entries.narrative` / `personal_profile.alias`).
   - Exportação descritiva em JSON, CSV (`buildCatalogAuditVerificationCsv`) e relatório HTML autocontido imprimível (`buildPrintableCatalogAuditVerificationHtml`), sem `style=` inline e responsivo em 320 px.
4. **A3 — Auditoria determinística estrutural e referencial dos catálogos auxiliares (`scripts/audit_auxiliary_catalogs.py`, `tests/test_auxiliary_catalogs.py`, integração HIAG/HIRP):**
   - Cobre `catalog/ontology-scientific-classes.json` (com fallback para `catalog/scientific-classes.json`, registrando explicitamente `resolved_filename`), `catalog/sire.json`, `catalog/reading.json` e `catalog/modules.json`.
   - Achados descritivos nos catálogos vivos (sem qualquer mutação editorial):
     - `ontology-scientific-classes.json`: `4.559` nós classificados, `4.559` correspondentes à `ontology.json` (`release 0.200.0`, `0` órfãos, `0` ausentes).
     - `sire.json`: `45` dossiês únicos (`2/2` instrumentos de `registry.json` cobertos; `43` dossiês adicionais fora do `registry.json`, registrados apenas descritivamente).
     - `reading.json`: `18` entradas, `0` URLs duplicadas ou inválidas.
     - `modules.json`: `24` módulos únicos, `0` erros estruturais.
   - Esquema versionado `hirs-ultra.analysis.auxiliary-catalog-audit/v1` integrado de forma retrocompatível à verificação offline, à cadeia HIAG, ao motor HIRP (nova checagem `ontology_vs_auxiliary_catalog_nodes` com paridade byte a byte Python CLI ↔ WebCrypto) e ao resumo composto (`--include-auxiliary`, preservando o padrão de 3 auditorias para retrocompatibilidade).
   - Registrado em `scripts/testes_afetados.py` e coberto em `tests/test_testes_afetados.py`.

## 2. Riscos observados e mitigação aplicada

- **Isolamento de login e portas em múltiplos arquivos E2E:** na primeira rodada integral após o particionamento, `test.beforeEach` declarado dentro do módulo auxiliar `helpers.ts` executou apenas no primeiro arquivo importador (5 falhas `401` no primeiro teste de cada arquivo adicional). Corrigido promovendo o login para fixture `{ auto: true }` em `test.extend`, confirmado primeiro em execução direcionada (6/6 em `17,7 s`) e em seguida na rodada integral final (234/234 verdes).
- **Retrocompatibilidade do resumo composto:** `run_catalog_governance_audit` mantém `include_auxiliary=False` por padrão para preservar 100% da paridade do Lote 05 sem alterar nenhuma asserção existente, oferecendo `--include-auxiliary` para o conjunto completo de 4 auditorias + HIRP de 5 artefatos.
- **Publicação fatiada sem commits intermediários vermelhos:** além da nova regra de `concurrency` em `feat/*`, o envio via `push_files` é ordenado de forma limpa e todos os blobs remotos são conferidos contra o checkout local.

## 3. Itens omitidos intencionalmente

- **Alterações editoriais nos catálogos científicos** (por exemplo, os 6 DOIs compartilhados, 3 fontes sem referência e 6 indicadores sem operacionalização levantados nos lotes anteriores, ou a divergência entre os 45 dossiês SIRE e os 2 instrumentos ativos em `registry.json`): dependem de decisão científica/editorial humana.
- **Curadoria IPIP, TPAE e pilotos com dados reais:** fora do escopo autônomo com dados sintéticos.
- **Alterações em `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md` ou `Cargo.lock`:** estritamente preservados intactos.

## 4. Medições reais de tempo (Lote Accelerated 06)

Todas as medições abaixo são valores reais de relógio (`wall-clock`) observados no computador do agente em 31 de dezembro de 2026 (America/Sao_Paulo, UTC-3).

| Etapa | Tempo real medido (s) | Resultado |
| --- | ---: | --- |
| Planejamento, leitura seletiva, implementação de A1–A3 e verificações direcionadas (30/30 Python em `1,15 s`, `tsc` + `vite build` em `2,42 s`, `actionlint`, 6/6 Playwright direcionados em `16,4 s`) | 707,68 | Aprovado |
| **Bateria integral local** | | |
| `git diff --check` | 0,17 | Exit 0 |
| `npx tsc --noEmit` | 8,73 | Exit 0 |
| `npx vite build` | 3,06 | Exit 0 |
| `cargo fmt --all -- --check` | 1,07 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 0,57 | Exit 0 |
| `cargo build --locked` | 0,39 | Exit 0 |
| `cargo test --locked` | 108,66 | 156/156 aprovados |
| Python `unittest` (`tests/test_*.py`) | 116,76 | 329/329 aprovados (+6 novos) |
| `gitleaks dir --no-banner .` | 8,51 | Exit 0 (0 vazamentos) |
| `gitleaks git --no-banner .` | 5,70 | Exit 0 (0 vazamentos) |
| `actionlint .github/workflows/ci.yml` | 0,14 | Exit 0 |
| Playwright integral inicial (capturou `test.beforeEach` em `helpers.ts`, 229/234) | 801,80 | 1 remediação (`autoLogin`) |
| Playwright integral final (`--retries=0`, dual-port 3419+3420, 2 workers, 4 arquivos) | **804,28** | **234/234 aprovados (13,4 min, +2 novos)** |

### Comparação factual com lotes anteriores (somente valores medidos)

| Métrica medida | Lote 03 (PR #76) | Lote 04 (PR #77) | Lote 05 (PR #78) | Lote 06 (este PR) |
| --- | ---: | ---: | ---: | ---: |
| Rust `cargo test --locked` (s / testes) | 103,44 (156) | 106,85 (156) | 114,05 (156) | 108,66 (156) |
| Python `unittest` (s / testes) | 111,57 (309) | 114,73 (316) | 116,73 (323) | 116,76 (329) |
| Playwright local `--retries=0` (s / testes) | 1282,38 (228) | 707,43 (230) | 708,36 (232) | 804,28 (234) |
| CI GitHub Actions — `pull_request` (s) | 1692 | 1225 | 1387 | a medir neste PR (4 shards E2E) |
| CI GitHub Actions — `push` (s) | 2061 | 1496 | 1120 | a medir neste PR (4 shards E2E) |
| Regressões deixadas ou testes removidos | 0 | 0 | 0 | 0 |

A linha de base da CI imediatamente anterior a este lote é o Lote 05: `pull_request` em 1387 s (execução 52984675462), `push` final em 1120 s (execução 52984616745) e `push` na `main` em 1383 s (execução 52988352169). As durações da CI deste lote serão registradas na descrição do PR após a conclusão das duas execuções.
