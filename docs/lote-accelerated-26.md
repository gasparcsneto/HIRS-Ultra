# Lote Accelerated 26 — Medições da CI do PR #100 e espera pelo fim do carregamento da integração de evidências no Atlas

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `34c558f5a9624992747be3791a4fc603dce28e8a` (após o Lote 25, PR #100).
**Referência:** prioridades da seção 8.A de `docs/revisao-estrategica-lotes-21-25.md`: publicar em um único commit, registrar a etapa de instalação de dependências e a troca de espelho após 90 s, melhorar navegação e acessibilidade somente com lacuna demonstrável, não redistribuir shards E2E e registrar o intervalo entre a CI verde e a mesclagem. Também foi verificada a existência, em outros testes E2E, da corrida de deslocamento de layout observada no PR #100.
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos. Abstenção explícita de inferência conjunta ou clínica.

## 1. Execuções da CI do PR #100

Dados da API do GitHub Actions (execuções e jobs). Fila da execução = `run_started_at − created_at`; espera até o primeiro job = início do primeiro job executado − `created_at`; duração da execução = `updated_at − run_started_at`. Horários em UTC, convertidos para UTC-3 quando exibidos.

| Execução | Evento | SHA | Conclusão | Criada (UTC-3) | Fila (s) | Espera até o primeiro job (s) | Duração (s) |
| --- | --- | --- | --- | --- | ---: | ---: | ---: |
| [#819](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53166723326) | `push` (`main`, após o PR #99) | `82493c53` | success | 13:34:11 | 0 | 3 | 707 |
| [#820](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53170851003) | `push` (criação da branch) | `82493c53` | skipped | 14:08:26 | 0 | — | 1 |
| [#821](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53170865995) | `push` | `e6031e45` | failure | 14:08:33 | 0 | 4 | 536 |
| [#822](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53170914841) | `pull_request` | `e6031e45` | success | 14:08:58 | 0 | 3 | 629 |
| [#823](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53196414449) | `push` | `951c5471` | success | 17:38:58 | 0 | 3 | 691 |
| [#824](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53196418731) | `pull_request` | `951c5471` | success | 17:39:00 | 0 | 3 | 605 |
| [#825](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53199256520) | `push` (`main`, após o PR #100) | `34c558f5` | success | 18:02:55 | 0 | 4 | 620 |

- A fila da execução foi **0 s** em todas as execuções listadas.
- A criação da branch do Lote 25 (#820) terminou como `skipped` em **1 s**.
- A espera até o primeiro job foi de **3 s** ou **4 s** em todas as execuções com jobs executados. O Lote 25 foi publicado em um commit por vez em cada SHA (`e6031e45` e depois `951c5471`), e a espera de 19 a 30 s associada a commits seguidos não apareceu.
- A falha do `push` #821, no shard `webkit-iphone 4/4`, está descrita na seção 4.1 da revisão 21–25.

## 2. Instalação de dependências do sistema e navegadores

Etapa **Instalar dependências do sistema e navegadores** dos 8 shards E2E de cada execução, pela API de jobs. Os registros dos shards foram lidos para verificar o aviso de troca para o espelho oficial.

| Execução | Evento | SHA | Mínimo (s) | Mediana (s) | Máximo (s) | Durações por shard (s) | Shards com índices de `azure` / `ec2` |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| #819 | `push` (`main`) | `82493c53` | 17 | 29,5 | 46 | 17, 17, 23, 27, 32, 35, 37, 46 | não lido neste lote |
| #821 | `push` | `e6031e45` | 16 | 25,5 | 39 | 16, 18, 25, 25, 26, 33, 34, 39 | 7 / 1 |
| #822 | `pull_request` | `e6031e45` | 18 | 30,5 | 34 | 18, 19, 28, 30, 31, 34, 34, 34 | 5 / 3 |
| #823 | `push` | `951c5471` | 15 | 29,5 | 38 | 15, 17, 25, 29, 30, 31, 35, 38 | 5 / 3 |
| #824 | `pull_request` | `951c5471` | 17 | 25,5 | 32 | 17, 18, 20, 25, 26, 28, 31, 32 | 7 / 1 |
| #825 | `push` (`main`) | `34c558f5` | 18 | 26,5 | 40 | 18, 18, 20, 21, 32, 33, 39, 40 | 8 / 0 |

- Nos **32** shards das execuções #821 a #824, o aviso "Download dos pacotes do sistema falhou ou excedeu 90 segundos" não foi emitido nenhuma vez; ele aparece somente no texto do próprio script. Os índices foram obtidos de `azure.archive.ubuntu.com` (24 shards) ou de `*.ec2.archive.ubuntu.com` (8 shards), e nenhum shard registrou `archive.ubuntu.com` como origem dos índices. Os 8 shards da #825 também não emitiram o aviso.
- A maior duração entre os 32 shards foi **39 s**, abaixo do limite de 90 s.
- Portanto, a troca de espelho após 90 s **não foi acionada** em **0/32** shards do PR #100, e o efeito dessa mudança diante de um download lento continua **não observado**. A configuração da CI não foi alterada.

## 3. Intervalo entre a CI verde e a mesclagem do PR #100

| Marco | Horário (UTC) | Horário (UTC-3) |
| --- | --- | --- |
| Fim da CI `pull_request` #824 em `951c5471` | 20:49:05 | 17:49:05 |
| Fim da CI `push` #823 em `951c5471` (última das duas a terminar) | 20:50:29 | 17:50:29 |
| Mesclagem do PR #100 (`merged_at`, merge `34c558f5`) | 21:02:53 | 18:02:53 |

O intervalo entre a CI verde nas duas execuções e a mesclagem foi de **744 s** (12 min 24 s). É menor que os intervalos dos Lotes 23 e 24 registrados na revisão 21–25, nos quais a maior parte do tempo entre a publicação e a mesclagem ocorreu depois da CI verde. A causa do intervalo não é instrumentada e fica como **não determinada**.

## 4. Cliques durante estados de carregamento nos testes E2E

### 4.1 Sonda

Para procurar outros testes com a corrida de deslocamento de layout do PR #100, `web/e2e/helpers.ts` foi instrumentado temporariamente, fora do commit, para registrar cada `pointerdown` ocorrido enquanto um elemento `role="status"` com texto "Carregando…" ou "Consultando…" estava visível, junto com a posição do alvo e se o carregamento estava antes do alvo na ordem do documento. A suíte integral foi executada duas vezes com a sonda, nas portas 3419 e 3420 e com `--retries=0`: **284/284** em cada execução. A segunda execução registrou a posição relativa. Depois, `helpers.ts` foi restaurado ao conteúdo original, e nenhum arquivo de sonda ficou no repositório.

Na segunda execução, foram registrados **48** `pointerdown` com carregamento visível:

| Grupo | `pointerdown` | Alvos | Posição do carregamento em relação ao alvo |
| --- | ---: | --- | --- |
| Navegação geral | 36 | botão "Mais" (11), "Investigar" (5), "Análise" (4), "Avaliações modulares" (4), "Comparação de modelos" (4), "Atlas" (3), "Human Identity Atlas" (2), "Expandir menu lateral" (2), "Pesquisa pessoal" (1) | fixa na tela ou no menu; em 3 casos o carregamento terminou entre `pointerdown` e `click`, e o alvo permaneceu em top 609 |
| "Retomar investigação" (Avaliações modulares) | 6 | 3 testes, nos dois navegadores | "Carregando o experimento…" **depois** do botão na ordem do documento, abaixo dele (por exemplo, botão em top 2479 e carregamento em top 3144 no Chromium) |
| Atlas, teste "consulta as revisões temporais das anotações do Atlas" | 6 | "Grafo temporal sintético" (2) e "Consultar recorte" (4), nos dois navegadores | "Carregando a integração de evidências…" **antes** do alvo na ordem do documento |

### 4.2 Atlas

Em `web/src/main.tsx`, a página do Atlas renderiza o `DeferredView` "Carregando a integração de evidências…" (carregamento sob demanda de `evidence-integration`) e, depois dele, os relatórios sintéticos de demonstração, a busca de macrodomínios, as listas e o grafo temporal sintético. Quando a integração termina de carregar, esse conteúdo abaixo se desloca.

Sonda específica com o arquivo da integração atrasado em 1500 ms, em coordenadas do documento:

| Navegador | Topo de "Grafo temporal sintético" durante o carregamento (px) | Depois do carregamento (px) | Deslocamento (px) |
| --- | ---: | ---: | ---: |
| chromium-desktop | 1734 | 2250 | +516 |
| webkit-iphone | 2456 | 3100 | +644 |

A busca de macrodomínios e os relatórios de demonstração se deslocam o mesmo tanto. Na suíte, sem atraso artificial, o teste "consulta as revisões temporais das anotações do Atlas" (`web/e2e/hmaa-experimental0-b-memoryz.spec.ts`) clicou no `summary` "Grafo temporal sintético" e em "Consultar recorte" enquanto "Carregando a integração de evidências…" ainda estava visível, nos dois navegadores. É o mesmo padrão do PR #100: um clique por coordenada em um elemento que ainda pode se deslocar. Nas sondas, os cliques durante o carregamento abriram o grafo e a consulta respondeu; a perda do clique continua sendo uma possibilidade, não uma falha reproduzida neste lote.

**Alteração:** antes de clicar em "Grafo temporal sintético", o teste passa a aguardar, sem alterar prazos, que "Carregando a integração de evidências…" desapareça. Os cliques seguintes em "Consultar recorte", no mesmo teste, ocorrem depois dessa espera. Com o arquivo da integração atrasado em 1500 ms, a espera fez o clique ocorrer com o carregamento já ausente e o `summary` na posição final (2250 px no Chromium e 3100 px no WebKit), em 3 repetições por navegador; sem a espera, o clique ocorreu durante o carregamento, na posição anterior (1734 px e 2456 px). Nenhum prazo foi aumentado, nenhuma repetição foi adicionada e nenhum teste foi ignorado ou removido. O aplicativo não foi alterado.

### 4.3 "Retomar investigação"

Os 6 `pointerdown` em "Retomar investigação" ocorreram com "Carregando o experimento…" visível, mas esse carregamento fica dentro da atividade em andamento, depois do botão na ordem do documento e abaixo dele. O fim desse carregamento altera o conteúdo abaixo do botão, não a posição do botão. A sonda não mostrou deslocamento do alvo, e o teste não foi alterado.

### 4.4 Navegação geral

Os 36 `pointerdown` restantes foram em links e botões da navegação geral (menu lateral, barra móvel e botão "Mais"), cujas posições não dependem do conteúdo carregado. Nos 3 casos em que o carregamento terminou entre `pointerdown` e `click`, o alvo manteve a mesma posição. Não foram alterados.

Outras interações com o conteúdo do Atlas abaixo da integração não foram registradas pela sonda durante o carregamento: "Cobertura científica por classe" é clicado depois de consultar evidências locais, que já exige a integração carregada; "Relatórios sintéticos de demonstração" não apareceu nos registros; e os preenchimentos da busca de macrodomínios não usam clique por coordenada.

## 5. Inspeção de acessibilidade

Inspeção do DOM em Playwright na base, em 320 px, nas 15 rotas da navegação principal, com perfil sintético e as seções recolhidas abertas, nos dois navegadores. Não foram encontrados controles visíveis sem nome acessível, IDs duplicados, referências ARIA quebradas, `tabindex` positivo, rolagem horizontal da página nem tabelas sem nome acessível. As regiões de rolagem com conteúdo excedente encontradas na Análise e na Matriz unificada já são regiões nomeadas com `tabindex="0"`. Nenhuma lacuna demonstrável de acessibilidade ou navegação foi encontrada, e a interface não foi alterada.

Os shards E2E não foram redistribuídos.

## 6. Verificação integral local

Bloco integral único depois da alteração, executado em 2027-01-01 de 18:42:31 a 19:01:03 (UTC-3), em 1112 s. Registro em `/workspace/batch26/full-block.log`. O Playwright usou as portas 3419 e 3420 e `--retries=0`, sem testes ignorados, instáveis ou repetidos.

| Etapa | Tempo (s) | Código de saída e resultado |
| --- | ---: | --- |
| `git diff --check` | 0,00 | 0 |
| `npx tsc --noEmit` | 9,31 | 0 |
| `npx vite build` | 2,91 | 0 |
| `cargo fmt --all -- --check` | 0,77 | 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 24,47 | 0 |
| `cargo build --locked` | 0,17 | 0 |
| `cargo test --locked` | 131,07 | 0 — 157 aprovados; 0 falhas |
| Python `unittest` | 154,27 | 0 — 418 aprovados |
| `gitleaks dir` | 8,22 | 0 — sem vazamentos |
| `gitleaks git` | 5,47 | 0 — sem vazamentos |
| `actionlint` | 0,00 | 0 |
| Playwright integral | 774,58 | 0 — 284 aprovados; 142/142 em chromium-desktop, 142/142 em webkit-iphone |

Antes do bloco, os testes afetados pela alteração (`scripts/testes_afetados.py`: `web/e2e/hmaa-experimental0-b-memoryz.spec.ts`) passaram 18/18 nos dois navegadores. As contagens permanecem as da base: Rust 157, Python 418 e Playwright 284.

## 7. Itens preservados

Nenhum teste foi removido, nenhuma asserção foi enfraquecida, nenhum prazo foi aumentado e nenhuma repetição automática foi adicionada. Não foram alterados `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `.github/workflows/ci.yml` nem `Cargo.lock`. Os itens que exigem decisão humana, listados na seção 6 de `docs/revisao-estrategica-lotes-21-25.md`, permanecem pendentes. Abstenção explícita de inferência conjunta ou clínica.

- **Consumo de tokens e número de chamadas de agente:** **não medido**.
- **Tempo de CPU agregado:** **não medido**.
