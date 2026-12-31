# Cadeia de Custódia Criptográfica & Auditoria em Lote (HIAG)

A fase **HIAG** introduz um **livro-razão criptográfico encadeado por SHA-256** (`hirs-ultra.analysis.custody-ledger/v1`) para auditoria em lote e proveniência offline de artefatos do HIRS Ultra, com paridade byte a byte entre a CLI Python (biblioteca padrão) e o verificador WebCrypto do navegador (`#cadeia-custodia` em `#analise`).

---

## Princípios Científicos e de Privacidade

- **Estritamente descritivo:** registra exclusivamente hashes criptográficos SHA-256, nomes de artefatos, esquemas declarados, timestamps `generated_at` e status de verificação estrutural.
- **Abstenção científica explícita:** mantém abstenção total de inferência conjunta entre métodos e nunca representa escore composto, tendência, progressão clínica, melhora/piora, confiabilidade, ranking ou diagnóstico.
- **Zero PII e local-first:** nenhum campo privado (`personal_entries.narrative`, `personal_profile.alias`) é lido ou exportado; toda verificação no navegador ocorre via `crypto.subtle.digest('SHA-256')` sem envio de arquivos ao servidor.

---

## Contrato do Esquema (`hirs-ultra.analysis.custody-ledger/v1`)

1. **Artefatos aceitos (em qualquer combinação):**
   - Dossiê consolidado **HICP** (`hirs-ultra.evidence.consolidated-dossier/v1`, `hirs-ultra.analysis.consolidated-dossier/v1`, `hirs-ultra.analysis.consolidated-dossier-snapshot/v1`)
   - Manifesto arquivável **HIAE** (`hirs-ultra.evidence.archival-dossier-manifest/v1`, `hirs-ultra.analysis.archival-dossier-bundle/v1`)
   - Pacote portátil de reprodutibilidade **HIAB** JSON (`hirs-ultra.analysis.reproducibility-bundle/v1`)
   - Arquivo **HIAB ZIP** determinístico (`.zip`, suportado pela CLI offline `--batch-audit`)

2. **Ordenação determinística:**
   - As entradas são ordenadas lexicograficamente por `(generated_at || "", input_index)` para que execuções repetidas produzam exatamente o mesmo encadeamento.

3. **Encadeamento criptográfico (SHA-256 canônico RFC 8785 / chaves ordenadas UTF-8):**
   - **Gênesis:** `prev_entry_sha256 = "0".repeat(64)` (64 zeros) para `sequence_index = 1`.
   - **`entry_sha256`:** calculado sobre o JSON compacto UTF-8 com chaves ordenadas recursivamente contendo:
     `{ sequence_index, artifact_label, artifact_kind, detected_schema, generated_at, canonical_sha256, valid, prev_entry_sha256 }`.
     *(O campo `raw_file_sha256` é mantido apenas como metadado local e excluído do hash canônico para garantir paridade exata entre CLI Python e navegador WebCrypto independentemente de formatação/espaços do JSON.)*
   - **`ledger_sha256`:** calculado com a mesma serialização canônica sobre `{ schema, version, abstention_statement, summary, entries }` (com a projeção canônica de cada entrada incluindo `prev_entry_sha256` e `entry_sha256`).

---

## Fluxo Offline via CLI Python (Apenas Biblioteca Padrão)

```bash
# 1. Auditar em lote múltiplos artefatos (HICP, HIAE, HIAB JSON e HIAB ZIP) e gerar livro-razão + relatório HTML imprimível
python3 scripts/verify_consolidated_dossier.py \
  --batch-audit dossie.json manifesto.json pacote.json pacote.zip \
  --json --html-report cadeia-custodia.html > hirs-cadeia-custodia.json

# 2. Verificar offline um livro-razão previamente exportado (pela CLI ou pelo navegador)
python3 scripts/verify_consolidated_dossier.py \
  --verify-ledger hirs-cadeia-custodia.json \
  --json --html-report verificacao-livro-razao.html
```

