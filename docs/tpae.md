# Transcultural Psychometric Adaptation Engine

A etapa implementa a avaliação de recibos privados de adaptação. A
referência metodológica é a segunda edição das diretrizes da
International Test Commission. A primeira base de instrumentos
preserva as edições estrangeiras. Metadados, tradução preliminar,
adaptação revisada e evidência de validação têm estados distintos.
[Diretrizes da ITC](https://doi.org/10.1080/15305058.2017.1398166)

## Processo e permissões

`python3 scripts/tpae.py /pasta/privada/manifesto.json` avalia um
manifesto de metadados fora do checkout. Mantenha a pasta com modo
0700 e o manifesto com 0600. O verificador aceita IDs catalogados
no SKAE, SIRE ou registro. Direitos de tradução e reprodução
exigem pareceres humanos distintos por tipo de direito, com
fonte, responsável e escopo vinculados ao hash da edição e
da finalidade. O software confere vínculos e contratos.
A interpretação do direito e a conferência do documento
cabem ao revisor habilitado.

As duas traduções diretas possuem autores independentes e veem
somente a edição original autorizada. O reconciliador humano recebe
os dois artefatos. O retrotradutor recebe apenas o reconciliado.
Um especialista documenta equivalência semântica, conceitual e
cultural, preservação da escala de respostas e pontuação. As
etapas carregam hashes dos artefatos e dependências, além de
revisão da edição. Cada hash representa um artefato administrativo
com proveniência própria. Rascunhos, itens e tabelas de pontuação
ficam fora do manifesto e do repositório. A execução valida recibos.
Tradução e revisão humana são realizadas em uma estação autorizada.
Nenhuma integração envia itens ou dados do participante a modelos de IA.

A validação exige evidências documentadas de estrutura confirmatória,
confiabilidade e validade. Achados contrários ou evidência insuficiente
levam à abstenção. Um resultado simulado tem estado próprio.
O contrato encaminha o caso para revisão especializada e registra
a finalidade. Ativar aplicação no HIRS exige decisão operacional
separada pelo SIRE. O catálogo atual mantém os instrumentos bloqueados,
inclusive para exploração educacional com itens. A Academy apresenta
um exercício metodológico sem copiar itens de instrumentos.

## Protocolo piloto e verificação

1. Registre população, língua, desenho, consentimento, finalidade,
   critérios de interrupção e tratamento de dados ausentes. Garanta
   entrevistas cognitivas e documentação de decisões de adaptação.
2. Defina a estrutura e a estratégia de fatoração exploratória e
   confirmatória. Separe conjuntos ou use validação independente
   quando o tamanho e a qualidade da amostra permitirem.
3. Se o protocolo exigir TRI, preregistre dimensionalidade, função
   de resposta, parâmetros, regularização e critério de ajuste. Planeje
   DIF e invariância com grupos e condições identificáveis. Adote
   intervalos e controle de multiplicidade definidos no protocolo.
4. Se houver calibração bayesiana, registre priors, sensibilidade,
   diagnósticos de convergência e checagens preditivas. Relate
   confiabilidade e validade para a finalidade e a população do estudo.
   Mantenha as evidências favoráveis, contrárias e inconclusivas.
5. Deposite os pareceres nas etapas `piloto` e `validacao` com hashes
   de métodos e localização das evidências. O protocolo permite
   importar resultados metodológicos revisados. A estimação dos
   modelos psicométricos com dados de pesquisa é uma etapa posterior.

O HIO leva definições para a equivalência conceitual. SKAE e SIRE
identificam a edição e remetem direitos e validade a pareceristas.
O HIIE apresenta candidatos com seus limites. O ASIE usa cobertura
e deixa instrumentos bloqueados fora do planejamento. Parâmetros e
escores só podem chegar ao DCHIM após desenho, autorização e
validação compatíveis. A versão atual trabalha com dados sintéticos
nos testes e não executa avaliação psicométrica traduzida.

## Bancada privada de tradução

`scripts/tpae_workbench.py` permite importar um formulário autorizado,
distribuir pacotes cegos por etapa e registrar respostas no diretório
do caso. Os arquivos exigem permissões privadas. As gravações do
estado são atômicas e serializadas. Guarde a pasta fora do checkout.
A edição, a finalidade, as categorias de resposta e o contrato de
pontuação são vinculados aos hashes do original e dos recibos.

1. Em um arquivo privado, indique `items` por identificador, `labels`
   por categoria, `values` com o valor inteiro de cada categoria e
   `scoring` com o contrato já autorizado. `fingerprint FORMULARIO`
   produz os três hashes para instruir a verificação de direitos.
2. `init PASTA FORMULARIO MANIFESTO` exige os dois pareceres prévios
   vinculados à edição e finalidade. O comando valida os pareceres
   antes de ler e copiar o formulário. Use um diretório distinto
   para cada versão. O manifesto segue o contrato do TPAE.
3. `request PASTA ETAPA SAIDA` grava um pacote privado com somente
   as entradas da etapa. As traduções `direta_a` e `direta_b`
   recebem o mesmo original; a retrotradução recebe o reconciliado.
   O `record PASTA ETAPA PROPOSTA` exige autor, papel, documento e os
   hashes `response` e `scoring`. Os textos mantêm os mesmos IDs.
4. `compare PASTA SAIDA` produz sinais lexicais para divergências
   de redação, negação e numerais. O parecer de `equivalencia`
   exige decisão justificada por item e categoria, além do contrato
   de evidência. A distância lexical apoia triagem. Equivalência
   semântica e adequação cultural são julgamentos especializados.
5. `receipts PASTA SAIDA` exporta os metadados para continuar as
   etapas de piloto e revisão metodológica no verificador existente.

LM Studio e llama.cpp disponibilizam APIs compatíveis com Chat
Completions para execução local. A integração pode consumir o
pacote de uma etapa e produzir a proposta privada correspondente.
Esta entrega usa troca de arquivos e não requisita nenhum
serviço de IA. Uma adoção posterior deve registrar modelo, versão,
configuração, permissão específica e revisão humana por tradução.
[LM Studio local](https://lmstudio.ai/docs/developer/core/server) · [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)

O Mini-IPIP é candidato prioritário à bancada porque a política
oficial do IPIP autoriza uso, reprodução e tradução de seu material.
A versão brasileira de trabalho desta sessão é um rascunho de IA
mantido em pasta privada. O segundo tradutor, a reconciliação,
a retrotradução, a revisão qualificada e a validação empírica
permanecem pendentes. A aplicação e a pontuação continuam
desabilitadas. [Permissão IPIP](https://ipip.ori.org/newPermission.htm) · [Edição Mini-IPIP](https://ipip.ori.org/MiniIPIPTable.htm)

A operação `status` da bancada grava em um novo arquivo privado a
versão do caso, a etapa atual, as etapas recebidas e o estado de
revisão e autorização. O relatório pode ser consultado sem carregar
os textos no fluxo de curadoria pelo navegador. A operação trabalha
em modo de leitura sobre o caso. Uma tradução preliminar continua
sujeita à revisão e à evidência pertinentes.

```sh
python3 scripts/tpae_workbench.py status /pasta/privada/caso /pasta/privada/estado.json
```

`handoff` seleciona a próxima etapa do caso e gera um pacote privado
com as entradas estritamente necessárias. `record` recebe a proposta
assinada para a etapa. Depois da primeira tradução, a segunda recebe
somente o original. A reconciliação recebe o original e as duas
traduções. A retrotradução recebe somente o reconciliado. A revisão
especializada pode confrontar os artefatos anteriores mantendo a
escala e a chave registradas. A etapa seguinte é o protocolo de
piloto e exige trabalho humano e recibos externos à bancada.

```sh
python3 scripts/tpae_workbench.py handoff /pasta/privada/caso /pasta/privada/proxima-etapa.json
```

O ensaio automatizado usa um formulário criado para teste e verifica
as entradas visíveis por etapa, a separação dos papéis, a preservação
do original e a barreira para o piloto. O rascunho privado existente
do Mini-IPIP foi preservado. A segunda tradução humana e a revisão
especializada continuam pendentes. A frente paralela de edições
brasileiras identificadas segue no registro de prontidão.
[Prontidão instrumental](prontidao-instrumental.md)

Para a próxima rodada do Mini-IPIP, mantenha a tradução independente
cega e o formulário original identificado por hash. A reconciliação e
a retrotradução podem ser preparadas com os pacotes da bancada, sob
aprovação dos responsáveis. Em estudo futuro, associe os resultados
HPCL ao manifesto pelo identificador da edição, a finalidade, a
população, o protocolo e a versão do método. Registre plano de
amostragem, grupos, escala das âncoras e hipóteses de invariância
antes da coleta. Os ensaios sintéticos de duas dimensões verificam
cálculos e recuperação sob as hipóteses declaradas. A validade da
tradução exige o estudo aplicável.
[Revisão humana do IPIP](revisao-humana-ipip.md) · [HPCL](psicometria-computacional.md)
