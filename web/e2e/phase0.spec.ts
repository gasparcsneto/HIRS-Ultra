[... earlier output omitted: 7352 lines, 425169 characters dropped from the start ...]
  expect(sectionText).not.toContain(narrativeSentinelB)

  // 5) Exporta diff JSON e valida esquema, integridade e zero PII
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar diff descritivo (JSON)', exact: true }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-comparador-snapshots-.*\.json$/)
  let jsonText = ''
  for await (const chunk of (await jsonDownload.createReadStream())!) jsonText += chunk.toString('utf8')
  const exportedJson = JSON.parse(jsonText)
  expect(exportedJson.schema).toBe('hirs-ultra.analysis.snapshot-diff-report/v1')
  expect(exportedJson.descriptive_only).toBe(true)
  expect(exportedJson.both_self_integrity_valid).toBe(true)
  expect(exportedJson.snapshot_a.integrity_verified).toBe(true)
  expect(exportedJson.snapshot_b.integrity_verified).toBe(true)
  expect(exportedJson.table_diffs.find((t: { table_name: string }) => t.table_name === 'personal_entries')?.delta).toBe(1)
  expect(exportedJson.table_diffs.find((t: { table_name: string }) => t.table_name === 'evidence_links')?.delta).toBe(1)
  expect(jsonText).not.toContain(aliasSentinel)
  expect(jsonText).not.toContain(narrativeSentinelA)
  expect(jsonText).not.toContain(narrativeSentinelB)

  // 6) Exporta relatório HTML imprimível offline e valida autocontenção e zero PII
  const [htmlDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar relatório de diff imprimível (HTML)', exact: true }).click(),
  ])
  expect(htmlDownload.suggestedFilename()).toMatch(/^hirs-comparador-snapshots-.*\.html$/)
  let htmlText = ''
  for await (const chunk of (await htmlDownload.createReadStream())!) htmlText += chunk.toString('utf8')
  expect(htmlText.startsWith('<!DOCTYPE html>')).toBe(true)
  expect(htmlText).toContain('@media print')
  expect(htmlText.toLowerCase()).not.toContain('<script')
  expect(htmlText.toLowerCase()).not.toContain('http://')
  expect(htmlText.toLowerCase()).not.toContain('https://')
  expect(htmlText).not.toContain(aliasSentinel)
  expect(htmlText).not.toContain(narrativeSentinelA)
  expect(htmlText).not.toContain(narrativeSentinelB)

  // 7) Valida responsividade 320px sob DejaVu Sans
  await page.setViewportSize({ width: 320, height: 800 })
  const overflow = await page.evaluate(() => {
    const prev = document.documentElement.style.fontFamily
    document.documentElement.style.fontFamily = '"DejaVu Sans", sans-serif'
    const controls = Array.from(document.querySelectorAll('#comparador-snapshots input, #comparador-snapshots button, #comparador-snapshots code')) as HTMLElement[]
    const prevControls = controls.map((el) => el.style.fontFamily)
    for (const el of controls) el.style.fontFamily = '"DejaVu Sans", sans-serif'
    const diff = document.documentElement.scrollWidth - document.documentElement.clientWidth
    document.documentElement.style.fontFamily = prev
    controls.forEach((el, idx) => { el.style.fontFamily = prevControls[idx] })
    return diff
  })
  expect(overflow).toBeLessThanOrEqual(0)

  // 8) Testa limpeza e baseline A = B
  await section.getByRole('button', { name: 'Limpar comparação de snapshots', exact: true }).click()
  await expect(section.getByTestId('snapshot-diff-kpi-integrity')).toHaveCount(0)
  await section.getByRole('button', { name: 'Carregar comparação com estado atual (A = B)', exact: true }).click()
  await expect(section.getByTestId('snapshot-diff-kpi-changed')).toHaveText('0')
  await expect(section.getByTestId('snapshot-diff-kpi-integrity')).toHaveText('A válido · B válido')

  // 9) Revoga consentimento e confirma zero erros de página
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})

