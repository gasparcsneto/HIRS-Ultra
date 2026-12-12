# Privacidade e segurança

O servidor oferece um laboratório por processo, com chave de acesso e sessão
de proprietário. Os testes e experimentos de desenvolvimento usam somente
dados sintéticos. O navegador recebe a interface e a API
pela mesma origem. SQLCipher cifra o banco em repouso. A chave precisa ter
32 bytes aleatórios, representados por 64 dígitos hexadecimais. Guarde-a
fora do repositório e separada dos backups. Use `HIRS_DB_KEY_FILE` com caminho
absoluto e arquivo privado regular. A leitura recusa links simbólicos,
permissões de grupo ou terceiros e fontes de chave simultâneas. A variável
`HIRS_DB_KEY` continua disponível para compatibilidade e testes, mas pode
expor a chave ao ambiente de processos. A cópia Rust usada na abertura é zerada
ao sair de escopo. A cifragem precisa da chave em memória enquanto o banco
está aberto. O processo verifica o suporte a
SQLCipher, as permissões do diretório e do arquivo, e falha se não puder abrir
o banco. A importação voluntária processa o texto em memória e persiste somente
contagens e metadados. A aplicação opera sem serviços externos, telemetria
ou logs do corpo de requisições.

| Ameaça | Proteção nesta fase | Limite operacional |
| --- | --- | --- |
| Roubo do banco ou de backup | SQLCipher e diretório privado, chave separada | Proteja a conta do sistema, a chave e a mídia de backup |
| Origem de navegador hostil | Bind em loopback, Host restrito, Origin para mutações, política de mesma origem e CSP | Um processo local com acesso ao serviço pode se passar pelo navegador |
| Exposição por cache ou logs | `Cache-Control: no-store`, sem logs de respostas ou telemetria | Downloads e arquivos externos continuam sob responsabilidade do operador |
| Coleta fora do consentimento | Verificação na mesma transação da gravação, versão e evento auditáveis | A revogação bloqueia novas coletas. A exclusão elimina também o histórico de consentimento local |
| Vazamento pelo repositório | Regras de exclusão, dados sintéticos e varredura Gitleaks | Arquivos renomeados e conteúdo privado em texto exigem revisão humana |
| Perda ou comprometimento do dispositivo | Cópia cifrada e dependência de chave separada | Um dispositivo sob controle de terceiros também pode expor a memória e a sessão |

## Acesso no iPhone

Use um computador controlado para executar o servidor. Para acesso a partir
do Safari do iPhone, instale nesse computador um proxy reverso restrito a uma
rede privada autenticada, como uma VPN com controle por dispositivo. Termine
TLS no proxy com um certificado confiável no iPhone. Configure
`HIRS_ORIGIN` com a origem HTTPS exata, por exemplo
`https://laboratorio.example` com o nome que você controla. Preserve o
cabeçalho `Host` externo e encaminhe a origem inteira a
`127.0.0.1:3000`. Mantenha o proxy fora de exposição pública e desligue logs
com dados de requisições. A autenticação para tráfego remoto é
responsabilidade da rede privada e do proxy, com sessão adicional de
proprietário exigida pelo HIRS. O teste WebKit emula o perfil iPhone 13 no
Linux. [Autenticação](acesso-local.md)

## Exportação, exclusão e recuperação

A exportação JSON contém execuções, eventos e observações digitais locais em claro. Transfira
ou armazene esse arquivo apenas em local privado. Use a exclusão no painel
para remover registros do banco ativo. Apague separadamente exportações,
cópias, instantâneos e backups. A opção `secure_delete` do SQLite atua no
arquivo ativo. Mídia flash, snapshots e réplicas podem reter páginas antigas.

Para gerar backup, pare o servidor normalmente. Use uma pasta de destino
privada (0700) em um local separado do banco e da chave.

```sh
./target/debug/hirs-server backup /pasta/privada/novo.sqlite3
```

