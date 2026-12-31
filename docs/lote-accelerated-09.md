# Lote Accelerated 09 — Matriz Parametrizada de Linhagem e Instrumentos SKAE, Explorador em `#catalogo` e Integração Intermódulos

**Data:** 2026-12-31  
**Perfil operacional:** Accelerated (execução local no computador do bot, sem alteração da fila HAES nem dos arquivos `AGENTS.md`, `docs/haes.md` e `docs/haes-retomada.md`).  
**Base (`main`):** `f58981c9405d2d68a6826e88e62ff07d749ab0d4` (após mesclagem do PR #81 / Lote Accelerated 08).  
**Natureza:** estritamente descritiva, reprodutível e baseada em dados sintéticos e catálogos já existentes. Nenhum escore, índice, norma, precisão psicométrica, tendência, ranking, diagnóstico ou recomendação de instrumento foi introduzido.

---

## 1. Objetivo e escopo do lote

O Lote 08 introduziu a matriz determinística parametrizada de protocolos HMAA por indicadores da ontologia (`#biblioteca` e `#avaliacoes-modulares`). O Lote 09 estende a mesma arquitetura determinística, parametrizada e auditável para a família de catálogos de **instrumentos e linhagem documental SKAE**, conectando o Registro de Instrumentos (`#catalogo`) ao Human Identity Atlas (`#atlas`), ao Painel (`#painel`), à Biblioteca de Protocolos (`#biblioteca`) e à auditoria de governança de catálogos na Análise (`#analise?secao=governanca-catalogos`).

## 2. Entregas implementadas

1. **Gerador determinístico de matriz parametrizada SKAE (`scripts/build_skae_lineage_matrix.py`):**
   - Esquema versionado novo e retrocompatível: `hirs-ultra.catalog.skae-lineage-matrix/v1` (`schema_version: "1.0.0"`).
   - Deriva exclusivamente de catálogos já existentes no repositório (`catalog/skae-lineage.json`, `catalog/skae-instruments.json`, `catalog/skae-ota.json`, `catalog/skae-expansion.json`, `catalog/registry.json`, `catalog/sire.json` e `catalog/ontology.json`), sem alterar ou fabricar conteúdo científico.
   - Reconcilia as 226 famílias canônicas (`inst-*`) e todos os registros de linhagem documental (11 tipos de relação: `edicao`, `traducao`, `implementacao`, `forma_curta`, `traducao_de_forma_curta`, `forma_longa`, `adaptacao_populacional`, `biblioteca`, `familia`, `versao`, `dossie`), além de evidenciar de forma transparente as fichas sem linhagem canônica atribuída (`sem_linhagem_canonica`).
   - Filtros parametrizados via CLI (`--relation`, `--language`, `--source-catalog`, `--kind`, `--evidence`, `--construct`, `--canonical-id`, `--lineage-status`, `--query`), exportações `--json-out`, `--csv-out` e `--html-out` (HTML compatível com CSP, sem `style=` inline nem `<script>`), e verificação offline de integridade `--verify-matrix` via SHA-256 canônico (`matrix_sha256`).
   - Coberto por 5 testes unitários em `tests/test_skae_lineage_matrix.py` e registrado no seletor `scripts/testes_afetados.py` (+1 teste em `tests/test_testes_afetados.py`).

2. **Exposição aditiva de `skae_lineage` em `/api/foundation` (`server/src/http.rs`):**
   - Adiciona o campo estático `"skae_lineage": &*catalog::INSTRUMENT_LINEAGE` ao snapshot `FOUNDATION_JSON` (catálogo fixo da edição, sem dados de participantes).
   - Coberto pelo novo teste Rust `foundation_exposes_skae_lineage_catalog` em `server/src/http/tests.rs` (elevando a suíte Rust de 156 para **157** testes). Como `server/src/http.rs` é arquivo crítico no seletor de testes afetados, recebeu verificação imediata de `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` e `cargo test --locked` logo após a alteração.

3. **Motor determinístico no navegador, explorador parametrizado em `#catalogo` e pontes intermódulos (`web/src/skae-lineage-reports.ts`, `web/src/skae-lineage-explorer.tsx`, `web/src/api.ts`, `web/src/main.tsx`, `web/src/participant-dashboard.tsx`, `web/src/style.css`):**
   - Espelha no navegador o esquema `hirs-ultra.catalog.skae-lineage-matrix/v1` com digest SHA-256 via WebCrypto (`crypto.subtle.digest`), exportação em JSON, CSV e HTML imprimível compatível com CSP (sem `style=` inline nem `<script>`), exclusão explícita de `personal_entries.narrative` e `personal_profile.alias` e declaração de abstenção de inferência.
   - Agrupa fichas por família canônica (`inst-*`) com contadores descritivos (fichas filtradas, famílias canônicas, famílias com múltiplos membros, registros com vínculo ao Atlas e constructos distintos), filtros combináveis (busca textual, relação de linhagem, idioma, catálogo de origem, tipo de ficha e status de linhagem), links diretos para cada constructo no Human Identity Atlas (`#atlas?caracteristica=...`), ponte direta para `#analise?secao=governanca-catalogos` e `#biblioteca`, além de bloco dedicado para fichas `sem_linhagem_canonica`.
   - Adiciona no Painel (`#painel`) o atalho descritivo `Explorar registro e linhagem SKAE` apontando para `#catalogo`.

4. **Nova suíte E2E de domínio (`web/e2e/skae-lineage-reports.spec.ts`):**
   - 2 cenários completos executados em `chromium-desktop` e `webkit-iphone` (+4 testes E2E, elevando o total de 240 para **244** testes sem remover nenhum teste existente), validando navegação `#painel -> #catalogo -> #analise?secao=governanca-catalogos`, filtros parametrizados, correspondência exata do digest SHA-256 exibido e exportado, downloads JSON/CSV/HTML, compatibilidade CSP, ausência de PII (`SENTINELA_LOTE09_ALIAS`) e ausência de estouro horizontal em **320 px**.

---

## 3. Avaliação de risco e mitigações

- **Alteração em arquivo crítico (`server/src/http.rs`):** mitigada restringindo a mudança a uma única chave aditiva de catálogo estático (`skae_lineage`) em `FOUNDATION_JSON`, sem tocar em autenticação, consentimento, criptografia ou migrações, e executando imediatamente `cargo fmt --check`, `cargo clippy -D warnings` e `cargo test --locked`.
- **Sincronização assíncrona de digest WebCrypto em WebKit:** durante a primeira execução completa do Playwright, identificou-se uma condição de corrida no teste E2E em `webkit-iphone` ao ler `skae-lineage-sha256` antes da atualização do `useEffect` após dois `selectOption` consecutivos. Corrigida no teste aguardando a igualdade exata entre `data-testid="skae-lineage-sha256"` e o `matrix_sha256` exportado no JSON, validada com `--repeat-each=2` e confirmada em seguida na execução integral `--retries=0` (**244/244 verdes**).
- **Vazamento de PII ou quebra de CSP:** mitigado construindo toda a matriz apenas a partir de metadados bibliográficos estáticos e contagens inteiras, validado com apelido sentinela `SENTINELA_LOTE09_ALIAS` e checagens explícitas de ausência de `style=` e `<script>`.
- **Balanceamento dos shards E2E na CI:** mitigado isolando os novos testes em arquivo próprio de domínio (`web/e2e/skae-lineage-reports.spec.ts`).

---

## 4. Itens deliberadamente omitidos (fora do escopo autônomo)

- Nenhuma edição editorial nos arquivos de catálogo (`catalog/*.json`): os achados que exigem decisão humana (DOIs compartilhados, fontes sem referência, indicadores sem operacionalização, atribuição editorial das 17 fichas SKAE ainda sem entrada em `skae-lineage.json`, curadoria IPIP e TPAE) permanecem intocados e sinalizados de forma puramente descritiva.
- Nenhuma modificação em `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md` ou `Cargo.lock`.

---

## 5. Medições locais consolidadas (valores medidos)

| Etapa | Lote 06 | Lote 07 | Lote 08 | Lote 09 (medido) |
|---|---:|---:|---:|---:|
| `git diff --check` | — | 0,02 s | 0,33 s | **0,21 s** |
| `tsc --noEmit` | — | 8,73 s | 8,58 s | **8,46 s** |
| `vite build` | — | 10,45 s | 3,11 s | **2,93 s** |
| `cargo fmt --check` | — | 0,66 s | 0,75 s | **0,70 s** |
| `cargo clippy -D warnings` | — | 0,26 s | 0,31 s | **0,30 s** |
| `cargo build --locked` | — | 0,17 s | 0,33 s | **0,29 s** |
| `cargo test --locked` | 156 testes | 156 testes (106,67 s) | 156 testes (106,02 s) | **157 testes (106,87 s)** |
| `python unittest` | 329 testes | 335 testes (115,32 s) | 340 testes (117,42 s) | **346 testes (115,98 s)** |
| `gitleaks` (dir + git) | 0 vazamentos | 0 vazamentos (8,51 s + 5,25 s) | 0 vazamentos (8,15 s + 5,39 s) | **0 vazamentos (8,28 s + 5,36 s)** |
| `actionlint` | 0 erros | 0 erros (0,02 s) | 0 erros (0,17 s) | **0 erros (0,14 s)** |
| Playwright local (`--retries=0`, 2 portas) | 234 testes | 236 testes (738 s / 12,3 min) | 240 testes (782,25 s / 13,0 min) | **244 testes (778 s / 13,0 min)** |

**Linha de base da CI antes do Lote 09 (valores medidos):**
- Lote 04 (`pull_request`): **1.225 s**
- Lote 05 (`pull_request` #688): **1.387 s**
- Lote 06 (`pull_request` #696): **1.295 s** (`push` #695: **1.415 s**)
- Lote 07 (`pull_request`, PR #80 com 4 shards por navegador): **814 s**

Os tempos reais da CI do Lote 09 serão registrados no relatório final a partir das execuções `push` e `pull_request` do GitHub Actions.
