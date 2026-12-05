# HIRS Ultra v0.1.0-alpha · Personal Research Laboratory

A alpha é uma versão local para revisão humana. O PR #11 consolida a
cadeia #3 → #5 → #6 → #7 → #8 → #9 → #10. A revisão preventiva parte do
head aprovado do #11 e preserva seus commits e migrações. Depois da revisão
e eventual integração manual do #11, a base da revisão preventiva pode ser
alterada para a main, com nova verificação dos checks e do delta.
[Procedimento da cadeia](integracao-empilhada.md)

## Instalar e iniciar no MacBook

Em um checkout conferido desta revisão, tenha Python 3, Rust pelo rustup,
Node.js 22.12 ou superior, OpenSSL CLI, compilador C, Perl e `make`.
O SQLCipher e sua biblioteca OpenSSL são compilados com o binário. Em macOS,
as ferramentas de linha de comando do Xcode fornecem o compilador.

```sh
bash scripts/hirs install
"$HOME/.hirs-ultra/hirs" init
"$HOME/.hirs-ultra/hirs" start
```

Abra `http://127.0.0.1:3000` no navegador do MacBook. O comando inicia em
primeiro plano e para com Ctrl+C. Os dados, as chaves e os binários
instalados ficam fora do checkout. Para escolher outra pasta privada
use `HIRS_HOME` com caminho absoluto. A chave original precisa ser
guardada em local de confiança separado das cópias. O inicializador
preserva chaves existentes e recusa criar outra quando há um banco
sem a chave original.

Entre com a chave de acesso do arquivo `keys/access.key` da instalação.
Mantenha `keys/lab.key` reservado para o SQLCipher. Em atualizações, o
primeiro `start` cria a chave de acesso caso ela ainda não exista.
[Autenticação e recuperação](acesso-local.md)

## Atualizar, copiar e restaurar

Crie uma pasta de cópias privada com modo 0700 fora do checkout. Pare o
servidor antes de copiar ou atualizar. Use um arquivo de destino novo.

```sh
"$HOME/.hirs-ultra/hirs" backup /pasta/privada/copia.sqlite3
bash scripts/hirs update /pasta/privada/pre-atualizacao.sqlite3
"$HOME/.hirs-ultra/hirs" restore /pasta/privada/copia.sqlite3 /pasta/privada/restaurada
HIRS_DATA_DIR=/pasta/privada/restaurada "$HOME/.hirs-ultra/hirs" doctor
HIRS_DATA_DIR=/pasta/privada/restaurada "$HOME/.hirs-ultra/hirs" start
```

Execute `update` pelo script da revisão nova que você conferiu. Ele copia
o banco com a versão ainda ativa, compila os artefatos e troca a versão
instalada somente após o build. A migração roda na primeira inicialização
da versão nova. O restaurador valida chave, versão e integridade da
cópia antes de instalá-la em um destino separado. Ele não sobrescreve
um banco existente. Use a chave original por meio de `HIRS_DB_KEY_FILE`
quando restaurar uma cópia de outra instalação. Confira conteúdos e
integridade no destino de restauração antes de alterar a pasta usada no
dia a dia. Versões antigas continuam na pasta de artefatos. Para voltar,
use uma cópia anterior compatível e um destino separado.

## Acesso privado pelo iPhone

