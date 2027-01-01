# Matriz de currículo, questionário e curadoria

Este documento descreve `scripts/build_curriculum_matrix.py`, gerador determinístico da matriz com o esquema versionado `hirs-ultra.catalog.curriculum-matrix/v1` (versão `1.0.0`). A entrega foi feita na faixa paralela B do piloto multiagente elástico, somente com Python e documentação.

## 1. Princípios

- Desenvolvimento e testes usam somente dados sintéticos.
- As saídas são estritamente descritivas: contagens inteiras, estrutura, referências cruzadas declaradas e digests SHA-256.
- O gerador deriva exclusivamente de `catalog/curriculum.json`, `catalog/questionnaire.json` e `catalog/curation.json`, e dos vínculos que esses arquivos declaram com `catalog/ontology.json`, `catalog/registry.json`, `catalog/hmaa-protocols.json` e os arquivos `catalog/skae-*.json`, descobertos em ordem alfabética.
- O campo `abstention_statement`, presente em JSON, CSV e HTML, declara abstenção de inferência conjunta, causal ou clínica. A matriz não constitui escore, índice, norma, estimativa de precisão ou confiabilidade, tendência, ranking, diagnóstico, nem indicação de progresso, melhoria ou deterioração. O campo `inference` registra essas abstenções separadamente.
- `personal_entries.narrative` e `personal_profile.alias` são excluídos estruturalmente. Antes de qualquer projeção, o gerador remove recursivamente as chaves `personal_entries`, `personal_profile`, `narrative` e `alias`, inclusive variantes com esses nomes. A exportação copia apenas campos permitidos.

## 2. Estrutura e vínculos

A matriz preserva a ordem declarada nos arquivos. Cada entrada é identificada pelo arquivo e pela posição JSON, a partir de zero:

- `curriculum.json`: cada elemento da lista;
- `questionnaire.json`: o próprio questionário e, separadamente, cada item;
- `curation.json`: cada candidato.

O currículo atual não declara `id`. A posição serve apenas para localizar a entrada na matriz e não é apresentada como identificador do catálogo; o campo `id` aparece como `não declarado`.

| Base | Campos de origem | Destinos |
|---|---|---|
| Igualdade exata do `id` declarado | `id` | Identificadores declarados nos destinos: `nodes` da ontologia; `instruments` e `development_fixtures` do registro; `activities` dos protocolos HMAA; `candidates` dos catálogos SKAE; chaves de `records` e `identities` da linhagem SKAE |
| Referência à ontologia | `construct_ids`, `ontology_id`, `ontology_ids` | `ontology.json` |
| Referência ao registro | `registry_id`, `registry_ids` | `registry.json` |
| Referência a protocolos | `protocol_id`, `protocol_ids`, `hmaa_protocol_id`, `hmaa_protocol_ids` | `hmaa-protocols.json` |
| Referência a SKAE | `skae_id`, `skae_ids` | Arquivos `skae-*.json` |

Nos catálogos atuais, os vínculos existentes vêm de construct_ids (em curation.json) e da igualdade exata entre identificadores declarados. Cada referência registra o campo de origem e a base usada.

Nenhum vínculo é criado a partir de nomes, textos livres, URLs ou construtos compartilhados. Quando não há vínculo, o resultado é `não declarado`. Uma referência explícita cujo identificador não existe no destino é registrada como `não encontrado` e listada em `unresolved_references`. Identificadores duplicados são contados e listados.

Para um nó da ontologia referenciado, a matriz preserva todas as versões desse nó e lista as relações que a própria ontologia declara para ele. Para a linhagem SKAE, preserva `canonical_id`, `relation` e `parent` declarados.

## 3. Resultado nos catálogos atuais

| Contagem descritiva | Valor |
|---|---:|
| Entradas do currículo | 7 |
| Questionário | 1 |
| Itens do questionário | 4 |
| Ocorrências de figuras nos itens | 18 |
| Opções listadas nos itens | 16 |
| Candidatos de curadoria | 45 |
| Referências a construtos na curadoria | 198 |
| Construtos distintos referenciados | 136 |
| Candidatos sem construtos declarados | 7 |
| Total de entradas da matriz | 57 |
| Entradas com vínculo declarado | 46 |
| Entradas sem vínculo declarado | 11 |
| Referências encontradas | 273 |
| Referências não encontradas | 0 |

