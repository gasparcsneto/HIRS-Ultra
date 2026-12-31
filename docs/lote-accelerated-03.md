# Lote Accelerated 03 — Verificação Canônica Offline HICG e HISI, Reconciliação Integral de 8 Artefatos (HIRP) e Auditoria Estrutural/Deduplicação da Ontologia

Este documento registra o planejamento, a avaliação de risco, os itens deliberadamente omitidos, as medições reais de tempo e a comparação factual com os [Lote Accelerated 01](lote-accelerated-01.md) e [Lote Accelerated 02](lote-accelerated-02.md), executados sob o [Perfil Accelerated do HAES](perfil-accelerated-haes.md) a partir da base `main` em `58b2a9e58ddbf7b0877490fd54ed0c83273ff312`.

## Princípios preservados

- **Dados estritamente sintéticos** e **saídas estritamente descritivas** (contagens inteiras, estados observados, integridade referencial de grafo versionado, digests SHA-256 canônicos e proveniência estruturada), com abstenção explícita de inferência conceitual, conjunta ou clínica.
- **Zero exposição de PII:** `personal_entries.narrative` e `personal_profile.alias` permanecem estruturalmente excluídos de todas as verificações, cadeias de custódia, reconciliações e relatórios HTML/JSON.
- **Retrocompatibilidade total:** nenhum esquema existente foi alterado; foram introduzidos três esquemas versionados novos (`hirs-ultra.analysis.consent-governance-verification/v1`, `hirs-ultra.analysis.structural-integrity-verification/v1` e `hirs-ultra.analysis.ontology-integrity-audit/v1`). As 4 novas checagens cruzadas HICG/HISI no motor HIRP são emitidas somente quando HICG ou HISI estão presentes no conjunto, preservando byte a byte os digests de reconciliações anteriores. Autenticação, consentimento, migrações SQLCipher, `Cargo.lock`, `AGENTS.md`, `docs/haes.md` e `docs/haes-retomada.md` permanecem intactos.
- **CSP e responsividade:** zero `style=` inline na aplicação web (`style-src 'self'`) e layout validado em largura de 320 px sem estouro horizontal.

## Escopo do lote (6 entregas científicas e estruturais integradas)

| # | Entrega | Arquivos principais | Risco | Mitigação aplicada |
| --- | --- | --- | --- | --- |
| 1 | Verificação canônica offline de HICG (`hirs-ultra.evidence.consent-governance-audit/v1` → `hirs-ultra.analysis.consent-governance-verification/v1`) reproduzindo byte a byte `serde_json::to_vec(&ConsentGovernanceHashPayload)` do servidor Rust, com checagem de contagens de eventos/escopos/versões, higiene zero-PII e relatório HTML autocontido (`--verify-consent-governance`) | `scripts/verify_consolidated_dossier.py`, `web/src/evidence-integration.tsx` | Médio | Paridade comprovada contra o endpoint vivo do servidor Rust em E2E (Chromium + WebKit) e testes unitários Python para hash válido, adulterado e violação de PII |
| 2 | Verificação canônica offline de HISI (`hirs-ultra.evidence.structural-integrity-audit/v1` → `hirs-ultra.analysis.structural-integrity-verification/v1`) reproduzindo byte a byte `serde_json::to_vec(&StructuralIntegrityHashPayload)` do servidor Rust, com checagem de tabelas, checagens, achados, higiene zero-PII e relatório HTML autocontido (`--verify-structural-integrity`) | `scripts/verify_consolidated_dossier.py`, `web/src/evidence-integration.tsx` | Médio | Paridade comprovada contra o endpoint vivo do servidor Rust em E2E (Chromium + WebKit) e testes unitários Python para hash válido, contagem divergente e violação de PII |
| 3 | Suporte a HICG (`consent_governance_audit`) e HISI (`structural_integrity_audit`) na cadeia de custódia criptográfica HIAG/HIUA (`--batch-audit`, `--append-ledger`, `--verify-ledger`, `buildCustodyLedgerOffline`, botões de 1 clique e filtros descritivos em `#cadeia-custodia`) | `scripts/verify_consolidated_dossier.py`, `web/src/evidence-integration.tsx`, `web/src/analysis.tsx` | Baixo | Extensão puramente aditiva de `CustodyArtifactKind`, fechando 100% das auditorias-fonte (`HIAC`, `HICG`, `HISI`) na cadeia |
| 4 | Expansão retrocompatível do motor HIRP (`--reconcile-artifacts`, `reconcileArtifactsOffline` e kit vivo de 8 artefatos em `#reconciliacao-proveniencia`: HICP + HIAE + HIAB + HIAT + HIAC + HICG + HISI + HIAG) com reconciliação direta de `governance_sha256` e `structural_integrity_sha256` e 4 novas checagens cruzadas (`hicg_vs_hicp_counts`, `hicg_vs_hiat_consent_invariant`, `hisi_vs_hicp_counts`, `hisi_vs_hiat_structural_invariant`) | `scripts/verify_consolidated_dossier.py`, `web/src/evidence-integration.tsx`, `web/src/analysis.tsx` | Médio | Checagens HICG/HISI condicionais à presença dos artefatos; teste E2E comprovando paridade byte a byte de `reconciliation_sha256` entre CLI Python e navegador WebCrypto |
| 5 | Novo auditor determinístico de integridade estrutural e deduplicação da ontologia e catálogos (`scripts/audit_ontology_integrity.py`, esquema `hirs-ultra.analysis.ontology-integrity-audit/v1`, digest RFC 8785 e relatório HTML autocontido) cobrindo nós versionados `(id, version)`, relações versionadas, colisões lexicais normalizadas, `ontology-scientific-classes.json` e `ontology-observation-guides.json`, registrado em `scripts/testes_afetados.py` | `scripts/audit_ontology_integrity.py`, `tests/test_ontology_integrity.py`, `scripts/testes_afetados.py` | Baixo | Validado contra o catálogo real (`0.200.0`: 4.559 nós únicos, 4.567 entradas versionadas, 4.883 relações, 2.024 indicadores, 0 erros estruturais) e contra cenários sintéticos com erros injetados |
| 6 | Cobertura automatizada (+7 testes Python: 3 em `test_ontology_integrity.py` e 4 em `TestHICGHISICanonicalVerificationAndFullHIRP`; +2 testes E2E Playwright em Chromium desktop e WebKit iPhone) e documentação técnica em português | `tests/test_ontology_integrity.py`, `tests/test_verify_consolidated_dossier.py`, `web/e2e/phase0.spec.ts`, `docs/reconciliacao-proveniencia.md`, `docs/auditoria-integridade-ontologia.md`, `docs/lote-accelerated-03.md` | Baixo | Bateria integral única executada com `--retries=0` e zero testes removidos |

