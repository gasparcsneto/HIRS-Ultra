# Lote Accelerated 20 — Espera da CI causada pela criação da branch e atalhos recíprocos por nó entre a linhagem SKAE e a biblioteca de protocolos

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `3e9bba1bbbde45120f221a94e88527ea7f43c037` (após o Lote 19, PR #94).
**Prioridades atendidas:** investigação da sobrecarga de publicação da CI observada no Lote 19 e item autônomo A3 da seção 5 de `docs/revisao-estrategica-lotes-11-15.md` (melhorias descritivas nas visões de análise de evidências já existentes). A revisão estratégica dos lotes 16 a 20 está em `docs/revisao-estrategica-lotes-16-20.md`.
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

---

## 1. Espera da CI do SHA final causada pela criação da branch

### 1.1 O que foi medido no Lote 19

Dados da API de execuções e de jobs do GitHub Actions, workflow `Verificação da Fase 0`, branch `feat/hirs-accelerated-batch-19`. Horários em UTC, como devolvidos pela API (UTC-3 = UTC menos 3 h).

| Execução | Evento | SHA | Criada | Primeiro job iniciado | Espera até o primeiro job (s) | Conclusão | Fim |
| --- | --- | --- | --- | ---: | --- | --- | --- |
| #786 | push (criação da branch no SHA da `main`) | `664a2e59` | 07:39:27 | 07:39:30 | 3 | cancelled | 07:44:45 |
| #787 | push (commit 1/3) | `77f2fb95` | 07:39:30 | — (nenhum job) | — | cancelled | 07:39:38 |
| #788 | push (commit 2/3) | `3f0e11b4` | 07:39:37 | — (nenhum job) | — | cancelled | 07:39:45 |
| #789 | push (commit 3/3, SHA final) | `6d752d32` | 07:39:44 | 07:44:48 | **304** | success | 07:54:56 |
| #790 | pull_request (SHA final) | `6d752d32` | 07:39:59 | 07:40:02 | 3 | success | 07:51:53 |

- Em #789, `created_at` e `run_started_at` coincidem (07:39:44), então a "fila da execução" definida no Lote 16 é 0 s. A espera aparece apenas entre a criação da execução e o início do primeiro job.
- Jobs de #786: "Varredura de segredos" cancelada em 3 s e "Rust, SQLCipher e pacote web" cancelado em 3 s. O job "Contratos dos catálogos e automação" (Python) ficou de 07:39:31 a 07:44:31 (**300 s**) com conclusão `cancelled` e **nenhuma etapa registrada** pela API; o log desse job não está disponível (HTTP 404). Depois disso, "Testes sintéticos" e "Resultado da verificação" rodaram com `if: always()` e terminaram em `failure`, como ocorre nas demais execuções canceladas.
- #789 iniciou seus primeiros jobs 3 s depois do fim de #786. As execuções #787 e #788, sem jobs, foram canceladas enquanto pendentes, como previsto pela regra de concorrência (no máximo uma execução pendente por grupo; a pendente anterior é cancelada quando chega outra).

### 1.2 Configuração de concorrência

O workflow já tem, desde o commit `d4bbbed`:

```yaml
concurrency:
  group: hirs-ci-${{ github.workflow }}-${{ github.event_name }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'push' && startsWith(github.ref, 'refs/heads/feat/') }}
```

O cancelamento de pushes intermediários em `feat/*` já estava ativo: nos lotes 11 a 19, as execuções de criação de branch e de commits intermediários terminaram como `cancelled`. Nas execuções de criação de branch dos lotes 11 a 18, o cancelamento levou de 21 s (#737) a 40 s (#762, #772), e a espera até o primeiro job do SHA final ficou entre 6 s (#741) e 26 s (#764). O `cancel-in-progress` não era a lacuna. A lacuna é que a execução cancelada só libera o grupo de concorrência quando todos os seus jobs terminam, e no Lote 19 um job levou 300 s para concluir o cancelamento.

A criação da branch pela API aponta a nova branch para o SHA atual da `main`, sem commits novos. Essa execução verifica um SHA que já foi verificado no push da `main` e é cancelada pelo primeiro commit publicado; ela só tem custo.

### 1.3 Correção aplicada

Em `.github/workflows/ci.yml`, todos os jobs passam a ser pulados quando o push **cria** uma branch `feat/*` **sem commits novos**:

```yaml
if: ${{ !(github.event_name == 'push' && github.event.created && startsWith(github.ref, 'refs/heads/feat/') && toJSON(github.event.commits) == '[]') }}
```

- A condição foi aplicada aos jobs `rust-web`, `python` e `secrets`. Os jobs `synthetic` e `result`, que usavam `if: ${{ always() }}`, passaram a `if: ${{ always() && !(...) }}`, para não rodarem e falharem quando as dependências são puladas. O job `e2e` depende de `rust-web` e é pulado junto com ele.
- `on: push` e `on: pull_request` continuam iguais. Qualquer push com commits novos, inclusive o push que cria uma branch já com commits, continua executando todos os jobs. Pushes na `main` e execuções de `pull_request` não são afetados, porque a condição exige `refs/heads/feat/` e `github.event.created`.
- O grupo de concorrência e o `cancel-in-progress` não mudaram. Nenhum check obrigatório foi removido ou flexibilizado, nenhum prazo foi alterado e `--retries=0` foi mantido.
- `actionlint` passou sem apontamentos.
- Premissa registrada: pela documentação de webhooks do GitHub, `commits` contém os commits incluídos na comparação entre o commit anterior e o novo, e, para uma referência nova baseada diretamente na branch padrão, a comparação parte do topo da branch padrão. Assim, criar `feat/*` apontando para o topo da `main` deve produzir `commits` vazio. Se essa premissa não valer, a execução de criação da branch roda como antes, sem perda de verificação.

### 1.4 Medição depois

A medição depois da mudança é feita nas execuções da CI deste lote sobre o SHA publicado: espera até o primeiro job da execução `push` do SHA final e conclusão da execução gerada pela criação da branch. Ela fica no relatório do PR, sem commit adicional depois da CI, para não invalidar o SHA verificado.

Risco residual: um commit intermediário com commits novos ainda inicia jobs e pode, se algum job demorar a concluir o cancelamento, atrasar o SHA seguinte. Nos lotes 11 a 19 isso não ocorreu fora da criação da branch; publicar o lote no menor número de commits reduz essa exposição.

---

## 2. A3 — Atalhos recíprocos por nó entre a linhagem SKAE e a biblioteca de protocolos

### 2.1 Escolha e justificativa

Os lotes 18 e 19 ligaram o cruzamento da matriz unificada à linhagem SKAE (`#catalogo?constructo=<node_id>`) e à biblioteca de protocolos (`#biblioteca?nivel=todos&constructo=<node_id>`). Entre essas duas visões recortadas pelo mesmo nó não havia ligação direta: na linhagem SKAE recortada por constructo, o link para a biblioteca era o genérico `#biblioteca`, que abre no nível 1; na biblioteca recortada por nó, havia volta à matriz unificada e abertura no Atlas, mas não a linhagem SKAE. Os novos atalhos apenas ligam recortes já existentes, sem alterar contagens, filtros, exportações ou esquemas.

### 2.2 O que mudou

- `web/src/skae-lineage-explorer.tsx`: quando o recorte por constructo está ativo, a linha do recorte ganha o link "Protocolos HMAA que declaram este constructo", que abre `#biblioteca?nivel=todos&constructo=<node_id>`.
- `web/src/assessment.tsx`: quando o recorte por nó está ativo na página `#biblioteca`, as ações do recorte ganham o link "Fichas SKAE que declaram este nó", que abre `#catalogo?constructo=<node_id>`. A biblioteca incorporada às avaliações modulares não muda.
- Sem `style=`; os links usam as classes e as regras de alvo mínimo já existentes.

### 2.3 Teste

`web/e2e/skae-protocol-node-crosslinks.spec.ts`: 1 teste (2 execuções, Chromium e WebKit). Obtém da matriz unificada, na cobertura "Protocolo HMAA + SKAE", um nó com as duas declarações e as contagens do cruzamento; confere o endereço e o texto dos dois atalhos, a navegação de ida e volta, a contagem de protocolos do recorte derivada de `/api/foundation`, a contagem de fichas SKAE do recorte, a permanência dos atalhos já existentes, a ausência do atalho novo sem recorte por constructo, a ausência das sentinelas sintéticas de apelido e narrativa e `scrollWidth <= clientWidth` em 320 px.

Na primeira execução direcionada, o teste falhou em 2/2 porque escolhia um nó da cobertura "Apenas registro SKAE"; esse nó não é declarado por nenhum protocolo, e a biblioteca descarta, como já fazia, um `constructo` desconhecido. O teste foi ajustado para escolher um nó declarado pelos dois lados; a execução seguinte passou em 2/2. Os specs `protocol-library-address`, `analysis-navigation-skae-address` e `unified-matrix-url-filters` passaram junto com o novo, 10/10.

Nenhum teste foi removido e nenhuma asserção existente foi alterada; `--retries=0` mantido.

---

## 3. Itens omitidos e decisões preservadas

- Os shards E2E não foram alterados. Distribuição medida com `--list` neste lote, já com o teste novo: 35 / 40 / 30 / 32 testes por shard, igual em `chromium-desktop` e `webkit-iphone`.
- Item A5 (telemetria de tokens e CPU por agente) não faz parte deste lote.
- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria IPIP e TPAE, regra de vínculo da matriz de currículo.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `Cargo.lock`. Nenhum código Rust ou Python foi alterado.

## 4. Medições da verificação final

Tempos de relógio no computador do agente, 2027-01-01 (UTC-3). Um único bloco integral, registrado em `/workspace/batch20/full-block.log` (fora do repositório). O registro da etapa Python foi salvo separadamente.

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,01 | Exit 0 |
| `npx tsc --noEmit` | 9,16 | Exit 0 |
| `npx vite build` | 2,77 | Exit 0 |
| `cargo fmt --all -- --check` | 0,55 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 24,26 | Exit 0 |
| `cargo build --locked` | 0,16 | Exit 0 |
| `cargo test --locked` | 132,24 | 157/157 |
| `Python unittest` | 139,85 | 402/402 |
| `gitleaks dir` | 7,53 | Exit 0, sem vazamentos |
| `gitleaks git` | 5,50 | Exit 0, sem vazamentos |
| `actionlint` | 0,01 | Exit 0 |
| `Playwright integral (--retries=0, portas 3419/3420)` | 754,17 | **274/274** |

Nenhuma reexecução foi necessária no bloco integral. O bloco integral começou às 05:04 (UTC-3). Tokens e CPU por agente: não medidos. Os tempos de fila, de espera até o primeiro job e de execução da CI deste lote ficam no relatório do PR, sem commit adicional depois da CI.
