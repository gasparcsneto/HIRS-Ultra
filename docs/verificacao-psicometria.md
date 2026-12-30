# Verificação da etapa de psicometria computacional

## Integração e dependências

O PR de revisão consolidada usa a branch de origem do PR #11 como
base. A branch atual descende do PR #13 e inclui os PRs #12 e #13
como ancestrais, com os commits na ordem original. O delta
consolidado preserva as migrações até o esquema 7. A decisão de
integração fica para revisão humana.

O commit de dependências altera somente `Cargo.lock` e
`server/Cargo.toml`. O grafo resolve `nalgebra 0.35.0` e
`simba 0.10.2` e retira `paste`. O `cargo-audit` voltou com
zero alertas e avisos em 144 dependências do lockfile, com base
de avisos datada de 5 de dezembro de 2026. A comparação executou
dois binários com bancos sintéticos isolados e verificou 1.483
valores de ponto flutuante em nove relatórios. A tolerância
absoluta foi 1e−11 e a relativa 1e−10. As estruturas e os demais
campos coincidiram. Para repetir com dois binários preservados,
use `python3 scripts/compare_research.py ANTES DEPOIS`.

O EFM, o verificador de SHA e a matriz de umask continuam
obrigatórios. O preflight rodou em Linux x86_64 com a toolchain
do repositório, 55 testes Rust, 39 Python e 24 de navegador.
As verificações remotas constam no PR.

## Prontidão operacional

A instalação utiliza o launcher privado da alpha e mantém o servidor
em loopback. A atualização gera cópia cifrada anterior à troca de
release. No ambiente físico, o operador deve confirmar instalação
com as dependências do MacBook, acesso via HTTPS privado pelo
iPhone, login, revogação de sessão, acessibilidade e consistência
do backup/restauração. A suíte usa Chromium e WebKit com perfil
móvel emulado. [Procedimento existente](alpha-operacao.md) · [Acesso local](acesso-local.md)

### Ensaio operacional em Linux

A atualização instalou o binário de release com o novo lockfile e
preservou um perfil sintético do esquema 7. Login, exportação e
consulta de cobertura responderam após autenticação. As cópias
anteriores e posteriores ao update foram restauradas em pastas
distintas e conferidas pelo diagnóstico SQLCipher. A recuperação
renovou a chave de acesso e deixou a chave do banco em uso.
Não houve nova migração nesta entrega.

## Resultados sintéticos

| Semente HPCL | Alfa | RMSE das dificuldades | Brier Rasch | Brier referência | Log OR controle | Log OR com DIF |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 29 | 0,5271 | 0,0547 | 0,2031 | 0,2177 | −0,0333 | −0,8797 |
| 31 | 0,5072 | 0,0568 | 0,2000 | 0,2178 | 0,0904 | −0,9345 |
| 85 | 0,4980 | 0,0509 | 0,1976 | 0,2112 | 0,1090 | −1,0150 |
| 177 | 0,5196 | 0,0847 | 0,2034 | 0,2168 | 0,0625 | −1,0929 |

O HC3LM recuperou cargas discretas de −0,85 e −1,0 nos dois
ensaios em que a carga simulada era −0,90. Os ganhos na previsão
foram 0,06952 e 0,03547 sob as duas dispersões avaliadas.
Com a âncora correta, as duas sementes tiveram ganho instável
sob variação da dispersão. Os dois controles sem segundo método
geraram abstenção. A primeira carga permanece ancorada para
identificar a escala. O resultado descreve estes simuladores,
sob variâncias fixas e uma grade finita.
