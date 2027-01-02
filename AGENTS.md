# Contribuições ao HIRS Ultra

- Use branch de desenvolvimento e PR. Preserve `main` durante a implementação.
- Use somente dados sintéticos em desenvolvimento, exemplos e CI. Mantenha
  dados pessoais, respostas reais, chaves, narrativas, bancos, exportações e
  backups fora do repositório e da infraestrutura pública.
- Preserve os identificadores dos 24 módulos e as metas de catálogo do plano
  diretor. Registre desvios de escopo, decisões reversíveis e pendências.
- Exija fonte conferida e versão identificável para afirmações científicas.
  Registre população, idioma, licença, condições de aplicação, evidência
  brasileira, SATEPSI, escore e incerteza antes de habilitar qualquer
  instrumento. Encaminhe a revisão de material restrito a profissional habilitado.
- Identifique separadamente observação, escore validado, interpretação e
  hipótese. Proíba diagnóstico autônomo, inferência causal por correlação,
  estimação normativa inventada e teste adaptativo sem calibração.
- Mantenha a interface em português brasileiro, com navegação por teclado e
  layout testável em Chromium e WebKit móvel. Preserve as checagens com fonte
  padrão e alternativa em 320, 390 e 768 px, incluindo tabelas abertas,
  cabeçalho e texto extenso.
- Valide consentimento e restrições no servidor. Mantenha o acesso local por
  padrão e sem telemetria. Qualquer proposta de IA externa exige revisão de
  privacidade e consentimento específico antes da transferência.
- Ao editar contrato, protocolo ou pontuação, atualize o versionamento, a
  proveniência e os testes pertinentes. Execute a verificação descrita no README
  e registre resultados observados e limitações no PR.
- Preserve a fronteira de consentimento do DPE e o contrato de comparação
  do DCHIM. Declare escala, identificabilidade, incerteza, validação temporal
  e critérios de abstenção antes de promover uma nova família de modelos.
- Execute buscas SIRE somente com consultas bibliográficas públicas dos
  planos versionados. Registre disponibilidade e correspondência de DOI
  separadamente da verificação do conteúdo e da autorização de aplicação.
  Use a revisão humana vinculada à edição para evidências e licenças.
- Proteja APIs do laboratório com a sessão local além da verificação de
  origem e dos consentimentos por operação. Mantenha chaves de acesso
  separadas da chave SQLCipher. Preserve a separação entre o cache SKAE
  de metadados públicos e os registros de avaliações externas.

## Verificação obrigatória após cada push

1. Antes de cada push, execute `bash scripts/preflight` com todas as dependências
   instaladas. O comando inclui Rust, SQLCipher, catálogos, Chromium, WebKit,
   Gitleaks e a matriz de permissões. Compare o ambiente exibido com a CI.
   Registre o SHA completo publicado e o PR aberto que aponta para ele.
2. Execute `python3 scripts/verify_ci.py --sha <SHA> --pr <PR>`. Confirme os
   eventos `push` e `pull_request`, a última tentativa e os três jobs
   obrigatórios. Verifique o SHA novamente após qualquer mudança. Abra o PR
   logo após o primeiro push para que o evento de PR seja esperado.
3. Se falhar, abra o job, a etapa e o log indicados. Diferencie defeito de
   código, falha de infraestrutura e falta de acesso. Corrija defeitos na
   branch, repita os testes locais, publique e monitore o novo SHA. Repita
   somente os jobs malsucedidos da mesma execução quando houver evidência de
   falha transitória e autorização para reenfileirar. Nunca repita uma falha
   só para obter resultado favorável.
4. Faça até três tentativas de remediação por incidente, contando correções e
   reexecuções. Use 10 minutos como janela padrão por monitoramento, dentro
   do tempo disponível. Em caso de bloqueio ou limite, publique o estado
   observado, SHA, causas, tentativas e links. Resultados ausentes, pendentes,
   cancelados, inacessíveis ou reprovados mantêm a entrega em verificação.
