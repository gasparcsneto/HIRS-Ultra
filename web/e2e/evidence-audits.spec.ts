import { expect, test } from './helpers'

test('HICA: auditoria descritiva de calibração multimétodo, filtros, exportação JSON/CSV e 320px sem estouro', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('requestfailed', (req) => {
    const reason = req.failure()?.errorText ?? ''
    // Cancelamentos de fetch same-origin ao recarregar/trocar de seção são esperados e não são erros da aplicação.
    if (/cancelled|canceled|ERR_ABORTED/i.test(reason)) return
    errors.push(`requestfailed: ${req.url()}`)
  })

  // Inicia em #atlas para evitar cancelamento de fetches de #analise no WebKit antes do consentimento
  await page.goto('/#atlas')
  await expect(page.getByRole('heading', { level: 1, name: 'Human Identity Atlas' })).toBeVisible()
  const origin = new URL(page.url()).origin
  const post = (path: string, data: unknown) =>
    page.request.post(path, { headers: { Origin: origin }, data })

  // Revoga consentimento antes de validar o bloqueio 403
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/multimethod-calibration')).status()).toBe(403)

  // Concede consentimento pessoal ativo
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético HICA calibração',
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)

  // Semeia evidências multimétodo sintéticas em 2 elementos (dpe + caderno + avaliacao_externa)
  const dpeId = globalThis.crypto.randomUUID()
  const entryId = globalThis.crypto.randomUUID()
  const assessId = globalThis.crypto.randomUUID()

  expect((await post('/api/dpe/import', {
    id: dpeId,
    channel: 'texto_colado',
    context: 'estudo',
    accepted: true,
    consent_version: '1.0.0',
    content: {
      kind: 'texto',
      text: `Registro digital sintético HICA ${globalThis.crypto.randomUUID()}`,
    },
  })).status()).toBe(201)

  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: `Registro narrativo sintético HICA ${globalThis.crypto.randomUUID()}`,
  })).status()).toBe(200)

  const assessRes = await post('/api/personal/assessments', {
    id: assessId,
    accepted: true,
    consent_version: '1.0.0',
    result: {
      instrument: 'Instrumento sintético HICA E2E',
      edition: 'teste',
      measure: 'Contagem',
      reported_value: 3.0,
      unit: 'unidades',
      assessed_on: '2026-12-10',
      professional_reference: 'referência sintética HICA E2E',
    },
  })
  expect(assessRes.status()).toBe(200)

  for (const [nodeId, method, sourceId] of [
    ['atus-episodio-categoria', 'dpe', dpeId],
    ['atus-episodio-categoria', 'caderno', entryId],
    ['atus-episodio-categoria', 'avaliacao_externa', assessId],
    ['bem-estar-mental', 'dpe', dpeId],
    ['bem-estar-mental', 'caderno', entryId],
  ] as const) {
    expect((await post('/api/personal/evidence', {
      node_id: nodeId,
      node_version: 1,
      source_id: sourceId,
      method,
      direction: 'relacionada',
      accepted: true,
    })).status()).toBe(204)
  }

  // Valida contrato direto da API
  const apiRes = await page.request.get('/api/personal/evidence/multimethod-calibration')
  expect(apiRes.status()).toBe(200)
  const apiData = await apiRes.json()
  expect(apiData.schema).toBe('hirs-ultra.evidence.multimethod-calibration/v1')
  expect(apiData.summary.observed_elements).toBe(2)
  expect(apiData.summary.multimethod_elements).toBe(2)
  expect(apiData.summary.total_method_pair_overlaps).toBe(4)
  expect(apiData.summary.calibration_estimates_computed).toBe(0)

  // Navega diretamente para #analise?secao=calibracao-multimetodo
  await page.evaluate(() => { window.location.hash = '#analise?secao=calibracao-multimetodo' })
  const section = page.locator('#calibracao-multimetodo')
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()
  await expect(section).toContainText('Auditoria estritamente descritiva: não calcula coeficientes de confiabilidade, concordância ou calibração sobre registros individuais.')
  await expect(section.locator('svg[role="img"]')).toBeVisible()

  // Contador vivo inicial
  const counter = section.getByTestId('calibration-overlap-count')
  await expect(counter).toContainText('Exibindo 4 de 4 sobreposições factuais por par de métodos.')

  // Filtro por completude de datas (Ambos datados)
  const datedBtn = section.getByRole('button', { name: 'Ambos datados', exact: true })
  await datedBtn.click()
  await expect(datedBtn).toHaveAttribute('aria-pressed', 'true')
  await expect(counter).toContainText('Exibindo 4 de 4')

  // Estado vazio acessível ao filtrar por origem compartilhada (nenhuma no seed E2E)
  const sharedBtn = section.getByRole('button', { name: 'Com origem compartilhada', exact: true })
  await sharedBtn.click()
  await expect(sharedBtn).toHaveAttribute('aria-pressed', 'true')
  await expect(counter).toContainText('Exibindo 0 de 4')
  await expect(section).toContainText('Nenhuma sobreposição factual corresponde ao recorte selecionado.')

  // Restauração condicional do recorte
  await section.getByRole('button', { name: 'Restaurar recorte de calibração' }).click()
  await expect(counter).toContainText('Exibindo 4 de 4')

  // Filtro alfabético por par de métodos (#calibration-pair-filter)
  const pairSelect = section.locator('#calibration-pair-filter')
  await pairSelect.selectOption('avaliacao_externa|caderno')
  await expect(counter).toContainText('Exibindo 1 de 4')
  await pairSelect.selectOption('caderno|dpe')
  await expect(counter).toContainText('Exibindo 2 de 4')

  // Busca textual por identificador ou rótulo (calibration-overlap-search)
  const searchInput = section.getByTestId('calibration-overlap-search')
  await searchInput.fill('bem-estar')
  await expect(counter).toContainText('Exibindo 1 de 4')
  await expect(section).toContainText('bem-estar-mental')

  // Estado vazio acessível com busca sem correspondência
  await searchInput.fill('inexistente-hica-xyz')
  await expect(counter).toContainText('Exibindo 0 de 4')
  await expect(section).toContainText('Nenhuma sobreposição factual corresponde ao recorte selecionado.')

  // Restauração unificada limpa par de métodos, busca, datas e origem compartilhada
  await section.getByRole('button', { name: 'Restaurar recorte de calibração' }).click()
  await expect(pairSelect).toHaveValue('todos')
  await expect(searchInput).toHaveValue('')
  await expect(counter).toContainText('Exibindo 4 de 4')

  // Atalho contextual em #avaliacoes-modulares -> #analise?secao=calibracao-multimetodo
  await page.evaluate(() => { window.location.hash = '#avaliacoes-modulares' })
  await expect(page.getByRole('heading', { level: 1, name: 'Avaliações modulares' })).toBeVisible()
  await expect(page.getByText('Carregando avaliações modulares…')).toBeHidden()
  const shortcutLink = page.getByRole('link', { name: 'Abrir calibração multimétodo na Análise' })
  await expect(shortcutLink).toBeVisible()
  await shortcutLink.click()
  await expect(page).toHaveURL(/#analise\?secao=calibracao-multimetodo$/)
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()

  // Exportação reproduzível JSON
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar calibração multimétodo (JSON)' }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-auditoria-calibracao-multimetodo-\d{4}-\d{2}-\d{2}\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonText = ''
  for await (const chunk of jsonStream!) jsonText += chunk.toString('utf8')
  const exportedJson = JSON.parse(jsonText)
  expect(exportedJson.schema).toBe('hirs-ultra.analysis.multimethod-calibration/v1')
  expect(exportedJson.summary.total_method_pair_overlaps).toBe(4)
  expect(exportedJson.summary.calibration_estimates_computed).toBe(0)

  // Exportação reproduzível CSV
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar calibração multimétodo (CSV)' }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-auditoria-calibracao-multimetodo-\d{4}-\d{2}-\d{2}\.csv$/)
  const csvStream = await csvDownload.createReadStream()
  let csvText = ''
  for await (const chunk of csvStream!) csvText += chunk.toString('utf8')
  expect(csvText).toContain('# schema: hirs-ultra.analysis.multimethod-calibration/v1')
  expect(csvText).toContain('# calibration_estimates_computed: 0')
  expect(csvText).toContain('atus-episodio-categoria')

  // Zero estouro horizontal em 320x740 e zero erros
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})

