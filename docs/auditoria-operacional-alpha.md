# Auditoria operacional da alpha

A revisão parte do PR #9, no SHA `b29a572`. Os PRs anteriores permanecem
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
