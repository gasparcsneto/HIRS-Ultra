# Verificação da Auditoria de Proveniência, Revisões e Reprodutibilidade (HIPA)

Este documento registra o contrato técnico, as garantias de rigor científico e os
procedimentos sintéticos de verificação da fase **HIPA** (*Auditoria de
Proveniência, Revisões Ontológicas e Pacote Reproduzível de Evidências*),
empilhada sobre a auditoria longitudinal da fase HILT
(`feat/hirs-longitudinal-trajectory-audit`) e a visão descritiva HIAV.

## Escopo e propósito

A fase HIPA torna explícitos três pilares de reprodutibilidade e rigor
científico descritos em [`docs/protocolo-cientifico.md`](protocolo-cientifico.md),
[`docs/revisao-ontologia.md`](revisao-ontologia.md) e
[`docs/plano-diretor.md`](plano-diretor.md):

1. **Transparência de revisões ontológicas:** audita todos os vínculos sob o
   consentimento ativo, distinguindo explicitamente vínculos na revisão vigente
   do nó (`vigente`), vínculos em revisão anterior (`revisao_anterior`) e nós
   ausentes no catálogo (`no_ausente_no_catalogo`).
2. **Não independência explícita por origem comum:** identifica e lista toda
   fonte `(method, source_id)` vinculada a dois ou mais elementos distintos do
   Atlas com a marcação `origem_comum_nao_independente`.
3. **Proveniência de versões de protocolo e integridade determinística:**
   compara versões de atividade e guia registradas no caderno contra a edição
   atual do catálogo HMAA e calcula um resumo criptográfico `canonical_sha256`
   (SHA-256 FIPS 180-4) sobre o inventário canônico ordenado.

## Contrato de `GET /api/personal/evidence/provenance-audit`

- **Acesso e consentimento:** exige sessão válida e consentimento ativo da
  pesquisa pessoal; sem consentimento ativo ou após revogação, retorna `403`
  sem expor registros.
- **Campos de proveniência e abstenção:**
  - `version`: `"1.0.0"`
  - `schema`: `"hirs-ultra.evidence.provenance-audit/v1"`
  - `ontology_release`: edição ativa da ontologia em `catalog/`
  - `consent_version` e `consent_accepted_at`: metadados do consentimento ativo
  - `inference`: `"abstencao_sem_modelo_de_medicao_autorizado"`
  - `independence`: `"nao_estabelecida_pela_proveniencia"`
  - `canonical_sha256`: digestão hexadecimal de 64 caracteres determinística
    sobre o payload canônico ordenado (verificação de integridade; **nunca**
    escore, qualidade psicométrica ou ranking)
- **Seções estruturadas:**
  - `summary`: contagens brutas de vínculos, revisões, fontes exclusivas vs.
    fontes com origem comum, versões de protocolo e ausência de contexto
  - `revision_audit`: inventário ordenado por `(node_id, linked_revision)`
  - `shared_sources`: fontes vinculadas a `>= 2` elementos distintos,
    ordenadas por `(method, source_id)`
  - `protocol_provenance`: agrupamento determinístico de versões de protocolo
    registradas vs. edição atual no catálogo HMAA

## Exportação reproduzível client-side

A seção `#auditoria-proveniencia` em `#analise` (acessível também via
`#analise?secao=auditoria-proveniencia`) permite exportar o pacote completo em
**JSON** e **CSV** sob o esquema
`hirs-ultra.analysis.provenance-audit/v1`, preservando `canonical_sha256`,
`ontology_release`, `consent_version`, `inference`, `independence` e a
nota integral de abstenção científica.

## Procedimento de verificação sintética

1. **Backend Rust:** `cargo test --locked` executa os vetores NIST de SHA-256
   (`provenance_hash_tests`) e o teste HTTP
   `evidence_provenance_audit_reports_revisions_shared_sources_and_deterministic_sha256`.
