import { readFile } from 'node:fs/promises'
import type { Locator, Page } from '@playwright/test'
import { expect, test, anonymous, openPage, openSavedMemoryWithControlledClock, verifyWidths, visit } from './helpers'

test('Lote Accelerated 09: fichas sem linhagem canônica, filtro OTA e ponte para governança HIAV (320px)', async ({ page, request, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)

  await page.goto('/#catalogo')
  const explorer = page.locator('section.skae-lineage-explorer')
  await expect(explorer).toBeVisible()

  // Filtrar fichas sem linhagem canônica atribuída
  await explorer.getByLabel('Status de linhagem').selectOption('sem_linhagem_canonica')
  const unlinkedDetails = explorer.locator('details.skae-lineage-unlinked')
  await expect(unlinkedDetails).toBeVisible()
  await unlinkedDetails.locator('summary').click()
  await expect(unlinkedDetails.locator('ul.skae-lineage-members li').first()).toBeVisible()

  // Filtrar por catálogo OTA (100 fichas)
  await explorer.getByRole('button', { name: 'Limpar filtros de linhagem' }).click()
  await explorer.getByLabel('Catálogo de origem').selectOption('skae_ota')
  const firstKpi = explorer.locator('.skae-lineage-kpi-value').first()
  await expect(firstKpi).toHaveText('100')

  // Checar links cruzados para HIAV e Biblioteca de Protocolos
  const hiavGovLink = explorer.getByRole('link', { name: /Abrir auditoria de governança dos catálogos na Análise/ })
  await expect(hiavGovLink).toHaveAttribute('href', '#analise?secao=auditoria-catalogos')
  const protoLibLink = explorer.getByRole('link', { name: 'Explorar biblioteca de protocolos HMAA' })
  await expect(protoLibLink).toHaveAttribute('href', '#biblioteca')

  // Verificação de layout em 320px antes de navegar
  await page.setViewportSize({ width: 320, height: 640 })
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  // Navegar para a seção de governança de catálogos na Análise (HIAV)
  await hiavGovLink.click()
  await expect(page).toHaveURL(/#analise\?secao=auditoria-catalogos/)
  expect(errors).toEqual([])
})

test('consulta as revisões temporais das anotações do Atlas', async ({ page }) => {
  await page.goto('/')
  await visit(page, 'Human Identity Atlas')
  // O grafo temporal fica abaixo da integração de evidências, carregada sob demanda;
  // enquanto "Carregando a integração de evidências…" está visível, o conteúdo abaixo ainda pode se deslocar.
  await expect(page.getByRole('status').filter({ hasText: 'Carregando a integração de evidências…' })).toHaveCount(0)
  await page.getByText('Grafo temporal sintético').click()
  await page.getByRole('button', { name: 'Consultar recorte' }).click()
  await expect(page.getByText('Hábitos e rotinas ↔ Bem-estar mental')).toBeVisible()
  await page.getByLabel('Conhecido até o instante').fill('160')
  await page.getByRole('button', { name: 'Consultar recorte' }).click()
  await expect(page.getByText('Nenhuma anotação vigente neste recorte.')).toBeVisible()
  await page.getByLabel('Conhecido até o instante').fill('170')
  await page.getByRole('button', { name: 'Consultar recorte' }).click()
  await expect(page.getByText('Sono e repouso ↔ Bem-estar mental')).toBeVisible()
})

test('importa somente com consentimento por fonte e permite revogar', async ({ page, request, baseURL }) => {
  const reset = await request.delete('/api/data', { headers: { Origin: baseURL! } })
  expect(reset.status()).toBe(204)
  await page.goto('/')
  await visit(page, 'Observações digitais')
  await page.getByLabel('Origem').selectOption('arquivo_txt')
  const text = 'Lua azul, lua serena.'
  await page.getByLabel('Arquivo TXT em UTF-8').setInputFiles({
    name: 'sintetico.txt', mimeType: 'text/plain', buffer: Buffer.from(text),
  })
  await page.getByLabel('Contexto declarado').selectOption('estudo')
  const submit = page.getByRole('button', { name: 'Registrar observação' })
  await expect(submit).toBeDisabled()
  await page.getByRole('checkbox', { name: 'Consentir com o processamento desta fonte' }).check()
  await submit.click()
  await expect(page.getByText('Contexto Estudo.')).toBeVisible()
  await expect(page.getByText(text, { exact: true })).toHaveCount(0)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Revogar fonte' }).click()
  await expect(page.getByText('Consentimento revogado em', { exact: false })).toBeVisible()
  await expect(page.getByText('Contexto Estudo.')).toHaveCount(0)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Excluir fonte' }).click()
  await expect(page.getByText('Nenhuma fonte registrada.')).toBeVisible()
})

test('mostra a decisão dos agentes de curadoria', async ({ page }) => {
  await page.goto('/')
  await visit(page, 'Registro de instrumentos')
  await page.getByRole('button', { name: 'Consultar revisão de curadoria' }).click()
  await page.getByLabel('Fila de decisões humanas').selectOption('digital')
  const hexaco = page.getByText('HEXACO-PI-R · 60 itens', { exact: true })
  const record = page.locator('details').filter({ has: hexaco })
  await hexaco.click()
  await expect(record.getByRole('heading', { name: 'Aplicação bloqueada' })).toBeVisible()
  await expect(record.getByText('Revisão crítica v1.0.0', { exact: false })).toBeVisible()
  const whoqol = page.getByText('WHOQOL-BREF · português brasileiro', { exact: true })
  const dossier = page.locator('details').filter({ has: whoqol })
  await whoqol.click()
  await expect(dossier.getByText('10.1590/S0034-89102000000200012', { exact: false })).toBeVisible()
  await expect(dossier.getByText('Equivalência digital', { exact: true })).toBeVisible()
})

test('Lote Accelerated 09: explorador parametrizado de linhagem SKAE, relatórios JSON/CSV/HTML, zero PII e layout 320px', async ({ page, request, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)

  const sentinelAlias = 'SENTINELA_LOTE09_ALIAS'
  const profileRes = await request.post('/api/personal/profile', {
    headers,
    data: { alias: sentinelAlias, accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())

  await page.goto('/#painel')
  const catalogLink = page.getByRole('link', { name: 'Explorar registro e linhagem SKAE' })
  await expect(catalogLink).toBeVisible()
  // O atalho aparece antes do fim do carregamento do painel, que desloca o conteúdo abaixo.
  await expect(page.getByRole('status').filter({ hasText: 'Carregando a investigação…' })).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'Consultando vínculos no Atlas…' })).toHaveCount(0)
  await catalogLink.click()
  await expect(page).toHaveURL(/#catalogo$/)

  const explorer = page.locator('section.skae-lineage-explorer')
  await expect(explorer.getByRole('heading', { name: /Matriz parametrizada de linhagem e instrumentos/ })).toBeVisible()
  await expect(explorer.getByTestId('skae-lineage-sha256')).toHaveText(/^[a-f0-9]{64}$/)

  // Aplicar filtros parametrizados (tradução em pt-BR)
  await explorer.getByLabel('Relação de linhagem').selectOption('traducao')
  await explorer.getByLabel('Idioma da ficha').selectOption('pt-BR')

  // Expandir primeira família canônica e verificar estrutura
  const firstFamily = explorer.locator('details.skae-lineage-family-card').first()
  await expect(firstFamily).toBeVisible()
  await firstFamily.locator('summary').click()
  await expect(firstFamily.locator('ul.skae-lineage-members li').first()).toBeVisible()

  // Exportar JSON
  const [jsonDl] = await Promise.all([
    page.waitForEvent('download'),
    explorer.getByRole('button', { name: 'Exportar matriz SKAE (JSON)' }).click(),
  ])
  const jsonText = await readFile(await jsonDl.path() as string, 'utf-8')
  expect(jsonText).not.toContain(sentinelAlias)
  const parsed = JSON.parse(jsonText)
  expect(parsed.schema).toBe('hirs-ultra.catalog.skae-lineage-matrix/v1')
  expect(parsed.matrix_sha256).toMatch(/^[a-f0-9]{64}$/)
  const filteredDigest: string = parsed.matrix_sha256
  await expect(explorer.getByTestId('skae-lineage-sha256')).toHaveText(filteredDigest)
  expect(parsed.parametros.relation).toBe('traducao')
  expect(parsed.parametros.language).toBe('pt-BR')
  expect(parsed.resumo.registros_filtrados).toBeGreaterThan(0)
  expect(parsed.campos_privados_excluidos).toEqual(['personal_entries.narrative', 'personal_profile.alias'])
  expect(parsed.abstencao_inferencia).toContain('não equivale a validação')
  await expect(explorer.getByRole('status')).toContainText(filteredDigest.slice(0, 12))

  // Exportar CSV
  const [csvDl] = await Promise.all([
    page.waitForEvent('download'),
    explorer.getByRole('button', { name: 'Exportar inventário SKAE (CSV)' }).click(),
  ])
  const csvText = await readFile(await csvDl.path() as string, 'utf-8')
  expect(csvText.startsWith('id,title,source_catalog,lineage_status,')).toBe(true)
  expect(csvText).not.toContain(sentinelAlias)

  // Exportar HTML (CSP-safe: sem style= nem <script>)
  const [htmlDl] = await Promise.all([
    page.waitForEvent('download'),
    explorer.getByRole('button', { name: 'Exportar relatório SKAE (HTML)' }).click(),
  ])
  const htmlText = await readFile(await htmlDl.path() as string, 'utf-8')
  expect(htmlText).toContain('<!DOCTYPE html>')
  expect(htmlText).toContain(filteredDigest)
  expect(htmlText).not.toContain('style=')
  expect(htmlText).not.toContain('<script')
  expect(htmlText).not.toContain(sentinelAlias)

  // Limpar filtros
  await explorer.getByRole('button', { name: 'Limpar filtros de linhagem' }).click()
  await expect(explorer.getByLabel('Relação de linhagem')).toHaveValue('')
  await expect(explorer.getByLabel('Idioma da ficha')).toHaveValue('')

  // Verificação de layout em 320px
  await page.setViewportSize({ width: 320, height: 640 })
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
  expect(errors).toEqual([])
})

test('Lote Accelerated 08: explorador parametrizado da Biblioteca de Protocolos, exportação estruturada e atalho no Painel (320px)', async ({ page, request, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)

  await page.goto('/#painel')
  await expect(page.getByRole('heading', { name: 'Biblioteca de protocolos originais' })).toBeVisible()
  // O atalho aparece antes do fim do carregamento do painel, que desloca o conteúdo abaixo.
  await expect(page.getByRole('status').filter({ hasText: 'Carregando a investigação…' })).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'Consultando vínculos no Atlas…' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Explorar biblioteca de protocolos' }).click()
  await expect(page).toHaveURL(/#biblioteca$/)

  await expect(page.getByRole('heading', { name: /Distribuição descritiva da fatia/ })).toBeVisible()

  await page.getByLabel('Nível mínimo do protocolo').selectOption('todos')
  await page.getByLabel('Método do protocolo').selectOption('observacao')
  await page.getByLabel('Modo de execução').selectOption('orientado')
  await page.getByLabel('Buscar protocolo, escopo ou característica').fill('leitura')

  const distHeading = page.getByRole('heading', { name: /Distribuição descritiva da fatia/ })
  await expect(distHeading).toContainText(/de 701 protocolos/)

  const [jsonDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar fatia JSON' }).click(),
  ])
  const jsonText = await readFile(await jsonDl.path() as string, 'utf-8')
  const parsed = JSON.parse(jsonText)
  expect(parsed.schema).toBe('hirs-ultra.hmaa.protocol-catalog-slice/v1')
  expect(parsed.slice_sha256).toMatch(/^[a-f0-9]{64}$/)
  expect(parsed.summary.filtered_protocols).toBeGreaterThan(0)
  expect(parsed.summary.total_catalog_protocols).toBe(701)
  expect(parsed.private_fields_excluded).toEqual(['personal_entries.narrative', 'personal_profile.alias'])
  expect(parsed.abstention_statement).toContain('estritamente descritiva')
  await expect(page.getByRole('status').filter({ hasText: /Fatia JSON gerada/ })).toBeVisible()

  const [csvDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar fatia CSV' }).click(),
  ])
  const csvText = await readFile(await csvDl.path() as string, 'utf-8')
  expect(csvText.startsWith('\uFEFFprotocol_id,title,')).toBe(true)

  const [htmlDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Relatório HTML imprimível' }).click(),
  ])
  const htmlText = await readFile(await htmlDl.path() as string, 'utf-8')
  expect(htmlText).toContain('<!doctype html>')
  expect(htmlText).toContain(parsed.slice_sha256)
  expect(htmlText).not.toContain('style=')
  expect(htmlText).not.toContain('<script')

  const firstSummary = page.locator('section[aria-label="Protocolos originais"] details.panel summary').first()
  await firstSummary.click()
  const hiavLink = page.locator('section[aria-label="Protocolos originais"] details.panel[open] a', { hasText: 'Analisar no HIAV' }).first()
  await expect(hiavLink).toHaveAttribute('href', /^#analise\?busca=/)

  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await expect(page.getByLabel('Método do protocolo')).toHaveValue('todos')

  await page.setViewportSize({ width: 320, height: 640 })
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
  expect(errors).toEqual([])
})

