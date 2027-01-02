# Perfil Accelerated do HAES

Este documento define o perfil **Accelerated** como modo de uso do HAES
existente. Ele não altera `scripts/haes.py`, não cria agentes e não
reconstrói o HAES. Os perfis implementados continuam sendo **Econômico**,
**Equilibrado** (padrão) e **Máxima qualidade**, com os limites descritos em
[Engenharia autônoma do HIRS](haes.md). O perfil Accelerated organiza o
trabalho em lotes maiores e usa a seleção determinística de testes durante o
lote. A bateria integral obrigatória continua no fim de cada lote, e a CI
continua executando a suíte completa em `push` e em `pull_request`.

O trabalho segue no computador do agente, sem Codex Cloud, VPS, APIs pagas ou
despesas adicionais.

## Controles do perfil

| Controle | Equilibrado (referência) | Accelerated |
| --- | --- | --- |
| Tamanho dos lotes | Uma tarefa da fila por despacho | Lote planejado de funcionalidades relacionadas. Referência inicial da metodologia: 5 a 10 funcionalidades de interface, 2 a 5 integrações entre módulos, 1 a 3 modelos matemáticos complexos por lote |
| Frequência dos testes | Verificação do preflight a cada entrega | Testes escolhidos por `scripts/testes_afetados.py` durante o lote; bateria integral uma vez ao fim do lote; nova bateria integral após qualquer correção |
| Alterações críticas | Revisão avançada para autenticação, criptografia, privacidade, migrações e modelagem | Verificação específica imediata para segurança, criptografia, permissões, consentimento e migrações; o seletor devolve a bateria integral para esses caminhos |
| Paralelização | Papéis chamados pela sessão ativa | Desenvolvimento independente enquanto a CI executa, somente quando não altera arquivos, bancos ou binários usados pelos testes em execução |
| Risco de regressões | Política conservadora para código científico e de segurança | Mesmos critérios de aprovação; nenhum teste removido, nenhuma cobertura reduzida, nenhuma falha ignorada |
| Custo de retrabalho | Limite de 2 correções por campanha | Mesmo limite de remediações por incidente da CI (três); em falha, primeiro os testes afetados, depois a bateria integral |
| Frequência de publicação | Publicação automática opcional por reserva | Publicação ao fim do lote, com menos publicações intermediárias |
| Consumo de recursos | Limites de ciclos, despachos e tempo da campanha | Revisão estratégica abrangente a cada cinco lotes ou diante de risco crítico; scripts determinísticos no lugar de chamadas repetidas |
| Tempo de execução | Janela de campanha de 90 min e prazo de papel de 10 min | Medido por lote; nenhuma meta de aceleração é declarada sem medição |

Os limites de campanha do HAES não foram modificados. A tabela descreve o
modo de trabalho, não uma nova configuração do supervisor.

## Seleção de testes durante o lote

`scripts/testes_afetados.py` compara a árvore de trabalho com uma base Git
(por padrão, a base de mesclagem com `origin/main`) e inclui alterações
preparadas, não preparadas e arquivos novos não rastreados. Renomeações são
tratadas como remoção e adição, então o caminho antigo também é classificado.

| Arquivos alterados | Suítes selecionadas |
| --- | --- |
| `docs/`, `README.md`, `HUMAN_ACTION_REQUIRED.md`, `catalog/NOTICE.md` | Nenhuma |
| `web/src/`, `web/index.html`, `web/tsconfig.json`, `web/e2e/` | Playwright (com build web e `cargo build` antes) |
| `server/src/**/*.rs` fora dos caminhos críticos | Rust e Playwright |
| `catalog/`, `schemas/` | Rust, Python e Playwright, porque catálogos são embutidos no servidor e lidos pelos contratos Python |
| `tests/test_*.py` | O próprio módulo Python |
| Scripts com testes conhecidos (por exemplo `scripts/haes.py`) | Os módulos Python que os exercitam |
| Workflow da CI, migrações, armazenamento, autenticação, manutenção, manifestos, lockfiles, configuração do Playwright, preflight, verificação da CI, gitleaks, nomes com consentimento, criptografia, autenticação, permissões ou segredos | Bateria integral |
| Qualquer caminho desconhecido | Bateria integral |

O resultado é determinístico: a mesma lista de arquivos produz a mesma
seleção, independentemente da ordem. O seletor é auxílio ao desenvolvedor.
Ele não é chamado pela CI.

## Medição de linha de base

Valores medidos em 30 de dezembro de 2026, no commit
`1d18705abd9ee432e62eaa576c4e35ed3c763303` da `main`. Tempos locais em
segundos, etapas executadas em sequência, com o diretório `target` já
compilado (compilação incremental sem alterações). Durante parte do Playwright da linha
de base, uma execução local do cargo-nextest rodou ao mesmo tempo; as demais
etapas rodaram isoladas.

