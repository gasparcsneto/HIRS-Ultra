# Verificação da Auditoria de Governança de Consentimento, Versões de Termos e Trilha de Revogações (HICG)

## Escopo do Bloco 1

A fase **HICG** (*Auditoria de Governança de Consentimento, Versões de Termos e Trilha de Revogações*) introduz o endpoint `GET /api/personal/evidence/consent-governance-audit` e a seção `#governanca-consentimento` em `#analise` (`#analise?secao=governanca-consentimento`).

A auditoria consolida exclusivamente metadados estruturais e cronológicos das tabelas reais SQLCipher `consent_events` (`id`, `protocol_version`, `action`, `occurred_at`, além da contagem de execuções em `runs` vinculadas via `consent_event_id`) e `personal_profile` (`consent_version`, `accepted_at`, `revoked_at`, **sem jamais consultar `alias`**), gerando um resumo determinístico com manifesto canônico `governance_sha256`.

## Contrato da API (`hirs-ultra.evidence.consent-governance-audit/v1`)

- **Endpoint**: `GET /api/personal/evidence/consent-governance-audit`
- **Controle de consentimento**: exige perfil pessoal com consentimento ativo; retorna `403 Forbidden` quando o consentimento está ausente ou revogado.
- **Identificador de esquema**: `hirs-ultra.evidence.consent-governance-audit/v1`
- **Campos de topo**:
  - `consent_events_table_rows`: contagem exata de linhas na tabela `consent_events`;
  - `total_events`, `distinct_scopes`, `distinct_versions`, `granted_events`, `revoked_events`;
  - `active_scopes_count` e `revoked_scopes_count` (derivados estritamente do último evento cronológico de cada escopo);
  - `earliest_event_at` e `latest_event_at` (`string | null`);
  - `by_scope`: resumo ordenado por escopo (`pesquisa_pessoal`, `protocolo_laboratorio`) com `current_status` (`ativo` | `revogado`), contagens exatas, `latest_version`, `versions_seen` e intervalo temporal;
  - `by_version`: resumo ordenado por versão de termo com contagens exatas e escopos associados;
  - `events`: trilha cronológica determinística (`recorded_at ASC, event_id ASC`) contendo `event_id`, `source_table`, `scope`, `action` (`aceito` | `revogado`), `version`, `recorded_at` e `linked_runs_count`;
  - `governance_sha256`: resumo SHA-256 canônico calculado sobre o esquema, os totais, `by_scope`, `by_version` e `events`. O campo `generated_at` **nunca** entra no payload do hash, garantindo que leituras repetidas sobre o mesmo estado do banco produzam exatamente o mesmo `governance_sha256`;
  - `abstention`: declaração explícita de abstenção científica.

## Salvaguardas de Privacidade e Rigor Científico

- **Zero vazamento de conteúdo privado**: nunca lê nem expõe `personal_entries.narrative`, `personal_profile.alias`, identificadores brutos de usuário ou corpos textuais livres no endpoint, na interface ou nas exportações JSON/CSV.
- **Abstenção explícita de inferência conjunta**: a trilha de governança de consentimento é exclusivamente um registro descritivo de eventos de aceitação/revogação e versões de termos. Nunca computa certificação jurídica, nota de conformidade ou privacidade, escore de risco ou confiança, ranking nem inferência sobre intenções ou traços do participante.

## Interface em `#analise?secao=governanca-consentimento`

- **Banner de abstenção explícita** (`role="note"`).
- **Cartões de resumo (KPIs)**: Eventos de consentimento, Escopos distintos (ativos vs revogados), Versões de termo registradas e Manifesto SHA-256 de governança (abreviado com hash completo acessível).
- **Gráfico SVG descritivo** (`role="img"`): barras horizontais com contagens exatas de eventos aceitos e revogados por escopo.
- **Tabelas descritivas**: estado atual por escopo, resumo por versão de termo e trilha cronológica completa de eventos.
- **Exportações reprodutíveis**: botões `Exportar governança de consentimento (JSON)` e `Exportar governança de consentimento (CSV)`.
- **Responsividade**: layout sem estouro horizontal em viewport `320px`.

## Comandos de Verificação

```bash
cd web && npx tsc --noEmit && npm run build
cargo fmt --all -- --check && cargo clippy --locked --all-targets -- -D warnings && cargo test --locked && cargo build --locked
/workspace/hirs-signoff/venv/bin/python -m unittest discover -s tests
~/.local/bin/gitleaks detect --source . --no-banner
cd web && npx playwright test e2e/phase0.spec.ts --project=chromium-desktop --project=webkit-iphone --retries=2 --reporter=line
```
