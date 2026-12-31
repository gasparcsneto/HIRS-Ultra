# Lote Accelerated 04 — Auditorias Determinísticas de Referências Científicas e Protocolos/Indicadores, Paridade Offline CLI ↔ WebCrypto e Aceleração Dual-Port do Playwright

Este documento registra o planejamento, a avaliação de risco, os itens deliberadamente omitidos, as medições reais de tempo (incluindo antes/depois da suíte Playwright) e a comparação factual com os [Lote Accelerated 01](lote-accelerated-01.md), [Lote Accelerated 02](lote-accelerated-02.md) e [Lote Accelerated 03](lote-accelerated-03.md), executados sob o [Perfil Accelerated do HAES](perfil-accelerated-haes.md) a partir da base `main` em `ea3cd9136c25e24009c837c5946b8e4233f559dd`.

## Princípios preservados

- **Dados estritamente sintéticos** e **saídas estritamente descritivas** (contagens inteiras, validações de formato, integridade referencial de catálogos versionados e digests SHA-256 canônicos RFC 8785), com abstenção explícita de inferência conceitual, conjunta ou clínica.
- **Nenhuma referência, indicador ou protocolo inventado:** os auditores inspecionam exclusivamente os arquivos versionados em `catalog/`, nunca consultam rede externa e nunca fundem registros automaticamente.
- **Zero exposição de PII:** `personal_entries.narrative` e `personal_profile.alias` permanecem estruturalmente excluídos de todas as auditorias, verificações offline e relatórios HTML/JSON.
- **Retrocompatibilidade total:** nenhum esquema existente foi alterado; foram introduzidos três esquemas versionados novos (`hirs-ultra.analysis.scientific-reference-audit/v1`, `hirs-ultra.analysis.protocol-indicator-audit/v1` e `hirs-ultra.analysis.catalog-audit-verification/v1`). Autenticação, consentimento, migrações SQLCipher, `Cargo.lock`, `AGENTS.md`, `docs/haes.md` e `docs/haes-retomada.md` permanecem intactos.

## Escopo implementado (5 entregas coerentes)

1. **Auditoria determinística de metadados de referências científicas (`scripts/audit_scientific_references.py`, esquema `hirs-ultra.analysis.scientific-reference-audit/v1`):**
   - Audita todos os 58 arquivos de `catalog/sources/*.json` (164 entradas / 164 IDs únicos), `catalog/ontology.json` (201 fontes, 198 referenciadas, 3 sem uso), `catalog/registry.json` (2 instrumentos), `catalog/reading.json` (18 leituras) e `catalog/sire.json` (45 dossiês, 76 referências, 412 fontes de campo).
   - Valida formato de URL `http(s)://`, sintaxe DOI ANSI/NISO Z39.84 (incluindo DOIs históricos SICI com `<`/`>` e URLs percent-encoded) e datas ISO `YYYY-MM-DD`; detecta IDs duplicados ou conflitantes entre catálogos e registra localizadores/DOIs normalizados compartilhados por múltiplos IDs (6 observações descritivas para revisão humana, sem fusão automática).
   - Emite `audit_sha256` canônico (RFC 8785) e relatório HTML autocontido (`--html-report`, zero recursos externos).
2. **Auditoria determinística de estrutura de protocolos, instrumentos e indicadores (`scripts/audit_protocols_and_indicators.py`, esquema `hirs-ultra.analysis.protocol-indicator-audit/v1`):**
   - Valida integridade estrutural e referencial entre `catalog/registry.json`, `catalog/hmaa-protocols.json` (v1.112.0, 701 atividades), `catalog/dpe-indicator-fields.json` (v1.5.0, 8 campos indicadores), `catalog/modules.json` (24 módulos), `catalog/questionnaire.json` (4 itens sintéticos), `catalog/ontology.json` (4.559 nós / 2.024 indicadores) e `catalog/ontology-observation-guides.json`.
   - Emite `audit_sha256` canônico (RFC 8785) e relatório HTML autocontido (`--html-report`).
3. **Verificação offline unificada com paridade CLI ↔ WebCrypto (`hirs-ultra.analysis.catalog-audit-verification/v1`):**
   - Novo modo `--verify-catalog-audit` em `scripts/verify_consolidated_dossier.py` aceitando os três esquemas de auditoria de catálogos (`ontology-integrity-audit/v1`, `scientific-reference-audit/v1` e `protocol-indicator-audit/v1`), com saída JSON e relatório HTML autocontido.
   - Novo verificador offline no navegador em `web/src/evidence-integration.tsx` (`verifyCatalogAuditOffline`, `buildPrintableCatalogAuditVerificationHtml`) integrado na seção `#auditoria-catalogos` de `web/src/analysis.tsx` (grupo `integridade`, 320px-safe, zero `style=` inline, zero PII, exportação JSON/HTML).
4. **Aceleração determinística da suíte Playwright sem perda de cobertura (`web/playwright.config.ts`, `web/e2e/start-server.sh`, `web/e2e/phase0.spec.ts`):**
   - Execução paralela isolada de `chromium-desktop` (porta `3419`) e `webkit-iphone` (porta `3420`) com `workers: 2` e dois servidores `hirs-server` independentes (cada um com diretório temporário e chave SQLCipher aleatória própria).
   - Remoção da única porta fixa `3419` em `web/e2e/phase0.spec.ts` (substituída por `baseURL!`).
   - Nenhum teste removido, nenhum retry adicionado (`--retries=0`), cobertura integral preservada (230/230 testes).
