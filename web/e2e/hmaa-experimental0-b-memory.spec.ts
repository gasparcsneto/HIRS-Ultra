import { readFile } from 'node:fs/promises'
import type { Locator, Page } from '@playwright/test'
import { expect, openSavedMemoryWithControlledClock, test, verifyWidths, visit } from './helpers'

async function checkControlledMemoryFrames(page: Page, frames: Locator[], firstAnswer: Locator) {
  const frameMs = 650
  await page.clock.runFor(450)
  for (const [index, frame] of frames.entries()) {
    await expect(frame).toBeVisible()
    await expect(firstAnswer).toHaveCount(0)
    if (index < frames.length - 1) await page.clock.runFor(frameMs)
  }
  await page.clock.runFor(frameMs - 1)
  await expect(frames[frames.length - 1]).toBeVisible()
  await expect(firstAnswer).toHaveCount(0)
  await page.clock.runFor(1)
  await expect(firstAnswer).toBeVisible()
}

test('retoma experimento de memória e abre suas evidências no Atlas', async ({ page, request, baseURL }) => {
  test.setTimeout(60_000)
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.context().addInitScript(() => {
    Object.defineProperty(crypto, 'getRandomValues', { value: (array: Uint32Array) => array.fill(0) })
  })
  await page.goto('/')
  await visit(page, 'Avaliações modulares')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Foco do planejamento').selectOption('rdoc23-espacial')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /Iniciar Recuperar três posições/ }).click()
  let experiment = page.getByRole('group', { name: 'Tarefa visual original' })
  let controlled: Page | undefined
  const trial = async () => {
    await experiment.getByRole('button', { name: 'Iniciar tentativa' }).click()
    if (controlled) {
      await checkControlledMemoryFrames(controlled, [1, 2, 3].map((position) =>
        experiment.locator('[aria-label="Posição apresentada ' + position + '"]')),
      experiment.getByRole('button', { name: 'Posição 1', exact: true }))
    }
    for (const i of [1, 2, 3]) await experiment.getByRole('button', { name: 'Posição ' + i, exact: true }).click()
  }
  await experiment.getByLabel('Contexto da tarefa').selectOption('estudo')
  await experiment.getByLabel('Tipo de dispositivo').selectOption('celular')
  await experiment.getByRole('checkbox').check()
  await experiment.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(experiment.getByText(/1 interrupção/)).toBeVisible()
  await trial()
  await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await expect(page.getByRole('button', { name: 'Retomar investigação' })).toBeVisible()
  await page.reload()
  await expect(experiment.getByText('1 de 4 tentativas registradas.', { exact: false })).toBeVisible()
  await verifyWidths(page, async () => { await expect(experiment).toBeVisible() })
  await page.getByRole('button', { name: 'Retomar investigação' }).click()
  controlled = await openSavedMemoryWithControlledClock(page)
  experiment = controlled.getByRole('group', { name: 'Tarefa visual original' })
  await expect(experiment.getByText(/1 de 4 tentativas/)).toBeVisible()
  await experiment.getByRole('checkbox').check()
  for (let index = 0; index < 3; index++) await trial()
  await controlled.clock.resume()
  await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await experiment.getByRole('button', { name: 'Concluir experimento salvo' }).click()
  await expect(experiment).toHaveCount(0)
  const exported = await (await request.get('/api/export')).json()
  const timings = exported.personal_research.entries[0].experiment.draft.block.trials
    .map((row: { presentation_ms: number }) => row.presentation_ms)
  expect(timings[0]).toBeGreaterThanOrEqual(1_850)
  expect(timings.slice(1)).toEqual([1_950, 1_950, 1_950])
  await visit(controlled, 'Pesquisa pessoal')
  await controlled.getByText(/Recuperar três posições visuais · /).click()
  await expect(controlled.getByText(/12 posições em ordem/)).toBeVisible()
  await controlled.getByRole('link', { name: 'Consultar indicador no Atlas' }).click()
  await controlled.getByRole('button', { name: 'Consultar evidências locais' }).click()
  await controlled.getByText('Grafo científico da característica', { exact: true }).click()
  await expect(controlled.getByText(/Com observação vinculada/)).toBeVisible()
  await controlled.getByText('Cobertura científica por classe', { exact: true }).click()
  await controlled.getByLabel('Macrodomínio da cobertura').selectOption('macro-17')
  await verifyWidths(controlled, async () => {
    await expect(controlled.getByText('Capacidades cognitivas', { exact: true })).toBeVisible()
    await expect(controlled.getByText(/^\d+ elementos? com atividades de observação e autorreflexão/)).toBeVisible()
  })
})

