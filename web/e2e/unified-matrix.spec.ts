import { expect, test } from './helpers'

test('Lote Accelerated 10: explorador da Matriz Unificada de Catálogos (#matriz-unificada), filtros, exportações e 320 px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/#painel')
  const shortcut = page.locator('main a[href="#matriz-unificada"]').first()
  await expect(shortcut).toBeVisible()
  // O atalho aparece antes do fim do carregamento do painel, que desloca o conteúdo abaixo.
  await expect(page.getByRole('status').filter({ hasText: 'Carregando a investigação…' })).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'Consultando vínculos no Atlas…' })).toHaveCount(0)
  await shortcut.click()

  await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
  await expect(page.getByTestId('unified-matrix-abstention')).toContainText('Abstenção científica explícita')
  await expect(page.getByTestId('unified-kpi-protocols')).toHaveText('701')

  const totalNodesText = await page.getByTestId('unified-kpi-nodes').textContent()
  expect(Number(totalNodesText?.trim())).toBeGreaterThan(100)

  // Filtra apenas nós com cobertura simultânea (Protocolo HMAA + SKAE)
  await page.getByTestId('unified-filter-coverage').selectOption('protocolo_e_skae')
  const rowsCount = await page.getByTestId('unified-crosswalk-table').locator('tbody tr').count()
  expect(rowsCount).toBeGreaterThan(0)

  // Exportações descritivas (JSON, CSV e HTML imprimível)
  await page.getByTestId('unified-export-json').click()
  await expect(page.getByTestId('unified-export-status')).toContainText('Recorte JSON gerado')
  await page.getByTestId('unified-export-csv').click()
  await expect(page.getByTestId('unified-export-status')).toContainText('Recorte CSV gerado')
  await page.getByTestId('unified-export-html').click()
  await expect(page.getByTestId('unified-export-status')).toContainText('Relatório HTML imprimível gerado')

  // Responsividade 320 px sem transbordamento horizontal
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )

  expect(errors).toEqual([])
})

test('Lote Accelerated 10: verificação offline WebCrypto de unified-matrix-summary/v1 (paridade CLI Python ↔ navegador)', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE10_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())

  const { mkdtempSync, readFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync } = await import('node:child_process')

  const currentDir = dirname(fileURLToPath(import.meta.url))
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote10-'))
  try {
    const repoRoot = join(currentDir, '..', '..')
    const scriptPath = join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py')
    const outPath = join(tmpDir, 'unified-matrix-summary.json')
    execFileSync('python3', [scriptPath, '--json-out', outPath], { encoding: 'utf-8' })

    const rawBytes = readFileSync(outPath)
    const parsed = JSON.parse(rawBytes.toString('utf-8'))

    await page.goto('/#analise?secao=auditoria-catalogos')
    const section = page.locator('#auditoria-catalogos')
    await expect(section).toBeVisible()

    const fileInput = section.getByTestId('catalog-audit-file-input')
    await fileInput.setInputFiles({
      name: 'unified-matrix-summary.json',
      mimeType: 'application/json',
      buffer: rawBytes,
    })

    await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
    await expect(section.getByTestId('catalog-audit-sha256')).toHaveText(parsed.summary_sha256)
    await expect(section.getByTestId('catalog-unified-matrix-details')).toBeVisible()
    await expect(section.getByTestId('catalog-unified-matrix-details')).toContainText('protocol_indicator')
    await expect(section.getByTestId('catalog-unified-matrix-details')).toContainText('skae_lineage')
    await expect(section.getByTestId('catalog-unified-matrix-details')).toContainText('hmaa_families')

    // Rejeição de adulteração
    const tampered = { ...parsed, summary: { ...parsed.summary, protocol_count: 999 } }
    await fileInput.setInputFiles({
      name: 'unified-matrix-summary-adulterado.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(tampered), 'utf-8'),
    })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria adulterada ou inválida (WebCrypto FALHA)')

    await page.setViewportSize({ width: 320, height: 740 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )

    expect(errors).toEqual([])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
