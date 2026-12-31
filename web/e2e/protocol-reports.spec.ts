import { readFile } from 'node:fs/promises'
import { expect, test } from './helpers'

test('Lote Accelerated 08: explorador parametrizado da Biblioteca de Protocolos, exportação estruturada e atalho no Painel (320px)', async ({ page, request, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)

  await page.goto('/#painel')
  await expect(page.getByRole('heading', { name: 'Biblioteca de protocolos originais' })).toBeVisible()
  await page.getByRole('link', { name: 'Explorar biblioteca de protocolos' }).click()
  await expect(page).toHaveURL(/#biblioteca$/)

  await expect(page.getByRole('heading', { name: /Distribuição descritiva da fatia/ })).toBeVisible()

  await page.getByLabel('Nível mínimo do protocolo').selectOption('todos')
  await page.getByLabel('Método do protocolo').selectOption('observacao')
  await page.getByLabel('Modo de execução').selectOption('orientado')
  await page.getByLabel('Buscar protocolo, escopo ou característica').fill('leitura')

  const distHeading = page.getByRole('heading', { name: /Distribuição descritiva da fatia/ })
  await expect(distHeading).toContainText(/de 701 protocolos/)

  const [jsonDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar fatia JSON' }).click(),
  ])
  const jsonText = await readFile(await jsonDl.path() as string, 'utf-8')
  const parsed = JSON.parse(jsonText)
  expect(parsed.schema).toBe('hirs-ultra.hmaa.protocol-catalog-slice/v1')
  expect(parsed.slice_sha256).toMatch(/^[a-f0-9]{64}$/)
  expect(parsed.summary.filtered_protocols).toBeGreaterThan(0)
  expect(parsed.summary.total_catalog_protocols).toBe(701)
  expect(parsed.private_fields_excluded).toEqual(['personal_entries.narrative', 'personal_profile.alias'])
  expect(parsed.abstention_statement).toContain('estritamente descritiva')
  await expect(page.getByRole('status').filter({ hasText: /Fatia JSON gerada/ })).toBeVisible()

  const [csvDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar fatia CSV' }).click(),
  ])
  const csvText = await readFile(await csvDl.path() as string, 'utf-8')
  expect(csvText.startsWith('\uFEFFprotocol_id,title,')).toBe(true)

  const [htmlDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Relatório HTML imprimível' }).click(),
  ])
  const htmlText = await readFile(await htmlDl.path() as string, 'utf-8')
  expect(htmlText).toContain('<!doctype html>')
  expect(htmlText).toContain(parsed.slice_sha256)
  expect(htmlText).not.toContain('style=')
  expect(htmlText).not.toContain('<script')

  const firstSummary = page.locator('section[aria-label="Protocolos originais"] details.panel summary').first()
  await firstSummary.click()
  const hiavLink = page.locator('section[aria-label="Protocolos originais"] details.panel[open] a', { hasText: 'Analisar no HIAV' }).first()
  await expect(hiavLink).toHaveAttribute('href', /^#analise\?busca=/)

  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await expect(page.getByLabel('Método do protocolo')).toHaveValue('todos')

  await page.setViewportSize({ width: 320, height: 640 })
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
  expect(errors).toEqual([])
})

test('Lote Accelerated 08: relatório descritivo estruturado HMAA, ponte HIAV, zero PII e layout 320px', async ({ page, request, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)

  const sentinelAlias = 'SENTINELA_LOTE08_ALIAS'
  const profileRes = await request.post('/api/personal/profile', {
    headers,
    data: { alias: sentinelAlias, accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())

  await page.goto('/#avaliacoes-modulares')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('90')
  await page.getByLabel('Orçamento diário de esforço').fill('10')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Relatório HIRS Advanced' })).toBeVisible()
  const hiavReportLink = page.getByRole('link', { name: 'Abrir análise descritiva (HIAV)' })
  await expect(hiavReportLink).toHaveAttribute('href', /^#analise/)

  const exportSection = page.locator('section.hmaa-report-export')
  await expect(exportSection).toBeVisible()

  const [jsonDl] = await Promise.all([
    page.waitForEvent('download'),
    exportSection.getByRole('button', { name: 'Baixar JSON estruturado' }).click(),
  ])
  const jsonText = await readFile(await jsonDl.path() as string, 'utf-8')
  expect(jsonText).not.toContain(sentinelAlias)
  const payload = JSON.parse(jsonText)
  expect(payload.schema).toBe('hirs-ultra.hmaa.descriptive-report/v1')
  expect(payload.report_sha256).toMatch(/^[a-f0-9]{64}$/)
  expect(payload.private_fields_excluded).toEqual(['personal_entries.narrative', 'personal_profile.alias'])
  expect(payload.abstention_statement).toContain('Relatório descritivo estruturado')
  await expect(exportSection.getByRole('status')).toContainText(payload.report_sha256.slice(0, 16))

  const [csvDl] = await Promise.all([
    page.waitForEvent('download'),
    exportSection.getByRole('button', { name: 'Baixar CSV de escopos' }).click(),
  ])
  const csvText = await readFile(await csvDl.path() as string, 'utf-8')
  expect(csvText.startsWith('\uFEFFscope_id,label,kind,level,')).toBe(true)
  expect(csvText).not.toContain(sentinelAlias)

  const [htmlDl] = await Promise.all([
    page.waitForEvent('download'),
    exportSection.getByRole('button', { name: 'Baixar relatório HTML imprimível' }).click(),
  ])
  const htmlText = await readFile(await htmlDl.path() as string, 'utf-8')
  expect(htmlText).toContain('<!doctype html>')
  expect(htmlText).toContain(payload.report_sha256)
  expect(htmlText).not.toContain(sentinelAlias)
  expect(htmlText).not.toContain('style=')
  expect(htmlText).not.toContain('<script')

  await page.setViewportSize({ width: 320, height: 640 })
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
  expect(errors).toEqual([])
})
