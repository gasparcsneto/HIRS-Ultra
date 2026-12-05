# Verificação contínua e remediação

A CI do GitHub Actions roda em `push` e `pull_request`. O job **Resultado
da verificação** executa quando os jobs dependentes terminam, registra SHA,
evento e conclusões no resumo e reprova se faltar sucesso. A execução e seu
resultado ficam na aba Actions e no PR. O GitHub pode notificar o autor que
disparou uma execução conforme as preferências de Actions da conta, inclusive
depois do encerramento da sessão. A configuração de e-mail é pessoal. O
workflow usa somente permissão de leitura e o job de resumo não recebe
permissão de escrita. Não há credencial, serviço externo, auto-invocação de
Codex ou merge nesse fluxo.

## Operação na sessão ativa

Use a suíte local do README e a varredura com Gitleaks. Publique apenas a
branch de desenvolvimento e abra o PR. Use `git rev-parse HEAD` para obter
o SHA completo e um GitHub CLI com leitura de Actions e PRs.

```sh
python3 scripts/verify_ci.py --sha "$(git rev-parse HEAD)" --pr NUMERO
```

O verificador confirma o SHA do PR, exige o workflow e seus três jobs tanto
para `push` quanto para `pull_request`, e considera a última execução e
tentativa. Confirme a autenticação antes de iniciar. O código de saída
`0` indica ambos aprovados, `1` indica falha terminal e `2` indica
verificação incompleta ou inacessível. Se a API estiver indisponível, use o
conector GitHub autenticado para conferir os mesmos eventos, SHA, jobs e
conclusões. Relate o bloqueio se nenhum cliente conseguir confirmá-los.

Em falha, use os links de jobs e etapas para obter os logs necessários. Corrija
defeito de código na branch, repita a suíte e monitore o SHA sucessor. Para
falha transitória comprovada, a operação `gh run rerun ID --failed` preserva
o SHA e abre uma nova tentativa. Limite a três remediações por incidente.
O padrão é esperar até 600 segundos por monitoramento. Saídas de scripts e
logs são evidência de diagnóstico. Revise e remova dados sensíveis antes de
citar trechos.

## Proteção da main

A leitura autenticada de proteção clássica retornou HTTP 403 para a
integração. A consulta de regras efetivas da branch retornou lista vazia
na auditoria inicial. A configuração administrativa depende de um titular
com acesso em **Settings → Rules → Rulesets** ou **Settings → Branches**.
Adicione uma regra ativa só para `main`, exija PR e os checks
**Testes sintéticos** e **Varredura de segredos**, associe-os ao GitHub Actions
e confirme a regra com uma leitura autenticada. Depois que a extensão entrar
na branch base, acrescente **Resultado da verificação**. Preserve regras
existentes e mantenha o merge sob decisão humana.
