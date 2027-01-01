# Lote Accelerated 21 — Confirmação da correção da espera da CI e atalho da linhagem SKAE para a auditoria de catálogos

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `a9c102f20900db309d9a997c6b74e8c4be31ca5a` (após o Lote 20, PR #95).
**Prioridades atendidas:** itens autônomos 1, 2 e 3 da seção 7 de `docs/revisao-estrategica-lotes-16-20.md`.
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

---

## 1. Confirmação da correção da espera da CI (itens 1 e 2)

### 1.1 Execução gerada pela criação da branch

A branch `feat/hirs-accelerated-batch-21` foi criada pela API `create_branch` a partir da `main` `a9c102f2`, às 09:00:13 UTC (06:00:13 UTC-3), antes de qualquer publicação de arquivos. É a primeira criação de branch `feat/*` depois que a correção do Lote 20 entrou na `main`. No Lote 20, a criação da branch ainda usou o workflow anterior da `main`.

Dados da API de execuções e de jobs do GitHub Actions, workflow `Verificação da Fase 0`, lidos antes da publicação dos arquivos:

| Execução | Evento | SHA | Criada (UTC) | Início (UTC) | Fim (UTC) | Conclusão | Jobs |
| --- | --- | --- | --- | --- | --- | --- | ---: |
| #797 | push (criação da branch no SHA da `main`) | `a9c102f2` | 09:00:17 | 09:00:17 | 09:00:18 | **skipped** | 6, todos `skipped` |

- Os 6 jobs registrados ("Rust, SQLCipher e pacote web", "Contratos dos catálogos e automação", "Varredura de segredos", o job de matriz "Navegadores E2E", "Testes sintéticos" e "Resultado da verificação") terminaram como `skipped`, sem etapas executadas. Os 8 shards E2E não foram criados, porque dependem de `rust-web`.
- Duração da execução: `updated_at − run_started_at` = **1 s**. Fila da execução (`run_started_at − created_at`): **0 s**.
- A API de execuções não devolve o campo `commits` do evento `push`. A condição adicionada no Lote 20 só pula os jobs quando o push cria uma branch `feat/*` e `commits` é `[]`. Como os 6 jobs foram pulados, a condição foi satisfeita, o que é compatível com `commits` vazio. Não houve lista `commits` não vazia observada, e nenhuma alternativa foi necessária.
- Para comparação, a criação da branch do Lote 20 (#792, workflow anterior) rodou jobs e foi cancelada em 37 s; a do Lote 19 (#786) levou 318 s para concluir o cancelamento.

### 1.2 Execuções do SHA final

A espera até o primeiro job da execução `push` do SHA final, e a fila, a espera até o primeiro job e a execução de cada execução `push` e `pull_request` do SHA final, são medidas depois da publicação. Elas ficam no relatório do PR, sem commit adicional depois da CI, para não invalidar o SHA verificado.

Nenhum check foi removido ou flexibilizado, nenhum prazo foi alterado e `--retries=0` foi mantido. O workflow não foi alterado neste lote.

---

## 2. Item 3 — Atalho da linhagem SKAE para a auditoria de catálogos da Análise

### 2.1 Lacuna observada

Na página `#catalogo`, a linhagem SKAE mostra o atalho "Abrir auditoria de governança dos catálogos na Análise (HIAV)", com destino `#analise?secao=governanca-catalogos`.

- Busca em `web/src`: a cadeia `governanca-catalogos` aparece uma única vez, no próprio atalho (`web/src/skae-lineage-explorer.tsx`). Nenhum elemento tem `id="governanca-catalogos"`, e a lista de seções da Análise e o efeito que rola até a seção pedida por `secao` não tratam esse valor.
- A verificação offline do resumo composto `catalog-governance-summary/v1` fica na seção `#auditoria-catalogos` ("Verificação offline de auditorias de catálogos (WebCrypto)").
- O atalho existe desde o commit `eeca3ba` (explorador de linhagem SKAE). O teste do Lote 09 que o cobre conferia apenas o `href` e a URL depois do clique, não a seção alcançada. Na prática, o clique abria a Análise no topo, sem levar à auditoria de catálogos.

### 2.2 O que mudou

- `web/src/skae-lineage-explorer.tsx`: o atalho passa a apontar para `#analise?secao=auditoria-catalogos`.
- `web/src/analysis.tsx`: ao ler o endereço, `secao=governanca-catalogos` passa a ser tratado como `auditoria-catalogos`. Endereços antigos, copiados ou salvos, abrem a mesma seção, e o endereço é reescrito para o canônico pelo mecanismo já existente de registro dos filtros.
- Nenhuma contagem, exportação, esquema ou texto de abstenção foi alterado. Sem `style=`.

### 2.4 Falha no `push` #799 e causa encontrada

Depois da primeira publicação (SHA `dcbf1541`), a execução `pull_request` #800 passou, e a execução `push` #799 falhou em 1 teste: `webkit-iphone`, shard 4/4, spec novo, no passo do endereço antigo. A seção `#auditoria-catalogos` estava visível e com foco, mas o endereço permaneceu `#analise?secao=governanca-catalogos` durante os 5 s da asserção. A asserção não foi alterada.

Causa, reproduzida localmente com a versão publicada: a sincronização que registra os filtros no endereço só roda quando algum filtro ou `targetSection` muda. Se a Análise já está aberta com `targetSection` igual a `auditoria-catalogos` e o endereço passa a ser o antigo `secao=governanca-catalogos`, o valor lido continua `auditoria-catalogos`, nenhum estado muda e a sincronização não roda. O endereço antigo fica como está. No passo 2 do teste, isso acontece quando a ida a `#painel` e a volta ao endereço antigo são processadas pelo React antes de a Análise ser desmontada, de modo que ela continua montada. É uma corrida de agendamento, não reproduzida nas repetições locais do teste completo, mas reproduzida de forma determinística trocando apenas a consulta do endereço da Análise já aberta: o endereço permaneceu `#analise?secao=governanca-catalogos`.

Correção determinística, sem temporizador: o efeito que lê o endereço recebido (`route`) passa a reescrever o endereço antigo para o canônico com `history.replaceState`, usando os filtros lidos desse mesmo endereço. Esse efeito roda sempre que o endereço recebido muda, inclusive quando a Análise continua montada. Depois da correção, trocar a consulta da Análise já aberta para o endereço antigo levou a `#analise?secao=auditoria-catalogos`, e abrir `#analise?busca=sono&secao=governanca-catalogos` levou a `#analise?busca=sono&secao=auditoria-catalogos`, preservando os demais filtros.

### 2.3 Testes

- `web/e2e/skae-catalog-governance-link.spec.ts` (novo, 1 teste, 2 execuções em Chromium e WebKit): com consentimento sintético, confere o `href` do atalho, a navegação até `#auditoria-catalogos` com foco na seção e o título da verificação offline, a ausência de elemento `#governanca-catalogos`, a abertura direta pelo endereço antigo `#analise?secao=governanca-catalogos` com canonicalização, a abertura pelo endereço canônico, a ausência das sentinelas sintéticas de apelido e narrativa e `scrollWidth <= clientWidth` em 320 px.
- `web/e2e/hmaa-experimental0-b-memoryz.spec.ts`: as duas asserções do teste do Lote 09 que esperavam `governanca-catalogos` passam a esperar `auditoria-catalogos`, o destino corrigido, com a mesma força. Esse teste apaga os dados locais, e a Análise exige consentimento ativo, por isso a seção não é renderizada nele; a chegada à seção é conferida no spec novo.
- Execução direcionada desses dois arquivos: 20/20.
- Nenhum teste foi removido e nenhuma asserção foi enfraquecida; `--retries=0` mantido.

---

## 3. Itens omitidos e decisões preservadas

- Os shards E2E não foram alterados (item 4 da revisão).
- Telemetria de tokens e CPU por agente: não medida; o ambiente não a expõe.
- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria IPIP e TPAE, regra de vínculo da matriz de currículo.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `Cargo.lock`. Nenhum código Rust ou Python foi alterado.

## 4. Medições da verificação final

Tempos de relógio no computador do agente, 2027-01-01 (UTC-3). Um único bloco integral, iniciado às 06:26 (UTC-3) e registrado em `/workspace/batch21/full-block.log` (fora do repositório). O registro da etapa Python foi salvo separadamente. A tabela abaixo é do bloco integral repetido depois da correção da seção 2.4, com o código final. O primeiro bloco, anterior a essa correção, também passou com 157/157 Rust, 402/402 Python e 276/276 E2E (766,59 s). Um bloco intermediário foi invalidado porque a pasta `web/dist` foi refeita por outra compilação durante a execução, e o servidor E2E não iniciou; ele não indica falha de teste.

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,01 | Exit 0 |
| `npx tsc --noEmit` | 9,58 | Exit 0 |
| `npx vite build` | 2,82 | Exit 0 |
| `cargo fmt --all -- --check` | 0,60 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 0,21 | Exit 0 |
| `cargo build --locked` | 0,19 | Exit 0 |
| `cargo test --locked` | 107,37 | 157/157 |
| `Python unittest` | 136,87 | 402/402 |
| `gitleaks dir` | 7,80 | Exit 0, sem vazamentos |
| `gitleaks git` | 5,15 | Exit 0, sem vazamentos |
| `actionlint` | 0,01 | Exit 0 |
| `Playwright integral (--retries=0, portas 3419/3420)` | 773,99 | **276/276** |

Nenhuma reexecução foi necessária no bloco integral. Tokens e CPU por agente: não medidos.
