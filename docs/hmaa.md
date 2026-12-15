# Avaliações modulares do HIRS Ultra

A visão geral abre a investigação no plano e mostra o tempo e o esforço
previstos da próxima atividade elegível. As razões vêm da mesma seleção
que alimenta o plano, incluindo lacuna de registro, condições de
reutilização, finalidade e orçamento quando aplicáveis. O ganho de
informação individual permanece indeterminado.

O HMAA 1.2 organiza a investigação individual em profundidades cumulativas.
Quem participa pode ajustar separadamente profundidade, áreas cobertas,
métodos, tempo e temporalidade. O perfil muda a profundidade padrão.
**Usar configuração sugerida** aplica explicitamente os demais padrões
do nível selecionado. Personalizações nos domínios e o objetivo são
preservados.
Os 50 macrodomínios e seus subdomínios ativos no Atlas podem herdar
essa profundidade, receber outra ou ser desativados.

| Nível | Perfil | Atividade incremental disponível | Seção incremental do relatório |
| --- | --- | --- | --- |
| 1 | HIRS Essential | Delimitar um objetivo de autorreflexão | Objetivo e progresso |
| 2 | HIRS Standard | Revisar um vínculo contextual recente do diário ou do DPE | Cobertura descritiva e características com vínculos |
| 3 | HIRS Advanced | Estudar precisão e identificação no ensaio sintético do HPCL | Proveniência e conclusões reutilizadas |
| 4 | HIRS Deep | Revisar temporalidade e contexto com o ensaio sintético do DCHIM | Datas, métodos, contextos e discordâncias declaradas |
| 5 | HIRS Ultra | Auditar fontes e condições de uso no catálogo, SIRE, SKAE e TPAE | Elegibilidade e lacunas |

A tabela descreve os protocolos disponíveis nesta versão. Os níveis
ampliam o conjunto de opções e as seções dos relatórios. A aplicação
psicométrica, a estimação de traços e a testagem adaptativa de itens
dependem de autorização, evidências e calibração apropriadas. As metas
de instrumentos, itens, características e indicadores do plano diretor
continuam como metas do programa científico.

## Componentes e dependências

| Motor | Função nesta versão |
| --- | --- |
| Assessment Level Engine | Cinco perfis e limites cumulativos no catálogo de protocolos |
| Modular Domain Engine | Escopos e revisões do HIO. Desativação em qualquer ancestral tem precedência. A opção explícita mais próxima é herdada e empates usam a menor profundidade |
| Assessment Composition Engine | Seleção por escopo, finalidade, lacunas de registro, profundidade, redundância e custo. Compartilha as regras de orçamento do ASIE |
| Progressive Assessment Engine | Preferências persistidas, revisão otimista, recusa, pausa, retomada, conclusão e interrupção no servidor |
| Evidence Reuse Engine | Conclusões compatíveis com escopo e revisão, edição do protocolo, objetivo, finalidade, consentimento, contexto e prazo |
| Assessment Burden Engine | Limites de minutos por sessão e por dia no deslocamento UTC escolhido. Iniciar atividade debita a estimativa de minutos e esforço. A fadiga reduz o saldo diário de esforço |
| Coverage Engine | Características candidatas ativas com vínculos HIIE da revisão atual e do consentimento vigente, por escopo do HIO |
| Stopping Criteria Engine | Uma atividade em andamento, suspensão por pausa, interrupção, fadiga alta, orçamento insuficiente ou falta de opções |
| Report Depth Engine | Cinco relatórios descritivos cumulativos. Contagem de protocolos concluídos e contagem de características com vínculos têm denominadores diferentes |
| Scientific Eligibility Engine | Lista fechada de protocolos educacionais, reflexivos e descritivos. A edição de um instrumento requer revisão científica, ética e regulatória própria |

O HMAA lê metadados locais já consentidos do HIIE e suas fontes do
DPE e do diário. O planejamento usa a finalidade declarada para
priorizar métodos. A lista apresentada contém até oito opções e sua
soma cabe no saldo diário. Há preferência por uma opção de cada
protocolo antes de repetir o mesmo tipo noutra área. A reordenação é
determinística. A qualidade científica e a elegibilidade são condições
de inclusão de cada protocolo. O ganho de informação esperado do
participante permanece indefinido. A demonstração sintética no ASIE
ilustra seu cálculo com parâmetros conhecidos.

Os ensaios HPCL e DCHIM e os materiais SIRE, SKAE e TPAE abrem nos
módulos de origem. A conclusão desses estudos é declarada pelo
participante. Os estudos metodológicos não recebem escores e suas
conclusões pedagógicas podem aparecer em vários escopos. A revisão
contextual exige um vínculo HIIE ativo selecionado explicitamente.
A importação de resultados profissionais continua no fluxo próprio.
Seus metadados podem aparecer em relatórios, mas o HMAA se abstém de
reutilizar seus escores sem modelo de medida e equivalência revisados.

A conclusão contextual e sua fonte têm janela operacional de 30 dias. Os demais
protocolos têm janela de 90 dias para reaproveitar sua conclusão como
atividade. Essas janelas são parâmetros operacionais desta versão.
A troca do objetivo ou da finalidade inicia nova revisão do objetivo
e encerra qualquer atividade aberta. Mudança de foco incompatível ou
redução de nível, remoção do método ou mudança de contexto ou temporalidade de uma observação também encerram a atividade incompatível. A pausa conserva
essa atividade e a interrupção a encerra. A recusa evita recomendar a
mesma atividade na mesma área e finalidade. A troca de perfil preserva
as preferências por área e verifica a elegibilidade de cada conclusão.

## Consentimento e operação

Em **Pesquisa pessoal**, registre o consentimento local. Em
**Avaliações modulares**, configure o perfil, o foco opcional, as
profundidades específicas e o orçamento. Salve para obter o plano e inicie
uma atividade quando desejar. Selecione uma área no relatório para ver
sua cobertura e as seções que correspondem ao nível escolhido.

A API local usa `GET /api/personal/hmaa?scope=<id>`, `POST /api/personal/hmaa`
e `POST /api/personal/hmaa/operate`. Alterações carregam a revisão exibida
e produzem uma nova revisão em transação. A migração SQLCipher
0008 acrescentou plano e histórico. A 0009 acrescenta as aberturas
de sessão. A 0010 registra minutos declarados. A exportação 1.10.0 inclui esses registros em `assessment`. A revogação pessoal bloqueia o acesso e
exige que a configuração seja confirmada após novo consentimento.
Com a revogação ou exclusão de um vínculo de origem, a referência
é apagada no HMAA e a conclusão deixa de contar como reutilizável.
A exclusão do perfil remove o plano e seu histórico.

As verificações HMAA usam uma base sintética e incluem composição
dentro de orçamento, herança dos 50 macrodomínios, recusa, pausa e
retomada, conflito de revisões, progressão, alteração de objetivos,
fadiga, janela temporal, exclusão e restrições de instrumento.
O teste de interface roda em Chromium desktop e WebKit com perfil
móvel. O uso físico em MacBook e iPhone permanece a verificar.


## Sessões e acompanhamento longitudinal

Os limites por sessão e por dia se aplicam juntos. O plano mostra
a soma das estimativas das atividades oferecidas. Uma sessão
nova repõe o limite da sessão quando a sessão anterior consumiu
tempo e existe saldo diário. O esforço é acumulado por dia no fuso de orçamento escolhido,
inclusive ao abrir nova sessão. Planos da versão anterior
continuam usando seu limite diário até a configuração de um limite
por sessão.

A escolha de métodos filtra a composição, preservando recibos
anteriores. Autorreflexão, observação descritiva e estudo de
métodos e fontes estão disponíveis. O contexto selecionado
filtra vínculos elegíveis para conclusão e reaproveitamento.
Os relatórios mostram vínculos autorizados da área para preservar
a distinção entre restrições do plano e cobertura de registros.

Na configuração, a busca filtra os nomes ou identificadores das áreas
do plano. A seleção atual fica disponível ao explorar outros resultados.

Quando a investigação pontual tem um foco definido, o plano sinaliza
quais roteiros estão ligados a um indicador sem vínculo vigente.
O contexto é considerado se foi selecionado no plano. Em caso de
empate, o plano prioriza um roteiro com essa lacuna. Orçamento,
elegibilidade, finalidade e solicitação explícita continuam com
precedência. O indicador informa uma oportunidade de registro.

A investigação pontual reutiliza a conclusão contextual conforme
a edição, finalidade e janela vigentes. No modo longitudinal,
o intervalo mínimo de 1 a 90 dias é contado desde a última
conclusão contextual compatível. Um retorno exige um novo vínculo
com observação de data posterior, da mesma característica, do
mesmo método e do mesmo contexto declarado. A nova observação
tem de estar dentro da janela de 30 dias. Vínculos mais antigos
servem de referência cronológica enquanto continuarem autorizados.
Essa comparação é descritiva. A equivalência psicométrica de
avaliações requer um modelo validado para a edição e o uso.

A partir do contrato 1.10.0, o relatório do escopo selecionado distingue
quatro estados de **Revisar observação contextual** no longitudinal e no
multimétodo. Ele indica falta de referência admissível, espera pelo intervalo
no longitudinal, falta de contraparte admissível ou vínculo elegível para
comparação. No modo longitudinal, `follow_up_wait_days` continua informando
o prazo desde a conclusão compatível. Zero significa intervalo cumprido.
O campo `contextual_follow_up` usa as mesmas regras das opções de conclusão e
expõe somente o estado e, durante a espera, os dias restantes. A exibição
exige configuração sob consentimento vigente, método de observação selecionado
e atividade habilitada no foco do plano a partir do Standard. A disponibilidade
para iniciar continua sujeita ao estado do plano, à atividade em curso e ao
orçamento. Métodos distintos podem compartilhar ocasião, origem ou viés.
O vínculo elegível permite comparação descritiva e mantém a incerteza
psicométrica indeterminada.

A cronologia do Atlas distingue a fonte do registro e o método previsto
no roteiro. O título e o método do catálogo são exibidos quando a edição
e a versão do roteiro coincidem com as salvas naquela observação. Quando
a versão histórica está indisponível, a cronologia conserva os números
gravados. Esse vínculo de proveniência permite localizar o procedimento
sem revelar o texto das respostas ou demonstrar independência entre fontes.
Quando os filtros retornam mais de um mês, a cronologia oferece uma
contagem mensal dos vínculos cuja data está disponível. Diferentes
vínculos podem remeter ao mesmo registro. A contagem ajuda a examinar
a distribuição temporal da investigação e usa somente os dados já
exibidos na perspectiva temporal.
Quando há mais de um tipo de resultado, o filtro permite separar
registros descritivos, experimentos originais e resultados externos
declarados. Um caderno pode guardar um registro descritivo e um
experimento. A classificação do experimento acompanha o relatório
estruturado salvo pelo roteiro, inclusive quando a edição histórica
está fora do catálogo atual. A classificação de experimentos conduzidos
por texto usa a finalidade da edição efetivamente registrada quando
a edição pode ser conferida. Uma anotação livre continua descritiva.
A cronologia recebe o tipo e as edições disponíveis. O relatório
detalhado permanece no caderno e na exportação privada.

