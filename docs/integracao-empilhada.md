# Estratégia de integração consolidada

A inspeção das referências remotas em 5 de dezembro de 2026 confirmou a
ordem `main (a95afff) → #3 (79f19de) → #5 (4c57ed1) → #6 (e803a0e) → #7 (9f1df0e)`.
Todos os quatro PRs estavam abertos e sem conflitos em suas bases
publicadas. `git merge-base --is-ancestor` confirmou a relação entre
cada par e `git diff --check` aprovou os quatro deltas. A branch desta
etapa parte do #7.

A integração recomendada é por merge commits revisados, na mesma ordem.
Revise o delta de cada PR, incorpore-o à `main` por decisão humana e
preserve a branch de origem até rever a base do sucessor. Depois de
cada incorporação, redirecione o sucessor para `main`, confirme o
merge-base e revise o novo diff. Faça uma atualização normal da branch
de desenvolvimento se necessário e verifique a CI do novo SHA.
Esse fluxo mantém os commits e separa a revisão científica da revisão
de engenharia.

Se a política do projeto exigir squash, ajuste os PRs sucessores de
forma explícita porque os SHAs antigos deixam de ser ancestrais.
Compare os deltas antes e depois, preserve as migrações na ordem,
e execute os testes e a CI sobre a nova base. Revise especialmente a
migração do banco e o fluxo completo de consentimento, backup, diário,
DPE, relatório, exportação e exclusão. A proteção administrativa da
`main` continua sujeita à [configuração manual](engenharia-ci.md).