test('HIEA: auditoria descritiva de avaliações externas, curadoria, filtros, exportação JSON/CSV e 320px sem estouro', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('requestfailed', (req) => {
    const reason = req.failure()?.errorText ?? ''
    // Cancelamentos de fetch same-origin ao recarregar/trocar de seção são esperados e não são erros da aplicação.
    if (/cancelled|canceled|ERR_ABORTED/i.test(reason)) return
    errors.push(`requestfailed: ${req.url()}`)
  })

  // Inicia em #atlas para evitar cancelamento de fetches de #analise no WebKit antes do consentimento
  await page.goto('/#atlas')
  await expect(page.getByRole('heading', { level: 1, name: 'Human Identity Atlas' })).toBeVisible()
  const origin = new URL(page.url()).origin
  const post = (path: string, data: unknown) =>
    page.request.post(path, { headers: { Origin: origin }, data })

  // Revoga consentimento antes de validar o bloqueio 403
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/external-assessments-audit')).status()).toBe(403)

  // Concede consentimento pessoal ativo
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético HIEA avaliações externas',
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)

  // Semeia 2 avaliações externas sintéticas (1 vinculada ao Atlas, 1 sem vínculo)
  const linkedId = globalThis.crypto.randomUUID()
  const unlinkedId = globalThis.crypto.randomUUID()

  expect((await post('/api/personal/assessments', {
    id: linkedId,
    accepted: true,
    consent_version: '1.0.0',
    result: {
      instrument: 'Instrumento Alfa HIEA E2E',
      edition: 'edição sintética 1.0',
      measure: 'Contagem observada',
      reported_value: 7.5,
      unit: 'unidades',
      assessed_on: '2026-12-12',
      professional_reference: 'Referência sintética Alfa',
      document_sha256: 'a'.repeat(64),
    },
  })).status()).toBe(200)

  expect((await post('/api/personal/assessments', {
    id: unlinkedId,
    accepted: true,
    consent_version: '1.0.0',
    result: {
      instrument: 'Instrumento Beta HIEA E2E',
      edition: 'edição sintética 2.0',
      measure: 'Registro descritivo',
      reported_value: 4.0,
      unit: 'pontos',
      assessed_on: '2026-11-20',
      professional_reference: 'Referência sintética Beta',
    },
  })).status()).toBe(200)

  expect((await post('/api/personal/evidence', {
    node_id: 'atus-episodio-categoria',
    node_version: 1,
    source_id: linkedId,
    method: 'avaliacao_externa',
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  // Navega para #analise?secao=avaliacoes-externas com recarga limpa para garantir estabilidade no WebKit
  await page.goto('/?hiea=1#analise?secao=avaliacoes-externas')
  const section = page.locator('#avaliacoes-externas')
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()
  await expect(section).toContainText('Inventário estritamente descritivo: não converte escores externos')
  await expect(section.locator('svg.external-audit-chart-svg')).toBeVisible()
  await expect(section).toContainText('Instrumento Alfa HIEA E2E')
  await expect(section).toContainText('Instrumento Beta HIEA E2E')
  await expect(section).toContainText('bfi-original-ptbr-2022')
  await section.getByRole('button', { name: /Mostrar mais candidatos de curadoria/ }).click()
  await expect(section).toContainText('ipip-bffm-50-en')

  // Filtros descritivos + contador vivo + estado vazio + restauração
  const counter = section.getByTestId('external-audit-count')
  await expect(counter).toContainText('Exibindo 2 de 2 avaliação(ões) externa(s) registrada(s).')

  await section.getByRole('button', { name: 'Vinculadas ao Atlas' }).click()
  await expect(counter).toContainText('Exibindo 1 de 2')
  await expect(section).toContainText('Instrumento Alfa HIEA E2E')

  await section.getByRole('button', { name: 'Sem data' }).click()
  await expect(counter).toContainText('Exibindo 0 de 2')
  await expect(section).toContainText('Nenhuma avaliação externa corresponde ao recorte selecionado.')

  await section.getByRole('button', { name: 'Restaurar recorte de avaliações externas' }).click()
  await expect(counter).toContainText('Exibindo 2 de 2')

  // Bloco 2: filtro alfabético por instrumento registrado (#external-instrument-filter)
  const instrumentSelect = section.locator('#external-instrument-filter')
  await expect(section.locator('label[for="external-instrument-filter"]')).toHaveText('Instrumento registrado')
  const instrumentOptions = await instrumentSelect.locator('option').allTextContents()
  expect(instrumentOptions[0]).toBe('Todos os instrumentos registrados')
  const registeredOptions = instrumentOptions.slice(1)
  expect(registeredOptions).toEqual([...registeredOptions].sort((a, b) => a.localeCompare(b, 'pt-BR')))
  expect(registeredOptions).toContain('Instrumento Alfa HIEA E2E')
  expect(registeredOptions).toContain('Instrumento Beta HIEA E2E')
  await instrumentSelect.selectOption('Instrumento Beta HIEA E2E')
  await expect(counter).toContainText('Exibindo 1 de 2')
  await expect(section).toContainText('Instrumento Beta HIEA E2E')

  // Bloco 2: busca textual no inventário factual e nos candidatos de curadoria
  const externalSearch = section.getByTestId('external-assessment-search')
  await expect(section.locator('label[for="external-assessment-search"]')).toHaveText('Buscar avaliação externa ou curadoria')
  const curationCounter = section.getByTestId('external-curation-count')
  await externalSearch.fill('referência sintética alfa')
  await expect(counter).toContainText('Exibindo 0 de 2')
  await instrumentSelect.selectOption('todos')
  await expect(counter).toContainText('Exibindo 1 de 2')
  await expect(section).toContainText('Instrumento Alfa HIEA E2E')

  await externalSearch.fill('ipip-bffm-50-en')
  await expect(counter).toContainText('Exibindo 0 de 2')
  await expect(curationCounter).toContainText('candidato(s) de curadoria no recorte')
  await expect(section).toContainText('ipip-bffm-50-en')
  await expect(section).not.toContainText('bfi-original-ptbr-2022')

  // Estado vazio acessível quando nada corresponde ao recorte
  await externalSearch.fill('inexistente-hiea-bloco2-xyz')
  await expect(counter).toContainText('Exibindo 0 de 2')
  await expect(section).toContainText('Nenhuma avaliação externa corresponde ao recorte selecionado.')
  await expect(curationCounter).toContainText('Exibindo 0 de 0 candidato(s) de curadoria no recorte')
  await expect(section).toContainText('Nenhum candidato de curadoria corresponde à busca selecionada.')

  // Restauração unificada limpa vínculo, data, instrumento e busca
  await section.getByRole('button', { name: 'Vinculadas ao Atlas' }).click()
  await section.getByRole('button', { name: 'Restaurar recorte de avaliações externas' }).click()
  await expect(instrumentSelect).toHaveValue('todos')
  await expect(externalSearch).toHaveValue('')
  await expect(counter).toContainText('Exibindo 2 de 2')
  await expect(section.getByRole('button', { name: 'Restaurar recorte de avaliações externas' })).toHaveCount(0)

  // Atalho contextual na seção de resultados externos de #pesquisa-pessoal
  await page.goto('/?hiea-pessoal=1#pesquisa-pessoal')
  await expect(page.getByRole('heading', { level: 1, name: 'Pesquisa pessoal' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Resultados de avaliações externas' })).toBeVisible()
  const externalShortcut = page.getByRole('link', { name: 'Abrir auditoria de avaliações externas na Análise' })
  await expect(externalShortcut).toBeVisible()
  await externalShortcut.click()
  await expect(page).toHaveURL(/#analise\?secao=avaliacoes-externas$/)
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()

  // Exportação reproduzível JSON e CSV
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar avaliações externas (JSON)' }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-auditoria-avaliacoes-externas-\d{4}-\d{2}-\d{2}\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonText = ''
  for await (const chunk of jsonStream!) jsonText += chunk.toString('utf8')
  const exportedJson = JSON.parse(jsonText)
  expect(exportedJson.schema).toBe('hirs-ultra.analysis.external-assessments-audit/v1')
  expect(exportedJson.summary.normative_conversions_computed).toBe(0)
  expect(exportedJson.recorded_assessments.length).toBe(2)

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar avaliações externas (CSV)' }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-auditoria-avaliacoes-externas-\d{4}-\d{2}-\d{2}\.csv$/)
  const csvStream = await csvDownload.createReadStream()
  let csvText = ''
  for await (const chunk of csvStream!) csvText += chunk.toString('utf8')
  expect(csvText).toContain('# schema: hirs-ultra.analysis.external-assessments-audit/v1')
  expect(csvText).toContain('# normative_policy: inventario_descritivo_sem_conversao_normativa_ou_diagnostico')
  expect(csvText).toContain('Instrumento Alfa HIEA E2E')

  // Zero estouro horizontal em 320x740 e zero erros
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})

test('HISP: auditoria de planos de investigação, sessões guiadas e reaproveitamento contextual', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('requestfailed', (req) => {
    const reason = req.failure()?.errorText ?? ''
    // Cancelamentos de fetch same-origin ao recarregar/trocar de seção são esperados e não são erros da aplicação.
    if (/cancelled|canceled|ERR_ABORTED/i.test(reason)) return
    errors.push(`requestfailed: ${req.url()}`)
  })

  // Inicia em #atlas para evitar cancelamento de fetches de #analise no WebKit antes do consentimento
  await page.goto('/#atlas')
  await expect(page.getByRole('heading', { level: 1, name: 'Human Identity Atlas' })).toBeVisible()
  const origin = new URL(page.url()).origin
  const post = (path: string, data: unknown) =>
    page.request.post(path, { headers: { Origin: origin }, data })

  // Revoga consentimento antes de validar o bloqueio 403
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/investigation-plans-audit')).status()).toBe(403)

  // Concede consentimento pessoal ativo
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético HISP planos de investigação',
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)

  // Configura plano HMAA com objetivo privado (não pode vazar na auditoria)
  const hmaaResp = await page.request.get('/api/personal/hmaa?scope=rdoc-controle-cognitivo')
  expect(hmaaResp.status()).toBe(200)
  const hmaaSnapshot = await hmaaResp.json()
  const settings = {
    ...hmaaSnapshot.settings,
    level: 2,
    minutes: 35,
    effort: 5,
    objective: 'Narrativa privada HISP E2E que não deve aparecer',
    focus: 'rdoc-controle-cognitivo',
    context: 'estudo',
  }
  expect((await post('/api/personal/hmaa', { revision: 0, settings })).status()).toBe(204)

  const hmaaAfterCfg = await (await page.request.get('/api/personal/hmaa?scope=rdoc-controle-cognitivo')).json()
  const rev1 = hmaaAfterCfg.revision
  expect((await post('/api/personal/hmaa/operate', {
    revision: rev1,
    action: 'iniciar',
    activity: 'delimitar_objetivo',
    scope: 'rdoc-controle-cognitivo',
  })).status()).toBe(204)

  const hmaaAfterStart = await (await page.request.get('/api/personal/hmaa?scope=rdoc-controle-cognitivo')).json()
  const rev2 = hmaaAfterStart.revision
  expect((await post('/api/personal/hmaa/operate', {
    revision: rev2,
    action: 'concluir',
  })).status()).toBe(204)

  // Semeia 2 sessões sintéticas (1 observação encerrada + vinculada, 1 avaliação aguardando autorização)
  const obsId = globalThis.crypto.randomUUID()
  const evalId = globalThis.crypto.randomUUID()

  expect((await post('/api/personal/sessions', {
    id: obsId,
    kind: 'observacao',
    title: 'Sessão Alfa Observação HISP E2E',
    planned_for: '2026-12-20',
  })).status()).toBe(200)
  expect((await post(`/api/personal/sessions/${obsId}/close`, {})).status()).toBe(204)
  expect((await post('/api/personal/evidence', {
    node_id: 'atus-episodio-categoria',
    node_version: 1,
    source_id: obsId,
    method: 'sessao',
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  expect((await post('/api/personal/sessions', {
    id: evalId,
    kind: 'avaliacao',
    title: 'Sessão Beta Avaliação HISP E2E',
    planned_for: '2026-12-22',
  })).status()).toBe(200)

  // Navega para #analise?secao=planos-investigacao com recarga limpa
  await page.goto('/?hisp=1#analise?secao=planos-investigacao')
  const section = page.locator('#planos-investigacao')
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()
  await expect(section).toContainText('Auditoria estritamente descritiva: contabiliza planos de investigação')
  await expect(section).toContainText('0 parada(s) adaptativa(s) · 0 recomendação(ões) clínica(s)')
  await expect(section).not.toContainText('Narrativa privada HISP E2E')
  await expect(section.locator('svg.investigation-plans-chart-svg')).toBeVisible()
  await expect(section).toContainText('Sessão Alfa Observação HISP E2E')
  await expect(section).toContainText('Sessão Beta Avaliação HISP E2E')

  // Filtros descritivos + contadores vivos + estado vazio + restauração
  const plansCounter = section.getByTestId('investigation-plans-count')
  const sessionsCounter = section.getByTestId('investigation-sessions-count')
  await expect(plansCounter).toContainText('Exibindo 3 de 3 plano(s) de investigação registrado(s).')
  await expect(sessionsCounter).toContainText('Exibindo 3 de 3 sessão(ões) registrada(s).')

  await section.getByRole('button', { name: 'Aguarda autorização' }).click()
  await expect(plansCounter).toContainText('Exibindo 1 de 3')
  await expect(section).toContainText('Sessão Beta Avaliação HISP E2E')

  await section.getByRole('button', { name: 'Interrompidas' }).click()
  await expect(sessionsCounter).toContainText('Exibindo 0 de 3')
  await expect(section).toContainText('Nenhuma sessão corresponde ao recorte selecionado.')

  await section.getByRole('button', { name: 'Restaurar recorte de planos e sessões' }).click()
  await expect(plansCounter).toContainText('Exibindo 3 de 3')
  await expect(sessionsCounter).toContainText('Exibindo 3 de 3')

  // Bloco 2: seletor alfabético de protocolo registrado, busca textual, reaproveitamento e restauração unificada
  const protocolSelect = section.getByLabel('Protocolo registrado')
  await expect(protocolSelect).toHaveAttribute('id', 'investigation-protocol-filter')
  await expect(protocolSelect).toHaveValue('todos')
  const protocolOptionLabels = await protocolSelect.locator('option').allTextContents()
  const recordedProtocolLabels = protocolOptionLabels.slice(1)
  expect(recordedProtocolLabels.length).toBeGreaterThanOrEqual(3)
  expect(recordedProtocolLabels).toEqual([...recordedProtocolLabels].sort((a, b) => a.localeCompare(b, 'pt-BR')))
  await protocolSelect.selectOption('sessao:observacao')
  await expect(plansCounter).toContainText('Exibindo 1 de 3')
  await expect(sessionsCounter).toContainText('Exibindo 1 de 3')
  await expect(section).toContainText('Sessão Alfa Observação HISP E2E')
  await expect(section).not.toContainText('Sessão Beta Avaliação HISP E2E')

  const reuseSelect = section.getByLabel('Reaproveitamento contextual', { exact: true })
  await expect(reuseSelect).toHaveAttribute('id', 'investigation-reuse-filter')
  await reuseSelect.selectOption('com_reaproveitamento')
  await expect(sessionsCounter).toContainText('Exibindo 0 de 3')
  await expect(section).toContainText('Nenhuma sessão corresponde ao recorte selecionado.')
  await reuseSelect.selectOption('sem_reaproveitamento')
  await expect(sessionsCounter).toContainText('Exibindo 1 de 3')

  const plansSearch = section.getByLabel('Buscar plano, protocolo ou contexto')
  await expect(plansSearch).toHaveAttribute('id', 'investigation-plans-search')
  await plansSearch.fill('beta avaliação')
  await expect(plansCounter).toContainText('Exibindo 0 de 3')
  await plansSearch.fill('OBSERVAÇÃO')
  await expect(plansCounter).toContainText('Exibindo 1 de 3 plano(s) de investigação registrado(s) para a busca “OBSERVAÇÃO”.')
  await expect(sessionsCounter).toContainText('Exibindo 1 de 3 sessão(ões) registrada(s) para a busca “OBSERVAÇÃO”.')

  await section.getByRole('button', { name: 'Aguarda autorização' }).click()
  await section.getByRole('button', { name: 'Restaurar recorte de planos e sessões' }).click()
  await expect(protocolSelect).toHaveValue('todos')
  await expect(reuseSelect).toHaveValue('todas')
  await expect(plansSearch).toHaveValue('')
  await expect(section.getByRole('button', { name: 'Aguarda autorização' })).toHaveAttribute('aria-pressed', 'false')
  await expect(plansCounter).toContainText('Exibindo 3 de 3 plano(s) de investigação registrado(s).')
  await expect(sessionsCounter).toContainText('Exibindo 3 de 3 sessão(ões) registrada(s).')
  await expect(section.getByRole('button', { name: 'Restaurar recorte de planos e sessões' })).toBeDisabled()

  await plansSearch.fill('termo sintético inexistente hisp')
  await expect(plansCounter).toContainText('Exibindo 0 de 3')
  await expect(sessionsCounter).toContainText('Exibindo 0 de 3')
  await expect(section).toContainText('Nenhum plano de investigação corresponde ao recorte selecionado.')
  await section.getByRole('button', { name: 'Restaurar recorte de planos e sessões' }).click()
  await expect(plansSearch).toHaveValue('')
  await expect(plansCounter).toContainText('Exibindo 3 de 3')

  // Atalho contextual em #avaliacoes-modulares -> #analise?secao=planos-investigacao
  await page.goto('/?hisp-modulares=1#avaliacoes-modulares')
  await expect(page.getByRole('heading', { level: 1, name: 'Avaliações modulares' })).toBeVisible()
  await expect(page.getByText('Carregando avaliações modulares…')).toBeHidden()
  const plansShortcut = page.getByRole('link', { name: 'Abrir auditoria de planos e sessões na Análise' })
  await expect(plansShortcut).toBeVisible()
  await plansShortcut.click()
  await expect(page).toHaveURL(/#analise\?secao=planos-investigacao$/)
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()
  await expect(plansCounter).toContainText('Exibindo 3 de 3')

  // Downloads JSON e CSV reproduzíveis
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar planos de investigação (JSON)' }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-auditoria-planos-investigacao-\d{4}-\d{2}-\d{2}\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonText = ''
  for await (const chunk of jsonStream!) jsonText += chunk.toString('utf8')
  const exportedJson = JSON.parse(jsonText)
  expect(exportedJson.schema).toBe('hirs-ultra.analysis.investigation-plans-audit/v1')
  expect(exportedJson.summary.adaptive_stopping_computed).toBe(0)
  expect(exportedJson.summary.clinical_recommendations_computed).toBe(0)
  expect(jsonText).not.toContain('Narrativa privada HISP E2E')

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar planos de investigação (CSV)' }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-auditoria-planos-investigacao-\d{4}-\d{2}-\d{2}\.csv$/)
  const csvStream = await csvDownload.createReadStream()
  let csvText = ''
  for await (const chunk of csvStream!) csvText += chunk.toString('utf8')
  expect(csvText).toContain('# schema: hirs-ultra.analysis.investigation-plans-audit/v1')
  expect(csvText).toContain('# adaptive_stopping_computed: 0')
  expect(csvText).toContain('delimitar_objetivo')

  // Zero estouro horizontal em 320x740
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )

  // Revogação bloqueia imediatamente com 403
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect((await page.request.get('/api/personal/evidence/investigation-plans-audit')).status()).toBe(403)
  expect(errors).toEqual([])
})

test('HIDS: auditoria de fontes digitais, proveniência de extratores e revogação', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(err.message))

  await page.goto('/#atlas')
  await expect(page.getByRole('heading', { level: 1, name: 'Human Identity Atlas' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  const origin = new URL(page.url()).origin
  const post = (url: string, data: unknown) =>
    page.request.post(url, { data, headers: { Origin: origin } })
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})

  // Revoga consentimento antes de checar 403
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/digital-sources-audit')).status()).toBe(403)

  // Concede consentimento pessoal ativo
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético HIDS fontes digitais',
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)

  // 1) Fonte digital ativa com sentinela privada (não pode vazar)
  const activeId = globalThis.crypto.randomUUID()
  const privateSentinel = 'SentinelaPrivadaHIDSE2ENaoPodeVazar'
  expect((await post('/api/dpe/import', {
    id: activeId,
    channel: 'texto_colado',
    context: 'estudo',
    theme: 'aprendizagem',
    accepted: true,
    consent_version: '1.0.0',
    content: { kind: 'texto', text: `${privateSentinel} registro descritivo de estudo\nsegunda linha sintetica` },
  })).status()).toBe(201)

  // 2) Fonte digital indisponível
  const unavailableId = globalThis.crypto.randomUUID()
  expect((await post('/api/dpe/import', {
    id: unavailableId,
    channel: 'arquivo_txt',
    context: 'trabalho',
    theme: 'projeto',
    accepted: true,
    consent_version: '1.0.0',
    content: { kind: 'indisponivel' },
  })).status()).toBe(201)

  // 3) Fonte digital revogada
  const revokedId = globalThis.crypto.randomUUID()
  expect((await post('/api/dpe/import', {
    id: revokedId,
    channel: 'arquivo_csv',
    context: 'cotidiano',
    theme: 'rotina',
    accepted: true,
    consent_version: '1.0.0',
    content: { kind: 'texto', text: 'texto\n"registro sintetico um"\nregistro dois' },
  })).status()).toBe(201)
  expect((await post(`/api/dpe/sources/${revokedId}/revoke`, {})).status()).toBe(204)

  // Vínculo de evidência da fonte ativa ao Atlas
  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-inibicao-resposta',
    node_version: 1,
    source_id: activeId,
    method: 'dpe',
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  // Verifica contrato JSON da API
  const auditResp = await page.request.get('/api/personal/evidence/digital-sources-audit')
  expect(auditResp.status()).toBe(200)
  const auditJson = await auditResp.json()
  expect(auditJson.schema).toBe('hirs-ultra.evidence.digital-sources-audit/v1')
  expect(auditJson.epistemic_limits.personality_inference_computed).toBe(0)
  expect(auditJson.epistemic_limits.sentiment_inference_computed).toBe(0)
  expect(auditJson.epistemic_limits.lexical_scores_computed).toBe(0)
  expect(auditJson.epistemic_limits.raw_text_exposed).toBe(0)
  expect(auditJson.epistemic_limits.ranking_computed).toBe(0)
  expect(auditJson.summary.active_sources).toBeGreaterThanOrEqual(1)
  expect(auditJson.summary.unavailable_sources).toBeGreaterThanOrEqual(1)
  expect(auditJson.summary.revoked_sources).toBeGreaterThanOrEqual(1)
  expect(auditJson.summary.linked_sources).toBeGreaterThanOrEqual(1)
  expect(JSON.stringify(auditJson)).not.toContain(privateSentinel)

  // Navega via /#atlas -> /?hids=1#analise?secao=fontes-digitais
  await page.goto('/#atlas')
  await page.waitForLoadState('networkidle')
  await page.goto('/?hids=1#analise?secao=fontes-digitais')

  const section = page.locator('#fontes-digitais')
  await expect(section).toBeVisible()
  await expect(section.getByRole('heading', { name: 'Fontes digitais, extratores e revogação' })).toBeVisible()
  await expect(section.getByRole('note')).toContainText('Auditoria estritamente descritiva de fontes digitais')

  // KPIs e gráfico SVG acessível
  await expect(section.locator('svg[role="img"]')).toBeVisible()
  const inventoryCounter = section.getByTestId('digital-sources-inventory-count')
  const totalCount = auditJson.inventory.length
  await expect(inventoryCounter).toContainText(`Exibindo ${totalCount} de ${totalCount}`)

  // Filtros de estado e canal + restauração
  const statusSelect = section.locator('#digital-sources-status-filter')
  const channelSelect = section.locator('#digital-sources-channel-filter')
  const resetBtn = section.getByRole('button', { name: 'Restaurar recorte de fontes digitais' })
  await expect(resetBtn).toBeDisabled()

  await statusSelect.selectOption('revogada')
  await expect(resetBtn).toBeEnabled()
  await expect(inventoryCounter).toContainText(`Exibindo ${auditJson.summary.revoked_sources} de ${totalCount}`)

  await channelSelect.selectOption('texto_colado')
  await expect(inventoryCounter).toContainText(`Exibindo 0 de ${totalCount}`)

  await resetBtn.click()
  await expect(resetBtn).toBeDisabled()
  await expect(inventoryCounter).toContainText(`Exibindo ${totalCount} de ${totalCount}`)

  // Bloco 2: filtros por versão de extrator e contexto (ordem alfabética) + busca textual
  type HidsInventoryItem = {
    id: string
    status: string
    channel: string
    context: string | null
    theme: string | null
    extractor_version: string
    consent_version: string
    linked_targets: string[]
  }
  const hidsInventory = auditJson.inventory as HidsInventoryItem[]
  const extractorSelect = section.locator('#digital-sources-extractor-filter')
  const contextSelect = section.locator('#digital-sources-context-filter')
  const searchInput = section.locator('#digital-sources-search')
  await expect(section.getByLabel('Versão de extrator das fontes digitais')).toBeVisible()
  await expect(section.getByLabel('Âmbito contextual das fontes digitais')).toBeVisible()
  await expect(section.getByLabel('Buscar no recorte de fontes digitais')).toBeVisible()

  const optionValues = async (select: typeof extractorSelect) =>
    (await select.locator('option').evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value))).slice(1)
  const sortedByLabel = (rows: Array<{ code: string; label: string }>) =>
    [...rows].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR') || a.code.localeCompare(b.code, 'pt-BR')).map((row) => row.code)
  expect(await optionValues(extractorSelect)).toEqual(sortedByLabel(auditJson.by_extractor_version))
  expect(await optionValues(contextSelect)).toEqual(sortedByLabel(auditJson.by_context))

  const extractorCode = hidsInventory.find((item) => item.id === activeId)!.extractor_version
  const extractorExpected = hidsInventory.filter((item) => item.extractor_version === extractorCode).length
  await extractorSelect.selectOption(extractorCode)
  await expect(resetBtn).toBeEnabled()
  await expect(inventoryCounter).toContainText(`Exibindo ${extractorExpected} de ${totalCount}`)
  await resetBtn.click()
  await expect(extractorSelect).toHaveValue('todos')

  const contextExpected = hidsInventory.filter((item) => (item.context ?? 'sem_contexto') === 'estudo').length
  expect(contextExpected).toBeGreaterThanOrEqual(1)
  await contextSelect.selectOption('estudo')
  await expect(resetBtn).toBeEnabled()
  await expect(inventoryCounter).toContainText(`Exibindo ${contextExpected} de ${totalCount}`)

  // Busca textual sem distinção de maiúsculas/minúsculas por identificador e por vínculo
  const idExpected = hidsInventory.filter((item) =>
    [item.id, item.channel, item.context ?? 'sem_contexto', item.theme ?? 'sem_tema', item.extractor_version, item.consent_version, item.status, ...item.linked_targets]
      .join(' ').toLowerCase().includes(activeId.toLowerCase()),
  ).length
  await searchInput.fill(activeId.toUpperCase())
  await expect(inventoryCounter).toContainText(`Exibindo ${idExpected} de ${totalCount}`)
  await expect(inventoryCounter).toContainText(`para a busca`)

  await searchInput.fill('RDOC-INIBICAO-RESPOSTA')
  const linkExpected = hidsInventory.filter((item) =>
    [item.id, item.channel, item.context ?? 'sem_contexto', item.theme ?? 'sem_tema', item.extractor_version, item.consent_version, item.status, ...item.linked_targets]
      .join(' ').toLowerCase().includes('rdoc-inibicao-resposta'),
  ).length
  expect(linkExpected).toBeGreaterThanOrEqual(1)
  await expect(inventoryCounter).toContainText(`Exibindo ${linkExpected} de ${totalCount}`)

  // A busca nunca alcança texto bruto
  await searchInput.fill(privateSentinel)
  await expect(inventoryCounter).toContainText(`Exibindo 0 de ${totalCount}`)

  // Restauração unificada de todos os filtros HIDS em um clique
  await statusSelect.selectOption('ativa')
  await channelSelect.selectOption('texto_colado')
  await extractorSelect.selectOption(extractorCode)
  await contextSelect.selectOption('estudo')
  await searchInput.fill('estudo')
  await section.locator('#digital-sources-date-from').fill('2000-01-01')
  await section.locator('#digital-sources-date-to').fill('2099-12-31')
  await expect(resetBtn).toBeEnabled()
  await resetBtn.click()
  await expect(resetBtn).toBeDisabled()
  await expect(statusSelect).toHaveValue('todos')
  await expect(channelSelect).toHaveValue('todos')
  await expect(extractorSelect).toHaveValue('todos')
  await expect(contextSelect).toHaveValue('todos')
  await expect(searchInput).toHaveValue('')
  await expect(section.locator('#digital-sources-date-from')).toHaveValue('')
  await expect(section.locator('#digital-sources-date-to')).toHaveValue('')
  await expect(inventoryCounter).toContainText(`Exibindo ${totalCount} de ${totalCount}`)
  await expect(inventoryCounter).not.toContainText('para a busca')

  // Atalho contextual em #dados-digitais -> #analise?secao=fontes-digitais
  // Navegação apenas por hash (sem recarregar o documento) até #dados-digitais
  await page.evaluate(() => { window.location.hash = '#dados-digitais' })
  await expect(page.getByRole('heading', { level: 1, name: 'Observações digitais' })).toBeVisible()
  const digitalShortcut = page.getByRole('link', { name: 'Abrir auditoria de fontes digitais na Análise' })
  await expect(digitalShortcut).toBeVisible()
  await digitalShortcut.click()
  await expect(page).toHaveURL(/#analise\?secao=fontes-digitais$/)
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()
  await expect(inventoryCounter).toContainText(`Exibindo ${totalCount} de ${totalCount}`)

  // Downloads JSON e CSV reproduzíveis (sem texto bruto)
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar fontes digitais (JSON)' }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-auditoria-fontes-digitais-\d{4}-\d{2}-\d{2}\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonText = ''
  for await (const chunk of jsonStream!) jsonText += chunk.toString('utf8')
  const exportedJson = JSON.parse(jsonText)
  expect(exportedJson.schema).toBe('hirs-ultra.analysis.digital-sources-audit/v1')
  expect(exportedJson.epistemic_limits.raw_text_exposed).toBe(0)
  expect(jsonText).not.toContain(privateSentinel)

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar fontes digitais (CSV)' }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-auditoria-fontes-digitais-\d{4}-\d{2}-\d{2}\.csv$/)
  const csvStream = await csvDownload.createReadStream()
  let csvText = ''
  for await (const chunk of csvStream!) csvText += chunk.toString('utf8')
  expect(csvText).toContain('# schema: hirs-ultra.analysis.digital-sources-audit/v1')
  expect(csvText).toContain('# raw_text_exposed: 0')
  expect(csvText).not.toContain(privateSentinel)

  // Zero estouro horizontal em 320x740
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )

  // Revogação bloqueia imediatamente com 403
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect((await page.request.get('/api/personal/evidence/digital-sources-audit')).status()).toBe(403)
  expect(errors).toEqual([])
})


test('HIPN: auditoria de registros pessoais, versões de atividade e vínculos', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })

await page.goto('/#atlas')
  await expect(page.getByRole('heading', { level: 1, name: 'Human Identity Atlas' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  const origin = new URL(page.url()).origin
  const post = (url: string, data: unknown) =>
    page.request.post(url, { data, headers: { Origin: origin } })

  // Garantir estado inicial sem consentimento ativo -> 403
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/personal-entries-audit')).status()).toBe(403)

  const aliasSentinel = 'ApelidoSinteticoHIPNE2ENaoPodeVazar'
  const narrativeSentinel1 = 'NarrativaPrivadaHIPNE2EUmaNaoPodeVazar'
  const narrativeSentinel2 = 'NarrativaPrivadaHIPNE2EDoisNaoPodeVazar'

  // Ativar consentimento sintético
  expect((await post('/api/personal/profile', {
    alias: aliasSentinel,
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)

  // Criar dois registros sintéticos em atividades e contextos distintos
  const entryLinkedId = globalThis.crypto.randomUUID()
  const entryUnlinkedId = globalThis.crypto.randomUUID()

  expect((await post('/api/personal/entries', {
    id: entryLinkedId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    context: 'estudo',
    narrative: `${narrativeSentinel1} registro sintetico de estudo para auditoria HIPN`,
  })).status()).toBe(200)

  expect((await post('/api/personal/entries', {
    id: entryUnlinkedId,
    activity_id: 'trajetoria',
    activity_version: '1.0.0',
    context: 'trabalho',
    narrative: `${narrativeSentinel2} registro sintetico de transicao para auditoria HIPN`,
  })).status()).toBe(200)

  // Vincular o primeiro registro (method = 'caderno') a um elemento do Atlas
  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-controle-cognitivo',
    node_version: 1,
    source_id: entryLinkedId,
    method: 'caderno',
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  // Validar resposta HTTP 200 e zero vazamento de narrativa ou apelido
  const auditResponse = await page.request.get('/api/personal/evidence/personal-entries-audit')
  expect(auditResponse.status()).toBe(200)
  const auditRaw = await auditResponse.text()
  expect(auditRaw).not.toContain(aliasSentinel)
  expect(auditRaw).not.toContain(narrativeSentinel1)
  expect(auditRaw).not.toContain(narrativeSentinel2)

  const audit = JSON.parse(auditRaw) as {
    schema: string
    epistemic_limits: {
      narrative_text_exposed: number
      alias_exposed: number
      personality_inference_computed: number
      sentiment_inference_computed: number
      clinical_inference_computed: number
      ranking_computed: number
    }
    profile_state: {
      active_consent_version: string
      consent_active: boolean
    }
    summary: {
      total_entries: number
      active_consent_entries: number
      linked_entries: number
      total_evidence_links: number
      distinct_activities: number
      distinct_activity_versions: number
    }
    inventory: { id: string; consent_alignment: string; linked_evidence_count: number; linked_targets: string[] }[]
  }
  expect(audit.schema).toBe('hirs-ultra.evidence.personal-entries-audit/v1')
  expect(audit.epistemic_limits.narrative_text_exposed).toBe(0)
  expect(audit.epistemic_limits.alias_exposed).toBe(0)
  expect(audit.epistemic_limits.personality_inference_computed).toBe(0)
  expect(audit.epistemic_limits.sentiment_inference_computed).toBe(0)
  expect(audit.epistemic_limits.clinical_inference_computed).toBe(0)
  expect(audit.epistemic_limits.ranking_computed).toBe(0)
  expect(audit.profile_state.active_consent_version).toBe('1.0.0')
  expect(audit.profile_state.consent_active).toBe(true)
  expect(audit.summary.total_entries).toBeGreaterThanOrEqual(2)
  expect(audit.summary.active_consent_entries).toBeGreaterThanOrEqual(2)
  expect(audit.summary.linked_entries).toBeGreaterThanOrEqual(1)
  expect(audit.summary.total_evidence_links).toBeGreaterThanOrEqual(1)
  expect(audit.summary.distinct_activities).toBeGreaterThanOrEqual(2)
  expect(audit.summary.distinct_activity_versions).toBeGreaterThanOrEqual(2)

  // Navegar limpamente via /#atlas -> /?hipn=1#analise?secao=registros-pessoais
  await page.goto('/#atlas')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.goto('/?hipn=1#analise?secao=registros-pessoais')

  const section = page.locator('#registros-pessoais')
  await expect(section).toBeVisible()
  await expect(section.getByRole('heading', { name: 'Registros pessoais, versões de atividade e vínculos' })).toBeVisible()

  // Garantir zero vazamento no DOM renderizado
  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel1)
  expect(sectionText).not.toContain(narrativeSentinel2)

  // Verificar gráfico SVG acessível
  await expect(
    section.getByRole('img', { name: 'Distribuição descritiva de registros pessoais por atividade e alinhamento de consentimento em ordem alfabética' }),
  ).toBeVisible()

  // Verificar filtros de alinhamento e atividade + restauração unificada
  const alignmentSelect = section.getByLabel('Alinhamento de consentimento dos registros pessoais', { exact: true })
  const activitySelect = section.getByLabel('Atividade dos registros pessoais', { exact: true })
  const inventoryCount = section.getByTestId('personal-entries-inventory-count')

  await alignmentSelect.selectOption('consentimento_vigente')
  await expect(inventoryCount).toContainText(`de ${audit.inventory.length} registro(s) pessoal(is)`)

  await activitySelect.selectOption('diario')
  await expect(section).toContainText(entryLinkedId.slice(0, 8))
  await expect(section).not.toContainText(entryUnlinkedId.slice(0, 8))

  await section.getByRole('button', { name: 'Restaurar recorte de registros pessoais' }).click()
  await expect(alignmentSelect).toHaveValue('todos')
  await expect(activitySelect).toHaveValue('todos')
  await expect(inventoryCount).toContainText(`Exibindo ${audit.inventory.length} de ${audit.inventory.length}`)

  // Bloco 2: filtros por versão de atividade e contexto (ordem alfabética) + busca textual
  type HipnInventoryItem = {
    id: string
    activity_id: string
    activity_version: string
    context: string | null
    consent_version: string
    consent_alignment: string
    linked_targets: string[]
  }
  type HipnBreakdown = { code: string; label: string; count: number }
  const hipnAudit = audit as unknown as {
    inventory: HipnInventoryItem[]
    by_activity_version: HipnBreakdown[]
    by_context: HipnBreakdown[]
  }
  const hipnInventory = hipnAudit.inventory
  const totalEntries = hipnInventory.length
  const versionSelect = section.locator('#personal-entries-version-filter')
  const contextSelect = section.locator('#personal-entries-context-filter')
  const searchInput = section.locator('#personal-entries-search')
  const resetBtn = section.getByRole('button', { name: 'Restaurar recorte de registros pessoais' })
  await expect(section.getByLabel('Versão de atividade dos registros pessoais')).toBeVisible()
  await expect(section.getByLabel('Âmbito contextual dos registros pessoais')).toBeVisible()
  await expect(section.getByLabel('Buscar no recorte de registros pessoais')).toBeVisible()

  const optionValues = async (select: typeof versionSelect) =>
    (await select.locator('option').evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value))).slice(1)
  const sortedByLabel = (rows: HipnBreakdown[]) =>
    [...rows].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR') || a.code.localeCompare(b.code, 'pt-BR')).map((row) => row.code)
  expect(await optionValues(versionSelect)).toEqual(sortedByLabel(hipnAudit.by_activity_version))
  expect(await optionValues(contextSelect)).toEqual(sortedByLabel(hipnAudit.by_context))

  const linkedEntry = hipnInventory.find((entry) => entry.id === entryLinkedId)!
  const versionCode = `${linkedEntry.activity_id}@${linkedEntry.activity_version}`
  const versionExpected = hipnInventory.filter((entry) => `${entry.activity_id}@${entry.activity_version}` === versionCode).length
  await versionSelect.selectOption(versionCode)
  await expect(inventoryCount).toContainText(`Exibindo ${versionExpected} de ${totalEntries}`)
  await expect(section).toContainText(entryLinkedId.slice(0, 8))

  const contextExpected = hipnInventory.filter((entry) => (entry.context ?? 'sem_contexto') === 'trabalho').length
  expect(contextExpected).toBeGreaterThanOrEqual(1)
  await contextSelect.selectOption('trabalho')
  const versionAndContextExpected = hipnInventory.filter((entry) =>
    `${entry.activity_id}@${entry.activity_version}` === versionCode && (entry.context ?? 'sem_contexto') === 'trabalho',
  ).length
  await expect(inventoryCount).toContainText(`Exibindo ${versionAndContextExpected} de ${totalEntries}`)
  await resetBtn.click()
  await expect(versionSelect).toHaveValue('todos')
  await expect(contextSelect).toHaveValue('todos')

  await contextSelect.selectOption('trabalho')
  await expect(inventoryCount).toContainText(`Exibindo ${contextExpected} de ${totalEntries}`)
  await expect(section).toContainText(entryUnlinkedId.slice(0, 8))
  await expect(section).not.toContainText(entryLinkedId.slice(0, 8))
  await resetBtn.click()

  // Busca textual sem distinção de maiúsculas/minúsculas por identificador e por vínculo
  const haystack = (entry: HipnInventoryItem) =>
    [
      entry.id,
      entry.activity_id,
      entry.activity_version,
      `${entry.activity_id}@${entry.activity_version}`,
      entry.context ?? 'sem_contexto',
      entry.consent_version,
      entry.consent_alignment,
      ...entry.linked_targets,
    ].join(' ').toLowerCase()
  const idExpected = hipnInventory.filter((entry) => haystack(entry).includes(entryLinkedId.toLowerCase())).length
  expect(idExpected).toBe(1)
  await searchInput.fill(entryLinkedId.toUpperCase())
  await expect(inventoryCount).toContainText(`Exibindo ${idExpected} de ${totalEntries}`)
  await expect(inventoryCount).toContainText('para a busca')
  await expect(section).toContainText(entryLinkedId.slice(0, 8))
  await expect(section).not.toContainText(entryUnlinkedId.slice(0, 8))

  const linkExpected = hipnInventory.filter((entry) => haystack(entry).includes('rdoc-controle-cognitivo')).length
  expect(linkExpected).toBeGreaterThanOrEqual(1)
  await searchInput.fill('RDOC-CONTROLE-COGNITIVO')
  await expect(inventoryCount).toContainText(`Exibindo ${linkExpected} de ${totalEntries}`)

  // A busca nunca alcança narrativa nem apelido
  await searchInput.fill(narrativeSentinel1)
  await expect(inventoryCount).toContainText(`Exibindo 0 de ${totalEntries}`)
  await searchInput.fill(aliasSentinel)
  await expect(inventoryCount).toContainText(`Exibindo 0 de ${totalEntries}`)

  // Restauração unificada de todos os filtros HIPN em um clique
  await alignmentSelect.selectOption('consentimento_vigente')
  await activitySelect.selectOption('diario')
  await versionSelect.selectOption(versionCode)
  await contextSelect.selectOption('estudo')
  await searchInput.fill('estudo')
  await section.locator('#personal-entries-date-from').fill('2000-01-01')
  await section.locator('#personal-entries-date-to').fill('2099-12-31')
  await resetBtn.click()
  await expect(alignmentSelect).toHaveValue('todos')
  await expect(activitySelect).toHaveValue('todos')
  await expect(versionSelect).toHaveValue('todos')
  await expect(contextSelect).toHaveValue('todos')
  await expect(searchInput).toHaveValue('')
  await expect(section.locator('#personal-entries-date-from')).toHaveValue('')
  await expect(section.locator('#personal-entries-date-to')).toHaveValue('')
  await expect(inventoryCount).toContainText(`Exibindo ${totalEntries} de ${totalEntries}`)
  await expect(inventoryCount).not.toContainText('para a busca')

  // Atalho contextual em #historico -> #analise?secao=registros-pessoais
  // Navegação apenas por hash (sem recarregar o documento) até #historico
  await page.evaluate(() => { window.location.hash = '#historico' })
  await expect(page.getByRole('heading', { level: 1, name: 'Histórico e acompanhamento' })).toBeVisible()
  const personalShortcut = page.getByRole('link', { name: 'Abrir auditoria de registros pessoais na Análise' })
  await expect(personalShortcut).toBeVisible()
  await personalShortcut.click()
  await expect(page).toHaveURL(/#analise\?secao=registros-pessoais$/)
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()
  await expect(inventoryCount).toContainText(`Exibindo ${totalEntries} de ${totalEntries}`)

  // Exportação JSON e CSV sem narrativa nem apelido
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar registros pessoais (JSON)' }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-auditoria-registros-pessoais-\d{4}-\d{2}-\d{2}\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonText = ''
  for await (const chunk of jsonStream!) jsonText += chunk.toString('utf8')
  const exportedJson = JSON.parse(jsonText)
  expect(exportedJson.schema).toBe('hirs-ultra.analysis.personal-entries-audit/v1')
  expect(exportedJson.epistemic_limits.narrative_text_exposed).toBe(0)
  expect(exportedJson.epistemic_limits.alias_exposed).toBe(0)
  expect(jsonText).not.toContain(aliasSentinel)
  expect(jsonText).not.toContain(narrativeSentinel1)
  expect(jsonText).not.toContain(narrativeSentinel2)

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar registros pessoais (CSV)' }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-auditoria-registros-pessoais-\d{4}-\d{2}-\d{2}\.csv$/)
  const csvStream = await csvDownload.createReadStream()
  let csvText = ''
  for await (const chunk of csvStream!) csvText += chunk.toString('utf8')
  expect(csvText).toContain('# schema: hirs-ultra.analysis.personal-entries-audit/v1')
  expect(csvText).toContain('# narrative_text_exposed: 0')
  expect(csvText).toContain('# alias_exposed: 0')
  expect(csvText).not.toContain(aliasSentinel)
  expect(csvText).not.toContain(narrativeSentinel1)
  expect(csvText).not.toContain(narrativeSentinel2)

  // Zero estouro horizontal em 320x740
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )

  // Regressão 320px com fonte larga: no WebKit do Ubuntu 24.04 (DejaVu Sans como fallback de
  // system-ui) a opção "Autorreflexão sobre contextos (v1.0.0) (n)" do filtro de versão tem
  // min-content maior que a coluna disponível. Simula essa fonte e exige zero estouro.
  expect((await post('/api/personal/entries', {
    id: globalThis.crypto.randomUUID(),
    activity_id: 'contextos',
    activity_version: '1.0.0',
    context: 'cotidiano',
    narrative: 'Registro sintético de autorreflexão para regressão de layout HIPN',
  })).status()).toBe(200)
  await page.reload()
  await expect(section).toBeVisible()
  await expect(
    section.locator('#personal-entries-version-filter option', { hasText: 'Autorreflexão sobre contextos (v1.0.0)' }),
  ).toHaveCount(1)
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement | SVGElement>('html, body, body *')) {
      el.style.setProperty('font-family', "'DejaVu Sans'", 'important')
    }
  })
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('DejaVu Sans')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )

  // Revogação bloqueia imediatamente com 403
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect((await page.request.get('/api/personal/evidence/personal-entries-audit')).status()).toBe(403)
  expect(errors).toEqual([])
})


