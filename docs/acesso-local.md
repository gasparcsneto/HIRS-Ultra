# Autenticação e recuperação do laboratório

O HIRS permanece em loopback. A aplicação exige uma sessão de proprietário
para as APIs de dados, consentimento, exportação, exclusão e pesquisa.
A tela de entrada e a sondagem de disponibilidade ficam acessíveis. Nas
mutações, o servidor confere origem e Host. Consentimentos por operação
continuam independentes da identificação do proprietário.

`hirs init` cria duas chaves aleatórias em arquivos privados distintos.
`lab.key` abre o SQLCipher. `access.key` autoriza a entrada pelo navegador.
Para uma instalação atualizada, `hirs start` cria o arquivo de acesso
caso ainda não exista. Digite ou cole a chave de acesso no navegador.
No Mac, `pbcopy < "$HOME/.hirs-ultra/keys/access.key"` permite transferir
a chave à tela de entrada sem imprimi-la no terminal. Guarde a chave de
acesso em meio privado se precisar usá-la em outro dispositivo autorizado.

As sessões usam tokens aleatórios, ficam em memória e expiram após oito
horas. Sair invalida a sessão no servidor. Reiniciar encerra todas as sessões.
Há limite de oito sessões e de tentativas por intervalo após uma falha.
O cookie usa `HttpOnly`, `SameSite=Strict`, e `Secure` com prefixo
`__Host-` no HTTPS. O modo HTTP é reservado à origem loopback padrão.
Cookies HTTP em loopback compartilham o Host com outras portas. Use um
ambiente local controlado ou o proxy HTTPS em uma origem dedicada. Uma
conta do sistema comprometida pode ler os arquivos e o processo do laboratório.
[Operação privada](alpha-operacao.md)

Com o servidor parado e um banco já criado, rode
`"$HOME/.hirs-ultra/hirs" recover-access` quando precisar renovar a chave de
entrada. O comando valida o banco com a chave SQLCipher e substitui
atomicamente a chave de acesso local. Depois de reiniciar, use a nova
chave. O comando preserva a chave do banco, os registros e as cópias.
Recupere uma chave SQLCipher perdida por sua cópia privada original.

Em código, proteja as API novas com a camada de sessão e confira o
consentimento exigido por cada fluxo. Os trabalhos externos de aquisição
usam outro processo e uma base pública de metadados.
