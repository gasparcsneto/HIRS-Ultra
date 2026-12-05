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
