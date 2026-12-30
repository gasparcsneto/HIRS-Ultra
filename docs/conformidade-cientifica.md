# Atestado Descritivo de Conformidade Científica (HIAT)

A fase **HIAT** adiciona ao HIRS Ultra um atestado estrutural e criptográfico local (`hirs-ultra.analysis.compliance-attestation/v1`) gerado de forma atômica a partir do banco SQLCipher ativo, verificável offline via WebCrypto no navegador ou via CLI Python (stdlib pura, zero dependências externas).

## Limite científico e abstenção explícita

- **Estritamente descritivo:** registra apenas contagens inteiras observadas, estados factuais de verificação estrutural (`atendido`, `pendente`, `observacao_descritiva`) e digests SHA-256 canônicos.
- **Sem escores ou notas:** nunca calcula percentual de conformidade, nota global, escore psicométrico, confiabilidade, conversão normativa, tendência longitudinal, ranking ou diagnóstico clínico.
- **Zero PII:** exclui estruturalmente `personal_entries.narrative` e `personal_profile.alias` de qualquer leitura, resumo, exportação JSON/HTML ou digest.
- **Consentimento obrigatório:** `GET /api/personal/evidence/compliance-attestation` retorna `403 Forbidden` antes do consentimento ou após revogação.

## Os 7 invariantes descritivos

| # | `invariant_id` | Obrigatório | O que verifica |
|---|---|---|---|
| 1 | `consent_governance_active` | Sim | Presença de consentimento ativo, eventos revogados e versões distintas de protocolo/consentimento |
| 2 | `zero_pii_exposure_contract` | Sim | Exclusão estrutural de `personal_entries.narrative` e `personal_profile.alias` em todos os módulos auditados |
| 3 | `structural_referential_integrity` | Sim | Zero vínculos de evidência órfãos, 12 tabelas SQLCipher auditadas e zero achados estruturais |
| 4 | `ontology_atlas_coverage` | Não (observação empírica) | Elementos do Atlas com/sem vínculos de evidência (`atendido` se > 0, caso contrário `observacao_descritiva`) |
| 5 | `multidomain_cryptographic_completeness` | Sim | 14 domínios HICP (ou 13 em artefatos legados), 4 digests de componentes HIAE e correspondência exata `manifest.master_sha256 == dossier.master_sha256` |
| 6 | `non_inferential_abstention_present` | Sim | Presença de declarações explícitas de abstenção descritiva nos módulos HICP, HIAE, HICG, HISI, HIAC e HIAT |
| 7 | `reproducibility_offline_verifiable` | Sim | Presença dos 5 digests SHA-256 canônicos de origem e compatibilidade com verificação offline `--verify-attestation` |

## Contrato canônico `attestation_sha256`

O hash `integrity.attestation_sha256` é calculado com SHA-256 sobre JSON UTF-8 compacto com chaves ordenadas recursivamente (RFC 8785 / `serde_json::Value` BTreeMap em Rust, `json.dumps(..., sort_keys=True, separators=(",", ":"), ensure_ascii=False)` em Python e `sortJsonKeysDeep` + WebCrypto no navegador) contendo exatamente os 9 campos:

`schema`, `version`, `generated_at`, `scope_notice`, `abstention_statement`, `source_digests`, `summary`, `invariants`, `private_fields_excluded`.

## Verificação offline via CLI Python (stdlib)

```bash
# Verificar um atestado exportado e gerar relatório HTML imprimível autocontido
python3 scripts/verify_consolidated_dossier.py \
  --verify-attestation hirs-atestado-conformidade.json \
  --json \
  --html-report relatorio-conformidade.html

# Incluir o atestado diretamente em uma cadeia de custódia em lote (HIAG)
python3 scripts/verify_consolidated_dossier.py \
  --batch-audit dossie.json manifesto.json pacote.json hirs-atestado-conformidade.json \
  --json
```

Códigos de saída da CLI:
- `0`: atestado íntegro (`attestation_sha256`, resumo, 7 invariantes, digests de origem e exclusão de PII válidos).
- `1`: hash adulterado, contagem do resumo divergente ou violação estrutural.
- `2`: erro de uso, arquivo inexistente, JSON malformado ou esquema inválido.

## Interface (`#conformidade-cientifica` em `#analise`)

A seção **Conformidade científica (HIAT)** exibe o banner de abstenção, KPIs de digests e contagens, barra SVG descritiva dos 7 invariantes, tabela completa do checklist, exportação local em JSON e HTML imprimível (zero `<script>`), verificador local WebCrypto (sem envio ao servidor) e suporte nativo ao encadeamento de atestados em `#cadeia-custodia`.

## HIAT como 14º domínio do dossiê consolidado

O atestado HIAT integra o dossiê consolidado HICP como 14º domínio (`domain_key: "conformidade-cientifica"`). Como o atestado referencia o `master_sha256` do dossiê, o domínio não embute `attestation_sha256`: seu `source_audit_sha256` é o SHA-256 da projeção descritiva não circular dos estados e contagens dos 7 invariantes, calculada a partir das fontes não HIAT (dossiê de 13 domínios, manifesto HIAE, HICG, HISI e HIAC) e projetada para a visão de 14 domínios. Detalhes em `docs/verificacao-dossie-consolidado.md`.
