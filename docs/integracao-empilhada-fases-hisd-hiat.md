# Auditoria descritiva da integração empilhada — HISD a HIAT (PRs #35–#63, estendida até o #66)

Este documento registra o estado observado dos 29 PRs #35–#63 e complementa [Estratégia de integração consolidada](integracao-empilhada.md). As descrições limitam-se a referências Git, estados de PRs e resultados de CI; não constituem validação científica.

A consulta ao GitHub ocorreu em 29 de dezembro de 2026, às 21:10 (horário de Brasília, UTC−3). Os metadados dos PRs e as execuções de CI foram obtidos pela API do GitHub, e as referências remotas foram atualizadas com `git fetch origin` e conferidas com `git ls-remote`. Os 29 PRs estavam abertos e em rascunho.

Em 30 de dezembro de 2026, às 14:00 (horário de Brasília, UTC−3), o registro foi estendido aos PRs #64, #65 e #66, publicados depois da consulta original, e recebeu a seção [PR consolidado](#pr-consolidado). Nessa nova consulta, pela API do GitHub e por `git fetch origin` e `git ls-remote`, os PRs #35–#66 estavam abertos, em rascunho e não mesclados, e a `main` permanecia em `a95afffb48f13db735de6941111cc95d0702367e`. As tabelas e contagens das seções originais descrevem a consulta de 29 de dezembro de 2026 e não foram recalculadas.

A branch `main` permanecia em `a95afffb48f13db735de6941111cc95d0702367e`, o mesmo commit inicial registrado em [Estratégia de integração consolidada](integracao-empilhada.md).

## Cadeia ordenada

A ordem abaixo foi derivada das referências de origem (`head`) e de base (`base`) publicadas no GitHub. O PR #35 não aponta diretamente para `main`: sua base é `feat/hirs-scientific-architectural-consolidation`, do PR #34. Entre `main` e o PR #35, a cadeia de PRs abertos era:

`main (a95afffb) → #27 (1b19ef39) → #31 (8af64cb1) → #32 (22a96716) → #33 (50dc1c62) → #34 (fe0b7dbe) → #35`

