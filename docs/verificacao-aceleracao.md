# Verificação da aceleração científica

## Experimentos sintéticos

Na calibração do DCHIM, as cinco classes de postos receberam **52, 44,
55, 54 e 51** das 256 réplicas. Cada réplica usou 19 sorteios a posteriori.
O quadro mostra as decisões observadas em oito sementes por cenário.

| Cenário | Preferiu contexto | Preferiu referência | Absteve-se |
| --- | ---: | ---: | ---: |
| Efeito forte de 0,9 | 8 | 0 | 0 |
| Efeito fraco de 0,18 | 4 | 1 | 3 |
| Efeito nulo | 0 | 0 | 8 |
| Sem variação contextual | 0 | 0 | 8 |

No cenário forte, o viés médio da estimativa foi 0,00746. No cenário nulo,
o limiar de vantagem manteve a abstenção em todas as sementes. O resultado
registra falta de apoio decisivo para recuperar o modelo nulo neste ensaio.
A sequência de teste ficou fora do cálculo dos pesos de BMA e stacking.
[Especificação](modelos-matematicos.md)

No ASIE, priorizar o sinal A selecionou observação repetida com ganho
esperado de 0,542 nats. Priorizar B selecionou alternância experimental
com 0,417 nats. O cenário com quatro minutos abstém-se. Os três cenários
usam variâncias e precisões simuladas.
[ASIE](investigacao-adaptativa.md)

## Pesquisa bibliográfica

Em 5 de dezembro de 2026, uma execução consultou Crossref, Europe PMC
e OpenAlex nos planos Mini-IPIP e WHOQOL-BREF. Os três serviços
responderam HTTP 200 nessas consultas. Após agrupamento, o lote registrou
23 referências candidatas para Mini-IPIP e 22 para WHOQOL-BREF. Os dois
DOIs dos artigos de referência redirecionaram a partir de `doi.org` e
corresponderam aos registros exatos do Crossref. Na repetição, a Europe PMC
ficou indisponível, e o lote retornou 15 e 16 referências de Crossref e
OpenAlex. Os dois DOIs voltaram a corresponder no Crossref. Cada captura
preserva o resultado de seus provedores e gera seu próprio molde de revisão.

Os números são retornos de busca, sujeitos a relevância e cobertura por
provedor. Um revisor precisa confirmar correspondência entre DOI, edição e
propósito, registrar resultados favoráveis e contrários e verificar
direitos. A bateria segue bloqueada para aplicação.
[Pipeline](sire-pipeline.md)

## Operação

O laboratório mantém o esquema 4. O ensaio em Linux atualizou uma cópia
da instalação do PR #9 com SQLCipher 4.20, preservou a chave e executou
`doctor` no banco ativo e na restauração. O perfil sintético permaneceu
acessível no destino restaurado. A configuração HTTPS em loopback aceitou
o Host configurado e recusou o Host divergente.

A suíte local aprovou 39 testes Rust, 23 Python e 18 de navegador. Os
testes usam dados sintéticos e executam Chromium e WebKit com perfil
iPhone no Linux. O RustSec deixou de apontar os avisos
de SQLite e SQLCipher após a atualização e manteve o aviso de manutenção
de `paste`. O npm audit retornou zero vulnerabilidades conhecidas no lockfile.
Testes físicos em MacBook, Safari de iPhone e rede privada do operador
continuam pendentes. [Auditoria operacional](auditoria-operacional-alpha.md)
