# HIRS Ultra v0.2.0-alpha · Personal Research Laboratory

Esta revisão reúne a cadeia do PR #19 e as novas alterações da
v0.2.0-alpha para revisão humana contra a `main`. O SHA
`1cdf05989b850f026b6f5b5b99248e6b031deb47` é ancestral da entrega.
O histórico, os identificadores publicados e as dez migrações são
preservados. A alpha oferece atividades descritivas privadas e um
laboratório experimental com dados sintéticos.
[Comparação acumulada](https://github.com/gasparcsneto/HIRS-Ultra/compare/main...feat/scientific-expansion-robust-alpha)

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

O esquema 12 acrescenta a procedência de consentimento às novas sessões.
As sessões legadas continuam visíveis para consulta e exportação. A
reutilização automática exige uma aceitação de origem verificável. Para
reverter a um binário com esquema 11, use uma cópia cifrada anterior à
atualização. O banco migrado permanece na versão 12.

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

## Revisão consolidada da v0.2.0-alpha

A comparação inclui os 27 commits anteriores à entrega desta etapa
que já estavam no PR #19 e ainda não estavam na `main` na abertura
da revisão. Os PRs #15, #16 e #17 introduziram as migrações 0008,
0009 e 0010. A candidata preserva o esquema SQLCipher 10 e a exportação
1.11.0. A revisão humana inclui os checks da CI nos eventos
`push` e `pull_request` para o SHA publicado.
[PR #19](https://github.com/gasparcsneto/HIRS-Ultra/pull/19) · [Auditoria operacional](auditoria-operacional-alpha.md)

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

## Roteiro de aceite da revisão do PR #20

Para revisar a alpha consolidada, confira o SHA do PR #20 em um
checkout limpo e siga **Instalar e iniciar no MacBook**. A revisão
posterior mantém a versão candidata e deve ser conferida pelo seu
próprio SHA. Num Mac já instalado, pare o processo e execute
`bash scripts/hirs update /pasta/privada/pre-atualizacao.sqlite3`
usando destino novo. Inicie o laboratório, faça login e confira o
perfil. Para a primeira instalação, o banco é criado no primeiro
`start`. Execute `doctor` depois de parar o servidor.

O operador confere em MacBook físico a presença do binário privado,
da chave de acesso separada da chave SQLCipher e da porta em
loopback. No iPhone, use exclusivamente o endereço HTTPS privado
de Serve, verifique a política de dispositivos e confirme que um
dispositivo de fora da rede autorizada não alcança o serviço.
Confira sessão, rolagem, mudança de orientação e exportação
sintética. Depois valide a cópia restaurada em diretório separado.
Anote versões de macOS, iOS, navegador e SHA em uma cópia privada.
[Acessos e recuperação](acesso-local.md) · [PR #20](https://github.com/gasparcsneto/HIRS-Ultra/pull/20)

A instalação, migrações, exportação e recuperação verificadas nesta
sessão ocorreram em Linux. Safari no iPhone físico, macOS e a rede
privada do operador permanecem por verificar.

## Verificação do roteiro e do Atlas na instalação privada

Após a atualização, inicie o laboratório uma vez para aplicar a
migração 0011. Faça login com um perfil sintético, abra Avaliações
modulares, escolha um foco com roteiro, salve um rascunho e pause.
Feche e reabra Safari no iPhone para conferir a retomada. Conclua o
roteiro e veja o registro no diário e os metadados do vínculo no Atlas.
Confira a exportação 1.12.0 e exclua o perfil sintético. Faça uma cópia
cifrada e valide a restauração em uma pasta privada separada.
O percurso Linux e os navegadores automatizados cobrem a revisão.
MacBook, iPhone e a rede privada física exigem a conferência do operador.

### Verificação física das tarefas visuais

Use o perfil sintético para iniciar uma tarefa no MacBook e outra
no iPhone pela rede privada. Confira a entrada por teclas e toque,
a interrupção ao bloquear a tela ou mudar de aplicativo, a
retomada de um rascunho salvo e o registro do dispositivo.
Complete a tarefa e verifique as condições individuais das
tentativas e o vínculo correspondente no Atlas. Confira a
exportação 1.13.0, a exclusão e a restauração de uma cópia em
pasta privada nova. Registre macOS, iOS, navegador e SHA.
Se o objetivo for comparar latências físicas, planeje
instrumentação externa de tela e entrada. O ensaio em Chromium e
WebKit Linux mede apenas o relógio e a apresentação no software.
