# Verificação do DPE e do DCHIM

Execução local de 5 de dezembro de 2026 em Debian 13 com Rust 1.94.1,
Node.js 24.22.3 e Python 3.12. Os ensaios usaram apenas dados sintéticos.

| Verificação | Resultado observado |
| --- | --- |
| Rust | 10 testes passaram, incluindo recuperação de parâmetros, comparação com solução analítica, abstenção, integridade temporal e regressão da Fase 0 |
| Contratos de catálogo | 4 testes Python passaram, incluindo a preservação dos 24 módulos e dos 50 macrodomínios |
| Interface | 4 cenários de ponta a ponta passaram. A demonstração original e a comparação de modelos rodaram em Chromium desktop e WebKit com perfil de iPhone 13 |
| Estática e build | Formatação Rust, Clippy, TypeScript e build Vite passaram |
| Gitleaks | Varredura pré-publicação sem detecção de segredos |

## Série de demonstração

A rota local retornou 237 pares elegíveis no treino e 90 na avaliação,
entre 360 instantes e 16 observações explicitamente ausentes.

| Modelo | RMSE ↓ | Log densidade média ↑ | Cobertura observada do intervalo de 90% | Fração preditiva posterior no treino |
| --- | ---: | ---: | ---: | ---: |
| Média gaussiana | 1,004 | −1,804 | 67,8% | 0,0% |
| Contexto gaussiano | 0,898 | −1,523 | 78,9% | 0,0% |
| Contexto e defasagem | 0,676 | −1,041 | 84,4% | 32,4% |

A defasagem melhorou as métricas nesta série, mas a cobertura observada
ficou abaixo de 90% nos três modelos. Nas duas referências mais simples,
nenhuma das 256 réplicas atingiu a discrepância de resíduos observada no
treino. O gerador inclui contexto e defasagem por construção. O ensaio de
recuperação usou cinco sementes e tolerâncias de engenharia para esses
parâmetros. A média de cobertura nesse conjunto sintético ficou no
intervalo de aceitação do teste, de 84% a 96%.

A tarefa da Issue #1 continuou funcional, incluindo consentimento,
pontuação, persistência, exportação e exclusão. A comparação DCHIM não usou
seus dados. A simulação cobre um método, intervalos regulares e ausências
programadas. A validação de mensuração, múltiplos métodos, ausências
informativas, modelos latentes e grafos com previsão relacional depende de
protocolos e dados adequados. O ensaio móvel foi emulado em Linux.
[Critérios por etapa](dpe-dchim.md)
