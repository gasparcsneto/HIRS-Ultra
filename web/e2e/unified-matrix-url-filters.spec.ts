import { expect, test } from './helpers'

test('Lote Accelerated 17: filtros descritivos do explorador #matriz-unificada no endereço, atalho por macrodomínio da auditoria de catálogos e 320 px', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE17_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())
  const narrativeSentinel = 'SENTINELA_LOTE17_NARRATIVA_1717'
  const entryRes = await page.request.post('/api/personal/entries', {
    headers: { Origin: baseURL! },
    data: {
      id: '99999999-9999-4999-8999-999999999917',
      activity_id: 'diario',
      activity_version: '1.0.0',
      narrative: narrativeSentinel,
    },
  })
  expect([200, 409]).toContain(entryRes.status())

  const hash = () => page.evaluate(() => window.location.hash)
  const tableRows = () => page.locator('.unified-matrix-page table').last().locator('tbody tr')

  // Sem parâmetros: endereço sem consulta e recorte completo
  await page.goto('/#matriz-unificada')
  await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
  await expect(page.getByTestId('unified-filter-address-value')).toHaveText('#matriz-unificada')
  expect(await hash()).toBe('#matriz-unificada')

  // Alterar os filtros registra o recorte no endereço
  await page.getByTestId('unified-filter-coverage').selectOption('apenas_protocolo')
  await expect.poll(hash).toBe('#matriz-unificada?cobertura=apenas_protocolo')
  const macroSelect = page.getByTestId('unified-filter-macro')
  const macroOptions = macroSelect.locator('option')
  const macroId = (await macroOptions.nth(1).getAttribute('value')) ?? ''
  expect(macroId).not.toBe('')
  expect(macroId).not.toBe('todos')
  await macroSelect.selectOption(macroId)
  const expectedHash = '#matriz-unificada?cobertura=apenas_protocolo&macro=' + encodeURIComponent(macroId)
  await expect.poll(hash).toBe(expectedHash)
  await expect(page.getByTestId('unified-filter-address-value')).toHaveText(expectedHash)
  const filteredRows = await tableRows().count()

  // Recarregar reabre o mesmo recorte
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
  await expect(page.getByTestId('unified-filter-coverage')).toHaveValue('apenas_protocolo')
  await expect(page.getByTestId('unified-filter-macro')).toHaveValue(macroId)
  expect(await tableRows().count()).toBe(filteredRows)
  expect(await hash()).toBe(expectedHash)

  // Busca também fica no endereço; limpar os filtros volta ao endereço sem consulta
  await page.getByTestId('unified-filter-query').fill('a')
  await expect.poll(hash).toBe(expectedHash + '&busca=a')
  await page.getByTestId('unified-filter-query').fill('')
  await page.getByTestId('unified-filter-coverage').selectOption('todos')
  await macroSelect.selectOption('todos')
  await expect.poll(hash).toBe('#matriz-unificada')

  // Parâmetros desconhecidos são ignorados
  await page.goto('/#matriz-unificada?cobertura=inexistente&macro=macrodominio-inexistente')
  await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
  await expect(page.getByTestId('unified-filter-coverage')).toHaveValue('todos')
  await expect(page.getByTestId('unified-filter-macro')).toHaveValue('todos')
  await expect.poll(hash).toBe('#matriz-unificada')

  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )

  // Auditoria de catálogos: cada linha da distribuição do resumo íntegro abre o explorador filtrado por aquele macrodomínio
  const { mkdtempSync, readFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync } = await import('node:child_process')
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote17-'))
  try {
    const v2Path = join(tmpDir, 'v2.json')
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--include-curriculum', '--json-out', v2Path], { encoding: 'utf-8' })
    const v2 = readFileSync(v2Path)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/#analise?secao=auditoria-catalogos')
    const section = page.locator('#auditoria-catalogos')
    await expect(section).toBeVisible()
    await section.getByTestId('catalog-audit-file-input').setInputFiles({ name: 'v2.json', mimeType: 'application/json', buffer: v2 })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
    const dist = section.getByTestId('catalog-unified-distribution-panel')
    await expect(dist).toBeVisible()
    await expect(section.getByTestId('catalog-unified-explorer-macro-note')).toBeVisible()
    const rows = section.getByTestId('catalog-unified-table').locator('tbody tr')
    const rowCount = await rows.count()
    expect(rowCount).toBeGreaterThan(1)
    const links = dist.locator('a.unified-dist-explorer-link')
    await expect(links).toHaveCount(rowCount)
    // Linha "Sem macrodomínio" (última, ordem alfabética com esse grupo ao final)
    const lastRow = rows.nth(rowCount - 1)
    await expect(lastRow.locator('th')).toHaveText('Sem macrodomínio')
    const lastId = ((await lastRow.getAttribute('data-testid')) ?? '').replace(/^catalog-unified-row-/, '')
    const link = section.getByTestId('catalog-unified-explorer-' + lastId)
    await expect(link).toHaveAttribute('href', '#matriz-unificada?macro=' + encodeURIComponent(lastId))
    const rowTotal = Number(await lastRow.locator('td').nth(3).textContent())
    await link.click()
    await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
    await expect(page.getByTestId('unified-filter-macro')).toHaveValue(lastId)
    await expect.poll(hash).toBe('#matriz-unificada?macro=' + encodeURIComponent(lastId))
    // Todos os nós listados pertencem ao macrodomínio escolhido
    const shown = Math.min(rowTotal, 25)
    await expect(tableRows()).toHaveCount(shown)
    for (let i = 0; i < shown; i++) await expect(tableRows().nth(i).locator('td').nth(1)).toHaveText('Sem macrodomínio')
    if (rowTotal > 25) await expect(page.getByRole('button', { name: /Mostrar mais nós/ })).toContainText('(' + (rowTotal - 25) + ' restantes)')

    expect(await page.content()).not.toContain('SENTINELA_LOTE17_ALIAS')
    expect(await page.content()).not.toContain(narrativeSentinel)

    await page.setViewportSize({ width: 320, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )
    expect(errors).toEqual([])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
