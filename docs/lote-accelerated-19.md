# Lote Accelerated 19 — Seleção de testes sem artefatos locais e biblioteca de protocolos HMAA com filtros no endereço e atalho por nó

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `664a2e59fed5bee052c1025e2c29db981ea65980` (após o Lote 18, PR #93).
**Prioridade atendida:** item autônomo A3 da seção 5 de `docs/revisao-estrategica-lotes-11-15.md` (melhorias descritivas nas visões de análise de evidências já existentes), além da correção do seletor de testes.
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

---

## 1. Seleção de testes afetados

Nos lotes 17 e 18, `scripts/testes_afetados.py` indicou modo integral porque `web/node_modules`, um link simbólico não rastreado usado pelo worktree, aparecia como caminho desconhecido. A regra `/web/node_modules/` do `.gitignore` alcança apenas diretórios, não o link simbólico.

- O seletor descarta, somente entre os caminhos não rastreados, os caminhos ignorados pelo Git e os artefatos locais conhecidos de dependências e ferramentas: `node_modules`, `__pycache__`, ambientes virtuais e caches do Python, `target`, saídas geradas de `web/` e arquivos de metadados do sistema.
- Toda alteração rastreada, preparada ou registrada desde a base continua sendo classificada, mesmo quando o caminho coincide com uma regra de ignorar ou com o nome de um artefato.
- Caminhos reais não rastreados e desconhecidos continuam exigindo a bateria integral. Um arquivo comum chamado `target`, por exemplo, não é tratado como artefato.
- Caminhos informados explicitamente com `--arquivo` continuam sendo apenas classificados, sem descarte. Se a consulta ao Git sobre caminhos ignorados falhar, nenhum caminho é descartado por essa consulta.

Medição neste worktree: antes da correção, somente com `web/node_modules` presente, o modo era **integral** (Rust, Python e Playwright). Depois da correção do seletor, com o mesmo link presente, o modo foi **parcial**, apenas com `tests.test_testes_afetados`. Com as alterações de código e de testes deste lote, o modo foi **parcial**, com `tests.test_testes_afetados` e Playwright.

`tests/test_testes_afetados.py` ganhou 5 testes: descarte de artefatos e de caminhos ignorados; manutenção de caminhos rastreados desconhecidos (preparados, registrados em commit, modificados e excluídos); manutenção de caminhos não rastreados desconhecidos e de fontes; exclusão de um arquivo rastreado substituído por um artefato; e classificação de caminhos explícitos. Execução direcionada: 30/30 em 0,443 s.

## 2. A3 — Biblioteca de protocolos HMAA com filtros no endereço e atalho por nó

### 2.1 Escolha e justificativa

O item A3 pede melhorias descritivas nas visões de análise de evidências já existentes. O Lote 18 fez o atalho "SKAE" de cada nó da matriz unificada abrir a linhagem já recortada. O atalho "Protocolos" da mesma linha continuava abrindo `#biblioteca` sem recorte.

No catálogo desta edição (`catalog/hmaa-protocols.json`), há 701 protocolos HMAA, que declaram 968 nós distintos em `scope` ou `protocol.atlas_node`. A biblioteca começa filtrada no nível 1, que tem 77 protocolos. Em 885 dos 968 nós, ao menos um dos protocolos que declaram o nó está em outro nível e, portanto, não aparece na abertura padrão. Nos 701 protocolos, o nó do Atlas difere do escopo, e o filtro "Escopo" existente considera apenas `scope`; por isso ele não reproduz sozinho a lista contada pela matriz unificada.

Os shards E2E não foram alterados, como decidido após os lotes 16 e 17. Nenhuma camada nova de verificação foi criada.

### 2.2 O que mudou

- `web/src/assessment.tsx` e `web/src/main.tsx`: na página `#biblioteca`, os filtros de nível, método, modo, escopo e busca, e o novo recorte por nó, são lidos de `#biblioteca?nivel=…&metodo=…&modo=…&escopo=…&busca=…&constructo=…` ao abrir a página e quando o endereço muda. As mudanças de filtro são gravadas com `history.replaceState`, sem criar entradas no histórico. Valores desconhecidos são ignorados e retirados do endereço. Uma linha mostra o endereço do recorte atual.
- O recorte por nó mostra os protocolos cujo `scope` ou `protocol.atlas_node` é exatamente o nó, o mesmo critério do cruzamento da matriz unificada. O aviso informa o nó, a contagem exibida, a contagem de protocolos que declaram o nó e a abstenção descritiva. Há um botão para remover apenas esse recorte e links para voltar à matriz unificada com a busca pelo nó e para abrir o nó no Atlas.
- `web/src/unified-matrix-explorer.tsx`: o atalho "Protocolos" passa a abrir `#biblioteca?nivel=todos&constructo=<node_id>`, com rótulo acessível que nomeia o nó.
- `web/src/protocol-reports.ts`: `filters.construct` só é gravado na exportação quando o recorte por nó está ativo. As exportações sem esse recorte mantêm os mesmos campos.
- A biblioteca incorporada às avaliações modulares não sincroniza com o endereço. Sem parâmetros, `#biblioteca` mantém o nível 1 inicial.
- `web/src/style.css`: regras do aviso, quebra de linha do endereço e alvos de pelo menos 44 px, sem `style=`.

### 2.3 Teste

`web/e2e/protocol-library-address.spec.ts`: 1 teste (2 execuções, Chromium e WebKit). Deriva o resultado esperado de `/api/foundation` e confere o estado inicial, a exportação sem e com o recorte, o atalho na matriz unificada, a igualdade entre a contagem do cruzamento e os protocolos exibidos, a combinação de todos os filtros, a recarga, a volta à matriz unificada, a navegação pelo endereço, a remoção do recorte, a limpeza, o descarte de valores desconhecidos, a biblioteca incorporada, a ausência das sentinelas sintéticas de apelido e narrativa e `scrollWidth <= clientWidth` em 320 px.

Nenhum teste foi removido e nenhuma asserção existente foi alterada; `--retries=0` mantido.

## 3. Itens omitidos e decisões preservadas

- Os shards E2E não foram alterados.
- Item A5 (telemetria de tokens e CPU por agente) não faz parte deste lote.
- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria IPIP e TPAE, regra de vínculo da matriz de currículo.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `Cargo.lock`. Nenhum código Rust foi alterado.

## 4. Medições da verificação final

Tempos de relógio no computador do agente, 2027-01-01 (UTC-3). Um único bloco integral, registrado em `/workspace/batch19/full-block.log` (fora do repositório). O registro da etapa Python foi salvo separadamente.

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,01 | Exit 0 |
| `npx tsc --noEmit` | 8,94 | Exit 0 |
| `npx vite build` | 2,76 | Exit 0 |
| `cargo fmt --all -- --check` | 0,60 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 13,35 | Exit 0 |
| `cargo build --locked` | 0,17 | Exit 0 |
| `cargo test --locked` | 133,29 | 157/157 |
| `Python unittest` | 141,84 | 402/402 |
| `gitleaks dir` | 7,73 | Exit 0, sem vazamentos |
| `gitleaks git` | 5,56 | Exit 0, sem vazamentos |
| `actionlint` | 0,01 | Exit 0 |
| `Playwright integral (--retries=0, portas 3419/3420)` | 765,03 | **272/272** |

Nenhuma reexecução foi necessária no bloco integral. Durante o lote, o teste E2E novo falhou em duas execuções direcionadas porque o próprio teste não localizava o filtro "Escopo"; o localizador foi corrigido e a execução seguinte passou em 2/2.

O lote começou às 04:16 (UTC-3), e o bloco integral terminou às 04:38 (UTC-3). Tokens e CPU por agente: não medidos. Os tempos de fila e de execução da CI deste lote ficam no relatório do PR, sem commit adicional depois da CI.
