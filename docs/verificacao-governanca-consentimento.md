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

## Escopo do Bloco 2

O Bloco 2 acrescenta o recorte interativo da seção `#governanca-consentimento` e um atalho contextual na superfície de privacidade, sem alterar o contrato do endpoint nem o manifesto `governance_sha256`.

### Recorte interativo em `#analise?secao=governanca-consentimento`

- **Escopo de consentimento** (`#consent-governance-scope-filter`): `todos` (`Todos os escopos`) e os escopos distintos presentes no payload, em ordem alfabética.
- **Ação de consentimento** (`#consent-governance-action-filter`): `todos` (`Todas as ações`), `aceitos` (`Somente concessões`) e `revogados` (`Somente revogações`). Na trilha, filtra eventos pela ação registrada; na tabela por escopo, mantém os escopos com ao menos uma concessão ou ao menos uma revogação, respectivamente.
- **Versão do termo de consentimento** (`#consent-governance-version-filter`): `todas` (`Todas as versões`) e as versões distintas presentes no payload, em ordem natural.
- **Busca na governança de consentimento** (`#consent-governance-search`): busca textual restrita a metadados (escopo, rótulo do escopo, ação/situação, versão, identificador e instante do evento, tabela de origem). Nunca consulta nem corresponde a `personal_entries.narrative` ou `personal_profile.alias`; as sentinelas desses campos produzem zero correspondências.
- **Resumo do recorte** (`#consent-governance-slice-summary`, `role="status"`): `Exibindo X de Y escopos · Z de W eventos`.
- **Restauração unificada**: o botão `Restaurar recorte de governança de consentimento` devolve os quatro controles aos valores padrão.
- O gráfico SVG descritivo, a tabela de estado por escopo, o resumo por versão de termo e a trilha cronológica acompanham o recorte. Os cartões KPI continuam descrevendo o payload completo do servidor.
- **Exportações do recorte**: `Exportar governança de consentimento (JSON)` e `Exportar governança de consentimento (CSV)` exportam as linhas visíveis do recorte, registram os filtros ativos e preservam o `governance_sha256` determinístico calculado pelo servidor sobre o estado completo. Nenhum escore, nota ou grau de conformidade é calculado.
- Os rótulos acessíveis são distintos de `Método`, `Contexto`, `Limpar filtros` e dos controles das demais seções. O layout permanece sem estouro horizontal em `320px`.

### Atalho contextual em `#privacidade`

- A página **Privacidade** (`#privacidade`), onde o consentimento é gerenciado, exibe o link `Abrir auditoria de consentimento` quando o consentimento da pesquisa pessoal está ativo. O link navega diretamente para `#analise?secao=governanca-consentimento`.

## Comandos de Verificação

```bash
cd web && npx tsc --noEmit && npm run build
cargo fmt --all -- --check && cargo clippy --locked --all-targets -- -D warnings && cargo test --locked && cargo build --locked
/workspace/hirs-signoff/venv/bin/python -m unittest discover -s tests
~/.local/bin/gitleaks detect --source . --no-banner
cd web && npx playwright test e2e/phase0.spec.ts --project=chromium-desktop --project=webkit-iphone --retries=2 --reporter=line
```
