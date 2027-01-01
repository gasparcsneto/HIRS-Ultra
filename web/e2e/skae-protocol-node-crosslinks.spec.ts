import { expect, test } from './helpers'

type LibraryProtocol = {
  id: string
  title: string
  scope: string | null
  protocol: { atlas_node: string } | null
}

test('Lote Accelerated 20: atalhos recíprocos por nó entre a linhagem SKAE e a biblioteca de protocolos', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE20_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())
  const narrativeSentinel = 'SENTINELA_LOTE20_NARRATIVA_2020'
  const entryRes = await page.request.post('/api/personal/entries', {
    headers: { Origin: baseURL! },
    data: {
      id: '99999999-9999-4999-8999-999999999920',
      activity_id: 'diario',
      activity_version: '1.0.0',
      narrative: narrativeSentinel,
    },
  })
  expect([200, 409]).toContain(entryRes.status())

  const foundationRes = await page.request.get('/api/foundation')
  expect(foundationRes.status()).toBe(200)
  const foundation = await foundationRes.json()
  const protocols: LibraryProtocol[] = foundation.hmaa_library.protocols
  const declares = (p: LibraryProtocol, node: string) => p.scope === node || p.protocol?.atlas_node === node

  const hash = () => page.evaluate(() => window.location.hash)
  const noOverflow = async () => {
    const size = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth)
  }
  const lineage = page.locator('#linhagem-skae')
  const library = page.getByRole('region', { name: 'Protocolos originais', exact: true })

  // Nó com protocolos HMAA e fichas SKAE declarados, obtido da própria matriz unificada
  await page.goto('/#matriz-unificada?cobertura=protocolo_e_skae')
  await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
  const firstRow = page.locator('[data-testid="unified-crosswalk-table"] tbody tr').first()
  await expect(firstRow).toBeVisible()
  const nodeId = ((await firstRow.locator('td').first().locator('code').textContent()) ?? '').trim()
  expect(nodeId).not.toBe('')
  const declaredSkae = Number(await firstRow.locator('td').nth(4).textContent())
  expect(declaredSkae).toBeGreaterThan(0)
  const declaredProtocols = protocols.filter((p) => declares(p, nodeId)).length

  await page.setViewportSize({ width: 320, height: 740 })

  // Linhagem SKAE recortada pelo constructo: atalho para a biblioteca de protocolos com o mesmo nó
  const skaeHash = '#catalogo?constructo=' + encodeURIComponent(nodeId)
  await page.goto('/' + skaeHash)
  const skaeCut = lineage.getByTestId('skae-lineage-construct-filter')
  await expect(skaeCut).toBeVisible()
  await expect.poll(hash).toBe(skaeHash)
  const toProtocols = skaeCut.getByTestId('skae-lineage-construct-protocols-link')
  const libraryHash = '#biblioteca?' + new URLSearchParams({ nivel: 'todos', constructo: nodeId }).toString()
  await expect(toProtocols).toHaveAttribute('href', libraryHash)
  await expect(toProtocols).toHaveText('Protocolos HMAA que declaram este constructo')
  await noOverflow()
  await toProtocols.click()

  const libraryCut = library.getByTestId('protocol-library-construct-filter')
  await expect(libraryCut).toBeVisible()
  await expect.poll(hash).toBe(libraryHash)
  await expect(library.getByTestId('protocol-library-construct-count')).toHaveText(String(declaredProtocols))
  await expect(library.getByLabel('Nível mínimo do protocolo')).toHaveValue('todos')

  // Biblioteca recortada pelo nó: atalho de volta para a linhagem SKAE com o mesmo constructo
  const toSkae = libraryCut.getByTestId('protocol-library-construct-skae-link')
  await expect(toSkae).toHaveAttribute('href', skaeHash)
  await expect(toSkae).toHaveText('Fichas SKAE que declaram este nó')
  await noOverflow()
  await toSkae.click()
  await expect(skaeCut).toBeVisible()
  await expect.poll(hash).toBe(skaeHash)
  await expect(skaeCut).toContainText(nodeId)
  await expect(skaeCut).toContainText('Fichas deste recorte: ' + declaredSkae)
  await noOverflow()

  // Os atalhos já existentes do recorte continuam presentes
  await expect(skaeCut.getByRole('link', { name: 'Voltar ao cruzamento da matriz unificada' })).toBeVisible()
  await expect(skaeCut.getByRole('button', { name: 'Remover recorte por constructo' })).toBeVisible()

  // Sem recorte por constructo, o atalho novo não aparece na linhagem SKAE
  await page.goto('/#catalogo')
  await expect(lineage.getByTestId('skae-lineage-filter-address-value')).toHaveText('#catalogo')
  await expect(lineage.getByTestId('skae-lineage-construct-protocols-link')).toHaveCount(0)

  expect(await page.content()).not.toContain('SENTINELA_LOTE20_ALIAS')
  expect(await page.content()).not.toContain(narrativeSentinel)
  expect(errors).toEqual([])
})
