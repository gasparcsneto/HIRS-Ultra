[... earlier output omitted: 9632 lines, 496265 characters dropped from the start ...]
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Exportação do diff de snapshots">
                    <button type="button" className="button secondary" onClick={exportSnapshotDiffJson}>
                      Exportar diff descritivo (JSON)
                    </button>
                    <button type="button" className="button secondary" onClick={exportSnapshotDiffHtml}>
                      Exportar relatório de diff imprimível (HTML)
                    </button>
                  </div>
                </>
              )}

              <div className="card snapshot-comparator-cli">
                <div className="muted small">Verificação e diff offline equivalente via CLI Python (zero dependências externas):</div>
                <div className="archival-manifest-code-wrap">
                  <pre><code>python3 scripts/verify_consolidated_dossier.py --diff snapshot-a.json snapshot-b.json --html-report diff-report.html</code></pre>
                </div>
                <button type="button" className="button secondary" onClick={() => void copySnapshotDiffCliCommand()}>
                  Copiar comando CLI de diff offline
                </button>
              </div>

              <p className="muted small">
                <strong>Abstenção científica explícita:</strong> Esta seção realiza exclusivamente uma comparação descritiva estrutural, de contagens e de hashes SHA-256 entre dois snapshots locais. Diferenças observadas nunca implicam evolução clínica, melhora, piora, escore psicométrico ou diagnóstico.
              </p>
            </section>
          )}

            {(archivalManifest || consolidatedDossier) && (
            <section id="serie-snapshots" className="section-card" tabIndex={-1} aria-labelledby="snapshot-series-title">
              <div className="section-head">
                <div>
                  <h2 id="snapshot-series-title">Auditoria descritiva de série multi-snapshot local (HIAS)</h2>
                  <p className="muted small">
                    Carregue dois ou mais arquivos JSON locais (dossiê consolidado HICP ou pacote/manifesto arquivável HIAE) e, opcionalmente, o dossiê atual. O navegador recalcula o SHA-256 de cada snapshot via WebCrypto, ordena a série cronologicamente por <code>snapshot_generated_at</code> e descreve as transições consecutivas e a variação líquida — sem enviar arquivos ao servidor e sem leitura de narrativas ou apelidos.
                  </p>
                </div>
              </div>

              <div className="snapshot-series-inputs">
                <div className="card snapshot-comparator-input-card">
                  <label htmlFor="snapshot-series-input"><strong>Carregar snapshots da série (JSON)</strong></label>
                  <input
                    ref={hiasInputRef}
                    id="snapshot-series-input"
                    type="file"
                    multiple
                    accept=".json,application/json"
                    onChange={(e) => void handleHiasFilesSelected(e.target.files)}
                  />
                  <span className="muted small" data-testid="snapshot-series-loaded-count">
                    {hiasItems.length === 0 ? 'Nenhum snapshot na série local.' : `${hiasItems.length} snapshot(s) na série local (ordem de inclusão).`}
                  </span>
                </div>
              </div>

              <div className="snapshot-comparator-actions" role="group" aria-label="Ações da série de snapshots">
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => void addCurrentDossierToSeries()}
                  disabled={hiasBusy}
                >
                  Adicionar dossiê atual à série
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={clearSnapshotSeries}
                >
                  Limpar série de snapshots
                </button>
              </div>

              {hiasError && <p className="alert" role="alert" data-testid="snapshot-series-error">{hiasError}</p>}
              {hiasStatus && <p className="muted small" role="status" data-testid="snapshot-series-status">{hiasStatus}</p>}

              {hiasItems.length > 0 && (
                <ul className="snapshot-series-list" data-testid="snapshot-series-items">
                  {hiasItems.map((item, idx) => (
                    <li key={item.id}><code>#{idx + 1}</code> {item.label}</li>
                  ))}
                </ul>
              )}

              {hiasReport && (
                <>
                  <div className="snapshot-comparator-kpis snapshot-series-kpis">
                    <div className="card">
                      <div className="muted small">Snapshots na série</div>
                      <strong data-testid="snapshot-series-kpi-count">{hiasReport.snapshot_count}</strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Integridade SHA-256</div>
                      <strong data-testid="snapshot-series-kpi-integrity">{hiasReport.valid_snapshot_count}/{hiasReport.snapshot_count} válidos</strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Transições com mudança</div>
                      <strong data-testid="snapshot-series-kpi-changed">{hiasReport.changed_transition_count}/{hiasReport.transition_count}</strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Variação líquida de linhas</div>
                      <strong data-testid="snapshot-series-kpi-net">{hiasReport.net_total_row_delta > 0 ? `+${hiasReport.net_total_row_delta}` : hiasReport.net_total_row_delta}</strong>
                    </div>
                  </div>

                  <div className="table-scroll">
                    <h3>Snapshots ordenados cronologicamente ({hiasReport.snapshot_count})</h3>
                    <table data-testid="snapshot-series-snapshots-table">
                      <thead>
                        <tr>
                          <th>Posição</th>
                          <th>Origem</th>
                          <th>Gerado em</th>
                          <th>Integridade</th>
                          <th>Master SHA-256</th>
                          <th>Linhas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hiasReport.snapshots.map((s) => (
                          <tr key={`${s.position}-${s.input_index}`}>
                            <td>S{s.position}</td>
                            <td>{s.label}</td>
                            <td>{s.generated_at ?? '—'}</td>
                            <td>{s.self_integrity_valid ? 'Válido' : 'Inválido'}</td>
                            <td><code className="archival-sha-code">{s.master_sha256.slice(0, 16)}…</code></td>
                            <td>{s.total_table_rows}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="table-scroll">
                    <h3>Transições consecutivas ({hiasReport.transition_count})</h3>
                    <table data-testid="snapshot-series-transitions-table">
                      <thead>
                        <tr>
                          <th>Transição</th>
                          <th>Master idêntico</th>
                          <th>Domínios alterados</th>
                          <th>Tabelas alteradas</th>
                          <th>Δ linhas</th>
                          <th>Tabelas com variação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hiasReport.transitions.map((t) => (
                          <tr key={`${t.from_position}-${t.to_position}`}>
                            <td>S{t.from_position} → S{t.to_position}</td>
                            <td>{t.identical_master_sha256 ? 'Sim' : 'Não'}</td>
                            <td>{t.changed_domain_count}</td>
                            <td>{t.changed_table_count}</td>
                            <td>{t.total_row_delta > 0 ? `+${t.total_row_delta}` : t.total_row_delta}</td>
                            <td>{t.table_deltas.filter((tb) => tb.changed).map((tb) => `${tb.table_name} ${tb.row_delta > 0 ? '+' : ''}${tb.row_delta}`).join(', ') || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="table-scroll">
                    <h3>Matriz de linhas das tabelas SQLCipher — S1 → S{hiasReport.net_span.to_position}</h3>
                    <table data-testid="snapshot-series-matrix-table">
                      <thead>
                        <tr>
                          <th>Tabela</th>
                          <th>1º snapshot</th>
                          <th>Último snapshot</th>
                          <th>Δ líquido</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hiasReport.net_span.table_deltas.map((t) => (
                          <tr key={t.table_name}>
                            <td><code>{t.table_name}</code></td>
                            <td>{t.first_row_count ?? '—'}</td>
                            <td>{t.last_row_count ?? '—'}</td>
                            <td>{t.net_delta > 0 ? `+${t.net_delta}` : t.net_delta}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <figure className="snapshot-series-chart" data-testid="snapshot-series-chart">
                    <figcaption className="muted small">Total descritivo de linhas SQLCipher por snapshot (S1 … S{hiasReport.snapshot_count})</figcaption>
                    <div dangerouslySetInnerHTML={{ __html: buildSnapshotSeriesSvg(hiasReport.snapshots) }} />
                  </figure>

                  <p className="muted small" data-testid="snapshot-series-abstention">
                    <strong>Abstenção científica explícita:</strong> {hiasReport.abstention}
                  </p>

                  <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Exportação da auditoria de série">
                    <button type="button" className="button secondary" onClick={exportSnapshotSeriesJson}>
                      Exportar auditoria de série (JSON)
                    </button>
                    <button type="button" className="button secondary" onClick={exportSnapshotSeriesHtml}>
                      Exportar relatório de série imprimível (HTML)
                    </button>
                  </div>
                </>
              )}

              <div className="card snapshot-comparator-cli">
                <div className="muted small">Auditoria de série offline equivalente via CLI Python (zero dependências externas):</div>
                <div className="archival-manifest-code-wrap">
                  <pre><code>{HIAS_CLI_COMMAND}</code></pre>
                </div>
                <button type="button" className="button secondary" onClick={() => void copySnapshotSeriesCliCommand()}>
                  Copiar comando CLI de série offline
                </button>
              </div>

              <p className="muted small">
                <strong>Abstenção científica explícita:</strong> Esta seção realiza exclusivamente uma auditoria descritiva estrutural, de contagens e de hashes SHA-256 ao longo de uma série de snapshots locais. Variações observadas nunca implicam tendência, evolução clínica, melhora, piora, escore psicométrico ou diagnóstico.
              </p>
            </section>
            )}


            {reproBundle && (
            <section id="pacote-reprodutibilidade" className="section-card" tabIndex={-1} aria-labelledby="reproducibility-bundle-title">
              <h2 id="reproducibility-bundle-title">Pacote de reprodutibilidade científica (HIAB)</h2>
              <p className="muted">{reproBundle.scope_notice}</p>
              <p className="muted small" data-testid="repro-bundle-abstention">
                <strong>Abstenção científica explícita:</strong> {reproBundle.abstention_statement}
              </p>

              <div className="repro-bundle-kpis" role="region" aria-label="Indicadores criptográficos do pacote">
                <div className="card">
                  <div className="muted small">bundle_sha256 (canônico)</div>
                  <code className="repro-bundle-hash" title={reproBundle.integrity.bundle_sha256} data-testid="repro-bundle-sha256">
                    {reproBundle.integrity.bundle_sha256.slice(0, 16)}… ({reproBundle.integrity.bundle_sha256})
                  </code>
                </div>
                <div className="card">
                  <div className="muted small">manifest_sha256 (HIAE)</div>
                  <code className="repro-bundle-hash" title={reproBundle.integrity.manifest_sha256} data-testid="repro-manifest-sha256">
                    {reproBundle.integrity.manifest_sha256.slice(0, 16)}… ({reproBundle.integrity.manifest_sha256})
                  </code>
                </div>
                <div className="card">
                  <div className="muted small">dossier_sha256 (HICP)</div>
                  <code className="repro-bundle-hash" title={reproBundle.integrity.dossier_sha256} data-testid="repro-dossier-sha256">
                    {reproBundle.integrity.dossier_sha256.slice(0, 16)}… ({reproBundle.integrity.dossier_sha256})
                  </code>
                </div>
                <div className="card">
                  <div className="muted small">Verificação cruzada</div>
                  <strong data-testid="repro-crosscheck-summary">
                    {reproBundle.integrity_cross_check.manifest_matches_dossier_sha256 ? 'Íntegro' : 'Divergente'} ·{' '}
                    {reproBundle.integrity_cross_check.domain_count} domínios ·{' '}
                    {reproBundle.integrity_cross_check.table_count} tabelas ·{' '}
                    {reproBundle.integrity_cross_check.schema_registry_count} esquemas
                  </strong>
                </div>
              </div>

              <h3>Matriz de Verificação Cruzada</h3>
              <div className="table-scroll">
                <table className="data-table" data-testid="repro-crosscheck-table">
                  <thead>
                    <tr>
                      <th>Eixo de verificação</th>
                      <th>Status</th>
                      <th>Referência / Digest</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Pacote canônico (<code>{reproBundle.integrity.canonicalization}</code>)</td>
                      <td>OK</td>
                      <td><code>{reproBundle.integrity.bundle_sha256}</code></td>
                    </tr>
                    <tr>
                      <td>Manifesto arquivável (HIAE) ↔ Pacote</td>
                      <td>{reproBundle.integrity.manifest_sha256 === reproBundle.manifest.manifest_sha256 ? 'OK' : 'Divergente'}</td>
                      <td><code>{reproBundle.integrity.manifest_sha256}</code></td>
                    </tr>
                    <tr>
                      <td>Dossiê consolidado (HICP) ↔ Manifesto</td>
                      <td>{reproBundle.integrity_cross_check.manifest_matches_dossier_sha256 ? 'OK' : 'Divergente'}</td>
                      <td><code>{reproBundle.integrity.dossier_sha256}</code></td>
                    </tr>
                    <tr>
                      <td>Domínios consolidados</td>
                      <td>{isSupportedConsolidatedDomainCount(reproBundle.integrity_cross_check.domain_count) ? 'OK' : 'Atenção'}</td>
                      <td>{reproBundle.integrity_cross_check.domain_count} domínios</td>
                    </tr>
                    <tr>
                      <td>Tabelas SQLCipher cobertas</td>
                      <td>{reproBundle.integrity_cross_check.table_count === 12 ? 'OK' : 'Atenção'}</td>
                      <td>{reproBundle.integrity_cross_check.table_count} tabelas</td>
                    </tr>
                    <tr>
                      <td>Exclusão de PII (campos privados)</td>
                      <td>OK</td>
                      <td><code>{reproBundle.integrity_cross_check.private_fields_excluded.join(', ')}</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="card repro-bundle-embedded-attestation" data-testid="repro-embedded-attestation">
                <h3>Atestado de conformidade científica embutido (HIAT)</h3>
                {reproBundle.compliance_attestation ? (
                  <>
                    <p className="muted small">
                      Atestado HIAT derivado do mesmo estado vivo do pacote. Registra somente contagens inteiras de invariantes factuais e digests SHA-256 de origem, com abstenção explícita de inferência conjunta ou clínica.
                    </p>
                    <div className="repro-bundle-kpis" role="region" aria-label="Resumo do atestado HIAT embutido no pacote">
                      <div className="card">
                        <div className="muted small">Invariantes (atendidos / pendentes / observações descritivas)</div>
                        <strong data-testid="repro-embedded-attestation-summary">
                          {reproBundle.compliance_attestation.summary.met_count} / {reproBundle.compliance_attestation.summary.pending_count} / {reproBundle.compliance_attestation.summary.descriptive_observation_count}{' '}
                          (total: {reproBundle.compliance_attestation.summary.total_invariants})
                        </strong>
                      </div>
                      <div className="card">
                        <div className="muted small">attestation_sha256 (canônico)</div>
                        <code className="repro-bundle-hash" data-testid="repro-embedded-attestation-sha256">
                          {reproBundle.compliance_attestation.integrity.attestation_sha256}
                        </code>
                      </div>
                      <div className="card">
                        <div className="muted small">Esquemas no catálogo (schema_registry)</div>
                        <strong data-testid="repro-embedded-schema-count">{reproBundle.schema_registry.length} esquemas</strong>
                      </div>
                    </div>
                    <div className="table-scroll">
                      <table className="data-table" data-testid="repro-embedded-attestation-digests">
                        <thead>
                          <tr>
                            <th>Digest de origem (HIAT)</th>
                            <th>Referência no pacote</th>
                            <th>Cruzamento</th>
                          </tr>
                        </thead>
                        <tbody>
                          {([
                            ['master_sha256', reproBundle.consolidated_dossier.master_sha256, 'consolidated_dossier.master_sha256'],
                            ['manifest_sha256', reproBundle.manifest.manifest_sha256, 'manifest.manifest_sha256'],
                            ['governance_sha256', reproBundle.manifest.component_digests.find((c) => c.component_key === 'hicg_governance')?.sha256 ?? null, 'hicg_governance'],
                            ['structural_integrity_sha256', reproBundle.manifest.component_digests.find((c) => c.component_key === 'hisi_structural_integrity')?.sha256 ?? null, 'hisi_structural_integrity'],
                            ['atlas_coverage_sha256', reproBundle.manifest.component_digests.find((c) => c.component_key === 'hiac_atlas_coverage')?.sha256 ?? null, 'hiac_atlas_coverage'],
                          ] as Array<[keyof typeof reproBundle.compliance_attestation.source_digests, string | null, string]>).map(([key, ref, label]) => (
                            <tr key={key}>
                              <td><code>{key}</code>: <code>{reproBundle.compliance_attestation?.source_digests[key]}</code></td>
                              <td><code>{label}</code></td>
                              <td>{ref !== null && ref === reproBundle.compliance_attestation?.source_digests[key] ? 'OK' : 'Divergente'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className="muted small" data-testid="repro-embedded-attestation-absent">
                    Este pacote não embute o atestado HIAT (formato legado). A verificação permanece compatível.
                  </p>
                )}
              </div>

              <h3>Catálogo de Esquemas ({filteredReproSchemas.length} de {reproBundle.schema_registry.length})</h3>
              <div className="repro-bundle-filter-row">
                <label>
                  Categoria de esquema{' '}
                  <select
                    aria-label="Filtrar catálogo de esquemas por categoria"
                    value={reproCategoryFilter}
                    onChange={(e) => setReproCategoryFilter(e.target.value as 'todos' | ReproducibilitySchemaCategory)}
                  >
                    <option value="todos">Todas ({reproBundle.schema_registry.length})</option>
                    <option value="bundle">bundle</option>
                    <option value="manifest">manifest</option>
                    <option value="dossier">dossier</option>
                    <option value="comparator">comparator</option>
                    <option value="series">series</option>
                    <option value="domain">domain</option>
                    <option value="attestation">attestation</option>
                      <option value="custody">Custódia</option>
                  </select>
                </label>
              </div>
              <div className="table-scroll">
                <table className="data-table" data-testid="repro-schema-catalog">
                  <thead>
                    <tr>
                      <th>Schema ID</th>
                      <th>Categoria</th>
                      <th>Campo Hash Canônico</th>
                      <th>Política PII</th>
                      <th>Descrição</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReproSchemas.map((entry) => (
                      <tr key={entry.schema_id}>
                        <td><code>{entry.schema_id}</code></td>
                        <td>{entry.category}</td>
                        <td><code>{entry.canonical_hash_field ?? '—'}</code></td>
                        <td><code>{entry.pii_policy}</code></td>
                        <td>{entry.description_pt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="card repro-bundle-verifier">
                <h3>Verificador Local de Pacote JSON (WebCrypto)</h3>
                <p className="muted small">
                  Recalcula <code>bundle_sha256</code>, <code>manifest_sha256</code>, <code>dossier_sha256</code> e os hashes de domínio (14 domínios, ou 13 em pacotes legados) diretamente no navegador via <code>crypto.subtle.digest('SHA-256')</code>, sem enviar o arquivo ao servidor. Quando o pacote embute o atestado HIAT, confere também <code>attestation_sha256</code> e o cruzamento dos 5 digests de origem; pacotes legados sem o atestado continuam aceitos.
                </p>
                <div className="repro-bundle-filter-row">
                  <label>
                    Selecionar pacote HIAB (JSON){' '}
                    <input
                      ref={reproInputRef}
                      type="file"
                      accept=".json,application/json"
                      aria-label="Selecionar arquivo JSON de pacote de reprodutibilidade para verificação local"
                      onChange={(e) => void handleReproducibilityBundleFileChange(e)}
                    />
                  </label>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={clearReproducibilityBundleVerification}
                  >
                    Limpar verificação de pacote
                  </button>
                </div>
                {reproVerifyBusy && <p className="muted small" role="status">Verificando pacote via WebCrypto…</p>}
                {reproVerifyError && <p className="error-text small" role="alert">{reproVerifyError}</p>}
                {reproVerifyResult && (
                  <div className="card" data-testid="repro-webcrypto-result" role="status">
                    <p>
                      <strong>
                        {reproVerifyResult.valid ? 'Pacote íntegro (WebCrypto OK)' : 'Pacote adulterado ou inválido (WebCrypto FALHA)'}
                      </strong>{' '}
                      — arquivo: <code>{reproVerifyResult.file_name}</code>
                    </p>
                    <p className="muted small">
                      bundle_sha256: {reproVerifyResult.bundle_sha256_valid ? 'OK' : 'FALHA'} | manifest_sha256: {reproVerifyResult.manifest_sha256_valid ? 'OK' : 'FALHA'} | dossier_sha256: {reproVerifyResult.dossier_sha256_valid ? 'OK' : 'FALHA'} | domínios: {reproVerifyResult.all_domain_hashes_valid ? 'OK' : 'FALHA'} | cruzada: {reproVerifyResult.cross_check_valid ? 'OK' : 'FALHA'} | zero PII: {reproVerifyResult.privacy_guards_intact ? 'OK' : 'FALHA'}
                    </p>
                    <p className="muted small" data-testid="repro-webcrypto-attestation">
                      {reproVerifyResult.compliance_attestation.compliance_attestation_present
                        ? `Atestado HIAT embutido: ${reproVerifyResult.compliance_attestation.compliance_attestation_valid ? 'OK' : 'FALHA'} | attestation_sha256: ${reproVerifyResult.compliance_attestation.attestation_sha256_valid ? 'OK' : 'FALHA'} | digests de origem cruzados: ${reproVerifyResult.compliance_attestation.source_digests_cross_match ? 'OK' : 'FALHA'} | invariantes: ${reproVerifyResult.compliance_attestation.total_invariants ?? '—'}`
                        : 'Atestado HIAT embutido: ausente (pacote legado — compatível)'}
                    </p>
                    {reproVerifyResult.reasons.length > 0 && (
                      <ul>
                        {reproVerifyResult.reasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Exportação do pacote de reprodutibilidade">
                <button type="button" className="button secondary" onClick={exportReproducibilityBundleJson}>
                  Baixar pacote de reprodutibilidade (JSON)
                </button>
                <button type="button" className="button secondary" onClick={exportReproducibilityBundleHtml}>
                  Exportar relatório do pacote (HTML)
                </button>
              </div>
              {reproStatus && <p className="muted small" role="status">{reproStatus}</p>}

              <div className="card snapshot-comparator-cli">
                <div className="muted small">Verificação e empacotamento ZIP determinístico offline via CLI Python (zero dependências externas):</div>
                <div className="archival-manifest-code-wrap">
                  <pre><code>{HIAB_CLI_COMMAND}</code></pre>
                </div>
                <button type="button" className="button secondary" onClick={() => void copyReproducibilityCliCommand()}>
                  Copiar comandos CLI do pacote offline
                </button>
              </div>
            </section>
            )}

            {(reproBundle || archivalManifest || consolidatedDossier) && (
            <section id="cadeia-custodia" className="section-card" tabIndex={-1} aria-labelledby="custody-ledger-title">
              <h2 id="custody-ledger-title">Cadeia de custódia criptográfica &amp; auditoria em lote (HIAG)</h2>
              <p className="muted">
                Encadeamento local SHA-256 (<code>prev_entry_sha256</code> → <code>entry_sha256</code> → <code>ledger_sha256</code>) de artefatos HICP, HIAE e HIAB diretamente no navegador via WebCrypto, sem envio de arquivos ao servidor e com zero exposição de campos privados (PII).
              </p>
              <p className="muted small" data-testid="custody-ledger-abstention">
                <strong>Abstenção científica explícita:</strong> {CUSTODY_ABSTENTION_TEXT}
              </p>

              {liveCustodyLedger && (
                <div className="card custody-ledger-live" data-testid="live-custody-ledger-card">
                  <h3>Livro-razão vivo do snapshot atual (HIAL)</h3>
                  <p className="muted small">
                    Cadeia gênesis de 4 artefatos canônicos gerada atomicamente a partir do estado SQLCipher atual (HICP → HIAE → HIAB → HIAT), com paridade criptográfica com <code>--verify-ledger</code> e <code>--append-ledger</code>.
                  </p>
                  <div className="custody-ledger-kpis" role="region" aria-label="Indicadores do livro-razão vivo">
                    <div className="card">
                      <div className="muted small">Artefatos no snapshot vivo</div>
                      <strong data-testid="live-custody-total">
                        {liveCustodyLedger.summary.valid_artifacts} / {liveCustodyLedger.summary.total_artifacts} válidos
                      </strong>
                    </div>
                    <div className="card">
                      <div className="muted small">ledger_sha256 (vivo)</div>
                      <code data-testid="live-custody-sha256">{liveCustodyLedger.ledger_sha256}</code>
                    </div>
                  </div>
                  <div className="table-scroll">
                    <table className="data-table" data-testid="live-custody-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Artefato canônico</th>
                          <th>Esquema</th>
                          <th>canonical_sha256</th>
                          <th>entry_sha256</th>
                        </tr>
                      </thead>
                      <tbody>
                        {liveCustodyLedger.entries.map((entry) => (
                          <tr key={entry.sequence_index}>
                            <td>{entry.sequence_index}</td>
                            <td><code>{entry.artifact_label}</code></td>
                            <td><code>{entry.detected_schema}</code></td>
                            <td><code>{entry.canonical_sha256.slice(0, 16)}…</code></td>
                            <td><code>{entry.entry_sha256.slice(0, 16)}…</code></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Ações do livro-razão vivo">
                    <button
                      type="button"
                      className="button secondary"
                      disabled={liveCustodyVerifyBusy}
                      onClick={() => void handleVerifyLiveCustodyLedger()}
                    >
                      Verificar livro-razão vivo (WebCrypto)
                    </button>
                    <button type="button" className="button secondary" onClick={exportLiveCustodyLedgerJson}>
                      Exportar livro-razão vivo (JSON)
                    </button>
                    <button type="button" className="button secondary" onClick={exportLiveCustodyLedgerHtml}>
                      Exportar relatório vivo (HTML)
                    </button>
                  </div>
                  {liveCustodyVerifyResult && (
                    <div className="card" data-testid="live-custody-verify-result" role="status">
                      <strong>
                        {liveCustodyVerifyResult.ledger_valid
                          ? 'Livro-razão vivo íntegro (WebCrypto OK)'
                          : 'Livro-razão vivo inválido (WebCrypto FALHA)'}
                      </strong>{' '}
                      — {liveCustodyVerifyResult.valid_artifacts}/{liveCustodyVerifyResult.total_artifacts} artefatos válidos, cadeia {liveCustodyVerifyResult.chain_intact ? 'íntegra' : 'quebrada'}.
                    </div>
                  )}
                </div>
              )}

              <div className="card custody-ledger-controls">
                <div className="custody-ledger-control-row">
                  <label>
                    Adicionar snapshots JSON locais (HICP / HIAE / HIAB){' '}
                    <input
                      ref={custodyFilesInputRef}
                      type="file"
                      multiple
                      accept=".json,application/json"
                      aria-label="Adicionar snapshots JSON à cadeia de custódia local"
                      onChange={(e) => void handleCustodyFilesChange(e)}
                    />
                  </label>
                </div>
                <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Ações da cadeia de custódia">
                  <button
                    type="button"
                    className="button secondary"
                    disabled={custodyBusy}
                    onClick={() => void handleAddLiveBundleToCustody()}
                  >
                    Adicionar pacote atual à cadeia
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => clearCustodyChain()}
                  >
                    Limpar cadeia de custódia
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="custody-start-new-chain-btn"
                    disabled={custodyBusy || !custodyLedger}
                    onClick={() => clearCustodyChain(true)}
                  >
                    Iniciar nova cadeia
                  </button>
                </div>
                <p className="muted small" data-testid="custody-unified-append-note">
                  Anexação unificada (HIUA): quando há uma cadeia em tela — inclusive uma cadeia estendida incrementalmente (HIAL) — os controles acima anexam os novos artefatos à cauda dessa cadeia, verificando antes a cadeia atual via WebCrypto e preservando as entradas e os elos <code>prev_entry_sha256</code> anteriores. Se a cadeia em tela falhar na verificação, a anexação é bloqueada e a cadeia exibida permanece inalterada. Use <strong>Iniciar nova cadeia</strong> para descartar a cadeia em tela e começar uma nova gênesis.
                </p>
                {custodyBusy && <p className="muted small" role="status">Calculando cadeia de custódia via WebCrypto…</p>}
                {custodyError && <p className="error-text small" role="alert">{custodyError}</p>}
              </div>

              {custodyLedger && (
                <>
                  <div className="custody-ledger-kpis" role="region" aria-label="Indicadores da cadeia de custódia">
                    <div className="card">
                      <div className="muted small">Total de artefatos</div>
                      <strong data-testid="custody-ledger-total">{custodyLedger.summary.total_artifacts}</strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Válidos / Inválidos</div>
                      <strong>
                        {custodyLedger.summary.valid_artifacts} / {custodyLedger.summary.invalid_artifacts}
                      </strong>
                    </div>
                    <div className="card">
                      <div className="muted small">Integridade do encadeamento</div>
                      <strong>
                        {custodyLedger.summary.all_artifacts_valid ? 'Íntegra (100% válidos)' : 'Atenção: há artefato inválido'}
                      </strong>
                    </div>
                    <div className="card">
                      <div className="muted small">ledger_sha256</div>
                      <code data-testid="custody-ledger-sha256">{custodyLedger.ledger_sha256}</code>
                    </div>
                  </div>

                  <div
                    className="card custody-ledger-svg-wrap"
                    data-testid="custody-ledger-svg"
                    dangerouslySetInnerHTML={{ __html: buildCustodyLedgerSvg(custodyLedger.entries) }}
                  />

                  <div className="table-scroll">
                    <table className="data-table" data-testid="custody-ledger-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Artefato</th>
                          <th>Esquema</th>
                          <th>generated_at</th>
                          <th>Hash canônico</th>
                          <th>prev_entry_sha256</th>
                          <th>entry_sha256</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {custodyLedger.entries.map((entry) => (
                          <tr key={`${entry.sequence_index}-${entry.entry_sha256}`}>
                            <td>#{entry.sequence_index}</td>
                            <td>{entry.artifact_label}</td>
                            <td><code>{entry.detected_schema}</code></td>
                            <td>{entry.generated_at ?? '—'}</td>
                            <td><code>{entry.canonical_sha256}</code></td>
                            <td><code>{entry.prev_entry_sha256}</code></td>
                            <td><code>{entry.entry_sha256}</code></td>
                            <td>
                              <strong>{entry.valid ? 'OK' : 'FALHA'}</strong>
                              {entry.errors.length > 0 && (
                                <div className="muted small">{entry.errors.join('; ')}</div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Exportação da cadeia de custódia">
                    <button type="button" className="button secondary" onClick={exportCustodyLedgerJson}>
                      Exportar cadeia de custódia (JSON)
                    </button>
                    <button type="button" className="button secondary" onClick={exportCustodyLedgerHtml}>
                      Exportar relatório da cadeia (HTML)
                    </button>
                  </div>
                </>
              )}
              {custodyStatus && <p className="muted small" role="status">{custodyStatus}</p>}

              <div className="card custody-ledger-append" data-testid="custody-append-card">
                <h3>Extensão Incremental da Cadeia de Custódia (HIAL)</h3>
                <p className="muted small">
                  Carregue um livro-razão verificado (por exemplo, o livro-razão vivo exportado acima) e anexe 1 ou mais novos artefatos JSON (HICP, HIAE, HIAB ou HIAT). Todas as entradas e hashes anteriores são verificados via WebCrypto e preservados intactos a partir da gênesis.
                </p>
                <div className="custody-ledger-control-row">
                  <label>
                    Livro-razão base (JSON){' '}
                    <input
                      ref={custodyAppendBaseInputRef}
                      type="file"
                      accept=".json,application/json"
                      data-testid="custody-append-base-input"
                      aria-label="Selecionar livro-razão base JSON para extensão incremental"
                      onChange={(e) => void handleCustodyAppendBaseChange(e)}
                    />
                  </label>
                </div>
                <div className="custody-ledger-control-row">
                  <label>
                    Novos artefatos a anexar (JSON){' '}
                    <input
                      ref={custodyAppendArtifactsInputRef}
                      type="file"
                      multiple
                      accept=".json,application/json"
                      data-testid="custody-append-artifacts-input"
                      aria-label="Selecionar novos artefatos JSON para anexar à cadeia de custódia"
                      onChange={(e) => void handleCustodyAppendArtifactsChange(e)}
                    />
                  </label>
                </div>
                <div className="analysis-export-bar snapshot-comparator-actions" role="group" aria-label="Ações da extensão incremental da cadeia">
                  <button
                    type="button"
                    className="button secondary"
                    data-testid="custody-append-btn"
                    disabled={custodyAppendBusy || !custodyAppendBaseRaw || custodyAppendArtifacts.length === 0}
                    onClick={() => void handleRunIncrementalAppend()}
                  >
                    Anexar à cadeia de custódia (offline)
                  </button>
                  <button type="button" className="button secondary" onClick={clearCustodyAppend}>
                    Limpar extensão incremental
                  </button>
                </div>
                {custodyAppendBusy && <p className="muted small" role="status">Verificando base e anexando artefatos via WebCrypto…</p>}
                {custodyAppendError && <p className="error-text small" role="alert" data-testid="custody-append-error">{custodyAppendError}</p>}
              </div>

              <div className="card custody-ledger-verifier">
                <h3>Verificador Local de Livro-Razão (<code>custody-ledger.json</code>)</h3>
                <p className="muted small">
                  Recalcula cada <code>entry_sha256</code>, valida o encadeamento <code>prev_entry_sha256</code> a partir do gênesis (64 zeros) e verifica <code>ledger_sha256</code> localmente via WebCrypto.
                </p>
                <div className="repro-bundle-filter-row">
                  <label>
                    Selecionar livro-razão HIAG (JSON){' '}
                    <input
                      ref={custodyVerifyInputRef}
                      type="file"
                      accept=".json,application/json"
                      aria-label="Selecionar arquivo JSON de livro-razão de custódia para verificação local"
                      onChange={(e) => void handleCustodyLedgerVerifyFileChange(e)}
                    />
                  </label>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={clearCustodyLedgerVerification}
                  >
                    Limpar verificação de livro-razão
                  </button>
                </div>
                {custodyVerifyBusy && <p className="muted small" role="status">Verificando livro-razão via WebCrypto…</p>}
                {custodyVerifyError && <p className="error-text small" role="alert">{custodyVerifyError}</p>}
                {custodyVerifyResult && (
                  <div className="card" data-testid="custody-ledger-verify-result" role="status">
                    <p>
                      <strong>
                        {custodyVerifyResult.ledger_valid
                          ? 'Livro-razão íntegro (WebCrypto OK)'
                          : 'Livro-razão adulterado ou inválido (WebCrypto FALHA)'}
                      </strong>{' '}
                      — arquivo: <code>{custodyVerifyResult.file_name}</code>
                    </p>
                    <p className="muted small">
                      Encadeamento: {custodyVerifyResult.chain_intact ? 'OK' : 'QUEBRADO'} | ledger_sha256: {custodyVerifyResult.ledger_sha256_valid ? 'OK' : 'DIVERGENTE'} | Artefatos válidos: {custodyVerifyResult.valid_artifacts}/{custodyVerifyResult.total_artifacts}
                    </p>
                    {custodyVerifyResult.reasons.length > 0 && (
                      <ul>
                        {custodyVerifyResult.reasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="card snapshot-comparator-cli">
                <div className="muted small">Auditoria em lote (incluindo arquivos ZIP HIAB) e verificação offline de livro-razão via CLI Python (zero dependências externas):</div>
                <div className="archival-manifest-code-wrap">
                  <pre><code>{HIAG_CLI_COMMAND}</code></pre>
                </div>
                <button type="button" className="button secondary" onClick={() => void copyCustodyCliCommand()}>
                  Copiar comandos CLI da cadeia de custódia
                </button>
              </div>
            </section>
            )}

            {complianceAttestation && (
            <section id="conformidade-cientifica" className="section-card" tabIndex={-1} aria-labelledby="compliance-attestation-title">
              <h2 id="compliance-attestation-title">Atestado descritivo de conformidade científica (HIAT)</h2>
              <p className="muted" data-testid="compliance-attestation-abstention">
                <strong>Abstenção científica explícita:</strong> {complianceAttestation.abstention_statement}
              </p>
              <p className="muted small">
                {complianceAttestation.scope_notice}
              </p>

              <div className="compliance-attestation-kpis">
                <div className="card">
                  <div className="muted small">attestation_sha256 (canônico)</div>
                  <code data-testid="compliance-attestation-sha256">{complianceAttestation.integrity.attestation_sha256}</code>
                </div>
                <div className="card">
                  <div className="muted small">manifest_sha256 (HIAE)</div>
                  <code>{complianceAttestation.source_digests.manifest_sha256}</code>
                </div>
                <div className="card">
                  <div className="muted small">master_sha256 (HICP)</div>
                  <code>{complianceAttestation.source_digests.master_sha256}</code>
                </div>
                <div className="card">
                  <div className="muted small">Invariantes (atendidos / pendentes / obs.)</div>
                  <strong data-testid="compliance-attestation-summary">
                    {complianceAttestation.summary.met_count} / {complianceAttestation.summary.pending_count} / {complianceAttestation.summary.descriptive_observation_count}
                  </strong>
                  <div className="muted small">
                    Obrigatórios atendidos: {complianceAttestation.summary.all_required_invariants_met ? 'Sim' : 'Não'} (total: {complianceAttestation.summary.total_invariants})
                  </div>
                </div>
              </div>

              <div
                className="compliance-attestation-svg-wrap"
                data-testid="compliance-attestation-svg"
                dangerouslySetInnerHTML={{ __html: buildComplianceAttestationSvg(complianceAttestation.invariants) }}
              />

              <div className="table-wrap">
                <table className="data-table" data-testid="compliance-attestation-table">
                  <thead>
                    <tr>
                      <th>Invariante</th>
                      <th>Tipo</th>
                      <th>Estado</th>
                      <th>Evidência factual observada</th>
                      <th>Contagens</th>
                    </tr>
                  </thead>
                  <tbody>
                    {complianceAttestation.invariants.map((inv) => {
                      const countsSummary = Object.entries(inv.observed_counts)
                        .sort(([a], [b]) => a.localeCompare(b))
                        .map(([k, v]) => `${k}=${v}`)
                        .join(', ')
                      return (
                        <tr key={inv.invariant_id}>
                          <td>
                            <strong>{inv.title_pt}</strong>
                            <div><code>{inv.invariant_id}</code></div>
                          </td>
                          <td>{inv.required ? 'Obrigatório' : 'Observação empírica'}</td>
                          <td><code>{inv.status}</code></td>
                          <td>{inv.evidence_summary_pt}</td>
                          <td><code>{countsSummary}</code></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="analysis-export-bar" role="group" aria-label="Exportação do atestado de conformidade científica">
                <button type="button" className="button primary" onClick={exportComplianceAttestationJson}>
                  Baixar atestado de conformidade (JSON)
                </button>
                <button type="button" className="button secondary" onClick={exportComplianceAttestationHtml}>
                  Exportar relatório de conformidade (HTML)
                </button>
              </div>
              {attestationStatus && <p className="muted small" role="status">{attestationStatus}</p>}

              <div className="card compliance-attestation-verifier">
                <h3>Verificador local de atestado JSON (WebCrypto — sem envio ao servidor)</h3>
                <p className="muted small">
                  Recalcula o <code>attestation_sha256</code> canônico (RFC 8785 sorted keys UTF-8) e confere as contagens dos 7 invariantes localmente no navegador.
                </p>
                <label>
                  Selecionar arquivo JSON de atestado de conformidade para verificação local
                  <input
                    ref={attestationInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void handleComplianceAttestationVerifyFileChange(e)}
                  />
                </label>
                <div className="analysis-export-bar">
                  <button
                    type="button"
                    className="button secondary"
                    onClick={clearComplianceAttestationVerification}
                  >
                    Limpar verificação de atestado
                  </button>
                </div>
                {attestationVerifyBusy && <p className="muted small" role="status">Verificando atestado via WebCrypto…</p>}
                {attestationVerifyError && <p className="error-text small" role="alert">{attestationVerifyError}</p>}
                {attestationVerifyResult && (
                  <div className="card" data-testid="compliance-attestation-verify-result" role="status">
                    <p>
                      <strong>
                        {attestationVerifyResult.valid
                          ? 'Atestado íntegro (WebCrypto OK)'
                          : 'Atestado adulterado ou inválido (WebCrypto FALHA)'}
                      </strong>{' '}
                      — arquivo: <code>{attestationVerifyResult.file_name}</code>
                    </p>
                    <p className="muted small">
                      attestation_sha256: {attestationVerifyResult.attestation_sha256_valid ? 'OK' : 'DIVERGENTE'} | Resumo consistente: {attestationVerifyResult.summary_consistent ? 'OK' : 'DIVERGENTE'} | Invariantes: {attestationVerifyResult.met_count}/{attestationVerifyResult.total_invariants} atendidos
                    </p>
                    {attestationVerifyResult.reasons.length > 0 && (
                      <ul>
                        {attestationVerifyResult.reasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="card snapshot-comparator-cli">
                <div className="muted small">Verificação offline do atestado e inclusão em cadeia de custódia via CLI Python (zero dependências externas):</div>
                <div className="archival-manifest-code-wrap">
                  <pre><code>{HIAT_CLI_COMMAND}</code></pre>
                </div>
                <button type="button" className="button secondary" onClick={() => void copyComplianceAttestationCliCommand()}>
                  Copiar comandos CLI de conformidade
                </button>
              </div>
            </section>
            )}

          <section className="section-card" aria-labelledby="analysis-summary-title">
            <h2 id="analysis-summary-title">Resumo descritivo</h2>
            <dl>
              <dt>Elementos com vínculos exibidos</dt>
              <dd>{filtered.length} de {active.length} na revisão atual{inactiveCount > 0 ? ` (${inactiveCount} de revisões anteriores omitidos)` : ''}</dd>
              <dt>Macrodomínios distintos nos elementos exibidos</dt>
              <dd>{distinctMacros}</dd>
              <dt>Métodos distintos nos elementos exibidos</dt>
              <dd>{distinctMethods}</dd>
              <dt>Contextos distintos declarados nos elementos exibidos</dt>
              <dd>{distinctContexts}</dd>
              <dt>Elementos exibidos com vínculos de mais de um método</dt>
              <dd>{multiMethod}</dd>
              <dt>Vínculos de evidência nos elementos exibidos</dt>
              <dd>{links}</dd>
              <dt>Vínculos contrários declarados nos elementos exibidos</dt>
              <dd>{contrary}</dd>
              <dt>Vínculos inconclusivos nos elementos exibidos</dt>
              <dd>{inconclusive}</dd>
            </dl>
            <div className="analysis-export-bar" role="group" aria-label="Exportação descritiva do recorte atual">
              <button type="button" className="button secondary" onClick={exportSnapshotJson} disabled={visibleElements.length === 0}>
                Exportar recorte descritivo (JSON)
              </button>
              <button type="button" className="button secondary" onClick={exportSnapshotCsv} disabled={visibleElements.length === 0}>
                Exportar recorte descritivo (CSV)
              </button>
            </div>
            {exportStatus && <p className="muted small" role="status">{exportStatus}</p>}
            {inactiveCount > 0 && (
              <p className="muted small" role="note">
                Omissão de revisões anteriores: {inactiveCount} {inactiveCount === 1 ? 'registro vinculado a revisão anterior do Atlas foi omitido' : 'registros vinculados a revisões anteriores do Atlas foram omitidos'} desta visão da revisão atual. Consulte o histórico completo no Human Identity Atlas.
              </p>
            )}
                        <p className="muted">Proveniência: contagens derivadas de <code>/api/personal/evidence/coverage</code>, restritas à revisão atual do Atlas (versão da ontologia {foundation.ontology.release}). A abstenção de inferência conjunta permanece: estas contagens não combinam métodos em escore, não estimam concordância, não inferem precisão psicométrica e não sustentam diagnóstico.</p>
            <a className="text-link" href="#atlas">Abrir o Human Identity Atlas</a>
          </section>
        </>
      )}
    </section>
  )
}
