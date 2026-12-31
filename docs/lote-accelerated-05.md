# Lote Accelerated 05 — Integração das Auditorias de Catálogos na Custódia HIAG, Reconciliação HIRP de 11 Artefatos, CLI Composta de Governança e Revisão Estratégica dos Lotes 01–05

Este documento registra o planejamento, a avaliação de risco, os itens deliberadamente omitidos e as medições reais de tempo do **Lote Accelerated 05**, executado sob o [Perfil Accelerated do HAES](perfil-accelerated-haes.md) a partir da base `main` em `76e1fa5a10b3a758847884a8d9212f463d6e3a0c`. Por se tratar do 5.º lote consecutivo, acompanha a [Revisão Estratégica Consolidada dos Lotes 01–05](revisao-estrategica-lotes-01-05.md).

## Princípios preservados

- **Dados estritamente sintéticos e catálogos versionados locais:** nenhuma consulta a rede externa, nenhuma referência, protocolo ou indicador fabricado.
- **Saídas estritamente descritivas:** contagens inteiras, estados estruturais observados, digests SHA-256 canônicos (RFC 8785) e proveniência cruzada, com abstenção explícita de inferência conceitual, conjunta ou clínica.
- **Zero exposição de PII:** `personal_entries.narrative` e `personal_profile.alias` permanecem estruturalmente excluídos de todas as auditorias, livros-razão de custódia, reconciliações e relatórios HTML/JSON.
- **Retrocompatibilidade total:** nenhum esquema existente foi alterado; foi introduzido apenas um novo esquema versionado (`hirs-ultra.analysis.catalog-governance-summary/v1`). As 3 novas checagens cruzadas de catálogos no motor HIRP são estritamente aditivas e emitidas apenas quando os artefatos de catálogo envolvidos estão presentes, preservando byte a byte todos os hashes de reconciliações anteriores de 5 e 8 artefatos. Autenticação, consentimento vivo, migrações SQLCipher, `Cargo.lock`, `AGENTS.md`, `docs/haes.md` e `docs/haes-retomada.md` permaneceram intactos.
- **CSP e responsividade:** zero `style=` inline na aplicação web (`style-src 'self'`) e layout validado em largura de 320 px sem estouro horizontal.

## Escopo implementado (6 entregas integradas)

| # | Entrega | Arquivos principais | Risco | Mitigação aplicada |
| --- | --- | --- | --- | --- |
| 1 | Compatibilidade retroativa de higiene de privacidade em `verify_catalog_audit` / `verifyCatalogAuditOffline` para `ontology-integrity-audit/v1` (gerado no Lote 03 sem `private_fields_excluded`), somada a varredura recursiva que rejeita qualquer chave `personal_entries.narrative` ou `personal_profile.alias` | `scripts/verify_consolidated_dossier.py`, `web/src/evidence-integration.tsx` | Baixo | Testes unitários Python validando tanto o relatório vivo da ontologia quanto a rejeição imediata de chave PII injetada |
| 2 | Integração das 3 auditorias determinísticas de catálogos (`ontology_integrity_audit`, `scientific_reference_audit`, `protocol_indicator_audit`) na Cadeia de Custódia Criptográfica HIAG/HIUA (`--batch-audit`, `--append-ledger`, `--verify-ledger`, `buildCustodyLedgerOffline`, `appendCustodyLedgerOffline`) | `scripts/verify_consolidated_dossier.py`, `web/src/evidence-integration.tsx` | Baixo | Extensão puramente aditiva de `CustodyArtifactKind` com paridade byte a byte de `canonical_sha256`, `entry_sha256` e `ledger_sha256` |
| 3 | Expansão aditiva do motor de reconciliação HIRP de 8 para 11 tipos de artefato com 3 checagens cruzadas determinísticas (`ontology_vs_protocol_audit_counts`, `ontology_vs_reference_audit_sources`, `ontology_audit_vs_hiac_nodes`) e verificação automática de inclusão na custódia HIAG, com paridade byte a byte CLI Python ↔ WebCrypto | `scripts/verify_consolidated_dossier.py`, `web/src/evidence-integration.tsx` | Médio | Checagens emitidas somente quando presentes; paridade exata de `reconciliation_sha256` verificada em E2E (Chromium + WebKit) e testes unitários de divergência |
| 4 | CLI composta offline de governança de catálogos (`scripts/audit_catalog_governance.py`, esquema `hirs-ultra.analysis.catalog-governance-summary/v1`): executa os 3 auditores, gera a cadeia HIAG, reconcilia via HIRP, emite `summary_sha256` canônico, relatório HTML autocontido (`--html-report`) e materialização completa (`--write-bundle-dir`) | `scripts/audit_catalog_governance.py` | Baixo | 100% biblioteca padrão Python, determinismo validado em execuções repetidas e HTML sem recursos externos |
| 5 | Integração na interface web: anexação em 1 clique da auditoria de catálogo verificada em `#auditoria-catalogos` para a cadeia `#cadeia-custodia`, 3 novos filtros descritivos por tipo na cadeia e atualização de `#reconciliacao-proveniencia` para 11 artefatos | `web/src/analysis.tsx` | Baixo | Zero `style=` inline; E2E valida anexação, filtro, paridade WebCrypto e viewport 320 px |
| 6 | Atualização de `scripts/testes_afetados.py`, 7 novos testes unitários Python, 2 novos testes E2E Playwright e [Revisão Estratégica dos Lotes 01–05](revisao-estrategica-lotes-01-05.md) | `scripts/testes_afetados.py`, `tests/test_audit_catalog_governance.py`, `tests/test_testes_afetados.py`, `web/e2e/phase0.spec.ts`, `docs/revisao-estrategica-lotes-01-05.md` | Baixo | Bateria integral única 100% verde sem remediações |