test('auditoria descritiva de série multi-snapshot local (HIAS) ordena 3 snapshots, exibe transições e deltas líquidos e exporta JSON/HTML sem PII', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })
  const post = async (path: string, body: unknown) =>
    page.request.post(path, {
      data: body,
      headers: { Origin: new URL(page.url()).origin },
    })

  // 1) Estado limpo sem dados prévios e sem consentimento ativo
  await page.request.delete('/api/data', { headers: { Origin: new URL(page.url()).origin } })
  await post('/api/personal/revoke', {})

  const aliasSentinel = 'SENTINELA_HIAS_E2E_APELIDO_1271'
  const narrativeSentinelA = 'SENTINELA_HIAS_E2E_NARRATIVA_A_2272'
  const narrativeSentinelB = 'SENTINELA_HIAS_E2E_NARRATIVA_B_3273'
  const entryA = '44444444-4444-4444-8444-444444444441'
  const entryB = '44444444-4444-4444-8444-444444444442'

  // 2) Consentimento com sentinelas PII e registro inicial (S1)
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: '1.0.0', accepted: true })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: entryA,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinelA,
  })).status()).toBe(200)
  const s1Res = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(s1Res.status()).toBe(200)
  const snapshot1 = await s1Res.json()

  // 3) S2: +1 registro pessoal
  await page.waitForTimeout(1100)
  expect((await post('/api/personal/entries', {
    id: entryB,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinelB,
  })).status()).toBe(200)
  const s2Res = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(s2Res.status()).toBe(200)
  const snapshot2 = await s2Res.json()

  // 4) S3: +1 vínculo de evidência (dossiê atual)
  await page.waitForTimeout(1100)
  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryB,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  for (const snap of [snapshot1, snapshot2]) {
    expect(snap.schema).toBe('hirs-ultra.evidence.archival-dossier-manifest/v1')
    const text = JSON.stringify(snap)
    expect(text).not.toContain(aliasSentinel)
    expect(text).not.toContain(narrativeSentinelA)
    expect(text).not.toContain(narrativeSentinelB)
  }

  // 5) Navega por hash para #analise?secao=serie-snapshots (evita troca de documento / WebKit #329152)
  await page.evaluate(() => { location.hash = '#analise?secao=serie-snapshots' })
  const section = page.locator('#serie-snapshots')
  await expect(section).toBeVisible()
  await expect(section).toContainText('Auditoria descritiva de série multi-snapshot local (HIAS)')
  await expect(page.locator('a.section-jump-link', { hasText: 'Série de snapshots' })).toHaveCount(1)

  await section.locator('#snapshot-series-input').setInputFiles([
    { name: 'snapshot-1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(snapshot1, null, 2), 'utf-8') },
    { name: 'snapshot-2.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(snapshot2, null, 2), 'utf-8') },
  ])
  await expect(section.getByTestId('snapshot-series-kpi-count')).toHaveText('2')
  await section.getByRole('button', { name: 'Adicionar dossiê atual à série', exact: true }).click()

  // 6) 3 snapshots, 3/3 válidos, 2 transições e deltas líquidos exatos
  await expect(section.getByTestId('snapshot-series-kpi-count')).toHaveText('3')
  await expect(section.getByTestId('snapshot-series-kpi-integrity')).toHaveText('3/3 válidos')
  const transitions = section.getByTestId('snapshot-series-transitions-table').locator('tbody tr')
  await expect(transitions).toHaveCount(2)
  await expect(transitions.nth(0)).toContainText('S1 → S2')
  await expect(transitions.nth(1)).toContainText('S2 → S3')
  await expect(transitions.nth(0)).toContainText('personal_entries +1')
  await expect(transitions.nth(1)).toContainText('evidence_links +1')
  const matrix = section.getByTestId('snapshot-series-matrix-table')
  const peRow = matrix.locator('tbody tr').filter({ has: page.locator('code', { hasText: /^personal_entries$/ }) })
  const elRow = matrix.locator('tbody tr').filter({ has: page.locator('code', { hasText: /^evidence_links$/ }) })
  await expect(peRow.locator('td').nth(3)).toHaveText('+1')
  await expect(elRow.locator('td').nth(3)).toHaveText('+1')
  await expect(section.getByTestId('snapshot-series-chart').locator('svg')).toHaveCount(1)
  await expect(section.getByTestId('snapshot-series-abstention')).toContainText('Abstenção científica explícita')
  await expect(section).toContainText('python3 scripts/verify_consolidated_dossier.py --series snapshot-1.json snapshot-2.json snapshot-3.json --html-report series-report.html')

  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinelA)
  expect(sectionText).not.toContain(narrativeSentinelB)

  // 7) Exportação JSON
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar auditoria de série (JSON)', exact: true }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-serie-snapshots-.*\.json$/)
  let jsonText = ''
  for await (const chunk of (await jsonDownload.createReadStream())!) jsonText += chunk.toString('utf8')
  const exported = JSON.parse(jsonText)
  expect(exported.schema).toBe('hirs-ultra.analysis.snapshot-series-audit/v1')
  expect(exported.descriptive_only).toBe(true)
  expect(exported.snapshot_count).toBe(3)
  expect(exported.all_snapshots_valid).toBe(true)
  expect(exported.transitions).toHaveLength(2)
  expect(exported.snapshots.map((s: { label: string }) => s.label)).toEqual(['snapshot-1.json', 'snapshot-2.json', 'Manifesto arquivável atual (HIAE)'])
  expect(exported.net_span.table_deltas.find((t: { table_name: string }) => t.table_name === 'personal_entries')?.net_delta).toBe(1)
  expect(exported.net_span.table_deltas.find((t: { table_name: string }) => t.table_name === 'evidence_links')?.net_delta).toBe(1)
  expect(jsonText).not.toContain(aliasSentinel)
  expect(jsonText).not.toContain(narrativeSentinelA)
  expect(jsonText).not.toContain(narrativeSentinelB)

  // 8) Exportação HTML imprimível
  const [htmlDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar relatório de série imprimível (HTML)', exact: true }).click(),
  ])
  expect(htmlDownload.suggestedFilename()).toMatch(/^hirs-serie-snapshots-.*\.html$/)
  let htmlText = ''
  for await (const chunk of (await htmlDownload.createReadStream())!) htmlText += chunk.toString('utf8')
  expect(htmlText.startsWith('<!DOCTYPE html>')).toBe(true)
  expect(htmlText).toContain('@media print')
  expect(htmlText).toContain('<svg ')
  expect(htmlText.toLowerCase()).not.toContain('<script')
  expect(htmlText.toLowerCase()).not.toContain('http://')
  expect(htmlText.toLowerCase()).not.toContain('https://')
  expect(htmlText).not.toContain(aliasSentinel)
  expect(htmlText).not.toContain(narrativeSentinelA)
  expect(htmlText).not.toContain(narrativeSentinelB)

  // 9) 320px sob DejaVu Sans
  await page.setViewportSize({ width: 320, height: 800 })
  const overflow = await page.evaluate(() => {
    const prev = document.documentElement.style.fontFamily
    document.documentElement.style.fontFamily = '"DejaVu Sans", sans-serif'
    const controls = Array.from(document.querySelectorAll('#serie-snapshots input, #serie-snapshots button, #serie-snapshots code')) as HTMLElement[]
    const prevControls = controls.map((el) => el.style.fontFamily)
    for (const el of controls) el.style.fontFamily = '"DejaVu Sans", sans-serif'
    const diff = document.documentElement.scrollWidth - document.documentElement.clientWidth
    document.documentElement.style.fontFamily = prev
    controls.forEach((el, idx) => { el.style.fontFamily = prevControls[idx] })
    return diff
  })
  expect(overflow).toBeLessThanOrEqual(0)

  // 10) Limpar série, revogar consentimento e zero erros de página
  await section.getByRole('button', { name: 'Limpar série de snapshots', exact: true }).click()
  await expect(section.getByTestId('snapshot-series-kpi-count')).toHaveCount(0)
  await expect(section.getByTestId('snapshot-series-loaded-count')).toContainText('Nenhum snapshot na série local.')
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})

