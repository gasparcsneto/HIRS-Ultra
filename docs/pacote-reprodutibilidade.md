# Pacote Portátil de Reprodutibilidade Científica (HIAB)

## Objetivo e Escopo Científico

A fase **HIAB** introduz o **Pacote Portátil de Reprodutibilidade Científica** (`hirs-ultra.analysis.reproducibility-bundle/v1`), um artefato JSON autocontido — e empacotável em ZIP determinístico offline — destinado exclusivamente à auditoria estrutural, rastreabilidade de proveniência e verificação criptográfica independente (SHA-256) do estado descritivo local do HIRS Ultra.

### Abstenção Científica Explícita e Zero PII
- **Estritamente descritivo:** contém apenas contagens de registros, metadados de esquemas, timestamps e digests SHA-256.
- **Abstenção de inferência conjunta ou clínica:** nunca calcula, estima ou implica escores psicométricos, índices compostos, confiabilidade/precisão, conversões normativas, tendências longitudinais, melhora/piora clínica, rankings ou diagnósticos.
- **Zero PII:** os campos privados `personal_entries.narrative` e `personal_profile.alias` nunca são lidos nem serializados no pacote, no manifesto, no dossiê ou nos relatórios HTML.

---

## Endpoint da API

- **Rota:** `GET /api/personal/evidence/reproducibility-bundle`
- **Autorização:** exige consentimento pessoal ativo; retorna `403 Forbidden` quando ausente ou revogado.
- **Construção atômica:** gera um único snapshot vivo do dossiê consolidado dos 14 domínios (HICP) e deriva o manifesto arquivável (HIAE) diretamente desse mesmo snapshot, garantindo 100% de coerência em `generated_at`, `master_sha256` e nos 13 `domain_sha256`.

---

