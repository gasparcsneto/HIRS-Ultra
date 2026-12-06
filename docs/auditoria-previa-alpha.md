# Prévia privada e revisão da experiência do participante

A prévia temporária usa a revisão `cb262a70771289c30c4a52a3d21302c628934477` do PR #25. A instância de demonstração tem banco SQLCipher próprio, perfil de demonstração sintético e chaves exclusivas. O servidor escuta em loopback atrás do portal HTTPS autenticado do ambiente Cloud. O HIRS exige uma segunda autenticação local. O endereço e a chave temporária são entregues ao titular no ambiente privado. Para sair da sessão, use **Sair**. O procedimento privado de encerramento para os processos da instância e invalida as sessões. A alternativa independente do Cloud é a instalação em loopback com perfil sintético. [Revisão da prévia](https://github.com/gasparcsneto/HIRS-Ultra/pull/25) · [Operação privada](alpha-operacao.md)

A requisição sem sessão Cloud recebeu HTTP 401 no portal. No encaminhamento HTTPS simulado pelo endereço canônico, foram observados a interface acessível, o bloqueio da exportação sem sessão HIRS, a recusa da origem divergente, o cookie `__Host-` com `Secure`, `HttpOnly` e `SameSite=Strict`, a exportação autenticada e o bloqueio após sair. A sessão do titular no portal e a operação em dispositivos físicos exigem conferência pelo titular.

## Jornada e correções

| Achado na base | Correção na revisão |
| --- | --- |
| A primeira tela encaminhava principalmente à demonstração sintética. | A abertura orienta cadastro ou configuração, conforme o estado da investigação. O plano ativo apresenta nível, foco, áreas, saldo, sugestões, conclusões, evidências recentes e lacunas. |
| Antes do consentimento, a biblioteca estava atrás de um plano pessoal. Após o cadastro, faltava retorno ao protocolo que motivou a entrada. | A biblioteca usa os metadados públicos dos 50 protocolos com sessão HIRS, independentemente de perfil pessoal. **Preparar atividade** preenche o foco no rascunho da configuração. O retorno mantém a atividade escolhida. O participante confirma o plano. |
| O protocolo em foco podia desaparecer da composição por posição na ordenação sob orçamento. | O protocolo solicitado recebe prioridade após a verificação de escopo, nível, método, temporalidade, retenção de conclusão, recusa e orçamento. A operação confirma a elegibilidade com a configuração e o consentimento vigentes. |
| A navegação reunia atividades pessoais, demonstrações e modelos sem agrupamento. | A navegação separa investigação, métodos e instrumentos, e dados e segurança. Histórico e biblioteca têm rotas próprias. Os modelos, a curadoria, a Academy e a privacidade continuam disponíveis. |
| Um vínculo de evidência chegava antes de uma lista extensa de macrodomínios. | A consulta focada precede o catálogo. A visão geral oferece links para as seis perspectivas sem alterar a profundidade do plano. |
| Era preciso criar observações para explorar o formato do relatório. | O Atlas oferece cinco relatórios editoriais fictícios identificados, com conteúdo cumulativo e referências às fichas dos protocolos. Eles ficam fora do histórico, da pesquisa e da cobertura pessoal. |

A automação registra a jornada desde o consentimento até a consulta de evidência e do relatório fictício em cada nível. O fluxo percorre o cadastro, o retorno ao plano, a confirmação, o início, o salvamento e a conclusão. As cinco escolhas de teste foram **Registrar uma atividade habitual**, **Cronometrar um bloco de estudo**, **Contrastar ação e interpretação de um episódio**, **Conservar confiança e resultado antes de revisar** e **Registrar duas leituras de um episódio**. A matriz de navegador cobre teclado, foco, seletores identificados, fontes e larguras de 320, 390 e 768 px. Os testes existentes continuam cobrindo personalização, progressão, revogação, exclusão e retomada. Uma revisão com usuários, leitores de tela e aparelhos físicos ainda é necessária para avaliar facilidade e compreensão humanas.

A cobertura usa vínculos da revisão ontológica atual e mostra lacunas como ausência de registro. A contagem de conclusões usa o consentimento vigente. Os minutos realizados correspondem às durações declaradas dentro da janela diária. A precisão psicométrica permanece indeterminada. As seis perspectivas usam a mesma ontologia e o mesmo dossiê independentemente dos cinco níveis HMAA. [Perspectivas e critérios](atlas-integrado.md)

## Protocolos e conteúdo científico

O inventário descreve os 50 protocolos. A integração HTTP exercita os 33 roteiros com cadastro sintético, configuração no nível mínimo, início, rascunho, pausa, retomada, conclusão e vínculo ao Atlas. Os quatro experimentos automatizados seguem cobertos pela suíte de navegador, incluindo verificação de marcas de software, interrupções, evidência e exclusão. Os 13 protocolos externos tiveram finalidade, instruções, dependências e possibilidades de registro revisadas no catálogo. Sua execução ambiental depende de observações do operador. [Inventário dos 50 protocolos](auditoria-protocolos-alpha.md)