test('registra latência do navegador, omissão e revogação do rascunho', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/')
  await visit(page, 'Avaliações modulares')
  await page.getByLabel('Perfil de profundidade').selectOption('2')
  await page.getByLabel('Foco do planejamento').selectOption('rdoc23-atencao')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /Iniciar Responder ao sinal visual/ }).click()
  const experiment = page.getByRole('group', { name: 'Tarefa visual original' })
  await experiment.getByLabel('Contexto da tarefa').selectOption('cotidiano')
  const consent = experiment.getByRole('checkbox')
  await expect(consent).not.toHaveAccessibleDescription(/declaração de confiança/)
  await consent.check()
  await experiment.getByRole('button', { name: 'Iniciar tentativa' }).click()
  const stimulus = experiment.locator('.cognitive-cue')
  await expect(stimulus).toBeVisible()
  const side = await stimulus.getAttribute('aria-label')
  await page.evaluate(() => new Promise<void>((resolve) => setTimeout(resolve, 160)))
  await page.keyboard.press(side === 'Esquerda' ? 'ArrowLeft' : 'ArrowRight')
  await expect(experiment.getByText(/1 de 8 tentativas/)).toBeVisible()
  await experiment.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await expect(experiment.getByText(/2 de 8 tentativas/)).toBeVisible({ timeout: 6_000 })
  await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  const state = await (await request.get('/api/personal/hmaa?scope=rdoc23-atencao')).json()
  const observation = JSON.parse(state.running.draft.answers.observacao_experimental)
  const [response, omission] = observation.block.trials
  expect(response.input).toBe('teclado')
  expect(response.latency_ms).toBeGreaterThan(0)
  expect(response.latency_ms).toBeLessThanOrEqual(2000)
  expect(response.frame_ms).toBeGreaterThan(0)
  expect(omission.latency_ms).toBeNull()
  expect(omission.choice).toBeNull()
  expect((await request.post('/api/personal/revoke', { headers, data: {} })).status()).toBe(204)
  expect((await (await request.get('/api/export')).json()).assessment.drafts).toEqual([])
})

