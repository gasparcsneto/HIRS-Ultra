# Lote Accelerated 17 — Shards E2E equilibrados pela duração medida e filtros descritivos do explorador da matriz unificada no endereço

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `ca51b57ae6c63e7453a1feb5adc1fc29fc84a9f2` (após o Lote 16, PR #91).
**Prioridades atendidas:** continuação do item A1 (equilíbrio dos shards E2E, agora pela duração medida) e item A3 da seção 5 de `docs/revisao-estrategica-lotes-11-15.md`.
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

---

## 1. Shards E2E equilibrados pela duração medida

### 1.1 Duração por shard na CI antes deste lote

Durações em segundos, da API de jobs do GitHub Actions, sobre o SHA `1ed8e60b` do Lote 16 e sobre a `main` `ca51b57a`. "Job" = `completed_at − started_at` do job; "suíte" = etapa `Executar suíte E2E`.

| Shard | push #769 job / suíte | pull_request #770 job / suíte | push na `main` #771 job / suíte |
| --- | ---: | ---: | ---: |
| chromium-desktop 1/4 | 215 / 181 | 245 / 203 | 235 / 193 |
| chromium-desktop 2/4 | 241 / 185 | 261 / 216 | 235 / 188 |
| chromium-desktop 3/4 | 233 / 200 | 244 / 187 | 234 / 184 |
| chromium-desktop 4/4 | 153 / 115 | 150 / 118 | 188 / 121 |
| webkit-iphone 1/4 | 249 / 199 | 238 / 159 | 221 / 158 |
| webkit-iphone 2/4 | 274 / 223 | 295 / 243 | 271 / 210 |
| webkit-iphone 3/4 | 247 / 203 | 271 / 212 | 279 / 209 |
| webkit-iphone 4/4 | 204 / 150 | 180 / 133 | 174 / 125 |

Maior suíte de shard: 223 s (#769), 243 s (#770) e 210 s (#771), sempre em webkit-iphone 2/4, embora cada shard tivesse 33 testes por navegador.

Os logs da CI usam o reporter de pontos e não trazem a duração de cada teste. Por isso as durações por teste vêm do reporter JSON de uma execução local integral da `main` `ca51b57a`: 264/264, 735,0 s, 2 workers, portas 3419/3420.

### 1.2 Duração local por shard antes (soma das durações dos testes, reporter JSON)

| Shard | Testes | chromium-desktop (s) | webkit-iphone (s) |
| --- | ---: | ---: | ---: |
| 1/4 | 33 | 173,9 | 181,6 |
| 2/4 | 33 | 200,9 | 217,3 |
| 3/4 | 33 | 198,8 | 217,8 |
| 4/4 | 33 | 129,0 | 141,8 |

Maior soma: **217,8 s** (webkit-iphone 3/4; o 2/4 ficou em 217,3 s).

### 1.3 Efeito do teste novo sobre a divisão

O teste E2E novo deste lote eleva o total para 133 testes por navegador. Com 4 shards, as fatias-alvo passam a 34, 33, 33 e 33, e o shard 1 passa a aceitar grupos que começam até a posição 33. Sem outros movimentos, `evidence-audits2.spec.ts` (4 testes, começa na posição 33) entraria no shard 1, e `hmaa-experimental0-c-labs.spec.ts` entraria no shard 2. Simulação com as durações da linha de base: maior soma 260,9 s (webkit-iphone 2/4). A redistribuição abaixo considera esse efeito.

### 1.4 Método

Busca limitada sobre as durações da linha de base, simulando a regra de `filterForShard` do Playwright 1.65.2 (grupos por arquivo, ordem alfabética, grupo inteiro no shard em que começa). Candidatos: testes de `hmaa-experimental0-b-memory.spec.ts` e testes individuais de `hmaa-journeys.spec.ts` movidos para arquivos do shard 4; testes curtos do shard 4 movidos para um arquivo do shard 2, para recompor a contagem; um teste curto movido para um arquivo entre `evidence-audits.spec.ts` e `evidence-audits2.spec.ts`. O critério foi minimizar a maior soma de duração entre os 8 shards (2 navegadores × 4).

### 1.5 Movimentos

| Origem | Destino | Testes |
| --- | --- | ---: |
| `hmaa-experimental0-b-memory.spec.ts` (6 → 3) | `hmaa-protocolszm.spec.ts` (novo, shard 4) | 3 (linhas originais 91, 242 e 500) |
| `hmaa-journeys.spec.ts` (19 → 16) | `hmaa-protocolszn.spec.ts` (novo, shard 4) | 3 (linhas originais 477, 815 e 878) |
| `phase0.spec.ts` (11 → 5) | `hmaa-experimental0-b-memoryz.spec.ts` (novo, shard 2): linhas 134, 254, 360, 377 e 409; `evidence-audits1z.spec.ts` (novo, shard 1): linha 5 | 6 |
| `protocol-reports.spec.ts` (2) | `hmaa-experimental0-b-memoryz.spec.ts` | 2 |
| `skae-lineage-reports.spec.ts` (2) | `hmaa-experimental0-b-memoryz.spec.ts` | 2 |

- `protocol-reports.spec.ts` e `skae-lineage-reports.spec.ts` ficaram sem testes e foram removidos; todos os seus testes estão em `hmaa-experimental0-b-memoryz.spec.ts`.
- O teste de memória da linha 242 usa o auxiliar local `checkControlledMemoryFrames`, copiado sem alteração para `hmaa-protocolszm.spec.ts`; o auxiliar continua no arquivo de origem, que ainda o usa.
- Comparação dos blocos de teste (do início de cada `test(`/`anonymous(` até o próximo): os 115 blocos da `main` estão presentes, com texto idêntico, e há apenas o bloco novo do item A3. Nenhum teste removido, nenhuma asserção alterada, `--retries=0` mantido, `web/playwright.config.ts` e o workflow inalterados.

### 1.6 Distribuição depois (`--list`)

| Shard | Testes | Arquivos |
| --- | ---: | --- |
| 1/4 | 34 | `analysis-audits` (10), `catalog-governance` (4), `custody-reconciliation` (9), `evidence-audits` (10), `evidence-audits1z` (1) |
| 2/4 | 39 | `evidence-audits2` (4), `hmaa-experimental` (22), `hmaa-experimental0-a-layout` (1), `hmaa-experimental0-b-memory` (3), `hmaa-experimental0-b-memoryz` (9) |
| 3/4 | 30 | `hmaa-experimental0-c-labs` (10), `hmaa-journeys` (16), `hmaa-protocols` (4) |
| 4/4 | 30 | `hmaa-protocolsz` (8), `hmaa-protocolszm` (3), `hmaa-protocolszn` (3), `phase0` (5), `unified-matrix-*` (11, incluindo o teste novo) |

Total: 133 testes por navegador, **266** execuções. A contagem por shard ficou desigual de propósito, porque o critério passou a ser a duração.

### 1.7 Duração local por shard depois (execução integral final deste lote, reporter JSON)

| Shard | Testes | chromium-desktop (s) | webkit-iphone (s) |
| --- | ---: | ---: | ---: |
| 1/4 | 34 | 177,5 | 189,6 |
| 2/4 | 39 | 187,6 | 197,3 |
| 3/4 | 30 | 182,0 | 195,5 |
| 4/4 | 30 | 183,6 | 196,3 |

Maior soma: **197,3 s** (webkit-iphone 2/4), contra 217,8 s antes. A simulação prévia previa 194,5 s. São execuções locais distintas, com 2 workers compartilhando a máquina; a comparação decisiva é a duração por shard na CI sobre o SHA publicado, registrada no relatório do PR.

---

## 2. A3 — Filtros descritivos do explorador da matriz unificada registrados no endereço e atalho por macrodomínio

### 2.1 Escolha e justificativa

O item A3 pede uma melhoria descritiva nas visões de análise de evidências já existentes, citando a navegação entre o explorador, a auditoria de catálogos, o pacote arquivável e o comparador. O Lote 14 criou as pontes entre essas visões, mas sempre para a página de destino sem recorte. A visão de análise já registra seus filtros no endereço (`#analise?...`); o explorador `#matriz-unificada` não registrava. Quem filtrava o explorador por cobertura, macrodomínio ou busca perdia o recorte ao recarregar e não podia compartilhar o endereço do recorte. E quem via a distribuição por macrodomínio na auditoria de catálogos precisava abrir o explorador e refazer o filtro manualmente.

A melhoria não cria camada de verificação, não altera contagens, exportações nem esquemas, e apenas apresenta e navega entre contagens já existentes.

### 2.2 O que mudou

- `web/src/unified-matrix-explorer.tsx`: os filtros de cobertura, macrodomínio e busca são lidos de `#matriz-unificada?cobertura=…&macro=…&busca=…` ao abrir a página e gravados no endereço com `history.replaceState` quando mudam, sem criar entradas no histórico. Valores desconhecidos são ignorados e retirados do endereço. Uma linha informa o endereço do recorte atual e o resumo dos filtros, para copiar ou recarregar.
- `web/src/unified-matrix-distribution.tsx`: nova propriedade opcional `explorerHrefForMacro`, que acrescenta a coluna "Explorador" com o atalho "Abrir no explorador" em cada linha. Sem a propriedade, a tabela continua igual.
- `web/src/analysis.tsx`: a distribuição do resumo unificado íntegro na auditoria de catálogos usa essa coluna; cada atalho abre `#matriz-unificada?macro=<id>`. Uma nota informa que as contagens do explorador vêm dos catálogos da edição e podem diferir das do arquivo carregado.
- `web/src/style.css`: regras para o atalho e para a quebra de linha do endereço em telas estreitas, sem `style=`.

### 2.3 Teste

`web/e2e/unified-matrix-url-filters.spec.ts`: 1 teste (2 execuções). Confere endereço sem parâmetros, gravação de cobertura, macrodomínio e busca, reabertura do mesmo recorte após recarregar, volta ao endereço sem consulta ao limpar, descarte de parâmetros desconhecidos, um atalho por linha na auditoria, abertura do explorador filtrado por "Sem macrodomínio" com todos os nós listados nesse grupo, ausência das sentinelas sintéticas de apelido e narrativa e `scrollWidth <= clientWidth` em 320 px no explorador e na auditoria.

---

## 3. Itens omitidos e decisões preservadas

- Item A5 (telemetria de tokens e CPU por agente) não faz parte deste lote.
- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria IPIP e TPAE, regra de vínculo da matriz de currículo.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `Cargo.lock`. Nenhum código Rust ou Python foi alterado.

---

## 4. Medições da verificação final

Tempos de relógio no computador do agente, 2027-01-01 (UTC-3).

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,01 | Exit 0 |
| `npx tsc --noEmit` | 8,92 | Exit 0 |
| `npx vite build` | 2,66 | Exit 0 |
| `cargo fmt --all -- --check` | 0,86 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 13,81 | Exit 0 |
| `cargo build --locked` | 0,21 | Exit 0 |
| `cargo test --locked` | 134,83 | 157/157 |
| Python `unittest` | 137,39 | 397/397 |
| `gitleaks dir` | 8,67 | Exit 0, sem vazamentos |
| `gitleaks git` | 5,40 | Exit 0, sem vazamentos |
| `actionlint` | 0,01 | Exit 0 |
| Playwright integral (`--retries=0`, portas 3419/3420) | 759,07 | **266/266** |

Durante o lote, `scripts/testes_afetados.py` indicou modo integral porque `web/node_modules` aparece como caminho não rastreado desconhecido; por isso a conferência direcionada foi a execução dos specs movidos e dos specs da matriz unificada, que passou em 88/88. Os tempos de fila e de execução da CI deste lote ficam no relatório do PR, sem commit adicional depois da CI.