### Códigos de Saída
- `0` — encadeamento íntegro, `ledger_sha256` válido e todos os artefatos aprovados.
- `1` — divergência de hash, elo `prev_entry_sha256` quebrado, contagem inconsistente ou ao menos um artefato inválido/adulterado.
- `2` — erro de uso, arquivo inexistente, JSON malformado ou esquema incompatível.

---

## Livro-Razão Vivo e Continuidade Incremental (HIAL)

A fase **HIAL** estende o contrato `hirs-ultra.analysis.custody-ledger/v1` mantendo 100% de retrocompatibilidade:

1. **Endpoint vivo no servidor (`GET /api/personal/evidence/custody-ledger`):**
   - Exige consentimento pessoal ativo (`403 Forbidden` quando ausente ou revogado) e mantém exclusão estrutural de `personal_entries.narrative` e `personal_profile.alias`.
   - Gera atomicamente um livro-razão gênesis de 4 entradas canônicas a partir do mesmo snapshot SQLCipher: `consolidated_dossier` (HICP) → `archival_manifest` (HIAE) → `reproducibility_bundle` (HIAB) → `compliance_attestation` (HIAT), com paridade byte a byte com `--verify-ledger` e WebCrypto.
2. **Extensão incremental offline (`--append-ledger` na CLI e painel HIAL em `#cadeia-custodia`):**
   - Verifica primeiro o livro-razão base (`verify_custody_ledger`); aborta com código de saída `1` (CLI) ou alerta bloqueante (navegador) se a cadeia base estiver adulterada.
   - Preserva gênesis e todos os `entry_sha256` anteriores intactos, anexa 1 ou mais novos artefatos encadeados à cauda anterior e recalcula `summary` e `ledger_sha256`.

```bash
python3 scripts/verify_consolidated_dossier.py \
  --append-ledger hirs-livro-razao-vivo.json novo-dossie.json novo-atestado.json \
  --json --html-report cadeia-estendida.html
```


---

## Anexação Unificada da Cadeia de Custódia (HIUA)

A fase **HIUA** corrige a limitação documentada da HIAL na interface `#cadeia-custodia`: depois de uma extensão incremental, usar os controles HIAG originais ("Adicionar snapshots JSON locais" e "Adicionar pacote atual à cadeia") remontava a cadeia local a partir apenas dos arquivos carregados por esses controles, descartando a cadeia estendida exibida em tela.

Comportamento a partir da HIUA (contrato `hirs-ultra.analysis.custody-ledger/v1` inalterado e 100% retrocompatível):

1. **Sem cadeia em tela:** os controles HIAG mantêm a montagem inicial original, com ordenação determinística por `(generated_at || "", input_index)` e gênesis `prev_entry_sha256 = "0".repeat(64)`.
2. **Com cadeia em tela** (montada pelos controles HIAG ou estendida incrementalmente pela HIAL): cada controle HIAG anexa os novos artefatos à **cauda da cadeia atualmente exibida**, reutilizando o auxiliar HIAL `appendCustodyLedgerOffline`:
   - a cadeia em tela é verificada antes via WebCrypto (`verifyCustodyLedgerOffline`); se falhar, a anexação é bloqueada, um alerta é exibido e a cadeia exibida permanece inalterada;
   - todas as entradas anteriores, seus `entry_sha256` e os elos `prev_entry_sha256` são preservados intactos a partir da gênesis;
   - os novos artefatos recebem `sequence_index` sequencial a partir da cauda, e `summary` e `ledger_sha256` são recalculados;
   - quando vários arquivos são enviados de uma vez, eles são ordenados entre si pela mesma regra determinística antes de serem anexados.