test('registra detecção visual com marcas de software, consentimento e exclusão', async ({ page, request, baseURL }) => {
  test.setTimeout(60_000)
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'getRandomValues', { value: (array: Uint32Array) => array.fill(0) })
  })
  await page.goto('/')
  await visit(page, 'Avaliações modulares')
  await page.getByLabel('Perfil de profundidade').selectOption('2')
  await page.getByLabel('Foco do planejamento').selectOption('deteccao-de-sinais')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /Iniciar Identificar um triângulo/ }).click()
  const experiment = page.getByRole('group', { name: 'Tarefa visual original' })
  const start = experiment.getByRole('button', { name: 'Iniciar tentativa' })
  await experiment.getByLabel('Contexto da tarefa').selectOption('estudo')
  await experiment.getByRole('checkbox').check()
  await start.click()
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
  })
  await expect(experiment.getByText(/1 interrupção/)).toBeVisible()
  await verifyWidths(page, async () => { await expect(experiment).toBeVisible() })
  for (let index = 0; index < 8; index++) {
    await start.click()
    const affirmative = index < 4 ? index !== 1 : index === 5
    const response = experiment.getByRole('button', { name: affirmative ? 'Vi um triângulo' : 'Não vi um triângulo', exact: true })
    await response.waitFor()
    if (index === 7) {
      await expect(experiment.getByText(/8 de 8 tentativas/)).toBeVisible({ timeout: 6500 })
    } else {
      // Playwright's poll and the app's two frames exercise elapsed clock logic using synthetic input.
      await expect(async () => {
        if (await experiment.getByText('Quanta confiança você tem na resposta?').isVisible()) return
        await response.click({ timeout: 300 })
        await expect(experiment.getByText('Quanta confiança você tem na resposta?')).toBeVisible({ timeout: 200 })
      }).toPass({ timeout: 1500 })
      await experiment.getByRole('button', { name: index === 0 ? 'Média' : 'Prefiro pular' }).click()
    }
    if (index === 0) {
      await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
      await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
      await page.getByRole('button', { name: 'Pausar investigação' }).click()
      await page.reload()
      await expect(experiment.getByText(/1 de 8 tentativas/)).toBeVisible()
      await page.getByRole('button', { name: 'Retomar investigação' }).click()
      await experiment.getByRole('checkbox').check()
    }
  }
  await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await experiment.getByRole('button', { name: 'Concluir experimento salvo' }).click()
  await expect(experiment).toHaveCount(0)
  const exported = await (await request.get('/api/export')).json()
  const entry = exported.personal_research.entries[0]
  const { draft, summary } = entry.experiment
  expect(summary.omissions).toBe(1)
  expect(summary.detection).toMatchObject({ hits: 3, correct_rejections: 2, misses: 1, false_alarms: 1, confidence_responses: 1 })
  expect(draft.interruption_events[0].reason).toBe('pagina_oculta')
  expect(draft.block.trials[0].response_ms).toBeGreaterThan(draft.block.trials[0].onset_ms)
  await visit(page, 'Pesquisa pessoal')
  await page.getByText(/Identificar um triângulo entre formas · /).click()
  await expect(page.getByText(/3 detecções/)).toBeVisible()
  await page.getByRole('link', { name: 'Consultar indicador no Atlas' }).click()
  await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
  await page.getByText('Grafo científico da característica', { exact: true }).click()
  await expect(page.getByText(/Com observação vinculada/)).toBeVisible()
  await page.goto('/#atlas?caracteristica=hirs166-resposta-negativa-com-sinal&perspectiva=processual')
  await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
  const process = page.getByRole('region', { name: 'Processual', exact: true })
  await expect(process.getByRole('link', { name: 'Identificar um triângulo entre formas' })).toBeVisible()
  await expect(process.getByText(/Campos descritivos da mesma atividade.*Respostas negativas/)).toBeVisible()
  await page.goto('/#atlas?caracteristica=hirs166-resposta-negativa-com-sinal&perspectiva=comportamental')
  await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
  await expect(page.getByRole('region', { name: 'Comportamental', exact: true })
    .getByText(/Sem vínculos vigentes/)).toBeVisible()
  const target = 'hirs24-deteccao-resposta'
  const diary = crypto.randomUUID()
  const privateText = 'Anotação sintética reservada para a cronologia.'
  expect((await request.post('/api/personal/entries', { headers, data: {
    id: diary, activity_id: 'trajetoria', activity_version: '1.0.0', context: 'estudo', narrative: privateText,
  } })).status()).toBe(200)
  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: target, node_version: 1, source_id: diary, method: 'caderno', direction: 'inconclusiva', accepted: true,
  } })).status()).toBe(204)
  await page.goto('/#atlas?caracteristica=' + target + '&perspectiva=temporal')
  await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
  const chronology = page.getByRole('region', { name: 'Temporal', exact: true })
  const records = chronology.locator('ol.timeline')
  await expect(records.getByRole('listitem')).toHaveCount(2)
  await chronology.getByLabel('Método do registro').selectOption('caderno')
  await chronology.getByLabel('Tipo de resultado').selectOption('experimento_original')
  await expect(records).toContainText('Experimento original')
  await expect(records).not.toContainText('Registro descritivo')
  await expect(chronology.getByRole('status')).toHaveText('1 de 2 vínculos exibidos.')
  await chronology.getByLabel('Tipo de resultado').selectOption('observacao_descritiva')
  await expect(records).toContainText('Registro descritivo')
  await expect(records).not.toContainText('Experimento original')
  await expect(chronology.getByText(privateText, { exact: true })).toHaveCount(0)

  expect((await request.delete('/api/personal/entries/' + entry.id, { headers })).status()).toBe(204)
  expect((await request.delete('/api/personal/entries/' + diary, { headers })).status()).toBe(204)
  const evidence = await (await request.get('/api/personal/evidence/' + target)).json()
  expect(evidence.links).toEqual([])
})