test('HICP: dossiê consolidado de auditoria descritiva, integridade SHA-256 e exportação JSON/CSV', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })

  await page.goto('/#atlas', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { level: 1, name: 'Human Identity Atlas' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  const origin = new URL(page.url()).origin
  const post = (url: string, data: unknown) =>
    page.request.post(url, { data, headers: { Origin: origin } })

  // Garantir estado inicial sem consentimento ativo -> 403
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/consolidated-dossier')).status()).toBe(403)

  const aliasSentinel = 'ApelidoSinteticoHICPE2ENaoPodeVazar'
  const narrativeSentinel = 'NarrativaPrivadaHICPE2ENaoPodeVazar'

  // Ativar consentimento sintético
  expect((await post('/api/personal/profile', {
    alias: aliasSentinel,
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)

  // Criar registro pessoal com narrativa sentinela + vínculo de evidência
  const entryId = globalThis.crypto.randomUUID()
  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    context: 'estudo',
    narrative: `${narrativeSentinel} registro sintetico para auditoria consolidada HICP`,
  })).status()).toBe(200)

  expect((await post('/api/personal/evidence', {
    node_id: 'rdoc-controle-cognitivo',
    node_version: 1,
    method: 'caderno',
    source_id: entryId,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  // Duas leituras consecutivas sobre estado inalterado devem produzir o mesmo master_sha256
  const res1 = await page.request.get('/api/personal/evidence/consolidated-dossier')
  expect(res1.status()).toBe(200)
  const dossier1 = await res1.json()
  const res2 = await page.request.get('/api/personal/evidence/consolidated-dossier')
  expect(res2.status()).toBe(200)
  const dossier2 = await res2.json()

  expect(dossier1.schema).toBe('hirs-ultra.evidence.consolidated-dossier/v1')
  expect(dossier1.total_domains).toBe(14)
  expect(dossier1.domains).toHaveLength(14)
  expect(dossier1.table_counts).toHaveLength(12)
  expect(dossier1.master_sha256).toHaveLength(64)
  expect(dossier1.master_sha256).toBe(dossier2.master_sha256)
  expect(dossier1.integrity_hygiene.personal_entries_narrative_exposed).toBe(false)
  expect(dossier1.integrity_hygiene.personal_profile_alias_exposed).toBe(false)
  expect(dossier1.integrity_hygiene.orphan_evidence_links_count).toBe(0)

  const rawApiText = JSON.stringify(dossier1)
  expect(rawApiText).not.toContain(aliasSentinel)
  expect(rawApiText).not.toContain(narrativeSentinel)

  // HICG integrada como 11º domínio, com proveniência governance_sha256
  const hicgDomain = dossier1.domains.find((domain: { phase_code: string }) => domain.phase_code === 'HICG')
  expect(hicgDomain).toBeTruthy()
  expect(hicgDomain.domain_key).toBe('governanca-consentimento')
  expect(hicgDomain.section_anchor).toBe('governanca-consentimento')
  expect(hicgDomain.tables).toEqual(['consent_events', 'personal_profile'])
  const governanceRes = await page.request.get('/api/personal/evidence/consent-governance-audit')
  expect(governanceRes.status()).toBe(200)
  const governance = await governanceRes.json()
  expect(hicgDomain.source_audit_sha256).toBe(governance.governance_sha256)
  expect(hicgDomain.record_count).toBe(governance.total_events)
  // HISI integrada como 12º domínio, com proveniência structural_integrity_sha256
  const hisiDomain = dossier1.domains.find((domain: { phase_code: string }) => domain.phase_code === 'HISI')
  expect(hisiDomain).toBeTruthy()
  expect(hisiDomain.domain_key).toBe('integridade-estrutural')
  expect(hisiDomain.section_anchor).toBe('integridade-estrutural')
  expect(hisiDomain.tables).toHaveLength(12)
  const structuralRes = await page.request.get('/api/personal/evidence/structural-integrity-audit')
  expect(structuralRes.status()).toBe(200)
  const structural = await structuralRes.json()
  expect(hisiDomain.source_audit_sha256).toBe(structural.structural_integrity_sha256)
  expect(hisiDomain.record_count).toBe(structural.total_checks)
  // HIAC integrada como 13º domínio, com proveniência atlas_coverage_sha256
  const hiacDomain = dossier1.domains.find((domain: { phase_code: string }) => domain.phase_code === 'HIAC')
  expect(hiacDomain).toBeTruthy()
  expect(hiacDomain.domain_key).toBe('cobertura-atlas-dominios')
  expect(hiacDomain.section_anchor).toBe('cobertura-atlas-dominios')
  expect(hiacDomain.tables).toEqual(['evidence_links'])
  const atlasCovRes = await page.request.get('/api/personal/evidence/atlas-domain-coverage')
  expect(atlasCovRes.status()).toBe(200)
  const atlasCov = await atlasCovRes.json()
  expect(hiacDomain.source_audit_sha256).toBe(atlasCov.atlas_coverage_sha256)
  expect(hiacDomain.record_count).toBe(atlasCov.summary.total_atlas_nodes)
  expect(atlasCov.summary.consolidated_domains_total).toBe(12)
  // HIAT integrada como 14º domínio, com projeção descritiva não circular dos 7 invariantes (nunca attestation_sha256)
  const hiatDomain = dossier1.domains.find((domain: { phase_code: string }) => domain.phase_code === 'HIAT')
  expect(hiatDomain).toBeTruthy()
  expect(hiatDomain.domain_key).toBe('conformidade-cientifica')
  expect(hiatDomain.section_anchor).toBe('conformidade-cientifica')
  expect(hiatDomain.tables).toHaveLength(12)
  const attestationRes = await page.request.get('/api/personal/evidence/compliance-attestation')
  expect(attestationRes.status()).toBe(200)
  const attestation = await attestationRes.json()
  expect(attestation.source_digests.master_sha256).toBe(dossier1.master_sha256)
  expect(hiatDomain.record_count).toBe(attestation.summary.total_invariants)
  expect(hiatDomain.record_count).toBe(7)
  expect(hiatDomain.evidence_link_count).toBe(attestation.summary.met_count)
  expect(hiatDomain.revoked_or_inactive_count).toBe(attestation.summary.pending_count)
  expect(hiatDomain.source_audit_sha256).toHaveLength(64)
  expect(hiatDomain.source_audit_sha256).not.toBe(attestation.integrity.attestation_sha256)
  const hiatProjection = {
    schema: 'hirs-ultra.evidence.compliance-attestation-domain-projection/v1',
    summary: {
      total_invariants: attestation.summary.total_invariants,
      met_count: attestation.summary.met_count,
      pending_count: attestation.summary.pending_count,
      descriptive_observation_count: attestation.summary.descriptive_observation_count,
      all_required_invariants_met: attestation.summary.all_required_invariants_met,
    },
    invariants: attestation.invariants.map((item: { invariant_id: string; status: string; required: boolean; observed_counts: Record<string, number> }) => ({
      invariant_id: item.invariant_id,
      status: item.status,
      required: item.required,
      observed_counts: item.observed_counts,
    })),
  }
  const sortKeysDeep = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sortKeysDeep)
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.keys(value as Record<string, unknown>).sort().map((key) => [key, sortKeysDeep((value as Record<string, unknown>)[key])]))
    }
    return value
  }
  const projectionDigest = await page.evaluate(async (text: string) => {
    const bytes = new TextEncoder().encode(text)
    const hash = await crypto.subtle.digest('SHA-256', bytes)
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('')
  }, JSON.stringify(sortKeysDeep(hiatProjection)))
  expect(hiatDomain.source_audit_sha256).toBe(projectionDigest)
  const completenessInvariant = attestation.invariants.find((item: { invariant_id: string }) => item.invariant_id === 'multidomain_cryptographic_completeness')
  expect(completenessInvariant.observed_counts.domains_total).toBe(14)

  for (const domain of dossier1.domains) {
    if (domain.phase_code !== 'HICG' && domain.phase_code !== 'HISI' && domain.phase_code !== 'HIAC' && domain.phase_code !== 'HIAT') {
      expect(domain.source_audit_sha256).toBeNull()
    }
  }

  // Navegar para #analise?secao=dossie-consolidado
  await page.goto('/?hicp=1#analise?secao=dossie-consolidado')
  const section = page.locator('#dossie-consolidado')
  await expect(section).toBeVisible()
  await expect(section.getByRole('heading', { level: 2, name: 'Dossiê consolidado de auditoria descritiva' })).toBeVisible()
  await expect(section).toContainText(dossier1.master_sha256)
  await expect(section).toContainText('abstenção explícita de inferência conjunta')
  await expect(section).not.toContainText(aliasSentinel)
  await expect(section).not.toContainText(narrativeSentinel)

  // Gráfico SVG descritivo e tabela do manifesto de domínios
  const chart = section.getByRole('img', {
    name: 'Gráfico descritivo de barras horizontais mostrando a contagem exata de registros por domínio de auditoria',
  })
  await expect(chart).toBeVisible()

  // Botão de salto direto para uma seção de domínio (HIPN)
  await section.getByRole('button', { name: 'Abrir seção Registros pessoais e versões de atividade', exact: true }).click()
  await expect(page.locator('#registros-pessoais')).toBeVisible()

  // Barra SVG da HICG navega até #governanca-consentimento
  await page.goto('/?hicp=1#analise?secao=dossie-consolidado')
  await expect(section).toBeVisible()
  await expect(section.locator('.consolidated-dossier-table')).toContainText('HICG')
  await expect(section.locator('.consolidated-dossier-table')).toContainText('HISI')
  await expect(section.locator('.consolidated-dossier-table')).toContainText('HIAC')
  await expect(section.locator('.consolidated-dossier-table')).toContainText('HIAT')
  await expect(chart.locator('.consolidated-dossier-bar-row')).toHaveCount(14)
  const hicgBar = chart.getByRole('button', { name: /^Ir para HICG — / })
  await expect(hicgBar).toHaveCount(1)
  await hicgBar.click()
  await expect(page.locator('#governanca-consentimento')).toBeVisible()
  await page.goto('/?hicp=1#analise?secao=dossie-consolidado')
  await expect(section).toBeVisible()
  const hisiBar = chart.getByRole('button', { name: /^Ir para HISI — / })
  await expect(hisiBar).toHaveCount(1)
  await hisiBar.click()
  await expect(page.locator('#integridade-estrutural')).toBeVisible()
  await page.goto('/?hicp=1#analise?secao=dossie-consolidado')
  await expect(section).toBeVisible()
  const hiacBar = chart.getByRole('button', { name: /^Ir para HIAC — / })
  await expect(hiacBar).toHaveCount(1)
  await hiacBar.click()
  await expect(page.locator('#cobertura-atlas-dominios')).toBeVisible()
  await page.goto('/?hicp=1#analise?secao=dossie-consolidado')
  await expect(section).toBeVisible()
  const hiatBar = chart.getByRole('button', { name: /^Ir para HIAT — / })
  await expect(hiatBar).toHaveCount(1)
  await hiatBar.click()
  await expect(page.locator('#conformidade-cientifica')).toBeVisible()
  await page.goto('/?hicp=1#analise?secao=dossie-consolidado')
  await expect(section).toBeVisible()
  await section.getByRole('button', { name: 'Abrir seção Governança de consentimento, versões de termos e trilha de revogações', exact: true }).click()
  await expect(page.locator('#governanca-consentimento')).toBeVisible()

  // Bloco 2: filtros, busca por metadados e restauração unificada
  await page.goto('/?hicp=1#analise?secao=dossie-consolidado')
  await expect(section).toBeVisible()
  const statusFilter = section.getByLabel('Situação dos domínios consolidados', { exact: true })
  const linksFilter = section.getByLabel('Vínculos no dossiê consolidado', { exact: true })
  const searchInput = section.getByLabel('Buscar no dossiê consolidado', { exact: true })
  const resetBtn = section.getByRole('button', { name: 'Restaurar recorte do dossiê consolidado', exact: true })
  const sliceSummary = section.getByText(/Exibindo \d+ de 14 domínios/)
  await expect(sliceSummary).toContainText('Exibindo 14 de 14 domínios')
  await expect(sliceSummary).toContainText('Exibindo 12 de 12 tabelas')

  const populated = dossier1.domains.filter((domain: { has_records: boolean }) => domain.has_records).length
  const empty = dossier1.domains.filter((domain: { has_records: boolean }) => !domain.has_records).length
  await statusFilter.selectOption('povoados')
  await expect(sliceSummary).toContainText(`Exibindo ${populated} de 14 domínios`)
  await statusFilter.selectOption('vazios')
  await expect(sliceSummary).toContainText(`Exibindo ${empty} de 14 domínios`)
  await statusFilter.selectOption('todos')

  const withLinks = dossier1.domains.filter((domain: { evidence_link_count: number }) => domain.evidence_link_count > 0).length
  await linksFilter.selectOption('com_vinculos')
  await expect(sliceSummary).toContainText(`Exibindo ${withLinks} de 14 domínios`)
  await linksFilter.selectOption('todos')

  await searchInput.fill('HIPN')
  await expect(sliceSummary).toContainText('Exibindo 1 de 14 domínios')
  await expect(section.locator('.consolidated-dossier-table')).toContainText('HIPN')
  await searchInput.fill('HICG')
  await expect(sliceSummary).toContainText('Exibindo 1 de 14 domínios')
  await expect(section.locator('.consolidated-dossier-table')).toContainText('governanca-consentimento')
  await expect(chart.locator('.consolidated-dossier-bar-row')).toHaveCount(1)
  await searchInput.fill('HISI')
  await expect(sliceSummary).toContainText('Exibindo 1 de 14 domínios')
  await expect(section.locator('.consolidated-dossier-table')).toContainText('integridade-estrutural')
  await expect(chart.locator('.consolidated-dossier-bar-row')).toHaveCount(1)
  await searchInput.fill('HIAC')
  await expect(sliceSummary).toContainText('Exibindo 1 de 14 domínios')
  await expect(section.locator('.consolidated-dossier-table')).toContainText('cobertura-atlas-dominios')
  await expect(chart.locator('.consolidated-dossier-bar-row')).toHaveCount(1)
  await searchInput.fill('HIAT')
  await expect(sliceSummary).toContainText('Exibindo 1 de 14 domínios')
  await expect(section.locator('.consolidated-dossier-table')).toContainText('conformidade-cientifica')
  await expect(chart.locator('.consolidated-dossier-bar-row')).toHaveCount(1)
  await searchInput.fill('consent_events')
  await expect(section.locator('.consolidated-dossier-table')).toContainText('HICG')
  await searchInput.fill('personal_entries')
  await expect(section.locator('.consolidated-dossier-hygiene-grid')).toContainText('personal_entries')
  await expect(sliceSummary).not.toContainText('Exibindo 0 de 12 tabelas')

  await searchInput.fill(narrativeSentinel)
  await expect(sliceSummary).toContainText('Exibindo 0 de 14 domínios')
  await expect(sliceSummary).toContainText('Exibindo 0 de 12 tabelas')
  await searchInput.fill(aliasSentinel)
  await expect(sliceSummary).toContainText('Exibindo 0 de 14 domínios')
  await expect(sliceSummary).toContainText('Exibindo 0 de 12 tabelas')

  await statusFilter.selectOption('povoados')
  await linksFilter.selectOption('com_vinculos')
  await searchInput.fill('HIPN')
  await resetBtn.click()
  await expect(statusFilter).toHaveValue('todos')
  await expect(linksFilter).toHaveValue('todos')
  await expect(searchInput).toHaveValue('')
  await expect(sliceSummary).toContainText('Exibindo 14 de 14 domínios')
  await expect(sliceSummary).toContainText('Exibindo 12 de 12 tabelas')

  // Atalho contextual em #painel -> #analise?secao=dossie-consolidado
  await page.evaluate(() => { window.location.hash = '#painel' })
  await expect(page.getByRole('heading', { level: 1, name: 'Minha investigação' })).toBeVisible()
  const panelShortcut = page.getByRole('link', { name: 'Abrir dossiê consolidado', exact: true })
  await expect(panelShortcut).toBeVisible()
  await panelShortcut.click()
  await expect(page).toHaveURL(/#analise\?secao=dossie-consolidado$/)
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()

  // Exportação JSON e CSV do dossiê consolidado
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar dossiê consolidado (JSON)', exact: true }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-dossie-consolidado-\d{4}-\d{2}-\d{2}\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonText = ''
  for await (const chunk of jsonStream!) jsonText += chunk.toString('utf8')
  const exportedJson = JSON.parse(jsonText)
  expect(exportedJson.schema).toBe('hirs-ultra.analysis.consolidated-dossier/v1')
  expect(exportedJson.provenance.master_sha256).toBe(dossier1.master_sha256)
  expect(exportedJson.domains).toHaveLength(14)
  expect(exportedJson.table_counts).toHaveLength(12)
  expect(exportedJson.domains.some((domain: { phase_code: string; source_audit_sha256: string | null }) => domain.phase_code === 'HICG' && domain.source_audit_sha256 === governance.governance_sha256)).toBe(true)
  expect(exportedJson.domains.some((domain: { phase_code: string; source_audit_sha256: string | null }) => domain.phase_code === 'HISI' && domain.source_audit_sha256 === structural.structural_integrity_sha256)).toBe(true)
  expect(exportedJson.domains.some((domain: { phase_code: string; source_audit_sha256: string | null }) => domain.phase_code === 'HIAC' && domain.source_audit_sha256 === atlasCov.atlas_coverage_sha256)).toBe(true)
  expect(exportedJson.domains.some((domain: { phase_code: string; source_audit_sha256: string | null }) => domain.phase_code === 'HIAT' && domain.source_audit_sha256 === hiatDomain.source_audit_sha256)).toBe(true)
  expect(jsonText).not.toContain(aliasSentinel)
  expect(jsonText).not.toContain(narrativeSentinel)

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar dossiê consolidado (CSV)', exact: true }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-dossie-consolidado-\d{4}-\d{2}-\d{2}\.csv$/)
  const csvStream = await csvDownload.createReadStream()
  let csvText = ''
  for await (const chunk of csvStream!) csvText += chunk.toString('utf8')
  expect(csvText).toContain('# schema: hirs-ultra.analysis.consolidated-dossier/v1')
  expect(csvText).toContain(`# master_sha256: ${dossier1.master_sha256}`)
  expect(csvText).toContain('# personal_entries_narrative_exposed: false')
  expect(csvText).toContain('# personal_profile_alias_exposed: false')
  expect(csvText).toContain('"governanca-consentimento","HICG"')
  expect(csvText).toContain('"cobertura-atlas-dominios","HIAC"')
  expect(csvText).toContain('"conformidade-cientifica","HIAT"')
  expect(csvText).toContain('consent_events;personal_profile')
  expect(csvText).not.toContain(aliasSentinel)
  expect(csvText).not.toContain(narrativeSentinel)

  // Zero estouro horizontal em 320x740
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )

  // Revogação bloqueia imediatamente com 403
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect((await page.request.get('/api/personal/evidence/consolidated-dossier')).status()).toBe(403)
  expect(errors).toEqual([])
})

