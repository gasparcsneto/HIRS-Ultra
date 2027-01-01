# Lote Accelerated 23 — Instalação de dependências na CI e acesso por teclado às regiões de rolagem da Análise

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `13d7378362b9393686a682f852f214d66f70acf1` (após o Lote 22, PR #97).
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos. Abstenção explícita de inferência conjunta ou clínica.

## 1. Instalação de dependências na CI

A CI já restaurava o cache dos navegadores e dos pacotes `.deb`, com chave baseada no sistema, na arquitetura e na versão exata do Playwright (`1.65.2`). Esse cache foi mantido. Na execução #801, o registro de `chromium-desktop 3/4` mostra que ainda faltavam pacotes na imagem do runner: 9 pacotes novos e 13 atualizações. Por isso, a instalação dos pacotes do sistema continua sendo executada.

Alterações em `.github/workflows/ci.yml`:

- A primeira tentativa de download passa a ter limite de **90 segundos**, antes de 6 minutos. Somente o download é interrompido; o `dpkg` não é interrompido pelo limite.
- A troca para `https://archive.ubuntu.com/ubuntu` abrange agora `azure.archive.ubuntu.com` e qualquer espelho regional `*.ec2.archive.ubuntu.com`, inclusive `us-west-2`, usado na #802. Antes, entre os espelhos regionais EC2, somente `us-east-2` era convertido. A segunda tentativa mantém o limite de 8 minutos e a verificação de assinaturas do APT.
- A instalação efetiva reutiliza os índices e os pacotes obtidos na etapa de download. Um encaminhador temporário de `apt-get` omite apenas a segunda atualização dos índices e executa `apt-get --no-download install` com a mesma lista de pacotes fornecida pelo Playwright. Se a instalação falhar, o job falha. O encaminhador é removido ao final dessa instalação.
- Permanecem os eventos `push` e `pull_request`, todos os jobs, os oito shards E2E, os dois navegadores e `--retries=0`.

### 1.1 Durações anteriores

Dados da API do GitHub Actions, etapa **Instalar dependências do sistema e navegadores**. Foram reunidas as 12 execuções com shards E2E preservadas do lote anterior, entre #789 e #809. Execuções canceladas antes dos shards não entram na tabela.

| Execução | Evento | Shards | Mínimo (s) | Mediana (s) | Máximo (s) |
| --- | --- | ---: | ---: | ---: | ---: |
| [#789](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53108139114) | push | 8 | 20 | 33 | 44 |
| [#790](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53108164886) | pull_request | 8 | 18 | 31,5 | 45 |
| [#791](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53109805583) | push | 8 | 18 | 32,5 | 46 |
| [#794](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53112645456) | push | 8 | 17 | 26 | 44 |
| [#795](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53112669109) | pull_request | 8 | 19 | 27 | 47 |
| [#796](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53114111458) | push | 8 | 17 | 26 | 50 |
| [#799](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53116529093) | push | 8 | 17 | 30,5 | 45 |
| [#800](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53116547835) | pull_request | 8 | 17 | 29 | 44 |
| [#801](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53121376488) | push | 8 | 20 | 31 | 394 |
| [#802](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53121380861) | pull_request | 8 | 18 | 30,5 | 37 |
| [#808](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53129547359) | push | 8 | 19 | 32,5 | 41 |
| [#809](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53129554659) | pull_request | 8 | 19 | 31,5 | 39 |

No conjunto, foram **96** etapas: mínimo 17 s, mediana 31 s e máximo 394 s. Excluindo a etapa de 394 s da #801, as outras 95 ficaram entre 17 e 50 s. O novo limite de 90 s fica acima desses valores normais observados.

### 1.2 Verificação direcionada

O trecho final do script do workflow foi executado com o Playwright `1.65.2` e um `apt-get` simulado, para Chromium e WebKit. Em ambos, somente a instalação recebeu os pacotes, com `--no-download`, `-y` e `--no-install-recommends`. Um retorno de erro 7 do `apt-get` simulado fez o script terminar com falha. A expressão de troca de espelho foi conferida com sete endereços: converteu os quatro endereços regionais e preservou o espelho oficial, `security.ubuntu.com` e o repositório da Microsoft. `actionlint` terminou com código 0.

## 2. Acessibilidade das regiões de rolagem da Análise

Inspeção do DOM em Playwright na base, com a página `#analise` carregada e largura de 320 px. Dos 8 contêineres `.matrix-scroll` ou `.operational-chart-scroll` renderizados, nenhum tinha nome acessível, `role="region"` ou `tabindex` explícito. Outras matrizes da mesma página já usavam esses três atributos.

| Região | Largura visível (px) | Largura do conteúdo (px) | Elementos internos focáveis | Aceitou `focus()` no Chromium | Aceitou `focus()` no WebKit |
| --- | ---: | ---: | ---: | --- | --- |
| Distribuição descritiva por macrodomínio (gráfico) | 286 | 584 | 0 | Sim | Não |
| Cobertura operacional por macrodomínio | 286 | 480 | 0 | Sim | Não |
| Cobertura operacional por classe científica | 286 | 480 | 0 | Sim | Não |
| Fila factual alfabética de lacunas investigáveis | 286 | 480 | 50 | Sim | Não |

O Chromium permitiu dar foco automático aos quatro contêineres com conteúdo excedente, sem que eles tivessem um nome para leitores de tela. No WebKit, nenhum dos 8 contêineres aceitou foco.

Foram corrigidos os **14** contêineres de `web/src/analysis.tsx` dessas duas classes que não tinham esses atributos, incluindo os exibidos somente depois de carregar arquivos. Cada um recebeu `role="region"`, um `aria-label` correspondente ao conteúdo e `tabIndex={0}`, sem `tabindex` positivo. O conteúdo, as contagens e o layout permanecem os mesmos.

O novo teste `web/e2e/analysis-scroll-regions-accessibility.spec.ts`, executado em Chromium e WebKit, verifica em 320 px: nomes e atributos das 8 regiões inicialmente renderizadas; chegada pelo Tab às 4 regiões com conteúdo excedente; rolagem com as setas direita e esquerda; e ausência de rolagem horizontal da página. A primeira execução direcionada passou no Chromium e falhou no WebKit porque a seta esquerda foi enviada antes do término da rolagem anterior. A alteração intermediária do teste passou na repetição direcionada, mas o primeiro bloco integral registrou 279 aprovações e 1 falha nesse mesmo teste novo, no Chromium: a definição manual da posição ainda concorria com a animação da rolagem. O teste passou a aguardar o evento `scrollend`, registrado antes de cada tecla, e a verificar as posições após cada direção. A verificação direcionada dessa correção passou **2/2**. O primeiro bloco está preservado em `/workspace/batch23/first-block/`.

## 3. Verificação integral local

Segundo bloco integral, após a correção do teste, executado em 2027-01-01 de 08:43:02 a 09:00:56 (UTC-3), em 1074 s. Registro em `/workspace/batch23/full-block.log`; Python em `/workspace/batch23/python-unittest.log`. O Playwright usou as portas 3419 e 3420 e `--retries=0`, sem testes ignorados, instáveis ou repetidos.

| Etapa | Tempo (s) | Código de saída e resultado |
| --- | ---: | --- |
| diff --check | 0,01 | 0 |
| tsc | 9,03 | 0 |
| vite build | 3,07 | 0 |
| cargo fmt | 0,63 | 0 |
| clippy | 0,23 | 0 |
| cargo build | 0,18 | 0 |
| cargo test | 108,98 | 0 — 157 aprovados; 0 falhas |
| python unittest | 156,59 | 0 — 414 aprovados |
| gitleaks dir | 8,18 | 0 — sem vazamentos |
| gitleaks git | 5,42 | 0 — sem vazamentos |
| actionlint | 0,01 | 0 |
| playwright | 781,63 | 0 — 280 aprovados; 140/140 em chromium-desktop, 140/140 em webkit-iphone |

Tempo desde o início do lote, às 08:18 (UTC-3), até o fim deste bloco: 2517 s. Foram executados dois blocos integrais e houve uma correção do teste novo. Tokens e CPU por agente: não medidos. Os resultados desta seção foram acrescentados após o bloco integral e alteram somente esta documentação.

## 4. Itens preservados

Nenhum teste foi removido, nenhuma asserção foi enfraquecida e nenhuma repetição automática foi adicionada. Não foram alterados `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md` nem `Cargo.lock`. Os itens que exigem decisão humana, listados em `docs/revisao-estrategica-lotes-16-20.md`, permanecem pendentes. Abstenção explícita de inferência conjunta ou clínica.