test('integra a tarefa original de palavras às seis perspectivas do Atlas', async ({ page, request, baseURL }) => {
  test.setTimeout(65_000)
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.context().addInitScript(() => {
    Object.defineProperty(crypto, 'getRandomValues', { value: (array: Uint32Array) => array.fill(0) })
  })
  await page.goto('/#atlas?caracteristica=verbal-serie&perspectiva=processual')
  await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
  const initialPlan = await (await request.get('/api/personal/hmaa')).json()
  const protocolLink = page.getByRole('link', { name: 'Recuperar três palavras em ordem' })
  const preparedLink = '#avaliacoes-modulares?escopo=baddeley-manutencao-verbal&protocolo=reconstituir_ordem_palavras&preparar=1'
  await expect(protocolLink).toHaveAttribute('href', preparedLink)
  await page.getByLabel('Perspectiva científica').selectOption('integrativa')
  await page.getByText('Operacionalização da característica', { exact: true }).click()
  await expect(protocolLink).toHaveAttribute('href', preparedLink)
  await protocolLink.click()
  const protocol = page.locator('details.panel').filter({ has: page.locator('summary', { hasText: 'Recuperar três palavras em ordem' }) })
  await expect(protocol.getByText('Critério de conclusão')).toBeVisible()
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await expect(page.getByLabel('Foco do planejamento')).toHaveValue('baddeley-manutencao-verbal')
  expect(await (await request.get('/api/personal/hmaa')).json()).toMatchObject({
    revision: initialPlan.revision, settings: initialPlan.settings, running: null,
  })
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /Iniciar Recuperar três palavras em ordem/ }).click()
  let experiment = page.getByRole('group', { name: 'Tarefa original de palavras' })
  let controlled: Page | undefined
  const words = ['ponte', 'nuvem', 'vela']
  await experiment.getByLabel('Contexto da tarefa').selectOption('estudo')
  await experiment.getByRole('checkbox').check()
  for (let i = 0; i < 4; i++) {
    await experiment.getByRole('button', { name: 'Iniciar tentativa' }).click()
    if (controlled) {
      await checkControlledMemoryFrames(controlled, words.map((word) =>
        experiment.locator('p.cognitive-cue').filter({ hasText: word })),
      experiment.getByRole('button', { name: words[0], exact: true }))
      await controlled.clock.runFor(120)
    }
    for (const word of words) {
      await experiment.getByRole('button', { name: word, exact: true }).click()
    }
    if (i === 0) {
      await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
      await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
      await page.getByRole('button', { name: 'Pausar investigação' }).click()
      await page.reload()
      await expect(experiment.getByText(/1 de 4 tentativas/)).toBeVisible()
      await page.getByRole('button', { name: 'Retomar investigação' }).click()
      controlled = await openSavedMemoryWithControlledClock(page)
      experiment = controlled.getByRole('group', { name: 'Tarefa original de palavras' })
      await expect(experiment.getByText(/1 de 4 tentativas/)).toBeVisible()
      await experiment.getByRole('checkbox').check()
    }
  }
  const resultsPage = controlled!
  await resultsPage.clock.resume()
  await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await experiment.getByRole('button', { name: 'Concluir experimento salvo' }).click()
  await expect(experiment).toHaveCount(0)
  const exported = await (await request.get('/api/export')).json()
  const entry = exported.personal_research.entries[0]
  expect(entry.experiment.summary.exact).toBe(12)
  expect(entry.experiment.draft.block.trials[0].option_order).toHaveLength(9)
  const timings = entry.experiment.draft.block.trials as { presentation_ms: number; recall_ms: number }[]
  expect(timings[0].presentation_ms).toBeGreaterThanOrEqual(1_850)
  expect(timings.slice(1).map((row) => [row.presentation_ms, row.recall_ms]))
    .toEqual([[1_950, 120], [1_950, 120], [1_950, 120]])
  const note = crypto.randomUUID()
  expect((await request.post('/api/personal/entries', { headers, data: {
    id: note, activity_id: 'trajetoria', activity_version: '1.0.0', context: 'estudo',
    narrative: 'Anotação sintética independente para conferir a proveniência.',
  } })).status()).toBe(200)
  const target = await (await request.get('/api/personal/evidence/verbal-serie')).json()
  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: 'verbal-serie', node_version: target.node.version, source_id: note,
    method: 'caderno', direction: 'inconclusiva', accepted: true,
  } })).status()).toBe(204)
  const { report: wordReport } = await (await request.get('/api/personal/hmaa?scope=baddeley-manutencao-verbal')).json()
  expect(wordReport.provenance.map(({ result_kind }: { result_kind: string }) => result_kind).sort())
    .toEqual(['experimento_original', 'observacao_descritiva'])
  await resultsPage.goto('/#avaliacoes-modulares?escopo=baddeley-manutencao-verbal&ir=relatorio')
  await resultsPage.reload()
  const provenance = resultsPage.getByRole('region', { name: 'Proveniência dos registros' })
  const filter = provenance.getByLabel('Filtrar tipo de resultado')
  await expect(provenance.getByRole('status')).toHaveText('2 de 2 vínculos no escopo.')
  await filter.selectOption('experimento_original')
  await expect(provenance.getByRole('status')).toHaveText('1 de 2 vínculos no escopo.')
  await expect(provenance.getByRole('listitem')).toContainText('Experimento original')
  await expect(provenance.getByRole('listitem')).not.toContainText('Registro descritivo')
  await filter.selectOption('observacao_descritiva')
  await expect(provenance.getByRole('listitem')).toContainText('Registro descritivo')
  expect((await request.delete('/api/personal/entries/' + note, { headers })).status()).toBe(204)
  await resultsPage.goto('/#atlas?caracteristica=verbal-serie')
  await resultsPage.getByRole('button', { name: 'Consultar evidências locais' }).click()
  const view = resultsPage.getByLabel('Perspectiva científica')
  for (const [id, title] of [
    ['estrutural', 'Estrutural'], ['processual', 'Processual'], ['comportamental', 'Comportamental'],
    ['contextual', 'Contextual'], ['temporal', 'Temporal'], ['integrativa', 'Integrativa'],
  ]) {
    await view.selectOption(id)
    await expect(resultsPage.getByRole('region', { name: title, exact: true })).toBeVisible()
  }
  await view.selectOption('comportamental')
  const section = resultsPage.getByRole('region', { name: 'Comportamental', exact: true })
  const observation = section.getByRole('listitem').filter({ hasText: 'Caderno ou entrevista' })
  await expect(observation.getByText('Experimento original', { exact: true })).toBeVisible()
  await verifyWidths(resultsPage, async () => { await expect(section).toBeVisible() })
  expect((await request.delete('/api/personal/entries/' + entry.id, { headers })).status()).toBe(204)
  const dossier = await (await request.get('/api/personal/evidence/verbal-serie')).json()
  expect(dossier.atlas_evidence.observations).toEqual([])
})

