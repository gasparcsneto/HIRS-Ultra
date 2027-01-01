import { readFile } from 'node:fs/promises'
import { expect, openPage, test, verifyWidths, visit } from './helpers'

test('isola falha da comparação de modelos na URL direta e recupera a navegação científica', async ({ page }) => {
  let blockChunk = true
  await page.route('**/assets/dchim-*.js', (route) => blockChunk ? route.abort() : route.continue())
  await page.goto('/#modelos')
  const error = page.getByRole('alert').filter({ hasText: 'Não foi possível carregar a comparação de modelos.' })
  await expect(error).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Comparação de modelos' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeVisible()
  blockChunk = false
  await page.getByRole('button', { name: 'Recarregar página', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Comparação de modelos', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Série sintética' })).toBeVisible()
  await openPage(page, 'Visão geral')
  await expect(page.getByRole('heading', { name: 'Minha investigação' })).toBeVisible()
  await expect(page.locator('#principal')).toBeFocused()
  await expect(error).toHaveCount(0)
})

test('expõe sensibilidade e intervalos completos do ensaio multivariado', async ({ page }) => {
  // A primeira consulta calcula as grades no binário de depuração do servidor.
  test.setTimeout(55000)
  await page.goto('/')
  await visit(page, 'Comparação de modelos')
  await page.getByRole('button', { name: 'Consultar experimento multidimensional' }).click()
  const alternative = page.getByText('Ruído de processo independente', { exact: true })
  await expect(alternative).toBeVisible({ timeout: 42000 })
  await alternative.click()
  const fit = page.locator('details').filter({ has: alternative })
  await expect(fit.getByText('Intervalos marginais de 90% no último vetor')).toBeVisible()
  await page.getByRole('button', { name: 'Consultar experimento multinível' }).click()
  await expect(page.getByText('Compartilhamento com prior mais amplo')).toBeVisible()
})

test('importa JSON e exibe recorrência declarada sem guardar texto', async ({ page, request, baseURL }) => {
  const reset = await request.delete('/api/data', { headers: { Origin: baseURL! } })
  expect(reset.status()).toBe(204)
  await page.goto('/')
  await visit(page, 'Observações digitais')
  await page.getByRole('combobox', { name: 'Origem' }).selectOption('arquivo_json')
  await page.getByLabel('Arquivo JSON em UTF-8').setInputFiles({
    name: 'sintetico.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify([{ texto: 'Marca sintética isolada' }, { texto: 'isolada!' }])),
  })
  await page.getByRole('combobox', { name: 'Tema declarado' }).selectOption('aprendizagem')
  await page.getByRole('checkbox', { name: 'Consentir com o processamento desta fonte' }).check()
  await page.getByRole('button', { name: 'Registrar observação' }).click()
  await expect(page.getByRole('heading', { name: 'Recorrência de temas declarados' })).toBeVisible()
  await expect(page.getByText('Aprendizagem · 1 dia(s)', { exact: false })).toBeVisible()
  await expect(page.getByText('Formas por palavra')).toBeVisible()
  await expect(page.getByText('4 palavras nas fontes disponíveis', { exact: false })).toBeVisible()
  await page.getByRole('combobox', { name: 'Filtrar histórico por contexto' }).selectOption('estudo')
  await expect(page.getByText('Sem registros para este contexto.')).toBeVisible()
  const exported = await request.get('/api/export')
  const data = await exported.json()
  expect(data.digital_sources[0].document_units).toBe(2)
  expect(data.digital_sources[0].punctuation_marks).toBe(1)
  expect(data.digital_sources[0].paragraph_blocks).toBe(1)
  expect(JSON.stringify(data)).not.toContain('Marca sintética isolada')
  const textId = crypto.randomUUID()
  for (const [id, text] of [[textId, 'Uma fonte sem marcas'], [crypto.randomUUID(), '!!!']]) {
    const imported = await request.post('/api/dpe/import', {
      headers: { Origin: baseURL! },
      data: {
        id, channel: 'texto_colado', accepted: true,
        consent_version: data.digital_sources[0].consent_version,
        content: { kind: 'texto', text },
      },
    })
    expect(imported.ok()).toBe(true)
  }
  await page.reload()
  const dayRows = page.getByRole('heading', { name: 'Histórico diário por contexto' }).locator('..').getByRole('listitem')
  await expect(dayRows).toHaveCount(2)
  await expect(dayRows.filter({ hasText: 'Arquivo JSON' })).toContainText('25 sinais por 100 palavras (em 4 palavras)')
  const pasted = dayRows.filter({ hasText: 'Texto colado' })
  await expect(pasted).toContainText('3 sinais de pontuação em 2 fonte(s)')
  await expect(pasted).toContainText('0 sinais por 100 palavras (em 4 palavras)')
  const revoked = await request.post('/api/dpe/sources/' + textId + '/revoke', {
    headers: { Origin: baseURL! }, data: {},
  })
  expect(revoked.ok()).toBe(true)
  await page.reload()
  await expect(pasted).toContainText('3 sinais de pontuação em 1 fonte(s)')
  await expect(pasted).not.toContainText('por 100 palavras')
  const jsonWords = page.locator('article.card').filter({ has: page.getByRole('heading', { name: 'Arquivo JSON' }) }).getByRole('link', { name: 'Palavras', exact: true })
  await expect(jsonWords).toHaveAttribute('href', '#atlas?caracteristica=hirs169-tokens-alfanumericos&perspectiva=processual')
  await expect(page.getByRole('link', { name: 'Diversidade lexical em janelas de 20 palavras' })).toHaveCount(0)
  await jsonWords.click()
  await expect(page.getByText(/Contar os elementos após a segmentação por caracteres/)).toBeVisible()
  await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
  await expect(page.getByRole('alert')).toHaveText('É necessário consentimento ativo.')
  await expect(page.getByRole('region', { name: 'Processual', exact: true })).toHaveCount(0)
})

