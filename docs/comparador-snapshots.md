# Comparador Descritivo de Snapshots Locais (HIDE)

## Escopo e rigor científico
A fase **HIDE** adiciona comparação descritiva puramente local e offline entre dois snapshots do HIRS Ultra (Snapshot A e Snapshot B), tanto na interface web (`#analise?secao=comparador-snapshots`) quanto na CLI Python stdlib (`scripts/verify_consolidated_dossier.py`).

- **Estritamente descritivo**: compara apenas hashes criptográficos SHA-256 (`domain_sha256`, `master_sha256`, `manifest_sha256`, `component_digests`), contagens de registros/vínculos dos 14 domínios consolidados, contagens de linhas das 12 tabelas SQLCipher e indicadores de higiene referencial.
- **Abstenção científica explícita**: variações estruturais, de contagem ou de hash entre dois snapshots locais **nunca** implicam evolução clínica, melhora, piora, escore psicométrico, confiabilidade, ranking ou diagnóstico.
- **Privacidade preservada**: nenhum arquivo carregado no comparador é enviado ao servidor e os campos `personal_entries.narrative` e `personal_profile.alias` nunca são lidos ou expostos.

## Esquemas suportados (paridade Rust ↔ TypeScript ↔ Python)
Tanto o verificador WebCrypto no navegador quanto a CLI Python aceitam e normalizam:
1. `hirs-ultra.evidence.consolidated-dossier/v1` (payload direto da API HICP)
2. `hirs-ultra.analysis.consolidated-dossier/v1` (exportação UI HICP)
3. `hirs-ultra.analysis.consolidated-dossier-snapshot/v1` (snapshot UI HICP)
4. `hirs-ultra.evidence.archival-dossier-manifest/v1` (manifesto arquivável HIAE)
5. `hirs-ultra.analysis.archival-dossier-bundle/v1` (pacote arquivável UI HIAE)

## Uso na interface (`#analise?secao=comparador-snapshots`)
1. Selecione um arquivo JSON local em **Snapshot A (JSON)** e outro em **Snapshot B (JSON)** — ou clique em **Usar dossiê atual como Snapshot B** para comparar um snapshot exportado anteriormente com o estado atual já carregado na página.
2. O navegador recalcula todos os hashes SHA-256 localmente via `crypto.subtle.digest('SHA-256', ...)` e exibe:
   - KPIs de domínios alterados, domínios inalterados, tabelas com variação e integridade A / B;
   - Tabela descritiva dos 14 domínios (A → B e Δ);
   - Tabela de variação das 12 tabelas SQLCipher;
   - Tabela de digests de componentes (`HICP`, `HICG`, `HISI`, `HIAC`) quando presentes.
3. Exporte o resultado via **Exportar diff descritivo (JSON)** (`hirs-ultra.analysis.snapshot-diff-report/v1`) ou **Exportar relatório de diff imprimível (HTML)** (autocontido, `@media print`, sem `<script>` e sem recursos externos).

## Uso offline pela CLI Python (stdlib apenas)
```bash
# Comparação offline entre dois arquivos JSON (ambas as sintaxes são aceitas)
python3 scripts/verify_consolidated_dossier.py --diff snapshot-a.json snapshot-b.json
python3 scripts/verify_consolidated_dossier.py snapshot-a.json --diff snapshot-b.json --json

# Comparação offline com geração de relatório HTML imprimível autocontido
python3 scripts/verify_consolidated_dossier.py --diff snapshot-a.json snapshot-b.json --html-report diff-report.html
```

Códigos de saída da CLI:
- `0`: ambos os snapshots possuem integridade SHA-256 e salvaguardas de privacidade válidas;
- `1`: ao menos um snapshot apresentou divergência de SHA-256 ou violação de salvaguarda;
- `2`: erro de uso, arquivo ausente, JSON malformado ou esquema inválido.

## Endurecimento de estabilidade WebKit (`/api/personal/hmaa`)
Para evitar falhas transitórias no WebKit (`webkit-iphone`) durante navegações rápidas ou revogações de consentimento, as requisições `/api/personal/hmaa` (e o carregamento principal de `#analise`) agora cancelam fetches em andamento em `pagehide`, `beforeunload` e desmontagem de componente, tratando `AbortError` e `403` sem rejeições não tratadas.