test('pacote portátil de reprodutibilidade científica (HIAB) exibe matriz cruzada, catálogo filtrável, verifica WebCrypto válido/adulterado, exporta JSON/HTML sem PII e respeita 320px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })
  const origin = new URL(page.url()).origin
  const post = async (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })

  // 1) Estado limpo sem consentimento => 403
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/reproducibility-bundle')).status()).toBe(403)

  // 2) Consentimento + dados sintéticos com sentinelas PII
  const aliasSentinel = 'SENTINELA_HIAB_E2E_APELIDO_8801'
  const narrativeSentinel = 'SENTINELA_HIAB_E2E_NARRATIVA_8802'
  const entryId = '88888888-8888-4888-8888-888888888801'
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: '1.0.0', accepted: true })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)
  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryId,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  const liveRes = await page.request.get('/api/personal/evidence/reproducibility-bundle')
  expect(liveRes.status()).toBe(200)
  const liveBundle = await liveRes.json()
  expect(liveBundle.schema).toBe('hirs-ultra.analysis.reproducibility-bundle/v1')
  expect(liveBundle.integrity_cross_check.manifest_matches_dossier_sha256).toBe(true)
  expect(liveBundle.integrity_cross_check.domain_count).toBe(14)
  expect(liveBundle.integrity_cross_check.table_count).toBe(12)
  expect(JSON.stringify(liveBundle)).not.toContain(aliasSentinel)
  expect(JSON.stringify(liveBundle)).not.toContain(narrativeSentinel)

  // 3) Navega para #analise?secao=pacote-reprodutibilidade
  await page.evaluate(() => { location.hash = '#analise?secao=pacote-reprodutibilidade' })
  const section = page.locator('#pacote-reprodutibilidade')
  await expect(section).toBeVisible()
  await expect(section.getByTestId('repro-crosscheck-summary')).toContainText('14 domínios')
  await expect(section.getByTestId('repro-crosscheck-summary')).toContainText('12 tabelas')
  await expect(section.getByTestId('repro-manifest-sha256')).toContainText(liveBundle.integrity.manifest_sha256)
  await expect(section.getByTestId('repro-dossier-sha256')).toContainText(liveBundle.integrity.dossier_sha256)
  await expect(section.getByTestId('repro-bundle-sha256')).toContainText(/[0-9a-f]{64}/)

  // HIAR: atestado HIAT embutido no pacote HIAB, com 5 digests de origem cruzados 1-a-1
  expect(liveBundle.compliance_attestation.schema).toBe('hirs-ultra.analysis.compliance-attestation/v1')
  expect(liveBundle.compliance_attestation.invariants).toHaveLength(7)
  expect(liveBundle.schema_registry).toHaveLength(20)
  expect(liveBundle.compliance_attestation.source_digests.master_sha256).toBe(liveBundle.consolidated_dossier.master_sha256)
  expect(liveBundle.compliance_attestation.source_digests.manifest_sha256).toBe(liveBundle.manifest.manifest_sha256)
  const componentSha = (key: string) => liveBundle.manifest.component_digests.find((c: { component_key: string }) => c.component_key === key)?.sha256
  expect(liveBundle.compliance_attestation.source_digests.governance_sha256).toBe(componentSha('hicg_governance'))
  expect(liveBundle.compliance_attestation.source_digests.structural_integrity_sha256).toBe(componentSha('hisi_structural_integrity'))
  expect(liveBundle.compliance_attestation.source_digests.atlas_coverage_sha256).toBe(componentSha('hiac_atlas_coverage'))
  const embeddedCard = section.getByTestId('repro-embedded-attestation')
  await expect(embeddedCard).toBeVisible()
  // attestation_sha256 inclui generated_at, que muda a cada leitura; confere o formato aqui e o valor exato contra o JSON exportado abaixo.
  await expect(section.getByTestId('repro-embedded-attestation-sha256')).toContainText(/[0-9a-f]{64}/)
  const displayedAttestationSha = (await section.getByTestId('repro-embedded-attestation-sha256').innerText()).trim()
  await expect(section.getByTestId('repro-embedded-attestation-summary')).toContainText(`(total: ${liveBundle.compliance_attestation.summary.total_invariants})`)
  await expect(section.getByTestId('repro-embedded-schema-count')).toContainText('20 esquemas')
  const digestRows = section.getByTestId('repro-embedded-attestation-digests').locator('tbody tr')
  await expect(digestRows).toHaveCount(5)
  for (let i = 0; i < 5; i += 1) await expect(digestRows.nth(i).locator('td').nth(2)).toHaveText('OK')

  // Verifica ausência de sentinelas PII no DOM
  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel)

  // 4) Filtro do catálogo de esquemas
  const catalogRows = section.locator('[data-testid="repro-schema-catalog"] tbody tr')
  expect(await catalogRows.count()).toBe(20)
  await section.getByLabel('Filtrar catálogo de esquemas por categoria').selectOption('bundle')
  expect(await catalogRows.count()).toBe(1)
  await section.getByLabel('Filtrar catálogo de esquemas por categoria').selectOption('domain')
  expect(await catalogRows.count()).toBe(13)
  await section.getByLabel('Filtrar catálogo de esquemas por categoria').selectOption('custody')
  expect(await catalogRows.count()).toBe(1)
  await section.getByLabel('Filtrar catálogo de esquemas por categoria').selectOption('todos')
  expect(await catalogRows.count()).toBe(20)

  // 5) Exportar JSON e HTML sem PII
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Baixar pacote de reprodutibilidade (JSON)' }).click(),
  ])
  const jsonStream = await jsonDownload.createReadStream()
  let exportedJsonText = ''
  if (jsonStream) {
    for await (const chunk of jsonStream) exportedJsonText += chunk.toString('utf-8')
  }
  expect(exportedJsonText).toContain('hirs-ultra.analysis.reproducibility-bundle/v1')
  const exportedBundle = JSON.parse(exportedJsonText)
  expect(exportedBundle.compliance_attestation.integrity.attestation_sha256).toBe(displayedAttestationSha)
  expect(exportedBundle.compliance_attestation.source_digests.master_sha256).toBe(exportedBundle.consolidated_dossier.master_sha256)
  expect(exportedJsonText).not.toContain(aliasSentinel)
  expect(exportedJsonText).not.toContain(narrativeSentinel)

  const [htmlDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar relatório do pacote (HTML)' }).click(),
  ])
  const htmlStream = await htmlDownload.createReadStream()
  let exportedHtmlText = ''
  if (htmlStream) {
    for await (const chunk of htmlStream) exportedHtmlText += chunk.toString('utf-8')
  }
  expect(exportedHtmlText).toContain('<!DOCTYPE html>')
  expect(exportedHtmlText).toContain('@media print')
  expect(exportedHtmlText.toLowerCase()).not.toContain('<script')
  expect(exportedHtmlText).not.toContain(aliasSentinel)
  expect(exportedHtmlText).not.toContain(narrativeSentinel)

  // 6) Verificador Local WebCrypto: aceita pacote válido e sinaliza pacote adulterado
  const fileInput = section.getByLabel('Selecionar arquivo JSON de pacote de reprodutibilidade para verificação local')
  await fileInput.setInputFiles({
    name: 'pacote-valido.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedJsonText, 'utf-8'),
  })
  await expect(section.getByTestId('repro-webcrypto-result')).toContainText('Pacote íntegro (WebCrypto OK)')
  await expect(section.getByTestId('repro-webcrypto-attestation')).toContainText('Atestado HIAT embutido: OK')
  await expect(section.getByTestId('repro-webcrypto-attestation')).toContainText('digests de origem cruzados: OK')

  // HIAR: pacote legado (sem compliance_attestation) continua aceito pelo verificador WebCrypto
  await section.getByRole('button', { name: 'Limpar verificação de pacote' }).click()
  const legacyBundle = JSON.parse(exportedJsonText)
  delete legacyBundle.compliance_attestation
  // Recalcula bundle_sha256 legado (payload canônico de 8 campos) via WebCrypto no navegador
  const legacySha = await page.evaluate(async (b) => {
    const sortDeep = (v: unknown): unknown => Array.isArray(v) ? v.map(sortDeep) : (v && typeof v === 'object' ? Object.keys(v as Record<string, unknown>).sort().reduce((acc: Record<string, unknown>, k) => { acc[k] = sortDeep((v as Record<string, unknown>)[k]); return acc }, {}) : v)
    const payload = sortDeep({ schema: b.schema, generated_at: b.generated_at, scope_notice: b.scope_notice, abstention_statement: b.abstention_statement, manifest: b.manifest, consolidated_dossier: b.consolidated_dossier, schema_registry: b.schema_registry, integrity_cross_check: b.integrity_cross_check })
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)))
    return Array.from(new Uint8Array(digest)).map((x) => x.toString(16).padStart(2, '0')).join('')
  }, legacyBundle)
  legacyBundle.integrity.bundle_sha256 = legacySha
  await fileInput.setInputFiles({ name: 'pacote-legado.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacyBundle), 'utf-8') })
  await expect(section.getByTestId('repro-webcrypto-result')).toContainText('Pacote íntegro (WebCrypto OK)')
  await expect(section.getByTestId('repro-webcrypto-attestation')).toContainText('ausente (pacote legado — compatível)')

  await section.getByRole('button', { name: 'Limpar verificação de pacote' }).click()
  await expect(section.getByTestId('repro-webcrypto-result')).toHaveCount(0)

  const tampered = JSON.parse(exportedJsonText)
  tampered.integrity.bundle_sha256 = '0'.repeat(64)
  await fileInput.setInputFiles({
    name: 'pacote-adulterado.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tampered), 'utf-8'),
  })
  await expect(section.getByTestId('repro-webcrypto-result')).toContainText('Pacote adulterado ou inválido (WebCrypto FALHA)')

  // HIAR: adulteração do atestado HIAT embutido é detectada
  await section.getByRole('button', { name: 'Limpar verificação de pacote' }).click()
  const tamperedAtt = JSON.parse(exportedJsonText)
  tamperedAtt.compliance_attestation.invariants[0].evidence_summary_pt += ' (alterado)'
  await fileInput.setInputFiles({
    name: 'pacote-atestado-adulterado.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedAtt), 'utf-8'),
  })
  await expect(section.getByTestId('repro-webcrypto-result')).toContainText('Pacote adulterado ou inválido (WebCrypto FALHA)')
  await expect(section.getByTestId('repro-webcrypto-attestation')).toContainText('Atestado HIAT embutido: FALHA')

  // HIAR: digest de origem do atestado divergente do pacote é detectado
  await section.getByRole('button', { name: 'Limpar verificação de pacote' }).click()
  const mismatched = JSON.parse(exportedJsonText)
  mismatched.compliance_attestation.source_digests.governance_sha256 = 'd'.repeat(64)
  await fileInput.setInputFiles({
    name: 'pacote-digest-divergente.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(mismatched), 'utf-8'),
  })
  await expect(section.getByTestId('repro-webcrypto-result')).toContainText('Pacote adulterado ou inválido (WebCrypto FALHA)')
  await expect(section.getByTestId('repro-webcrypto-attestation')).toContainText('digests de origem cruzados: FALHA')

  // 7) Viewport 320px sem overflow horizontal
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
  expect(errors).toEqual([])
})

