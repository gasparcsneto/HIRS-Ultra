# Revisão Estratégica Consolidada — Lotes Accelerated 01 a 05

Esta revisão estratégica cumpre a diretriz da metodologia Accelerated de realizar uma avaliação consolidada a cada cinco lotes. Todos os valores numéricos abaixo provêm **exclusivamente** dos relatórios medidos de cada lote (`docs/lote-accelerated-01.md` a `docs/lote-accelerated-05.md`), da linha de base em `docs/perfil-accelerated-haes.md` e dos registros reais de execução do GitHub Actions (`Verificação da Fase 0`). Nenhuma métrica não medida é estimada ou extrapolada; campos sem medição aparecem explicitamente como **não medido**.

## 1. Tabela consolidada de medições reais (Lotes 01–05)

| Métrica medida | Lote 01 (PR #74) | Lote 02 (PR #75) | Lote 03 (PR #76) | Lote 04 (PR #77) | Lote 05 (este PR) |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Foco principal** | Ergonomia UI, navegação e filtros | Verificação HIAC + motor HIRP (5 artefatos) | Verificação HICG + HISI, HIRP (8 artefatos) + auditoria da ontologia | Auditorias de referências e protocolos/indicadores + Playwright dual-port | Custódia HIAG + HIRP (11 artefatos) para catálogos + CLI composta + revisão estratégica |
| **Entregas concluídas** | 7 | 6 | 6 | 5 | 6 |
| **Planejamento + implementação + verificação direcionada (s)** | 321,30 | 782,92 | 1195,97 | 547,34 | 592,02 |
| **Compilação na bateria integral (`tsc` + `vite build` + `cargo build`) (s)** | 17,87 | 18,93 | 18,03 | 19,15 | 19,72 |
| **`cargo test --locked` (s / testes)** | 107,67 (156) | 110,19 (156) | 103,44 (156) | 106,85 (156) | 114,05 (156) |
| **Python `unittest` (s / testes)** | 112,80 (298) | 113,18 (302) | 111,57 (309) | 114,73 (316) | 116,73 (323) |
| **Playwright integral `--retries=0` (s / testes)** | 1248,70 (224) | 1281,17 (226) | 1282,38 (228) | 707,43 (230)* | 708,36 (232) |
| **Baterias integrais locais executadas** | 1 | 1 | 1 | 2 (1 remediação) | 1 |
| **Remediações após falha na bateria integral** | 0 | 0 | 0 | 1 (estouro 320 px) | 0 |
| **Espera da CI no GitHub Actions — `push` final (s)** | 1766 | 1444 | 2061 | 1496 | a medir após PR |
| **Espera da CI no GitHub Actions — `pull_request` final (s)** | 1998 | 1825 | 1692 | 1225 | a medir após PR |
| **Regressões deixadas ou testes removidos** | 0 | 0 | 0 | 0 | 0 |
| **Tokens e custos** | não medido | não medido | não medido | não medido | não medido |

\* No Lote 04 houve uma rodada integral inicial de `724,48 s` que capturou regressão de largura em 320 px em `#auditoria-catalogos`, seguida de verificação direcionada (`9,90 s`) e rodada final integral verde de `707,43 s` (230/230).

### Evolução acumulada nos 5 lotes

- **Total de entregas integradas:** **30 entregas** em 5 lotes (média medida de 6,0 entregas por lote).
- **Crescimento líquido de cobertura de testes (sem remover nenhum teste):**
  - Rust: `156` → `156` testes (estável, sem alteração de backend Rust necessária nos lotes 01–05).
  - Python `unittest`: `298` → `323` testes (**+25 testes determinísticos**).
  - Playwright E2E (`--retries=0`, Chromium desktop + WebKit iPhone): `222` (antes do Lote 01) → `232` testes (**+10 testes E2E**).
- **Ganho medido de tempo na verificação local (Lote 04 → Lote 05):**
  - Playwright local caiu de `1282,38 s` (21,4 min no Lote 03, 228 testes) para `707,43 s` (11,8 min no Lote 04, 230 testes) e `708,36 s` (11,8 min no Lote 05, 232 testes) — redução medida de **-44,8%** (-9,6 min por bateria integral), mantendo `--retries=0` e ampliando a suíte em +4 testes.
  - Na CI do GitHub Actions, o evento `pull_request` do commit final caiu de `1692–1998 s` (28,2–33,3 min nos Lotes 01–03) para `1225 s` (20,4 min no Lote 04).

## 2. Comparação factual com o perfil Equilibrado

Somente células com medição real documentada são preenchidas; demais métricas permanecem como **não medido** para evitar qualquer declaração não comprovada de ganho.

| Métrica | Perfil Equilibrado | Perfil Accelerated (Lotes 01–05 medidos) |
| --- | --- | --- |
| Tempo total por lote completo | não medido | medido por etapa nos Lotes 01–05 (ver tabela acima) |
| Tempo efetivo de implementação por lote | não medido | 321,30 s a 1195,97 s (mediana: 592,02 s) |
| Tempo de compilação (`tsc` + `vite` + `cargo build`) | não medido | 17,87 s a 19,72 s por bateria integral |
| Tempo de Playwright integral local (`--retries=0`) | não medido em lote; linha de base pré-dual-port: 1248,70 s a 1282,38 s (20,8–21,4 min) | 707,43 s a 708,36 s (11,8 min) após Lote 04 (-44,8% medido) |
| Tempo de espera da CI (`pull_request` final) | não medido em lote; PR #73 (setup CI): 1597 s | 1225 s a 1998 s (1225 s no Lote 04) |
| Quantidade de baterias integrais por lote | não medido | 1 nos Lotes 01, 02, 03 e 05; 2 no Lote 04 (total: 6 baterias para 30 entregas) |
| Quantidade de remediações | não medido | 1 em 5 lotes (Lote 04, 320 px) |
| Quantidade de chamadas aos agentes / tokens / custos | não medido | não medido |

## 3. Riscos observados nos Lotes 01–05 e mitigações

1. **Execuções intermediárias de CI em `push` por publicação fatiada (4 arquivos por chamada):**
   - *Observação factual:* nos Lotes 02, 03 e 04, a publicação em múltiplos commits parciais na branch `feat/*` disparou execuções de `push` na CI em commits incompletos (por exemplo, `01ff0561` no Lote 02, `e8a939fe` no Lote 03 e `664607d1` no Lote 04 falharam antes do envio dos arquivos restantes do lote, consumindo minutos de runner sem sinal útil).
   - *Mitigação recomendada:* ordenar os lotes de envio de modo que arquivos independentes/documentação subam primeiro e código + testes correspondentes subam juntos quando couberem no limite de 4 arquivos, ou avaliar cancelamento de execuções obsoletas via `concurrency` apenas em branches `feat/*` (preservando os eventos `push`/`pull_request` e todos os nomes de jobs obrigatórios).
2. **Desalinhamento de campos de esquema entre lotes consecutivos:**
   - *Observação factual:* o auditor `ontology-integrity-audit/v1` criado no Lote 03 não emitia o campo `private_fields_excluded`, o que fez o verificador unificado do Lote 04 (`verify_catalog_audit`) marcar a saída viva da ontologia como inválida.
   - *Mitigação aplicada no Lote 05:* compatibilidade retroativa com varredura recursiva de chaves PII proibidas em Python e WebCrypto, validada por testes contra a saída viva real de todos os 3 auditores.
3. **Regressão de largura móvel (320 px) no Lote 04:**
   - *Observação factual:* um estouro horizontal em 320 px passou sem teste direcionado e só foi detectado na bateria integral do Lote 04, custando uma segunda rodada completa de Playwright (`+724,48 s`).
   - *Mitigação aplicada:* incluir asserção explícita de `scrollWidth <= clientWidth` em 320 px já nos testes Playwright direcionados durante o lote (no Lote 05 o resultado foi 0 remediações).
4. **Crescimento contínuo da suíte E2E (`phase0.spec.ts` > 9.300 linhas):**
   - *Observação factual:* mesmo com 2 workers dual-port, cada rodada integral leva ~11,8 min porque os dois projetos (`chromium-desktop` e `webkit-iphone`) rodam em um único arquivo monolítico.
   - *Mitigação futura:* particionar novos testes E2E em arquivos dedicados por domínio (`web/e2e/catalog-governance.spec.ts`, etc.) para permitir melhor balanceamento pelos workers do Playwright sem remover nenhum teste.

## 4. Prioridades recomendadas (próximos lotes)

### A. Itens autônomos recomendados (dados sintéticos, sem bloqueio humano)

1. **Particionamento seguro dos testes E2E e aceleração da CI:** extrair novos testes E2E para arquivos separados por módulo (mantendo 100% dos testes existentes intactos) e avaliar paralelização segura dos testes na CI sem alterar os nomes dos jobs obrigatórios (`Testes sintéticos`, `Varredura de segredos`, `Resultado da verificação`).
2. **Verificação WebCrypto do resumo composto de governança de catálogos (`catalog-governance-summary/v1`):** estender `#auditoria-catalogos` para verificar também o resumo composto gerado por `scripts/audit_catalog_governance.py`, com relatório imprimível HTML e exportação descritiva.
3. **Auditoria determinística dos catálogos auxiliares restantes:** cobrir integralmente integridade estrutural/referencial de `catalog/scientific-classes.json`, `catalog/sire.json`, `catalog/reading.json` e `catalog/modules.json` com relatório unificado e integração ao motor HIRP.

### B. Itens que exigem decisão ou revisão humana de Gaspar (não automatizar)

1. **Curadoria instrumental, revisão humana de itens IPIP e decisões de licença/edição:** registrados em `HUMAN_ACTION_REQUIRED.md` e `docs/revisao-humana-ipip.md`.
2. **Revisão científica dos achados descritivos já levantados pelos auditores determinísticos:**
   - **6 localizadores/DOIs normalizados compartilhados por múltiplos IDs** detectados por `scripts/audit_scientific_references.py` (requerem decisão editorial humana; nunca fundir automaticamente).
   - **3 fontes não referenciadas** em `catalog/ontology.json` e **6 indicadores sem operacionalização** detectados por `scripts/audit_ontology_integrity.py`.
3. **Revisão profissional de tradução/reconciliação TPAE e pilotos empíricos com dados reais:** fora do escopo autônomo com dados sintéticos; dependem de validação humana especializada e protocolo ético/clínico externo.
