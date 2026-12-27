# Verificação — HIDS (Auditoria de Fontes Digitais, Proveniência de Extratores e Revogação)

## Escopo do Bloco 1

A fase **HIDS** entrega uma auditoria estritamente descritiva das fontes digitais registradas em `digital_sources`, sua proveniência de extratores e versões de consentimento, o estado de indisponibilidade ou revogação e a vinculação factual com `evidence_links` (`method = 'dpe'`), sem jamais expor texto bruto ou conteúdo privado.

## Endpoint e esquema

- **Rota:** `GET /api/personal/evidence/digital-sources-audit`
- **Esquema:** `hirs-ultra.evidence.digital-sources-audit/v1`
- **Controle de consentimento:** retorna `403 Forbidden` quando o consentimento pessoal não está ativo (mesma regra de `/api/personal/evidence/investigation-plans-audit` e `/api/personal/evidence/external-assessments-audit`).
- **Blocos retornados:**
  - `epistemic_limits`: declaração explícita de abstenção e guardrails numéricos zerados (`personality_inference_computed: 0`, `sentiment_inference_computed: 0`, `lexical_scores_computed: 0`, `raw_text_exposed: 0`, `ranking_computed: 0`).
  - `summary`: totais descritivos de fontes (`total_sources`, `active_sources`, `unavailable_sources`, `revoked_sources`, `linked_sources`, `unlinked_sources`, `total_evidence_links`, `distinct_channels`, `distinct_extractors`, `distinct_consent_versions`) e somas descritivas apenas em fontes ativas (`total_characters`, `total_words`, `total_distinct_words`, `total_nonempty_lines`, `total_document_units`).
  - Detalhamentos em ordem estritamente alfabética por `code`/`label`: `by_status`, `by_channel`, `by_context`, `by_theme`, `by_extractor_version`, `by_consent_version`.
  - `inventory`: lista determinística (`recorded_at DESC, id ASC`) com estado (`ativa`, `indisponivel`, `revogada`), canal, contexto, tema, versões de consentimento e extrator, contagens descritivas e vínculos deduplicados em ordem alfabética (`linked_targets`).

## Fronteiras científicas e de privacidade

- **Abstenção explícita de inferência conjunta:** `inference = "abstencao_sem_modelo_de_medicao_autorizado"` e `independence = "nao_estabelecida_pela_proveniencia"`.
- **Proibições permanentes:** nenhuma inferência de personalidade, nenhuma inferência de sentimento ou afeto, nenhum escore lexical ou índice psicométrico, nenhuma conversão normativa, nenhum ranking (ordenação alfabética estrita) e nenhum diagnóstico.
- **Zero exposição de texto bruto:** apenas contagens e metadados estruturados de proveniência são armazenados, retornados pela API ou exportados em JSON/CSV.

## Interface em `#analise?secao=fontes-digitais`

- Cartões KPI descritivos (Fontes registradas, Ativas, Indisponíveis, Revogadas, Vinculadas a evidências, Versões de extrator).
- Gráfico SVG horizontal acessível (`role="img"`) por canal e estado em ordem alfabética.
- Filtros com rótulos acessíveis distintos: `#digital-sources-status-filter` (`Estado da fonte digital`), `#digital-sources-channel-filter` (`Canal da fonte digital`), `#digital-sources-date-from` (`Registro digital a partir de`), `#digital-sources-date-to` (`Registro digital até`) e botão `Restaurar recorte de fontes digitais`.
- Tabelas de detalhamento (canal/estado, contexto/tema, extrator/consentimento) e inventário factual.
- Exportação cliente-side em JSON (`hirs-ultra.analysis.digital-sources-audit/v1`) e CSV (`hirs-auditoria-fontes-digitais-*.json` / `.csv`) com cabeçalhos de proveniência e guardrails zerados.

## Escopo do Bloco 2

O Bloco 2 amplia o recorte descritivo da seção `#fontes-digitais` com filtros interativos adicionais e adiciona um atalho contextual a partir de `#dados-digitais` (`web/src/digital.tsx`). Todos os recortes permanecem estritamente descritivos, em ordem alfabética e sem exposição de texto bruto.

- `#digital-sources-extractor-filter` (rótulo acessível `Versão de extrator das fontes digitais`): seletor preenchido a partir de `by_extractor_version`, em ordem alfabética por rótulo e código, com a opção inicial `Todas as versões de extrator`.
- `#digital-sources-context-filter` (rótulo acessível `Âmbito contextual das fontes digitais`): seletor preenchido a partir de `by_context`, em ordem alfabética por rótulo e código, com a opção inicial `Todos os contextos declarados`; fontes sem contexto declarado correspondem ao código `sem_contexto`.
- `#digital-sources-search` (rótulo acessível `Buscar no recorte de fontes digitais`): busca textual sem distinção de maiúsculas/minúsculas sobre identificador, canal, contexto, tema, versão de extrator, versão de consentimento, estado e vínculos (`linked_targets`), usando apenas metadados estruturados (nunca texto bruto).
- Os filtros combinam-se com os do Bloco 1 (estado, canal e intervalo de datas) e o contador `digital-sources-inventory-count` reflete o recorte resultante, indicando o termo quando há busca ativa.
- O botão unificado `Restaurar recorte de fontes digitais` restaura em um único clique todos os filtros HIDS (estado, canal, versão de extrator, contexto, busca, data inicial e data final) e volta a exibir o inventário completo.
- Atalho contextual em `#dados-digitais`: link `Abrir auditoria de fontes digitais na Análise` que navega para `#analise?secao=fontes-digitais`, rolando até a seção `#fontes-digitais` e aplicando foco nela.
- Todos os rótulos acessíveis de comboboxes, campos e botões da seção permanecem distintos de `Método` e de `Limpar filtros`.

## Comandos de verificação sintética reproduzível

```bash
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked evidence_digital_sources_audit
bash scripts/preflight --permissions
cd web && npx tsc --noEmit && npm run build
cd web && npx playwright test e2e/phase0.spec.ts --grep "HIDS"
```
