# Auditoria de Integridade Estrutural, Proveniência Referencial e Coerência Temporal Cross-Domain (HISI)

## Escopo e Rigor Científico

A fase **HISI** introduz o endpoint somente leitura `GET /api/personal/evidence/structural-integrity-audit` (esquema `hirs-ultra.evidence.structural-integrity-audit/v1`) e a seção `#integridade-estrutural` em `#analise`.

Todas as verificações são estritamente **descritivas e técnicas** sobre a consistência interna do banco local SQLCipher:

- **Nenhuma inferência conjunta**: os resultados verificam exclusivamente invariantes referenciais, cronológicos, de versão de esquema e de isolamento de privacidade.
- **Nenhum índice composto**: não existem notas de saúde/qualidade, escores psicométricos, estimativas de confiabilidade, rankings ou diagnósticos.
- **Isolamento de texto privado**: as colunas `personal_profile.alias` e `personal_entries.narrative` nunca são consultadas nem serializadas (`personal_profile_alias_read: false`, `personal_entries_narrative_read: false`).
- **Controle de consentimento**: o endpoint exige consentimento pessoal ativo e retorna `403 Forbidden` antes do consentimento e após a revogação (`POST /api/personal/revoke`).

## Cobertura das 12 Tabelas SQLCipher

A auditoria cobre integralmente as 12 tabelas locais:

1. `consent_events`
2. `runs`
3. `digital_sources`
4. `personal_profile`
5. `personal_entries`
6. `research_sessions`
7. `professional_results`
8. `evidence_links`
9. `hmaa_plan`
10. `hmaa_events`
11. `hmaa_sessions`
12. `hmaa_drafts`

## Categorias de Verificação

- **`referential` (Proveniência referencial)**:
  - `ref_evidence_links_targets`: vínculos em `evidence_links` cujo par `(method, source_id)` existe na visão `hiie_sources`.
  - `ref_evidence_links_ontology_nodes`: pares `(node_id, node_version)` presentes na ontologia carregada.
  - `ref_runs_consent_events`: execuções em `runs` vinculadas a evento existente em `consent_events`.
  - `ref_hmaa_drafts_events`: rascunhos em `hmaa_drafts` com `start_id` presente em `hmaa_events`.
  - `ref_hmaa_sessions_plan`: sessões em `hmaa_sessions` vinculadas a plano existente em `hmaa_plan`.
  - `ref_hmaa_events_evidence_links`: eventos em `hmaa_events` com `evidence_id` apontando para `evidence_links`.
- **`temporal` (Coerência temporal)**:
  - `temp_inverted_timestamps`: detecção de pares cronologicamente invertidos (`closed_at < created_at` em `research_sessions`, `revoked_at < recorded_at` em `digital_sources`, `revoked_at < accepted_at` em `personal_profile`).
  - `temp_missing_timestamps`: presença de carimbos temporais não vazios nas 11 tabelas temporais.
  - `temp_observations_before_earliest_consent`: contagem factual de observações com carimbo anterior ao primeiro evento de consentimento registrado (sem inferência causal).
- **`schema_version` (Diversidade de versões de esquema)**:
  - `ver_consent_versions_diversity`: diversidade descritiva de versões de consentimento em `consent_events` e `personal_profile`.
  - `ver_activity_and_extractor_versions`: diversidade descritiva de versões em `personal_entries`, `digital_sources`, `runs`, `professional_results` e `hmaa_drafts`.
- **`privacy_hygiene` (Higiene de privacidade estrutural)**:
  - `priv_no_narrative_or_alias_queried`: garantia estrutural explícita de que `personal_profile.alias` e `personal_entries.narrative` não foram consultados.

## Hash Canônico e Exportação

O campo `structural_integrity_sha256` é calculado em SHA-256 sobre a serialização JSON canônica de todas as métricas, verificações e diversidade de versões, excluindo `generated_at`, garantindo determinismo entre leituras consecutivas do mesmo estado do banco. A interface permite filtrar por categoria, status e busca textual e exportar o recorte em JSON (`hirs-ultra.analysis.structural-integrity-audit/v1`) e CSV.

## Integração no Dossiê Consolidado, HIVC e HIVO

A auditoria **HISI** integra o Dossiê Consolidado (`GET /api/personal/evidence/consolidated-dossier`, `#dossie-consolidado`) como o **12º domínio** (`domain_key: "integridade-estrutural"`, `phase_code: "HISI"`), propagando `structural_integrity_sha256` em `source_audit_sha256` para o cálculo canônico de `domain_sha256` e `master_sha256`, com verificação criptográfica completa no servidor (**HIVC**) e no CLI offline em Python (**HIVO**).
