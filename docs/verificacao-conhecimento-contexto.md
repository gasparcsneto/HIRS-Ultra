# Verificação de conhecimento científico e contextualidade

## Aquisição e cobertura

O ensaio público no Crossref trouxe duas páginas de 20 registros para
cada plano, BFAS e Mini-IPIP. A segunda execução usou o cache e produziu
o mesmo lote e SHA256. O molde de revisão continha 80 referências de
busca. Adaptação de cursores Europe PMC, recuo após HTTP 429, retomada
sem repetir páginas, deduplicação e importação de achados favoráveis,
contrários e inconclusivos foram verificados com respostas sintéticas
sem depender da rede.

O catálogo contém 34 entradas de descoberta, oito documentadas antes
desta etapa e 26 novas do índice público do IPIP. A contagem inclui
versões e famílias de escalas. O marco de 100 candidatos segue aberto.
O Atlas 0.6.0 preserva os 50 macrodomínios e acrescenta um subdomínio e
dez aspectos do BFAS. As versões brasileiras, a revisão profissional
e a autorização de aplicação continuam pendentes para a primeira bateria.
[SKAE](skae.md)

## Transições contextuais

Em 18 ensaios sintéticos, com seis sementes por cenário, houve apoio
à transição contextual nas seis séries com coeficientes −0,20 e 0,75.
As seis séries com transição constante registraram abstenção por ganho
instável, e as seis sem suporte contextual registraram abstenção por falta
de identificação. A comparação usou duas escalas de prior e manteve os
intervalos de treino fixos. Os testes cobriram lacunas, preservação dos
ajustes ao alterar valores de teste e recuperação dos coeficientes.

O ensaio tem um estado escalar observado, ruído conhecido e contexto
exógeno binário. Esses resultados descrevem o simulador. Modelos
multidimensionais com estados latentes e os demais modelos candidatos
seguem no plano científico. [Especificação](modelos-matematicos.md)

## Operação e testes

Em Linux, um ensaio abriu um banco sintético da versão anterior,
salvou uma cópia cifrada do esquema 4, migrou para o 5 e autenticou o
cliente. A renovação de acesso preservou a chave SQLCipher. A cópia do
esquema 4 foi restaurada em pasta separada, migrou para o 5 e conservou
o perfil. Os testes usaram HTTP loopback e configuração de origem HTTPS
simulada para conferir os atributos de cookie. A verificação em
MacBook, iPhone físico e proxy privado do operador segue pendente.

A suíte local aprovou 44 testes Rust, 26 Python e 22 de navegador em
Chromium e WebKit com perfil iPhone. Uma execução inicial encontrou
largura excedente no campo de importação no WebKit. A repetição da suíte
com o ajuste de grade e largura passou. Os testes usam dados sintéticos
e a aquisição externa trata somente metadados de publicações.
[Acesso local](acesso-local.md) · [Resultados externos](resultados-externos.md)

A auditoria dos lockfiles retornou zero vulnerabilidades conhecidas no
npm e conservou o aviso de manutenção de `paste` no RustSec.
[RUSTSEC-2024-0436](https://rustsec.org/advisories/RUSTSEC-2024-0436.html)

A primeira execução remota encontrou um diretório de chaves do teste de
recuperação com permissões diferentes das do ambiente local. O teste
passou a criar essa pasta explicitamente com modo `0700`, preservando a
exigência de privacidade do servidor. [Execução original](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/47497929685)
