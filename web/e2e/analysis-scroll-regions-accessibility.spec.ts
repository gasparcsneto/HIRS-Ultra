import { expect, test } from './helpers'

test('Lote Accelerated 23: regiões de rolagem da Análise têm nome acessível e recebem foco do teclado em 320 px', async ({ page, baseURL, browserName }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE23_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#analise')
  await expect(page.getByTestId('analysis-section-toolbar')).toBeAttached()

  const names = [
    'Gráfico da distribuição descritiva por macrodomínio',
    'Cobertura operacional por macrodomínio',
    'Cobertura operacional por classe científica',
    'Fila factual alfabética de lacunas investigáveis',
  ]
  for (const name of names) {
    const region = page.getByRole('region', { name, exact: true })
    await expect(region).toHaveCount(1)
    await expect(region).toBeVisible()
    await expect(region).toHaveAttribute('tabindex', '0')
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
  }

  for (const name of [
    'Resumo descritivo por par de métodos',
    'Inventário factual de sobreposições por elemento e par de métodos',
    'Manifesto por domínio de auditoria',
    'Inventário das 12 tabelas SQLCipher',
  ]) {
    const region = page.getByRole('region', { name, exact: true })
    await expect(region).toHaveCount(1)
    await expect(region).toHaveAttribute('tabindex', '0')
    await region.focus()
    await expect(region).toBeFocused()
  }

  const containers = page.locator('.analysis-view .matrix-scroll, .analysis-view .operational-chart-scroll')
  const unnamed = await containers.evaluateAll((elements) => elements
    .filter((e) => e.getAttribute('role') !== 'region' || !e.getAttribute('aria-label') || e.getAttribute('tabindex') !== '0')
    .length)
  expect(unnamed).toBe(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})
