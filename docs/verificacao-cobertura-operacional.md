# Verificação da Auditoria de Cobertura Operacional (HICO)

Documento técnico de verificação da fase **HICO** (*Auditoria de Cobertura Operacional por Macrodomínio, Classe Científica e Lacunas Investigáveis*), baseada em [`docs/cobertura-operacional.md`](./cobertura-operacional.md).

## Escopo e garantias científicas

- **Natureza estritamente descritiva:** todas as contagens são agregações factuais dos elementos ativos do Atlas (`catalog/ontology.json`), das classes científicas vigentes (`catalog/ontology-scientific-classes.json`), dos protocolos HMAA catalogados (`catalog/hmaa-protocols.json`) e dos vínculos pessoais sob consentimento ativo.
- **Abstenção explícita de inferência:**
  - `inference`: `"abstencao_sem_modelo_de_medicao_autorizado"`
  - `independence`: `"nao_estabelecida_pela_proveniencia"`
  - `gap_policy`: `"ausencia_de_vinculo_nao_indica_ausencia_de_caracteristica"`
- **Sem pontuação ou prioridade:** nenhuma nota/percentual de cobertura, ranking de prioridade, escore psicométrico ou diagnóstico é produzido. Todas as tabelas e filas são ordenadas estritamente em ordem alfabética.

## Contrato do endpoint

`GET /api/personal/evidence/operational-coverage`

- **Controle de consentimento:** retorna `403 Forbidden` sem consentimento pessoal ativo ou imediatamente após revogação (`POST /api/personal/revoke`).
- **Estrutura de resposta (`schema: "hirs-ultra.evidence.operational-coverage/v1"`, `version: "1.0.0"`):**
  - `summary`: contagens puras de `active_atlas_elements`, `elements_with_catalog_protocols`, `elements_without_catalog_protocols`, `observed_elements`, `observed_single_method_elements`, `observed_multi_method_elements`, `unobserved_investigable_elements`, `single_method_elements` e `unmapped_catalog_elements`.
  - `by_macrodomain` (ordem alfabética por `macrodomain_id`): contagens por macrodomínio ativo (`total_elements`, `investigable_elements`, `observed_elements`, `multimethod_elements`, `unobserved_investigable_elements`, `unmapped_elements`).
  - `by_scientific_class` (ordem alfabética por `scientific_class`): contagens por classe científica real do catálogo.
  - `investigable_gaps` (ordem alfabética por `node_id`): fila factual de elementos ativos sem cobertura multimétodo, classificados em categorias mutuamente exclusivas:
    - `lacuna_sem_observacao_com_protocolo`: elemento sem observação consentida que possui ao menos um protocolo HMAA catalogado;
    - `cobertura_metodo_unico`: elemento observado em apenas um método distinto;
    - `sem_indicador_catalogado_hmaa`: elemento sem observação consentida e sem protocolo HMAA catalogado.

## Interface e exportação reproduzível

- **Seção dedicada e atalho contextual:** `#analise?secao=cobertura-operacional` (acessível diretamente pela barra de seções da página Análise e pelo atalho contextual *Abrir cobertura operacional na Análise* na página `#atlas`, com rolagem suave e foco acessível em `#cobertura-operacional`).
- **Visualização e filtros descritivos:** gráfico SVG acessível por macrodomínio em ordem alfabética, tabelas por macrodomínio e por classe científica, e fila factual alfabética de lacunas com filtros interativos por categoria factual, macrodomínio, classe científica (`#operational-class-filter`) e busca textual por identificador ou rótulo (`data-testid="operational-gap-search"`), contador vivo (`data-testid="operational-gap-count"`), estado vazio acessível quando nenhum item corresponde ao recorte, ocultação dos controles em `@media print` e restauração condicional do recorte (*Restaurar recorte operacional*).
- **Exportação cliente-side:** pacotes reproduzíveis JSON (`hirs-ultra.analysis.operational-coverage/v1`) e CSV contendo cabeçalhos de proveniência, versão da ontologia e política explícita de abstenção.

## Comandos de verificação sintética reproduzível

```bash
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked evidence_operational_coverage
bash scripts/preflight --permissions
cd web && npx tsc --noEmit && npm run build
cd web && npx playwright test e2e/phase0.spec.ts --grep "HICO"
```
