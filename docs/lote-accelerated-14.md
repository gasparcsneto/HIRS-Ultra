# Lote Accelerated 14 — Distribuição descritiva do cruzamento unificado por macrodomínio e pontes com o pacote arquivável e o comparador de snapshots

**Data:** 2026-12-31 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `21e84ee4e8e6c70549c062bea5081b66e7f39080` (após o Lote 13, PR #88).
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

---

## 1. Escolha do escopo e justificativa

Os lotes 10 a 13 construíram o resumo unificado de catálogos (`unified-matrix-summary/v1` e `v2`), o explorador `#matriz-unificada`, a verificação offline WebCrypto, os anexos do pacote arquivável e do comparador de snapshots e os tipos de artefato da cadeia de custódia. As prioridades autônomas 1 a 3 da seção 4.A de `docs/revisao-estrategica-lotes-06-10.md` já foram entregues nos lotes 11 a 13. A prioridade 4 (telemetria de lotes) é de engenharia, não das visões de análise.

Por isso, este lote prioriza valor de uso nas visões já existentes, sem acrescentar nova camada de verificação:

1. **Distribuição descritiva por macrodomínio em `#matriz-unificada`.** O explorador mostrava o cruzamento apenas como tabela paginada de 25 nós por vez. A nova visão mostra, em barras empilhadas e em tabela, quantos nós de cada macrodomínio estão em cada categoria de cobertura observada. São contagens inteiras dos mesmos nós já exibidos.
2. **A mesma distribuição na auditoria de catálogos (`#analise?secao=auditoria-catalogos`) para um resumo unificado carregado e íntegro, e pontes de navegação** entre o explorador, o pacote arquivável (`#analise?secao=pacote-arquivavel`) e o comparador de snapshots (`#analise?secao=comparador-snapshots`), que já aceitam as matrizes como anexos desde o Lote 11. Isso completa a ligação pedida pela prioridade 3 da revisão, agora no sentido da navegação do usuário.

## 2. Distribuição descritiva por macrodomínio em `#matriz-unificada`

- Novo módulo `web/src/unified-matrix-distribution.tsx` com a função pura `summarizeCrosswalkByMacrodomain` e o componente de apresentação `UnifiedMacroCoverageDistribution`.
- Para cada macrodomínio, conta os nós do cruzamento nas categorias "Protocolo HMAA + SKAE", "Apenas protocolo HMAA" e "Apenas registro SKAE", com o total do macrodomínio.
- Barras empilhadas em SVG (atributos SVG e classes CSS, sem `style=`), com legenda textual que repete as contagens por categoria, e tabela equivalente com cabeçalhos de linha e coluna, legenda e linha de totais.
- Ordem alfabética pelo rótulo do macrodomínio (pt-BR), com "Sem macrodomínio" ao final. A ordem não é por contagem, para não sugerir ranking.
- A distribuição acompanha os filtros de cobertura e de busca do explorador, mas não o filtro de macrodomínio, para manter todos os macrodomínios do recorte lado a lado. Cada linha da tabela tem o botão "Filtrar tabela", que aplica o filtro de macrodomínio já existente na tabela de cruzamento.
- Contagens observadas no explorador da edição carregada: 1.119 nós, sendo 16 com protocolo HMAA + SKAE, 952 apenas com protocolo HMAA e 151 apenas com registro SKAE, em 51 grupos de macrodomínio; 694 nós aparecem em "Sem macrodomínio".
- Observação descritiva, sem alteração neste lote: o resumo `unified-matrix-summary/v1` gerado pela CLI declara 1.120 nós (152 apenas com registro SKAE). A diferença de um nó em relação ao cruzamento do explorador já existia antes deste lote e não foi investigada aqui.

## 3. Distribuição do resumo carregado na auditoria de catálogos e pontes de navegação

- Quando o arquivo carregado em `#analise?secao=auditoria-catalogos` é um `unified-matrix-summary/v1` ou `v2` e a verificação WebCrypto existente o considera íntegro, a página mostra a mesma distribuição, calculada a partir da lista `construct_crosswalk` do próprio arquivo. O resultado da verificação (`catalog-audit-verification/v1`), suas exportações e o esquema não mudaram; a distribuição é apenas apresentação.
- A página informa quantos nós há na lista e quantos o resumo declara, e sinaliza se as duas contagens diferem. Linhas sem macrodomínio ou categoria reconhecível são informadas como não contadas. Se o resumo foi gerado com filtro de cobertura ou de busca, a página informa que a distribuição descreve apenas esse recorte.
- Se o resumo estiver adulterado ou inválido, a distribuição não é exibida e uma nota explica o motivo. Se o arquivo não trouxer `construct_crosswalk`, outra nota informa isso.
- O bloco fica fora do contêiner de detalhes da matriz unificada, para preservar os testes existentes que contam as linhas daquele contêiner.
- Pontes: `#matriz-unificada` ganhou os atalhos "Anexar matrizes ao pacote arquivável" e "Comparar anexos de catálogo entre snapshots". O cartão de anexos do pacote arquivável, o comparador de snapshots e a distribuição na auditoria de catálogos ganharam o atalho de volta para `#matriz-unificada`.

## 4. Testes

- E2E: novo arquivo `web/e2e/unified-matrix-distribution.spec.ts` com 2 testes (4 execuções). Cobre totais por categoria comparados aos filtros do próprio explorador, "Sem macrodomínio" ao final, soma das linhas, filtro de cobertura, botão de filtro por macrodomínio, resumos v1 e v2 carregados, resumo adulterado sem distribuição, sentinelas sintéticas de apelido e narrativa ausentes da página, pontes de navegação e `scrollWidth <= clientWidth` em 320 px.
- A suíte E2E passa de 256 para 260 execuções. Nenhum teste foi removido, nenhuma asserção foi enfraquecida e `--retries=0` foi mantido.
- Nenhum código Python ou Rust foi alterado; os 390 testes Python e os 157 testes Rust permanecem.

## 5. Itens omitidos e decisões preservadas

- Não foi criada exportação nova da distribuição, para não alterar os contratos de exportação existentes do explorador.
- A diferença de um nó entre o cruzamento do explorador e o resumo da CLI foi apenas observada.
- Não foi acrescentada nova camada de verificação.
- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria e licenças IPIP, revisão profissional TPAE, pilotos com dados reais, ampliação acima de 3 agentes e regra de vínculo entre currículo e ontologia.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md` e `Cargo.lock`.

## 6. Medições da verificação final

Tempos de relógio no computador do agente.

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,01 | Exit 0 |
| `npx tsc --noEmit` | 9,27 | Exit 0 |
| `npm run build` (tsc + vite) | 11,94 | Exit 0 |
| `cargo fmt --all -- --check` | 0,82 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 0,48 | Exit 0 |
| `cargo build --locked` | 0,23 | Exit 0 |
| `cargo test --locked` | 108,26 | 157/157 |
| Python `unittest` | 137,28 | 390/390 |
| `gitleaks dir` | 8,24 | Exit 0, sem vazamentos |
| `gitleaks git` | 5,37 | Exit 0, sem vazamentos |
| `actionlint` | 0,01 | Exit 0 |
| Playwright integral (`--retries=0`, portas 3419/3420) | 719,36 | **260/260** |

Durante o lote, `scripts/testes_afetados.py` indicou modo parcial com a suíte Playwright. As execuções direcionadas dos specs da matriz unificada encontraram e corrigiram, antes da verificação integral: o `web/dist` desatualizado na primeira execução direcionada (reconstruído); uma asserção do teste novo que esperava 152 nós "apenas SKAE", valor do resumo da CLI, enquanto o explorador mostra 151 (a asserção passou a comparar com as contagens dos filtros do próprio explorador, sem afrouxar a conferência); um `data-testid` duplicado no painel novo da auditoria; e duas asserções existentes do Lote 13 que contavam cabeçalhos e linhas dentro do contêiner de detalhes da matriz unificada, afetadas pelo bloco novo, que foi movido para fora desse contêiner. A execução direcionada seguinte passou em 16/16. O Playwright integral foi executado uma vez, sem falhas. Os tempos da CI deste lote ficam registrados no PR, sem commit adicional depois da CI.
