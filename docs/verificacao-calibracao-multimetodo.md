# Verificação da Auditoria de Calibração e Confiabilidade Multimétodo (HICA)

Este documento descreve o contrato técnico, as regras de abstenção científica e os comandos sintéticos de verificação da fase **HICA** (*Auditoria de Calibração e Confiabilidade Multimétodo*).

## Escopo científico e política de abstenção

- **Estritamente descritiva:** inventaria apenas contagens factuais de vínculos, pares distintos de métodos observados em um mesmo elemento do Atlas, janelas temporais disponíveis e presença de origem compartilhada (`source_id`) ou protocolos HMAA catalogados.
- **Abstenção explícita de inferência e calibração:** o sistema **não** calcula coeficientes de confiabilidade ou concordância (como alfa de Cronbach, ICC, kappa, ômega, correlação, ponderação ou escore conjunto), **não** ranqueia métodos e **não** realiza diagnóstico clínico. O contador factual `summary.calibration_estimates_computed` permanece rigorosamente em `0`.
- **Não independência pela proveniência:** `independence: "nao_estabelecida_pela_proveniencia"`; quando dois métodos compartilham o mesmo `source_id` em um elemento, `shared_source_present: true` sinaliza explicitamente a origem comum.

## Contrato do endpoint (`GET /api/personal/evidence/multimethod-calibration`)

- **Gate de consentimento:** retorna `403 Forbidden` antes do consentimento pessoal ativo e imediatamente após a revogação em `POST /api/personal/revoke`.
- **Metadados determinísticos:**
  - `version`: `"1.0.0"`
  - `schema`: `"hirs-ultra.evidence.multimethod-calibration/v1"`
  - `inference`: `"abstencao_sem_modelo_de_medicao_autorizado"`
  - `independence`: `"nao_estabelecida_pela_proveniencia"`
  - `calibration_policy`: `"auditoria_descritiva_sem_estimativa_de_confiabilidade_ou_calibracao"`
- **Ordenação determinística:**
  - `method_pair_overlaps`: ordenada alfabeticamente por `(node_id, method_a, method_b)` com `method_a < method_b`;
  - `by_method_pair`: ordenada alfabeticamente por `(method_a, method_b)`.
- **Regras de distância temporal (`temporal_overlap_days`):**
  - Se ambos os métodos possuem ao menos uma data ISO válida (`YYYY-MM-DD`) no elemento, calcula a distância em dias civis entre as janelas observadas `[earliest_date_a, latest_date_a]` e `[earliest_date_b, latest_date_b]` (`0` quando há sobreposição ou mesma data) e define `date_completeness: "ambos_datados"`.
  - Se ao menos um dos métodos não possui data válida, retorna `temporal_overlap_days: null` e `date_completeness: "data_ausente_em_um_ou_ambos"`.

## Interface e exportação reproduzível

- **Seção dedicada e atalho contextual:** `#analise?secao=calibracao-multimetodo` acessível diretamente pela barra de seções da página Análise e pelo atalho contextual *Abrir calibração multimétodo na Análise* em `#avaliacoes-modulares`, com rolagem suave e foco acessível em `#calibracao-multimetodo`.
- **Visualização e filtros descritivos:** gráfico SVG acessível por par de métodos (sobreposições datadas vs. sem data), tabela agregada `by_method_pair` e inventário factual `method_pair_overlaps` com filtros combináveis por completude de datas (`todas` / `ambos_datados` / `data_ausente_em_um_ou_ambos`), origem compartilhada (`todas` / `com_origem_compartilhada` / `sem_origem_compartilhada`), seletor alfabético de par de métodos (`#calibration-pair-filter`) e busca textual por identificador ou rótulo (`#calibration-overlap-search` / `data-testid="calibration-overlap-search"`), preservando ordenação alfabética estrita, alvos de toque `>= 44px`, foco visível (`:focus-visible`), contador vivo (`data-testid="calibration-overlap-count"`), estado vazio acessível, ocultação de todos os filtros em `@media print` e restauração unificada (*Restaurar recorte de calibração*).
- **Exportação cliente-side:** pacotes reproduzíveis JSON (`hirs-ultra.analysis.multimethod-calibration/v1`) e CSV contendo cabeçalhos de proveniência, versão da ontologia e política explícita de abstenção.

## Comandos de verificação sintética reproduzível

```bash
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked evidence_multimethod_calibration
bash scripts/preflight --permissions
cd web && npx tsc --noEmit && npm run build
cd web && npx playwright test e2e/phase0.spec.ts --grep "HICA"
```
