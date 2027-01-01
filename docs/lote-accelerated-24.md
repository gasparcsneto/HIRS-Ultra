# Lote Accelerated 24 — Instalação de dependências e espera da CI, e nomes acessíveis das tabelas da Análise e da Matriz unificada

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `dd190aab8836ca02d31e0970cc11d62be8671b71` (após o Lote 23, PR #98).
**Referência:** prioridades da seção 7 de `docs/revisao-estrategica-lotes-16-20.md`: confirmar a correção da espera da CI, registrar a espera até o primeiro job e melhorar a navegação e a acessibilidade das visões de análise somente quando houver lacuna demonstrável.
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos. Abstenção explícita de inferência conjunta ou clínica.

## 1. Instalação de dependências do sistema e navegadores na CI do Lote 23

Dados da API do GitHub Actions (execuções, jobs e etapas) e dos registros dos 16 shards E2E das execuções #812 e #813. A etapa medida é **Instalar dependências do sistema e navegadores**. O Lote 23 limitou a primeira tentativa de download a 90 s antes de trocar para o espelho oficial `archive.ubuntu.com`.

| Execução | Evento | SHA | Shards | Mínimo (s) | Mediana (s) | Máximo (s) | Durações por shard (s) |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| [#812](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53135537271) | `push` | `79979d81` | 8 | 17 | 24,5 | 35 | 17, 18, 18, 19, 30, 31, 31, 35 |
| [#813](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53135562505) | `pull_request` | `79979d81` | 8 | 17 | 25 | 41 | 17, 17, 18, 21, 29, 33, 35, 41 |
| [#801](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53121376488) (Lote 21) | `push` | `6e1ce1d2` | 8 | 20 | 31 | 394 | 20, 29, 29, 31, 31, 34, 43, 394 |
| [#808](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53129547359) (Lote 22) | `push` | `ec6dd814` | 8 | 19 | 32,5 | 41 | 19, 21, 24, 30, 35, 36, 37, 41 |
| [#809](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53129554659) (Lote 22) | `pull_request` | `ec6dd814` | 8 | 19 | 31,5 | 39 | 19, 19, 20, 31, 32, 35, 37, 39 |

Nas 16 etapas do Lote 23, a maior duração foi **41 s**, abaixo do limite de 90 s. Nos registros dos 16 shards, o aviso de troca para o espelho oficial não aparece, e os índices foram obtidos do espelho atribuído ao runner (`azure.archive.ubuntu.com` em 15 shards e `us-west-2.ec2.archive.ubuntu.com` em 1 shard). Portanto, a troca para o espelho oficial **não foi acionada** nessas execuções, e o comportamento do limite de 90 s diante de um download lento continua sem observação na CI. O caso de 394 s da #801 ocorreu no shard `chromium-desktop 3/4`; os outros 7 shards dessa execução ficaram entre 20 e 43 s.

As medianas do Lote 23 (24,5 s e 25 s) ficaram abaixo das medianas das execuções anteriores listadas no Lote 23 (26 s a 34 s). Como a troca de espelho não ocorreu, essa diferença não é atribuída à alteração do Lote 23. A configuração da CI não foi alterada neste lote.

## 2. Fila e espera até o primeiro job

Definições dos Lotes 16 e 20: fila da execução = `run_started_at − created_at`; espera até o primeiro job = início do primeiro job executado − `created_at`; duração da execução = `updated_at − run_started_at`. Horários da API em UTC, convertidos para UTC-3 apenas quando exibidos.

| Execução | Evento | Branch | SHA | Conclusão | Criada (UTC-3) | Fila (s) | Espera até o primeiro job (s) | Duração (s) |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| [#797](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53116400501) | `push` (criação da branch) | `feat/hirs-accelerated-batch-21` | `a9c102f2` | skipped | 06:00:17 | 0 | — | 1 |
| [#799](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53116529093) | `push` | `feat/hirs-accelerated-batch-21` | `dcbf1541` | failure | 06:01:22 | 0 | 30 | 689 |
| [#800](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53116547835) | `pull_request` | `feat/hirs-accelerated-batch-21` | `dcbf1541` | success | 06:01:33 | 0 | 3 | 602 |
| [#801](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53121376488) | `push` | `feat/hirs-accelerated-batch-21` | `6e1ce1d2` | success | 06:47:24 | 0 | 3 | 1044 |
| [#802](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53121380861) | `pull_request` | `feat/hirs-accelerated-batch-21` | `6e1ce1d2` | success | 06:47:26 | 0 | 4 | 618 |
| [#803](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53123340508) | `push` | `main` | `5da6db3c` | success | 07:06:19 | 0 | 3 | 697 |
| [#804](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53126111029) | `push` (criação da branch) | `feat/hirs-accelerated-batch-22` | `5da6db3c` | skipped | 07:32:30 | 0 | — | 1 |
| [#806](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53126142532) | `push` | `feat/hirs-accelerated-batch-22` | `59e91dea` | success | 07:32:47 | 0 | 19 | 743 |
| [#807](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53126164550) | `pull_request` | `feat/hirs-accelerated-batch-22` | `59e91dea` | failure | 07:32:59 | 0 | 3 | 617 |
| [#808](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53129547359) | `push` | `feat/hirs-accelerated-batch-22` | `ec6dd814` | success | 08:05:19 | 0 | 3 | 711 |
| [#809](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53129554659) | `pull_request` | `feat/hirs-accelerated-batch-22` | `ec6dd814` | success | 08:05:23 | 0 | 3 | 732 |
| [#810](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53130996166) | `push` | `main` | `13d73783` | success | 08:18:41 | 0 | 3 | 564 |
| [#811](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53135523285) | `push` (criação da branch) | `feat/hirs-accelerated-batch-23` | `13d73783` | skipped | 09:01:20 | 0 | — | 1 |
| [#812](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53135537271) | `push` | `feat/hirs-accelerated-batch-23` | `79979d81` | success | 09:01:27 | 0 | 3 | 748 |
| [#813](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53135562505) | `pull_request` | `feat/hirs-accelerated-batch-23` | `79979d81` | success | 09:01:41 | 0 | 3 | 611 |

Observações descritivas:

- A fila da execução foi **0 s** em todas as execuções listadas.
- As execuções de criação de branch dos Lotes 21, 22 e 23 (#797, #804 e #811) terminaram como `skipped` em **1 s**, com os 6 jobs ignorados.
- Nas execuções do SHA final de cada lote publicado (#801, #808 e #812 para `push`; #802, #809 e #813 para `pull_request`), a espera até o primeiro job foi de **3 s** ou **4 s**.
- Esperas maiores apareceram em execuções `push` de commits intermediários publicadas logo depois de outra execução da mesma branch: #799 (**30 s**), #806 (**19 s**), e, antes da correção, #794 (23 s) e #783 (15 s). Nesses casos, a execução anterior foi cancelada pela concorrência (#798 e #805 terminaram como `cancelled`). A espera de 304 s da #789, anterior à correção, não se repetiu.
- A fila de cada job executado (`started_at − created_at` do job) ficou entre 2 e 4 s nas execuções com shards.

**Tokens e CPU por agente:** a API do GitHub Actions expõe, para a execução, apenas tempos faturáveis por job (`/actions/runs/{id}/timing`), que retornaram 0 ms para runners hospedados pelo GitHub. Não há telemetria de tokens nem de CPU por agente disponível. **Não medido.**

## 3. Nomes acessíveis e escopo dos cabeçalhos das tabelas

Inspeção do DOM em Playwright na base, em 320 px, nas 15 rotas da navegação principal, com as seções recolhidas abertas. Não foram encontrados controles sem nome acessível, IDs duplicados, referências ARIA quebradas, `tabindex` positivo nem rolagem horizontal da página. A lacuna encontrada foi em tabelas:

| Página | Tabelas renderizadas | Sem nome acessível | Tabelas com `th` de cabeçalho sem `scope` |
| --- | ---: | ---: | ---: |
| `#analise` | 29 | 23 | 14 |
| `#matriz-unificada` | 2 | 1 | 1 |
| Demais 13 rotas | 0 | 0 | 0 |

No código-fonte da base, `web/src/analysis.tsx` declarava **63** tabelas, das quais **49** não tinham `<caption>`, `aria-label` nem `aria-labelledby`; **148** células `th` de `thead`, em **30** tabelas, não declaravam `scope`. Em `web/src/unified-matrix-explorer.tsx`, a tabela do cruzamento por nó ontológico não tinha nome acessível, e seus 7 cabeçalhos não declaravam `scope`. As tabelas dos relatórios HTML exportados por `web/src/evidence-integration.tsx` não fazem parte da interface e não foram alteradas.

Alterações:

- As 49 tabelas de `web/src/analysis.tsx` receberam `aria-label`, com o texto do título ou do nome de região já exibido junto de cada tabela. Não houve texto visível novo.
- A tabela `unified-crosswalk-table` recebeu `aria-labelledby="unified-matrix-table-title"`, que usa o título já exibido "Cruzamento por nó ontológico (N nós exibidos)".
- Os 155 cabeçalhos de coluna sem `scope` receberam `scope="col"`. Todos estavam em `thead`.
- Conteúdo, contagens, ordem e layout permanecem os mesmos.

Testes de regressão:

- `web/e2e/analysis-table-names-accessibility.spec.ts`: 1 teste, executado em Chromium e WebKit, em 320 px. Abre as seções recolhidas da Análise e verifica que toda tabela renderizada na Análise e na Matriz unificada tem nome acessível (`aria-label`, `aria-labelledby` ou `caption`) e que todo `th` de `thead` declara `scope`. Confere pelo papel acessível cinco nomes da Análise e o nome da tabela do cruzamento, derivado do título, além da ausência de rolagem horizontal e da ausência da sentinela sintética de apelido.
- `tests/test_nomes_tabelas_interface.py`: 3 testes estáticos, com a biblioteca padrão, sobre `web/src/analysis.tsx` e `web/src/unified-matrix-explorer.tsx`. Cobrem também as tabelas exibidas somente depois de carregar arquivos. São descobertos por `python -m unittest discover -s tests -v`.
- Aplicados ao código da base, os dois arquivos de teste falharam: os 3 testes Python e o teste E2E nos dois navegadores.
- `scripts/testes_afetados.py` passa a escolher também `tests.test_nomes_tabelas_interface` quando mudam arquivos de `web/src` (exceto `style.css`), `web/index.html` ou `server/src/research/hmaa.rs`. As duas asserções de `tests/test_testes_afetados.py` que listavam os módulos selecionados foram atualizadas para incluir o novo módulo, sem remover nenhuma verificação.

Os shards E2E não foram redistribuídos.

## 4. Verificação integral local

Bloco integral único, executado em 2027-01-01 de 11:20:02 a 11:39:05 (UTC-3), em 1143 s. Registro em `/workspace/batch24/full-block.log`; Python em `/workspace/batch24/python-unittest.log`. O Playwright usou as portas 3419 e 3420 e `--retries=0`, sem testes ignorados, instáveis ou repetidos.

| Etapa | Tempo (s) | Código de saída e resultado |
| --- | ---: | --- |
| diff --check | 0,01 | 0 |
| tsc | 9,47 | 0 |
| vite build | 3,15 | 0 |
| cargo fmt | 0,59 | 0 |
| clippy | 26,14 | 0 |
| cargo build | 0,19 | 0 |
| cargo test | 136,63 | 0 — 157 aprovados; 0 falhas |
| python unittest | 154,32 | 0 — 417 aprovados |
| gitleaks dir | 8,00 | 0 — sem vazamentos |
| gitleaks git | 5,41 | 0 — sem vazamentos |
| actionlint | 0,01 | 0 |
| playwright | 798,68 | 0 — 282 aprovados; 141/141 em chromium-desktop, 141/141 em webkit-iphone |

Os resultados desta seção foram acrescentados depois do bloco integral e alteram somente esta documentação. Tokens e CPU por agente: não medidos.

## 5. Itens preservados

Nenhum teste foi removido, nenhuma asserção foi enfraquecida, nenhum prazo foi aumentado e nenhuma repetição automática foi adicionada. Não foram alterados `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `.github/workflows/ci.yml` nem `Cargo.lock`. Os itens que exigem decisão humana, listados em `docs/revisao-estrategica-lotes-16-20.md`, permanecem pendentes. Abstenção explícita de inferência conjunta ou clínica.

- **Consumo de tokens e número de chamadas de agente:** **não medido**.
- **Tempo de CPU agregado:** **não medido**.
