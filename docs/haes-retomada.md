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
Uma campanha que atingiu seu orçamento permanece encerrada. Use
outra fila apenas para um novo lote autorizado.

## Quando a sessão termina

O GitHub Actions continua registrando resultados para os SHAs já
publicados. O HAES preserva tarefas e recibos. Para voltar a executar
os papéis, abra uma sessão ativa e use a instrução acima.

Neste executor, `codex exec` falhou na inicialização do app-server
com `Read-only file system (os error 30)`. O diagnóstico limitado
com `codex doctor --summary --no-color` também registrou o erro
na criação de aliases de PATH e a indisponibilidade de endpoints.
São observações distintas. A associação entre elas e a causa exata
da falha do app-server segue indeterminada. A retomada pela sessão
ativa usa as permissões existentes e a assinatura atual.

[Operação e orçamento do HAES](haes.md) · [Memória de falhas](efm.md)
