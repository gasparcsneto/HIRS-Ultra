import { expect, test, verifyWidths, visit } from './helpers'

test('mantém Atlas, catálogo e Academy acessíveis em telas estreitas com textos longos', async ({ page }) => {
  await page.goto('/')
  await visit(page, 'Human Identity Atlas')
  const buscar = page.getByRole('searchbox', { name: 'Buscar macrodomínios' })
  const text = 'Característica de investigação longitudinal em contextos alternados '.repeat(5).trim()
  await buscar.fill(text)
  await verifyWidths(page, async () => { await expect(buscar).toHaveValue(text) })
  await visit(page, 'Registro de instrumentos')
  await verifyWidths(page, async () => {
    await expect(page.getByRole('heading', { name: 'Índice de Bem-Estar da OMS (WHO-5)' })).toBeVisible()
  })
  await visit(page, 'HIRS Academy')
  await verifyWidths(page, async () => {
    await expect(page.getByRole('heading', { level: 1, name: 'HIRS Academy' })).toBeVisible()
  })
})
