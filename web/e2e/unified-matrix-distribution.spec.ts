import { expect, test } from './helpers'

test('Lote Accelerated 14: distribuição descritiva por macrodomínio em #matriz-unificada, filtro e 320 px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/#matriz-unificada')
  await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
  const panel = page.getByTestId('unified-matrix-distribution-panel')
  await expect(panel.getByRole('heading', { name: 'Distribuição descritiva por macrodomínio' })).toBeVisible()

  // Totais por categoria iguais às contagens dos filtros do próprio explorador (cruzamento da edição carregada)
  const optionCount = async (value: string) => {
    const text = await page.getByTestId('unified-filter-coverage').locator(`option[value="${value}"]`).textContent()
    return Number(/\((\d+)\)/.exec(text ?? '')?.[1])
  }
  const expected = {
    todos: await optionCount('todos'),
    protocolo_e_skae: await optionCount('protocolo_e_skae'),
    apenas_protocolo: await optionCount('apenas_protocolo'),
    apenas_skae: await optionCount('apenas_skae'),
  }
  expect(expected.todos).toBeGreaterThan(100)
  expect(expected.protocolo_e_skae + expected.apenas_protocolo + expected.apenas_skae).toBe(expected.todos)
  await expect(page.getByTestId('unified-explorer-total-protocolo_e_skae')).toHaveText(String(expected.protocolo_e_skae))
  await expect(page.getByTestId('unified-explorer-total-apenas_protocolo')).toHaveText(String(expected.apenas_protocolo))
  await expect(page.getByTestId('unified-explorer-total-apenas_skae')).toHaveText(String(expected.apenas_skae))
  const foot = page.getByTestId('unified-explorer-foot')
  await expect(foot.locator('td').nth(3)).toHaveText(String(expected.todos))

  // "Sem macrodomínio" fica ao final e a soma das linhas é o total
  const rows = page.getByTestId('unified-explorer-table').locator('tbody tr')
  const rowCount = await rows.count()
  expect(rowCount).toBeGreaterThan(1)
  await expect(rows.nth(rowCount - 1).locator('th')).toHaveText('Sem macrodomínio')
  let sum = 0
  for (let i = 0; i < rowCount; i++) sum += Number(await rows.nth(i).locator('td').nth(3).textContent())
  expect(sum).toBe(expected.todos)
  await expect(page.getByTestId('unified-explorer-bar-sem_macrodominio')).toBeVisible()

  // Filtro de cobertura recalcula a distribuição
  await page.getByTestId('unified-filter-coverage').selectOption('protocolo_e_skae')
  await expect(page.getByTestId('unified-explorer-foot').locator('td').nth(3)).toHaveText(String(expected.protocolo_e_skae))
  await expect(page.getByTestId('unified-explorer-total-apenas_protocolo')).toHaveText('0')
  await page.getByTestId('unified-filter-coverage').selectOption('todos')
  await expect(page.getByTestId('unified-explorer-foot').locator('td').nth(3)).toHaveText(String(expected.todos))

  // Botão de filtro por macrodomínio aplica o filtro existente da tabela de cruzamento
  const firstMacro = await rows.nth(0).getAttribute('data-testid')
  const macroId = firstMacro!.replace('unified-explorer-row-', '')
  const macroTotal = Number(await rows.nth(0).locator('td').nth(3).textContent())
  await page.getByTestId('unified-explorer-filter-' + macroId).click()
  await expect(page.getByTestId('unified-filter-macro')).toHaveValue(macroId)
  await expect(page.getByTestId('unified-explorer-filter-' + macroId)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: new RegExp('Cruzamento por nó ontológico \\(' + macroTotal + ' ') })).toBeVisible()
  // A distribuição continua mostrando todos os macrodomínios
  await expect(page.getByTestId('unified-explorer-foot').locator('td').nth(3)).toHaveText(String(expected.todos))

  // Pontes para o pacote arquivável e o comparador de snapshots
  await expect(page.getByTestId('unified-link-archival')).toHaveAttribute('href', '#analise?secao=pacote-arquivavel')
  await expect(page.getByTestId('unified-link-comparator')).toHaveAttribute('href', '#analise?secao=comparador-snapshots')

  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})

