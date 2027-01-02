# Lote Accelerated 27 — Medições da CI do PR #101 e avaliação do deslocamento de layout durante o carregamento

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `7661e5022d96bca13ada9e280fe57b0e2ac01c2c` (após o Lote 26, PR #101).
**Referência:** prioridades da seção 8.A de `docs/revisao-estrategica-lotes-21-25.md` e `docs/lote-accelerated-26.md`: publicar em um único commit, registrar a etapa de instalação de dependências e a troca de espelho após 90 s, melhorar navegação e acessibilidade somente com lacuna demonstrável, não redistribuir shards E2E e registrar o intervalo entre a CI verde e a mesclagem. Também foi avaliado o deslocamento de layout causado pelo fim do carregamento no Atlas e no painel.
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos. Abstenção explícita de inferência conjunta ou clínica.

## 1. Execuções da CI do PR #101

Dados da API do GitHub Actions (execuções e jobs). Fila da execução = `run_started_at − created_at`; espera até o primeiro job = início do primeiro job executado − `created_at`; duração da execução = `updated_at − run_started_at`.

| Execução | Evento | SHA | Conclusão | Criada (UTC-3) | Fila (s) | Espera até o primeiro job (s) | Duração (s) |
| --- | --- | --- | --- | --- | ---: | ---: | ---: |
| [#826](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53206426871) | `push` (criação da branch) | `34c558f5` | skipped | 19:03:20 | 0 | — | 1 |
| [#827](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53206439524) | `push` | `6ef41e3e` | success | 19:03:27 | 0 | 3 | 730 |
| [#828](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53206477415) | `pull_request` | `6ef41e3e` | success | 19:03:47 | 0 | 3 | 565 |

- A fila da execução foi **0 s** nas três execuções.
- A espera até o primeiro job foi de **3 s** nas duas execuções com jobs executados. O Lote 26 foi publicado em um único commit (`6ef41e3e`), e a espera de 19 a 30 s associada a commits seguidos não apareceu.
- As duas execuções do SHA `6ef41e3e` terminaram com sucesso.

## 2. Instalação de dependências do sistema e navegadores

Etapa **Instalar dependências do sistema e navegadores** dos 8 shards E2E de cada execução, pela API de jobs. Os registros dos 16 shards foram lidos para verificar o aviso de troca para o espelho oficial.

| Execução | Evento | Mínimo (s) | Mediana (s) | Máximo (s) | Durações por shard (s) | Shards com índices de `azure` / `ec2` | Aviso de troca emitido |
| --- | --- | ---: | ---: | ---: | --- | --- | ---: |
| #827 | `push` | 17 | 31,5 | 41 | 17, 20, 28, 30, 33, 34, 39, 41 | 6 / 2 | 0/8 |
| #828 | `pull_request` | 17 | 31 | 53 | 17, 22, 27, 30, 32, 33, 41, 53 | 5 / 3 | 0/8 |

- Nos **16** shards, o aviso "Download dos pacotes do sistema falhou ou excedeu 90 segundos" aparece somente no texto do próprio script e não foi emitido nenhuma vez. Os índices foram obtidos de `azure.archive.ubuntu.com` (11 shards) ou de `*.ec2.archive.ubuntu.com` (5 shards), e nenhum shard registrou `archive.ubuntu.com` como origem dos índices.
- A maior duração foi **53 s**, abaixo do limite de 90 s.
- Portanto, a troca de espelho após 90 s **não foi acionada** em **0/16** shards do PR #101, e o efeito dessa mudança diante de um download lento continua **não observado**. A configuração da CI não foi alterada.

## 3. Intervalo entre a CI verde e a mesclagem do PR #101

| Marco | Horário (UTC) | Horário (UTC-3) |
| --- | --- | --- |
| Fim da CI `pull_request` #828 em `6ef41e3e` | 2027-01-01 22:13:12 | 19:13:12 |
| Fim da CI `push` #827 em `6ef41e3e` (última das duas a terminar) | 2027-01-01 22:15:37 | 19:15:37 |
| Mesclagem do PR #101 (`merged_at` pela API, merge `7661e502`) | 2027-01-02 00:06:58 | 21:06:58 |

O intervalo entre a CI verde nas duas execuções e a mesclagem foi de **6681 s** (1 h 51 min 21 s). É maior que os 744 s do PR #100 e semelhante aos intervalos longos dos Lotes 23 e 24 registrados na revisão 21–25. A causa do intervalo não é instrumentada e fica como **não determinada**.

## 4. Deslocamento de layout ao fim do carregamento

O Lote 26 observou que o conteúdo abaixo de "Carregando a integração de evidências…" (Atlas) desce 516 px no Chromium de mesa e 644 px no WebKit de celular quando a integração termina de carregar, e que o bloco de carregamento do painel também desloca o conteúdo abaixo. Esta seção avalia se existe uma mitigação pequena e segura no aplicativo.

Método: sondas Playwright fora do repositório, com o servidor local e dados sintéticos. No Atlas, o arquivo `evidence-integration` foi atrasado em 1500 ms; no painel, a resposta de `/api/personal/hmaa` foi atrasada em 1200 ms. As posições foram medidas em coordenadas do documento, durante o carregamento e depois dele. Nenhum arquivo de sonda ficou no repositório.

### 4.1 Atlas

Em `web/src/main.tsx`, o `DeferredView` da integração fica antes dos relatórios sintéticos de demonstração, da busca de macrodomínios, das listas e do grafo temporal. O espaço ocupado pelo conteúdo carregado é a altura da seção "Integração de evidências" mais sua margem superior de 26,4 px; o marcador de carregamento ocupa 24,8 px (49,6 px em 320 px, onde o texto quebra em duas linhas).

| Largura (px) | Altura da integração em `#atlas` (px) | Altura em `?caracteristica=macro-01` (px) | Altura em `?caracteristica=inexistente` (px) | Deslocamento dos relatórios de demonstração (px), `#atlas` / `macro-01` / `inexistente` |
| ---: | ---: | ---: | ---: | --- |
| 320 | 678 | 609 | 609 | 639 / 570 / 570 |
| 360 | 653 | 584 | 559 | 639 / 570 / 545 |
| 390 | 628 | 559 | 534 | 614 / 545 / 520 |
| 480 | 554 | 510 | 510 | 540 / 495 / 495 |
| 600 | 558 | 514 | 514 | 544 / 499 / 499 |
| 768 | 568 | 524 | 524 | 554 / 509 / 509 |
| 900 | 530 | 530 | 530 | 516 / 516 / 516 |
| 1024 | 530 | 530 | 530 | 516 / 516 / 516 |
| 1280 | 530 | 530 | 530 | 516 / 516 / 516 |
| 1440 | 530 | 530 | 530 | 516 / 516 / 516 |

A altura final **não é estável**: varia com a largura (510 a 678 px) e, na mesma largura, com a rota. Com `?caracteristica=`, a busca da integração fica restrita e o botão "Mostrar mais resultados da busca" não aparece, o que reduz a altura em até 69 px; em 360 e 390 px, `inexistente` ainda difere de `macro-01`.

**Marcador com altura reservada.** Um marcador com altura fixa próxima da final reduziria o deslocamento em algumas larguras, mas, onde a altura reservada excedesse a final (por exemplo, em rotas com `?caracteristica=` ou em larguras intermediárias), o conteúdo subiria ao fim do carregamento, criando um deslocamento no sentido oposto. Como a altura final não é estável nem conhecida antes do carregamento, essa opção não atende à condição de altura estável e conhecida e não foi implementada.

**Mover a integração para depois do conteúdo interativo.** Foi feito um protótipo local, fora do commit, que move o `DeferredView` da integração para depois do grafo temporal, no fim da página do Atlas. Nesse protótipo, o deslocamento dos relatórios de demonstração foi **0 px** nas 30 combinações de largura e rota da tabela, sem rolagem horizontal em 320 px. Porém, a mudança altera a ordem de leitura da página: a integração de evidências, que hoje é a primeira seção depois do cabeçalho e é o destino dos links `#atlas?caracteristica=…` (por exemplo, a partir do painel e das avaliações), passaria para o fim da página, depois das listas e do grafo. Isso muda a navegação de quem chega por esses links e não é uma mitigação pequena. O protótipo foi descartado e `web/src/main.tsx` foi restaurado ao conteúdo da base.

### 4.2 Painel

No painel, "Carregando a investigação…" fica antes do conteúdo que depende de `/api/personal/hmaa`. Foi medido o deslocamento da seção "Biblioteca de protocolos originais", que fica depois desse conteúdo, em Chromium com 1280 px, em três estados sucessivos do mesmo banco sintético:

| Estado | Topo da seção durante o carregamento (px) | Topo depois do carregamento (px) | Deslocamento (px) |
| --- | ---: | ---: | ---: |
| Sem cadastro local | 288 | 446 | 158 |
| Cadastro sem plano configurado | 288 | 713 | 425 |
| Plano configurado | 288 | 5953 | 5665 |

O deslocamento depende do estado do cadastro e do plano, de 158 a 5665 px. Uma altura reservada não pode corresponder a todos esses estados, e mover o bloco de carregamento exigiria mudar a ordem das seções do painel. Não foi implementada mitigação.

### 4.3 Conclusão

Nenhuma mitigação pequena e segura foi demonstrada: a altura final não é estável no Atlas nem no painel, e a única alternativa que eliminou o deslocamento medido (mover a integração para o fim do Atlas) altera a ordem de leitura e a navegação por `?caracteristica=`. O aplicativo não foi alterado. O deslocamento continua registrado como problema de experiência de uso conhecido; a decisão sobre mudar a ordem das seções, se desejada, cabe a revisão humana.

## 5. Inspeção de acessibilidade

A inspeção do DOM em Playwright do Lote 26 foi repetida na base, em 320 px, nas 15 rotas da navegação principal, com perfil sintético e as seções recolhidas abertas, nos dois navegadores. Não foram encontrados controles visíveis sem nome acessível, IDs duplicados, referências ARIA quebradas, `tabindex` positivo, rolagem horizontal da página nem tabelas sem nome acessível. As regiões de rolagem com conteúdo excedente encontradas na Análise e na Matriz unificada são regiões nomeadas com `tabindex="0"`. Nenhuma lacuna demonstrável de acessibilidade ou navegação foi encontrada, e a interface não foi alterada.

Os shards E2E não foram redistribuídos.

## 6. Verificação integral local

Bloco integral único, executado em 2027-01-01 de 21:19:50 a 21:38:55 (UTC-3), em 1145 s. Registro em `/workspace/batch27/full-block.log`. O Playwright usou as portas 3419 e 3420 e `--retries=0`, sem testes ignorados, instáveis ou repetidos.

| Etapa | Tempo (s) | Código de saída e resultado |
| --- | ---: | --- |
| `git diff --check` | 0,00 | 0 |
| `npx tsc --noEmit` | 9,66 | 0 |
| `npx vite build` | 3,03 | 0 |
| `cargo fmt --all -- --check` | 0,58 | 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 14,36 | 0 |
| `cargo build --locked` | 22,31 | 0 |
| `cargo test --locked` | 137,48 | 0 — 157 aprovados; 0 falhas |
| Python `unittest` | 154,39 | 0 — 418 aprovados |
| `gitleaks dir` | 1,76 | 0 — sem vazamentos |
| `gitleaks git` | 5,49 | 0 — sem vazamentos |
| `actionlint` | 0,01 | 0 |
| Playwright integral | 796,07 | 0 — 284 aprovados; 0 falhas; 0 ignorados; 0 instáveis |

Como nenhum arquivo de código ou teste foi alterado, não houve testes afetados a selecionar durante o lote. As contagens permanecem as da base: Rust 157, Python 418 e Playwright 284.

## 7. Alterações do lote

Somente este documento, `docs/lote-accelerated-27.md`. Nenhum arquivo do aplicativo, dos testes ou da CI foi alterado.

## 8. Itens preservados

Nenhum teste foi removido, nenhuma asserção foi enfraquecida, nenhum prazo foi aumentado e nenhuma repetição automática foi adicionada. Não foram alterados `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `.github/workflows/ci.yml` nem `Cargo.lock`. Os itens que exigem decisão humana, listados na seção 6 de `docs/revisao-estrategica-lotes-21-25.md`, permanecem pendentes. Abstenção explícita de inferência conjunta ou clínica.

- **Consumo de tokens e número de chamadas de agente:** **não medido**.
- **Tempo de CPU agregado:** **não medido**.
