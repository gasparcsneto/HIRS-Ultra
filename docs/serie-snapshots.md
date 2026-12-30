# Auditoria Descritiva de Série Multi-Snapshot Local (HIAS)

## Escopo e rigor científico
A fase **HIAS** adiciona uma auditoria descritiva puramente local e offline de uma série de dois ou mais snapshots exportados do HIRS Ultra, tanto na interface web (`#analise?secao=serie-snapshots`) quanto na CLI Python stdlib (`scripts/verify_consolidated_dossier.py --series`).

- **Estritamente descritivo**: registra integridade SHA-256 de cada snapshot, ordem cronológica por `snapshot_generated_at` (índice original de entrada como desempate determinístico), contagens de linhas das 12 tabelas SQLCipher e diferenças estruturais entre snapshots consecutivos `S(i) → S(i+1)` e no intervalo líquido `S(1) → S(N)`.
- **Abstenção científica explícita**: variações de contagem, estrutura ou hash ao longo da série **nunca** representam tendência, evolução clínica, melhora, piora, escore, índice, ranking ou diagnóstico. Não há inferência longitudinal clínica ou psicométrica.
- **Privacidade preservada**: nenhum arquivo carregado é enviado ao servidor e os campos `personal_entries.narrative` e `personal_profile.alias` nunca são lidos ou expostos.

## Esquemas suportados
A série aceita qualquer combinação de:
1. `hirs-ultra.evidence.consolidated-dossier/v1` (payload direto da API HICP)
2. `hirs-ultra.analysis.consolidated-dossier/v1` (exportação UI HICP)
3. `hirs-ultra.analysis.consolidated-dossier-snapshot/v1` (snapshot UI HICP)
4. `hirs-ultra.evidence.archival-dossier-manifest/v1` (manifesto arquivável HIAE)
5. `hirs-ultra.analysis.archival-dossier-bundle/v1` (pacote arquivável UI HIAE)

## Saída `hirs-ultra.analysis.snapshot-series-audit/v1`
- Contagens: `snapshot_count`, `valid_snapshot_count`, `invalid_snapshot_count`, `all_snapshots_valid`, `distinct_master_sha256_count`, `duplicate_transition_count` (transições consecutivas com `master_sha256` idêntico), `changed_transition_count`.
- `snapshots`: lista ordenada com `position`, `label`, `snapshot_schema`, `generated_at`, `master_sha256`, `manifest_sha256` (quando arquivável), `self_integrity_valid`, `domain_count`, `total_table_rows`.
- `transitions`: `from_position`, `to_position`, `identical_master_sha256`, `changed_domain_count`, `changed_table_count`, `total_row_delta`, `changed_domains`, `table_deltas`.
- `net_span`: comparação líquida `S(1) → S(N)` com domínios alterados e, por tabela, `first_row_count`, `last_row_count`, `net_delta`.
- `abstention`: texto explícito de abstenção descritiva.

## Uso na interface (`#analise?secao=serie-snapshots`)
1. Use **Carregar snapshots da série (JSON)** (seleção múltipla) e/ou **Adicionar dossiê atual à série** (acrescenta o manifesto arquivável atual, ou o dossiê consolidado atual).
2. Com dois ou mais snapshots, a seção exibe KPIs (`Snapshots na série`, `Integridade SHA-256`, `Transições com mudança`, `Variação líquida de linhas`), a lista ordenada, a tabela de transições `S1 → S2`, `S2 → S3`, …, a matriz de linhas (`1º snapshot`, `Último snapshot`, `Δ líquido`) e um gráfico de barras SVG inline do total de linhas por snapshot.
3. Exporte via **Exportar auditoria de série (JSON)** ou **Exportar relatório de série imprimível (HTML)** (autocontido, `@media print`, HTML escapado, sem `<script>` e sem links ou recursos externos).
4. **Limpar série de snapshots** remove todos os snapshots locais da série.

## Uso offline pela CLI Python (stdlib apenas)
```bash
python3 scripts/verify_consolidated_dossier.py --series snapshot-1.json snapshot-2.json snapshot-3.json
python3 scripts/verify_consolidated_dossier.py --series snapshot-1.json snapshot-2.json snapshot-3.json --json
python3 scripts/verify_consolidated_dossier.py --series snapshot-1.json snapshot-2.json snapshot-3.json --html-report series-report.html
```

Códigos de saída:
- `0`: todos os snapshots da série possuem integridade SHA-256 e salvaguardas de privacidade válidas;
- `1`: ao menos um snapshot da série apresentou divergência de SHA-256 ou violação de salvaguarda;
- `2`: erro de uso (menos de 2 snapshots, combinação com outros modos), arquivo ausente, JSON malformado ou esquema inválido.