3. **Iniciar nova cadeia:** ação explícita que descarta a cadeia em tela; o próximo artefato adicionado pelos controles HIAG forma uma nova gênesis. "Limpar cadeia de custódia" continua disponível com o mesmo efeito de descarte.
4. **Somente navegador:** a HIUA altera apenas o fluxo da interface; a CLI (`--batch-audit`, `--verify-ledger`, `--append-ledger`) e o endpoint vivo permanecem inalterados. Nenhum arquivo é enviado ao servidor e os campos privados `personal_entries.narrative` e `personal_profile.alias` continuam estruturalmente excluídos.

A verificação E2E estende a cadeia incrementalmente (4 → 5), adiciona o pacote HIAB atual (→ 6) e um manifesto HIAE local (→ 7), confere que as entradas e hashes anteriores permanecem idênticos e que a continuidade `prev_entry_sha256` é mantida, verifica a cadeia exportada via WebCrypto, cobre a rejeição de adulteração e confirma ausência de overflow horizontal em 320px.

---

## Carregamento de Livro-Razão Exportado como Cadeia em Tela (HILC)

A fase **HILC** fecha uma lacuna de continuidade da interface `#cadeia-custodia`: até a HIUA, um livro-razão previamente exportado só podia voltar à cadeia em tela por meio da extensão incremental HIAL, que exige selecionar ao menos 1 novo artefato para anexar ("Selecione o livro-razão base (JSON) e ao menos 1 novo artefato JSON."). Não havia como retomar uma cadeia exportada apenas para inspecioná-la, reexportá-la ou continuá-la depois pelos controles HIAG.

Comportamento a partir da HILC (contrato `hirs-ultra.analysis.custody-ledger/v1` inalterado e 100% retrocompatível):

1. **Novo painel "Carregar Livro-Razão Exportado como Cadeia em Tela (HILC)"** em `#cadeia-custodia`: o usuário seleciona um livro-razão JSON exportado (pela interface, pelo livro-razão vivo HIAL ou pela CLI) e aciona **Carregar como cadeia em tela**.
2. **Verificação prévia via WebCrypto:** o arquivo é verificado por `verifyCustodyLedgerOffline` por meio do novo auxiliar `loadCustodyLedgerOffline`. Se a verificação falhar (adulteração, elo quebrado, contagens divergentes, artefato inválido, esquema ou versão incompatível, JSON malformado), o carregamento é bloqueado, um alerta é exibido e a cadeia em tela permanece inalterada.
3. **Preservação exata:** quando aprovado, o livro-razão passa a ser a cadeia em tela com todas as entradas, `sequence_index`, `entry_sha256`, elos `prev_entry_sha256`, `summary` e `ledger_sha256` exatamente como exportados, sem reordenação nem recálculo. A origem do carregamento é indicada na interface.
4. **Continuidade com HIUA e HIAL:** depois do carregamento, os controles HIAG anexam à cauda da cadeia carregada (regra HIUA), preservando as entradas anteriores. A extensão incremental HIAL continua usando o próprio livro-razão base selecionado no seu painel.
5. **Substituição explícita:** se já houver uma cadeia em tela, ela só é substituída pela cadeia carregada depois que a verificação é aprovada. "Iniciar nova cadeia" e "Limpar cadeia de custódia" continuam descartando a cadeia em tela.
6. **Somente navegador:** a CLI (`--batch-audit`, `--verify-ledger`, `--append-ledger`) e o endpoint vivo permanecem inalterados. Nenhum arquivo é enviado ao servidor e os campos privados `personal_entries.narrative` e `personal_profile.alias` continuam estruturalmente excluídos.

A verificação E2E exporta uma cadeia estendida, limpa a cadeia em tela, carrega o arquivo exportado sem anexar artefato, confere que total, `ledger_sha256`, entradas e elos coincidem com o arquivo exportado, anexa um artefato pelos controles HIAG e confere a preservação do prefixo e a continuidade `prev_entry_sha256`, verifica a cadeia reexportada via WebCrypto, cobre a rejeição de livro-razão adulterado e de JSON malformado sem alterar a cadeia em tela e confirma ausência de overflow horizontal em 320px.


---

## Comparação Offline de Livros-Razão de Custódia (HICL)

