# Auditoria Determinística de Integridade Estrutural e Deduplicação da Ontologia

## Visão geral

O utilitário `scripts/audit_ontology_integrity.py` (esquema `hirs-ultra.analysis.ontology-integrity-audit/v1`) realiza auditoria determinística, 100% offline e sem dependências externas (biblioteca padrão Python) sobre os catálogos versionados da ontologia HIRS:

- `catalog/ontology.json` (grafo versionado de nós `(id, version)`, relações versionadas e fontes);
- `catalog/ontology-scientific-classes.json` (alinhamento de classificação científica);
- `catalog/ontology-observation-guides.json` (completude estrutural dos guias de observação de indicadores: `method`, `context`, `window`, `limitation`).

## Verificações executadas

1. **Deduplicação e versionamento:** detecta chaves versionadas `(id, version)` duplicadas ou vazias, IDs de fonte duplicados, contagem de IDs com múltiplas versões históricas e colisões lexicais normalizadas (NFKD sem diacríticos, minúsculas e espaços colapsados) em IDs e rótulos dentro do mesmo `kind`.
2. **Integridade referencial do grafo:** detecta relações com origem ou destino inexistentes, auto-laços, arestas versionadas duplicadas e referências de `source_ids` pendentes em nós ou relações.
3. **Completude de indicadores e alinhamento:** audita indicadores sem `operationalization`, completude de `ontology-observation-guides.json` e alinhamento de `ontology-scientific-classes.json` (nós sem classe, entradas órfãs e classes desconhecidas).
4. **Digest canônico e relatório HTML:** calcula `audit_sha256` em JSON canônico RFC 8785 e gera relatório HTML autocontido (`--html-report`, zero recursos externos).

## Princípios científicos

- Estritamente descritivo: nunca funde nós automaticamente, nunca infere equivalência conceitual e nunca fabrica referências, indicadores ou protocolos.
- Colisões lexicais normalizadas são registradas apenas como observações descritivas para revisão humana especializada.

## Uso via CLI

```bash
python3 scripts/audit_ontology_integrity.py --json --html-report /tmp/auditoria-ontologia.html
```