test('compara escolhas de planejamento e abstenção na calibração', async ({ page }) => {
  await page.goto('/')
  await visit(page, 'Planejamento adaptativo')
  await expect(page.getByText('Observação repetida', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Recusar plano' }).click()
  await expect(page.getByText('Plano sintético recusado.')).toBeVisible()
  await page.getByRole('combobox', { name: 'Preferência e orçamento' }).selectOption('preferencia_b')
  await expect(page.getByText('Experimento de alternância', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Aceitar plano sintético' }).click()
  await page.getByRole('button', { name: 'Interromper ensaio' }).click()
  await expect(page.getByText('Ensaio interrompido a pedido do participante.')).toBeVisible()
  await page.getByRole('combobox', { name: 'Preferência e orçamento' }).selectOption('tempo_insuficiente')
  await expect(page.getByText('Nenhuma atividade elegível', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Executar comparação adaptativa sintética' }).click()
  const seedLabel = page.getByText('Simulação com 192 pessoas · Semente 47', { exact: true })
  const seedResult = page.locator('details').filter({ has: seedLabel })
  await seedLabel.click()
  await expect(seedResult.getByText('Adaptativa por informação de Fisher', { exact: true })).toBeVisible()
  await expect(seedResult.getByText('Fixa com 15 itens', { exact: true })).toBeVisible()
  await seedResult.getByText('Compromissos entre esforço, exposição e cobertura', { exact: true }).click()
  await expect(seedResult.getByText(/Fixa com 15 itens · (Na fronteira observada|Superada por outra estratégia)/)).toBeVisible()
  await visit(page, 'Comparação de modelos')
  await page.getByRole('button', { name: 'Consultar diagnóstico de calibração' }).click()
  await expect(page.getByText('Postos da calibração em cinco classes', { exact: false })).toBeVisible()
  await page.getByText('Sem variação contextual', { exact: true }).click()
  await expect(page.getByText('Abstenção por falta de variação contextual', { exact: false })).toHaveCount(8)
  await page.getByRole('button', { name: 'Consultar transições contextuais' }).click()
  await page.getByText('Contexto sem suporte', { exact: true }).click()
  await expect(page.getByText('Abstenção por suporte insuficiente', { exact: false })).toHaveCount(6)
})

test('importa um resultado externo com origem declarada e permite exclusão', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', { headers, data: {
    alias: 'Sintético', accepted: true, consent_version: '1.0.0',
  } })).status()).toBe(204)
  await page.goto('/')
  await visit(page, 'Pesquisa pessoal')
  await page.getByLabel('Arquivo de resultado JSON').setInputFiles({
    name: 'resultado-sintetico.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
      instrument: 'Instrumento sintético', edition: 'teste', measure: 'Contagem', reported_value: 3,
      unit: 'unidades', assessed_on: '2026-02-02', professional_reference: 'Referência sintética',
    })),
  })
  await page.getByRole('checkbox', { name: 'Autorizo o armazenamento local cifrado deste resultado' }).check()
  await page.getByRole('button', { name: 'Importar resultado', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Instrumento sintético · teste' })).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Excluir resultado' }).click()
  await expect(page.getByRole('heading', { name: 'Instrumento sintético · teste' })).toHaveCount(0)
})