## Contrato do Esquema (`hirs-ultra.analysis.reproducibility-bundle/v1`)

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `schema` | `string` | `"hirs-ultra.analysis.reproducibility-bundle/v1"` |
| `generated_at` | `string` | Timestamp UTC RFC3339 do snapshot |
| `scope_notice` | `string` | Declaração descritiva local e zero PII |
| `abstention_statement` | `string` | Declaração explícita de abstenção de inferência conjunta ou clínica |
| `manifest` | `object` | Payload completo do manifesto arquivável (HIAE) |
| `consolidated_dossier` | `object` | Payload completo do dossiê consolidado dos 14 domínios (HICP) |
| `schema_registry` | `array` | Catálogo determinístico dos 20 esquemas analíticos do HIRS Ultra (`schema_id`, `category`, `canonical_hash_field`, `pii_policy`, `description_pt`) |
| `integrity_cross_check` | `object` | Verificação cruzada (`manifest_matches_dossier_sha256`, `domain_count: 14` (ou `13` em pacotes legados, aceitos pela verificação cruzada), `table_count: 12`, `schema_registry_count: 20` (18/19 em pacotes legados), `private_fields_excluded`) |
| `integrity` | `object` | `{ hash_algorithm: "sha256", canonicalization: "rfc8785_sorted_keys_utf8", bundle_sha256, manifest_sha256, dossier_sha256 }` |
| `compliance_attestation` | `object` | **HIAR:** atestado descritivo de conformidade científica (HIAT, `hirs-ultra.analysis.compliance-attestation/v1`) embutido, com 7 invariantes factuais, `integrity.attestation_sha256` e 5 digests de origem. Ausente em pacotes legados (PR #59/#60), que continuam verificáveis |

### Contrato Canônico de `bundle_sha256`

O hash `integrity.bundle_sha256` é calculado sobre o objeto contendo exatamente os campos abaixo (8 campos em pacotes legados; 9 campos quando `compliance_attestation` está embutido), serializado em **UTF-8 compacto com chaves ordenadas recursivamente** (sem espaços em branco):

```json
{
  "abstention_statement": "...",
  "consolidated_dossier": { ... },
  "generated_at": "...",
  "integrity_cross_check": { ... },
  "manifest": { ... },
  "schema": "hirs-ultra.analysis.reproducibility-bundle/v1",
  "schema_registry": [ ... ],
  "scope_notice": "..."
}
```

### Integração HIAR — Atestado HIAT embutido

A fase **HIAR** embute o atestado descritivo de conformidade científica (HIAT) no pacote HIAB:

- O servidor deriva `compliance_attestation` do mesmo estado vivo usado para o dossiê, o manifesto e as auditorias HICG, HISI e HIAC; por isso os 5 digests em `compliance_attestation.source_digests` coincidem 1-a-1 com `consolidated_dossier.master_sha256`, `manifest.manifest_sha256` e os componentes `hicg_governance`, `hisi_structural_integrity` e `hiac_atlas_coverage` de `manifest.component_digests`.
- `compliance_attestation` participa do `bundle_sha256` canônico (payload de 9 campos, chaves ordenadas, UTF-8 compacto).
- `schema_registry` passa a listar `hirs-ultra.analysis.compliance-attestation/v1` (19º esquema, HIAR) e `hirs-ultra.analysis.custody-ledger/v1` (20º esquema, HIAL).
- O verificador CLI (`--verify-bundle`, `--verify-zip`) e o verificador WebCrypto da seção `#pacote-reprodutibilidade` conferem `attestation_sha256` e o cruzamento dos 5 digests de origem quando o atestado está presente; qualquer adulteração ou divergência reprova o pacote (exit `1`).
- **Compatibilidade retroativa:** pacotes e ZIPs legados sem `compliance_attestation` continuam válidos; o resultado informa `compliance_attestation_present: false`.
- `--batch-audit` acrescenta `compliance_attestation_metadata` ao livro-razão, fora do payload canônico, sem alterar `ledger_sha256`.
- O conteúdo permanece estritamente descritivo (contagens inteiras e SHA-256), com abstenção explícita de inferência conjunta ou clínica e sem leitura de `personal_entries.narrative` ou `personal_profile.alias`.

Essa serialização produz bytes idênticos em:
- **Rust:** `serde_json::to_value(&payload)` (que usa `BTreeMap`) seguido de `serde_json::to_vec(&value)`.
- **Python 3 stdlib:** `json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")`.
- **Navegador (WebCrypto):** ordenação recursiva de chaves + `JSON.stringify` + `crypto.subtle.digest("SHA-256", ...)`.

---

## Fluxo Offline via CLI Python (Apenas Biblioteca Padrão)

```bash
# 1. Verificar um pacote JSON HIAB e gerar relatório HTML imprimível offline
python3 scripts/verify_consolidated_dossier.py --verify-bundle hirs-pacote-reprodutibilidade.json --json --html-report relatorio-pacote.html

# 2. Exportar arquivo ZIP determinístico (recusa se o pacote estiver adulterado)
python3 scripts/verify_consolidated_dossier.py --export-zip hirs-pacote-reprodutibilidade.json hirs-pacote-reprodutibilidade.zip

# 3. Verificar o arquivo ZIP completo (entradas, SHA256SUMS.txt, bundle.json, manifest.json e consolidated_dossier.json)
python3 scripts/verify_consolidated_dossier.py --verify-zip hirs-pacote-reprodutibilidade.zip --json --html-report relatorio-zip.html
```

### Conteúdo do Arquivo ZIP Determinístico
Todas as entradas são gravadas em ordem alfabética com timestamp normalizado (`2026-01-01 00:00:00`) e compressão `ZIP_DEFLATED`:
- `README.txt` — instruções offline em português e aviso de abstenção científica
- `SHA256SUMS.txt` — somas SHA-256 padrão (`<sha256>  <arquivo>`) de todos os arquivos de conteúdo
- `bundle.json` — pacote HIAB completo
- `consolidated_dossier.json` — dossiê HICP embutido
- `manifest.json` — manifesto HIAE embutido
- `verification_report.html` — relatório HTML imprimível autocontido (zero `<script>`, zero links externos)
- `compliance_attestation.json` — **HIAR:** atestado HIAT embutido, exportado quando `bundle.json` o contém e coberto por `SHA256SUMS.txt`; `--verify-zip` confere seu SHA-256 e a consistência com `bundle.json` (ZIPs legados sem esse membro continuam válidos)

### Códigos de Saída
- `0` — integridade criptográfica, verificação cruzada e salvaguardas de privacidade válidas.
- `1` — falha de integridade, divergência de SHA-256 ou violação estrutural/privacidade.
- `2` — erro de uso, arquivo inexistente, ZIP inválido ou JSON malformado.
