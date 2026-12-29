# Verificação do Dossiê Consolidado de Auditoria Descritiva e Manifesto SHA-256 (HICP)

## Escopo do Bloco 1

A fase **HICP** (*Pacote Consolidado de Auditoria Descritiva e Integridade do Dossiê Científico*) introduz o endpoint `GET /api/personal/evidence/consolidated-dossier` e a seção `#dossie-consolidado` em `#analise` (`#analise?secao=dossie-consolidado`).

O dossiê consolida exclusivamente metadados estruturais, contagens exatas nas **12 tabelas SQLCipher**, resumos descritivos dos **14 domínios de auditoria** (`HIAV`, `HILT`, `HIPA`, `HIMC`, `HICO`, `HICA`, `HIEA`, `HISP`, `HIDS`, `HIPN`, `HICG`, `HISI`, `HIAC`, `HIAT`), contagens de higiene referencial e consentimento, e um **manifesto canônico SHA-256 mestre** reprodutível.

## Contrato da API (`hirs-ultra.evidence.consolidated-dossier/v1`)

- **Endpoint**: `GET /api/personal/evidence/consolidated-dossier`
- **Controle de consentimento**: exige perfil pessoal com consentimento ativo; retorna `403 Forbidden` quando o consentimento está ausente ou revogado.
- **Identificador de esquema**: `hirs-ultra.evidence.consolidated-dossier/v1`
- **Campos de topo**:
  - `total_domains` (`14`), `populated_domains`, `empty_domains`;
  - `total_table_rows` e `table_counts` (array ordenado alfabeticamente cobrindo todas as 12 tabelas SQLCipher: `consent_events`, `digital_sources`, `evidence_links`, `hmaa_drafts`, `hmaa_events`, `hmaa_plan`, `hmaa_sessions`, `personal_entries`, `personal_profile`, `professional_results`, `research_sessions`, `runs`);
  - `integrity_hygiene`: `active_consent_events`, `revoked_consent_events`, `evidence_links_total`, `orphan_evidence_links_count` (verificado contra a visão canônica `hiie_sources`), `personal_entries_narrative_exposed: false` e `personal_profile_alias_exposed: false`;
  - `domains`: 14 manifestos determinísticos ordenados alfabeticamente por `domain_key`, cada um contendo `phase_code`, `label`, `section_anchor`, `tables`, `record_count`, `evidence_link_count`, `revoked_or_inactive_count`, `earliest_recorded_at`, `latest_recorded_at`, `has_records`, `redacted_fields`, `source_audit_sha256` e `domain_sha256`;
  - `master_sha256`: resumo SHA-256 canônico calculado sobre o esquema, os pares ordenados `(domain_key, domain_sha256)`, `table_counts` e `integrity_hygiene`. O campo `generated_at` **nunca** entra no payload do hash, garantindo que leituras repetidas sobre o mesmo estado do banco produzam exatamente o mesmo `master_sha256`;
  - `abstention`: declaração explícita de abstenção científica.

## Salvaguardas de Privacidade e Rigor Científico

- **Zero vazamento de conteúdo privado**: nunca lê nem expõe `personal_entries.narrative`, `personal_profile.alias`, texto bruto extraído ou corpos textuais livres no endpoint, na interface ou nas exportações JSON/CSV.
- **Abstenção explícita de inferência conjunta**: a consolidação dos 14 domínios e do `master_sha256` destina-se exclusivamente à auditoria e reprodutibilidade. Nunca computa escore composto, índice global, nota de completude ou prontidão, estimativa de confiabilidade ou precisão, conversão normativa, ranking ou diagnóstico.

## Interface em `#analise?secao=dossie-consolidado`

- **Banner de abstenção explícita** (`role="note"`).
- **Cartões de resumo (KPIs)**: Domínios auditados (`14`), Domínios com registros, Total de linhas (12 tabelas) e Manifesto SHA-256 mestre (abreviado com hash completo acessível).
- **Gráfico SVG descritivo** (`role="img"`): barras horizontais com a contagem exata `record_count` por domínio (`HIAV`..`HIAT`), navegável por clique e teclado diretamente até `#analise?secao=<section_anchor>`.
- **Tabela do manifesto por domínio**: fase, domínio, tabelas SQLCipher, registros, vínculos, intervalo temporal, SHA-256 do domínio e botão `Abrir seção`.
- **Inventário das 12 tabelas e higiene referencial**: contagens exatas por tabela, eventos de consentimento, vínculos órfãos e confirmação explícita de não exposição de `narrative` e `alias`.
- **Exportações reprodutíveis**: botões `Exportar dossiê consolidado (JSON)` e `Exportar dossiê consolidado (CSV)`.
- **Responsividade**: layout sem estouro horizontal em viewport `320px`.

## Escopo do Bloco 2

O Bloco 2 amplia o recorte descritivo da seção `#dossie-consolidado` com filtros interativos, busca restrita a metadados, restauração unificada e um atalho contextual a partir de `#painel` (`web/src/participant-dashboard.tsx`). Nenhum filtro lê `personal_entries.narrative`, `personal_profile.alias` ou texto livre.

