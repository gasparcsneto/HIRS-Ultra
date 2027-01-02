# Revisão Estratégica Consolidada — Lotes Accelerated 26 a 31

**Data:** 2027-01-02 (America/Sao_Paulo, UTC-3)  
**Escopo avaliado:** Lotes Accelerated 26 (PR #101), 27 (PR #102), 28 (PR #103), 29 (PR #104), 30 (PR #106) e 31 (PR #107), além do registro da autorização permanente (PR #105). O lote atual é o 32 (seção 3).  
**Base metodológica:** `docs/perfil-accelerated-haes.md`, `docs/revisao-estrategica-lotes-21-25.md` e os registros individuais `docs/lote-accelerated-26.md` a `docs/lote-accelerated-31.md`. Base do código: `main` em `ca3867f1f1cfb3e5e42ca95aa1a74676a5f4e15a`.  
**Rigor factual:** todos os números abaixo provêm exclusivamente dos documentos de lote citados, do histórico de mesclagens da `main`, dos registros locais de verificação preservados fora do repositório e da API pública de PRs, execuções e jobs do GitHub Actions do repositório `gasparcsneto/HIRS-Ultra`, lida neste ciclo em 2027-01-02. Os problemas operacionais de acompanhamento da CI e de aprovação de envios também são os informados para este ciclo pela coordenação. Qualquer grandeza não instrumentada aparece explicitamente como **não medido**.

---

## 1. Medições consolidadas por lote (26–31)

### A. Bateria local de verificação (tempos de relógio no computador do agente)

| Lote | PR | Rust `cargo test` | Python `unittest` | Playwright local (`--retries=0`) | Blocos integrais | Regressões deixadas / testes removidos |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| **Lote 26** | #101 | 131,07 s (157 testes) | 154,27 s (418 testes) | 774,58 s (284/284) | 1 | 0 / 0 |
| **Lote 27** | #102 | 137,48 s (157 testes) | 154,39 s (418 testes) | 796,07 s (284/284) | 1 | 0 / 0 |
| **Lote 28** | #103 | 131,48 s (157 testes) | 148,96 s (418 testes) | 799,14 s (284/284) | 1 | 0 / 0 |
| **Lote 29** | #104 | 131,99 s (157 testes) | 151,67 s (423 testes) | 767,72 s (284/284) | 1 | 0 / 0 |
| **Lote 30** | #106 | 137,85 s (157 testes) | 152,91 s (435 testes) | 787,68 s (284/284) | 1 | 0 / 0 |
| **Lote 31** | #107 | 129,29 s (157 testes) | 162,58 s (440 testes) | 786,99 s (286/286) | 1 | 0 / 0 |

- Os tempos são os do bloco integral final de cada lote, registrado no documento do lote. Os blocos integrais dos Lotes 26 a 30 duraram 1112 s, 1145 s, 1114 s, 1107 s e 1133 s, respectivamente. A duração total do bloco do Lote 31 não está registrada em `docs/lote-accelerated-31.md`: **não medido** nesse documento.
- O Playwright local foi a etapa mais longa de todos os blocos, entre 767,72 s e 799,14 s.
- No Lote 29, a suíte Python também foi executada antes da criação dos testes novos (418 aprovados). No Lote 30, a primeira execução da suíte Python apontou ponteiros desatualizados de `catalog/hmaa-guide-family.json`, corrigidos antes do bloco integral (seção 4).

### B. Tempo de relógio por lote

Intervalos calculados a partir dos horários dos commits de mesclagem na `main`, dos commits publicados e do campo `merged_at` da API do GitHub, convertidos para UTC-3. Incluem implementação, verificação, publicação e espera da CI; não separam tempo de trabalho de tempo de espera. Em algumas mesclagens, o horário do commit no Git difere em 1 s do `merged_at`; a coluna da mesclagem anterior usa o Git, e a coluna da mesclagem do lote usa a API.

| Lote | PR | Mesclagem anterior na `main` (UTC-3) | Última publicação do lote (UTC-3) | Mesclagem do lote (UTC-3) | Da mesclagem anterior à última publicação | Da mesclagem anterior à mesclagem do lote |
| --- | --- | --- | --- | --- | ---: | ---: |
| **Lote 26** | #101 | `34c558f5` 2027-01-01 18:02:52 | `6ef41e3e` 2027-01-01 19:03:24 | `7661e502` 2027-01-01 21:06:58 | 3632 s | 11046 s |
| **Lote 27** | #102 | `7661e502` 2027-01-01 21:06:58 | `79922cdc` 2027-01-01 21:39:48 | `706b46ce` 2027-01-01 23:43:50 | 1970 s | 9412 s |
| **Lote 28** | #103 | `706b46ce` 2027-01-01 23:43:49 | `fc6be914` 2027-01-02 00:10:24 | `a42fc976` 2027-01-02 00:24:06 | 1595 s | 2417 s |
| **Lote 29** | #104 | `a42fc976` 2027-01-02 00:24:05 | `ea2de883` 2027-01-02 15:23:33 | `3a1c4d7a` 2027-01-02 15:36:17 | 53968 s | 54732 s |
| **Autorização** | #105 | `3a1c4d7a` 2027-01-02 15:36:16 | `6ec19e04` 2027-01-02 15:56:20 | `d7bbd648` 2027-01-02 16:10:26 | 1204 s | 2050 s |
| **Lote 30** | #106 | `d7bbd648` 2027-01-02 16:10:26 | `d4a9eac6` 2027-01-02 16:59:49 | `375b87af` 2027-01-02 17:15:52 | 2963 s | 3926 s |
| **Lote 31** | #107 | `375b87af` 2027-01-02 17:15:51 | `dd2c71ec` 2027-01-02 17:47:17 | `ca3867f1` 2027-01-02 18:02:07 | 1886 s | 2776 s |

- Todos os sete PRs foram integrados na `main` por commits de mesclagem, em sequência linear no histórico de primeira linhagem.
- O intervalo do Lote 29 (54732 s) começa na mesclagem do Lote 28, às 00:24:05 de 2027-01-02. O bloco integral do Lote 29 terminou às 01:16:44. Depois, o primeiro envio dos 71 arquivos não foi publicado porque o cartão de aprovação expirou, e os cinco commits foram publicados a partir de 15:21. A parcela do intervalo atribuível a cada causa **não foi medida** separadamente.
- O registro da autorização permanente (PR #105) foi desenvolvido em paralelo ao Lote 29 e integrado antes da publicação do Lote 30.

### C. Execuções da CI no GitHub Actions (workflow `Verificação da Fase 0`)

Duração da execução = `updated_at − run_started_at`. Fila da execução = `run_started_at − created_at`. Espera até o primeiro job = início do primeiro job executado − `created_at`. Em todas as execuções abaixo, a fila da execução foi 0 s.

| Lote | PR | SHA final | CI `push` final (s / run) | Espera até o primeiro job, `push` (s) | CI `pull_request` final (s / run) | Espera até o primeiro job, `pull_request` (s) | CI `push` na `main` após a mesclagem (s / run) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| **Lote 26** | #101 | `6ef41e3e` | 730 s ([#827](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53206439524)) | 3 | 565 s ([#828](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53206477415)) | 3 | 680 s ([#829](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53220641803), success) |
| **Lote 27** | #102 | `79922cdc` | 730 s ([#831](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53224251126)) | 3 | 621 s ([#832](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53224294508)) | 2 | 683 s ([#833](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53237498732), success) |
| **Lote 28** | #103 | `fc6be914` | 727 s ([#835](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53240222260)) | 3 | 731 s ([#836](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53240244269)) | 3 | 722 s ([#837](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53241676070), success) |
| **Lote 29** | #104 | `ea2de883` | 679 s ([#843](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53338736519)) | 35 | 661 s ([#844](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53338781177)) | 3 | 562 s ([#845](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53340302682), success) |
| **Autorização** | #105 | `6ec19e04` | 656 s ([#847](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53342688809)) | 3 | 790 s ([#848](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53342714540)) | 3 | 750 s ([#849](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53344412781), success) |
| **Lote 30** | #106 | `d4a9eac6` | 697 s ([#854](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53350257397)) | 2 | 864 s ([#855](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53350294317)) | 3 | 700 s ([#856](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53352242625), success) |
| **Lote 31** | #107 | `dd2c71ec` | 777 s ([#859](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53355988542)) | 29 | 720 s ([#860](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53356031823)) | 3 | em andamento ([#861](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53357724040)) |

Referência do ciclo anterior, registrada na revisão 21–25: `pull_request` dos Lotes 21 a 24 com mediana 675 s (611 a 745 s); `push` final dos Lotes 21 a 24 com mediana 733,5 s (711 a 1044 s).

- As 14 execuções finais dos sete PRs terminaram com `success` na primeira tentativa, com 13 de 13 jobs aprovados em cada execução, sobre o SHA final do respectivo PR.
- `pull_request` final dos seis lotes (26 a 31): 565, 621, 731, 661, 864 e 720 s; mediana **690,5 s**; faixa de 565 a 864 s. Com o PR #105: mediana **720 s**.
- `push` final dos seis lotes (26 a 31): 730, 730, 727, 679, 697 e 777 s; mediana **728,5 s**; faixa de 679 a 777 s. Com o PR #105: mediana **727 s**.
- As seis execuções da `main` posteriores aos PRs #101 a #106 terminaram com `success`, entre 562 s e 750 s. A execução #861, posterior ao PR #107, ainda estava em andamento no momento da leitura.
- A maior duração do ciclo foi a do `pull_request` #855 do Lote 30 (864 s). Não se declara ganho nem perda atribuível a uma mudança específica: os lotes deste ciclo e do anterior têm escopos diferentes.

### D. Fila e espera até o primeiro job

| Execução | Evento | Branch | SHA | Conclusão | Fila (s) | Espera até o primeiro job (s) | Duração (s) |
| --- | --- | --- | --- | --- | ---: | ---: | ---: |
| [#826](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53206426871) | `push` (criação da branch) | `feat/hirs-accelerated-batch-26` | `34c558f5` | skipped | 0 | — | 1 |
| [#827](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53206439524) | `push` | `feat/hirs-accelerated-batch-26` | `6ef41e3e` | success | 0 | 3 | 730 |
| [#828](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53206477415) | `pull_request` | `feat/hirs-accelerated-batch-26` | `6ef41e3e` | success | 0 | 3 | 565 |
| [#829](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53220641803) | `push` | `main` | `7661e502` | success | 0 | — | 680 |
| [#830](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53224237974) | `push` (criação da branch) | `feat/hirs-accelerated-batch-27` | `7661e502` | skipped | 0 | — | 2 |
| [#831](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53224251126) | `push` | `feat/hirs-accelerated-batch-27` | `79922cdc` | success | 0 | 3 | 730 |
| [#832](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53224294508) | `pull_request` | `feat/hirs-accelerated-batch-27` | `79922cdc` | success | 0 | 2 | 621 |
| [#833](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53237498732) | `push` | `main` | `706b46ce` | success | 0 | — | 683 |
| [#834](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53240212144) | `push` (criação da branch) | `feat/hirs-accelerated-batch-28` | `706b46ce` | skipped | 0 | — | 2 |
| [#835](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53240222260) | `push` | `feat/hirs-accelerated-batch-28` | `fc6be914` | success | 0 | 3 | 727 |
| [#836](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53240244269) | `pull_request` | `feat/hirs-accelerated-batch-28` | `fc6be914` | success | 0 | 3 | 731 |
| [#837](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53241676070) | `push` | `main` | `a42fc976` | success | 0 | — | 722 |
| [#838](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53247232704) | `push` (criação da branch) | `feat/hirs-accelerated-batch-29` | `a42fc976` | skipped | 0 | — | 1 |
| [#839](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53338476242) | `push` (commit intermediário) | `feat/hirs-accelerated-batch-29` | `e1409d0f` | cancelled | 0 | — | 49 |
| [#840](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53338515911) | `push` (commit intermediário) | `feat/hirs-accelerated-batch-29` | `286cfaa5` | cancelled | 0 | — | 19 |
| [#841](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53338554432) | `push` (commit intermediário) | `feat/hirs-accelerated-batch-29` | `71739aa4` | cancelled | 0 | — | 47 |
| [#842](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53338588846) | `push` (commit intermediário) | `feat/hirs-accelerated-batch-29` | `ed3bf385` | cancelled | 0 | — | 104 |
| [#843](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53338736519) | `push` | `feat/hirs-accelerated-batch-29` | `ea2de883` | success | 0 | 35 | 679 |
| [#844](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53338781177) | `pull_request` | `feat/hirs-accelerated-batch-29` | `ea2de883` | success | 0 | 3 | 661 |
| [#845](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53340302682) | `push` | `main` | `3a1c4d7a` | success | 0 | — | 562 |
| [#846](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53342654818) | `push` (criação da branch) | `feat/hirs-autorizacao-permanente` | `3a1c4d7a` | skipped | 0 | — | 2 |
| [#847](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53342688809) | `push` | `feat/hirs-autorizacao-permanente` | `6ec19e04` | success | 0 | 3 | 656 |
| [#848](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53342714540) | `pull_request` | `feat/hirs-autorizacao-permanente` | `6ec19e04` | success | 0 | 3 | 790 |
| [#849](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53344412781) | `push` | `main` | `d7bbd648` | success | 0 | — | 750 |
| [#850](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53344962735) | `push` (criação da branch) | `feat/hirs-accelerated-batch-30` | `d7bbd648` | skipped | 0 | — | 1 |
| [#851](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53345019797) | `push` (commit intermediário) | `feat/hirs-accelerated-batch-30` | `310fed03` | cancelled | 0 | — | 39 |
| [#852](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53345042641) | `push` (commit intermediário) | `feat/hirs-accelerated-batch-30` | `654af64c` | cancelled | 0 | — | 11 |
| [#853](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53345063157) | `push` (commit intermediário) | `feat/hirs-accelerated-batch-30` | `28673b02` | failure | 0 | — | 654 |
| [#854](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53350257397) | `push` | `feat/hirs-accelerated-batch-30` | `d4a9eac6` | success | 0 | 2 | 697 |
| [#855](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53350294317) | `pull_request` | `feat/hirs-accelerated-batch-30` | `d4a9eac6` | success | 0 | 3 | 864 |
| [#856](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53352242625) | `push` | `main` | `375b87af` | success | 0 | — | 700 |
| [#857](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53355914817) | `push` (criação da branch) | `feat/hirs-accelerated-batch-31` | `375b87af` | skipped | 0 | — | 1 |
| [#858](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53355925188) | `push` (commit intermediário) | `feat/hirs-accelerated-batch-31` | `3df9bbba` | cancelled | 0 | — | 59 |
| [#859](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53355988542) | `push` | `feat/hirs-accelerated-batch-31` | `dd2c71ec` | success | 0 | 29 | 777 |
| [#860](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53356031823) | `pull_request` | `feat/hirs-accelerated-batch-31` | `dd2c71ec` | success | 0 | 3 | 720 |
| [#861](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53357724040) | `push` | `main` | `ca3867f1` | in_progress | 0 | — | — |

- A espera até o primeiro job foi lida somente para as 14 execuções finais dos PRs; nas demais, aparece como —.
- As sete criações de branch terminaram como `skipped`.
- Os Lotes 26, 27 e 28 e o registro da autorização foram publicados em um único commit. O Lote 29 foi publicado em cinco commits, o Lote 30 em quatro e o Lote 31 em dois.
- Sete execuções `push` de commits intermediários terminaram como `cancelled`: #839 a #842 (Lote 29), #851 e #852 (Lote 30) e #858 (Lote 31). Outra execução intermediária, #853 do Lote 30, terminou como `failure` (seção 4).
- As maiores esperas até o primeiro job ocorreram nos `push` finais do Lote 29 (#843, 35 s) e do Lote 31 (#859, 29 s), ambos precedidos por commits intermediários. Nas outras 12 execuções finais, a espera ficou entre 2 s e 3 s. No Lote 30, também publicado em vários commits, a espera do `push` final #854 foi de 2 s; esse commit foi publicado cerca de 44 minutos depois do anterior.

### E. Instalação de dependências do sistema e navegadores

Etapa **Instalar dependências do sistema e navegadores** dos 8 shards E2E de cada execução final, pela API de jobs.

| Execução | Evento | Lote | Shards | Mínimo (s) | Mediana (s) | Máximo (s) |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| [#828](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53206477415) | `pull_request` | Lote 26 | 8 | 17 | 31,0 | 53 |
| [#827](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53206439524) | `push` | Lote 26 | 8 | 17 | 31,5 | 41 |
| [#832](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53224294508) | `pull_request` | Lote 27 | 8 | 17 | 27,5 | 39 |
| [#831](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53224251126) | `push` | Lote 27 | 8 | 16 | 25,5 | 42 |
| [#836](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53240244269) | `pull_request` | Lote 28 | 8 | 15 | 29,5 | 51 |
| [#835](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53240222260) | `push` | Lote 28 | 8 | 18 | 34,5 | 123 |
| [#844](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53338781177) | `pull_request` | Lote 29 | 8 | 18 | 27,0 | 43 |
| [#843](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53338736519) | `push` | Lote 29 | 8 | 15 | 24,5 | 38 |
| [#848](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53342714540) | `pull_request` | Autorização | 8 | 19 | 32,0 | 38 |
| [#847](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53342688809) | `push` | Autorização | 8 | 25 | 28,0 | 77 |
| [#855](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53350294317) | `pull_request` | Lote 30 | 8 | 15 | 32,0 | 57 |
| [#854](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53350257397) | `push` | Lote 30 | 8 | 13 | 26,0 | 83 |
| [#860](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53356031823) | `pull_request` | Lote 31 | 8 | 21 | 28,5 | 39 |
| [#859](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53355988542) | `push` | Lote 31 | 8 | 17 | 29,0 | 39 |

- Os Lotes 26, 27 e 28 leram os registros dos shards dos PRs anteriores (#100, #101 e #102). Nos PRs #101 e #102, que pertencem a este ciclo, nenhum dos 32 shards emitiu o aviso de troca para o espelho oficial após 90 s.
- Neste ciclo, duas etapas passaram de 90 s, ambas na execução `push` #835 do Lote 28: **123 s** em `webkit-iphone 1/4` e **95 s** em `webkit-iphone 3/4`. A execução terminou com `success`. Os registros desses dois shards foram lidos neste ciclo. Em `webkit-iphone 1/4`, o aviso de troca para o espelho oficial foi emitido às 00:17:27 (UTC-3), e o download seguinte usou `archive.ubuntu.com`; a etapa terminou com sucesso. Em `webkit-iphone 3/4`, o aviso de troca não foi emitido, e o registro mostra downloads de `azure.archive.ubuntu.com`. Portanto, a troca de espelho, ainda não observada no ciclo anterior, ocorreu neste ciclo em pelo menos um shard, com conclusão bem-sucedida.
- As 112 etapas de instalação das 14 execuções finais ficaram entre 13 s e 123 s. Somente as duas etapas citadas acima excederam 90 s.

### F. Evolução da cobertura de testes (Lotes 25 a 31)

| Lote | Rust | Python `unittest` | Playwright E2E (`--retries=0`) |
| --- | ---: | ---: | ---: |
| 25 (referência) | 157 | 418 | 284 |
| 26 | 157 | 418 | 284 |
| 27 | 157 | 418 | 284 |
| 28 | 157 | 418 | 284 |
| 29 | 157 | 423 | 284 |
| 30 | 157 | 435 | 284 |
| 31 | 157 | 440 | 286 |

- **Rust:** estável em **157** testes.
- **Python:** de **418** (Lote 25) para **440** (Lote 31), 22 testes novos: 5 no Lote 29 (localizadores compartilhados e fusões), 12 no Lote 30 (fontes sem referência e indicadores sem operacionalização) e 5 no Lote 31 (resumo unificado `v3`).
- **Playwright E2E:** de **284** para **286**; os 2 testes novos são do Lote 31.
- Nenhum teste foi removido, nenhuma asserção foi enfraquecida, nenhum prazo foi aumentado e nenhuma repetição automática foi adicionada, conforme os registros de cada lote. `--retries=0` foi mantido. Os workflows de `.github/` não mudaram entre `34c558f5` e `ca3867f1`.
- Nas 112 execuções de shards E2E das 14 execuções finais da CI, a etapa da suíte E2E durou entre 144 s e 257 s. A maior foi a do `webkit-iphone 1/4` na #835 (257 s).

---

## 2. Situação das prioridades da revisão 21–25

| Prioridade autônoma (seção 8.A da revisão 21–25) | Situação |
| --- | --- |
| 1. Publicar cada lote em um único commit quando possível, ou registrar a espera até o primeiro job | **Parcial.** Lotes 26, 27 e 28 publicados em um único commit. Nos Lotes 29, 30 e 31 houve vários commits, e o intervalo de espera foi medido nesta revisão (seção 1.D). |
| 2. Continuar registrando a instalação de dependências e a troca de espelho | **Parcial.** Lotes 26, 27 e 28 registraram a etapa e a troca de espelho dos PRs anteriores. Os documentos dos Lotes 29, 30 e 31 não registram essa etapa; as durações da CI final estão na seção 1.E. |
| 3. Melhorias de navegação e acessibilidade somente com lacuna demonstrável | **Feita.** Lote 26: o teste do Atlas passou a aguardar o fim do carregamento da integração de evidências antes de clicar. Lote 27: medição do deslocamento de layout; nenhuma mitigação pequena e segura foi demonstrada, e o aplicativo não mudou. Lotes 26 a 28: inspeções em 320 px sem nova lacuna de acessibilidade. Lote 28: auditoria de segurança das dependências. |
| 4. Não redistribuir shards E2E | **Respeitada.** O workflow da CI não mudou neste ciclo. |
| 5. Registrar o intervalo entre a CI verde e a mesclagem | **Feita.** Lotes 26 a 28 registraram o intervalo dos PRs anteriores; a seção 4.1 desta revisão registra todos os PRs do ciclo. A partir do Lote 28, os executores aguardam a própria CI. |
| 6. Manter a configuração multiagente atual | **Mantida na execução.** A autorização permanente registrada no PR #105 permite até quatro agentes simultâneos, incluindo o agente de revisão estratégica. |

Dos itens que exigiam decisão humana na revisão 21–25, quatro receberam decisão do proprietário em 2027-01-02 e foram aplicados:

- **6 localizadores/DOIs compartilhados:** Lote 29. Quatro pares mantidos como seções distintas do mesmo documento; pares HEXACO e RDoC definições fundidos.
- **3 fontes não referenciadas e 6 indicadores sem operacionalização:** Lote 30. As 3 fontes foram ligadas aos nós que documentam; 4 indicadores receberam operacionalização a partir da própria definição, com status `candidato`; 2 indicadores do ERQ ficaram como pendência intencional até a revisão de edição e licença do ERQ. As duas auditorias registraram 0 itens não revisados.
- **Regra de vínculo entre a matriz de currículo e a ontologia:** Lote 31, com o esquema `unified-matrix-summary/v3`, somente por vínculos estruturais declarados. Das 57 entradas, 46 têm vínculo declarado e 11 ficaram como `não declarado`; `v1` e `v2` permanecem idênticos byte a byte.
- **Número de agentes:** a autorização permanente permite até quatro agentes simultâneos, com a quantidade mínima necessária.

---

## 3. Lote 32

### 3.1 Inspeção

Leitura dos documentos dos Lotes 26 a 31, do histórico de mesclagens e da API pública do GitHub Actions. Pesquisa documental sobre o licenciamento do IPIP, somente em fontes primárias.

### 3.2 Alteração

- `docs/revisao-estrategica-lotes-26-31.md`: esta revisão.
- `docs/licenciamento-ipip.md`: dossiê de licenciamento e situação do IPIP e de suas traduções para o português brasileiro, com lista de critérios de liberação.

Nenhum texto de item foi adicionado ao catálogo, e nenhum instrumento foi liberado. Nenhuma comunicação externa foi enviada.

### 3.3 Testes de regressão

Não aplicável: o lote altera somente documentação. Nenhum teste foi removido ou alterado.

### 3.4 Verificação integral local

O seletor `scripts/testes_afetados.py` indicou o modo "nenhum", porque os dois arquivos são documentação. A bateria integral foi executada mesmo assim, por ser o fim do lote.

Bloco integral único, executado em 2027-01-02 de 18:07:31 a 18:26:42 (UTC-3), em 1152 s. O Playwright usou as portas 3419 e 3420 e `--retries=0`, sem testes ignorados, instáveis ou repetidos.

| Etapa | Tempo (s) | Código de saída e resultado |
| --- | ---: | --- |
| `git diff --check` | 0,07 | 0 |
| `npx tsc --noEmit` | 11,03 | 0 |
| `npx vite build` | 2,73 | 0 |
| `cargo fmt --all -- --check` | 0,61 | 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 13,29 | 0 |
| `cargo build --locked` | 21,35 | 0 |
| `cargo test --locked` | 130,10 | 0 — 157 aprovados; 0 falhas |
| `Python unittest` | 158,83 | 0 — 440 aprovados |
| `gitleaks dir` | 1,65 | 0 — sem vazamentos |
| `gitleaks git` | 5,20 | 0 — sem vazamentos |
| `actionlint` | 0,01 | 0 |
| `Playwright integral` | 806,84 | 0 — 286 aprovados; 143/143 em chromium-desktop, 143/143 em webkit-iphone |

As contagens permanecem as da base: Rust 157, Python 440 e Playwright 286.

Tempo desde o início do lote, às 18:02:38 (UTC-3), até o registro desta verificação: 1465 s. Este registro dos resultados foi inserido depois do bloco integral. O tempo até a publicação e a CI deste lote fica no relatório do PR. Tokens e CPU por agente: não medidos.

Nenhum teste foi removido, nenhuma asserção foi enfraquecida e nenhuma verificação obrigatória foi relaxada. Não foram alterados os arquivos de governança, o catálogo nem a CI. Abstenção explícita de inferência conjunta ou clínica.

---

## 4. Retrabalho observado nos lotes 26–31

| Lote | Origem do retrabalho | Correção | Commits publicados |
| --- | --- | --- | ---: |
| 26 | Nenhum registrado. | — | 1 |
| 27 | Nenhum registrado. | — | 1 |
| 28 | Nenhum registrado. | — | 1 |
| 29 | O cartão de aprovação do envio dos 71 arquivos expirou; nada foi publicado nesse envio. Antes disso, uma leitura dos arquivos grandes para montar o conteúdo do envio veio truncada. | Nova aprovação; publicação em cinco commits, com `catalog/ontology.json` no último. Conteúdo conferido por tamanho e SHA-256. | 5 |
| 30 | A primeira execução da suíte Python apontou 8 ponteiros `characteristic.version` de `catalog/hmaa-guide-family.json` ainda nas revisões anteriores. | Ponteiros atualizados antes do bloco integral. | 4 |
| 30 | O cartão de aprovação do envio de `catalog/ontology.json` (cerca de 4 MB) expirou depois de publicados 14 dos 15 arquivos. A execução `push` #853 do commit intermediário `28673b02` falhou no job `Contratos dos catálogos e automação` e nos dois jobs que consolidam o resultado. | Nova aprovação do proprietário e envio de `catalog/ontology.json`. As duas execuções do SHA final `d4a9eac6` terminaram com `success`. | 4 |
| 31 | Nenhum registrado nos testes. | — | 2 |

- **Mitigação adotada para arquivos grandes:** enviar `catalog/ontology.json` separadamente e preparar os conteúdos do envio com antecedência, conferindo tamanho e SHA-256 antes de publicá-los.
- A execução #853 ocorreu antes da abertura do PR #106. O registro do job `Contratos dos catálogos e automação` mostra `FAILED (failures=6, errors=2)`, com divergências entre as edições `0.200.0` e `0.201.0` da ontologia e diferenças nos indicadores e nas fontes. Isso é compatível com a branch ainda não conter `catalog/ontology.json`, publicado depois.
- No registro local do Lote 30 também consta que o arquivo `.git` do worktree foi corrompido por engano e restaurado. Isso ocorreu fora do conteúdo publicado.

### 4.1 Intervalo entre a CI verde e a mesclagem

O intervalo vai do fim da última das duas execuções finais (`updated_at`) até o `merged_at` do PR.

| Lote | PR | Fim do `pull_request` (UTC-3) | Fim do `push` (UTC-3) | Mesclagem (UTC-3) | Intervalo |
| --- | --- | --- | --- | --- | ---: |
| Lote 26 | #101 | 2027-01-01 19:13:12 | 2027-01-01 19:15:37 | 2027-01-01 21:06:58 | **6681 s** (1 h 51 min 21 s) |
| Lote 27 | #102 | 2027-01-01 21:50:34 | 2027-01-01 21:52:01 | 2027-01-01 23:43:50 | **6709 s** (1 h 51 min 49 s) |
| Lote 28 | #103 | 2027-01-02 00:22:50 | 2027-01-02 00:22:33 | 2027-01-02 00:24:06 | **76 s** (0 h 1 min 16 s) |
| Lote 29 | #104 | 2027-01-02 15:34:59 | 2027-01-02 15:34:55 | 2027-01-02 15:36:17 | **78 s** (0 h 1 min 18 s) |
| Autorização | #105 | 2027-01-02 16:09:46 | 2027-01-02 16:07:19 | 2027-01-02 16:10:26 | **40 s** (0 h 0 min 40 s) |
| Lote 30 | #106 | 2027-01-02 17:14:33 | 2027-01-02 17:11:30 | 2027-01-02 17:15:52 | **79 s** (0 h 1 min 19 s) |
| Lote 31 | #107 | 2027-01-02 17:59:42 | 2027-01-02 18:00:17 | 2027-01-02 18:02:07 | **110 s** (0 h 1 min 50 s) |

- Nos PRs #101 e #102, o intervalo foi de cerca de 1 h 51 min porque o acompanhamento periódico da CI ficou parado.
- A partir do Lote 28 (PR #103), os executores aguardam a própria CI. Nos cinco PRs seguintes (#103 a #107), o intervalo ficou entre 40 s e 110 s.
- Esta revisão não registra retrabalho após a CI dos SHAs finais: nenhuma execução final dos sete PRs falhou.

---

## 5. Multiagente elástico nos lotes 26–31

- O documento do Lote 30 registra que outro agente editava em paralelo os arquivos de governança, correspondentes ao registro da autorização permanente (PR #105). Os conjuntos de arquivos foram mantidos separados.
- A autorização permanente permite até quatro agentes simultâneos, incluindo o agente de revisão estratégica, e determina usar a quantidade mínima necessária.
- **Consumo de tokens e número de chamadas de agente:** **não medido**.
- **Tempo de CPU agregado:** **não medido**.
- Não há medição comparativa entre a execução paralela e a sequencial neste ciclo. A revisão não recomenda ampliar a concorrência.

---

## 6. Mudança de foco do desenvolvimento autônomo

Nos Lotes 26 a 28, a inspeção repetida de navegação e acessibilidade não encontrou nova lacuna demonstrável; os Lotes 27 e 28 alteraram somente documentação. Os Lotes 29 a 31 aplicaram decisões do proprietário sobre a ontologia e o cruzamento com a matriz curricular.

Com a autorização permanente (PR #105), o desenvolvimento autônomo passa a priorizar o trabalho científico e tecnológico das três modalidades — Personal Research, Experimental Research e Validated Psychometrics —, com critérios independentes de elegibilidade. As modalidades descritiva e experimental não dependem da liberação integral dos instrumentos psicométricos.

Permanecem dependentes de decisão ou revisão humana:

1. **Curadoria instrumental, revisão humana de itens IPIP e decisões de licença/edição**, detalhadas em `docs/licenciamento-ipip.md` e `docs/revisao-humana-ipip.md`.
2. **Operacionalização dos 2 indicadores do ERQ**, pendência intencional até a revisão de edição e licença do ERQ.
3. **Revisão profissional de tradução/reconciliação TPAE e definição de pilotos empíricos com participantes reais.**
4. **Eventual mudança da ordem das seções do Atlas ou do painel**, para tratar o deslocamento de layout medido no Lote 27.
5. **Envio de qualquer comunicação externa**, que exige aprovação específica.

---

## 7. Riscos observados nos lotes 26–31

1. **Publicação em commits seguidos:** sete execuções intermediárias foram canceladas, e os `push` finais dos Lotes 29 e 31 esperaram 35 s e 29 s até o primeiro job.
2. **Expiração de cartões de aprovação no envio de arquivos grandes:** ocorreu nos Lotes 29 e 30. No Lote 30, a branch ficou temporariamente com conteúdo incompleto, e uma execução intermediária falhou (#853).
3. **Acompanhamento da CI:** os intervalos de cerca de 1 h 51 min nos PRs #101 e #102 não se repetiram depois que os executores passaram a aguardar a CI.
4. **Instalação de dependências acima de 90 s:** duas etapas, de 123 s e 95 s, na execução #835. Na de 123 s, a troca de espelho foi acionada e a etapa terminou com sucesso.
5. **Deslocamento de layout ao fim do carregamento:** permanece no Atlas e no painel, conforme o Lote 27.
6. **Ferramenta local:** o Lote 28 registrou seis identificadores distintos de vulnerabilidade em `pip 25.1.1` no ambiente virtual compartilhado do agente. O `pip` não é dependência do repositório. Nesta revisão, o mesmo ambiente ainda informa `pip 25.1.1`.
7. **Aviso de descontinuação do Node.js 20** nas ações da CI: continua presente no registro do shard `webkit-iphone 3/4` da execução #835, sem falha associada.
8. **Ausência de telemetria de tokens e CPU por agente.**

---

## 8. Prioridades recomendadas para os lotes 33–37

### A. Itens autônomos recomendados (dados sintéticos, sem bloqueio humano)

| Lote | Prioridade | Critério de conclusão |
| --- | --- | --- |
| **33** | **TPAE — rastreabilidade de direitos por edição.** Estender a infraestrutura do TPAE para registrar separadamente, por edição e idioma, os direitos do material original e de cada tradução, com URL da fonte primária, data de consulta, hash e estado. Usar como referência os critérios de `docs/licenciamento-ipip.md`. | Testes sintéticos mostram que ausência de licença, silêncio do autor ou direitos conhecidos apenas do original mantêm a edição bloqueada; recibos existentes continuam válidos. |
| **34** | **TPAE — tradução preliminar e comparação semântica.** Completar o suporte a traduções preliminares próprias na bancada privada, comparação semântica e exportação de dossiê para revisão futura por especialistas, sem criar pareceres. | Ensaio completo com formulário sintético; nenhuma pontuação ou aplicação habilitada; textos de instrumentos mantidos fora do catálogo. |
| **35** | **Personal Research — autoinvestigação descritiva.** Ampliar protocolos autorais descritivos e relatórios de contagem da pesquisa pessoal, mantendo consentimento, revogação e proteção de `personal_entries.narrative` e `personal_profile.alias`. | Testes de consentimento e privacidade aprovados; nenhum escore psicométrico, tendência ou inferência clínica. |
| **36** | **Experimental Research — simulações e protocolos.** Ampliar simulações com dados sintéticos, recuperação de parâmetros e análise de sensibilidade, com identificação explícita dos resultados como sintéticos. | Simulações reproduzíveis por semente; resultados rotulados como sintéticos; nenhuma coleta de dados reais. |
| **37** | **Integração entre as três modalidades e preparação da revisão seguinte.** Exibir de forma separada a elegibilidade de cada modalidade e consolidar a documentação dos critérios, preparando a próxima revisão estratégica. | Testes mostram que cada modalidade aplica somente os próprios critérios; instrumentos não liberados continuam bloqueados. |

Práticas para todos os lotes 33–37:

1. **Publicação:** preparar e conferir os conteúdos antes do envio; publicar em um único commit quando possível; enviar `catalog/ontology.json` separadamente, com o conteúdo preparado de antemão, e abrir o PR somente com o conjunto completo, se possível.
2. **CI:** manter a espera dos executores pelas duas execuções, `push` e `pull_request`, sobre o SHA exato, e registrar o intervalo entre a CI verde e a mesclagem.
3. **Instalação de dependências:** manter o registro da etapa e o limite atual de 90 s; a troca de espelho observada na #835 terminou com sucesso.
4. **Shards E2E:** não redistribuir, salvo crescimento consistente da maior suíte de shard em várias execuções.
5. **Dependências locais:** considerar a atualização do `pip` do ambiente virtual compartilhado em momento sem testes em execução, seguida de verificação; não alterar dependências do repositório sem necessidade demonstrada.
6. **Acessibilidade e navegação:** fazer novas inspeções apenas nas interfaces alteradas pelo lote, em vez de repetir em cada lote a inspeção das 15 rotas.
7. **Multiagente:** usar a quantidade mínima necessária, no máximo quatro agentes simultâneos, sem edição simultânea dos mesmos arquivos.
8. **Verificação:** preservar todos os testes, `--retries=0`, os dois eventos da CI e a abstenção de inferência conjunta ou clínica.

### B. Itens que exigem decisão ou revisão humana de Gaspar (não automatizar)

Os cinco itens listados na seção 6 permanecem pendentes. Em particular, a escolha da forma em português brasileiro do IPIP, a inclusão de textos de itens no catálogo, a liberação de qualquer instrumento e o envio de minutas de contato dependem do proprietário. Nenhuma dessas pendências impede o início dos lotes 33 a 37.