test('Lote Accelerated 08: relatório descritivo estruturado HMAA, ponte HIAV, zero PII e layout 320px', async ({ page, request, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)

  const sentinelAlias = 'SENTINELA_LOTE08_ALIAS'
  const profileRes = await request.post('/api/personal/profile', {
    headers,
    data: { alias: sentinelAlias, accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())

  await page.goto('/#avaliacoes-modulares')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('90')
  await page.getByLabel('Orçamento diário de esforço').fill('10')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Relatório HIRS Advanced' })).toBeVisible()
  const hiavReportLink = page.getByRole('link', { name: 'Abrir análise descritiva (HIAV)' })
  await expect(hiavReportLink).toHaveAttribute('href', /^#analise/)

  const exportSection = page.locator('section.hmaa-report-export')
  await expect(exportSection).toBeVisible()

  const [jsonDl] = await Promise.all([
    page.waitForEvent('download'),
    exportSection.getByRole('button', { name: 'Baixar JSON estruturado' }).click(),
  ])
  const jsonText = await readFile(await jsonDl.path() as string, 'utf-8')
  expect(jsonText).not.toContain(sentinelAlias)
  const payload = JSON.parse(jsonText)
  expect(payload.schema).toBe('hirs-ultra.hmaa.descriptive-report/v1')
  expect(payload.report_sha256).toMatch(/^[a-f0-9]{64}$/)
  expect(payload.private_fields_excluded).toEqual(['personal_entries.narrative', 'personal_profile.alias'])
  expect(payload.abstention_statement).toContain('Relatório descritivo estruturado')
  await expect(exportSection.getByRole('status')).toContainText(payload.report_sha256.slice(0, 16))

  const [csvDl] = await Promise.all([
    page.waitForEvent('download'),
    exportSection.getByRole('button', { name: 'Baixar CSV de escopos' }).click(),
  ])
  const csvText = await readFile(await csvDl.path() as string, 'utf-8')
  expect(csvText.startsWith('\uFEFFscope_id,label,kind,level,')).toBe(true)
  expect(csvText).not.toContain(sentinelAlias)

  const [htmlDl] = await Promise.all([
    page.waitForEvent('download'),
    exportSection.getByRole('button', { name: 'Baixar relatório HTML imprimível' }).click(),
  ])
  const htmlText = await readFile(await htmlDl.path() as string, 'utf-8')
  expect(htmlText).toContain('<!doctype html>')
  expect(htmlText).toContain(payload.report_sha256)
  expect(htmlText).not.toContain(sentinelAlias)
  expect(htmlText).not.toContain('style=')
  expect(htmlText).not.toContain('<script')

  await page.setViewportSize({ width: 320, height: 640 })
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
  expect(errors).toEqual([])
})

test('agrupa vínculos visíveis por mês na cronologia sem revelar valores de origem', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', { headers, data: {
    alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0',
  } })).status()).toBe(204)
  const target = 'reese21-tempo-e-lugar'
  for (const assessed_on of ['2026-02-05', '2026-02-19', '2026-03-08']) {
    const id = crypto.randomUUID()
    expect((await request.post('/api/personal/assessments', { headers, data: {
      id, accepted: true, consent_version: '1.0.0', result: {
        instrument: 'Instrumento sintético reservado', edition: 'teste', measure: 'Contagem',
        reported_value: 123.45, unit: 'unidades', assessed_on, professional_reference: 'Referência sintética',
      },
    } })).status()).toBe(200)
    expect((await request.post('/api/personal/evidence', { headers, data: {
      node_id: target, node_version: 1, source_id: id, method: 'avaliacao_externa',
      direction: 'inconclusiva', accepted: true,
    } })).status()).toBe(204)
  }
  await page.goto('/#atlas?caracteristica=' + target + '&perspectiva=temporal')
  await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
  const chronology = page.getByRole('region', { name: 'Temporal', exact: true })
  const overview = chronology.getByText('Vínculos exibidos por mês', { exact: true })
  await overview.click()
  const counts = chronology.locator('.timeline-months')
  const rows = counts.getByRole('listitem')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('02/2026')
  await expect(rows.nth(0)).toContainText('2 vínculos')
  await expect(rows.nth(1)).toContainText('03/2026')
  await expect(rows.nth(1)).toContainText('1 vínculo')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  await expect(chronology.getByText('Instrumento sintético reservado')).toHaveCount(0)
  await expect(chronology.getByText(/123[.,]45/)).toHaveCount(0)
  await chronology.getByLabel('Data inicial').fill('2026-03-01')
  await expect(chronology.getByRole('status')).toHaveText('1 de 3 vínculos exibidos.')
  await expect(overview).toHaveCount(0)
})

