# Lote Accelerated 13 — Matriz de currículo no resumo unificado e matrizes na cadeia de custódia

**Data:** 2026-12-31 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `d93c06f2f428484a2275d55ad910d4811eb1444d` (após o Lote 12, PR #87).
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

Origem: os dois itens omitidos no Lote 12 (seção 3 de `docs/lote-accelerated-12.md`) e a prioridade 2 da revisão estratégica dos lotes 06–10 ("conectá-los ao resumo unificado/custódia sem alterar dados científicos").

---

## 1. Matriz de currículo no resumo unificado de catálogos

- **Versionamento retrocompatível:** a inclusão da matriz de currículo altera a estrutura do resumo (quarta matriz componente e novas contagens). Por isso foi criado o esquema novo e versionado `hirs-ultra.catalog.unified-matrix-summary/v2` (versão `2.0.0`).
- **v1 preservado:** sem opções novas, `scripts/build_unified_catalog_matrix.py` continua gerando `unified-matrix-summary/v1`. O JSON, o CSV, o HTML e o bundle gerados para os catálogos atuais foram comparados byte a byte com os gerados pela `main` `d93c06f2` e são idênticos.
- **Geração do v2:** `python3 scripts/build_unified_catalog_matrix.py --include-curriculum --json-out resumo-v2.json`. O v2 mantém o cruzamento por nó ontológico (`construct_crosswalk`), os filtros e as três matrizes componentes do v1 e acrescenta:
  - a matriz componente `curriculum_questionnaire_curation` (`curriculum-matrix/v1`), com `matrix_sha256`, `total_items` (entradas totais declaradas) e `declared_counts` (contagens inteiras declaradas pela própria matriz de currículo);
  - `summary.matrices_total = 4` e `summary.curriculum_matrix_counts`;
  - declaração de abstenção própria do v2.
  - A matriz de currículo não é cruzada com os nós ontológicos; ela entra apenas como referência de digest e contagens declaradas.
- **Verificação:** `--verify` detecta o esquema do arquivo e aceita v1 e v2. Para o v2, exige versão `2.0.0` e exatamente uma referência `curriculum_questionnaire_curation` com esquema `curriculum-matrix/v1`, além das conferências já existentes (digest `summary_sha256`, abstenção, exclusão de campos privados e digests das matrizes componentes). O resultado passa a informar `detected_schema`.
- **Paridade Python/navegador:** o verificador WebCrypto da auditoria de catálogos (`#analise?secao=auditoria-catalogos`) aceita v1 e v2 com as mesmas regras. O painel de detalhes informa o esquema detectado, mostra "não declarado" na coluna de famílias da matriz de currículo (que não declara famílias) e, no v2, lista as contagens declaradas da matriz de currículo. As exportações CSV/HTML da verificação seguem a mesma regra.
- **`#matriz-unificada`:** novo painel descritivo que informa as entradas de currículo declaradas no catálogo carregado e explica o v2 e a opção `--include-curriculum`, com atalho para a verificação offline. O cruzamento exibido não muda. Nomes longos de scripts em `<code>` passaram a quebrar linha, mantendo a página sem transbordamento horizontal em 320 px.
- **Anexos do pacote arquivável:** o envelope `archival-catalog-attachment-bundle/v1` (Lote 11) passa a aceitar também o resumo v2 como anexo do tipo `unified_matrix_summary`. O v1 continua aceito; anexar v1 e v2 no mesmo envelope continua sendo rejeitado como anexo duplicado do mesmo tipo.

## 2. Matrizes como tipos de artefato da cadeia de custódia (HIAG)

- **Novos tipos:** `unified_matrix_summary` (esquemas `unified-matrix-summary/v1` e `v2`) e `curriculum_matrix` (esquema `curriculum-matrix/v1`).
- **CLI:** `--batch-audit` e `--append-ledger` de `scripts/verify_consolidated_dossier.py` reconhecem esses esquemas e usam os mesmos verificadores offline dos geradores das matrizes. O `canonical_sha256` registrado é o digest recalculado (`summary_sha256` ou `matrix_sha256`). Uma matriz adulterada é registrada como artefato inválido, com a cadeia íntegra e o livro-razão inválido (código de saída 1).
- **Navegador:** `#analise?secao=cadeia-custodia` aceita os mesmos arquivos pelos controles existentes, com a mesma verificação WebCrypto da auditoria de catálogos. O filtro por tipo de artefato ganhou as duas opções novas.
- **Retrocompatibilidade:** o contrato `custody-ledger/v1`, o cálculo de `entry_sha256` e `ledger_sha256` e o livro-razão vivo HIAL não mudaram. Livros-razão anteriores continuam verificáveis pela CLI e pelo navegador (conferido no E2E com um livro-razão gerado sem matrizes).
- **Privacidade:** os livros-razão registram apenas rótulos, tipos, esquemas e hashes; as sentinelas sintéticas de apelido e narrativa não aparecem nas exportações.

## 3. Testes

- Python: 4 testes novos para o resumo v2, 2 para as matrizes na cadeia de custódia e 1 para o anexo v2. Total: 390 testes (383 no Lote 12).
- E2E: novo arquivo `web/e2e/unified-matrix-custody.spec.ts` com 2 testes (4 execuções), cobrindo paridade CLI ↔ navegador, adulteração, retrocompatibilidade do v1 e de livros-razão anteriores, sentinelas de apelido e narrativa e largura de 320 px. A suíte passa de 252 para 256 execuções.
- Nenhum teste foi removido, nenhuma asserção foi enfraquecida, `--retries=0` foi mantido.

## 4. Itens omitidos e decisões preservadas

- A matriz de currículo não foi cruzada com os nós ontológicos do resumo unificado; isso exigiria definir uma regra de vínculo entre currículo e ontologia, fora do escopo descritivo deste lote.
- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria IPIP e TPAE.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md` e `Cargo.lock`. Nenhum código Rust foi alterado.

## 5. Medições da verificação final

Tempos de relógio no computador do agente.

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,02 | Exit 0 |
| `npx tsc --noEmit` | 8,62 | Exit 0 |
| `npm run build` (vite) | 11,01 | Exit 0 |
| `cargo fmt --all -- --check` | 0,55 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 0,19 | Exit 0 |
| `cargo build --locked` | 0,15 | Exit 0 |
| `cargo test --locked` | 104,49 | 157/157 |
| Python `unittest` | 134,65 | 390/390 (+7) |
| `gitleaks dir` | 7,55 | Exit 0, sem vazamentos |
| `gitleaks git` | 5,22 | Exit 0, sem vazamentos |
| `actionlint` | 0,01 | Exit 0 |
| Playwright integral (`--retries=0`, portas 3419/3420) | 724,94 | **256/256** |

Durante o lote, os testes afetados indicados por `scripts/testes_afetados.py` foram executados de forma direcionada (70 testes Python aprovados; specs `unified-matrix-custody.spec.ts` e `unified-matrix.spec.ts` aprovados). A primeira execução direcionada do spec novo falhou por dois motivos corrigidos antes da verificação integral: transbordamento horizontal em 320 px causado por um nome de script em `<code>` no painel novo de `#matriz-unificada` (corrigido com quebra de linha no CSS) e uma asserção do próprio teste novo que procurava o tipo de artefato na tabela da cadeia, que exibe o esquema detectado (a asserção passou a conferir o esquema na tabela e o tipo no filtro e no JSON exportado). A bateria integral acima foi executada duas vezes porque a primeira não registrou os tempos (ferramenta de medição ausente); ambas terminaram com todos os códigos de saída 0. O Playwright integral foi executado uma vez. Os tempos da CI deste lote ficam registrados no PR.
