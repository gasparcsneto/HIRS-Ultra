import { readFile } from 'node:fs/promises'
import { expect, openPage, test, visit } from './helpers'

test('análise descritiva exibe gráficos SVG, filtros, proveniência e abstenção sem erros', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  const post = (path: string, data: unknown) => request.post(path, { headers, data })
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })

  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético análise', accepted: true, consent_version: '1.0.0',
  })).status()).toBe(204)

  const dpeOne = '11111111-1111-4111-8111-111111111111'
  const dpeTwo = '22222222-2222-4222-8222-222222222222'
  const diaryOne = '33333333-3333-4333-8333-333333333333'
  expect((await post('/api/dpe/import', {
    id: dpeOne, channel: 'texto_colado', context: 'estudo', accepted: true, consent_version: '1.0.0',
    content: { kind: 'texto', text: 'Observação digital sintética em contexto de estudo.' },
  })).status()).toBe(201)
  expect((await post('/api/dpe/import', {
    id: dpeTwo, channel: 'texto_colado', context: 'trabalho', accepted: true, consent_version: '1.0.0',
    content: { kind: 'texto', text: 'Observação digital sintética em contexto de trabalho.' },
  })).status()).toBe(201)
  expect((await post('/api/personal/entries', {
    id: diaryOne, activity_id: 'trajetoria', activity_version: '1.0.0',
    context: 'estudo', narrative: 'Registro sintético de caderno com direção contrária declarada.',
  })).status()).toBe(200)

  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-inibicao-resposta', node_version: 1, source_id: dpeOne,
    method: 'dpe', direction: 'relacionada', accepted: true,
  })).status()).toBe(204)
  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-inibicao-resposta', node_version: 1, source_id: diaryOne,
    method: 'caderno', direction: 'contraria', accepted: true,
  })).status()).toBe(204)
  expect((await post('/api/personal/evidence', {
    node_id: 'verbal-serie', node_version: 1, source_id: dpeTwo,
    method: 'dpe', direction: 'inconclusiva', accepted: true,
  })).status()).toBe(204)

  await page.goto('/')
  await openPage(page, 'Análise')
  await expect(page.getByRole('heading', { level: 1, name: 'Análise' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Elementos com vínculos por método' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cobertura por macrodomínio do Atlas' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Situação declarada dos vínculos' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Contextos declarados' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Datas disponíveis das fontes' })).toBeVisible()

  // Verifica gráficos SVG descritivos visíveis, proveniência explícita e abstenção de inferência conjunta.
  expect(await page.locator('.analysis-view svg.coverage-chart').count()).toBeGreaterThanOrEqual(6)
  expect(await page.locator('.analysis-view svg.temporal-span-svg').count()).toBe(2)
  await expect(page.getByText('/api/personal/evidence/coverage')).toBeVisible()
  await expect(page.getByText(/abstenção de inferência conjunta/i)).toBeVisible()
  await expect(page.getByText(/não combinam métodos em escore/i)).toBeVisible()
  await expect(page.getByText(/não sustentam diagnóstico/i)).toBeVisible()

  // Verifica layout sem estouro horizontal no viewport padrão e em 320px.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )

  // Verifica interação dos filtros descritivos (vínculo contrário declarado e limpeza).
  await page.getByLabel('Mostrar apenas elementos com vínculo contrário declarado').check()
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(1)
  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(2)

  // Verifica filtros por método e contexto.
  await page.getByRole('combobox', { name: 'Método' }).selectOption('caderno')
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(1)
  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(2)
  await page.getByRole('combobox', { name: 'Contexto' }).selectOption('trabalho')
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(1)
  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(2)
  expect(errors).toEqual([])
})

test('painel exibe estado vazio antes do plano e gráficos SVG descritivos com plano sintético configurado', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  const post = (path: string, data: unknown) => request.post(path, { headers, data })
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })

  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético painel', accepted: true, consent_version: '1.0.0',
  })).status()).toBe(204)

  // Antes de configurar o plano (revision === 0), exibe estado vazio explícito sem gráficos de cobertura.
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Gráficos descritivos do plano' })).toBeVisible()
  await expect(page.getByText(/não representam escore/i)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cobertura por macrodomínio' })).toHaveCount(0)

  // Configura um plano sintético (revision > 0) e vincula uma observação sintética.
  const scope = 'rdoc-controle-cognitivo'
  const { settings } = await (await request.get('/api/personal/hmaa')).json()
  Object.assign(settings, {
    level: 2, focus: scope, methods: ['observacao'], minutes: 40, effort: 6,
    context: 'estudo', temporality: { mode: 'longitudinal', interval_days: 1 },
  })
  expect((await post('/api/personal/hmaa', { settings, revision: 0 })).status()).toBe(204)

  const dpeSource = '44444444-4444-4444-8444-444444444444'
  expect((await post('/api/dpe/import', {
    id: dpeSource, channel: 'texto_colado', context: 'estudo', accepted: true, consent_version: '1.0.0',
    content: { kind: 'texto', text: 'Observação sintética para cobertura no painel.' },
  })).status()).toBe(201)
  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-inibicao-resposta', node_version: 1, source_id: dpeSource,
    method: 'dpe', direction: 'relacionada', accepted: true,
  })).status()).toBe(204)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Cobertura por macrodomínio' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Execução registrada' })).toBeVisible()
  expect(await page.locator('.charts-row svg.coverage-chart').count()).toBeGreaterThanOrEqual(3)
  await expect(page.getByText('Não representam escore, nível ou precisão psicométrica.')).toBeVisible()
  await expect(page.getByText(/A precisão psicométrica permanece indeterminada./).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Abrir análise descritiva completa' })).toBeVisible()

  // Verifica ausência de estouro horizontal no viewport atual e em 320px.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})

test('análise suporta cross-filtering nas barras SVG, detalhamento por elemento e exportação descritiva JSON/CSV', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  const post = (path: string, data: unknown) => request.post(path, { headers, data })
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })

  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético cross-filter', accepted: true, consent_version: '1.0.0',
  })).status()).toBe(204)

  const dpeOne = '55555555-5555-4555-8555-555555555555'
  const dpeTwo = '66666666-6666-4666-8666-666666666666'
  const diaryOne = '77777777-7777-4777-8777-777777777777'
  expect((await post('/api/dpe/import', {
    id: dpeOne, channel: 'texto_colado', context: 'estudo', accepted: true, consent_version: '1.0.0',
    content: { kind: 'texto', text: 'Observação digital sintética para cross-filtering.' },
  })).status()).toBe(201)
  expect((await post('/api/dpe/import', {
    id: dpeTwo, channel: 'texto_colado', context: 'trabalho', accepted: true, consent_version: '1.0.0',
    content: { kind: 'texto', text: 'Observação digital sintética em trabalho.' },
  })).status()).toBe(201)
  expect((await post('/api/personal/entries', {
    id: diaryOne, activity_id: 'trajetoria', activity_version: '1.0.0',
    context: 'estudo', narrative: 'Registro sintético de caderno contrário declarado.',
  })).status()).toBe(200)

  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-inibicao-resposta', node_version: 1, source_id: dpeOne,
    method: 'dpe', direction: 'relacionada', accepted: true,
  })).status()).toBe(204)
  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-inibicao-resposta', node_version: 1, source_id: diaryOne,
    method: 'caderno', direction: 'contraria', accepted: true,
  })).status()).toBe(204)
  expect((await post('/api/personal/evidence', {
    node_id: 'verbal-serie', node_version: 1, source_id: dpeTwo,
    method: 'dpe', direction: 'inconclusiva', accepted: true,
  })).status()).toBe(204)

  await page.goto('/')
  await openPage(page, 'Análise')
  await expect(page.getByRole('heading', { level: 1, name: 'Análise' })).toBeVisible()

  // 1. Cross-filtering clicando e via teclado (Enter) nas barras SVG.
  const cadernoBar = page.locator('.chart-bar-button', { hasText: 'Caderno ou entrevista' })
  await cadernoBar.click()
  await expect(cadernoBar).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Remover filtro Método: Caderno ou entrevista/ })).toBeVisible()

  // Desativa o filtro via teclado (Enter).
  await cadernoBar.focus()
  await page.keyboard.press('Enter')
  await expect(cadernoBar).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(2)

  // Cross-filtering por situação declarada (inconclusiva) e contexto (trabalho).
  const inconclusivaBar = page.locator('.chart-bar-button', { hasText: 'Vínculos inconclusivos' })
  await inconclusivaBar.click()
  await expect(inconclusivaBar).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(1)
  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(2)

  const trabalhoBar = page.locator('.chart-bar-button', { hasText: /^trabalho/ })
  await trabalhoBar.click()
  await expect(trabalhoBar).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(1)
  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await expect(page.locator('.analysis-view svg.temporal-span-svg')).toHaveCount(2)

  // 2. Detalhamento descritivo por elemento + busca + link profundo para o Atlas.
  await expect(page.getByRole('heading', { name: 'Detalhamento descritivo por elemento' })).toBeVisible()
  await expect(page.getByText(/Ordem alfabética do catálogo.*sem classificação, escore ou hierarquia de evidência/i)).toBeVisible()
  const searchBox = page.getByLabel('Filtrar elementos por nome ou identificador')
  await searchBox.fill('rdoc-inibicao-resposta')
  await expect(page.locator('.element-breakdown-card')).toHaveCount(1)
  const firstCard = page.locator('.element-breakdown-card').first()
  await firstCard.locator('summary').click()
  await expect(firstCard.getByText('rdoc-inibicao-resposta')).toBeVisible()
  await expect(firstCard.getByText('2 vínculos no total (1 relacionado, 1 contrário declarado, 0 inconclusivos)')).toBeVisible()
  await expect(firstCard.getByRole('link', { name: 'Abrir elemento no Atlas' })).toHaveAttribute('href', /#atlas/)

  // 3. Exportação descritiva client-side (JSON e CSV) com proveniência e abstenção.
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar recorte descritivo (JSON)' }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-analise-descritiva-\d{4}-\d{2}-\d{2}\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonRaw = ''
  if (jsonStream) {
    for await (const chunk of jsonStream) jsonRaw += chunk.toString('utf8')
  }
  const snapshot = JSON.parse(jsonRaw)
  expect(snapshot.schema).toBe('hirs-ultra.analysis.descriptive-snapshot/v1')
  expect(snapshot.provenance.endpoint).toBe('/api/personal/evidence/coverage')
  expect(snapshot.scientific_abstention).toMatch(/Não combinam métodos em escore/i)
  expect(snapshot.scientific_abstention).toMatch(/não sustentam diagnóstico/i)
  expect(snapshot.elements).toHaveLength(1)
  expect(snapshot.elements[0].node_id).toBe('rdoc-inibicao-resposta')

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar recorte descritivo (CSV)' }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-analise-descritiva-\d{4}-\d{2}-\d{2}\.csv$/)
  const csvStream = await csvDownload.createReadStream()
  let csvRaw = ''
  if (csvStream) {
    for await (const chunk of csvStream) csvRaw += chunk.toString('utf8')
  }
  expect(csvRaw).toContain('# proveniencia: /api/personal/evidence/coverage')
  expect(csvRaw).toContain('# abstencao_cientifica:')
  expect(csvRaw).toContain('rdoc-inibicao-resposta')

  // 4. Verifica ausência de estouro horizontal em 320px e zero erros.
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})

