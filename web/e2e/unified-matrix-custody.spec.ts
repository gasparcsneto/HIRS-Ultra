import { expect, test } from './helpers'

async function readDownload(download: import('@playwright/test').Download): Promise<string> {
  let text = ''
  for await (const chunk of (await download.createReadStream())!) text += chunk.toString('utf8')
  return text
}

test('Lote Accelerated 13: resumo unified-matrix-summary/v2 com matriz de currículo na auditoria de catálogos e no explorador (paridade CLI Python ↔ navegador)', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const post = (url: string, data: unknown) => page.request.post(url, { data, headers: { Origin: baseURL! } })

  await page.request.delete('/api/data', { headers: { Origin: baseURL! } })
  await post('/api/personal/revoke', {})
  const aliasSentinel = 'SENTINELA_LOTE13_APELIDO_7171'
  const narrativeSentinel = 'SENTINELA_LOTE13_NARRATIVA_8181'
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: '99999999-9999-4999-8999-999999999913',
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)

  const { mkdtempSync, readFileSync, rmSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync, spawnSync } = await import('node:child_process')
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote13-'))
  try {
    const v1Path = join(tmpDir, 'unified-v1.json')
    const v2Path = join(tmpDir, 'unified-v2.json')
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--json-out', v1Path])
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--include-curriculum', '--json-out', v2Path])
    const v1Bytes = readFileSync(v1Path)
    const v2Bytes = readFileSync(v2Path)
    const v1 = JSON.parse(v1Bytes.toString('utf8'))
    const v2 = JSON.parse(v2Bytes.toString('utf8'))
    expect(v1.schema).toBe('hirs-ultra.catalog.unified-matrix-summary/v1')
    expect(v1.matrices).toHaveLength(3)
    expect(v2.schema).toBe('hirs-ultra.catalog.unified-matrix-summary/v2')
    expect(v2.matrices).toHaveLength(4)

    const cliV2 = spawnSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--verify', v2Path], { encoding: 'utf8' })
    expect(cliV2.status).toBe(0)
    expect(JSON.parse(cliV2.stdout).recomputed_summary_sha256).toBe(v2.summary_sha256)

    await page.goto('/#analise?secao=auditoria-catalogos')
    const section = page.locator('#auditoria-catalogos')
    await expect(section).toBeVisible()
    const fileInput = section.getByTestId('catalog-audit-file-input')

    // v2: digest igual ao da CLI e componente de currículo exibido
    await fileInput.setInputFiles({ name: 'unified-v2.json', mimeType: 'application/json', buffer: v2Bytes })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
    await expect(section.getByTestId('catalog-audit-sha256')).toHaveText(v2.summary_sha256)
    const details = section.getByTestId('catalog-unified-matrix-details')
    await expect(details.getByRole('heading')).toContainText('unified-matrix-summary/v2')
    await expect(details.locator('tbody tr')).toHaveCount(4)
    await expect(details).toContainText('curriculum_questionnaire_curation')
    await expect(details).toContainText('não declarado')
    const counts = details.getByTestId('catalog-unified-matrix-v2-curriculum-counts')
    await expect(counts).toBeVisible()
    await expect(counts).toContainText(String(v2.summary.curriculum_matrix_counts.entries_total))

    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      section.getByTestId('catalog-audit-export-csv-btn').click(),
    ])
    const csv = await readDownload(csvDownload)
    expect(csv).toContain('curriculum_matrix_counts')
    expect(csv).toContain(v2.matrices[3].matrix_sha256)

    // v2 adulterado
    const tampered = { ...v2, summary: { ...v2.summary, matrices_total: 9 } }
    const tamperedPath = join(tmpDir, 'unified-v2-adulterado.json')
    writeFileSync(tamperedPath, JSON.stringify(tampered))
    await fileInput.setInputFiles({ name: 'unified-v2-adulterado.json', mimeType: 'application/json', buffer: readFileSync(tamperedPath) })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('FALHA')
    expect(spawnSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--verify', tamperedPath], { encoding: 'utf8' }).status).toBe(1)

    // Retrocompatibilidade: v1 continua verificado e sem o bloco de contagens do v2
    await fileInput.setInputFiles({ name: 'unified-v1.json', mimeType: 'application/json', buffer: v1Bytes })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
    await expect(section.getByTestId('catalog-audit-sha256')).toHaveText(v1.summary_sha256)
    await expect(details.getByRole('heading')).toContainText('unified-matrix-summary/v1')
    await expect(details.locator('tbody tr')).toHaveCount(3)
    await expect(details.getByTestId('catalog-unified-matrix-v2-curriculum-counts')).toHaveCount(0)

    let text = await section.innerText()
    expect(text).not.toContain(aliasSentinel)
    expect(text).not.toContain(narrativeSentinel)

    // Explorador #matriz-unificada
    await page.goto('/#matriz-unificada')
    const panel = page.getByTestId('unified-matrix-curriculum-component')
    await expect(panel).toBeVisible()
    await expect(panel.getByTestId('unified-matrix-curriculum-entries')).toHaveText('7')
    await expect(panel).toContainText('unified-matrix-summary/v2')
    text = await page.locator('body').innerText()
    expect(text).not.toContain(aliasSentinel)
    expect(text).not.toContain(narrativeSentinel)

    await page.setViewportSize({ width: 320, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )
    await page.goto('/#analise?secao=auditoria-catalogos')
    await fileInput.setInputFiles({ name: 'unified-v2.json', mimeType: 'application/json', buffer: v2Bytes })
    await expect(details.getByTestId('catalog-unified-matrix-v2-curriculum-counts')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )
    expect(errors).toEqual([])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('Lote Accelerated 13: resumo unificado e matriz de currículo como tipos de artefato da cadeia de custódia (HIAG), com paridade CLI e livros-razão anteriores verificáveis', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })
  const origin = new URL(page.url()).origin
  const post = async (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })

  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})
  const aliasSentinel = 'SENTINELA_LOTE13_CUSTODIA_APELIDO_9191'
  const narrativeSentinel = 'SENTINELA_LOTE13_CUSTODIA_NARRATIVA_9292'
  const entryId = '99999999-9999-4999-8999-999999999914'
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

  const { mkdtempSync, readFileSync, rmSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync, spawnSync } = await import('node:child_process')
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote13-custodia-'))
  try {
    const v1Path = join(tmpDir, 'unified-v1.json')
    const v2Path = join(tmpDir, 'unified-v2.json')
    const curriculumPath = join(tmpDir, 'curriculum-matrix.json')
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--json-out', v1Path])
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--include-curriculum', '--json-out', v2Path])
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_curriculum_matrix.py'), '--output-json', curriculumPath])
    const v1Bytes = readFileSync(v1Path)
    const v2Bytes = readFileSync(v2Path)
    const curriculumBytes = readFileSync(curriculumPath)

    // Livro-razão anterior (sem matrizes) gerado pela CLI, para conferir retrocompatibilidade
    const manifestRes = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
    expect(manifestRes.status()).toBe(200)
    const manifestPayload = await manifestRes.json()
    const manifestPath = join(tmpDir, 'manifesto-hiae.json')
    writeFileSync(manifestPath, JSON.stringify(manifestPayload))
    const legacyLedgerPath = join(tmpDir, 'livro-razao-anterior.json')
    const legacy = spawnSync('python3', [join(repoRoot, 'scripts', 'verify_consolidated_dossier.py'), '--batch-audit', manifestPath, '--json'], { encoding: 'utf8' })
    expect(legacy.status).toBe(0)
    writeFileSync(legacyLedgerPath, legacy.stdout)

    await page.evaluate(() => { location.hash = '#analise?secao=cadeia-custodia' })
    const section = page.locator('#cadeia-custodia')
    await expect(section).toBeVisible()

    const multiInput = section.getByLabel('Adicionar snapshots JSON à cadeia de custódia local')
    await multiInput.setInputFiles([
      { name: 'unified-v1.json', mimeType: 'application/json', buffer: v1Bytes },
      { name: 'unified-v2.json', mimeType: 'application/json', buffer: v2Bytes },
      { name: 'curriculum-matrix.json', mimeType: 'application/json', buffer: curriculumBytes },
    ])
    await expect(section.getByTestId('custody-ledger-total')).toHaveText('3')
    const table = section.getByTestId('custody-ledger-table')
    await expect(table.locator('tbody tr')).toHaveCount(3)
    // A tabela exibe o esquema detectado; o tipo de artefato é conferido pelo filtro e pelo JSON exportado.
    await expect(table).toContainText('hirs-ultra.catalog.unified-matrix-summary/v1')
    await expect(table).toContainText('hirs-ultra.catalog.unified-matrix-summary/v2')
    await expect(table).toContainText('hirs-ultra.catalog.curriculum-matrix/v1')

    await section.getByTestId('custody-filter-kind').selectOption('curriculum_matrix')
    await expect(table.locator('tbody tr')).toHaveCount(1)
    await section.getByTestId('custody-filter-kind').selectOption('unified_matrix_summary')
    await expect(table.locator('tbody tr')).toHaveCount(2)
    await section.getByTestId('custody-filter-kind').selectOption('todos')
    await expect(table.locator('tbody tr')).toHaveCount(3)

    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      section.getByRole('button', { name: 'Exportar cadeia de custódia (JSON)', exact: true }).click(),
    ])
    const exportedText = await readDownload(jsonDownload)
    const exported = JSON.parse(exportedText)
    expect(exported.summary.valid_artifacts).toBe(3)
    expect(exported.entries.map((e: { artifact_kind: string }) => e.artifact_kind).sort()).toEqual(['curriculum_matrix', 'unified_matrix_summary', 'unified_matrix_summary'])
    expect(exportedText).not.toContain(aliasSentinel)
    expect(exportedText).not.toContain(narrativeSentinel)
    const browserLedgerPath = join(tmpDir, 'livro-razao-navegador.json')
    writeFileSync(browserLedgerPath, exportedText)
    const cliVerify = spawnSync('python3', [join(repoRoot, 'scripts', 'verify_consolidated_dossier.py'), '--verify-ledger', browserLedgerPath, '--json'], { encoding: 'utf8' })
    expect(cliVerify.status).toBe(0)
    expect(JSON.parse(cliVerify.stdout).ledger_valid).toBe(true)

    // Paridade: a CLI monta a mesma cadeia a partir dos mesmos arquivos
    const cliLedger = spawnSync('python3', [join(repoRoot, 'scripts', 'verify_consolidated_dossier.py'), '--batch-audit', v1Path, v2Path, curriculumPath, '--json'], { encoding: 'utf8' })
    expect(cliLedger.status).toBe(0)
    const cliLedgerJson = JSON.parse(cliLedger.stdout)
    expect(cliLedgerJson.ledger_sha256).toBe(exported.ledger_sha256)
    expect(cliLedgerJson.entries.map((e: { entry_sha256: string }) => e.entry_sha256)).toEqual(
      exported.entries.map((e: { entry_sha256: string }) => e.entry_sha256),
    )

    // Livro-razão anterior continua verificável no navegador
    const verifyInput = section.getByLabel('Selecionar arquivo JSON de livro-razão de custódia para verificação local')
    await verifyInput.setInputFiles({ name: 'livro-razao-anterior.json', mimeType: 'application/json', buffer: readFileSync(legacyLedgerPath) })
    await expect(section.getByTestId('custody-ledger-verify-result')).toContainText('Livro-razão íntegro (WebCrypto OK)')

    // Matriz adulterada: registrada como inválida
    await section.getByRole('button', { name: 'Limpar cadeia de custódia', exact: true }).click()
    await expect(section.getByTestId('custody-ledger-total')).toHaveCount(0)
    const curriculum = JSON.parse(curriculumBytes.toString('utf8'))
    const tampered = { ...curriculum, summary: { ...curriculum.summary, entries_total: curriculum.summary.entries_total + 1 } }
    await multiInput.setInputFiles({ name: 'curriculum-adulterada.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tampered), 'utf8') })
    await expect(section.getByTestId('custody-ledger-total')).toHaveText('1')
    await expect(table).toContainText('hirs-ultra.catalog.curriculum-matrix/v1')
    const [badDownload] = await Promise.all([
      page.waitForEvent('download'),
      section.getByRole('button', { name: 'Exportar cadeia de custódia (JSON)', exact: true }).click(),
    ])
    const badLedger = JSON.parse(await readDownload(badDownload))
    expect(badLedger.entries[0].valid).toBe(false)
    expect(badLedger.entries[0].artifact_kind).toBe('curriculum_matrix')
    expect(badLedger.summary.invalid_artifacts).toBe(1)

    const sectionText = await section.innerText()
    expect(sectionText).not.toContain(aliasSentinel)
    expect(sectionText).not.toContain(narrativeSentinel)

    await page.setViewportSize({ width: 320, height: 640 })
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
    expect((await post('/api/personal/revoke', {})).status()).toBe(204)
    expect(errors).toEqual([])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
