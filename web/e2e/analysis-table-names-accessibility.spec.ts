import { expect, test } from './helpers'
import type { Page } from '@playwright/test'

type TableAudit = {
  total: number
  unnamed: string[]
  headerCellsWithoutScope: string[]
  headerCells: number
}

async function auditTables(page: Page): Promise<TableAudit> {
  return page.evaluate(() => {
    const text = (e: Element | null) => (e?.textContent || '').replace(/\s+/g, ' ').trim()
    const accessibleName = (table: HTMLTableElement) => {
      const labelledBy = table.getAttribute('aria-labelledby')
      if (labelledBy) {
        const joined = labelledBy.split(/\s+/).filter(Boolean).map((id) => text(document.getElementById(id))).join(' ').trim()
        if (joined) return joined
      }
      const label = (table.getAttribute('aria-label') || '').trim()
      if (label) return label
      const caption = table.querySelector(':scope > caption')
      return caption ? text(caption) : ''
    }
    const tables = Array.from(document.querySelectorAll<HTMLTableElement>('table'))
    const unnamed: string[] = []
    const headerCellsWithoutScope: string[] = []
    let headerCells = 0
    for (const table of tables) {
      const id = table.getAttribute('data-testid') || table.className || 'table'
      if (!accessibleName(table)) unnamed.push(id + ' :: ' + text(table.querySelector('tr')).slice(0, 60))
      for (const th of Array.from(table.querySelectorAll('thead th'))) {
        headerCells += 1
        if (!th.getAttribute('scope')) headerCellsWithoutScope.push(id + ' :: ' + text(th).slice(0, 40))
      }
    }
    return { total: tables.length, unnamed, headerCellsWithoutScope, headerCells }
  })
}

test('Lote Accelerated 24: tabelas da Análise e da Matriz unificada têm nome acessível e cabeçalhos de coluna com scope', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE24_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())
  await page.setViewportSize({ width: 320, height: 740 })

  await page.goto('/#analise')
  await expect(page.getByTestId('analysis-section-toolbar')).toBeAttached()
  await page.waitForLoadState('networkidle')
  // Abre as seções recolhidas para incluir no DOM as tabelas exibidas somente dentro delas.
  await page.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true }) })
  const analysis = await auditTables(page)
  expect(analysis.total).toBeGreaterThanOrEqual(29)
  expect(analysis.unnamed, 'tabelas da Análise sem nome acessível').toEqual([])
  expect(analysis.headerCells).toBeGreaterThan(0)
  expect(analysis.headerCellsWithoutScope, 'cabeçalhos de coluna da Análise sem scope').toEqual([])

  // Nomes derivados dos títulos já exibidos, conferidos pelo papel acessível.
  for (const name of [
    'Cobertura operacional por macrodomínio',
    'Cobertura operacional por classe científica',
    'Fila factual alfabética de lacunas investigáveis',
    'Estado atual por escopo de consentimento',
    'Manifesto por domínio de auditoria',
  ]) {
    await expect(page.getByRole('table', { name, exact: true })).toHaveCount(1)
  }
  await expect(page.getByRole('columnheader', { name: 'Escopo', exact: true }).first()).toHaveAttribute('scope', 'col')

  await page.goto('/#matriz-unificada')
  const crosswalk = page.getByTestId('unified-crosswalk-table')
  await expect(crosswalk).toBeVisible()
  await expect(crosswalk).toHaveAttribute('aria-labelledby', 'unified-matrix-table-title')
  const unified = await auditTables(page)
  expect(unified.total).toBeGreaterThanOrEqual(2)
  expect(unified.unnamed, 'tabelas da Matriz unificada sem nome acessível').toEqual([])
  expect(unified.headerCellsWithoutScope, 'cabeçalhos de coluna da Matriz unificada sem scope').toEqual([])
  const title = (await page.locator('#unified-matrix-table-title').textContent() || '').replace(/\s+/g, ' ').trim()
  expect(title).toMatch(/^Cruzamento por nó ontológico \(\d+ nós? exibidos?\)$/)
  await expect(page.getByRole('table', { name: title, exact: true })).toHaveCount(1)

  // Somente atributos de acessibilidade foram acrescentados; a página continua sem rolagem horizontal em 320 px.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  const body = await page.locator('body').innerText()
  expect(body).not.toContain('SENTINELA_LOTE24_ALIAS')
  expect(errors).toEqual([])
})
