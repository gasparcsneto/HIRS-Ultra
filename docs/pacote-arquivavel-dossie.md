# Pacote Arquivável Imprimível e Manifesto SHA-256 (HIAE)

## Finalidade
A fase **HIAE** entrega um manifesto arquivável determinístico (`hirs-ultra.evidence.archival-dossier-manifest/v1`), um pacote JSON verificável offline (`hirs-ultra.analysis.archival-dossier-bundle/v1`) e um relatório imprimível autocontido em HTML (tanto pela interface web quanto via CLI offline em Python 3 stdlib), consolidando os **13 domínios** (`HIAV`–`HIAC`) e as **12 tabelas SQLCipher** sem leitura de dados narrativos ou identificadores pessoais.

## Endpoint do servidor
- **Rota**: `GET /api/personal/evidence/archival-dossier-manifest` (somente leitura)
- **Consentimento**: exige consentimento ativo (`403 Forbidden` pré-consentimento e pós-revogação)
- **Reaproveitamento**: reutiliza diretamente `evidence_consolidated_dossier()` sem duplicação de lógica
- **Digests de componentes**:
  1. `consolidated_dossier_master` (`HICP`) — `master_sha256`
  2. `hicg_governance` (`HICG`) — `governance_sha256`
  3. `hisi_structural_integrity` (`HISI`) — `structural_integrity_sha256`
  4. `hiac_atlas_coverage` (`HIAC`) — `atlas_coverage_sha256`
- **Digest canônico do manifesto (`manifest_sha256`)**: calculado com SHA-256 sobre a serialização JSON compacta (`serde_json::to_vec`) do payload determinístico (excluindo `generated_at`), garantindo paridade byte a byte com o verificador offline em Python.

## Verificação offline e geração de relatório HTML (CLI Python stdlib)
```bash
python3 scripts/verify_consolidated_dossier.py hirs-pacote-arquivavel.json
python3 scripts/verify_consolidated_dossier.py hirs-pacote-arquivavel.json --json
python3 scripts/verify_consolidated_dossier.py hirs-pacote-arquivavel.json --html-report relatorio-arquivavel.html
```
- **Códigos de saída**: `0` (íntegro), `1` (divergência de `manifest_sha256`, `master_sha256`, `domain_sha256`, `component_digests` ou violação de privacidade), `2` (erro de uso, arquivo ou esquema).
- **Relatório HTML offline**: contém `<style>` inline com `@media print`, escapamento completo via `html.escape`, zero `<script>` e zero recursos externos (`http://`/`https://`).

## Garantias de privacidade e abstenção científica
- `personal_entries.narrative` e `personal_profile.alias` nunca são lidos nem expostos (`personal_entries_narrative_read: false`, `personal_profile_alias_read: false`).
- **Abstenção explícita**: o manifesto e o relatório arquivável certificam exclusivamente a integridade estrutural e criptográfica do snapshot local no momento da exportação; nunca representam escore psicométrico, validade, confiabilidade, ranking ou interpretação clínica.