test('preserva a evocação serial pareada no Atlas sem guardar texto livre', async ({ page, request, baseURL }) => {
  test.setTimeout(105_000)
  const headers = { Origin: baseURL! }
  const design = JSON.parse(await readFile(new URL('../../catalog/hmaa-verbal-interference.json', import.meta.url), 'utf8')) as {
    indicator: string; step_ms: number; word_bank: string[]
    trials: { pair: number; condition: string; target: number[]; distractors: string[] }[]
  }
  const title = 'Recordar palavras após estímulos de intervalo'
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#biblioteca')
  await page.getByLabel('Nível mínimo do protocolo').selectOption('3')
  await page.getByText(title, { exact: true }).click()
  await page.getByRole('link', { name: 'Preparar atividade' }).click()
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Foco do planejamento').selectOption('baddeley-sistemas')
  await page.getByLabel('Tempo diário em minutos').fill('95')
  await page.getByLabel('Orçamento diário de esforço').fill('10')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /^Iniciar Recordar palavras após estímulos de intervalo em / }).click()
  const legend = 'Evocação serial de palavras com intervalo'
  let task = page.getByRole('group', { name: legend })
  let start = task.getByRole('button', { name: 'Iniciar tentativa' })
  let controlledPage: Page | undefined
  const recoveryMs = 120
  const preparationMs = 450
  const realPhaseToleranceMs = 800
  const responseRenderingAllowanceMs = 1000
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  await task.getByRole('button', { name: 'Interromper tentativa' }).click()
  await expect(task.getByText(/0 de 8 tentativas.*1 interrupção/)).toBeVisible()
  for (const [index, trial] of design.trials.entries()) {
    const words = trial.target.map((id) => design.word_bank[id])
    const frames = [...words, ...trial.distractors]
    const firstAnswer = task.getByLabel('Palavra na posição 1')
    if (controlledPage) {
      const cue = task.locator('.numerical-stimulus')
      await start.click()
      for (const [frame, text] of frames.entries()) {
        await controlledPage.clock.runFor(frame === 0 ? preparationMs : design.step_ms)
        await expect(cue).toHaveText(text)
        await expect(firstAnswer).toHaveCount(0)
      }
      await controlledPage.clock.runFor(design.step_ms - 1)
      await expect(cue).toHaveText(frames[frames.length - 1])
      await expect(firstAnswer).toHaveCount(0)
      await controlledPage.clock.runFor(1)
      await expect(firstAnswer).toBeVisible()
    } else {
      const capture = await task.evaluateHandle((element) => {
        const seen: string[] = []
        const observer = new MutationObserver(() => {
          const shown = element.querySelector('.numerical-stimulus')?.textContent?.trim()
          if (shown && shown !== seen[seen.length - 1]) seen.push(shown)
        })
        observer.observe(element, { childList: true, characterData: true, subtree: true })
        return { seen, observer }
      })
      await start.click()
      await expect(firstAnswer).toBeVisible({
        timeout: preparationMs + frames.length * design.step_ms
          + 2 * realPhaseToleranceMs + responseRenderingAllowanceMs,
      })
      expect(await capture.evaluate(({ seen, observer }) => {
        observer.disconnect()
        return seen
      })).toEqual(frames)
      await capture.dispose()
    }
    if (index === 0) [words[1], words[2]] = ['', 'intrusao-sintetica']
    if (index === 1) [words[0], words[1]] = [words[1], words[0]]
    for (const [position, word] of words.entries()) {
      await task.getByLabel('Palavra na posição ' + (position + 1)).fill(word)
    }
    if (controlledPage) await controlledPage.clock.runFor(recoveryMs)
    await task.getByRole('button', { name: 'Registrar evocação' }).click()
    if (index < 2) {
      await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
      await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
    }
    if (index === 0) {
      await page.getByRole('button', { name: 'Pausar investigação' }).click()
      await page.reload()
      await page.getByRole('button', { name: 'Retomar investigação' }).click()
      await expect(task.getByText(/1 de 8 tentativas/)).toBeVisible()
      await task.getByRole('checkbox').check()
    }
    if (index === 1) {
      // Keep the initial pair on the browser's real clock. The remaining
      // frames use the same production timers in a fresh page and saved draft.
      controlledPage = await openSavedMemoryWithControlledClock(page)
      task = controlledPage.getByRole('group', { name: legend })
      start = task.getByRole('button', { name: 'Iniciar tentativa' })
      await expect(task.getByText(/2 de 8 tentativas/)).toBeVisible()
      await task.getByRole('checkbox').check()
    }
  }
  const resultsPage = controlledPage!
  await resultsPage.clock.resume()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await task.getByRole('button', { name: 'Concluir experimento salvo' }).click()
  await expect(task).toHaveCount(0)
  const exported = await (await request.get('/api/export')).json()
  const entry = exported.personal_research.entries[0]
  const recorded = entry.experiment.draft.block.trials as {
    pair: number; condition: string; target: number[]; choice: (number | null)[]
    presentation_ms: number; interval_ms: number; recall_ms: number
  }[]
  expect(recorded.map(({ pair, condition, target }) => ({ pair, condition, target })))
    .toEqual(design.trials.map(({ pair, condition, target }) => ({ pair, condition, target })))
  expect(recorded[0].choice).toEqual([0, null, 9])
  const nominalMs = design.step_ms * 3
  for (const row of recorded.slice(0, 2)) {
    for (const elapsed of [row.presentation_ms, row.interval_ms]) {
      expect(elapsed).toBeGreaterThanOrEqual(nominalMs - 100)
      expect(elapsed).toBeLessThanOrEqual(nominalMs + realPhaseToleranceMs)
    }
  }
  for (const row of recorded.slice(2)) {
    expect([row.presentation_ms, row.interval_ms, row.recall_ms]).toEqual([nominalMs, nominalMs, recoveryMs])
  }
  expect(entry.experiment.summary.serial_recall).toEqual([
    { positions: 12, exact: 10, misplaced: 0, intrusions: 1, omissions: 1 },
    { positions: 12, exact: 10, misplaced: 2, intrusions: 0, omissions: 0 },
  ])
  expect(JSON.stringify(exported)).not.toContain('intrusao-sintetica')
  const evidencePath = '/api/personal/evidence/' + design.indicator
  const evidence = await (await request.get(evidencePath)).json()
  expect(evidence.atlas_evidence.observations).toHaveLength(1)
  await resultsPage.goto('/#historico')
  await resultsPage.locator('summary').filter({ hasText: title }).click()
  await expect(resultsPage.getByText('Intervalo com pseudopalavras', { exact: true }).first()).toBeVisible()
  await expect(resultsPage.getByRole('link', { name: 'Consultar indicador no Atlas' })).toHaveAttribute('href', '#atlas?caracteristica=' + design.indicator)
  expect((await request.delete('/api/personal/entries/' + entry.id, { headers })).status()).toBe(204)
  expect((await (await request.get(evidencePath)).json()).atlas_evidence.observations).toEqual([])
})

