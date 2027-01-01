# Lote Accelerated 11 — Registro da Faixa B no seletor de testes, rebalanceamento dos shards E2E e anexos de matrizes de catálogo ao pacote arquivável e ao comparador de snapshots

**Data:** 2026-12-31 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `c6cbc0d2db7dfa6dfa4bd993e5592c6050686644` (após a mesclagem dos PRs #85 / Lote 10 e #84 / Faixa Paralela B).
**Origem do escopo:** prioridades autônomas da seção 4.A de `docs/revisao-estrategica-lotes-06-10.md`.
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

---

## 1. Escopo entregue

### 1.1 Registro da Faixa Paralela B em `scripts/testes_afetados.py`
- `scripts/build_curriculum_matrix.py` → `tests.test_curriculum_matrix`.
- `scripts/verify_archival_catalog_attachments.py` → `tests.test_archival_catalog_attachments` (script novo deste lote).
- Dois testes novos em `tests/test_testes_afetados.py` confirmam o modo parcial e o módulo selecionado.

### 1.2 Rebalanceamento dos shards E2E
O alocador de shards do Playwright 1.65.2 agrupa os testes por arquivo e distribui os grupos em faixas contíguas da ordem alfabética dos arquivos. Antes, `chromium-desktop` ficava em **37 / 41 / 40 / 6** testes por shard.

Foram movidos **17 testes** de `web/e2e/phase0.spec.ts` para três arquivos novos, posicionados alfabeticamente entre `hmaa-experimental.spec.ts` e `hmaa-journeys.spec.ts`:

| Arquivo novo | Testes | Conteúdo |
| --- | ---: | --- |
| `web/e2e/hmaa-experimental0-a-layout.spec.ts` | 1 | acessibilidade em telas estreitas (Atlas, catálogo e Academy) |
| `web/e2e/hmaa-experimental0-b-memory.spec.ts` | 6 | experimentos de memória, latência, detecção visual, palavras, evocação serial e lista recente, com o auxiliar local `checkControlledMemoryFrames` |
| `web/e2e/hmaa-experimental0-c-labs.spec.ts` | 10 | laboratórios, calibração, resultados externos, avaliação modular, relatório contextual, laboratório multidimensional, roteiro guiado e mensagem oral |

- `phase0.spec.ts` ficou com 11 testes.
- Comparação bloco a bloco com a versão anterior: os 28 testes e o auxiliar local são **idênticos** (mesmos corpos, mesmas asserções). Só mudaram os `import` de cada arquivo.
- Contagem preservada antes do teste novo: 124 testes por navegador. Com o teste novo deste lote: **125 × 2 = 250 execuções**.
- Distribuição depois (`--list`, `chromium-desktop` e `webkit-iphone`): **37 / 29 / 29 / 30**.
- `--retries=0` mantido; nenhum teste removido.

A revisão 06–10 sugeria extrair 10–12 testes. A simulação do alocador mostrou que mover 10–12 testes para depois de `phase0.spec.ts` deixaria o shard 4/4 em 16–18 testes e o shard 3/4 em 28–30, sem reduzir o shard 2/4 (41). Mover 17 testes para antes de `hmaa-journeys.spec.ts` leva os shards 2/4, 3/4 e 4/4 a 29–30. O shard 1/4 permanece com 37 porque nenhum arquivo dele foi alterado.

### 1.3 Anexos de `unified-matrix-summary/v1` e `curriculum-matrix/v1` ao pacote arquivável e ao comparador de snapshots
- **Esquema novo e versionado:** `hirs-ultra.analysis.archival-catalog-attachment-bundle/v1`. Ele envolve, sem alterar, o pacote `hirs-ultra.analysis.archival-dossier-bundle/v1` (campo `archival_bundle`) e acrescenta `catalog_attachments` (1 ou 2 anexos: `unified_matrix_summary` com `summary_sha256` e `curriculum_matrix` com `matrix_sha256`), `attachment_index_sha256` (SHA-256 do índice canônico dos anexos), `descriptive_only: true`, abstenção explícita e `private_fields_excluded`.
- **Retrocompatibilidade:** o botão existente continua exportando o pacote v1, e o verificador `scripts/verify_consolidated_dossier.py` não foi alterado. O E2E confirma que a exportação padrão continua com `schema` v1 e sem `catalog_attachments`.
- **Pacote arquivável (`#analise?secao=pacote-arquivavel`):** novo cartão para carregar localmente os JSON das matrizes. Cada anexo é verificado no navegador via WebCrypto SHA-256 (JSON canônico com chaves ordenadas, mesma regra dos geradores Python). Anexos adulterados, com esquema não anexável ou sem a exclusão declarada de campos privados são rejeitados. Um botão exporta o envelope.
- **Comparador de snapshots (`#analise?secao=comparador-snapshots`):** quando A ou B é um envelope, o comparador verifica o pacote interno como antes (o envelope é desembrulhado apenas para a comparação HIDE existente) e mostra uma tabela descritiva por anexo: presente em A e B com digest idêntico, presente em A e B com digest diferente, ausente em A, ausente em B ou ausente em A e B. O relatório exportado `snapshot-diff-report/v1` não mudou.
- **CLI offline:** `scripts/verify_archival_catalog_attachments.py` verifica o envelope (pacote interno pelo verificador existente e anexos pelo digest recalculado) e compara anexos com `--compare A B`, emitindo `hirs-ultra.analysis.snapshot-catalog-attachment-comparison/v1`. Códigos de saída: 0 íntegro, 1 divergência, 2 erro de uso ou esquema.
- **Paridade:** o E2E exporta o envelope pelo navegador e o verifica pela CLI, conferindo `attachment_index_sha256` e a integridade do pacote interno.
- **Testes:** 11 testes Python novos e 1 teste E2E novo (2 execuções), com verificação de ausência das sentinelas de apelido e narrativa e asserção de `scrollWidth <= clientWidth` em 320 px no pacote e no comparador.

---

## 2. Riscos e mitigação

- **Mudança de ordem dos testes E2E:** mitigada pela comparação bloco a bloco com a versão anterior e pela execução integral com `--retries=0`.
- **Execuções locais do Playwright com falhas intermitentes:** das cinco execuções integrais concluídas nesta branch, apenas a segunda passou integralmente; a sexta foi interrompida antes do fim. Os detalhes estão na seção 4.1. A mesma instabilidade ocorreu na `main` não modificada `c6cbc0d2`: 2 falhas em 248 testes. As falhas atingiram arquivos divididos e arquivos não alterados, frequentemente em pares de workers simultâneos. Nenhuma correção para essa instabilidade foi feita neste lote; nenhuma asserção foi alterada e nenhuma nova tentativa automática foi adicionada. A validação decisiva é a CI em shards sobre o SHA exato publicado.
- **Envelope com anexos:** um envelope adulterado é sinalizado como divergente no comparador; o pacote interno continua sendo verificado separadamente.

---

## 3. Itens omitidos

- Item adicional pequeno de HISD/HIAV: não incluído, para manter o lote restrito às três prioridades.
- Inclusão da matriz de currículo na matriz unificada: não feita; a matriz de currículo entra apenas como anexo verificável, sem alterar `unified-matrix-summary/v1`.
- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria IPIP e TPAE.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `Cargo.lock`. Nenhum código Rust foi alterado.

---

## 4. Medições reais

Tempos de relógio no computador do agente, 31/12/2026 (UTC-3).

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,00 | Exit 0 |
| `npx tsc --noEmit` | 8,43 | Exit 0 |
| `npx vite build` | 2,68 | Exit 0 |
| `cargo fmt --all -- --check` | 0,56 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 0,19 | Exit 0 |
| `cargo build --locked` | 0,16 | Exit 0 |
| `cargo test --locked` | 105,64 | 157/157 |
| Python `unittest` | 120,65 | 378/378 (+13: 11 do envelope, 2 do seletor) |
| `gitleaks dir` | 7,57 | Exit 0 |
| `gitleaks git` | 5,41 | Exit 0 |
| `actionlint` | 0,01 | Exit 0 |
| Playwright integral, 1ª execução (`--retries=0`) | 1044,70 | 246/250 (4 tempos esgotados transitórios) |
| Playwright integral, 2ª execução (`--retries=0`) | 685,15 | **250/250** |
| Playwright integral, 3ª execução (`--retries=0`) | 1063,70 | 248/250 (2 falhas) |
| Playwright integral, 4ª execução (`--retries=0`) | 934,21 | 248/250 (2 falhas) |
| `main` `c6cbc0d2`, Playwright integral (`--retries=0`) | 852,08 | 246/248 (2 falhas) |
| Playwright integral, 5ª execução (`--retries=0`) | 1112,83 | 247/250 (3 falhas) |
| Playwright integral, 6ª execução (`--retries=0`) | interrompida após cerca de 13 min | 213 aprovados, 2 falhas, 35 não concluídos |

Comparação com lotes anteriores (valores medidos registrados nos documentos de lote): Playwright local do Lote 10 = 779,13 s (248 testes); Lote 09 = 778 s (244 testes). A segunda execução deste lote levou 685,15 s com 250 testes.

### 4.1 Histórico das execuções locais do Playwright

Todas com `--retries=0` e dois workers.

| Execução | Aprovados | Falhas | Testes que falharam |
| --- | ---: | ---: | --- |
| Branch, 1ª | 246 | 4 | `chromium-desktop`: `hmaa-experimental0-c-labs.spec.ts:98` e `hmaa-journeys.spec.ts:15` (Essential); `webkit-iphone`: `hmaa-journeys.spec.ts:398` e `hmaa-experimental0-c-labs.spec.ts:356` |
| Branch, 2ª | 250 | 0 | Nenhum |
| Branch, 3ª | 248 | 2 | `chromium-desktop`: `hmaa-experimental.spec.ts:383` (320 px) e `hmaa-experimental0-b-memory.spec.ts:358` (evocação serial pareada, asserção na linha 422) |
| Branch, 4ª | 248 | 2 | `webkit-iphone`: `custody-reconciliation.spec.ts:3` e `analysis-audits.spec.ts:379` |
| `main` `c6cbc0d2` | 246 | 2 | `webkit-iphone`: `custody-reconciliation.spec.ts:3`; `chromium-desktop`: `phase0.spec.ts:833` (retoma experimento de memória) |
| Branch, 5ª | 247 | 3 | `chromium-desktop`: `hmaa-experimental0-c-labs.spec.ts:323` e `hmaa-journeys.spec.ts:15` (Standard); `webkit-iphone`: `hmaa-protocols.spec.ts:266` |
| Branch, 6ª (interrompida) | 213 | 2 | `webkit-iphone`: `hmaa-journeys.spec.ts:15` (Deep) e `hmaa-protocols.spec.ts:132` |

A comparação na `main` usou o mesmo binário do servidor, porque este lote não alterou o servidor nem dependências Rust.

A reexecução isolada dos quatro testes da 1ª execução passou em 8/8 execuções; a dos dois testes da 3ª passou em 4/4. Uma execução dos testes afetados passou em 96/96.

As falhas locais são preexistentes: a `main` sem alterações também apresentou falhas intermitentes no mesmo computador, incluindo o mesmo teste `custody-reconciliation.spec.ts:3`, que ficou em "Carregando cobertura…" tanto na `main` quanto na 4ª execução da branch. As pausas atingiram os dois workers ao mesmo tempo, e os testes seguintes voltaram a tempos normais. Isso é compatível com carga transitória do computador local. As falhas restantes não foram investigadas até uma causa raiz comprovada.

**Pendência para o Lote 12:** estabilizar as execuções E2E locais, sem alterar asserções e sem adicionar novas tentativas automáticas.

### Shards E2E na CI

Linha de base do Lote 10 (commit `f54a1c40`), duração do job / da etapa da suíte, em segundos:

| Shard | push #733 job / suíte | pull_request #734 job / suíte |
| --- | ---: | ---: |
| chromium-desktop 1/4 | 234 / 199 | 215 / 162 |
| chromium-desktop 2/4 | 272 / 234 | 268 / 229 |
| chromium-desktop 3/4 | 310 / 264 | 277 / 245 |
| chromium-desktop 4/4 | 42 / 9 | 55 / 12 |
| webkit-iphone 1/4 | 225 / 177 | 265 / 211 |
| webkit-iphone 2/4 | 302 / 237 | 332 / 270 |
| webkit-iphone 3/4 | 285 / 238 | 330 / 277 |
| webkit-iphone 4/4 | 85 / 19 | 93 / 17 |

Duração total: push #733 = 675 s; pull_request #734 = 688 s.

As durações por shard depois do rebalanceamento são medidas nas execuções da CI deste lote e registradas no relatório do PR, sem commit adicional após a CI.
