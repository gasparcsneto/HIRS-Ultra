# Lote Accelerated 01 — Ergonomia de Navegação, Filtros Descritivos e Fluxo Cruzado de Evidências, Custódia e Conformidade

Este documento registra o planejamento, a avaliação de risco, os itens deliberadamente omitidos e as medições reais de tempo do primeiro lote de produto executado sob o [Perfil Accelerated do HAES](perfil-accelerated-haes.md), a partir da base `main` em `c12a60c7040e60d55f6eb7e2c49d2a021c4d14db`.

## Princípios preservados

- **Dados estritamente sintéticos** e **saídas estritamente descritivas** (contagens inteiras, estados observados, digests SHA-256 canônicos e proveniência estruturada), com abstenção explícita de inferência conjunta ou clínica.
- **Zero exposição de PII:** `personal_entries.narrative` e `personal_profile.alias` permanecem estruturalmente excluídos de todas as visualizações, filtros, cópias de digest e exportações (incluindo o novo CSV de invariantes HIAT).
- **Zero alteração de contratos criptográficos ou de consentimento:** os esquemas `hirs-ultra.analysis.custody-ledger/v1` e `hirs-ultra.analysis.compliance-attestation/v1`, a autenticação, o consentimento, as migrações SQLCipher, `Cargo.lock`, `AGENTS.md`, `docs/haes.md` e `docs/haes-retomada.md` permanecem intactos.
- **Compatibilidade e CSP:** sem `style=` inline (`style-src 'self'`), layout validado em largura de 320 px sem estouro horizontal e 100% retrocompatível com todas as rotas hash e testes existentes.

## Escopo do lote (7 funcionalidades integradas)

| # | Funcionalidade | Arquivos principais | Risco | Mitigação aplicada |
| --- | --- | --- | --- | --- |
| 1 | Navegação agrupada (`Todas`, `Cobertura e métodos`, `Domínios e registros`, `Integridade e custódia`) e buscável das 20 seções de `#analise`, com contagem factual e indicador `aria-current="location"` | `web/src/analysis.tsx`, `web/src/style.css` | Baixo | Mantidos todos os rótulos, classes `section-jump-link` e âncoras `#analise?secao=...` originais; filtro padrão exibe todas as seções disponíveis |
| 2 | Sincronização do hash da URL (`history.replaceState`) ao navegar entre seções e botão acessível `Voltar ao topo` em `#cadeia-custodia` e `#conformidade-cientifica` | `web/src/analysis.tsx`, `web/src/style.css` | Baixo | Fallback seguro caso `replaceState` não esteja disponível; foco programático preservado |
| 3 | Atalhos diretos no Painel (`#painel`) para `#analise?secao=cadeia-custodia` e `#analise?secao=conformidade-cientifica` ao lado do atalho de dossiê consolidado | `web/src/participant-dashboard.tsx`, `web/src/style.css` | Baixo | Uso de `analysisHref`, flex-wrap seguro em 320 px e rótulos descritivos em português |
| 4 | Integração direta HIAT → HIAG/HIUA em 1 clique (`Adicionar atestado HIAT atual à cadeia` em `#cadeia-custodia` e `Anexar atestado à cadeia de custódia` em `#conformidade-cientifica`) | `web/src/analysis.tsx` | Médio | Reutiliza integralmente `fetchComplianceAttestation`, `sha256HexRawText` e `addArtifactsToCustodyChain` (regra HIUA via WebCrypto offline, preservando entradas e hashes anteriores) |
| 5 | Barra de filtros descritivos na tabela da cadeia de custódia em tela (tipo de artefato HICP/HIAE/HIAB/HIAT, estado OK/FALHA e busca por nome/esquema/SHA-256) com contador factual e botão limpar | `web/src/analysis.tsx`, `web/src/style.css` | Baixo | Filtro puramente visual sobre `custodyLedger.entries`; exportações JSON/HTML e verificação WebCrypto continuam operando sobre a cadeia completa |
| 6 | Cópia acessível de digests SHA-256 canônicos (`ledger_sha256` vivo, `ledger_sha256` em tela e `attestation_sha256`) com retorno `role="status"` e fallback sem clipboard | `web/src/analysis.tsx`, `web/src/style.css` | Baixo | Somente leitura dos digests já calculados; nenhuma alteração em cálculo canônico |
| 7 | Filtros descritivos por estado e obrigatoriedade dos 7 invariantes HIAT e exportação `Exportar invariantes (CSV)` estritamente descritiva | `web/src/analysis.tsx`, `web/src/style.css` | Baixo | Colunas estritamente factuais com `escapeCsvCell`; verificação E2E garantindo ausência de `alias` e `narrative` no CSV gerado |

