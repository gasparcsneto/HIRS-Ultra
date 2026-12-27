# Verificador Offline Independente e Comparação Snapshot-vs-Snapshot do Dossiê Consolidado (HIVO)

## Escopo

A fase **HIVO** (*Verificador Offline Independente e Comparação Snapshot-vs-Snapshot do Dossiê Consolidado*) complementa a verificação no servidor (**HIVC**) com duas capacidades estritamente descritivas e reproduzíveis sem dependência do servidor ativo:

1. **CLI offline independente em Python 3 (`scripts/verify_consolidated_dossier.py`)**: utiliza exclusivamente a biblioteca padrão do Python 3 (zero dependências externas) para recalcular deterministicamente todos os `domain_sha256` e o `master_sha256` de qualquer snapshot exportado do dossiê consolidado (tanto o payload direto da API `hirs-ultra.evidence.consolidated-dossier/v1` quanto o pacote exportado pela interface `hirs-ultra.analysis.consolidated-dossier/v1`), bem como comparar dois snapshots (`--diff`) totalmente offline.
2. **Comparação local Snapshot A vs Snapshot B na interface (`#dossie-verificacao-offline`)**: painel expansível dentro de `#dossie-verificacao` que exibe os comandos exatos do verificador CLI (com cópia rápida) e permite comparar dois snapshots JSON localmente no navegador (deltas descritivos por domínio, por tabela SQLCipher e na higiene referencial, sem nenhuma escrita no banco e sem exposição de conteúdo privado).

## Especificação Canônica de Hashing SHA-256 (Paridade Rust ↔ Python)

O verificador Python reproduz byte a byte a serialização `serde_json::to_vec` do servidor Rust (`server/src/storage/evidence.rs`):

- JSON compacto em UTF-8 sem espaços (`separators=(",", ":")`) e sem escape ASCII (`ensure_ascii=False`), preservando exatamente a ordem dos campos das structs Rust.
- **`domain_sha256`** (`ConsolidatedDomainHashPayload`, na ordem exata): `domain_key`, `phase_code`, `label`, `section_anchor`, `tables`, `record_count`, `evidence_link_count`, `revoked_or_inactive_count`, `earliest_recorded_at`, `latest_recorded_at`, `has_records`, `redacted_fields`, `source_audit_sha256` (sempre serializado como `null` quando ausente).
- **`master_sha256`** (`ConsolidatedMasterHashPayload`, na ordem exata): `schema` (sempre `"hirs-ultra.evidence.consolidated-dossier/v1"`), `domains` (lista de `{domain_key, domain_sha256}` usando os hashes recalculados), `table_counts` (lista de `{table_name, row_count}`) e `integrity_hygiene` (`active_consent_events`, `revoked_consent_events`, `evidence_links_total`, `orphan_evidence_links_count`, `personal_entries_narrative_exposed`, `personal_profile_alias_exposed`).
- A paridade exata entre Rust e Python é verificada continuamente por um vetor canônico compartilhado entre `server/src/storage/evidence.rs` (`consolidated_dossier_canonical_hash_vector_matches_python_verifier`) e `tests/test_verify_consolidated_dossier.py`.

## Uso do CLI Offline

```bash
# Verificar integridade criptográfica e privacidade de um snapshot exportado
python3 scripts/verify_consolidated_dossier.py dossie.json

# Saída estruturada em JSON (hirs-ultra.cli.consolidated-dossier-verification/v1)
python3 scripts/verify_consolidated_dossier.py dossie.json --json

# Comparar dois snapshots exportados completamente offline (deltas B - A)
python3 scripts/verify_consolidated_dossier.py snapshot_a.json --diff snapshot_b.json
python3 scripts/verify_consolidated_dossier.py snapshot_a.json --diff snapshot_b.json --json
```

### Códigos de saída determinísticos

| Código | Significado |
|---:|---|
| `0` | Integridade SHA-256 e salvaguardas de privacidade válidas (em `--diff`, ambos os snapshots válidos). |
| `1` | Adulteração ou divergência de `domain_sha256`/`master_sha256`, chave duplicada ou violação de privacidade (`narrative`/`alias` expostos). |
| `2` | Erro de uso, arquivo inacessível, JSON malformado ou esquema/campos inválidos. |

## Salvaguardas de Privacidade e Abstenção Científica

- **Zero exposição de PII**: o verificador nunca lê nem emite `personal_entries.narrative` ou `personal_profile.alias`, e falha explicitamente com código `1` se qualquer flag de exposição estiver `true`.
- **Abstenção explícita de inferência conjunta**: hashes SHA-256 e deltas quantitativos (`B - A`) atestam exclusivamente integridade estrutural e contagens descritivas entre dois estados exportados — nunca escore composto, índice global, confiabilidade, validade, ranking ou diagnóstico.