5. Preserve asserções científicas e controles de segurança. Nunca ignore
   checks ou vaze credenciais. Os merges automáticos na `main` continuam
   após CI 100% verde, conforme decisão do proprietário de 2 de janeiro de
   2027 registrada na [autorização permanente](#autorização-permanente-de-desenvolvimento).
   Ao encerrar a
   sessão, o GitHub Actions continua registrando o resultado e notifica quem
   habilitou suas notificações. A correção de código exige uma sessão ativa.

Ao diagnosticar uma falha, atualize a causa no Engineering Failure Memory
e vincule a correção a uma verificação que detecte a reincidência. Preserve
apenas metadados operacionais sanitizados na base de conhecimento.
O TPAE recebe recibos privados vinculados à edição e à finalidade.
Use a bancada TPAE em pasta privada fora do checkout. Execute o HPCL
somente com dados sintéticos enquanto o desenho e a edição de um estudo
real não tiverem revisão e autorização específicas.
Mantenha itens, traduções, dados de estudos e pareceres privados fora
do checkout. O HIIE integra referências após consentimento e se abstém
de pontuar observações heterogêneas sem modelo validado.
O HMAA compõe atividades autorizadas por profundidade e reaproveita
conclusões apenas quando revisão, finalidade, consentimento e prazo são
compatíveis. Preserve o direito de recusar, pausar e desativar áreas.
Controle separadamente os limites da sessão e do dia. Uma conclusão
longitudinal exige nova observação comparável e intervalo configurado.

[Operação da CI](docs/engenharia-ci.md) · [Memória de engenharia](docs/efm.md)

### Histórico de remediação

O verificador abre um incidente local quando confirma falha terminal e o
encerra só após aprovação dos dois eventos. Antes de corrigir código ou
reenfileirar, registre a tentativa com `--remediation correcao` ou
`--remediation reexecucao`, usando o SHA com falha. Leia `--history` ao
retomar o trabalho. Use o mesmo histórico para o SHA sucessor e respeite o
limite persistente de três reservas por incidente. O registro fica no
diretório Git comum; outra instalação precisa receber o mesmo histórico.

### Supervisão HAES

No HAES, use o Developer Agent para implementação e o Strategic
Review Agent para mudanças científicas, de arquitetura ou de
segurança. Preserve o perfil equilibrado como padrão. Entregue
apenas referências públicas de engenharia, diffs do escopo e
resultados sintéticos ao coordenador. Deixe os limites e ações
de CI com o supervisor determinístico. Respeite o SHA, o PR e
a reserva de cada ação. Confirme o executor antes de anunciar
continuidade fora da sessão. Mudanças nos próprios gates
exigem validação humana em ambiente confiável.
[Operação e limites do HAES](docs/haes.md)

## Autorização permanente de desenvolvimento

Autorização permanente concedida pelo proprietário, Gaspar da Silveira Neto, e registrada em 2 de janeiro de 2027. Este registro é declarativo e não altera controles críticos de segurança, critérios de aprovação, regras de consentimento, verificações obrigatórias da CI nem a lógica do supervisor determinístico do HAES.

Na condição de proprietário do projeto HIRS Ultra, concedo autorização permanente para o desenvolvimento científico, matemático, tecnológico e operacional da plataforma, dentro das condições estabelecidas neste documento.

### Autorização 1. Autonomia de desenvolvimento

Autorizo os agentes a planejar, pesquisar, implementar, testar, revisar, corrigir, integrar e aprimorar autonomamente:

* HIO e Human Identity Atlas.
* HMAA.
* DPE.
* HPCL.
* DCHIM.
* HC3LM.
* HIIE.
* ASIE.
* SKAE.
* SIRE.
* TPAE.
* HAES e EFM, respeitando os controles críticos vigentes.
* Protocolos autorais.
* Experimentos cognitivos.
* Indicadores científicos.
* Modelos matemáticos.
* Inteligência artificial.
* Investigação longitudinal.
* Integração multimétodo.
* Interface e relatórios.
* Segurança, desempenho e estabilidade.

Não é necessária aprovação individual do proprietário para atividades rotineiras, reversíveis e compreendidas no escopo autorizado.

### Autorização 2. Finalidade da plataforma

A finalidade inicial do HIRS Ultra é constituir um laboratório pessoal, privado e experimental de investigação científica da identidade humana.

A plataforma deverá distinguir:

* Personal Research: autoinvestigação descritiva.
* Experimental Research: investigação científica experimental.
* Validated Psychometrics: avaliação psicométrica validada.

Desenvolva as três modalidades paralelamente, com critérios independentes de elegibilidade e liberação.

Não condicione o desenvolvimento das modalidades descritiva e experimental à liberação integral dos instrumentos psicométricos.

### Autorização 3. Curadoria e licenciamento

Autorizo a investigação autônoma de instrumentos científicos, direitos autorais, licenças, traduções, edições e evidências.

Priorize:

* Instrumentos em domínio público.
* Instrumentos com licenças abertas.
* Materiais de reprodução e adaptação autorizadas.
* Protocolos científicos autorais.
* Fontes científicas verificáveis.

Utilize o IPIP como uma das prioridades documentais, considerando a declaração oficial de domínio público dos materiais originais.

Investigue separadamente os direitos das traduções, a edição exata, a adequação científica e os requisitos profissionais.

Autorizo a preparação de traduções preliminares próprias quando os direitos permitirem.

Não considere a ausência de resposta de um autor como autorização.

Não libere instrumentos que ainda não atendam aos critérios aplicáveis.

### Autorização 4. TPAE e revisão profissional

Autorizo o desenvolvimento integral da infraestrutura de tradução, adaptação transcultural, comparação semântica, retrotradução, rastreabilidade e preparação de dossiês.

Execute autonomamente todas as etapas computacionais e documentais possíveis.

Prepare materiais para futura revisão de psicólogos, psicometristas e especialistas.

Pesquise universidades, pesquisadores, laboratórios e possibilidades de colaboração acadêmica gratuita.

Prepare propostas de parceria e minutas de contato.

Não envie comunicações externas sem aprovação específica.

Não fabrique pareceres profissionais, assinaturas ou validações empíricas.

### Autorização 5. Dados e investigação experimental

Autorizo:

* Geração de dados sintéticos.
* Simulações computacionais.
* Estudos de recuperação de parâmetros.
* Análises de sensibilidade.
* Investigação de vieses.
* Calibração sintética.
* Testes de hipóteses em ambientes simulados.
* Preparação de estudos intraindividuais.
* Preparação de protocolos de pesquisa.
* Preparação de consentimento informado.
* Preparação da infraestrutura de investigação pessoal privada.

Não inicie coleta de dados pessoais reais sem autorização específica e atendimento dos requisitos aplicáveis.

Não envie dados psicológicos pessoais a serviços externos.

Não apresente resultados sintéticos como evidências empíricas reais.

### Autorização 6. Desenvolvimento multiagente

Autorizo a utilização de até quatro agentes simultâneos, incluindo o Strategic Review Agent, desde que a infraestrutura e os limites da assinatura permitam.

Priorize:

* Um agente de revisão estratégica.
* Um executor científico.
* Um executor tecnológico.
* Um executor especializado adicional, ativado sob demanda.

Utilize a quantidade mínima necessária para cada lote.

Reduza automaticamente a concorrência quando houver desperdício de tokens, conflitos, retrabalho ou ausência de benefício mensurável.

Preserve o HAES como supervisor determinístico.

Utilize contexto seletivo, memória compartilhada, comunicação estruturada, reutilização de componentes e automação convencional.

Não habilite despesas adicionais.

### Autorização 7. Desenvolvimento acelerado

Autorizo o agrupamento de implementações relacionadas em lotes maiores.

Utilize testes direcionados durante a implementação e testes integrais nos checkpoints obrigatórios.

Priorize paralelização segura, compilação incremental, cache, famílias parametrizadas, processamento em lote e reutilização de resultados verificáveis.

Não reduza cobertura científica ou tecnológica.

Não ignore falhas, verificações obrigatórias ou controles críticos.

### Autorização 8. Gestão de dependências humanas

Classifique os impedimentos em:

* Bloqueio local.
* Bloqueio documental.
* Bloqueio instrumental.
* Bloqueio profissional.
* Bloqueio ético ou jurídico.
* Bloqueio de infraestrutura.
* Bloqueio global.

Uma pendência local não deverá interromper atividades independentes.

Registre decisões humanas em uma fila separada, preferencialmente no HUMAN_ACTION_REQUIRED.md.

Agrupe solicitações de autorização para evitar interrupções frequentes.

Continue trabalhando nas demais atividades elegíveis enquanto aguarda decisões humanas.

### Autorização 9. Limites da autorização

Esta autorização não substitui:

* Licenças de terceiros.
* Pareceres profissionais.
* Aprovações éticas.
* Validação psicométrica empírica.
* Consentimento de participantes.
* Requisitos legais e regulamentares.

**Decisão do proprietário em 2 de janeiro de 2027, às 15:33 (UTC-3):** Gaspar da Silveira Neto decidiu que os merges automáticos na `main` continuam após CI 100% verde. Esta decisão prevalece sobre a linha "Não faça merge automático na main", da seção 9 do documento de autorização, e mantém a regra já vigente e a permissão salva do proprietário.

Não altere unilateralmente controles críticos de segurança ou critérios de aprovação.

Não contrate serviços pagos.

Não publique dados pessoais ou materiais protegidos.

### Autorização 10. Continuidade permanente

Registre esta autorização no AGENTS.md, no plano diretor e na configuração de governança existente do HAES.

Na mesma data e hora, o proprietário autorizou editar o `AGENTS.md` e a governança do HAES para registrar esta autorização, sem alterar controles críticos.

O Strategic Review Agent deverá assumir o planejamento, a revisão, a priorização e a geração das próximas tarefas.

Não solicite novos prompts para atividades já abrangidas por esta autorização.

Não interrompa o desenvolvimento após a conclusão de lotes, versões candidatas ou entregas intermediárias.

Continue até alcançar os objetivos científicos e tecnológicos vigentes, respeitando os limites autorizados.

Interrompa somente diante de:

* Impedimento global legítimo.
* Risco crítico.
* Limite real de infraestrutura ou recursos.
* Decisão humana indispensável que impeça todas as demais atividades elegíveis.
* Solicitação expressa do proprietário.

Preserve a fila, os checkpoints, as candidatas privadas e as evidências verificáveis.

Apresente relatórios consolidados e solicite participação humana somente quando realmente indispensável.

A partir desta autorização, prossiga autonomamente com o desenvolvimento do HIRS Ultra, utilizando o máximo de capacidade científica e tecnológica disponível, com economia de recursos e sem depender de novas autorizações para tarefas rotineiras.
