# Modelagem cognitiva dinâmica e operacionalização científica

A branch experimental parte do PR #28 no SHA
`30b686480ebf07fb9c538fef49f39a6948d66dc7`. A prévia Cloud continua
fixada no SHA `1b19ef39aaa82bb8b7fc5f3eabd48ebdbf03cc68` do PR #27.
Ela usa autenticação do portal e do laboratório, banco SQLCipher próprio
e registros sintéticos. A atualização e o retorno usam artefatos e
cópias separados. [Procedimento de atualização e retorno](expansao-cientifica-alpha.md)

## Atlas e atividades

| Indicador de catálogo | PR #28 | Atlas 0.23.0 | Marco intermediário |
| --- | ---: | ---: | ---: |
| Macrodomínios | 50 | 50 | 50 |
| Subdomínios | 207 | 211 | 250 |
| Construtos, facetas e nuances candidatos | 1.000 | 1.025 | 1.200 |
| Indicadores candidatos | 367 | 392 | 500 |
| Protocolos originais | 60 | 75 | 75 |
| Tarefas automatizadas | 5 | 7 | 15 |

O lote incorpora conceitos de busca visual, estratégias de regulação
cognitiva, estilos de decisão e contextos de risco. Cada indicador novo
tem definição operacional, fonte, método, condições de observação,
janela e limitação. Relações de sobreposição continuam distintas da
hierarquia. O Atlas conta elementos catalogados, elementos com indicador
diretamente ligado, elementos com protocolo associado e elementos com
evidência de validade confirmada no SIRE. Esta última exige confirmação
no campo de validade do dossiê, com fonte registrada. A presença de
um estudo em um dossiê com pendência de edição ou uso não promove a
contagem. A disponibilidade de um protocolo depende do nível, escopo,
consentimento, orçamento e elegibilidade calculados pelo HMAA/ASIE.
[Dados curados](../catalog/sources/hio-operacao-cognitiva.tsv) · [Busca visual](https://doi.org/10.3758/s13423-020-01859-9) · [CERQ](https://doi.org/10.1016/S0191-8869(00)00113-6) · [GDMS](https://doi.org/10.1177/0013164495055005017) · [DOSPERT](https://doi.org/10.1017/S1930297500000334)

A biblioteca tem 55 roteiros guiados, sete tarefas automatizadas e
13 atividades externas. Os novos roteiros permitem registrar situações
próprias, imaginar alternativas e distinguir o relatado do observado.
A busca visual compara conjuntos de seis e doze símbolos, com dois
alvos presentes e dois ausentes em cada condição. A continuação
numérica usa sequências originais de passo constante e passos
alternados, com duas propostas compatíveis e duas incompatíveis
em cada condição. O servidor verifica a edição, o número de tentativas
e a chave esperada a partir do catálogo. A observação registra
condição, resposta, omissão, confiança opcional, contexto, entrada,
interrupções e marcações de software. O resultado usa o mesmo
ciclo de consentimento, pausa, retomada, exportação e exclusão no HIIE.
A ordem fixa e as diferenças de arranjo limitam atribuições de efeito
ao tamanho do conjunto. Uma sequência admite regras alternativas
fora das instruções. Os resultados descrevem estas execuções.
[Estímulos originais e condições](../catalog/hmaa-binary-stimuli.json)

Atenção sustentada requer sessões mais longas e controle de fadiga.
Memória de trabalho e reconhecimento verbal exigem separar as fases
de exposição, retenção e resposta, inclusive na retomada. Controle
inibitório precisa separar omissão de retenção intencional e página
indisponível. Flexibilidade e aprendizagem probabilística precisam
contrabalançar condições e retorno. Metacognição e criatividade pedem
desenhos que preservem a confiança declarada e as alternativas sem
inferir habilidade geral. Essas tarefas seguem em preparação.

## Aprendizagem com mudanças de regime

O filtro Beta–Bernoulli atribui peso a cada comprimento possível da
sequência atual. Antes de uma tentativa, o componente de reinício
usa Beta(2,2), com peso igual à taxa de reinício. Os demais componentes
mantêm os parâmetros acumulados e recebem o complemento desse peso.
O retorno atual atualiza os pesos pela sua verossimilhança. O modelo
estacionário corresponde à taxa zero. O modelo de erro de previsão
fornece uma segunda referência. Predições e intervalos usam somente
o retorno disponível até a tentativa anterior. O desenho é restrito
a feedback binário sintético. [Adams e MacKay](https://arxiv.org/abs/0710.3742)

A grade foi selecionada separadamente por desenho em duas séries de
desenvolvimento. A comparação usa quatro sementes independentes por
desenho e avalia as 80 tentativas finais de cada sequência de 120.
Assim, o desenho gerador é conhecido na seleção experimental. Em
aplicação com desenho desconhecido, seria necessário comparar
modelos sem essa informação. Os intervalos são da probabilidade
geradora e a cobertura abaixo resume 320 previsões dependentes
dentro de cada desenho. As séries fixam a probabilidade estável
em 0,2, explicando por que a cobertura de 100% naquele desenho
não mede calibração marginal sob uma população gerada pelo prior.

| Desenho | Cobertura estacionária | Cobertura dinâmica | Perda log estacionária | Perda log dinâmica | Perda log delta |
| --- | ---: | ---: | ---: | ---: | ---: |
| Estável | 100% | 100% | 0,528 | 0,528 | 0,536 |
| Abrupto | 25,0% | 96,3% | 0,800 | 0,572 | 0,596 |
| Gradual | 9,1% | 85,3% | 0,787 | 0,658 | 0,663 |
| Recorrente | 0,0% | 89,4% | 0,700 | 0,606 | 0,659 |

O novo braço reproduz a perda de cobertura do ensaio suplementar
anterior de 89,75% para 24,25% em um delineamento distinto. No
desenho gradual, a regra delta teve menor RMSE da probabilidade
(0,125 frente a 0,139) apesar da maior perda log em respostas binárias.
Dobrar a taxa de reinício ampliou a cobertura gradual para 93,4% e
a recorrente para 91,3%, com perda log recorrente maior. Um ensaio
separado de recuperação por reinícios geométricos recuperou taxas
0 e 0,06 em quatro séries reunidas. A taxa 0,22 foi estimada como
0,12 e as duas melhores soluções ficaram a apenas 0,18 unidade de
log-verossimilhança. Uma série isolada variou ainda mais. A seleção
permanece experimental e se abstém de interpretar um regime como
mudança individual quando não há desenho, contraste e calibração
suficientes. O script independente enumera a verossimilhança
marginal dos sufixos com SciPy. A maior diferença para Rust
nos resumos foi `6,66e-16`.
[Comparação com SciPy e recuperação](../scripts/compare_dynamic_learning.py)

O HPCL conserva o filtro de regimes com emissões ancoradas e os
modelos de difusão, detecção e erro de previsão. O novo filtro
lida com mudanças entre probabilidades desconhecidas. O ajuste de
transição, a classificação de regimes e a validade da medição
seguem questões distintas. HGF, LBA, modelos de corrida, IRT de
tempo de resposta, MIRT plenamente bayesiana, IRT dinâmica,
ESEM, MTMM e SEM em tempo contínuo continuam frentes progressivas.

## Âncoras independentes e cobertura das caudas

O ensaio independente do HC3LM usa um contraste de localização com
variâncias conhecidas. A âncora externa precisa estar na mesma
escala e a soma dos erros independentes inclui as duas variâncias.
Em 4.000 réplicas por desenho, a cobertura com transferência
correta foi 89,4% com 16 pares e 90,6% com 64 pares. Com erro
sistemático de transferência de 0,20, caiu para 63,9% e 18,5%.
A amostra maior estreita o intervalo em torno de uma estimativa
enviesada. A identificação da localização absoluta exige
documentar a transferência. A checagem preserva os resultados
do filtro integrado e a abstenção original.
[Ensaio reproduzível](../scripts/compare_atlas_research.py)

A comparação 2PL de formas fixas conserva todos os resultados
anteriores. Acrescenta uma calibração externa sintética do
deslocamento compartilhado com erro-padrão conhecido de 0,20.
O prior normal amplo aumenta a contribuição da verossimilhança
em relação ao centro. Isso reduz o viés nas caudas, mas amplia
a dispersão da estimativa em regiões pouco informativas e
alarga os intervalos. Em população normal com 16 itens, prior
ampliado e âncora produziram cobertura marginal de 90,5% e
nas caudas de 93,5% e 91,0%. Com população t4, ficaram em
89,6%, 92,6% e 78,3%. Nos dois casos, o RMSE marginal com
prior ampliado e âncora (0,55 e 0,57) foi maior que o da
âncora com prior de referência (0,50 e 0,53). A cobertura
dependente da população preserva o bloqueio de CAT e MCAT
para aplicação real. O desenho repete grupos com 8 e 16 itens,
mantém a exposição máxima de 25% e 50%, o conteúdo balanceado,
e relata informação, largura, viés e denominadores por faixa.
[Simulação pareada](../scripts/compare_tail_calibration.py)

## Decisões para a primeira bateria

O SKAE preserva famílias, traduções e edições e totaliza 214
identidades rastreáveis, das quais 206 documentadas e oito
provisórias. O CERQ original e a forma de 18 itens têm fichas
distintas na mesma linhagem. GDMS e DOSPERT revisado acrescentam
identidades. O depósito da SEA distingue a forma de sete itens
da SEA-K de dois. As demais fichas provisórias seguem aguardando
a separação documental de formas agregadas ou suas relações
de tradução. As metas de 300 e 400 instrumentos continuam abertas.
[Manifesto versionado](../catalog/skae-lineage.json) · [CERQ de 18 itens](https://doi.org/10.1016/j.paid.2006.04.010) · [Depósito da SEA](https://api.datacite.org/dois/10.23668/psycharchives.6890)

| Edição | Direitos | Evidência disponível | Modalidade digital | Enquadramento e impedimento | Responsáveis |
| --- | --- | --- | --- | --- | --- |
| BFI original, adaptação brasileira publicada em 2022 | Reprodução no software pendente | Estudo brasileiro da edição original | O estudo usou formulário eletrônico. Cotejar versão, chave e procedimento. | Verificar precisão para o uso individual e enquadramento no Brasil. | Curadoria, titular e psicometrista |
| ERQ de dez itens, adaptação brasileira | Autorização de incorporação pendente | Estrutura e consistência na edição investigada no Brasil | Coleta on-line relatada. Cotejar aplicação e chave. | Revisar precisão para a finalidade e escopo profissional. | Psicometrista, curadoria e titular |
| WHO-5, publicação em português da OMS de 2024 | CC BY-NC-SA 3.0 na publicação da OMS. Conferir alcance da licença. | Estudo brasileiro de edição anterior | Correspondência textual e digital pendente | Conferir finalidade e adequação profissional após fechar a edição. | Curadoria, revisão jurídica e psicólogo |
| IPIP de 50 itens, edição inglesa | Direitos documentados para o original no dossiê | A versão brasileira usada no estudo ainda exige cotejo documental | Conferir identificação, chave e equivalência após o cotejo. | Resolver a origem da tradução antes de avaliar o uso pretendido. | Curadoria e autores |

O SIRE mostra esta fila no painel de curadoria e conserva seus
dossiês, o pacote IPIP e a bancada TPAE. As decisões científicas,
jurídicas e profissionais ainda impedem a aplicação da bateria.
[Prontidão instrumental](prontidao-instrumental.md) · [Pacote IPIP](revisao-humana-ipip.md)

As metas finais de 300+ subdomínios, 2.000+ características, 10.000+
indicadores e 400+ instrumentos seguem no plano. MacBook e iPhone
físicos requerem verificação do operador. [Checklist físico](alpha-operacao.md) · [Proteção administrativa da main](engenharia-ci.md)