test('HICG: auditoria de governança de consentimento, versões de termos e trilha de revogações', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? ''
    // Cancelamentos de fetch same-origin ao recarregar/trocar de seção são esperados e não são erros da aplicação.
    if (/cancelled|canceled|ERR_ABORTED/i.test(reason)) return
    errors.push(`${request.url()}: ${request.failure()?.errorText}`)
  })

  await page.goto('/#atlas', { waitUntil: 'networkidle' })
  const origin = new URL(page.url()).origin
  const post = (path: string, data: unknown) =>
    page.request.post(path, { headers: { Origin: origin }, data })

  // 1) Revoga consentimento pessoal para validar bloqueio 403
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/consent-governance-audit')).status()).toBe(403)

  // 2) Ativa consentimento pessoal com sentinelas que nunca podem vazar
  const secretAlias = `SENTINELA-HICG-ALIAS-${globalThis.crypto.randomUUID()}`
  const secretNarrative = `SENTINELA-HICG-NARRATIVA-${globalThis.crypto.randomUUID()}`
  expect((await post('/api/personal/profile', {
    alias: secretAlias,
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)

  expect((await post('/api/personal/entries', {
    id: globalThis.crypto.randomUUID(),
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: secretNarrative,
  })).status()).toBe(200)

  // Consulta protocolo vigente e registra aceitação seguida de revogação em consent_events
  const foundationRes = await page.request.get('/api/foundation')
  expect(foundationRes.status()).toBe(200)
  const foundationBody = await foundationRes.json()
  const protocolVersion = foundationBody.protocol.version as string

  // Garante transição aceito -> revogado no escopo de protocolo de laboratório
  await post('/api/consent', { protocol_version: protocolVersion, accepted: false })
  expect((await post('/api/consent', { protocol_version: protocolVersion, accepted: true })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: protocolVersion, accepted: false })).status()).toBe(204)

  // 3) Valida contrato 200 e determinismo de governance_sha256 em duas leituras consecutivas
  const res1 = await page.request.get('/api/personal/evidence/consent-governance-audit')
  expect(res1.status()).toBe(200)
  const text1 = await res1.text()
  expect(text1).not.toContain(secretAlias)
  expect(text1).not.toContain(secretNarrative)
  const body1 = JSON.parse(text1)

  const res2 = await page.request.get('/api/personal/evidence/consent-governance-audit')
  expect(res2.status()).toBe(200)
  const body2 = await res2.json()

  expect(body1.schema).toBe('hirs-ultra.evidence.consent-governance-audit/v1')
  expect(body1.governance_sha256).toHaveLength(64)
  expect(body1.governance_sha256).toBe(body2.governance_sha256)
  expect(body1.distinct_scopes).toBeGreaterThanOrEqual(2)
  expect(body1.active_scopes_count).toBe(1)
  expect(body1.revoked_scopes_count).toBe(1)
  expect(body1.granted_events).toBeGreaterThanOrEqual(2)
  expect(body1.revoked_events).toBeGreaterThanOrEqual(1)
  expect(body1.total_events).toBe(body1.events.length)
  expect(body1.by_scope.length).toBe(body1.distinct_scopes)
  expect(body1.by_version.length).toBe(body1.distinct_versions)
  expect(body1.abstention).toContain('Abstenção explícita')

  // 4) Navega para #analise?secao=governanca-consentimento e valida interface
  await page.goto('/?hicg=1#analise?secao=governanca-consentimento')
  const section = page.locator('#governanca-consentimento')
  await expect(section).toBeVisible()
  await expect(section.getByRole('heading', { name: /Governança de consentimento/i })).toBeVisible()
  await expect(section.getByText(body1.governance_sha256, { exact: true })).toBeVisible()
  await expect(section.locator('svg[role="img"]')).toBeVisible()
  await expect(section.locator('td').getByText('Pesquisa pessoal').first()).toBeVisible()
  await expect(section.locator('td').getByText('Protocolo de laboratório').first()).toBeVisible()

  // Exportações JSON e CSV
  const jsonDownloadPromise = page.waitForEvent('download')
  await section.getByRole('button', { name: 'Exportar governança de consentimento (JSON)', exact: true }).click()
  const jsonDownload = await jsonDownloadPromise
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-governanca-consentimento-.*.json$/)

  const csvDownloadPromise = page.waitForEvent('download')
  await section.getByRole('button', { name: 'Exportar governança de consentimento (CSV)', exact: true }).click()
  const csvDownload = await csvDownloadPromise
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-governanca-consentimento-.*.csv$/)

  // 6) Bloco 2: filtros de escopo, ação e versão, busca por metadados e restauração unificada
  type HicgEvent = { event_id: string; scope: string; action: string; version: string; recorded_at: string; source_table: string }
  type HicgScope = { scope: string; granted_count: number; revoked_count: number; latest_version: string; versions_seen: string[] }
  const hicgEvents = body1.events as HicgEvent[]
  const hicgScopes = body1.by_scope as HicgScope[]
  const totalScopes = hicgScopes.length
  const totalEvents = hicgEvents.length
  const scopeFilter = section.getByLabel('Escopo de consentimento', { exact: true })
  const actionFilter = section.getByLabel('Ação de consentimento', { exact: true })
  const versionFilter = section.getByLabel('Versão do termo de consentimento', { exact: true })
  const searchInput = section.getByLabel('Buscar na governança de consentimento', { exact: true })
  const resetBtn = section.getByRole('button', { name: 'Restaurar recorte de governança de consentimento', exact: true })
  const sliceSummary = section.locator('#consent-governance-slice-summary')
  const fullSummary = `Exibindo ${totalScopes} de ${totalScopes} escopos · ${totalEvents} de ${totalEvents} eventos`
  await expect(sliceSummary).toContainText(fullSummary)

  await scopeFilter.selectOption('protocolo_laboratorio')
  const labEvents = hicgEvents.filter((ev) => ev.scope === 'protocolo_laboratorio').length
  await expect(sliceSummary).toContainText(`Exibindo 1 de ${totalScopes} escopos · ${labEvents} de ${totalEvents} eventos`)
  await scopeFilter.selectOption('pesquisa_pessoal')
  const personalEvents = hicgEvents.filter((ev) => ev.scope === 'pesquisa_pessoal').length
  await expect(sliceSummary).toContainText(`Exibindo 1 de ${totalScopes} escopos · ${personalEvents} de ${totalEvents} eventos`)
  await scopeFilter.selectOption('todos')
  await expect(sliceSummary).toContainText(fullSummary)

  const revokedEvents = hicgEvents.filter((ev) => ev.action === 'revogado').length
  const scopesWithRevocation = hicgScopes.filter((item) => item.revoked_count > 0).length
  await actionFilter.selectOption('revogados')
  await expect(actionFilter.locator('option:checked')).toHaveText('Somente revogações')
  await expect(sliceSummary).toContainText(`Exibindo ${scopesWithRevocation} de ${totalScopes} escopos · ${revokedEvents} de ${totalEvents} eventos`)
  const grantedEvents = hicgEvents.filter((ev) => ev.action === 'aceito').length
  const scopesWithGrant = hicgScopes.filter((item) => item.granted_count > 0).length
  await actionFilter.selectOption('aceitos')
  await expect(actionFilter.locator('option:checked')).toHaveText('Somente concessões')
  await expect(sliceSummary).toContainText(`Exibindo ${scopesWithGrant} de ${totalScopes} escopos · ${grantedEvents} de ${totalEvents} eventos`)
  await actionFilter.selectOption('todos')
  await expect(sliceSummary).toContainText(fullSummary)

  const firstVersion = hicgEvents[0].version
  const versionEvents = hicgEvents.filter((ev) => ev.version === firstVersion).length
  const versionScopes = hicgScopes.filter((item) => item.latest_version === firstVersion || item.versions_seen.includes(firstVersion)).length
  await versionFilter.selectOption(firstVersion)
  await expect(sliceSummary).toContainText(`Exibindo ${versionScopes} de ${totalScopes} escopos · ${versionEvents} de ${totalEvents} eventos`)
  await versionFilter.selectOption('todas')
  await expect(sliceSummary).toContainText(fullSummary)

  await searchInput.fill('protocolo_laboratorio')
  await expect(sliceSummary).toContainText(`Exibindo 1 de ${totalScopes} escopos · ${labEvents} de ${totalEvents} eventos`)
  await searchInput.fill('revogado')
  await expect(sliceSummary).toContainText(`· ${revokedEvents} de ${totalEvents} eventos`)
  const sampleEventId = hicgEvents[0].event_id
  await searchInput.fill(sampleEventId)
  await expect(sliceSummary).toContainText(`· 1 de ${totalEvents} eventos`)
  await searchInput.fill(secretNarrative)
  await expect(sliceSummary).toContainText(`Exibindo 0 de ${totalScopes} escopos · 0 de ${totalEvents} eventos`)
  await searchInput.fill(secretAlias)
  await expect(sliceSummary).toContainText(`Exibindo 0 de ${totalScopes} escopos · 0 de ${totalEvents} eventos`)
  // A sentinela só aparece como eco do texto digitado no próprio campo de busca e no resumo do recorte.
  await expect(searchInput).toHaveValue(secretAlias)
  for (const table of await section.locator('table').all()) {
    await expect(table).not.toContainText(secretAlias)
    await expect(table).not.toContainText(secretNarrative)
  }
  await expect(section.locator('svg[role="img"]')).toHaveCount(0)

  // Exportação do recorte preserva o governance_sha256 do servidor
  await searchInput.fill('protocolo_laboratorio')
  const [sliceJsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar governança de consentimento (JSON)', exact: true }).click(),
  ])
  let sliceJsonText = ''
  for await (const chunk of (await sliceJsonDownload.createReadStream())!) sliceJsonText += chunk.toString('utf8')
  const sliceJson = JSON.parse(sliceJsonText)
  expect(sliceJson.governance_sha256).toBe(body1.governance_sha256)
  expect(sliceJson.active_filters.query).toBe('protocolo_laboratorio')
  expect(sliceJson.events).toHaveLength(labEvents)
  expect((sliceJson.events as HicgEvent[]).every((ev) => ev.scope === 'protocolo_laboratorio')).toBe(true)
  expect(sliceJsonText).not.toContain(secretAlias)
  expect(sliceJsonText).not.toContain(secretNarrative)

  const [sliceCsvDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar governança de consentimento (CSV)', exact: true }).click(),
  ])
  let sliceCsvText = ''
  for await (const chunk of (await sliceCsvDownload.createReadStream())!) sliceCsvText += chunk.toString('utf8')
  expect(sliceCsvText).toContain(`# governance_sha256: ${body1.governance_sha256}`)
  expect(sliceCsvText).toContain('# search_query: protocolo_laboratorio')
  expect(sliceCsvText).toContain(`# displayed_events: ${labEvents}`)
  expect(sliceCsvText).not.toContain(secretAlias)
  expect(sliceCsvText).not.toContain(secretNarrative)

  await scopeFilter.selectOption('pesquisa_pessoal')
  await actionFilter.selectOption('revogados')
  await versionFilter.selectOption(firstVersion)
  await resetBtn.click()
  await expect(scopeFilter).toHaveValue('todos')
  await expect(actionFilter).toHaveValue('todos')
  await expect(versionFilter).toHaveValue('todas')
  await expect(searchInput).toHaveValue('')
  await expect(sliceSummary).toContainText(fullSummary)

  // 7) Atalho contextual em #privacidade -> #analise?secao=governanca-consentimento
  await page.evaluate(() => { window.location.hash = '#privacidade' })
  await expect(page.getByRole('heading', { level: 1, name: 'Privacidade' })).toBeVisible()
  const privacyShortcut = page.getByRole('link', { name: 'Abrir auditoria de consentimento', exact: true })
  await expect(privacyShortcut).toBeVisible()
  await privacyShortcut.click()
  await expect(page).toHaveURL(/#analise\?secao=governanca-consentimento$/)
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()

  // 5) Responsividade: zero estouro horizontal em 320px
  await page.setViewportSize({ width: 320, height: 800 })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})

