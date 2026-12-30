# Engenharia autônoma do HIRS

O HAES coordena tarefas de engenharia com dois papéis. O
**Developer Agent** entrega código, correções e um SHA. O
**Strategic Review Agent** revisa alterações críticas e prepara a
orientação para a próxima tarefa da fila autorizada. Um supervisor
Python administra estado, fila, verificação e limites. O HAES opera
sobre código de engenharia com dados sintéticos. Os agentes de
pesquisa, o laboratório individual e a prévia autenticada do PR #27
continuam usando seus próprios controles.

## Fluxo e evidências

| Etapa | Responsável | Evidência |
| --- | --- | --- |
| Delimitar tarefa | Coordenador da sessão | Objetivo, arquivos permitidos, base, branch de desenvolvimento e PR autorizado |
| Desenvolver | Developer Agent | Recibo local com reserva, SHA e resumo |
| Verificar | HAES | Árvore limpa, escopo Git, preflight, permissões, contratos e auditoria de dependências ao alterar manifests |
| Conferir publicação e CI | HAES | PR em rascunho, SHA atual e últimas tentativas dos dois eventos com os três jobs obrigatórios |
| Revisar | HAES ou Strategic Review Agent | Verificação determinística para documentação operacional delimitada. Parecer explícito para as demais mudanças |
| Continuar | HAES | Nova solicitação a partir da fila aprovada, com decisão, resumo anterior e referências permanentes |

A política é conservadora para código científico e de segurança.
Mudanças de autenticação, criptografia, privacidade, migrações,
modelagem, psicometria, evidência científica e arquitetura exigem
revisão avançada. Alterações de gates e de seus auxiliares exigem
validação humana em ambiente confiável. A verificação automática
reaproveita o preflight, `verify_ci.py`, Ledger e EFM. Em falha terminal
de CI, o verificador reserva uma correção no incidente persistente
antes de abrir novo despacho. Uma CI pendente continua pendente.
[Verificação de CI](engenharia-ci.md) · [Memória de falhas](efm.md)

O modo estruturado `verify_ci.py --json` guarda SHA e PR com
estados, números de execução, tentativas e conclusões de jobs.
O modo textual anterior continua disponível. O HAES repete a
consulta de ambos os eventos antes de aceitar um parecer.
A recomendação do revisor pode escolher um identificador da
fila autorizada. O campo `next_prompt` acrescenta orientação
analítica limitada ao pacote seguinte ou registra uma proposta
para o relatório ao fim da fila. Uma proposta sem tarefa
autorizada não reserva novo despacho. Alterações de escopo,
execução de comandos e publicação continuam sujeitas às regras
do supervisor.

## Orquestração na sessão ativa

1. Prepare um diretório privado e persistente fora do checkout.
   Registre um JSON por tarefa com os campos abaixo. A base deve
   ser ancestral do commit entregue. Use nomes de arquivos
   relativos e autorize somente fontes públicas de engenharia.
2. Execute `drive`. Para um papel de IA, ele grava
   `<reserva>.request.json` com o objetivo, o SHA, os arquivos
   alterados, referências a requisitos e a rota sugerida. O
   coordenador entrega o pacote a um dos dois papéis. O agente
   consulta apenas os arquivos necessários, podendo abrir a
   evidência original pelo commit.
3. O agente deposita `<reserva>.receipt.json` com modo 0600
   na mesma pasta, por renomeação atômica, ou usa `receipt`.
   A próxima execução de `drive` consome a entrega e
   percorre as etapas determinísticas até nova solicitação.
   Um coordenador ativo pode manter `watch` junto dos workers
   que atendem a caixa postal. Ele aplica o mesmo fluxo,
   suspende a espera na expiração e publica cada novo pedido
   como arquivo para o papel correspondente.
   O proprietário pode acompanhar pelo relatório consolidado.
4. A sessão ativa pode programar e chamar os dois papéis com
   suas ferramentas. Use `pause` e `resume` para controlar
   novas reservas. A pausa vale entre ações. A reserva já
   iniciada tem prazo próprio. Após expiração, reconcilie
   somente após confirmar que o worker terminou. Publicação
   ou remediação de resultado incerto ficam bloqueadas para
   revisão da evidência. Uma reserva consumida entra no custo
   operacional mesmo quando sua execução fica indeterminada.

```json
{
  "id": "revisao-documental",
  "goal": "Conferir as instruções da verificação contínua.",
  "base": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "pr": 42,
  "branch": "docs/revisao-documental",
  "scope": ["docs/engenharia-ci.md"]
}
```

```sh
python3 scripts/haes.py --state /pasta/privada/haes enqueue tarefa.json
python3 scripts/haes.py --state /pasta/privada/haes drive --trusted-local
python3 scripts/haes.py --state /pasta/privada/haes report
```

