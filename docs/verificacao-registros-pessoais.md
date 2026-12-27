# Verificação da Auditoria de Registros Pessoais (HIPN)

Este documento registra o protocolo de verificação sintética da seção **Registros pessoais, versões de atividade e vínculos** (`#registros-pessoais`) na tela de Análise (`#analise`) e do endpoint `GET /api/personal/evidence/personal-entries-audit`.

## Escopo científico e garantias epistêmicas

- **Natureza estritamente descritiva**: o endpoint (`hirs-ultra.evidence.personal-entries-audit/v1`) contabiliza registros em `personal_entries`, versões de atividade, contextos declarados, alinhamento com o consentimento vigente e vínculos de evidência ativos (`evidence_links` com `method = 'caderno'`).
- **Abstenção explícita de inferência conjunta**: o campo `inference` permanece `abstencao_sem_modelo_de_medicao_autorizado` e `independence` permanece `nao_estabelecida_pela_proveniencia`.
- **Guardrails numéricos verificados**:
  - `narrative_text_exposed: 0` (o texto narrativo `personal_entries.narrative` nunca é consultado pela auditoria, nem exposto em JSON, CSV ou DOM);
  - `alias_exposed: 0` (o apelido `personal_profile.alias` nunca é incluído em `profile_state`, JSON, CSV ou DOM);
  - `personality_inference_computed: 0`;
  - `sentiment_inference_computed: 0`;
  - `clinical_inference_computed: 0`;
  - `ranking_computed: 0` (todas as quebras seguem ordem alfabética estrita).
- **Consentimento ativo obrigatório**: sem consentimento pessoal ativo (ou após revogação via `POST /api/personal/revoke`), o endpoint responde `403 Forbidden`.

## Comportamento de interface e filtros (Bloco 1)

- **Cartões de resumo (KPIs)**: Registros pessoais, Consentimento vigente, Consentimento anterior, Vinculados a evidências, Atividades distintas e Versões de atividade.
- **Gráfico SVG acessível** (`role="img"`): barras horizontais descritivas por atividade e alinhamento de consentimento em ordem alfabética estrita.
- **Tabelas de detalhamento**: contagens em ordem alfabética por versão de atividade, contexto declarado (`cotidiano`, `estudo`, `sem_contexto`, `trabalho`) e versão de consentimento.
- **Filtros do inventário** (todos com rótulos acessíveis distintos de `Método`, `Contexto` e `Limpar filtros`):
  - `#personal-entries-alignment-filter` (`Alinhamento de consentimento dos registros pessoais`);
  - `#personal-entries-activity-filter` (`Atividade dos registros pessoais`);
  - `#personal-entries-date-from` (`Registro pessoal a partir de`) e `#personal-entries-date-to` (`Registro pessoal até`);
  - Botão unificado `Restaurar recorte de registros pessoais`.
- **Exportações descritivas**: botões `Exportar registros pessoais (JSON)` e `Exportar registros pessoais (CSV)`, contendo apenas metadados estruturados (zero narrativas e zero apelido).

## Escopo do Bloco 2

O Bloco 2 amplia o recorte descritivo da seção `#registros-pessoais` com filtros interativos adicionais e adiciona um atalho contextual a partir de `#historico` (`web/src/personal.tsx`). Todos os recortes permanecem estritamente descritivos, em ordem alfabética e sem exposição de texto narrativo ou apelido.

- `#personal-entries-version-filter` (rótulo acessível `Versão de atividade dos registros pessoais`): seletor preenchido a partir de `by_activity_version`, em ordem alfabética por rótulo e código, com a opção inicial `Todas as versões de atividade`. Cada opção usa o código `atividade@versão` (por exemplo, `diario@1.0.0`).
- `#personal-entries-context-filter` (rótulo acessível `Âmbito contextual dos registros pessoais`): seletor preenchido a partir de `by_context`, em ordem alfabética por rótulo e código, com a opção inicial `Todos os contextos declarados`; registros sem contexto declarado correspondem ao código `sem_contexto`.
- `#personal-entries-search` (rótulo acessível `Buscar no recorte de registros pessoais`): busca textual sem distinção de maiúsculas/minúsculas sobre identificador, atividade, versão de atividade, contexto, versão de consentimento, alinhamento de consentimento e vínculos (`linked_targets`), usando apenas metadados estruturados. A busca nunca alcança `narrative` nem `alias`: procurar por um texto narrativo ou pelo apelido resulta em 0 registros.
- Os filtros combinam-se com os do Bloco 1 (alinhamento de consentimento, atividade e intervalo de datas) e o contador `personal-entries-inventory-count` reflete o recorte resultante, indicando o termo quando há busca ativa.
- O botão unificado `Restaurar recorte de registros pessoais` restaura em um único clique todos os filtros HIPN (alinhamento, atividade, versão de atividade, contexto, busca, data inicial e data final) e volta a exibir o inventário completo.
- Atalho contextual em `#historico`: link `Abrir auditoria de registros pessoais na Análise` que navega para `#analise?secao=registros-pessoais`, rolando até a seção `#registros-pessoais` e aplicando foco nela (exibido quando há consentimento pessoal ativo).
- Todos os rótulos acessíveis de comboboxes, campos e botões da seção permanecem distintos de `Método`, `Contexto` e `Limpar filtros`.

## Comandos de verificação sintética reproduzível

```bash
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked evidence_personal_entries_audit
bash scripts/preflight --permissions
cd web && npx tsc --noEmit && npm run build
cd web && npx playwright test e2e/phase0.spec.ts --grep "HIPN"
```
