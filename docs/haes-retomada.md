# Retomar uma campanha do HAES

Use o mesmo checkout de engenharia, a mesma campanha Equilibrada e o
mesmo diretório privado da fila. Guarde a base SQLite e os arquivos da
caixa postal em armazenamento persistente, fora do repositório e com
acesso exclusivo ao proprietário. Preserve também o histórico do EFM
no diretório Git comum. Se precisar transferir a campanha entre
ambientes autorizados, pare a execução antes de copiar esses dados.

## Com uma sessão ativa

Abra uma sessão Codex no checkout e dê a instrução abaixo, substituindo
o caminho pelo diretório da campanha.

> Retome o HAES em `/caminho/privado/haes` no perfil Equilibrado.
> Consulte o relatório, preserve as reservas existentes e encaminhe
> os pedidos pendentes ao Developer Agent e ao Strategic Review Agent.
> Use a mesma fila, os mesmos limites e as verificações obrigatórias
> para o SHA do rascunho. Pare se houver decisão humana pendente.

O coordenador segue esta sequência no checkout autorizado.

```sh
python3 scripts/haes.py --state /caminho/privado/haes report
# Apenas se o relatório indicar pausa e a retomada estiver autorizada
python3 scripts/haes.py --state /caminho/privado/haes resume
python3 scripts/haes.py --state /caminho/privado/haes drive --trusted-local
```

O HAES grava a solicitação do papel na caixa postal e importa o recibo
desse papel. Com o coordenador ativo, o proprietário acompanha pelo
relatório sem copiar código, resultados ou prompts entre os agentes.
Se uma reserva expirou, confirme que a execução anterior realmente
terminou antes de usar `reconcile RESERVA --worker-stopped`. Se o
resultado de um push ou de uma remediação estiver indeterminado,
confira o SHA e a evidência no GitHub antes de autorizar outra ação.
O perfil Equilibrado limita cada lote a dois ciclos. Em uma sessão
Cloud autorizada a continuar, inicie o sucessor assim que o lote
atingir seu limite, mantendo o objetivo persistente ativo.

```sh
proximo=$(python3 scripts/haes_next_lot.py --state /pasta/privada/haes)
python3 scripts/haes.py --state "$proximo" drive --trusted-local
```

A transição arquiva o estado anterior e reaproveita a fila e as fases
pendentes. Uma CI que já estava em verificação segue no mesmo SHA,
com os mesmos gates. O sucessor preserva os limites Equilibrados e
as tentativas da tarefa. A criação do estado é atômica e chamadas
concorrentes ao mesmo predecessor devolvem o mesmo sucessor. Uma
reserva em aberto, pausa ou decisão pendente impede a rotação até
que o motivo seja tratado.

Quando acrescentar `.proximo` ultrapassaria o limite de bytes do nome
de diretório, o sucessor usa o número do lote e um resumo criptográfico
do nome do predecessor. Isso conserva os caminhos dos lotes existentes.
O marcador de origem e a trava de transição continuam valendo para
retomadas repetidas e chamadas concorrentes.

O arquivo privado `origem-lote.json` identifica o predecessor, o
número do lote e se o Strategic Review Agent deve fazer a revisão
ampla ao encerrá-lo. Na primeira rotação de um histórico antigo, passe
`--ordinal` com o número do lote de origem. Nos sucessores, use o
número já registrado. Mantenha também contabilização e limites do
objetivo global no Codex. Criar um sucessor preserva as restrições
de acesso, revisão, orçamento e publicação.

## Quando a sessão termina

O GitHub Actions continua registrando resultados para os SHAs já
publicados. O HAES preserva tarefas e recibos. O objetivo nativo do
Codex acompanha o trabalho nesta thread e permite continuar no
mesmo contexto de tarefa. O executor ativo usa os dois papéis e
retoma os pedidos após compactação de contexto com os arquivos
privados da fila como referência.

O mecanismo genérico de agendamento não comprova retomada desta
instância Cloud nem acesso à caixa postal privada. Sem uma capacidade
exposta de continuar a mesma tarefa Cloud com o estado correto,
a retomada automática após encerramento da sessão permanece sem
demonstração. Esta transição de lotes ocorre dentro de uma sessão
ativa e não requer executor externo.

Neste executor, `codex exec` falhou na inicialização do app-server
com `Read-only file system (os error 30)`. O diagnóstico limitado
com `codex doctor --summary --no-color` também registrou o erro
na criação de aliases de PATH e a indisponibilidade de endpoints.
São observações distintas. A associação entre elas e a causa exata
da falha do app-server segue indeterminada. A retomada pela sessão
ativa usa as permissões existentes e a assinatura atual.

[Operação e orçamento do HAES](haes.md) · [Memória de falhas](efm.md)
