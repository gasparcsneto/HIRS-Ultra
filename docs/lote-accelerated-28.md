# Lote Accelerated 28 — Medições da CI do PR #102 e auditoria de segurança das dependências

**Data:** 2027-01-01 (America/Sao_Paulo, UTC-3)
**Perfil operacional:** Accelerated, execução local no computador do agente.
**Base (`main`):** `706b46ce677f21ddaf09a3e9ba3d1a6f1fc083d8` (após o Lote 27, PR #102).
**Referência:** prioridades da seção 8.A de `docs/revisao-estrategica-lotes-21-25.md` e `docs/lote-accelerated-27.md`: publicar em um único commit, registrar a etapa de instalação de dependências e a troca de espelho após 90 s, melhorar navegação e acessibilidade somente com lacuna demonstrável, não redistribuir shards E2E e registrar o intervalo entre a CI verde e a mesclagem. Este lote acrescenta uma auditoria de segurança das dependências.
**Natureza:** estritamente descritiva, com dados sintéticos e catálogos já existentes. Nenhum escore, índice, confiabilidade, norma, tendência, progressão, ranking ou diagnóstico foi criado. `personal_entries.narrative` e `personal_profile.alias` não são lidos nem expostos. Abstenção explícita de inferência conjunta ou clínica.

## 1. Execuções da CI do PR #102

Dados da API do GitHub Actions (execuções e jobs). Fila da execução = `run_started_at − created_at`; espera até o primeiro job = início do primeiro job executado − `created_at`; duração da execução = `updated_at − run_started_at`.

| Execução | Evento | SHA | Conclusão | Criada (UTC-3) | Fila (s) | Espera até o primeiro job (s) | Duração (s) |
| --- | --- | --- | --- | --- | ---: | ---: | ---: |
| [#830](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53224237974) | `push` (criação da branch) | `7661e502` | skipped | 21:39:43 | 0 | — | 2 |
| [#831](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53224251126) | `push` | `79922cdc` | success | 21:39:51 | 0 | 3 | 730 |
| [#832](https://github.com/gasparcsneto/HIRS-Ultra/actions/runs/53224294508) | `pull_request` | `79922cdc` | success | 21:40:13 | 0 | 2 | 621 |

- A fila da execução foi **0 s** nas três execuções.
- A espera até o primeiro job foi de **3 s** no `push` e **2 s** no `pull_request`. O Lote 27 foi publicado em um único commit (`79922cdc`), e a espera de 19 a 30 s associada a commits seguidos não apareceu.
- As duas execuções do SHA `79922cdc` terminaram com sucesso.

## 2. Instalação de dependências do sistema e navegadores

A duração da etapa "Instalar dependências do sistema e navegadores" vem dos horários de início e fim da etapa na API de jobs. Os registros dos 16 shards foram lidos para verificar o aviso de troca para o espelho oficial.

| Execução | Evento | Mínimo (s) | Mediana (s) | Máximo (s) | Durações por shard (s) | Shards com índices de `azure` / `ec2` | Aviso de troca emitido |
| --- | --- | ---: | ---: | ---: | --- | --- | ---: |
| #831 | `push` | 16 | 25,5 | 42 | 16, 17, 20, 21, 30, 32, 33, 42 | 7 / 1 | 0/8 |
| #832 | `pull_request` | 17 | 27,5 | 39 | 17, 17, 25, 27, 28, 29, 33, 39 | 7 / 1 | 0/8 |

- Nos **16** shards, o aviso "Download dos pacotes do sistema falhou ou excedeu 90 segundos" aparece somente no texto do próprio script e não foi emitido nenhuma vez (`##[warning]Download` em 0/16 registros). Os índices foram obtidos de `azure.archive.ubuntu.com` (14 shards) ou de `us-west-2.ec2.archive.ubuntu.com` (2 shards), e nenhum shard registrou `archive.ubuntu.com` como origem dos índices.
- A maior duração foi **42 s**, abaixo do limite de 90 s.
- Portanto, a troca de espelho após 90 s **não foi acionada** em **0/16** shards do PR #102, e o efeito dessa mudança diante de um download lento continua **não observado**. A configuração da CI não foi alterada.

## 3. Intervalo entre a CI verde e a mesclagem do PR #102

| Marco | Horário (UTC) | Horário (UTC-3) |
| --- | --- | --- |
| Fim da CI `pull_request` #832 em `79922cdc` | 2027-01-02 00:50:34 | 2027-01-01 21:50:34 |
| Fim da CI `push` #831 em `79922cdc` (última das duas a terminar) | 2027-01-02 00:52:01 | 2027-01-01 21:52:01 |
| Mesclagem do PR #102 (`merged_at` pela API, merge `706b46ce`) | 2027-01-02 02:43:50 | 2027-01-01 23:43:50 |

O intervalo entre a CI verde nas duas execuções e a mesclagem foi de **6709 s** (1 h 51 min 49 s). É semelhante aos 6681 s do PR #101. A CI terminou normalmente; o intervalo ocorreu do lado da orquestração, fora do repositório, que demorou a conferir o resultado da CI e a mesclar. Não há causa no repositório nem na CI a corrigir.

## 4. Auditoria de segurança das dependências

Ferramentas executadas em 2027-01-01 (UTC-3), na base `706b46ce`. Os resultados abaixo reproduzem o que cada ferramenta imprimiu.

| Ecossistema | Ferramenta | Alvo | Resultado impresso |
| --- | --- | --- | --- |
| npm | `npm audit` (npm 11.21.2) | `web/` (`package-lock.json`) | `found 0 vulnerabilities` |
| Rust | `cargo audit` 0.23.0 (1729 avisos carregados da base RustSec) | `Cargo.lock` (160 dependências) | `No known vulnerabilities found` |
| Python | `pip-audit` 2.10.1 | `tests/requirements.txt` (`jsonschema==4.26.0` e dependências) | `No known vulnerabilities found` |
| Python (ambiente local) | `pip-audit` 2.10.1 | ambiente virtual local `/workspace/hirs-signoff/venv`, fora do repositório | `Found 12 known vulnerabilities in 1 package`, todas em `pip 25.1.1` |

O `npm audit` informou, nos metadados JSON, 0 vulnerabilidades em cada severidade (info, low, moderate, high e critical). O `cargo audit` e o `pip-audit` não imprimiram severidade.

### 4.1 `pip` do ambiente virtual local

O `pip-audit` do ambiente virtual local listou 12 linhas, com cada aviso repetido, para seis identificadores distintos em `pip 25.1.1`:

| ID | Aliases | Versões de correção impressas |
| --- | --- | --- |
| PYSEC-2026-1795 | CVE-2025-8869, GHSA-4xh5-x5gv-qwph | 25.3 |
| PYSEC-2026-1796 | CVE-2026-1703, GHSA-6vgw-5pg2-w6jp | 26.0 |
| PYSEC-2026-2875 | CVE-2026-3219, GHSA-58qw-9mgm-455v | 26.1 |
| PYSEC-2026-2876 | CVE-2026-6357, GHSA-jp4c-xjxw-mgf9 | 26.1 |
| PYSEC-2026-196 | CVE-2026-8643, GHSA-wf93-45jw-7689 | 26.1.2 |
| PYSEC-2026-3721 | CVE-2026-13346, GHSA-qwm4-qh6w-59xr | 26.2 / 26.2.0 |

O `pip` não é dependência do repositório: não aparece em `tests/requirements.txt`, e a auditoria desse arquivo não encontrou vulnerabilidades. O ambiente virtual local é uma ferramenta do computador do agente, compartilhada e fora do repositório, e não foi alterado. A CI cria um ambiente virtual novo no runner e instala `tests/requirements.txt`; a versão do `pip` desse ambiente da CI não foi medida. Nenhuma correção foi aplicada no repositório.

### 4.2 Conclusão da auditoria

Nenhum aviso foi encontrado nas dependências versionadas do repositório (npm, Rust e Python). Nenhum arquivo de dependências ou lockfile foi alterado.

## 5. Inspeção de acessibilidade

A inspeção do DOM em Playwright dos Lotes 26 e 27 foi repetida na base, em 320 px, nas 15 rotas da navegação principal, com perfil sintético e as seções recolhidas abertas, nos dois navegadores (Chromium de mesa e WebKit de celular). Não foram encontrados controles visíveis sem nome acessível, IDs duplicados, referências ARIA quebradas, `tabindex` positivo, rolagem horizontal da página nem tabelas sem nome acessível. As regiões de rolagem com conteúdo excedente encontradas na Análise e na Matriz unificada são regiões nomeadas com `tabindex="0"`. Nenhuma lacuna demonstrável de acessibilidade ou navegação foi encontrada, e a interface não foi alterada.

Os shards E2E não foram redistribuídos.

## 6. Verificação integral local

Bloco integral único, executado em 2027-01-01 de 23:51:11 a 00:09:45 (UTC-3), em 1114 s. O Playwright usou as portas 3419 e 3420 e `--retries=0`, sem testes ignorados, instáveis ou repetidos.

| Etapa | Tempo (s) | Código de saída e resultado |
| --- | ---: | --- |
| `git diff --check` | 0,00 | 0 |
| `npx tsc --noEmit` | 9,32 | 0 |
| `npx vite build` | 2,75 | 0 |
| `cargo fmt --all -- --check` | 0,58 | 0 |
| `cargo clippy --locked --all-targets -- -D warnings` | 13,79 | 0 |
| `cargo build --locked` | 0,17 | 0 |
| `cargo test --locked` | 131,48 | 0 — 157 aprovados; 0 falhas |
| Python `unittest` | 148,96 | 0 — 418 aprovados |
| `gitleaks dir` | 1,62 | 0 — sem vazamentos |
| `gitleaks git` | 5,53 | 0 — sem vazamentos |
| `actionlint` | 0,01 | 0 |
| Playwright integral | 799,14 | 0 — 284 aprovados; 0 falhas; 0 ignorados; 0 instáveis |

Como o único arquivo alterado é este documento, `scripts/testes_afetados.py` selecionou o modo "nenhum" durante o lote. As contagens permanecem as da base: Rust 157, Python 418 e Playwright 284.

## 7. Alterações do lote

Somente este documento, `docs/lote-accelerated-28.md`. Nenhum arquivo do aplicativo, dos testes, das dependências ou da CI foi alterado.

## 8. Itens preservados

Nenhum teste foi removido, nenhuma asserção foi enfraquecida, nenhum prazo foi aumentado e nenhuma repetição automática foi adicionada. Não foram alterados `AGENTS.md`, `docs/haes.md`, `docs/haes-retomada.md`, `.github/workflows/ci.yml`, `Cargo.lock` nem `web/package-lock.json`. Os itens que exigem decisão humana, listados na seção 6 de `docs/revisao-estrategica-lotes-21-25.md`, permanecem pendentes. Abstenção explícita de inferência conjunta ou clínica.

- **Consumo de tokens e número de chamadas de agente:** **não medido**.
- **Tempo de CPU agregado:** **não medido**.
