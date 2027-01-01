# Lote Accelerated 12 — Diagnóstico da estabilidade E2E local e verificação offline de curriculum-matrix/v1

**Data:** 2026-12-31 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `3dcd24d9de32c8f345569987eb20870c5249c376` (após o Lote 11, PR #86).
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos.

---

## 1. Estabilidade das execuções E2E locais

### 1.1 Medições neste lote

Ambiente: 8 CPUs (KVM), sem cota de CPU no cgroup e sem períodos de limitação (`nr_throttled 0`); 16.002 MB de memória, sem swap. Inicialmente a carga média de 1 min era 0,27 e havia 14.496 MB disponíveis. Os demais processos eram serviços da própria máquina e da área de trabalho, com poucos por cento de CPU cada; nenhum outro teste estava em execução. Durante os testes, os processos com maior uso de CPU eram os dois servidores `hirs-server` e os navegadores do próprio Playwright.

Todas as execuções usaram `--retries=0`, 2 workers e as portas 3419 e 3420. A carga foi amostrada uma vez por segundo.

| Execução | Resultado | Tempo (s) | Carga média de 1 min (máx. / média) | Memória disponível mínima (MB) | CPU ociosa mínima | Duração por teste p50 / p90 / máx. (s) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Linha de base 1 (`main`) | 250/250 | 714,08 | 5,40 / 2,50 | 12.262 | 29,8% | 5,1 / 10,6 / 24,2 |
| Linha de base 2 (`main`) | 250/250 | 721,08 | 4,39 / 2,56 | 11.986 | 27,2% | 5,3 / 10,2 / 24,3 |
| Final 1 (este lote) | 252/252 | 703,89 | 6,52 / 2,76 | 12.185 | 28,7% | 5,2 / 10,1 / 29,7 |
| Final 2 (este lote) | 252/252 | 693,15 | 5,44 / 3,03 | 12.011 | 27,8% | 5,0 / 9,7 / 23,3 |

Nas quatro execuções, o tempo de CPU roubado (`steal`) teve máximo de 0,1%, e o intervalo entre amostras do monitor ficou entre 1,00 s e 1,02 s. Na primeira execução final, o teste `chromium-desktop` de `hmaa-experimental.spec.ts:180` (contorno sonoro) passou em 29,7 s; o mesmo teste levou 14,1 s nas duas execuções da linha de base. Enquanto ele durava, o outro worker continuou concluindo testes. A causa dessa variação individual não foi determinada.

### 1.2 Evidências das falhas do Lote 11

- Das falhas do Lote 11, várias ocorreram simultaneamente nos dois workers, em testes e navegadores diferentes. Os testes seguintes voltaram às durações normais.
- Um dos testes falhou durante o encerramento do contexto do navegador (`Tearing down "context" exceeded the test timeout of 30000ms`), e outro em `page.evaluate`, que não depende de esperar um elemento da interface. Relógios de teste de 30 s e 60 s registraram durações de aproximadamente 1,5 a 1,7 min.
- Na 6ª execução do Lote 11, um monitor que dormia 1 s registrou, às 20:54:49 (UTC-3), um intervalo de 90,92 s nos relógios monotônico e de parede. Os dois testes que falharam naquele momento gravaram seus artefatos no mesmo segundo (20:54:49). Às 20:55:53 (UTC-3), o mesmo monitor registrou 1,01 s no relógio monotônico e 63,93 s no relógio de parede. A carga média permaneceu em 3,32. Às 20:55:55 (UTC-3), o registro da montagem `/cursor/stores` mostrou o reinício desse serviço.
- O registro do núcleo contém mensagens de retomada da máquina virtual (`crng reseeded due to virtual machine fork`) e avisos do balão de memória (`virtio_balloon ... Out of puff!`) em outros momentos, inclusive entre e depois das execuções do Lote 11. Essas mensagens não coincidem de forma exata com todas as falhas.

### 1.3 Conclusão e decisão

As evidências apontam para pausas da máquina virtual compartilhada inteira, externas aos testes, e não para saturação sustentada de CPU. A causa exata de cada pausa no hospedeiro não foi medida.

- **Workers e CPUs:** 2 workers em 8 CPUs deixaram CPU ociosa (mínimo de 27,2% nas execuções medidas). Reduzir ou aumentar o número de workers não evitaria uma pausa de toda a máquina.
- **Servidor em duas portas:** cada worker usa um servidor próprio com dados isolados. As falhas atingiram tanto a mesma porta nos dois workers quanto portas diferentes.
- **WebKit:** houve falhas em `chromium-desktop` e em `webkit-iphone`.
- **Esperas da interface:** os testes usam em geral asserções que aguardam o estado da interface. As falhas em ações diversas e no encerramento do navegador não se explicam por uma espera específica.

Nenhuma alteração foi feita na configuração do Playwright, nos testes existentes nem na CI. Todas as asserções foram preservadas, nenhum prazo foi aumentado e nenhuma nova tentativa automática foi adicionada. As duas execuções finais consecutivas ficaram 100% verdes. Esse resultado não elimina o risco de novas pausas da máquina; a validação decisiva continua sendo a CI sobre o SHA exato.

---

## 2. Verificação offline de `curriculum-matrix/v1`

Origem: prioridade 2 da seção 4.A de `docs/revisao-estrategica-lotes-06-10.md` e item omitido no Lote 11 (inclusão da matriz de currículo).

- **CLI:** `scripts/build_curriculum_matrix.py --verify ARQUIVO` verifica offline esquema, versão, `matrix_sha256`, declaração de abstenção, exclusão de campos privados e estrutura. Com `--expect-current-catalogs`, regenera a matriz e compara o digest com os catálogos atuais. Emite `hirs-ultra.catalog.curriculum-matrix-verification/v1`. Códigos de saída: 0 válida, 1 divergente, 2 erro de uso ou leitura.
- **Interface:** `#analise?secao=auditoria-catalogos` aceita `curriculum-matrix/v1`, verifica o digest via WebCrypto SHA-256 e mostra contagens descritivas declaradas. A exportação CSV da verificação inclui essas contagens.
- **Retrocompatibilidade:** a geração padrão da matriz e as verificações dos esquemas anteriores não mudaram. O JSON gerado para os catálogos atuais foi comparado com o da versão anterior e é idêntico.
- **Testes:** 5 testes Python novos e 1 teste E2E novo (`web/e2e/unified-matrix-curriculum.spec.ts`, 2 execuções), com sentinelas de apelido e narrativa, adulteração e largura de 320 px. A suíte E2E passou de 250 para 252 execuções. Shards por navegador: 37 / 29 / 29 / 31.

---

## 3. Itens omitidos

- A matriz de currículo não foi incorporada ao esquema `unified-matrix-summary/v1` nem ao mapeamento de tipos da cadeia de custódia, para preservar esses contratos.
- Decisões humanas preservadas: 6 DOIs/localizadores compartilhados, 3 fontes não referenciadas, 6 indicadores sem operacionalização, curadoria IPIP e TPAE.
- Arquivos protegidos intactos: `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md` e `Cargo.lock`. Nenhum código Rust foi alterado.

---

## 4. Medições da verificação final

Tempos de relógio no computador do agente.

| Etapa | Tempo (s) | Resultado |
| --- | ---: | --- |
| `git diff --check` | 0,02 | Exit 0 |
| `npx tsc --noEmit` | 8,59 | Exit 0 |
| `npx vite build` | 2,86 | Exit 0 |
| `cargo fmt --all -- --check` | 0,90 | Exit 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 0,40 | Exit 0 |
| `cargo build --locked` | 0,19 | Exit 0 |
| `cargo test --locked` | 105,75 | 157/157 |
| Python `unittest` | 124,29 | 383/383 (+5) |
| `gitleaks dir` | 8,93 | Exit 0, sem vazamentos |
| `gitleaks git` | 5,22 | Exit 0, sem vazamentos |
| `actionlint` | 0,01 | Exit 0 |
| Playwright integral, final 1 (`--retries=0`) | 703,89 | **252/252** |
| Playwright integral, final 2 (`--retries=0`) | 693,15 | **252/252** |

Execuções do Playwright neste lote: 1 parcial (2/2 no teste novo) e 4 integrais (2 de diagnóstico e 2 finais). Os tempos da CI deste lote ficam registrados no PR.