test('cadeia de custódia criptográfica & auditoria em lote (HIAG) encadeia artefatos via WebCrypto, exporta JSON/HTML sem PII, verifica livro-razão válido/adulterado e respeita 320px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = async (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })

  // 1) Estado limpo + consentimento + dados sintéticos com sentinelas PII
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})

  const aliasSentinel = 'SENTINELA_HIAG_E2E_APELIDO_9901'
  const narrativeSentinel = 'SENTINELA_HIAG_E2E_NARRATIVA_9902'
  const entryId = '99999999-9999-4999-8999-999999999901'
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: '1.0.0', accepted: true })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)
  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryId,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  // Captura um manifesto arquivável HIAE para enviar como segundo artefato local
  const manifestRes = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(manifestRes.status()).toBe(200)
  const manifestPayload = await manifestRes.json()

  // 2) Navega para #analise?secao=cadeia-custodia
  await page.evaluate(() => { location.hash = '#analise?secao=cadeia-custodia' })
  const section = page.locator('#cadeia-custodia')
  await expect(section).toBeVisible()
  await expect(section.getByTestId('custody-ledger-abstention')).toContainText('Abstenção científica explícita')

  // 3) Adiciona pacote HIAB atual + envia manifesto HIAE local => cadeia íntegra de 2 entradas
  await section.getByRole('button', { name: 'Adicionar pacote atual à cadeia', exact: true }).click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('1')

  const multiInput = section.getByLabel('Adicionar snapshots JSON à cadeia de custódia local')
  await multiInput.setInputFiles({
    name: 'manifesto-hiae-sintetico.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(manifestPayload), 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('2')
  await expect(section.getByTestId('custody-ledger-sha256')).toContainText(/[0-9a-f]{64}/)
  await expect(section.getByTestId('custody-ledger-svg').locator('svg rect')).toHaveCount(2)
  await expect(section.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(2)

  // Verifica ausência de sentinelas PII no DOM
  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel)

  // 4) Exportar JSON da cadeia de custódia (zero PII)
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar cadeia de custódia (JSON)', exact: true }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-cadeia-custodia-.*\.json$/)
  let exportedJsonText = ''
  for await (const chunk of (await jsonDownload.createReadStream())!) exportedJsonText += chunk.toString('utf-8')
  const exportedLedger = JSON.parse(exportedJsonText)
  expect(exportedLedger.schema).toBe('hirs-ultra.analysis.custody-ledger/v1')
  expect(exportedLedger.version).toBe(1)
  expect(exportedLedger.summary.total_artifacts).toBe(2)
  expect(exportedLedger.summary.valid_artifacts).toBe(2)
  expect(exportedLedger.summary.all_artifacts_valid).toBe(true)
  expect(exportedLedger.entries[0].prev_entry_sha256).toBe('0'.repeat(64))
  expect(exportedLedger.entries[1].prev_entry_sha256).toBe(exportedLedger.entries[0].entry_sha256)
  expect(exportedJsonText).not.toContain(aliasSentinel)
  expect(exportedJsonText).not.toContain(narrativeSentinel)

  // 5) Exportar relatório HTML offline (zero <script>, zero PII)
  const [htmlDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar relatório da cadeia (HTML)', exact: true }).click(),
  ])
  expect(htmlDownload.suggestedFilename()).toMatch(/^hirs-cadeia-custodia-.*\.html$/)
  let exportedHtmlText = ''
  for await (const chunk of (await htmlDownload.createReadStream())!) exportedHtmlText += chunk.toString('utf-8')
  expect(exportedHtmlText).toContain('<!DOCTYPE html>')
  expect(exportedHtmlText).toContain('@media print')
  expect(exportedHtmlText).toContain('<svg ')
  expect(exportedHtmlText.toLowerCase()).not.toContain('<script')
  expect(exportedHtmlText).not.toContain(aliasSentinel)
  expect(exportedHtmlText).not.toContain(narrativeSentinel)

  // 6) Verificador Local de Livro-Razão: aceita válido e sinaliza adulterado
  const verifyInput = section.getByLabel('Selecionar arquivo JSON de livro-razão de custódia para verificação local')
  await verifyInput.setInputFiles({
    name: 'custody-ledger-valido.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedJsonText, 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-verify-result')).toContainText('Livro-razão íntegro (WebCrypto OK)')

  await section.getByRole('button', { name: 'Limpar verificação de livro-razão', exact: true }).click()
  await expect(section.getByTestId('custody-ledger-verify-result')).toHaveCount(0)

  const tamperedLedger = JSON.parse(exportedJsonText)
  tamperedLedger.entries[1].prev_entry_sha256 = 'f'.repeat(64)
  await verifyInput.setInputFiles({
    name: 'custody-ledger-adulterado.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedLedger), 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-verify-result')).toContainText('Livro-razão adulterado ou inválido (WebCrypto FALHA)')

  // 7) Limpar cadeia e verificar viewport 320px sem overflow horizontal
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  await section.getByRole('button', { name: 'Limpar cadeia de custódia', exact: true }).click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveCount(0)
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})

