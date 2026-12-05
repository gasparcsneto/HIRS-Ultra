# Resultados provenientes de avaliações externas

Em Pesquisa pessoal, um proprietário autenticado com consentimento ativo
pode importar um resultado agregado concedendo a autorização específica.
O fluxo registra o valor informado em documento externo, a edição, a medida,
a unidade, a data, a referência do profissional e um SHA256 opcional do
documento sob guarda do participante. A referência e o hash são declarados.
O aplicativo mantém o valor e sua proveniência sem recalcular o escore,
consultar registro profissional ou interpretar o resultado.

O formato aceita um objeto JSON ou uma lista de 1 a 12 objetos no
mesmo arquivo de até 16 KiB. O lote usa uma transação única. O exemplo usa dados sintéticos.

```json
{
  "instrument": "Instrumento sintético",
  "edition": "demonstração",
  "measure": "Contagem observada",
  "reported_value": 3,
  "unit": "unidades",
  "assessed_on": "2026-01-30",
  "professional_reference": "Referência profissional sintética"
}
```

O importador rejeita campos adicionais e aceita só um resultado agregado
por objeto. O arquivo original permanece fora do banco. O JSON de exportação
inclui os registros declarados com identificação específica. A revogação
do caderno suspende novas importações. A exclusão do registro, do perfil
ou de todo o conteúdo remove a cópia ativa. Backups e exportações
têm ciclo de guarda próprio.

A primeira bateria continua em revisão de direitos, idioma, edição,
pontuação, validade, confiabilidade, equivalência digital e situação
regulatória. Autorrelato e exercícios educacionais continuam disponíveis
nos fluxos apropriados. Os dossiês existentes preservam a revisão
profissional para instrumentos privativos. [SIRE](sire-pipeline.md) · [CFP/SATEPSI](https://satepsi.cfp.org.br/faq.cfm)

Para a seleção inicial, a Mini-IPIP mantém prioridade pela edição original
e pela documentação pública do IPIP. Uma aplicação em português requer
confirmar a versão, o estudo de adaptação, a chave e a adequação à finalidade.
Em investigação individual descritiva, justifique a utilidade do valor
agregado sem comparação populacional. Em pesquisa com instrumento,
documente protocolo e permissões. Na avaliação profissional, verifique
habilitação e condições da edição. A importação apenas arquiva o valor
informado na avaliação já realizada. [Material IPIP](https://www.ipip.ori.org/MiniIPIPTable.htm)