test('análise exibe lacunas de cobertura do Atlas, matriz elemento × método e filtro por origem da data', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  const post = (path: string, data: unknown) => request.post(path, { headers, data })
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })

  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético lacunas matriz', accepted: true, consent_version: '1.0.0',
  })).status()).toBe(204)

  const dpeSource = '88888888-8888-4888-8888-888888888888'
  const diarySource = '99999999-9999-4999-8999-999999999999'
  expect((await post('/api/dpe/import', {
    id: dpeSource, channel: 'texto_colado', context: 'estudo', accepted: true, consent_version: '1.0.0',
    content: { kind: 'texto', text: 'Observação digital sintética para matriz e lacunas.' },
  })).status()).toBe(201)
  expect((await post('/api/personal/entries', {
    id: diarySource, activity_id: 'trajetoria', activity_version: '1.0.0',
    context: 'trabalho', narrative: 'Registro sintético de caderno para origem da data.',
  })).status()).toBe(200)

  // Vincula dois elementos distintos: um com DPE + Caderno e outro apenas com DPE.
  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-inibicao-resposta', node_version: 1, source_id: dpeSource,
    method: 'dpe', direction: 'relacionada', accepted: true,
  })).status()).toBe(204)
  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-inibicao-resposta', node_version: 1, source_id: diarySource,
    method: 'caderno', direction: 'contraria', accepted: true,
  })).status()).toBe(204)
  expect((await post('/api/personal/evidence', {
    node_id: 'verbal-serie', node_version: 1, source_id: dpeSource,
    method: 'dpe', direction: 'relacionada', accepted: true,
  })).status()).toBe(204)

  await page.goto('/#analise')

  // 1. Lacunas descritivas de cobertura do Atlas por macrodomínio.
  await expect(page.getByRole('heading', { name: 'Lacunas descritivas de cobertura do Atlas' })).toBeVisible()
  await expect(page.getByText(/Ausência de vínculo indica apenas ausência de registro no recorte atual/i)).toBeVisible()
  await expect(page.getByText(/com vínculos · \d+ ainda sem vínculos/i).first()).toBeVisible()

  // 2. Matriz descritiva elemento × método com aviso de não independência.
  await expect(page.getByRole('heading', { name: 'Matriz descritiva elemento × método' })).toBeVisible()
  const matrixTable = page.locator('table.analysis-matrix')
  await expect(matrixTable).toBeVisible()
  await expect(matrixTable.locator('tbody tr')).toHaveCount(2)
  await expect(page.getByText(/Não implica independência estatística, concordância, convergência nem maior confiança psicométrica/i)).toBeVisible()

  // 3. Origem declarada da data das fontes: cross-filtering via barra SVG e recuperação de estado vazio.
  await expect(page.getByRole('heading', { name: 'Origem declarada da data das fontes' })).toBeVisible()
  const diaryOriginBar = page.locator('figure[aria-labelledby="chart-date-origin-title"] button.chart-bar-button', {
    hasText: 'Entrada salva (UTC)',
  })
  await expect(diaryOriginBar).toBeVisible()
  await diaryOriginBar.click()
  await expect(diaryOriginBar).toHaveAttribute('aria-pressed', 'true')
  await expect(matrixTable.locator('tbody tr')).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Remover filtro Origem da data: Entrada salva \(UTC\)/i })).toBeVisible()

  // Exportação JSON e CSV inclui date_origin, date_origins e atlas_coverage_gaps.
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar recorte descritivo (JSON)' }).click(),
  ])
  const jsonStream = await jsonDownload.createReadStream()
  let jsonRaw = ''
  if (jsonStream) {
    for await (const chunk of jsonStream) jsonRaw += chunk.toString('utf8')
  }
  const snapshot = JSON.parse(jsonRaw)
  expect(snapshot.active_filters.date_origin).toBe('Entrada salva (UTC)')
  expect(snapshot.date_origin_summary.length).toBeGreaterThanOrEqual(1)
  expect(snapshot.atlas_coverage_gaps.total_active_characteristics).toBeGreaterThan(0)
  expect(snapshot.atlas_coverage_gaps.absence_note).toMatch(/Ausência de vínculo/i)
  expect(snapshot.elements).toHaveLength(1)
  expect(snapshot.elements[0].date_origins).toContain('Entrada salva (UTC)')

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar recorte descritivo (CSV)' }).click(),
  ])
  const csvStream = await csvDownload.createReadStream()
  let csvRaw = ''
  if (csvStream) {
    for await (const chunk of csvStream) csvRaw += chunk.toString('utf8')
  }
  expect(csvRaw).toContain('origem_data=Entrada salva (UTC)')
  expect(csvRaw).toContain('# lacunas_atlas_resumo:')
  expect(csvRaw).toContain('date_origins')

  // Estado vazio filtrado com recuperação em um clique.
  await page.getByRole('combobox', { name: 'Contexto' }).selectOption('trabalho')
  await page.getByLabel('Filtrar elementos por nome ou identificador').fill('termo-inexistente-sintetico')
  await expect(page.getByRole('button', { name: 'Limpar busca' })).toBeVisible()
  await page.getByRole('button', { name: 'Limpar busca' }).click()
  await expect(matrixTable.locator('tbody tr')).toHaveCount(1)

  // 4. Sem estouro horizontal da página em 320x740 (mesmo com a matriz renderizada) e zero erros.
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})