O comando obriga o bloqueio exclusivo compartilhado com o servidor HIRS,
confere a chave e a integridade do SQLite e do SQLCipher e copia bytes
cifrados. O arquivo novo fica em modo 0600 e o destino existente é
preservado. Processos externos que ignorem o bloqueio cooperativo devem
permanecer desconectados. Se a operação for interrompida, valide a integridade
e o conteúdo da cópia antes de confiar nela.

Para restaurar, use o comando `hirs restore` com a chave original e um
destino privado separado. Use `hirs doctor` com `HIRS_DATA_DIR` apontando
para esse destino antes de iniciar o servidor. Verifique a recuperação
com registros sintéticos e guarde o banco anterior durante a conferência.
[Operação da alpha](alpha-operacao.md)

## Pendências antes de coletar dados reais

- **Científicas.** Curadoria da ontologia, verificação documental de instrumentos,
  evidência brasileira, desenho registrado, precisão e critérios de interpretação.
- **Jurídicas e éticas.** Avalie finalidade, base legal e tratamento de dados
  sensíveis sob a LGPD, direitos sobre instrumentos, condições de aplicação,
  requisitos de pesquisa aplicáveis e eventual avaliação profissional ou
  institucional. [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) · [SATEPSI](https://satepsi.cfp.org.br/)
- **Tecnológicas.** Isolamento para usuários distintos, revisão independente de
  segurança, gerenciamento de chaves com rotação, retenção operacional,
  restauração no ambiente real e verificação de Safari em dispositivo físico.

## Sinais digitais e derivados

A comparação DCHIM lê apenas um gerador sintético versionado. O consentimento
da tarefa de contagem tem escopo próprio. Ele não autoriza captura digital nem
reuso de respostas para ajustar modelos. O DPE exige autorização explícita por fonte para texto local. Outros
canais continuam sujeitos a consentimento e revisão próprios. Documente quais
derivados, previsões, ajustes, caches e backups podem conter vestígios da
fonte. Projete a exclusão em cadeia e a expiração a partir dessa dependência.
[Escopo e fronteira do DPE](dpe-dchim.md)

## Caderno e agentes locais

O caderno conserva narrativas digitadas com consentimento separado,
dentro do banco SQLCipher. O servidor exige sessão autenticada para
leituras e operações, além de eventual autenticação do proxy privado.
A exclusão global inclui o caderno. A revogação do caderno impede
novas escritas e preserva leitura, exclusão e exportação do histórico.
JSON exportado, backups e dispositivos precisam de proteção própria.

A API de curadoria recebe apenas o manifesto público incorporado ao
binário. Não aceita texto privado como entrada. Os modelos de
demonstração operam em simulações. Consulte a separação de dados e
finalidades no [fluxo de pesquisa pessoal](pesquisa-pessoal.md).

## Verificação isolada da beta no Cloud

O ensaio operacional usa duas instâncias sintéticas com chaves e
diretórios privados independentes. A sessão da instância A recebe
HTTP 401 na instância B, que permanece sem seu registro. A exportação
sem sessão recebe HTTP 401 e a origem cruzada recebe HTTP 403.
O cookie da origem HTTPS usa `Secure`, `HttpOnly` e
`SameSite=Strict`. O teste confirma o bloqueio temporário
de autenticação após chave inválida e a invalidação da sessão no logout.

A cópia SQLCipher verificou o esquema 11 e modo 0600. O conteúdo
armazenado foi preservado na restauração com a chave correta. O
restaurador recusou chave errada e destino já ocupado. A recuperação
de acesso trocou a chave de sessão e preservou a chave SQLCipher.
A revogação impediu nova gravação e a exclusão global removeu o
perfil e os registros da exportação do banco ativo. Cópias e
exportações anteriores têm ciclo de retenção próprio.

O ensaio cobre a fronteira de uma conta proprietária por processo.
A candidata privada usa portal autenticado do Cloud, sessão no HIRS
e armazenamento sintético separado da referência do PR #27. O
piloto com pessoas exige revisão de segurança e ambiente separado.
[Plano de validação](plano-validacao-beta.md)
