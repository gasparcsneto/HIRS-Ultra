# Auditoria cumulativa da Fase 0

A inspeção tomou como base os dois commits do PR #3 e os dois commits do
PR #5, com as Issues #1, #2 e #4 como critérios. A verificação incluiu código
Rust e TypeScript, contratos JSON, migração, infraestrutura de CI, operação
local, riscos de privacidade e os fluxos em Chromium e WebKit. A coluna
**Estado na base** descreve o que existia antes deste PR.

| Área | Estado na base | Evidência e limite |
| --- | --- | --- |
| Núcleo e interface | Implementado para a demonstração | Axum em loopback, React em português brasileiro, registro, Atlas, currículo e laboratório responsivos |
| Consentimento e escore | Implementado para a tarefa sintética | O servidor valida versão, alternativas e aceite na transação. Respostas repetidas são idempotentes com o mesmo UUID e conteúdo. A pontuação é uma contagem observada |
| Persistência SQLCipher | Implementado | Cifragem em repouso, verificação do backend e da chave antes da migração, SQLite estrito, FK, journal de rollback e exclusão lógica transacional. Reabertura e chave incorreta exercitadas |
| Gerenciamento de chaves | Parcial | Entrada por variável de ambiente e zeragem da cópia de trabalho em Rust. Dependência da proteção do usuário do SO, sem cofre, rotação, recuperação de chave ou garantia de zeragem de todas as cópias |
| Backups | Parcial | Procedimento manual de cópia cifrada e teste de restauração. A base ainda não tinha comando de backup, checagem de integridade na cópia ou coordenação com o servidor |
| Privacidade local | Implementada na demonstração | Consentimento, revogação, exportação JSON em claro e exclusão do banco ativo. Exclusão de downloads, cópias e imagens de disco depende do operador |
| Transporte e acesso | Parcial | Host, Origin, CSP, CORP e ausência de cache. A autenticação do proxy HTTPS privado é externa. Sem contas, isolamento de usuários ou verificação no iPhone físico |
| Ontologia e Atlas | Parcial | 50 candidatos consultáveis, esquema de nós e relações. Acervo de subdomínios e construtos e revisão de evidência ainda pendentes |
| Registro e banco de itens | Parcial | Esquema e exercício disponíveis. A base ainda não tinha instrumento científico catalogado, itens autorizados, normas ou pontuação de instrumento real |
| Academia | Parcial | Sete trilhas visíveis. Atividades completas, curadoria bibliográfica e avaliação de formação pendentes |
| Engenharia DPE | Parcial | Série digital sintética com método único, contexto binário, regularidade, ausências e proveniência. Submódulos de psicologia digital e ingestão opt-in real ainda especificados em documentação |
| DCHIM | Parcial | Três baselines gaussianos, separação temporal, posterior, verificações, recuperação em simulação e abstenção. Desvio conhecido e um método. Inferência latente de traços/estados, mudanças de regime e comparação com dados reais ainda pendentes |
| Grafo e multiagente | Apenas documentados | Arquitetura prevista de relações dinâmicas e papéis com supervisão. Nenhuma rede psicológica inferida nem agente operacional na base |
| Validação científica | Parcial | Validação de engenharia, recuperação sintética e protocolos para validação externa. Equivalência entre métodos, validade clínica e calibração de instrumentos continuam pendentes |
| CI | Parcial | Dois jobs automatizados e testes sintéticos. A obrigatoriedade do acompanhamento por SHA e o fluxo de remediação ainda faltavam na base |

## Riscos residuais e prioridades

- **Alta antes de uso privado real.** Um processo local com a mesma autoridade
  consegue acessar a API. SQLCipher protege o banco em repouso e depende de
  chave, sistema operacional e dispositivo íntegros. A interface do proxy
  privado deve ser autenticada externamente e testada em seu ambiente de
  operação. Nenhum fluxo autorizado de dados reais foi habilitado.
- **Alta operacional.** Abra apenas diretórios privados e preserve a chave
  separada de backups. Coordene o backup com o servidor para evitar cópias
  durante a escrita. Registros excluídos podem sobreviver em mídia, exports
  e cópias de segurança.
- **Alta científica.** A contagem sintética não tem interpretação
  psicométrica. A avaliação DCHIM usa um gerador conhecido e o intervalo
  nominal subcobriu na série de demonstração. Os modelos planejados exigem
  identificabilidade, calibração verificável quando aplicável e comparação
  com baselines em outros cenários.
- **Governança.** O GitHub Actions pode continuar reportando falhas após o
  fim da sessão. Correções de código são condicionadas a uma sessão ativa.
  A consulta da proteção administrativa da `main` retornou HTTP 403 para a
  integração. [Operação e proteção](engenharia-ci.md)

As metas de catalogação e os 24 módulos foram mantidos. A auditoria técnica
não substitui revisão científica, autorização profissional ou análise
jurídica para uma implantação com participantes.

## Mudanças verificadas neste PR

- **Implementado.** Monitoramento de CI por SHA de push e PR, classificação
  de estados e resumo final no Actions. A política do agente estabelece
  diagnóstico, reteste e até três remediações por incidente.
- **Implementado.** Entrada de chave por arquivo privado e backup cifrado
  offline com bloqueio cooperativo, checagem de integridade, destino sem
  sobrescrita e teste de restauração. A rotação de chave e autenticação
  integrada permanecem pendentes.
- **Implementado com dados sintéticos.** Recortes bitemporais do Atlas,
  três janelas de estabilidade preditiva, filtro de estados de baixa
  dimensão com parâmetros conhecidos e um exercício interativo na Academy.
- **Parcial.** A ontologia ganhou um construto candidato e o registro tem a
  primeira ficha científica. WHO-5 está bloqueado para aplicação. A
  evidência do estudo brasileiro ainda precisa ser reconciliada com a
  edição catalogada. Curadoria em escala, itens e direitos de aplicação
  permanecem pendentes.
- **Apenas documentado nesta etapa.** Coordenação multiagente operacional,
  ingestão DPE de fontes reais, fenotipagem e linguagem, grafo estimado a
  partir de observações, validação externa e famílias avançadas de modelos.
  Nenhuma dessas capacidades foi habilitada pelo grafo anotado ou pelo
  filtro sintético.

## Resultados reproduzidos

Passaram 16 testes Rust, 11 testes Python de catálogo e automação e 6
testes de interface, incluindo Chromium desktop e WebKit com perfil
emulado de iPhone 13. A suíte Rust exercitou a recusa do backup com
servidor ativo ou chave incorreta, preservação de destino existente,
cópia cifrada e restauração. Um ensaio separado executou o binário com
`HIRS_DB_KEY_FILE` e conferiu que a cópia tinha os mesmos bytes do banco.
Clippy, formatação, build TypeScript/Vite e varredura de segredos também
passaram. O teste de chave incorreta produz logs de recusa esperados do
SQLCipher.

No experimento de espaço de estados, houve 188 medidas elegíveis no trecho
de avaliação. As previsões foram pontuadas antes de atualizar o filtro com
a medida do próprio instante.

| Referência | RMSE | Log densidade média | Cobertura de 90% |
| --- | ---: | ---: | ---: |
| Contexto sem memória | 0,5547 | −0,8492 | 94,15% |
| Filtro de estados | 0,5414 | −0,8188 | 92,55% |

O erro RMSE do estado filtrado contra o estado conhecido no gerador foi
0,2828. Os números descrevem uma simulação com parâmetros fixos, sem
evidência de mensuração de identidade humana.
