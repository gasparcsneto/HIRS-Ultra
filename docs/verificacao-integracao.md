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
humano do workflow. No SHA intermediário `13e04c8`, a primeira
execução de push foi cancelada na instalação das dependências
dos navegadores. O EFM registrou o incidente e o GitHub executou
novamente os jobs malsucedidos do push. A segunda tentativa desse
evento e a primeira do pull request passaram. Como a credencial
da CLI expirou, a confirmação usou os dados REST do conector
oficial com os critérios do verificador existente.
[Procedimento da CI](engenharia-ci.md) · [Push](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/48243647500) · [Pull request](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/48243649396)


### Escopo e revisão da cadeia

O inventário do Atlas 0.43.0 em ambiente isolado conserva 50
macrodomínios, 265 subdomínios, 1.206 características e 622 indicadores
candidatos. São 601 elementos com indicador direto e 302 com atividade.
A biblioteca reúne 150 protocolos originais, dos quais 20 são
automatizados, além de 13 atividades externas. O contador de
documentação psicométrica aplicável permanece em zero. As quantidades
são contagens de catálogo e cobertura. A separação por classe
científica e as metas finais seguem no plano diretor.
[Plano diretor](plano-diretor.md) · [Método de auditoria](../scripts/audit_scientific_coverage.py)

Na revisão do delta, a resolução da revisão vigente no frontend é
compartilhada entre Atlas e integração de evidências. A inicialização
cifrada usa uma única função para abrir e aplicar a chave, inclusive
na inspeção de backups. O teste de concorrência desse caminho e a
execução da biblioteca orientada integram o preflight. Os roteiros
gerados são auditados em relação às fichas e premissas registradas.
A candidata e os ensaios operacionais usam dados sintéticos.
[Privacidade e segurança](privacidade-seguranca.md)

Uma cópia de um banco sintético criado pelo binário arquivado do
PR #27 foi restaurada pela candidata em outro diretório. Ambos
acusaram esquema SQLCipher 11 no diagnóstico e exportaram JSON
1.15.0. Perfil e registro permaneceram iguais após a atualização.
A reversão restaurou a cópia anterior para uma terceira pasta com
o binário arquivado, que exportou o mesmo JSON inicial. O
ensaio usou chaves novas, sem acessar o armazenamento arquivado.

### Desempenho e recursos

Linha de base na mesma instância Cloud Linux x86-64, com binário Rust
`debug`, builds de produção Vite e registros sintéticos equivalentes.
Comparação da interface em `6573901` e `13e04c8`. Para a API,
foram feitas 20 solicitações sequenciais por caminho depois da
primeira chamada. Os tamanhos são do JSON recebido em loopback.
Não representam transferência pela rede do participante.

| Rota | Base p50 / p95 (ms) | Revisão p50 / p95 (ms) | Bytes por resposta |
| --- | ---: | ---: | ---: |
| Fundação | 88,75 / 104,13 | 88,23 / 107,95 | 1.519.828 |
| Histórico individual | 0,82 / 0,91 | 0,86 / 0,99 | 550 |
| HMAA | 623,71 / 646,51 | 622,56 / 637,12 | 329.109 |
| Dossiê de agência | 4,39 / 6,53 | 4,36 / 4,97 | 3.029 |

As quatro rotas serviram HTTP 200 em todas as amostras. A primeira
resposta de Fundação foi 258 ms na base e 284 ms na revisão. A memória residente do servidor ao
fim do ensaio foi 79.232 KiB e 79.704 KiB, respectivamente. Esses
valores descrevem o binário de diagnóstico neste host.
O HMAA concentra a latência de cálculo. A Fundação concentra o
volume transferido. Mudanças de cache ou de contrato terão revisão e
medição separadas.

Em Chromium desktop e WebKit emulado a 390 px, os p50 da revisão
após a primeira abertura até o título do painel foram 265 ms e
251 ms, em cinco repetições por motor. Em seis transições por motor,
o formulário HMAA apareceu em p50 de 1,33 s em ambos, o histórico em
48 e 51 ms, e o título do Atlas em 87 e 129 ms. O ensaio não
registrou erro JavaScript ou HTTP. Houve seis cancelamentos de
requisição em WebKit em cada build. Um traço adicional identificou
o cancelamento de `GET /api/personal/hmaa` ao sair do painel.
A emulação e o tamanho da amostra limitam inferências de desempenho.

A revisão de dependências teve três avisos RustSec no `serde_json`
1.0.154. A correção isolou `serde_json` 1.0.157 e `serde`,
`serde_core` e `serde_derive` 1.0.230 no lockfile. As três
versões 1.0.229 de Serde estavam retiradas no índice oficial.
O diff de resolução não alterou outros pacotes. A renovação dos
avisos RustSec e a consulta npm fazem parte da verificação desta revisão.
[RUSTSEC-2026-0649](https://rustsec.org/advisories/RUSTSEC-2026-0649.html) · [RUSTSEC-2026-0650](https://rustsec.org/advisories/RUSTSEC-2026-0650.html) · [RUSTSEC-2026-0659](https://rustsec.org/advisories/RUSTSEC-2026-0659.html)

A prévia usa somente o SHA candidato com preflight integral, os
dois eventos GitHub Actions e parecer estratégico. O PR #27
permanece a referência operacional arquivada. A candidata tem
portal Cloud com acesso do proprietário, sessão HIRS e chaves
próprias. Seu armazenamento isolado contém somente observações
sintéticas. O plano de validação distingue experimentos originais
de instrumentos autorizados e bloqueados.
[Plano de validação](plano-validacao-beta.md) · [Ações humanas](../HUMAN_ACTION_REQUIRED.md)

## Dependências e prevenção na etapa anterior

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