| Etapa local | Linha de base (s) | Resultado |
| --- | ---: | --- |
| `npm --prefix web run build` | 9,91 | aprovado |
| `cargo fmt --all -- --check` | 0,81 | aprovado |
| `cargo clippy --locked --all-targets -- -D warnings` | 0,52 | aprovado |
| `cargo build --locked` | 0,17 | aprovado |
| `cargo test --locked` | 105,28 | 156 aprovados |
| `python -m unittest discover -s tests -v` | 111,32 | 282 aprovados |
| `gitleaks git --redact .` | 5,36 | sem achados |
| `gitleaks git --staged --redact .` | 0,44 | sem achados |
| Playwright `--retries=0` | 1274,29 | 222 aprovados |

### Verificação local deste lote

Mesmas etapas, medidas em sequência depois das alterações deste lote, com o
diretório `target` já compilado. A suíte Python passou a ter 298 testes com os
16 testes novos do seletor.

| Etapa local | Linha de base (s) | Este lote (s) | Resultado deste lote |
| --- | ---: | ---: | --- |
| `git diff --check` | não medido | 0,01 | aprovado |
| `tsc --noEmit` (web) | incluído no build | 7,91 | aprovado |
| `vite build` (web) | incluído no build | 2,69 | aprovado |
| `npm --prefix web run build` | 9,91 | não repetido como comando único | — |
| `cargo fmt --all -- --check` | 0,81 | 0,55 | aprovado |
| `cargo clippy --locked --all-targets -- -D warnings` | 0,52 | 0,19 | aprovado |
| `cargo build --locked` | 0,17 | 0,16 | aprovado |
| `cargo test --locked` | 105,28 | 105,80 | 156 aprovados |
| `python -m unittest discover -s tests -v` | 111,32 | 110,53 | 298 aprovados |
| `gitleaks git --redact .` | 5,36 | 4,83 | sem achados |
| `gitleaks git --staged --redact .` | 0,44 | 0,42 | sem achados |
| `actionlint` | não medido | 0,004 | aprovado |
| Playwright `--retries=0` | 1274,29 | 1249,02 | 222 aprovados |

As diferenças entre as duas colunas são pequenas e vêm de execuções únicas;
não são apresentadas como ganho.

### CI

Durações em segundos informadas pela API de jobs do GitHub Actions, do início
ao fim de cada job ou etapa.