test('reconstrói a lista recente e preserva origem, recusa e interrupção', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  const fixture = JSON.parse(await readFile(new URL('../../catalog/hmaa-prior-list-intrusion.json', import.meta.url), 'utf8')) as {
    version: number; indicator: string; step_ms: number; startup_ms: number; gap_ms: number; answer_limit_ms: number; banks: string[][]
  }
  const scope = 'cogatlas-origem-e-interferencia-na-memoria'
  const title = 'Reconstruir a lista mais recente'
  const legend = 'Reconstrução da lista mais recente'
  const timeToOptions = fixture.startup_ms + 6 * fixture.step_ms + fixture.gap_ms
  const getObservation = async () => {
    const state = await (await request.get('/api/personal/hmaa?scope=' + scope)).json()
    return JSON.parse(state.running.draft.answers.observacao_experimental)
  }
  await page.setViewportSize({ width: 320, height: 720 })
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', { headers, data: {
    alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0',
  } })).status()).toBe(204)
  await page.goto('/#biblioteca')
  await page.getByLabel('Nível mínimo do protocolo').selectOption('3')
  await page.getByText(title, { exact: true }).click()
  await page.getByRole('link', { name: 'Preparar atividade' }).click()
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Foco do planejamento').selectOption(scope)
  await page.getByLabel('Tempo diário em minutos').fill('95')
  await page.getByLabel('Orçamento diário de esforço').fill('10')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /^Iniciar Reconstruir a lista mais recente em / }).click()
  let task = page.getByRole('group', { name: legend })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(task.getByRole('button', { name: 'Iniciar tentativa' })).toBeDisabled()
  await task.getByRole('checkbox').check()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  const started = await getObservation()
  const form: number = started.block.form
  expect(started.block).toEqual({ kind: 'reconstrucao_lista_recente', fixture_version: fixture.version, form, trials: [] })
  expect(form).toBeGreaterThanOrEqual(0)
  expect(form).toBeLessThan(648)
  const capture = await task.evaluateHandle((element) => {
    const seen: string[] = []
    const observer = new MutationObserver(() => {
      const shown = element.querySelector('.numerical-stimulus')?.textContent?.trim()
      if (shown && shown !== seen[seen.length - 1]) seen.push(shown)
    })
    observer.observe(element, { childList: true, characterData: true, subtree: true })
    return { seen, observer }
  })
  await task.getByRole('button', { name: 'Iniciar tentativa' }).click()
  const options = task.getByRole('group', { name: 'Opções da lista' })
  await expect(options).toBeVisible({ timeout: timeToOptions + 3_000 })
  const words = await capture.evaluate(({ seen, observer }) => { observer.disconnect(); return seen })
  await capture.dispose()
  expect(words).toHaveLength(6)
  const [earlier, recent] = [words.slice(0, 3), words.slice(3)]
  const unseen = (await options.getByRole('button').allTextContents()).find((word) => !words.includes(word))!
  expect(unseen).toBeTruthy()
  await expect(options.getByRole('button')).toHaveCount(9)
  await expect(task.getByRole('textbox')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321)
  await options.getByRole('button', { name: earlier[0], exact: true }).press('Enter')
  await options.getByRole('button', { name: recent[0], exact: true }).press('Enter')
  await options.getByRole('button', { name: unseen, exact: true }).press('Enter')
  await task.getByRole('button', { name: 'Voltar uma posição' }).click()
  await task.getByRole('button', { name: 'Deixar esta posição vazia' }).click()
  await task.getByRole('button', { name: 'Registrar a lista' }).click()
  await expect(task.getByText(/1 de 12 tentativas/)).toBeVisible()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect.poll(async () => (await getObservation()).block.trials).toHaveLength(1)
  expect((await getObservation()).block.trials[0].choice).toEqual([
    fixture.banks[0].indexOf(earlier[0]), fixture.banks[0].indexOf(recent[0]), null,
  ])
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Retomar investigação' }).click()
  const resumed = await openSavedMemoryWithControlledClock(page)
  await resumed.setViewportSize({ width: 320, height: 720 })
  task = resumed.getByRole('group', { name: legend })
  await task.getByRole('checkbox').check()
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await expect(task.getByText(/1 de 12 tentativas/)).toBeVisible()
  await start.click()
  await resumed.clock.runFor(timeToOptions - 1)
  await expect(task.getByRole('group', { name: 'Opções da lista' })).toHaveCount(0)
  await resumed.clock.runFor(1)
  await task.getByRole('button', { name: 'Prefiro não responder' }).click()
  await start.click()
  await resumed.clock.runFor(fixture.startup_ms)
  await resumed.evaluate(() => dispatchEvent(new Event('blur')))
  await expect(task.getByText(/3 de 12 tentativas.*1 interrupção/)).toBeVisible()
  await start.click()
  await resumed.clock.runFor(timeToOptions + fixture.answer_limit_ms)
  await expect(task.getByText(/4 de 12 tentativas/)).toBeVisible()
  for (let index = 4; index < 12; index++) {
    await start.click()
    await resumed.clock.runFor(timeToOptions)
    await task.getByRole('button', { name: 'Registrar a lista' }).click()
  }
  await resumed.clock.resume()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await task.getByRole('button', { name: 'Concluir experimento salvo' }).click()
  await expect(task).toHaveCount(0)
  const exported = await (await request.get('/api/export')).json()
  const entry = exported.personal_research.entries[0]
  const experiment = entry.experiment
  expect(experiment.draft.block.form).toBe(form)
  expect(experiment.draft.block.trials.slice(0, 4).map(({ end }: { end: string }) => end))
    .toEqual(['completa', 'recusa', 'interrompida', 'tempo'])
  expect(experiment.draft.interruption_events[0].reason).toBe('perda_de_foco')
  const rows = experiment.summary.prior_list as { earlier_choices: number; misplaced: number; unseen_choices: number }[]
  expect(rows.reduce((sum, row) => sum + row.earlier_choices, 0)).toBe(1)
  expect(rows.reduce((sum, row) => sum + row.misplaced, 0)).toBe(1)
  expect(rows.reduce((sum, row) => sum + row.unseen_choices, 0)).toBe(0)
  expect(JSON.stringify(experiment)).not.toContain(earlier[0])
  const evidencePath = '/api/personal/evidence/' + fixture.indicator
  expect((await (await request.get(evidencePath)).json()).atlas_evidence.observations).toHaveLength(1)
  await resumed.goto('/#historico')
  await resumed.locator('summary').filter({ hasText: title }).click()
  await expect(resumed.getByText('Maior semelhança ortográfica', { exact: true }).first()).toBeVisible()
  await expect(resumed.getByRole('link', { name: 'Consultar indicador no Atlas' }))
    .toHaveAttribute('href', '#atlas?caracteristica=' + fixture.indicator)
  expect((await request.delete('/api/personal/entries/' + entry.id, { headers })).status()).toBe(204)
  expect((await (await request.get(evidencePath)).json()).atlas_evidence.observations).toEqual([])
})
