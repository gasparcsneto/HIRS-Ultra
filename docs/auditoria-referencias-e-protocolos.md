# Auditorias Determinísticas de Referências Científicas, Protocolos e Indicadores

## Visão geral

O Lote Accelerated 04 introduz dois auditores determinísticos, 100% offline e sem dependências externas (biblioteca padrão Python), acompanhados por verificação criptográfica offline tanto na CLI (`scripts/verify_consolidated_dossier.py --verify-catalog-audit`) quanto no navegador via WebCrypto (`#analise?secao=auditoria-catalogos`):

1. **Auditoria de Referências Científicas** (`scripts/audit_scientific_references.py`, esquema `hirs-ultra.analysis.scientific-reference-audit/v1`):
   - Audita todos os arquivos em `catalog/sources/*.json`, `catalog/ontology.json` (`sources`, `nodes[*].source_ids`, `relations[*].source_ids`), `catalog/registry.json`, `catalog/reading.json` e `catalog/sire.json`.
   - Valida formato de `id`, `citation`, `locator` (URL `http(s)://` e sintaxe DOI ANSI/NISO Z39.84) e `accessed_on` (ISO `YYYY-MM-DD`).
   - Detecta IDs duplicados ou conflitantes entre arquivos de fontes e `ontology.json`, fontes não referenciadas na ontologia e localizadores/DOIs normalizados compartilhados por múltiplos IDs (registrados como observação descritiva para revisão humana, nunca fundidos automaticamente).
2. **Auditoria de Protocolos, Instrumentos e Indicadores** (`scripts/audit_protocols_and_indicators.py`, esquema `hirs-ultra.analysis.protocol-indicator-audit/v1`):
   - Valida integridade estrutural e referencial entre `catalog/registry.json`, `catalog/hmaa-protocols.json`, `catalog/dpe-indicator-fields.json`, `catalog/modules.json`, `catalog/questionnaire.json`, `catalog/ontology.json` e `catalog/ontology-observation-guides.json`.
   - Verifica chaves duplicadas, campos obrigatórios, `construct_ids` de instrumentos, `protocol.atlas_node` de atividades HMAA e indicadores mapeados pelo extrator DPE frente aos nós `kind="indicador"` da ontologia.
3. **Verificação Offline Unificada (CLI + WebCrypto)** (esquema `hirs-ultra.analysis.catalog-audit-verification/v1`):
   - Aceita os três esquemas versionados de auditoria de catálogos (`ontology-integrity-audit/v1`, `scientific-reference-audit/v1` e `protocol-indicator-audit/v1`).
   - Recalcula `audit_sha256` em JSON canônico UTF-8 com chaves ordenadas recursivamente (RFC 8785) com paridade byte a byte entre Python e `crypto.subtle.digest('SHA-256')` no navegador, confirmando presença da declaração de abstenção e exclusão de `personal_entries.narrative` e `personal_profile.alias`.

## Princípios científicos e de privacidade

- **Estritamente descritivo:** produz apenas contagens inteiras, verificações de formato, integridade referencial e digests SHA-256 canônicos.
- **Abstenção explícita:** nunca inventa referências, protocolos ou indicadores; nunca consulta rede externa; nunca gera escores psicométricos, índices compostos, confiabilidade, conversões normativas, rankings ou diagnósticos.
- **Zero PII:** `personal_entries.narrative` e `personal_profile.alias` permanecem estruturalmente excluídos.

## Uso via CLI

```bash
python3 scripts/audit_scientific_references.py --json --html-report /tmp/auditoria-referencias.html
python3 scripts/audit_protocols_and_indicators.py --json --html-report /tmp/auditoria-protocolos.html
python3 scripts/verify_consolidated_dossier.py --verify-catalog-audit /tmp/auditoria-referencias.json --json --html-report /tmp/verificacao-catalogo.html
```