| Execução | Evento | Duração da execução | Testes sintéticos | Varredura de segredos | Resultado da verificação |
| --- | --- | ---: | ---: | ---: | ---: |
| [#647](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52866299028) | push | 1757 | 1741 | 12 | 4 |
| [#648](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52866353553) | pull_request | 1957 | 1946 | 12 | 4 |
| [#653](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52880418185) | push | 1484 | 1475 | 14 | 2 |
| [#654](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52880457265) | pull_request | 1934 | 1925 | 13 | 2 |
| [#655](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52884676183) | push (main) | 1470 | 1462 | 11 | 3 |

| Execução | Preparar dependências web | Restaurar cache | Instalar sistema e navegadores | Rust e SQLCipher | Contratos Python | Interface e navegadores |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| #647 | 2 | 7 | 50 | 343 | 109 | 1218 |
| #648 | 4 | 6 | 40 | 401 | 157 | 1328 |
| #653 | 2 | 6 | 32 | 255 | 81 | 1092 |
| #654 | 4 | 8 | 28 | 397 | 140 | 1338 |
| #655 | 2 | 4 | 29 | 256 | 85 | 1081 |

Em todas essas execuções a restauração do cache dos navegadores foi usada e a
etapa de salvar o cache foi pulada. A etapa **Interface e navegadores**, que
inclui o build web e o Playwright, é a mais longa do job **Testes
sintéticos**.

### Timeouts recorrentes

A listagem das 655 execuções do workflow registrou 13 execuções com conclusão
`cancelled`: #242, #245, #456, #459, #460, #489, #494, #496, #497, #498,
#505, #512 e #513. Em todas elas o job **Testes sintéticos** terminou como
`cancelled` entre 1506 s e 1516 s, com a etapa **Interface e navegadores**
cancelada depois de 893 s a 1049 s, enquanto Rust, contratos Python e a
varredura de segredos tinham passado. O job tinha `timeout-minutes: 25`
até o commit `351bbf3` (26 de dezembro de 2026, 16:05 UTC-3), que alterou o
limite para 45. As execuções canceladas listadas foram criadas entre 11 e 26
de dezembro de 2026.

Depois dessa alteração, a primeira tentativa da execução
[#617](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52644085115/attempts/1)
teve **Testes sintéticos** cancelado após 2716 s, na etapa **Interface e
navegadores**. O diagnóstico registrado em
[Instalação dos navegadores na CI](engenharia-ci.md#instalação-dos-navegadores-na-ci)
atribui esse caso ao download lento de pacotes do sistema, antes do cache e
do espelho alternativo. A segunda tentativa passou.

## Comparação entre perfis

Somente valores medidos. Campos sem medição ficam como **a medir**. Os
valores do lote Accelerated desta fase estão na seção seguinte, quando
medidos.

| Métrica | Equilibrado | Accelerated |
| --- | --- | --- |
| Tempo total por lote | a medir | a medir |
| Tempo efetivo de implementação | a medir | a medir |
| Tempo de compilação | a medir | a medir |
| Tempo de testes | a medir | a medir |
| Tempo de espera da CI | a medir | a medir |
| Quantidade de chamadas aos agentes | a medir | a medir |
| Quantidade de baterias integrais | a medir | a medir |
| Quantidade de remediações | a medir | a medir |
| Retrabalho | a medir | a medir |
| Regressões | a medir | a medir |
| Funcionalidades efetivamente concluídas | a medir | a medir |
| Tokens e custos | a medir | a medir |

A linha de base acima mede etapas isoladas da verificação, não lotes
completos de desenvolvimento. Por isso ela não preenche a comparação entre
perfis. A metodologia busca inicialmente uma aceleração de duas a três vezes;
esse valor é uma meta, não um resultado medido.

## Limites

- Não declarar ganhos de velocidade que não tenham sido medidos.
- Não remover testes, reduzir cobertura, acrescentar repetições que ocultem
  falhas ou mudar os eventos que disparam a CI.
- Os nomes **Testes sintéticos**, **Varredura de segredos** e **Resultado da
  verificação** permanecem.
- Dados sintéticos apenas. O perfil não autoriza inferência conjunta ou
  clínica, nem exposição de `personal_entries.narrative` ou
  `personal_profile.alias`.

## Autorização permanente de desenvolvimento

Autorização permanente concedida pelo proprietário, Gaspar da Silveira Neto, e registrada em 2 de janeiro de 2027. Este registro é declarativo e não altera controles críticos de segurança, critérios de aprovação, regras de consentimento, verificações obrigatórias da CI nem a lógica do supervisor determinístico do HAES.

A autorização abrange todas as modalidades e áreas descritas em [Autorização permanente de desenvolvimento](../AGENTS.md#autorização-permanente-de-desenvolvimento) e no [plano diretor](plano-diretor.md#autorização-permanente-de-desenvolvimento). As declarações de governança também estão em [Engenharia autônoma do HIRS](haes.md#autorização-permanente-de-desenvolvimento).

### Autorização 6. Desenvolvimento multiagente

Autorizo a utilização de até quatro agentes simultâneos, incluindo o Strategic Review Agent, desde que a infraestrutura e os limites da assinatura permitam.

Priorize:

* Um agente de revisão estratégica.
* Um executor científico.
* Um executor tecnológico.
* Um executor especializado adicional, ativado sob demanda.

Utilize a quantidade mínima necessária para cada lote.

Reduza automaticamente a concorrência quando houver desperdício de tokens, conflitos, retrabalho ou ausência de benefício mensurável.

Preserve o HAES como supervisor determinístico.

Utilize contexto seletivo, memória compartilhada, comunicação estruturada, reutilização de componentes e automação convencional.

Não habilite despesas adicionais.

### Autorização 7. Desenvolvimento acelerado

Autorizo o agrupamento de implementações relacionadas em lotes maiores.

Utilize testes direcionados durante a implementação e testes integrais nos checkpoints obrigatórios.

Priorize paralelização segura, compilação incremental, cache, famílias parametrizadas, processamento em lote e reutilização de resultados verificáveis.

Não reduza cobertura científica ou tecnológica.

Não ignore falhas, verificações obrigatórias ou controles críticos.

**Decisão do proprietário em 2 de janeiro de 2027, às 15:33 (UTC-3):** Gaspar da Silveira Neto decidiu que os merges automáticos na `main` continuam após CI 100% verde. Esta decisão prevalece sobre a linha "Não faça merge automático na main", da seção 9 do documento de autorização, e mantém a regra já vigente e a permissão salva do proprietário.

### Autorização 9. Limites da autorização

Esta autorização não substitui:

* Licenças de terceiros.
* Pareceres profissionais.
* Aprovações éticas.
* Validação psicométrica empírica.
* Consentimento de participantes.
* Requisitos legais e regulamentares.

Não altere unilateralmente controles críticos de segurança ou critérios de aprovação.

Não contrate serviços pagos.

Não publique dados pessoais ou materiais protegidos.

Classifique os impedimentos e registre as decisões humanas conforme [Classificação dos impedimentos e fila de decisões humanas](../HUMAN_ACTION_REQUIRED.md#classificação-dos-impedimentos-e-fila-de-decisões-humanas).
