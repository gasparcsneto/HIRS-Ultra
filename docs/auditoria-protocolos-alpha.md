# Inventário dos 50 protocolos originais

A biblioteca HMAA 1.4.0 oferece 33 roteiros guiados, quatro tarefas de navegador e 13 atividades executadas fora da interface. Todos dependem de consentimento e de um plano elegível. A conclusão de uma atividade externa pode exigir caderno ou evidência vinculada. Os macros abaixo são os ancestrais do escopo e do alvo do protocolo. Os indicadores são o alvo direto ou os que o operacionalizam no catálogo. Nenhum protocolo depende de um provedor externo. [Catálogo versionado](../catalog/hmaa-protocols.json) · [Relatório de usabilidade](auditoria-previa-alpha.md)

## 1. Descrever um episódio e uma pergunta

- **Nível mínimo e escopo** · 1 · Uso do tempo · `atus-diario-episodios`.
- **Finalidade** · Identificar um episódio que mereça investigação.
- **Execução** · Atividade externa com registro local, 7 min estimados.
- **Atlas** · Alvo `atus-episodio-categoria`. Indicadores · Categoria de atividade do episódio (`atus-episodio-categoria`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Registrar episódio, contexto e uma pergunta com redação própria.
- **Limitação** · O relato retrospectivo pode omitir detalhes.
- **Dependências** · A autorreflexão livre permanece disponível como atividade de entrada sem obrigar um vínculo.
- **Proveniência** · `diario_episodio_relevante`, edição 1.0.0, roteiro 1.0.0.

## 2. Registrar luz ou som em uma atividade

- **Nível mínimo e escopo** · 2 · Ambiente físico · `cif-e2-fisico`.
- **Finalidade** · Documentar uma condição sensorial enquanto uma atividade acontece.
- **Execução** · Atividade externa com registro local, 8 min estimados.
- **Atlas** · Alvo `hirs-condicao-luminosa`. Indicadores · Iluminação registrada em episódio (`hirs-condicao-luminosa`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Registrar a ocasião e vincular no Atlas a iluminação ou fonte sonora observada.
- **Limitação** · Iluminação e som relatados dependem das condições locais e do método de registro.
- **Dependências** · O acompanhamento é feito no ambiente e permite relacionar luz ou som, conforme a ocorrência. Exige evidência compatível vinculada no Atlas.
- **Proveniência** · `observar_condicoes_do_local`, edição 1.0.0, roteiro 1.0.0.

## 3. Responder a uma entrevista de autorreflexão

- **Nível mínimo e escopo** · 3 · Interação social · `cif-d7-interacao`.
- **Finalidade** · Distinguir sequência de uma troca e explicação do seu desfecho.
- **Execução** · Atividade externa com registro local, 10 min estimados.
- **Atlas** · Alvo `hirs-acao-observada-interacao`. Indicadores · Ação própria e consequência observada em uma interação (`hirs-acao-observada-interacao`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Anotar a situação, a ação, o que foi observado e uma explicação alternativa.
- **Limitação** · O próprio relato não confirma intenções de outras pessoas.
- **Dependências** · A entrevista de entrada permanece aberta e admite omissões sem obrigar um vínculo.
- **Proveniência** · `entrevista_sobre_interacao`, edição 1.0.0, roteiro 1.0.0.

## 4. Comparar duas ordens de execução

- **Nível mínimo e escopo** · 4 · Funções executivas · `cif-d2-tarefas`.
- **Finalidade** · Comparar o registro de execução de duas ordens de ações.
- **Execução** · Atividade externa com registro local, 14 min estimados.
- **Atlas** · Alvo `hirs-realizou-tarefa`. Indicadores · Realização observada de tarefa (`hirs-realizou-tarefa`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Anotar ordem, duração e desvios e vincular um registro contextual no Atlas.
- **Limitação** · Prática e ordem podem influenciar a diferença.
- **Dependências** · A duração pertence ao ambiente da execução e às repetições registradas no caderno. Exige evidência compatível vinculada no Atlas.
- **Proveniência** · `comparar_execucao_com_e_sem_alternancia`, edição 1.0.0, roteiro 1.0.0.

## 5. Revisar evidências de apoio em dois contextos

- **Nível mínimo e escopo** · 5 · Vínculos interpessoais · `cif-e3-apoio`.
- **Finalidade** · Revisar como as fontes registram apoio em duas ocasiões.
- **Execução** · Atividade externa com registro local, 15 min estimados.
- **Atlas** · Alvo `hirs-apoio-episodio`. Indicadores · Apoio recebido no episódio (`hirs-apoio-episodio`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Revisar as fontes e registrar lacunas e discordâncias, com um vínculo no Atlas.
- **Limitação** · Relatos de contextos diferentes podem ter oportunidades diferentes de apoio.
- **Dependências** · O protocolo exige consulta a fontes em dois contextos e permanece ligado à revisão no Atlas. Exige evidência compatível vinculada no Atlas.
- **Proveniência** · `revisar_evidencias_de_apoio`, edição 1.0.0, roteiro 1.0.0.

## 6. Registrar uma atividade habitual

- **Nível mínimo e escopo** · 1 · Uso do tempo · `atus-diario-episodios`.
- **Finalidade** · Distinguir o tipo de atividade e o que a precedeu no dia.
- **Execução** · Roteiro interativo de 3 etapas, 4 min estimados.
- **Atlas** · Alvo `atus-episodio-categoria`. Indicadores · Categoria de atividade do episódio (`atus-episodio-categoria`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Conservar a categoria e o episódio em um registro do caderno vinculado ao Atlas.
- **Limitação** · Uma ocorrência é insuficiente para estimar a frequência de um hábito.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `rotina_uma_atividade`, edição 1.0.0, roteiro 1.0.0.

## 7. Descrever por que começou uma tarefa

- **Nível mínimo e escopo** · 1 · Motivação · `sdt-regulacoes`.
- **Finalidade** · Registrar uma razão declarada antes de interpretá-la.
- **Execução** · Roteiro interativo de 3 etapas, 5 min estimados.
- **Atlas** · Alvo `sdt-razao-relatada`. Indicadores · Razão declarada para uma atividade (`sdt-razao-relatada`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Registrar motivo e ocasião no caderno e selecionar seu vínculo no Atlas.
- **Limitação** · Uma frase pode reunir razões diferentes e não identifica uma regulação latente.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `motivo_tarefa`, edição 1.0.0, roteiro 1.0.0.

## 8. Descrever a própria ação num episódio

- **Nível mínimo e escopo** · 1 · Identidade pessoal · `narrativa-identidade`.
- **Finalidade** · Isolar uma ação própria num relato breve.
- **Execução** · Roteiro interativo de 3 etapas, 6 min estimados.
- **Atlas** · Alvo `narrativa-agencia-episodio`. Indicadores · Ação própria mencionada no relato (`narrativa-agencia-episodio`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular ao Atlas o registro contextual contendo ação e consequência.
- **Limitação** · O autorrelato é reconstruído e pode omitir ações de outras pessoas.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `episodio_uma_acao`, edição 1.0.0, roteiro 1.0.0.

## 9. Anotar uma obrigação de uma ocasião

- **Nível mínimo e escopo** · 1 · Comportamento cotidiano · `diamonds`.
- **Finalidade** · Registrar o que a situação exigia segundo o participante.
- **Execução** · Roteiro interativo de 3 etapas, 4 min estimados.
- **Atlas** · Alvo `diamonds-dever-registrado`. Indicadores · Obrigação descrita na ocasião (`diamonds-dever-registrado`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular o registro da ocasião a uma obrigação descrita no Atlas.
- **Limitação** · Exigências registradas representam a situação relatada pelo participante.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `demanda_imediata`, edição 1.0.0, roteiro 1.0.0.

## 10. Explicitar o critério de uma escolha

- **Nível mínimo e escopo** · 1 · Tomada de decisão · `admc-regras-normas`.
- **Finalidade** · Distinguir a regra declarada da escolha praticada.
- **Execução** · Roteiro interativo de 3 etapas, 6 min estimados.
- **Atlas** · Alvo `hirs-regras-explicitas`. Indicadores · Concordância com regra explícita (`hirs-regras-explicitas`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Guardar regra, alternativas e escolha no caderno e vincular a anotação.
- **Limitação** · Preferências relevantes podem ficar fora da regra escolhida.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `criterio_decisao`, edição 1.0.0, roteiro 1.0.0.

## 11. Anotar o horário de início de uma prática

- **Nível mínimo e escopo** · 2 · Uso do tempo · `atus-diario-episodios`.
- **Finalidade** · Separar horário registrado de lembrança aproximada.
- **Execução** · Roteiro interativo de 3 etapas, 6 min estimados.
- **Atlas** · Alvo `atus-episodio-inicio`. Indicadores · Horário de início do episódio (`atus-episodio-inicio`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular um episódio com horário e critério de início ao Atlas.
- **Limitação** · O próprio ato de acompanhar o horário pode alterar a rotina.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `horario_de_inicio`, edição 1.0.0, roteiro 1.0.0.

## 12. Cronometrar um bloco de estudo

- **Nível mínimo e escopo** · 2 · Uso do tempo · `atus-diario-episodios`.
- **Finalidade** · Descrever o tempo ativo de estudo numa ocasião.
- **Execução** · Roteiro interativo de 3 etapas, 8 min estimados.
- **Atlas** · Alvo `atus-episodio-duracao`. Indicadores · Duração do episódio (`atus-episodio-duracao`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Guardar duração e regra sobre pausas no caderno e vincular o registro.
- **Limitação** · Duração observada não mede aprendizagem nem qualidade de estudo.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `tempo_de_estudo`, edição 1.0.0, roteiro 1.0.0.

## 13. Registrar um apoio recebido

- **Nível mínimo e escopo** · 2 · Vínculos interpessoais · `cif-e3-apoio`.
- **Finalidade** · Descrever uma ação concreta de apoio.
- **Execução** · Roteiro interativo de 3 etapas, 8 min estimados.
- **Atlas** · Alvo `hirs-apoio-episodio`. Indicadores · Apoio recebido no episódio (`hirs-apoio-episodio`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Guardar data, contexto e ação no caderno e vincular a observação.
- **Limitação** · A quantidade de ajuda pode refletir necessidades diferentes entre episódios.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `entrada_de_apoio`, edição 1.0.0, roteiro 1.0.0.

## 14. Listar alternativas para um problema de aprendizagem

- **Nível mínimo e escopo** · 2 · Memória · `chc21-glr-recuperar`.
- **Finalidade** · Inspecionar propostas distintas para um objetivo de aprendizagem.
- **Execução** · Roteiro interativo de 3 etapas, 7 min estimados.
- **Atlas** · Alvo `chs-fluencia-ideias`. Indicadores · Ideias distintas numa janela declarada (`chs-fluencia-ideias`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular o registro com alternativas e regra de distinção.
- **Limitação** · A contagem depende da regra de agrupamento e do conteúdo da tarefa.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `alternativas_em_estudo`, edição 1.0.0, roteiro 1.0.0.

## 15. Registrar uma condição sonora durante uma tarefa

- **Nível mínimo e escopo** · 2 · Ambiente físico · `cif-e2-fisico`.
- **Finalidade** · Distinguir presença de uma fonte sonora e relato de percepção.
- **Execução** · Roteiro interativo de 3 etapas, 7 min estimados.
- **Atlas** · Alvo `hirs-condicao-acustica`. Indicadores · Fonte sonora no episódio (`hirs-condicao-acustica`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular a anotação contextual ao indicador de som.
- **Limitação** · Uma descrição de som não substitui medição de intensidade.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `pratica_com_som`, edição 1.0.0, roteiro 1.0.0.

## 16. Entrevistar-se sobre a sequência de um episódio

- **Nível mínimo e escopo** · 3 · Identidade pessoal · `reese-coerencia`.
- **Finalidade** · Separar o que ocorreu antes, durante e depois de um acontecimento.
- **Execução** · Roteiro interativo de 3 etapas, 10 min estimados.
- **Atlas** · Alvo `reese21-ordem-relato`. Indicadores · Marcas de sequência entre acontecimentos (`reese21-ordem-relato`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular a sequência com data e indicação de trechos incertos.
- **Limitação** · Ordem relatada pode divergir do que ocorreu e não estabelece causalidade.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `entrevista_sequencia`, edição 1.0.0, roteiro 1.0.0.

## 17. Entrevistar-se sobre uma meta voluntária

- **Nível mínimo e escopo** · 3 · Motivação · `sdt-regulacoes`.
- **Finalidade** · Investigar razões diferentes em uma meta pessoal.
- **Execução** · Roteiro interativo de 3 etapas, 10 min estimados.
- **Atlas** · Alvo `sdt-razao-relatada`. Indicadores · Razão declarada para uma atividade (`sdt-razao-relatada`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular o relato contextual ao registro de razões declaradas.
- **Limitação** · Razões podem mudar com as opções e o momento da pergunta.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `entrevista_meta`, edição 1.0.0, roteiro 1.0.0.

## 18. Contrastar ação e interpretação de um episódio

- **Nível mínimo e escopo** · 3 · Identidade pessoal · `reese-coerencia`.
- **Finalidade** · Expor a diferença entre a ação narrada e o sentido atribuído a ela.
- **Execução** · Roteiro interativo de 3 etapas, 11 min estimados.
- **Atlas** · Alvo `reese21-tempo-e-lugar`. Indicadores · Presença de tempo e lugar no relato (`reese21-tempo-e-lugar`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular no Atlas o relato que distingue ação e interpretação.
- **Limitação** · Uma interpretação retrospectiva pode mudar com a formulação da pergunta.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `entrevista_identidade`, edição 1.0.0, roteiro 1.0.0.

## 19. Registrar uma previsão antes do desfecho

- **Nível mínimo e escopo** · 3 · Julgamento sob incerteza · `admc-probabilidade`.
- **Finalidade** · Separar confiança antecipada e resultado posterior.
- **Execução** · Roteiro interativo de 3 etapas, 8 min estimados.
- **Atlas** · Alvo `hirs-previsao-confianca`. Indicadores · Confiança declarada em cada previsão (`hirs-previsao-confianca`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular a previsão datada, ainda que o desfecho permaneça pendente.
- **Limitação** · Um único desfecho não estima calibração da confiança.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `previsao_registrada`, edição 1.0.0, roteiro 1.0.0.

## 20. Comparar dois modos usados para explicar uma tarefa

- **Nível mínimo e escopo** · 3 · Comunicação · `cif-d3-expressao`.
- **Finalidade** · Registrar diferenças observáveis entre modos de comunicação.
- **Execução** · Atividade externa com registro local, 9 min estimados.
- **Atlas** · Alvo `hirs-modo-comunicacao`. Indicadores · Modo de comunicação observado (`hirs-modo-comunicacao`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Vincular uma anotação com os dois modos e trechos comparáveis.
- **Limitação** · Esforço, revisão e ordem diferem entre escrita e fala espontânea.
- **Dependências** · As duas produções precisam ser feitas ou comparadas em seus meios originais. Exige evidência compatível no caderno.
- **Proveniência** · `observar_meio_comunicacao`, edição 1.0.0, roteiro 1.0.0.

## 21. Alternar locais para uma leitura simples

- **Nível mínimo e escopo** · 4 · Ambiente físico · `cif-e2-fisico`.
- **Finalidade** · Investigar como uma condição ambiental é registrada em duas situações próximas.
- **Execução** · Atividade externa com registro local, 13 min estimados.
- **Atlas** · Alvo `hirs-condicao-luminosa`. Indicadores · Iluminação registrada em episódio (`hirs-condicao-luminosa`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Guardar condições, ordem e duração no caderno e vincular uma observação ao Atlas.
- **Limitação** · Locais diferem em diversos aspectos. Medidas descritivas não isolam o efeito da luz.
- **Dependências** · A execução envolve locais físicos e uma segunda ocasião. Conserve a comparabilidade do material. Exige evidência compatível no caderno.
- **Proveniência** · `alternar_local_de_leitura`, edição 1.0.0, roteiro 1.0.0.

## 22. Contrastar duas regras em uma decisão simples

- **Nível mínimo e escopo** · 4 · Tomada de decisão · `admc-regras-normas`.
- **Finalidade** · Descrever como uma mudança de regra modifica a escolha.
- **Execução** · Roteiro interativo de 3 etapas, 12 min estimados.
- **Atlas** · Alvo `hirs-regras-explicitas`. Indicadores · Concordância com regra explícita (`hirs-regras-explicitas`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular o registro com alternativas, regras, ordem e saídas observadas.
- **Limitação** · A primeira aplicação pode influenciar a segunda e o ensaio não generaliza para escolhas importantes.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `testar_mudanca_de_regra`, edição 1.0.0, roteiro 1.0.0.

## 23. Revisar a mesma ideia em duas ocasiões

- **Nível mínimo e escopo** · 4 · Criatividade · `ocde-criatividade-revisao`.
- **Finalidade** · Comparar mudanças documentadas num mesmo artefato.
- **Execução** · Atividade externa com registro local, 14 min estimados.
- **Atlas** · Alvo `hirs-revisao-de-ideia`. Indicadores · Alteração entre versões de uma proposta (`hirs-revisao-de-ideia`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Vincular no Atlas a anotação que identifica as duas versões e a mudança.
- **Limitação** · A revisão pode depender de familiaridade e de tempo disponível, além da estratégia escolhida.
- **Dependências** · O protocolo depende de dois artefatos em datas distintas. Preservar os dois exemplares originais. Exige evidência compatível no caderno.
- **Proveniência** · `comparar_revisao_da_ideia`, edição 1.0.0, roteiro 1.0.0.

## 24. Registrar a mesma prática em mais de um dia

- **Nível mínimo e escopo** · 4 · Uso do tempo · `atus-diario-episodios`.
- **Finalidade** · Distinguir variação entre ocasiões de mudanças no modo de medir.
- **Execução** · Atividade externa com registro local, 12 min estimados.
- **Atlas** · Alvo `atus-episodio-duracao`. Indicadores · Duração do episódio (`atus-episodio-duracao`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Vincular uma observação e registrar separadamente as datas e durações das duas ocasiões.
- **Limitação** · Um par de dias pode não representar a rotina. Intervalo e periodicidade ficam declarados.
- **Dependências** · Um registro de uma única data não substitui duas ocasiões comparáveis. Usar o fluxo de acompanhamento longitudinal. Exige evidência compatível no caderno.
- **Proveniência** · `repetir_diario_de_habito`, edição 1.0.0, roteiro 1.0.0.

## 25. Acompanhar o apoio em papéis diferentes

- **Nível mínimo e escopo** · 4 · Vínculos interpessoais · `cif-e3-apoio`.
- **Finalidade** · Comparar oportunidades de apoio em dois contextos declarados.
- **Execução** · Atividade externa com registro local, 13 min estimados.
- **Atlas** · Alvo `hirs-apoio-episodio`. Indicadores · Apoio recebido no episódio (`hirs-apoio-episodio`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Vincular uma observação. Identificar os dois contextos no caderno com a mesma regra de registro.
- **Limitação** · As oportunidades e necessidades podem diferir e não tornam as observações intercambiáveis.
- **Dependências** · O método requer duas observações em contextos diferentes e a manutenção de medidas separadas. Exige evidência compatível no caderno.
- **Proveniência** · `comparar_apoio_contexto`, edição 1.0.0, roteiro 1.0.0.

## 26. Auditar previsões incompletas e registradas

- **Nível mínimo e escopo** · 5 · Julgamento sob incerteza · `admc-probabilidade`.
- **Finalidade** · Auditar cobertura sem descartar previsões sem desfecho.
- **Execução** · Atividade externa com registro local, 16 min estimados.
- **Atlas** · Alvo `hirs-previsao-confianca`. Indicadores · Confiança declarada em cada previsão (`hirs-previsao-confianca`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Vincular a síntese e guardar o número de registros verificados e pendentes.
- **Limitação** · O processo de verificação pode selecionar os casos mais simples e distorcer resumos.
- **Dependências** · A auditoria depende do conjunto de previsões existente, incluindo as pendentes e as suas datas. Exige evidência compatível no caderno.
- **Proveniência** · `auditar_confianca`, edição 1.0.0, roteiro 1.0.0.

## 27. Auditar versões do relato de um episódio

- **Nível mínimo e escopo** · 5 · Identidade pessoal · `narrativa-identidade`.
- **Finalidade** · Identificar o que duas fontes próprias sustentam sobre a mesma ação.
- **Execução** · Roteiro interativo de 3 etapas, 15 min estimados.
- **Atlas** · Alvo `narrativa-agencia-episodio`. Indicadores · Ação própria mencionada no relato (`narrativa-agencia-episodio`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular a síntese, registrar as duas fontes e marcar pelo menos a limitação principal.
- **Limitação** · Relatos escritos pela mesma pessoa podem compartilhar as mesmas omissões.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `auditar_fontes_narrativas`, edição 1.0.0, roteiro 1.0.0.

## 28. Auditar comparabilidade entre rotinas

- **Nível mínimo e escopo** · 5 · Ambiente físico · `comb21-oportunidade`.
- **Finalidade** · Verificar se dois registros de tempo usam unidade e critério compatíveis.
- **Execução** · Atividade externa com registro local, 16 min estimados.
- **Atlas** · Alvo `comb21-material-necessario`. Indicadores · Recurso necessário disponível (`comb21-material-necessario`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Guardar condição de comparabilidade, datas e regra aplicada. Vincular a síntese.
- **Limitação** · Diferenças de unidade, pausas e datas podem invalidar comparações quantitativas.
- **Dependências** · Requer registros de dois contextos e verificação documental de comparabilidade. Exige evidência compatível no caderno.
- **Proveniência** · `revisar_equivalencia_de_contexto`, edição 1.0.0, roteiro 1.0.0.

## 29. Auditar critérios para agrupar propostas criativas

- **Nível mínimo e escopo** · 5 · Criatividade · `ocde-criatividade-diversidade`.
- **Finalidade** · Examinar quão sensível a contagem é a mudanças no critério.
- **Execução** · Roteiro interativo de 3 etapas, 15 min estimados.
- **Atlas** · Alvo `hirs-distincao-alternativas`. Indicadores · Alternativas descritas para um objetivo (`hirs-distincao-alternativas`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Vincular a síntese com as duas regras, contagens e exemplo de discordância.
- **Limitação** · Categorias dependem da interpretação e não definem capacidade criativa.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `auditar_variantes_criativas`, edição 1.0.0, roteiro 1.0.0.

## 30. Auditar mudanças nas razões declaradas

- **Nível mínimo e escopo** · 5 · Motivação · `sdt-regulacoes`.
- **Finalidade** · Separar mudanças observadas de lacunas na coleta das razões.
- **Execução** · Atividade externa com registro local, 15 min estimados.
- **Atlas** · Alvo `sdt-razao-relatada`. Indicadores · Razão declarada para uma atividade (`sdt-razao-relatada`)
- **Evidência e conclusão** · Conclusão e evidência vinculada quando exigida. Vincular a síntese ao Atlas e documentar discrepâncias e dados ausentes.
- **Limitação** · Diferenças no registro podem explicar parte da mudança relatada.
- **Dependências** · Requer três ocasiões e registro de ausências para evitar reconstrução retrospectiva. Exige evidência compatível no caderno.
- **Proveniência** · `auditar_registros_de_motivo`, edição 1.0.0, roteiro 1.0.0.

## 31. Responder ao sinal visual

- **Nível mínimo e escopo** · 2 · Atenção · `rdoc23-atencao`.
- **Finalidade** · Investigar uma observação de tarefa visual original, com condições de execução registradas.
- **Execução** · Tarefa interativa no navegador, 5 min estimados.
- **Atlas** · Alvo `hirs23-reacao-latencia`. Indicadores · Latência de escolha no navegador (`hirs23-reacao-latencia`)
- **Evidência e conclusão** · Tentativas e condições do navegador. Encerrar oito tentativas visíveis, distinguindo respostas incongruentes, acionamentos muito precoces, omissões e interrupções.
- **Limitação** · A resolução do relógio e os atrasos do monitor e do controle variam. Latências de diferentes dispositivos ou métodos de entrada exigem desenho próprio.
- **Dependências** · Navegador ativo e método de entrada. Calibração física requer instrumentação.
- **Proveniência** · `escolha_visual_original`, edição 1.0.0, roteiro 1.0.0.

## 32. Recuperar três posições visuais

- **Nível mínimo e escopo** · 3 · Memória · `rdoc23-espacial`.
- **Finalidade** · Investigar uma observação de tarefa visual original, com condições de execução registradas.
- **Execução** · Tarefa interativa no navegador, 5 min estimados.
- **Atlas** · Alvo `hirs23-memoria-ordem`. Indicadores · Posições recuperadas em ordem (`hirs23-memoria-ordem`)
- **Evidência e conclusão** · Tentativas e condições do navegador. Completar quatro sequências originais e conservar posição, ordem, método de entrada e interrupções.
- **Limitação** · A dificuldade depende da apresentação, da prática, da visão disponível e da estratégia individual. O resultado descreve apenas a atividade.
- **Dependências** · Navegador ativo e método de entrada. Calibração física requer instrumentação.
- **Proveniência** · `retencao_espacial_original`, edição 1.0.0, roteiro 1.0.0.

## 33. Identificar um triângulo entre formas

- **Nível mínimo e escopo** · 2 · Percepção · `deteccao-de-sinais`.
- **Finalidade** · Registrar decisões sobre a presença de um sinal visual e confiança opcional.
- **Execução** · Tarefa interativa no navegador, 6 min estimados.
- **Atlas** · Alvo `hirs24-deteccao-resposta`. Indicadores · Resposta sobre presença de sinal (`hirs24-deteccao-resposta`)
- **Evidência e conclusão** · Tentativas e condições do navegador. Concluir oito tentativas, quatro com triângulo e quatro sem triângulo.
- **Limitação** · Depende de visão, prática, entrada e temporização do navegador. A execução descreve escolhas observadas.
- **Dependências** · Navegador ativo e método de entrada. Calibração física requer instrumentação.
- **Proveniência** · `detectar_forma_original`, edição 1.0.0, roteiro 1.0.0.

## 34. Descrever como um episódio foi sentido

- **Nível mínimo e escopo** · 1 · Afetividade · `circumplexo-afetivo`.
- **Finalidade** · Registrar duas descrições da experiência com o contexto.
- **Execução** · Roteiro interativo de 3 etapas, 6 min estimados.
- **Atlas** · Alvo `hirs24-valencia-contextual`. Indicadores · Descrição de agrado no episódio (`hirs24-valencia-contextual`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Descrever um episódio, o grau de agrado em palavras próprias e a ativação percebida.
- **Limitação** · As palavras podem expressar significados diferentes entre momentos.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `descrever_agrado_e_ativacao`, edição 1.0.0, roteiro 1.0.0.

## 35. Planejar uma ação e registrar uma barreira

- **Nível mínimo e escopo** · 2 · Metas e planejamento · `ajzen-tpb-crencas`.
- **Finalidade** · Observar o que a pessoa espera que facilite ou dificulte uma ação.
- **Execução** · Roteiro interativo de 3 etapas, 7 min estimados.
- **Atlas** · Alvo `hirs24-barreira-prevista`. Indicadores · Barreira ou facilitador declarado (`hirs24-barreira-prevista`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Registrar ação, situação e uma barreira ou um facilitador esperado.
- **Limitação** · A expectativa descreve a perspectiva no momento do relato. A ocorrência futura exige registro próprio.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `relatar_barreira_acao`, edição 1.0.0, roteiro 1.0.0.

## 36. Relatar uma mudança de regra

- **Nível mínimo e escopo** · 3 · Funções executivas · `miyake-funcoes`.
- **Finalidade** · Documentar uma troca de regra observada em situação cotidiana.
- **Execução** · Roteiro interativo de 3 etapas, 8 min estimados.
- **Atlas** · Alvo `hirs24-troca-regra`. Indicadores · Troca de regra registrada (`hirs24-troca-regra`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Registrar as duas condições, a pista e a primeira escolha após a mudança.
- **Limitação** · O registro retrospectivo depende da lembrança da ocasião e da descrição da regra.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `documentar_troca_regra`, edição 1.0.0, roteiro 1.0.0.

## 37. Recuperar material após um intervalo

- **Nível mínimo e escopo** · 4 · Aprendizagem · `rk-pratica-memoria`.
- **Finalidade** · Documentar recuperação de material próprio com intervalo anotado.
- **Execução** · Roteiro interativo de 3 etapas, 12 min estimados.
- **Atlas** · Alvo `hirs24-segunda-recuperacao`. Indicadores · Informações recuperadas após intervalo (`hirs24-segunda-recuperacao`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Comparar duas tentativas registradas, identificando intervalo e consulta.
- **Limitação** · O material, o contexto e o intervalo variam. Uma diferença entre tentativas tem interpretação descritiva.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `registrar_lembranca_apos_intervalo`, edição 1.0.0, roteiro 1.0.0.

## 38. Reavaliar uma decisão com nova informação

- **Nível mínimo e escopo** · 5 · Tomada de decisão · `mdmq-conflito`.
- **Finalidade** · Acompanhar uma decisão de baixo risco e distinguir escolha, confiança e revisão.
- **Execução** · Roteiro interativo de 3 etapas, 12 min estimados.
- **Atlas** · Alvo `hirs24-revisao-decisao`. Indicadores · Revisão de escolha após nova evidência (`hirs24-revisao-decisao`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Conservar a escolha inicial, o dado adicional e a decisão final.
- **Limitação** · O desfecho observado depende da situação e da informação escolhida.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `revisar_decisao_com_nova_informacao`, edição 1.0.0, roteiro 1.0.0.

## 39. Registrar o foco durante uma pausa

- **Nível mínimo e escopo** · 1 · Atenção · `atencao-tarefa-interna`.
- **Finalidade** · Registrar o foco durante uma pausa.
- **Execução** · Roteiro interativo de 3 etapas, 5 min estimados.
- **Atlas** · Alvo `hirs25-episodios-foco`. Indicadores · Atenção declarada no momento de uma pausa (`hirs25-episodios-foco`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Conservar a meta da atividade, a ocasião da pausa e o foco declarado.
- **Limitação** · A pausa pode alterar o foco e o relato depende do que a pessoa consegue recuperar.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `registrar_pausa_atencional`, edição 1.0.0, roteiro 1.0.0.

## 40. Examinar indícios de perícia de uma fonte

- **Nível mínimo e escopo** · 1 · Cognição social · `confianca-epistemica`.
- **Finalidade** · Examinar indícios de perícia de uma fonte.
- **Execução** · Roteiro interativo de 3 etapas, 6 min estimados.
- **Atlas** · Alvo `hirs25-pista-pericia`. Indicadores · Indícios de perícia atribuídos a uma fonte (`hirs25-pista-pericia`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Registrar assunto, dois indícios consultados e a principal informação que faltou.
- **Limitação** · Um indício de perícia depende do tema. O roteiro não avalia a confiabilidade geral da pessoa.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `ponderar_indicio_de_pericia`, edição 1.0.0, roteiro 1.0.0.

## 41. Observar eventos em janelas sucessivas

- **Nível mínimo e escopo** · 2 · Atenção · `vigilancia-prolongada`.
- **Finalidade** · Observar eventos em janelas sucessivas.
- **Execução** · Roteiro interativo de 3 etapas, 9 min estimados.
- **Atlas** · Alvo `hirs25-vigilancia-janelas`. Indicadores · Eventos detectados por janela (`hirs25-vigilancia-janelas`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Conservar duração, definição do evento e registros de cada janela.
- **Limitação** · A duração e a frequência dos estímulos influenciam a observação. O procedimento não mede um traço de atenção.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `registrar_vigilancia_em_janelas`, edição 1.0.0, roteiro 1.0.0.

## 42. Descrever uma pausa antes de agir

- **Nível mínimo e escopo** · 2 · Funções executivas · `diamond-inibicao-resposta`.
- **Finalidade** · Descrever uma pausa antes de agir.
- **Execução** · Roteiro interativo de 3 etapas, 7 min estimados.
- **Atlas** · Alvo `hirs25-pausa-resposta`. Indicadores · Interrupção de ação planejada em ocasião (`hirs25-pausa-resposta`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Distinguir a ação preparada, a condição de espera e o desfecho.
- **Limitação** · A situação e o relato restringem a interpretação à ocasião.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `comparar_pausa_de_acao`, edição 1.0.0, roteiro 1.0.0.

## 43. Verificar uma regra com exemplos próprios

- **Nível mínimo e escopo** · 2 · Raciocínio · `wason-condicional`.
- **Finalidade** · Verificar uma regra com exemplos próprios.
- **Execução** · Roteiro interativo de 3 etapas, 8 min estimados.
- **Atlas** · Alvo `hirs25-regra-contraexemplo`. Indicadores · Contraexemplo proposto para regra explícita (`hirs25-regra-contraexemplo`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Guardar regra, um caso compatível e uma situação que a contrariaria.
- **Limitação** · O resultado descreve o raciocínio registrado para essa regra e pode depender da formulação.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `testar_regra_com_caso_proprio`, edição 1.0.0, roteiro 1.0.0.

## 44. Recuperar três palavras em ordem

- **Nível mínimo e escopo** · 3 · Memória · `baddeley-manutencao-verbal`.
- **Finalidade** · Recuperar três palavras em ordem.
- **Execução** · Tarefa interativa no navegador, 6 min estimados.
- **Atlas** · Alvo `hirs25-palavras-ordem`. Indicadores · Palavras escolhidas em ordem (`hirs25-palavras-ordem`)
- **Evidência e conclusão** · Tentativas e condições do navegador. Concluir quatro sequências e guardar a apresentação, as escolhas, a ordem das opções, o tempo de seleção e as interrupções.
- **Limitação** · A escolha oferece reconhecimento em conjunto fechado. Léxico, prática, estratégia visual e dispositivo podem alterar o desempenho.
- **Dependências** · Navegador ativo e método de entrada. Calibração física requer instrumentação.
- **Proveniência** · `reconstituir_ordem_palavras`, edição 1.0.0, roteiro 1.0.0.

## 45. Comparar pista de preparo e troca de regra

- **Nível mínimo e escopo** · 3 · Funções executivas · `controle-dual-braver`.
- **Finalidade** · Comparar pista de preparo e troca de regra.
- **Execução** · Roteiro interativo de 3 etapas, 8 min estimados.
- **Atlas** · Alvo `hirs25-pista-preparo`. Indicadores · Pista identificada antes da ação (`hirs25-pista-preparo`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Conservar a pista prévia, a regra escolhida e a primeira ação compatível ou incompatível observada.
- **Limitação** · O roteiro registra a disponibilidade declarada da pista. Distinguir efeitos do preparo requer um desenho controlado.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `registrar_preparo_e_troca`, edição 1.0.0, roteiro 1.0.0.

## 46. Explicar uma etapa e revisar a explicação

- **Nível mínimo e escopo** · 3 · Experiência educacional · `dunlosky-explicacao`.
- **Finalidade** · Explicar uma etapa e revisar a explicação.
- **Execução** · Roteiro interativo de 3 etapas, 9 min estimados.
- **Atlas** · Alvo `hirs25-autoexplicacao-etapa`. Indicadores · Justificativa registrada de uma etapa (`hirs25-autoexplicacao-etapa`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Guardar as duas versões, a fonte e o que levou à revisão.
- **Limitação** · A comparação descreve essa etapa. A consulta posterior também altera as oportunidades de aprender.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `aprender_explicando_etapa`, edição 1.0.0, roteiro 1.0.0.

## 47. Comparar dois intervalos de prática

- **Nível mínimo e escopo** · 4 · Aprendizagem · `dunlosky-distribuida`.
- **Finalidade** · Comparar dois intervalos de prática.
- **Execução** · Roteiro interativo de 3 etapas, 14 min estimados.
- **Atlas** · Alvo `hirs25-intervalos-estudo`. Indicadores · Intervalos entre práticas registradas (`hirs25-intervalos-estudo`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Guardar as exposições em datas distintas e o intervalo declarado.
- **Limitação** · Não é possível atribuir diferenças ao intervalo sem equivalência de material e condições.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `planejar_pratica_espacada`, edição 1.0.0, roteiro 1.0.0.

## 48. Conservar confiança e resultado antes de revisar

- **Nível mínimo e escopo** · 4 · Metacognição · `fleming-calibracao`.
- **Finalidade** · Conservar confiança e resultado antes de revisar.
- **Execução** · Roteiro interativo de 3 etapas, 10 min estimados.
- **Atlas** · Alvo `hirs25-pares-confianca-acerto`. Indicadores · Pares de confiança declarada e resultado (`hirs25-pares-confianca-acerto`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Separar confiança inicial, resultado verificado e revisão posterior.
- **Limitação** · Uma coleção pequena de respostas não é medida calibrada de metacognição.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `comparar_confianca_com_retorno`, edição 1.0.0, roteiro 1.0.0.

## 49. Reformular uma proposta mudando uma regra

- **Nível mínimo e escopo** · 5 · Imaginação · `criatividade-espacos-boden`.
- **Finalidade** · Reformular uma proposta mudando uma regra.
- **Execução** · Roteiro interativo de 3 etapas, 13 min estimados.
- **Atlas** · Alvo `hirs25-criatividade-regra`. Indicadores · Mudança de restrição entre duas versões (`hirs25-criatividade-regra`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Guardar as duas propostas e identificar qual restrição mudou.
- **Limitação** · O exercício não fornece norma de criatividade ou avaliação de originalidade em relação a outras pessoas.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `explorar_restricao_criativa`, edição 1.0.0, roteiro 1.0.0.

## 50. Registrar duas leituras de um episódio

- **Nível mínimo e escopo** · 5 · Identidade pessoal · `narrativa-conexoes-eu`.
- **Finalidade** · Registrar duas leituras de um episódio.
- **Execução** · Roteiro interativo de 3 etapas, 14 min estimados.
- **Atlas** · Alvo `hirs25-episodio-vinculo-eu`. Indicadores · Conexão entre episódio e sentido de si (`hirs25-episodio-vinculo-eu`)
- **Evidência e conclusão** · Respostas descritivas e contexto. Guardar as leituras separadamente, com datas e relação declarada com a própria identidade.
- **Limitação** · Relatos são reconstruções situadas. A comparação não confirma fatos nem define a qualidade de uma identidade.
- **Dependências** · Navegador e relato voluntário.
- **Proveniência** · `revisitar_a_propria_narrativa`, edição 1.0.0, roteiro 1.0.0.
