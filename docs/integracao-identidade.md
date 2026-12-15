# Integração de evidências e expansão da ontologia

A revisão parte do SHA aprovado `221ad5f` do PR #12. Conserva os
24 módulos, os fluxos de consentimento, as seis migrações
anteriores, os 100 candidatos do Open Test Archive e as metas
científicas das Issues #1, #2 e #4. A base do PR é a branch do #12,
para revisão do delta com o histórico consolidado preservado.

## Human Identity Ontology

A edição 0.8.0 conserva os 50 macrodomínios e contém 30 subdomínios,
37 construtos, 150 facetas, 2 nuances e 4 indicadores. As 189
características candidatas correspondem à soma de construtos,
facetas e nuances. O primeiro lote acrescenta 161 nós ocupacionais
do O*NET 30.3, 20 do RDoC e dois relacionados à autocompaixão e à
flexibilidade cognitiva percebida. Os descritores ocupacionais em
inglês mantêm seu idioma. Os rótulos de agrupamento da interface
são de curadoria. Cada nó novo preserva sua definição, identificador
e referência. Os dois indicadores do RDoC são operacionalizações
candidatas para uma tarefa com condições declaradas.
[O*NET, Content Model Reference](https://www.onetcenter.org/dictionary/30.3/text/content_model_reference.html) · [Definições RDoC](https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs)

O pipeline lê o arquivo oficial versionado, verifica SHA256, seleciona
hierarquias predefinidas e rejeita identificadores duplicados e grupos
ausentes. A revisão bloqueia duplicatas normalizadas na mesma
hierarquia, sinaliza rótulos repetidos em hierarquias distintas e
expõe três sobreposições candidatas entre fontes. Modéstia e humildade,
por exemplo, mantêm conceitos separados em seus contextos de origem.
O relatório de revisão vincula a base e a proposta ao mesmo digest.
A promoção de equivalências e a deduplicação entre taxonomias exigem
conferência das definições e populações.

```sh
git show 221ad5f:catalog/ontology.json > /tmp/hirs-ontology-base.json
python3 scripts/acquire_ontology.py /pasta/db_30_3_text.zip \
  --sha256 7758ec966fd91895b3d290b83c9f1f1d46730d37fdda4faac67104d1c0d2a780 \
  --base /tmp/hirs-ontology-base.json --additions catalog/ontology-reviewed-batch.json \
  > /tmp/hirs-ontology-batch.json
python3 scripts/review_ontology.py /tmp/hirs-ontology-batch.json \
  --base /tmp/hirs-ontology-base.json --batch
```

Digest da proposta adotada
`7853eb4293b7f86955d16d24d4528a0f669a2348d444b49769c7efe9d4482683`.
O comando de aplicação atômica existente usa `--apply-review` após
revisão humana do par de versões. O próximo marco de curadoria é
100 subdomínios, 500 características, 1.000 indicadores e 200
instrumentos rastreáveis. Os objetivos finais continuam em
300+, 2.000+, 10.000+ e 400+, respectivamente. Inteligência
hierárquica, neuropsicologia, identidade narrativa, valores
transculturais e psicologia diferencial requerem taxonomias
e revisões dedicadas. [Plano diretor](plano-diretor.md)

## SKAE e SIRE

Os 100 registros do PR #12 permanecem intactos. A nova camada de descoberta
traz sete candidatos adicionais do Open Test Archive e dois registros de
versões brasileiras com fontes primárias. O inventário de 146 entradas
inclui sobreposições, famílias, edições e 11 dossiês SIRE. Os dois novos
dossiês cobrem o recorte de 12 respostas da SCS brasileira e a CFS
brasileira, distinta do CFI. A autora da SCS-SF publica permissão de uso
da forma original e tradução sob condições. A redação brasileira, a
administração em formato breve e a incorporação digital têm revisão
própria. A aplicação HIRS permanece bloqueada.
[Estudo brasileiro da SCS-SF](https://doi.org/10.34019/1982-1247.2022.v16.31549) · [Estudo brasileiro da CFS](https://doi.org/10.21500/20112084.7717) · [Direitos e condições da SCS](https://self-compassion.org/faqs-for-researchers/)

`python3 scripts/skae.py prioritize --interest macro-12` abre a fila
pública sem acessar o laboratório. A ordenação considera prioridade
declarada, idioma brasileiro, estágio de evidência e situação
documentada de direitos. Os campos permanecem separados. O idioma
alemão, inglês ou espanhol continua disponível para triagem e
adaptação. A avaliação metodológica, disponibilidade atual e direito
de uso ainda exigem revisão por edição. [Fluxo TPAE](tpae.md)

## Human Identity Integration Engine e ASIE

No Atlas, um titular autenticado com consentimento vigente pode
abrir um dossiê de característica. O dossiê lista a definição,
edição ontológica, proveniência, candidatos associados, datas,
contextos e vínculos. O usuário declara se o vínculo é relacionado,
contrário ou inconclusivo. O sistema guarda o identificador e o
consentimento do vínculo. A consulta oferece até 60 fontes recentes
por característica. As fontes elegíveis são métricas DPE disponíveis,
registros de caderno ou entrevista, avaliações externas agregadas
e sessões concluídas. Narrativas, escores, itens e chaves ficam
fora do dossiê. O proprietário pode exportar ou remover vínculos.
A exclusão de um registro e a revogação de uma fonte DPE retiram
seus vínculos.

O Atlas e a proveniência dos relatórios identificam o significado da data
de cada fonte. Para importações, entradas e sessões, a data corresponde
à importação, gravação ou ao encerramento registrado em UTC. Para
avaliações externas, corresponde à data declarada para a avaliação.
O contrato histórico conserva `observed_at`. A ordem desse campo situa
os registros na cronologia. A data em que um episódio retrospectivo
ocorreu pode permanecer desconhecida.

A perspectiva temporal aceita um intervalo inclusivo de datas junto
com os filtros de método e contexto. O intervalo usa os dias disponíveis
nas fontes e preserva a origem de cada data junto ao vínculo.

Na cobertura local, uma linha de revisão histórica abre o histórico
vinculado no dossiê atual. A pessoa pode consultar a definição da
edição registrada no vínculo. As perspectivas científicas da edição
atual conservam o recorte por revisão e consentimento.

O HIIE permanece em abstenção de mensuração conjunta. O DCHIM
continua restrito aos experimentos sintéticos. O ASIE pode usar a
revisão selecionada para contar vínculos, métodos, contextos e
declarações contrárias. A falta de cobertura ou a divergência pode
priorizar uma nova observação se o participante não declarou
outra preferência. Tempo, esforço, redundância e elegibilidade
continuam a limitar o plano. Um clique separado abre o planejamento
de sessões. A recusa continua disponível.

O DPE acrescenta a média da razão tipo-token em janelas móveis de 20
palavras, com normalização de maiúsculas, sem retroprocessar fontes
antigas. As janelas curtas se abstêm. O valor descreve o documento e
a segmentação adotada. Complexidade narrativa e evolução temática
continuam dependentes de protocolos próprios. Tema e contexto
permanecem declarados pelo participante.

## Atlas 0.9.0 e cobertura individual

A expansão acrescenta 96 nós a partir de fontes não ocupacionais.
O catálogo conserva 50 macrodomínios e passa a 44 subdomínios,
106 construtos, 157 facetas, 2 nuances e 10 indicadores candidatos.
São 265 características ao contar construtos, facetas e nuances.
O lote acentua domínios pouco cobertos na edição anterior. Ele
inclui Schwartz, SDT, CAPS, Whole Trait Theory, identidade narrativa,
DIAMONDS, CHC, Cognitive Atlas, CogPO, RDoC, HEXACO, VIA e coordenadas
interpessoais. IPIP e BFAS continuam presentes em seus registros
versionados. A edição preserva diferenças entre taxonomias,
processos, operações de tarefa e observações.
[Lote 0.9.0](../catalog/ontology-cognitive-context-batch.json)

O lote aditivo passou pela revisão de referências, versões,
ancoragem hierárquica e sobreposições sobre a base do PR #13.
Digest da proposta `67c8eafa1c30f28616cf74c3f11dad95f91bc2698210eda25ff87f66271a1193`.
Os marcos de 100 subdomínios, 500 características, 1.000 indicadores
e 200 instrumentos seguem em vigor. O SKAE passa a 150 registros
de descoberta, contando versões e famílias. O SIRE tem 13 dossiês.
Os novos dossiês do QPV e da BPNSFS registram as edições brasileiras.
O estudo da BPNSFS cobre adolescentes e tem autorização vinculada
àquela pesquisa. Evidência em outras amostras coloca em questão
o quanto o instrumento distingue satisfação e frustração.
[Estudo QPV](https://doi.org/10.1590/S0102-37722009000300010) · [Estudo BPNSFS](https://doi.org/10.1590/1413-8271202530e277758) · [Evidência contrária](https://doi.org/10.1037/pas0001193)

O painel HIIE de cobertura agrupa vínculos pela revisão e mostra
métodos, contextos, período observado e discordâncias declaradas.
A lista de lacunas representa ausência de vínculo na edição atual.
Vínculos históricos continuam visíveis com a revisão correspondente.
A escolha de uma característica abre o dossiê e o planejamento
autorizado do ASIE. As contagens descrevem cobertura de registro.
O planejamento pelo dossiê mostra separadamente vínculos vigentes,
registros distintos, métodos e contextos informados. Se uma fonte
estiver ligada à característica e a um indicador, suas duas ligações
contribuem para a contagem de vínculos e a fonte aparece uma vez na
contagem de registros. As direções contrária e inconclusiva descrevem
vínculos. A independência e o ganho de informação individual permanecem
indeterminados.

No recorte integrativo, os registros do caderno mostram a distribuição
por tipo de resultado, incluindo os roteiros descritivos e os
experimentos originais. A contagem considera cada fonte vigente uma
vez por método e tipo, mesmo quando ela sustenta mais de um vínculo.
O resumo exibe totais, com a narrativa reservada ao caderno.

## Grafo científico no Atlas

O dossiê local oferece um recorte navegável com a edição do Atlas,
revisões dos nós, proveniência e natureza declarada das relações.
Ele reúne referências, candidatos SIRE/SKAE, protocolos HMAA,
métodos propostos, contextos, temporalidade e vínculos HIIE. Localize
um macrodomínio ou característica no Atlas, consulte as evidências
locais e abra **Grafo científico da característica**. As relações
podem ser filtradas. A revisão do protocolo aparece na identidade
do vértice do protocolo. A narrativa fica no diário cifrado.

Hierarquia, associação, sobreposição candidata, operacionalização
e equivalência candidata têm predicados próprios. Uma relação
causal demonstrada exigiria revisão explícita de desenho, direção,
estimando, população e validade contextual. Esta edição não
publica relações causais. As relações podem direcionar a coleta e
a navegação. A calibração DCHIM continua em dados sintéticos e
não usa o grafo para atribuir cargas ou coeficientes.

O grafo marca separadamente catalogação, existência de indicador
operacional candidato, observação com vínculo vigente, concordância
ou discordância declaradas e evidência insuficiente para inferência.
Registros de avaliação externa conservam a proveniência declarada
e não comprovam uma aplicação autorizada no HIRS. As aplicações
instrumentais continuam bloqueadas. A contagem do ASIE considera
a característica e seus indicadores diretamente ligados, com
consentimento atual e revisão correspondente. O HMAA usa seus
critérios próprios de reutilização, finalidade, contexto e prazo.

Quando um registro sustenta mais de um vínculo no dossiê, a
perspectiva integrativa apresenta as duas contagens. A concordância
declarada inclui os contextos disponíveis e o número de registros
sem contexto para a mesma revisão. Métodos e registros distintos
podem compartilhar participante, ocasião ou instrumento. A
independência permanece indeterminada.

A busca de macrodomínios reaproveita o índice da edição carregada.
O catálogo detalhado é materializado ao abrir a seção e mantém a
seleção quando o filtro de macrodomínios muda. Em um ensaio Node
24 do Atlas 0.122.0, com 3.061 linhas de revisão e 50 macrodomínios,
sete consultas retornaram os mesmos identificadores. A mediana
do cálculo isolado passou de 0,343 ms para 0,0011 ms por consulta
com o índice pronto. O ensaio não inclui renderização, rede ou
medições em dispositivo físico.