2. **Interface e acessibilidade E2E:** `web/e2e/phase0.spec.ts` valida, com
   dados sintéticos em Chromium e WebKit (`320x740` e desktop), o endpoint
   `/api/personal/evidence/provenance-audit`, a estabilidade do
   `canonical_sha256`, a detecção de origem comum, as tabelas de revisão, os
   downloads JSON/CSV e a ausência de estouro horizontal e erros de console.

## Bloco 2: Atalho em `#privacidade`, filtros descritivos e verificação local de SHA-256

### Atalho direto em `#privacidade`

- Quando há consentimento ativo (perfil pessoal local ou consentimento do laboratório), a visão `#privacidade` exibe o atalho acessível **"Abrir auditoria de proveniência na Análise"** apontando para `#analise?secao=auditoria-proveniencia`.
- Ao navegar para `#analise?secao=auditoria-proveniencia`, a interface rola e move o foco para `#auditoria-proveniencia`.

### Estrutura canônica coberta por `canonical_sha256`

O hash `canonical_sha256` é calculado em Rust (`server/src/storage/evidence.rs`, função `sha256_hex`) sobre a serialização JSON compacta UTF-8 (`serde_json::to_vec`) da estrutura `CanonicalPayload` na seguinte ordem exata de campos:

1. `version`
2. `schema`
3. `ontology_release`
4. `consent_version`
5. `consent_accepted_at`
6. `inference`
7. `independence`
8. `summary` (`total_consented_links`, `active_revision_links`, `superseded_revision_links`, `missing_catalog_node_links`, `distinct_sources`, `exclusive_sources`, `shared_sources`, `links_in_shared_sources`, `links_with_protocol_version`, `links_matching_current_protocol`, `links_with_protocol_drift`, `links_missing_context`)
9. `revision_audit` (cada item: `node_id`, `linked_revision`, `current_revision`, `status`, `link_count`, `methods`, `first_observed`, `last_observed`; campos de apresentação como `label` adicionados na exportação ficam fora do hash canônico)
10. `shared_sources` (cada item: `method`, `source_id`, `result_kind`, `observed_at`, `context`, `link_count`, `distinct_nodes`, `node_ids`, `directions`, `note`; campos de apresentação como `node_labels` ficam fora do hash canônico)
11. `protocol_provenance` (cada item: `activity_id`, `recorded_activity_version`, `recorded_guide_version`, `current_activity_version`, `current_guide_version`, `status`, `link_count`, `node_ids`)

### Verificação local de integridade no navegador

- A subseção retrátil **Verificação local de integridade (SHA-256)** dentro de `#auditoria-proveniencia` aceita arquivo `.json` exportado (via `<input type="file">`, com verificação automática ao carregar) ou colagem direta do texto JSON.
- O navegador reconstrói a estrutura `CanonicalPayload` na ordem exata acima e calcula o SHA-256 localmente via `crypto.subtle.digest('SHA-256', ...)`, sem tráfego de rede adicional.
- **Integridade confirmada** (`role="status"`): exibida quando o hash recalculado coincide exatamente com `canonical_sha256`.
- **Divergência de integridade detectada** (`role="alert"`): exibida quando há diferença entre o hash declarado e o calculado localmente ou quando o JSON é inválido/incompleto.
- **Abstenção científica explícita:** a verificação comprova apenas integridade estrutural e reprodutibilidade determinística do inventário exportado — não representa escore, precisão psicométrica, independência entre observações nem inferência.

### Filtros descritivos na tabela de revisões ontológicas

- Controles acessíveis (`>= 44px`) permitem filtrar a tabela *Auditoria de revisões ontológicas* por situação (**Todas**, **Vigentes**, **Revisão anterior**, **Ausente no catálogo**) e alternar **Apenas elementos em fontes compartilhadas** (`origem_comum_nao_independente`), mantendo ordenação alfabética estrita e contagem descritiva clara.
