import { readFileSync } from 'node:fs'
import { expect, test } from './helpers'

type LibraryProtocol = {
  id: string
  title: string
  level: number
  method: string
  scope: string | null
  protocol: { atlas_node: string; execution: { mode: string } } | null
}

test('Lote Accelerated 19: biblioteca de protocolos com filtros no endereço, atalho por nó da matriz unificada e 320 px', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE19_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())
  const narrativeSentinel = 'SENTINELA_LOTE19_NARRATIVA_1919'
  const entryRes = await page.request.post('/api/personal/entries', {
    headers: { Origin: baseURL! },
    data: {
      id: '99999999-9999-4999-8999-999999999919',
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
  const forNode = (node: string) => protocols.filter((p) => declares(p, node))

  const hash = () => page.evaluate(() => window.location.hash)
  const library = page.getByRole('region', { name: 'Protocolos originais', exact: true })
  const level = library.getByLabel('Nível mínimo do protocolo')
  const method = library.getByLabel('Método do protocolo')
  const mode = library.getByLabel('Modo de execução')
  const scope = library.locator('.protocol-explorer-filters select').nth(3)
  const search = library.getByLabel('Buscar protocolo, escopo ou característica')
  const count = () => library.locator('#protocol-dist-title')
  const details = library.locator(':scope > details.panel')
  const distribution = (n: number) => 'Distribuição descritiva da fatia (' + n + ' de ' + protocols.length + ' protocolos)'
  const noOverflow = async () => {
    const size = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth)
  }
  const exportJson = async () => {
    const download = page.waitForEvent('download')
    await library.getByRole('button', { name: 'Exportar fatia JSON' }).click()
    const file = await (await download).path()
    expect(file).not.toBeNull()
    return JSON.parse(readFileSync(file!, 'utf-8'))
  }

  await page.setViewportSize({ width: 320, height: 740 })

  // Sem parâmetros: comportamento inicial preservado (nível 1) e endereço sem consulta
  await page.goto('/#biblioteca')
  await expect(library).toBeVisible()
  await expect(level).toHaveValue('1')
  await expect(count()).toHaveText(distribution(protocols.filter((p) => p.level === 1).length))
  await expect(library.getByTestId('protocol-library-filter-address-value')).toHaveText('#biblioteca')
  await expect.poll(hash).toBe('#biblioteca')
  const initialExport = await exportJson()
  expect(Object.keys(initialExport.filters)).toEqual(['level', 'method', 'mode', 'scope', 'query'])

  // Nó declarado apenas como característica do Atlas, com protocolos fora do nível 1
  const node = protocols
    .map((p) => p.protocol?.atlas_node ?? '')
    .filter(Boolean)
    .sort()
    .find((candidate) => {
      const rows = forNode(candidate)
      return rows.length >= 2 && rows.length <= 8 &&
        rows.every((p) => p.scope !== candidate) &&
        rows.some((p) => p.level !== 1) &&
        new Set(rows.map((p) => p.level)).size >= 2
    })
  expect(node).toBeTruthy()
  const nodeId = node!
  const expected = forNode(nodeId)

  // Atalho "Protocolos" do cruzamento da matriz unificada
  await page.goto('/#matriz-unificada?' + new URLSearchParams({ busca: nodeId }).toString())
  const rows = page.locator('[data-testid="unified-crosswalk-table"] tbody tr')
  await expect(rows.first()).toBeVisible()
  let index = -1
  const ids = await rows.locator('td:first-child code').allTextContents()
  index = ids.findIndex((id) => id.trim() === nodeId)
  expect(index).toBeGreaterThanOrEqual(0)
  const row = rows.nth(index)
  await expect(row.locator('td').nth(3)).toHaveText(String(expected.length))
  const link = row.getByRole('link', { name: /^Protocolos HMAA que declaram o nó / })
  const target = '#biblioteca?' + new URLSearchParams({ nivel: 'todos', constructo: nodeId }).toString()
  await expect(link).toHaveAttribute('href', target)
  await expect(link).toHaveText('Protocolos')
  await noOverflow()
  await link.click()

  const cut = library.getByTestId('protocol-library-construct-filter')
  await expect(cut).toBeVisible()
  await expect(cut).toContainText(nodeId)
  await expect(cut).toContainText('Recorte estritamente descritivo')
  await expect.poll(hash).toBe(target)
  await expect(level).toHaveValue('todos')
  await expect(library.getByTestId('protocol-library-construct-count')).toHaveText(String(expected.length))
  await expect(count()).toHaveText(distribution(expected.length))
  await expect(details.locator(':scope > summary')).toHaveText(expected.map((p) => p.title))
  await noOverflow()

  const cutExport = await exportJson()
  expect(cutExport.filters).toEqual({ level: 'todos', method: 'todos', mode: 'todos', scope: 'todos', query: '', construct: nodeId })
  expect(cutExport.protocols.map((p: { id: string }) => p.id)).toEqual(
    expected.map((p) => p.id).sort((a, b) => a.localeCompare(b, 'en')),
  )

  // Combinação com os demais filtros e reabertura após recarregar
  const first = expected[0]
  await level.selectOption(String(first.level))
  await method.selectOption(first.method)
  const firstMode = first.protocol?.execution.mode ?? 'todos'
  await mode.selectOption(firstMode)
  await scope.selectOption(first.scope!)
  await search.fill(first.id)
  const combined = [
    ['nivel', String(first.level)],
    ['metodo', first.method],
    ['modo', firstMode],
    ['escopo', first.scope!],
    ['busca', first.id],
    ['constructo', nodeId],
  ].filter(([key, value]) => !(key === 'nivel' && value === '1'))
  const combinedHash = '#biblioteca?' + new URLSearchParams(combined).toString()
  await expect.poll(hash).toBe(combinedHash)
  const combinedCount = expected.filter((p) =>
    p.level === first.level && p.method === first.method &&
    (p.protocol?.execution.mode ?? '') === firstMode && p.scope === first.scope,
  )
  // A busca pelo identificador pode alcançar outros protocolos; restringe a conferência ao identificador escolhido.
  const labels = new Map<string, string>((foundation.ontology.nodes as { id: string; label: string }[]).map((n) => [n.id, n.label]))
  const matching = combinedCount.filter((p) => [
    p.id, p.title, (p as LibraryProtocol & { instruction?: string }).instruction ?? '',
    p.scope ?? '', p.scope ? (labels.get(p.scope) ?? '') : '', p.protocol?.atlas_node ?? '',
  ].join(' ').toLowerCase().includes(first.id.toLowerCase()))
  expect(matching.length).toBeGreaterThan(0)
  await expect(count()).toHaveText(distribution(matching.length))
  await page.reload()
  await expect(level).toHaveValue(String(first.level))
  await expect(method).toHaveValue(first.method)
  await expect(mode).toHaveValue(firstMode)
  await expect(scope).toHaveValue(first.scope!)
  await expect(search).toHaveValue(first.id)
  await expect(cut).toContainText(nodeId)
  await expect(count()).toHaveText(distribution(matching.length))
  await expect(library.getByTestId('protocol-library-filter-address-value')).toHaveText(combinedHash)
  await noOverflow()

  // Volta ao cruzamento com a busca pelo mesmo nó; voltar no navegador reabre o recorte
  await library.getByRole('link', { name: 'Voltar ao cruzamento da matriz unificada' }).click()
  await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
  await expect(page.getByTestId('unified-filter-query')).toHaveValue(nodeId)
  await page.goBack()
  await expect(cut).toContainText(nodeId)
  await expect.poll(hash).toBe(combinedHash)

  // Navegação pelo endereço na mesma página
  await page.evaluate((value) => { window.location.hash = value }, target)
  await expect(count()).toHaveText(distribution(expected.length))
  await expect(search).toHaveValue('')

  // Remover apenas o recorte por nó mantém os demais filtros
  await library.getByTestId('protocol-library-construct-clear').click()
  await expect(cut).toHaveCount(0)
  await expect.poll(hash).toBe('#biblioteca?nivel=todos')
  await expect(count()).toHaveText(distribution(protocols.length))

  // Limpar volta ao estado inicial
  await library.getByRole('button', { name: 'Limpar filtros', exact: true }).click()
  await expect.poll(hash).toBe('#biblioteca')
  await expect(level).toHaveValue('1')

  // Valores desconhecidos são ignorados e retirados do endereço
  await page.evaluate(() => {
    window.location.hash = '#biblioteca?nivel=inexistente&metodo=inexistente&modo=inexistente&escopo=inexistente&constructo=inexistente-lote19&outro=1'
  })
  await expect.poll(hash).toBe('#biblioteca')
  await expect(cut).toHaveCount(0)
  await expect(level).toHaveValue('1')
  await noOverflow()

  // A biblioteca incorporada às avaliações modulares não grava filtros no endereço
  await page.goto('/#avaliacoes-modulares')
  const embedded = page.locator('details.history').filter({ has: page.locator('summary', { hasText: 'Biblioteca de protocolos originais' }) })
  await expect(embedded).toHaveCount(1)
  await expect(embedded.getByTestId('protocol-library-filter-address')).toHaveCount(0)
  expect((await hash()).startsWith('#avaliacoes-modulares')).toBe(true)

  expect(await page.content()).not.toContain('SENTINELA_LOTE19_ALIAS')
  expect(await page.content()).not.toContain(narrativeSentinel)
  expect(errors).toEqual([])
})
