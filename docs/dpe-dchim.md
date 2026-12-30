# Psicologia digital, DPE e DCHIM

A psicologia digital trata o meio digital como contexto de comportamento,
interação e produção de medida. O Digital Psychometrics Engine (DPE) organiza a
aquisição autorizada, a qualidade, a proveniência e a validação dos sinais.
O Dynamic Contextual Human Identity Model (DCHIM) é o núcleo de especificação e
comparação dos modelos que usam observações autorizadas. Ambos atravessam os
24 módulos já definidos. Os fluxos de consentimento, instrumentos, relatório e
ontologia da Fase 0 continuam disponíveis.

## Digital Psychometrics Engine

| Submódulo | Responsabilidade | Dependências principais |
| --- | --- | --- |
| Psicometria digital | Operacionalização, unidade, precisão, efeitos de dispositivo e equivalência de medida | PSYCHOMETRICS, DIGITAL |
| Personalidade digital | Hipóteses sobre manifestações de traços por canal e situação, com validade incremental | NUANCES, PSYCHOMETRICS |
| Fenotipagem digital | Eventos e agregações observáveis, cobertura e mecanismos de ausência | DIGITAL, COGNITION |
| Linguístico | Características justificadas para idioma e tarefa. Texto bruto sujeito a autorização própria | LANGUAGE |
| Contextual | Definição prospectiva de situação, ambiente, dispositivo e método de medida | CONTEXT |
| Temporal | Ordem, janelas, lacunas, fuso, agregação e alinhamento temporal | DYNAMICS, LONGITUDINAL |
| Identidade | Proveniência de relações e hipóteses no Atlas, com versões e revisão | IDENTITY, ONTOLOGY, GRAPH |
| Comportamental | Observações e protocolos experimentais, incluindo condições de medida | BEHAVIOR, EXPERIMENTS |
| Validação | Avaliação de qualidade, estabilidade, calibração e validade para o uso | VALIDATION, EVIDENCE |
| Privacidade | Consentimento por finalidade, mínimo de dados, retenção e exclusão em cadeia | PRIVACY, AUDIT |

### Fronteira de processamento

O participante pode declarar uma fonte indisponível ou autorizar uma
importação pontual de até 16 KiB em UTF-8. O laboratório aceita texto
colado, TXT, um vetor JSON de objetos com `texto` ou CSV com essa coluna.
Ele processa o texto em memória local e persiste contagens e metadados
no banco cifrado, com contexto e tema facultativos, data de ingestão e
versões do extrator e do consentimento. A revogação elimina os campos
medidos e desvincula a fonte. A exclusão remove o registro.

