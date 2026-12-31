# Reconciliação Determinística de Proveniência e Verificação Offline HIAC (HIRP)

## Visão geral

O módulo **HIRP** adiciona duas capacidades científicas e estruturais totalmente offline, determinísticas e com **paridade byte a byte entre a CLI Python (biblioteca padrão) e o verificador WebCrypto no navegador**:

1. **Verificação canônica offline do Mapa de Cobertura Ontológica Atlas ↔ 12 domínios (HIAC)** (`hirs-ultra.analysis.atlas-coverage-verification/v1`), reproduzindo exatamente a serialização `serde_json::to_vec(&AtlasDomainCoverageHashPayload)` do servidor Rust e validando contagens internas de perspectivas, nós, vínculos, ponte de domínios e higiene de privacidade (`zero PII`).
2. **Integração de HIAC na cadeia de custódia criptográfica (HIAG/HIUA)** com `artifact_kind = "atlas_domain_coverage"` em `--batch-audit`, `--append-ledger`, `--verify-ledger` e na interface `#cadeia-custodia`.
3. **Motor determinístico de reconciliação cruzada entre artefatos** (`hirs-ultra.analysis.provenance-reconciliation/v1`), aceitando qualquer combinação de 2 ou mais artefatos (**HICP**, **HIAE**, **HIAB** JSON ou ZIP, **HIAT**, **HIAC** e **HIAG**).

## Princípios científicos e de privacidade

- **Estritamente descritivo:** verifica exclusivamente hashes SHA-256 canônicos, contagens inteiras de domínios/perspectivas/nós/vínculos e presença na cadeia de custódia.
- **Abstenção explícita de inferência:** nunca gera escore psicométrico, índice composto, confiabilidade, conversão normativa, tendência longitudinal, progressão clínica, ranking ou diagnóstico.
- **Zero PII:** confirma a exclusão estrutural de `personal_entries.narrative` e `personal_profile.alias` em todos os artefatos reconciliados.

## Âncoras criptográficas reconciliadas

| Âncora | Fontes cruzadas |
| --- | --- |
| `master_sha256` | HICP (`master_sha256`), HIAE (`master_sha256` e `component_digests[consolidated_dossier_master]`), HIAB e HIAT (`source_digests.master_sha256`) |
| `manifest_sha256` | HIAE (`manifest_sha256`), HIAB (`manifest.manifest_sha256`) e HIAT (`source_digests.manifest_sha256`) |
| `governance_sha256` | HICP (`domains[HICG].source_audit_sha256`), HIAE/HIAB (`component_digests[hicg_governance]`) e HIAT (`source_digests.governance_sha256`) |
| `structural_integrity_sha256` | HICP (`domains[HISI].source_audit_sha256`), HIAE/HIAB (`component_digests[hisi_structural_integrity]`) e HIAT (`source_digests.structural_integrity_sha256`) |
| `atlas_coverage_sha256` | HIAC (`atlas_coverage_sha256`), HICP (`domains[HIAC].source_audit_sha256`), HIAE/HIAB (`component_digests[hiac_atlas_coverage]`) e HIAT (`source_digests.atlas_coverage_sha256`) |
| `attestation_sha256` | HIAT (`integrity.attestation_sha256`) e HIAB (`compliance_attestation.integrity.attestation_sha256`) |

## Checagens estruturais e de cobertura

- `hiac_vs_hicp_counts`: confere igualdade exata de `(total_atlas_nodes, total_evidence_links)` entre HIAC e o domínio `HIAC` no HICP.
- `hiac_vs_hiat_ontology_invariant`: confere coerência entre `HIAC.summary.nodes_with_links > 0` e o estado do invariante `ontology_atlas_coverage` no HIAT (`atendido` vs `observacao_descritiva`).
- `multidomain_count_alignment`: confere alinhamento do total de domínios consolidados entre HICP, HIAE e HIAB.
- `custody_inclusion`: quando um ou mais livros-razão `HIAG` são fornecidos, verifica se o `canonical_sha256` de cada artefato reconciliado está registrado na cadeia.

## Contrato canônico `reconciliation_sha256`

Calculado com SHA-256 sobre JSON UTF-8 compacto com chaves ordenadas recursivamente (RFC 8785) sobre `schema`, `version`, `abstention_statement`, `private_fields_excluded`, `summary`, `artifacts`, `anchor_checks`, `coverage_checks` e `custody_inclusion`. Como todas as listas são ordenadas determinísticamente, a reconciliação é **independente da ordem dos arquivos de entrada**.

## Uso via CLI Python (stdlib)

```bash
# Verificar um mapa HIAC isoladamente e gerar relatório HTML autocontido
python3 scripts/verify_consolidated_dossier.py --verify-atlas-coverage hiac.json --json --html-report hiac.html

# Reconciliar 2+ artefatos (incluindo HIAB ZIP e livro-razão HIAG)
python3 scripts/verify_consolidated_dossier.py --reconcile-artifacts dossie.json manifesto.json pacote.zip atestado.json hiac.json cadeia.json --json --html-report reconciliacao.html
```
