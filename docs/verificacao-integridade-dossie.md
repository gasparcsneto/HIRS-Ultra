# Verificação Criptográfica e Comparação Estrutural de Snapshots do Dossiê Consolidado (HIVC)

## Escopo

A fase **HIVC** (*Verificação Criptográfica Reprodutível e Comparação Estrutural de Snapshots do Dossiê Consolidado*) introduz o endpoint somente leitura `POST /api/personal/evidence/consolidated-dossier/verify` e o painel interativo `#dossie-verificacao` dentro de `#analise?secao=dossie-consolidado`.

O objetivo é permitir que o pesquisador:
1. **Recalcule deterministicamente** o `domain_sha256` de cada domínio e o `master_sha256` canônico de qualquer dossiê consolidado exportado (tanto o payload direto da API `hirs-ultra.evidence.consolidated-dossier/v1` quanto o pacote JSON exportado pela interface `hirs-ultra.analysis.consolidated-dossier/v1`), detectando qualquer adulteração, omissão ou duplicidade.
2. **Compare estruturalmente** um snapshot anterior contra o estado atual do banco SQLCipher local, obtendo apenas diferenças descritivas de contagens por domínio, pelas 12 tabelas SQLCipher e pela higiene referencial.

## Contrato da API (`hirs-ultra.evidence.consolidated-dossier-verification/v1`)

- **Endpoint**: `POST /api/personal/evidence/consolidated-dossier/verify` (limite de corpo de 64 KiB; somente leitura, nunca grava nem persiste o snapshot enviado).
- **Controle de consentimento**: exige perfil pessoal com consentimento ativo; retorna `403 Forbidden` quando o consentimento está ausente ou revogado.
- **Validação de esquema**: aceita exclusivamente `hirs-ultra.evidence.consolidated-dossier/v1` ou `hirs-ultra.analysis.consolidated-dossier/v1` (com `provenance.source_schema == "hirs-ultra.evidence.consolidated-dossier/v1"`); esquemas desconhecidos ou `master_sha256` ausente retornam `422 Unprocessable Entity`.
- **Campos principais da resposta**:
  - `claimed_master_sha256`, `recomputed_master_sha256`, `live_master_sha256`;
  - `master_sha256_valid`, `all_domain_hashes_valid`, `privacy_guards_intact`, `self_integrity_valid`, `matches_live_master_sha256`;
  - `duplicate_domain_keys`, `duplicate_table_names`;
  - `domains_unchanged_count`, `domains_modified_count`, `domains_added_in_live_count`, `domains_missing_from_live_count`, `tables_unchanged_count`, `tables_modified_count`;
  - `domain_diffs`: comparação ordenada por `domain_key` com validade do `domain_sha256` do snapshot, correspondência com o banco atual, mudança de `source_audit_sha256` (como o `governance_sha256` da HICG, o `structural_integrity_sha256` da HISI e o `atlas_coverage_sha256` da HIAC), deltas assinados de `record_count`, `evidence_link_count` e `revoked_or_inactive_count`, e situação (`unchanged`, `modified`, `added_in_live`, `removed_in_live`);
  - `table_diffs`: deltas assinados de linhas nas 12 tabelas SQLCipher;
  - `hygiene_diff`: deltas de eventos de consentimento, vínculos de evidência, vínculos órfãos e confirmação das salvaguardas de privacidade;
  - `abstention`: declaração explícita de abstenção científica.

## Salvaguardas de Privacidade e Rigor Científico

- **Zero exposição de conteúdo privado**: o verificador nunca lê, aceita para persistência ou expõe `personal_entries.narrative`, `personal_profile.alias` ou texto livre; verifica ainda explicitamente que as flags `personal_entries_narrative_exposed` e `personal_profile_alias_exposed` permanecem `false`.
- **Abstenção explícita de inferência conjunta**: divergências de hash ou variações de contagem atestam exclusivamente integridade estrutural e diferenças quantitativas entre estados do banco local — nunca evolução clínica, confiabilidade, validade, escore composto, ranking ou diagnóstico.

## Interface em `#analise?secao=dossie-consolidado` (`#dossie-verificacao`)

- Botão **Verificar estado atual (auto-auditoria)**: valida em um clique o dossiê vivo carregado contra o verificador canônico do servidor.
- Área de texto e seletor de arquivo `.json` para colar ou carregar qualquer snapshot exportado e executar **Verificar e comparar com o banco atual**.
- Cartões KPI descritivos, comparação completa dos hashes SHA-256 com quebra segura em `320px`, tabelas descritivas de diff por domínio e por tabela SQLCipher, botão **Exportar relatório de verificação (JSON)** e **Limpar verificação**.
