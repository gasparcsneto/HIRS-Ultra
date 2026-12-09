# Verificação da etapa de integração

A operação segue a estratégia de integração empilhada. A branch de
desenvolvimento parte do head aprovado do PR #12. A revisão preserva
os commits publicados e apresenta o delta para decisão humana.

## Segurança e prontidão

O servidor usa a fronteira de loopback, sessão autenticada, proteção de
origem e SQLCipher. Os testes verificam autenticação, expiração e revogação
de sessão, migração, controle de permissões, backups, restauração,
exportação e exclusão. O HIIE tem asserções próprias de consentimento,
idempotência e remoção de vínculos após a revogação digital.
O arquivo original e as métricas detalhadas da fonte não são copiados
para o dossiê. Em MacBook e iPhone físicos, verifique instalação,
certificado e acesso HTTPS privado, login, revogação e visualização.
Os testes de WebKit móvel usam emulação. [Manual da alpha](alpha-operacao.md)

## Prontidão da beta privada

A base `65739012e03781a9b4970c7db6667582a8efcfaf` acumula 41 commits e
73 arquivos em relação à base do PR #33. São 49 arquivos de catálogo,
seis de documentação, cinco scripts, três arquivos Rust, quatro arquivos
de testes Python e seis arquivos do frontend e da sua suíte. O delta
preserva as dependências travadas, o workflow e as onze migrações. A
referência operacional do PR #27 está no histórico.

O diagnóstico da jornada reutiliza os cinco casos Playwright. Cada nível
confere as seções cumulativas do relatório individual e a entrada no
histórico. O Atlas recebe a identidade e a revisão da evidência sem o
texto da narrativa. A exclusão em Advanced verifica a remoção do vínculo
no Atlas e no relatório. O caso Ultra exige zero instrumentos liberados
pelo plano. Os testes mantêm as larguras e a navegação por teclado.
O preflight inicial detectou nomes acessíveis duplicados para dois
links do relatório Deep. O vínculo de evidência ganhou um nome próprio
e o teste verifica o destino dos dois links. A revisão reprovada ficou
somente no histórico local do ramo de desenvolvimento até a correção.

A proposta isolada de CI `325327b45335e23a7399af204cc01a4be953de63`
passou em leitura YAML, checagem Bash e fixtures APT nos formatos
`.list` e `.sources`. A troca de espelho é idempotente e conserva
`Signed-By`, as origens independentes, permissões e todos os comandos
de teste. O endereço oficial retornou HTTP 200 para o índice Noble.
A execução no runner Ubuntu 24.04 e a publicação permanecem no aceite
humano do workflow. [Procedimento da CI](engenharia-ci.md)

## Dependências e prevenção

A árvore bloqueada mostra `hirs-server → nalgebra 0.34.2 → simba 0.9.1 → paste 1.0.15`.
A consulta às dependências publicadas identificou
`nalgebra 0.35.0 → simba 0.10`. A versão 0.10.2 do Simba não
declara `paste`. Foi mantido o lockfile para evitar uma alteração
de álgebra linear no mesmo delta que o novo ensaio. Uma futura
migração deve comparar os resultados numéricos, a portabilidade
do compilador e as dependências resolvidas. A substituição por
outro macroproc na aplicação não retiraria a dependência
transitiva que vem do Simba.
[Aviso RUSTSEC](https://rustsec.org/advisories/RUSTSEC-2024-0436) · [Simba](https://crates.io/crates/simba/0.10.2) · [nalgebra](https://crates.io/crates/nalgebra/0.35.0)

O EFM, a matriz de umask e o supervisor por SHA continuam obrigatórios.
O resultado dos checks remotos aparece no PR com links dos dois eventos.

## Ensaio operacional

Em Linux, a atualização gerou um backup cifrado do esquema 6.
O binário de release iniciou em loopback, migrou para o esquema 7
e preservou a conta sintética. O login, a exportação 1.6.0 e a
consulta do HIIE responderam com a sessão local. As cópias
dos esquemas 6 e 7 foram restauradas em pastas distintas e
passaram no diagnóstico SQLCipher. A recuperação de acesso
renovou a chave da sessão local e preservou a chave do banco.

## Resultados sintéticos do HC3LM

Entre as seis simulações contextuais do PR #12, duas das três
abstenções tiveram ganho com a carga ancorada e perderam esse
ganho ao variar a carga do segundo método. Na terceira, a referência
foi competitiva até com as taxas conhecidas do simulador. Esse
diagnóstico descreve o comportamento nas séries simuladas.

A mistura hierárquica manteve ganho acima de 0,002 sobre a melhor
referência em 5 de 6 simulações contextuais, para as duas dispersões
testadas e com cargas ancoradas. A sexta ficou abaixo do limiar nas
duas dispersões. As seis simulações de taxas constantes perderam
para a referência e as seis sem variação de contexto permaneceram
em abstenção. Em três das seis séries contextuais o intervalo central
da diferença de taxas incluiu zero sob o prior mais estreito.
O resultado ainda depende da grade, das cargas fixas e do gerador.
A decisão original de abstenção ficou preservada.