As características com vínculos nos relatórios abrem seu dossiê
no Atlas. Os links do relatório para o Atlas e o Histórico oferecem
retorno à mesma área com foco no título. A área consultada pode ser
diferente do foco de planejamento salvo. A partir do nível Advanced,
a proveniência distingue registros descritivos, experimentos e resultados
externos declarados. O filtro muda os vínculos exibidos sem mudar a
cobertura do relatório. Os relatórios mostram separadamente progresso,
cobertura descritiva e proveniência. A confiabilidade e validade
de escores dependem de revisão científica e dos dados apropriados.
O HPCL mostra intervalos em simulação e o ASIE demonstra ganho de
informação apenas quando há parâmetros conhecidos.

## Classificação de instrumentos candidatos

Um dossiê SIRE pode registrar a classificação em
`assessment_planning`. O contrato recebe `minimum_level`,
`estimated_minutes`, `construct_ids`, `method` e `source`. O nível
vai de 1 a 5, o tempo estimado é positivo e os identificadores
apontam para características ativas do Atlas. Os métodos de
instrumento são autorrelato, desempenho, observação estruturada
e entrevista. A fonte HTTPS vincula a classificação à revisão.

O relatório Ultra exibe a classificação e a decisão do SIRE.
Uma classificação documentada continua sujeita à revisão de
edição, evidência psicométrica, licenças e exigências regulatórias.
A aplicação permanece bloqueada no HMAA. O TPAE registra o
andamento da tradução em pasta privada e não transfere os textos
para o relatório. [SIRE](sire.md) · [TPAE](tpae.md)


## Fuso, duração e cobertura

O orçamento diário aceita um fuso IANA escolhido pelo participante.
O servidor usa a regra do fuso no instante da abertura da atividade,
incluindo horário de verão. O deslocamento salvo é preservado e
volta a valer se o nome IANA for removido. Para configurações antigas
sem fuso IANA, o deslocamento fixo continua em vigor. A interface
aceita UTC−12:00 a UTC+14:00 em passos de 15 minutos. A escolha do
fuso altera a atribuição dos registros aos dias de orçamento,
sem modificar seus horários de abertura. A sessão reserva a duração estimada
quando uma atividade começa. Ao concluir, o participante pode
informar minutos realizados. Esse valor substitui a reserva
no orçamento. Atividades sem declaração mantêm a estimativa.
A comparação entre estimado e realizado usa somente as
atividades que têm ambas as durações.

A cobertura por macrodomínio é filtrável pelo nível efetivo.
Cada linha conta características com vínculos vigentes e
evidências separadamente. Sobreposição entre macrodomínios
pode contar a mesma característica em linhas diferentes.
O tamanho dessa cobertura não estabelece precisão de medida.

O modo transcontextual procura nova observação da mesma
característica, pelo mesmo método e em contexto diferente.
O multimétodo procura nova observação da mesma característica
e contexto por outra fonte admitida, como diário e observação
digital. Os vínculos permanecem separados, e cada um conserva
sua proveniência. Um vínculo já usado nessa investigação
não é sugerido novamente para um contraste. Não há combinação
de medidas ou atribuição de efeitos a partir desses registros.

## Preferências de precisão

A configuração permite registrar uma meta futura de erro-padrão na
escala latente padronizada (0,1 a 1,0) e um limite desejado de 1 a 300
questões. São preferências opcionais, independentes do nível e da
temporalidade. Os cinco níveis e a composição descritiva preservam
as regras vigentes. Sem banco calibrado e autorizado, o servidor
expõe a indisponibilidade dos critérios psicométricos e mantém o ganho
individual indeterminado. Tempo, esforço, fadiga, reutilização e decisão
do participante continuam valendo para a investigação real.

Os simuladores do ASIE e do HPCL permitem distinguir o limite de itens,
a cobertura por grupo e uma meta de desvio-padrão posterior por eixo.
Esse desvio-padrão depende do modelo e do prior. O erro-padrão de
medição é uma quantidade distinta. A interface guarda a meta futura
de erro-padrão sem aplicá-la ao ensaio ou às observações pessoais.


## Protocolos originais por área

O planejamento 1.5 incorpora cinco protocolos locais na configuração
de foco. Orçamento, seleção de método, consentimento, recusa e
configuração de profundidade também se aplicam. A atividade pode
começar antes do primeiro registro. Nos protocolos que exigem
observação, a conclusão continua condicionada à vinculação vigente
no Atlas. O planejamento de novas observações comparáveis conserva
a verificação de método, contexto e intervalo programado.

| Profundidade mínima | Subdomínio | Protocolo e destino |
| --- | --- | --- |
| Essential | Diário de episódios (ATUS) | Registro de um episódio e de uma pergunta no diário. |
| Standard | Ambiente físico (CIF) | Descrição de luz ou som no local de uma atividade e vínculo no Atlas. |
| Advanced | Interação interpessoal (CIF) | Entrevista de autorreflexão sobre situação, observação e explicação alternativa. |
| Deep | Organização de tarefas (CIF) | Comparação descritiva de duas ordens de ações seguras, com registro de duração e inversão da ordem. |
| Ultra | Apoio e relacionamentos (CIF) | Revisão de registros de apoio em dois contextos, com fontes, lacunas e discordâncias. |

Os protocolos registram episódios, métodos e proveniência. As medidas
dos protocolos seguem descritivas. O ganho esperado de informação
individual e a precisão psicométrica continuam indisponíveis sem
estudo de medição aplicável e autorização.

## Biblioteca de 30 protocolos originais

A composição 1.6 oferece seis protocolos em cada profundidade mínima,
além das atividades gerais já existentes. Os 25 novos protocolos
cobrem autorreflexão, entrevistas, momentos de rotina e aprendizagem,
narrativa, registro prospectivo de decisões, criatividade,
observações contextuais e experimentos descritivos. Cada ficha traz
finalidade, instruções, duração e esforço estimados, método, condições
de conclusão, limitação, consentimento e vínculo no Atlas.

Abra a biblioteca em Avaliações modulares e selecione o nível mínimo.
Use o foco da ficha na configuração e salve. O servidor aplica a
profundidade do escopo, os métodos selecionados, o orçamento, a
fadiga e as recusas. Para os 25 novos protocolos, a conclusão exige
um vínculo vigente do caderno no indicador especificado. Os cinco
protocolos existentes mantêm suas condições de conclusão.
A janela de reutilização é operacional. O teste confirma que
outro indicador no mesmo escopo não conclui o protocolo e remover
o vínculo invalida o reaproveitamento.

Algumas fichas orientam comparar mais de uma ocasião, versão ou
contexto. Essa parte fica no caderno, declarada pelo participante.
O recibo automático verifica um vínculo por conclusão. A regra
longitudinal do HMAA continua exigindo nova observação e o intervalo
configurado. A comparação multimétodo requer método elegível e
comparável. Como os novos protocolos exigem caderno, o motor não
substitui essa evidência por uma fonte digital.

## Execução guiada e resultados descritivos

Os 30 protocolos existentes foram revisados pela forma de execução.
Dezessete possuem um roteiro privado de três etapas nos cinco
níveis. Os outros 13 registram na biblioteca por que seu desenho
requer uma atividade fora do formulário, como repetição em datas
diferentes, avaliação das condições físicas ou um método externo.
Cada roteiro explicita o que observar, a duração, o contexto,
os critérios de conclusão, o consentimento e as limitações.
Enunciados originais não trazem normas, escores ou diagnóstico.

| Nível | Guiados | Registro externo |
| --- | ---: | ---: |
| Essential | 5 | 1 |
| Standard | 5 | 1 |
| Advanced | 4 | 2 |
| Deep | 1 | 5 |
| Ultra | 2 | 4 |

Escolha o nível e o foco, salve a configuração e inicie uma atividade
elegível. No roteiro, declare o contexto, preencha as etapas e
escolha **Salvar rascunho**. É possível fechar o navegador e retomar
depois. A conclusão usa as respostas salvas após confirmação de
consentimento e revalida condições de contexto, temporalidade e
reutilização. Ela cria simultaneamente um registro no diário e um
vínculo inconclusivo ao indicador no Atlas. Para ler o texto, abra
o histórico do diário. Para consultar contexto, método e
proveniência, abra o indicador no Atlas.

A pausa preserva o rascunho. A interrupção, a revogação e a exclusão
descartam respostas ainda em rascunho. O participante continua
podendo exportar ou excluir registros concluídos. A conclusão
remove a cópia do rascunho. Os dados locais continuam sujeitos à
política de cópias de segurança. As atividades conduzidas fora
do roteiro preservam o fluxo de registro e vínculo manual.

Os experimentos de atenção e memória requerem controle de
estímulos, ordem, intervalos, familiaridade e acessibilidade.
A biblioteca conserva os protocolos de comparação e os
observáveis existentes. As respostas livres dos roteiros não
fornecem latência, desempenho cognitivo normativo ou evidência de
efeito causal. A coleta controlada desses resultados permanece
fora desta revisão.

## Tarefas visuais de escolha e memória na versão 1.8.0

O participante escolhe o foco de atenção ou retenção visuoespacial,
aceita o registro e declara o contexto e a classe do dispositivo.
A tarefa de escolha usa oito sinais de lado aleatório e prazo de
resposta de dois segundos. A tarefa de memória usa quatro sequências
de três posições distintas em uma grade original de 3 × 3. Cada
posição é apresentada por 650 ms programados. As tarefas usam
botões e permitem respostas por teclado. A apresentação continua
sendo visual, com opção de recusa.

A atividade registra resultados por tentativa, duração observada,
método de entrada, contexto, dispositivo declarado e interrupções.
A escolha separa acertos, omissões, acionamentos antes de 100 ms e
quadros acima de 50 ms. A mediana descritiva usa acertos a partir de
100 ms em quadros de até 50 ms. Um marcador de quadro aproxima o
instante usado pelo software. O relatório preserva a diferença
em relação ao início físico do estímulo e ao atraso de entrada.
Na memória, o resultado separa posições na ordem apresentada e
posições recuperadas fora da ordem. Os limites são definições
operacionais do protótipo, sem normas psicométricas.