## Itens deliberadamente omitidos deste lote

- **Curadoria instrumental, revisão humana de itens IPIP, fusão manual de referências com mesmo DOI normalizado e decisões editoriais/licenciamento** (`HUMAN_ACTION_REQUIRED.md`, `docs/revisao-humana-ipip.md`): exigem revisão humana especializada e decisão profissional.
- **Pilotos empíricos com dados reais, consultas a APIs bibliográficas externas ou calibrações normativas:** fora do escopo autônomo com dados sintéticos e offline.
- **Alterações em autenticação, consentimento vivo, criptografia SQLCipher, migrações de banco ou workflows de CI:** desnecessárias para a integração offline de custódia e reconciliação de catálogos.

## Medições reais de tempo (Lote Accelerated 05)

Todas as medições abaixo são valores reais de relógio (`wall-clock`) observados no computador do agente em 31 de dezembro de 2026 (America/Sao_Paulo, UTC-3).

| Etapa | Tempo real medido (s) | Resultado |
| --- | ---: | --- |
| Planejamento, leitura seletiva, implementação das 6 entregas, escrita dos testes e verificações direcionadas (`scripts/testes_afetados.py` + 73/73 Python direcionados em 4,95 s + `vite build` 11,02 s + 2/2 Playwright direcionados em 9,90 s) | 592,02 | Aprovado |
| **Bateria integral única ao fim do lote** | | |
| `git diff --check` | 0,33 | Exit 0 |
| `npx tsc --noEmit` | 8,47 | Exit 0 |
| `npm run build` (Vite) | 10,87 | Exit 0 |
| `cargo fmt --check` | 1,76 | Exit 0 |
| `cargo clippy --all-targets -- -D warnings` | 0,71 | Exit 0 |
| `cargo build --locked` | 0,38 | Exit 0 |
| `cargo test --locked` | 114,05 | 156/156 aprovados |
| Python `unittest` (`tests/test_*.py`) | 116,73 | 323/323 aprovados (+7 novos) |
| `gitleaks dir --no-banner .` | 8,55 | Exit 0 (0 vazamentos) |
| `gitleaks git --no-banner .` | 5,35 | Exit 0 (0 vazamentos) |
| Playwright integral (`--retries=0`, dual-port 3419+3420, 2 workers, Chromium desktop + WebKit iPhone) | **708,36** | **232/232 aprovados (11,8 min, +2 novos)** |

### Indicadores do perfil Accelerated neste lote

- **Entregas concluídas no lote:** 6
- **Execuções da bateria integral local:** 1
- **Remediações após falha na bateria integral:** 0
- **Regressões ou testes removidos:** 0 (Python: 316 → 323; Playwright: 230 → 232; Rust: 156 mantidos)
