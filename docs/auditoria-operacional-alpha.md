# Auditoria operacional da alpha

Na auditoria histórica, a revisão parte do PR #9, no SHA `b29a572`. Os PRs anteriores permanecem
empilhados e as quatro migrações publicadas continuam na mesma ordem.
A revisão acrescenta verificações de integridade sem alterar a versão
do esquema. [Integração](integracao-empilhada.md)

| Componente | Controle verificado e limite operacional |
| --- | --- |
| Autenticação | No MacBook, a conta do sistema e o acesso a loopback compõem a fronteira individual. No iPhone, a identidade e autorização de dispositivo dependem da política do proxy ou VPN. A aplicação local não tem login próprio. |
| Autorização HTTP | Host canônico, Origin para mutações e recusa a requisições cross-site. Esses controles impedem uso por origens de navegador indevidas. Processos locais com acesso a loopback estão dentro da fronteira de confiança. |
| Consentimento | Escritas consultam o consentimento pertinente no servidor. Revogação, exclusão e exportação continuam disponíveis nos fluxos autorizados. |
| Criptografia e chaves | SQLCipher e OpenSSL seguem empacotados. A chave em arquivo privado é o caminho operacional padrão, separada do banco e das cópias. Sem a chave original, a recuperação é recusada. Rotação e guarda institucional permanecem abertas. |
| Backup e restauração | O bloqueio exclusivo serve a servidor, backup, restauração e diagnóstico. A inspeção confere integridade SQLCipher, integridade relacional e estruturas necessárias para o esquema declarado. A restauração valida a cópia e preserva destinos existentes. |
| Migrações | As migrações permanecem transacionais. A suíte testa a criação até v4 e a preservação de observações ao atualizar v3. |
| Dependências | npm audit e cargo-audit conferem os lockfiles. A atualização para rusqlite 0.43 e SQLCipher 4.20 atende as faixas corrigidas dos dois avisos de SQLite/SQLCipher. O aviso de manutenção de `paste` continua na dependência transitiva da biblioteca numérica. [RUSTSEC-2026-0459](https://rustsec.org/advisories/RUSTSEC-2026-0459.html) · [RUSTSEC-2026-0502](https://rustsec.org/advisories/RUSTSEC-2026-0502.html) · [RUSTSEC-2024-0436](https://rustsec.org/advisories/RUSTSEC-2024-0436.html) |
| Acesso privado | O servidor escuta apenas em loopback. WebKit emulado verifica a interface móvel. O Safari e a rede privada do operador requerem teste físico. |

## Diagnóstico e recuperação

Com o servidor parado, execute `"$HOME/.hirs-ultra/hirs" doctor` para
checar chave, permissões, integridade e versão do banco ativo. O comando
cobre um banco existente e exibe somente o estado da verificação e a
versão do esquema. Para conferir uma cópia instalada em pasta separada,
defina `HIRS_DATA_DIR` para essa pasta. A documentação de instalação
reúne o passo a passo do MacBook, do proxy privado e da conferência no
iPhone. [Operação privada](alpha-operacao.md)

A alpha segue adequada a ensaios sintéticos e revisão individual do
fluxo de operação. A operação com dados de participantes exige validar
a fronteira de acesso no ambiente final, definir guarda de chaves e
aprovar os protocolos científicos aplicáveis.

## Reavaliação consolidada da candidata 0.2.0-alpha

O quadro anterior documenta a alpha anterior à autenticação local.
Na candidata atual, o servidor exige sessão nas APIs privadas. O
teste cobre entrada, recusa sem credencial e após sair. A origem
canônica acompanha a proteção por sessão. A camada de
armazenamento verifica consentimento e elegibilidade no servidor.
A CI usa exclusivamente dados sintéticos.

A atualização instalada da cópia cifrada do PR #19 em Linux
preservou a chave SQLCipher, o esquema 10, o perfil e o histórico.
Foram executados `doctor`, backup anterior e posterior,
restauração em destinos separados e rotação exclusiva da chave de
acesso. A cópia restaurada abriu com a chave de acesso renovada.
Os testes confirmaram gravação do fuso IANA, exportação 1.11.0 e
exclusão em cascata. A instalação seguiu por loopback e a
restauração nunca apontou para um banco real.

Os lockfiles preservam SQLCipher com OpenSSL empacotado, nalgebra
0.35 e simba 0.10.2. A auditoria Cargo e a auditoria npm retornaram
zero vulnerabilidades conhecidas no momento da consulta. A matriz
de permissões mantém caminhos com espaços e Unicode e três
configurações de umask. Permissões administrativas da branch
continuam sujeitas à configuração do titular.
[Operação privada e checklist físico](alpha-operacao.md) · [Proteção da branch](engenharia-ci.md)

A candidata tem prontidão operacional demonstrada em Linux e
verificação de interface nos dois motores do preflight. A
instalação física no MacBook, o Safari no iPhone e o controle da
rede privada real dependem do operador. A prontidão psicométrica
depende dos instrumentos e casos de uso, sujeitos à curadoria e
revisão especializada. [Prontidão instrumental](prontidao-instrumental.md)

## Auditoria de integração do PR #20

A base de comparação é `a95afffb48f13db735de6941111cc95d0702367e`.
O head do PR #20 é `a7612e250759df0d229ca800cbe3f301fd59f680`.
O inventário do Git confirma 28 commits e 187 arquivos, com a
sequência de migrações 0001 a 0010. A revisão percorreu o conjunto por
área e concentrou a análise de execução nas fronteiras que tratam
dados, autorização, persistência e publicação. A alteração posterior
parte desse head e preserva o histórico.
[PR #20](https://github.com/gasparcsneto/HIRS-Ultra/pull/20)

| Áreas do inventário | Arquivos | Evidência ou ponto de revisão |
| --- | ---: | --- |
| Servidor e migrações | 47 | Rotas privadas sob middleware de sessão. Host e origem são conferidos antes do processamento. A revisão leu a ordem das dez migrações e verificou a cadeia de persistência de consentimento, evidências, recibos e sessões. |
| Interface web | 32 | Navegação privada autenticada, fichas do Atlas e matriz responsiva em Chromium e WebKit móvel. |
| Catálogos e esquemas | 30 | Testes de esquemas, referências, identidade de instrumentos, bloqueio de aplicação e separação de fixtures. |
| Scripts, testes e workflow | 31 | Preflight, EFM, verificação da CI por SHA, manifesto de dependências e automação de curadoria. |
| Documentação e arquivos de configuração | 47 | As referências operacionais distinguem instalação local, acesso HTTPS privado, elegibilidade instrumental e ensaio sintético. |

A autenticação mantém sessão transitória no processo e revogação no
logout. As mutações exigem Host e Origin compatíveis com a origem
configurada. O cookie usa HttpOnly e SameSite e fica Secure no modo
HTTPS. O tempo de sessão e o limite após tentativas incorretas são
aplicados pelo servidor. A cópia auditada operou em loopback.

O SQLCipher usa chave distinta da credencial de acesso. Arquivos e
diretórios são conferidos antes de abrir, copiar ou restaurar o
banco. A operação Linux atual partiu de uma cópia sintética
instalada no PR #20. A atualização manteve esquema 10, perfil,
histórico, fuso IANA e exportação 1.11.0. A revisão executou
backup antes e depois, restauração em diretórios novos, recuperação
somente da chave de acesso e exclusão em cascata numa cópia
restaurada. Os testes mantêm verificação de chave incorreta,
destino de restauração no qual já existem dados e três umasks.

Cargo Audit e npm Audit retornaram zero vulnerabilidades conhecidas
na consulta. A revisão administrativa de `main` retornou HTTP 403
no endpoint de proteção e a consulta de regras retornou lista vazia.
A preparação para revisão humana não altera `main`. A limitação é
administrativa e está descrita junto aos checks obrigatórios.
[Proteção da main](engenharia-ci.md) · [Manual e checklist físico](alpha-operacao.md)

## Revisão posterior ao PR #20 e atualização para o esquema 11

A nova branch parte do SHA `b279753d88188829d3af49fcd537ce2d4f171617`
do PR #21. A comparação proposta usa o head `a7612e250759df0d229ca800cbe3f301fd59f680`
do PR #20, para revisar conjuntamente os dois lotes posteriores.
A revisão preserva suas histórias e as migrações 0001 a 0010.
[PR #20](https://github.com/gasparcsneto/HIRS-Ultra/pull/20) · [PR #21](https://github.com/gasparcsneto/HIRS-Ultra/pull/21)

Em Linux, o procedimento oficial de atualização copiou uma
instalação sintética com esquema 10. Após a primeira inicialização,
o esquema 11 preservou o perfil, o plano HMAA e o fuso IANA.
A exportação 1.12.0 foi conferida pela API autenticada. As cópias
antes e depois da atualização foram restauradas separadamente e
inspecionadas com `doctor`. O teste efetuou rotação da chave de
acesso, login na cópia restaurada e exclusão em cascata. Somente
a chave de acesso foi rotacionada.

O primeiro ensaio de atualização detectou que a nova migração
estava dentro do ramo condicional do esquema 10. A correção usa
a ordem das migrações para selecionar as ainda pendentes. O caso
`database_upgrade_preserves_original_consent_from_schema_ten_and_adds_empty_drafts`
recria um banco SQLCipher de versão 10 com dados sintéticos. Ele
confere a leitura após a migração 11 e participa da matriz de três
umasks pelo preflight. A instalação de atualização acima passou
após a correção.
[Checklist de operação física](alpha-operacao.md)

## Revisão de protocolos cognitivos após o PR #22

A branch de desenvolvimento parte de
`aa580e93f37485ee25614e9996eacac30d252475`. A comparação para
revisão humana incorpora o PR #22 e a etapa de equilíbrio da
ontologia. As onze migrações SQLCipher permanecem intactas.
Os experimentos reutilizam o armazenamento de rascunhos da
migração 0011 com um contrato tipado. A exportação 1.13.0 inclui
o registro estruturado concluído. A autenticação, as permissões,
o backup, a restauração e a rotação da chave de acesso permanecem
nos fluxos privados existentes.

O novo ensaio em WebKit detectou 33 px de excesso a 320 px no
seletor de macrodomínio, causado pela largura intrínseca de uma
opção extensa. A correção usa o layout responsivo de campos e
conserva o texto e a navegação por teclado. O teste exercita o
seletor aberto depois de concluir uma tarefa, abrir o grafo e
escolher um macrodomínio, sob duas fontes e três larguras.

A revisão administrativa atual deve observar que a leitura
pública anteriormente indicou `protected: false` e a consulta
privilegiada retornou HTTP 403. A configuração manual depende
de conta administradora. A revisão física da alpha em MacBook
e iPhone ainda depende do operador.
[Configuração da main](engenharia-ci.md) · [Guia privado](alpha-operacao.md)

O preflight também identificou coincidência de nomes entre a
lista de estratégias CAT e o novo painel de compromissos, que
tornava ambígua a consulta do teste de interface. No painel,
cada estratégia passou a exibir seu nome junto à posição na
fronteira. O teste confere a lista anterior e abre o novo painel
para verificar o rótulo contextual.

Nos testes de retomada, a recarga agora aguarda a confirmação
visível da pausa. Isso evita interromper a requisição de pausa
pela própria automação antes de conferir a persistência.

## Consolidação posterior ao PR #23

A revisão cumulativa parte de `377300f8a0f53767b51e62edfd2efb31673c5eb4`.
Mantém os onze arquivos de migração SQLCipher, os procedimentos privados de
instalação e atualização e a trilha de backup, restauração e recuperação.
Os novos eventos do experimento são compatíveis com os registros antigos e
usam o fluxo cifrado existente. A exportação 1.14.0 inclui a tarefa de
formas e seus campos opcionais de interrupção. A consulta da branch `main` retornou HTTP 200
com `protected: false` e a consulta administrativa retornou HTTP 403.
A [configuração manual](engenharia-ci.md) e a revisão física em MacBook e
iPhone continuam sob responsabilidade do operador.

## Candidata posterior ao PR #24

A candidata incorpora a cadeia do PR #24 sobre a `main` verificada no SHA
`a95afffb48f13db735de6941111cc95d0702367e`. O novo contrato da exportação
1.15.0 identifica a tarefa verbal e seus metadados. O esquema permanece
na migração 0011. Os vínculos das perspectivas derivam dos mesmos consentimentos
e revisões da integração local. O procedimento de instalação, restauração
e verificação física permanece aplicável. A consulta à proteção da `main`
indicou ausência de proteção confirmada e a integração recebeu HTTP 403
no endpoint administrativo. [Atlas integrado](atlas-integrado.md) ·
[Operação e revisão física](alpha-operacao.md)