test('HIVC: verificação criptográfica SHA-256 e comparação estrutural de snapshot no dossiê consolidado', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/#atlas', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { level: 1, name: 'Human Identity Atlas' })).toBeVisible()
  const origin = new URL(page.url()).origin
  const post = (url: string, data: unknown) =>
    page.request.post(url, { data, headers: { Origin: origin } })

  // 1) Sem consentimento ativo => 403
  await post('/api/personal/revoke', {})
  expect((await post('/api/personal/evidence/consolidated-dossier/verify', {
    schema: 'hirs-ultra.evidence.consolidated-dossier/v1',
    master_sha256: '0000000000000000000000000000000000000000000000000000000000000000',
    table_counts: [],
    integrity_hygiene: {
      active_consent_events: 0,
      revoked_consent_events: 0,
      evidence_links_total: 0,
      orphan_evidence_links_count: 0,
      personal_entries_narrative_exposed: false,
      personal_profile_alias_exposed: false,
    },
    domains: [],
  })).status()).toBe(403)

  const aliasSentinel = 'ApelidoSinteticoHIVCE2ENaoPodeVazar'
  const narrativeSentinel = 'NarrativaPrivadaHIVCE2ENaoPodeVazar'

  // 2) Ativar consentimento sintético e registrar entrada pessoal
  expect((await post('/api/personal/profile', {
    alias: aliasSentinel,
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)

  const entryId = globalThis.crypto.randomUUID()
  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    context: 'estudo',
    narrative: `${narrativeSentinel} registro sintetico para verificacao HIVC`,
  })).status()).toBe(200)

  const dossierRes = await page.request.get('/api/personal/evidence/consolidated-dossier')
  expect(dossierRes.status()).toBe(200)
  const snapshot = await dossierRes.json()

  // 3) Navegar para #analise?secao=dossie-consolidado e executar auto-auditoria
  await page.goto('/?hivc=1#analise?secao=dossie-consolidado')
  const section = page.locator('#dossie-consolidado')
  await expect(section).toBeVisible()
  const verifyCard = section.locator('#dossie-verificacao')
  await expect(verifyCard).toBeVisible()

  await verifyCard.getByRole('button', { name: 'Verificar estado atual (auto-auditoria)', exact: true }).click()
  const resultBox = verifyCard.getByTestId('consolidated-dossier-verification-result')
  await expect(resultBox).toBeVisible()
  await expect(resultBox).toContainText('Válido (SHA-256)')
  await expect(resultBox).toContainText('Idêntico ao banco atual')
  await expect(resultBox).toContainText('0 de 14')
  await expect(resultBox).toContainText('0 de 12')
  await expect(resultBox).toContainText('abstenção explícita de inferência conjunta')
  await expect(resultBox).not.toContainText(aliasSentinel)
  await expect(resultBox).not.toContainText(narrativeSentinel)

  // 4) Exportação JSON do relatório de verificação
  const [verifyDownload] = await Promise.all([
    page.waitForEvent('download'),
    resultBox.getByRole('button', { name: 'Exportar relatório de verificação (JSON)', exact: true }).click(),
  ])
  expect(verifyDownload.suggestedFilename()).toMatch(/^hirs-verificacao-dossie-\d{4}-\d{2}-\d{2}\.json$/)
  let verifyJsonText = ''
  for await (const chunk of (await verifyDownload.createReadStream())!) verifyJsonText += chunk.toString('utf8')
  const verifyReport = JSON.parse(verifyJsonText)
  expect(verifyReport.schema).toBe('hirs-ultra.analysis.consolidated-dossier-verification/v1')
  expect(verifyReport.verification.self_integrity_valid).toBe(true)
  expect(verifyReport.verification.matches_live_master_sha256).toBe(true)
  expect(verifyJsonText).not.toContain(aliasSentinel)
  expect(verifyJsonText).not.toContain(narrativeSentinel)

  // 5) Detecção de adulteração via JSON colado
  const tampered = JSON.parse(JSON.stringify(snapshot))
  const hipnDomain = tampered.domains.find((d: { domain_key: string }) => d.domain_key === 'registros-pessoais')
  hipnDomain.record_count = 999
  await verifyCard.locator('#consolidated-dossier-verify-input').fill(JSON.stringify(tampered))
  await verifyCard.getByRole('button', { name: 'Verificar e comparar com o banco atual', exact: true }).click()
  await expect(resultBox).toContainText('Divergente / Adulterado')
  await expect(resultBox).toContainText('Alterado em relação ao banco atual')
  await expect(resultBox).toContainText('Divergente')

  // 5b) HIVO: bloco offline (CLI) e comparação local Snapshot A vs Snapshot B no navegador
  const offlineDetails = verifyCard.locator('#dossie-verificacao-offline')
  await offlineDetails.locator('summary').click()
  await expect(offlineDetails).toContainText('python3 scripts/verify_consolidated_dossier.py dossie.json')
  await expect(offlineDetails).toContainText('--diff snapshot-b.json')
  await offlineDetails.getByRole('button', { name: 'Usar dossiê atual como Snapshot A', exact: true }).click()
  const snapB = JSON.parse(JSON.stringify(snapshot))
  const hipnB = snapB.domains.find((d: { domain_key: string }) => d.domain_key === 'registros-pessoais')
  hipnB.record_count += 2
  const hisiB = snapB.domains.find((d: { domain_key: string }) => d.domain_key === 'integridade-estrutural')
  expect(hisiB).toBeTruthy()
  hisiB.source_audit_sha256 = 'c'.repeat(64)
  const hiacB = snapB.domains.find((d: { domain_key: string }) => d.domain_key === 'cobertura-atlas-dominios')
  expect(hiacB).toBeTruthy()
  hiacB.source_audit_sha256 = 'd'.repeat(64)
  const peTableB = snapB.table_counts.find((t: { table_name: string }) => t.table_name === 'personal_entries')
  if (peTableB) peTableB.row_count += 2
  snapB.master_sha256 = 'b'.repeat(64)
  await offlineDetails.locator('#consolidated-dossier-pair-b').fill(JSON.stringify(snapB))
  await offlineDetails.getByRole('button', { name: 'Comparar Snapshot A vs Snapshot B (local)', exact: true }).click()
  const pairDiffBox = offlineDetails.getByTestId('consolidated-dossier-pair-diff-result')
  await expect(pairDiffBox).toContainText('Diferentes')
  await expect(pairDiffBox).toContainText('Íntegras em A e B')
  await expect(pairDiffBox).toContainText('+2')
  const pairDiffText = await pairDiffBox.innerText()
  expect(pairDiffText).not.toContain(aliasSentinel)
  expect(pairDiffText).not.toContain(narrativeSentinel)

  // 6) Responsividade em 320px sob DejaVu Sans (fallback do WebKit em Ubuntu 24.04), inclusive com HIVO aberto
  await page.setViewportSize({ width: 320, height: 800 })
  const overflow = await page.evaluate(() => {
    const prev = document.documentElement.style.fontFamily
    document.documentElement.style.fontFamily = '"DejaVu Sans", sans-serif'
    const controls = Array.from(document.querySelectorAll('#dossie-verificacao button, #dossie-verificacao input, #dossie-verificacao textarea, #dossie-verificacao code, #dossie-verificacao pre')) as HTMLElement[]
    const prevControls = controls.map((el) => el.style.fontFamily)
    for (const el of controls) el.style.fontFamily = '"DejaVu Sans", sans-serif'
    const diff = document.documentElement.scrollWidth - document.documentElement.clientWidth
    document.documentElement.style.fontFamily = prev
    controls.forEach((el, idx) => { el.style.fontFamily = prevControls[idx] })
    return diff
  })
  expect(overflow).toBeLessThanOrEqual(0)

  // 7) Pós-revogação => 403 Forbidden
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect((await post('/api/personal/evidence/consolidated-dossier/verify', snapshot)).status()).toBe(403)
  expect(errors).toEqual([])
})