test('personaliza profundidade e retoma uma avaliação modular', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  await page.goto('/')
  await visit(page, 'Avaliações modulares')
  await expect(page.getByRole('link', { name: 'Abrir pesquisa pessoal e consentimento' })).toBeVisible()
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.reload()
  const library = page.getByText('Biblioteca de protocolos originais', { exact: true })
  await library.click()
  await page.getByLabel('Nível mínimo do protocolo').selectOption('3')
  await page.getByText('Contrastar ação e interpretação de um episódio', { exact: true }).click()
  const protocol = page.getByRole('link', { name: 'Abrir característica no Atlas', exact: true })
  await expect(protocol).toHaveAttribute('href', '#atlas?caracteristica=reese21-tempo-e-lugar')
  await library.click()
  const scope = 'rdoc-controle-cognitivo'
  const source = '34c90633-e333-4d16-8a09-bdd36a62fcad'
  expect((await request.post('/api/dpe/import', { headers, data: {
    id: source, channel: 'texto_colado', context: 'estudo', accepted: true, consent_version: '1.0.0',
    content: { kind: 'texto', text: 'Observação descritiva sintética para o Atlas.' },
  } })).status()).toBe(201)
  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: 'rdoc-inibicao-resposta', node_version: 1, source_id: source, method: 'dpe', direction: 'relacionada', accepted: true,
  } })).status()).toBe(204)
  const focusSearch = page.getByLabel('Buscar área do plano')
  const planningFocus = page.getByLabel('Foco do planejamento')
  const initialRevision = (await (await request.get('/api/personal/hmaa')).json()).revision
  await focusSearch.fill('CONTROLE COGNITIVO')
  await expect(planningFocus.locator(`option[value="${scope}"]`)).toHaveCount(1)
  await expect(planningFocus.locator('option[value="baddeley-manutencao-verbal"]')).toHaveCount(0)
  await focusSearch.press('Enter')
  expect((await (await request.get('/api/personal/hmaa')).json()).revision).toBe(initialRevision)
  await planningFocus.selectOption(scope)
  await focusSearch.fill('área sintética sem correspondência')
  await expect(page.getByText('Nenhuma área corresponde à busca.', { exact: true })).toBeVisible()
  await expect(planningFocus).toHaveValue(scope)
  await focusSearch.clear()
  await page.getByLabel('Objetivo da investigação').fill('Pergunta sintética de seguimento')
  await page.getByLabel('Tempo por sessão em minutos').fill('12')
  await page.getByLabel('Fuso do orçamento diário').selectOption('-180')
  await page.getByLabel('Fuso horário IANA').fill('America/Sao_Paulo')
  await page.getByLabel('Meta futura de erro-padrão').fill('0.4')
  await page.getByLabel('Limite futuro de questões').fill('24')
  await page.getByRole('checkbox', { name: 'Observação descritiva' }).uncheck()
  const temporality = page.getByRole('combobox', { name: 'Temporalidade', exact: true })
  await temporality.selectOption('multimetodo')
  await expect(temporality).toHaveAccessibleDescription(/Revisar observação contextual.*diário e fonte digital autorizados/)
  await temporality.selectOption('longitudinal')
  await page.getByLabel('Intervalo mínimo em dias').fill('14')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Relatório HIRS Essential' })).toBeVisible()
  await page.getByRole('button', { name: /Iniciar Delimitar objetivo/ }).click()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await expect(page.getByRole('button', { name: 'Concluir atividade' })).toBeDisabled()
  await page.getByRole('button', { name: 'Retomar investigação' }).click()
  await page.getByLabel('Tempo utilizado em minutos').fill('4')
  await page.getByRole('button', { name: 'Concluir atividade' }).click()
  await expect(page.getByText(/1 de 1 protocolos/)).toBeVisible()
  await expect(page.getByText(/Restam 8 min na sessão/)).toBeVisible()
  await expect(page.getByText(/5 min estimados · 4 min realizados/)).toBeVisible()
  await page.getByRole('button', { name: 'Abrir nova sessão' }).click()
  await expect(page.getByText(/Restam 12 min na sessão/)).toBeVisible()
  await page.getByRole('button', { name: 'Selecionar próximo nível' }).click()
  await expect(page.getByLabel('Perfil de profundidade')).toHaveValue('2')
  await expect(page.getByLabel('Intervalo mínimo em dias')).toHaveValue('14')
  await expect(page.getByRole('checkbox', { name: 'Observação descritiva' })).not.toBeChecked()
  await expect(page.getByLabel('Tempo por sessão em minutos')).toHaveValue('12')
  await page.getByLabel('Área para personalizar').selectOption(scope)
  await page.getByLabel('Profundidade da área').selectOption('4')
  await page.getByLabel('Tempo diário em minutos').fill('50')
  await page.getByLabel('Orçamento diário de esforço').fill('8')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Relatório HIRS Deep' })).toBeVisible()
  await page.getByText('Cobertura por nível e macrodomínio', { exact: true }).click()
  await page.getByLabel('Nível da cobertura').selectOption('all')
  await expect(page.getByText(/50 macrodomínios\. Áreas/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Temporalidade e discordâncias' })).toBeVisible()
  const response = await request.get('/api/personal/hmaa?scope=' + scope)
  const settings = (await response.json()).settings
  expect(settings.temporality).toEqual({ mode: 'longitudinal', interval_days: 14 })
  expect(settings.time_zone).toBe('America/Sao_Paulo')
  expect(settings.utc_offset_minutes).toBe(-180)
  expect(settings.target_standard_error).toBe(0.4)
  expect(settings.max_questions).toBe(24)
  const characteristic = page.getByRole('link', { name: 'Inibição de resposta (RDoC)', exact: true })
  const linkedEvidence = page.getByRole('link', { name: 'Evidência sobre Inibição de resposta (RDoC)', exact: true })
  const scopedDossier = '#atlas?' + new URLSearchParams({ caracteristica: 'rdoc-inibicao-resposta', relatorio: scope })
  await expect(characteristic).toHaveAttribute('href', scopedDossier)
  await expect(linkedEvidence).toHaveAttribute('href', scopedDossier)
  await linkedEvidence.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Human Identity Atlas' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Característica', exact: true })).toHaveValue('rdoc-inibicao-resposta')
  await page.getByRole('link', { name: 'Voltar ao relatório da área' }).click()
  await expect(page.getByRole('heading', { name: 'Relatório HIRS Deep' })).toBeFocused()
  await expect(page.getByLabel('Área do relatório')).toHaveValue(scope)
  await page.getByLabel('Área para personalizar').selectOption(scope)
  await expect(page.getByRole('button', { name: /Iniciar Delimitar objetivo/ })).toHaveCount(0)
  await page.getByLabel('Profundidade da área').selectOption('0')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Relatório de área desativada' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
})

