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

## Comandos de verificação sintética reproduzível

```bash
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked evidence_personal_entries_audit
bash scripts/preflight --permissions
cd web && npx tsc --noEmit && npm run build
cd web && npx playwright test e2e/phase0.spec.ts --grep "HIPN"
```