O Atlas 0.20.0 reúne 50 macrodomínios, 201 subdomínios, 979 construtos, facetas e nuances, e 339 indicadores candidatos. O lote acrescenta três estágios do modelo estendido de regulação emocional e seis indicadores locais de episódio, com método, contexto, janela e limitações. Os vínculos ao modelo original e ao modelo estendido distinguem as duas formulações. O lote é reproduzível a partir do catálogo 0.19.0 e da folha versionada. Os marcos de 1.200 e 500 continuam em aberto. [Folha de aquisição](../catalog/sources/hio-regulacao.tsv) · [Gross, 1998](https://doi.org/10.1037/1089-2680.2.3.271) · [Gross, 2015](https://doi.org/10.1080/1047840X.2014.940781)

O SKAE mantém 211 identidades rastreáveis, agora 154 documentadas e 57 provisórias. Quatro depósitos DataCite confirmaram título, natureza do recurso e identificação da forma, de modo que os registros passaram de provisórios para documentados. Os registros e as versões originais foram preservados. A fila SIRE inicia pelo cotejo do IPIP de 50 itens, da adaptação brasileira do BFI e da edição brasileira do ERQ. As demais formas IPIP continuam em paralelo e todos os bloqueios de aplicação permanecem em vigor. O material privado do TPAE segue em sua bancada. [Linhagem SKAE](../catalog/skae-lineage.json) · [Cotejo IPIP](revisao-humana-ipip.md)

## Reanálise matemática sintética

Em NumPy 2.3.5 e SciPy 1.17.0, a comparação independente reproduziu as previsões de regimes com divergência máxima de `5.551e-16`, 72 verificações de alocação por fluxo, três por MIP e os intervalos de seis grupos temporais de âncoras. A estratificação abaixo preserva as sementes, bancos, limites e critérios da revisão anterior. [Código de comparação](../scripts/compare_atlas_research.py)

| Pares | Deslocamento da âncora | Inclusão no intervalo condicional de 90% | Inclusão na faixa de sensibilidade |
| ---: | ---: | ---: | ---: |
| 12 | −0,35 | 1/3 | 2/3 |
| 12 | 0,00 | 2/3 | 3/3 |
| 12 | +0,35 | 1/3 | 3/3 |
| 100 | −0,35 | 0/3 | 3/3 |
| 100 | 0,00 | 3/3 | 3/3 |
| 100 | +0,35 | 0/3 | 3/3 |

Com 100 pares e deslocamento de ±0,35, a maior precisão condicional não eliminou o viés de transferência. A faixa de sensibilidade depende do limite externo de deslocamento e uma das 18 combinações ainda deixou a localização geradora fora. Mantém-se a abstenção sobre localização absoluta. Das 74 montagens completas, 18 atingiram cobertura marginal de 90% nos dois eixos. Nessas 18, a cobertura nas extremidades variou de 59,3% a 81,5%. Nenhuma chegou a 90% nas extremidades. A comparação usa três sementes por condição e conserva a interpretação experimental. [Resultados anteriores e abstenções](atlas-integrado.md)

## Consolidação operacional

A base `a95afffb48f13db735de6941111cc95d0702367e` e o head do PR #25 formam um diff de 221 arquivos e 33 commits. O inventário cobre 54 arquivos de servidor, 34 de interface, 45 de catálogo, 42 de documentação, 23 de scripts, 11 de testes Python, quatro esquemas e oito arquivos de configuração e documentação raiz. A revisão conferiu a ordem das onze migrações, a continuidade dos contratos e as fronteiras de sessão, consentimento, armazenamento, acesso e publicação. Os componentes científicos continuam sujeitos aos desenhos e limites de seus ensaios individuais. [Diff consolidado](https://github.com/gasparcsneto/HIRS-Ultra/pull/25/files)

| Controle | Evidência de verificação |
| --- | --- |
| Autenticação, autorização e sessão | Testes de sessão, origem, consentimento, revogação e exclusão. Cookie HTTPS e recusa do portal verificadas separadamente na prévia. |
| Chaves, SQLCipher e migrações | Atualização de uma instalação sintética preservou a versão 11, o perfil e a configuração de fuso. Diagnóstico de integridade em banco ativo e nas duas cópias restauradas. |
| Backup, restauração e recuperação | Cópias cifradas antes e depois, restauração em destinos separados, rotação da chave de acesso, login com a chave nova e preservação da chave SQLCipher. |
| Exportação e exclusão | Exportação 1.15.0 e exclusão em cascata na cópia restaurada. A retenção de backups segue o procedimento operacional. |
| Dependências e permissões | `cargo audit` e `npm audit` reportaram zero vulnerabilidades conhecidas na consulta. O preflight contempla umask 0000, 0022 e 0077 e caminhos com caracteres Unicode. |
| Governança da `main` | A leitura retornou `protected: false`. A consulta de proteção administrativa recebeu HTTP 403. A configuração exige o titular ou administrador. |

Para a instalação física, confirme a execução em loopback no MacBook, a identidade da rede privada e o acesso HTTPS no iPhone. Em Safari, confira foco, teclado, toque, retrato, retomada de rascunho, exportação e saída. Use dados sintéticos e faça a contraprova fora da rede autorizada. Execute backup, restauração em pasta nova e recuperação com a cópia sintética. Para avaliar latência física, use o procedimento de instrumentação previsto. As verificações desta etapa ocorreram em Linux, Chromium e WebKit emulado. [Checklist físico](alpha-operacao.md) · [Proteção administrativa](engenharia-ci.md)
