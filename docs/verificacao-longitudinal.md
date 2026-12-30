# Verificação da auditoria longitudinal e multimétodo (HILT)

Este documento registra o contrato técnico, as garantias de rigor científico e
os procedimentos sintéticos de verificação da fase **HILT** (*Auditoria
Longitudinal e Multimétodo de Evidências Descritivas*), empilhada sobre a visão
descritiva da fase HIAV (`#analise`) e a base científica HISD.

## Escopo e propósito

A fase HILT amplia a análise descritiva de cobertura agregada por elemento para
uma auditoria por observação vinculada ao longo do tempo, restrita à revisão
ativa do Human Identity Atlas e operada estritamente sob consentimento ativo da
pesquisa pessoal.

Os entregáveis incluem:

1. Endpoint somente leitura `GET /api/personal/evidence/timeline` em Rust
   (`server/src/storage/evidence.rs` e `server/src/http.rs`).
2. Seção `#auditoria-longitudinal` em `#analise` (`web/src/analysis.tsx`),
   com gráfico SVG clicável por `result_kind`, filtros de intervalo de datas
   (`de` e `ate`) sincronizados na URL, auditoria alfabética de repetições e
   ocasiões, episódios declarados por elemento e contexto e linha do tempo
   descritiva das observações.
3. Exportação descritiva client-side em JSON e CSV sob o esquema
   `hirs-ultra.analysis.longitudinal-timeline/v1`, preservando proveniência,
   filtros ativos, revisões omitidas e nota explícita de abstenção.
4. Atalho direto de `#historico` para `#analise?secao=auditoria-longitudinal`.

## Contrato de `GET /api/personal/evidence/timeline`

- **Acesso e consentimento:** exige sessão válida e consentimento ativo da
  pesquisa pessoal; em ausência ou revogação de consentimento, retorna erro de
  autorização sem expor registros.
- **Restrição à revisão ativa:** inclui exclusivamente vínculos associados à
  revisão atual de cada nó da ontologia e informa explicitamente a contagem de
  vínculos de revisões anteriores omitidos (`omitted_previous_revisions`).
- **Campos de proveniência e abstenção:**
  - `version`: versão do contrato (`"1.0.0"`).
  - `ontology_release`: versão ativa da ontologia do Atlas.
  - `inference`: `"abstencao_sem_modelo_de_medicao_autorizado"`.
  - `independence`: `"nao_estabelecida_pela_proveniencia"`.
  - Contagens descritivas: `active_revision_links`, `distinct_sources`,
    `distinct_observation_dates`, `missing_context_links` e mapa
    `result_kinds`.
  - `entries`: observações ordenadas cronologicamente com `link_id`,
    `node_id`, `node_revision`, `observed_at`, `linked_at`, `method`,
    `result_kind`, `direction`, `context`, `source_id` e `evidence`.

## Garantias de rigor científico e abstenção

Toda a superfície de API, interface, exportação (JSON/CSV) e impressão observa
estritamente a abstenção de inferência conjunta:

- **Sem escore combinado ou ranking:** elementos, repetições e episódios são
  ordenados estritamente em ordem alfabética pelo rótulo do catálogo.
- **Sem inferência longitudinal:** a contagem de ocasiões distintas (`1`,
  `2`, `3+ ocasiões distintas`) e o intervalo em dias registram apenas
  cobertura temporal da coleta — não provam estabilidade, mudança psicológica,
  inclinação ou tendência longitudinal.
- **Sem hierarquia de evidência entre métodos:** `result_kind` identifica
  apenas a proveniência declarada (`observacao_descritiva`,
  `experimento_original`, `resultado_externo_declarado`), sem atribuir peso
  psicométrico ou equivalência entre métodos.
- **Sem estimativa de concordância ou validade clínica:** o agrupamento
  *Episódios declarados por elemento e contexto* registra apenas contagens de
  vínculos `relacionada`, `contraria` e `inconclusiva` e sinaliza
  descritivamente quando vínculos relacionados e contrários coexistem no mesmo
  elemento e contexto. A coexistência ou ausência de discordância declarada não
  estima concordância, confiabilidade, convergência nem diagnóstico.
- **Validação segura de filtros:** intervalos com data inicial posterior à data
  final (`de > ate`) exibem aviso descritivo acessível sem erro de execução e
  podem ser limpos em um clique.

## Verificação reproduzível com dados sintéticos

Todos os testes utilizam exclusivamente registros sintéticos gerados em tempo
de execução. Para validar o bloco completo da fase HILT:

```bash
bash scripts/preflight --permissions
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
python3 -m unittest discover -s tests -v
(cd web && npx tsc --noEmit && npm run build)
gitleaks dir . --redact --exit-code 1
(cd web && npx playwright test --project=chromium-desktop --project=webkit-iphone)
```

As verificações de interface cobrem desktop e viewport móvel (`320x740`),
assegurando alvos táteis mínimos de `44 px`, foco visível, zero estouro
horizontal e zero erros de console ou página.
