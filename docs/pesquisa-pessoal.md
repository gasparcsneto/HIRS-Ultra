# Pesquisa pessoal e prontidão

O cadastro local usa um apelido e uma versão de consentimento separados do
questionário sintético e da importação digital. O perfil pertence ao único
laboratório do banco cifrado. O apelido identifica o caderno na interface.
O controle de acesso é o do dispositivo e do ambiente local, conforme o
modelo de ameaças. A interface oferece:

- Diário de observação, entrevista autobiográfica guiada e reflexão sobre
  contextos. São atividades originais de autorrelato e autorreflexão, sem
  pontuação psicométrica ou fins diagnósticos.
- Contexto declarado ou não informado, data de registro UTC, versão da
  atividade, versão e data do aceite associados a cada narrativa.
- Relatório de contagem por atividade, leitura e exclusão individual,
  exportação global e exclusão do caderno com o cadastro.
- Revogação que impede novas escritas. Registros anteriores continuam
  disponíveis para leitura, exportação e exclusão. Renovar o aceite
  permite novas escritas e preserva a proveniência das anteriores.
- Acesso à importação digital e à Academy, com consentimentos e fluxos
  independentes.

Narrativas de pesquisa pessoal são preservadas no SQLCipher e aparecem
no JSON de exportação a pedido do participante. O arquivo JSON fica em
claro e deve ser tratado como privado. O processamento do DPE mantém a
política própria de guardar contagens e descartar texto bruto. O DPE
1.1 registra linhas não vazias em importações novas e resume fontes por
dia UTC e contexto, separando indisponíveis e excluindo revogadas.
Registros antigos preservam ausência dessa medida, sem retropreenchimento.

O caminho a partir de um estado limpo é **Pesquisa pessoal → Cadastro
local → Novo registro → Relatório descritivo**. A pesquisa pode ser
cancelada a qualquer momento. Use um ambiente de confiança e evite
informações identificáveis de terceiros. A revogação ou exclusão do
banco ativo não apaga backups ou JSONs emitidos anteriormente.
O projeto continua sem contas compartilhadas, publicação de relatos,
análise semântica ou transferência de textos a serviços externos.

A alpha aceita planos de sessão e mantém contagens de planejadas,
encerradas e aguardando autorização. A classificação inicial é feita
pelo participante. Encerrar um plano registra uma decisão operacional.
A avaliação psicométrica planejada permanece bloqueada para execução
e encerramento até existir autorização na aplicação.
