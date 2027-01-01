import { expect, test } from './helpers'

test('Lote Accelerated 25: região de rolagem do cruzamento da Matriz unificada tem nome acessível e recebe foco do teclado em 320 px', async ({ page, baseURL, browserName }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE25_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#matriz-unificada')
  const table = page.getByTestId('unified-crosswalk-table')
  await expect(table).toBeVisible()

  const title = page.locator('#unified-matrix-table-title')
  await expect(title).toHaveCount(1)
  const titleText = ((await title.textContent()) || '').replace(/\s+/g, ' ').trim()
  expect(titleText).toMatch(/^Cruzamento por nó ontológico \(\d+ nós? exibidos?\)$/)

  // O nome da região vem do título já exibido, o mesmo usado pela tabela.
  // A seção que contém o cruzamento também é uma região com o mesmo título; a região de rolagem é o contêiner.
  const region = page.locator('.unified-matrix-page .table-wrap:not(.unified-dist-table-wrap)')
  await expect(region).toHaveCount(1)
  await expect(page.getByRole('region', { name: titleText, exact: true }).and(region)).toHaveCount(1)
  await expect(region).toHaveClass(/\btable-wrap\b/)
  await expect(region).toHaveAttribute('aria-labelledby', 'unified-matrix-table-title')
  await expect(region).toHaveAttribute('tabindex', '0')
  await expect(region.locator('[data-testid="unified-crosswalk-table"]')).toHaveCount(1)
  await expect.poll(() => region.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeGreaterThan(0)

  // O navegador percorre a ordem sequencial do documento; define-se apenas o ponto de partida.
  const previous = await region.evaluate((e) => {
    const candidates = Array.from(document.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]',
    ))
    const before = candidates.filter((candidate) =>
      candidate !== e &&
      Boolean(candidate.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) &&
      candidate.tabIndex >= 0 &&
      candidate.getClientRects().length > 0 &&
      getComputedStyle(candidate).visibility !== 'hidden' &&
      !candidate.closest('[inert]'),
    )
    const el = before[before.length - 1]
    if (!el) return false
    el.focus()
    return document.activeElement === el
  })
  expect(previous).toBe(true)
  await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab')
  await expect(region).toBeFocused()

  const scrollWithKey = async (key: 'ArrowRight' | 'ArrowLeft') => {
    await region.evaluate((e) => {
      delete (e as HTMLElement).dataset.scrollEnded
      e.addEventListener('scrollend', () => { (e as HTMLElement).dataset.scrollEnded = 'true' }, { once: true })
    })
    await page.keyboard.press(key)
    await expect(region).toHaveAttribute('data-scroll-ended', 'true')
  }
  await scrollWithKey('ArrowRight')
  expect(await region.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0)
  await scrollWithKey('ArrowLeft')
  expect(await region.evaluate((e) => e.scrollLeft)).toBe(0)
  await region.evaluate((e) => { delete (e as HTMLElement).dataset.scrollEnded })

  // A região de rolagem da distribuição, já acessível, continua nomeada e focável.
  const distribution = page.locator('.unified-dist-table-wrap')
  await expect(distribution).toHaveAttribute('role', 'region')
  await expect(distribution).toHaveAttribute('tabindex', '0')

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  await expect(page.locator('body')).not.toContainText('SENTINELA_LOTE25_ALIAS')
  expect(errors).toEqual([])
})
