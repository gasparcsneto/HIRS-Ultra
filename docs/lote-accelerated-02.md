# Lote Accelerated 02 — Verificação Offline Canônica HIAC e Reconciliação Determinística Cruzada de Proveniência e Cobertura (HIRP)

Este documento registra o planejamento, a avaliação de risco, os itens deliberadamente omitidos, as medições reais de tempo e a comparação factual com o [Lote Accelerated 01](lote-accelerated-01.md), executados sob o [Perfil Accelerated do HAES](perfil-accelerated-haes.md) a partir da base `main` em `1aad6c8e394ec9eb72b977c48939a22a1f91ae60`.

## Princípios preservados

- **Dados estritamente sintéticos** e **saídas estritamente descritivas** (contagens inteiras, estados observados, digests SHA-256 canônicos e proveniência estruturada), com abstenção explícita de inferência conjunta ou clínica.
- **Zero exposição de PII:** `personal_entries.narrative` e `personal_profile.alias` permanecem estruturalmente excluídos de todos os artefatos, verificações e exportações (JSON e HTML).
- **Retrocompatibilidade total:** nenhum esquema existente foi alterado; foram introduzidos dois esquemas versionados novos (`hirs-ultra.analysis.atlas-coverage-verification/v1` e `hirs-ultra.analysis.provenance-reconciliation/v1`). Autenticação, consentimento, migrações SQLCipher, `Cargo.lock`, `AGENTS.md`, `docs/haes.md` e `docs/haes-retomada.md` permanecem intactos.
- **CSP e responsividade:** zero `style=` inline na aplicação web (`style-src 'self'`) e layout validado em largura de 320 px sem estouro horizontal.

## Escopo do lote (6 entregas científicas e estruturais integradas)

| # | Entrega | Arquivos principais | Risco | Mitigação aplicada |
| --- | --- | --- | --- | --- |
| 1 | Verificação canônica offline de HIAC (`hirs-ultra.evidence.atlas-domain-coverage/v1` → `hirs-ultra.analysis.atlas-coverage-verification/v1`) reproduzindo byte a byte `serde_json::to_vec(&AtlasDomainCoverageHashPayload)` do servidor Rust, com checagem de contagens internas, higiene zero-PII e relatório HTML autocontido (`--verify-atlas-coverage`) | `scripts/verify_consolidated_dossier.py`, `web/src/evidence-integration.tsx` | Médio | Paridade comprovada contra o endpoint vivo do servidor Rust em E2E (Chromium + WebKit) e testes unitários Python para hash válido, adulterado e violação de PII |
| 2 | Suporte a HIAC (`artifact_kind = "atlas_domain_coverage"`) na cadeia de custódia criptográfica HIAG/HIUA (`--batch-audit`, `--append-ledger`, `--verify-ledger`, `buildCustodyLedgerOffline`, botão de 1 clique e filtro na tabela em `#cadeia-custodia`) | `scripts/verify_consolidated_dossier.py`, `web/src/evidence-integration.tsx`, `web/src/analysis.tsx` | Baixo | Extensão puramente aditiva do tipo `CustodyArtifactKind`, preservando 100% os contratos de HICP, HIAE, HIAB, HIAB ZIP e HIAT |
| 3 | Motor determinístico de reconciliação cruzada de proveniência e cobertura (`hirs-ultra.analysis.provenance-reconciliation/v1`, `--reconcile-artifacts` e `reconcileArtifactsOffline`) com 6 âncoras SHA-256, 3 checagens de cobertura/alinhamento estrutural, verificação de inclusão em livro-razão HIAG e `reconciliation_sha256` independente da ordem de entrada (RFC 8785) | `scripts/verify_consolidated_dossier.py`, `web/src/evidence-integration.tsx` | Médio | Ordenação determinística de artefatos e observações, chaves de componente exatas do servidor Rust (`consolidated_dossier_master`, `hicg_governance`, `hisi_structural_integrity`, `hiac_atlas_coverage`) e teste E2E comprovando paridade byte a byte entre CLI Python e navegador WebCrypto |
| 4 | Relatórios HTML arquiváveis e imprimíveis autocontidos (zero recursos externos) para verificação HIAC e para reconciliação cruzada HIRP, tanto na CLI (`--html-report`) quanto no navegador | `scripts/verify_consolidated_dossier.py`, `web/src/evidence-integration.tsx` | Baixo | Escapamento HTML completo e verificação automática de ausência de `alias` e `narrative` |
| 5 | Nova seção `#reconciliacao-proveniencia` em `#analise` (grupo `Integridade e custódia`) com reconciliação em 1 clique do kit vivo (HICP + HIAE + HIAB + HIAT + HIAC + HIAG), upload multi-arquivo local offline, cópia de `reconciliation_sha256` e exportação JSON/HTML | `web/src/analysis.tsx`, `web/src/style.css` | Baixo | Reutilização de classes responsivas seguras a 320 px, zero `style=` inline e abstenção científica explícita em destaque |
| 6 | Cobertura automatizada (4 novos testes unitários Python em `TestHIRPProvenanceReconciliationAndHIAC` + 2 novos testes E2E Playwright em Chromium desktop e WebKit iPhone) e documentação técnica em português | `tests/test_verify_consolidated_dossier.py`, `web/e2e/phase0.spec.ts`, `docs/reconciliacao-proveniencia.md`, `docs/lote-accelerated-02.md` | Baixo | Execução da bateria integral completa com `--retries=0` e zero testes removidos |

