import { readFile } from 'node:fs/promises'
import { expect, test } from './helpers'

test('Lote Accelerated 09: explorador parametrizado de linhagem SKAE, relatórios JSON/CSV/HTML, zero PII e layout 320px', async ({ page, request, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)

  const sentinelAlias = 'SENTINELA_LOTE09_ALIAS'
  const profileRes = await request.post('/api/personal/profile', {
    headers,
    data: { alias: sentinelAlias, accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())

  await page.goto('/#painel')
  const catalogLink = page.getByRole('link', { name: 'Explorar registro e linhagem SKAE' })
  await expect(catalogLink).toBeVisible()
  await catalogLink.click()
  await expect(page).toHaveURL(/#catalogo$/)

  const explorer = page.locator('section.skae-lineage-explorer')
  await expect(explorer.getByRole('heading', { name: /Matriz parametrizada de linhagem e instrumentos/ })).toBeVisible()
  await expect(explorer.getByTestId('skae-lineage-sha256')).toHaveText(/^[a-f0-9]{64}$/)

  // Aplicar filtros parametrizados (tradução em pt-BR)
  await explorer.getByLabel('Relação de linhagem').selectOption('traducao')
  await explorer.getByLabel('Idioma da ficha').selectOption('pt-BR')

  // Expandir primeira família canônica e verificar estrutura
  const firstFamily = explorer.locator('details.skae-lineage-family-card').first()
  await expect(firstFamily).toBeVisible()
  await firstFamily.locator('summary').click()
  await expect(firstFamily.locator('ul.skae-lineage-members li').first()).toBeVisible()

  // Exportar JSON
  const [jsonDl] = await Promise.all([
    page.waitForEvent('download'),
    explorer.getByRole('button', { name: 'Exportar matriz SKAE (JSON)' }).click(),
  ])
  const jsonText = await readFile(await jsonDl.path() as string, 'utf-8')
  expect(jsonText).not.toContain(sentinelAlias)
  const parsed = JSON.parse(jsonText)
  expect(parsed.schema).toBe('hirs-ultra.catalog.skae-lineage-matrix/v1')
  expect(parsed.matrix_sha256).toMatch(/^[a-f0-9]{64}$/)
  const filteredDigest: string = parsed.matrix_sha256
  await expect(explorer.getByTestId('skae-lineage-sha256')).toHaveText(filteredDigest)
  expect(parsed.parametros.relation).toBe('traducao')
  expect(parsed.parametros.language).toBe('pt-BR')
  expect(parsed.resumo.registros_filtrados).toBeGreaterThan(0)
  expect(parsed.campos_privados_excluidos).toEqual(['personal_entries.narrative', 'personal_profile.alias'])
  expect(parsed.abstencao_inferencia).toContain('não equivale a validação')
  await expect(explorer.getByRole('status')).toContainText(filteredDigest.slice(0, 12))

  // Exportar CSV
  const [csvDl] = await Promise.all([
    page.waitForEvent('download'),
    explorer.getByRole('button', { name: 'Exportar inventário SKAE (CSV)' }).click(),
  ])
  const csvText = await readFile(await csvDl.path() as string, 'utf-8')
  expect(csvText.startsWith('id,title,source_catalog,lineage_status,')).toBe(true)
  expect(csvText).not.toContain(sentinelAlias)

  // Exportar HTML (CSP-safe: sem style= nem <script>)
  const [htmlDl] = await Promise.all([
    page.waitForEvent('download'),
    explorer.getByRole('button', { name: 'Exportar relatório SKAE (HTML)' }).click(),
  ])
  const htmlText = await readFile(await htmlDl.path() as string, 'utf-8')
  expect(htmlText).toContain('<!DOCTYPE html>')
  expect(htmlText).toContain(filteredDigest)
  expect(htmlText).not.toContain('style=')
  expect(htmlText).not.toContain('<script')
  expect(htmlText).not.toContain(sentinelAlias)

  // Limpar filtros
  await explorer.getByRole('button', { name: 'Limpar filtros de linhagem' }).click()
  await expect(explorer.getByLabel('Relação de linhagem')).toHaveValue('')
  await expect(explorer.getByLabel('Idioma da ficha')).toHaveValue('')

  // Verificação de layout em 320px
  await page.setViewportSize({ width: 320, height: 640 })
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
  expect(errors).toEqual([])
})

test('Lote Accelerated 09: fichas sem linhagem canônica, filtro OTA e ponte para governança HIAV (320px)', async ({ page, request, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)

  await page.goto('/#catalogo')
  const explorer = page.locator('section.skae-lineage-explorer')
  await expect(explorer).toBeVisible()

  // Filtrar fichas sem linhagem canônica atribuída
  await explorer.getByLabel('Status de linhagem').selectOption('sem_linhagem_canonica')
  const unlinkedDetails = explorer.locator('details.skae-lineage-unlinked')
  await expect(unlinkedDetails).toBeVisible()
  await unlinkedDetails.locator('summary').click()
  await expect(unlinkedDetails.locator('ul.skae-lineage-members li').first()).toBeVisible()

  // Filtrar por catálogo OTA (100 fichas)
  await explorer.getByRole('button', { name: 'Limpar filtros de linhagem' }).click()
  await explorer.getByLabel('Catálogo de origem').selectOption('skae_ota')
  const firstKpi = explorer.locator('.skae-lineage-kpi-value').first()
  await expect(firstKpi).toHaveText('100')

  // Checar links cruzados para HIAV e Biblioteca de Protocolos
  const hiavGovLink = explorer.getByRole('link', { name: /Abrir auditoria de governança dos catálogos na Análise/ })
  await expect(hiavGovLink).toHaveAttribute('href', '#analise?secao=governanca-catalogos')
  const protoLibLink = explorer.getByRole('link', { name: 'Explorar biblioteca de protocolos HMAA' })
  await expect(protoLibLink).toHaveAttribute('href', '#biblioteca')

  // Verificação de layout em 320px antes de navegar
  await page.setViewportSize({ width: 320, height: 640 })
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  // Navegar para a seção de governança de catálogos na Análise (HIAV)
  await hiavGovLink.click()
  await expect(page).toHaveURL(/#analise\?secao=governanca-catalogos/)
  expect(errors).toEqual([])
})
