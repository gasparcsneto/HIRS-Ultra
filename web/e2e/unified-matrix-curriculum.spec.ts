import { expect, test } from './helpers'

async function readDownload(download: import('@playwright/test').Download): Promise<string> {
  let text = ''
  for await (const chunk of (await download.createReadStream())!) text += chunk.toString('utf8')
  return text
}

test('Lote Accelerated 12: verificação offline WebCrypto de curriculum-matrix/v1 na auditoria de catálogos (paridade CLI Python ↔ navegador)', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const post = (url: string, data: unknown) => page.request.post(url, { data, headers: { Origin: baseURL! } })

  await page.request.delete('/api/data', { headers: { Origin: baseURL! } })
  await post('/api/personal/revoke', {})
  const aliasSentinel = 'SENTINELA_LOTE12_APELIDO_5151'
  const narrativeSentinel = 'SENTINELA_LOTE12_NARRATIVA_6161'
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: '99999999-9999-4999-8999-999999999912',
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)

  const { mkdtempSync, readFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync, spawnSync } = await import('node:child_process')
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote12-'))
  try {
    const curriculumPath = join(tmpDir, 'curriculum-matrix.json')
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_curriculum_matrix.py'), '--output-json', curriculumPath])
    const bytes = readFileSync(curriculumPath)
    const matrix = JSON.parse(bytes.toString('utf8'))
    expect(matrix.schema).toBe('hirs-ultra.catalog.curriculum-matrix/v1')

    // Paridade: a CLI --verify aceita a matriz e confirma correspondência com os catálogos atuais
    const cli = spawnSync('python3', [join(repoRoot, 'scripts', 'build_curriculum_matrix.py'), '--verify', curriculumPath, '--expect-current-catalogs'], { encoding: 'utf8' })
    expect(cli.status).toBe(0)
    const cliResult = JSON.parse(cli.stdout)
    expect(cliResult.valid).toBe(true)
    expect(cliResult.recomputed_matrix_sha256).toBe(matrix.matrix_sha256)

    await page.goto('/#analise?secao=auditoria-catalogos')
    const section = page.locator('#auditoria-catalogos')
    await expect(section).toBeVisible()
    const fileInput = section.getByTestId('catalog-audit-file-input')
    await fileInput.setInputFiles({ name: 'curriculum-matrix.json', mimeType: 'application/json', buffer: bytes })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
    await expect(section.getByTestId('catalog-audit-sha256')).toHaveText(matrix.matrix_sha256)
    await expect(section.getByTestId('catalog-audit-result')).toContainText('hirs-ultra.catalog.curriculum-matrix/v1')
    const details = section.getByTestId('catalog-curriculum-matrix-details')
    await expect(details).toBeVisible()
    await expect(details.getByTestId('catalog-curriculum-entries-total')).toHaveText(String(matrix.summary.entries_total))
    await expect(details).toContainText('Referências não encontradas')

    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      section.getByTestId('catalog-audit-export-csv-btn').click(),
    ])
    const csv = await readDownload(csvDownload)
    expect(csv).toContain('curriculum_matrix')
    expect(csv).toContain(matrix.matrix_sha256)

    // Adulteração detectada pelo digest
    const tampered = { ...matrix, summary: { ...matrix.summary, entries_total: matrix.summary.entries_total + 1 } }
    await fileInput.setInputFiles({ name: 'curriculum-adulterado.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tampered), 'utf8') })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('FALHA')
    const tamperedPath = join(tmpDir, 'curriculum-adulterado.json')
    const { writeFileSync } = await import('node:fs')
    writeFileSync(tamperedPath, JSON.stringify(tampered))
    const cliTampered = spawnSync('python3', [join(repoRoot, 'scripts', 'build_curriculum_matrix.py'), '--verify', tamperedPath], { encoding: 'utf8' })
    expect(cliTampered.status).toBe(1)

    // Retrocompatibilidade: o resumo unificado continua verificado como antes
    const unifiedPath = join(tmpDir, 'unified-matrix-summary.json')
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--json-out', unifiedPath])
    const unifiedBytes = readFileSync(unifiedPath)
    await fileInput.setInputFiles({ name: 'unified-matrix-summary.json', mimeType: 'application/json', buffer: unifiedBytes })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
    await expect(section.getByTestId('catalog-audit-sha256')).toHaveText(JSON.parse(unifiedBytes.toString('utf8')).summary_sha256)
    await expect(section.getByTestId('catalog-curriculum-matrix-details')).toHaveCount(0)

    const text = await section.innerText()
    expect(text).not.toContain(aliasSentinel)
    expect(text).not.toContain(narrativeSentinel)

    await page.setViewportSize({ width: 320, height: 800 })
    await fileInput.setInputFiles({ name: 'curriculum-matrix.json', mimeType: 'application/json', buffer: bytes })
    await expect(section.getByTestId('catalog-curriculum-matrix-details')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )
    expect(errors).toEqual([])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
