# Engineering Failure Memory

A revisão do histórico do GitHub Actions abrangeu as 26 execuções
disponíveis antes desta entrega. Vinte foram aprovadas. Seis falharam,
em três SHAs, com um evento `push` e um `pull_request` por SHA. A revisão
dos logs identificou duas causas e uma reincidência entre os PRs #7 e #11.

| PR | Causa confirmada | Correção observada | Eventos |
| --- | --- | --- | --- |
| #3 | Verificação Gitleaks sem linha de checksum reconhecida | Formatação explícita com `printf` em `79f19de`, com o mesmo digest | [push](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47482076953) · [pull_request](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47482095948) |
| #7 | Pasta temporária da migração no teste sem modo privado explícito | Criação com modo 0700 em `9f1df0e` | [push](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47488151737) · [pull_request](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47488179110) |
| #11 | Pasta de chaves do teste de recuperação sem modo privado explícito | Criação com modo 0700 em `4bef653` | [push](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47497929685) · [pull_request](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47497949931) |

O supervisor registra falhas terminais por evento, tentativa, job e etapa.
O agrupamento usa SHAs distintos e preserva as observações individuais.
Casos conhecidos são incorporados do catálogo versionado. Ocorrências novas
recebem classificação indeterminada até revisão do diagnóstico. Ao observar
aprovação nos dois eventos, o supervisor vincula o SHA de resolução.
O histórico separado de tentativas mantém o limite de três por incidente.

```sh
python3 scripts/engineering_failure_memory.py
python3 scripts/engineering_failure_memory.py --classify-run ID --cause fixture_diretorio_privado
python3 scripts/verify_ci.py --pr NUMERO --history
```

A base SQLite contém metadados de engenharia e fica sob o diretório Git
comum. Use o mesmo `--ledger` ao retomar em outro clone. Mantenha os logs
brutos no ambiente de investigação. O registro roda quando o supervisor
observa a execução. As conclusões remotas continuam no GitHub Actions.

O preflight registra arquitetura, sistema, umask e versões. A CI fixa
Ubuntu 24.04 e Node 22. O ambiente local desta revisão usou Linux x86_64,
Node 24.22.3, Rust 1.94.1 e Python 3.12.14. A mesma versão fixada do
Rust e os mesmos lockfiles valem nos dois ambientes. O teste usa
umasks 0000, 0022 e 0077 e caminhos com espaços e Unicode. Exercita
migração, rotação de acesso, rejeição de chave ou pasta inválida e
portabilidade da criação privada. A verificação Gitleaks compara
diretamente o SHA256 dos bytes ao digest fixado. A etapa de varredura
continua obrigatória em ambos os eventos.

## Limite de tamanho do nome do lote HAES

Uma fila sintética em diretório próximo ao limite POSIX de nome de
arquivo reproduziu `ENAMETOOLONG` ao acrescentar `.proximo` na rotação.
Esse limite depende do sistema de arquivos. No caso reproduzido, a
fila ainda continha um SHA em verificação. O teste de regressão usa
duas chamadas concorrentes e verifica que ambas retornam o mesmo
diretório privado, com o SHA, a fase e o predecessor preservados.
Essa verificação preventiva foi realizada sem alterar o estado ativo.

## Verificação local da migração 0008

O primeiro preflight do HMAA detectou uma asserção desatualizada na
etapa de recuperação. O banco reportou corretamente o esquema 8 e o
teste ainda esperava 7. As verificações de backup, restauração e
recuperação foram atualizadas para exigir o esquema 8. A matriz de
permissões continua exercitando a rotação de acesso sob os três umasks.

O ensaio longitudinal do HMAA mantém o saldo diário na verificação
de retorno. O primeiro teste sintético liberou o intervalo, mas ainda
tinha sete minutos para um protocolo de oito. A preparação agora
reserva saldo suficiente no teste de temporalidade e mantém um teste
independente de parada por tempo.

A navegação do relatório destacou corretamente a característica
no Atlas. O primeiro ensaio de navegador falhou porque o seletor
por rótulo exato não encontrou o campo nativo já selecionado. O
ensaio passou a localizar o campo pelo papel e nome acessíveis e
continua exigindo o mesmo identificador após a navegação.

No ensaio transcontextual, o diário respondeu corretamente com HTTP 200,
conforme seu contrato de gravação idempotente. A primeira asserção
esperava 201. O teste passou a conferir o contrato vigente e preservou
as verificações dos vínculos e da composição.

A expansão bibliográfica alterou de 150 para 190 o tamanho do
manifesto SKAE. O primeiro preflight reteve a contagem antiga.
A verificação agora exige a contagem publicada, os 40 novos
locadores distintos, os tipos de versão e família e os direitos
ainda pendentes.

O primeiro ensaio do navegador encontrou a discordância do
dossiê, mas o novo relatório abreviava a frase usada para
identificar a atribuição. A interface recuperou a marcação
explícita como interpretação registrada e o teste confere
também a justificativa do ASIE.

## Prontidão instrumental no PR #18

