# HIRS Ultra v0.2.0-alpha

O Human Identity Research System é um laboratório local de investigação individual
voluntária, longitudinal, psicológica, psicométrica, neurocognitiva e
comportamental. A Fase 0 entrega uma aplicação em português brasileiro com
ontologia inicial, registro de instrumentos, HIRS Academy e um fluxo completo
com uma tarefa sintética de contagem de figuras.

A demonstração registra consentimento, calcula uma contagem descritiva,
persiste a execução em SQLite com SQLCipher e apresenta a proveniência no
relatório. O catálogo científico inclui fichas bibliográficas do WHO-5
e do IPIP de 50 itens, com aplicação bloqueada enquanto edição, evidência
e autorização são revisadas. [Publicação da OMS](https://www.who.int/pt/publications/m/item/WHO-UCN-MSD-MHE-2024.01)

A página **Comparação de modelos** integra os núcleos DPE e DCHIM. A partir de
uma série digital sintética independente, compara baselines gaussianos de
nível médio, contexto e defasagem temporal, com incerteza, proveniência e
janelas de estabilidade. Um segundo experimento sintético usa espaço de
estados com parâmetros conhecidos. O Atlas permite consultar recortes
temporais de um grafo de anotações sintéticas. A extensão bayesiana estima
a dinâmica em um experimento independente. A página **Observações digitais**
aceita fontes locais com consentimento individual e guarda contagens, contexto
declarado e proveniência.
[Arquitetura DPE e DCHIM](docs/dpe-dchim.md)

A página **Pesquisa pessoal** oferece cadastro local, diário, entrevista
guiada e autorreflexão. A edição do Atlas, a curadoria de instrumentos
e o experimento de dois estados permanecem acessíveis nas respectivas
páginas.

## Instalar a alpha

Em um checkout desta revisão, execute `bash scripts/hirs install`,
`"$HOME/.hirs-ultra/hirs" init` e `"$HOME/.hirs-ultra/hirs" start`.
A operação de backup, atualização, restauração e acesso privado pelo
iPhone está no [manual da alpha](docs/alpha-operacao.md).
A tela de entrada usa a chave local `access.key`, separada da chave
SQLCipher. [Autenticação e recuperação](docs/acesso-local.md)

## Executar em desenvolvimento

Use Linux ou macOS com Rust (versão fixada em `rust-toolchain.toml`), Node.js
22.12 ou superior, compilador C, `make`, Perl e OpenSSL CLI para gerar a chave.
A biblioteca OpenSSL usada pelo SQLCipher é compilada com o servidor.

```sh
npm --prefix web ci
npm --prefix web run build
cargo build --locked
```

Escolha um diretório privado fora do checkout. O exemplo cria um banco
descartável para a demonstração. Mantenha a chave separada do banco e das
cópias para reabri-lo mais tarde.

```sh
export HIRS_DATA_DIR="$(mktemp -d)"
hirs_key_dir="$(mktemp -d)"
(umask 077 && openssl rand -hex 32 > "$hirs_key_dir/hirs.key")
(umask 077 && openssl rand -hex 32 > "$hirs_key_dir/access.key")
export HIRS_DB_KEY_FILE="$hirs_key_dir/hirs.key"
export HIRS_ACCESS_KEY_FILE="$hirs_key_dir/access.key"
./target/debug/hirs-server
```

Acesse `http://127.0.0.1:3000` no computador que executa o servidor. Use
`HIRS_PORT` para mudar a porta e ajuste o endereço no navegador. Para um iPhone,
consulte o procedimento de acesso por HTTPS privado. O processo aceita somente
conexões na interface de loopback. [Operação e privacidade](docs/privacidade-seguranca.md)

## Verificação

```sh
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
python3 -m venv /tmp/hirs-catalog-venv
/tmp/hirs-catalog-venv/bin/pip install -r tests/requirements.txt
/tmp/hirs-catalog-venv/bin/python -m unittest discover -s tests -v
(cd web && npx playwright install chromium webkit)
npm --prefix web test
```

Antes de cada push, rode `bash scripts/preflight` com Gitleaks, os
navegadores e as dependências de teste instalados. Use `HIRS_PYTHON` para
apontar para o Python do ambiente virtual, se necessário. O comando exibe
as versões locais, verifica permissões com três valores de umask e inclui
varredura do histórico e dos arquivos no índice Git.
[Memória de engenharia](docs/efm.md)

O teste de navegador usa o binário e a interface compilados, inicia um servidor
de teste na porta 3419 e cria um banco temporário com chave aleatória. Em um
Linux sem as bibliotecas dos navegadores, instale-as com
`npx playwright install --with-deps chromium webkit`, conforme a distribuição.
[Resultados da Fase 0](docs/verificacao-fase-0.md)

## Documentação

- Escopo, módulos e roteiro. [Plano diretor](docs/plano-diretor.md)
- Decisões sobre coleta, evidência e critérios de avanço. [Protocolo científico e validação](docs/protocolo-cientifico.md)
- Ontologia, registro de instrumentos e contratos da API. [Modelo de dados](docs/modelo-de-dados.md)
- Pontuação descritiva, baselines e famílias candidatas. [Modelos matemáticos](docs/modelos-matematicos.md)
- Verificação da extensão de psicologia digital. [Resultados DPE e DCHIM](docs/verificacao-dpe-dchim.md)
- Papéis, permissões e revisão. [Arquitetura multiagente](docs/arquitetura-ia.md)
- Auditoria da cadeia de PRs, ingestão digital e curadoria. [Consolidação](docs/consolidacao.md)
- Cadastro, diário, consentimento e controle dos dados. [Pesquisa pessoal](docs/pesquisa-pessoal.md)
- Fontes, licença, validade e bloqueios de aplicação. [Curadoria científica](docs/curadoria-cientifica.md)
- Ensaios e comparação de sensibilidade. [Verificação de prontidão](docs/verificacao-prontidao.md)
- Ensaio de operação local e resultados do modelo multinível. [Verificação da alpha](docs/verificacao-alpha.md)
- Sequência de revisão e preservação de histórico. [Integração dos PRs](docs/integracao-empilhada.md)
- Registro descritivo dos PRs #35–#63, de HISD a HIAT. [Integração empilhada HISD–HIAT](docs/integracao-empilhada-fases-hisd-hiat.md)
- Dossiês de instrumentos e revisão por agentes locais. [SIRE](docs/sire.md) · [Prontidão da primeira bateria](docs/prontidao-instrumental.md) · [Pacote de revisão humana IPIP](docs/revisao-humana-ipip.md)
- Busca bibliográfica pública, verificação documental e carga de revisões. [Pipeline SIRE](docs/sire-pipeline.md)
- Aquisição paginada, cache e fila de revisão científica. [SKAE](docs/skae.md)
- Procedência e importação local de resultados agregados. [Avaliações externas](docs/resultados-externos.md)
- Cobertura do catálogo, ensaios e verificação da revisão consolidada. [Resultados de conhecimento e contexto](docs/verificacao-conhecimento-contexto.md)
- Utilidade e ganho esperado em um planejamento sintético. [ASIE](docs/investigacao-adaptativa.md)
- Revisão da fronteira de acesso, criptografia e recuperação. [Auditoria operacional](docs/auditoria-operacional-alpha.md)
- Resultados de calibração, planejamento e pesquisa bibliográfica. [Verificação da aceleração](docs/verificacao-aceleracao.md)
- Revisão versionada e adoção de novas edições do Atlas. [Fluxo da ontologia](docs/revisao-ontologia.md)
- Inventário de implementação, lacunas e riscos da Fase 0. [Auditoria](docs/auditoria-fase-0.md)
- Evidência de CI por SHA, diagnóstico e remediação. [Engenharia de CI](docs/engenharia-ci.md)
- Resultados sintéticos, cobertura de catálogo e limites. [Verificação desta etapa](docs/verificacao-modelagem-integrada.md)
- Curadoria da ontologia, ASIE e dossiês de evidência. [Integração de identidade](docs/integracao-identidade.md)
- Profundidades cumulativas, composição de atividades e relatórios por área. [HMAA](docs/hmaa.md)
- Tradução, adaptação e evidência por edição. [TPAE](docs/tpae.md)
- Confiabilidade, calibração binária e politômica e CAT sintético. [HPCL](docs/psicometria-computacional.md)
- Resultados da auditoria e do ensaio computacional. [Verificação](docs/verificacao-psicometria.md)
- Migração, resultados sintéticos e dependências. [Verificação da integração](docs/verificacao-integracao.md)
- Inventário do PR consolidado e verificação da revisão. [Auditoria do PR #11](docs/auditoria-pr11.md)
- Segurança local, operação em iPhone e cópia cifrada. [Privacidade e segurança](docs/privacidade-seguranca.md)
- Trilha acadêmica e critérios de conclusão. [HIRS Academy](docs/academy.md)
- Regras para contribuidores e agentes. [AGENTS.md](AGENTS.md)