test('auditoria de integridade estrutural, proveniencia referencial e coerencia temporal (HISI)', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })
  const post = async (path: string, body: unknown) => {
    const res = await page.request.post(path, {
      data: body,
      headers: { Origin: new URL(page.url()).origin },
    })
    return res
  }

  // 1) Garante estado sem consentimento ativo e valida pré-consentimento => 403 Forbidden
  await post('/api/personal/revoke', {})
  const preRes = await page.request.get('/api/personal/evidence/structural-integrity-audit')
  expect(preRes.status()).toBe(403)

  const aliasSentinel = 'SENTINELA_HISI_E2E_APELIDO_4041'
  const narrativeSentinel = 'SENTINELA_HISI_E2E_NARRATIVA_8082'

  // 2) Ativa consentimento pessoal e popula registros descritivos
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: '1.0.0', accepted: true })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: '99999999-9999-4999-8999-999999999991',
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)

  // 3) Valida API HISI (12 tabelas, SHA-256 determinístico, zero vazamento de alias/narrative)
  const apiRes1 = await page.request.get('/api/personal/evidence/structural-integrity-audit')
  expect(apiRes1.status()).toBe(200)
  const audit1 = await apiRes1.json()
  const rawAudit1 = JSON.stringify(audit1)
  expect(audit1.schema).toBe('hirs-ultra.evidence.structural-integrity-audit/v1')
  expect(audit1.tables_covered_count).toBe(12)
  expect(audit1.personal_entries_narrative_read).toBe(false)
  expect(audit1.personal_profile_alias_read).toBe(false)
  expect(audit1.total_checks).toBe(12)
  expect(audit1.checks_ok + audit1.checks_with_findings + audit1.checks_not_applicable).toBe(audit1.total_checks)
  expect(audit1.checks.find((c: { check_key: string }) => c.check_key === 'priv_no_narrative_or_alias_queried')?.status).toBe('ok')
  expect(audit1.structural_integrity_sha256).toMatch(/^[0-9a-f]{64}$/)
  expect(rawAudit1).not.toContain(aliasSentinel)
  expect(rawAudit1).not.toContain(narrativeSentinel)

  const apiRes2 = await page.request.get('/api/personal/evidence/structural-integrity-audit')
  expect(apiRes2.status()).toBe(200)
  const audit2 = await apiRes2.json()
  expect(audit2.structural_integrity_sha256).toBe(audit1.structural_integrity_sha256)

  // 4) Navega para #analise?secao=integridade-estrutural e valida interface, filtros e exportações
  // Navegação só por hash: evita substituir o documento com /api/personal/hmaa ainda em voo
  // (no WebKit, o cancelamento nessa troca vira pageerror "due to access control checks").
  await page.evaluate(() => { location.hash = '#analise?secao=integridade-estrutural' })
  const section = page.locator('#integridade-estrutural')
  await expect(section).toBeVisible()
  await expect(section).toContainText('Integridade estrutural, proveniência referencial e coerência temporal (HISI)')
  await expect(section).toContainText(audit1.structural_integrity_sha256)
  await expect(section.getByTestId('structural-integrity-count')).toContainText(`Exibindo ${audit1.total_checks} de ${audit1.total_checks}`)
  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel)

  // Filtros de categoria, status, busca e reset
  await section.locator('#structural-category-filter').selectOption('privacy_hygiene')
  await expect(section.getByTestId('structural-integrity-count')).toContainText('Exibindo 1 de')
  await expect(section).toContainText('priv_no_narrative_or_alias_queried')

  await section.locator('#structural-category-filter').selectOption('todas')
  await section.locator('#structural-status-filter').selectOption('ok')
  await expect(section).toContainText('Sem achados')

  await section.locator('#structural-search-input').fill('evidence_links')
  await expect(section).toContainText('evidence_links')

  await section.getByRole('button', { name: 'Limpar recorte estrutural', exact: true }).click()
  await expect(section.getByTestId('structural-integrity-count')).toContainText(`Exibindo ${audit1.total_checks} de ${audit1.total_checks}`)

  // Exportação JSON e CSV
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar integridade estrutural (JSON)', exact: true }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-integridade-estrutural-.*\.json$/)
  let jsonText = ''
  for await (const chunk of (await jsonDownload.createReadStream())!) jsonText += chunk.toString('utf8')
  const exportedJson = JSON.parse(jsonText)
  expect(exportedJson.schema).toBe('hirs-ultra.analysis.structural-integrity-audit/v1')
  expect(exportedJson.structural_integrity_sha256).toBe(audit1.structural_integrity_sha256)
  expect(exportedJson.tables_covered_count).toBe(12)
  expect(jsonText).not.toContain(aliasSentinel)
  expect(jsonText).not.toContain(narrativeSentinel)

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar integridade estrutural (CSV)', exact: true }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-integridade-estrutural-.*\.csv$/)
  let csvText = ''
  for await (const chunk of (await csvDownload.createReadStream())!) csvText += chunk.toString('utf8')
  expect(csvText).toContain('# schema: hirs-ultra.analysis.structural-integrity-audit/v1')
  expect(csvText).toContain('priv_no_narrative_or_alias_queried')
  expect(csvText).not.toContain(aliasSentinel)
  expect(csvText).not.toContain(narrativeSentinel)

  // 5) Responsividade 320px sob DejaVu Sans
  await page.setViewportSize({ width: 320, height: 800 })
  const overflow = await page.evaluate(() => {
    const prev = document.documentElement.style.fontFamily
    document.documentElement.style.fontFamily = '"DejaVu Sans", sans-serif'
    const controls = Array.from(document.querySelectorAll('#integridade-estrutural select, #integridade-estrutural input, #integridade-estrutural button, #integridade-estrutural code')) as HTMLElement[]
    const prevControls = controls.map((el) => el.style.fontFamily)
    for (const el of controls) el.style.fontFamily = '"DejaVu Sans", sans-serif'
    const diff = document.documentElement.scrollWidth - document.documentElement.clientWidth
    document.documentElement.style.fontFamily = prev
    controls.forEach((el, idx) => { el.style.fontFamily = prevControls[idx] })
    return diff
  })
  expect(overflow).toBeLessThanOrEqual(0)

  // 6) Pós-revogação => 403 Forbidden
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect((await page.request.get('/api/personal/evidence/structural-integrity-audit')).status()).toBe(403)
  expect(errors).toEqual([])
})

test('mapa descritivo de cobertura ontologica Atlas <-> 12 dominios (HIAC)', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/')
  const post = async (path: string, body: unknown) => {
    const res = await page.request.post(path, {
      data: body,
      headers: { Origin: new URL(page.url()).origin },
    })
    return res
  }

  // 1) Garante estado sem consentimento ativo e valida pré-consentimento => 403 Forbidden
  await post('/api/personal/revoke', {})
  const preRes = await page.request.get('/api/personal/evidence/atlas-domain-coverage')
  expect(preRes.status()).toBe(403)

  const aliasSentinel = 'SENTINELA_HIAC_E2E_APELIDO_5152'
  const narrativeSentinel = 'SENTINELA_HIAC_E2E_NARRATIVA_9192'
  const entryId = '77777777-7777-4777-8777-777777777777'

  // 2) Ativa consentimento, cria registro pessoal e vincula ao nó bem-estar-mental (macro-45)
  expect((await post('/api/personal/profile', {
    alias: aliasSentinel,
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)
  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryId,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  // 3) Valida contrato 200 da API, determinismo SHA-256 e isolamento de PII
  const apiRes1 = await page.request.get('/api/personal/evidence/atlas-domain-coverage')
  expect(apiRes1.status()).toBe(200)
  const data1 = await apiRes1.json()
  const raw1 = JSON.stringify(data1)
  expect(raw1).not.toContain(aliasSentinel)
  expect(raw1).not.toContain(narrativeSentinel)
  expect(data1.schema).toBe('hirs-ultra.evidence.atlas-domain-coverage/v1')
  expect(data1.summary.total_atlas_perspectives).toBe(50)
  expect(data1.summary.total_atlas_nodes).toBeGreaterThan(4000)
  expect(data1.summary.nodes_with_links).toBeGreaterThanOrEqual(1)
  expect(data1.summary.perspectives_with_links).toBeGreaterThanOrEqual(1)
  expect(data1.summary.consolidated_domains_total).toBe(12)
  expect(data1.domain_bridge).toHaveLength(12)
  expect(data1.privacy_hygiene.personal_entries_narrative_read).toBe(false)
  expect(data1.privacy_hygiene.personal_profile_alias_read).toBe(false)
  expect(data1.atlas_coverage_sha256).toMatch(/^[0-9a-f]{64}$/)

  const apiRes2 = await page.request.get('/api/personal/evidence/atlas-domain-coverage')
  expect(apiRes2.status()).toBe(200)
  const data2 = await apiRes2.json()
  expect(data2.atlas_coverage_sha256).toBe(data1.atlas_coverage_sha256)

  // 4) Renderização em #analise?secao=cobertura-atlas-dominios, foco acessível e gráfico SVG interativo
  await page.goto('/?hiac=1#analise?secao=cobertura-atlas-dominios')
  const section = page.locator('#cobertura-atlas-dominios')
  await expect(section).toBeVisible()
  await expect(section).toBeFocused()
  await expect(section).toContainText('Mapa descritivo de cobertura ontológica Atlas ↔ 12 domínios')
  await expect(section).toContainText('Abstenção explícita de inferência conjunta')
  await expect(section.getByTestId('atlas-coverage-sha256')).toHaveText(data1.atlas_coverage_sha256)
  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel)

  // Clicar na barra SVG de macro-45 filtra a tabela de nós para essa perspectiva
  const macro45Bar = section.getByRole('button', { name: /^Filtrar nós por perspectiva macro-45 — / })
  await expect(macro45Bar).toHaveCount(1)
  await macro45Bar.click()
  await expect(section.locator('#atlas-coverage-perspective-filter')).toHaveValue('macro-45')
  await expect(section.getByTestId('atlas-coverage-nodes-table')).toContainText('bem-estar-mental')

  // Filtros combinados (status + busca) e botão único Limpar recorte Atlas
  await section.locator('#atlas-coverage-status-filter').selectOption('com_vinculos')
  await section.locator('#atlas-coverage-search').fill('bem-estar-mental')
  await expect(section.getByTestId('atlas-coverage-nodes-table')).toContainText('bem-estar-mental')
  await expect(section.getByTestId('atlas-coverage-slice-summary')).toContainText('Recorte atual: 1 de')

  await section.getByRole('button', { name: 'Limpar recorte Atlas', exact: true }).click()
  await expect(section.locator('#atlas-coverage-perspective-filter')).toHaveValue('todas')
  await expect(section.locator('#atlas-coverage-status-filter')).toHaveValue('todos')
  await expect(section.locator('#atlas-coverage-search')).toHaveValue('')

  // 5) Exportações JSON e CSV
  const jsonDownloadPromise = page.waitForEvent('download')
  await section.getByRole('button', { name: 'Exportar cobertura Atlas ↔ 12 domínios (JSON)', exact: true }).click()
  const jsonDownload = await jsonDownloadPromise
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-cobertura-atlas-dominios-.*\.json$/)

  const csvDownloadPromise = page.waitForEvent('download')
  await section.getByRole('button', { name: 'Exportar cobertura Atlas ↔ 12 domínios (CSV)', exact: true }).click()
  const csvDownload = await csvDownloadPromise
  expect(csvDownload.suggestedFilename()).toMatch(/^hirs-cobertura-atlas-dominios-.*\.csv$/)

  // 6) Validação mobile 320px sob DejaVu Sans (sem overflow horizontal)
  await page.setViewportSize({ width: 320, height: 640 })
  const overflow = await page.evaluate(() => {
    const prev = document.documentElement.style.fontFamily
    const controls = Array.from(document.querySelectorAll<HTMLElement>('button, input, select, textarea'))
    const prevControls = controls.map((el) => el.style.fontFamily)
    document.documentElement.style.fontFamily = '"DejaVu Sans", sans-serif'
    controls.forEach((el) => { el.style.fontFamily = '"DejaVu Sans", sans-serif' })
    const diff = document.documentElement.scrollWidth - document.documentElement.clientWidth
    document.documentElement.style.fontFamily = prev
    controls.forEach((el, idx) => { el.style.fontFamily = prevControls[idx] })
    return diff
  })
  expect(overflow).toBeLessThanOrEqual(0)

  // 7) Pós-revogação => 403 Forbidden
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect((await page.request.get('/api/personal/evidence/atlas-domain-coverage')).status()).toBe(403)
  expect(errors).toEqual([])
})