test('preserva a revisão de origem ao abrir um vínculo histórico no Atlas', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', { headers, data: {
    alias: 'Participante sintético', accepted: true, consent_version: '1.0.0',
  } })).status()).toBe(204)
  const source = 'd0dd1ab3-5bf8-4f87-a486-1b02db401685'
  const narrative = 'Registro fictício reservado ao teste da revisão histórica.'
  expect((await request.post('/api/dpe/import', { headers, data: {
    id: source, channel: 'texto_colado', context: 'estudo', accepted: true, consent_version: '1.0.0',
    content: { kind: 'texto', text: narrative },
  } })).status()).toBe(201)
  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: 'bffm-extroversao', node_version: 1, source_id: source,
    method: 'dpe', direction: 'inconclusiva', accepted: true,
  } })).status()).toBe(204)

  await page.goto('/#atlas?caracteristica=bffm-extroversao&perspectiva=temporal')
  const perspective = page.getByLabel('Perspectiva científica')
  await expect(perspective).toHaveValue('temporal')
  await page.getByRole('button', { name: 'Ver cobertura local' }).click()
  await page.getByRole('button', { name: 'Abrir dossiê com histórico de Extroversão', exact: true }).click()
  await expect(perspective).toHaveValue('integrativa')
  await expect(page.getByText('Revisão 2 · bffm-extroversao', { exact: true })).toBeVisible()
  await expect(page.getByText('0 vínculos relacionados · 0 contrários · 0 inconclusivos.', { exact: true })).toBeVisible()
  await page.getByText('Definição na revisão histórica 1', { exact: true }).click()
  await expect(page.getByText('Definição histórica indisponível.', { exact: true })).toBeVisible()
  await expect(page.getByText(narrative, { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Remover vínculo', exact: true }).click()
  await expect(page.getByText('Definição na revisão histórica 1', { exact: true })).toHaveCount(0)
})
