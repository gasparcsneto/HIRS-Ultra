import { expect, test as baseAnonymous, type Page } from '@playwright/test'

const dualPorts = process.env.HIRS_E2E_SINGLE_SERVER !== '1'

export const anonymous = baseAnonymous.extend({
  baseURL: async ({ baseURL }, use, testInfo) => {
    const resolved = dualPorts
      ? (testInfo.parallelIndex % 2 === 0 ? 'http://127.0.0.1:3419' : 'http://127.0.0.1:3420')
      : (baseURL ?? 'http://127.0.0.1:3419')
    await use(resolved)
  },
})

export const test = anonymous.extend<{ autoLogin: void }>({
  request: async ({ page }, use) => {
    await use(page.request)
  },
  autoLogin: [
    async ({ request, baseURL }, use) => {
      const response = await request.post('/api/auth/login', {
        headers: { Origin: baseURL! },
        data: { secret: process.env.HIRS_E2E_ACCESS },
      })
      expect(response.status()).toBe(204)
      await use()
    },
    { auto: true },
  ],
})

export { expect }

export async function openPage(page: Page, link: string) {
  const mobile = page.getByRole('navigation', { name: 'Navegação móvel' })
  const desktop = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(mobile.or(desktop)).toBeVisible()
  if (await mobile.isVisible()) {
    const labels: Record<string, string> = {
      'Visão geral': 'Início', 'Avaliações modulares': 'Investigar',
      'Human Identity Atlas': 'Atlas', 'Histórico e acompanhamento': 'Histórico',
    }
    if (labels[link]) {
      await mobile.getByRole('link', { name: labels[link], exact: true }).click()
      return
    }
    await mobile.getByRole('button', { name: 'Mais', exact: true }).click()
    await page.getByRole('dialog', { name: 'Mais áreas' }).getByRole('link', { name: link, exact: true }).click()
    return
  }
  await desktop.getByRole('link', { name: link, exact: true }).click()
}

export async function visit(page: Page, link: string) {
  await openPage(page, link)
  await expect(page.getByRole('heading', { level: 1, name: link })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
}
