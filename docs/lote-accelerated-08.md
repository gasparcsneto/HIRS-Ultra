# Lote Accelerated 08 — Matriz Parametrizada de Protocolos e Indicadores, Explorador da Biblioteca HMAA e Relatório Estruturado com Ponte HISD/HIAV

Este documento registra o escopo, a análise de risco, os itens deliberadamente omitidos e as medições reais do **Lote Accelerated 08**, executado a partir da base `main` em `202e1edd29662b81c481d706d88ca344fdb73c50` (após o merge do PR #80 / Lote 07).

## 1. Princípios preservados

- **Dados estritamente sintéticos** e **saídas estritamente descritivas** (contagens inteiras, linhagem estrutural existente, estados observados e digests SHA-256 canônicos), com abstenção explícita de inferência conjunta ou clínica.
- **Zero invenção científica:** a matriz parametrizada deriva exclusivamente dos registros já existentes em `catalog/hmaa-protocols.json` (701 protocolos) e `catalog/ontology.json` (4.567 nós e 4.883 relações), sem criar novos protocolos, indicadores, referências, escores, índices, normas, estimativas de precisão/confiabilidade, rankings ou diagnósticos.
- **Zero exposição de PII:** `personal_entries.narrative` e `personal_profile.alias` permanecem estruturalmente excluídos de todas as visualizações e exportações (JSON, CSV e HTML imprimível).
- **Zero alteração em arquivos protegidos ou contratos críticos:** `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `Cargo.lock`, autenticação, consentimento e migrações SQLCipher permanecem intactos.
- **CSP e responsividade:** zero `style=` inline, zero `<script>` em relatórios HTML exportados e layout validado em 320 px (`scrollWidth <= clientWidth`).

## 2. Escopo entregue (4 pilares integrados)

1. **Matriz determinística parametrizada de famílias de protocolos e indicadores (`scripts/build_protocol_indicator_matrix.py`, esquema `hirs-ultra.catalog.protocol-indicator-matrix/v1`):**
   - Cruza `catalog/hmaa-protocols.json` e `catalog/ontology.json` por meio das relações `parte_de` e `operacionaliza`, mapeando os **701 protocolos existentes** em **239 famílias parametrizadas** `(nível, método, modo de execução, elegibilidade, macrodomínio principal)`, cobrindo **50 macrodomínios**, **280 escopos únicos**, **688 nós do Atlas** e **1.510 indicadores existentes vinculados**.
   - Suporta filtragem determinística via CLI (`--macrodominio`, `--nivel`, `--metodo`, `--modo`, `--eligibilidade`) e exportação em JSON canônico com `matrix_sha256`, CSV RFC-4180 (com BOM UTF-8) e relatório HTML imprimível autocontido.
   - Coberto por 4 testes unitários em `tests/test_protocol_indicator_matrix.py` e registrado em `scripts/testes_afetados.py` (+1 teste em `tests/test_testes_afetados.py`).

2. **Explorador parametrizado e distribuição descritiva na Biblioteca de Protocolos (`#biblioteca` em `web/src/assessment.tsx` e `web/src/protocol-reports.ts`):**
   - Mantém retrocompatibilidade integral com o seletor `Nível mínimo do protocolo` (padrão nível 1, agora com opção `Todos os níveis`) e adiciona filtros combináveis por `Método do protocolo`, `Modo de execução`, `Escopo` e busca textual, além do botão `Limpar filtros`.
   - Exibe distribuição descritiva em gráfico SVG responsivo (`role="img"`, contagens inteiras por modo de execução sobre a fatia filtrada, sem inline `style=`) com legenda de abstenção explícita.
   - Permite exportar qualquer fatia filtrada em JSON (`hirs-ultra.hmaa.protocol-catalog-slice/v1` com SHA-256 WebCrypto), CSV e relatório HTML imprimível, e adiciona ponte direta `Analisar no HIAV` (`#analise?busca=<atlas_node>`) em cada protocolo.

3. **Gerador de relatório descritivo estruturado HMAA e integração cruzada HISD/HIAV (`AssessmentReport` em `web/src/assessment.tsx` e `web/src/participant-dashboard.tsx`):**
   - Adiciona ponte direta `Abrir análise descritiva (HIAV)` no relatório da avaliação modular (`#analise?macro=<scope.id>` para macrodomínios ou `#analise`).
   - Adiciona painel de exportação estruturada do relatório HMAA em JSON (`hirs-ultra.hmaa.descriptive-report/v1` com `report_sha256` WebCrypto e `private_fields_excluded`), CSV de cobertura por escopo ativo e relatório HTML imprimível autocontido, com feedback acessível em `role="status"`.
   - Adiciona atalho descritivo no Painel (`#painel`) para a Biblioteca de Protocolos (`#biblioteca`) e para a Análise descritiva (`#analise`).

4. **Nova suíte E2E de domínio (`web/e2e/protocol-reports.spec.ts`):**
   - 2 cenários completos executados em `chromium-desktop` e `webkit-iphone` (+4 testes E2E, elevando o total de 236 para **240** testes sem remover nenhum teste existente), validando filtros, downloads JSON/CSV/HTML, digests SHA-256, ausência de PII (`SENTINELA_LOTE08_ALIAS`), links cruzados para o HIAV e layout sem estouro horizontal em 320 px.

## 3. Avaliação de risco e mitigações

- **Risco de regressão nos seletores E2E existentes da Biblioteca de Protocolos:** mitigado preservando o texto exato `Biblioteca de protocolos originais`, o rótulo `Nível mínimo do protocolo` com valor inicial `1` (ou nível do protocolo destacado) e renomeando o novo filtro de método para `Método do protocolo` para evitar colisão de acessibilidade com o grupo de navegação `Métodos e instrumentos`.
- **Risco de vazamento de PII ou quebra de CSP em relatórios exportados:** mitigado construindo payloads estritamente a partir de metadados estruturais e contagens inteiras (excluindo `personal_entries.narrative`, `personal_profile.alias` e texto livre do objetivo), com teste E2E usando apelido sentinela e checagem explícita de ausência de `style=` e `<script>`.
- **Risco de desbalanceamento dos shards E2E na CI:** mitigado isolando os novos testes em arquivo próprio de domínio (`web/e2e/protocol-reports.spec.ts`), mantendo o particionamento equilibrado entre os 4 shards por navegador.

## 4. Itens deliberadamente omitidos (fora do escopo autônomo)

- Nenhuma criação ou edição de conteúdo científico editorial nos catálogos (os achados de decisão humana dos lotes anteriores — 6 localizadores/DOIs compartilhados, 3 fontes sem referência, 6 indicadores sem operacionalização — permanecem intactos para revisão humana).
- Nenhuma curadoria instrumental IPIP, revisão profissional TPAE, dados reais de participantes ou referências não verificáveis.
- Nenhuma alteração em `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md` ou `Cargo.lock`.

## 5. Medições locais consolidadas (valores medidos)

| Etapa | Lote 05 | Lote 06 | Lote 07 | Lote 08 (medido) |
|---|---:|---:|---:|---:|
| `git diff --check` | — | — | 0,02 s | 0,33 s |
| `tsc --noEmit` | — | — | 8,73 s | 8,58 s |
| `vite build` | — | — | 10,45 s | 3,11 s |
| `cargo fmt --check` | — | — | 0,66 s | 0,75 s |
| `cargo clippy -D warnings` | — | — | 0,26 s | 0,31 s |
| `cargo build --locked` | — | — | 0,17 s | 0,33 s |
| `cargo test --locked` | 156 testes | 156 testes | 156 testes (106,67 s) | **156 testes** (106,02 s) |
| `python unittest` | 323 testes | 329 testes | 335 testes (115,32 s) | **340 testes** (117,42 s) |
| `gitleaks` (dir + git) | 0 vazamentos | 0 vazamentos | 0 vazamentos (8,51 s + 5,25 s) | 0 vazamentos (8,15 s + 5,39 s) |
| `actionlint` | 0 erros | 0 erros | 0 erros (0,02 s) | 0 erros (0,17 s) |
| Playwright local (`--retries=0`, 2 portas) | 232 testes | 234 testes | 236 testes (738 s / 12,3 min) | **240 testes** (782,25 s / 13,0 min) |

**Linha de base da CI antes do Lote 08 (valores medidos):**
- Lote 04 (`pull_request`): **1.225 s**
- Lote 05 (`pull_request` #688): **1.387 s**
- Lote 06 (`pull_request` #696): **1.295 s** (`push` #695: **1.415 s**)
- Lote 07 (`pull_request`, PR #80 com 4 shards por navegador): **814 s**

Os tempos reais da CI do Lote 08 serão registrados no relatório final a partir das execuções `push` e `pull_request` do GitHub Actions.
