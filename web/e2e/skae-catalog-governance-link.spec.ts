import { expect, test } from './helpers'

test('Lote Accelerated 21: atalho da linhagem SKAE abre a auditoria de catálogos da Análise, inclusive pelo endereço antigo', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE21_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())
  const narrativeSentinel = 'SENTINELA_LOTE21_NARRATIVA_2021'
  const entryRes = await page.request.post('/api/personal/entries', {
    headers: { Origin: baseURL! },
    data: {
      id: '99999999-9999-4999-8999-999999999921',
      activity_id: 'diario',
      activity_version: '1.0.0',
      narrative: narrativeSentinel,
    },
  })
  expect([200, 409]).toContain(entryRes.status())

  const noOverflow = async () => {
    const size = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth)
  }
  const noSentinels = async () => {
    const text = await page.locator('body').innerText()
    expect(text).not.toContain('SENTINELA_LOTE21_ALIAS')
    expect(text).not.toContain(narrativeSentinel)
  }
  // A seção de destino existe e é a verificação offline das auditorias de catálogos, que inclui catalog-governance-summary/v1.
  const expectCatalogAuditReached = async () => {
    const section = page.locator('#auditoria-catalogos')
    await expect(section).toBeVisible()
    await expect(section).toBeFocused()
    await expect(section.getByRole('heading', { name: 'Verificação offline de auditorias de catálogos (WebCrypto)' })).toBeVisible()
    await expect(page).toHaveURL(/#analise\?secao=auditoria-catalogos$/)
    expect(await page.locator('#governanca-catalogos').count()).toBe(0)
  }

  await page.setViewportSize({ width: 320, height: 740 })

  // 1) Atalho da linhagem SKAE
  await page.goto('/#catalogo')
  const explorer = page.locator('#linhagem-skae')
  const link = explorer.getByRole('link', { name: /Abrir auditoria de governança dos catálogos na Análise/ })
  await expect(link).toBeVisible()
  await expect(link).toHaveAttribute('href', '#analise?secao=auditoria-catalogos')
  await noOverflow()
  await link.click()
  await expectCatalogAuditReached()
  await noOverflow()
  await noSentinels()

  // 2) Endereço antigo, copiado ou salvo antes deste lote, é levado à mesma seção e ao endereço canônico.
  await page.goto('/#painel')
  await page.goto('/#analise?secao=governanca-catalogos')
  await expectCatalogAuditReached()
  await noOverflow()
  await noSentinels()

  // 3) O endereço canônico continua abrindo a mesma seção.
  await page.goto('/#painel')
  await page.goto('/#analise?secao=auditoria-catalogos')
  await expectCatalogAuditReached()

  expect(errors).toEqual([])
})
