# Experiência móvel, estabilização da alpha e confiabilidade

## Navegação e investigação

A revisão parte do PR #26 no SHA `0055b4d2091429aaf596c465a67c7327c35d9630`. A navegação móvel coloca **Início**, **Investigar**, **Atlas**, **Histórico** e **Mais** na barra inferior. **Mais** abre uma caixa de diálogo nativa com registros, biblioteca, métodos, instrumentos e segurança. O foco entra no diálogo e retorna ao botão ao fechar. A orientação horizontal em telas baixas mantém a barra inferior. As margens usam as áreas seguras fornecidas pelo navegador. No desktop, a barra lateral pode ser recolhida com os ícones ainda disponíveis e identificados por nome acessível. Em 1440 px a coluna lateral passa de 247 para 72 px, liberando 175 px para a área central.

A visão geral distingue a próxima atividade sugerida da atividade em andamento. O atalho leva o foco ao plano, onde o participante decide se inicia ou retoma. As tarefas automatizadas mostram o progresso das tentativas. As seis perspectivas do Atlas preservam os vínculos, e as observações aparecem com tipo de resultado, contexto e data em linhas separadas. Os cinco relatórios fictícios continuam separados das evidências pessoais. A revisão não introduz pontuação psicológica. [Auditoria dos protocolos](auditoria-protocolos-alpha.md) · [Métodos do Atlas](atlas-integrado.md)

## Inspeção de interface

As capturas usam o mesmo roteiro HIRS Advanced com um perfil fictício, orçamento de 95 minutos, uma conclusão descritiva e um vínculo de evidência. Os navegadores foram Chromium desktop e WebKit com perfil de iPhone, em Linux. A comparação usa a mesma escala de CSS e registra a posição do início de `main`, sem contar a barra inferior como espaço tomado no topo.

| Configuração | Início de `main` antes | Início de `main` depois | Navegação inferior depois |
| --- | ---: | ---: | ---: |
| Desktop 1440 × 1000 | 72 px | 72 px | Inativa |
| Retrato 390 × 844 | 476 px | 58 px | 60 px no perfil emulado |
| Paisagem 844 × 390 | Sem medição da base | 58 px | 60 px no perfil emulado |

A comparação em 390 px registra 418 px adicionais no topo da área de conteúdo. A matriz 320, 375, 390, 430, 768, 1024 e 1440 px verifica rolagem horizontal, fontes padrão e alternativa, textos longos, tabelas e gráficos. O ensaio de navegação testa ordem de teclado, foco ao abrir e fechar **Mais**, saída por Escape, mudança de página, controles laterais e barra inferior em retrato e paisagem. Os alvos da barra têm pelo menos 44 × 44 px nas larguras móveis ensaiadas e a asserção de contraste dos rótulos usa a relação mínima de 4,5:1. Em MacBook e iPhone físicos, ainda é preciso conferir áreas seguras, teclado, leitor de tela, mudança de orientação e retomada em Safari. [Testes da interface](../web/e2e/phase0.spec.ts) · [Checklist físico](alpha-operacao.md)

Na primeira rodada da matriz, o seletor do diário também encontrava os rótulos recém-introduzidos na navegação. O teste agora seleciona o campo pelo nome acessível e pelo papel do controle. As verificações de consentimento, registro, vínculo, exportação e exclusão do fluxo foram preservadas.
O teste da tarefa de palavras confere o tipo de resultado e o método no mesmo registro visual após a separação dos rótulos no Atlas.
No WebKit, o teste passou a esperar a navegação aparecer depois da autenticação antes de escolher a variante móvel ou desktop. Sem essa espera, alguns ensaios procuravam o menu desktop durante o carregamento da aplicação móvel.
O teste do DCHIM aguarda a primeira computação psicométrica quando o servidor ainda está frio. A asserção continua exigindo a saída do modelo na interface.
Na primeira CI do PR #27, as fontes dos runners levaram o início do conteúdo a aproximadamente 94 px em ambos os navegadores, acima do limite de 90 px. O cabeçalho móvel usa agora colunas fixas para a versão e a saída, com o espaço restante destinado ao título. A regressão foi registrada no EFM e a asserção também passa a testar um título em fonte maior a 320 px. Em paisagem baixa, o espaçamento foi reduzido para aproximar o atalho da primeira tela. [Registro EFM](../catalog/engineering-failures.json)

## Tarefas e expansão científica

A biblioteca preserva 50 protocolos, dos quais 33 roteiros, quatro tarefas automatizadas e 13 atividades externas. Os próximos desenhos a investigar usam estímulos inéditos e resultados observáveis. Os tempos dependem do navegador e do método de entrada. Nenhum desenho deste quadro é instrumento disponível para aplicação psicométrica. [Limites dos tempos de software](processos-cognitivos.md)

