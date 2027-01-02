# Revisão Estratégica Consolidada — Lotes Accelerated 21 a 25

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)  
**Escopo avaliado:** Lotes Accelerated 21 (PR #96), 22 (PR #97), 23 (PR #98), 24 (PR #99) e 25 (este ciclo).  
**Base metodológica:** `docs/perfil-accelerated-haes.md`, `docs/revisao-estrategica-lotes-16-20.md` e os registros individuais `docs/lote-accelerated-21.md` a `docs/lote-accelerated-24.md`.  
**Rigor factual:** todos os números abaixo provêm exclusivamente dos documentos de lote citados, dos registros locais de verificação preservados fora do repositório e da API de execuções e de jobs do GitHub Actions do repositório `gasparcsneto/HIRS-Ultra`, lida neste ciclo. Qualquer grandeza não instrumentada aparece explicitamente como **não medido**.

---

## 1. Medições consolidadas por lote (21–25)

### A. Bateria local de verificação (tempos de relógio no computador do agente)

| Lote | PR | Rust `cargo test` | Python `unittest` | Playwright local (`--retries=0`) | Blocos integrais | Regressões deixadas / testes removidos |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| **Lote 21** | #96 | 107,37 s (157 testes) | 136,87 s (402 testes) | 773,99 s (276/276) | 2 válidos + 1 invalidado | 0 / 0 |
| **Lote 22** | #97 | 105,34 s (157 testes) | 152,18 s (414 testes) | 774,83 s (278/278) | 2 | 0 / 0 |
| **Lote 23** | #98 | 108,98 s (157 testes) | 156,59 s (414 testes) | 781,63 s (280/280) | 2 | 0 / 0 |
| **Lote 24** | #99 | 136,63 s (157 testes) | 154,32 s (417 testes) | 798,68 s (282/282) | 1 | 0 / 0 |
| **Lote 25** | este ciclo | 133,62 s (157 testes) | 150,49 s (418 testes) | 778,24 s (284/284) | 1 | 0 / 0 |

- Os tempos são os do bloco integral final de cada lote, registrado no documento do lote.
- No Lote 21, o primeiro bloco passou com 157/157 Rust, 402/402 Python e 276/276 E2E (766,59 s). A falha apareceu depois, na CI (seção 4). Um bloco intermediário foi invalidado porque `web/dist` foi refeito por outra compilação durante a execução; não foi falha de teste.
- No Lote 22, o primeiro bloco passou localmente com 276/276 E2E (787,84 s); a falha apareceu depois, na CI (seção 4). O segundo bloco, após a correção, é o da tabela.
- No Lote 23, o primeiro bloco registrou 279 aprovações e 1 falha no teste novo de acessibilidade, no Chromium, por corrida entre a definição manual da posição de rolagem e a animação. O teste passou a aguardar o evento `scrollend`.
- No `cargo test` do Lote 24, o tempo de 136,63 s inclui a etapa completa; o próprio `cargo test` informou 109,02 s de execução dos testes, na mesma faixa dos lotes anteriores (105 a 109 s).

### B. Tempo de relógio por lote

Intervalos calculados a partir dos horários dos commits de mesclagem na `main` e dos commits publicados, convertidos para UTC-3. Incluem implementação, verificação, publicação e espera da CI; não separam tempo de trabalho de tempo de espera.

| Lote | Mesclagem anterior na `main` (UTC-3) | Última publicação do lote (UTC-3) | Mesclagem do lote (UTC-3) | Da mesclagem anterior à última publicação | Da mesclagem anterior à mesclagem do lote |
| --- | --- | --- | --- | ---: | ---: |
| **Lote 21** | `a9c102f2` 05:37:15 | `6e1ce1d2` 06:47:21 | `5da6db3c` 07:06:16 | 4206 s | 5341 s |
| **Lote 22** | `5da6db3c` 07:06:16 | `ec6dd814` 08:05:16 | `13d73783` 08:18:36 | 3540 s | 4340 s |
| **Lote 23** | `13d73783` 08:18:36 | `79979d81` 09:01:25 | `dd190aab` 11:11:40 | 2569 s | 10384 s |
| **Lote 24** | `dd190aab` 11:11:40 | `25e96b1c` 11:40:50 | `82493c53` 13:34:08 | 1750 s | 8548 s |
| **Lote 25** | `82493c53` 13:34:08 | após a publicação | a medir após a CI | ver seção 3.4 | a medir após a CI |

- Nos Lotes 23 e 24, o intervalo entre a última publicação e a mesclagem foi de 7815 s e 6798 s. A CI final desses lotes terminou às 09:13:55 e às 11:53:37 (UTC-3), então a maior parte desse intervalo ocorreu depois da CI verde. A causa desse intervalo não está registrada e fica como **não determinada**.
- O Lote 23 registrou 2517 s do início do lote (08:18 UTC-3) ao fim do segundo bloco integral (09:00:56 UTC-3).

### C. Execuções da CI no GitHub Actions (workflow `Verificação da Fase 0`)

Duração da execução = `updated_at − run_started_at`. Fila da execução = `run_started_at − created_at`. Espera até o primeiro job = início do primeiro job executado − `created_at`. Em todas as execuções abaixo, a fila da execução foi 0 s.

| Lote | PR | SHA final | CI `push` final (s / run) | Espera até o primeiro job, `push` (s) | CI `pull_request` final (s / run) | Espera até o primeiro job, `pull_request` (s) | CI `push` na `main` após a mesclagem (s / run) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| **Lote 21** | #96 | `6e1ce1d2` | 1044 s (#801) | 3 | 618 s (#802) | 4 | 697 s (#803) |
| **Lote 22** | #97 | `ec6dd814` | 711 s (#808) | 3 | 732 s (#809) | 3 | 564 s (#810) |
| **Lote 23** | #98 | `79979d81` | 748 s (#812) | 3 | 611 s (#813) | 3 | 635 s (#814) |
| **Lote 24** | #99 | `25e96b1c` | 719 s (#817) | **19** | 745 s (#818) | 4 | 707 s (#819) |
| **Lote 25** | este ciclo | a medir no PR | não medido (a medir no PR) | não medido | não medido (a medir no PR) | não medido | não medido |

Referência do ciclo anterior, registrada na revisão 16–20: `pull_request` dos Lotes 16 a 19 com mediana 676 s (599 a 714 s); `push` final dos Lotes 16 a 19 com mediana 738,5 s (684 a 912 s). O Lote 20 teve `push` #794 de 558 s e `pull_request` #795 de 695 s.

- `pull_request` final dos Lotes 21 a 24: 618, 732, 611 e 745 s; mediana **675 s**; faixa de 611 a 745 s.
- `push` final dos Lotes 21 a 24: 1044, 711, 748 e 719 s; mediana **733,5 s**; faixa de 711 a 1044 s.
- O `push` #801 do Lote 21 levou 1044 s por causa da instalação de dependências de um shard, que levou 394 s (analisado no Lote 22). Descontada essa execução, os demais `push` finais ficaram entre 711 e 748 s.
- As durações da CI dos Lotes 21 a 24 ficaram na mesma faixa das dos Lotes 16 a 20. Não há ganho nem perda de duração da CI demonstrado neste ciclo.

### D. Fila e espera até o primeiro job

| Execução | Evento | Branch | SHA | Conclusão | Fila (s) | Espera até o primeiro job (s) | Duração (s) |
| --- | --- | --- | --- | --- | ---: | ---: | ---: |
| #797 | `push` (criação da branch) | `feat/hirs-accelerated-batch-21` | `a9c102f2` | skipped | 0 | — | 1 |
| #798 | `push` (commit intermediário) | `feat/hirs-accelerated-batch-21` | `769de9e4` | cancelled | 0 | 3 | 34 |
| #799 | `push` | `feat/hirs-accelerated-batch-21` | `dcbf1541` | failure | 0 | 30 | 689 |
| #800 | `pull_request` | `feat/hirs-accelerated-batch-21` | `dcbf1541` | success | 0 | 3 | 602 |
| #801 | `push` | `feat/hirs-accelerated-batch-21` | `6e1ce1d2` | success | 0 | 3 | 1044 |
| #802 | `pull_request` | `feat/hirs-accelerated-batch-21` | `6e1ce1d2` | success | 0 | 4 | 618 |
| #803 | `push` | `main` | `5da6db3c` | success | 0 | 3 | 697 |
| #804 | `push` (criação da branch) | `feat/hirs-accelerated-batch-22` | `5da6db3c` | skipped | 0 | — | 1 |
| #805 | `push` (commit intermediário) | `feat/hirs-accelerated-batch-22` | `e15978a0` | cancelled | 0 | 3 | 23 |
| #806 | `push` | `feat/hirs-accelerated-batch-22` | `59e91dea` | success | 0 | 19 | 743 |
| #807 | `pull_request` | `feat/hirs-accelerated-batch-22` | `59e91dea` | failure | 0 | 3 | 617 |
| #808 | `push` | `feat/hirs-accelerated-batch-22` | `ec6dd814` | success | 0 | 3 | 711 |
| #809 | `pull_request` | `feat/hirs-accelerated-batch-22` | `ec6dd814` | success | 0 | 3 | 732 |
| #810 | `push` | `main` | `13d73783` | success | 0 | 3 | 564 |
| #811 | `push` (criação da branch) | `feat/hirs-accelerated-batch-23` | `13d73783` | skipped | 0 | — | 1 |
| #812 | `push` | `feat/hirs-accelerated-batch-23` | `79979d81` | success | 0 | 3 | 748 |
| #813 | `pull_request` | `feat/hirs-accelerated-batch-23` | `79979d81` | success | 0 | 3 | 611 |
| #814 | `push` | `main` | `dd190aab` | success | 0 | 3 | 635 |
| #815 | `push` (criação da branch) | `feat/hirs-accelerated-batch-24` | `dd190aab` | skipped | 0 | — | 2 |
| #816 | `push` (commit intermediário) | `feat/hirs-accelerated-batch-24` | `6d39a0a1` | cancelled | 0 | 3 | 23 |
| #817 | `push` | `feat/hirs-accelerated-batch-24` | `25e96b1c` | success | 0 | 19 | 719 |
| #818 | `pull_request` | `feat/hirs-accelerated-batch-24` | `25e96b1c` | success | 0 | 4 | 745 |

- As execuções de criação de branch dos Lotes 21 a 24 (#797, #804, #811 e #815) terminaram como `skipped` em 1 ou 2 s. A espera de 304 s observada no Lote 19, causada pelo cancelamento lento da execução de criação da branch, não se repetiu.
- Esperas de 19 a 30 s até o primeiro job ocorreram em execuções `push` publicadas segundos depois de outra execução `push` da mesma branch: #799 (30 s, depois de #798), #806 (19 s, depois de #805) e #817 (19 s, depois de #816). Nos três casos, a publicação foi feita em dois commits `push_files` seguidos, e a execução do primeiro commit foi cancelada pela concorrência (#798, #805 e #816 terminaram como `cancelled` em 23 a 34 s). No Lote 23, a publicação foi feita em um único commit, e a espera do `push` final foi de 3 s.
- Essas esperas de 19 a 30 s são pequenas diante da duração total (cerca de 700 s), mas mostram que commits intermediários publicados em sequência ainda atrasam o início do SHA seguinte.

### E. Instalação de dependências do sistema e navegadores

Etapa **Instalar dependências do sistema e navegadores** dos 8 shards E2E de cada execução, pela API de jobs.

| Execução | Evento | Lote | Mínimo (s) | Mediana (s) | Máximo (s) |
| --- | --- | --- | ---: | ---: | ---: |
| #801 | `push` | 21 | 20 | 31 | **394** |
| #802 | `pull_request` | 21 | 18 | 30,5 | 37 |
| #808 | `push` | 22 | 19 | 32,5 | 41 |
| #809 | `pull_request` | 22 | 19 | 31,5 | 39 |
| #810 | `push` (`main`) | após 22 | 17 | 31 | 36 |
| #812 | `push` | 23 | 17 | 24,5 | 35 |
| #813 | `pull_request` | 23 | 17 | 25 | 41 |
| #814 | `push` (`main`) | após 23 | 16 | 22,5 | 39 |
| #817 | `push` | 24 | 18 | 27,5 | 32 |
| #818 | `pull_request` | 24 | 17 | 27,5 | 48 |

- O Lote 23 reduziu de 6 minutos para 90 s o limite da primeira tentativa de download antes da troca para o espelho oficial `archive.ubuntu.com`.
- Nos registros dos 40 shards das execuções #812, #813, #814, #817 e #818, o aviso de troca para o espelho oficial aparece somente no texto do próprio script, nunca como aviso emitido durante a execução. Os índices foram obtidos de `azure.archive.ubuntu.com` ou `us-west-2.ec2.archive.ubuntu.com`, e nenhuma linha registrou `archive.ubuntu.com` como origem dos índices. A maior duração dessas 40 etapas foi 48 s, abaixo do limite de 90 s.
- Portanto, a troca de espelho após 90 s **não foi acionada** em nenhuma execução posterior ao Lote 23, e o efeito dessa mudança diante de um download lento continua **não observado**. As medianas menores depois do Lote 23 não são atribuídas à mudança, porque a troca não ocorreu.
- Todos os 40 shards registraram um aviso de descontinuação do Node.js 20 em `actions/cache/restore`, executado pelo runner com Node.js 24. É um aviso, sem falha associada nas execuções observadas.

### F. Evolução da cobertura de testes (Lotes 20 a 25)

| Lote | Rust | Python `unittest` | Playwright E2E (`--retries=0`) |
| --- | ---: | ---: | ---: |
| 20 (referência) | 157 | 402 | 274 |
| 21 | 157 | 402 | 276 |
| 22 | 157 | 414 | 278 |
| 23 | 157 | 414 | 280 |
| 24 | 157 | 417 | 282 |
| 25 | 157 | 418 | 284 |

- **Rust:** estável em **157** testes.
- **Python:** de **402** (Lote 20) para **417** no Lote 24. Os 12 testes novos do Lote 22 são da integridade estática dos links internos; os 3 do Lote 24 são dos nomes acessíveis das tabelas.
- **Playwright E2E:** de **274** (Lote 20) para **282** no Lote 24, com um teste novo executado nos dois navegadores em cada um dos Lotes 21 a 24.
- Nenhum teste foi removido, nenhuma asserção foi enfraquecida, nenhum prazo foi aumentado e nenhuma repetição automática foi adicionada nos lotes 21 a 24, conforme os registros de cada lote. `--retries=0` foi mantido.

---

## 2. Situação das prioridades da revisão 16–20

| Prioridade autônoma (seção 7.A da revisão 16–20) | Situação |
| --- | --- |
| 1. Confirmar a correção da espera da CI | **Feita.** As criações de branch dos Lotes 21 a 24 foram puladas em 1 ou 2 s. A espera até o primeiro job do `push` final foi de 3 s nos Lotes 21, 22 e 23 e de 19 s no Lote 24, neste caso por publicação em dois commits seguidos (seção 1.D). |
| 2. Registrar a duração da CI separando a espera até o primeiro job | **Feita.** Os Lotes 21, 22 e 24 registraram fila, espera até o primeiro job e duração. |
| 3. Melhorias descritivas nas visões de análise, só com lacuna de navegação clara | **Feita, com escopo ampliado para acessibilidade.** Lote 21: atalho da linhagem SKAE para a auditoria de catálogos, que abria a Análise no topo, e endereço antigo preservado. Lote 22: verificação estática de 867 referências internas e correção do clique do domínio `cobertura` no mapa do Atlas. Lote 23: 14 regiões de rolagem da Análise acessíveis por teclado e nomeadas. Lote 24: 49 tabelas da Análise e o cruzamento da Matriz unificada com nome acessível, e 155 cabeçalhos de coluna com `scope`. Lote 25: seção 3. |
| 4. Não redistribuir shards E2E | **Respeitada.** Os shards não foram alterados nos Lotes 21 a 24. A maior suíte de shard nas execuções finais ficou entre 211 e 247 s, sem crescimento consistente. |
| 5. Instrumentar tokens e CPU por agente, se o ambiente expuser | **Não disponível.** O ambiente não expõe essa telemetria (seção 5). |

Os itens que exigem decisão humana (seção 7.B da revisão 16–20) foram preservados sem alteração.

---

## 3. Lote 25

### 3.1 Inspeção

Inspeção do DOM em Playwright na base `82493c53`, em 320 px, nas 15 rotas da navegação principal, com consentimento sintético e as seções recolhidas abertas, nos dois navegadores:

- **Tabelas:** as 29 tabelas renderizadas da Análise e as 2 da Matriz unificada tinham nome acessível e cabeçalhos de coluna com `scope`. As outras 13 rotas não renderizaram tabelas. Depois de carregar, em cada um dos 19 campos de arquivo da Análise, arquivos JSON sintéticos exportados pela própria Análise e gerados por `scripts/audit_catalog_governance.py` (304 combinações por navegador), o número de tabelas chegou a 31, todas nomeadas e com `scope`.
- **Links internos:** `tests/test_integridade_links_internos.py` passou 12/12 na base.
- **Regiões de rolagem:** foi procurado todo elemento com `overflow` `auto` ou `scroll` e conteúdo maior que a área visível.

| Página | Contêiner com conteúdo excedente em 320 px | Largura do conteúdo / visível (px) | `role` | `tabindex` | Nome acessível | Aceitou `focus()` no Chromium | Aceitou `focus()` no WebKit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `#matriz-unificada` | `div.table-wrap` do cruzamento por nó ontológico | 690 / 254 | ausente | ausente | ausente | Sim | **Não** |
| `#matriz-unificada` | `div.table-wrap.unified-dist-table-wrap` da distribuição | 601 / 254 | `region` | `0` | presente | Sim | Sim |
| `#analise` | regiões `.matrix-scroll` e `.operational-chart-scroll` com conteúdo excedente | — | `region` | `0` | presente | Sim | Sim |

As demais áreas roláveis encontradas foram `textarea`, que já recebem foco do teclado.

O contêiner do cruzamento tem a mesma lacuna corrigida no Lote 23 nas regiões de rolagem da Análise: em 320 px ele rola horizontalmente, mas não é uma região nomeada nem entra na ordem de tabulação. Em uma passagem completa com Tab pela página, nos dois navegadores, o contêiner não recebeu foco. Os links internos da tabela recebem foco e deslocam a rolagem, mas o próprio contêiner não pode ser alcançado nem rolado diretamente pelo teclado, e não tem nome para leitores de tela. O contêiner vizinho da distribuição, na mesma página, já tinha os três atributos.

### 3.2 Alteração

- `web/src/unified-matrix-explorer.tsx`: o contêiner `div.table-wrap` do cruzamento recebeu `role="region"`, `aria-labelledby="unified-matrix-table-title"` e `tabIndex={0}`. O nome vem do título já exibido "Cruzamento por nó ontológico (N nós exibidos)", o mesmo usado pela tabela desde o Lote 24. Não houve texto visível novo. Conteúdo, contagens, ordem e layout permanecem os mesmos.

### 3.3 Testes de regressão

- `web/e2e/unified-matrix-crosswalk-scroll-accessibility.spec.ts` (novo, 1 teste, executado em Chromium e WebKit), em 320 px: confere que o contêiner é uma região com o nome do título, `tabindex="0"` e conteúdo excedente; que o Tab, a partir do elemento focável anterior, chega ao contêiner; que as setas direita e esquerda rolam o contêiner, aguardando `scrollend`; que a região da distribuição continua nomeada e focável; ausência de rolagem horizontal da página e da sentinela sintética de apelido.
- `tests/test_nomes_tabelas_interface.py`: 1 teste estático novo confere os atributos do contêiner e que ele envolve a tabela do cruzamento.
- Aplicados ao código da base, o teste E2E falhou nos dois navegadores e o teste Python falhou.
- O seletor `scripts/testes_afetados.py` já escolhe `tests.test_nomes_tabelas_interface` e o Playwright para alterações em `web/src`; não foi alterado.

Os shards E2E não foram redistribuídos.

### 3.4 Verificação integral local

Bloco integral único, executado em 2027-01-01 de 13:48:52 a 14:07:25 (UTC-3), em 1113 s. O Playwright usou as portas 3419 e 3420 e `--retries=0`, sem testes ignorados, instáveis ou repetidos.

| Etapa | Tempo (s) | Código de saída e resultado |
| --- | ---: | --- |
| `git diff --check` | 0,00 | 0 |
| `npx tsc --noEmit` | 9,16 | 0 |
| `npx vite build` | 2,75 | 0 |
| `cargo fmt --all -- --check` | 0,78 | 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 24,50 | 0 |
| `cargo build --locked` | 0,17 | 0 |
| `cargo test --locked` | 133,62 | 0 — 157 aprovados; 0 falhas |
| Python `unittest` | 150,49 | 0 — 418 aprovados |
| `gitleaks dir` | 8,06 | 0 — sem vazamentos |
| `gitleaks git` | 5,47 | 0 — sem vazamentos |
| `actionlint` | 0,01 | 0 |
| Playwright integral | 778,24 | 0 — 284 aprovados; 142/142 em chromium-desktop, 142/142 em webkit-iphone |

O Playwright passou de 282 para 284 testes pelo novo teste executado nos dois navegadores. Python passou de 417 para 418 pelo teste estático novo. Rust permanece em 157.

Tempo desde o início do lote, às 13:34:45 (UTC-3), até o fim deste bloco: 1960 s. Foi executado um único bloco integral, sem correções posteriores. O tempo até a publicação e a CI deste lote ficam no relatório do PR. Depois da falha do push #821 houve o retrabalho registrado na seção 4.1. Tokens e CPU por agente: não medidos.

---

## 4. Retrabalho observado nos lotes 21–24

| Lote | Origem do retrabalho | Correção | Publicações |
| --- | --- | --- | ---: |
| 21 | `push` #799 falhou em 1 teste E2E no WebKit: o endereço antigo `secao=governanca-catalogos` não era canonicalizado quando a Análise continuava montada. | Canonicalização no efeito que lê o endereço recebido, sem temporizador. | 2 |
| 22 | `pull_request` #807 falhou em 1 teste: corrida entre o fechamento da lista de seções da Análise e a aplicação do filtro. | Abertura síncrona da lista com `useLayoutEffect`. | 2 |
| 23 | Primeiro bloco local: 1 falha no teste novo, por corrida com a animação de rolagem. | O teste passou a aguardar `scrollend`. | 1 |
| 24 | Nenhuma. | — | 1 (2 commits) |

- Em todos os casos, a causa foi investigada e corrigida sem aumentar prazos, adicionar repetições ou enfraquecer asserções.
- Duas das três ocorrências foram corridas de agendamento em testes ou na interface, reproduzidas de forma controlada antes da correção.

---

### 4.1 Retrabalho do lote 25 após a CI

- **Falha:** o `push` #821 (execução 53170865995), job `Navegadores E2E (webkit-iphone 4/4)` (164654140566), no commit `e6031e45`, falhou em `web/e2e/unified-matrix.spec.ts:3`, "Lote Accelerated 10: explorador da Matriz Unificada de Catálogos (#matriz-unificada), filtros, exportações e 320 px". Na linha 12 original, depois do clique no atalho `main a[href="#matriz-unificada"]`, o título "Matriz unificada de catálogos" não foi encontrado em 5000 ms. Resultado: 1 falha e 33 aprovados. O teste já existia antes do lote 25. A CI não guardou artefatos de traço ou captura de tela.
- **Shard:** 1 worker, `--retries=0`, 34 testes na mesma ordem. O teste foi o 33º; antes dele, protocolos HMAA, phase0, biblioteca de protocolos, linhagem SKAE e demais testes da matriz unificada, com o teste imediatamente anterior em `unified-matrix-url-filters.spec.ts`. O teste novo do lote 25 foi o 24º e passou. A execução `pull_request` #822, do mesmo commit e com a mesma imagem de runner, aprovou os 34 testes.
- **Reprodução local:** a mesma falha ocorreu 1 vez localmente, numa das rodadas de diagnóstico. Os registros locais em formato de linha contêm 376 execuções desse teste específico (incluindo 18 da rodada interrompida); somando os demais testes e as sondas, foram mais de 1400 execuções. As duas rodadas com traço (240 execuções) e as 11 rodadas mistas posteriores concluídas (660 execuções) passaram. Na reprodução local, a página continuava no painel ("Minha investigação"), com o atalho ainda presente: o clique não navegou.
- **Remontagem descartada:** em `web/src/participant-dashboard.tsx`, o atalho está numa seção incondicional, posterior aos blocos condicionais e sem `key`. Com `/api/personal/hmaa` retida até o atalho aparecer durante "Carregando a investigação…" e depois liberada, o mesmo nó do atalho e a mesma seção continuaram conectados em 10 execuções (5 sem perfil e 5 com perfil, webkit-iphone). O MutationObserver também registrou o mesmo nó durante a resposta. O nó só foi removido depois da navegação.
- **Causa mais provável, não comprovada deterministicamente:** o atalho fica visível antes da resposta de `/api/personal/hmaa`. Numa sonda em webkit-iphone, ele passou de top 591 para top 786 quando essa resposta chegou. O Playwright pode calcular as coordenadas do clique e o deslocamento ocorrer antes do envio dos eventos, fazendo o clique atingir outro ponto. Isso é compatível com a página continuar no painel com o atalho presente. Como a CI não preservou o estado da página, não há prova direta de que foi isso que ocorreu na #821.
- **Correção:** antes de clicar, o teste espera o atalho estar visível e depois aguarda, sem alterar prazos, que desapareçam as mensagens "Carregando a investigação…" e "Consultando vínculos no Atlas…". A mesma espera foi aplicada aos dois cliques equivalentes de `web/e2e/hmaa-experimental0-b-memoryz.spec.ts` (atalhos para o catálogo SKAE e para a biblioteca de protocolos). Nenhum prazo foi aumentado, nenhuma repetição foi adicionada e nenhum teste foi ignorado ou removido. O aplicativo não foi alterado: a altura do painel carregado varia conforme o perfil e o plano, de modo que reservar uma altura fixa não eliminaria o deslocamento. Portanto, um toque real ainda pode ocorrer durante esse deslocamento.
- **Verificação:** testes afetados (`unified-matrix.spec.ts`, `hmaa-experimental0-b-memoryz.spec.ts` e `unified-matrix-crosswalk-scroll-accessibility.spec.ts`) em chromium-desktop e webkit-iphone, nas portas 3419 e 3420, com `--retries=0`: 24 aprovados.

- **Bloco integral:** após os testes afetados, a correção foi submetida a um bloco integral (Rust, Python, Playwright nas portas 3419 e 3420 com `--retries=0`, tsc, build, cargo fmt, clippy, gitleaks e actionlint)), das 17:20:52 às 17:38:40 (UTC-3), em 1068 s, e todas as etapas terminaram com código 0. Rust: 157 aprovados; Python: 418 aprovados; Playwright: 284 aprovados (142 em chromium-desktop e 142 em webkit-iphone), sem testes ignorados, instáveis ou repetidos.

---

## 5. Multiagente elástico nos lotes 21–25

- Nos lotes 21 a 25 não houve faixa paralela registrada: os registros de lote descrevem execução por um agente executor, com revisão separada, abaixo do limite de 3 agentes simultâneos.
- O piloto de duas faixas do ciclo dos lotes 06–10 continua sendo a única execução elástica medida em tempo de relógio.
- **Consumo de tokens e número de chamadas de agente:** **não medido**.
- **Tempo de CPU agregado:** **não medido**.
- Sem telemetria de tokens ou CPU e sem nova execução paralela medida, não há base medida para mudar a configuração atual nem para ampliar além de 3 agentes simultâneos. Mantém-se o limite atual. Os lotes deste ciclo tiveram escopo pequeno (uma ou duas correções por lote), o que reduz a oportunidade de dividir trabalho entre faixas com arquivos disjuntos.

---

## 6. Redução das melhorias autônomas

As melhorias autônomas restantes estão diminuindo. Nos Lotes 21 a 24, cada lote entregou uma ou duas correções pontuais de navegação ou acessibilidade, encontradas por inspeção. A inspeção deste ciclo (seção 3) encontrou uma lacuna do mesmo tipo. Os itens de maior impacto que restam dependem de decisão ou revisão humana de Gaspar e não foram automatizados:

1. **Decisão editorial sobre os 6 localizadores/DOIs normalizados compartilhados por múltiplos IDs** em `catalog/ontology.json`. **Decidido pelo proprietário em 2027-01-02** e aplicado no Lote Accelerated 29 (`docs/lote-accelerated-29.md`): 4 pares mantidos como seções distintas do mesmo documento e registrados em `catalog/intentional-shared-locators.json`; pares HEXACO e RDoC definições fundidos.
2. **Decisão científica sobre as 3 fontes não referenciadas e os 6 indicadores sem operacionalização** em `catalog/ontology.json`.
3. **Curadoria instrumental, revisão humana de itens IPIP e decisões de licença/edição** registradas em `HUMAN_ACTION_REQUIRED.md` e `docs/revisao-humana-ipip.md`.
4. **Revisão profissional de tradução/reconciliação TPAE e definição de pilotos empíricos com participantes reais.**
5. **Regra de vínculo entre a matriz de currículo e os nós ontológicos** do resumo unificado.
6. **Decisão futura sobre ampliação acima de 3 agentes simultâneos.**

Esta revisão não recomenda solução para esses itens, para não antecipar as decisões de Gaspar.

---

## 7. Riscos observados nos lotes 21–25

1. **Publicação em commits seguidos:** dois commits `push_files` publicados com segundos de diferença fizeram a execução do primeiro ser cancelada e atrasaram o início do `push` seguinte em 19 a 30 s (#799, #806 e #817).
2. **Efeito não observado da troca de espelho após 90 s:** nenhuma execução posterior ao Lote 23 acionou a troca.
3. **Corridas de agendamento:** três ocorrências nos Lotes 21 a 23, duas delas detectadas primeiro pela CI. A CI sobre o SHA exato continua decisiva.
4. **Intervalo entre CI verde e mesclagem nos Lotes 23 e 24:** longo e de causa não determinada.
5. **Aviso de descontinuação do Node.js 20** nas ações de cache da CI, sem falha associada.
6. **Ausência de telemetria de tokens e CPU por agente.**

---

## 8. Prioridades recomendadas para os lotes 26–30

### A. Itens autônomos recomendados (dados sintéticos, sem bloqueio humano)

1. **Publicar cada lote em um único commit quando possível**, ou registrar a espera até o primeiro job quando houver commits seguidos, para confirmar se a espera de 19 a 30 s se repete.
2. **Continuar registrando a etapa de instalação de dependências** e informar se a troca de espelho após 90 s foi acionada; não alterar o limite sem observação.
3. **Melhorias de navegação e acessibilidade somente com lacuna demonstrável**, com teste de regressão que falhe na base, sem nova camada de verificação e sem inferência conjunta ou clínica. Se a inspeção não encontrar lacuna, entregar apenas a documentação do lote.
4. **Não redistribuir shards E2E** salvo se a maior suíte de shard crescer de forma consistente em várias execuções da CI.
5. **Registrar o intervalo entre a CI verde e a mesclagem** quando ele for longo, para distinguir espera da CI de outras causas.
6. **Manter a configuração multiagente atual** até haver medição de tokens, CPU ou de uma nova execução paralela.

### B. Itens que exigem decisão ou revisão humana de Gaspar (não automatizar)

Os seis itens listados na seção 6 permanecem pendentes de decisão de Gaspar. Atualização do Lote Accelerated 29: o item 1 (6 localizadores/DOIs compartilhados) foi decidido pelo proprietário em 2027-01-02; os demais itens continuam pendentes.