A fase **HICL** acrescenta a comparação offline e estritamente descritiva entre dois livros-razão de custódia (`hirs-ultra.analysis.custody-ledger/v1`), por exemplo uma cadeia exportada antes e depois de uma extensão incremental (HIAL/HIUA) ou duas cadeias retomadas por carregamento (HILC).

Comportamento (contrato `hirs-ultra.analysis.custody-ledger/v1` inalterado e 100% retrocompatível):

1. **Verificação prévia:** ambos os lados são verificados antes da comparação (WebCrypto no navegador via `verifyCustodyLedgerOffline`; `verify_custody_ledger` na CLI Python). Se qualquer lado for reprovado (adulteração, elo quebrado, contagens divergentes ou artefato inválido), a comparação é **bloqueada**: o resultado informa a validade de cada lado e os motivos, com `comparison_performed = false` e `relationship = "not_compared"`. Arquivos com JSON malformado, esquema ou versão incompatível são rejeitados como erro de entrada.
2. **Fatos descritivos relatados** quando ambos os lados são válidos:
   - validade de cada livro-razão e seu `ledger_sha256`;
   - comprimento do **prefixo compartilhado**: quantidade de posições iniciais, a partir da gênesis, em que os `entry_sha256` coincidem posição a posição;
   - **índice da primeira divergência** (1-based, igual a `sequence_index`) e, nesse índice, o rótulo do artefato (`artifact_label`), o tipo (`artifact_kind`) e o `entry_sha256` de cada lado; quando um lado termina antes desse índice, ele é indicado como "sem entrada neste índice (fim da cadeia)";
   - contagem de entradas de cada lado e quantidade de entradas que existem apenas em um lado (entradas do lado após o prefixo compartilhado);
   - relação descritiva: `identical` (livros-razão idênticos), `a_strict_prefix_of_b` (A é prefixo estrito de B, isto é, B é extensão estrita de A), `b_strict_prefix_of_a` ou `divergent` (nenhum lado é prefixo do outro).
3. **Sem inferência:** nenhum escore, índice de similaridade, ranking, tendência ou diagnóstico é calculado.
4. **Esquema do resultado:** `hirs-ultra.analysis.custody-ledger-comparison/v1` (versão 1). É um relatório derivado, assim como `hirs-ultra.analysis.custody-ledger-verification/v1`, e não integra o registro de esquemas do pacote HIAB, que permanece com 20 esquemas.
5. **Interface:** novo painel "Comparação Offline de Livros-Razão de Custódia (HICL)" em `#cadeia-custodia`, com dois seletores de arquivo (lado A e lado B), a opção **Usar a cadeia em tela como lado A** e exportação do resultado em JSON e em HTML offline autocontido.
6. **Privacidade:** somente navegador/CLI local; nenhum arquivo é enviado ao servidor. Apenas rótulos, tipos e hashes já registrados nos livros-razão são copiados para o resultado; os campos privados `personal_entries.narrative` e `personal_profile.alias` continuam estruturalmente excluídos.

```bash
# Comparar dois livros-razão exportados e gravar o relatório HTML offline
python3 scripts/verify_consolidated_dossier.py \
  --compare-ledgers livro-razao-a.json livro-razao-b.json \
  --json --html-report comparacao-livros-razao.html
```

### Códigos de Saída de `--compare-ledgers`
- `0` — ambos os livros-razão são válidos e a comparação descritiva foi realizada (inclusive quando há divergência entre eles).
- `1` — ao menos um livro-razão foi reprovado na verificação; a comparação é bloqueada.
- `2` — erro de uso, arquivo inexistente, JSON malformado ou esquema/versão incompatível.

A verificação E2E cobre livros-razão idênticos, extensão estrita (inclusive usando a cadeia em tela como lado A), divergência com rótulo, tipo e hash de cada lado na primeira divergência, rejeição de livro-razão adulterado, exportações JSON/HTML do resultado com zero PII e ausência de overflow horizontal em 320px.