- `#consolidated-dossier-status-filter` (rótulo acessível `Situação dos domínios consolidados`): `todos` (`Todos os domínios`), `povoados` (`Com registros`), `vazios` (`Sem registros`) e `com_revogacoes` (`Com revogações ou inativos`).
- `#consolidated-dossier-links-filter` (rótulo acessível `Vínculos no dossiê consolidado`): `todos` (`Todos os vínculos`), `com_vinculos` (`Com vínculos de evidência`) e `sem_vinculos` (`Sem vínculos de evidência`).
- `#consolidated-dossier-search` (rótulo acessível `Buscar no dossiê consolidado`): busca textual somente em metadados (`phase_code`, `domain_key`, `label`, `section_anchor`, `tables` e `table_name`). Aplica-se ao manifesto de domínios, ao gráfico SVG e ao inventário das 12 tabelas.
- Resumo do recorte: `Exibindo X de 14 domínios · Exibindo Y de 12 tabelas`.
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

## Integração da HICG como 11º domínio

A fase empilhada seguinte integra a **HICG** (*Auditoria de Governança de Consentimento, Versões de Termos e Trilha de Revogações*) como 11º domínio do dossiê consolidado, cobrindo explicitamente a tabela `consent_events` no manifesto por domínio. O inventário estrutural continua listando as **12 tabelas SQLCipher**.

- **Entrada de domínio**: `domain_key` e `section_anchor` `governanca-consentimento`, `phase_code` `HICG`, rótulo `Governança de consentimento, versões de termos e trilha de revogações`, seção `#analise?secao=governanca-consentimento`.
- **Origem**: endpoint `GET /api/personal/evidence/consent-governance-audit`, esquema `hirs-ultra.evidence.consent-governance-audit/v1`, tabelas `consent_events` e `personal_profile` (somente `consent_version`, `accepted_at` e `revoked_at`; `alias` nunca é lido).
- **Contagens descritivas**: `record_count` reproduz `total_events` da HICG (linhas de `consent_events` mais os eventos de aceite/revogação derivados de `personal_profile`); `revoked_or_inactive_count` reproduz `revoked_events`; `evidence_link_count` é `0`, pois a governança de consentimento não é um método de vínculo de evidência; `earliest_recorded_at`/`latest_recorded_at` reproduzem os limites temporais da trilha; `has_records` segue a mesma regra dos demais domínios (`record_count > 0`).
- **Proveniência SHA-256**: o novo campo `source_audit_sha256` recebe o `governance_sha256` canônico da HICG e é `null` nos outros 10 domínios. Ele entra no payload canônico de `domain_sha256` da HICG e, portanto, no `master_sha256`: qualquer alteração na trilha de consentimento altera `governance_sha256`, o resumo do domínio HICG e o resumo mestre, de forma determinística. `generated_at` continua fora de todos os hashes.
- **Privacidade**: `redacted_fields` da HICG lista `personal_profile.alias`; o dossiê continua sem expor `narrative` ou `alias`, e a busca permanece restrita a metadados.
- **Interface**: cartões KPI, gráfico SVG (a barra `HICG · governanca-consentimento` navega até `#governanca-consentimento`), tabela do manifesto, filtros de situação e vínculos, busca por metadados (por exemplo `HICG` ou `consent_events`), restauração unificada e exportações JSON/CSV do recorte passam a cobrir os 11 domínios, preservando o `master_sha256` do servidor.

## Integração da HISI como 12º domínio

A fase empilhada seguinte integra a **HISI** (*Auditoria de Integridade Estrutural, Proveniência Referencial e Coerência Temporal Cross-Domain*) como 12º domínio do dossiê consolidado, conectando as 12 invariantes estruturais sobre todas as **12 tabelas SQLCipher** diretamente ao manifesto por domínio e ao `master_sha256`.

- **Entrada de domínio**: `domain_key` e `section_anchor` `integridade-estrutural`, `phase_code` `HISI`, rótulo `Integridade estrutural, proveniência referencial e coerência temporal`, seção `#analise?secao=integridade-estrutural`.
- **Origem**: endpoint `GET /api/personal/evidence/structural-integrity-audit`, esquema `hirs-ultra.evidence.structural-integrity-audit/v1`, cobrindo todas as 12 tabelas SQLCipher sem nunca ler `personal_entries.narrative` ou `personal_profile.alias`.
- **Contagens descritivas**: `record_count` reproduz `total_checks` (`12` invariantes estruturais avaliadas); `evidence_link_count` reproduz o total de linhas em `evidence_links`; `revoked_or_inactive_count` é `0`; `earliest_recorded_at`/`latest_recorded_at` são `null`; `has_records` é `true` sempre que há invariantes avaliadas (`record_count > 0`).
- **Proveniência SHA-256**: `source_audit_sha256` recebe o `structural_integrity_sha256` canônico da HISI (junto com o `governance_sha256` da HICG; os demais 10 domínios mantêm `null`). Ele entra no payload canônico de `domain_sha256` da HISI e no `master_sha256`, bem como no verificador criptográfico do servidor (**HIVC**) e no verificador offline em Python (**HIVO**).

