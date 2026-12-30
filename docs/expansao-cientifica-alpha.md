# Expansão científica com alpha operacional fixada

A referência da prévia privada é o PR #27 no SHA
`1b19ef39aaa82bb8b7fc5f3eabd48ebdbf03cc68`, com Atlas 0.21.0.
O serviço usa autenticação do portal e do laboratório, diretório SQLCipher
e chave próprios, exclusivamente com dados sintéticos. A branch científica
parte desse SHA. As alterações experimentais são verificadas em loopback e
numa cópia do banco. O histórico e as onze migrações continuam disponíveis.
[PR #27](https://github.com/gasparcsneto/HIRS-Ultra/pull/27)

## Atualização e retorno a uma cópia anterior

Em uma instalação isolada, pare o processo e registre o identificador do
artefato instalado com `hirs release`. Guarde junto dele o SHA completo
verificado. Execute `bash scripts/hirs update /pasta/privada/antes.sqlite3`
a partir de um checkout limpo do SHA candidato. O destino da cópia deve
ser novo. Confirme `hirs doctor`, login, versão do Atlas e conteúdo
esperado da exportação no ambiente candidato. A publicação da prévia
operacional exige aprovação humana e verificação do SHA nos dois eventos.

Para ensaiar um retorno, restaure a cópia anterior em um diretório novo
com `hirs restore /pasta/privada/antes.sqlite3 /pasta/privada/retorno`.
Use a chave SQLCipher original e selecione o identificador anterior:

```sh
HIRS_RELEASE=IDENTIFICADOR_ANTERIOR HIRS_DATA_DIR=/pasta/privada/retorno "$HIRS_HOME/hirs" doctor
HIRS_RELEASE=IDENTIFICADOR_ANTERIOR HIRS_DATA_DIR=/pasta/privada/retorno "$HIRS_HOME/hirs" start
```

O lançador aplica a seleção à verificação ou inicialização pedida e conserva
o ponteiro ativo. Ele exige um diretório privado contendo uma cópia e
verifica a presença do executável e da interface. O diagnóstico do binário
anterior confere a compatibilidade do banco. Um backup anterior contém
somente os dados gravados até o momento da cópia. Para manter os dados
posteriores, conserve o banco atualizado separado. A prévia Cloud mantém
seus artefatos versionados e o processo fixado no SHA de referência.
[Instalação privada e checklist físico](alpha-operacao.md) · [Proteção administrativa](engenharia-ci.md)

## Catálogo e investigação descritiva

| Item | PR #27 | Atlas 0.22.0 | Próximo marco |
| --- | ---: | ---: | ---: |
| Macrodomínios | 50 | 50 | 50 |
| Subdomínios candidatos | 203 | 207 | 250 |
| Construtos, facetas e nuances candidatos | 984 | 1.000 | 1.200 |
| Indicadores candidatos | 345 | 367 | 500 |
| Identidades instrumentais documentadas | 158 | 202 | 200 |
| Protocolos originais | 50 | 60 | 75 |
| Tarefas automatizadas | 4 | 5 | 15 |

O lote usa estudos sobre características percebidas das transições,
variação da apreciação no tempo, monitoramento metacognitivo e
organização visual. Acrescenta propostas de observação para as seis
facetas morais já catalogadas. As folhas registram definição, fonte,
relação, classe e condição de observação. O guia detalha método, contexto,
janela temporal e limitação. A classificação preserva as categorias de
atividade e as condições funcionais. O Atlas conta indicadores candidatos
vinculados a protocolos por método e macrodomínio, com deduplicação por
identificador dentro do método. A origem da contagem é a biblioteca
executável do HMAA. As seis perspectivas e os cinco relatórios fictícios
continuam separados dos vínculos de evidência individual.
[Lote reproduzível](../catalog/sources/hio-observacoes-situadas.tsv) · [Taxonomia de eventos](https://doi.org/10.1037/pspp0000291) · [Reavaliação longitudinal](https://doi.org/10.1037/pspp0000394) · [Monitoramento](https://doi.org/10.1037/0003-066X.34.10.906) · [MFQ-2](https://doi.org/10.1037/pspp0000470)

Dos 60 protocolos, 42 são roteiros guiados, cinco tarefas automatizadas e
13 atividades externas. Os nove roteiros novos abrangem os cinco níveis.
A tarefa de figuras compostas apresenta oito estímulos originais com
instruções para olhar a figura inteira ou os símbolos. São quatro
ocasiões por condição; a relação entre forma maior e menor varia em ambas.
O servidor confere a sequência e a chave da edição, valida tempos e
separa respostas, erros, omissões e confiança por condição. A execução
usa o fluxo de consentimento, rascunho cifrado, pausa, retomada e conclusão.
O vínculo persistido identifica o indicador principal de configuração
global. O resultado descritivo mantém a condição local separada.
A ordem fixa pode ser aprendida; os contrastes entre condições têm poucas
tentativas e a latência é de software. A tarefa exige acesso visual ao
estímulo; a pessoa pode recusar. A fonte sustenta a distinção entre
organização global e local. A tarefa e a aplicação no navegador são do HIRS.
[Estímulos originais](../catalog/hmaa-visual-structure.json) · [Fonte](https://doi.org/10.1016/0010-0285(77)90012-3)

Os próximos desenhos automatizados incluem alvos raros em blocos para
atenção sustentada, sinais de retenção e atualização para memória de
trabalho, troca de regra com pista declarada, escolha lógica e quantitativa
com contraexemplos, pares de treino e retenção, previsão com retorno
probabilístico, decisão com limites explícitos e geração verbal com
restrição. Controle inibitório requer um registro que diferencie
retenção intencional de resposta de omissão e indisponibilidade da
página. Comparações entre dispositivos requerem calibração física.
[Protocolo de temporização](processos-cognitivos.md)

## Calibração sintética independente

`OPENBLAS_NUM_THREADS=1 python3 scripts/compare_tail_calibration.py`
executa uma comparação em NumPy/SciPy. Usa formas fixas balanceadas de
8 e 16 itens 2PL, banco de 32 itens, duas populações geradoras, três
condições de perturbação e 600 perfis por semente. Duas sementes são de
desenvolvimento e quatro são de validação, especificadas no código.
Cada braço compara métodos nas mesmas pessoas, itens e respostas.
Os seis estimadores usam a mesma grade latente. O relatório mantém
marginal, centro e extremos separados, com cobertura, viés, RMSE,
largura, informação, denominadores e exposição. A exposição máxima é
25% com oito itens e 50% com 16; o conteúdo tem dois grupos com cotas
iguais. A seleção de itens é fixa para isolar a estimação; o ensaio
anterior de montagem adaptativa permanece como referência.

| Validação com 16 itens, população normal, banco nominal | Marginal | Extremo inferior | Extremo superior | Largura marginal | RMSE marginal |
| --- | ---: | ---: | ---: | ---: | ---: |
| Normal de referência | 88,9% | 73,4% | 78,1% | 1,60 | 0,49 |
| Normal ampliada | 90,4% | 89,3% | 91,6% | 1,79 | 0,54 |
| Student t com 3 graus de liberdade | 90,0% | 83,4% | 87,7% | 1,72 | 0,53 |
| Mistura fixa das duas normais | 89,8% | 79,3% | 85,8% | 1,67 | 0,51 |

Com 16 itens e banco nominal, a informação média é 3,39 no centro e
2,47/2,61 nos extremos para a população normal. A ampliação do prior
reduziu a contração para o centro e aumentou a largura e o RMSE marginal.
Com dificuldade deslocada em comum e população de cauda pesada, a
integração conjunta do deslocamento levou a cobertura marginal a 92,0%,
com 76,0% e 51,9% nos extremos. A integração independente ficou em
86,8%, 76,9% e 53,8%. Com 2PL, as respostas dependem de
`theta - (dificuldade + deslocamento)`. Sem calibração externa, uma
mudança simultânea na habilidade e no deslocamento mantém a
verossimilhança. Incerteza agregada ao redor da dificuldade nominal
não recupera sozinha um erro comum à edição. A reavaliação não
identifica retrospectivamente a causa única do braço perturbado
anterior. Preserva o resultado negativo e o bloqueio de CAT e MCAT
para aplicação real. A transferência de âncoras do HC3LM permanece
condicional às cargas e variâncias estipuladas; o ensaio de formas
fixas não fornece evidência para alterar o critério de abstenção.
[Diagnóstico anterior](experiencia-movel-alpha.md) · [Comparação reproduzível](../scripts/compare_tail_calibration.py)

## Decisões humanas sobre instrumentos

O SKAE conferiu 53 depósitos públicos pelo DataCite. Para 44 fichas,
DOI, título, ano e idioma coincidem com o catálogo, e a descrição
identifica a implementação ou a forma depositada. Há 211 identidades
rastreáveis, 202 documentadas e nove provisórias. A decisão documental
continua separada de validade, direitos, equivalência digital e
regulamentação. O protocolo preserva versões e idiomas, o pacote IPIP
e os rascunhos privados do TPAE.
[Manifesto versionado](../catalog/skae-lineage.json) · [Revisão IPIP](revisao-humana-ipip.md)

| Prioridade | Decisão | Responsável | Material a obter ou conferir |
| --- | --- | --- | --- |
| 1 | Correspondência exata da forma brasileira IPIP de 50 itens | Curadoria e autores do estudo | Identificador do formulário, edição, chave, fonte da tradução e correspondência entre estudo e forma. |
| 2 | Direitos por edição e modalidade | Titular e revisão jurídica | Permissão de tradução, reprodução e incorporação digital para a forma e finalidade propostas. |
| 3 | Evidência do uso individual e modalidade digital | Pesquisador e revisor psicométrico | Estudos sobre edição, população, precisão das interpretações e comparabilidade entre as modalidades. |
| 4 | Enquadramento brasileiro | Psicólogo habilitado | Vincular edição, modalidade e finalidade ao parecer profissional e à consulta oficial atual. |
| 5 | Nove depósitos provisórios | Curadoria instrumental | Distinguir formas reunidas (SDS, FAHW, ISAK, SEA, VIT e Delta 9), as versões linguísticas da Personal Reputation Scale, as formas do TRIL e os objetos reunidos no SD:PZVS. |

Os ensaios de LBA, modelos de corrida, aprendizagem bayesiana,
MIRT plenamente bayesiana, IRT dinâmica e IRT de tempo de resposta
seguem como frentes experimentais. A etapa mantém os modelos HPCL,
DCHIM e HC3LM existentes e suas referências. O procedimento físico
em MacBook e iPhone segue dependente do operador.

## Verificação operacional em Linux

Uma cópia sintética da instalação do PR #27 foi atualizada pelo lançador.
O diagnóstico confirmou SQLCipher 11 nos dois binários. O teste do
candidato verificou login, sessão, exportação e fuso horário preservado
com o Atlas 0.22.0. O retorno abriu a cópia anterior com o Atlas 0.21.0
e 50 protocolos, mantendo a instalação candidata selecionada. Foram
recusadas a indicação da pasta ativa como destino de retorno e uma
referência que tentava sair do diretório de versões. As auditorias
apontaram zero vulnerabilidades conhecidas nas bases consultadas de
Cargo e npm. A consulta da proteção da main retornou HTTP 403, e
a leitura da branch indicou ausência da proteção clássica.
[Procedimento administrativo](engenharia-ci.md)

O teste de preservação comparou os hashes do corpo completo de seis
APIs sintéticas entre os dois binários. As saídas de DCHIM, calibração,
cargas e âncoras, HPCL, psicometria multidimensional e psicometria
politômica foram idênticas nesta execução.