test('análise sincroniza filtros na URL, navega do painel e do Atlas e exibe distribuição mensal', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  const post = (path: string, data: unknown) => request.post(path, { headers, data })
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })

  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético URL e navegação cruzada', accepted: true, consent_version: '1.0.0',
  })).status()).toBe(204)
  const { settings } = await (await request.get('/api/personal/hmaa')).json()
  Object.assign(settings, {
    level: 2, focus: 'rdoc-controle-cognitivo', methods: ['observacao'], minutes: 40, effort: 6,
    context: 'estudo', temporality: { mode: 'longitudinal', interval_days: 1 },
  })
  expect((await post('/api/personal/hmaa', { settings, revision: 0 })).status()).toBe(204)

  const dpeSource = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const diarySource = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  expect((await post('/api/dpe/import', {
    id: dpeSource, channel: 'texto_colado', context: 'estudo', accepted: true, consent_version: '1.0.0',
    content: { kind: 'texto', text: 'Observação digital sintética para sincronização de hash.' },
  })).status()).toBe(201)
  expect((await post('/api/personal/entries', {
    id: diarySource, activity_id: 'trajetoria', activity_version: '1.0.0',
    context: 'trabalho', narrative: 'Registro sintético de caderno para distribuição mensal.',
  })).status()).toBe(200)

  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-inibicao-resposta', node_version: 1, source_id: dpeSource,
    method: 'dpe', direction: 'relacionada', accepted: true,
  })).status()).toBe(204)
  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-inibicao-resposta', node_version: 1, source_id: diarySource,
    method: 'caderno', direction: 'contraria', accepted: true,
  })).status()).toBe(204)
  expect((await post('/api/personal/evidence', {
    node_id: 'verbal-serie', node_version: 1, source_id: dpeSource,
    method: 'dpe', direction: 'relacionada', accepted: true,
  })).status()).toBe(204)

  // 1. Navegação cruzada a partir do Painel (#painel) para #analise?macro=...
  await page.goto('/#painel')
  const analyzeMacroLink = page.getByRole('link', { name: 'Analisar macrodomínio' }).first()
  await expect(analyzeMacroLink).toBeVisible()
  await analyzeMacroLink.click()
  await expect(page.getByRole('heading', { name: 'Análise', level: 1 })).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.location.hash)).toMatch(/^#analise\?.*macro=/)

  // 2. Distribuição mensal, região live ARIA e sincronização de filtro na URL com persistência no reload.
  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#analise')
  await expect(page.getByRole('heading', { name: 'Distribuição mensal das datas disponíveis' })).toBeVisible()
  await expect(page.locator('.analysis-live-summary')).toContainText('Exibindo 2 de 2 elementos da revisão atual')

  await page.getByRole('combobox', { name: 'Método' }).selectOption('caderno')
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#analise?metodo=caderno')
  await expect(page.locator('.analysis-live-summary')).toContainText('Exibindo 1 de 2 elementos da revisão atual (1 filtro ativo)')

  await page.reload()
  await expect(page.getByRole('combobox', { name: 'Método' })).toHaveValue('caderno')
  await expect(page.locator('.analysis-live-summary')).toContainText('Exibindo 1 de 2 elementos da revisão atual (1 filtro ativo)')

  // Exportação JSON inclui monthly_distribution e prior_revision_omitted_count.
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar recorte descritivo (JSON)' }).click(),
  ])
  const jsonStream = await jsonDownload.createReadStream()
  let jsonRaw = ''
  if (jsonStream) {
    for await (const chunk of jsonStream) jsonRaw += chunk.toString('utf8')
  }
  const snapshot = JSON.parse(jsonRaw)
  expect(snapshot.provenance.omitted_previous_revision_rows).toBe(0)
  expect(snapshot.monthly_distribution.length).toBeGreaterThanOrEqual(1)
  expect(snapshot.monthly_distribution[0].month).toMatch(/^\d{4}-\d{2}$/)

  // 3. Navegação cruzada a partir do dossiê no Atlas (#atlas) para #analise?busca=...
  await page.goto('/#atlas?caracteristica=rdoc-inibicao-resposta')
  await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
  const atlasToAnalysis = page.getByRole('link', { name: 'Abrir na Análise descritiva' })
  await expect(atlasToAnalysis).toBeVisible()
  await atlasToAnalysis.click()
  await expect(page.getByRole('heading', { name: 'Análise', level: 1 })).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.location.hash)).toMatch(/^#analise\?busca=/)
  await expect(page.locator('.analysis-live-summary')).toContainText('Exibindo 1 de 2 elementos da revisão atual')

  // 4. Sem estouro horizontal em 320x740 no Painel e na Análise, com zero erros.
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  await page.goto('/#painel')
  await expect(page.getByRole('heading', { name: 'Minha investigação' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})

test('análise exibe auditoria longitudinal, filtro por tipo de registro, repetições por ocasião e exportação JSON/CSV', async ({ page, request, baseURL }) => {
  const errors: string[] = []
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', (error) => errors.push(error.message))

  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', { headers, data: {
    alias: 'Participante Longitudinal Sintético',
    consent_version: '1.0.0',
    accepted: true,
  } })).status()).toBe(204)

  const diaryId = crypto.randomUUID()
  expect((await request.post('/api/personal/entries', { headers, data: {
    id: diaryId,
    activity_id: 'trajetoria',
    activity_version: '1.0.0',
    context: 'estudo',
    narrative: 'Registro sintético de controle inibitório em estudo.',
  } })).status()).toBe(200)

  const extId1 = crypto.randomUUID()
  const extId2 = crypto.randomUUID()
  for (const [id, assessed_on] of [[extId1, '2026-04-02'], [extId2, '2026-04-12']] as const) {
    expect((await request.post('/api/personal/assessments', { headers, data: {
      id,
      accepted: true,
      consent_version: '1.0.0',
      result: {
        instrument: 'Avaliação externa sintética longitudinal',
        edition: 'teste',
        measure: 'Contagem',
        reported_value: 10,
        unit: 'unidades',
        assessed_on,
        professional_reference: 'Referência sintética',
      },
    } })).status()).toBe(200)
  }

  const dossier = await (await request.get('/api/personal/evidence/rdoc-inibicao-resposta')).json()
  const rev = dossier.node.version

  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: 'rdoc-inibicao-resposta', node_version: rev, source_id: diaryId, method: 'caderno',
    direction: 'relacionada', accepted: true,
  } })).status()).toBe(204)
  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: 'rdoc-inibicao-resposta', node_version: rev, source_id: extId1, method: 'avaliacao_externa',
    direction: 'contraria', accepted: true,
  } })).status()).toBe(204)
  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: 'rdoc-inibicao-resposta', node_version: rev, source_id: extId2, method: 'avaliacao_externa',
    direction: 'inconclusiva', accepted: true,
  } })).status()).toBe(204)

  // Verificar contrato do endpoint /api/personal/evidence/timeline
  const timelineRes = await request.get('/api/personal/evidence/timeline')
  expect(timelineRes.status()).toBe(200)
  const timelineData = await timelineRes.json()
  expect(timelineData.version).toBe('1.0.0')
  expect(timelineData.inference).toBe('abstencao_sem_modelo_de_medicao_autorizado')
  expect(timelineData.independence).toBe('nao_estabelecida_pela_proveniencia')
  expect(timelineData.active_revision_links).toBe(3)
  expect(timelineData.distinct_sources).toBe(3)
  expect(timelineData.distinct_observation_dates).toBe(3)
  expect(timelineData.missing_context_links).toBe(2)
  expect(timelineData.result_kinds.observacao_descritiva).toBe(1)
  expect(timelineData.result_kinds.resultado_externo_declarado).toBe(2)

  await page.goto('/#analise')
  const longitudinal = page.locator('#auditoria-longitudinal')
  await expect(longitudinal).toBeVisible()
  await expect(longitudinal.getByRole('heading', { name: 'Auditoria longitudinal e multimétodo das observações' })).toBeVisible()
  await expect(longitudinal.getByText('3 · 3+ ocasiões distintas')).toBeVisible()
  await expect(longitudinal.locator('.timeline-entry')).toHaveCount(3)

  // Cross-filtering por tipo de registro via barra SVG + sincronização na URL (#analise?tipo=...)
  const extKindButton = longitudinal.getByRole('button', { name: /Resultado externo com proveniência declarada/i })
  await extKindButton.click()
  await expect(extKindButton).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('tipo=resultado_externo_declarado')
  await expect(longitudinal.locator('.timeline-entry')).toHaveCount(2)
  await expect(longitudinal.getByText('10 dias')).toBeVisible()

  // Persistência no reload
  await page.reload()
  await expect(page.locator('#auditoria-longitudinal .timeline-entry')).toHaveCount(2)
  await expect(page.locator('.active-filter-chips')).toContainText('Tipo de registro: Resultado externo com proveniência declarada')

  // Exportação longitudinal JSON e CSV
  const [tlJsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar linha do tempo (JSON)' }).click(),
  ])
  expect(tlJsonDownload.suggestedFilename()).toMatch(/^hirs-linha-do-tempo-descritiva-\d{4}-\d{2}-\d{2}\.json$/)
  const tlJsonStream = await tlJsonDownload.createReadStream()
  let tlJsonRaw = ''
  if (tlJsonStream) {
    for await (const chunk of tlJsonStream) tlJsonRaw += chunk.toString('utf8')
  }
  const tlSnapshot = JSON.parse(tlJsonRaw)
  expect(tlSnapshot.schema).toBe('hirs-ultra.analysis.longitudinal-timeline/v1')
  expect(tlSnapshot.provenance.endpoint).toBe('/api/personal/evidence/timeline')
  expect(tlSnapshot.provenance.inference).toBe('abstencao_sem_modelo_de_medicao_autorizado')
  expect(tlSnapshot.active_filters.result_kind).toBe('resultado_externo_declarado')
  expect(tlSnapshot.entries).toHaveLength(2)

  const [tlCsvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar linha do tempo (CSV)' }).click(),
  ])
  expect(tlCsvDownload.suggestedFilename()).toMatch(/^hirs-linha-do-tempo-descritiva-\d{4}-\d{2}-\d{2}\.csv$/)
  const tlCsvStream = await tlCsvDownload.createReadStream()
  let tlCsvRaw = ''
  if (tlCsvStream) {
    for await (const chunk of tlCsvStream) tlCsvRaw += chunk.toString('utf8')
  }
  expect(tlCsvRaw).toContain('schema=hirs-ultra.analysis.longitudinal-timeline/v1')
  expect(tlCsvRaw).toContain('resultado_externo_declarado')

  // Sem estouro horizontal em 320x740 e zero erros
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})

