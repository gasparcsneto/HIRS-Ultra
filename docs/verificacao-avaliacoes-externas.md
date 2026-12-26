# Verificação da Auditoria de Avaliações Externas, Cotejo Documental e Proveniência de Instrumentos (HIEA)

Este documento descreve o contrato técnico, as regras de abstenção científica e os comandos sintéticos de verificação da fase **HIEA** (*Auditoria de Avaliações Externas, Cotejo Documental e Proveniência de Instrumentos*).

## Escopo científico e política de abstenção

- **Estritamente descritiva:** inventaria apenas registros externos já declarados pelo proprietário autenticado sob consentimento ativo (instrumento, edição, medida, valor declarado, unidade, data, referência profissional declarada, hash SHA-256 opcional e vínculos no Atlas) junto ao estado bibliográfico real do manifesto de curadoria (`catalog/curation.json`) e da linhagem documental (`catalog/skae-lineage.json`).
- **Abstenção explícita de inferência e conversão normativa:** o sistema **não** recalcula escores externos, **não** converte resultados em normas, percentis ou escores padronizados, **não** estabelece equivalência entre instrumentos e **não** realiza diagnóstico clínico. O contador factual `summary.normative_conversions_computed` permanece rigorosamente em `0`.
- **Revisão humana obrigatória:** todas as entradas de `catalog_curation` mantêm `curation_status: "revisao_humana_pendente"`; a tabela bibliográfica não tem autoridade para habilitar aplicação ou pontuação automática.

## Contrato do endpoint (`GET /api/personal/evidence/external-assessments-audit`)

- **Gate de consentimento:** retorna `403 Forbidden` antes do consentimento pessoal ativo e imediatamente após a revogação em `POST /api/personal/revoke`.
- **Metadados determinísticos:**
  - `version`: `"1.0.0"`
  - `schema`: `"hirs-ultra.evidence.external-assessments-audit/v1"`
  - `inference`: `"abstencao_sem_modelo_de_medicao_autorizado"`
  - `independence`: `"nao_estabelecida_pela_proveniencia"`
  - `normative_policy`: `"inventario_descritivo_sem_conversao_normativa_ou_diagnostico"`
- **Ordenação determinística:**
  - `recorded_assessments`: ordenada alfabeticamente por `(instrument, assessed_on, id)`, com `linked_nodes` ordenados alfabeticamente por `node_id`;
  - `by_instrument`: ordenada alfabeticamente por `instrument`;
  - `catalog_curation`: ordenada alfabeticamente por `instrument_id`.
- **Privacidade e fidelidade ao contrato:** espelha exatamente os campos declarados já expostos por `/api/personal/assessments` e `/api/export`, sem armazenar o arquivo original externo e sem inventar campos ausentes.

## Interface e exportação reproduzível

- **Seção dedicada e atalho contextual:** `#analise?secao=avaliacoes-externas` acessível diretamente pela barra de seções da página Análise e pelo atalho contextual *Abrir auditoria de avaliações externas na Análise* na seção *Resultados de avaliações externas* de `#pesquisa-pessoal`, com rolagem suave e foco acessível em `#avaliacoes-externas`.
- **Visualização e filtros descritivos:** gráfico SVG acessível por instrumento registrado (vinculados ao Atlas vs. sem vínculo), tabela agregada `by_instrument`, inventário factual `recorded_assessments` com filtros combináveis por vínculo no Atlas (`todas` / `vinculada_ao_atlas` / `sem_vinculo_no_atlas`) e presença de data (`todas` / `datada` / `sem_data`), alvos de toque `>= 44px`, foco visível (`:focus-visible`), contador vivo (`data-testid="external-audit-count"`), estado vazio acessível, ocultação de filtros em `@media print` e tabela paginada de curadoria/linhagem do catálogo.
- **Bloco 2 — recorte ampliado (somente descritivo):** seletor alfabético de instrumento registrado (`#external-instrument-filter`, rótulo *Instrumento registrado*), populado com os instrumentos efetivamente registrados em ordem alfabética (`pt-BR`) e aplicado ao inventário factual; busca textual (`#external-assessment-search` / `data-testid="external-assessment-search"`, rótulo *Buscar avaliação externa ou curadoria*) que filtra o inventário factual por instrumento, edição, medida, valor declarado, unidade, referência profissional declarada ou elementos vinculados no Atlas (identificador ou rótulo) e, simultaneamente, os candidatos de curadoria por identificador do candidato, nome do instrumento, direitos, edição/chave, validação/regulação, estado de curadoria e linhagem. A busca não diferencia maiúsculas/minúsculas nem depende de espaços nas extremidades. Contadores vivos descritivos (`data-testid="external-audit-count"` e `data-testid="external-curation-count"`, `aria-live="polite"`) informam quantos registros e candidatos permanecem no recorte; a paginação *Mostrar mais candidatos de curadoria* passa a considerar apenas o recorte filtrado, e há estado vazio acessível para candidatos sem correspondência. A restauração unificada (*Restaurar recorte de avaliações externas*) devolve vínculo, data, instrumento e busca aos valores padrão. Nenhum filtro ou busca calcula escore, norma, equivalência, ranking ou diagnóstico.
- **Exportação cliente-side:** pacotes reproduzíveis JSON (`hirs-ultra.analysis.external-assessments-audit/v1`) e CSV contendo cabeçalhos de proveniência, versão da ontologia, versão da curadoria/linhagem e política explícita de abstenção.

## Comandos de verificação sintética reproduzível

```bash
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked evidence_external_assessments_audit
bash scripts/preflight --permissions
cd web && npx tsc --noEmit && npm run build
cd web && npx playwright test e2e/phase0.spec.ts --grep "HIEA"
```
