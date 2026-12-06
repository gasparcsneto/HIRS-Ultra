# Verificação da alpha

## Operação e cadeia de revisão

O ensaio de instalação, inicialização, atualização, backup e restauração
foi realizado no Linux com um perfil sintético. A atualização produziu uma
cópia antes de ativar o bundle, e a restauração com a chave original recuperou
o perfil em pasta separada. Os testes Rust cobrem recusa por chave incorreta,
destino existente, origem indevida, preservação de registros da v3 e revogação.
Na suíte local passaram 34 testes Rust, 18 testes Python e 16 testes de
navegador, divididos entre Chromium desktop e WebKit com perfil iPhone.
Também passaram a compilação da interface, `cargo fmt`, Clippy e Gitleaks.
[Integração da cadeia](integracao-empilhada.md) · [Operação privada](alpha-operacao.md)

## Abstenção no ensaio multinível

O trecho temporal de teste começa no instante 360 da simulação de semente
612. Os resultados observados abaixo usam a log-densidade preditiva conjunta
média por instante observado e cobertura marginal do intervalo nominal de 90%.

| Modelo | Log-densidade média | RMSE | Cobertura marginal |
| --- | ---: | ---: | ---: |
| Referência independente | −1,631130 | 0,560918 | 89,18% |
| Hierárquico | −1,631328 | 0,560972 | 89,18% |
| Hierárquico com prior de desvios mais amplo | −1,632146 | 0,561214 | 89,18% |

O critério pré-definido exige ganho de log-densidade nos dois priors. O
resultado foi `abstencao_ganho_instavel`. Os testes verificam recuperação
dos dois efeitos em quatro sementes com ausências por canal, abstêm-se
quando falta suporte e exercitam efeitos contextuais divergentes. O modelo
usa transições e ruídos fixos pela simulação. Nenhum coeficiente foi
estimado com dados de participante. [Hipóteses e próximos modelos](modelos-matematicos.md)

## Limites científicos e operacionais

- O SIRE revisa oito dossiês públicos e todos continuam bloqueados para aplicação.
- A revisão do Atlas verifica estrutura, proveniência e histórico. A avaliação
  de redundâncias conceituais e a expansão para as metas de catálogo seguem
  em curadoria humana.
- O DPE apresenta métricas de forma textual e recorrência de temas declarados.
  Evolução semântica automática e persistência de interesses dependem de
  protocolos e validação próprios.
- Os agentes revisam catálogos públicos e encaminham decisões a pessoas. O
  ambiente privado do participante e chamadas externas ficam fora dos contratos.
- A verificação em um MacBook, iPhone físico e rede privada do operador
  permanece pendente. A alpha está preparada para revisão sem publicar serviço,
  banco ou resultado individual.
