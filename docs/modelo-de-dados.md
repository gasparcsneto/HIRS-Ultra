# Modelo de dados

## Ontologia e registro

A [ontologia inicial](../catalog/ontology.json) usa IDs estáveis com revisão
inteira por nó. Relações referenciam pares de ID e revisão. Registre as
fontes verificadas da afirmação no campo `source_ids`. Alterar o significado
exige nova revisão, preservação da anterior e justificativa. Relações
`parte_de` indicam organização, `sobrepoe` registra áreas comuns e
`operacionaliza` vincula indicadores ao que procuram observar. As relações
podem ser múltiplas. O esquema permite nós candidatos sem fonte enquanto a
curadoria estiver pendente. O estado `revisado` depende do registro dessa
revisão, e o estado da ontologia descreve a classificação, não uma conclusão
sobre a validade da medida.

Uma futura entrada no registro precisa identificar a fonte e a versão do
instrumento, os IDs dos construtos, o idioma, a população, a licença, a
evidência brasileira, a situação SATEPSI com data e fonte quando consultada,
as restrições de aplicação, o método de pontuação e a incerteza. Os campos
aceitam a ausência explícita de informação quando aplicável. Inicialmente,
nenhum instrumento psicológico está habilitado. O exercício sintético
permanece em `development_fixtures`, com autorização limitada à demonstração.
A situação `nao_aplicavel` do exercício indica sua natureza de artefato de
engenharia. [Registro](../catalog/registry.json) · [Contratos JSON Schema](../schemas/)

O banco de itens científico será versionado por instrumento, idioma, especificação
e direitos. Para material restrito, o repositório público só poderá conter
metadados de referência autorizados. Um armazenamento de itens separado exigirá
controle de acesso e revisão de permissões.

## Dados locais e API

A migração inicial usa duas tabelas estritas. Eventos de consentimento registram
decisão, versão do protocolo e horário UTC. Execuções apontam para o aceite e
guardam respostas, versões de tarefa e escore, fonte, contexto sintético, total
e limitação. A série de execuções é um histórico de desenvolvimento.

| Rota local | Efeito |
| --- | --- |
| `GET /api/foundation` | Protocolo, registro, ontologia, módulos e currículo |
| `GET /api/session` | Estado de consentimento e histórico local |
| `GET /api/research/dchim-demo` | Comparação de baselines e janelas de estabilidade sobre uma série sintética versionada |
| `GET /api/research/state-space-demo` | Comparação sintética do filtro de estados com referência contextual sem memória |
| `GET /api/research/identity-graph?at=140&known_at=160` | Recorte das revisões conhecidas e vigentes no grafo sintético |
| `POST /api/consent` | Aceita ou revoga a versão vigente |
| `GET /api/questionnaire` | Entrega a tarefa sintética com consentimento ativo |
| `POST /api/runs` | Valida e grava uma execução completa; a repetição do mesmo UUID com o mesmo conteúdo retorna o registro existente |
| `GET /api/export` | Exporta eventos e execuções em JSON versionado |
| `DELETE /api/data` | Exclui eventos e execuções na mesma transação |

O relógio do servidor registra instantes UTC. O navegador converte a
apresentação para a zona local. Em futuros laboratórios, mantenha separadas a
hora observada, a hora ingerida, a situação de medida e o motivo de ausência.

O relatório DCHIM explicita classificação de simulação, protocolo, gerador,
fonte, método, semente, desvio conhecido e ausências. As janelas usam
limite superior exclusivo. Cada modelo fornece versão, estado de avaliação
ou motivo de abstenção. Um ajuste inclui parâmetros regularizados, escala
da defasagem, diagnóstico de posto, métricas, última previsão elegível com
intervalo, valor sintético observado e diagnóstico preditivo posterior.
A geração e a comparação ocorrem em memória, sem gravar ou ler o banco
do laboratório. [Protocolo DPE e DCHIM](dpe-dchim.md)

## Primeira ficha bibliográfica

