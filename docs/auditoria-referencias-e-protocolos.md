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

## Compartilhamentos intencionais registrados (Lote Accelerated 29)

Em 2027-01-02, às 00:48 (UTC-3), o proprietário (Gaspar da Silveira Neto) decidiu sobre os 6 localizadores normalizados compartilhados por múltiplos IDs que a auditoria apontava em `catalog/ontology.json`:

- **4 pares mantidos como IDs separados**, por citarem seções distintas do mesmo documento (compartilhamento intencional): `panadero-revisao-srl-2017-pintrich` / `panadero-revisao-srl-2017-zimmerman`; `sdt-acta-descricao-institucional` / `sdt-diretorio-aspiracoes-e-condutas-treinador`; `nimh-rdoc-auditory-perception-behavior-2026` / `nimh-rdoc-auditory-perception-paradigms-2026`; `oms-cif-checklist-2003` / `oms-cif-lista-2-1a`.
- **2 pares fundidos** em um único ID: `hexaco-official-facets` passou a `hexaco-descricoes`, e `nimh-rdoc-matriz-definicoes` passou a `nimh-rdoc-definitions`.

A decisão dos 4 pares fica registrada em `catalog/intentional-shared-locators.json` (esquema `hirs-ultra.catalog.intentional-shared-locators/v1`), com a data da decisão, a nota "decisão do proprietário" e o motivo "seções distintas do mesmo documento".

A auditoria de referências passou à versão `1.1.0`, mantendo o esquema `hirs-ultra.analysis.scientific-reference-audit/v1`, para que exportações anteriores continuem verificáveis offline. Ela agora separa:

- `intentional_shared_normalized_locators_count` e `intentional_shared_normalized_locators`: compartilhamentos intencionais registrados;
- `unreviewed_shared_normalized_locators_count` e `unreviewed_shared_normalized_locators`: compartilhamentos não revisados.

`shared_normalized_locators_count` continua sendo o total de localizadores compartilhados (intencionais + não revisados). Um compartilhamento só conta como intencional quando o localizador normalizado e o conjunto exato de IDs coincidem com uma entrada da lista. Se um ID novo passar a compartilhar um localizador já registrado, o caso volta a aparecer como não revisado. Entradas da lista que não correspondem a nenhum compartilhamento atual são listadas em `intentional_shared_locators_registry.unmatched_entries`. Lista ausente: todos os compartilhamentos contam como não revisados. Lista inválida: erro estrutural.

Resultado no catálogo após o Lote 29: 4 localizadores compartilhados, 4 intencionais registrados e 0 não revisados. A auditoria continua estritamente descritiva e nunca funde IDs automaticamente.

## Fontes sem referência: contexto intencional registrado (Lote Accelerated 30)

Em 2027-01-02, às 00:50 (UTC-3), o proprietário (Gaspar da Silveira Neto) decidiu ligar cada uma das 3 fontes da ontologia sem referência (`nih-pattern-comparison`, `nih-toolbox-motor-domain-index-2026`, `patrick-curtin-tellegen-mpq-bf-2002`) ao nó ou aos nós que ela documenta claramente, como proveniência adicional, e registrar como fonte de contexto intencional apenas uma fonte sem nó claro. As 3 fontes foram ligadas na edição 0.201.0, em revisão 2 dos nós (detalhes em `docs/lote-accelerated-30.md`).

`catalog/intentional-unused-sources.json` (esquema `hirs-ultra.catalog.intentional-unused-sources/v1`) registra essa decisão, com a data, a nota "decisão do proprietário" e o contexto, e fica sem entradas.

A auditoria de referências passou à versão `1.2.0`, mantendo o esquema `hirs-ultra.analysis.scientific-reference-audit/v1`. Ela separa `intentional_unused_source_ids_count` / `intentional_unused_sources` (contexto intencional registrado) de `unreviewed_unused_source_ids_count` / `unreviewed_unused_source_ids` (não revisadas). `unused_source_ids_count` continua sendo o total. Entradas da lista que correspondem a fontes já citadas aparecem em `intentional_unused_sources_registry.unmatched_entries`. Lista ausente: todas contam como não revisadas. Lista inválida: erro estrutural.

Resultado após o Lote 30: 0 fontes sem referência, 0 de contexto intencional e 0 não revisadas.
