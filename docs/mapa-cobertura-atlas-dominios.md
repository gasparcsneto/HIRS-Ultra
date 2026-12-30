# Mapa Descritivo de Cobertura Ontológica Atlas ↔ 12 Domínios (HIAC)

## Visão geral

A fase **HIAC** adiciona um mapa puramente descritivo que conecta a ontologia viva do Atlas (50 perspectivas/macrodomínios e todos os nós ativos não descontinuados) aos vínculos em `evidence_links` e aos **12 domínios consolidados** do dossiê (`HIAV`–`HISI`).

## Endpoint somente leitura

- **Rota:** `GET /api/personal/evidence/atlas-domain-coverage`
- **Esquema:** `hirs-ultra.evidence.atlas-domain-coverage/v1`
- **Controle de consentimento:** retorna `403 Forbidden` antes do consentimento pessoal ativo e após revogação (`POST /api/personal/revoke`).

## Contrato de dados

- `summary`: contagens factuais de perspectivas (`total_atlas_perspectives`, `perspectives_with_links`, `perspectives_without_links`), nós (`total_atlas_nodes`, `nodes_with_links`, `nodes_without_links`), vínculos (`total_evidence_links`, `distinct_source_methods_linked`) e domínios consolidados (`consolidated_domains_total = 12`, `consolidated_domains_with_records`).
- `perspectives`: cobertura factual por macrodomínio (`perspective_key`, `perspective_label`, `total_nodes`, `nodes_with_links`, `nodes_without_links`, `evidence_link_count`, `distinct_methods`, `related_domain_codes`).
- `nodes`: cobertura factual por nó ontológico ativo (`node_id`, `node_label`, `perspective_key`, `evidence_link_count`, `distinct_methods`, `has_links`, `coverage_status`: `"com_vinculos"` | `"sem_vinculos"`).
- `domain_bridge`: ponte entre os 12 domínios consolidados (`phase_code`, `domain_key`, `section_anchor`, `record_count`, `evidence_link_count`, `covered_perspectives`).
- `privacy_hygiene`: garantia estrutural `{ personal_entries_narrative_read: false, personal_profile_alias_read: false }`.
- `atlas_coverage_sha256`: digest SHA-256 canônico calculado sobre o payload determinístico (excluindo `generated_at`).
- `abstention`: abstenção científica explícita declarando que contagens de vínculos e nós sem vínculos refletem apenas a cobertura local de registros, nunca presença/intensidade de traço, confiabilidade psicométrica, ranking ou interpretação clínica.

## Interface em `#analise`

- Seção dedicada `#cobertura-atlas-dominios` com âncora de navegação `Cobertura Atlas ↔ 12 domínios`.
- 5 KPIs factuais, gráfico de barras horizontais SVG interativo por perspectiva (clicar em uma barra filtra os nós para aquela perspectiva), filtros por perspectiva, status de cobertura e busca por nó/método, botão `Limpar recorte Atlas`, tabelas descritivas (perspectivas, ponte dos 12 domínios e nós filtrados) e exportação em JSON (`hirs-ultra.analysis.atlas-domain-coverage/v1`) e CSV.

## Integração no Dossiê Consolidado (13º domínio)

A auditoria **HIAC** integra o Dossiê Consolidado (`GET /api/personal/evidence/consolidated-dossier`, `#dossie-consolidado`) como o **13º domínio** (`domain_key: "cobertura-atlas-dominios"`, `phase_code: "HIAC"`), propagando `atlas_coverage_sha256` em `source_audit_sha256` para o cálculo canônico de `domain_sha256` e `master_sha256`, com verificação criptográfica completa no servidor (**HIVC**) e no CLI offline em Python (**HIVO**). Internamente, a ponte `domain_bridge` da HIAC permanece sobre os **12 domínios centrais** (`HIAV`..`HISI`), sem recursão circular.
