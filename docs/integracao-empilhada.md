# Estratégia de integração consolidada

A inspeção das referências remotas em 5 de dezembro de 2026 confirmou a
ordem `main (a95afff) → #3 (79f19de) → #5 (4c57ed1) → #6 (e803a0e) → #7 (9f1df0e) → #8 (56fdc6f) → #9 (b29a572) → #10 (05962d4)`.
Os sete PRs estavam abertos em suas bases
publicadas. `git merge-base --is-ancestor` confirmou a relação entre
cada par e `git diff --check` aprovou os deltas. O PR #9 acrescenta a
migração 0004. A revisão de aceleração parte do #9.

| PR | SHA | Push | Pull request |
|---|---|---|---|
| #3 | `79f19de` | [47482169202](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47482169202) | [47482172682](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47482172682) |
| #5 | `4c57ed1` | [47483304137](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47483304137) | [47483311149](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47483311149) |
| #6 | `e803a0e` | [47485266952](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47485266952) | [47485269777](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47485269777) |
| #7 | `9f1df0e` | [47488481230](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47488481230) | [47488484930](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47488484930) |
| #8 | `56fdc6f` | [47490235744](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47490235744) | [47490266863](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47490266863) |
| #9 | `b29a572` | [47492534339](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47492534339) | [47492574558](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47492574558) |
| #10 | `05962d4` | [47494820525](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47494820525) | [47494859181](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47494859181) |

As execuções listadas foram conferidas pelo SHA completo e concluíram com sucesso.

O PR desta etapa usa `main` como base e preserva #10 como ancestral.
A comparação apresenta o conjunto completo em uma única revisão.
Os PRs históricos ficam disponíveis como recortes dos deltas, e as cinco
migrações mantêm a ordem. Depois de revisar e aprovar o PR consolidado,
um mantenedor pode integrá-lo manualmente com merge commit. A partir da
integração, novas branches podem nascer da `main` atualizada. Revise
separadamente a proteção da branch e a disposição dos PRs históricos.

Se a política do projeto exigir squash, ajuste os PRs sucessores de
forma explícita porque os SHAs antigos deixam de ser ancestrais.
Compare os deltas antes e depois, preserve as migrações na ordem,
e execute os testes e a CI sobre a nova base. Revise especialmente a
migração do banco e o fluxo completo de consentimento, backup, diário,
DPE, relatório, exportação e exclusão. A proteção administrativa da
`main` continua sujeita à [configuração manual](engenharia-ci.md).