| Área | Possível desenho original | Decisão de revisão |
| --- | --- | --- |
| Atenção | Detecção descritiva em blocos visuais breves com alvos esparsos | Fixar frequência, registrar omissões e conferir efeitos de distração e visibilidade. |
| Memória | Recuperar sequências inéditas após intervalo declarado | Separar intervalo, repetição de material, acertos e estratégias declaradas. |
| Aprendizagem | Praticar uma regra com retorno e aplicá-la a exemplos novos sem retorno | Separar desempenho durante a prática, retenção e transferência. |
| Metacognição | Registrar confiança antes do retorno em cada tentativa | Manter respostas omitidas e exigir tentativas suficientes para perfis de calibração. |
| Decisão | Escolher entre alternativas de cenário fictício com consequências explícitas | Manter cenários sem decisões reais e comparar apenas condições predefinidas. |
| Criatividade | Produzir alternativas sob restrições simples de material ou uso | Exigir critérios de codificação e revisão independente antes de qualquer comparação. |

O Atlas 0.21.0 contém 50 macrodomínios, 203 subdomínios, 984 construtos, facetas e nuances, e 345 indicadores candidatos. O novo lote distingue desempenho na prática, sondagem após intervalo e transferência, e explicita julgamentos de habilidade, benevolência e integridade no contexto organizacional. Os indicadores locais registram episódios e condições de observação. Os marcos de 1.200 características e 500 indicadores seguem abertos. [Lote reproduzível](../catalog/sources/hio-aprendizagem-confianca.tsv) · [Soderstrom e Bjork](https://doi.org/10.1177/1745691615569000) · [Mayer, Davis e Schoorman](https://doi.org/10.5465/amr.1995.9508080335)

O SKAE preserva 211 identidades rastreáveis, com 158 documentadas e 53 provisórias. Foram documentados quatro registros antes provisórios pelos depósitos DataCite de IVS, KVE, SANB-5 e CFI. A ficha de SANB-5 distingue a forma alemã de cinco itens. A ficha de CFI preserva a distinção em relação à Cognitive Flexibility Scale. A documentação do depósito resolve a identidade bibliográfica, com direitos, versões brasileiras, uso digital e aplicação ainda sob curadoria. [Manifesto de linhagem](../catalog/skae-lineage.json)

## Confiabilidade nas extremidades

O HPCL 1.7.0 acrescenta um diagnóstico condicional à montagem com reserva. Reestima as mesmas formas e respostas com o prior normal nominal, uma normal de desvio padrão multiplicado por √3 e uma Student t de três graus de liberdade com escala igual ao desvio padrão nominal. Os dois priors ampliados têm a mesma variância antes do truncamento pela grade de −5 a 5. No braço com itens perturbados, também compara a verossimilhança nominal à integração de erros no log da discriminação e na dificuldade por quadratura normal de três pontos em cada dimensão. É uma sensibilidade com variâncias do simulador, sem aprender parâmetros comuns à coorte. A seleção dos itens, o banco, as sementes, os critérios de viabilidade e a cobertura de referência permanecem idênticos.

| Região nas 18 montagens com cobertura marginal nominal | Observações eixo-forma | Informação nominal média no valor gerador | Cobertura nominal | Normal ampliada | Student t3 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Abaixo de −1,5 | 270 | 1,15 | 69,6% | 89,3% | 80,7% |
| Centro | 4.122 | 1,16 | 95,1% | 94,9% | 94,9% |
| Acima de +1,5 | 216 | 1,09 | 66,7% | 94,4% | 88,0% |

A cobertura agregada favorece o centro. Nas extremidades, o viés nominal deslocou a estimativa para o centro em 0,89 na cauda inferior e 0,99 na superior. A normal ampliada reduziu esse viés e alargou os intervalos. A t3 também melhorou a cobertura nessas duas caudas, com desempenho inferior à normal ampliada nesta amostra e grade. A informação entregue nas caudas foi próxima ou inferior à do centro. Em 483 observações eixo-forma nas extremidades do braço com itens perturbados, integrar a incerteza elevou a largura média de 2,16 a 2,22 e a cobertura passou de 63,6% para 63,1%. As mesmas pessoas aparecem em comprimentos distintos, e as 18 montagens foram selecionadas pelo desempenho marginal. As proporções são descritivas e não estimam garantia populacional nem calibram um banco real. Mantêm-se a abstenção e o bloqueio de CAT e MCAT reais. [Comparação reproduzível](../scripts/compare_atlas_research.py)

## Operação privada

A prévia usa um portal HTTPS autenticado do Cloud e uma sessão local do HIRS. O armazenamento de demonstração é isolado, com chaves privadas e somente dados sintéticos. O titular recebe o endereço e o procedimento de encerramento no canal privado. A candidata preserva as onze migrações, exportação 1.15.0, backup cifrado, restauração, recuperação de acesso e exclusão. O procedimento administrativo para a proteção da `main` segue disponível. A execução em aparelhos físicos depende do operador. [Operação privada](alpha-operacao.md) · [Proteção administrativa](engenharia-ci.md)