## Itens deliberadamente omitidos deste lote

- **Curadoria instrumental, revisão humana de itens IPIP, equivalência conceitual/fusão manual de nós ontológicos e decisões editoriais/licenciamento** (`HUMAN_ACTION_REQUIRED.md`, `docs/revisao-humana-ipip.md`): exigem revisão humana especializada e decisão profissional.
- **Pilotos empíricos com dados reais, calibrações normativas externas ou referências bibliográficas não verificáveis:** fora do escopo autônomo com dados sintéticos.
- **Alterações em autenticação, consentimento vivo, criptografia SQLCipher, migrações de banco ou workflows de CI:** desnecessárias para verificação offline, reconciliação cruzada e auditoria estática de catálogos.

## Medições reais de tempo e verificação

Todas as medições abaixo são valores reais de relógio (`wall-clock`) observados no computador do agente em 31 de dezembro de 2026 (America/Sao_Paulo, UTC-3).

| Etapa | Tempo medido (s) | Resultado |
| --- | ---: | --- |
| Planejamento, leitura seletiva, implementação das 6 entregas, escrita dos testes unitários e E2E e verificações direcionadas (`scripts/testes_afetados.py` + `unittest` direcionado 68/68 + `tsc` + `vite build` + `cargo build` + Playwright direcionado 4/4) | 1195,97 | Aprovado |
| — Verificação direcionada durante o lote: `scripts/testes_afetados.py` | modo `parcial` (`python`, `playwright`) | Sem gatilho de caminho crítico |
| — Verificação direcionada durante o lote: Python (`test_verify_consolidated_dossier`, `test_ontology_integrity`, `test_testes_afetados`, 68 testes) | 4,26 | 68/68 aprovados |
| — Verificação direcionada durante o lote: Playwright filtrado (`Lote Accelerated 0[23]`, 4 testes) | 31,59 | 4/4 aprovados (0 falhas) |
| **Bateria integral única ao fim do lote** | | |
| `git diff --check` | 0,02 | Exit 0 |
| `npx tsc --noEmit` | 7,88 | Exit 0 |
| `npm run build` (Vite) | 10,00 | Exit 0 |
| `cargo fmt --check` | 0,67 | Exit 0 |
| `cargo clippy --all-targets -- -D warnings` | 0,21 | Exit 0 |
| `cargo build --locked` | 0,15 | Exit 0 |
| `cargo test --locked` | 103,44 | 156/156 aprovados |
| Python `unittest` (`tests/test_*.py`) | 111,57 | 309/309 aprovados |
| `gitleaks dir --no-banner .` | 7,86 | Exit 0 (0 vazamentos) |
| `gitleaks git --no-banner .` | 4,91 | Exit 0 (0 vazamentos) |
| Playwright integral (`--retries=0`, Chromium desktop + WebKit iPhone) | 1282,38 | 228/228 aprovados (21,4 min) |

## Comparação factual com os Lotes Accelerated 01 e 02 (valores medidos)

| Métrica medida | Lote Accelerated 01 | Lote Accelerated 02 | Lote Accelerated 03 |
| --- | ---: | ---: | ---: |
| Escopo principal | Ergonomia de navegação e filtros UI (7 itens) | Verificação canônica HIAC e reconciliação HIRP Python + WebCrypto (6 entregas) | Verificação canônica HICG + HISI, HIRP 8 artefatos e auditoria/deduplicação da ontologia (6 entregas) |
| Planejamento + implementação + verificação direcionada (s) | 321,30 | 782,92 | 1195,97 |
| Feedback direcionado durante o lote (s) | 23,50 (Playwright 2/2) | 4,05 (Python 45/45) + 20,05 (Playwright 2/2) | 4,26 (Python 68/68) + 31,59 (Playwright 4/4) |
| Execuções da bateria integral local | 1 | 1 | 1 |
| `cargo test --locked` (s / testes) | 107,67 s (156/156) | 110,19 s (156/156) | 103,44 s (156/156) |
| Python `unittest` (s / testes) | 112,80 s (298/298) | 113,18 s (302/302, +4) | 111,57 s (309/309, +7) |
| Playwright integral `--retries=0` (s / testes) | 1248,70 s (224/224) | 1281,17 s (226/226, +2) | 1282,38 s (228/228, +2) |
| Remediações após falha na bateria integral | 0 | 0 | 0 |