## Integração da HIAC como 13º domínio

A fase empilhada seguinte integra a **HIAC** (*Mapa Descritivo de Cobertura Ontológica Atlas ↔ 12 Domínios*) como **13º domínio** do dossiê consolidado (`total_domains: 13`), mantendo a ponte interna da HIAC estritamente sobre os **12 domínios centrais** (`HIAV`..`HISI`) para evitar recursão circular.

- **Entrada de domínio**: `domain_key` e `section_anchor` `cobertura-atlas-dominios`, `phase_code` `HIAC`, rótulo `Mapa descritivo de cobertura ontológica Atlas ↔ 12 domínios`, seção `#analise?secao=cobertura-atlas-dominios`.
- **Origem**: endpoint `GET /api/personal/evidence/atlas-domain-coverage`, esquema `hirs-ultra.evidence.atlas-domain-coverage/v1`, tabela `evidence_links` (metadados `node_id` e `method`).
- **Contagens descritivas**: `record_count` reproduz `summary.total_atlas_nodes` (nós ativos do catálogo ontológico do Atlas avaliados), `evidence_link_count` reproduz `summary.total_evidence_links`, `revoked_or_inactive_count` é `0` e os limites temporais refletem `evidence_links`.
- **Proveniência SHA-256**: `source_audit_sha256` recebe o `atlas_coverage_sha256` canônico da HIAC (junto com `governance_sha256` da HICG e `structural_integrity_sha256` da HISI; os demais 10 domínios mantêm `null`). Ele entra no payload canônico de `domain_sha256` da HIAC e no `master_sha256`, bem como no verificador criptográfico do servidor (**HIVC**) e no verificador offline em Python (**HIVO**).
- **Privacidade**: `redacted_fields` lista `personal_entries.narrative` e `personal_profile.alias`; zero leitura ou exposição de conteúdo narrativo ou apelido.

## Integração da HIAT como 14º domínio

A fase empilhada seguinte integra o **HIAT** (*Atestado Descritivo de Conformidade Científica*, `hirs-ultra.analysis.compliance-attestation/v1`, `GET /api/personal/evidence/compliance-attestation`) como **14º domínio** do dossiê consolidado (`total_domains: 14`).

- **Entrada de domínio**: `domain_key` e `section_anchor` `conformidade-cientifica`, `phase_code` `HIAT`, rótulo `Atestado descritivo de conformidade científica`, seção `#analise?secao=conformidade-cientifica`.
- **Contagens descritivas**: `record_count` reproduz `summary.total_invariants` (`7` invariantes avaliados); `evidence_link_count` reproduz `summary.met_count`; `revoked_or_inactive_count` reproduz `summary.pending_count`; `tables` lista as 12 tabelas SQLCipher; limites temporais `null`.
- **Derivação não circular**: o atestado HIAT registra em `source_digests.master_sha256` o `master_sha256` do próprio dossiê, e `attestation_sha256` depende desse digest. Por isso o domínio HIAT **nunca** carrega `attestation_sha256`. O `source_audit_sha256` do domínio recebe o SHA-256 de uma **projeção descritiva não circular** (`hirs-ultra.evidence.compliance-attestation-domain-projection/v1`) contendo apenas `invariant_id`, `status`, `required` e `observed_counts` dos 7 invariantes, mais o resumo (`total_invariants`, `met_count`, `pending_count`, `descriptive_observation_count`, `all_required_invariants_met`). A projeção exclui `generated_at`, `source_digests` e `attestation_sha256`, e é serializada com chaves ordenadas (RFC 8785).
- **Origem da projeção**: calculada a partir do dossiê de **13 domínios** (12 centrais + HIAC), do manifesto HIAE derivado dele e das auditorias HICG, HISI e HIAC vivas. As contagens do invariante `multidomain_cryptographic_completeness` (`domains_total`, `domains_populated`, `domains_empty`) são projetadas para a visão de 14 domínios antes do cálculo, de modo que a projeção coincide exatamente com a recalculada a partir do atestado HIAT vivo do dossiê de 14 domínios. O invariante de completude aceita `13` (artefatos legados) ou `14` domínios.
- **Verificação offline**: `verify_dossier_hiat_domain_projection(dossier, attestation)` no CLI Python recalcula a projeção a partir do atestado e a compara com `source_audit_sha256` do domínio `conformidade-cientifica`; dossiês legados de 13 domínios retornam `hiat_domain_present: false` sem reprovação.
- **Propagação**: o manifesto arquivável (HIAE), o pacote HIAB e o ZIP portátil, o comparador HIDE, a série HIAS e a cadeia de custódia HIAG passam a refletir os 14 domínios. A verificação cruzada do pacote HIAB (CLI Python e WebCrypto) aceita `domain_count` `14` ou `13` (pacotes legados).
- **Privacidade**: `redacted_fields` lista `personal_entries.narrative` e `personal_profile.alias`.
