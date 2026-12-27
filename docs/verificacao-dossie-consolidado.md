# Verificação do Dossiê Consolidado de Auditoria Descritiva e Manifesto SHA-256 (HICP)

## Escopo do Bloco 1

A fase **HICP** (*Pacote Consolidado de Auditoria Descritiva e Integridade do Dossiê Científico*) introduz o endpoint `GET /api/personal/evidence/consolidated-dossier` e a seção `#dossie-consolidado` em `#analise` (`#analise?secao=dossie-consolidado`).

O dossiê consolida exclusivamente metadados estruturais, contagens exatas nas **12 tabelas SQLCipher**, resumos descritivos dos **10 domínios de auditoria** (`HIAV`, `HILT`, `HIPA`, `HIMC`, `HICO`, `HICA`, `HIEA`, `HISP`, `HIDS`, `HIPN`), contagens de higiene referencial e consentimento, e um **manifesto canônico SHA-256 mestre** reprodutível.

## Contrato da API (`hirs-ultra.evidence.consolidated-dossier/v1`)

- **Endpoint**: `GET /api/personal/evidence/consolidated-dossier`
- **Controle de consentimento**: exige perfil pessoal com consentimento ativo; retorna `403 Forbidden` quando o consentimento está ausente ou revogado.
- **Identificador de esquema**: `hirs-ultra.evidence.consolidated-dossier/v1`
- **Campos de topo**:
  - `total_domains` (`10`), `populated_domains`, `empty_domains`;
  - `total_table_rows` e `table_counts` (array ordenado alfabeticamente cobrindo todas as 12 tabelas SQLCipher: `consent_events`, `digital_sources`, `evidence_links`, `hmaa_drafts`, `hmaa_events`, `hmaa_plan`, `hmaa_sessions`, `personal_entries`, `personal_profile`, `professional_results`, `research_sessions`, `runs`);
  - `integrity_hygiene`: `active_consent_events`, `revoked_consent_events`, `evidence_links_total`, `orphan_evidence_links_count` (verificado contra a visão canônica `hiie_sources`), `personal_entries_narrative_exposed: false` e `personal_profile_alias_exposed: false`;
  - `domains`: 10 manifestos determinísticos ordenados alfabeticamente por `domain_key`, cada um contendo `phase_code`, `label`, `section_anchor`, `tables`, `record_count`, `evidence_link_count`, `revoked_or_inactive_count`, `earliest_recorded_at`, `latest_recorded_at`, `has_records`, `redacted_fields` e `domain_sha256`;
  - `master_sha256`: resumo SHA-256 canônico calculado sobre o esquema, os pares ordenados `(domain_key, domain_sha256)`, `table_counts` e `integrity_hygiene`. O campo `generated_at` **nunca** entra no payload do hash, garantindo que leituras repetidas sobre o mesmo estado do banco produzam exatamente o mesmo `master_sha256`;
  - `abstention`: declaração explícita de abstenção científica.

## Salvaguardas de Privacidade e Rigor Científico

- **Zero vazamento de conteúdo privado**: nunca lê nem expõe `personal_entries.narrative`, `personal_profile.alias`, texto bruto extraído ou corpos textuais livres no endpoint, na interface ou nas exportações JSON/CSV.
- **Abstenção explícita de inferência conjunta**: a consolidação dos 10 domínios e do `master_sha256` destina-se exclusivamente à auditoria e reprodutibilidade. Nunca computa escore composto, índice global, nota de completude ou prontidão, estimativa de confiabilidade ou precisão, conversão normativa, ranking ou diagnóstico.

## Interface em `#analise?secao=dossie-consolidado`

- **Banner de abstenção explícita** (`role="note"`).
- **Cartões de resumo (KPIs)**: Domínios auditados (`10`), Domínios com registros, Total de linhas (12 tabelas) e Manifesto SHA-256 mestre (abreviado com hash completo acessível).
- **Gráfico SVG descritivo** (`role="img"`): barras horizontais com a contagem exata `record_count` por domínio (`HIAV`..`HIPN`), navegável por clique e teclado diretamente até `#analise?secao=<section_anchor>`.
- **Tabela do manifesto por domínio**: fase, domínio, tabelas SQLCipher, registros, vínculos, intervalo temporal, SHA-256 do domínio e botão `Abrir seção`.
- **Inventário das 12 tabelas e higiene referencial**: contagens exatas por tabela, eventos de consentimento, vínculos órfãos e confirmação explícita de não exposição de `narrative` e `alias`.
- **Exportações reprodutíveis**: botões `Exportar dossiê consolidado (JSON)` e `Exportar dossiê consolidado (CSV)`.
- **Responsividade**: layout sem estouro horizontal em viewport `320px`.

## Escopo do Bloco 2

O Bloco 2 amplia o recorte descritivo da seção `#dossie-consolidado` com filtros interativos, busca restrita a metadados, restauração unificada e um atalho contextual a partir de `#painel` (`web/src/participant-dashboard.tsx`). Nenhum filtro lê `personal_entries.narrative`, `personal_profile.alias` ou texto livre.

- `#consolidated-dossier-status-filter` (rótulo acessível `Situação dos domínios consolidados`): `todos` (`Todos os domínios`), `povoados` (`Com registros`), `vazios` (`Sem registros`) e `com_revogacoes` (`Com revogações ou inativos`).
- `#consolidated-dossier-links-filter` (rótulo acessível `Vínculos no dossiê consolidado`): `todos` (`Todos os vínculos`), `com_vinculos` (`Com vínculos de evidência`) e `sem_vinculos` (`Sem vínculos de evidência`).
- `#consolidated-dossier-search` (rótulo acessível `Buscar no dossiê consolidado`): busca textual somente em metadados (`phase_code`, `domain_key`, `label`, `section_anchor`, `tables` e `table_name`). Aplica-se ao manifesto de domínios, ao gráfico SVG e ao inventário das 12 tabelas.
- Resumo do recorte: `Exibindo X de 10 domínios · Exibindo Y de 12 tabelas`.
- Botão unificado `Restaurar recorte do dossiê consolidado`: restaura os três controles aos valores padrão.
- As exportações `Exportar dossiê consolidado (JSON)` e `Exportar dossiê consolidado (CSV)` refletem o recorte filtrado e preservam o `master_sha256` determinístico devolvido pelo servidor.
- Atalho contextual em `#painel`: link `Abrir dossiê consolidado` para `#analise?secao=dossie-consolidado`, exibido quando há consentimento ativo.

## Comandos de Verificação

```bash
cd web && npx tsc --noEmit && npm run build
cargo test --locked
/workspace/hirs-signoff/venv/bin/python -m unittest discover -s tests
~/.local/bin/gitleaks detect --source . --no-banner
cd web && npx playwright test e2e/phase0.spec.ts --project=chromium-desktop --project=webkit-iphone --retries=2 --reporter=line
```