O extrator 1.5.0 separa oito contagens e índices com definições próprias
no Atlas. A contagem de formas distintas mantém a caixa original e o
MATTR usa minúsculas, janelas deslizantes de vinte unidades
alfanuméricas e ausência explícita em textos mais curtos. Bloco de
linhas, unidade de importação e sequência alfanumérica têm regras
distintas. Os links do painel apontam para definições do catálogo da
versão medida, sem carregar identificador da fonte ou criar um vínculo
de evidência automaticamente. A data do histórico é de ingestão.
[Folha dos observáveis do DPE](../catalog/sources/hio-observaveis-do-extrator-dpe.tsv) · [Referência para MATTR](https://doi.org/10.1080/09296171003643098)

O resumo diário separa contexto declarado, formato de origem e versão
do extrator. A taxa de pontuação por 100 palavras divide a soma de
marcas pela soma das palavras das fontes que registraram ambas as
contagens e contêm ao menos uma palavra. Uma fonte só de pontuação
continua no total de marcas. A taxa fica indisponível quando o grupo
carece de denominador. O navegador calcula essa descrição a partir das
contagens autorizadas. O banco mantém somente os campos existentes.

A demonstração de modelos DPE/DCHIM usa uma série sintética criada
pelo servidor, com ticks regulares, contexto binário, método fixo e
ausências explícitas. A API lê o relatório em memória e independe do
banco do laboratório. Os registros importados e as contagens do DPE
são observações do artefato textual. Inferências sobre personalidade
ou saúde exigem evidência sobre população, canal, idioma, contexto e
método. Novas periodicidades, retenções e usos dependem de adesão por
fonte e finalidade, com acessos e versões registrados.

## Dynamic Contextual Human Identity Model

Na arquitetura conceitual, o **traço** é um componente estável sob uma escala e
janela justificadas. O **estado** é um componente transitório. O **contexto**
registra as condições da medição. O **histórico** preserva informação disponível
até cada instante, inclusive lacunas e mudanças de método. O **grafo dinâmico**
registra relações tipadas, com origem, vigência, direção quando definida e
incerteza. Incerteza de medida e de estimação acompanha toda previsão ou hipótese.

Um tensor pode indexar pessoa, tempo, contexto, canal, método e indicador,
com máscara de ausência e chaves para metadados. Seu preenchimento e seus
fatores descrevem a representação escolhida. Os pressupostos, a
verossimilhança e o desenho de validação pertencem aos modelos que a consomem.
Relações registradas no grafo também precisam de evidência independente para
sustentar uma interpretação.

A arquitetura permite famílias com contrato comum de ajuste, previsão,
abstenção e relatório. Cada família especifica a janela de treino, covariáveis
disponíveis no instante de previsão, escala e âncoras, regularização, estrutura
de erro, teste de identificabilidade, métricas e metadados de reprodução.
O contrato executável compartilha métricas, previsão e abstenção
entre famílias. Um campo tipado carrega os diagnósticos específicos de cada
família. Coeficientes gaussianos, transformação da defasagem e posto do desenho
ficam nesse campo. Um modelo futuro pode consumir relações versionadas do
grafo depois que forem definidas suas implicações para previsão e
identificabilidade. A resolução temporal desse grafo deverá conferir
simultaneamente a vigência da relação e quando a informação se tornou disponível
ao modelo. Na primeira fatia, a interface comum compara modelos observáveis
de pequena dimensão.

## Critérios de aceitação por etapa

1. **Baseline sintético.** Validar a ordem, a escala, as ausências e a fonte.
   Comparar modelos no mesmo alvo e corte temporal, sem usar resultados
   futuros na padronização. Exigir suporte dos contextos e posto do desenho
   antes de aplicar regularização. Recuperar parâmetros conhecidos em séries
   sintéticas. Verificar log-verossimilhança preditiva, RMSE, cobertura empírica
   e verificações preditivas posteriores. Emitir motivo de abstenção quando
   faltar informação. Números e limiares desta demonstração são decisões de
   engenharia experimentais.
2. **Mensuração e estados.** Definir identificabilidade estrutural, escala e
   âncoras antes de ajustar. Simular variações de tamanho, ruído, deriva,
   efeitos de método, irregularidade e mecanismos de ausência. Avaliar
   recuperação, sensibilidade a priors e pré-processamento, calibração e
   qualidade temporal. Revisar externamente os parâmetros de mensuração quando
   exigido. Evitar assinar conclusões de traço e estado quando os componentes
   forem confundíveis.
3. **Ampliação.** Justificar cada família pelo desenho e pela pergunta.
   Comparar com os baselines em janelas futuras, com métricas e critérios de
   ganho definidos previamente. Verificar calibração e desempenho por método
   e contexto quando houver suporte. Exigir estabilidade, reprodutibilidade
   e ganho útil com custo aceitável. Reter o baseline ou abster-se quando os
   critérios não forem atendidos.
4. **Causalidade.** Registrar intervenções e hipóteses de identificação,
   inclusive temporalidade, confundimento, condições de positividade e
   interferência. Confirmar que o desenho permite estimar o efeito e testar
   explicações concorrentes. Arestas e coeficientes observacionais permanecem
   descritivos ou preditivos.

Para o laboratório individual, use modelos pequenos ou parâmetros externos
verificados para a população e a finalidade. As metas de catalogação não
definem quantos parâmetros latentes podem ser estimados com uma pessoa.

## Recortes do grafo experimental do Atlas

A consulta inicial usa apenas anotações sintéticas ligadas a revisões
específicas da ontologia. Cada aresta tem ID estável e revisões ordenadas
pelo instante em que ficaram disponíveis. A consulta recebe o instante de
vigência e o limite de informação que o modelo poderia ter conhecido.
Para cada ID, tome primeiro a revisão mais recente disponível e então
verifique a vigência em intervalo de limite superior exclusivo. Assim
uma revisão que encerra uma relação não reativa a versão anterior.
Uma anotação nova com vigência retroativa não aparece em consultas cujo
limite de informação é anterior ao seu registro.

As arestas exibem origem e revisão. Elas descrevem anotações simuladas,
sem pesos empíricos ou interpretação psicológica. A demonstração aceita
somente instantes da própria série de teste e permite consultar cortes pelo
Atlas. Modelos de previsão ainda não consomem arestas nesta etapa.

A consolidação acrescentou uma rota separada de ingestão local por fonte
para texto. O consentimento, a descrição do arquivo ou colagem e as
contagens têm ciclo independente do experimento sintético. Nenhum
indicador de texto alimenta os modelos DCHIM. O experimento bayesiano
também usa um gerador separado e estima dinâmica escalar sob âncoras
conhecidas. [Implementação e limites](consolidacao.md)