test('análise longitudinal suporta filtro de datas de/ate, episódios declarados por contexto, atalho de #historico e exportação enriquecida', async ({ page, request, baseURL }) => {
  const errors: string[] = []
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', (error) => errors.push(error.message))

  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', { headers, data: {
    alias: 'Participante Episódios Sintético',
    consent_version: '1.0.0',
    accepted: true,
  } })).status()).toBe(204)

  // Duas entradas no mesmo contexto ('estudo') para coexistência declarada (relacionada + contraria)
  const diaryRelId = crypto.randomUUID()
  const diaryConId = crypto.randomUUID()
  for (const [id, narrative] of [
    [diaryRelId, 'Registro sintético relacionado em estudo.'],
    [diaryConId, 'Registro sintético contrário no mesmo contexto de estudo.'],
  ] as const) {
    expect((await request.post('/api/personal/entries', { headers, data: {
      id,
      activity_id: 'trajetoria',
      activity_version: '1.0.0',
      context: 'estudo',
      narrative,
    } })).status()).toBe(200)
  }

  // Duas avaliações externas em datas distintas para filtro de intervalo de/ate
  const extEarlyId = crypto.randomUUID()
  const extMidId = crypto.randomUUID()
  for (const [id, assessed_on] of [[extEarlyId, '2026-03-10'], [extMidId, '2026-05-20']] as const) {
    expect((await request.post('/api/personal/assessments', { headers, data: {
      id,
      accepted: true,
      consent_version: '1.0.0',
      result: {
        instrument: 'Avaliação externa sintética de intervalo',
        edition: 'teste',
        measure: 'Contagem',
        reported_value: 7,
        unit: 'unidades',
        assessed_on,
        professional_reference: 'Referência sintética',
      },
    } })).status()).toBe(200)
  }

  const dossier = await (await request.get('/api/personal/evidence/rdoc-inibicao-resposta')).json()
  const rev = dossier.node.version

  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: 'rdoc-inibicao-resposta', node_version: rev, source_id: diaryRelId, method: 'caderno',
    direction: 'relacionada', accepted: true,
  } })).status()).toBe(204)
  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: 'rdoc-inibicao-resposta', node_version: rev, source_id: diaryConId, method: 'caderno',
    direction: 'contraria', accepted: true,
  } })).status()).toBe(204)
  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: 'rdoc-inibicao-resposta', node_version: rev, source_id: extEarlyId, method: 'avaliacao_externa',
    direction: 'relacionada', accepted: true,
  } })).status()).toBe(204)
  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: 'rdoc-inibicao-resposta', node_version: rev, source_id: extMidId, method: 'avaliacao_externa',
    direction: 'inconclusiva', accepted: true,
  } })).status()).toBe(204)

  // 1. Atalho direto de #historico para #analise?secao=auditoria-longitudinal
  await page.goto('/#historico')
  const shortcut = page.getByRole('link', { name: 'Abrir auditoria longitudinal na Análise' })
  await expect(shortcut).toBeVisible()
  await shortcut.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Análise' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('secao=auditoria-longitudinal')

  const longitudinal = page.locator('#auditoria-longitudinal')
  await expect(longitudinal).toBeVisible()
  await expect(longitudinal.locator('.timeline-entry')).toHaveCount(4)

  // 2. Episódios declarados por elemento e contexto com coexistência e abstenção explícita
  const episodes = page.locator('#episodios-declarados')
  await expect(episodes).toBeVisible()
  await expect(episodes).toContainText('Coexistência declarada de vínculos relacionados e contrários')
  await expect(episodes).toContainText('não estima concordância, confiabilidade, estabilidade temporal nem validade clínica')

  // 3. Intervalo inválido (de > ate) exibe aviso descritivo sem erro e permite limpeza
  const dateFromInput = longitudinal.getByLabel('De (data inicial)')
  const dateToInput = longitudinal.getByLabel('Até (data final)')
  await dateFromInput.fill('2026-06-01')
  await dateToInput.fill('2026-05-01')
  await expect(longitudinal.getByRole('alert')).toContainText('Intervalo de datas inválido na linha do tempo')
  await expect(longitudinal.locator('.timeline-entry')).toHaveCount(0)
  await longitudinal.getByRole('button', { name: 'Limpar datas' }).click()
  await expect(longitudinal.locator('.timeline-entry')).toHaveCount(4)

  // 4. Filtro de intervalo válido (de/ate) + sincronização na URL + chips + persistência no reload
  await dateFromInput.fill('2026-05-01')
  await dateToInput.fill('2026-05-31')
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('de=2026-05-01')
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('ate=2026-05-31')
  await expect(longitudinal.locator('.timeline-entry')).toHaveCount(1)
  await expect(page.locator('.active-filter-chips')).toContainText('De: 01/05/2026')
  await expect(page.locator('.active-filter-chips')).toContainText('Até: 31/05/2026')

  await page.reload()
  await expect(page.locator('#auditoria-longitudinal .timeline-entry')).toHaveCount(1)
  await expect(page.locator('.active-filter-chips')).toContainText('De: 01/05/2026')

  // 5. Exportação longitudinal JSON com date_from, date_to e declared_context_episodes
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar linha do tempo (JSON)' }).click(),
  ])
  const jsonStream = await jsonDownload.createReadStream()
  let jsonRaw = ''
  if (jsonStream) {
    for await (const chunk of jsonStream) jsonRaw += chunk.toString('utf8')
  }
  const snapshot = JSON.parse(jsonRaw)
  expect(snapshot.active_filters.date_from).toBe('2026-05-01')
  expect(snapshot.active_filters.date_to).toBe('2026-05-31')
  expect(snapshot.declared_context_episodes).toHaveLength(1)
  expect(snapshot.declared_context_episodes[0].inconclusive_links).toBe(1)

  // Remover chips restaura as 4 observações e a coexistência declarada no JSON
  await page.getByRole('button', { name: 'Remover filtro De: 01/05/2026' }).click()
  await page.getByRole('button', { name: 'Remover filtro Até: 31/05/2026' }).click()
  await expect(page.locator('#auditoria-longitudinal .timeline-entry')).toHaveCount(4)

  // 6. Sem estouro horizontal em 320x740 e zero erros
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})


