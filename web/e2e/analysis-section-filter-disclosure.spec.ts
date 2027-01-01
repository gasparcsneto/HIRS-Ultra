import { expect, test } from './helpers'

test('Lote Accelerated 22: filtrar abre a lista de seções mesmo antes do evento assíncrono de fechamento', async ({ page, baseURL }) => {
  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE22_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#analise')
  const disclosure = page.getByTestId('analysis-section-list-disclosure')
  await expect(disclosure).not.toHaveAttribute('open', '')
  await disclosure.evaluate((element) => {
    const details = element as HTMLDetailsElement
    return new Promise<void>((resolve) => {
      details.addEventListener('toggle', () => resolve(), { once: true })
      ;(details.querySelector('summary') as HTMLElement).click()
    })
  })
  await expect(disclosure).toHaveAttribute('open', '')

  await disclosure.evaluate((element) => {
    const details = element as HTMLDetailsElement
    const summary = details.querySelector('summary') as HTMLElement
    summary.click()
    if (details.open) throw new Error('A lista deveria estar fechada')
    const input = document.querySelector('[data-testid="analysis-section-search"]') as HTMLInputElement
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    setter.call(input, 'custódia')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })

  await expect(page.getByTestId('analysis-section-search')).toHaveValue('custódia')
  await expect(disclosure).toHaveAttribute('open', '')
  await expect(page.locator('a.section-jump-link[href="#analise?secao=cadeia-custodia"]')).toBeVisible()
})
