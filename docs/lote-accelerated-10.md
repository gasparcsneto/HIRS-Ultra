# Lote Accelerated 10 — Matriz Cruzada Unificada de Catálogos, Explorador `#matriz-unificada`, Verificação WebCrypto Offline e Registro da Faixa A em `testes_afetados.py`

**Data:** 2026-12-31  
**Perfil operacional:** Accelerated (execução local no computador do bot, sem alteração da fila HAES nem dos arquivos `AGENTS.md`, `docs/haes.md` e `docs/haes-retomada.md`).  
**Base (`main`):** `1e6eb093e7581d486fc18525999bc743d7b99543` (após mesclagem dos PRs #83 / Lote 09 e #82 / Faixa Paralela A).  
**Natureza:** estritamente descritiva, reprodutível e baseada exclusivamente em dados sintéticos e nos catálogos já existentes. Nenhum escore, índice, norma, precisão psicométrica, tendência, ranking, recomendação de instrumento ou diagnóstico foi criado.

---

## 1. Objetivo e escopo entregue

O Lote Accelerated 10 conclui o ciclo dos lotes 06–10 unificando as três matrizes determinísticas parametrizadas construídas nos lotes 08, 09 e na faixa paralela A (protocolos-indicadores HMAA, linhagem documental SKAE e famílias de estímulos HMAA) em um índice cruzado verificável offline e em um explorador web sob demanda, além de registrar a faixa paralela A no seletor determinístico de testes afetados e entregar a revisão estratégica consolidada dos lotes 06–10.

### Entregas principais

1. **Registro da Faixa Paralela A e do novo construtor no seletor de testes afetados (`scripts/testes_afetados.py`, `tests/test_testes_afetados.py`):**
   - Mapeamento explícito `scripts/build_hmaa_family_matrix.py` → `tests.test_hmaa_family_matrix` e `scripts/build_unified_catalog_matrix.py` → `tests.test_unified_catalog_matrix`, ambos cobertos por testes unitários determinísticos.
2. **Gerador determinístico da matriz cruzada unificada (`scripts/build_unified_catalog_matrix.py`, `tests/test_unified_catalog_matrix.py`):**
   - Esquema versionado novo e retrocompatível: `hirs-ultra.catalog.unified-matrix-summary/v1` (`version: "1.0.0"`).
   - Compõe diretamente `build_protocol_indicator_matrix`, `build_skae_lineage_matrix` e `build_hmaa_family_matrix` sem duplicar lógica nem fabricar conteúdo científico.
   - Contagens descritivas observadas nos catálogos atuais:
     - **3 matrizes componentes** verificadas por digest SHA-256 (`protocol_indicator`, `skae_lineage`, `hmaa_families`).
     - **701 protocolos HMAA** em **239 famílias**, **285 registros SKAE** em **226 famílias canônicas**, **7 famílias de estímulos HMAA** com **596 unidades** e **588 protocolos vinculados**.
     - **1.120 nós ontológicos** no cruzamento descritivo (**16** com protocolo HMAA + SKAE, **952** apenas protocolo HMAA, **152** apenas SKAE; **586** com vínculo declarado de família de estímulos HMAA).
   - Exportações `--json-out`, `--csv-out`, `--html-out` (compatível com CSP, sem `style=` inline e sem `<script>`), `--bundle-dir` e verificação offline `--verify` com paridade byte-a-byte de `summary_sha256` (JSON canônico com chaves ordenadas) com o navegador.
   - Exclusão estrutural de `personal_entries.narrative` e `personal_profile.alias`, com teste de sentinela e rejeição de adulteração.
3. **Explorador web da Matriz Unificada (`web/src/unified-matrix-explorer.tsx`, `web/src/unified-matrix-reports.ts`, rota `#matriz-unificada`):**
   - Carregado sob demanda via `React.lazy` + `DeferredView` (`role="status"`), gerando chunk próprio de `13,07 kB` (`4,35 kB` gzip) sem inflar o bundle inicial.
   - Conectado à navegação (`web/src/navigation.tsx`), ao Painel do participante (`web/src/participant-dashboard.tsx`), à Biblioteca de protocolos (`#biblioteca`), ao Registro/Linhagem SKAE (`#catalogo`), às Avaliações modulares (`#avaliacoes-modulares`) e à Análise (`#analise?secao=auditoria-catalogos`).
   - Filtros descritivos por categoria de cobertura, macrodomínio e busca textual, declaração explícita de abstenção científica, exportações JSON/CSV/HTML imprimível (CSP-safe) e layout validado em 320 px (`scrollWidth <= clientWidth`).
4. **Verificação WebCrypto offline de `unified-matrix-summary/v1` na Análise (`web/src/evidence-integration.tsx`, `web/src/analysis.tsx`):**
   - Extensão de `verifyCatalogAuditOffline` e da seção `#auditoria-catalogos` para verificar `hirs-ultra.catalog.unified-matrix-summary/v1` via WebCrypto SHA-256 (zero envio ao servidor), exibir os digests das 3 matrizes componentes, rejeitar adulterações e permitir exportação JSON/CSV/HTML e anexo à cadeia de custódia.
5. **Testes E2E dedicados (`web/e2e/unified-matrix.spec.ts`):**
   - 2 novos testes em arquivo próprio (+4 execuções entre `chromium-desktop` e `webkit-iphone`, elevando o total de **244** para **248** testes), validando `#matriz-unificada`, layout em 320 px e paridade real CLI Python ↔ WebCrypto no navegador.
6. **Revisão estratégica consolidada dos lotes 06–10 (`docs/revisao-estrategica-lotes-06-10.md`):**
   - Tabela factual de medições por lote (06–10 + faixa paralela A), comparação objetiva da operação elástica em duas faixas versus lotes em faixa única, riscos observados e prioridades recomendadas separando itens autônomos de decisões humanas.

---

## 2. Princípios preservados e itens deliberadamente omitidos

- **Zero alteração em código Rust ou migrações:** `server/`, `Cargo.lock`, autenticação, consentimento e SQLCipher permaneceram intactos porque `/api/foundation` já expunha todos os catálogos necessários.
- **Zero edição em arquivos protegidos ou da faixa paralela B:** `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md` e qualquer arquivo de `curriculum`/`questionnaire`/`curation` permaneceram intactos.
- **Itens humanos preservados fora do lote:** nenhuma edição nos 6 DOIs/localizadores compartilhados, nas 3 fontes não referenciadas, nos 6 indicadores sem operacionalização, na curadoria IPIP nem na tradução/reconciliação TPAE.

---

## 3. Medições reais de tempo (Lote Accelerated 10)

Todas as medições locais abaixo são tempos de relógio (`wall-clock`) obtidos no computador do agente em 31 de dezembro de 2026 (America/Sao_Paulo, UTC-3).

| Etapa da bateria integral | Tempo real medido (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,02 | Exit 0 |
| `npx tsc --noEmit` | 8,38 | Exit 0 |
| `npx vite build` | 2,63 | Exit 0 (chunk `unified-matrix-explorer` = 13,07 kB) |
| `cargo fmt --all -- --check` | 0,59 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 5,83 | Exit 0 |
| `cargo build --locked` | 0,15 | Exit 0 |
| `cargo test --locked` | 110,46 | **157/157 aprovados** |
| Python `unittest` (`tests/test_*.py`) | 116,15 | **358/358 aprovados** (+5 novos no Lote 10) |
| `gitleaks dir --no-banner --redact .` | 7,62 | Exit 0 (0 vazamentos) |
| `gitleaks git --no-banner --redact .` | 5,12 | Exit 0 (0 vazamentos) |
| `actionlint .github/workflows/ci.yml` | 0,01 | Exit 0 (0 erros) |
| Playwright integral (`--retries=0`, dual-port 3419+3420, 2 workers) | **779,13** | **248/248 aprovados** (13,0 min, +4 execuções) |

**Distribuição dos shards E2E (`chromium-desktop`, `--list`):** shard 1/4 = 37 testes (4 arquivos), shard 2/4 = 41 testes (2 arquivos), shard 3/4 = 40 testes (2 arquivos), shard 4/4 = 6 testes (3 arquivos) — total **124 testes × 2 navegadores = 248 execuções**.

As durações reais das execuções da CI no GitHub Actions (`push` e `pull_request`) deste lote são registradas no relatório do PR após a conclusão verde das duas execuções.