test('HIPA: auditoria de proveniência expõe SHA-256 canônico, origem comum não independente, revisões e exportação reproduzível JSON/CSV', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  const post = (path: string, data: unknown) => request.post(path, { headers, data })
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })

  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético HIPA proveniência', accepted: true, consent_version: '1.0.0',
  })).status()).toBe(204)

  const sharedDpe = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const exclusiveDiary = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

  expect((await post('/api/dpe/import', {
    id: sharedDpe,
    channel: 'texto_colado',
    context: 'estudo',
    accepted: true,
    consent_version: '1.0.0',
    content: {
      kind: 'texto',
      text: 'Observação sintética compartilhada entre dois elementos para auditoria de proveniência HIPA.',
    },
  })).status()).toBe(201)

  expect((await post('/api/personal/entries', {
    id: exclusiveDiary,
    activity_id: 'trajetoria',
    activity_version: '1.0.0',
    context: 'trabalho',
    narrative: 'Registro sintético exclusivo de diário para auditoria HIPA.',
  })).status()).toBe(200)

  // Vincula a mesma fonte DPE a dois elementos distintos (origem comum -> não independente)
  for (const [node_id, direction] of [
    ['rdoc-agencia', 'relacionada'],
    ['rdoc-respostas-interrompidas', 'inconclusiva'],
  ] as const) {
    expect((await post('/api/personal/evidence', {
      node_id,
      node_version: 1,
      source_id: sharedDpe,
      method: 'dpe',
      direction,
      accepted: true,
    })).status()).toBe(204)
  }
  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-inibicao-resposta',
    node_version: 1,
    source_id: exclusiveDiary,
    method: 'caderno',
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  // Verifica contrato direto do endpoint /api/personal/evidence/provenance-audit
  const auditResp1 = await request.get('/api/personal/evidence/provenance-audit', { headers })
  expect(auditResp1.status()).toBe(200)
  const auditJson1 = await auditResp1.json()
  const auditResp2 = await request.get('/api/personal/evidence/provenance-audit', { headers })
  expect(auditResp2.status()).toBe(200)
  const auditJson2 = await auditResp2.json()
  expect(auditJson1.canonical_sha256).toMatch(/^[a-f0-9]{64}$/)
  expect(auditJson1.canonical_sha256).toBe(auditJson2.canonical_sha256)
  expect(auditJson1.inference).toBe('abstencao_sem_modelo_de_medicao_autorizado')
  expect(auditJson1.independence).toBe('nao_estabelecida_pela_proveniencia')
  expect(auditJson1.summary.shared_sources).toBe(1)

  // Valida atalho de #privacidade para #analise?secao=auditoria-proveniencia com foco na seção
  await page.goto('/#privacidade')
  const privacyShortcut = page.getByRole('link', { name: 'Abrir auditoria de proveniência na Análise' })
  await expect(privacyShortcut).toBeVisible()
  await privacyShortcut.click()
  await expect(page).toHaveURL(/#analise\?secao=auditoria-proveniencia/)
  await expect(page.getByRole('heading', { level: 1, name: 'Análise' })).toBeVisible()

  const section = page.locator('#auditoria-proveniencia')
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()
  await expect(section.getByTestId('provenance-canonical-sha256')).toHaveText(auditJson1.canonical_sha256)
  await expect(section).toContainText('Origem comum (não independente)')
  await expect(section).toContainText(sharedDpe)
  await expect(section).toContainText('Revisão vigente')
  await expect(section).toContainText('não representa escore, qualidade psicométrica, independência entre observações, concordância nem diagnóstico')

  // Valida exportação JSON reproduzível
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar pacote de proveniência (JSON)' }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-auditoria-proveniencia-\d{4}-\d{2}-\d{2}\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonText = ''
  for await (const chunk of jsonStream!) jsonText += chunk.toString('utf8')
  const parsedBundle = JSON.parse(jsonText)
  expect(parsedBundle.schema).toBe('hirs-ultra.analysis.provenance-audit/v1')
  expect(parsedBundle.provenance.canonical_sha256).toBe(auditJson1.canonical_sha256)
  expect(parsedBundle.provenance.inference).toBe('abstencao_sem_modelo_de_medicao_autorizado')
  expect(parsedBundle.shared_sources).toHaveLength(1)

  // Valida exportação CSV reproduzível
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar pacote de proveniência (CSV)' }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-auditoria-proveniencia-\d{4}-\d{2}-\d{2}\.csv$/)
  const csvStream = await csvDownload.createReadStream()
  let csvText = ''
  for await (const chunk of csvStream!) csvText += chunk.toString('utf8')
  expect(csvText).toContain(`canonical_sha256=${auditJson1.canonical_sha256}`)
  expect(csvText).toContain('origem_comum_nao_independente')
  expect(csvText).toContain('abstencao_sem_modelo_de_medicao_autorizado')

  // Valida filtros descritivos na tabela de revisões ontológicas
  const revisionCount = section.getByTestId('provenance-revision-count')
  await expect(revisionCount).toContainText('Exibindo 3 de 3')
  await section.getByRole('button', { name: /Apenas elementos em fontes compartilhadas \(2\)/ }).click()
  await expect(revisionCount).toContainText('Exibindo 2 de 3')
  await section.getByRole('button', { name: /Revisão anterior \(0\)/ }).click()
  await expect(revisionCount).toContainText('Exibindo 0 de 3')
  await section.getByRole('button', { name: 'Limpar filtros de revisão' }).click()
  await expect(revisionCount).toContainText('Exibindo 3 de 3')
  await section.getByRole('button', { name: /Vigentes \(3\)/ }).click()
  await expect(revisionCount).toContainText('Exibindo 3 de 3')
  await section.getByRole('button', { name: /Todas \(3\)/ }).click()

  // Valida verificador local de integridade SHA-256 (arquivo exportado válido e pacote adulterado)
  const verifier = section.locator('details.provenance-verifier')
  await verifier.locator('summary').click()
  await verifier.locator('input[type="file"]').setInputFiles({
    name: jsonDownload.suggestedFilename(),
    mimeType: 'application/json',
    buffer: Buffer.from(jsonText, 'utf8'),
  })
  const verifierResult = section.getByTestId('provenance-verifier-result')
  await expect(verifierResult).toContainText('Integridade confirmada')
  await expect(verifierResult).toContainText(auditJson1.canonical_sha256)

  // Altera um campo do JSON exportado e revalida detecção segura de divergência
  const tamperedBundle = JSON.parse(jsonText)
  tamperedBundle.summary.total_consented_links += 1
  await verifier.locator('textarea').fill(JSON.stringify(tamperedBundle, null, 2))
  await verifier.getByRole('button', { name: 'Verificar integridade local' }).click()
  await expect(verifierResult).toContainText('Divergência de integridade detectada')

  // Zero estouro horizontal em 320x740 e zero erros
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})