O recibo de desenvolvimento contém `lease`, `role` com valor
`developer`, `sha` e `summary`. O de revisão usa
`strategic_review` e acrescenta `decision` com valor
`approve`, `changes` ou `human`. `next_id` e `next_prompt`
são opcionais. Registre `usage` como ausente quando o executor
não fornecer valores. A aceitação é vinculada ao SHA e à
tentativa reservada. O supervisor reconstrói uma solicitação
se for interrompido entre a reserva e a entrega do arquivo.

`--trusted-local` autoriza testes de código em executor e checkout
confiáveis. Use um executor isolado com acesso apenas a código público
e dados sintéticos quando o candidato tiver procedência incerta.
Uma lista de variáveis herdadas reduz a exposição acidental e não
constitui isolamento do sistema de arquivos ou da rede do executor.
Patches de gates seguem a validação em ambiente confiável e a revisão
humana. A lista de arquivos do pacote indica o escopo, e a operação
de publicação confere também os commits intermediários da faixa.
Cada checkout precisa de seu próprio diretório Cargo `target` e
binário de teste. Um cache compartilhado entre SHAs pode executar
com sucesso o binário de outra revisão. Os caches de dependências
podem permanecer compartilhados.

A publicação automática é opcional por reserva. `drive` só
avança automaticamente na publicação quando o PR já aponta ao
SHA. Para publicar um novo SHA em PR já autorizado, use
`run RESERVA --allow-publish` para o pedido correspondente.
O push é linear e o alvo é a branch do rascunho. A criação de
PRs e as decisões irreversíveis ficam sob controle do operador
ou do agente autorizado na sessão. O fluxo preserva o PR #27 e
a branch main sob sua governança existente.

## Perfis e recursos

| Perfil | Ciclos | Despachos | Correções | Janela de campanha | Prazo de papel |
| --- | ---: | ---: | ---: | ---: | ---: |
| Econômico | 2 | 5 | 1 | 60 min | 7 min |
| Equilibrado, padrão | 2 | 8 | 2 | 90 min | 10 min |
| Máxima qualidade | 2 | 10 | 3 | 120 min | 15 min |

Os limites podem ser reduzidos no primeiro uso com
`--cycles`, `--dispatches`, `--corrections`, `--seconds`
e `--role-seconds`.
A fila de uma campanha usa a mesma configuração ao retomar.
Os preflights têm janelas próprias de até 20 min e a CI mantém
a janela de monitoramento de 10 min. A campanha contabiliza tempo
decorrido, inclusive pausas. Subprocessos determinísticos locais
são limitados pelo tempo restante. A execução dos papéis na
infraestrutura ativa tem uma reserva de tempo e depende das
capacidades do executor para interromper uma chamada em curso.

A rota usa o catálogo entregue em `--catalog`, que pode ser
obtido de `codex debug models`. O administrador pode fornecer a
lista efetivamente autorizada. O modo econômico sugere um modelo
menor em escopos simples, o padrão sugere raciocínio médio para
rotina e alto para revisão crítica. O perfil de máxima qualidade
pode preferir o modelo avançado para trabalho crítico. A rota
é uma proposta. Só o executor confirma o modelo e o nível
efetivamente utilizados. Raciocínio máximo exige justificativa
e escolha explicitamente autorizada.

Os recibos podem informar entrada, saída, entrada em cache e
raciocínio. Entrada em cache e raciocínio são detalhamentos
dos respectivos totais. O relatório não os soma novamente.
As contagens por modelo dependem de recibo do executor.
Ausência de telemetria aparece como valor nulo. Despachos
reservados, etapas concluídas, resultados de CI e segundos
observados são métricas operacionais distintas. Preço de API,
custos monetários e limites da assinatura são independentes.
A eficiência só pode ser comparada com equivalência de
escopo e verificações e telemetria disponível para ambos.

## Continuidade e execução local

A colaboração na sessão permite chamar e reutilizar o papel
Strategic Review Agent sem intervenção do proprietário
na passagem dos pacotes. A prova do `codex exec` começou com
contexto sintético e autenticação ChatGPT reconhecida. O
cliente falhou ao inicializar por sistema de arquivos somente
para leitura, inclusive ao redirecionar cache SQLite e logs
para pasta privada. O catálogo da CLI listou os modelos e
níveis. A disponibilidade em um catálogo não prova execução.
LM Studio e `llama-server` não estavam instalados no executor
testado. Uma integração local futura pode usar
`codex exec --oss --local-provider lmstudio` em ambiente aprovado,
com avaliação de qualidade e isolamento para o material que
receberá. O HAES atual não inicia chamadas de API nem habilita
cobrança. A CI e suas notificações nativas continuam depois
do encerramento da sessão. O início automático de um novo
executor de desenvolvimento após o encerramento permanece
sem comprovação. A fila e os recibos permitem retomar o
trabalho quando houver novamente um executor autorizado.
[Procedimento de retomada pelo proprietário](haes-retomada.md)
