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

## Divisão do pacote web por carregamento sob demanda (HIDP)

A fase **HIDP** reduz o arquivo JavaScript inicial da interface. Antes dela,
`npm run build` em `web/` avisava que `dist/assets/index-*.js` tinha cerca de
799 kB (201 kB gzip), acima do limite de 500 kB do Vite, porque a página de
Análise (`analysis.tsx`) e a integração de evidências do Atlas
(`evidence-integration.tsx`) entravam no pacote de entrada.

As duas visões passaram a ser carregadas com `React.lazy` e `import()`
dinâmico, envolvidas pelo `DeferredView` já usado por pesquisa pessoal, DCHIM e
atividade cognitiva. O estado de carregamento usa `role="status"` e a falha de
carregamento usa `role="alert"` com o botão "Recarregar página". Para que a
entrada não precisasse importar `evidence-integration.tsx` só pelos links e
rótulos, os auxiliares leves (`analysisHref`, `atlasHref`,
`assessmentReportHref`, `assessmentProtocolHref`, `normalizeAtlasSearch`,
`observationDateOrigin`, `observationContext`, `observationVersions`,
`perspectives`, `resultKinds` e os tipos `Coverage`, `Perspective` e
`RecordedProtocolVersions`) foram movidos, sem alteração, para
`web/src/atlas-links.ts`. `evidence-integration.tsx` continua reexportando esses
nomes, então os demais módulos mantêm o mesmo comportamento.

Tamanhos informados pelo Vite (kB, como o Vite calcula, em base 1000):

| Arquivo | Antes (bruto / gzip) | Depois (bruto / gzip) |
| --- | --- | --- |
| `index-*.js` (entrada) | 798,54 / 201,02 | 350,44 / 108,13 |
| `analysis-*.js` | — | 339,16 / 65,36 |
| `evidence-integration-*.js` | — | 106,90 / 27,27 |
| `personal-planner-*.js` (compartilhado) | — | 4,17 / 1,78 |
| `personal-*.js` | 26,44 / 8,26 | 26,48 / 8,28 |
| `dchim-*.js` | 40,77 / 10,27 | 40,77 / 10,27 |
| `cognitive-activity-*.js` | 127,15 / 27,90 | 127,15 / 27,90 |
| `index-*.css` | 49,28 / 8,61 | 49,28 / 8,61 |

Depois da divisão, nenhum arquivo ultrapassa 500 kB e o aviso do Vite deixa de
aparecer. Não foi usado `manualChunks`.

O comportamento permanece o mesmo: as rotas por hash, os links diretos como
`#analise?secao=...` e as âncoras de seção continuam funcionando, porque a visão
recebe a rota atual quando termina de carregar e então rola até a seção pedida.
Nenhum `style=` inline foi acrescentado. A CSP mantém `script-src 'self'`, e os
novos arquivos ficam em `/assets/` na mesma origem, portanto são permitidos. O
servidor entrega `web/dist` (ou `HIRS_WEB_DIR`) por `ServeDir` como fallback,
sem lista fixa de arquivos, então os novos arquivos são servidos como os demais.
O pacote de release copia `web/dist` inteiro.

## Perfil Accelerated: seleção de testes e cache de downloads do Cargo

O primeiro lote da metodologia Accelerated acrescenta ferramentas de apoio ao
desenvolvimento. O perfil está descrito em
[Perfil Accelerated do HAES](perfil-accelerated-haes.md).

`scripts/testes_afetados.py` lista as suítes Rust, Python e Playwright
afetadas pelos arquivos alterados em relação a uma base Git, incluindo
alterações locais e arquivos novos não rastreados. Alterações no workflow da
CI, migrações, armazenamento, autenticação, manutenção, manifestos,
lockfiles, configuração do Playwright, verificação obrigatória, nomes ligados
a consentimento, criptografia, autenticação, permissões ou segredos, e
qualquer caminho desconhecido devolvem a bateria integral. `--json` produz a
mesma seleção em formato estruturado, `--arquivo CAMINHO` classifica caminhos
sem consultar o Git e `--executar` roda os comandos selecionados em sequência,
parando na primeira falha. Os testes do seletor ficam em
`tests/test_testes_afetados.py`.

```sh
python3 scripts/testes_afetados.py --base origin/main
```

O seletor é auxílio durante o lote. Ele não é chamado pela CI. Ao fim do lote,
a bateria integral continua obrigatória, e a CI continua executando a suíte
completa em `push` e em `pull_request`, com os jobs **Testes sintéticos**,
**Varredura de segredos** e **Resultado da verificação**.

A CI passou a restaurar, antes de **Rust e SQLCipher**, um cache de
`~/.cargo/registry/index`, `~/.cargo/registry/cache` e `~/.cargo/git/db`, com
chave formada pelo sistema, pelo hash de `Cargo.lock` e de
`rust-toolchain.toml`. O cache guarda apenas downloads de dependências. O
diretório `target` não é guardado entre execuções, porque cada checkout deve
manter seu próprio diretório de artefatos e binário de teste. O cache é salvo
depois das etapas Rust e Python quando elas passam. Uma falha ao salvar o
cache reprova o job, sem ocultar resultado. Os comandos `cargo fmt`,
`cargo clippy`, `cargo test`, `cargo build` e o preflight de permissões
continuam iguais, com `--locked`.