## Itens deliberadamente omitidos deste lote

- **Curadoria instrumental, revisão humana de itens IPIP e decisões de licença/edição** (`HUMAN_ACTION_REQUIRED.md`, `docs/revisao-humana-ipip.md`): exigem revisão humana e decisão profissional/editorial.
- **Pilotos empíricos com dados reais, novas calibrações normativas ou referências bibliográficas externas não verificáveis:** fora do escopo autônomo com dados sintéticos.
- **Alterações em segurança, criptografia, consentimento, migrações SQLCipher ou supervisor HAES:** não necessárias para os ganhos de ergonomia e integração deste lote.

## Medições reais de tempo e verificação

Todas as medições abaixo são valores reais de relógio (`wall-clock`) observados no computador do agente em 31 de dezembro de 2026 (America/Sao_Paulo, UTC-3).

| Etapa | Tempo medido (s) | Resultado |
| --- | ---: | --- |
| Planejamento, leitura seletiva, implementação das 7 funcionalidades, escrita do E2E e verificação direcionada (`scripts/testes_afetados.py` + `tsc` + `vite build` + `cargo build` + Playwright direcionado 2/2) | 321,3 | Aprovado |
| — Verificação direcionada durante o lote: `scripts/testes_afetados.py` | modo `parcial` (`playwright`) | Sem gatilho de caminho crítico |
| — Verificação direcionada durante o lote: Playwright filtrado (`Lote Accelerated 01`, 2 testes) | 23,5 | 2/2 aprovados (0 falhas) |
| **Bateria integral única ao fim do lote** | | |
| `git diff --check` | 0,51 | Exit 0 |
| `npx tsc --noEmit` | 7,79 | Exit 0 |
| `npm run build` (Vite) | 9,77 | Exit 0 |
| `cargo fmt --check` | 0,74 | Exit 0 |
| `cargo clippy --all-targets -- -D warnings` | 0,35 | Exit 0 |
| `cargo build --locked` | 0,31 | Exit 0 |
| `cargo test --locked` | 107,67 | 156/156 aprovados |
| Python `unittest` (`tests/test_*.py`) | 112,80 | 298/298 aprovados |
| `gitleaks dir --no-banner .` | 11,43 | Exit 0 (0 vazamentos) |
| `gitleaks git --no-banner .` | 5,49 | Exit 0 (0 vazamentos) |
| Playwright integral (`--retries=0`, Chromium desktop + WebKit iPhone) | 1248,7 | 224/224 aprovados (20,8 min) |

### Indicadores do perfil Accelerated neste lote

- **Funcionalidades entregues em um único lote:** 7
- **Execuções da bateria integral local:** 1
- **Remediações necessárias após falha:** 0
- **Regressões ou testes removidos:** 0 (suíte E2E ampliada de 222 para 224 testes)
- **Comparação factual com o perfil Equilibrado:** no perfil Equilibrado (1 funcionalidade por despacho com preflight completo a cada entrega), 7 funcionalidades separadas exigiriam até 7 execuções completas de Playwright (~20,8 min cada neste ambiente), enquanto no perfil Accelerated o feedback intermediário levou 23,5 s e a bateria integral de 20,8 min rodou uma única vez ao fim do lote. O tempo de espera da CI no GitHub Actions para este PR é registrado no relatório da entrega após a conclusão dos eventos `push` e `pull_request`.
