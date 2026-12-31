# Piloto multiagente elástico — faixa paralela A (matriz das famílias HMAA)

Este documento registra a faixa paralela A do piloto de desenvolvimento multiagente elástico do HIRS Ultra. A faixa rodou **em paralelo com o lote Accelerated 09**, que outro agente executava em `/workspace/HIRS-Ultra`, e trabalhou somente em um **worktree git isolado** (`/workspace/hirs-lane-a`, branch local `lane-a-local`, criado a partir de `origin/main` em `f58981c9405d2d68a6826e88e62ff07d749ab0d4`).

## 1. Isolamento e arquivos disjuntos

- A árvore de trabalho de `/workspace/HIRS-Ultra` não foi alterada por esta faixa: `git status --porcelain` antes e depois da preparação e da verificação ficou idêntico.
- Arquivos desta faixa, todos novos: `scripts/build_hmaa_family_matrix.py`, `tests/test_hmaa_family_matrix.py`, `docs/matriz-familias-hmaa.md` e este documento.
- Arquivos reservados ao lote 09 e não tocados: `web/`, `server/`, `scripts/testes_afetados.py` e `tests/test_testes_afetados.py`.
- Cargo e Playwright não foram executados localmente, porque a outra faixa usava as portas 3419/3420 e a CPU, e esta faixa não altera código Rust nem web. A CI executa as suítes completas de Rust e E2E no SHA exato desta faixa.
- O gancho opcional no verificador do dossiê consolidado não foi adicionado (ver `docs/matriz-familias-hmaa.md`).

## 2. Tempos de relógio medidos

Medições feitas com `date +%s` no computador do bot, horário de America/Sao_Paulo (UTC-3), em 31/12/2026.

| Etapa | Início | Fim | Duração medida |
|---|---|---|---|
| Preparação (fetch e criação do worktree) | 15:38:25 | 15:38:27 | 2 s |
| Leitura seletiva, implementação, testes novos e documentação da matriz | 15:38:27 | 15:43:06 | 279 s |
| Verificação em bloco (`git diff --check`, suíte Python completa, gitleaks nos dois modos) | 15:43:06 | 15:45:09 | 123 s |
| Suíte Python completa (tempo informado pelo unittest) | — | — | 115,008 s |

A espera da CI é registrada na seção 4, acrescentada depois da conclusão das execuções da CI, porque só pode ser medida depois da publicação.

## 3. Resultado da verificação local

- `git diff --check`: sem problemas.
- Suíte Python completa (`python -m unittest discover -s tests`): **347 testes, OK** (340 existentes + 7 novos).
- `gitleaks git --redact .` e `gitleaks dir --redact .`: nenhum vazamento encontrado.

## 4. Espera da CI

Publicação: branch `feat/hirs-elastic-lane-a-hmaa` criada a partir de `main` e um único commit `fd96b299294b9a470bf2881170ab51167ec98066` com os quatro arquivos. PR #82 aberto contra `main`.

| Execução da CI (SHA `fd96b299`) | Evento | Criada (UTC-3) | Concluída (UTC-3) | Duração | Resultado |
|---|---|---|---|---|---|
| 53019572244 | push | 15:46:06 | 15:57:13 | 667 s | success |
| 53019609124 | pull_request | 15:46:22 | 15:57:16 | 654 s | success |

Espera da CI, da criação da primeira execução até a conclusão da última: **670 s**. Todos os jobs das duas execuções terminaram com sucesso, incluindo Rust, SQLCipher, pacote web, os 8 shards E2E, testes sintéticos, varredura de segredos e resultado da verificação.

Esta seção foi acrescentada em um commit posterior, depois da conclusão dessas execuções; esse commit posterior passa por uma nova rodada de CI, cujo tempo não está incluído acima.

## 5. Limites da medição

- Os tempos acima são de uma única execução desta faixa; não há repetição para estimar variação.
- Não foram medidos tokens, número de chamadas aos agentes nem tempo de CPU.
- A comparação com o lote 09 e com a configuração de dois agentes depende das medições registradas pela faixa principal; este documento não declara ganho de velocidade.

## Faixa B — matriz de currículo, questionário e curadoria

A faixa B rodou em paralelo com o lote Accelerated 10, executado por outro agente em `/workspace/HIRS-Ultra`. Usou o worktree git isolado `/workspace/hirs-lane-b`, com a branch local `lane-b-local`, criado a partir de `origin/main` em `1e6eb093e7581d486fc18525999bc743d7b99543`.

Esta faixa adiciona `scripts/build_curriculum_matrix.py`, `tests/test_curriculum_matrix.py` e `docs/matriz-curriculo-questionario-curadoria.md`, e acrescenta esta seção. Não altera `web/`, `server/`, `scripts/testes_afetados.py`, `tests/test_testes_afetados.py`, `scripts/verify_consolidated_dossier.py` nem documentos de outros lotes. Cargo e Playwright não foram executados localmente nesta faixa; a CI executa a suíte completa no SHA publicado.

### Faixa B — tempos de relógio medidos

Medições feitas com `date +%s` no computador do bot, horário de America/Sao_Paulo (UTC-3), em 31/12/2026.

| Etapa | Início | Fim | Duração medida |
|---|---|---|---|
| Preparação (fetch e criação do worktree) | 17:41:59 | 17:42:04 | 5 s |
| Leitura seletiva, implementação, testes novos e documentação da matriz | 17:42:04 | 17:44:47 | 163 s |
| Verificação em bloco (git diff --check, suíte Python completa, gitleaks nos dois modos) | 17:44:47 | 17:46:52 | 125 s |
| Suíte Python completa (tempo informado pelo unittest) | — | — | 117,060 s |

A implementação inclui duas correções feitas após os testes direcionados do novo módulo. O fim da preparação foi registrado logo depois da criação do worktree.

### Faixa B — resultado da verificação local

- `git diff --check`: sem problemas.
- Suíte Python completa (`python -m unittest discover -s tests`): **360 testes, OK**, incluindo os 7 novos da matriz.
- `gitleaks git --redact .` e `gitleaks dir --redact .`: nenhum vazamento encontrado.

### Faixa B — espera da CI

Publicação: branch `feat/hirs-elastic-lane-b-curriculum` criada a partir de `main` e um único commit `122c55e7496f1fa1fe605cf1a2da2750b06b217d` com os quatro arquivos. PR #84 aberto contra `main`.

| Execução da CI (SHA `122c55e7`) | Evento | Criada (UTC-3) | Concluída (UTC-3) | Duração | Resultado |
|---|---|---|---|---|---|
| 53035876283 | push | 17:47:21 | 18:00:14 | 773 s | success |
| 53035897922 | pull_request | 17:47:31 | 17:58:02 | 631 s | success |

Espera da CI, da criação da primeira execução até a conclusão da última: **773 s**. Todos os 13 jobs de cada uma das duas execuções terminaram com sucesso.

Esta subseção foi acrescentada em um commit posterior, que passa por uma nova rodada de CI cujo tempo não está incluído acima.

As medições desta faixa correspondem a uma única execução; não declaram ganho de velocidade em relação a outra configuração.
