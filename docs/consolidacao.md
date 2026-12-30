# Consolidação científica e de engenharia

## Cadeia de integração auditada

| PR | Base observada | Head observado | Dependência | Estado |
| --- | --- | --- | --- | --- |
| #3 | `a95afff` | `79f19de` | Fase 0 sobre main | Aberto, sem conflito |
| #5 | `79f19de` | `4c57ed1` | Partes funcionais da #1 para DPE e DCHIM | Aberto, sem conflito |
| #6 | `4c57ed1` | `e803a0e` | Arquitetura e UI do #5 para supervisão de CI, backup e expansão | Aberto, sem conflito |

Para cada par, a API marcou `mergeable=true` e
`mergeable_state=clean`. O Git confirmou ancestralidade direta entre
base e head, e `git diff --check` passou nos três deltas.
O roteiro de integração é revisão humana na ordem #3 → #5 → #6 → PR
de consolidação. Ao incorporar cada dependência, retargete o sucessor para
a branch principal e confira diffs, ancestralidade, regressões e a CI
do novo SHA. Um merge commit preserva a ancestralidade esperada se o
projeto permitir. Com squash ou rebase, confira o conjunto de commits e
rebaseie os sucessores em branch de trabalho, removendo reaplicações
da base pelos diffs. O estado sem conflito vale para os SHAs observados.

As regressões cumulativas incluem questionário, pontuação e histórico
originais, SQLCipher, backup, rota de modelos, Atlas temporal, catálogo
de 50 macrodomínios e 24 módulos e a atividade da Academy.

## Observações digitais voluntárias

O DPE aceita o texto colado ou um arquivo UTF-8 de até 16 KiB por fonte.
Cada confirmação abrange um UUID e uma finalidade, com versão de
consentimento. O contexto vem de escolha explícita, com ausência
representada por `null`. A fonte também pode ser marcada indisponível.
Nesse caso, as contagens permanecem ausentes. A data registrada é a
hora da ingestão UTC. O aplicativo não tenta adivinhar quando o texto
foi escrito.

A regra versionada conta pontos de código Unicode, sequências
alfanuméricas e formas distintas sensíveis a caixa. Formas com
normalizações Unicode distintas podem resultar em contagens distintas.
O servidor analisa em memória e persiste apenas contagens,
identificador, categoria da fonte, contexto declarado e versões
no banco cifrado. Conteúdo bruto, caminho, nome do arquivo e vocabulário
não constam no esquema, na API de saída ou no backup. A aplicação
trata as medidas como observações textuais. Inferências psicológicas e
hipóteses ficam fora desse fluxo.

A revogação limpa contexto e contagens, preservando o registro mínimo
de consentimento e revogação. A exclusão apaga a linha. Exportação e
exclusão globais incluem as fontes. Cópias e exportações anteriores
exigem gestão separada. Em texto produzido por terceiros, use somente
material para o qual exista autorização. A aplicação opera na fronteira
local já documentada e depende da conta e do dispositivo confiáveis.

## Curadoria e bateria

O catálogo inclui o IPIP de 50 itens em inglês como ficha bibliográfica
de domínio público, com referência para chave e regra de inversão e soma.
A ontologia ganhou um subdomínio, cinco construtos e um par candidato
faceta/nuance. Os agrupamentos editoriais não atribuem validade à
taxonomia. A Academy agora oferece leituras primárias sobre WHO-5,
estudo brasileiro, licença e pontuação do IPIP.

A bateria psicométrica permanece pendente. Para liberar uma versão é
necessário conferir a tradução específica, a população, evidência de
validade para a finalidade, autorização de aplicação e a situação
profissional aplicável. O registro bibliográfico de um método não
ativa pontuação. O participante já pode usar observações digitais
descritivas, consultar seu histórico e estudar a tarefa sintética.

[IPIP · permissão](https://ipip.ori.org/newPermission.htm) · [IPIP · edição e chave](https://ipip.ori.org/new_ipip-50-item-scale.htm) · [IPIP · regra de pontuação](https://ipip.ori.org/newScoringInstructions.htm)

## Resultados

| PR de base | CI de push | CI de pull request |
| --- | --- | --- |
| #3 | [Aprovada](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47482169202) | [Aprovada](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47482172682) |
| #5 | [Aprovada](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47483304137) | [Aprovada](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47483311149) |
| #6 | [Aprovada](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47485266952) | [Aprovada](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47485269777) |

No ensaio de estimação do DCHIM, a semente 831 produziu 282 medidas
no trecho de teste. A persistência estimada foi 0,658 (intervalo central
posterior de 90% de 0,50 a 0,75). O RMSE foi 0,614 para a dinâmica,
frente a 0,625 para a referência sem memória. A cobertura aproximada
foi 89,4% e 91,1%, respectivamente. A melhora de erro é específica desse
gerador. O teste repetiu recuperação em quatro sementes e verificou
abstenção para uma série sem persistência. Os parâmetros de contexto e
escala ainda são ancorados. Matriz multidimensional, interações
contextuais e validade de mensuração continuam sujeitas às etapas
do [modelo matemático](modelos-matematicos.md).

Na suíte local, passaram 22 testes Rust, 13 testes Python e 8 testes
de ponta a ponta em Chromium desktop e WebKit com perfil de iPhone
emulado. O teste de migração conferiu a preservação do aceite original.
A suíte DPE verificou limites de entrada, ausência explícita,
proveniência, rejeição sem aceite, exportação sem texto bruto, revogação
e exclusão, usando dados sintéticos. Formatação, Clippy, build da
interface e Gitleaks passaram.

O primeiro SHA publicado falhou no teste de migração no runner GitHub.
A permissão do diretório temporário dependia do `umask`. O servidor
recusou a pasta acessível ao grupo antes de abrir o SQLCipher. O supervisor
registrou a falha e reservou a primeira tentativa do incidente. A
correção cria o diretório da amostra com modo 0700. A checagem de
privacidade do servidor foi preservada. A falha inicial está registrada
no [log do PR](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47488179110).