A perda de visibilidade ou foco interrompe a tentativa em curso.
O participante pode salvar as tentativas completas e retomar após
reabrir o navegador. O rascunho cifrado usa a estrutura introduzida
na migração 0011, com validação no servidor da forma, consentimento
e contexto. A conclusão exige completar o desenho da tarefa.
O servidor calcula o resumo, grava o registro privado e cria o
vínculo inconclusivo ao indicador principal do Atlas. Comparações
transcontextuais, longitudinais ou entre métodos ficam bloqueadas
para essas tarefas até que exista um desenho apropriado. Revogação
remove o rascunho. Excluir o registro concluído retrai sua evidência
e impede a reutilização. Na exportação 1.13.0, o resultado conserva
a estrutura experimental.

A biblioteca tem 32 protocolos. Os 30 da edição anterior,
incluindo os 17 guiados, continuam disponíveis. A próxima
expansão para 50 depende de tarefas originais distintas, de
controle de fadiga e ordem, e de verificação da comparabilidade.
Atenção e tempo de reação e retenção visuoespacial iniciam o
programa. Memória de trabalho com manipulação, aprendizagem e
retenção em mais de um momento, decisão e metacognição com
estímulos controlados permanecem propostas. Criatividade,
autorreflexão e identidade narrativa já usam os roteiros
descritivos correspondentes.

### Auditoria das 13 execuções externas preservadas

| Atividade | Condição que permanece fora do roteiro de tela |
| --- | --- |
| Descrever um episódio e uma pergunta | A autorreflexão livre permanece disponível como atividade de entrada sem obrigar um vínculo. |
| Registrar luz ou som em uma atividade | O acompanhamento é feito no ambiente e permite relacionar luz ou som, conforme a ocorrência. |
| Responder a uma entrevista de autorreflexão | A entrevista de entrada permanece aberta e admite omissões sem obrigar um vínculo. |
| Comparar duas ordens de execução | A duração pertence ao ambiente da execução e às repetições registradas no caderno. |
| Revisar evidências de apoio em dois contextos | O protocolo exige consulta a fontes em dois contextos e permanece ligado à revisão no Atlas. |
| Comparar dois modos usados para explicar uma tarefa | As duas produções precisam ser feitas ou comparadas em seus meios originais. |
| Alternar locais para uma leitura simples | A execução envolve locais físicos e uma segunda ocasião. Conserve a comparabilidade do material. |
| Revisar a mesma ideia em duas ocasiões | O protocolo depende de dois artefatos em datas distintas. Preservar os dois exemplares originais. |
| Registrar a mesma prática em mais de um dia | Um registro de uma única data não substitui duas ocasiões comparáveis. Usar o fluxo de acompanhamento longitudinal. |
| Acompanhar o apoio em papéis diferentes | O método requer duas observações em contextos diferentes e a manutenção de medidas separadas. |
| Auditar previsões incompletas e registradas | A auditoria depende do conjunto de previsões existente, incluindo as pendentes e as suas datas. |
| Auditar comparabilidade entre rotinas | Requer registros de dois contextos e verificação documental de comparabilidade. |
| Auditar mudanças nas razões declaradas | Requer três ocasiões e registro de ausências para evitar reconstrução retrospectiva. |