test('pacote arquivavel imprimivel e manifesto SHA-256 verificavel offline (HIAE)', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const post = (url: string, data: unknown) =>
    page.request.post(url, { data, headers: { Origin: baseURL! } })

  // 1) Pré-consentimento => 403 Forbidden (garantindo estado limpo com revogação prévia)
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/archival-dossier-manifest')).status()).toBe(403)

  // 2) Ativa consentimento com sentinelas de PII e cria registro + vínculo
  const aliasSentinel = 'SENTINELA_HIAE_E2E_APELIDO_6162'
  const narrativeSentinel = 'SENTINELA_HIAE_E2E_NARRATIVA_7172'
  const entryId = '88888888-8888-4888-8888-888888888888'
  expect((await post('/api/personal/profile', {
    alias: aliasSentinel,
    accepted: true,
    consent_version: '1.0.0',
  })).status()).toBe(204)

  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)

  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryId,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  // 3) Valida API HIAE (14 domínios, 12 tabelas, 4 component digests, manifest_sha256 determinístico, zero PII)
  const res1 = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(res1.status()).toBe(200)
  const m1 = await res1.json()
  const res2 = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(res2.status()).toBe(200)
  const m2 = await res2.json()

  expect(m1.schema).toBe('hirs-ultra.evidence.archival-dossier-manifest/v1')
  expect(m1.total_domains).toBe(14)
  expect(m1.total_tables).toBe(12)
  expect(m1.component_digests).toHaveLength(4)
  expect(m1.manifest_sha256).toHaveLength(64)
  expect(m1.manifest_sha256).toBe(m2.manifest_sha256)
  expect(m1.privacy_guarantees.personal_entries_narrative_read).toBe(false)
  expect(m1.privacy_guarantees.personal_profile_alias_read).toBe(false)
  const apiText = JSON.stringify(m1)
  expect(apiText).not.toContain(aliasSentinel)
  expect(apiText).not.toContain(narrativeSentinel)

  // 4) Renderização em #analise?secao=pacote-arquivavel
  await page.goto('/?hiae=1#analise?secao=pacote-arquivavel')
  const section = page.locator('#pacote-arquivavel')
  await expect(section).toBeVisible()
  await expect(section.getByTestId('archival-kpi-domains')).toHaveText('14')
  await expect(section.getByTestId('archival-kpi-tables')).toHaveText('12')
  await expect(section.getByTestId('archival-kpi-components')).toHaveText('4')
  await expect(section.getByTestId('archival-manifest-sha256')).toHaveText(m1.manifest_sha256)
  await expect(section.getByTestId('archival-component-digests-table')).toContainText('consolidated_dossier_master')
  await expect(section.getByTestId('archival-component-digests-table')).toContainText('hiac_atlas_coverage')

  // 5) Download do pacote arquivável JSON + relatório imprimível offline HTML
  const jsonDownloadPromise = page.waitForEvent('download')
  await section.getByRole('button', { name: 'Exportar pacote arquivável (JSON + manifesto SHA-256)', exact: true }).click()
  const jsonDownload = await jsonDownloadPromise
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-pacote-arquivavel-.*\.json$/)
  const jsonStream = await jsonDownload.createReadStream()
  let jsonRaw = ''
  if (jsonStream) {
    for await (const chunk of jsonStream) jsonRaw += chunk.toString('utf8')
  }
  const bundle = JSON.parse(jsonRaw)
  expect(bundle.schema).toBe('hirs-ultra.analysis.archival-dossier-bundle/v1')
  expect(bundle.manifest.manifest_sha256).toBe(m1.manifest_sha256)
  expect(bundle.manifest.domains).toHaveLength(14)
  expect(jsonRaw).not.toContain(aliasSentinel)
  expect(jsonRaw).not.toContain(narrativeSentinel)

  const htmlDownloadPromise = page.waitForEvent('download')
  await section.getByRole('button', { name: 'Exportar relatório imprimível offline (HTML)', exact: true }).click()
  const htmlDownload = await htmlDownloadPromise
  expect(htmlDownload.suggestedFilename()).toMatch(/^hirs-relatorio-arquivavel-.*\.html$/)
  const htmlStream = await htmlDownload.createReadStream()
  let htmlRaw = ''
  if (htmlStream) {
    for await (const chunk of htmlStream) htmlRaw += chunk.toString('utf8')
  }
  expect(htmlRaw.startsWith('<!DOCTYPE html>')).toBe(true)
  expect(htmlRaw).toContain(m1.manifest_sha256)
  expect(htmlRaw).toContain('cobertura-atlas-dominios')
  expect(htmlRaw.toLowerCase()).not.toContain('<script')
  expect(htmlRaw.toLowerCase()).not.toContain('http://')
  expect(htmlRaw.toLowerCase()).not.toContain('https://')
  expect(htmlRaw).not.toContain(aliasSentinel)
  expect(htmlRaw).not.toContain(narrativeSentinel)

  // 6) Validação mobile 320px sob DejaVu Sans (sem overflow horizontal)
  await page.setViewportSize({ width: 320, height: 640 })
  const overflow = await page.evaluate(() => {
    const prev = document.documentElement.style.fontFamily
    const controls = Array.from(document.querySelectorAll<HTMLElement>('button, input, select, textarea'))
    const prevControls = controls.map((el) => el.style.fontFamily)
    document.documentElement.style.fontFamily = '"DejaVu Sans", sans-serif'
    controls.forEach((el) => { el.style.fontFamily = '"DejaVu Sans", sans-serif' })
    const diff = document.documentElement.scrollWidth - document.documentElement.clientWidth
    document.documentElement.style.fontFamily = prev
    controls.forEach((el, idx) => { el.style.fontFamily = prevControls[idx] })
    return diff
  })
  expect(overflow).toBeLessThanOrEqual(0)

  // 7) Pós-revogação => 403 Forbidden
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect((await page.request.get('/api/personal/evidence/archival-dossier-manifest')).status()).toBe(403)
  expect(errors).toEqual([])
})


test('comparador descritivo de snapshots locais (HIDE) verifica SHA-256 no navegador, exibe deltas e exporta JSON/HTML sem PII', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })
  const post = async (path: string, body: unknown) =>
    page.request.post(path, {
      data: body,
      headers: { Origin: new URL(page.url()).origin },
    })

  // 1) Garante estado limpo sem dados prévios e sem consentimento ativo
  await page.request.delete('/api/data', { headers: { Origin: new URL(page.url()).origin } })
  await post('/api/personal/revoke', {})

  const aliasSentinel = 'SENTINELA_HIDE_E2E_APELIDO_7172'
  const narrativeSentinelA = 'SENTINELA_HIDE_E2E_NARRATIVA_A_8182'
  const narrativeSentinelB = 'SENTINELA_HIDE_E2E_NARRATIVA_B_9192'
  const entryA = '33333333-3333-4333-8333-333333333331'
  const entryB = '33333333-3333-4333-8333-333333333332'

  // 2) Ativa consentimento com sentinelas PII e cria registro inicial (Snapshot A)
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: '1.0.0', accepted: true })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: entryA,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinelA,
  })).status()).toBe(200)

  const snapARes = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(snapARes.status()).toBe(200)
  const snapshotA = await snapARes.json()
  expect(snapshotA.schema).toBe('hirs-ultra.evidence.archival-dossier-manifest/v1')
  expect(JSON.stringify(snapshotA)).not.toContain(aliasSentinel)
  expect(JSON.stringify(snapshotA)).not.toContain(narrativeSentinelA)

  // 3) Muta estado sintético adicionando segundo registro pessoal e vínculo de evidência
  expect((await post('/api/personal/entries', {
    id: entryB,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinelB,
  })).status()).toBe(200)
  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryB,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  // 4) Navega para #analise?secao=comparador-snapshots
  // Navegação só por hash: evita substituir o documento com /api/personal/hmaa ainda em voo
  // (no WebKit, o cancelamento nessa troca vira pageerror "due to access control checks").
  await page.evaluate(() => { location.hash = '#analise?secao=comparador-snapshots' })
  const section = page.locator('#comparador-snapshots')
  await expect(section).toBeVisible()
  await expect(section).toContainText('Comparador descritivo de snapshots locais (HIDE)')

  // Carrega Snapshot A via input file e usa dossiê atual como Snapshot B
  await section.locator('#snapshot-diff-input-a').setInputFiles({
    name: 'snapshot-a-hiae.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(snapshotA, null, 2), 'utf-8'),
  })
  await section.getByRole('button', { name: 'Usar dossiê atual como Snapshot B', exact: true }).click()

  // Valida integridade SHA-256 verificada para A e B e deltas não nulos
  await expect(section.getByTestId('snapshot-diff-kpi-integrity')).toHaveText('A válido · B válido')
  const changedCountText = await section.getByTestId('snapshot-diff-kpi-changed').innerText()
  expect(Number(changedCountText)).toBeGreaterThan(0)
  await expect(section.getByTestId('snapshot-diff-tables-table')).toContainText('personal_entries')
  await expect(section.getByTestId('snapshot-diff-tables-table')).toContainText('evidence_links')
  await expect(section.getByTestId('snapshot-diff-tables-table')).toContainText('+1')
  await expect(section.getByTestId('snapshot-diff-components-table')).toContainText('consolidated_dossier_master')

  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinelA)
  expect(sectionText).not.toContain(narrativeSentinelB)

  // 5) Exporta diff JSON e valida esquema, integridade e zero PII
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar diff descritivo (JSON)', exact: true }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-comparador-snapshots-.*\.json$/)
  let jsonText = ''
  for await (const chunk of (await jsonDownload.createReadStream())!) jsonText += chunk.toString('utf8')
  const exportedJson = JSON.parse(jsonText)
  expect(exportedJson.schema).toBe('hirs-ultra.analysis.snapshot-diff-report/v1')
  expect(exportedJson.descriptive_only).toBe(true)
  expect(exportedJson.both_self_integrity_valid).toBe(true)
  expect(exportedJson.snapshot_a.integrity_verified).toBe(true)
  expect(exportedJson.snapshot_b.integrity_verified).toBe(true)
  expect(exportedJson.table_diffs.find((t: { table_name: string }) => t.table_name === 'personal_entries')?.delta).toBe(1)
  expect(exportedJson.table_diffs.find((t: { table_name: string }) => t.table_name === 'evidence_links')?.delta).toBe(1)
  expect(jsonText).not.toContain(aliasSentinel)
  expect(jsonText).not.toContain(narrativeSentinelA)
  expect(jsonText).not.toContain(narrativeSentinelB)

  // 6) Exporta relatório HTML imprimível offline e valida autocontenção e zero PII
  const [htmlDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar relatório de diff imprimível (HTML)', exact: true }).click(),
  ])
  expect(htmlDownload.suggestedFilename()).toMatch(/^hirs-comparador-snapshots-.*\.html$/)
  let htmlText = ''
  for await (const chunk of (await htmlDownload.createReadStream())!) htmlText += chunk.toString('utf8')
  expect(htmlText.startsWith('<!DOCTYPE html>')).toBe(true)
  expect(htmlText).toContain('@media print')
  expect(htmlText.toLowerCase()).not.toContain('<script')
  expect(htmlText.toLowerCase()).not.toContain('http://')
  expect(htmlText.toLowerCase()).not.toContain('https://')
  expect(htmlText).not.toContain(aliasSentinel)
  expect(htmlText).not.toContain(narrativeSentinelA)
  expect(htmlText).not.toContain(narrativeSentinelB)

  // 7) Valida responsividade 320px sob DejaVu Sans
  await page.setViewportSize({ width: 320, height: 800 })
  const overflow = await page.evaluate(() => {
    const prev = document.documentElement.style.fontFamily
    document.documentElement.style.fontFamily = '"DejaVu Sans", sans-serif'
    const controls = Array.from(document.querySelectorAll('#comparador-snapshots input, #comparador-snapshots button, #comparador-snapshots code')) as HTMLElement[]
    const prevControls = controls.map((el) => el.style.fontFamily)
    for (const el of controls) el.style.fontFamily = '"DejaVu Sans", sans-serif'
    const diff = document.documentElement.scrollWidth - document.documentElement.clientWidth
    document.documentElement.style.fontFamily = prev
    controls.forEach((el, idx) => { el.style.fontFamily = prevControls[idx] })
    return diff
  })
  expect(overflow).toBeLessThanOrEqual(0)

  // 8) Testa limpeza e baseline A = B
  await section.getByRole('button', { name: 'Limpar comparação de snapshots', exact: true }).click()
  await expect(section.getByTestId('snapshot-diff-kpi-integrity')).toHaveCount(0)
  await section.getByRole('button', { name: 'Carregar comparação com estado atual (A = B)', exact: true }).click()
  await expect(section.getByTestId('snapshot-diff-kpi-changed')).toHaveText('0')
  await expect(section.getByTestId('snapshot-diff-kpi-integrity')).toHaveText('A válido · B válido')

  // 9) Revoga consentimento e confirma zero erros de página
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})