test('auditoria HIMC de cobertura multimétodo e prontidão instrumental exige consentimento, exibe bloqueios e exporta JSON/CSV', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? ''
    // Cancelamentos de fetch same-origin ao recarregar/trocar de seção são esperados e não são erros da aplicação.
    if (/cancelled|canceled|ERR_ABORTED/i.test(reason)) return
    errors.push(`${request.url()}: ${request.failure()?.errorText}`)
  })

  await page.goto('/#analise')
  const origin = new URL(page.url()).origin
  const post = (url: string, data: unknown) => page.request.post(url, { data, headers: { Origin: origin } })

  // Garante ausência de consentimento ativo (caso teste anterior tenha deixado perfil aberto) e verifica 403
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/readiness-audit')).status()).toBe(403)

  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético HIMC prontidão', accepted: true, consent_version: '1.0.0',
  })).status()).toBe(204)

  const sharedDpe = globalThis.crypto.randomUUID()
  const diaryEntry = globalThis.crypto.randomUUID()

  expect((await post('/api/dpe/import', {
    id: sharedDpe,
    channel: 'texto_colado',
    context: 'estudo',
    accepted: true,
    consent_version: '1.0.0',
    content: {
      kind: 'texto',
      text: 'Observação digital sintética compartilhada para verificação HIMC.',
    },
  })).status()).toBe(201)

  expect((await post('/api/personal/entries', {
    id: diaryEntry,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: 'Entrada sintética sem contexto para verificação de bloqueios HIMC.',
  })).status()).toBe(200)

  for (const [nodeId, sourceId, method] of [
    ['atus-episodio-categoria', sharedDpe, 'dpe'],
    ['atus-episodio-categoria', diaryEntry, 'caderno'],
    ['hirs-condicao-luminosa', sharedDpe, 'dpe'],
  ]) {
    expect((await post('/api/personal/evidence', {
      node_id: nodeId,
      node_version: 1,
      source_id: sourceId,
      method,
      direction: 'relacionada',
      accepted: true,
    })).status()).toBe(204)
  }

  const auditRes = await page.request.get('/api/personal/evidence/readiness-audit')
  expect(auditRes.status()).toBe(200)
  const auditJson = await auditRes.json()
  expect(auditJson.schema).toBe('hirs-ultra.evidence.readiness-audit/v1')
  expect(auditJson.inference).toBe('abstencao_sem_modelo_de_medicao_autorizado')
  expect(auditJson.independence).toBe('nao_estabelecida_pela_proveniencia')
  expect(auditJson.readiness_policy).toBe('descritivo_sem_indice_ou_autorizacao_inferencial')
  expect(auditJson.summary.observed_elements).toBe(2)
  expect(auditJson.summary.elements_single_method).toBe(1)
  expect(auditJson.summary.elements_multi_method).toBe(1)
  expect(auditJson.summary.distinct_method_pairs).toBe(1)
  expect(auditJson.method_pairs[0].note).toBe('coocorrencia_descritiva_sem_inferencia_de_concordancia')

  // Atalho contextual em #painel -> #analise?secao=prontidao-multimetodo com foco automático na seção
  await page.goto('/#painel')
  await page.waitForLoadState('networkidle')
  await page.reload()
  const readinessShortcut = page.getByRole('link', { name: 'Abrir prontidão multimétodo na Análise' })
  await expect(readinessShortcut).toBeVisible()
  await readinessShortcut.click()
  await expect(page).toHaveURL(/#analise\?secao=prontidao-multimetodo/)
  await expect(page.getByRole('heading', { level: 1, name: 'Análise' })).toBeVisible()
  const section = page.locator('#prontidao-multimetodo')
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()
  await expect(section).toContainText('Auditoria de cobertura multimétodo e prontidão instrumental')
  await expect(section).toContainText('atus-episodio-categoria')
  await expect(section).toContainText('hirs-condicao-luminosa')
  await expect(section).toContainText('Método único observado')
  await expect(section).toContainText('Origem comum não independente')
  await expect(section).toContainText('Sem protocolo calibrado autorizado')
  await expect(section).toContainText('Coocorrência descritiva sem inferência de concordância')

  // Filtros descritivos interativos em #prontidao-multimetodo (multiplicidade, protocolos HMAA e bloqueios)
  const countStatus = section.getByTestId('readiness-element-count')
  await expect(countStatus).toHaveText('Exibindo 2 de 2 elementos observados.')

  const multiplicityGroup = section.getByRole('group', { name: 'Multiplicidade de métodos observados' })
  await multiplicityGroup.getByRole('button', { name: '1 método observado' }).click()
  await expect(countStatus).toHaveText('Exibindo 1 de 2 elementos observados.')
  await expect(section.locator('.readiness-table').first()).toContainText('hirs-condicao-luminosa')
  await expect(section.locator('.readiness-table').first()).not.toContainText('atus-episodio-categoria')

  await multiplicityGroup.getByRole('button', { name: '2+ métodos observados' }).click()
  await expect(countStatus).toHaveText('Exibindo 1 de 2 elementos observados.')
  await expect(section.locator('.readiness-table').first()).toContainText('atus-episodio-categoria')

  await multiplicityGroup.getByRole('button', { name: 'Todos', exact: true }).click()
  await expect(countStatus).toHaveText('Exibindo 2 de 2 elementos observados.')

  const protocolGroup = section.getByRole('group', { name: 'Filtro de protocolos HMAA catalogados' })
  await protocolGroup.getByRole('button', { name: 'Com protocolo HMAA' }).click()
  await expect(countStatus).toHaveText('Exibindo 2 de 2 elementos observados.')

  await protocolGroup.getByRole('button', { name: 'Sem protocolo HMAA' }).click()
  await expect(countStatus).toHaveText('Exibindo 0 de 2 elementos observados.')
  await expect(section.locator('.readiness-empty-row')).toContainText('Nenhum elemento observado corresponde aos filtros descritivos selecionados.')
  await protocolGroup.getByRole('button', { name: 'Todos', exact: true }).click()
  await expect(countStatus).toHaveText('Exibindo 2 de 2 elementos observados.')

  const blockerSelect = section.getByLabel('Bloqueio estrutural documentado')
  await blockerSelect.selectOption('metodo_unico_observado')
  await expect(countStatus).toHaveText('Exibindo 1 de 2 elementos observados.')

  // Combinação com resultado vazio + limpeza completa dos filtros
  await multiplicityGroup.getByRole('button', { name: '2+ métodos observados' }).click()
  await expect(countStatus).toHaveText('Exibindo 0 de 2 elementos observados.')
  await expect(section.locator('.readiness-empty-row')).toBeVisible()
  await section.locator('.readiness-filters').getByRole('button', { name: 'Limpar filtros de prontidão' }).click()
  await expect(countStatus).toHaveText('Exibindo 2 de 2 elementos observados.')

  // Exportação reproduzível JSON
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar auditoria de prontidão (JSON)' }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-auditoria-prontidao-multimetodo-\d{4}-\d{2}-\d{2}\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonText = ''
  for await (const chunk of jsonStream!) jsonText += chunk.toString('utf8')
  const exportedJson = JSON.parse(jsonText)
  expect(exportedJson.schema).toBe('hirs-ultra.analysis.readiness-audit/v1')
  expect(exportedJson.readiness_policy).toBe('descritivo_sem_indice_ou_autorizacao_inferencial')
  expect(exportedJson.elements).toHaveLength(2)
  expect(exportedJson.method_pairs).toHaveLength(1)

  // Exportação reproduzível CSV
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar auditoria de prontidão (CSV)' }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-auditoria-prontidao-multimetodo-\d{4}-\d{2}-\d{2}\.csv$/)
  const csvStream = await csvDownload.createReadStream()
  let csvText = ''
  for await (const chunk of csvStream!) csvText += chunk.toString('utf8')
  expect(csvText).toContain('# schema: hirs-ultra.analysis.readiness-audit/v1')
  expect(csvText).toContain('atus-episodio-categoria')
  expect(csvText).toContain('coocorrencia_descritiva_sem_inferencia_de_concordancia')

  // Zero estouro horizontal em 320x740 e zero erros
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})

