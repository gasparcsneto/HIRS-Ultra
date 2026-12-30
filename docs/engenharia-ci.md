# Verificação contínua e remediação

A CI do GitHub Actions roda em `push` e `pull_request`. O job **Resultado
da verificação** executa quando os jobs dependentes terminam, registra SHA,
evento e conclusões no resumo e reprova se faltar sucesso. A execução e seu
resultado ficam na aba Actions e no PR. O GitHub pode notificar o autor que
disparou uma execução conforme as preferências de Actions da conta, inclusive
depois do encerramento da sessão. A configuração de e-mail é pessoal. O
workflow usa somente permissão de leitura e o job de resumo não recebe
permissão de escrita. Não há credencial, serviço externo, auto-invocação de
Codex ou merge nesse fluxo.

## Operação na sessão ativa

Execute `bash scripts/preflight` antes de cada push. A prevenção e a
classificação persistente estão no [guia do EFM](efm.md). Publique apenas a
branch de desenvolvimento e abra o PR. Use `git rev-parse HEAD` para obter
o SHA completo e um GitHub CLI com leitura de Actions e PRs.

```sh
python3 scripts/verify_ci.py --sha "$(git rev-parse HEAD)" --pr NUMERO
```

O verificador confirma o SHA do PR, exige o workflow e seus três jobs tanto
para `push` quanto para `pull_request`, e considera a última execução e
tentativa. Confirme a autenticação antes de iniciar. O código de saída
`0` indica ambos aprovados, `1` indica falha terminal e `2` indica
verificação incompleta ou inacessível. Se a API estiver indisponível, use o
conector GitHub autenticado para conferir os mesmos eventos, SHA, jobs e
conclusões. Relate o bloqueio se nenhum cliente conseguir confirmá-los.

Em falha, use os links de jobs e etapas para obter os logs necessários. Corrija
defeito de código na branch, repita a suíte e monitore o SHA sucessor. Para
falha transitória comprovada, a operação `gh run rerun ID --failed` preserva
o SHA e abre uma nova tentativa. Limite a três remediações por incidente.
O padrão é esperar até 600 segundos por monitoramento. Saídas de scripts e
logs são evidência de diagnóstico. Revise e remova dados sensíveis antes de
citar trechos.

## Proteção da main

A leitura autenticada de proteção clássica retornou HTTP 403 para a
integração. A consulta de regras efetivas da branch retornou lista vazia
na auditoria inicial. A configuração administrativa depende de um titular
com acesso em **Settings → Rules → Rulesets** ou **Settings → Branches**.
Adicione uma regra ativa só para `main`, exija PR e os checks
**Testes sintéticos** e **Varredura de segredos**, associe-os ao GitHub Actions
e confirme a regra com uma leitura autenticada. Depois que a extensão entrar
na branch base, acrescente **Resultado da verificação**. Preserve regras
existentes e mantenha o merge sob decisão humana.

## Histórico persistente de incidentes

O supervisor grava incidentes e reservas em SQLite no diretório Git comum
do clone. Worktrees compartilham esse histórico. A base contém PR, SHA
inicial, último SHA com falha, SHA de resolução, categoria e horário de cada
tentativa. O supervisor não grava trechos de logs, credenciais ou dados do
laboratório. Preserve o arquivo ao retomar em outro clone, ou aponte
`--ledger` para a mesma base em um diretório persistente privado. Bases
diferentes não compartilham a contagem.

```sh
python3 scripts/verify_ci.py --pr NUMERO --history
python3 scripts/verify_ci.py --pr NUMERO --sha SHA_COM_FALHA --remediation correcao
```

Reserve antes da intervenção. Uma reserva conta mesmo se a intervenção
for interrompida. A operação confirma que o PR aberto ainda aponta para
o SHA e que há falha terminal antes de reservar. Uma transação serializa
reservas concorrentes e impede a quarta tentativa. Um novo SHA com falha
atualiza o mesmo incidente. Aprovação de ambos os eventos encerra o
incidente. O registro é local à instalação e permanece disponível após
reiniciar o agente.

## Diagnóstico administrativo confirmado

