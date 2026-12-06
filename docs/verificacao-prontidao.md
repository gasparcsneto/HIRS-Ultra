# Verificação de prontidão e expansão

A suíte local usou dados sintéticos. Passaram 27 testes Rust, 14 Python,
14 de navegador, formatação, Clippy, build da interface e Gitleaks.
As verificações cobrem migração, consentimentos independentes, registro e
exclusão de notas, revogação, exportação, DPE, ausência, curadoria sem entrada
privada e regressões do fluxo original. O teste móvel usa WebKit emulando
iPhone, sem ensaio em dispositivo físico.

Os SHAs publicados dos PRs empilhados estavam aprovados em push e PR.

| PR | Push | Pull request |
| --- | --- | --- |
| #3 | [Execução](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47482169202) | [Execução](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47482172682) |
| #5 | [Execução](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47483304137) | [Execução](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47483311149) |
| #6 | [Execução](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47485266952) | [Execução](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47485269777) |
| #7 | [Execução](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47488481230) | [Execução](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47488484930) |

## Ensaio multidimensional

Semente 319, treino anterior ao instante 520, teste até 699.
A cobertura corresponde aos intervalos marginais da mistura completa.

| Configuração | RMSE | Log-densidade conjunta média | Cobertura marginal |
| --- | ---: | ---: | ---: |
| Estados independentes | 0,5249 | −1,5516 | 89,2% |
| Grade base | 0,5176 | −1,4909 | 89,5% |
| Grade reduzida | 0,5484 | −1,5995 | 89,2% |
| Prior mais concentrado | 0,5176 | −1,4909 | 89,5% |
| Ruído de processo independente | 0,5162 | −1,5050 | 90,4% |

A conclusão foi **abstenção de acoplamento por ganho instável**. A grade
base melhorou a previsão sintética, mas a reduzida ficou abaixo da
referência em log-densidade. A suíte verificou recuperação em três
sementes acopladas, com e sem lacunas, e abstenção em duas sementes sem
acoplamento e numa série sem suporte contextual. Ainda estão pendentes
validação humana externa, interação contextual multidimensional, máscaras
parciais, covariâncias livres e calibração para outras famílias. A
curadoria da bateria psicométrica depende de evidência e autorização da
edição no uso pretendido. [Modelos](modelos-matematicos.md) · [Curadoria](curadoria-cientifica.md)