test('atestado descritivo de conformidade científica (HIAT) exibe 7 invariantes, exporta JSON/HTML sem PII, verifica WebCrypto válido/adulterado e respeita 320px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = async (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })

  // 1) Estado limpo + consentimento + dados sintéticos com sentinelas PII
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})

  const aliasSentinel = 'SENTINELA_HIAT_E2E_APELIDO_7201'
  const narrativeSentinel = 'SENTINELA_HIAT_E2E_NARRATIVA_7202'
  const entryId = '77777777-7777-4777-8777-777777777701'
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: '1.0.0', accepted: true })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)
  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryId,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  // 2) Navega para #analise?secao=conformidade-cientifica
  await page.evaluate(() => { location.hash = '#analise?secao=conformidade-cientifica' })
  const section = page.locator('#conformidade-cientifica')
  await expect(section).toBeVisible()
  await expect(section.getByTestId('compliance-attestation-abstention')).toContainText('Abstenção científica explícita')
  await expect(section.getByTestId('compliance-attestation-sha256')).toContainText(/[0-9a-f]{64}/)
  await expect(section.getByTestId('compliance-attestation-summary')).toHaveText('7 / 0 / 0')
  await expect(section.getByTestId('compliance-attestation-svg').locator('svg rect')).toHaveCount(7)
  await expect(section.getByTestId('compliance-attestation-table').locator('tbody tr')).toHaveCount(7)

  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel)

  // 3) Exportar JSON do atestado (zero PII)
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Baixar atestado de conformidade (JSON)', exact: true }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-atestado-conformidade-.*\.json$/)
  let exportedJsonText = ''
  for await (const chunk of (await jsonDownload.createReadStream())!) exportedJsonText += chunk.toString('utf-8')
  const exportedAtt = JSON.parse(exportedJsonText)
  expect(exportedAtt.schema).toBe('hirs-ultra.analysis.compliance-attestation/v1')
  expect(exportedAtt.version).toBe('1.0.0')
  expect(exportedAtt.summary.total_invariants).toBe(7)
  expect(exportedAtt.summary.met_count).toBe(7)
  expect(exportedAtt.summary.all_required_invariants_met).toBe(true)
  expect(exportedJsonText).not.toContain(aliasSentinel)
  expect(exportedJsonText).not.toContain(narrativeSentinel)

  // 4) Exportar HTML imprimível offline (zero <script>, zero PII, SVG inline)
  const [htmlDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar relatório de conformidade (HTML)', exact: true }).click(),
  ])
  expect(htmlDownload.suggestedFilename()).toMatch(/^hirs-atestado-conformidade-.*\.html$/)
  let exportedHtmlText = ''
  for await (const chunk of (await htmlDownload.createReadStream())!) exportedHtmlText += chunk.toString('utf-8')
  expect(exportedHtmlText).toContain('<!DOCTYPE html>')
  expect(exportedHtmlText).toContain('@media print')
  expect(exportedHtmlText).toContain('<svg ')
  expect(exportedHtmlText.toLowerCase()).not.toContain('<script')
  expect(exportedHtmlText).not.toContain(aliasSentinel)
  expect(exportedHtmlText).not.toContain(narrativeSentinel)

  // 5) Verificador Local WebCrypto: aceita válido e rejeita adulterado
  const verifyInput = section.getByLabel('Selecionar arquivo JSON de atestado de conformidade para verificação local')
  await verifyInput.setInputFiles({
    name: 'atestado-valido.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedJsonText, 'utf-8'),
  })
  await expect(section.getByTestId('compliance-attestation-verify-result')).toContainText('Atestado íntegro (WebCrypto OK)')

  await section.getByRole('button', { name: 'Limpar verificação de atestado', exact: true }).click()
  await expect(section.getByTestId('compliance-attestation-verify-result')).toHaveCount(0)

  const tamperedAtt = JSON.parse(exportedJsonText)
  tamperedAtt.summary.met_count = 6
  await verifyInput.setInputFiles({
    name: 'atestado-adulterado.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedAtt), 'utf-8'),
  })
  await expect(section.getByTestId('compliance-attestation-verify-result')).toContainText('Atestado adulterado ou inválido (WebCrypto FALHA)')

  // 6) Viewport 320px sem overflow horizontal
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})


