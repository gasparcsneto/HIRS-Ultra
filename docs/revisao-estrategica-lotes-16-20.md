# Revisão Estratégica Consolidada — Lotes Accelerated 16 a 20

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)  
**Escopo avaliado:** Lotes Accelerated 16 (PR #91), 17 (PR #92), 18 (PR #93), 19 (PR #94) e 20 (este ciclo).  
**Base metodológica:** `docs/perfil-accelerated-haes.md`, `docs/revisao-estrategica-lotes-11-15.md` e os registros individuais `docs/lote-accelerated-16.md` a `docs/lote-accelerated-20.md`.  
**Rigor factual:** todos os números abaixo provêm exclusivamente dos documentos de lote citados e da API de execuções e de jobs do GitHub Actions do repositório `gasparcsneto/HIRS-Ultra`. Qualquer grandeza não instrumentada aparece explicitamente como **não medido**.

---

## 1. Medições consolidadas por lote (16–20)

### A. Bateria local de verificação (tempos de relógio no computador do agente)

| Lote | PR | Rust `cargo test` | Python `unittest` | Playwright local (`--retries=0`) | Regressões deixadas / testes removidos |
| --- | --- | ---: | ---: | ---: | ---: |
| **Lote 16** | #91 | 133,49 s (157 testes) | 136,73 s (397 testes) | 742,27 s (264/264) | 0 / 0 |
| **Lote 17** | #92 | 134,83 s (157 testes) | 137,39 s (397 testes) | 759,07 s (266/266) | 0 / 0 |
| **Lote 18** | #93 | 130,97 s (157 testes) | 141,60 s (397 testes) | 771,14 s (270/270) | 0 / 0 |
| **Lote 19** | #94 | 133,29 s (157 testes) | 141,84 s (402 testes) | 765,03 s (272/272) | 0 / 0 |
| **Lote 20** | este ciclo | 132,24 s (157 testes) | 139,85 s (402 testes) | 754,17 s (274/274) | 0 / 0 |

### B. Execuções da CI no GitHub Actions (workflow `Verificação da Fase 0`)

Duração da execução = `updated_at − run_started_at`. Em todas as execuções abaixo, `created_at` e `run_started_at` coincidem no segundo, então a fila da execução é 0 s. A espera até o primeiro job = início do primeiro job − `created_at` da execução; ela inclui a espera pelo grupo de concorrência, que não aparece na fila da execução.

| Lote | PR | CI `push` final (s / run) | Espera até o primeiro job, `push` (s) | CI `pull_request` final (s / run) | CI `push` na `main` após a mesclagem (s / run) | Observações factuais da CI |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| **Lote 16** | #91 | 750 s (#769) | 24 | 599 s (#770) | 723 s (#771) | Shards igualados em 33 testes por shard. |
| **Lote 17** | #92 | 727 s (#778) | 10 | 648 s (#779) | 625 s (#780) | Shards redistribuídos pela duração medida. |
| **Lote 18** | #93 | 684 s (#783) | 15 | 704 s (#784) | 565 s (#785) | Sem alteração de shards. |
| **Lote 19** | #94 | 912 s (#789) | **304** | 714 s (#790) | 716 s (#791) | A execução #786, criada pela criação da branch, levou 318 s para concluir o cancelamento (seção 4). |
| **Lote 20** | este ciclo | não medido (a medir no PR) | não medido (a medir no PR) | não medido (a medir no PR) | não medido | Será registrado no relatório do PR após as duas execuções, sem commit adicional depois da CI. |

Referência do ciclo anterior: Lote 15, `push` 671 s (#764) e `pull_request` 684 s (#765).

- `pull_request` dos lotes 16 a 19: 599, 648, 704 e 714 s; mediana **676 s**; faixa de 599 a 714 s.
- `push` final dos lotes 16 a 19: 750, 727, 684 e 912 s; mediana **738,5 s**; faixa de 684 a 912 s.
- Descontada a espera até o primeiro job, o `push` #789 do Lote 19 levou 912 − 304 = **608 s** do início do primeiro job ao fim da execução. Com essa correção, os `push` dos lotes 16 a 19 ficam em 726, 717, 669 e 608 s do primeiro job ao fim. Essa diferença é calculada a partir dos horários da API e não separa variação de runner de efeito do código.
- No `push` #769 do Lote 16, a fila de um job chegou a 96 s, enquanto os demais jobs ficaram entre 2 e 4 s.

### C. Evolução da cobertura de testes (Lotes 15 a 20)

| Lote | Rust | Python `unittest` | Playwright E2E (`--retries=0`) |
| --- | ---: | ---: | ---: |
| 15 (referência) | 157 | 393 | 262 |
| 16 | 157 | 397 | 264 |
| 17 | 157 | 397 | 266 |
| 18 | 157 | 397 | 270 |
| 19 | 157 | 402 | 272 |
| 20 | 157 | 402 | **274** |

- **Rust:** estável em **157** testes.
- **Python:** de **393** (Lote 15) para **402** no Lote 19; os 5 testes novos do Lote 19 são do seletor de testes afetados.
- **Playwright E2E:** de **262** (Lote 15) para **272** no Lote 19.
- Nenhum teste foi removido e nenhuma asserção foi enfraquecida nos lotes 16 a 20, conforme os registros de cada lote. Os arquivos `protocol-reports.spec.ts` e `skae-lineage-reports.spec.ts`, esvaziados no Lote 17, tiveram todos os seus testes movidos para `hmaa-experimental0-b-memoryz.spec.ts`. `--retries=0` foi mantido.

---

## 2. Shards E2E: trabalho feito e retorno decrescente

| Momento | Testes por shard (`chromium-desktop`, igual em `webkit-iphone`) | Maior suíte de shard na CI `push` | Maior suíte de shard na CI `pull_request` |
| --- | --- | --- | --- |
| Lote 15 (antes do Lote 16) | 37 / 29 / 41 / 24 | não registrado na revisão 11–15 | não registrado na revisão 11–15 |
| Lote 16 (igualdade de contagem) | 33 / 33 / 33 / 33 | 223 s (#769, webkit-iphone 2/4) | 243 s (#770, webkit-iphone 2/4) |
| Lote 17 (pela duração medida) | 34 / 39 / 30 / 30 | 209 s (#778, webkit-iphone 2/4) | 226 s (#779, webkit-iphone 4/4) |
| Lote 19 | não registrado no documento do lote | 230 s (#789, webkit-iphone 4/4) | 199 s (#790, webkit-iphone 2/4) |
| Lote 20 (com o teste novo) | 35 / 40 / 30 / 32 | a medir no PR | a medir no PR |

- O Lote 16 reduziu a maior suíte de shard de 287 s para 223 s no `push` da `main` anterior, conforme o relatório do Lote 16. O Lote 17 reduziu a maior suíte de 223 s para 209 s no `push` e de 243 s para 226 s no `pull_request`.
- Depois do Lote 17, o shard mais longo variou entre execuções: no Lote 19, 230 s no `push` e 199 s no `pull_request`. A duração total da CI depende também dos jobs anteriores aos shards (`rust-web` levou de 318 s a 438 s nas execuções dos lotes 16 a 19) e da variação entre execuções.
- Conclusão: novos ajustes de shards têm retorno pequeno diante da variação entre execuções. Os shards não foram alterados nos lotes 18, 19 e 20.

---

## 3. Paridade e navegação descritiva

- **Paridade (Lotes 15 e 16):** o Lote 15 corrigiu a divergência de 1.119 contra 1.120 nós, causada pela omissão dos instrumentos de `catalog/registry.json` no explorador. O Lote 16 estendeu a conferência às contagens por macrodomínio e aos totais das visões de catálogo, derivando os valores dos catálogos. **Nenhuma divergência de contagem foi encontrada**; houve apenas uma divergência de rótulo (`sem_macrodominio` na auditoria contra `Sem macrodomínio` no explorador), corrigida na auditoria.
- **Navegação (Lotes 17 a 20):**
  - Lote 17: filtros do explorador `#matriz-unificada` registrados no endereço e atalho por macrodomínio a partir da auditoria de catálogos.
  - Lote 18: filtros da linhagem SKAE registrados no endereço, com recorte por constructo, e atalho "SKAE" por nó; navegação compacta entre seções de `#analise`, com os filtros passando de 1654 px para 828 px do topo em 320 px.
  - Lote 19: filtros da biblioteca de protocolos HMAA registrados no endereço, com recorte por nó, e atalho "Protocolos" por nó.
  - Lote 20: atalhos recíprocos por nó entre a linhagem SKAE recortada por constructo e a biblioteca de protocolos recortada por nó.
- Todas essas mudanças são descritivas, não alteram contagens, exportações ou esquemas e mantêm a abstenção explícita de inferência conjunta ou clínica.
- **Seletor de testes (Lote 19):** `scripts/testes_afetados.py` deixou de escolher a bateria integral por causa de `web/node_modules` como link simbólico não rastreado.

---

## 4. Espera da CI causada pela criação da branch (Lote 19)

- No `push` #789, o primeiro job começou 304 s depois da criação da execução. A execução #786, gerada pela criação da branch `feat/hirs-accelerated-batch-19` no SHA da `main` `664a2e59`, foi cancelada pelo `cancel-in-progress`, mas seu job Python ficou 300 s sem etapas registradas antes de terminar como `cancelled`. #789 iniciou seus jobs 3 s depois do fim de #786.
- O `cancel-in-progress` para pushes em `feat/*` já estava ativo. O Lote 20 passou a pular todos os jobs quando um push cria uma branch `feat/*` sem commits novos, porque esse SHA já foi verificado no push da `main`. Os eventos `push` e `pull_request` e todos os checks continuam para qualquer SHA com commits novos.
- A medição depois da mudança fica no relatório do PR do Lote 20.

---

## 5. Multiagente elástico nos lotes 16–20

- Nos lotes 16 a 20 não houve faixa paralela: cada lote foi executado por **1 agente executor e 1 agente revisor**, abaixo do limite de 3 agentes simultâneos.
- O piloto de duas faixas do ciclo dos lotes 06–10 continua sendo a única execução elástica medida em tempo de relógio.
- **Consumo de tokens e número de chamadas de agente:** **não medido**.
- **Tempo de CPU agregado:** **não medido**.
- Sem telemetria de tokens ou CPU, não há base medida para ampliar além de 3 agentes simultâneos. Mantém-se o limite atual.

---

## 6. Riscos observados nos lotes 16–20

1. **Cancelamento lento de job na CI:** um job cancelado que demora a terminar mantém o grupo de concorrência e atrasa o SHA seguinte. A criação da branch era a origem observada; commits intermediários com commits novos continuam podendo iniciar jobs.
2. **Variação entre execuções da CI:** `push` e `pull_request` do mesmo SHA diferiram em até 198 s no Lote 19 (912 s contra 714 s), dos quais 304 s são a espera até o primeiro job. Comparações devem usar medianas e separar essa espera.
3. **Pausas da máquina virtual local:** continuam possíveis na suíte E2E local; não justificam aumentar prazos nem adicionar tentativas. A CI sobre o SHA exato continua decisiva.
4. **Ausência de telemetria de tokens e CPU por agente.**

---

## 7. Prioridades recomendadas para os lotes 21–25

### A. Itens autônomos recomendados (dados sintéticos, sem bloqueio humano)

1. **Confirmar a correção da espera da CI** com as execuções dos próximos lotes, registrando a espera até o primeiro job do `push` final e a conclusão da execução de criação da branch; se um commit intermediário com commits novos voltar a atrasar o SHA final, investigar esse caso separadamente.
2. **Registrar, nos documentos de lote, a duração da CI separando a espera até o primeiro job**, além da fila e da execução já registradas.
3. **Melhorias descritivas nas visões de análise de evidências** já existentes, somente quando houver lacuna de navegação clara, sem nova camada de verificação e sem inferência conjunta ou clínica.
4. **Não redistribuir shards E2E** salvo se a maior suíte de shard crescer de forma consistente em várias execuções da CI.
5. **Instrumentar, se o ambiente expuser, tokens e CPU por agente** antes de qualquer nova avaliação do modo multiagente.

### B. Itens que exigem decisão ou revisão humana de Gaspar (não automatizar)

1. **Decisão editorial sobre os 6 localizadores/DOIs normalizados compartilhados por múltiplos IDs** em `catalog/ontology.json` (apontados por `scripts/audit_scientific_references.py`; nunca fundir nem excluir automaticamente).
2. **Decisão científica sobre as 3 fontes não referenciadas e os 6 indicadores sem operacionalização** em `catalog/ontology.json` (apontados por `scripts/audit_ontology_integrity.py`).
3. **Curadoria instrumental, revisão humana de itens IPIP e decisões de licença/edição** registradas em `HUMAN_ACTION_REQUIRED.md` e `docs/revisao-humana-ipip.md`.
4. **Revisão profissional de tradução/reconciliação TPAE e definição de pilotos empíricos com participantes reais** (fora do escopo autônomo com dados sintéticos; exigem protocolo ético e validação humana especializada).
5. **Regra de vínculo entre a matriz de currículo e os nós ontológicos** do resumo unificado (registrada como pendente no Lote 13).
6. **Decisão futura sobre ampliação acima de 3 agentes simultâneos:** só avaliar 4 agentes se houver medição comprovando ganho sem aumento de retrabalho ou custo.