test('distingue intervalo de retorno e vínculo elegível no relatório contextual', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  const scope = 'rdoc-controle-cognitivo'
  const node = 'rdoc-inibicao-resposta'
  const route = '/api/personal/hmaa'
  const reportUrl = `/#avaliacoes-modulares?escopo=${scope}&ir=relatorio`
  const post = (path: string, data: unknown) => request.post(path, { headers, data })
  const link = (source_id: string, method: 'caderno' | 'dpe') => post('/api/personal/evidence', {
    node_id: node, node_version: 1, source_id, method, direction: 'relacionada', accepted: true,
  })
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await post('/api/personal/profile', {
    alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0',
  })).status()).toBe(204)
  const { settings } = await (await request.get(route)).json()
  Object.assign(settings, { level: 2, focus: scope, methods: ['observacao'], minutes: 40, effort: 6,
    context: 'estudo', temporality: { mode: 'longitudinal', interval_days: 1 } })
  expect((await post(route, { settings, revision: 0 })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto(reportUrl)
  const followUp = page.getByRole('region', { name: 'Próxima observação contextual' })
  await expect(followUp).toContainText('conclua a primeira revisão')

  const initial = 'c0cd537e-38a6-4344-8ab5-31fee2c036aa'
  expect((await post('/api/dpe/import', { id: initial, channel: 'texto_colado', context: 'estudo', accepted: true,
    consent_version: '1.0.0', content: { kind: 'texto', text: 'Primeira observação sintética.' } })).status()).toBe(201)
  expect((await link(initial, 'dpe')).status()).toBe(204)
  expect((await post(`${route}/operate`, { revision: 1, action: 'iniciar', scope,
    activity: 'registrar_contexto' })).status()).toBe(204)
  const { running: { evidence_options: [baseline] } } = await (await request.get(route)).json()
  expect((await post(`${route}/operate`, { revision: 2, action: 'concluir', evidence_id: baseline.id })).status()).toBe(204)
  await page.reload()
  await expect(followUp).toContainText('Falta 1 dia para o intervalo mínimo')

  // A sequência HTTP de datas reais é coberta nas fixtures SQLCipher; aqui testamos sua apresentação sem avançar o relógio do servidor.
  await page.route((url) => url.pathname === route, async (interception) => {
    const response = await interception.fetch()
    const data = await response.json()
    expect(data.report.contextual_follow_up.state).toBe('aguardando_intervalo')
    data.report.follow_up_wait_days = 0
    data.report.contextual_follow_up = { state: 'sem_contraparte' }
    await interception.fulfill({ response, json: data })
  }, { times: 1 })
  await page.reload()
  await expect(followUp).toContainText('O intervalo foi cumprido')
  await expect(followUp).not.toContainText('Há um vínculo elegível')

  settings.temporality = { mode: 'multimetodo' }
  expect((await post(route, { settings, revision: 3 })).status()).toBe(204)
  await page.reload()
  await expect(followUp).toContainText('vincule uma observação de outro método')
  const diary = '6c79d7ad-6277-457d-ae97-7f34215b250a'
  expect((await post('/api/personal/entries', { id: diary, activity_id: 'trajetoria', activity_version: '1.0.0',
    context: 'estudo', narrative: 'Uma segunda descrição sintética no mesmo contexto.' })).status()).toBe(200)
  expect((await link(diary, 'caderno')).status()).toBe(204)
  await page.reload()
  await expect(followUp).toContainText('Há um vínculo elegível para comparação descritiva')
  expect(await followUp.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  await page.getByRole('link', { name: 'Consultar a perspectiva temporal', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`#atlas\\?caracteristica=${scope}&perspectiva=temporal`))
  await page.goBack()
  await expect(followUp).toContainText('Há um vínculo elegível para comparação descritiva')
})


test('mantém o laboratório multidimensional utilizável em três larguras', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/')
  await visit(page, 'Comparação de modelos')
  await page.getByRole('button', { name: 'Executar ensaios multidimensionais' }).click()
  const calibration = page.getByText('Calibração MIRT · semente 37', { exact: true })
  await expect(calibration).toBeVisible({ timeout: 30_000 })
  await calibration.click()
  const table = page.getByRole('table', { name: 'Interceptos e cargas estimadas' })
  await expect(table).toBeVisible()
  await verifyWidths(page, async () => {
    expect(await table.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  })
  const optimizationLabel = page.getByText('Reserva de cotas e fronteira de Pareto', { exact: true })
  await optimizationLabel.click()
  const optimization = page.locator('details').filter({ has: optimizationLabel }).last()
  const bank = optimization.getByText('Banco de referência · semente 37', { exact: true })
  await bank.click()
  const robust = optimization.locator('details').filter({
    has: page.getByText('Banco de referência · semente 37', { exact: true }),
  }).last()
  await expect(robust.getByText('14 itens', { exact: true })).toBeVisible()
  await expect(robust.getByText(/pelo menos 34 itens por eixo/)).toBeVisible()
  await verifyWidths(page, async () => { await expect(robust).toBeVisible() })
  const label = page.getByText('Normal correlacionada · banco distribuído · semente 80015 · 19 pontos por eixo', { exact: true })
  const scenario = page.locator('details').filter({ has: label })
  await label.click()
  const policy = page.getByText('Ganho esperado de informação', { exact: true })
  const results = scenario.locator('details').filter({ has: policy })
  await results.getByText('Ganho esperado de informação', { exact: true }).click()
  await expect(results.getByText('Extremidades', { exact: true })).toBeVisible()
})

test('salva e retoma roteiro e consulta o grafo sem divulgar a narrativa', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/')
  await visit(page, 'Avaliações modulares')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Foco do planejamento').selectOption('reese-coerencia')
  await page.getByLabel('Tempo diário em minutos').fill('95')
  await page.getByLabel('Orçamento diário de esforço').fill('10')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /Iniciar Contrastar ação e interpretação/ }).click()
  const guide = page.getByRole('group', { name: 'Roteiro guiado' })
  await guide.getByLabel('Contexto do roteiro').selectOption('cotidiano')
  const responses = guide.getByRole('textbox')
  await responses.nth(0).fill('Episódio sintético. ' + 'observacaodescricional'.repeat(24))
  await guide.getByRole('checkbox').check()
  await guide.getByRole('button', { name: 'Salvar rascunho' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await expect(page.getByRole('button', { name: 'Retomar investigação' })).toBeVisible()
  await page.reload()
  await expect(guide.getByRole('button', { name: 'Salvar rascunho' })).toBeDisabled()
  await expect(responses.nth(0)).toHaveValue(/Episódio sintético/)
  await verifyWidths(page, async () => { await expect(guide).toBeVisible() })
  await page.getByRole('button', { name: 'Retomar investigação' }).click()
  await responses.nth(1).fill('Ação sintética observada.')
  await responses.nth(2).fill('Inferência provisória de demonstração.')
  await guide.getByRole('checkbox').check()
  await guide.getByRole('button', { name: 'Salvar rascunho' }).click()
  await guide.getByRole('button', { name: 'Concluir roteiro salvo' }).click()
  await expect(guide).toHaveCount(0)
  await page.goto('/#atlas?caracteristica=reese21-tempo-e-lugar')
  await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
  await page.getByText('Grafo científico da característica', { exact: true }).click()
  await expect(page.getByText(/Com observação vinculada/)).toBeVisible()
  await expect(page.getByText(/Inferência provisória de demonstração/)).toHaveCount(0)
  await verifyWidths(page, async () => {
    await expect(page.getByText(/Com observação vinculada/)).toBeVisible()
  })
})

test('registra a falta de mensagem oral em rascunho privado', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#avaliacoes-modulares?escopo=chc21-gc&protocolo=parafrasear_mensagem_ouvida&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('2')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /Iniciar Parafrasear uma mensagem ouvida/ }).click()
  await expect(page.getByText(/livre de áudio, transcrição literal, nomes e dados de terceiros/)).toBeVisible()
  const guide = page.getByRole('group', { name: 'Roteiro guiado' })
  await expect(guide.locator('input[type=file], audio, video')).toHaveCount(0)
  await guide.getByLabel('Contexto do roteiro').selectOption('estudo')
  await guide.getByRole('textbox').first().fill('Ocasião sintética sem apresentação oral disponível.')
  await expect(guide.getByRole('button', { name: 'Salvar rascunho' })).toBeDisabled()
  await guide.getByRole('checkbox').check()
  await guide.getByRole('button', { name: 'Salvar rascunho' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await expect(guide.getByRole('button', { name: 'Concluir roteiro salvo' })).toBeDisabled()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await page.reload()
  await expect(guide.getByRole('textbox').first()).toHaveValue('Ocasião sintética sem apresentação oral disponível.')
  await expect(page.getByRole('button', { name: 'Retomar investigação' })).toBeVisible()
})