O cargo-nextest 0.9.155 foi instalado localmente a partir do binário oficial e
executou os mesmos 156 testes Rust. A execução medida levou 111,8 s, enquanto
o Playwright da linha de base rodava ao mesmo tempo, contra 105,28 s de
`cargo test --locked` na linha de base sem essa concorrência. Como não houve
ganho medido em condição comparável, e o nextest não executa doctests, ele não
foi adotado na CI nem no preflight.

A paralelização dos testes Python não foi adotada: a suíte padrão
`unittest discover` permanece serial. Os testes de navegador continuam com
`workers: 1` e um único servidor em `127.0.0.1:3419`; dividir o Playwright em
partes paralelas exigiria portas distintas ou jobs adicionais, e não foi
feito neste lote.

## Lote Accelerated 06: particionamento E2E por domínio, paralelização segura na CI e concorrência em `feat/*`

No Lote Accelerated 06, a suíte Playwright foi particionada sem alterar nenhuma asserção existente nem reduzir cobertura:

- `web/e2e/helpers.ts`: fixture compartilhada (`anonymous`, `test`, `openPage`, `visit`) com roteamento de `baseURL` por `testInfo.parallelIndex % 2` quando o modo dual-port local (portas `3419` e `3420`) está ativo, eliminando colisões de banco entre arquivos executados em paralelo por 2 workers.
- `web/e2e/phase0.spec.ts`: núcleo da Fase 0 e laboratórios.
- `web/e2e/evidence-audits.spec.ts`: auditorias descritivas de evidência (`HICA` a `HIAB`).
- `web/e2e/custody-reconciliation.spec.ts`: cadeia de custódia (`HIAG`, `HIAT`, `HIAL`, `HIUA`, `HILC`, `HICL`) e lotes Accelerated 01–03.
- `web/e2e/catalog-governance.spec.ts`: verificação offline WebCrypto de auditorias de catálogos, custódia e reconciliação (Lotes Accelerated 04–06).

A contagem exata de testes existentes foi preservada em `232` após o particionamento (`Total: 232 tests in 4 files`) e ampliada para `234` com o teste do Lote 06 (`--retries=0`).

Na CI (`.github/workflows/ci.yml`), mantendo intactos os eventos `push` e `pull_request` e todos os nomes de jobs obrigatórios (**Testes sintéticos**, **Varredura de segredos** e **Resultado da verificação**):

1. **Concorrência seletiva:** `concurrency` com `cancel-in-progress` restrito a eventos `push` em branches `refs/heads/feat/*`, evitando acúmulo de execuções obsoletas em publicações fatiadas sem cancelar execuções de `main` ou `pull_request`.
2. **Paralelização segura por projeto e shard:** o job `rust-python` compila `web/dist`, executa `cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings`, `cargo test --locked`, `cargo build --locked`, `scripts/preflight --permissions` e `unittest discover`, e compartilha `target/debug/hirs-server` + `web/dist` para a execução atual via `actions/cache/save`. Em seguida, 4 shards paralelos de `e2e` (`chromium-desktop 1/2`, `chromium-desktop 2/2`, `webkit-iphone 1/2`, `webkit-iphone 2/2`) restauram o cache de navegadores e executam `HIRS_E2E_SINGLE_SERVER=1 npx playwright test --project=... --shard=... --workers=1 --retries=0`.
3. **Agregação estrita:** o job obrigatório **Testes sintéticos** (`synthetic`) depende de `[rust-python, e2e]` e só retorna sucesso quando `rust-python` e todos os 4 shards de `e2e` obtêm `success`.

## Lote Accelerated 07: rebalanceamento real de shards E2E e paralelização de Python

A análise por etapa da execução `pull_request` **#696** (PR #79, **1.295 s**) mostrou que o sharding inicial em `1/2` e `2/2` não havia paralelizado os testes de fato: `web/e2e/phase0.spec.ts` concentrava 91 dos 117 testes por navegador (>50%), levando o alocador por arquivo do Playwright a executar **todos os 117 testes** no shard `1/2` (`webkit-iphone 1/2`: **797 s**) e **0 testes** no shard `2/2` (**3 s**). Além disso, o job `rust-python` executava `Rust e SQLCipher` (**286–391 s**) e `Contratos dos catálogos e automação` (**108–159 s**) em série antes de liberar os jobs E2E.

No Lote Accelerated 07:
- `web/e2e/phase0.spec.ts` foi dividido em 5 arquivos de domínio (`phase0.spec.ts`, `hmaa-journeys.spec.ts`, `hmaa-protocols.spec.ts`, `hmaa-experimental.spec.ts` e `analysis-audits.spec.ts`), totalizando **8 arquivos** em `web/e2e/` e **118 testes por navegador** (236 totais).
- A matriz E2E passou para **4 shards por navegador** (`1/4`=37, `2/4`=41, `3/4`=12, `4/4`=28 testes), totalizando 8 jobs paralelos com `--workers=1 --retries=0`.
- `rust-python` foi desmembrado em `rust-web` (`Rust, SQLCipher e pacote web`) e `python` (`Contratos dos catálogos e automação`), rodando em paralelo; `e2e` depende apenas de `[rust-web]`.
- `synthetic` (`Testes sintéticos`) agrega `[rust-web, python, e2e]` com `if: always()`, preservando os três nomes de verificação obrigatórios (**Testes sintéticos**, **Varredura de segredos** e **Resultado da verificação**).