test('auditoria HICO de cobertura operacional exige consentimento, exibe macrodomínios, classes científicas, filtros de lacunas e exporta JSON/CSV', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? ''
    // Cancelamentos de fetch same-origin ao recarregar/trocar de seção são esperados e não são erros da aplicação.
    if (/cancelled|canceled|ERR_ABORTED/i.test(reason)) return
    errors.push(`${request.url()}: ${request.failure()?.errorText}`)
  })
  await page.goto('/#atlas')
  const origin = new URL(page.url()).origin
  const post = (path: string, data: unknown) =>
    page.request.post(path, { headers: { Origin: origin }, data })

  // Revoga eventual consentimento prévio para garantir validação do bloqueio 403
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/operational-coverage')).status()).toBe(403)

  // Ativa consentimento sintético
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético HICO operacional',
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)

  // Cria fontes sintéticas (DPE + Caderno) e vínculos para exercitar multimétodo e método único
  const dpeId = globalThis.crypto.randomUUID()
  const entryId = globalThis.crypto.randomUUID()

  expect((await post('/api/dpe/import', {
    id: dpeId,
    channel: 'texto_colado',
    context: 'estudo',
    accepted: true,
    consent_version: '1.0.0',
    content: {
      kind: 'texto',
      text: `Registro digital sintético HICO ${globalThis.crypto.randomUUID()}`,
    },
  })).status()).toBe(201)

  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: `Registro narrativo sintético HICO ${globalThis.crypto.randomUUID()}`,
  })).status()).toBe(200)

  for (const [nodeId, sourceId, method] of [
    ['atus-episodio-categoria', dpeId, 'dpe'],
    ['atus-episodio-categoria', entryId, 'caderno'],
    ['bem-estar-mental', dpeId, 'dpe'],
  ]) {
    expect((await post('/api/personal/evidence', {
      node_id: nodeId,
      node_version: 1,
      source_id: sourceId,
      method,
      direction: 'relacionada',
      accepted: true,
    })).status()).toBe(204)
  }

  // Valida contrato 200 da API
  const apiRes = await page.request.get('/api/personal/evidence/operational-coverage')
  expect(apiRes.status()).toBe(200)
  const apiData = await apiRes.json()
  expect(apiData.schema).toBe('hirs-ultra.evidence.operational-coverage/v1')
  expect(apiData.inference).toBe('abstencao_sem_modelo_de_medicao_autorizado')
  expect(apiData.gap_policy).toBe('ausencia_de_vinculo_nao_indica_ausencia_de_caracteristica')
  expect(apiData.summary.observed_elements).toBe(2)
  expect(apiData.summary.observed_multi_method_elements).toBe(1)
  expect(apiData.summary.single_method_elements).toBe(1)
  expect(apiData.by_macrodomain.length).toBeGreaterThan(0)
  expect(apiData.by_scientific_class.length).toBeGreaterThan(0)

  // Navegação direta para #analise?secao=cobertura-operacional com foco acessível na seção
  await page.goto('/#analise?secao=cobertura-operacional')
  const section = page.locator('#cobertura-operacional')
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()
  await expect(section).toContainText('Auditoria de cobertura operacional e lacunas investigáveis')
  await expect(section).toContainText('Ausência de vínculo não indica ausência de característica')

  // Filtros descritivos interativos na fila factual de lacunas + contador vivo
  const gapCount = section.getByTestId('operational-gap-count')
  await expect(gapCount).toContainText(`Exibindo ${apiData.investigable_gaps.length} de ${apiData.investigable_gaps.length}`)

  await section.getByRole('button', { name: 'Método único', exact: true }).click()
  await expect(gapCount).toContainText(`Exibindo 1 de ${apiData.investigable_gaps.length}`)
  await expect(section).toContainText('bem-estar-mental')

  const resetBtn = section.getByRole('button', { name: 'Restaurar recorte operacional' })
  await expect(resetBtn).toBeVisible()
  await resetBtn.click()
  await expect(gapCount).toContainText(`Exibindo ${apiData.investigable_gaps.length} de ${apiData.investigable_gaps.length}`)
  await expect(resetBtn).toHaveCount(0)

  // Filtro por macrodomínio
  await section.locator('#operational-macro-filter').selectOption('macro-45')
  await expect(gapCount).not.toContainText(`Exibindo ${apiData.investigable_gaps.length} de `)
  await section.getByRole('button', { name: 'Restaurar recorte operacional' }).click()
  await expect(gapCount).toContainText(`Exibindo ${apiData.investigable_gaps.length} de ${apiData.investigable_gaps.length}`)

  // Filtro descritivo por classe científica (Bloco 2)
  const firstGap = apiData.investigable_gaps[0]
  await section.locator('#operational-class-filter').selectOption(firstGap.scientific_class)
  const expectedClassCount = apiData.investigable_gaps.filter(
    (entry: { scientific_class: string }) => entry.scientific_class === firstGap.scientific_class,
  ).length
  await expect(gapCount).toContainText(`Exibindo ${expectedClassCount} de ${apiData.investigable_gaps.length}`)

  // Busca textual descritiva por identificador ou rótulo (Bloco 2)
  const gapSearch = section.getByTestId('operational-gap-search')
  const searchNeedle = firstGap.node_id.toLocaleLowerCase('pt-BR')
  const expectedSearchCount = apiData.investigable_gaps.filter(
    (entry: { scientific_class: string; node_id: string; label: string }) =>
      entry.scientific_class === firstGap.scientific_class &&
      `${entry.node_id} ${entry.label}`.toLocaleLowerCase('pt-BR').includes(searchNeedle),
  ).length
  await gapSearch.fill(firstGap.node_id)
  await expect(gapCount).toContainText(`Exibindo ${expectedSearchCount} de ${apiData.investigable_gaps.length}`)
  await expect(section).toContainText(firstGap.node_id)

  // Estado vazio acessível quando nenhum item corresponde ao recorte
  await gapSearch.fill('identificador-inexistente-hico-bloco2')
  await expect(gapCount).toContainText(`Exibindo 0 de ${apiData.investigable_gaps.length}`)
  await expect(section).toContainText('Nenhuma lacuna factual corresponde ao recorte selecionado.')

  // Restauração completa do recorte operacional
  await section.getByRole('button', { name: 'Restaurar recorte operacional' }).click()
  await expect(gapCount).toContainText(`Exibindo ${apiData.investigable_gaps.length} de ${apiData.investigable_gaps.length}`)
  await expect(gapSearch).toHaveValue('')

  // Exportação reproduzível JSON
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar cobertura operacional (JSON)' }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-auditoria-cobertura-operacional-\d{4}-\d{2}-\d{2}\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonText = ''
  for await (const chunk of jsonStream!) jsonText += chunk.toString('utf8')
  const exportedJson = JSON.parse(jsonText)
  expect(exportedJson.schema).toBe('hirs-ultra.analysis.operational-coverage/v1')
  expect(exportedJson.gap_policy).toBe('ausencia_de_vinculo_nao_indica_ausencia_de_caracteristica')
  expect(exportedJson.summary.observed_elements).toBe(2)

  // Exportação reproduzível CSV
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar cobertura operacional (CSV)' }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-auditoria-cobertura-operacional-\d{4}-\d{2}-\d{2}\.csv$/)
  const csvStream = await csvDownload.createReadStream()
  let csvText = ''
  for await (const chunk of csvStream!) csvText += chunk.toString('utf8')
  expect(csvText).toContain('# schema: hirs-ultra.analysis.operational-coverage/v1')
  expect(csvText).toContain('# gap_policy: ausencia_de_vinculo_nao_indica_ausencia_de_caracteristica')
  expect(csvText).toContain('bem-estar-mental')

  // Atalho contextual a partir de #atlas para #analise?secao=cobertura-operacional (Bloco 2)
  await page.goto('/#atlas')
  const atlasShortcut = page.getByRole('link', { name: 'Abrir cobertura operacional na Análise' })
  await expect(atlasShortcut).toBeVisible()
  await atlasShortcut.click()
  await expect(page).toHaveURL(/#analise\?secao=cobertura-operacional/)
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()

  // Zero estouro horizontal em 320x740 e zero erros
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})
