# Matriz das famílias de estímulos e variantes HMAA

Este documento descreve `scripts/build_hmaa_family_matrix.py`, gerador determinístico da matriz das famílias de estímulos e variantes HMAA, com o esquema versionado `hirs-ultra.catalog.hmaa-family-matrix/v1`. A entrega foi feita em uma faixa paralela isolada (worktree git separado) do piloto multiagente elástico, apenas com Python e documentação.

## 1. Princípios preservados

- **Dados estritamente sintéticos** e saídas **estritamente descritivas**: contagens inteiras, dimensões de parâmetros declaradas, cobertura de variantes, referências cruzadas estruturais e digests SHA-256.
- **Zero invenção científica**: a matriz deriva exclusivamente dos sete catálogos de famílias existentes e dos vínculos que eles declaram com `catalog/hmaa-protocols.json` e `catalog/ontology.json`. Não cria estímulos, variantes, protocolos, indicadores ou referências.
- **Abstenção explícita de inferência**: o campo `abstention_statement` declara que a matriz não constitui escore, índice, norma, estimativa de precisão ou confiabilidade, tendência, ranking, diagnóstico ou inferência clínica.
- **Exclusão estrutural de conteúdo pessoal**: `personal_entries.narrative` e `personal_profile.alias` são listados em `private_fields_excluded`; as chaves `narrative`, `alias`, `personal_entries` e `personal_profile` nunca são copiadas para JSON, CSV ou HTML, mesmo que aparecessem nos catálogos (verificado por teste com sentinelas).
- **Arquivos protegidos intactos**: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md` e `Cargo.lock` não foram alterados. Nenhum arquivo em `web/`, `server/`, `scripts/testes_afetados.py` ou `tests/test_testes_afetados.py` foi tocado.

## 2. Fontes e vínculos declarados

| Família (`family_id`) | Arquivo | Raiz JSON | Unidade | Base do vínculo com protocolos |
|---|---|---|---|---|
| `hmaa-binary-stimuli` | `catalog/hmaa-binary-stimuli.json` | objeto | tarefa binária (chave do objeto) | chave da tarefa igual a `protocol.execution.experiment` |
| `hmaa-guide-family` | `catalog/hmaa-guide-family.json` | objeto com `variants` | variante de roteiro | `id` da variante igual a `activities[].id` |
| `hmaa-prior-list-intrusion` | `catalog/hmaa-prior-list-intrusion.json` | objeto | catálogo de protocolo único | `indicator` igual a `protocol.atlas_node` |
| `hmaa-simple-cue` | `catalog/hmaa-simple-cue.json` | objeto | catálogo de protocolo único | `indicator` igual a `protocol.atlas_node` |
| `hmaa-spatial-reordering` | `catalog/hmaa-spatial-reordering.json` | objeto | catálogo de protocolo único | `indicator` igual a `protocol.atlas_node` |
| `hmaa-verbal-interference` | `catalog/hmaa-verbal-interference.json` | objeto | catálogo de protocolo único | `indicator` igual a `protocol.atlas_node` |
| `hmaa-visual-structure` | `catalog/hmaa-visual-structure.json` | lista | item de estímulo (posição na lista) | nenhum vínculo declarado no catálogo |

`catalog/hmaa-visual-structure.json` é uma lista sem campo de indicador ou de protocolo. Por isso a matriz registra a ausência de vínculo declarado, em vez de associar a família a um experimento por convenção externa aos catálogos.

Na ontologia, cada indicador, escopo ou característica declarado é conferido contra a versão mais recente do nó em `catalog/ontology.json` (presença, `kind` e `version`), e os macrodomínios são obtidos pelas relações `parte_de`. As fontes declaradas nas variantes de roteiro são conferidas contra `ontology.sources`.

## 3. Conteúdo da matriz

- `schema`, `version`, `catalog_versions` (versão de `hmaa-protocols.json`, `release` e `schema_version` da ontologia) e `source_catalogs` (SHA-256 dos bytes de cada arquivo de família).
- `summary`: número de famílias, unidades por família, protocolos no catálogo HMAA, protocolos vinculados por campos declarados, protocolos de experimento vinculados e protocolos de experimento sem vínculo declarado nos catálogos de famílias.
- `families[]`: tipo da raiz, versão declarada, SHA-256 do arquivo, unidades, `parameter_dimensions` (cada chave declarada, tipos JSON, presença nas unidades e valores escalares distintos), `coverage` (contagens descritivas próprias de cada família) e `cross_references` (base do vínculo, protocolos vinculados e conferências de igualdade entre campos declarados).
- `matrix_sha256`: SHA-256 do JSON canônico (chaves ordenadas, separadores compactos, UTF-8, no estilo da RFC 8785 usado pelos scripts existentes) de todo o conteúdo exceto o próprio digest.

### Contagens descritivas medidas na base `main` `f58981c9`

- Famílias: **7**; unidades: **596** (44 tarefas binárias, 540 variantes de roteiro, 1 + 1 + 1 + 1 catálogos de protocolo único e 8 itens de estrutura visual).
- Tarefas binárias: **530** tentativas declaradas; **44** indicadores declarados distintos, todos presentes na ontologia; em **44/44** tarefas o número de rótulos coincide com o número de condições; em **44/44** o indicador declarado é igual ao `atlas_node` do protocolo vinculado.
- Variantes de roteiro: **540**, sem IDs duplicados; métodos declarados: `reflexao` **362** e `observacao` **178**; **47** modelos (`template`), **226** escopos, **540** indicadores, **526** características e **112** fontes distintos; todas as **540** variantes correspondem a um protocolo existente, com escopo, método, indicador/`atlas_node` e passos da família iguais aos do protocolo vinculado.
- Protocolos vinculados por campos declarados: **588** de **701**. Dos **53** protocolos de experimento, **48** têm vínculo declarado; os **5** sem vínculo declarado são `classificar_figura_composta` (`estrutura_visual`), `detectar_forma_original` (`deteccao_visual`), `escolha_visual_original` (`escolha_visual`), `reconstituir_ordem_palavras` (`memoria_verbal`) e `retencao_espacial_original` (`memoria_espacial`).
- `matrix_sha256`: `d599e4836668e1eba536063fa064dfcdd00515e3755d74ae64d41ac0eac2a61c`.

Essas contagens descrevem apenas a estrutura dos catálogos atuais; não medem desempenho, qualidade ou propriedades psicométricas.

## 4. Uso

```bash
python3 scripts/build_hmaa_family_matrix.py
python3 scripts/build_hmaa_family_matrix.py --familia hmaa-guide-family \
  --output-json matriz.json --output-csv matriz.csv --output-html matriz.html
