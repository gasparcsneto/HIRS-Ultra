# Lote Accelerated 15 — Paridade de contagem entre o explorador `#matriz-unificada` e o resumo unificado da CLI, e revisão estratégica dos lotes 11 a 15

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `1eed6c764be3a5b2177dd60bfd98b7c78b8a7798` (após o Lote 14, PR #89).
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

---

## 1. Divergência de contagem do cruzamento unificado

### 1.1 Observação registrada no Lote 14

`docs/lote-accelerated-14.md` registrou que o explorador `#matriz-unificada` mostrava **1.119** nós no cruzamento, sendo **151** "apenas registro SKAE", enquanto o resumo `unified-matrix-summary/v1` gerado pela CLI `scripts/build_unified_catalog_matrix.py` declarava **1.120** nós, sendo **152** "apenas registro SKAE". A diferença já existia antes do Lote 14.

### 1.2 Causa raiz

Os dois lados montam o cruzamento a partir de fontes diferentes para os registros SKAE:

- **CLI (Python):** usa a matriz de linhagem SKAE (`scripts/build_skae_lineage_matrix.py`), cujo universo de registros é a união de `catalog/skae-instruments.json`, `catalog/skae-ota.json`, `catalog/skae-expansion.json`, dos instrumentos de `catalog/registry.json`, dos candidatos de `catalog/sire.json` (hoje nenhum) e dos ids presentes apenas em `catalog/skae-lineage.json`. Nesta edição são **285** registros.
- **Explorador (navegador):** `buildUnifiedCatalogCrosswalk` em `web/src/unified-matrix-reports.ts` indexava apenas os candidatos de `foundation.skae`, `foundation.skae_ota` e `foundation.skae_expansion`. Nesta edição são **267** registros.

A comparação registro a registro mostrou:

- `catalog/registry.json` tem 2 instrumentos. `who-5-oms-2024-pt` declara o construto `bem-estar-mental`, que nenhum outro registro SKAE e nenhum protocolo HMAA vincula. Por isso esse nó existia no cruzamento da CLI (categoria "apenas registro SKAE") e faltava no explorador: é o nó da diferença 1.119 → 1.120 e 151 → 152.
- `ipip-bffm-50-en`, também do registro principal, declara os cinco construtos `bffm-*`. Esses nós já estavam no cruzamento dos dois lados, mas a CLI contava **7** registros SKAE em cada um e o explorador **6**.
- Os 16 registros presentes apenas na linhagem não declaram construtos e não alteram os nós; eles só entram na contagem total de registros.

**Lado errado: o explorador.** A contagem correta, derivada diretamente dos catálogos, é a da CLI: o inventário de linhagem SKAE já documentado (Lote 09) inclui os instrumentos do registro principal, e o próprio relatório de linhagem SKAE no navegador (`web/src/skae-lineage-reports.ts`) já os inclui. O explorador omitia essa fonte.

### 1.3 Correção

- `web/src/unified-matrix-reports.ts`: o explorador passa a montar o mesmo universo de registros da matriz de linhagem SKAE: candidatos SKAE, OTA e expansão, instrumentos de `foundation.registry.instruments` (sem substituir ids já presentes) e ids presentes apenas na linhagem carregada. A primeira ocorrência de cada id prevalece, como na CLI.
- Efeito nesta edição: nós do cruzamento **1.120** (16 protocolo+SKAE, 952 apenas protocolo, **152** apenas SKAE); registros SKAE exibidos no KPI **285** (antes 267); registros SKAE por nó iguais aos da CLI, inclusive nos cinco nós `bffm-*`.
- **Artefatos publicados:** nenhum gerador Python foi alterado. O `unified-matrix-summary/v1` e o `/v2` gerados nesta branch foram comparados byte a byte com os gerados pela `main` `1eed6c76` e são idênticos. A correção muda apenas o cruzamento calculado no navegador e as exportações JSON/CSV/HTML do próprio explorador, que passam a coincidir com a CLI. O esquema `hirs-ultra.catalog.unified-crosswalk-slice/v1` não mudou.
- A distribuição por macrodomínio do Lote 14 usa as mesmas linhas do cruzamento e passa a refletir as mesmas contagens, sem alteração própria.

### 1.4 Testes de regressão

- **Python:** `tests/test_unified_crosswalk_parity.py` (3 testes) reconstrói, sem usar o gerador unificado, os nós e as categorias de cobertura a partir dos catálogos de origem e confere que os resumos v1 e v2 declaram exatamente essas contagens, inclusive por nó. Fixa as contagens desta edição (1.120 / 16 / 952 / 152 / 285 registros SKAE) e mostra que, sem os instrumentos do registro principal, o cruzamento perderia exatamente `bem-estar-mental` (1.119 nós).
- **E2E:** `web/e2e/unified-matrix-parity.spec.ts` (1 teste, 2 execuções) gera o resumo v1 pela CLI, abre `#matriz-unificada` e compara o KPI de nós, o KPI de registros SKAE, o KPI de protocolos e as contagens das quatro opções do filtro de cobertura com o resumo. Depois exporta o JSON do recorte completo e compara nó a nó com `construct_crosswalk` da CLI (id, categoria, contagem de protocolos, registros SKAE, famílias canônicas SKAE e macrodomínio). Confere também `bem-estar-mental` como "apenas registro SKAE" e a largura de 320 px.
- A suíte E2E passa de 260 para **262** execuções. Python passa de 390 para **393** testes. Nenhum teste foi removido, nenhuma asserção foi enfraquecida e `--retries=0` foi mantido.

## 2. Item adicional opcional

Não incluído. Não foi identificado um item pequeno e claramente coerente com a correção de paridade que melhorasse as visões de análise de evidências sem ampliar o escopo; a própria correção já alinha as contagens exibidas no explorador e na distribuição por macrodomínio.

## 3. Revisão estratégica

A revisão consolidada dos lotes 11 a 15 está em `docs/revisao-estrategica-lotes-11-15.md`.

## 4. Itens omitidos e decisões preservadas

- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria e licenças IPIP, revisão profissional TPAE, pilotos com dados reais, ampliação acima de 3 agentes e regra de vínculo entre currículo e ontologia.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md` e `Cargo.lock`. Nenhum código Rust ou Python de produção foi alterado.

## 5. Medições da verificação final

Tempos de relógio no computador do agente. As etapas rápidas foram cronometradas em uma repetição logo após o bloco integral, que terminou com todos os códigos de saída 0; as durações de `cargo test`, Python e gitleaks vêm dos próprios registros das ferramentas.

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,00 | Exit 0 |
| `npx tsc --noEmit` | 8,68 | Exit 0 |
| `npx vite build` | 2,69 | Exit 0 |
| `cargo fmt --all -- --check` | 0,55 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 0,18 | Exit 0 |
| `cargo build --locked` | 0,15 | Exit 0 |
| `cargo test --locked` | 105,15 | 157/157 |
| Python `unittest` | 135,93 | 393/393 (+3) |
| `gitleaks dir` | 7,59 | Exit 0, sem vazamentos |
| `gitleaks git` | 4,92 | Exit 0, sem vazamentos |
| `actionlint` | 0,00 | Exit 0 |
| Playwright integral (`--retries=0`, portas 3419/3420) | 713,54 | 261/262 |
| Reexecução de `web/e2e/custody-reconciliation.spec.ts` (`--retries=0`) | cerca de 60 | 18/18 |

Na execução integral, o teste `chromium-desktop` de `custody-reconciliation.spec.ts:137` (atestado HIAT), que este lote não altera, falhou em 5,6 s porque a seção `#conformidade-cientifica` não foi encontrada após a navegação por hash. A seção só é renderizada quando o atestado já foi carregado. A reexecução do arquivo completo passou em 18/18, incluindo esse teste nos dois navegadores. A falha não foi reproduzida e não foi atribuída à alteração deste lote; a CI sobre o SHA exato é o critério decisivo. Nenhuma asserção foi alterada e nenhuma nova tentativa automática foi adicionada.

Antes do bloco integral, `scripts/testes_afetados.py` indicou modo parcial (Python `tests.test_unified_crosswalk_parity` e suíte Playwright). A execução direcionada dos specs `unified-matrix-parity.spec.ts`, `unified-matrix.spec.ts` e `unified-matrix-distribution.spec.ts` passou em 10/10.

Distribuição dos shards E2E medida com `--list` neste lote: **37 / 29 / 41 / 24** por navegador.

Os tempos da CI deste lote ficam registrados no PR, sem commit adicional depois da CI.