O servidor HIRS permanece em `127.0.0.1`. Para usar Safari no iPhone,
opere um proxy HTTPS privado com autenticação de dispositivo no Mac,
mantendo MacBook e iPhone em rede autenticada autorizada. Um exemplo é
Tailscale Serve em uma tailnet cuja política de acesso permita apenas
os dispositivos pretendidos. Certificados HTTPS de nomes `ts.net`
podem tornar o nome da máquina visível nos registros de transparência
de certificados. Escolha nome de máquina sem informação pessoal.
[Serve](https://tailscale.com/docs/reference/tailscale-cli/serve) · [HTTPS e nomes](https://tailscale.com/docs/how-to/set-up-https-certificates)

1. Configure os dois dispositivos e a política da rede privada. No host,
   inicie `tailscale serve --bg http://127.0.0.1:3000`, se disponível
   na variante instalada, e confira a URL HTTPS e o alvo com
   `tailscale serve status`. Use somente **Serve** e mantenha **Funnel**
   desativado. Preserve o Host externo e a origem nas requisições
   encaminhadas a 127.0.0.1.
2. Inicie o laboratório com a origem exibida, sem caminho ou barra
   final. Exemplo com um nome reservado para documentação:

   ```sh
   HIRS_ORIGIN=https://laboratorio.exemplo.ts.net "$HOME/.hirs-ultra/hirs" start
   ```

3. Use a mesma URL privada no MacBook e no Safari do iPhone. Confira
   navegação, consentimento, importação e exportação com um perfil
   sintético e verifique que um cliente fora da rede autorizada
   não alcança o serviço. Desative o proxy quando terminar.

O controle local confere Host e Origin, e a CI inclui WebKit móvel
emulado. MacBook e iPhone físicos e uma tailnet real exigem verificação
no ambiente do operador. A alpha continua restrita à operação privada
e não ativa escalas psicométricas. [Modelo de ameaças](privacidade-seguranca.md)

## Revisão consolidada após o PR #14

A revisão consolidada parte do SHA aprovado
`621476bff4bf304bf0942b2cf54665413542066a` do PR #18.
Os PRs #15, #16 e #17 introduziram, em ordem, as migrações
0008, 0009 e 0010. O PR #18 preservou o esquema 10 e esta etapa
lê as configurações anteriores com as novas preferências opcionais.
O PR desta etapa usa #18 como base para mostrar o delta isolado.
Para conferir as entregas cumulativas, use a comparação acumulada.
A base de uma integração por revisão humana deverá passar novamente
pelos checks do SHA em que for consolidada.
[PR #18](https://github.com/gasparcsneto/HIRS-Ultra/pull/18) · [Comparação acumulada](https://github.com/gasparcsneto/HIRS-Ultra/compare/main...feat/multidimensional-adaptive-precision)

A atualização de uma cópia sintética da instalação do PR #18 foi
exercitada em Linux. O banco preservou SQLCipher no esquema 10 e
o perfil e plano legados. Foram verificados autenticação,
gravação das preferências, exportação 1.11.0, restauração das
cópias anterior e posterior, e recuperação de acesso. A operação
pode prosseguir à revisão privada. A decisão de etiquetar a
v0.2.0-alpha aguarda verificação física e revisão humana.

### Instalação privada e teste físico pelo operador

Para revisar a instalação, obtenha a branch do PR em um checkout limpo
e compare o SHA exibido em `git rev-parse HEAD` com o SHA verificado
no PR. Em uma instalação nova, execute `bash scripts/hirs install && "$HOME/.hirs-ultra/hirs" init`.
Para uma instalação existente, siga **Atualizar, copiar e restaurar**.
Depois de instalar, use o mesmo lançador para `start`, `doctor` e
`recover-access`. O operador pode registrar a lista abaixo em uma
cópia privada junto do SHA exibido no checkout.
Depois de iniciar no MacBook, complete os passos abaixo com um
perfil sintético e encerre a sessão no fim.

- [ ] Abra o laboratório em loopback no MacBook. Entre com a chave de acesso, teste uma chave incorreta uma vez e confira que sair bloqueia a API de exportação.
- [ ] Registre o consentimento sintético, faça a atividade de formas e confira a pontuação por sequência. Em Avaliações modulares, salve um fuso IANA, nível, métodos e tempo por sessão. Conclua uma atividade com duração declarada. Recarregue a página e confira preferências, Atlas e saldos. Abra o laboratório multidimensional e confira a tabela em retrato e paisagem.
- [ ] Confira que o acesso pelo iPhone usa o endereço HTTPS de **Serve** em rede privada autenticada. Consulte `tailscale serve status` e `tailscale funnel status`. Teste a indisponibilidade do serviço de um aparelho fora da rede autorizada. Pelo Safari no iPhone, confira teclado, rolagem, orientação retrato e a exportação do perfil sintético.
- [ ] Pare o servidor. Execute `doctor`, crie um backup cifrado e restaure em uma pasta privada separada. Inicie com `HIRS_DATA_DIR` apontando para a cópia e confira login e conteúdo. Pare o serviço, teste a recuperação de acesso e confira que a nova chave abre o laboratório com o mesmo banco.
- [ ] Exclua os registros sintéticos, desligue o proxy e documente versão do macOS, versão do iOS, Safari, SHA e resultado de cada verificação. Mantenha as chaves e exportações privadas.

Em Linux, a atualização de uma cópia sintética do PR #17 preservou
o esquema SQLCipher 10, o perfil, o histórico e o deslocamento UTC
legado. A verificação incluiu login, gravação de fuso IANA, exportação
1.10.0, backup, restauração, rotação de acesso e exclusão em cascata
em uma cópia restaurada. O preflight usa Chromium e um perfil
móvel em WebKit. Os itens da lista física dependem do operador.