Em 5 de dezembro de 2026, a integração conseguiu ler o repositório, PRs,
execuções e referências. O endpoint
`GET /repos/gasparcsneto/HIRS-Ultra/branches/main/protection` respondeu
HTTP 403 com a mensagem `Resource not accessible by integration` e
o cabeçalho `X-Accepted-Github-Permissions: administration=read`.
Os endpoints públicos de regras da branch e rulesets retornaram listas
vazias. A leitura pública de regras não comprova acesso administrativo.
A permissão do titular e a permissão concedida à integração são distintas.
[Permissões do endpoint do GitHub](https://docs.github.com/en/rest/branches/branch-protection#get-branch-protection)

Um administrador do repositório pode aplicar a proteção manualmente:

1. Em **Settings → Rules → Rulesets**, crie uma regra ativa de branch
   com alvo exato `main` e sem bypass rotineiro.
2. Ative **Require a pull request before merging** e
   **Require status checks to pass**. Use **Testes sintéticos** e
   **Varredura de segredos** com origem GitHub Actions. Após incorporar o
   workflow do PR #6 à base, acrescente **Resultado da verificação**.
3. Preserve bloqueios de force push e exclusão, assim como regras existentes.
   Confira a lista de checks num PR de teste e valide a regra com a conta
   administrativa. O merge depende da revisão humana.

[Regras de status do GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

Na consolidação da v0.2.0-alpha, a leitura de `branches/main`
retornou `protected: false` e a leitura administrativa de proteção
clássica continuou restrita por HTTP 403. O procedimento manual
acima segue aplicável. O PR consolidado preserva a revisão humana
e apresenta as duas execuções verificadas por SHA.

## Integração com HAES

O HAES usa o verificador existente e o limite compartilhado do EFM.
O modo `--json` registra SHA, PR, eventos, tentativas e resultados de
jobs em formato próprio para automação. Os logs brutos ficam no
executor. O supervisor continua exigindo os três jobs para os dois
eventos e a revisão do SHA atual do PR.
[Operação e limites do HAES](haes.md)

## Prova dirigida do catálogo embutido no teste Rust

Em uma sequência de testes locais, o Cargo reutilizou um artefato
que continha o Atlas 0.85.0 após a mudança do catálogo do checkout.
O caso ocorreu ao compartilhar o diretório de artefatos com um
snapshot. Os testes de grafo executados dessa forma ficam no histórico.
As edições 0.86.0, 0.87.0 e 0.88.0 tiveram novas provas em checkout
descartável, com reconstrução do pacote e comparação dos três arquivos
embutidos. O teste dirigido passou em cada revisão.

Use a verificação manual quando o diagnóstico depender da edição exata
do Atlas. O executável deve vir do Cargo em um checkout confiável, com
diretório de artefatos próprio. O verificador lê os três blobs do SHA
informado e procura seus bytes completos no arquivo. A prova atesta
esses conteúdos e registra seus hashes. A origem do executável e o
resultado do teste exigem as verificações separadas abaixo.

```sh
set -eu
workspace=$(git rev-parse --show-toplevel)
cd -P "$workspace"
workspace=$PWD
test -z "$(git status --porcelain)"
sha=$(git rev-parse HEAD)
target="$workspace/target"
test ! -L "$target"
umask 077
proof=$(mktemp -d)
CARGO_TARGET_DIR="$target" cargo test --locked -p hirs-server \
  --bin hirs-server --no-run --message-format=json > "$proof/cargo.jsonl"
artifact=$(jq -ser '
  [.[] | select(.reason=="compiler-artifact" and .target.name=="hirs-server"
    and .profile.test==true and .executable!=null) | .executable]
  | if length==1 then .[0] else error("artefato de teste ausente ou ambíguo") end
' "$proof/cargo.jsonl")
python3 - "$artifact" "$target" <<'PY'
from pathlib import Path
import sys
artifact, target = map(Path, sys.argv[1:])
if not artifact.resolve().is_relative_to(target.resolve()):
    raise SystemExit("Artefato fora do diretório de compilação.")
PY
test "$(git rev-parse HEAD)" = "$sha"
python3 scripts/verify_local_rust_atlas.py --sha "$sha" --binary "$artifact" \
  > "$proof/antes.json"
(cd server && "$artifact" \
  http::tests::atlas_graph_api_resolves_as_of_cut_and_refuses_invalid_windows \
  --exact) > "$proof/teste.log" 2>&1
grep -q '^test result: ok\. 1 passed; 0 failed' "$proof/teste.log"
python3 scripts/verify_local_rust_atlas.py --sha "$sha" --binary "$artifact" \
  > "$proof/depois.json"
cmp "$proof/antes.json" "$proof/depois.json"
test "$(git rev-parse HEAD)" = "$sha"
test -z "$(git status --porcelain)"
```

Se houver divergência, descarte o resultado do teste dirigido. Com o
checkout exclusivo, reconstrua somente o pacote usando
`CARGO_TARGET_DIR="$target" cargo clean -p hirs-server` e repita a prova.
Guarde o JSON, o log e o SHA no registro local. Essa verificação cobre
o catálogo, a classificação e os guias de observação daquele
executável. O preflight e os eventos de CI mantêm suas verificações.

## Instalação dos navegadores na CI

Na primeira tentativa da execução
[#617](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/52644085115/attempts/1),
o comando `npx playwright install --with-deps chromium webkit` baixou
222 MB de pacotes do sistema em 21 min 42 s pelo espelho
`azure.archive.ubuntu.com`. O job foi cancelado ao atingir 45 minutos;
os downloads dos navegadores levaram poucos segundos e nenhum teste falhou.

Antes das etapas de Rust e Python, a CI restaura o cache de
`~/.cache/ms-playwright` e dos pacotes `.deb`, com chave baseada no sistema,
na arquitetura e na versão exata de `@playwright/test` em
`web/package-lock.json`. Os navegadores são baixados somente quando não há
cache; as dependências do sistema de Chromium e WebKit são instaladas em
todas as execuções. O cache é salvo logo após essa instalação.

O APT usa até três novas tentativas e tempo limite de conexão de 20 segundos.
Os pacotes são baixados previamente: se esse download falhar ou ultrapassar
6 minutos, ele é repetido uma vez em `https://archive.ubuntu.com/ubuntu`,
mantendo a verificação de assinaturas do APT. A etapa de instalação tem
limite próprio de 20 minutos. Os testes Rust, Python e Playwright, os
projetos `chromium-desktop` e `webkit-iphone`, suas configurações de
repetição e a varredura de segredos permanecem inalterados.

O GitHub limita o acesso ao cache à branch atual, à branch padrão e, em
pull requests, à branch base. Por isso, a primeira execução de uma nova
branch empilhada pode começar sem cache; a troca de espelho também se aplica
nesse caso.