test('livro-razão vivo de custódia (HIAL) e extensão incremental offline na cadeia', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })
  const getApi = (path: string) =>
    page.request.get(path, { headers: { Origin: origin } })

  // 1) Estado limpo + sem consentimento => 403
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})
  expect((await getApi('/api/personal/evidence/custody-ledger')).status()).toBe(403)

  // 2) Consentimento + dados sintéticos com sentinelas PII
  const aliasSentinel = 'SENTINELA_HIAL_E2E_APELIDO_8101'
  const narrativeSentinel = 'SENTINELA_HIAL_E2E_NARRATIVA_8102'
  const entryId = '88888888-8888-4888-8888-888888888801'
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: '1.0.0', accepted: true })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)
  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryId,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  const liveLedgerResp = await getApi('/api/personal/evidence/custody-ledger')
  expect(liveLedgerResp.status()).toBe(200)
  const liveLedgerJson = await liveLedgerResp.json()
  expect(liveLedgerJson.schema).toBe('hirs-ultra.analysis.custody-ledger/v1')
  expect(liveLedgerJson.summary.total_artifacts).toBe(4)
  expect(liveLedgerJson.summary.all_artifacts_valid).toBe(true)
  expect(JSON.stringify(liveLedgerJson)).not.toContain(aliasSentinel)
  expect(JSON.stringify(liveLedgerJson)).not.toContain(narrativeSentinel)

  const attResp = await getApi('/api/personal/evidence/compliance-attestation')
  expect(attResp.status()).toBe(200)
  const liveAttJson = await attResp.json()

  // 3) Interface #cadeia-custodia exibe livro-razão vivo (4 entradas) e verifica via WebCrypto
  await page.evaluate(() => { location.hash = '#analise?secao=cadeia-custodia' })
  const section = page.locator('#cadeia-custodia')
  const liveCard = section.getByTestId('live-custody-ledger-card')
  await expect(liveCard).toBeVisible()
  await expect(liveCard.getByTestId('live-custody-total')).toContainText('4 / 4 válidos')
  await expect(liveCard.getByTestId('live-custody-sha256')).toContainText(/[0-9a-f]{64}/)
  await expect(liveCard.getByTestId('live-custody-table').locator('tbody tr')).toHaveCount(4)

  await liveCard.getByRole('button', { name: 'Verificar livro-razão vivo (WebCrypto)' }).click()
  await expect(liveCard.getByTestId('live-custody-verify-result')).toContainText('Livro-razão vivo íntegro (WebCrypto OK)')

  // 4) Exportação JSON e HTML do livro-razão vivo (zero PII, zero <script>)
  const [jsonDl] = await Promise.all([
    page.waitForEvent('download'),
    liveCard.getByRole('button', { name: 'Exportar livro-razão vivo (JSON)' }).click(),
  ])
  let exportedLedgerText = ''
  for await (const chunk of (await jsonDl.createReadStream())!) exportedLedgerText += chunk.toString('utf-8')
  const exportedLedger = JSON.parse(exportedLedgerText)
  expect(exportedLedger.summary.total_artifacts).toBe(4)
  expect(exportedLedgerText).not.toContain(aliasSentinel)
  expect(exportedLedgerText).not.toContain(narrativeSentinel)

  const [htmlDl] = await Promise.all([
    page.waitForEvent('download'),
    liveCard.getByRole('button', { name: 'Exportar relatório vivo (HTML)' }).click(),
  ])
  let exportedHtml = ''
  for await (const chunk of (await htmlDl.createReadStream())!) exportedHtml += chunk.toString('utf-8')
  expect(exportedHtml).toContain('<!DOCTYPE html>')
  expect(exportedHtml.toLowerCase()).not.toContain('<script')
  expect(exportedHtml).not.toContain(aliasSentinel)
  expect(exportedHtml).not.toContain(narrativeSentinel)

  // 5) Extensão incremental offline: anexa o atestado HIAT ao livro-razão vivo (4 -> 5 entradas)
  const appendCard = section.getByTestId('custody-append-card')
  await appendCard.getByTestId('custody-append-base-input').setInputFiles({
    name: 'hirs-livro-razao-vivo.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedLedgerText, 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-artifacts-input').setInputFiles({
    name: 'extra-atestado-hiat.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(liveAttJson), 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-btn').click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('5')
  await expect(section.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(5)

  // Rejeita livro-razão base adulterado
  const tamperedBase = JSON.parse(exportedLedgerText)
  tamperedBase.entries[0].artifact_label = 'adulterado.json'
  await appendCard.getByTestId('custody-append-base-input').setInputFiles({
    name: 'base-adulterada.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedBase), 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-btn').click()
  await expect(appendCard.getByTestId('custody-append-error')).toContainText('falhou na verificação WebCrypto')

  // 6) 320px sem overflow horizontal
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})


test('anexação unificada da cadeia de custódia (HIUA) preserva cadeia estendida ao usar controles HIAG, rejeita adulteração e respeita 320px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })
  const getApi = (path: string) =>
    page.request.get(path, { headers: { Origin: origin } })

  // 1) Estado limpo + consentimento + dados sintéticos com sentinelas PII
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})
  const aliasSentinel = 'SENTINELA_HIUA_E2E_APELIDO_8201'
  const narrativeSentinel = 'SENTINELA_HIUA_E2E_NARRATIVA_8202'
  const entryId = '88888888-8888-4888-8888-888888888802'
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: '1.0.0', accepted: true })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)
  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryId,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  const liveLedgerResp = await getApi('/api/personal/evidence/custody-ledger')
  expect(liveLedgerResp.status()).toBe(200)
  const liveLedgerText = await liveLedgerResp.text()
  const attResp = await getApi('/api/personal/evidence/compliance-attestation')
  expect(attResp.status()).toBe(200)
  const liveAttText = await attResp.text()
  const manifestResp = await getApi('/api/personal/evidence/archival-dossier-manifest')
  expect(manifestResp.status()).toBe(200)
  const manifestText = await manifestResp.text()

  await page.evaluate(() => { location.hash = '#analise?secao=cadeia-custodia' })
  const section = page.locator('#cadeia-custodia')
  await expect(section).toBeVisible()
  await expect(section.getByTestId('custody-unified-append-note')).toContainText('Anexação unificada (HIUA)')

  type ChainRow = { label: string; canonical: string; prev: string; entry: string }
  const readChain = async (): Promise<ChainRow[]> => {
    const rows = section.getByTestId('custody-ledger-table').locator('tbody tr')
    const count = await rows.count()
    const out: ChainRow[] = []
    for (let i = 0; i < count; i += 1) {
      const cells = rows.nth(i).locator('td')
      out.push({
        label: (await cells.nth(1).innerText()).trim(),
        canonical: (await cells.nth(4).innerText()).trim(),
        prev: (await cells.nth(5).innerText()).trim(),
        entry: (await cells.nth(6).innerText()).trim(),
      })
    }
    return out
  }
  const expectPrefixPreserved = (before: ChainRow[], after: ChainRow[]) => {
    expect(after.length).toBeGreaterThan(before.length)
    for (let i = 0; i < before.length; i += 1) {
      expect(after[i]).toEqual(before[i])
    }
    for (let i = 1; i < after.length; i += 1) {
      expect(after[i].prev).toBe(after[i - 1].entry)
    }
    expect(after[0].prev).toBe('0'.repeat(64))
  }
  const downloadLedgerText = async () => {
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      section.getByRole('button', { name: 'Exportar cadeia de custódia (JSON)', exact: true }).click(),
    ])
    let text = ''
    for await (const chunk of (await dl.createReadStream())!) text += chunk.toString('utf-8')
    return text
  }

  // 2) Extensão incremental (HIAL): livro-razão vivo (4) + atestado HIAT => 5 entradas
  const appendCard = section.getByTestId('custody-append-card')
  await appendCard.getByTestId('custody-append-base-input').setInputFiles({
    name: 'hirs-livro-razao-vivo.json',
    mimeType: 'application/json',
    buffer: Buffer.from(liveLedgerText, 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-artifacts-input').setInputFiles({
    name: 'extra-atestado-hiat.json',
    mimeType: 'application/json',
    buffer: Buffer.from(liveAttText, 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-btn').click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('5')
  const extendedChain = await readChain()
  expect(extendedChain).toHaveLength(5)
  const extendedLedgerSha = (await section.getByTestId('custody-ledger-sha256').innerText()).trim()

  // 3) Controle HIAG "Adicionar pacote atual à cadeia" anexa à cadeia em tela (5 -> 6)
  await section.getByRole('button', { name: 'Adicionar pacote atual à cadeia', exact: true }).click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('6')
  await expect(section.getByRole('status').filter({ hasText: 'anexado à cadeia de custódia em tela (HIUA)' })).toBeVisible()
  const afterBundleChain = await readChain()
  expect(afterBundleChain).toHaveLength(6)
  expectPrefixPreserved(extendedChain, afterBundleChain)
  expect((await section.getByTestId('custody-ledger-sha256').innerText()).trim()).not.toBe(extendedLedgerSha)

  // 4) Controle HIAG de upload local anexa à cadeia em tela (6 -> 7)
  const multiInput = section.getByLabel('Adicionar snapshots JSON à cadeia de custódia local')
  await multiInput.setInputFiles({
    name: 'manifesto-hiae-sintetico-hiua.json',
    mimeType: 'application/json',
    buffer: Buffer.from(manifestText, 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('7')
  const afterUploadChain = await readChain()
  expect(afterUploadChain).toHaveLength(7)
  expectPrefixPreserved(afterBundleChain, afterUploadChain)
  expect(afterUploadChain[6].label).toBe('manifesto-hiae-sintetico-hiua.json')

  // 5) Exportação da cadeia unificada: contrato custody-ledger/v1, continuidade e zero PII
  const unifiedText = await downloadLedgerText()
  const unifiedLedger = JSON.parse(unifiedText)
  expect(unifiedLedger.schema).toBe('hirs-ultra.analysis.custody-ledger/v1')
  expect(unifiedLedger.version).toBe(1)
  expect(unifiedLedger.summary.total_artifacts).toBe(7)
  expect(unifiedLedger.entries.map((e: { entry_sha256: string }) => e.entry_sha256)).toEqual(afterUploadChain.map((r) => r.entry))
  expect(unifiedLedger.entries.map((e: { prev_entry_sha256: string }) => e.prev_entry_sha256)).toEqual(afterUploadChain.map((r) => r.prev))
  expect(unifiedText).not.toContain(aliasSentinel)
  expect(unifiedText).not.toContain(narrativeSentinel)
  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel)

  // 6) Verificação WebCrypto da cadeia unificada exportada: válida
  const verifyInput = section.getByLabel('Selecionar arquivo JSON de livro-razão de custódia para verificação local')
  await verifyInput.setInputFiles({
    name: 'cadeia-hiua-valida.json',
    mimeType: 'application/json',
    buffer: Buffer.from(unifiedText, 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-verify-result')).toContainText('Livro-razão íntegro (WebCrypto OK)')

  // 7) Rejeição de adulteração: livro-razão unificado adulterado é sinalizado pelo verificador
  const tamperedUnified = JSON.parse(unifiedText)
  tamperedUnified.entries[5].prev_entry_sha256 = 'f'.repeat(64)
  await verifyInput.setInputFiles({
    name: 'cadeia-hiua-adulterada.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedUnified), 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-verify-result')).toContainText('Livro-razão adulterado ou inválido (WebCrypto FALHA)')

  // Rejeição de adulteração na extensão incremental: base adulterada bloqueia e não altera a cadeia em tela
  const tamperedBase = JSON.parse(unifiedText)
  tamperedBase.entries[0].artifact_label = 'adulterado-hiua.json'
  await appendCard.getByTestId('custody-append-base-input').setInputFiles({
    name: 'base-adulterada-hiua.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedBase), 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-artifacts-input').setInputFiles({
    name: 'extra-atestado-hiat.json',
    mimeType: 'application/json',
    buffer: Buffer.from(liveAttText, 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-btn').click()
  await expect(appendCard.getByTestId('custody-append-error')).toContainText('falhou na verificação WebCrypto')
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('7')
  expect(await readChain()).toEqual(afterUploadChain)

  // 8) "Iniciar nova cadeia" descarta a cadeia em tela; o próximo controle HIAG forma nova gênesis
  await section.getByTestId('custody-start-new-chain-btn').click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveCount(0)
  await expect(section.getByRole('status').filter({ hasText: 'Nova cadeia de custódia iniciada (HIUA)' })).toBeVisible()
  await section.getByRole('button', { name: 'Adicionar pacote atual à cadeia', exact: true }).click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('1')
  const freshChain = await readChain()
  expect(freshChain).toHaveLength(1)
  expect(freshChain[0].prev).toBe('0'.repeat(64))

  // 9) 320px sem overflow horizontal
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})