O preflight encontrou rótulos do CAT repetidos nas três sementes. O
teste passou a localizar os resultados no painel da semente aberta.
Os eventos remotos do primeiro SHA detectaram, em WebKit móvel,
393 px de largura rolável num viewport de 390 px com as curvas
politômicas abertas. A tabela agora distribui as colunas dentro do
painel e quebra rótulos longos. O teste continua a exigir que a
página caiba na janela e confere a tabela em uma largura de 320 px.
O incidente foi classificado como regressão com uma tentativa de
remediação reservada.
[Push original](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47578205192) · [PR original](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47578222071)

No ensaio multidimensional, o preflight local encontrou o rótulo
de extremidades repetido nas combinações de cenário e estratégia.
O teste localiza o cenário e a estratégia antes de verificar a
seção de extremidades. As checagens da largura da página e da
tabela permanecem nas três resoluções.

No PR #19, Chromium e WebKit excederam em 8 px o viewport no
ensaio remoto. A reprodução em 320 px com DejaVu Sans apontou
o botão Sair na barra superior flexível. A barra passou a quebrar
linha e o ensaio agora usa a fonte alternativa para impedir a
reincidência. As verificações continuam a exigir largura da página
e da tabela dentro do viewport. Os dois eventos foram registrados
como uma regressão do mesmo SHA, com uma tentativa reservada.
[Push original](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47583348300) · [PR original](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47583367698)


## Matriz responsiva da v0.2.0-alpha

Reprodução de #18 e #19 orientou a matriz de preflight. Chromium e
WebKit móvel conferem larguras de 320, 390 e 768 px com fonte padrão
e DejaVu Sans. A matriz exige que o documento e o botão de saída
caibam na janela. Confere a tabela MIRT aberta e navega pelo Atlas,
registro de instrumentos e Academy. A busca usa uma expressão
sintética longa. O ensaio politômico conserva a verificação da
tabela aberta a 320 px.

Na verificação local, o primeiro protocolo de observação ficou
ausente quando ainda não havia vínculo no Atlas. A composição agora
permite iniciar a primeira coleta e conserva a exigência de vínculo
para conclusão. O teste cobre os cinco protocolos em seus respectivos
escopos e a tentativa de concluir sem vínculo.

O preflight detectou vínculos do ATQ do tipo subdomínio onde
SIRE exige construtos medidos. O catálogo agora vincula as treze
subescalas como construtos e preserva os quatro grupos do ATQ como
subdomínios. A asserção original de integridade foi mantida.

## Verificações da expansão científica e operacional

A suíte passou a conferir a integridade dos indicadores de cada
protocolo HMAA e a linhagem bibliográfica. A verificação HTTP
inicial usou a rota de leitura do dossiê para tentar desvincular
um registro. A resposta 405 expôs o erro do teste. A versão
corrigida usa a rota própria de exclusão do vínculo e exige que
a conclusão fique indisponível para reutilização. A aplicação
continua rejeitando o uso de um indicador diferente no recibo.

## Inicialização concorrente do SQLCipher

No PR #33, o preflight local interrompeu a publicação quando dois
testes de migração abriram bancos cifrados em paralelo sob `umask 0077`.
O SQLCipher rejeitou a aplicação da chave antes de concluir sua
inicialização adicional. Oito repetições isoladas da dupla de testes
passaram antes da correção. A ordem de inicialização na dependência
permite que a segunda conexão chegue antes da conclusão da primeira.

A abertura e a aplicação da chave passam pela mesma exclusão mútua no
servidor, na inspeção de backups e nas fixtures de migração. O teste
`concurrent_keyed_store_startup` sincroniza o início de oito aberturas
em diretórios privados distintos e exige um cabeçalho cifrado em cada
banco. A matriz de permissões continua exercitando as migrações em
processos novos sob `0000`, `0022` e `0077`.

## Verificação de janelas breves no navegador

No preflight do SHA `5a69dc2`, o Chromium chegou à fase de resposta
do experimento de reordenação espacial, e a consulta do teste perdeu
a janela intermediária de 500 ms. O contexto da falha registrou a regra
e as opções de resposta visíveis. A verificação preventiva observa
as transições do DOM desde o início da tentativa e exige a sequência
completa de posições, o intervalo e a regra na ordem prevista pelo
protocolo.

## Edição compartilhada entre Atlas e guias

O preflight local de `6939134` encontrou guias com o marcador de edição
0.190.0 depois de o Atlas passar para 0.191.0. A prova do erro foi mantida.
O materializador de roteiros confere as edições dos guias e da
classificação científica antes de escrever o catálogo HMAA. Um teste
sintético com cada manifesto divergente confirmou a rejeição no início
da operação. A verificação integral do Atlas continua no preflight.

### Dossiê e perspectiva durante navegação no Atlas

O preflight local de `8d65912` executou 153 de 156 casos de navegador
com sucesso. Dois casos ainda procuravam a redação anterior do planejador
sobre registros contrários, embora o painel já distinguisse o total de
vínculos do total de registros distintos. A jornada Deep no Chromium
também selecionou uma perspectiva antes que o dossiê de destino abrisse.
As reproduções foram preservadas como falhas locais.

O Atlas usa a rota recebida do aplicativo para abrir o dossiê e escolher a
perspectiva inicial. O teste espera a característica de destino e continua
verificando os totais, o contexto, a perspectiva e a volta ao relatório.