Esses cinco PRs anteriores (#27 aberto e não rascunho; #31, #32, #33 e #34 abertos em rascunho) aparecem somente para identificar a ligação com `main`. A CI deles não faz parte desta auditoria.

No intervalo auditado, a ordem é linear, sem bifurcações ou ciclos:

`#34 (fe0b7dbe) → #35 (8e51f648) → #36 (f8ad71c8) → #37 (5ccf654f) → #38 (45c62546) → #39 (351bbf30) → #40 (53c5f0d1) → #41 (ed878db5) → #42 (ab6adf34) → #43 (5c3be66f) → #44 (2a4774c5) → #45 (0a30e3c3) → #46 (73f314b5) → #47 (bfe999b2) → #48 (87fa8257) → #49 (6f42fe44) → #50 (0cac2609) → #51 (72851010) → #52 (45b4daec) → #53 (724f5f70) → #54 (2880cad5) → #56 (1302ddc2) → #55 (e5c8eda0) → #57 (ec37e52f) → #58 (d4251390) → #59 (f861bbec) → #60 (457b7019) → #61 (bcd082b5) → #62 (2be1a50e) → #63 (dbb9923d)`

A sequência coincide com a numeração crescente, exceto pelo trecho #54 → #56 → #55 → #57: o PR #55 usa como base a branch do PR #56. O PR #49 está entre #48 e #50.

O PR deste documento usa como base `feat/hirs-dossier-hiat-integration`, no commit do PR #63, e não está incluído no levantamento.

Na consulta de 30 de dezembro de 2026, a cadeia continuava linear até o PR #66:

`#63 (dbb9923d) → #64 (b91cea3b) → #65 (95a1f7a2) → #66 (537dc1a8)`

O PR #64 (`feat/hirs-stack-integration-audit`) é o PR desta auditoria, com base `feat/hirs-dossier-hiat-integration`. O PR #65 (`feat/hirs-stack-ci-stabilization`) registra o diagnóstico das execuções não verdes e usa como base a branch do PR #64. O PR #66 (`feat/hirs-ci-playwright-cache`) adiciona cache e espelho alternativo à instalação dos navegadores do Playwright na CI e usa como base a branch do PR #65.

## CI no SHA atual

Todas as execuções listadas pertencem ao workflow `Verificação da Fase 0` (`.github/workflows/ci.yml`) e foram filtradas pelo SHA completo atual de cada PR. Todas as execuções existentes para cada SHA couberam na primeira página da consulta.

Para 28 dos 29 PRs (#35–#62), o mesmo SHA também possui uma execução `push` posterior registrada na branch do PR sucessor. A tabela principal mostra a execução mais recente de cada evento na própria branch do PR. A seção seguinte mostra as execuções posteriores. O PR #63 tinha somente as duas execuções da própria branch.

| PR | Fase/sigla | SHA curto | Base | Push | Pull request | Conclusão (push / pull request) |
|---|---|---|---|---|---|---|
| [#35](https://github.com/gasparcsneto/HIRS-Ultra/pull/35) | HISD | `8e51f648` | #34 · `feat/hirs-scientific-architectural-consolidation` | [#489](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/49485465451) | [#490](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/49485468420) | `cancelled` / `success` |
| [#36](https://github.com/gasparcsneto/HIRS-Ultra/pull/36) | HIAV | `f8ad71c8` | #35 · `feat/hirs-human-identity-scientific-deepening` | [#502](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51884299532) | [#503](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51884305542) | `success` / `success` |
| [#37](https://github.com/gasparcsneto/HIRS-Ultra/pull/37) | HILT | `5ccf654f` | #36 · `feat/analysis-on-hisd` | [#507](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51977687830) | [#508](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51977693170) | `success` / `success` |
| [#38](https://github.com/gasparcsneto/HIRS-Ultra/pull/38) | HIPA | `45c62546` | #37 · `feat/hirs-longitudinal-trajectory-audit` | [#512](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51987810314) | [#513](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51987813814) | `cancelled` / `cancelled` |
| [#39](https://github.com/gasparcsneto/HIRS-Ultra/pull/39) | HIMC | `351bbf30` | #38 · `feat/hirs-provenance-reproducibility-audit` | [#517](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51994347024) | [#518](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51994352714) | `success` / `success` |
| [#40](https://github.com/gasparcsneto/HIRS-Ultra/pull/40) | HICO | `53c5f0d1` | #39 · `feat/hirs-multimethod-readiness-audit` | [#522](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51999729591) | [#523](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51999736609) | `success` / `success` |
| [#41](https://github.com/gasparcsneto/HIRS-Ultra/pull/41) | HICA | `ed878db5` | #40 · `feat/hirs-operational-coverage-audit` | [#527](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52006711553) | [#528](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52006716999) | `success` / `success` |
| [#42](https://github.com/gasparcsneto/HIRS-Ultra/pull/42) | HIEA | `ab6adf34` | #41 · `feat/hirs-multimethod-calibration-audit` | [#532](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52016918581) | [#533](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52016923186) | `success` / `success` |
| [#43](https://github.com/gasparcsneto/HIRS-Ultra/pull/43) | HISP | `5c3be66f` | #42 · `feat/hirs-external-assessments-audit` | [#537](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52030173398) | [#538](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52030178630) | `success` / `success` |
| [#44](https://github.com/gasparcsneto/HIRS-Ultra/pull/44) | HIDS | `2a4774c5` | #43 · `feat/hirs-investigation-plans-audit` | [#542](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52041725294) | [#543](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52041729980) | `success` / `success` |
| [#45](https://github.com/gasparcsneto/HIRS-Ultra/pull/45) | HIPN | `0a30e3c3` | #44 · `feat/hirs-digital-sources-audit` | [#547](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52056949311) | [#548](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52056954121) | `failure` / `failure` |
| [#46](https://github.com/gasparcsneto/HIRS-Ultra/pull/46) | HICP | `73f314b5` | #45 · `feat/hirs-personal-entries-audit` | [#552](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52064065226) | [#553](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52064071751) | `failure` / `failure` |
| [#47](https://github.com/gasparcsneto/HIRS-Ultra/pull/47) | HICG | `bfe999b2` | #46 · `feat/hirs-consolidated-audit-package` | [#559](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52073878550) | [#560](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52073884687) | `failure` / `failure` |
| [#48](https://github.com/gasparcsneto/HIRS-Ultra/pull/48) | HICP | `87fa8257` | #47 · `feat/hirs-consent-governance-audit` | [#562](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52122990737) | [#563](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52123061274) | `failure` / `failure` |
| [#49](https://github.com/gasparcsneto/HIRS-Ultra/pull/49) | Correção de interface (320 px) | `6f42fe44` | #48 · `feat/hirs-dossier-hicg-integration` | [#565](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52132950865) | [#566](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52133040844) | `success` / `success` |
| [#50](https://github.com/gasparcsneto/HIRS-Ultra/pull/50) | HIVC | `0cac2609` | #49 · `feat/hirs-mobile-320px-overflow-fix` | [#568](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52140610182) | [#569](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52140673395) | `success` / `success` |
| [#51](https://github.com/gasparcsneto/HIRS-Ultra/pull/51) | HIVO | `72851010` | #50 · `feat/hirs-dossier-integrity-verification` | [#571](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52144492097) | [#572](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52144521705) | `success` / `success` |
| [#52](https://github.com/gasparcsneto/HIRS-Ultra/pull/52) | HISI | `45b4daec` | #51 · `feat/hirs-offline-dossier-verifier` | [#574](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52150636377) | [#575](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52150683946) | `success` / `success` |
| [#53](https://github.com/gasparcsneto/HIRS-Ultra/pull/53) | HICP/HIVC/HIVO | `724f5f70` | #52 · `feat/hirs-structural-integrity-audit` | [#577](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52156768052) | [#578](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52156774644) | `success` / `success` |
| [#54](https://github.com/gasparcsneto/HIRS-Ultra/pull/54) | HIAC | `2880cad5` | #53 · `feat/hirs-dossier-hisi-integration` | [#580](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52160863553) | [#581](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52160870283) | `failure` / `success` |
| [#56](https://github.com/gasparcsneto/HIRS-Ultra/pull/56) | HICP/HIVC/HIVO | `1302ddc2` | #54 · `feat/hirs-atlas-domain-coverage` | [#583](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52164893474) | [#587](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52181149836) | `success` / `success` |
| [#55](https://github.com/gasparcsneto/HIRS-Ultra/pull/55) | HIAE | `e5c8eda0` | #56 · `feat/hirs-dossier-hiac-integration` | [#585](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52180716693) | [#586](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52180773817) | `success` / `success` |
| [#57](https://github.com/gasparcsneto/HIRS-Ultra/pull/57) | HIDE | `ec37e52f` | #55 · `feat/hirs-archival-dossier-manifest` | [#589](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52195506299) | [#590](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52195562796) | `success` / `failure` |
| [#58](https://github.com/gasparcsneto/HIRS-Ultra/pull/58) | HIAS | `d4251390` | #57 · `feat/hirs-snapshot-diff-comparator` | [#592](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52203507198) | [#593](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52203565581) | `success` / `success` |
| [#59](https://github.com/gasparcsneto/HIRS-Ultra/pull/59) | HIAB | `f861bbec` | #58 · `feat/hirs-snapshot-series-audit` | [#595](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52401785620) | [#596](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52401826689) | `success` / `success` |
| [#60](https://github.com/gasparcsneto/HIRS-Ultra/pull/60) | HIAG | `457b7019` | #59 · `feat/hirs-reproducibility-bundle` | [#598](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52407564752) | [#599](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52407619290) | `success` / `success` |
| [#61](https://github.com/gasparcsneto/HIRS-Ultra/pull/61) | HIAT | `bcd082b5` | #60 · `feat/hirs-custody-ledger` | [#603](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52430051281) | [#604](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52430089027) | `success` / `success` |
| [#62](https://github.com/gasparcsneto/HIRS-Ultra/pull/62) | HIAR | `2be1a50e` | #61 · `feat/hirs-compliance-attestation` | [#608](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52437252727) | [#609](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52437290853) | `success` / `success` |
| [#63](https://github.com/gasparcsneto/HIRS-Ultra/pull/63) | HIAT — 14º domínio do dossiê | `dbb9923d` | #62 · `feat/hirs-hiab-hiat-integration` | [#614](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52443125836) | [#615](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52443167757) | `success` / `success` |
| [#64](https://github.com/gasparcsneto/HIRS-Ultra/pull/64) | Auditoria descritiva da pilha (documentação) | `b91cea3b` | #63 · `feat/hirs-dossier-hiat-integration` | [#617](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52644085115) (tentativa 2) | [#618](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52644119376) | `success` / `success` |
| [#65](https://github.com/gasparcsneto/HIRS-Ultra/pull/65) | Diagnóstico das execuções de CI não verdes (documentação) | `95a1f7a2` | #64 · `feat/hirs-stack-integration-audit` | [#620](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52644824291) | [#621](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52644851874) | `success` / `success` |
| [#66](https://github.com/gasparcsneto/HIRS-Ultra/pull/66) | Cache e espelho alternativo do Playwright na CI | `537dc1a8` | #65 · `feat/hirs-stack-ci-stabilization` | [#623](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52663574044) | [#624](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52663605868) | `success` / `success` |

Na própria branch, **21 de 29 PRs** tinham as duas execuções concluídas com `success`. Os demais eram #35, #38, #45, #46, #47, #48, #54 e #57.

As três linhas #64–#66 foram acrescentadas na consulta de 30 de dezembro de 2026 e não entram nas contagens desta seção. Nos três PRs, as duas execuções da própria branch concluíram com `success`. A execução push [#617](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52644085115) do PR #64 havia sido cancelada na tentativa 1, durante o download dos pacotes dos navegadores, e concluiu com `success` na tentativa 2, que reexecutou somente os jobs sem sucesso. Nas oito execuções registradas para os três SHAs, os jobs “Testes sintéticos”, “Varredura de segredos” e “Resultado da verificação” concluíram com `success` na última tentativa.

Os dois eventos do PR #63 foram conferidos também no nível dos jobs: push [#614](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52443125836) e pull request [#615](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52443167757), ambos no commit `dbb9923dc27c90da2c6854baf3a30ac03c6798e9`. Em cada execução, os jobs “Testes sintéticos”, “Varredura de segredos” e “Resultado da verificação” concluíram com `success`.

### Push posterior no mesmo SHA, na branch sucessora

| PR cujo SHA foi testado | SHA curto | Branch da execução | Push posterior | Conclusão |
|---|---|---|---|---|
| [#35](https://github.com/gasparcsneto/HIRS-Ultra/pull/35) | `8e51f648` | #36 · `feat/analysis-on-hisd` | [#491](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51873945783) | `success` |
| [#36](https://github.com/gasparcsneto/HIRS-Ultra/pull/36) | `f8ad71c8` | #37 · `feat/hirs-longitudinal-trajectory-audit` | [#504](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51964317935) | `success` |
| [#37](https://github.com/gasparcsneto/HIRS-Ultra/pull/37) | `5ccf654f` | #38 · `feat/hirs-provenance-reproducibility-audit` | [#509](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51980815667) | `success` |
| [#38](https://github.com/gasparcsneto/HIRS-Ultra/pull/38) | `45c62546` | #39 · `feat/hirs-multimethod-readiness-audit` | [#514](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51991323201) | `success` |
| [#39](https://github.com/gasparcsneto/HIRS-Ultra/pull/39) | `351bbf30` | #40 · `feat/hirs-operational-coverage-audit` | [#519](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51998128187) | `success` |
| [#40](https://github.com/gasparcsneto/HIRS-Ultra/pull/40) | `53c5f0d1` | #41 · `feat/hirs-multimethod-calibration-audit` | [#524](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52004553855) | `success` |
| [#41](https://github.com/gasparcsneto/HIRS-Ultra/pull/41) | `ed878db5` | #42 · `feat/hirs-external-assessments-audit` | [#529](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52011843303) | `success` |
| [#42](https://github.com/gasparcsneto/HIRS-Ultra/pull/42) | `ab6adf34` | #43 · `feat/hirs-investigation-plans-audit` | [#534](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52023300590) | `success` |
| [#43](https://github.com/gasparcsneto/HIRS-Ultra/pull/43) | `5c3be66f` | #44 · `feat/hirs-digital-sources-audit` | [#539](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52034047187) | `success` |
| [#44](https://github.com/gasparcsneto/HIRS-Ultra/pull/44) | `2a4774c5` | #45 · `feat/hirs-personal-entries-audit` | [#544](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52047029055) | `success` |
| [#45](https://github.com/gasparcsneto/HIRS-Ultra/pull/45) | `0a30e3c3` | #46 · `feat/hirs-consolidated-audit-package` | [#549](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52059925230) | `failure` |
| [#46](https://github.com/gasparcsneto/HIRS-Ultra/pull/46) | `73f314b5` | #47 · `feat/hirs-consent-governance-audit` | [#554](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52071022254) | `failure` |
| [#47](https://github.com/gasparcsneto/HIRS-Ultra/pull/47) | `bfe999b2` | #48 · `feat/hirs-dossier-hicg-integration` | [#561](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52122955684) | `failure` |
| [#48](https://github.com/gasparcsneto/HIRS-Ultra/pull/48) | `87fa8257` | #49 · `feat/hirs-mobile-320px-overflow-fix` | [#564](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52132924394) | `failure` |
| [#49](https://github.com/gasparcsneto/HIRS-Ultra/pull/49) | `6f42fe44` | #50 · `feat/hirs-dossier-integrity-verification` | [#567](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52140594894) | `failure` |
| [#50](https://github.com/gasparcsneto/HIRS-Ultra/pull/50) | `0cac2609` | #51 · `feat/hirs-offline-dossier-verifier` | [#570](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52144473844) | `success` |
| [#51](https://github.com/gasparcsneto/HIRS-Ultra/pull/51) | `72851010` | #52 · `feat/hirs-structural-integrity-audit` | [#573](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52150620699) | `success` |
| [#52](https://github.com/gasparcsneto/HIRS-Ultra/pull/52) | `45b4daec` | #53 · `feat/hirs-dossier-hisi-integration` | [#576](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52156752419) | `failure` |
| [#53](https://github.com/gasparcsneto/HIRS-Ultra/pull/53) | `724f5f70` | #54 · `feat/hirs-atlas-domain-coverage` | [#579](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52160847163) | `failure` |
| [#54](https://github.com/gasparcsneto/HIRS-Ultra/pull/54) | `2880cad5` | #56 · `feat/hirs-dossier-hiac-integration` | [#582](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52164878853) | `success` |
| [#56](https://github.com/gasparcsneto/HIRS-Ultra/pull/56) | `1302ddc2` | #55 · `feat/hirs-archival-dossier-manifest` | [#584](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52180701359) | `success` |
| [#55](https://github.com/gasparcsneto/HIRS-Ultra/pull/55) | `e5c8eda0` | #57 · `feat/hirs-snapshot-diff-comparator` | [#588](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52195467564) | `success` |
| [#57](https://github.com/gasparcsneto/HIRS-Ultra/pull/57) | `ec37e52f` | #58 · `feat/hirs-snapshot-series-audit` | [#591](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52203483823) | `success` |
| [#58](https://github.com/gasparcsneto/HIRS-Ultra/pull/58) | `d4251390` | #59 · `feat/hirs-reproducibility-bundle` | [#594](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52209404863) | `success` |
| [#59](https://github.com/gasparcsneto/HIRS-Ultra/pull/59) | `f861bbec` | #60 · `feat/hirs-custody-ledger` | [#597](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52407518533) | `success` |
| [#60](https://github.com/gasparcsneto/HIRS-Ultra/pull/60) | `457b7019` | #61 · `feat/hirs-compliance-attestation` | [#600](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52418059996) | `success` |
| [#61](https://github.com/gasparcsneto/HIRS-Ultra/pull/61) | `bcd082b5` | #62 · `feat/hirs-hiab-hiat-integration` | [#605](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52437176268) | `success` |
| [#62](https://github.com/gasparcsneto/HIRS-Ultra/pull/62) | `2be1a50e` | #63 · `feat/hirs-dossier-hiat-integration` | [#610](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52443058612) | `success` |
| [#63](https://github.com/gasparcsneto/HIRS-Ultra/pull/63) | `dbb9923d` | #64 · `feat/hirs-stack-integration-audit` | [#616](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52644070691) | `success` |
| [#64](https://github.com/gasparcsneto/HIRS-Ultra/pull/64) | `b91cea3b` | #65 · `feat/hirs-stack-ci-stabilization` | [#619](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52644807648) | `success` |
| [#65](https://github.com/gasparcsneto/HIRS-Ultra/pull/65) | `95a1f7a2` | #66 · `feat/hirs-ci-playwright-cache` | [#622](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52663559263) | `success` |

Se a coluna `push` considerar a execução `push` mais recente do mesmo SHA, independentemente da branch, e for combinada com a execução `pull_request`, **20 de 29 PRs** ficam com as duas execuções em `success`. Os demais eram #38, #45, #46, #47, #48, #49, #52, #53 e #57. Considerando todas as 86 execuções registradas para os 29 SHAs, **18 de 29 PRs** não tinham nenhuma execução diferente de `success`; os demais eram #35, #38, #45, #46, #47, #48, #49, #52, #53, #54 e #57.

As linhas #63–#65 desta tabela foram acrescentadas na consulta de 30 de dezembro de 2026 e não entram nas contagens acima. O push posterior do SHA do PR #63 ocorreu quando a branch do PR #64 foi publicada. O PR #66 não tinha push posterior no mesmo SHA.

## PRs com CI não verde no SHA atual

A tabela lista cada execução, no SHA atual, cuja conclusão diferiu de `success`.

| PR | Execução | Evento | Branch | Conclusão | Tentativa final | Job “Testes sintéticos” (última tentativa) | Job “Varredura de segredos” (última tentativa) |
|---|---|---|---|---|---|---|---|
| [#35](https://github.com/gasparcsneto/HIRS-Ultra/pull/35) | [#489](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/49485465451) | `push` | `feat/hirs-human-identity-scientific-deepening` | `cancelled` | 2 | `cancelled` (Interface e navegadores: cancelled) | `success` |
| [#38](https://github.com/gasparcsneto/HIRS-Ultra/pull/38) | [#512](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51987810314) | `push` | `feat/hirs-provenance-reproducibility-audit` | `cancelled` | 1 | `cancelled` (Interface e navegadores: cancelled) | `success` |
| [#38](https://github.com/gasparcsneto/HIRS-Ultra/pull/38) | [#513](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51987813814) | `pull_request` | `feat/hirs-provenance-reproducibility-audit` | `cancelled` | 1 | `cancelled` (Interface e navegadores: cancelled) | `success` |
| [#45](https://github.com/gasparcsneto/HIRS-Ultra/pull/45) | [#547](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52056949311) | `push` | `feat/hirs-personal-entries-audit` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#45](https://github.com/gasparcsneto/HIRS-Ultra/pull/45) | [#548](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52056954121) | `pull_request` | `feat/hirs-personal-entries-audit` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#45](https://github.com/gasparcsneto/HIRS-Ultra/pull/45) | [#549](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52059925230) | `push` | `feat/hirs-consolidated-audit-package` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#46](https://github.com/gasparcsneto/HIRS-Ultra/pull/46) | [#552](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52064065226) | `push` | `feat/hirs-consolidated-audit-package` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#46](https://github.com/gasparcsneto/HIRS-Ultra/pull/46) | [#553](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52064071751) | `pull_request` | `feat/hirs-consolidated-audit-package` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#46](https://github.com/gasparcsneto/HIRS-Ultra/pull/46) | [#554](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52071022254) | `push` | `feat/hirs-consent-governance-audit` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#47](https://github.com/gasparcsneto/HIRS-Ultra/pull/47) | [#559](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52073878550) | `push` | `feat/hirs-consent-governance-audit` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#47](https://github.com/gasparcsneto/HIRS-Ultra/pull/47) | [#560](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52073884687) | `pull_request` | `feat/hirs-consent-governance-audit` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#47](https://github.com/gasparcsneto/HIRS-Ultra/pull/47) | [#561](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52122955684) | `push` | `feat/hirs-dossier-hicg-integration` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#48](https://github.com/gasparcsneto/HIRS-Ultra/pull/48) | [#562](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52122990737) | `push` | `feat/hirs-dossier-hicg-integration` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#48](https://github.com/gasparcsneto/HIRS-Ultra/pull/48) | [#563](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52123061274) | `pull_request` | `feat/hirs-dossier-hicg-integration` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#48](https://github.com/gasparcsneto/HIRS-Ultra/pull/48) | [#564](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52132924394) | `push` | `feat/hirs-mobile-320px-overflow-fix` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#49](https://github.com/gasparcsneto/HIRS-Ultra/pull/49) | [#567](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52140594894) | `push` | `feat/hirs-dossier-integrity-verification` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#52](https://github.com/gasparcsneto/HIRS-Ultra/pull/52) | [#576](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52156752419) | `push` | `feat/hirs-dossier-hisi-integration` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#53](https://github.com/gasparcsneto/HIRS-Ultra/pull/53) | [#579](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52160847163) | `push` | `feat/hirs-atlas-domain-coverage` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#54](https://github.com/gasparcsneto/HIRS-Ultra/pull/54) | [#580](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52160863553) | `push` | `feat/hirs-atlas-domain-coverage` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |
| [#57](https://github.com/gasparcsneto/HIRS-Ultra/pull/57) | [#590](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52195562796) | `pull_request` | `feat/hirs-snapshot-diff-comparator` | `failure` | 1 | `failure` (Interface e navegadores: failure) | `success` |

Em todas essas execuções, o job “Resultado da verificação” também registrou `failure`. Nos PRs #35, #38 e #54, o push posterior no mesmo SHA, registrado na branch sucessora, concluiu com `success`. Nos PRs #35 e #54, a execução `pull_request` concluiu com `success`; no PR #38, ela permanecia `cancelled`. Nos PRs #49, #52 e #53, as duas execuções da própria branch concluíram com `success`, enquanto o push posterior no mesmo SHA, na branch sucessora, concluiu com `failure`.

## Ancestralidade e verificação dos deltas

Para cada PR foram executados `git merge-base --is-ancestor <base> <head>` e `git diff --check <base>..<head>`, usando os commits atuais das bases e das origens. O repositório local não era um clone raso. Os SHAs informados pelo GitHub para a origem e a base de cada PR coincidiram com as referências remotas locais e com a consulta direta por `git ls-remote`.

| PR | Branch de origem | SHA completo | Commits no delta | Base ancestral | `git diff --check` |
|---|---|---|---|---|---|
| [#35](https://github.com/gasparcsneto/HIRS-Ultra/pull/35) | `feat/hirs-human-identity-scientific-deepening` | `8e51f648604a3a3e54f8d3b593f783d477fe7786` | 9 | Sim | Sem apontamentos |
| [#36](https://github.com/gasparcsneto/HIRS-Ultra/pull/36) | `feat/analysis-on-hisd` | `f8ad71c8576bd195319abaca879eda079864559a` | 6 | Sim | Sem apontamentos |
| [#37](https://github.com/gasparcsneto/HIRS-Ultra/pull/37) | `feat/hirs-longitudinal-trajectory-audit` | `5ccf654f8634a8900c52a64bbd89b0066c916e14` | 2 | Sim | Sem apontamentos |
| [#38](https://github.com/gasparcsneto/HIRS-Ultra/pull/38) | `feat/hirs-provenance-reproducibility-audit` | `45c625464f7348cd8c6de384a8db10541ba01ed8` | 2 | Sim | Sem apontamentos |
| [#39](https://github.com/gasparcsneto/HIRS-Ultra/pull/39) | `feat/hirs-multimethod-readiness-audit` | `351bbf30f0ff94b73d0038e15f005c9167aeb656` | 2 | Sim | Sem apontamentos |
| [#40](https://github.com/gasparcsneto/HIRS-Ultra/pull/40) | `feat/hirs-operational-coverage-audit` | `53c5f0d172576af804a4051004da304098652563` | 2 | Sim | Sem apontamentos |
| [#41](https://github.com/gasparcsneto/HIRS-Ultra/pull/41) | `feat/hirs-multimethod-calibration-audit` | `ed878db57007a801056f800363ede3e196030a22` | 2 | Sim | Sem apontamentos |
| [#42](https://github.com/gasparcsneto/HIRS-Ultra/pull/42) | `feat/hirs-external-assessments-audit` | `ab6adf34fb6b23d68433405fbf338357083a093f` | 2 | Sim | Sem apontamentos |
| [#43](https://github.com/gasparcsneto/HIRS-Ultra/pull/43) | `feat/hirs-investigation-plans-audit` | `5c3be66f9e50c09c6ff66f22e9281421a19ff8ca` | 2 | Sim | Sem apontamentos |
| [#44](https://github.com/gasparcsneto/HIRS-Ultra/pull/44) | `feat/hirs-digital-sources-audit` | `2a4774c5e3e44bb43879e3a0d32ede96b4508522` | 2 | Sim | Sem apontamentos |
| [#45](https://github.com/gasparcsneto/HIRS-Ultra/pull/45) | `feat/hirs-personal-entries-audit` | `0a30e3c3851a5ba0cd559ba6dbb6ad40eda5a37f` | 2 | Sim | Sem apontamentos |
| [#46](https://github.com/gasparcsneto/HIRS-Ultra/pull/46) | `feat/hirs-consolidated-audit-package` | `73f314b52e1a4a3d6b497f3f428c2c790af807b1` | 2 | Sim | Sem apontamentos |
| [#47](https://github.com/gasparcsneto/HIRS-Ultra/pull/47) | `feat/hirs-consent-governance-audit` | `bfe999b2f120abc56ceb6f2e768745a4c98f69db` | 3 | Sim | Sem apontamentos |
| [#48](https://github.com/gasparcsneto/HIRS-Ultra/pull/48) | `feat/hirs-dossier-hicg-integration` | `87fa82573e26c40199c1b2cbc26175d9d46ec5a7` | 1 | Sim | Sem apontamentos |
| [#49](https://github.com/gasparcsneto/HIRS-Ultra/pull/49) | `feat/hirs-mobile-320px-overflow-fix` | `6f42fe44878ec254b47ab30131dbd7a6e8481fa9` | 1 | Sim | Sem apontamentos |
| [#50](https://github.com/gasparcsneto/HIRS-Ultra/pull/50) | `feat/hirs-dossier-integrity-verification` | `0cac2609000923e91b6293520fb2fd61c7c358cd` | 1 | Sim | Sem apontamentos |
| [#51](https://github.com/gasparcsneto/HIRS-Ultra/pull/51) | `feat/hirs-offline-dossier-verifier` | `72851010a74414f666e656f1f7383dde2c434a33` | 1 | Sim | Sem apontamentos |
| [#52](https://github.com/gasparcsneto/HIRS-Ultra/pull/52) | `feat/hirs-structural-integrity-audit` | `45b4daece3d72aadd2547f18ace58da58e8b50e8` | 1 | Sim | Sem apontamentos |
| [#53](https://github.com/gasparcsneto/HIRS-Ultra/pull/53) | `feat/hirs-dossier-hisi-integration` | `724f5f70c5a4ae042098058f86b20a1e3176cfb7` | 1 | Sim | Sem apontamentos |
| [#54](https://github.com/gasparcsneto/HIRS-Ultra/pull/54) | `feat/hirs-atlas-domain-coverage` | `2880cad552d96eb0b923b1b44ef1ee5b01d6baaf` | 1 | Sim | Sem apontamentos |
| [#56](https://github.com/gasparcsneto/HIRS-Ultra/pull/56) | `feat/hirs-dossier-hiac-integration` | `1302ddc241e0a8ccb4efc16d61db25945002bb1b` | 1 | Sim | Sem apontamentos |
| [#55](https://github.com/gasparcsneto/HIRS-Ultra/pull/55) | `feat/hirs-archival-dossier-manifest` | `e5c8eda0a6944080948fc0ed7a36335899e0d3a0` | 1 | Sim | Sem apontamentos |
| [#57](https://github.com/gasparcsneto/HIRS-Ultra/pull/57) | `feat/hirs-snapshot-diff-comparator` | `ec37e52f558c9eb05ca49e9e329059a0a7eb2156` | 1 | Sim | Sem apontamentos |
| [#58](https://github.com/gasparcsneto/HIRS-Ultra/pull/58) | `feat/hirs-snapshot-series-audit` | `d4251390b33f5394efb61c2213f49aa0ab7616f3` | 1 | Sim | Sem apontamentos |
| [#59](https://github.com/gasparcsneto/HIRS-Ultra/pull/59) | `feat/hirs-reproducibility-bundle` | `f861bbec14c9b198103bf9f9b384262e8b768cec` | 1 | Sim | Sem apontamentos |
| [#60](https://github.com/gasparcsneto/HIRS-Ultra/pull/60) | `feat/hirs-custody-ledger` | `457b7019e5b8124937da56efdc930715c5a40121` | 1 | Sim | Sem apontamentos |
| [#61](https://github.com/gasparcsneto/HIRS-Ultra/pull/61) | `feat/hirs-compliance-attestation` | `bcd082b56b5d50aeede8aa21c75f569eab09f94b` | 3 | Sim | Sem apontamentos |
| [#62](https://github.com/gasparcsneto/HIRS-Ultra/pull/62) | `feat/hirs-hiab-hiat-integration` | `2be1a50e2b1a101495f1f26d9e061861526b33c0` | 3 | Sim | Sem apontamentos |
| [#63](https://github.com/gasparcsneto/HIRS-Ultra/pull/63) | `feat/hirs-dossier-hiat-integration` | `dbb9923dc27c90da2c6854baf3a30ac03c6798e9` | 4 | Sim | Sem apontamentos |
| [#64](https://github.com/gasparcsneto/HIRS-Ultra/pull/64) | `feat/hirs-stack-integration-audit` | `b91cea3bf67d52e9414bd323277f70c22a233a46` | 1 | Sim | Sem apontamentos |
| [#65](https://github.com/gasparcsneto/HIRS-Ultra/pull/65) | `feat/hirs-stack-ci-stabilization` | `95a1f7a203220128dea5ca4bca99a249b06bc571` | 1 | Sim | Sem apontamentos |
| [#66](https://github.com/gasparcsneto/HIRS-Ultra/pull/66) | `feat/hirs-ci-playwright-cache` | `537dc1a8ac6c69c947f93b4550c3076b15759f06` | 1 | Sim | Sem apontamentos |

Os 29 PRs retornaram código 0 nos dois comandos. O commit atual de `main` é ancestral do PR #35, e os commits dos 29 PRs são ancestrais do PR #63 (considerando o próprio commit do PR #63). Os cinco PRs anteriores (#27, #31, #32, #33 e #34) também retornaram código 0 nos mesmos dois comandos.

Na consulta de 30 de dezembro de 2026, os três pares acrescentados (#63 → #64, #64 → #65 e #65 → #66) também retornaram código 0 nos dois comandos. A verificação foi repetida para todos os 37 pares consecutivos de `main` até o PR #66 (`main → #27 → #31 → #32 → #33 → #34 → #35 … #63 → #64 → #65 → #66`), e todos retornaram código 0. O commit da `main` continuava ancestral do PR #66.

Na comparação acumulada entre a base do PR #35 (`fe0b7dbe`) e o PR #63 (`dbb9923d`), foram observados 61 arquivos alterados, 62.898 inserções e 16.278 remoções; `git diff --check` também retornou código 0.

## Títulos dos PRs

- [#35](https://github.com/gasparcsneto/HIRS-Ultra/pull/35) — Human Identity Scientific Deepening (HISD)
- [#36](https://github.com/gasparcsneto/HIRS-Ultra/pull/36) — Integrar a análise descritiva e a navegação mais limpa sobre o HISD
- [#37](https://github.com/gasparcsneto/HIRS-Ultra/pull/37) — Auditoria longitudinal e multimétodo de evidências descritivas (HILT)
- [#38](https://github.com/gasparcsneto/HIRS-Ultra/pull/38) — HIPA: Auditoria de proveniência, revisões ontológicas e pacote reproduzível de evidências
- [#39](https://github.com/gasparcsneto/HIRS-Ultra/pull/39) — HIMC: Auditoria de cobertura multimétodo e prontidão instrumental
- [#40](https://github.com/gasparcsneto/HIRS-Ultra/pull/40) — feat(hico): auditoria descritiva de cobertura operacional por macrodomínio, classe científica e lacunas investigáveis
- [#41](https://github.com/gasparcsneto/HIRS-Ultra/pull/41) — feat(hica): auditoria descritiva de calibração e confiabilidade multimétodo
- [#42](https://github.com/gasparcsneto/HIRS-Ultra/pull/42) — feat(hiea): auditoria descritiva de avaliações externas, curadoria e proveniência (Bloco 1)
- [#43](https://github.com/gasparcsneto/HIRS-Ultra/pull/43) — feat(hisp): Auditoria de Planos de Investigação, Sessões Guiadas e Reaproveitamento Contextual (Bloco 1)
- [#44](https://github.com/gasparcsneto/HIRS-Ultra/pull/44) — feat(hids): auditoria de fontes digitais, proveniência de extratores e revogação (Blocos 1 e 2)
- [#45](https://github.com/gasparcsneto/HIRS-Ultra/pull/45) — feat(hipn): auditoria de registros pessoais, versões de atividade e vínculos de evidência (Blocos 1 e 2)
- [#46](https://github.com/gasparcsneto/HIRS-Ultra/pull/46) — feat(hicp): dossiê consolidado de auditoria descritiva e manifesto SHA-256 (Blocos 1 e 2)
- [#47](https://github.com/gasparcsneto/HIRS-Ultra/pull/47) — feat(hicg): auditoria de governança de consentimento, versões de termos e trilha de revogações (Blocos 1 e 2)
- [#48](https://github.com/gasparcsneto/HIRS-Ultra/pull/48) — HICP: integrar a HICG como 11º domínio do dossiê consolidado
- [#49](https://github.com/gasparcsneto/HIRS-Ultra/pull/49) — Corrigir estouro horizontal de 320 px no webkit-iphone em #analise
- [#50](https://github.com/gasparcsneto/HIRS-Ultra/pull/50) — feat(hivc): verificação criptográfica SHA-256 e comparação estrutural de snapshots do dossiê consolidado
- [#51](https://github.com/gasparcsneto/HIRS-Ultra/pull/51) — feat(hivo): verificador offline SHA-256 em Python (paridade Rust) e comparação local Snapshot A vs B
- [#52](https://github.com/gasparcsneto/HIRS-Ultra/pull/52) — feat(hisi): auditoria de integridade estrutural, proveniência referencial e coerência temporal cross-domain
- [#53](https://github.com/gasparcsneto/HIRS-Ultra/pull/53) — feat(hicp/hivc/hivo): integrar HISI como 12º domínio no dossiê consolidado, HIVC e HIVO
- [#54](https://github.com/gasparcsneto/HIRS-Ultra/pull/54) — feat(hiac): mapa descritivo de cobertura ontológica Atlas ↔ 12 domínios em #analise
- [#56](https://github.com/gasparcsneto/HIRS-Ultra/pull/56) — feat(hicp/hivc/hivo): integrar HIAC como 13º domínio no dossiê consolidado e verificadores SHA-256
- [#55](https://github.com/gasparcsneto/HIRS-Ultra/pull/55) — feat(hiae): pacote arquivável imprimível e manifesto SHA-256 verificável offline
- [#57](https://github.com/gasparcsneto/HIRS-Ultra/pull/57) — feat(hide): comparador descritivo de snapshots locais, diff HTML offline e hardening WebKit
- [#58](https://github.com/gasparcsneto/HIRS-Ultra/pull/58) — feat(hias): auditoria descritiva de série multi-snapshot local e --series offline
- [#59](https://github.com/gasparcsneto/HIRS-Ultra/pull/59) — feat(hiab): pacote portátil de reprodutibilidade científica
- [#60](https://github.com/gasparcsneto/HIRS-Ultra/pull/60) — feat(hiag): cadeia de custódia criptográfica & auditoria em lote
- [#61](https://github.com/gasparcsneto/HIRS-Ultra/pull/61) — feat(hiat): adiciona atestado descritivo de conformidade científica
- [#62](https://github.com/gasparcsneto/HIRS-Ultra/pull/62) — feat(hiar): integra atestado HIAT ao pacote de reprodutibilidade HIAB
- [#63](https://github.com/gasparcsneto/HIRS-Ultra/pull/63) — feat(hiat-dossie): integrar HIAT como 14º domínio do dossiê consolidado e verificadores SHA-256
- [#64](https://github.com/gasparcsneto/HIRS-Ultra/pull/64) — docs(pilha): auditoria descritiva da integração empilhada HISD–HIAT (#35–#63)
- [#65](https://github.com/gasparcsneto/HIRS-Ultra/pull/65) — docs(pilha): diagnóstico das execuções de CI não verdes de HISD a HIAT
- [#66](https://github.com/gasparcsneto/HIRS-Ultra/pull/66) — ci(playwright): adiciona cache e espelho alternativo para instalação dos navegadores

## Orientações para merge

A integração manual deve respeitar a ordem derivada das bases: primeiro os PRs anteriores que ligam `main` ao PR #35 (#27 → #31 → #32 → #33 → #34), depois a sequência #35–#63 registrada acima e, por fim, o PR desta auditoria. Cada PR permanece disponível como recorte do seu delta.

Alternativamente, um mantenedor pode preparar um PR consolidado com base em `main`, preservando o commit do topo da pilha como ancestral, para apresentar o conjunto completo em uma única revisão.

Antes de integrar, confira novamente os SHAs e a CI atual. Quando houver execução não verde no SHA atual, o mantenedor deve revisar essas execuções antes de integrar o PR. Depois de revisar e aprovar, um mantenedor pode realizar a integração manualmente com merge commit, ajustando e conferindo a base do PR sucessor a cada etapa. Não utilize merge automatizado.

Não utilize squash. Se a política do projeto exigir squash, ajuste os PRs sucessores de forma explícita porque os SHAs antigos deixam de ser ancestrais. Compare os deltas antes e depois, preserve a ordem de eventuais migrações e execute os testes e a CI sobre a nova base. Revise especialmente a migração do banco e o fluxo completo de consentimento, backup, diário, DPE, relatório, exportação e exclusão, bem como a verificação dos manifestos e pacotes do dossiê consolidado.

A partir da integração, novas branches podem nascer da `main` atualizada. Revise separadamente a proteção da branch e a disposição dos PRs históricos. A proteção administrativa da `main` continua sujeita à [configuração manual](engenharia-ci.md).

## Itens não verificados e limites

- Este registro é um retrato da consulta indicada. Alterações posteriores de branches, bases, estados dos PRs ou reexecuções de CI não estão refletidas.
- A CI dos PRs anteriores ao #35 e eventuais outros tipos de verificação fora do GitHub Actions (por exemplo, status de commit de serviços externos) não foram incluídos. Execuções em SHAs anteriores ao SHA atual de cada PR também não foram incluídas.
- Os logs individuais dos jobs não foram analisados. As causas das falhas e dos cancelamentos, e o motivo das conclusões diferentes entre execuções do mesmo SHA, não foram determinados.
- Os testes locais de Rust, web e navegador dos PRs anteriores não foram reexecutados para esta auditoria; os resultados de CI acima são os registrados pelo GitHub Actions.
- Não foram verificadas aprovações de revisão humana, possibilidade de merge calculada pelo GitHub, regras de proteção ou configurações administrativas das branches.
- `git diff --check` verifica erros de espaço em branco e marcadores de conflito detectados pelo Git. Sua aprovação não avalia o conteúdo nem o comportamento das alterações.
- Não houve revisão linha a linha de todas as alterações dos PRs auditados.

## Diagnóstico das execuções não verdes

Em 29 de dezembro de 2026, foram lidos os logs das 20 execuções não verdes listadas anteriormente (incluindo as duas tentativas da execução #489). Em todas, o job “Testes sintéticos” terminou sem sucesso na etapa “Interface e navegadores”; as etapas “Rust e SQLCipher” e “Contratos dos catálogos e automação” concluíram com sucesso. A falha do job “Resultado da verificação” decorreu do resultado desse job dependente.

| PR | Execuções | Registro nos logs | PR posterior com a alteração correspondente |
|---|---|---|---|
| [#35](https://github.com/gasparcsneto/HIRS-Ultra/pull/35) | [#489](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/49485465451) | `cancelled` nas tentativas 1 e 2. Job encerrado após 25 min 15 s e 25 min 16 s, com `The operation was canceled.` durante o Playwright. | [#39](https://github.com/gasparcsneto/HIRS-Ultra/pull/39) |
| [#38](https://github.com/gasparcsneto/HIRS-Ultra/pull/38) | [#512](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51987810314), [#513](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51987813814) | `cancelled`. Ambos os jobs encerrados após 25 min 14 s, com `The operation was canceled.` durante o Playwright. | [#39](https://github.com/gasparcsneto/HIRS-Ultra/pull/39) |
| [#45](https://github.com/gasparcsneto/HIRS-Ultra/pull/45) | [#547](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52056949311), [#548](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52056954121), [#549](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52059925230) | `webkit-iphone`: 14 testes falharam em cada execução; esperado `<= 320`, recebido `342`. | [#49](https://github.com/gasparcsneto/HIRS-Ultra/pull/49) |
| [#46](https://github.com/gasparcsneto/HIRS-Ultra/pull/46) | [#552](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52064065226), [#553](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52064071751), [#554](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52071022254) | `webkit-iphone`: 15 testes falharam em cada execução (os 14 anteriores e o HICP); esperado `<= 320`, recebido `342`. | [#49](https://github.com/gasparcsneto/HIRS-Ultra/pull/49) |
| [#47](https://github.com/gasparcsneto/HIRS-Ultra/pull/47) | [#559](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52073878550), [#560](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52073884687), [#561](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52122955684) | `webkit-iphone`: 16 testes falharam em cada execução; 15 receberam largura `342` (esperado `<= 320`) e o HICG recebeu estouro `22` (esperado `<= 0`). | [#49](https://github.com/gasparcsneto/HIRS-Ultra/pull/49) |
| [#48](https://github.com/gasparcsneto/HIRS-Ultra/pull/48) | [#562](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52122990737), [#563](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52123061274), [#564](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52132924394) | `webkit-iphone`: 16 testes falharam em cada execução, com os mesmos testes e valores de estouro do PR #47. | [#49](https://github.com/gasparcsneto/HIRS-Ultra/pull/49) |
| [#49](https://github.com/gasparcsneto/HIRS-Ultra/pull/49) | [#567](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52140594894) | `webkit-iphone`, teste HIMC: `/api/personal/evidence/operational-coverage: Load request cancelled`. | [#58](https://github.com/gasparcsneto/HIRS-Ultra/pull/58) |
| [#52](https://github.com/gasparcsneto/HIRS-Ultra/pull/52) | [#576](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52156752419) | `webkit-iphone`, teste HIMC: `/api/personal/evidence/coverage: Load request cancelled`; teste HISI: `/api/personal/hmaa due to access control checks.` | [#58](https://github.com/gasparcsneto/HIRS-Ultra/pull/58) |
| [#53](https://github.com/gasparcsneto/HIRS-Ultra/pull/53) | [#579](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52160847163) | `webkit-iphone`, teste HISI: `/api/personal/hmaa due to access control checks.` | [#58](https://github.com/gasparcsneto/HIRS-Ultra/pull/58) |
| [#54](https://github.com/gasparcsneto/HIRS-Ultra/pull/54) | [#580](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52160863553) | `webkit-iphone`, teste HISI: `/api/personal/hmaa due to access control checks.` | [#58](https://github.com/gasparcsneto/HIRS-Ultra/pull/58) |
| [#57](https://github.com/gasparcsneto/HIRS-Ultra/pull/57) | [#590](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52195562796) | `webkit-iphone`, teste HIMC: `/api/personal/evidence/atlas-domain-coverage: Load request cancelled`; teste HISI: `/api/personal/hmaa due to access control checks.` | [#58](https://github.com/gasparcsneto/HIRS-Ultra/pull/58) |

Alterações posteriores correspondentes, todas ancestrais de `b91cea3b` e ainda presentes nesse commit:

- O PR #39 (`351bbf30`) alterou o limite do job “Testes sintéticos” em `.github/workflows/ci.yml` de `timeout-minutes: 25` para `timeout-minutes: 45`. As durações registradas coincidem com o limite anterior; os logs registram somente `The operation was canceled.` Outras execuções dos mesmos SHAs concluíram com sucesso: [#490](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/49485468420) e [#491](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51873945783) para o PR #35, e [#514](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51991323201) para o PR #38. No PR #39, as execuções [#517](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51994347024) e [#518](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/51994352714) concluíram com sucesso.
- O PR #49 (`6f42fe44`) adicionou regras de largura em `web/src/style.css` para os filtros `.personal-entries-filters` e `.digital-sources-filters`, além de um teste de regressão em 320 px.
- O PR #58 (`d4251390`) alterou `web/e2e/phase0.spec.ts` para que o coletor `requestfailed` do teste HIMC ignore cancelamentos de requisição e para que o teste HISI navegue somente por hash. Nas 12 execuções dos PRs #45–#48, todos os testes com falha registraram estouro de 22 px. As cinco execuções não verdes dos PRs #49, #52, #53, #54 e #57 registraram apenas as mensagens de WebKit acima; cada um desses cinco SHAs também possui outras execuções com sucesso, conforme registrado na seção “CI no SHA atual”.

Nenhuma execução foi reexecutada durante esta leitura dos logs.

## PR consolidado

Em 30 de dezembro de 2026 foi preparado o PR consolidado em rascunho da branch `feat/hirs-consolidated-hisd-hiat`, com base `main`, seguindo o modelo descrito em [Estratégia de integração consolidada](integracao-empilhada.md). A branch foi criada a partir de `feat/hirs-ci-playwright-cache`, no commit `537dc1a8ac6c69c947f93b4550c3076b15759f06` do PR #66, e recebeu somente o commit desta atualização do documento. O commit do PR #66 e todos os commits dos PRs anteriores da cadeia permanecem ancestrais da branch consolidada.

| Item | Valor observado |
|---|---|
| Base | `main` (`a95afffb48f13db735de6941111cc95d0702367e`) |
| Origem | `feat/hirs-consolidated-hisd-hiat` |
| Topo da pilha preservado como ancestral | PR #66 · `537dc1a8ac6c69c947f93b4550c3076b15759f06` |
| Commits em `main..HEAD` | 462 (461 até o PR #66 e 1 desta atualização), sem commits de merge |
| `git diff --stat main..HEAD` | 699 arquivos alterados, 448.487 inserções e 2 remoções |
| `git diff --check main..HEAD` | Sem apontamentos |

O intervalo `main..HEAD` inclui os PRs anteriores que ligam `main` ao PR #35 (#27, #31, #32, #33 e #34), os PRs #35–#63 e os PRs #64–#66. Por isso, os números acima são maiores que os da comparação entre a base do PR #35 e o PR #63 registrada na seção “Ancestralidade e verificação dos deltas”.

Migrações em `server/migrations/`, na ordem dos nomes de arquivo. A `main` não contém o diretório `server/migrations/`; as 12 migrações aparecem como adicionadas na comparação `main..HEAD`:

1. `0001_foundation.sql`
2. `0002_digital_sources.sql`
3. `0003_personal_research.sql`
4. `0004_operations.sql`
5. `0005_external_results.sql`
6. `0006_planning_and_text.sql`
7. `0007_evidence_and_text.sql`
8. `0008_hmaa.sql`
9. `0009_assessment_sessions.sql`
10. `0010_assessment_time.sql`
11. `0011_guided_assessment.sql`
12. `0012_research_session_consent.sql`

O PR consolidado apresenta o conjunto completo em uma única revisão contra a `main`. Os PRs empilhados continuam abertos e disponíveis como recortes dos seus deltas.

Nada foi mesclado. A `main` permanece em `a95afffb48f13db735de6941111cc95d0702367e`, e nenhum dos PRs da cadeia (#27, #31–#66) foi mesclado ou fechado.

Orientação para a integração manual: depois de revisar e aprovar o PR consolidado, um mantenedor pode integrá-lo manualmente com merge commit, o que preserva os PRs empilhados como ancestrais. Não utilize merge automatizado. Não utilize squash. Se a política do projeto exigir squash, ajuste os PRs sucessores de forma explícita, porque os SHAs antigos deixam de ser ancestrais; compare os deltas antes e depois, preserve as migrações na ordem e execute os testes e a CI sobre a nova base. Revise separadamente a proteção da branch e a disposição dos PRs históricos. A proteção administrativa da `main` continua sujeita à [configuração manual](engenharia-ci.md).
