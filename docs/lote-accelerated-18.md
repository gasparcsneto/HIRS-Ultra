# Lote Accelerated 18 — Linhagem SKAE com filtros no endereço e atalho por constructo, e navegação compacta entre seções da análise a 320 px

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `512299f06b20ca0e7fd4a85b2efcda706f2737a3` (após o Lote 17, PR #92).
**Prioridade atendida:** item autônomo A3 da seção 5 de `docs/revisao-estrategica-lotes-11-15.md` (melhorias descritivas nas visões de análise de evidências já existentes).
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

---

## 1. Escolha do escopo e justificativa

O item A3 pede melhorias descritivas nas visões de análise de evidências já existentes, citando a navegação entre visões e artefatos. Os lotes 14 e 17 ligaram o explorador da matriz unificada, a auditoria de catálogos, o pacote arquivável e o comparador, e registraram os filtros do explorador no endereço. Duas lacunas de uso continuavam:

1. **Linhagem SKAE (`#catalogo`).** O atalho "SKAE" de cada nó do cruzamento da matriz unificada abria `#catalogo` no topo da página, sem recorte, e a pessoa precisava procurar manualmente as fichas daquele constructo. Os filtros da linhagem SKAE também não ficavam no endereço: o recorte se perdia ao recarregar e não podia ser compartilhado. A CLI `scripts/build_skae_lineage_matrix.py` já tinha o filtro `--construct`, que a interface não oferecia.
2. **Navegação entre as seções de `#analise` em tela estreita.** Medição na base deste lote, em 320 px de largura: a lista de seções (`.section-jump-nav`) tinha 22 links e **1084 px** de altura, a barra de grupos e busca tinha **225 px**, e os filtros da análise começavam a **1654 px** do topo da página. Em uma tela de 740 px de altura, isso passa de duas telas de rolagem antes do conteúdo.

Os shards E2E não foram alterados, porque os lotes 16 e 17 já os equilibraram e o retorno de novos ajustes diminuiu. Nenhuma camada nova de verificação ou de meta-auditoria foi criada: as mudanças apenas apresentam, recortam e ligam contagens e catálogos já existentes.

---

## 2. Linhagem SKAE com filtros no endereço e atalho por constructo

- `web/src/skae-lineage-explorer.tsx`: os filtros de busca, relação, idioma, catálogo de origem, tipo, status de linhagem e constructo são lidos de `#catalogo?busca=…&relacao=…&idioma=…&origem=…&tipo=…&linhagem=…&constructo=…` ao abrir a página e gravados com `history.replaceState` quando mudam, sem criar entradas no histórico. Valores que não existem nas opções dos catálogos são ignorados e retirados do endereço. Uma linha mostra o endereço do recorte atual. Quando o endereço traz parâmetros, a página rola até a seção da linhagem (`#linhagem-skae`).
- Novo recorte por constructo do Atlas: mostra apenas as fichas que declaram aquele constructo em `construct_ids`, o mesmo critério de `--construct` da CLI. Quando ativo, uma linha informa o rótulo e o identificador do constructo, o número de fichas do recorte, um botão para remover o recorte e um link de volta ao cruzamento da matriz unificada com a busca pelo mesmo identificador.
- `web/src/skae-lineage-reports.ts`: o filtro `construct` entra na montagem da matriz. O campo `parametros.construct` só é gravado na exportação quando o recorte está ativo; as exportações sem esse recorte continuam com os mesmos campos de antes.
- `web/src/unified-matrix-explorer.tsx`: o atalho "SKAE" de cada linha do cruzamento passa a abrir `#catalogo?constructo=<node_id>`, com rótulo acessível que nomeia o constructo.

## 3. Navegação compacta entre seções da análise a 320 px

- `web/src/analysis.tsx`: acima da barra de grupos e busca, um controle "Ir para a seção" (lista de seleção com as seções disponíveis, na mesma ordem da lista de links), botões "Seção anterior" e "Próxima seção" e uma linha de posição ("Seção N de M: rótulo"). A seleção e os botões usam a mesma função de salto dos links existentes, que atualiza `#analise?secao=…`, rola até a seção e leva o foco a ela.
- A lista de links de seção passa a ficar dentro de um `<details>` recolhível. Em telas de até 480 px ela começa recolhida; em telas maiores começa aberta. Quando há filtro de grupo ou busca de seções ativo, a lista fica aberta, para que o resultado do filtro apareça. Os links, rótulos, classes e âncoras continuam os mesmos.
- `web/src/style.css`: regras do controle compacto e do recolhível, com alvos de pelo menos 44 px de altura, sem `style=`.

Medição depois da mudança, na mesma largura de 320 px: os filtros da análise começam a **828 px** do topo (antes, 1654 px), e a lista recolhida ocupa **44 px**. A 390 px, os filtros começam a **672 px**.

## 4. Testes

`web/e2e/analysis-navigation-skae-address.spec.ts`: 2 testes (4 execuções).

- Linhagem SKAE: endereço sem parâmetros, gravação de busca e relação, reabertura do mesmo recorte após recarregar, volta ao endereço sem consulta ao limpar, descarte de parâmetros desconhecidos, exportação JSON sem `parametros.construct` quando o recorte não está ativo, atalho "SKAE" do primeiro nó "apenas registro SKAE" do cruzamento abrindo o recorte por constructo, igualdade entre as fichas filtradas, a contagem de registros SKAE do nó no cruzamento e `registros_filtrados` da CLI com `--construct`, `parametros.construct` na exportação do recorte, volta ao cruzamento com a busca pelo nó, ausência das sentinelas sintéticas de apelido e narrativa e `scrollWidth <= clientWidth` em 320 px.
- Análise: a 320 px, lista recolhida, posição inicial, botões anterior e próxima com o endereço correspondente, seleção direta com foco na seção, abertura manual da lista com todos os links, abertura automática ao filtrar seções, lista aberta a 1280 px e `scrollWidth <= clientWidth` em 320 px.

Nenhum teste foi removido e nenhuma asserção foi alterada; `--retries=0` mantido.

---

## 5. Itens omitidos e decisões preservadas

- Os shards E2E não foram alterados.
- Item A5 (telemetria de tokens e CPU por agente) não faz parte deste lote.
- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria IPIP e TPAE, regra de vínculo da matriz de currículo.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `Cargo.lock`. Nenhum código Rust ou Python foi alterado.

---

## 6. Medições da verificação final

Tempos de relógio no computador do agente, 2027-01-01 (UTC-3). Registro completo em `/workspace/batch18/full-block.log` (fora do repositório).

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,01 | Exit 0 |
| `npx tsc --noEmit` | 9,19 | Exit 0 |
| `npx vite build` | 2,93 | Exit 0 |
| `cargo fmt --all -- --check` | 0,58 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 23,77 | Exit 0 |
| `cargo build --locked` | 0,16 | Exit 0 |
| `cargo test --locked` | 130,97 | 157/157 |
| Python `unittest` | 141,60 | 397/397 |
| `gitleaks dir` | 7,99 | Exit 0, sem vazamentos |
| `gitleaks git` | 5,38 | Exit 0, sem vazamentos |
| `actionlint` | 0,01 | Exit 0 |
| Playwright integral (`--retries=0`, portas 3419/3420) | 771,14 | **270/270** |

Durante o lote, `scripts/testes_afetados.py` indicou modo integral porque `web/node_modules` aparece como caminho não rastreado desconhecido; por isso a conferência direcionada foi a execução do spec novo (4/4) e dos specs relacionados à análise, à custódia, à linhagem SKAE e à matriz unificada (66/66). A contagem de 397 testes Python foi confirmada em uma repetição do `unittest` após o bloco, porque o registro da etapa foi sobrescrito pelo passo seguinte. Os tempos de fila e de execução da CI deste lote ficam no relatório do PR, sem commit adicional depois da CI.