A medição exploratória em Linux usou 25.000 leituras do relógio e
120 intervalos entre quadros em cada navegador automatizado.
Chromium desktop apresentou menor incremento positivo observado
de 0,1 ms e mediana de quadro de 16,7 ms. WebKit com perfil
iPhone apresentou incremento de 1 ms, mediana de 16 ms e um
intervalo acima de 50 ms. Este ensaio mede o ambiente de software.
O atraso da tela e da entrada em MacBook e iPhone físicos precisa
de verificação externa para comparações temporais.
[W3C High Resolution Time](https://www.w3.org/TR/hr-time-3/)

## Preparação pela biblioteca e progresso

O HMAA 1.9.0 aceita uma atividade original preferida no recorte do plano. A priorização ocorre depois das verificações vigentes e antes da seleção sob orçamento. Escolher a ficha na biblioteca prepara o foco, que só passa a valer após salvar a configuração. As conclusões da visão geral são contadas sob o consentimento atual, separadamente da cobertura por vínculos e da duração declarada. [Jornada e auditoria](auditoria-previa-alpha.md)

Na revisão 1.10.0, o nível Advanced ganhou um roteiro de comparação de
estratégias em dois cenários com o mesmo trecho e propósitos distintos,
referenciado a Schraw e Moshman (1995). O nível Standard ganhou um roteiro
de registro de demandas concorrentes no estudo, referenciado a Flake (2012).
O primeiro preserva as justificativas e as condições declaradas de escolha.
O segundo mantém separados a previsão, o relato situado e o esforço atribuído.
Os dois usam consentimentos próprios e remetem aos indicadores vigentes do
Atlas. O uso é descritivo e nenhuma tarefa produz escore psicométrico.

O HMAA 1.11.0 inclui no nível Advanced um roteiro de aprofundamento
após o primeiro contato com um tema, com referência à classificação VIA
de 2004. A atividade registra data ou ordem aproximada, oportunidade
concreta, ação posterior, recusa e motivo declarado. Ela tem consentimento
próprio e separa ação voluntária, exigida, mista e incerta. O relato descreve
uma ocasião e não sustenta escores ou características estáveis.

O HMAA 1.12.0 inclui no nível Advanced uma comparação de dois casos
fictícios equivalentes com fonte VIA (2004). A ordem, o critério, as
escolhas e a comparabilidade percebida ficam explícitos. No nível
Standard, uma atividade com referência a Averill (1999) registra a
novidade emocional declarada, a referência pessoal e sua eventual
ausência. Intensidade e aprendizagem têm observações próprias. Os dois
roteiros usam consentimento independente e dispensam pontuação psicológica.

A tarefa de integração de regiões visuais do HMAA 1.13.0 usa 16 figuras
autorais em grades de seis por seis. As regiões aparecem em dois quadros
de 650 ms, sucessivamente ou juntas, com posição temporal balanceada.
Cada região fica visível em um único quadro. A resposta abre depois de
500 ms e tem janela de quatro segundos. A continuidade do material depende do
alinhamento dos extremos. Dentro de cada condição, uma região isolada
pode integrar tanto figuras contínuas quanto separadas. A sequência também
demanda memória breve. As figuras são distintas e a ordem é fixa.
Quatro alternativas combinam duas variantes de cada região. Uma região
sozinha deixa duas opções compatíveis. O registro guarda a figura escolhida,
omissões, confiança, interrupções e tempo
de software. O vínculo CHC PI rev. 1 usa McGrew (2014).

O HMAA 1.14.0 reúne cinco roteiros guiados em macrodomínios distintos.
Eles descrevem uma consequência antecipada antes da ação, afeto em uma
ocasião de apreciação, adiamento de uma divergência, percepção sensorial
espontânea e interpretação de um indício em jogo fictício. Cada roteiro
tem consentimento e vínculo próprios. O contexto, a procedência temporal,
a ausência de informação e a recusa são registráveis sem atribuir escores.

O HMAA 1.15.0 inclui quatro roteiros de transições de vida, imaginação,
experiência estética e humor. Eles descrevem a valência de um aspecto
com datas próprias, alternativas sob regras fixas, interpretação
ancorada em um elemento percebido e releitura humorada relatada. Cada
atividade tem um consentimento e uma ligação próprios com o Atlas.
As transições conservam sua classificação como contexto.

O HMAA 1.16.0 inclui cinco roteiros de autorreflexão sobre emoções
epistêmicas, cada um com consentimento, registro e vínculo próprios.
Surpresa, confusão e frustração diante de impasse estão no nível Advanced.
Curiosidade antes da resposta e deleite pelo esclarecimento percebido estão
no Standard. Os roteiros separam expectativa prévia, contradição percebida,
tentativa de esclarecimento e reação relatada conforme a janela aplicável.
Preserve indicação de origem comum quando vários registros vierem da mesma
ocasião. As atividades descrevem relatos situados e preservam a possibilidade
de recusa, omissão e exclusão. [Pekrun (2024)](https://doi.org/10.1007/s10648-024-09909-7)

O HMAA 1.17.0 oferece seis roteiros com vínculos distintos. Em Advanced,
o planejamento cognitivo é registrado antes da tarefa e a avaliação do
produto e do processo depois dela. Um cenário fictício registra a impressão
sobre como uma fonte comunicou uma correção. Em Standard, os roteiros
situam a reciprocidade percebida, observam a resposta própria a divergência
e registram a disposição de contribuir ligada à pertença a um grupo.
A procedência permanece comum quando dois registros vêm da mesma ocasião.
O participante pode indicar ausência, incerteza ou recusa em cada roteiro.

O HMAA 1.18.0 acrescenta um experimento de atribuição de fonte. A série
autoral apresenta dois itens marcados com fontes fictícias distintas e
reexibe um deles sem a marca. As 16 tentativas cruzam fonte, posição
de exposição e material, com duas ocorrências por célula em posições
com média 8,5. O servidor confere a fonte a partir da exposição
catalogada. Os materiais também balanceiam o comprimento e a última
letra das palavras, assim como a posição dos glifos e suas repetições.
Respostas, erros, omissões e confiança opcional integram
um registro cifrado vinculado à edição. As marcas temporais descrevem
eventos do navegador. O roteiro guiado de recordação espontânea mantém
seu próprio vínculo no Atlas. [Johnson, Hashtroudi e Lindsay (1993)](https://doi.org/10.1037/0033-2909.114.1.3)

O HMAA 1.19.0 inclui uma atividade Advanced de busca de contorno. A
referência fica visível à mesma escala e orientação da malha. A pessoa
indica se os cinco segmentos aparecem juntos em alguma posição. As 16
malhas autorais cruzam presença, densidade de 18 ou 24 segmentos e dois
contornos. Cada condição ocorre em duas posições de média 8,5. O servidor
enumera as translações e o teste do catálogo verifica a ausência de
quase-alvo adicional em malhas positivas e um único quase-alvo de quatro
segmentos em cada negativa. Respostas, erros, omissões, confiança opcional
e marcas do navegador compõem o registro descritivo cifrado. A ordem é
fixa e visão, estratégia, tamanho da tela e familiaridade podem afetar o
desempenho. A atividade não estima capacidade visual geral nem latência
física. [McGrew (2014), p. 37](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

O HMAA 1.20.0 oferece oito roteiros de reflexão sobre motivos de escolha.
No Essential, eles tratam de incômodo previsto, regra explícita,
prazer sensorial antecipado e razão ambiental. No Standard, tratam de
explicação própria, compromisso assumido, bem-estar de alguém próximo
e continuidade de uma prática aprendida. Cada roteiro distingue
anotação anterior, menção na resposta inicial e resposta à pergunta
focal. A interface mostra as perguntas desde o início. A distinção
temporal é declarada pelo participante, que pode indicá-la como
indeterminada. As instruções pedem que motivo, escolha e desfecho sejam
distinguidos no texto e que a origem comum seja explicitada quando
pertinente. Cada etapa aceita respostas como “sem informação”, “não se
aplica” ou “prefiro não responder”. Os relatos descrevem escolhas
situadas e cenários fictícios. [Schwartz et al. (2012)](https://doi.org/10.1037/a0029393)

Os relatórios Deep e Ultra exibem o contexto de cada vínculo autorizado.
Quando a atividade tem roteiro registrado, mostram também a edição da
atividade e a versão do roteiro gravadas no momento do registro. A
cronologia do Atlas apresenta os mesmos metadados. Para anotações
manuais, fontes digitais e outros registros sem roteiro gravado,
aparece a indicação de que as edições do protocolo estão indisponíveis.
Comparações longitudinais continuam sujeitas à adequação do método, da
janela, do contexto e das edições.

O HMAA 1.21.0 acrescenta nove roteiros originais entre Essential e
Advanced. Eles distinguem avaliação da ação, aprovação esperada e
pressão percebida. Outras atividades registram meta assumida, passo
planejado, execução em uma janela posterior, motivo para parar uma
busca, escolha de verificação e papel da espera anunciada. As perguntas
ficam visíveis na mesma tela. O participante declara se a informação
foi registrada antes, durante, reconstruída depois ou imaginada, e
identifica origem comum quando pertinente. Cenários fictícios,
recordações e ações relatadas mantêm suas procedências. [Ajzen (1991)](https://doi.org/10.1016/0749-5978%2891%2990020-T) · [Gollwitzer (1999)](https://doi.org/10.1037/0003-066X.54.7.493) · [Little (1983)](https://doi.org/10.1177/0013916583153002) · [Simon (1955)](https://doi.org/10.2307/1884852) · [Kunda (1990)](https://doi.org/10.1037/0033-2909.108.3.480) · [RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

O HMAA 1.22.0 acrescenta em Advanced a atividade de transformação de
grades. O participante julga o resultado de giro e espelho na ordem
indicada. As duas grades permanecem visíveis na mesma escala, sem quadros
intermediários. As 16 tentativas cruzam ordem, presença do resultado
correto e densidade. A proposta incorreta corresponde à ordem invertida.
O servidor deriva a resposta por geometria e separa erro e omissão. A
conferência inclui margens por posição e distância aos resultados de
aplicar cada operação isoladamente. As escolhas descrevem o material
e a execução. A atividade admite estratégias diferentes e o tempo é
registrado pelo navegador. [McGrew (2014), p. 36](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

No acompanhamento longitudinal de roteiros descritivos originais, o
HMAA usa como âncora ou retorno um registro ativo da mesma atividade,
da edição vigente e da mesma versão de roteiro gravada. Mantém filtros
de revisão, consentimento, contexto e cadência. Registros avulsos, de outra
atividade ou de edição anterior permanecem no histórico. Na ausência de
uma âncora compatível, uma execução atual pode iniciar nova linha de base.
Com uma âncora vigente, a pessoa pode colher um novo registro após o
intervalo, quando houver condição de comparar datas e contexto. Esse
critério se limita à compatibilidade operacional de uma série descritiva.

O HMAA 1.23.0 acrescenta oito roteiros descritivos em Essential, Standard
e Advanced. Três situam uma pergunta explicativa, a releitura de um
trecho e a conferência de um resumo com sua referência. Três distinguem
interesse pela tarefa criativa, uso de um recurso do domínio e
disponibilidade de uma oportunidade de exploração. Os dois roteiros de
estudo restantes separam esforço percebido e experiência avaliada como
custo. Cada roteiro guarda sua atividade, edição, consentimento e
indicador. As perguntas aparecem juntas e a ordem da anotação é
declarada. O participante pode registrar ausência, informação
indisponível ou recusa em uma resposta. Os registros podem compartilhar
uma origem e descrevem episódios, recursos e percepções situados.
[Dunlosky et al. (2013)](https://doi.org/10.1177/1529100612453266) · [Amabile (2012)](https://www.hbs.edu/ris/Publication%20Files/12-096.pdf) · [Flake (2012)](https://commons.lib.jmu.edu/master201019/208/)

O HMAA 1.24.0 acrescenta em Advanced o rastreamento de trajetos em
16 malhas autorais de quatro linhas. Um pequeno intervalo no traço
indica a passagem inferior. As opções A e B ficam na mesma malha que o
marcador de início. O desenho cruza direção, faixa inicial e final
correto. O servidor acompanha as trocas de faixa registradas para
conferir a chave. A análise geométrica confere equilíbrio por posição,
ordem, cruzamentos da linha consultada e passagens superiores. O relato
descreve as escolhas naquela apresentação e utiliza tempos do aplicativo.
Visão, estratégia e condições de apresentação podem influenciar a tarefa.
[McGrew (2014), p. 37](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

O HMAA 1.25.0 acrescenta 12 roteiros descritivos de Essential a Advanced.
Eles situam julgamentos sobre equipes fictícias, afabilidade, semelhanças
percebidas, satisfação de pertencer, autodescrições e reexame de um
compromisso. Outros registram ajuste de rotina, imagem desejada,
associações escritas, uma observação que poderia distinguir duas
explicações, conferência de um aviso próprio e novidade como motivo
declarado. As perguntas do roteiro aparecem juntas. Ordem, duração
quando aplicável e origem são declaradas. No roteiro de associações,
o relógio é da pessoa. A observação proposta para o papel em movimento
fica no cenário imaginado. Cada atividade usa consentimento e edição
próprios e preserva ausência ou recusa declarada.

O HMAA 1.26.0 acrescenta em Advanced 16 casos autorais de
comparação de proporções. As opções equilibram lado correto,
magnitude, proximidade dos números brutos e direção da taxa
distratora. O servidor confere a igualdade com produtos inteiros.
A interface confirma a escolha antes de oferecer confiança e um
registro opcional do procedimento. O relatório separa omissão,
escolha incorreta, comparação bruta declarada, discrepância nos
produtos anotados e procedimento indeterminado. Uma interrupção
após a escolha preserva a resposta e registra a interrupção.
O tempo cobre a escolha na interface. Leitura, escolarização,
estratégia e a própria pergunta sobre procedimento podem influir.
[McGrew (2014)](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

O HMAA 1.27.0 acrescenta cinco roteiros sobre interesse situacional.
Dois situam o surgimento do interesse pelo conteúdo e sua
continuidade dentro do mesmo contato. Três registram opção
disponível e escolha feita, oportunidade de manuseio e ação, e
ligação percebida com uma experiência anterior. A pessoa indica a
origem e a janela do relato. A disponibilidade e o uso podem
coexistir com falta de interesse. Cada roteiro aceita recusa ou
ausência e preserva seu consentimento e sua edição.
[Renninger, Bachrach e Hidi (2019)](https://doi.org/10.1016/j.lcsi.2018.11.007)

O HMAA 1.28.0 inclui 18 casos autorais de informação disponível
para uma personagem. Cada conjunto preserva o mesmo aviso inicial
e o mesmo local atualizado nas três condições. O caso informa
se a personagem leu a atualização, recebeu apenas a informação
anterior ou teve acesso indeterminado. A ordem das três opções
varia em cada condição. A chave no servidor expressa apenas
compatibilidade com as premissas da cena.

As contagens por condição registram respostas compatíveis,
outras escolhas, informação insuficiente, recusa voluntária e
omissão após o tempo. Informação insuficiente pode também ser
uma resposta compatível. Confiança e justificativa categórica
têm campos próprios e são opcionais. O rascunho mantém a escolha
quando a justificativa for interrompida. A leitura, a compreensão
e as condições de exibição influenciam essas observações. A coleta
segue o consentimento, a exportação e a exclusão do HMAA.

## Classificação de cartões com intenção adiada

O HMAA 1.29.0 oferece uma tarefa original Advanced que complementa o roteiro
`Distinguir lembrar e executar`. A série usa doze cartões com moldura
contínua ou tracejada. Há quatro ocasiões com a pista combinada, quatro com
um distrator de forma próxima e quatro com outros símbolos. Em cada condição,
cada moldura aparece duas vezes, com posição média 6,5 na série.

A classificação e a marca são registradas separadamente, com a posição e o
relógio de software. No contrato interno reaproveitado, `signal_present` é a
chave da classificação da moldura contínua. A condição de pista é derivada do
símbolo naquela posição no catálogo. A primeira resposta de cada tipo
permanece registrada até o fim da janela. Pular ou interromper preserva os
eventos observados e deixa explícito que a oportunidade foi parcial. O Atlas
liga a execução ao indicador `hirs30-evento-execucao` com a edição e o contexto.

As condições têm a mesma posição média na série. As frequências de transição
entre condições variam. Pular ou interromper os primeiros cartões altera o
intervalo efetivo antes da primeira pista. A disponibilidade do botão, as
reapresentações, a ordem fixa, a atenção à pista e diferenças entre
dispositivos limitam a interpretação. Uma janela
sem marca não permite identificar se a pessoa percebeu a pista ou lembrou
da intenção. As marcas do navegador não medem a apresentação física.
A fonte fundamenta a noção de intenção adiada. Os cartões, a cronologia
e a regra de marcação são autorais. [Einstein e McDaniel, 1990](https://doi.org/10.1037/0278-7393.16.4.717)

## Comparação de segmentos com marcas periféricas

O HMAA 1.30.0 inclui seis pares de segmentos, apresentados em quadros
neutros e com marcas periféricas. Ambos os segmentos de cada quadro usam
a mesma escala de desenho, contraste, alinhamento e largura de traço.
O servidor calcula a chave pelos comprimentos inteiros do catálogo.
O relatório separa respostas substantivas, indeterminações, recusas e
omissões por tempo, com contagens por condição e vínculo ao Atlas.

As geometrias se repetem entre as condições. A posição média dos tipos
de relação e a ordem das opções foram equilibradas no desenho. Ordem
fixa, hábito, visão e dispositivo podem influenciar o julgamento.
Nenhum efeito de enquadramento foi estabelecido empiricamente. O
relógio registra eventos de software. A fonte fundamenta o tema do
julgamento visual. Os quadros são originais do HIRS.
[McGrew, CHC Theory 101, 2014](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

## Reordenação de posições

O HMAA 1.31.0 utiliza a grade espacial existente e apresenta três
posições por tentativa. Após a exibição e um intervalo em branco,
a regra solicita a ordem direta ou inversa. As doze sequências
autorais equilibram o uso das células por regra. A chave é
derivada da sequência e da regra catalogadas.

O relatório separa posições exatas, elementos vistos fora da posição,
seleções fora do conjunto e omissões nas oportunidades completas.
Uma recusa ou interrupção preserva a seleção parcial sem imputar
erros às posições sem oportunidade. A regra pode ficar sem exposição.
A seleção e a janela observadas ficam no rascunho cifrado.

Ordem fixa, prática, familiaridade com a grade, leitura da regra,
estratégias de lembrança e o dispositivo podem influenciar os registros.
As contagens descrevem esta tarefa. O relógio do navegador registra
eventos de software. A fonte fundamenta a distinção entre reproduzir
uma sequência e aplicar uma regra a ela.
[McGrew, CHC Theory 101, 2014](https://static1.squarespace.com/static/65efc69cd39358495ac2dc24/t/690adfa707354e59318732b4/1762320295558/CHC%2BTheory%2B101.pdf)

## Roteiros originais de observação de decisões e ações

A família de observação justificada acrescenta três vinhetas autorais.
Uma registra uma recusa vinculada a um limite declarado antes da escolha.
Outra acompanha a correção depois que a ação concorrente começou e a
retomada do ato ligado ao objetivo. A terceira descreve uma resposta
interpessoal alterada depois que o motivo foi explicitado. O participante
registra o que se observa na cena e pode separar ausência, indeterminação
e omissão. Cada roteiro tem consentimento e vínculo com seu indicador.
Os registros descrevem a vinheta e os limites a partir dos quais ela pode
ser comparada a outra observação. [Família de roteiros](../catalog/hmaa-guide-family.json)

## Julgamento condicional em casos completos

O Atlas 0.115.0 liga um experimento autoral de navegador ao reconhecimento
de contraexemplo. São dois conjuntos fictícios, cada um com as quatro
combinações de presença ou ausência da condição e da consequência. O
servidor deriva a chave da condição presente com a consequência ausente
e confere sua correspondência com o estímulo. A interface registra a
classificação, omissões, confiança opcional e tempo de software. A
frequência de contraexemplos decorre da tabela lógica deste desenho.
A resposta constante “Não contradiz” coincide com a chave em seis dos
oito casos. A leitura, seus atalhos, a ordem fixa e o dispositivo
podem influenciar o registro. O relatório discrimina as quatro condições.
O relatório tem caráter descritivo, condicionado aos casos exibidos.
[Referência de curadoria](https://doi.org/10.1080/14640746808400161) · [Estímulos autorais](../catalog/hmaa-binary-stimuli.json)

## Registros de convivência, negociação e experiência estética

Três roteiros independentes ligam a família de observação justificada
aos indicadores já catalogados. A cena de convivência separa condição
anunciada, restrição e acesso desconhecido. A negociação fictícia
identifica mudanças oferecidas por cada papel e distingue proposta de
execução. O encontro com um texto autoral convida a registrar eventual
ação pretendida antes de iniciá-la, com a energização percebida em campo
separado. O consentimento, a origem e as possibilidades de omissão são
próprios de cada roteiro. [Família de roteiros](../catalog/hmaa-guide-family.json)
### Acompanhamento durante uma tarefa de aprendizagem

O nível Standard inclui um roteiro de anotação durante uma tarefa breve.
O participante registra um marco alcançado, o critério de comparação e
se a anotação veio da própria execução ou foi reconstruída depois. Uma
mudança posterior de estratégia tem campo separado. O roteiro pode
interromper a tarefa, e dois registros da mesma ocasião podem compartilhar
procedência. O Atlas associa a atividade ao indicador de progresso durante
a execução em Zimmerman, conforme a síntese de Panadero.

Os roteiros de Schraw e Moshman já registram estratégia e recursos antes
da tarefa, além da avaliação de produto e processo depois da tarefa. A
diferença de foco preserva as definições dos dois modelos no Atlas. Para
essas duas janelas, os roteiros existentes já oferecem a coleta prática.
Uma experiência de dificuldade ou familiaridade no modelo de Flavell,
por sua vez, pode ocorrer durante a tarefa sem comparação explícita com
um marco de avanço. A janela em comum não estabelece equivalência nem
transforma os relatos em evidências independentes.

[Panadero, 2017](https://doi.org/10.3389/fpsyg.2017.00422) ·
[Schraw e Moshman, 1995](https://doi.org/10.1007/BF02212307) ·
[Flavell, 1979](https://doi.org/10.1037/0003-066X.34.10.906)

### Registros sobre mudanças cotidianas

Três atividades originais usam distinções da taxonomia de eventos de
vida de Luhmann e colaboradores. O nível Standard oferece uma comparação
com experiências habituais que explicita o grupo de referência e
registra a previsibilidade separadamente. O nível Deep oferece roteiros
sobre a importância emocional de uma ocasião e sobre a continuidade ou
mudança de uma expectativa. O primeiro distingue importância, valência
e intensidade. O segundo guarda a origem de cada formulação, inclusive
quando a expectativa anterior é reconstruída no presente.

O participante pode escolher uma ocasião de baixo risco, pausar ou
dispensar informação. Relatos da mesma ocasião podem ter origem comum.
As atividades descrevem mudanças escolhidas e as interpretações do
participante. A pesquisa da fonte trata de eventos de vida marcantes e
de um questionário próprio, cuja aplicação e pontuação seguem fora
destes roteiros. [Resumo do estudo primário](https://pubmed.ncbi.nlm.nih.gov/32338939/)

### Comportamento e contexto na aprendizagem

Cinco roteiros originais usam indicadores candidatos da curadoria de
Pintrich. No Standard, a pessoa pode registrar a dedicação em duas
etapas, um pedido de ajuda durante a tarefa ou uma condição externa que
mudou. No Advanced, o roteiro separa uma mudança de tarefa considerada,
uma solicitação realizada e seu desfecho. No Deep, a avaliação de uma
condição do ambiente guarda o critério e o momento em que foi escolhido.

Os roteiros podem começar com atividades já escolhidas ou ocorridas e
indicam quando a lembrança substituiu uma anotação feita na ocasião.
Cada coleta tem consentimento específico, permite indicar omissão e
preserva a possibilidade de procedência compartilhada. O alcance das
conclusões permanece restrito ao registro da ocasião.
[Pintrich segundo Panadero, 2017](https://doi.org/10.3389/fpsyg.2017.00422)

### Observações de processos sociais

Sete roteiros autorais ligam indicadores de comunicação, cognição
social e vínculos a coletas voluntárias nos níveis Standard e
Advanced. As vinhetas separam desejo, emoção atribuída e ação
planejada. Duas outras distinguem aproximação ligada a contato
anterior e uma resposta a uma interrupção leve de contato.

Um roteiro descreve a intenção de sinalizar e a eventual ação
gestual em privado, com registro categórico e sem gravações.
Outro delimita a capacidade percebida em uma área por exemplos
de tarefas que a pessoa só descreve. Cada roteiro guarda a janela
e os limites de sua interpretação. Vinhetas com duas cenas
preservam a origem compartilhada. As definições vêm da taxonomia
RDoC. As coletas e instruções foram escritas para o HIRS.
[Processos sociais no RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

### Critérios de alocação entre duas pessoas

O Atlas 0.117.0 acrescenta um agrupamento em Cooperação e preserva
separados o resultado próprio, o resultado alheio, a soma dos dois,
a diferença entre eles e a vantagem a favor da própria pessoa. A
sobreposição com igualdade no juízo moral é candidata. A ficha de
alocação descreve a razão em uma decisão hipotética delimitada.

Cinco roteiros autorais no Standard e no Advanced apresentam planos
fictícios e pedem uma escolha ou uma declaração de indeterminação,
seguida da razão declarada. O roteiro de total varia a soma e mantém
constante a diferença absoluta. O roteiro de diferença mantém a soma
fixa e varia a diferença. Outro roteiro separa maior ganho próprio de
maior vantagem relativa. A mesma escolha pode servir a vários critérios.
O relato conserva consentimento específico e opção de omissão. A escala
Slider Measure, suas opções e suas regras de escore permanecem fora da
aplicação.
[Murphy, Ackermann e Handgraaf, 2011](https://doi.org/10.1017/S1930297500004204)

### Sentidos de mensagens e observação de ações

O Atlas 0.118.0 acrescenta exemplos comportamentais das unidades de
análise do RDoC. Três roteiros escritos oferecem interpretação de
brincadeira, comparação de leitura de uma mesma frase em dois
contextos e paráfrase de uma expressão metafórica. Os registros
guardam a pista citada e a possibilidade de incerteza ou omissão.
Uma leitura humorística e o divertimento pessoal ficam separados.
As duas leituras da mesma frase compartilham ocasião e ordem.

O lote também explicita fichas candidatas sobre ação observada,
região apontada a partir do olhar desenhado, imitação declarada e
correspondência de movimentos sem instrução de cópia. Os desenhos
para ação observada, imitação e correspondência ainda estão em
curadoria. Um relato de imitação exige distinção do registro direto
de movimentos. [Comunicação não facial](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/reception-of-non-facial-communication#behavior_217) ·
[Percepção de ações](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/action-perception#behavior_224)

O experimento original de pistas de direção registra escolhas manuais
em oito tentativas com olhos esquemáticos ou setas. Cada formato tem
duas ocorrências de cada lado. O relatório preserva resposta, confiança
facultativa, omissão e duração no navegador por formato. As formas
visuais e a ordem fixa limitam a comparação. Medir a trajetória ocular
ou o tempo físico exigiria equipamento e calibração próprios.

### Reconhecimento, retomada e ação diante de contratempos

O Standard e o Advanced recebem oito roteiros originais para
indicadores existentes de valores, enfrentamento e temperamento.
Cinco exemplificam reconhecimento de benefício, responsabilidade
pela própria correção, retomada efetiva, passo favorável já realizado
e reconhecimento de um critério de execução. Nas vinhetas, a pessoa
descreve o que está na cena e pode indicar informação insuficiente.

Os três demais roteiros separam ação direta diante de contratempo,
redução de tentativas e reação declarada após interrupção de um
objetivo. Os registros distinguem pausa, oportunidade, ação e
resultado. As atividades têm consentimento próprio, situações
cotidianas ou fictícias e opção de omissão. O uso do VIA, Brief
COPE ou ATQ permanece submetido à elegibilidade por edição.
[Classificação VIA](https://www.viacharacter.org/character-strengths) ·
[Brief COPE](https://pubmed.ncbi.nlm.nih.gov/16250744/) ·
[Descrição do ATQ](https://research.bowdoin.edu/rothbart-temperament-questionnaires/instrument-descriptions/the-adult-temperament-questionnaire/)

### Situação, atenção e percepção de necessidades

Seis roteiros voluntários do Standard usam indicadores já catalogados.
Três registram a expectativa antes de escolher uma situação, o ajuste de
uma condição externa enquanto a atividade ocorre e os focos de atenção
declarados no mesmo episódio. Escolha, intenção, tentativa e mudança
observada ficam em campos distintos. A ordem lembrada e o possível uso
do mesmo episódio em outros registros precisam ser considerados na revisão.

Os demais distinguem condições de escolha e pressão percebida, demanda
e avaliação de falha, e interação observada e exclusão percebida. Aceitam
ausência, ambiguidade ou omissão. São descrições de ocasião, sem itens
da BPNSFS, pontuação psicométrica ou atribuição de causas.
[Modelo processual de Gross](https://doi.org/10.1037/1089-2680.2.3.271) ·
[Distinções conceituais da BPNSFS](https://selfdeterminationtheory.org/basic-psychological-need-satisfaction-and-frustration-scale/)

### Ocasiões de escolha e iniciativa

O catálogo HMAA 1.32.0 reúne as adições desta consolidação e preserva a
edição de cada atividade já publicada. Seis novos roteiros do Standard
documentam a ajuda hipotética com uma etapa adicional, a apreciação
de uma propriedade de arte ou natureza, a iniciativa numa conversa,
a escolha diante de um sinal de prestígio, a localização de itens num
arranjo próprio e a consequência considerada antes de reservar um horário.

As três cenas fictícias registram escolhas declaradas. A ficha de horário
fica visível durante a reflexão e seu uso é autorrelatado. As outras três
atividades registram experiências voluntárias com condições da ocasião.
Os roteiros não reproduzem itens nem autorizam aplicar o HEXACO.
[Descrições das facetas HEXACO](https://hexaco.org/scaledescriptions)

### Registros e explicações propostas em cenas escritas

Uma tarefa original do Advanced usa oito frases fictícias. Em leitura
e lembrança há duas frases de registro e duas explicações propostas. As
quatro combinações compartilham a mesma posição média na sequência fixa.
A chave registra o papel previsto de cada frase no desenho. O retorno
descritivo conserva respostas, omissões, confiança opcional, interrupções
e duração de software por contexto. Os indícios da própria formulação
podem facilitar as escolhas. O desenho não estima capacidade geral nem
demonstra causalidade.
[Schraw e Moshman, teorias metacognitivas](https://doi.org/10.1007/BF02212307)

### Motivação e afeto em momentos da aprendizagem

Nove roteiros do Standard registram aspectos desta área de Pintrich.
Antes do estudo, a pessoa pode descrever seu critério de meta, a
expectativa de realizar uma ação, a facilidade esperada de aprender,
a relevância e o estímulo que despertou interesse. Durante a tarefa,
pode separar a disposição do afeto e registrar a finalidade e a
execução de um ajuste. Depois da tarefa, pode descrever a reação afetiva
e as explicações que considera para o desfecho.

Cada roteiro tem consentimento próprio e distingue a anotação feita
na ocasião de sua reconstrução quando pertinente. Registros da mesma
ocasião podem ter procedência comum. A comparabilidade longitudinal,
a eficácia das estratégias e a validade psicométrica permanecem
questões empíricas.
[Pintrich segundo Panadero, 2017](https://doi.org/10.3389/fpsyg.2017.00422)

### Autodescrição, comparação e vínculo

Sete roteiros acrescentam registros sobre a formulação de crenças
sobre si, sua descrição em duas datas, as referências usadas na
comparação de habilidades e opiniões, o foco interno, a percepção
contextual de uma dificuldade leve e o vínculo em um relato
autobiográfico. O roteiro com duas datas pede a procedência de cada
formulação e permite suspender o cotejo por diferença de contexto
ou falta de registros.

Os roteiros de comparação distinguem a informação percebida no
referente, as condições e a interpretação própria. A participação
é voluntária e a redação evita identificar outras pessoas. As
observações permanecem situadas, com consentimento próprio e sem
pontuação psicométrica.
[Campbell et al.](https://doi.org/10.1037/0022-3514.70.1.141) ·
[Festinger](https://doi.org/10.1177/001872675400700202) ·
[Fenigstein et al.](https://doi.org/10.1037/h0076760) ·
[Neff](https://doi.org/10.1080/15298860309032) ·
[McAdams e McLean](https://doi.org/10.1177/0963721413475622)

### Comparação de padrões e detecção com distrator

Duas tarefas originais do Advanced usam oito tentativas cada e
reutilizam o fluxo binário. Na primeira, duas linhas aparecem juntas
com três ou quatro símbolos em cada uma. As respostas registram
igualdade na ordem apresentada. Os pares diferentes mudam um único
símbolo.

Na segunda, o conjunto sempre contém seis símbolos. Quatro bases
aparecem com e sem a substituição de um círculo por uma estrela.
Presença do triângulo e presença da estrela têm duas observações
por combinação, com posição média igual na sequência fixa. A instrução
identifica a estrela como irrelevante para a resposta.

As tarefas registram respostas, omissões, confiança facultativa,
interrupções e tempo de software. Forma, familiaridade, repetição da
base, dispositivo e entrada limitam as comparações. Os vínculos ao
codebook CHC documentam operacionalizações candidatas. Velocidade
perceptiva e controle geral da atenção continuam indeterminados.
[Indicadores e revisão no Atlas](../catalog/ontology.json)

### Planos, desfechos e condições da execução

O catálogo 1.33.0 inclui cinco roteiros próprios que ligam o Standard
e o Deep a indicadores
propostos no recorte da BCTO. É possível descrever os detalhes
de um plano existente, a execução em comparação com uma meta,
um desfecho observado, um apoio combinado ou uma janela reservada
e suas interrupções.

O cotejo pede unidades e janelas compatíveis e admite abstenção
quando faltarem condições ou registros. Cada roteiro conserva
consentimento próprio, procedência temporal e possibilidade de
omissão. As atividades descrevem episódios voluntários e preservam
a ausência de evidência de eficácia ou de precisão psicométrica.
[Curadoria e licença da BCTO](revisao-ontologia.md#técnicas-de-mudança-comportamental-na-bcto)

### Critérios de meta, participação e aprovação esperada

Quatro roteiros do Standard, Advanced e Deep complementam o recorte
do BCIO. A pessoa pode registrar uma meta que ficou em segundo plano,
formular um critério observável de conclusão, distinguir contribuições
à formulação de uma meta conjunta ou descrever a expectativa de
aprovação em uma decisão de baixo risco.

Os roteiros permitem indicar falta de informação, separar o relato
contemporâneo de sua reconstrução e preservar a descrição própria
sem identificar terceiros. Expectativa e motivo são declarações da
pessoa. Uso, desempenho, mudança de comportamento e concordância
precisam de evidências próprias.
[Curadoria do BCIO](revisao-ontologia.md#metas-motivação-e-ambiente-social-no-bcio)

### Detecção em séries e registros de atenção e memória

Uma tarefa Advanced apresenta dois blocos de oito decisões sobre
a presença de um círculo. Há três alvos em cada bloco e a posição
média dos alvos foi igualada. Como a pessoa inicia cada tentativa,
as marcas de software e as interrupções registradas ajudam a
situar as respostas por bloco. O desenho admite efeitos de prática
e contexto.
A vigilância contínua e a precisão temporal física permanecem fora
da interpretação.

Três roteiros complementares registram lapsos percebidos,
familiaridade com origem separada e ações concorrentes sob meta
vigente. Essas descrições distinguem experiência, resposta e
incerteza e ficam condicionadas ao consentimento de cada coleta.
[Curadoria cognitiva no RDoC](revisao-ontologia.md#unidades-comportamentais-de-atenção-e-memória-no-rdoc)

### Experiência afetiva, fala e duração

Cinco roteiros situados distinguem impulso e ação, alerta percebido,
entusiasmo referido a um episódio ou período, volume percebido da
própria fala e passagem subjetiva do tempo. O participante informa
a condição de observação e pode omitir detalhes ou suspender a
comparação quando faltarem referências. Os roteiros de fala
trabalham com a descrição voluntária da própria experiência.
A origem das medidas disponíveis permanece separada do relato.
[Curadoria OBO](revisao-ontologia.md#experiência-afetiva-e-funcionamento-mental-no-obo)

### Registros situados de coordenação, percurso e arranjo

O catálogo 1.34.0 liga três indicadores candidatos do AB5C a roteiros
originais do Standard e do Advanced. A pessoa pode descrever uma ação
própria de coordenação, comparar passos sob um objetivo e critérios
fixos, ou registrar como um arranjo comum ficou após dois usos. Os dois
últimos roteiros usam situações fictícias. O contraste fica em aberto
quando os percursos não cumprem os mesmos requisitos ou quando os usos
são incomparáveis.

A fonte identifica as facetas candidatas. A coleta é descritiva, com
consentimento separado por roteiro. As escalas preliminares do IPIP
permanecem em curadoria. [Referência do AB5C](https://ipip.ori.org/newAB5CTable.htm)

### Reconhecimento após exposições breves

O catálogo 1.35.0 inclui um experimento original com oito consultas a
arranjos de figuras. O programa usa três telas por tentativa. Na condição
de exposição única, as duas primeiras telas contêm um marcador neutro.
Na condição de duas exposições, o arranjo aparece também na primeira
tela. A última apresentação e o intervalo nominal de 700 ms até a
consulta são iguais nas duas condições. As alternativas negativas
reordenam as mesmas figuras.

A tarefa registra acertos, respostas a arranjos reorganizados, omissões,
confiança opcional, interrupções e tempos do navegador. A sequência
fixa e as diferenças entre arranjos limitam o contraste entre condições.
As marcas de software descrevem a execução que as produziu. O vínculo
no Atlas documenta reconhecimento com exposição e consulta descritas.
[Unidade Behavior da memória declarativa no RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/declarative-memory)

### Ocasiões de percepção visual e auditiva

O catálogo 1.36.0 disponibiliza quatro registros voluntários no Standard
e no Deep. Eles separam posição visual de identificação, permitem
cotejar dois blocos de discriminação sob condições descritas e registram
categoria ou direção sonora. Cada roteiro tem consentimento próprio.
A apresentação, a resposta e a referência são campos separados. A
pessoa pode declarar contexto, comparação indisponível ou recusa.
Os roteiros auditivos descrevem observações existentes sem anexar sons.
[Proveniência e limites no Atlas](revisao-ontologia.md#percepção-visual-e-auditiva-no-rdoc)

### Iniciativa, apoio e referentes afetivos em interações

O catálogo 1.37.0 acrescenta dez roteiros descritivos entre Standard,
Advanced e Deep. Os roteiros de agência e comunhão separam condições,
ações, atribuições e respostas. Os roteiros afetivos conservam a
categoria declarada e seu referente, como atributo, ato ou consequência.
A pessoa pode registrar dúvida ou recusar sem descrever caso pessoal.
Cada roteiro recolhe apenas seu próprio registro consentido e o vincula
à revisão correspondente no Atlas. As cenas são autorais e os roteiros
sustentam descrições situadas.
[Abele e colaboradores](https://doi.org/10.3389/fpsyg.2016.01810) · [Wiggins](https://doi.org/10.5749/9780816683567-006) · [Pekrun](https://doi.org/10.1007/s10648-024-09909-7)

### Localização visual em duas linhas

O catálogo 1.38.0 acrescenta oito apresentações, cada uma com um
triângulo em uma das linhas. As condições usam duas ou três figuras
por linha. Em ambas, a localização em cima ou embaixo tem a mesma
frequência e o triângulo ocupa posições laterais equivalentes. A pessoa
escolhe a linha, com confiança facultativa. O servidor confere a chave
a partir da posição do triângulo no estímulo. O relatório separa
resposta, omissão, tempo de software e interrupções por execução.

O tamanho do conjunto, a ordem fixa, a visualização e o modo de entrada
condicionam o resultado. A calibração física e a comparabilidade entre
maneiras de apresentar os símbolos permanecem em aberto.
[Percepção visual, Behavior](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/visual-perception#behavior_202)

### Observações situadas de facetas do AB5C

O catálogo 1.39.0 disponibiliza sete roteiros próprios entre Standard
e Deep. A pessoa pode documentar escolha de companhia, tipos gerais de
informação que compartilhou, turnos próprios, preparação inicial de
tarefas, revisão após um critério já satisfeito, primeira decisão diante
de um obstáculo ou prontidão percebida com tempo registrado à parte.
Cada roteiro preserva sua finalidade, consentimento, procedência e
possibilidade de abstenção. [Curadoria dos indicadores](revisao-ontologia.md#operacionalização-de-facetas-do-ab5c)

### Resolução, comunicação e avaliação de situações

O catálogo 1.40.0 disponibiliza nove roteiros próprios entre Standard,
Advanced e Deep. Eles guardam separadamente resultado e estratégia
referida na contagem ou solução visual, instrução e interpretação
musical, paráfrase e dúvida, e modalidade de uma comunicação em língua
de sinais. Os roteiros afetivos separam pista, expectativa, prazo,
urgência e prazer associado a uma atividade.

Cada coleta possui finalidade e consentimento próprios, admite
abstenção e conserva informações de terceiros fora do registro.
[Revisão das fontes e dos indicadores](revisao-ontologia.md#operações-comunicação-e-avaliação-nas-ontologias-obo)

### Classificação de dois tons

O catálogo 1.41.0 propõe oito tentativas de classificação auditiva
com dois pares de tons. As frequências são geradas no navegador. Cada
tom tem 220 ms programados, seguidos de 130 ms de silêncio. A consulta
visual começa após o término informado pelo navegador e uma pausa
programada de 500 ms. A pessoa escolhe se a altura subiu ou desceu.
A direção tem a mesma frequência em cada par, com ordem fixa.

O registro da execução inclui a duração de software da reprodução e
os tempos da consulta, com omissão, interrupção e confiança facultativa.
Se a reprodução falhar, a tentativa é interrompida. A aplicação gera
seus próprios sinais sem captar áudio. Equipamento, volume, ruído e
audibilidade podem influenciar as respostas. A latência da consulta é
medida por software; precisão física e comparabilidade entre aparelhos
continuam em aberto. [Percepção auditiva, Behavior](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/auditory-perception#behavior_203)

### Registros afetivos e motores no cotidiano

O catálogo 1.42.0 acrescenta sete roteiros de coleta descritiva entre
Standard e Deep. Eles organizam episódios de afeto positivo, demandas e
recursos, confiança anterior à ação e apoio pedido ou recebido. Os
roteiros motores documentam atividades habituais já realizadas, com
ajustes de manuseio, condição de deslocamento, pausas e origem do
registro. As atividades admitem recusa, preservam consentimento próprio
e usam categorias gerais sem dados de terceiros.
[Taxonomias e limites](revisao-ontologia.md#domínios-afetivos-e-motores-no-nih-toolbox)

### Discriminação de pares sonoros

O catálogo 1.43.0 reutiliza a apresentação sonora local para oito pares,
com quatro repetições de altura e quatro mudanças. Em cada faixa,
os dois tons aparecem tanto em pares repetidos quanto em pares com
mudança. A pessoa registra se a altura foi a mesma ou diferente.
A consulta usa a mesma janela de software da tarefa de classificação
de direção. Os resultados permanecem separados por finalidade e
protocolo. Falha da reprodução interrompe a tentativa e não produz
uma resposta. [Paradigmas da percepção auditiva](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/auditory-perception#paradigm_203)

### Atividades para indicadores já catalogados

O catálogo 1.44.0 disponibiliza 15 roteiros para indicadores vigentes
que ainda não tinham atividade própria. As coletas vão do Standard ao
Deep e incluem interação, compromisso, revisão de decisões, avaliação
afetiva, condições de vida e registros motores cotidianos.

Cada roteiro conserva sua fonte e janela, coletando somente os campos
necessários à ocasião escolhida. Os registros distinguem relato, ato
observado, apreciação e hipótese. As decisões motoras documentam
atividades já realizadas e preservam a opção de não informar. As cenas
são originais e os vínculos do Atlas usam as respectivas revisões.
[AB5C](https://ipip.ori.org/newAB5CTable.htm) · [Ontologias OBO](revisao-ontologia.md#operações-comunicação-e-avaliação-nas-ontologias-obo) · [NIH Toolbox](revisao-ontologia.md#domínios-afetivos-e-motores-no-nih-toolbox)

### Atividades situadas a partir das facetas SPI-27

O catálogo 1.45.0 acrescenta oito roteiros originais entre Standard e
Deep. Os registros distinguem dificuldades e apoio imaginado, uma
ocasião de irritação, interesse por uma ideia, referência local de
novidade, indícios para confiar, interesse artístico, um limite
escolhido e o ritmo preferido sob condições de tempo declaradas.
Cada fluxo tem consentimento próprio, versão de indicador rastreável
e possibilidade de recusa ou abstenção.
[Curadoria SPI-27](revisao-ontologia.md#facetas-e-candidatos-do-spi-27)

### Previsão com retorno variável entre trechos

O catálogo 1.46.0 inclui uma sequência original de 24 tentativas.
Nos três trechos, o círculo aparece seis, duas e seis vezes,
respectivamente. O quadrado ocupa as posições restantes. As
transições e os símbolos são programados e a resposta da pessoa
fica registrada antes do retorno. A pessoa pode omitir a previsão,
pausar, retomar e consultar as contagens descritivas por trecho.

A ordem fixa, a experiência acumulada e o conhecimento incidental
podem influenciar a resposta. O registro situa previsões e retornos
sem atribuir taxa de aprendizagem ou característica individual.
[Paradigmas de aprendizagem probabilística no RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/probabilistic-and-reinforcement-learning#paradigm_474)

#### Crenças situadas sobre consequências e capacidade

Quatro roteiros originais vinculam ao Atlas expectativas de prazo, plausibilidade
de uma reação fictícia, capacidade diante de barreira ou apoio e capacidade de
retomar uma prática. Cada roteiro tem consentimento próprio. A ficha de observação distingue
expectativa prospectiva de reconstrução retrospectiva. A pessoa pode indicar
incerteza e omitir detalhes. O registro descreve a crença declarada e as
condições escolhidas.

#### Comparar ordem de formas após apresentação serial

A atividade original alterna ordens de três e cinco formas. Cada extensão
é cruzada com repetição exata, troca de posições vizinhas e substituição de
uma forma. As seis condições têm duas tentativas cada. O servidor
recalcula a chave a partir dos estímulos publicados. O histórico mantém
erros, omissões, confiança facultativa, condição e marcas do navegador.
A extensão da sequência e seu tempo total de exposição covariam. O registro
é descritivo e não estima a capacidade individual de memória.

#### Episódios cotidianos associados a facetas AB5C

Oito roteiros usam a família de observação justificada. Um roteiro de
coordenação pede o estado de execução da ação própria. Outro separa a
interpretação e a emoção possível de uma personagem fictícia. A verificação
de compromisso registra o critério anterior e a fonte disponível. Os demais
separam iniciativa, esclarecimento, comparação, pausa e utilidade de
adaptação. Cada registro se vincula a um indicador próprio, preserva a
possibilidade de omissão e não produz pontuação de personalidade.

#### Operações de leitura, numeracia e resolução de problemas

Oito roteiros usam cenários fictícios breves. Eles registram escolha de
fonte, confronto de afirmações, formulação de grandezas, plausibilidade
quantitativa, representação de um problema, comparação de restrições,
informação ausente e revisão de ação. Cada resposta mantém vínculo
próprio ao Atlas e consentimento específico. A interpretação conserva a
situação escolhida e a natureza descritiva da coleta.

#### Comparação de medidas e avisos de rota

Dois experimentos originais apresentam contrastes definidos antes da
coleta. A comparação de medidas reutiliza os mesmos pares físicos com
unidades iguais e diferentes, aceita igualdade e recalcula a resposta em
centímetros. A tarefa de rota apresenta um estado inicial e um aviso
sobre a mesma rota ou sobre outra rota. Cada protocolo registra
condição, respostas, omissões, confiança facultativa e interrupções.
As marcas temporais são do navegador. Familiaridade, leitura e
memória podem influenciar as respostas.

#### Maiorias condicionais e conflito de avisos

Um experimento mantém a tabela e alterna a pergunta sobre as peças
redondas ou sobre as peças marcadas. A chave usa apenas o total
pertinente à pergunta, e empate fica sem maioria. Outro experimento
cruza dias e horários iguais ou diferentes em dois avisos fictícios.
O conflito exige que ambos os avisos descrevam o mesmo dia e deem
horários diferentes. Os resultados preservam condição, resposta,
omissão, confiança facultativa e marcas do software. A atividade não
atribui nível de proficiência.

#### Atualização por grupo e seleção de fonte

Dois experimentos originais mantêm o conteúdo pareado entre as condições.
O primeiro pergunta pelo último símbolo de um grupo após cartões em
blocos ou intercalados. O segundo pede que a pessoa encontre o documento
com uma informação, com conteúdo organizado em campos ou em frases.
Respostas, omissões, confiança facultativa e marcas temporais descrevem
a atividade. Apresentação, leitura e familiaridade podem afetar os
registros. As tarefas não estimam capacidade cognitiva individual.

#### Comparação de duração e planejamento discreto

A comparação visual registra a programação e os tempos observados
pelo relógio do navegador. Se uma das duas janelas diverge em mais de
120 ms, o participante pode retomar e o desvio fica como interrupção.
As marcas não substituem uma calibração física da tela. A tarefa de
planejamento pergunta se é possível atingir exatamente duas metas de
contagem em até uma ou duas etapas. O servidor enumera as combinações
permitidas. Ambas registram resultados descritivos e distinguem
condições, escolhas, omissões e confiança facultativa.

#### Afetos e interpretações situadas

Oito roteiros originais abordam reconhecimento percebido, expectativa
desconfirmada, satisfação situada, confusão diante de uma instrução,
inspiração, arrependimento em ficção, reação a um sinal fictício de
deterioração e explicação atribuída ao acaso. Os registros conservam a
distinção entre observação, emoção nomeada e interpretação. Cada roteiro
pede consentimento próprio e admite omissão ou indeterminação.

#### Percepção, recordação e etapas imaginadas

Sete roteiros descrevem cheiro e fonte possível, textura e pistas
concomitantes, recordação e consulta, imaginação e origem de detalhes,
etapas de um plano, desejo e intenção, e confirmação de recebimento de
uma comunicação. O participante escolhe ocasiões de baixo risco ou
cenários fictícios. Cada roteiro preserva os campos de procedência,
consentimento próprio e possibilidade de omissão.

#### Acionamento após um sinal visual único

Uma atividade original do nível Standard usa a palavra Sinal e uma única
resposta combinada. Cada uma das oito tentativas sorteia uma das quatro
esperas programadas, com reposição. O registro conserva a espera sorteada,
a marca de apresentação após dois callbacks de quadro, a marca de fim,
a modalidade de acionamento e as interrupções. A janela de resposta é
de dois segundos. Acionamentos anteriores à marca de apresentação ou em
menos de 100 ms entram na contagem de acionamentos precoces. Quadros com
mais de 50 ms ficam fora da mediana descritiva. Desvios de agendamento
superiores a 400 ms pedem nova tentativa. Esses cortes operacionais
aplicam-se ao software e não representam normas populacionais.

O registro cifrado usa consentimento próprio. A apresentação textual
admite leitura assistida e o participante pode interromper. Comparações
entre métodos de entrada, recursos de acessibilidade ou dispositivos
exigem desenho e calibração independentes. Ocorrências isoladas não
fornecem medida individual de velocidade cognitiva.

#### Campos observados em uma única atividade

O catálogo registra quais campos do resumo de detecção visual
correspondem às respostas negativas com o sinal presente e às
respostas afirmativas na ausência do sinal. A versão do indicador
precisa corresponder à revisão vigente do Atlas. A perspectiva
processual mostra o protocolo compartilhado por esses campos e aponta
para a atividade original. O indicador primário de resposta sobre a
presença do sinal, a edição do roteiro e o consentimento permanecem.

As contagens provêm das mesmas oito tentativas. A tarefa também registra
omissões e sinaliza respostas precoces. Os campos adicionais descrevem
o catálogo e ficam fora da criação automática de vínculos individuais.
As respostas às condições não estabelecem independência ou precisão
psicométrica e não produzem escore psicológico.

O Atlas também localiza oito campos de atividades que já existiam.
As tarefas distinguem procedimento declarado, discrepância de cálculo
e escolha de proporção com produtos confirmados. A comparação visual
registra indeterminação explícita. A atribuição à personagem registra a
escolha de informação insuficiente. Na ação adiada, marca e ausência de
marca em janelas completas compõem um único desfecho por condição. A
marca em janela parcial tem campo próprio. A evocação serial separa a
palavra-alvo fora de posição das demais correspondências. Cada campo
mantém o protocolo e a fonte de origem.
[Folha dos campos experimentais](../catalog/sources/hio-campos-experimentais-diferenciados.tsv)

#### Reconstrução descritiva dos pares na exportação

A prova HTTP com dados sintéticos verifica seis pares na comparação de
medidas e seis na escolha de documento. A chave das medidas usa os dois
comprimentos convertidos a centímetros. A chave do documento usa o campo
pedido e a sequência de campos em cada um dos dois documentos. Cada chave
corresponde a uma apresentação por condição na fixture desta revisão.

A análise da fixture recupera o índice de apresentação e confere, nessa
ordem, respostas, omissões, confiança facultativa e marcas de software no
registro exportado. A omissão deixa um membro da comparação incompleto e
conserva os dados da outra condição. O procedimento de teste não publica
chaves novas no esquema de exportação. Uma análise histórica exige a
correspondência da atividade, edição, versão do roteiro e material de
estímulos. Com edição desconhecida, conserve o registro descritivo e
abstenha-se de reconstruir o pareamento. Marcas de software descrevem o
navegador durante a execução e deixam em aberto a latência física.

#### Guias autorais de observação documental da BCTO

No Standard, quatro roteiros apresentam artefatos fictícios pareados com
casos de contraste. Os guias distinguem o assentimento ao procedimento
do acordo sobre a meta, a demonstração de um ato de uma lista de passos,
a recomendação em contexto semelhante com e sem execução prévia e o
lembrete que vem antes ou depois da formação declarada da intenção.

As fichas usam a família `observacao_justificada`, com indicador, edição e
consentimento próprios. O participante identifica o referente, justifica
sua leitura e registra lacunas, omissão ou recusa. A ficha preserva a
proveniência da ocasião no Atlas. Trechos do mesmo artefato têm origem
comum. A análise descreve a relação documentada e deixa em aberto a
execução futura, a eficácia e as características da pessoa.
[Família de roteiros](../catalog/hmaa-guide-family.json) · [Fonte BCTO](../catalog/sources/hio-metodos-bcto-v20261110-fontes.json)

#### Reconstrução da lista mais recente

No Advanced, duas listas de três pseudopalavras autorais antecedem uma grade
com nove opções. A pessoa tenta reconstruir a lista mais recente por ordem e
pode deixar posições vazias. A escolha de um código exibido apenas na lista
anterior é o observável principal. A escolha de item inédito e a seleção de
item recente em outra posição têm registros próprios. O HMAA vincula o
resultado ao indicador `hirs144-intrusao-de-material-anterior-na-recordacao`
como evidência experimental inconclusiva.

Doze bancos disjuntos permitem seis tentativas por condição. A lista recente
fica fixa para cada contraste teórico. Alternativas com distância mínima de
uma ou duas letras à lista recente trocam de papel entre a lista anterior e o
conjunto inédito. A grade e a lista recente permanecem iguais quando se troca
somente a condição de uma forma. Cada execução usa uma das 648 formas.
As rotações controlam as posições seriais e da grade no desenho. A amostra
pode apresentar desequilíbrio. Os bancos aparecem em ordem fixa e a lista
anterior precede a recente por definição da operação.

A edição `1.0.0` usa a fixture `1`, com marca nominal de 650 ms por item,
pausa nominal de 650 ms e janela de resposta de 8 s. O rascunho guarda
códigos de escolha, forma, revisão da fixture, marcas de software, estado da
janela e modalidade de entrada. O servidor preserva a forma e as tentativas
já registradas ao estender o rascunho. O histórico mostra as condições da
fixture conhecida. A contagem de escolhas da lista anterior usa todas as
posições de janelas válidas, incluindo posições vazias. Recusas e interrupções
ficam fora desse denominador. Uma janela encerrada por tempo conserva as
escolhas disponíveis e as omissões. Se uma das condições não tiver janela
válida, a comparação fica indisponível.

A reconstrução assistida tem alcance distinto da evocação livre. Leitura,
familiaridade, busca visual, ordem, dispositivo e estratégias podem afetar
as escolhas. As marcas do navegador deixam em aberto a latência física. As
tentativas compartilham pessoa e ocasião e os resultados permanecem
descritivos. Uma nova fixture exige uma edição distinta do protocolo.
[Estímulos autorais](../catalog/hmaa-prior-list-intrusion.json) · [Fonte científica indexada](../catalog/sources/hio-cognitive-atlas-processos-fontes.json)

#### Roteiros de aprendizagem e planejamento

Dezoito roteiros ativam os primeiros vínculos executáveis de indicadores
vigentes de interesse situado, metacognição, planejamento contingente e
realização. O formato compartilhado conserva um referente, uma ocasião e
três campos próprios de observação por atividade. Há quinze roteiros no
Standard, dois no Deep e um no Essential. Cada um possui consentimento e
edição próprios. A evidência fica vinculada ao indicador e ao alvo do Atlas.

Os cenários distinguem contribuições usadas juntas de uma regra que define
êxito coletivo, oferta de orientação de uma demonstração, expectativa
prospectiva de compreensão de um resultado posterior, e correspondência entre
sinal planejado e ocorrência documentada da condição. A execução da ação
permanece em campo separado. Para recordação de
uma ocasião, o roteiro pede uma anotação anterior independente da elicitação,
um relato antes de abri-la e conferência posterior facultativa. A ordem e a
exposição são declaradas pelo participante. A atividade de adequação de um
registro deixa a hipótese fora do roteiro. O conjunto deixa em aberto a
independência das evidências, a eficácia do plano e a generalização a outras
ocasiões. Os registros da mesma fonte podem compartilhar erro.
[Materializador](../scripts/materialize_hmaa_guides.py) · [Catálogo de roteiros](../catalog/hmaa-guide-family.json)

#### Roteiros sobre condições documentais de problemas adaptativos

Quatro atividades Standard usam materiais autorais para observar propriedades
configuradas de uma tarefa. O primeiro roteiro mantém os elementos iguais e
compara se o efeito da ação depende do segundo objeto. Outro coteja mudanças
de atributos em relação à mesma meta sem reconstruir um plano. O terceiro
verifica a viabilidade de uma via já explicitada antes e depois da mudança e
declara a alternativa à parte. O quarto registra canais e origens de avisos
antes da escolha, reconhecendo cópias de uma fonte comum e origem desconhecida.

As fichas podem ser preenchidas mesmo quando ninguém executou a tarefa
representada. Cada roteiro guarda o indicador vigente e a resposta voluntária
com o consentimento próprio. A capacidade de solucionar problemas, dificuldade
psicométrica, dependência entre erros e efeito sobre o participante permanecem
fora da interpretação desta atividade.
[Ficha de curadoria](../catalog/sources/hio-condicoes-documentais-piaac-c2.tsv) · [Capítulo do PIAAC C2](https://doi.org/10.1787/4bc2342d-en)