test('auditoria descritiva de série multi-snapshot local (HIAS) ordena 3 snapshots, exibe transições e deltas líquidos e exporta JSON/HTML sem PII', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })
  const post = async (path: string, body: unknown) =>
    page.request.post(path, {
      data: body,
      headers: { Origin: new URL(page.url()).origin },
    })

  // 1) Estado limpo sem dados prévios e sem consentimento ativo
  await page.request.delete('/api/data', { headers: { Origin: new URL(page.url()).origin } })
  await post('/api/personal/revoke', {})

  const aliasSentinel = 'SENTINELA_HIAS_E2E_APELIDO_1271'
  const narrativeSentinelA = 'SENTINELA_HIAS_E2E_NARRATIVA_A_2272'
  const narrativeSentinelB = 'SENTINELA_HIAS_E2E_NARRATIVA_B_3273'
  const entryA = '44444444-4444-4444-8444-444444444441'
  const entryB = '44444444-4444-4444-8444-444444444442'

  // 2) Consentimento com sentinelas PII e registro inicial (S1)
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: '1.0.0', accepted: true })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: entryA,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinelA,
  })).status()).toBe(200)
  const s1Res = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(s1Res.status()).toBe(200)
  const snapshot1 = await s1Res.json()

  // 3) S2: +1 registro pessoal
  await page.waitForTimeout(1100)
  expect((await post('/api/personal/entries', {
    id: entryB,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinelB,
  })).status()).toBe(200)
  const s2Res = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(s2Res.status()).toBe(200)
  const snapshot2 = await s2Res.json()

  // 4) S3: +1 vínculo de evidência (dossiê atual)
  await page.waitForTimeout(1100)
  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryB,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  for (const snap of [snapshot1, snapshot2]) {
    expect(snap.schema).toBe('hirs-ultra.evidence.archival-dossier-manifest/v1')
    const text = JSON.stringify(snap)
    expect(text).not.toContain(aliasSentinel)
    expect(text).not.toContain(narrativeSentinelA)
    expect(text).not.toContain(narrativeSentinelB)
  }

  // 5) Navega por hash para #analise?secao=serie-snapshots (evita troca de documento / WebKit #329152)
  await page.evaluate(() => { location.hash = '#analise?secao=serie-snapshots' })
  const section = page.locator('#serie-snapshots')
  await expect(section).toBeVisible()
  await expect(section).toContainText('Auditoria descritiva de série multi-snapshot local (HIAS)')
  await expect(page.locator('a.section-jump-link', { hasText: 'Série de snapshots' })).toHaveCount(1)

  await section.locator('#snapshot-series-input').setInputFiles([
    { name: 'snapshot-1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(snapshot1, null, 2), 'utf-8') },
    { name: 'snapshot-2.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(snapshot2, null, 2), 'utf-8') },
  ])
  await expect(section.getByTestId('snapshot-series-kpi-count')).toHaveText('2')
  await section.getByRole('button', { name: 'Adicionar dossiê atual à série', exact: true }).click()

  // 6) 3 snapshots, 3/3 válidos, 2 transições e deltas líquidos exatos
  await expect(section.getByTestId('snapshot-series-kpi-count')).toHaveText('3')
  await expect(section.getByTestId('snapshot-series-kpi-integrity')).toHaveText('3/3 válidos')
  const transitions = section.getByTestId('snapshot-series-transitions-table').locator('tbody tr')
  await expect(transitions).toHaveCount(2)
  await expect(transitions.nth(0)).toContainText('S1 → S2')
  await expect(transitions.nth(1)).toContainText('S2 → S3')
  await expect(transitions.nth(0)).toContainText('personal_entries +1')
  await expect(transitions.nth(1)).toContainText('evidence_links +1')
  const matrix = section.getByTestId('snapshot-series-matrix-table')
  const peRow = matrix.locator('tbody tr').filter({ has: page.locator('code', { hasText: /^personal_entries$/ }) })
  const elRow = matrix.locator('tbody tr').filter({ has: page.locator('code', { hasText: /^evidence_links$/ }) })
  await expect(peRow.locator('td').nth(3)).toHaveText('+1')
  await expect(elRow.locator('td').nth(3)).toHaveText('+1')
  await expect(section.getByTestId('snapshot-series-chart').locator('svg')).toHaveCount(1)
  await expect(section.getByTestId('snapshot-series-abstention')).toContainText('Abstenção científica explícita')
  await expect(section).toContainText('python3 scripts/verify_consolidated_dossier.py --series snapshot-1.json snapshot-2.json snapshot-3.json --html-report series-report.html')

  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinelA)
  expect(sectionText).not.toContain(narrativeSentinelB)

  // 7) Exportação JSON
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar auditoria de série (JSON)', exact: true }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-serie-snapshots-.*\.json$/)
  let jsonText = ''
  for await (const chunk of (await jsonDownload.createReadStream())!) jsonText += chunk.toString('utf8')
  const exported = JSON.parse(jsonText)
  expect(exported.schema).toBe('hirs-ultra.analysis.snapshot-series-audit/v1')
  expect(exported.descriptive_only).toBe(true)
  expect(exported.snapshot_count).toBe(3)
  expect(exported.all_snapshots_valid).toBe(true)
  expect(exported.transitions).toHaveLength(2)
  expect(exported.snapshots.map((s: { label: string }) => s.label)).toEqual(['snapshot-1.json', 'snapshot-2.json', 'Manifesto arquivável atual (HIAE)'])
  expect(exported.net_span.table_deltas.find((t: { table_name: string }) => t.table_name === 'personal_entries')?.net_delta).toBe(1)
  expect(exported.net_span.table_deltas.find((t: { table_name: string }) => t.table_name === 'evidence_links')?.net_delta).toBe(1)
  expect(jsonText).not.toContain(aliasSentinel)
  expect(jsonText).not.toContain(narrativeSentinelA)
  expect(jsonText).not.toContain(narrativeSentinelB)

  // 8) Exportação HTML imprimível
  const [htmlDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar relatório de série imprimível (HTML)', exact: true }).click(),
  ])
  expect(htmlDownload.suggestedFilename()).toMatch(/^hirs-serie-snapshots-.*\.html$/)
  let htmlText = ''
  for await (const chunk of (await htmlDownload.createReadStream())!) htmlText += chunk.toString('utf8')
  expect(htmlText.startsWith('<!DOCTYPE html>')).toBe(true)
  expect(htmlText).toContain('@media print')
  expect(htmlText).toContain('<svg ')
  expect(htmlText.toLowerCase()).not.toContain('<script')
  expect(htmlText.toLowerCase()).not.toContain('http://')
  expect(htmlText.toLowerCase()).not.toContain('https://')
  expect(htmlText).not.toContain(aliasSentinel)
  expect(htmlText).not.toContain(narrativeSentinelA)
  expect(htmlText).not.toContain(narrativeSentinelB)

  // 9) 320px sob DejaVu Sans
  await page.setViewportSize({ width: 320, height: 800 })
  const overflow = await page.evaluate(() => {
    const prev = document.documentElement.style.fontFamily
    document.documentElement.style.fontFamily = '"DejaVu Sans", sans-serif'
    const controls = Array.from(document.querySelectorAll('#serie-snapshots input, #serie-snapshots button, #serie-snapshots code')) as HTMLElement[]
    const prevControls = controls.map((el) => el.style.fontFamily)
    for (const el of controls) el.style.fontFamily = '"DejaVu Sans", sans-serif'
    const diff = document.documentElement.scrollWidth - document.documentElement.clientWidth
    document.documentElement.style.fontFamily = prev
    controls.forEach((el, idx) => { el.style.fontFamily = prevControls[idx] })
    return diff
  })
  expect(overflow).toBeLessThanOrEqual(0)

  // 10) Limpar série, revogar consentimento e zero erros de página
  await section.getByRole('button', { name: 'Limpar série de snapshots', exact: true }).click()
  await expect(section.getByTestId('snapshot-series-kpi-count')).toHaveCount(0)
  await expect(section.getByTestId('snapshot-series-loaded-count')).toContainText('Nenhum snapshot na série local.')
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})

test('pacote portátil de reprodutibilidade científica (HIAB) exibe matriz cruzada, catálogo filtrável, verifica WebCrypto válido/adulterado, exporta JSON/HTML sem PII e respeita 320px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })
  const origin = new URL(page.url()).origin
  const post = async (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })

  // 1) Estado limpo sem consentimento => 403
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})
  expect((await page.request.get('/api/personal/evidence/reproducibility-bundle')).status()).toBe(403)

  // 2) Consentimento + dados sintéticos com sentinelas PII
  const aliasSentinel = 'SENTINELA_HIAB_E2E_APELIDO_8801'
  const narrativeSentinel = 'SENTINELA_HIAB_E2E_NARRATIVA_8802'
  const entryId = '88888888-8888-4888-8888-888888888801'
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/consent', { protocol_version: '1.0.0', accepted: true })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: entryId,
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)
  expect((await post('/api/personal/evidence', {
    node_id: 'bem-estar-mental',
    node_version: 1,
    method: 'caderno',
    source_id: entryId,
    direction: 'relacionada',
    accepted: true,
  })).status()).toBe(204)

  const liveRes = await page.request.get('/api/personal/evidence/reproducibility-bundle')
  expect(liveRes.status()).toBe(200)
  const liveBundle = await liveRes.json()
  expect(liveBundle.schema).toBe('hirs-ultra.analysis.reproducibility-bundle/v1')
  expect(liveBundle.integrity_cross_check.manifest_matches_dossier_sha256).toBe(true)
  expect(liveBundle.integrity_cross_check.domain_count).toBe(14)
  expect(liveBundle.integrity_cross_check.table_count).toBe(12)
  expect(JSON.stringify(liveBundle)).not.toContain(aliasSentinel)
  expect(JSON.stringify(liveBundle)).not.toContain(narrativeSentinel)

  // 3) Navega para #analise?secao=pacote-reprodutibilidade
  await page.evaluate(() => { location.hash = '#analise?secao=pacote-reprodutibilidade' })
  const section = page.locator('#pacote-reprodutibilidade')
  await expect(section).toBeVisible()
  await expect(section.getByTestId('repro-crosscheck-summary')).toContainText('14 domínios')
  await expect(section.getByTestId('repro-crosscheck-summary')).toContainText('12 tabelas')
  await expect(section.getByTestId('repro-manifest-sha256')).toContainText(liveBundle.integrity.manifest_sha256)
  await expect(section.getByTestId('repro-dossier-sha256')).toContainText(liveBundle.integrity.dossier_sha256)
  await expect(section.getByTestId('repro-bundle-sha256')).toContainText(/[0-9a-f]{64}/)

  // HIAR: atestado HIAT embutido no pacote HIAB, com 5 digests de origem cruzados 1-a-1
  expect(liveBundle.compliance_attestation.schema).toBe('hirs-ultra.analysis.compliance-attestation/v1')
  expect(liveBundle.compliance_attestation.invariants).toHaveLength(7)
  expect(liveBundle.schema_registry).toHaveLength(20)
  expect(liveBundle.compliance_attestation.source_digests.master_sha256).toBe(liveBundle.consolidated_dossier.master_sha256)
  expect(liveBundle.compliance_attestation.source_digests.manifest_sha256).toBe(liveBundle.manifest.manifest_sha256)
  const componentSha = (key: string) => liveBundle.manifest.component_digests.find((c: { component_key: string }) => c.component_key === key)?.sha256
  expect(liveBundle.compliance_attestation.source_digests.governance_sha256).toBe(componentSha('hicg_governance'))
  expect(liveBundle.compliance_attestation.source_digests.structural_integrity_sha256).toBe(componentSha('hisi_structural_integrity'))
  expect(liveBundle.compliance_attestation.source_digests.atlas_coverage_sha256).toBe(componentSha('hiac_atlas_coverage'))
  const embeddedCard = section.getByTestId('repro-embedded-attestation')
  await expect(embeddedCard).toBeVisible()
  // attestation_sha256 inclui generated_at, que muda a cada leitura; confere o formato aqui e o valor exato contra o JSON exportado abaixo.
  await expect(section.getByTestId('repro-embedded-attestation-sha256')).toContainText(/[0-9a-f]{64}/)
  const displayedAttestationSha = (await section.getByTestId('repro-embedded-attestation-sha256').innerText()).trim()
  await expect(section.getByTestId('repro-embedded-attestation-summary')).toContainText(`(total: ${liveBundle.compliance_attestation.summary.total_invariants})`)
  await expect(section.getByTestId('repro-embedded-schema-count')).toContainText('20 esquemas')
  const digestRows = section.getByTestId('repro-embedded-attestation-digests').locator('tbody tr')
  await expect(digestRows).toHaveCount(5)
  for (let i = 0; i < 5; i += 1) await expect(digestRows.nth(i).locator('td').nth(2)).toHaveText('OK')

  // Verifica ausência de sentinelas PII no DOM
  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel)

  // 4) Filtro do catálogo de esquemas
  const catalogRows = section.locator('[data-testid="repro-schema-catalog"] tbody tr')
  expect(await catalogRows.count()).toBe(20)
  await section.getByLabel('Filtrar catálogo de esquemas por categoria').selectOption('bundle')
  expect(await catalogRows.count()).toBe(1)
  await section.getByLabel('Filtrar catálogo de esquemas por categoria').selectOption('domain')
  expect(await catalogRows.count()).toBe(13)
  await section.getByLabel('Filtrar catálogo de esquemas por categoria').selectOption('custody')
  expect(await catalogRows.count()).toBe(1)
  await section.getByLabel('Filtrar catálogo de esquemas por categoria').selectOption('todos')
  expect(await catalogRows.count()).toBe(20)

  // 5) Exportar JSON e HTML sem PII
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Baixar pacote de reprodutibilidade (JSON)' }).click(),
  ])
  const jsonStream = await jsonDownload.createReadStream()
  let exportedJsonText = ''
  if (jsonStream) {
    for await (const chunk of jsonStream) exportedJsonText += chunk.toString('utf-8')
  }
  expect(exportedJsonText).toContain('hirs-ultra.analysis.reproducibility-bundle/v1')
  const exportedBundle = JSON.parse(exportedJsonText)
  expect(exportedBundle.compliance_attestation.integrity.attestation_sha256).toBe(displayedAttestationSha)
  expect(exportedBundle.compliance_attestation.source_digests.master_sha256).toBe(exportedBundle.consolidated_dossier.master_sha256)
  expect(exportedJsonText).not.toContain(aliasSentinel)
  expect(exportedJsonText).not.toContain(narrativeSentinel)

  const [htmlDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar relatório do pacote (HTML)' }).click(),
  ])
  const htmlStream = await htmlDownload.createReadStream()
  let exportedHtmlText = ''
  if (htmlStream) {
    for await (const chunk of htmlStream) exportedHtmlText += chunk.toString('utf-8')
  }
  expect(exportedHtmlText).toContain('<!DOCTYPE html>')
  expect(exportedHtmlText).toContain('@media print')
  expect(exportedHtmlText.toLowerCase()).not.toContain('<script')
  expect(exportedHtmlText).not.toContain(aliasSentinel)
  expect(exportedHtmlText).not.toContain(narrativeSentinel)

  // 6) Verificador Local WebCrypto: aceita pacote válido e sinaliza pacote adulterado
  const fileInput = section.getByLabel('Selecionar arquivo JSON de pacote de reprodutibilidade para verificação local')
  await fileInput.setInputFiles({
    name: 'pacote-valido.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedJsonText, 'utf-8'),
  })
  await expect(section.getByTestId('repro-webcrypto-result')).toContainText('Pacote íntegro (WebCrypto OK)')
  await expect(section.getByTestId('repro-webcrypto-attestation')).toContainText('Atestado HIAT embutido: OK')
  await expect(section.getByTestId('repro-webcrypto-attestation')).toContainText('digests de origem cruzados: OK')

  // HIAR: pacote legado (sem compliance_attestation) continua aceito pelo verificador WebCrypto
  await section.getByRole('button', { name: 'Limpar verificação de pacote' }).click()
  const legacyBundle = JSON.parse(exportedJsonText)
  delete legacyBundle.compliance_attestation
  // Recalcula bundle_sha256 legado (payload canônico de 8 campos) via WebCrypto no navegador
  const legacySha = await page.evaluate(async (b) => {
    const sortDeep = (v: unknown): unknown => Array.isArray(v) ? v.map(sortDeep) : (v && typeof v === 'object' ? Object.keys(v as Record<string, unknown>).sort().reduce((acc: Record<string, unknown>, k) => { acc[k] = sortDeep((v as Record<string, unknown>)[k]); return acc }, {}) : v)
    const payload = sortDeep({ schema: b.schema, generated_at: b.generated_at, scope_notice: b.scope_notice, abstention_statement: b.abstention_statement, manifest: b.manifest, consolidated_dossier: b.consolidated_dossier, schema_registry: b.schema_registry, integrity_cross_check: b.integrity_cross_check })
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)))
    return Array.from(new Uint8Array(digest)).map((x) => x.toString(16).padStart(2, '0')).join('')
  }, legacyBundle)
  legacyBundle.integrity.bundle_sha256 = legacySha
  await fileInput.setInputFiles({ name: 'pacote-legado.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacyBundle), 'utf-8') })
  await expect(section.getByTestId('repro-webcrypto-result')).toContainText('Pacote íntegro (WebCrypto OK)')
  await expect(section.getByTestId('repro-webcrypto-attestation')).toContainText('ausente (pacote legado — compatível)')

  await section.getByRole('button', { name: 'Limpar verificação de pacote' }).click()
  await expect(section.getByTestId('repro-webcrypto-result')).toHaveCount(0)

  const tampered = JSON.parse(exportedJsonText)
  tampered.integrity.bundle_sha256 = '0'.repeat(64)
  await fileInput.setInputFiles({
    name: 'pacote-adulterado.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tampered), 'utf-8'),
  })
  await expect(section.getByTestId('repro-webcrypto-result')).toContainText('Pacote adulterado ou inválido (WebCrypto FALHA)')

  // HIAR: adulteração do atestado HIAT embutido é detectada
  await section.getByRole('button', { name: 'Limpar verificação de pacote' }).click()
  const tamperedAtt = JSON.parse(exportedJsonText)
  tamperedAtt.compliance_attestation.invariants[0].evidence_summary_pt += ' (alterado)'
  await fileInput.setInputFiles({
    name: 'pacote-atestado-adulterado.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedAtt), 'utf-8'),
  })
  await expect(section.getByTestId('repro-webcrypto-result')).toContainText('Pacote adulterado ou inválido (WebCrypto FALHA)')
  await expect(section.getByTestId('repro-webcrypto-attestation')).toContainText('Atestado HIAT embutido: FALHA')

  // HIAR: digest de origem do atestado divergente do pacote é detectado
  await section.getByRole('button', { name: 'Limpar verificação de pacote' }).click()
  const mismatched = JSON.parse(exportedJsonText)
  mismatched.compliance_attestation.source_digests.governance_sha256 = 'd'.repeat(64)
  await fileInput.setInputFiles({
    name: 'pacote-digest-divergente.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(mismatched), 'utf-8'),
  })
  await expect(section.getByTestId('repro-webcrypto-result')).toContainText('Pacote adulterado ou inválido (WebCrypto FALHA)')
  await expect(section.getByTestId('repro-webcrypto-attestation')).toContainText('digests de origem cruzados: FALHA')

  // 7) Viewport 320px sem overflow horizontal
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
  expect(errors).toEqual([])
})
