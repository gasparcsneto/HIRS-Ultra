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
   checks, vaze credenciais ou faça merge automático na `main`. Ao encerrar a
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
