import { expect, test } from './helpers'

test('pacote arquivavel imprimivel e manifesto SHA-256 verificavel offline (HIAE)', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const post = (url: string, data: unknown) =>
    page.request.post(url, { data, headers: { Origin: baseURL! } })

  // 1) Pré-consentimento => 403 Forbidden (garantindo estado limpo com revogação prévia)
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/archival-dossier-manifest')).status()).toBe(403)

  // 2) Ativa consentimento com sentinelas de PII e cria registro + vínculo
  const aliasSentinel = 'SENTINELA_HIAE_E2E_APELIDO_6162'
  const narrativeSentinel = 'SENTINELA_HIAE_E2E_NARRATIVA_7172'
  const entryId = '88888888-8888-4888-8888-888888888888'
  expect((await post('/api/personal/profile', {
    alias: aliasSentinel,
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)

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

  // 3) Valida API HIAE (14 domínios, 12 tabelas, 4 component digests, manifest_sha256 determinístico, zero PII)
  const res1 = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(res1.status()).toBe(200)
  const m1 = await res1.json()
  const res2 = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(res2.status()).toBe(200)
  const m2 = await res2.json()

  expect(m1.schema).toBe('hirs-ultra.evidence.archival-dossier-manifest/v1')
  expect(m1.total_domains).toBe(14)
  expect(m1.total_tables).toBe(12)
  expect(m1.component_digests).toHaveLength(4)
  expect(m1.manifest_sha256).toHaveLength(64)
  expect(m1.manifest_sha256).toBe(m2.manifest_sha256)
  expect(m1.privacy_guarantees.personal_entries_narrative_read).toBe(false)
  expect(m1.privacy_guarantees.personal_profile_alias_read).toBe(false)
  const apiText = JSON.stringify(m1)
  expect(apiText).not.toContain(aliasSentinel)
  expect(apiText).not.toContain(narrativeSentinel)

  // 4) Renderização em #analise?secao=pacote-arquivavel
  await page.goto('/?hiae=1#analise?secao=pacote-arquivavel')
  const section = page.locator('#pacote-arquivavel')
  await expect(section).toBeVisible()
  await expect(section.getByTestId('archival-kpi-domains')).toHaveText('14')
  await expect(section.getByTestId('archival-kpi-tables')).toHaveText('12')
  await expect(section.getByTestId('archival-kpi-components')).toHaveText('4')
  await expect(section.getByTestId('archival-manifest-sha256')).toHaveText(m1.manifest_sha256)
  await expect(section.getByTestId('archival-component-digests-table')).toContainText('consolidated_dossier_master')
  await expect(section.getByTestId('archival-component-digests-table')).toContainText('hiac_atlas_coverage')

  // 5) Download do pacote arquivável JSON + relatório imprimível offline HTML
  const jsonDownloadPromise = page.waitForEvent('download')
  await section.getByRole('button', { name: 'Exportar pacote arquivável (JSON + manifesto SHA-256)', exact: true }).click()
  const jsonDownload = await jsonDownloadPromise
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-pacote-arquivavel-.*\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonRaw = ''
  if (jsonStream) {
    for await (const chunk of jsonStream) jsonRaw += chunk.toString('utf8')
  }
  const bundle = JSON.parse(jsonRaw)
  expect(bundle.schema).toBe('hirs-ultra.analysis.archival-dossier-bundle/v1')
  expect(bundle.manifest.manifest_sha256).toBe(m1.manifest_sha256)
  expect(bundle.manifest.domains).toHaveLength(14)
  expect(jsonRaw).not.toContain(aliasSentinel)
  expect(jsonRaw).not.toContain(narrativeSentinel)

  const htmlDownloadPromise = page.waitForEvent('download')
  await section.getByRole('button', { name: 'Exportar relatório imprimível offline (HTML)', exact: true }).click()
  const htmlDownload = await htmlDownloadPromise
  expect(htmlDownload.suggestedFilename()).toMatch(/^hirs-relatorio-arquivavel-.*\.html$/)
  const htmlStream = await htmlDownload.createReadStream()
  let htmlRaw = ''
  if (htmlStream) {
    for await (const chunk of htmlStream) htmlRaw += chunk.toString('utf8')
  }
  expect(htmlRaw.startsWith('<!DOCTYPE html>')).toBe(true)
  expect(htmlRaw).toContain(m1.manifest_sha256)
  expect(htmlRaw).toContain('cobertura-atlas-dominios')
  expect(htmlRaw.toLowerCase()).not.toContain('<script')
  expect(htmlRaw.toLowerCase()).not.toContain('http://')
  expect(htmlRaw.toLowerCase()).not.toContain('https://')
  expect(htmlRaw).not.toContain(aliasSentinel)
  expect(htmlRaw).not.toContain(narrativeSentinel)

  // 6) Validação mobile 320px sob DejaVu Sans (sem overflow horizontal)
  await page.setViewportSize({ width: 320, height: 640 })
  const overflow = await page.evaluate(() => {
    const prev = document.documentElement.style.fontFamily
    const controls = Array.from(document.querySelectorAll<HTMLElement>('button, input, select, textarea'))
    const prevControls = controls.map((el) => el.style.fontFamily)
    document.documentElement.style.fontFamily = '"DejaVu Sans", sans-serif'
    controls.forEach((el) => { el.style.fontFamily = '"DejaVu Sans", sans-serif' })
    const diff = document.documentElement.scrollWidth - document.documentElement.clientWidth
    document.documentElement.style.fontFamily = prev
    controls.forEach((el, idx) => { el.style.fontFamily = prevControls[idx] })
    return diff
  })
  expect(overflow).toBeLessThanOrEqual(0)

  // 7) Pós-revogação => 403 Forbidden
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect((await page.request.get('/api/personal/evidence/archival-dossier-manifest')).status()).toBe(403)
  expect(errors).toEqual([])
})


test('comparador descritivo de snapshots locais (HIDE) verifica SHA-256 no navegador, exibe deltas e exporta JSON/HTML sem PII', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })
  const post = async (path: string, body: unknown) =>
    page.request.post(path, {
      data: body,
      headers: { Origin: new URL(page.url()).origin },
    })

  // 1) Garante estado limpo sem dados prévios e sem consentimento ativo
  await page.request.delete('/api/data', { headers: { Origin: new URL(page.url()).origin } })
  await post('/api/personal/revoke', {})

  const aliasSentinel = 'SENTINELA_HIDE_E2E_APELIDO_7172'
  const narrativeSentinelA = 'SENTINELA_HIDE_E2E_NARRATIVA_A_8182'
  const narrativeSentinelB = 'SENTINELA_HIDE_E2E_NARRATIVA_B_9192'
  const entryA = '33333333-3333-4333-8333-333333333331'
  const entryB = '33333333-3333-4333-8333-333333333332'

  // 2) Ativa consentimento com sentinelas PII e cria registro inicial (Snapshot A)
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: '1.0.0', accepted: true })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: entryA,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinelA,
  })).status()).toBe(200)

  const snapARes = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(snapARes.status()).toBe(200)
  const snapshotA = await snapARes.json()
  expect(snapshotA.schema).toBe('hirs-ultra.evidence.archival-dossier-manifest/v1')
  expect(JSON.stringify(snapshotA)).not.toContain(aliasSentinel)
  expect(JSON.stringify(snapshotA)).not.toContain(narrativeSentinelA)

  // 3) Muta estado sintético adicionando segundo registro pessoal e vínculo de evidência
  expect((await post('/api/personal/entries', {
    id: entryB,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinelB,
  })).status()).toBe(200)
  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryB,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  // 4) Navega para #analise?secao=comparador-snapshots
  // Navegação só por hash: evita substituir o documento com /api/personal/hmaa ainda em voo
  // (no WebKit, o cancelamento nessa troca vira pageerror "due to access control checks").
  await page.evaluate(() => { location.hash = '#analise?secao=comparador-snapshots' })
  const section = page.locator('#comparador-snapshots')
  await expect(section).toBeVisible()
  await expect(section).toContainText('Comparador descritivo de snapshots locais (HIDE)')

  // Carrega Snapshot A via input file e usa dossiê atual como Snapshot B
  await section.locator('#snapshot-diff-input-a').setInputFiles({
    name: 'snapshot-a-hiae.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(snapshotA, null, 2), 'utf-8'),
  })
  await section.getByRole('button', { name: 'Usar dossiê atual como Snapshot B', exact: true }).click()

  // Valida integridade SHA-256 verificada para A e B e deltas não nulos
  await expect(section.getByTestId('snapshot-diff-kpi-integrity')).toHaveText('A válido · B válido')
  const changedCountText = await section.getByTestId('snapshot-diff-kpi-changed').innerText()
  expect(Number(changedCountText)).toBeGreaterThan(0)
  await expect(section.getByTestId('snapshot-diff-tables-table')).toContainText('personal_entries')
  await expect(section.getByTestId('snapshot-diff-tables-table')).toContainText('evidence_links')
  await expect(section.getByTestId('snapshot-diff-tables-table')).toContainText('+1')
  await expect(section.getByTestId('snapshot-diff-components-table')).toContainText('consolidated_dossier_master')

  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinelA)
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
