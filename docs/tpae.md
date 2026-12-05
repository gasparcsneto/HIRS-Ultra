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