```

- Sem saídas indicadas, imprime o resumo descritivo em JSON.
- `--familia` restringe a matriz a uma família (nome do arquivo sem `.json`); o filtro fica registrado em `filters` e altera o digest.
- `--catalog-dir` permite apontar outro diretório de catálogos.
- CSV: RFC 4180 com BOM UTF-8 e fim de linha CRLF, uma linha por unidade.
- HTML: relatório imprimível autocontido, com `<style>` interno, sem `style=` inline, sem `<script>` e sem recursos externos.

## 5. Testes

`tests/test_hmaa_family_matrix.py` contém 7 testes: esquema, fontes e resumo; determinismo e SHA-256 canônico (inclusive com ordem de chaves invertida); vínculos apenas por campos declarados; referências ontológicas e dimensões de parâmetros; exclusão estrutural de campos pessoais com sentinelas; filtro por família; exportações CSV/HTML e CLI.

O novo script não foi registrado em `scripts/testes_afetados.py` porque esse arquivo está reservado à outra faixa paralela (lote 09). A CI executa a suíte Python completa, então a cobertura obrigatória não muda.

## 6. Integração opcional não realizada

O gancho opcional em `scripts/verify_consolidated_dossier.py` não foi adicionado: o verificador tem mais de 6.000 linhas e qualquer integração ali deixaria de ser pequena, além de ampliar o risco de conflito com trabalhos paralelos.
