# Auditoria da base consolidada e instalação privada

A revisão inventariou o diff completo de `a95afff` a
`4bef653c8a04de45685ec76002ad45f596ee7330`, o head aprovado do PR #11.
Os 14 commits são ancestrais da branch de desenvolvimento. O delta abrange
120 arquivos. O PR desta etapa usa a branch do #11 como base para separar
o delta atual da revisão já consolidada. A decisão de integração cabe à
revisão humana. [PR #11](https://github.com/gasparcsneto/HIRS-Ultra/pull/11)

| Área | Arquivos | Verificação |
| --- | ---: | --- |
| Servidor e migrações | 30 | Revisão dos limites de sessão, consentimento e armazenamento; migrações ordenadas; regressões de legado e recuperação |
| Documentação | 29 | Confronto dos fluxos operacionais, restrições científicas e contratos com os entry points |
| Interface | 23 | Rotas, estado de sessão, telas dos módulos, controle de origem e testes Chromium/WebKit |
| Catálogos | 12 | Contratos, referências declaradas e bloqueios de aplicação |
| Raiz | 7 | Toolchain, lockfile Rust, procedimento de instalação, regras de contribuição e exclusões |
| Scripts | 7 | Instalação privada, backups, retomada de verificação, autorização da CI |
| Testes | 7 | Fixtures sintéticas, contratos, ontologia e supervisão |
| Esquemas | 4 | Restrições de origem e separação de metadados públicos |
| Workflow CI | 1 | Gatilhos, permissões mínimas, dois jobs de verificação e resumo obrigatório |

A configuração obriga loopback. Uma sessão local tem expiração, revogação e
cookie HttpOnly com SameSite estrito. Em acesso HTTPS privado, usa o atributo
Secure. O servidor verifica origem e consentimento por operação. O modelo é
de titular único, com a fronteira de confiança do usuário do sistema
operacional. O fluxo de acesso para outro dispositivo depende de HTTPS
privado e controle de acesso na rede privada. [Acesso local](acesso-local.md)

O diagnóstico confirma a biblioteca SQLCipher, a abertura com a chave
configurada e a versão do esquema. As chaves de dados e de acesso são
separadas. A migração 0006 mantém as versões anteriores e acrescenta
colunas opcionais. Backup e restauração trabalham com cópias cifradas,
destino privado e chave fora da cópia. O processo de atualização faz
backup antes da troca de release. Restaure em pasta nova e conserve a chave
do banco. Configure as permissões com 0700 para diretórios e 0600 para
chaves e bases. O helper compartilhado é instalado com o launcher.
[Manual da alpha](alpha-operacao.md)

A revisão usa Linux e navegadores automatizados, inclusive WebKit móvel.
A instalação e o acesso em MacBook e iPhone físicos requerem ensaio.
Proteção administrativa da `main` segue com leitura bloqueada pela
integração HTTP 403. [Configuração administrativa](engenharia-ci.md)

O ensaio de atualização em Linux usou uma cópia local com perfil sintético
da revisão anterior. O comando `update` gerou backup cifrado do esquema 5
e instalou o launcher e o helper. A inicialização migrou para o esquema 6.
O login local e a leitura do perfil confirmaram a preservação do registro.
As duas cópias cifradas restauraram em destinos novos, com diagnósticos
de integridade e versões 5 e 6, respectivamente.
