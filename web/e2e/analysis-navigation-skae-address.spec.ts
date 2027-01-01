import { expect, test } from './helpers'

test('Lote Accelerated 18: filtros da linhagem SKAE no endereço, atalho por constructo a partir da matriz unificada e 320 px', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE18_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())
  const narrativeSentinel = 'SENTINELA_LOTE18_NARRATIVA_1818'
  const entryRes = await page.request.post('/api/personal/entries', {
    headers: { Origin: baseURL! },
    data: {
      id: '99999999-9999-4999-8999-999999999918',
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
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote18-'))
  const hash = () => page.evaluate(() => window.location.hash)
  const explorer = page.locator('.skae-lineage-explorer')
  const filteredCount = () => explorer.locator('.skae-lineage-kpi').first().locator('.skae-lineage-kpi-value')

  try {
    // Sem parâmetros: endereço sem consulta
    await page.goto('/#catalogo')
    await expect(explorer.getByRole('heading', { name: 'Matriz parametrizada de linhagem e instrumentos · SKAE' })).toBeVisible()
    await expect(explorer.getByTestId('skae-lineage-filter-address-value')).toHaveText('#catalogo')
    await expect.poll(hash).toBe('#catalogo')
    const totalRecords = Number(await filteredCount().textContent())
    expect(totalRecords).toBeGreaterThan(0)
    const digestAll = await explorer.getByTestId('skae-lineage-sha256').textContent()

    // Exportação sem recorte por constructo não ganha o parâmetro novo
    const downloadAll = page.waitForEvent('download')
    await explorer.getByRole('button', { name: 'Exportar matriz SKAE (JSON)' }).click()
    const allPath = join(tmpDir, 'all.json')
    await (await downloadAll).saveAs(allPath)
    const allJson = JSON.parse(readFileSync(allPath, 'utf-8'))
    expect(Object.keys(allJson.parametros)).not.toContain('construct')
    expect(allJson.matrix_sha256).toBe(digestAll)

    // Filtros alterados ficam no endereço
    const search = explorer.getByLabel('Buscar família ou ficha SKAE')
    await search.fill('ipip')
    await expect.poll(hash).toBe('#catalogo?busca=ipip')
    const relationSelect = explorer.getByLabel('Relação de linhagem')
    const relationValue = (await relationSelect.locator('option').nth(1).getAttribute('value')) ?? ''
    expect(relationValue).not.toBe('')
    await relationSelect.selectOption(relationValue)
    const expected = '#catalogo?busca=ipip&relacao=' + encodeURIComponent(relationValue)
    await expect.poll(hash).toBe(expected)
    await expect(explorer.getByTestId('skae-lineage-filter-address-value')).toHaveText(expected)
    const filtered = Number(await filteredCount().textContent())

    // Recarregar reabre o mesmo recorte
    await page.reload()
    await expect(explorer.getByLabel('Buscar família ou ficha SKAE')).toHaveValue('ipip')
    await expect(explorer.getByLabel('Relação de linhagem')).toHaveValue(relationValue)
    await expect(filteredCount()).toHaveText(String(filtered))
    expect(await hash()).toBe(expected)

    // Limpar volta ao endereço sem consulta
    await explorer.getByRole('button', { name: 'Limpar filtros de linhagem' }).click()
    await expect.poll(hash).toBe('#catalogo')
    await expect(filteredCount()).toHaveText(String(totalRecords))

    // Parâmetros desconhecidos são ignorados e retirados do endereço
    await page.goto('/#catalogo?relacao=inexistente&constructo=constructo-inexistente-lote18')
    await expect(explorer.getByLabel('Relação de linhagem')).toHaveValue('')
    await expect(explorer.getByTestId('skae-lineage-construct-filter')).toHaveCount(0)
    await expect.poll(hash).toBe('#catalogo')

    // Atalho por nó na matriz unificada: abre a linhagem SKAE recortada pelo constructo declarado
    await page.goto('/#matriz-unificada?cobertura=apenas_skae')
    await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
    const skaeLink = page.locator('[data-testid="unified-crosswalk-table"] tbody tr').first().getByRole('link', { name: /^Fichas SKAE que declaram o constructo / })
    await expect(skaeLink).toBeVisible()
    const nodeId = await page.locator('[data-testid="unified-crosswalk-table"] tbody tr').first().locator('td').first().locator('code').textContent()
    const declared = Number(await page.locator('[data-testid="unified-crosswalk-table"] tbody tr').first().locator('td').nth(4).textContent())
    expect(declared).toBeGreaterThan(0)
    await expect(skaeLink).toHaveAttribute('href', '#catalogo?constructo=' + encodeURIComponent(nodeId ?? ''))
    await skaeLink.click()
    await expect(explorer.getByTestId('skae-lineage-construct-filter')).toBeVisible()
    await expect.poll(hash).toBe('#catalogo?constructo=' + encodeURIComponent(nodeId ?? ''))
    // Paridade com a contagem de registros SKAE do nó no cruzamento e com a CLI (--construct)
    await expect(filteredCount()).toHaveText(String(declared))
    const cliPath = join(tmpDir, 'cli.json')
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_skae_lineage_matrix.py'), '--construct', nodeId ?? '', '--json-out', cliPath], { encoding: 'utf-8' })
    const cli = JSON.parse(readFileSync(cliPath, 'utf-8'))
    expect(cli.resumo.registros_filtrados).toBe(declared)
    await expect(explorer.getByTestId('skae-lineage-sha256')).toHaveText(/^[a-f0-9]{64}$/)

    // O recorte por constructo fica registrado na exportação apenas quando ativo
    const downloadCut = page.waitForEvent('download')
    await explorer.getByRole('button', { name: 'Exportar matriz SKAE (JSON)' }).click()
    const cutPath = join(tmpDir, 'cut.json')
    await (await downloadCut).saveAs(cutPath)
    const cutJson = JSON.parse(readFileSync(cutPath, 'utf-8'))
    expect(cutJson.parametros.construct).toBe(nodeId)
    expect(cutJson.resumo.registros_filtrados).toBe(declared)

    await page.setViewportSize({ width: 320, height: 740 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )

    // Volta ao cruzamento da matriz unificada com a busca pelo mesmo nó
    await explorer.getByRole('link', { name: 'Voltar ao cruzamento da matriz unificada' }).click()
    await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
    await expect(page.getByTestId('unified-filter-query')).toHaveValue(nodeId ?? '')

    expect(await page.content()).not.toContain('SENTINELA_LOTE18_ALIAS')
    expect(await page.content()).not.toContain(narrativeSentinel)
    expect(errors).toEqual([])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('Lote Accelerated 18: navegação compacta entre seções da análise e lista de seções recolhível a 320 px', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE18B_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  const hash = () => page.evaluate(() => window.location.hash)
  const noOverflow = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )
  }

  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#analise')
  const compact = page.getByTestId('analysis-section-compact')
  await expect(compact).toBeVisible()
  const disclosure = page.getByTestId('analysis-section-list-disclosure')
  await expect(disclosure).not.toHaveAttribute('open', '')
  const options = page.getByTestId('analysis-section-select').locator('option')
  const optionCount = await options.count()
  expect(optionCount).toBeGreaterThan(2)
  await expect(page.getByTestId('analysis-section-position')).toContainText('Seção 1 de ' + optionCount)
  await expect(page.getByTestId('analysis-section-prev')).toBeDisabled()
  await noOverflow()

  // Próxima seção e seção anterior atualizam o endereço e a posição
  const secondId = (await options.nth(1).getAttribute('value')) ?? ''
  await page.getByTestId('analysis-section-next').click()
  await expect.poll(hash).toBe('#analise?secao=' + secondId)
  await expect(page.getByTestId('analysis-section-position')).toContainText('Seção 2 de ' + optionCount)
  await expect(page.getByTestId('analysis-section-prev')).toBeEnabled()
  await page.getByTestId('analysis-section-prev').click()
  await expect.poll(hash).toBe('#analise')
  await expect(page.getByTestId('analysis-section-position')).toContainText('Seção 1 de ' + optionCount)

  // Seleção direta
  const lastId = (await options.nth(optionCount - 1).getAttribute('value')) ?? ''
  await page.getByTestId('analysis-section-select').selectOption(lastId)
  await expect.poll(hash).toBe('#analise?secao=' + lastId)
  await expect(page.locator('#' + lastId)).toBeFocused()
  await expect(page.getByTestId('analysis-section-position')).toContainText('Seção ' + optionCount + ' de ' + optionCount)
  await expect(page.getByTestId('analysis-section-next')).toBeDisabled()
  await noOverflow()

  // A lista continua disponível ao abrir o recolhível, com os mesmos links
  await page.getByTestId('analysis-section-list-summary').click()
  await expect(disclosure).toHaveAttribute('open', '')
  await expect(page.locator('a.section-jump-link')).toHaveCount(optionCount)
  await page.locator('a.section-jump-link').first().click()
  await expect.poll(hash).toBe('#analise')
  await noOverflow()

  // Filtrar seções abre a lista mesmo em tela estreita
  await page.getByTestId('analysis-section-list-summary').click()
  await expect(disclosure).not.toHaveAttribute('open', '')
  await page.getByTestId('analysis-section-search').fill('custódia')
  await expect(disclosure).toHaveAttribute('open', '')
  await page.getByTestId('analysis-section-clear').click()

  // Em tela larga a lista começa aberta
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.reload()
  await expect(page.getByTestId('analysis-section-compact')).toBeVisible()
  await expect(page.getByTestId('analysis-section-list-disclosure')).toHaveAttribute('open', '')
  expect(await page.content()).not.toContain('SENTINELA_LOTE18B_ALIAS')
  expect(errors).toEqual([])
})

