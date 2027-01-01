# Revisão Estratégica Consolidada — Lotes Accelerated 11 a 15

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)  
**Escopo avaliado:** Lotes Accelerated 11 (PR #86), 12 (PR #87), 13 (PR #88), 14 (PR #89) e 15 (este ciclo).  
**Base metodológica:** `docs/perfil-accelerated-haes.md`, `docs/revisao-estrategica-lotes-06-10.md` e os registros individuais `docs/lote-accelerated-11.md` a `docs/lote-accelerated-15.md`.  
**Rigor factual:** todos os números abaixo provêm exclusivamente dos documentos de lote citados e da API de execuções do GitHub Actions do repositório `gasparcsneto/HIRS-Ultra`. Qualquer grandeza não instrumentada aparece explicitamente como **não medido**.

---

## 1. Medições consolidadas por lote (11–15)

### A. Bateria local de verificação (tempos de relógio no computador do agente)

| Lote | PR | Rust `cargo test` | Python `unittest` | Playwright local (`--retries=0`) | Regressões deixadas / testes removidos |
| --- | --- | ---: | ---: | ---: | ---: |
| **Lote 11** | #86 | 105,64 s (157 testes) | 120,65 s (378 testes) | 685,15 s na única execução integral verde de 250; outras execuções integrais tiveram 2 a 4 falhas transitórias (seção 3) | 0 / 0 |
| **Lote 12** | #87 | 105,75 s (157 testes) | 124,29 s (383 testes) | 703,89 s e 693,15 s (252 testes; duas execuções finais consecutivas verdes) | 0 / 0 |
| **Lote 13** | #88 | 104,49 s (157 testes) | 134,65 s (390 testes) | 724,94 s (256 testes) | 0 / 0 |
| **Lote 14** | #89 | 108,26 s (157 testes) | 137,28 s (390 testes) | 719,36 s (260 testes) | 0 / 0 |
| **Lote 15** | este ciclo | 105,15 s (157 testes) | 135,93 s (393 testes) | 713,54 s (261/262; o teste não alterado que falhou passou na reexecução do arquivo, 18/18) | 0 / 0 |

### B. Execuções da CI no GitHub Actions (workflow `Verificação da Fase 0`)

Durações calculadas entre `run_started_at` e `updated_at` de cada execução, consultadas na API em 2027-01-01.

| Lote | PR | CI `push` final (s / run) | CI `pull_request` final (s / run) | CI `push` na `main` após a mesclagem (s / run) | Observações factuais da CI |
| --- | --- | ---: | ---: | ---: | --- |
| **Lote 11** | #86 | 726 s (#741) | 644 s (#742) | 659 s (#743) | Shards rebalanceados; `pull_request` de 644 s é o menor tempo de CI de PR registrado até o Lote 14. |
| **Lote 12** | #87 | 660 s (#747) | 758 s (#748) | 648 s (#749) | `concurrency` cancelou pushes intermediários em 6–35 s. |
| **Lote 13** | #88 | 710 s (#754) | 670 s (#755) | 631 s (#756) | Pushes intermediários cancelados em 7–37 s. |
| **Lote 14** | #89 | 625 s (#759) | 731 s (#760) | 750 s (#761) | Pushes intermediários cancelados em 9–36 s. |
| **Lote 15** | este ciclo | não medido (a medir no PR) | não medido (a medir no PR) | não medido | Será registrado no relatório do PR após as duas execuções, sem commit adicional depois da CI. |

Referência do ciclo anterior: Lote 10, `push` 675 s (#733) e `pull_request` 688 s (#734).

- `pull_request` dos lotes 11 a 14: 644, 758, 670 e 731 s; mediana **700,5 s**; faixa de 644 a 758 s.
- `push` final dos lotes 11 a 14: 726, 660, 710 e 625 s; mediana **685 s**; faixa de 625 a 726 s.
- A diferença entre `push` e `pull_request` do mesmo SHA muda de sinal entre lotes (Lote 11: `push` 82 s mais longo; Lote 12: `pull_request` 98 s mais longo). Com quatro pares, essa variação é tratada como variação entre execuções, não como efeito do código.

### C. Evolução da cobertura de testes (Lotes 10 a 15)

| Lote | Rust | Python `unittest` | Playwright E2E (`--retries=0`) |
| --- | ---: | ---: | ---: |
| 10 (referência) | 157 | 358 | 248 |
| 11 | 157 | 378 | 250 |
| 12 | 157 | 383 | 252 |
| 13 | 157 | 390 | 256 |
| 14 | 157 | 390 | 260 |
| 15 | 157 | **393** | **262** |

- **Rust:** estável em **157** testes.
- **Python:** de **358** (Lote 10) para **393** no Lote 15.
- **Playwright E2E:** de **248** (Lote 10) para **262** no Lote 15.
- Nenhum teste foi removido e nenhuma asserção foi enfraquecida nos lotes 11 a 15, conforme os registros de cada lote. `--retries=0` foi mantido.

### D. Distribuição dos shards E2E

- Antes do Lote 11 (Lote 10), `chromium-desktop`: **37 / 41 / 40 / 6** testes por shard.
- Depois do Lote 11: **37 / 29 / 29 / 30**; Lote 12: **37 / 29 / 29 / 31**.
- No Lote 15, `--list` por projeto e shard: **37 / 29 / 41 / 24**, igual em `chromium-desktop` e `webkit-iphone`. O shard 3/4 reúne `hmaa-experimental0-c-labs.spec.ts` (10), `hmaa-journeys.spec.ts` (19) e `hmaa-protocols.spec.ts` (12). Os arquivos `unified-matrix-*.spec.ts` novos ficaram no shard 4/4. A duração por shard na CI do Lote 15 não foi medida nesta revisão.

---

## 2. Multiagente elástico nos lotes 11–15

- Nos lotes 11 a 15 não houve faixa paralela: cada lote foi executado por **1 agente executor e 1 agente revisor**, abaixo do limite de 3 agentes simultâneos.
- O piloto de duas faixas do ciclo anterior (Lote 09 + Faixa Paralela A) continua sendo a única execução elástica medida em tempo de relógio: 2 PRs em cerca de 50 min, 0 conflitos e 0 retrabalho de mesclagem.
- **Consumo de tokens e número de chamadas de agente:** **não medido**.
- **Tempo de CPU agregado:** **não medido**.
- Sem telemetria de tokens ou CPU, não há base medida para ampliar além de 3 agentes simultâneos. Mantém-se o limite atual.

---

## 3. Estabilidade das execuções E2E locais

- **Lote 11:** das execuções integrais concluídas na branch, apenas uma passou integralmente; houve execuções com 2 a 4 falhas transitórias. A `main` `c6cbc0d2` sem alterações também teve 2 falhas em 248 testes. A CI em shards sobre o SHA exato foi usada como critério decisivo, e o PR #86 passou nas duas execuções.
- **Lote 12 (diagnóstico):** duas linhas de base na `main` passaram 250/250 (714,08 s e 721,08 s) e as duas execuções finais passaram 252/252. A carga média máxima de 1 min foi 6,52 em 8 CPUs, com CPU ociosa mínima de 27,2%. As evidências apontaram **pausas da máquina virtual inteira**, externas aos testes: um monitor de 1 s registrou um intervalo de 90,92 s nos relógios monotônico e de parede no mesmo segundo em que dois testes que falharam gravaram seus artefatos. Não houve alteração em testes, prazos, tentativas ou configuração do Playwright.
- **Lotes 13 e 14:** uma execução integral cada, ambas 100% verdes (256/256 e 260/260).
- Conclusão: a instabilidade local observada no Lote 11 não foi atribuída ao código. O risco de novas pausas da máquina permanece, e a CI sobre o SHA exato continua decisiva.

---

## 4. Riscos observados nos lotes 11–15

1. **Divergência de contagem entre o explorador e a CLI:** o explorador `#matriz-unificada` mostrava 1.119 nós (151 "apenas SKAE") e a CLI 1.120 (152). A causa, corrigida no Lote 15, era a omissão dos instrumentos de `catalog/registry.json` no cruzamento do navegador. Um teste E2E de paridade nó a nó passa a detectar divergências futuras.
2. **Desequilíbrio dos shards E2E:** a distribuição voltou a **37 / 29 / 41 / 24** por navegador no Lote 15, com o shard 3/4 concentrando 41 testes.
3. **Pausas da máquina virtual local:** podem causar falhas transitórias na suíte E2E local; não justificam aumentar prazos nem adicionar tentativas.
4. **Variação entre execuções da CI:** `push` e `pull_request` do mesmo SHA diferiram em até 98 s nos lotes 11 a 14; comparações devem usar medianas.
5. **Ausência de telemetria de tokens e CPU por agente:** impede comparar custo entre configuração elástica e configuração de dois agentes.

---

## 5. Prioridades recomendadas para os lotes 16–20

### A. Itens autônomos recomendados (dados sintéticos, sem bloqueio humano)

1. **Rebalancear os shards E2E** a partir da distribuição medida no Lote 15 (37 / 29 / 41 / 24), movendo testes entre arquivos sem alterar corpos nem asserções, e medir a duração por shard na CI.
2. **Estender a conferência de paridade explorador ↔ CLI** a outras contagens descritivas exibidas nas visões de catálogo, sempre derivando o valor esperado dos catálogos.
3. **Melhorias descritivas nas visões de análise de evidências** já existentes (navegação entre o explorador, a auditoria de catálogos, o pacote arquivável e o comparador), sem nova camada de verificação e sem inferência conjunta ou clínica.
4. **Registrar tempos de fila e de execução da CI separadamente** nos documentos de lote, mantendo "não medido" para métricas não expostas.
5. **Instrumentar, se o ambiente expuser, tokens e CPU por agente** antes de qualquer nova avaliação do modo multiagente.

### B. Itens que exigem decisão ou revisão humana de Gaspar (não automatizar)

1. **Decisão editorial sobre os 6 localizadores/DOIs normalizados compartilhados por múltiplos IDs** em `catalog/ontology.json` (apontados por `scripts/audit_scientific_references.py`; nunca fundir nem excluir automaticamente).
2. **Decisão científica sobre as 3 fontes não referenciadas e os 6 indicadores sem operacionalização** em `catalog/ontology.json` (apontados por `scripts/audit_ontology_integrity.py`).
3. **Curadoria instrumental, revisão humana de itens IPIP e decisões de licença/edição** registradas em `HUMAN_ACTION_REQUIRED.md` e `docs/revisao-humana-ipip.md`.
4. **Revisão profissional de tradução/reconciliação TPAE e definição de pilotos empíricos com participantes reais** (fora do escopo autônomo com dados sintéticos; exigem protocolo ético e validação humana especializada).
5. **Regra de vínculo entre a matriz de currículo e os nós ontológicos** do resumo unificado (registrada como pendente no Lote 13).
6. **Decisão futura sobre ampliação acima de 3 agentes simultâneos:** só avaliar 4 agentes se houver medição comprovando ganho sem aumento de retrabalho ou custo.
