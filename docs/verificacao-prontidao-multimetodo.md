# Verificação da auditoria de cobertura multimétodo e prontidão instrumental (HIMC)

Este documento registra o contrato descritivo e o roteiro reproduzível de verificação da fase **HIMC** (*Auditoria de Cobertura Multimétodo e Prontidão Instrumental*), construída sobre a revisão vigente do Human Identity Atlas e sobre a trilha de proveniência da fase HIPA.

## Escopo e garantias científicas

- **Somente descritivo:** todas as métricas são contagens estruturais puras (elementos ativos no Atlas, elementos com evidência consentida, multiplicidade de métodos observados, protocolos HMAA catalogados e bloqueios estruturais documentados).
- **Abstenção explícita de inferência conjunta:** a auditoria **não** calcula escore combinado, **não** gera índice ou nota percentual de prontidão, **não** estima precisão ou confiabilidade psicométrica, **não** realiza calibração e **não** autoriza diagnóstico ou ranqueamento.
- **Não independência explícita:** a coocorrência de dois métodos no mesmo elemento é registrada apenas como `coocorrencia_descritiva_sem_inferencia_de_concordancia`, preservando `independence: "nao_estabelecida_pela_proveniencia"`.
- **Proteção por consentimento ativo:** o endpoint exige consentimento pessoal ativo e retorna `403 Forbidden` antes do aceite ou imediatamente após a revogação.

## Contrato do endpoint `GET /api/personal/evidence/readiness-audit`

- `version`: `"1.0.0"`
- `schema`: `"hirs-ultra.evidence.readiness-audit/v1"`
- `ontology_release`: versão vigente da ontologia carregada no catálogo.
- `inference`: `"abstencao_sem_modelo_de_medicao_autorizado"`
- `independence`: `"nao_estabelecida_pela_proveniencia"`
- `readiness_policy`: `"descritivo_sem_indice_ou_autorizacao_inferencial"`
- `summary`: contagens puras (`active_atlas_elements`, `observed_elements`, `elements_single_method`, `elements_multi_method`, `elements_with_catalog_protocols`, `elements_without_catalog_protocols`, `elements_with_blockers`, `total_documented_blockers`, `distinct_method_pairs`).
- `elements`: lista ordenada alfabeticamente por `node_id` dos elementos ativos do Atlas com evidência consentida, contendo `revision`, `observed_methods`, `distinct_observed_methods`, `distinct_sources`, `shared_source_links`, `catalog_protocols` (campos reais de `catalog/hmaa-protocols.json`: `activity_id`, `title`, `method`, `eligibility`, `edition`, `guide_version`, `execution_mode`, `atlas_node`) e `documented_blockers`.
- `method_pairs`: pares ordenados deterministicamente `(method_a, method_b)` com `element_count` e `note: "coocorrencia_descritiva_sem_inferencia_de_concordancia"`.

## Definição dos bloqueios estruturais documentados

| Código | Condição factual verificada |
| --- | --- |
| `metodo_unico_observado` | O elemento possui vínculos consentidos de apenas 1 método distinto (`distinct_observed_methods < 2`). |
| `origem_comum_nao_independente` | Ao menos um vínculo do elemento compartilha a mesma fonte `(method, source_id)` com outro elemento do Atlas. |
| `sem_protocolo_calibrado_autorizado` | Nenhum protocolo HMAA mapeado ao elemento possui elegibilidade de calibração psicométrica autorizada (em conformidade com `docs/prontidao-instrumental.md`). |
| `sem_protocolo_catalogado_hmaa` | O elemento não possui protocolo HMAA mapeado em `catalog/hmaa-protocols.json`. |
| `sem_contexto_declarado` | Ao menos um vínculo consentido do elemento não possui contexto declarado. |
| `revisao_anterior_presente` | Ao menos um vínculo consentido do elemento referencia uma revisão anterior à revisão vigente do Atlas. |

## Interface na Análise e exportação reproduzível

- Acessível diretamente por `#analise?secao=prontidao-multimetodo`, pelo atalho contextual em `#painel` (*Evidências recentes* → `Abrir prontidão multimétodo na Análise`) e pela barra de navegação rápida da Análise (`Prontidão multimétodo`), com rolagem e foco automático na seção `#prontidao-multimetodo`.
- Inclui gráfico SVG acessível de distribuição estrutural, tabela alfabética por elemento com links para o Atlas, tabela de coocorrência descritiva de pares de métodos e exportação local em **JSON** (`hirs-auditoria-prontidao-multimetodo-YYYY-MM-DD.json`) e **CSV** (`hirs-auditoria-prontidao-multimetodo-YYYY-MM-DD.csv`) sob o esquema `hirs-ultra.analysis.readiness-audit/v1`.
- **Filtros descritivos interativos na tabela de elementos (Bloco 2):**
  - *Multiplicidade de métodos observados:* botões acessíveis (`aria-pressed`, alvo mínimo `44px`) para `Todos`, `1 método observado` e `2+ métodos observados`.
  - *Protocolos HMAA catalogados:* botões para `Todos`, `Com protocolo HMAA` e `Sem protocolo HMAA`.
  - *Bloqueio estrutural documentado:* seletor com `Todos os bloqueios` e cada código factual presente nos elementos observados.
  - Preserva ordenação estritamente alfabética por `node_id`, exibe contador vivo (`role="status"`, `data-testid="readiness-element-count"`), linha de estado vazio acessível quando a combinação resulta em zero elementos e botão `Limpar filtros de prontidão`, sem introduzir escores, rankings ou inferência.

## Comandos reproduzíveis de verificação sintética

```bash
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
cargo build --locked
bash scripts/preflight --permissions
/workspace/hirs-signoff/venv/bin/python -m unittest discover -s tests -q
cd web && npx tsc --noEmit && npm run build
~/.local/bin/gitleaks dir . --redact --exit-code 1
```
