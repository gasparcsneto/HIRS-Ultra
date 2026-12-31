# Lote Accelerated 07 — Rebalanceamento real dos shards E2E na CI, paralelização Python e auditoria dos 14 catálogos operacionais

**Base:** `main` (`b03fba878717e085f94721c4cab4a80edce54b85`, após merge do PR #79 / Lote Accelerated 06)
**Branch:** `feat/hirs-accelerated-batch-07`
**Perfil:** Accelerated HAES (`docs/perfil-accelerated-haes.md`) — dados estritamente sintéticos, saídas estritamente descritivas, abstenção explícita de inferência conjunta ou clínica.

## 1. Diagnóstico medido da CI do Lote 06 (execução #696)

Na execução `pull_request` **#696** do PR #79 (Lote Accelerated 06), o tempo total medido foi **1.295 s** (contra **1.225 s** no Lote 04 e **1.387 s** no Lote 05), indicando que o particionamento inicial em 4 arquivos ainda não havia reduzido o tempo de CI. A inspeção por job e etapa via API do GitHub Actions revelou duas causas objetivas:

1. **Desequilíbrio extremo do sharding do Playwright (`--shard=1/2` vs `2/2`):**
   - `Navegadores E2E (webkit-iphone 1/2)`: **845 s** (execução da suíte: **797 s**)
   - `Navegadores E2E (webkit-iphone 2/2)`: **120 s** (execução da suíte: **3 s**)
   - `Navegadores E2E (chromium-desktop 1/2)`: **567 s** (execução da suíte: **534 s**)
   - `Navegadores E2E (chromium-desktop 2/2)`: **35 s** (execução da suíte: **3 s**)
   - Confirmação local com `npx playwright test --list --project=chromium-desktop`: `--shard=1/2` listava **117 testes em 4 arquivos** e `--shard=2/2` listava **0 testes em 0 arquivos**, porque `web/e2e/phase0.spec.ts` concentrava 91 dos 117 testes (>50%) e o alocador de shards por arquivo do Playwright colocava todos os arquivos no primeiro shard.
2. **Acoplamento serial entre Rust e Python antes do E2E:**
   - Em `rust-python`, a etapa `Rust e SQLCipher` levou **286 s** (#696) a **391 s** (#695) e `Contratos dos catálogos e automação` (Python) levou **108 s** (#696) a **159 s** (#695), mantendo o E2E bloqueado por **431 s** (#696) a **583 s** (#695) embora a suíte Python não dependa de `target/debug/hirs-server` nem de `web/dist`.

## 2. Escopo implementado no Lote 07

### A. Engenharia de CI (sem perda de cobertura e mantendo jobs obrigatórios)
- **Particionamento balanceado de `web/e2e/phase0.spec.ts`** em 5 arquivos de domínio (totalizando **8 arquivos** em `web/e2e/`), preservando 100% dos testes existentes e movendo apenas os helpers compartilhados `verifyWidths` e `openSavedMemoryWithControlledClock` para `web/e2e/helpers.ts`:
  - `web/e2e/phase0.spec.ts` (núcleo Fase 0, DCHIM, Atlas, consentimento, investigação pessoal, curadoria, calibração, resultados externos, avaliação modular, cronologia)
  - `web/e2e/hmaa-journeys.spec.ts` (jornadas de participante e atividades HMAA)
  - `web/e2e/hmaa-protocols.spec.ts` (protocolos HMAA em 320 px)
  - `web/e2e/hmaa-experimental.spec.ts` (contrastes, áudio, protocolos experimentais e busca no Atlas)
  - `web/e2e/analysis-audits.spec.ts` (análise descritiva SVG, cross-filtering, longitudinal, HIPA, HIMC e HICO)
  - Mantidos: `evidence-audits.spec.ts`, `custody-reconciliation.spec.ts` e `catalog-governance.spec.ts`.
- **Distribuição verificada em 4 shards por navegador (`1/4` a `4/4`, 8 jobs E2E paralelos na CI):**
  - `shard 1/4`: **37 testes** (4 arquivos)
  - `shard 2/4`: **41 testes** (2 arquivos)
  - `shard 3/4`: **12 testes** (1 arquivo)
  - `shard 4/4`: **28 testes** (1 arquivo)
  - Soma exata: **118 testes por navegador** × 2 projetos = **236 testes E2E**, com `--workers=1 --retries=0` preservados.
- **Paralelização do job Python na CI (`.github/workflows/ci.yml`):**
  - `rust-python` foi dividido em `rust-web` (`Rust, SQLCipher e pacote web`) e `python` (`Contratos dos catálogos e automação`), executados em paralelo desde o início do workflow.
  - `e2e` depende apenas de `[rust-web]`, iniciando assim que o binário e `web/dist` ficam prontos.
  - `synthetic` (`Testes sintéticos`) exige `[rust-web, python, e2e]` com `if: always()` e só aprova se os três terminarem em `success`.
  - Os três nomes obrigatórios de verificação permanecem intactos: **Testes sintéticos**, **Varredura de segredos** e **Resultado da verificação**.

### B. Auditoria determinística dos 14 catálogos operacionais restantes (`operational-catalogs-audit/v1`)
- **Novo auditor offline `scripts/audit_operational_catalogs.py`** (esquema `hirs-ultra.analysis.operational-catalogs-audit/v1`):
  - Cobre integralmente os 14 catálogos operacionais ainda não auditados nos lotes 03–06:
    - **Família SKAE (4):** `skae-instruments.json`, `skae-lineage.json`, `skae-expansion.json`, `skae-ota.json`
    - **Família de estímulos e variantes HMAA (7):** `hmaa-binary-stimuli.json`, `hmaa-guide-family.json`, `hmaa-prior-list-intrusion.json`, `hmaa-simple-cue.json`, `hmaa-spatial-reordering.json`, `hmaa-verbal-interference.json`, `hmaa-visual-structure.json`
    - **Apoio operacional e curadoria (3):** `curriculum.json`, `curation.json`, `questionnaire.json`
  - Achados descritivos medidos no repositório atual: **14/14 catálogos presentes**, **267 candidatos SKAE**, **226 identidades / 268 registros** de linhagem SKAE, **44 tarefas HMAA binárias**, **540 variantes** em `hmaa-guide-family.json`, **45 candidatos** em `curation.json`, **0 referências ontológicas pendentes**, **0 indicadores pendentes**, **0 IDs duplicados** e **0 erros estruturais** (`audit_sha256`: `6b550efc2822d5a719e1a251c09895fa1398e5245e7b8f029544b22374367cb0`).
  - Emite JSON canônico, relatório HTML imprimível e tabela de proveniência em CSV, com abstenção científica explícita e exclusão estrutural de `personal_entries.narrative` e `personal_profile.alias`.
- **Integração completa ao ecossistema de governança e custódia:**
  - `scripts/verify_consolidated_dossier.py`: suporte a `operational-catalogs-audit/v1` em `verify_catalog_audit`, `audit_custody_batch` (`operational_catalog_audit`) e `reconcile_artifacts` (verificação cruzada HIRP `ontology_vs_operational_catalog_nodes`).
  - `scripts/audit_catalog_governance.py`: nova opção retrocompatível `--include-operational` (`include_operational=False` por padrão), permitindo incluir a 5ª auditoria na cadeia HIAG e na reconciliação HIRP.
  - `web/src/evidence-integration.tsx`: verificação offline WebCrypto em `#auditoria-catalogos` com paridade byte a byte com o CLI Python (JSON, HTML imprimível e verificação HIRP `ontology_vs_operational_catalog_nodes`), sem `style=` inline.
  - `scripts/testes_afetados.py`: mapeamento de `scripts/audit_operational_catalogs.py` para `tests.test_operational_catalogs`.
- **Novos testes:**
  - `tests/test_operational_catalogs.py`: 6 testes unitários (catálogo real determinístico, fixture sintética com duplicatas/referências pendentes/arquivos ausentes, saídas HTML/CSV/CLI, verificação HIAG/HIRP, `--include-operational` e `testes_afetados.py`).
  - `web/e2e/catalog-governance.spec.ts`: novo teste E2E validando `operational-catalogs-audit/v1` via WebCrypto (íntegro e adulterado) com asserção de largura em **320 px** (`scrollWidth <= clientWidth`).

## 3. Riscos e mitigações
- **Risco de regressão no particionamento de `phase0.spec.ts`:** mitigado pela validação de contagem exata (`118 × 2 = 236` testes E2E), compilação `tsc --noEmit` e execução integral local com `--retries=0` (236/236 verdes).
- **Risco de quebra de checks obrigatórios na CI:** mitigado pela preservação exata dos jobs `Testes sintéticos`, `Varredura de segredos` e `Resultado da verificação`, além da validação imediata com `actionlint` (exit 0) e `tests/test_verify_ci.py`.
- **Risco de quebra de retrocompatibilidade em `audit_catalog_governance.py`:** mitigado mantendo `include_operational=False` como padrão e criando esquema versionado novo (`operational-catalogs-audit/v1`).

## 4. Itens omitidos deliberadamente (fora do escopo autônomo)
- Nenhuma alteração editorial em catálogos sinalizados para decisão humana (6 localizadores/DOIs compartilhados, 3 fontes sem referência, 6 indicadores sem operacionalização).
- Nenhuma curadoria instrumental IPIP, revisão profissional TPAE, dados reais ou referências não verificáveis.
- Nenhum arquivo protegido foi tocado (`AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `Cargo.lock`).

## 5. Medições locais consolidadas (valores medidos)

| Etapa | Lote 05 | Lote 06 | Lote 07 (medido) |
|---|---:|---:|---:|
| `git diff --check` | — | — | 0,02 s |
| `tsc --noEmit` | — | — | 8,73 s |
| `vite build` | — | — | 10,45 s |
| `cargo fmt --check` | — | — | 0,66 s |
| `cargo clippy -D warnings` | — | — | 0,26 s |
| `cargo build --locked` | — | — | 0,17 s |
| `cargo test --locked` | 156 testes | 156 testes | **156 testes** (106,67 s) |
| `python unittest` | 323 testes | 329 testes | **335 testes** (115,32 s) |
| `gitleaks` (dir + git) | 0 vazamentos | 0 vazamentos | 0 vazamentos (8,51 s + 5,25 s) |
| `actionlint` | 0 erros | 0 erros | 0 erros (0,02 s) |
| Playwright local (`--retries=0`, 2 portas) | 232 testes | 234 testes | **236 testes** (738 s / 12,3 min) |

**Linha de base da CI antes do Lote 07 (valores medidos):**
- Lote 04 (`pull_request`): **1.225 s**
- Lote 05 (`pull_request` #688): **1.387 s**
- Lote 06 (`pull_request` #696): **1.295 s** (`push` #695: **1.415 s**)

Os tempos reais da CI após o Lote 07 são registrados no relatório do PR a partir das execuções `push` e `pull_request` do GitHub Actions.
