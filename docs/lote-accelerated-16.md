# Lote Accelerated 16 — Rebalanceamento dos shards E2E, paridade das contagens descritivas das visões de catálogo e registro separado de fila e execução da CI

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `c6550cd86c3a23d5f4dece1b7b132b41f330a737` (após o Lote 15, PR #90).
**Prioridades atendidas:** itens autônomos A1, A2 e A4 da seção 5 de `docs/revisao-estrategica-lotes-11-15.md`.
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

---

## 1. A1 — Rebalanceamento dos shards E2E

### 1.1 Como o Playwright atribui os shards neste repositório

No Playwright 1.65.2 (`playwright/lib/runner/index.js`), os testes são agrupados por arquivo (`createTestGroups`, um grupo por arquivo salvo uso de modo serial). Os grupos seguem a ordem alfabética dos arquivos. `filterForShard` divide o total de testes ativos em fatias contíguas: com 4 shards e pesos iguais, cada fatia recebe `floor(total / 4)` testes, e o resto é distribuído um a um a partir do shard 1. Um grupo inteiro vai para o shard em que **começa**; grupos não são partidos entre shards. Por isso a distribuição depende do tamanho e da posição alfabética dos arquivos, e é previsível a partir da lista de arquivos.

Com 131 testes por navegador, as fatias-alvo são 33, 33, 33 e 32. Os limites de início são 0, 33, 66 e 99.

### 1.2 Distribuição antes ( `--list` por projeto e shard, `main` `c6550cd8`)

| Shard | Testes | Arquivos |
| --- | ---: | --- |
| 1/4 | 37 | `analysis-audits` (10), `catalog-governance` (4), `custody-reconciliation` (9), `evidence-audits` (14) |
| 2/4 | 29 | `hmaa-experimental` (22), `hmaa-experimental0-a-layout` (1), `hmaa-experimental0-b-memory` (6) |
| 3/4 | 41 | `hmaa-experimental0-c-labs` (10), `hmaa-journeys` (19), `hmaa-protocols` (12) |
| 4/4 | 24 | `phase0` (11), `protocol-reports` (2), `skae-lineage-reports` (2), `unified-matrix-*` (9) |

Igual em `chromium-desktop` e `webkit-iphone`.

### 1.3 Movimentos

| Origem | Destino | Testes movidos |
| --- | --- | ---: |
| `web/e2e/evidence-audits.spec.ts` (14 → 10) | `web/e2e/evidence-audits2.spec.ts` (novo; ordena depois de `evidence-audits.spec.ts` e antes de `hmaa-experimental.spec.ts`) | 4 (HIAE, HIDE, HIAS, HIAB) |
| `web/e2e/hmaa-protocols.spec.ts` (12 → 4) | `web/e2e/hmaa-protocolsz.spec.ts` (novo; ordena depois de `hmaa-protocols.spec.ts` e antes de `phase0.spec.ts`) | 8 (os 8 últimos testes do arquivo) |

- Os arquivos de destino recebem apenas a linha de `import` de `./helpers` já usada pela origem e os blocos de teste copiados sem alteração. Nenhum dos arquivos de origem tem auxiliares locais, `beforeEach` ou `describe`.
- Reconstrução dos arquivos originais pela concatenação de origem e destino: o texto dos testes é idêntico ao da `main`. A única diferença é a remoção de linhas em branco no fim dos arquivos de origem encurtados (`git diff --check` limpo).
- Nenhum teste removido; `--retries=0` mantido; `web/playwright.config.ts` e o workflow não foram alterados.

### 1.4 Distribuição depois (`--list`)

| Shard | Testes | Arquivos |
| --- | ---: | --- |
| 1/4 | 33 | `analysis-audits` (10), `catalog-governance` (4), `custody-reconciliation` (9), `evidence-audits` (10) |
| 2/4 | 33 | `evidence-audits2` (4), `hmaa-experimental` (22), `hmaa-experimental0-a-layout` (1), `hmaa-experimental0-b-memory` (6) |
| 3/4 | 33 | `hmaa-experimental0-c-labs` (10), `hmaa-journeys` (19), `hmaa-protocols` (4) |
| 4/4 | 33 | `hmaa-protocolsz` (8), `phase0` (11), `protocol-reports` (2), `skae-lineage-reports` (2), `unified-matrix-*` (10, incluindo o teste novo deste lote) |

Total: 132 testes por navegador, **264** execuções (262 antes + 2 do teste novo).

### 1.5 Duração por shard na CI antes do rebalanceamento

Durações em segundos, da API de jobs do GitHub Actions. "Job" = `completed_at − started_at` do job; "suíte" = etapa `Executar suíte E2E`.

| Shard | push #764 job / suíte | pull_request #765 job / suíte | push na `main` #766 job / suíte |
| --- | ---: | ---: | ---: |
| chromium-desktop 1/4 | 252 / 219 | 242 / 203 | 220 / 160 |
| chromium-desktop 2/4 | 219 / 185 | 231 / 192 | 228 / 187 |
| chromium-desktop 3/4 | 257 / 220 | 305 / 263 | 321 / 284 |
| chromium-desktop 4/4 | 120 / 79 | 106 / 71 | 117 / 60 |
| webkit-iphone 1/4 | 295 / 248 | 259 / 182 | 241 / 177 |
| webkit-iphone 2/4 | 266 / 198 | 228 / 184 | 278 / 214 |
| webkit-iphone 3/4 | 330 / 287 | 333 / 263 | 355 / 306 |
| webkit-iphone 4/4 | 142 / 92 | 175 / 88 | 147 / 91 |

Nas três execuções, o shard 3/4 foi o mais longo em webkit-iphone, e em chromium-desktop foi o mais longo em #765 e #766. As durações depois do rebalanceamento são medidas nas execuções da CI deste lote sobre o SHA publicado e registradas no relatório do PR. Não há commit adicional depois da CI, para não invalidar o SHA verificado.

---

## 2. A2 — Paridade das contagens descritivas das visões de catálogo

### 2.1 Abordagem

Mesma abordagem do Lote 15: o valor esperado é derivado diretamente dos arquivos de catálogo, sem usar os geradores das matrizes.

- Nós do cruzamento: nós com protocolo HMAA (`scope` ou `protocol.atlas_node` em `catalog/hmaa-protocols.json`) ou com registro SKAE (`construct_ids` dos candidatos de `skae-instruments.json`, `skae-ota.json` e `skae-expansion.json`, dos instrumentos de `registry.json` e dos candidatos de `sire.json`).
- Macrodomínio primário: primeiro ancestral `parte_de` com `kind = macrodominio` (o próprio nó incluído), em ordem de id, ou `sem_macrodominio`.
- Registros SKAE: união dos ids acima com os ids de `skae-lineage.json`; famílias canônicas: `identities` de `skae-lineage.json`.

Valores derivados nesta edição: 1.120 nós; 16 protocolo+SKAE, 952 apenas protocolo, 152 apenas SKAE; 51 grupos de macrodomínio (50 macrodomínios e "Sem macrodomínio", este com 694 nós); 701 protocolos HMAA; 285 registros SKAE; 226 famílias canônicas SKAE; 7 entradas em `catalog/curriculum.json`.

### 2.2 Contagens conferidas

| Visão | Contagem exibida | Resultado |
| --- | --- | --- |
| Explorador `#matriz-unificada` | KPIs de nós, protocolos HMAA, registros SKAE e famílias canônicas | igual aos catálogos |
| Explorador `#matriz-unificada` | distribuição por macrodomínio: 3 categorias e total por linha, rodapé, contagem da barra "Sem macrodomínio" | igual aos catálogos, linha a linha (51 linhas) |
| Explorador `#matriz-unificada` | exportação JSON do recorte completo, distribuição recalculada das linhas | igual aos catálogos |
| Explorador `#matriz-unificada` | entradas de currículo declaradas | 7, igual a `catalog/curriculum.json` e a `curriculum_matrix_counts.curriculum_entries` do v2 |
| Catálogo `#catalogo`, linhagem SKAE | fichas filtradas e famílias canônicas | 285 e 226, igual aos catálogos |
| Auditoria de catálogos | distribuição do resumo v1 e do resumo v2 carregados | igual aos catálogos, linha a linha |
| CLI `build_unified_catalog_matrix.py` | cruzamento de v1 e v2 agregado por macrodomínio e categoria | igual aos catálogos |

**Nenhuma divergência de contagem foi encontrada.**

### 2.3 Divergência de rótulo encontrada e corrigida

A auditoria de catálogos mostrava o grupo sem macrodomínio ancestral com o rótulo `sem_macrodominio`, enquanto o explorador `#matriz-unificada` mostrava `Sem macrodomínio`. As contagens eram as mesmas.

- Causa: a CLI grava `macrodominio_label = "sem_macrodominio"` quando o nó não tem macrodomínio ancestral (`latest_nodes.get(primary_macro, {}).get("label") or primary_macro`). O explorador usa `"Sem macrodomínio"`. O componente comum `summarizeCrosswalkByMacrodomain` só aplicava o rótulo em português quando o rótulo vinha vazio; como a CLI envia o próprio id, a auditoria exibia o id.
- **Lado divergente: a exibição na auditoria de catálogos**, que repetia o id gravado pela CLI em vez do rótulo em português usado pelo explorador e anunciado no texto do painel ("Nós sem macrodomínio ancestral declarado aparecem em 'Sem macrodomínio'").
- Correção: em `web/src/unified-matrix-distribution.tsx`, o grupo `sem_macrodominio` passa a ser exibido sempre como `Sem macrodomínio`. O JSON da CLI, seus digests e as contagens não mudam.

### 2.4 Testes

- `tests/test_catalog_view_parity.py`: 4 testes Python. Derivam a distribuição e os totais dos catálogos, conferem v1 e v2 da CLI, fixam as contagens da edição e conferem que o código do navegador usa as mesmas fontes SKAE e a mesma regra de macrodomínio.
- `web/e2e/unified-matrix-distribution-parity.spec.ts`: 1 teste (2 execuções). Deriva os valores dos catálogos em Python dentro do próprio teste e compara a tela do explorador, a exportação JSON, a linhagem SKAE em `#catalogo` e a auditoria com v1 e v2. Confere também a ausência do apelido sentinela sintético e `scrollWidth <= clientWidth` em 320 px.

---

## 3. A4 — Fila e execução da CI registradas separadamente

Definições usadas, com os campos expostos pela API do GitHub Actions:

- **Fila da execução:** `run_started_at − created_at`.
- **Duração da execução:** `updated_at − run_started_at`.
- **Fila de cada job:** `started_at − created_at` do job.
- **Execução de cada job:** `completed_at − started_at` do job.
- O tempo entre a conclusão de um job e a criação dos jobs dependentes (por exemplo, entre o fim de `rust-web` e a criação dos shards E2E) não é exposto como campo próprio; é calculado pela diferença entre esses horários quando necessário. Métricas não expostas ficam como **não medido**.

| Execução (Lote 15) | Evento | Fila da execução (s) | Duração da execução (s) | Fila dos jobs (s) |
| --- | --- | ---: | ---: | --- |
| #764 (run 53082017017) | push | 0 | 671 | 2 a 3 |
| #765 (run 53082053559) | pull_request | 0 | 684 | 2 a 4 |
| #766 (run 53084039401) | push na `main` | 0 | 681 | 2 a 4 |

Nas três execuções, `created_at` e `run_started_at` coincidem no segundo, então a fila da execução medida é 0 s. A espera de cada job por um runner ficou entre 2 e 4 s. Execuções da CI deste lote: registradas no relatório do PR, com a mesma separação.

---

## 4. Itens omitidos e decisões preservadas

- Itens A3 (navegação entre visões) e A5 (telemetria de tokens e CPU) não fazem parte deste lote.
- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria IPIP e TPAE, regra de vínculo da matriz de currículo.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `Cargo.lock`. Nenhum código Rust foi alterado.

---

## 5. Medições da verificação final

Tempos de relógio no computador do agente, 2027-01-01 (UTC-3).

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,01 | Exit 0 |
| `npx tsc --noEmit` | 9,43 | Exit 0 |
| `npx vite build` | 2,88 | Exit 0 |
| `cargo fmt --all -- --check` | 0,55 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 53,00 | Exit 0 (inclui compilação do zero neste worktree) |
| `cargo build --locked` | 22,89 | Exit 0 |
| `cargo test --locked` | 133,49 | 157/157 |
| Python `unittest` | 136,73 | 397/397 (+4) |
| `gitleaks dir` | 7,64 | Exit 0, sem vazamentos |
| `gitleaks git` | 5,18 | Exit 0, sem vazamentos |
| `actionlint` | 0,01 | Exit 0 |
| Playwright integral (`--retries=0`, portas 3419/3420) | 742,27 | **264/264** |

Antes do bloco integral, a execução direcionada dos specs `evidence-audits`, `evidence-audits2`, `hmaa-protocols`, `hmaa-protocolsz` e `unified-matrix-distribution` passou em 56/56, e o spec novo de paridade passou em 2/2.

Observação de ambiente: o worktree novo precisou compilar o OpenSSL vendorizado, e o utilitário `make` não estava instalado no computador; ele foi instalado para permitir a compilação. Isso não altera o repositório.
