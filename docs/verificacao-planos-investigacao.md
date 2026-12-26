# Verificação da Auditoria de Planos de Investigação, Sessões Guiadas e Reaproveitamento Contextual (HISP)

Este documento descreve o contrato técnico, as regras de abstenção científica e os comandos sintéticos de verificação da fase **HISP** (*Auditoria de Planos de Investigação, Sessões Guiadas e Reaproveitamento Contextual*).

## Escopo científico e política de abstenção

- **Estritamente descritiva:** inventaria apenas planos de investigação registrados (`hmaa_plan` e `research_sessions`), sessões guiadas e eventos associados (`hmaa_events`, `hmaa_sessions`, `hmaa_drafts` sem leitura de conteúdo textual livre) e vínculos factuais em `evidence_links` sob consentimento pessoal ativo.
- **Separação rigorosa entre autorização e consentimento:** o consentimento pessoal ativo (`consent_active: true`) não concede autorização profissional nem substitui aprovação para sessões do tipo `avaliacao` (`authorization_state: "aguarda_autorizacao"`).
- **Abstenção explícita:** o sistema computa rigorosamente `0` regras de parada adaptativa (`summary.adaptive_stopping_computed = 0`), `0` estimativas de precisão/confiabilidade de bancos de itens, `0` recomendações clínicas (`summary.clinical_recommendations_computed = 0`) e `0` escores, rankings ou diagnósticos.
- **Privacidade:** nunca expõe narrativas privadas (`settings.objective`, `hmaa_drafts.answers_json` ou narrativas de `personal_entries`).

## Contrato do endpoint (`GET /api/personal/evidence/investigation-plans-audit`)

- **Gate de consentimento:** retorna `403 Forbidden` antes do consentimento pessoal ativo e imediatamente após a revogação em `POST /api/personal/revoke`.
- **Metadados determinísticos:**
  - `version`: `"1.0.0"`
  - `schema`: `"hirs-ultra.evidence.investigation-plans-audit/v1"`
  - `inference`: `"abstencao_sem_modelo_de_medicao_autorizado"`
  - `independence`: `"nao_estabelecida_pela_proveniencia"`
  - `stopping_policy`: `"auditoria_descritiva_sem_parada_adaptativa_ou_recomendacao_clinica"`
- **Ordenação determinística:**
  - `by_protocol`: ordenada alfabeticamente por `protocol_id`;
  - `plans`: ordenada alfabeticamente por `(protocol_id, title, id)`;
  - `sessions`: ordenada alfabeticamente por `(protocol_id, started_at, id)`.

## Interface e exportação reproduzível

- **Seção dedicada:** `#analise?secao=planos-investigacao` acessível pela barra de seções da página Análise, com rolagem suave e foco acessível em `#planos-investigacao`.
- **Visualização e filtros descritivos:** gráfico SVG acessível por protocolo em ordem alfabética (concluídas vs. ativas/interrompidas), tabela agregada `by_protocol`, inventários factuais `plans` e `sessions`, filtros descritivos de autorização de plano e estado de sessão, contadores vivos (`data-testid="investigation-plans-count"` e `data-testid="investigation-sessions-count"`), botão de restauração (`Restaurar recorte de planos e sessões`), alvos de toque `>= 44px`, foco visível (`:focus-visible`) e ocultação dos controles em `@media print`.
- **Exportação cliente-side:** pacotes reproduzíveis JSON (`hirs-ultra.analysis.investigation-plans-audit/v1`) e CSV (`hirs-auditoria-planos-investigacao-*.json` / `.csv`) com cabeçalhos de proveniência e política explícita de abstenção.

## Comandos de verificação sintética reproduzível

```bash
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked evidence_investigation_plans_audit
bash scripts/preflight --permissions
cd web && npx tsc --noEmit && npm run build
cd web && npx playwright test e2e/phase0.spec.ts --grep "HISP"
```