5. **Seletor de testes afetados, suítes de teste e documentação:**
   - `scripts/testes_afetados.py` atualizado com os dois novos auditores e seus módulos de teste (`tests/test_scientific_references.py`, `tests/test_protocols_and_indicators.py`), mais cobertura adicional em `tests/test_testes_afetados.py` (+7 testes Python no total) e novo teste E2E em `web/e2e/phase0.spec.ts` (+2 testes Playwright: desktop + iPhone).
   - Documentação técnica em `docs/auditoria-referencias-e-protocolos.md`.

## Avaliação de risco

- **Risco baixo:** os dois novos auditores são scripts estáticos somente leitura sobre `catalog/` (stdlib Python) e o verificador WebCrypto opera 100% no cliente sem alterar rotas do servidor ou banco de dados.
- **Alteração em caminhos críticos de E2E (`web/playwright.config.ts` e `web/e2e/start-server.sh`):** classificada como crítica pelo seletor `scripts/testes_afetados.py`, exigindo bateria integral completa com `--retries=0`. O isolamento em portas distintas (`3419` e `3420`) com diretórios temporários separados elimina qualquer compartilhamento de estado SQLCipher entre projetos.
- **Remediação observada durante a verificação:** na primeira rodada integral do Playwright, a classe inexistente `sr-only` no `<input type="file">` de `#auditoria-catalogos` causou estouro horizontal de 7 px em viewport 320 px (`scrollWidth = 327`), capturado imediatamente pelos testes de regressão 320 px; corrigido com atributo nativo `hidden` e texto enxuto, seguido de validação integral 230/230 verde com `--retries=0`.

## Itens deliberadamente omitidos deste lote

- **Curadoria instrumental, revisão humana de itens IPIP, fusão manual de referências com mesmo DOI normalizado e decisões editoriais/licenciamento** (`HUMAN_ACTION_REQUIRED.md`, `docs/revisao-humana-ipip.md`): exigem revisão humana especializada e decisão profissional.
- **Pilotos empíricos com dados reais, consultas a APIs bibliográficas externas ou calibrações normativas:** fora do escopo autônomo com dados sintéticos e offline.
- **Alterações em autenticação, consentimento vivo, criptografia SQLCipher, migrações de banco ou workflows de CI:** não necessárias para este lote.

## Medições reais de tempo (Lote Accelerated 04)

| Etapa | Tempo real medido (s) | Resultado |
| --- | ---: | --- |
| Planejamento + implementação + verificação direcionada inicial | 547,34 | 25/25 Python direcionados (0,82 s) + 2/2 Playwright direcionados (7,10 s) |
| **Bateria integral — verificações pré-Playwright** | | |
| `git diff --check` | 0,17 | Exit 0 |
| `npx tsc --noEmit` | 8,39 | Exit 0 |
| `npm run build` (Vite) | 10,48 | Exit 0 |
| `cargo fmt --check` | 0,82 | Exit 0 |
| `cargo clippy --all-targets -- -D warnings` | 0,39 | Exit 0 |
| `cargo build --locked` | 0,28 | Exit 0 |
| `cargo test --locked` | 106,85 | 156/156 aprovados |
| Python `unittest` (`tests/test_*.py`) | 114,73 | 316/316 aprovados (+7) |
| `gitleaks dir --no-banner .` | 8,46 | Exit 0 (0 vazamentos) |
| `gitleaks git --no-banner .` | 5,59 | Exit 0 (0 vazamentos) |
| **Playwright integral (`--retries=0`, dual-port 3419+3420, 2 workers)** | | |
| Rodada 1 (capturou regressão 320 px em `#auditoria-catalogos`) | 724,48 | 164/230 (1 remediação aplicada) |
| Verificação direcionada pós-remediação (4 testes + 320 px) | 9,90 | 4/4 aprovados |
| Rodada final integral (`--retries=0`, Chromium desktop + WebKit iPhone) | **707,43** | **230/230 aprovados (11,8 min)** |

### Ganho medido na suíte Playwright integral (antes vs. depois)

- **Antes (Lote Accelerated 03, `workers: 1`, porta única `3419`, 228 testes):** `1282,38 s` (21,4 min)
- **Depois (Lote Accelerated 04, `workers: 2`, portas isoladas `3419` + `3420`, 230 testes):** `707,43 s` (11,8 min)
- **Redução medida:** `-574,95 s` (**-44,8%**, economia de **9,6 min** por bateria integral, com +2 testes e 0 retries).

## Comparação factual com os Lotes Accelerated 01, 02 e 03 (valores medidos)

| Métrica medida | Lote Accelerated 01 | Lote Accelerated 02 | Lote Accelerated 03 | Lote Accelerated 04 |
| --- | ---: | ---: | ---: | ---: |
| Escopo principal | Ergonomia de navegação e filtros UI (7 itens) | Verificação canônica HIAC e reconciliação HIRP Python + WebCrypto (6 entregas) | Verificação canônica HICG + HISI, HIRP 8 artefatos e auditoria/deduplicação da ontologia (6 entregas) | Auditorias de referências científicas e protocolos/indicadores, paridade CLI ↔ WebCrypto e aceleração dual-port do Playwright (5 entregas) |
| Planejamento + implementação + verificação direcionada (s) | 321,30 | 782,92 | 1195,97 | 547,34 |
| `cargo test --locked` (s / testes) | 107,67 s (156/156) | 110,19 s (156/156) | 103,44 s (156/156) | 106,85 s (156/156) |
| Python `unittest` (s / testes) | 112,80 s (298/298) | 113,18 s (302/302, +4) | 111,57 s (309/309, +7) | 114,73 s (316/316, +7) |
| Playwright integral `--retries=0` (s / testes) | 1248,70 s (224/224) | 1281,17 s (226/226, +2) | 1282,38 s (228/228, +2) | **707,43 s (230/230, +2)** |
| Remediações após falha na bateria integral | 0 | 0 | 0 | 1 (estouro 320 px corrigido; rodada final 230/230 verde) |