Referências encontradas por destino: 198 em `ontology.json`, 3 em `registry.json`, 25 em `skae-expansion.json`, 2 em `skae-instruments.json` e 45 em `skae-lineage.json`. Para `hmaa-protocols.json` e `skae-ota.json`, o vínculo é `não declarado`. As 11 entradas sem vínculo declarado são as 7 entradas do currículo e os 4 itens do questionário.

- `matrix_sha256` na geração desta documentação: `6556852aad6903d527efe4d9455287e91553c5e4055dc400763f11da93ea4b63`.

Essas contagens descrevem apenas a estrutura dos catálogos; não medem desempenho, qualidade ou propriedades psicométricas.

## 4. Integridade e formatos

- `source_catalogs` registra versões declaradas e o SHA-256 do JSON canônico de cada catálogo depois da remoção dos campos pessoais. Assim, uma alteração somente em conteúdo pessoal não altera nenhum digest exportado.
- `matrix_sha256` é o SHA-256 do JSON canônico de todo o conteúdo, exceto o próprio digest: chaves ordenadas, separadores compactos e UTF-8.
- JSON: a CLI grava o JSON canônico seguido de uma quebra de linha. Sem opções de saída, imprime esse JSON na saída padrão.
- CSV: RFC 4180, BOM UTF-8 e CRLF. Há uma linha por referência declarada e uma linha para cada par de entrada e catálogo de destino sem vínculo declarado. Células textuais que poderiam ser interpretadas como fórmulas recebem um apóstrofo inicial.
- HTML: relatório imprimível e autocontido, com `<style>` interno, sem atributo `style=`, sem `<script>` e sem recursos externos. Todo conteúdo textual é escapado; URLs aparecem apenas como texto.

## 5. Uso

```bash
python3 scripts/build_curriculum_matrix.py
python3 scripts/build_curriculum_matrix.py \
  --output-json matriz.json --output-csv matriz.csv --output-html matriz.html
```

`--catalog-dir` permite indicar outro diretório. A CLI retorna código 2 se um catálogo obrigatório estiver ausente, se o JSON tiver chaves duplicadas ou constantes inválidas, se a estrutura for inválida ou se as saídas coincidirem entre si ou com um catálogo de entrada.

## 6. Testes e limites

`tests/test_curriculum_matrix.py` contém 7 testes: contagens e referências dos catálogos atuais; determinismo e SHA-256 canônico; vínculos declarados, ausentes e não encontrados; exclusão de campos pessoais com sentinelas; exportações, escape de conteúdo e abstenção; CLI e proteção das entradas; rejeição de estruturas inválidas.

O script não foi registrado em `scripts/testes_afetados.py` nem em `scripts/verify_consolidated_dossier.py`, porque esses arquivos estão reservados à outra faixa paralela (lote 10). A CI executa a suíte Python completa.

## 7. Verificação offline (Lote Accelerated 12)

A CLI passou a aceitar `--verify ARQUIVO`, sem alterar a geração nem as saídas anteriores. A verificação lê o arquivo com a mesma rejeição de chaves duplicadas e constantes inválidas usada nos catálogos e confere:

- esquema `hirs-ultra.catalog.curriculum-matrix/v1` e versão `1.0.0`;
- `matrix_sha256` recalculado sobre o JSON canônico do conteúdo sem o próprio digest;
- presença da declaração de abstenção;
- exclusão declarada de `personal_entries.narrative` e `personal_profile.alias` e ausência de chaves pessoais;
- presença da lista `entries` e do objeto `summary`.

Com `--expect-current-catalogs`, a matriz também é regenerada a partir dos catálogos atuais e o digest é comparado. Isso distingue uma matriz íntegra, mas gerada de outros catálogos. A saída é `hirs-ultra.catalog.curriculum-matrix-verification/v1`. Códigos de saída: 0 válida, 1 divergente ou inválida, 2 erro de uso ou de leitura.

```bash
python3 scripts/build_curriculum_matrix.py --verify matriz.json
python3 scripts/build_curriculum_matrix.py --verify matriz.json --expect-current-catalogs
```

Na interface, a seção `#analise?secao=auditoria-catalogos` aceita `curriculum-matrix/v1` e verifica `matrix_sha256` via WebCrypto, com as mesmas regras de digest canônico, abstenção e campos privados. Ela mostra contagens descritivas declaradas na matriz e não a compara com os catálogos atuais.