## Itens deliberadamente omitidos deste lote

- **Curadoria instrumental, revisão humana de itens IPIP, tradução/reconciliação TPAE e decisões de licença/edição** (`HUMAN_ACTION_REQUIRED.md`, `docs/revisao-humana-ipip.md`): exigem revisão humana especializada e decisão profissional/editorial.
- **Pilotos empíricos com dados reais, calibrações normativas externas ou referências bibliográficas não verificáveis:** fora do escopo autônomo com dados sintéticos.
- **Alterações em autenticação, consentimento, criptografia SQLCipher, migrações de banco ou workflows de CI:** desnecessárias para o motor offline de verificação HIAC e reconciliação cruzada HIRP.

## Medições reais de tempo e verificação

Todas as medições abaixo são valores reais de relógio (`wall-clock`) observados no computador do agente em 31 de dezembro de 2026 (America/Sao_Paulo, UTC-3).

| Etapa | Tempo medido (s) | Resultado |
| --- | ---: | --- |
| Planejamento, leitura seletiva, implementação das 6 entregas, escrita dos testes unitários e E2E e verificações direcionadas (`scripts/testes_afetados.py` + `unittest` direcionado 45/45 + `tsc` + `vite build` + `cargo build` + Playwright direcionado 2/2) | 782,92 | Aprovado |
| — Verificação direcionada durante o lote: `scripts/testes_afetados.py` | modo `parcial` (`python`, `playwright`) | Sem gatilho de caminho crítico |
| — Verificação direcionada durante o lote: Python `test_verify_consolidated_dossier.py` (45 testes) | 4,05 | 45/45 aprovados |
| — Verificação direcionada durante o lote: Playwright filtrado (`Lote Accelerated 02`, 2 testes) | 20,05 | 2/2 aprovados (0 falhas) |
| **Bateria integral única ao fim do lote** | | |
| `git diff --check` | 0,30 | Exit 0 |
| `npx tsc --noEmit` | 7,87 | Exit 0 |
| `npm run build` (Vite) | 10,73 | Exit 0 |
| `cargo fmt --check` | 1,24 | Exit 0 |
| `cargo clippy --all-targets -- -D warnings` | 0,49 | Exit 0 |
| `cargo build --locked` | 0,33 | Exit 0 |
| `cargo test --locked` | 110,19 | 156/156 aprovados |
| Python `unittest` (`tests/test_*.py`) | 113,18 | 302/302 aprovados |
| `gitleaks dir --no-banner .` | 8,29 | Exit 0 (0 vazamentos) |
| `gitleaks git --no-banner .` | 5,14 | Exit 0 (0 vazamentos) |
| Playwright integral (`--retries=0`, Chromium desktop + WebKit iPhone) | 1281,17 | 226/226 aprovados (21,3 min) |

## Comparação factual com o Lote Accelerated 01 (valores medidos)

| Métrica medida | Lote Accelerated 01 | Lote Accelerated 02 |
| --- | ---: | ---: |
| Escopo principal | Ergonomia de navegação e filtros UI (7 itens) | Verificação canônica HIAC e reconciliação cruzada HIRP Python + WebCrypto (6 entregas) |
| Planejamento + implementação + verificação direcionada (s) | 321,30 | 782,92 |
| Feedback direcionado durante o lote (s) | 23,50 (Playwright 2/2) | 4,05 (Python 45/45) + 20,05 (Playwright 2/2) |
| Execuções da bateria integral local | 1 | 1 |
| `cargo test --locked` (s / testes) | 107,67 s (156/156) | 110,19 s (156/156) |
| Python `unittest` (s / testes) | 112,80 s (298/298) | 113,18 s (302/302, +4 novos) |
| Playwright integral `--retries=0` (s / testes) | 1248,70 s (224/224) | 1281,17 s (226/226, +2 novos) |
| Remediações após falha na bateria integral | 0 | 0 |
