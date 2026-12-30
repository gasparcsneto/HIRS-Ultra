# Cadeia de Custódia Criptográfica & Auditoria em Lote (HIAG)

A fase **HIAG** introduz um **livro-razão criptográfico encadeado por SHA-256** (`hirs-ultra.analysis.custody-ledger/v1`) para auditoria em lote e proveniência offline de artefatos do HIRS Ultra, com paridade byte a byte entre a CLI Python (biblioteca padrão) e o verificador WebCrypto do navegador (`#cadeia-custodia` em `#analise`).

---

## Princípios Científicos e de Privacidade

- **Estritamente descritivo:** registra exclusivamente hashes criptográficos SHA-256, nomes de artefatos, esquemas declarados, timestamps `generated_at` e status de verificação estrutural.
- **Abstenção científica explícita:** mantém abstenção total de inferência conjunta entre métodos e nunca representa escore composto, tendência, progressão clínica, melhora/piora, confiabilidade, ranking ou diagnóstico.
- **Zero PII e local-first:** nenhum campo privado (`personal_entries.narrative`, `personal_profile.alias`) é lido ou exportado; toda verificação no navegador ocorre via `crypto.subtle.digest('SHA-256')` sem envio de arquivos ao servidor.

---

## Contrato do Esquema (`hirs-ultra.analysis.custody-ledger/v1`)

1. **Artefatos aceitos (em qualquer combinação):**
   - Dossiê consolidado **HICP** (`hirs-ultra.evidence.consolidated-dossier/v1`, `hirs-ultra.analysis.consolidated-dossier/v1`, `hirs-ultra.analysis.consolidated-dossier-snapshot/v1`)
   - Manifesto arquivável **HIAE** (`hirs-ultra.evidence.archival-dossier-manifest/v1`, `hirs-ultra.analysis.archival-dossier-bundle/v1`)
   - Pacote portátil de reprodutibilidade **HIAB** JSON (`hirs-ultra.analysis.reproducibility-bundle/v1`)
   - Arquivo **HIAB ZIP** determinístico (`.zip`, suportado pela CLI offline `--batch-audit`)

2. **Ordenação determinística:**
   - As entradas são ordenadas lexicograficamente por `(generated_at || "", input_index)` para que execuções repetidas produzam exatamente o mesmo encadeamento.

3. **Encadeamento criptográfico (SHA-256 canônico RFC 8785 / chaves ordenadas UTF-8):**
   - **Gênesis:** `prev_entry_sha256 = "0".repeat(64)` (64 zeros) para `sequence_index = 1`.
   - **`entry_sha256`:** calculado sobre o JSON compacto UTF-8 com chaves ordenadas recursivamente contendo:
     `{ sequence_index, artifact_label, artifact_kind, detected_schema, generated_at, canonical_sha256, valid, prev_entry_sha256 }`.
     *(O campo `raw_file_sha256` é mantido apenas como metadado local e excluído do hash canônico para garantir paridade exata entre CLI Python e navegador WebCrypto independentemente de formatação/espaços do JSON.)*
   - **`ledger_sha256`:** calculado com a mesma serialização canônica sobre `{ schema, version, abstention_statement, summary, entries }` (com a projeção canônica de cada entrada incluindo `prev_entry_sha256` e `entry_sha256`).

---

## Fluxo Offline via CLI Python (Apenas Biblioteca Padrão)

```bash
# 1. Auditar em lote múltiplos artefatos (HICP, HIAE, HIAB JSON e HIAB ZIP) e gerar livro-razão + relatório HTML imprimível
python3 scripts/verify_consolidated_dossier.py \
  --batch-audit dossie.json manifesto.json pacote.json pacote.zip \
  --json --html-report cadeia-custodia.html > hirs-cadeia-custodia.json

# 2. Verificar offline um livro-razão previamente exportado (pela CLI ou pelo navegador)
python3 scripts/verify_consolidated_dossier.py \
  --verify-ledger hirs-cadeia-custodia.json \
  --json --html-report verificacao-livro-razao.html
```

### Códigos de Saída
- `0` — encadeamento íntegro, `ledger_sha256` válido e todos os artefatos aprovados.
- `1` — divergência de hash, elo `prev_entry_sha256` quebrado, contagem inconsistente ou ao menos um artefato inválido/adulterado.
- `2` — erro de uso, arquivo inexistente, JSON malformado ou esquema incompatível.

---

## Livro-Razão Vivo e Continuidade Incremental (HIAL)

A fase **HIAL** estende o contrato `hirs-ultra.analysis.custody-ledger/v1` mantendo 100% de retrocompatibilidade:

1. **Endpoint vivo no servidor (`GET /api/personal/evidence/custody-ledger`):**
   - Exige consentimento pessoal ativo (`403 Forbidden` quando ausente ou revogado) e mantém exclusão estrutural de `personal_entries.narrative` e `personal_profile.alias`.
   - Gera atomicamente um livro-razão gênesis de 4 entradas canônicas a partir do mesmo snapshot SQLCipher: `consolidated_dossier` (HICP) → `archival_manifest` (HIAE) → `reproducibility_bundle` (HIAB) → `compliance_attestation` (HIAT), com paridade byte a byte com `--verify-ledger` e WebCrypto.
2. **Extensão incremental offline (`--append-ledger` na CLI e painel HIAL em `#cadeia-custodia`):**
   - Verifica primeiro o livro-razão base (`verify_custody_ledger`); aborta com código de saída `1` (CLI) ou alerta bloqueante (navegador) se a cadeia base estiver adulterada.
   - Preserva gênesis e todos os `entry_sha256` anteriores intactos, anexa 1 ou mais novos artefatos encadeados à cauda anterior e recalcula `summary` e `ledger_sha256`.

```bash
python3 scripts/verify_consolidated_dossier.py \
  --append-ledger hirs-livro-razao-vivo.json novo-dossie.json novo-atestado.json \
  --json --html-report cadeia-estendida.html
```