test('Lote Accelerated 14: distribuição do resumo unificado v1/v2 carregado na auditoria de catálogos, adulteração e 320 px', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE14_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())
  const narrativeSentinel = 'SENTINELA_LOTE14_NARRATIVA_1414'
  const entryRes = await page.request.post('/api/personal/entries', {
    headers: { Origin: baseURL! },
    data: {
      id: '99999999-9999-4999-8999-999999999914',
      activity_id: 'diario',
      activity_version: '1.0.0',
      narrative: narrativeSentinel,
    },
  })
  expect([200, 409]).toContain(entryRes.status())

  const { mkdtempSync, readFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync } = await import('node:child_process')
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const script = join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py')
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote14-'))
  try {
    const v1Path = join(tmpDir, 'v1.json')
    const v2Path = join(tmpDir, 'v2.json')
    execFileSync('python3', [script, '--json-out', v1Path], { encoding: 'utf-8' })
    execFileSync('python3', [script, '--include-curriculum', '--json-out', v2Path], { encoding: 'utf-8' })
    const v1 = readFileSync(v1Path)
    const v2 = readFileSync(v2Path)

    await page.goto('/#analise?secao=auditoria-catalogos')
    const section = page.locator('#auditoria-catalogos')
    await expect(section).toBeVisible()
    const input = section.getByTestId('catalog-audit-file-input')

    for (const [name, bytes, schema] of [
      ['v1.json', v1, 'unified-matrix-summary/v1'],
      ['v2.json', v2, 'unified-matrix-summary/v2'],
    ] as const) {
      await input.setInputFiles({ name, mimeType: 'application/json', buffer: bytes })
      await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
      await expect(section.getByTestId('catalog-unified-matrix-details')).toContainText(schema)
      const dist = section.getByTestId('catalog-unified-distribution-panel')
      await expect(dist).toBeVisible()
      await expect(section.getByTestId('catalog-unified-total-protocolo_e_skae')).toHaveText('16')
      await expect(section.getByTestId('catalog-unified-total-apenas_protocolo')).toHaveText('952')
      await expect(section.getByTestId('catalog-unified-total-apenas_skae')).toHaveText('152')
      await expect(section.getByTestId('catalog-unified-distribution-check')).toContainText('nós declarados no resumo: 1120')
      await expect(section.getByTestId('catalog-unified-distribution-check')).not.toContainText('difere')
      await expect(section.getByTestId('catalog-unified-explorer-link')).toHaveAttribute('href', '#matriz-unificada')
      expect(await page.content()).not.toContain('SENTINELA_LOTE14_ALIAS')
      expect(await page.content()).not.toContain(narrativeSentinel)
    }

    await page.setViewportSize({ width: 320, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )

    // Resumo adulterado: a distribuição não é exibida
    const tampered = JSON.parse(v1.toString('utf-8'))
    tampered.construct_crosswalk[0].protocol_count = tampered.construct_crosswalk[0].protocol_count + 1
    await page.setViewportSize({ width: 1280, height: 800 })
    await input.setInputFiles({ name: 'v1-adulterado.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tampered)) })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('FALHA')
    await expect(section.getByTestId('catalog-unified-distribution-panel')).toHaveCount(0)
    await expect(section.getByTestId('catalog-unified-distribution-withheld')).toBeVisible()

    // Pontes inversas no pacote arquivável e no comparador (seções HIAE/HIDE habilitadas por ?hiae=1)
    await page.goto('/?hiae=1#analise?secao=pacote-arquivavel')
    await expect(page.locator('#pacote-arquivavel').getByTestId('archival-unified-explorer-link')).toHaveAttribute('href', '#matriz-unificada')
    await page.goto('/?hiae=1#analise?secao=comparador-snapshots')
    await expect(page.locator('#comparador-snapshots').getByTestId('comparator-unified-explorer-link')).toHaveAttribute('href', '#matriz-unificada')
    await page.setViewportSize({ width: 320, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )
    expect(errors).toEqual([])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