A ficha WHO-5 registra a publicação portuguesa da OMS de 2024, a edição
exata e um estudo brasileiro publicado em 2012. A revisão de equivalência
entre as versões ainda está aberta. A licença indicada refere-se à edição
catalogada. O SATEPSI permanece com consulta pendente. A aplicação está
bloqueada e a ficha não inclui itens, método de pontuação ou normas.
[Publicação da OMS](https://www.who.int/pt/publications/m/item/WHO-UCN-MSD-MHE-2024.01) · [Estudo de de Souza e Hidalgo](https://doi.org/10.1007/s00406-011-0255-x)

## Ingestão local do DPE

A migração 0002 acrescenta `digital_sources` sem alterar os dados das
execuções anteriores. A exportação 1.1.0 acrescenta a coleção
`digital_sources`, preservando consentimentos e execuções existentes.
No servidor, a importação exige aceite separado por UUID e versão.
A enumeração de contexto e o motivo fixo de ausência evitam metadados
livres. As colunas são opcionais para distinguir ausência, observação
de zero e remoção por revogação.

| Rota | Efeito |
| --- | --- |
| `POST /api/dpe/import` | Aceita o consentimento da fonte e registra somente observáveis |
| `GET /api/dpe/sources` | Lista metadados, contagens e estado de revogação |
| `POST /api/dpe/sources/{id}/revoke` | Revoga e remove derivados da fonte |
| `DELETE /api/dpe/sources/{id}` | Exclui todo o registro da fonte |
| `GET /api/research/estimated-state-demo` | Experimento sintético com parâmetros dinâmicos estimados |

A migração 0003 inclui cadastro e registros da pesquisa pessoal e
acrescenta a contagem opcional de linhas não vazias nas fontes DPE.
A exportação 1.2.0 acrescenta `personal_research`. O perfil registra
aceite e revogação, e cada atividade guarda UUID, versão, contexto
declarado, instante de registro e a versão e o instante do aceite.

| Rota | Contrato |
| --- | --- |
| `GET /api/personal` | Cadastro vigente e registros locais |
| `POST /api/personal/profile` | Consentimento versionado e cadastro por apelido |
| `POST /api/personal/entries` | Nova narrativa de atividade original, com autorização e proveniência |
| `POST /api/personal/revoke` | Impede novas escritas |
| `DELETE /api/personal/entries/{id}` | Exclusão individual |
| `DELETE /api/personal` | Exclusão em cascata do cadastro e do caderno |
| `GET /api/research/multivariate-demo` | Previsões e análise de sensibilidade com dados sintéticos |
| `GET /api/research/curation-review` | Relatório versionado dos agentes sobre fichas públicas |

A migração 0004 preserva fontes e contagens da versão anterior. Adiciona
JSON/CSV, unidades e tema declarado, e sessões de pesquisa vinculadas ao
caderno. O JSON de exportação passa à versão 1.3.0. A revogação da fonte
apaga contagens, tema e contexto. Sessões têm estados de planejamento e
encerramento. Avaliações planejadas permanecem em estado de autorização
pendente, com encerramento bloqueado. Revogação do caderno impede
novas sessões e encerramentos. Exclusão do caderno apaga as sessões.

## Esquema 5 e exportação 1.4

A migração 0005 acrescenta registros cifrados de resultados externos
ligados ao perfil local e ao consentimento de importação versionado.
A exclusão de perfil remove os resultados associados. A API de
exportação os inclui em `professional_results`.

O DPE 1.3 mede quantas ocorrências de ponto, vírgula, dois-pontos,
ponto e vírgula, interrogação, exclamação e reticências Unicode
existem nas unidades de texto normalizadas. O indicador é NULL em
fontes antigas ou indisponíveis e é eliminado na revogação. A série
por contexto apresenta o total junto do número de fontes medidas.
[Procedência de resultados](resultados-externos.md)

A migração 0006 preserva os dados anteriores e acrescenta
`research_sessions.stopped` para recusa ou interrupção e
`digital_sources.paragraph_blocks` para contagem observável de
blocos separados por linhas vazias. As duas colunas são opcionais.
A captura digital 1.4.0 não recalcula fontes antigas porque o texto
original fica fora do banco. A revogação apaga essa contagem, como
as demais derivadas da fonte. O contrato de exportação 1.5.0 inclui
os campos novos. A importação de resultados aceita até 12 objetos
em transação atômica e preserva o endpoint de um objeto.

A migração 0007 acrescenta vínculos de evidência versionados, a janela
lexical `mattr20` e mecanismos para remover vínculos na revogação e
exclusão. A exportação 1.6.0 inclui os vínculos e seus metadados
descritivos. A consulta HIIE requer sessão e consentimento pessoal
vigente. Planos e exportações conservam os limites de acesso dos
registros de origem. [Integração de identidade](integracao-identidade.md)

A migração 0008 acrescenta `hmaa_plan` e `hmaa_events` para configuração,
progresso e desfechos dos protocolos modulares. A referência a um vínculo
HIIE usa exclusão com `SET NULL`. A exclusão do perfil remove plano e
histórico em cascata. A exportação 1.7.0 inclui a chave `assessment`.
[Contratos e critérios do HMAA](hmaa.md)

A migração 0009 acrescenta `hmaa_sessions`. A revisão do plano no
momento da abertura delimita o consumo da sessão. O registro preserva
os eventos da migração 0008 e usa exclusão em cascata ao apagar o
plano. A exportação 1.8.0 inclui o histórico de sessões e as
preferências de métodos, contexto, temporalidade e minutos por sessão.
[Configuração do HMAA](hmaa.md)

A migração 0010 acrescenta os minutos realizados declarados à
abertura da atividade HMAA e preserva os minutos estimados.
A exportação 1.9.0 também inclui o deslocamento UTC configurado
e a conferência por item da demonstração de formas para a edição
cuja regra ainda estiver disponível.

A exportação 1.10.0 acrescenta `assessment.plan.settings.time_zone`.
O campo opcional guarda um nome IANA. Planos anteriores são lidos
com `null` e mantêm `utc_offset_minutes`. O esquema SQLCipher
permanece em 10 e o JSON existente é compatível.

A exportação 1.11.0 acrescenta `target_standard_error` e
`max_questions` ao plano HMAA. Campos ausentes em configurações
anteriores são lidos como `null`. O esquema SQLCipher permanece
em 10. As preferências não alteram os recibos existentes nem
habilitam instrumentos.
