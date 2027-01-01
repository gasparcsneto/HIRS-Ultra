# Lote Accelerated 22 — Integridade estática dos links internos e análise da duração da CI #801

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `5da6db3cd548576307111b60d2e20bb542208bcf` (após o Lote 21, PR #96).
**Referência:** prioridades da seção 7 de `docs/revisao-estrategica-lotes-16-20.md`, em especial a navegação nas visões de análise e o registro separado da espera até o primeiro job da CI.
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos. Abstenção explícita de inferência conjunta ou clínica.

## 1. Verificação estática dos links internos

`tests/test_integridade_links_internos.py` contém uma verificação determinística, sem temporizadores, implementada com a biblioteca padrão do Python. Ela é descoberta automaticamente por `python -m unittest discover -s tests -v`, executado pelo job Python da CI nos eventos `push` e `pull_request`. Não exige `node_modules` nesse job.

A verificação extrai:

- **Rotas:** 15 rotas de `web/src/navigation.tsx`, conferidas contra as páginas renderizadas em `web/src/main.tsx`.
- **Seções:** 22 valores de `secao` tratados pelo efeito de navegação de `web/src/analysis.tsx`. Cada um deve chamar `document.getElementById` com um elemento existente na Análise. Entre eles, `cobertura` leva a `analysis-page-title`.
- **Links de `web/src`:** literais que começam com `#` ou `/#`, links em HTML gerado dentro de strings, propriedades `secao`, atribuições por `set`/`append`, chamadas diretas de navegação entre seções e referências SVG `url(#...)`.
- **Origens dinâmicas:** a navegação principal, a lista de seções da Análise, as 14 âncoras de domínio declaradas em `server/src/storage/evidence.rs`, as rotas de atividades do servidor e as rotas de `catalog/hmaa-protocols.json`. Uma expressão dinâmica não registrada faz o teste falhar.
- **Âncora local:** `#principal`, em `web/src/main.tsx`, move o foco para o conteúdo da página atual; o elemento precisa existir.
- **Alias antigo documentado:** `secao=governanca-catalogos` → `auditoria-catalogos`, introduzido no Lote Accelerated 21. O teste confere que a leitura do endereço faz essa conversão e que o efeito que lê o endereço recebido reescreve o endereço com `history.replaceState`, sem temporizador. Nenhum alias foi adicionado ou alterado.

Cores, comentários, títulos Markdown exportados e links externos não são tratados como rotas.

Foram verificadas **867** referências na versão final, contando a repetição das rotas do catálogo:

| Origem | Tipo | Referências |
| --- | --- | ---: |
| `web/src` | links | 101 |
| `web/src` | seções declaradas | 18 |
| `web/src` | seções do menu | 21 |
| `web/src` | seções dinâmicas | 3 |
| `web/src` | navegação direta | 3 |
| `web/src` | referência SVG | 1 |
| `server/src/storage/evidence.rs` | seções de domínio | 14 |
| `server/src/research/hmaa.rs` | links | 5 |
| `catalog/hmaa-protocols.json` | links | 701 |

A extração foi comparada, durante o desenvolvimento, com a árvore sintática do TypeScript: todos os literais de links internos e todas as propriedades literais `secao` encontrados por essa árvore em `web/src` estavam entre as referências verificadas.

### 1.1 Links encontrados e correções

Os endereços literais existentes em `web/src` na base já apontavam para rotas ou seções existentes. O teste acrescentou a conferência do clique na tabela de domínios do mapa descritivo do Atlas (`web/src/analysis.tsx`). Aplicado ao código da base, ele apontou **1** destino inexistente nesse clique:

- O domínio HIAV informa `section_anchor: "cobertura"`. O endereço `#analise?secao=cobertura` é válido: a leitura do endereço leva a `analysis-page-title`.
- Porém, o clique cancelava a navegação padrão e procurava diretamente o elemento `cobertura`, que não existe.
- Se a seção selecionada mudasse, o efeito de navegação ainda rolava até o título. Se `cobertura` já estivesse selecionada, o efeito não rodava novamente e o clique não levava a nenhum elemento.
- O clique agora procura `analysis-page-title` quando a âncora é `cobertura`, como já faziam `jumpToAuditSection` e o efeito de navegação. Os demais domínios mantêm o comportamento anterior.

O seletor `scripts/testes_afetados.py` passa a escolher também o novo teste quando mudam arquivos de `web/src` (exceto `style.css`), `web/index.html` ou `server/src/research/hmaa.rs`. As alterações em `server/src/storage` e nos catálogos já escolhiam a bateria Python. As asserções dos testes do seletor foram atualizadas para o conjunto ampliado, mantendo Playwright obrigatório.

## 2. Duração da execução de CI #801

Dados da API do GitHub Actions (execuções, jobs e etapas) e dos registros dos jobs. As execuções #801 (`push`) e #802 (`pull_request`) verificaram o mesmo SHA `6e1ce1d2e1f10eb41beb1f03937dbab494e43417`. Horários em UTC-3.

#801 levou **1044 s** (06:47:24 a 07:04:48 UTC-3) e #802 levou **618 s**, calculados por `updated_at − run_started_at`. Diferença: **426 s**.

| Execução | Evento | Conclusão | Total (s) | Fila (s) | Espera até o primeiro job (s) | Rust e web (s) | Python (s) | Maior instalação de dependências e navegadores (s) | Maior suíte de shard E2E (s) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [#801](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53121376488) | `push` | success | 1044 | 0 | 3 | 423 | 149 | 394 | 211 |
| [#802](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53121380861) | `pull_request` | success | 618 | 0 | 4 | 309 | 193 | 37 | 240 |
| [#800](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53116547835) | `pull_request` | success | 602 | 0 | 3 | 286 | 148 | 44 | 237 |
| [#799](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53116529093) | `push` | failure | 689 | 0 | 30 | 360 | 114 | 45 | 230 |
| [#796](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53114111458) | `push` | success | 670 | 0 | 4 | 354 | 144 | 50 | 237 |
| [#795](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53112669109) | `pull_request` | success | 695 | 0 | 3 | 421 | 133 | 47 | 207 |
| [#794](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53112645456) | `push` | success | 558 | 0 | 23 | 250 | 146 | 44 | 221 |
| [#791](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53109805583) | `push` | success | 716 | 0 | 3 | 417 | 201 | 46 | 228 |
| [#790](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53108164886) | `pull_request` | success | 714 | 0 | 3 | 425 | 128 | 45 | 199 |
| [#789](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53108139114) | `push` | success | 912 | 0 | 304 | 318 | 135 | 44 | 230 |

Fila = `run_started_at − created_at`. Espera até o primeiro job = início do primeiro job executado − `created_at`.

### 2.1 Comparação por job e etapa entre #801 e #802

| Job | #801 (s) | #802 (s) |
| --- | ---: | ---: |
| Rust, SQLCipher e pacote web | 423 | 309 |
| Varredura de segredos | 13 | 14 |
| Contratos dos catálogos e automação | 149 | 193 |
| Navegadores E2E (webkit-iphone 4/4) | 261 | 289 |
| Navegadores E2E (webkit-iphone 2/4) | 263 | 265 |
| Navegadores E2E (webkit-iphone 1/4) | 210 | 249 |
| Navegadores E2E (webkit-iphone 3/4) | 233 | 259 |
| Navegadores E2E (chromium-desktop 3/4) | 600 | 224 |
| Navegadores E2E (chromium-desktop 4/4) | 242 | 253 |
| Navegadores E2E (chromium-desktop 1/4) | 232 | 220 |
| Navegadores E2E (chromium-desktop 2/4) | 221 | 237 |
| Testes sintéticos | 5 | 3 |
| Resultado da verificação | 4 | 3 |

| Job / etapa | #801 (s) | #802 (s) |
| --- | ---: | ---: |
| Rust, SQLCipher e pacote web / Preparar e compilar interface web | 19 | 13 |
| Rust, SQLCipher e pacote web / Rust e SQLCipher | 394 | 277 |
| Contratos dos catálogos e automação / Contratos dos catálogos e automação | 143 | 189 |
| chromium-desktop 3/4 / Restaurar cache dos navegadores e pacotes do sistema | 6 | 10 |
| chromium-desktop 3/4 / Instalar dependências do sistema e navegadores | 394 | 28 |
| chromium-desktop 3/4 / Executar suíte E2E | 188 | 167 |

### 2.2 Causa observada

A fila e a espera pelo primeiro job não explicam a diferença: a fila foi 0 s nas duas execuções, e o primeiro job começou após 3 s em #801 e 4 s em #802.

O último job antes da consolidação em #801 foi o shard **chromium-desktop 3/4**, com 600 s, contra 224 s em #802. Nele, a etapa "Instalar dependências do sistema e navegadores" levou **394 s**, contra **28 s** no mesmo shard de #802. Nos oito shards de cada uma das nove outras execuções da tabela, a maior duração dessa etapa ficou entre 37 e 50 s.

Registro do job `164499479510`:

- A etapa começou às 06:54:48 (UTC-3).
- Entre 06:55:04 e 06:55:06, o APT registrou linhas `Ign` para `azure.archive.ubuntu.com`.
- A última linha antes do aviso foi às 06:55:07. Às 07:00:48, 360 s após o início da etapa, o workflow emitiu o aviso "Download dos pacotes do sistema falhou ou excedeu 6 minutos; tentando o espelho oficial archive.ubuntu.com."
- A tentativa alternativa com `archive.ubuntu.com` concluiu o download (`Fetched 13.0 MB in 6s`), e a instalação terminou sem falha. A suíte E2E desse shard passou em 188 s.

Em #802, o mesmo shard usou `us-west-2.ec2.archive.ubuntu.com` e não registrou esse aviso. Portanto, a maior parte do atraso foi o download inicial dos pacotes do sistema, durante o qual ocorreram falhas ao obter índices de `azure.archive.ubuntu.com`, até o limite de 6 minutos acionar o espelho alternativo. O motivo de rede específico dessas falhas não aparece no registro e fica como **não determinado**.

Além disso, o job "Rust, SQLCipher e pacote web" levou 423 s em #801 e 309 s em #802. Ambos restauraram o cache de downloads do Cargo. No registro de #801, a verificação inicial (`clippy`) terminou em 2 min 02 s, contra 1 min 24 s em #802; a compilação dos testes levou 53,10 s, contra 36,19 s. Durações semelhantes desse job ocorreram em outras execuções: 425 s em #790, 421 s em #795 e 417 s em #791. A causa da diferença entre #801 e #802 nesse job é **não determinada**.

A configuração da CI não foi alterada. O mecanismo alternativo existente encerrou a espera e concluiu a instalação. Usar outro espelho como padrão ou reduzir o limite de 6 minutos não foi medido neste lote, e só esta execução apresentou o caso entre as comparadas. Shards também não foram redistribuídos.

## 3. Medições da verificação final

Um único bloco integral, de 07:13:10 a 07:32:06 (UTC-3), em 2027-01-01, com duração total de 1136 s. Registro em `/workspace/batch22/full-block.log`, fora do repositório. Nenhuma compilação do Vite ocorreu durante o Playwright.

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,01 | Exit 0 |
| `npx tsc --noEmit` | 9,83 | Exit 0 |
| `npx vite build` | 2,82 | Exit 0 |
| `cargo fmt --all -- --check` | 0,59 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 13,85 | Exit 0 |
| `cargo build --locked` | 20,97 | Exit 0 |
| `cargo test --locked` | 133,45 | Exit 0; 157/157 |
| `Python unittest (registro separado)` | 153,50 | Exit 0; 414/414 |
| `gitleaks dir` | 7,65 | Exit 0; sem vazamentos |
| `gitleaks git` | 5,57 | Exit 0; sem vazamentos |
| `actionlint` | 0,01 | Exit 0 |
| `Playwright integral (--retries=0, portas 3419/3420)` | 787,84 | Exit 0; **276/276**, sem testes ignorados ou repetidos |

Os testes Python passaram de 402 para 414: os 12 testes novos estão em `tests/test_integridade_links_internos.py`. Rust permanece em 157 e Playwright em 276.
Nenhuma reexecução foi necessária no bloco integral. Nenhum teste foi removido e nenhuma asserção foi enfraquecida.
Este documento foi acrescentado depois do bloco integral, com os números medidos; não altera código nem testes.

Durante a implementação, antes do bloco integral, os testes do seletor falharam em 4 casos porque ainda esperavam a seleção anterior; esses casos foram atualizados para incluir o novo teste, e os testes direcionados passaram em seguida.

## 4. Itens preservados

- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria e licenças IPIP, revisão do TPAE e regra de vínculo da matriz de currículo.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md` e `Cargo.lock`.
- A fila, a espera até o primeiro job e a execução das duas execuções da CI do SHA final deste lote ficam no PR, para não criar commit após a verificação.
- Tokens e CPU por agente: não medidos.

## 5. Corrida no filtro da lista de seções e correção com useLayoutEffect

### 5.1 Causa

No primeiro commit verificado do lote, `59e91deabdf37647512584b85318c7c844911010`, a execução de `push` #806 passou e a de `pull_request` #807 falhou no shard chromium-desktop 1/4. O teste `web/e2e/analysis-navigation-skae-address.spec.ts:131` esperava que a lista de seções abrisse ao filtrar, mas o atributo `open` não apareceu. A corrida foi reproduzida em Chromium e WebKit.

A propriedade `open` do elemento `<details>` era `sectionListOpen || sectionGroupFilter !== 'todas' || sectionSearch.trim() !== ''`. O navegador altera imediatamente o atributo `open` quando o usuário clica em `<summary>`, mas o evento `toggle` de `<details>` é assíncrono: o HTML enfileira uma tarefa para dispará-lo. Assim, com a lista aberta e sem filtro, o usuário podia fechá-la e aplicar um filtro antes de o evento atualizar `sectionListOpen`. Nessa sequência:

1. A lista estava aberta no DOM e `sectionListOpen` era verdadeiro.
2. O usuário fechou a lista. O DOM passou a fechado, mas `sectionListOpen` continuou verdadeiro até o evento `toggle`.
3. O filtro foi aplicado. O React calculou novamente `open=true`, igual ao valor anterior, e por isso não reescreveu o atributo no DOM.
4. O evento de fechamento chegou com o filtro já ativo. Como `onToggle` só atualiza `sectionListOpen` quando não há filtro, o DOM permaneceu fechado, embora os resultados filtrados devessem estar visíveis.

### 5.2 Correção

Em `web/src/analysis.tsx`, um `ref` aponta para o elemento `<details>`. Um `useLayoutEffect` dependente de `sectionGroupFilter` e `sectionSearch` define diretamente `sectionListRef.current.open = true` sempre que há filtro ativo. A sincronização parte do DOM real, e não da comparação entre valores sucessivos da propriedade no React, corrigindo a divergência mesmo quando o React acreditava que a lista já estava aberta.

`useLayoutEffect` é a escolha determinística porque o React o executa de forma síncrona ao concluir o commit no DOM, depois que o `ref` foi associado e antes de o navegador pintar a tela. A lista filtrada, portanto, já está aberta quando o navegador apresenta essa atualização. `useEffect` é um efeito passivo, executado depois da pintura, e poderia deixar um intervalo com a lista fechada. A correção não depende de qual dos dois ocorre primeiro, o evento `toggle` de fechamento ou a aplicação do filtro: em qualquer mudança que deixe um filtro ativo, o efeito abre diretamente o elemento. Quando o evento `toggle` atrasado chega com o filtro ativo, `onToggle` não altera `sectionListOpen` e lê o estado atual do elemento.

O efeito só é reexecutado quando mudam a pesquisa ou o grupo, além da montagem. Outras renderizações não forçam a reabertura, e limpar os filtros não altera por si só o estado aberto ou fechado. Se o usuário fechar manualmente a lista enquanto um filtro está ativo, ela permanece fechada até uma nova mudança de filtro. Não foram adicionados temporizadores, esperas fixas, aumento de prazos ou novas tentativas automáticas.

O novo teste `web/e2e/analysis-section-filter-disclosure.spec.ts` reproduz a sequência de forma controlada: abre a lista e aguarda o próprio evento `toggle`; depois fecha a lista e aplica a pesquisa na mesma tarefa síncrona, antes de o evento de fechamento poder ser disparado. Em seguida verifica que a lista está aberta e que o resultado filtrado está visível. Ele roda em Chromium e WebKit. Os testes direcionados passaram 6/6 antes do segundo bloco integral.

### 5.3 Segundo bloco integral

Executado de 07:46:38 a 08:04:17 (UTC-3), em 2027-01-01, com duração total de 1059 s. Registro em `/workspace/batch22/full-block.log` e relatório JSON do Playwright em `/workspace/batch22/after.json`, fora do repositório. As medições da seção 3 referem-se ao primeiro bloco.

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,01 | Exit 0 |
| `npx tsc --noEmit` | 9,42 | Exit 0 |
| `npx vite build` | 2,99 | Exit 0 |
| `cargo fmt --all -- --check` | 0,61 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 0,23 | Exit 0 |
| `cargo build --locked` | 0,12 | Exit 0 |
| `cargo test --locked` | 105,34 | Exit 0; 157/157 |
| `Python unittest` | 152,18 | Exit 0; 414/414 |
| `gitleaks dir` | 7,61 | Exit 0; sem vazamentos |
| `gitleaks git` | 5,58 | Exit 0; sem vazamentos |
| `actionlint` | 0,00 | Exit 0 |
| `Playwright integral (--retries=0)` | 774,83 | Exit 0; **278/278**, 139 em chromium-desktop e 139 em webkit-iphone; sem testes ignorados, instáveis ou repetidos |

O Playwright passou de 276 para 278 testes pelo novo teste executado nos dois navegadores. Rust permanece em 157 e Python em 414. Nenhum teste foi removido e nenhuma asserção foi enfraquecida. Esta seção foi acrescentada depois do segundo bloco integral; não altera código nem testes.
