import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { expect, openPage, openSavedMemoryWithControlledClock, test, verifyWidths, visit } from './helpers'

const participantJourneys = [
  { name: 'Essential', protocol: 'Registrar uma atividade habitual', node: 'atus-episodio-categoria' },
  { name: 'Standard', protocol: 'Cronometrar um bloco de estudo', node: 'atus-episodio-duracao' },
  { name: 'Advanced', protocol: 'Contrastar ação e interpretação de um episódio', node: 'reese21-tempo-e-lugar' },
  { name: 'Deep', protocol: 'Conservar confiança e resultado antes de revisar', node: 'hirs25-pares-confianca-acerto' },
  { name: 'Ultra', protocol: 'Registrar duas leituras de um episódio', node: 'hirs25-episodio-vinculo-eu' },
]

for (const [index, journey] of participantJourneys.entries()) {
  const level = String(index + 1)
  test(`percorre a investigação e o Atlas no HIRS ${journey.name}`, async ({ page, request, baseURL }) => {
    const headers = { Origin: baseURL! }
    expect((await request.delete('/api/data', { headers })).status()).toBe(204)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Minha investigação', exact: true })).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Pular para o conteúdo' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
    await visit(page, 'Biblioteca de atividades')
    await page.getByLabel('Nível mínimo do protocolo').selectOption(level)
    await page.getByText(journey.protocol, { exact: true }).click()
    await page.getByRole('link', { name: 'Preparar atividade' }).click()
    await page.getByRole('link', { name: 'Abrir pesquisa pessoal e consentimento' }).click()
    await page.getByLabel('Apelido').fill('Perfil sintético de usabilidade')
    await page.getByLabel('Aceito o registro local da pesquisa pessoal').check()
    await page.getByRole('button', { name: 'Confirmar cadastro e consentimento' }).click()
    await expect(page.getByRole('heading', { name: 'Novo registro' })).toBeVisible()
    await page.getByRole('link', { name: 'Voltar ao meu plano' }).click()
    await page.getByLabel('Perfil de profundidade').selectOption(level)
    await expect(page.getByLabel('Foco do planejamento')).not.toHaveValue('')
    await page.getByLabel('Tempo diário em minutos').fill('95')
    await page.getByLabel('Orçamento diário de esforço').fill('10')
    const saveConfiguration = page.getByRole('button', { name: 'Salvar configuração', exact: true })
    if (index === 0) {
      const endpoint = baseURL + '/api/personal/hmaa'
      let releaseSave = () => {}
      const pendingSave = new Promise<void>((resolve) => { releaseSave = resolve })
      await page.route(endpoint, async (route) => {
        if (route.request().method() === 'POST') await pendingSave
        await route.continue()
      })
      const saveStarted = page.waitForRequest((request) => request.url() === endpoint && request.method() === 'POST')
      const dashboardPlan = page.waitForResponse((response) => response.url() === endpoint && response.request().method() === 'GET')
      try {
        await saveConfiguration.click()
        await saveStarted
        await openPage(page, 'Visão geral')
        await expect(page.getByRole('status').filter({ hasText: 'Carregando a investigação…' })).toBeVisible()
      } finally {
        releaseSave()
      }
      const response = await dashboardPlan
      expect(response.ok()).toBeTruthy()
      expect(await response.json()).toMatchObject({ revision: 1 })
      await page.unroute(endpoint)
      const suggestion = page.getByRole('region', { name: 'Próxima atividade sugerida' })
      await suggestion.getByText('Por que esta atividade foi sugerida', { exact: true }).click()
      await expect(suggestion.getByText('Cabe no orçamento', { exact: true })).toBeVisible()
      await expect(suggestion.getByText('Atividade autorizada', { exact: true })).toBeVisible()
      await expect(suggestion.getByText('O ganho de informação individual permanece indeterminado.', { exact: false })).toBeVisible()
      await page.getByRole('link', { name: 'Ver atividade no plano' }).click()
      await expect(page.getByRole('heading', { name: 'Plano de atividades' })).toBeFocused()
    } else {
      await saveConfiguration.click()
      await expect(page.getByRole('status').filter({ hasText: 'Configuração salva.' })).toBeVisible()
    }
    await page.getByRole('button', { name: new RegExp('Iniciar ' + journey.protocol) }).click()
    const guide = page.getByRole('group', { name: 'Roteiro guiado' })
    await expect(guide.getByText('prefiro não responder', { exact: false }).first()).toBeVisible()
    await guide.getByLabel('Contexto do roteiro').selectOption('estudo')
    const observation = 'Observação sintética de usabilidade.'
    for (const textbox of await guide.getByRole('textbox').all()) await textbox.fill(observation)
    await guide.getByRole('checkbox').check()
    await guide.getByRole('button', { name: 'Salvar rascunho' }).click()
    await guide.getByRole('button', { name: 'Concluir roteiro salvo' }).click()
    await expect(page.getByRole('heading', { name: `Relatório HIRS ${journey.name}` })).toBeVisible()
    for (const [position, section] of [
      'Objetivo e progresso', 'Cobertura descritiva', 'Proveniência e reutilização',
      'Temporalidade e discordâncias', 'Elegibilidade e lacunas',
    ].entries()) {
      await expect(page.getByRole('heading', { name: section, exact: true })).toHaveCount(position <= index ? 1 : 0)
    }
    await expect(page.getByText('a precisão psicométrica permanece indeterminada', { exact: false })).toBeVisible()
    if (journey.name === 'Ultra') {
      await expect(page.getByText(/^0 instrumentos liberados pelo plano/)).toBeVisible()
    }
    const reportResponse = await request.get('/api/personal/hmaa')
    expect(reportResponse.ok()).toBeTruthy()
    const { report } = await reportResponse.json()
    if (journey.name === 'Deep') {
      const note = crypto.randomUUID()
      const source = crypto.randomUUID()
      const target = report.provenance.find(({ node }: { node: string }) => node === journey.node)
      expect(target).toBeTruthy()
      const savedVersions = { activity_version: '1.0.0', protocol_guide_version: '1.0.0' }
      const noSavedVersions = { activity_version: null, protocol_guide_version: null }
      expect(target).toMatchObject({ context: 'estudo', ...savedVersions })
      const entryPath = '/api/personal/entries/' + note
      const dossierPath = '/api/personal/evidence/' + journey.node
      expect((await request.post('/api/personal/entries', { headers, data: {
        id: note, activity_id: 'trajetoria', activity_version: '1.0.0', context: 'estudo',
        narrative: 'Segunda observação sintética de estudo.',
      } })).status()).toBe(200)
      expect((await request.post('/api/dpe/import', { headers, data: {
        id: source, channel: 'texto_colado', context: 'trabalho', accepted: true, consent_version: '1.0.0',
        content: { kind: 'texto', text: 'Texto sintético de outro método e contexto.' },
      } })).status()).toBe(201)
      for (const [method, source_id] of [['caderno', note], ['dpe', source]]) {
        expect((await request.post('/api/personal/evidence', { headers, data: {
          node_id: journey.node, node_version: target.node_version, source_id, method,
          direction: 'relacionada', accepted: true,
        } })).status()).toBe(204)
      }
      const scopedReport = '/api/personal/hmaa?scope=' + encodeURIComponent(report.scope)
      const latest = (await (await request.get(scopedReport)).json()).report.provenance
      const dossier = await (await request.get(dossierPath)).json()
      const observations = dossier.atlas_evidence.observations
      expect(latest).toHaveLength(3)
      expect(observations).toHaveLength(3)
      for (const rows of [latest, observations]) {
        expect(rows).toEqual(expect.arrayContaining([
          expect.objectContaining({ link_id: target.link_id, context: 'estudo', ...savedVersions }),
          expect.objectContaining({ method: 'caderno', direction: 'relacionada', context: 'estudo', ...noSavedVersions }),
          expect.objectContaining({ method: 'dpe', context: 'trabalho', ...noSavedVersions }),
        ]))
        expect(JSON.stringify(rows)).not.toContain(note)
        expect(JSON.stringify(rows)).not.toContain(source)
      }
      const characteristic = report.characteristics.find(({ id }: { id: string }) => id === journey.node)
      expect(characteristic).toBeTruthy()
      const focus = page.getByLabel('Foco do planejamento')
      const savedFocus = await focus.locator('option').evaluateAll((options, currentScope) =>
        options.find((option) => option instanceof HTMLOptionElement
          && !option.disabled && option.value.startsWith('macro-') && option.value !== currentScope)
          ?.getAttribute('value'), report.scope)
      expect(savedFocus).toBeTruthy()
      await focus.selectOption(savedFocus!)
      await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
      await expect(page.getByLabel('Área do relatório')).toHaveValue(savedFocus!)
      const baseline = await (await request.get('/api/personal/hmaa')).json()
      expect(baseline.settings.focus).toBe(savedFocus)
      const { settings, revision } = baseline
      await page.getByLabel('Área do relatório').selectOption(report.scope)
      const recordedEdition = 'Edição do protocolo 1.0.0 · Versão do roteiro 1.0.0'
      await expect(page.getByText(`Estudo · ${recordedEdition}`, { exact: true })).toBeVisible()
      await expect(page.getByText('Trabalho · Edições registradas indisponíveis', { exact: true })).toBeVisible()
      const evidence = page.getByRole('link', { name: `Evidência sobre ${characteristic.label}`, exact: true }).first()
      await expect(evidence.locator('..')).toContainText(`Revisão ${target.node_version}`)
      await evidence.click()
      await page.reload()
      await expect(page.getByRole('combobox', { name: 'Característica', exact: true })).toHaveValue(journey.node)
      await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
      const integrated = page.getByRole('region', { name: 'Integrativa', exact: true })
      await expect(integrated.getByText(new RegExp(`2 registros distintos com relação declarada na revisão ${target.node_version}.*2 tipos`))).toBeVisible()
      await expect(integrated.getByText('Contextos declarados · Estudo, Trabalho', { exact: true })).toBeVisible()
      await integrated.getByText('Métodos e possível origem comum', { exact: true }).click()
      await expect(integrated.getByText('Caderno ou entrevista · 2 registros distintos', { exact: true })).toBeVisible()
      await expect(integrated.getByText('Registro descritivo · 2', { exact: true })).toBeVisible()
      await expect(integrated.getByText('Independência das fontes ainda não estabelecida.', { exact: false })).toBeVisible()
      await expect(page.getByText('Segunda observação sintética de estudo.', { exact: true })).toHaveCount(0)
      const returnToReport = page.getByRole('link', { name: 'Voltar ao relatório da área' })
      const perspective = page.getByLabel('Perspectiva científica')
      const atlasPath = (node: string, view: string) => '/#atlas?' + new URLSearchParams({
        caracteristica: node, perspectiva: view, relatorio: report.scope,
      })
      const setDigitalDirection = async (direction: 'contraria' | 'relacionada') => {
        expect((await request.post('/api/personal/evidence', { headers, data: {
          node_id: journey.node, node_version: target.node_version, source_id: source,
          method: 'dpe', direction, accepted: true,
        } })).status()).toBe(204)
      }
      await setDigitalDirection('contraria')
      await page.reload()
      const discord = integrated.locator('details').filter({
        has: page.getByText('Registros com direções opostas', { exact: true }),
      })
      await discord.getByText('Registros com direções opostas', { exact: true }).click()
      await expect(discord.getByText('Relação declarada · 1 registro · Caderno ou entrevista · Estudo', { exact: true })).toBeVisible()
      await expect(discord.getByText('Contrária na opinião do participante · 1 registro · Observação digital · Trabalho', { exact: true })).toBeVisible()
      await discord.getByRole('link', { name: characteristic.label, exact: true }).click()
      await expect(page).toHaveURL(atlasPath(journey.node, 'contextual'))
      await expect(returnToReport).toBeVisible()
      await setDigitalDirection('relacionada')
      await page.reload()
      await perspective.selectOption('integrativa')
      await expect(integrated.getByText('2 registros distintos com relação declarada', { exact: false }).first()).toBeVisible()
      await expect(discord).toHaveCount(0)
      await perspective.selectOption('estrutural')
      const operation = 'meta-ajuste-calibracao'
      const structuralLink = page.getByRole('region', { name: 'Estrutural', exact: true })
        .locator('a[href*="caracteristica=' + operation + '"]')
      await structuralLink.click()
      await expect(page).toHaveURL(atlasPath(operation, 'estrutural'))
      await expect(returnToReport).toBeVisible()
      await page.reload()
      await expect(perspective).toHaveValue('estrutural')
      const operationPath = '/api/personal/evidence/' + operation
      const operationDossier = await (await request.get(operationPath)).json()
      const operationNode = operationDossier.node
      expect((await request.post('/api/personal/evidence', { headers, data: {
        node_id: operation, node_version: operationNode.version, source_id: source, method: 'dpe',
        direction: 'relacionada', accepted: true,
      } })).status()).toBe(204)
      await page.reload()
      await perspective.selectOption('integrativa')
      await expect(integrated.getByText('4 vínculos em 3 registros distintos.', { exact: true })).toBeVisible()
      const planner = page.locator('details').filter({ has: page.getByText('Planejar pelo dossiê', { exact: true }) })
      await planner.getByText('Planejar pelo dossiê', { exact: true }).click()
      await planner.getByRole('button', { name: 'Propor etapa' }).click()
      await expect(planner.getByText('Vínculos vigentes 4 · Registros distintos 3 · Métodos 2 · Contextos informados 2')).toBeVisible()
      await expect(planner.getByText('O ganho de informação individual permanece indeterminado.')).toBeVisible()
      const operationLinks = (await (await request.get(operationPath)).json()).links
      const sharedLink = operationLinks.find(({ node_id, observation }: {
        node_id: string, observation: { method: string, id: string }
      }) => node_id === operation && observation.method === 'dpe' && observation.id === source)
      expect(sharedLink).toBeTruthy()
      expect((await request.delete('/api/personal/evidence/links/' + sharedLink.id, { headers })).status()).toBe(204)
      await perspective.selectOption('processual')
      const process = page.getByRole('region', { name: 'Processual', exact: true })
      const indicatorLink = process.getByRole('link', { name: characteristic.label, exact: true })
      const indicator = process.getByRole('listitem').filter({
        has: page.getByRole('link', { name: characteristic.label, exact: true }),
      })
      const guide = operationDossier.study.indicators.find(({ id }: { id: string }) => id === journey.node).guide
      for (const field of ['method', 'context', 'window', 'limitation']) expect(guide[field]).toBeTruthy()
      const conditions = indicator.getByText('Condições de observação', { exact: true })
      await expect(indicator.getByText(guide.window, { exact: true })).toBeHidden()
      await conditions.focus()
      await conditions.press('Enter')
      for (const field of ['method', 'context', 'window', 'limitation']) {
        await expect(indicator.getByText(guide[field], { exact: true })).toBeVisible()
      }
      await indicatorLink.click()
      await expect(page).toHaveURL(atlasPath(journey.node, 'processual'))
      await expect(page.getByRole('heading', { level: 3, name: characteristic.label, exact: true })).toBeVisible()
      await expect(perspective).toHaveValue('processual')
      await perspective.selectOption('estrutural')
      const structural = page.getByRole('region', { name: 'Estrutural', exact: true })
      await expect(structural.getByText('Como observar', { exact: true })).toBeVisible()
      expect(dossier.node.operationalization).toBeTruthy()
      await expect(structural.getByText(dossier.node.operationalization, { exact: true })).toBeVisible()
      await returnToReport.click()
      await expect(page.getByRole('heading', { name: 'Relatório HIRS Deep', exact: true })).toBeFocused()
      await expect(page.getByLabel('Área do relatório')).toHaveValue(report.scope)
      const returnPathCalls: string[] = []
      const recordDossier = (req: import('@playwright/test').Request) => {
        const path = new URL(req.url()).pathname
        if (path === dossierPath) returnPathCalls.push(path)
      }
      page.on('request', recordDossier)
      const directAtlas = '/#atlas?' + new URLSearchParams({ caracteristica: journey.node })
      for (const path of [directAtlas, directAtlas + '&relatorio=escopo-inexistente', directAtlas + '&relatorio=' + journey.node]) {
        await page.goto(path)
        await expect(page.getByRole('button', { name: 'Consultar evidências locais' })).toBeEnabled()
        await expect(returnToReport).toHaveCount(0)
        await expect(page.getByRole('heading', { level: 3, name: characteristic.label, exact: true })).toHaveCount(0)
      }
      page.off('request', recordDossier)
      expect(returnPathCalls).toEqual([])
      await page.goto('/#avaliacoes-modulares?' + new URLSearchParams({ escopo: report.scope, ir: 'relatorio' }))
      await expect(page.getByRole('heading', { name: 'Relatório HIRS Deep', exact: true })).toBeFocused()
      await page.getByRole('link', { name: 'Abrir histórico pessoal' }).click()
      await page.reload()
      await expect(page.getByRole('heading', { name: 'Histórico e acompanhamento', exact: true })).toBeVisible()
      const historyEntry = page.locator('.history details').filter({
        has: page.locator('summary').filter({ hasText: journey.protocol }),
      })
      await historyEntry.locator('summary').click()
      await expect(historyEntry.getByText(observation, { exact: false })).toBeVisible()
      await expect(historyEntry.getByText('Estudo · Versão 1.0.0 · Roteiro 1.0.0', { exact: true })).toBeVisible()
      await page.getByRole('link', { name: 'Voltar ao relatório da área' }).click()
      await expect(page.getByRole('heading', { name: 'Relatório HIRS Deep', exact: true })).toBeFocused()
      await expect(page.getByLabel('Área do relatório')).toHaveValue(report.scope)
      await page.getByRole('link', { name: `Cronologia de ${characteristic.label}`, exact: true }).click()
      const temporal = page.getByRole('region', { name: 'Temporal', exact: true })
      await expect(temporal.getByRole('status')).toHaveText('3 de 3 vínculos exibidos.')
      await expect(temporal.getByText('Uma entrada salva hoje pode descrever um episódio anterior.', { exact: false })).toBeVisible()
      await expect(temporal.getByText(recordedEdition, { exact: true })).toBeVisible()
      const protocolOrigin = temporal.getByText(`${journey.protocol} · Método previsto no roteiro Autorreflexão`, { exact: true })
      await expect(protocolOrigin).toHaveCount(1)
      const protocol = temporal.getByLabel('Protocolo e edição')
      await protocol.selectOption({ label: `${journey.protocol} · ${recordedEdition}` })
      await expect(temporal.getByRole('status')).toHaveText('1 de 3 vínculos exibidos.')
      await expect(temporal.getByText('Importação registrada (UTC)', { exact: false })).toHaveCount(0)
      await protocol.selectOption('ausente')
      await expect(temporal.getByRole('status')).toHaveText('2 de 3 vínculos exibidos.')
      await expect(protocolOrigin).toHaveCount(0)
      await protocol.selectOption('')
      await temporal.getByLabel('Método do registro').selectOption('dpe')
      await expect(temporal.getByRole('status')).toHaveText('1 de 3 vínculos exibidos.')
      await expect(temporal.getByText('Importação registrada (UTC)', { exact: false })).toHaveCount(1)
      await expect(temporal.getByText('Entrada salva (UTC)', { exact: false })).toHaveCount(0)
      await expect(temporal.getByText('Edições registradas indisponíveis', { exact: true })).toBeVisible()
      await expect(protocolOrigin).toHaveCount(0)
      await temporal.getByLabel('Contexto do registro').selectOption('estudo')
      await expect(temporal.getByText('Sem vínculos para a combinação de filtros.')).toBeVisible()
      await temporal.getByLabel('Método do registro').selectOption('caderno')
      await expect(temporal.getByRole('status')).toHaveText('2 de 3 vínculos exibidos.')
      await expect(temporal.getByText('Entrada salva (UTC)', { exact: false })).toHaveCount(2)
      await expect(temporal.getByText('Segunda observação sintética de estudo.', { exact: true })).toHaveCount(0)
      const recordedDay = await temporal.locator('time').first().getAttribute('datetime')
      expect(recordedDay).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      await temporal.getByLabel('Data final').fill('1900-01-01')
      await expect(temporal.getByRole('status')).toHaveText('0 de 3 vínculos exibidos.')
      await temporal.getByLabel('Data inicial').fill(recordedDay!)
      await expect(temporal.getByRole('alert')).toHaveText('A data inicial deve ser anterior ou igual à data final.')
      await temporal.getByLabel('Data final').fill(recordedDay!)
      await expect(temporal.getByRole('alert')).toHaveCount(0)
      await expect(temporal.locator(`time[datetime="${recordedDay}"]`).first()).toBeVisible()
      await temporal.getByLabel('Data inicial').fill('')
      await temporal.getByLabel('Data final').fill('')
      await expect(temporal.getByRole('status')).toHaveText('2 de 3 vínculos exibidos.')
      expect((await request.delete(entryPath, { headers })).status()).toBe(204)
      await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
      await expect(temporal.getByRole('status')).toHaveText('1 de 2 vínculos exibidos.')
      await expect(temporal.getByText(recordedEdition, { exact: true })).toBeVisible()
      await expect(temporal.getByText('Edições registradas indisponíveis', { exact: true })).toHaveCount(0)
      await page.getByRole('link', { name: 'Voltar ao relatório da área' }).click()
      await expect(page.getByRole('heading', { name: 'Relatório HIRS Deep', exact: true })).toBeFocused()
      await expect(page.getByLabel('Área do relatório')).toHaveValue(report.scope)
      await expect(page.getByText('Entrada salva (UTC)', { exact: false })).toHaveCount(1)
      await expect(page.getByText('Datas disponíveis nas fontes de', { exact: false })).toBeVisible()
      const after = await request.get('/api/personal/hmaa')
      expect(await after.json()).toMatchObject({ revision, settings })
      expect((await (await request.get(scopedReport)).json()).report.provenance).toHaveLength(2)
      const personalCalls: string[] = []
      const recordPersonalCall = (req: import('@playwright/test').Request) => {
        const path = new URL(req.url()).pathname
        if (path.startsWith('/api/personal')) personalCalls.push(path)
      }
      page.on('request', recordPersonalCall)
      await page.getByRole('link', { name: 'Consultar planejamento e testagem adaptativa sintéticos no ASIE' }).click()
      await expect(page.getByRole('heading', { name: 'Cenário sintético' })).toBeVisible()
      await expect(page.getByText('Observação repetida', { exact: true })).toBeVisible()
      await page.getByLabel('Preferência e orçamento').selectOption('tempo_insuficiente')
      await expect(page.getByText('Abstenção. Nenhuma atividade elegível', { exact: false })).toBeVisible()
      page.off('request', recordPersonalCall)
      expect(personalCalls).toEqual([])
      await page.getByRole('link', { name: 'Voltar ao relatório da área' }).click()
      await expect(page.getByRole('heading', { name: 'Relatório HIRS Deep', exact: true })).toBeFocused()
      await expect(page.getByLabel('Área do relatório')).toHaveValue(report.scope)
      expect(await (await request.get('/api/personal/hmaa')).json()).toMatchObject({ revision, settings })
      expect((await request.delete('/api/dpe/sources/' + source, { headers })).status()).toBe(204)
      expect((await (await request.get(dossierPath)).json()).atlas_evidence.observations).toHaveLength(1)
    }
    await page.getByRole('link', { name: 'Abrir histórico pessoal' }).click()
    await expect(page.getByRole('heading', { name: 'Histórico e acompanhamento', exact: true })).toBeVisible()
    const entry = page.locator('.history details').filter({ has: page.locator('summary').filter({ hasText: journey.protocol }) })
    await entry.locator('summary').click()
    await expect(entry.getByText(observation, { exact: false })).toBeVisible()
    await openPage(page, 'Visão geral')
    await expect(page.getByRole('heading', { name: `HIRS ${journey.name}`, exact: true })).toBeVisible()
    const recentEvidence = page.getByRole('heading', { name: 'Evidências recentes' }).locator('..')
    await expect(recentEvidence.getByText('Entrada salva (UTC)', { exact: false })).toBeVisible()
    await recentEvidence.getByRole('link').first().click()
    await expect(page.getByRole('combobox', { name: 'Característica', exact: true })).toHaveValue(journey.node)
    await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
    await expect(page.getByText('Grafo científico da característica', { exact: true })).toBeVisible()
    const evidencePath = '/api/personal/evidence/' + journey.node
    const evidenceResponse = await request.get(evidencePath)
    expect(evidenceResponse.ok()).toBeTruthy()
    const dossier = await evidenceResponse.json()
    const [linked] = dossier.atlas_evidence.observations
    expect(dossier.atlas_evidence.observations).toHaveLength(1)
    expect(linked).toMatchObject({ node: journey.node, revision: dossier.node.version })
    expect(JSON.stringify(dossier)).not.toContain(observation)
    if (index >= 2) {
      expect(report.provenance).toContainEqual(expect.objectContaining({
        link_id: linked.link_id, node: linked.node, node_version: linked.revision,
      }))
    }
    await page.getByText('Relatórios sintéticos de demonstração', { exact: true }).click()
    await page.getByLabel('Nível do relatório de demonstração').selectOption(level)
    await expect(page.getByRole('heading', { name: `HIRS ${journey.name} · demonstração sintética` })).toBeVisible()
    await verifyWidths(page, async () => {
      await expect(page.getByLabel('Nível do relatório de demonstração')).toBeVisible()
    })
    if (journey.name === 'Advanced') {
      await visit(page, 'Histórico e acompanhamento')
      await entry.locator('summary').click()
      page.once('dialog', (dialog) => dialog.accept())
      await entry.getByRole('button', { name: 'Excluir registro', exact: true }).click()
      await expect(entry).toHaveCount(0)
      await page.reload()
      await expect(page.getByText('Nenhum registro pessoal salvo.')).toBeVisible()
      await visit(page, 'Avaliações modulares')
      await expect(page.getByText('Sem vínculos ativos nesta área.')).toBeVisible()
      expect((await (await request.get(evidencePath)).json()).atlas_evidence.observations).toEqual([])
    }
  })
}

test('mantém o painel à vista e oferece navegação compacta com teclado', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Minha investigação' })).toBeVisible()
  const mobile = page.getByRole('navigation', { name: 'Navegação móvel' })
  const main = page.getByRole('main')
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932], [844, 390]]) {
    await page.setViewportSize({ width, height })
    await expect(mobile).toBeVisible()
    const rect = (await main.boundingBox())!
    expect(rect.y).toBeLessThanOrEqual(90)
    expect(rect.y).toBeGreaterThanOrEqual(0)
    expect((await page.getByRole('heading', { name: 'Minha investigação' }).boundingBox())!.y).toBeLessThan(height / 2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    for (const name of ['Início', 'Investigar', 'Atlas', 'Histórico', 'Mais']) {
      const item = mobile.getByRole(name === 'Mais' ? 'button' : 'link', { name, exact: true })
      const box = (await item.boundingBox())!
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.y + box.height).toBeLessThanOrEqual(height + 1)
    }
  }

  await page.setViewportSize({ width: 320, height: 568 })
  const header = page.getByRole('banner')
  await header.locator('.topbar-title').evaluate((brand) => {
    brand.style.fontFamily = 'DejaVu Sans, sans-serif'
    brand.style.fontSize = '2rem'
  })
  expect((await main.boundingBox())!.y).toBeLessThanOrEqual(90)
  const exit = (await header.getByRole('button', { name: 'Sair', exact: true }).boundingBox())!
  expect(exit.x + exit.width).toBeLessThanOrEqual(320)
  await header.locator('.topbar-title').evaluate((brand) => {
    brand.style.removeProperty('font-family')
    brand.style.removeProperty('font-size')
  })

  const more = mobile.getByRole('button', { name: 'Mais', exact: true })
  const contrast = await mobile.evaluate((bar) => {
    function luminance(color: string) {
      const values = color.match(/\d+(?:\.\d+)?/g)!.slice(0, 3).map(Number).map((value) => {
        const channel = value / 255
        return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4
      })
      return .2126 * values[0] + .7152 * values[1] + .0722 * values[2]
    }
    return Array.from(bar.querySelectorAll('a, button')).map((item) => {
      const style = getComputedStyle(item)
      const background = style.backgroundColor === 'rgba(0, 0, 0, 0)' ? getComputedStyle(bar).backgroundColor : style.backgroundColor
      const foreground = luminance(style.color)
      const behind = luminance(background)
      return (Math.max(foreground, behind) + .05) / (Math.min(foreground, behind) + .05)
    })
  })
  expect(Math.min(...contrast)).toBeGreaterThanOrEqual(4.5)
  await more.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Mais áreas' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Fechar menu' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('link', { name: 'Pesquisa pessoal' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(more).toBeFocused()
  await visit(page, 'Privacidade')
  await expect(main).toBeFocused()

  await page.setViewportSize({ width: 1440, height: 1000 })
  const desktop = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(desktop).toBeVisible()
  const original = (await page.locator('.workspace').boundingBox())!.width
  await page.getByRole('button', { name: 'Recolher menu lateral' }).click()
  await expect(page.getByRole('button', { name: 'Expandir menu lateral' })).toHaveAttribute('aria-expanded', 'false')
  expect((await page.locator('.workspace').boundingBox())!.width - original).toBeGreaterThan(100)
  await visit(page, 'Human Identity Atlas')
  await page.getByRole('button', { name: 'Expandir menu lateral' }).click()
  await expect(page.getByRole('button', { name: 'Recolher menu lateral' })).toHaveAttribute('aria-expanded', 'true')
})

test('sinal visual único distingue acionamento precoce, resposta e omissão no Atlas', async ({ page, request, baseURL }) => {
  test.setTimeout(45_000)
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#avaliacoes-modulares')
  await page.getByLabel('Perfil de profundidade').selectOption('2')
  await page.getByLabel('Foco do planejamento').selectOption('chc21-gt')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: 'Iniciar Responder a um sinal visual único' }).click()
  const first = page.getByRole('group', { name: 'Tarefa visual original', exact: true })
  await first.getByLabel('Contexto da tarefa').selectOption('estudo')
  await first.getByRole('checkbox').check()
  await first.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await first.getByRole('button', { name: 'Interromper tentativa' }).click()
  await first.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Retomar investigação' }).click()
  const resumed = await openSavedMemoryWithControlledClock(page)
  const experiment = resumed.getByRole('group', { name: 'Tarefa visual original', exact: true })
  await expect(experiment.getByText(/0 de 8 tentativas.*1 interrupção/)).toBeVisible()
  await experiment.getByRole('checkbox').check()
  const start = experiment.getByRole('button', { name: 'Iniciar tentativa' })
  const respond = experiment.getByRole('button', { name: 'Responder ao sinal' })
  await start.click()
  await respond.click()
  await expect(experiment.getByText(/1 de 8 tentativas/)).toBeVisible()
  await start.click()
  await resumed.clock.runFor(3_700)
  await expect(experiment.getByText(/2 de 8 tentativas/)).toBeVisible()
  for (let index = 2; index < 8; index += 1) {
    await start.click()
    await resumed.clock.runFor(1_650)
    await expect(experiment.getByText('Sinal', { exact: true })).toBeVisible()
    await respond.click()
  }
  await resumed.clock.resume()
  await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await experiment.getByRole('button', { name: 'Concluir experimento salvo' }).click()
  await expect(experiment).toHaveCount(0)
  const exported = await (await request.get('/api/export')).json()
  const entry = exported.personal_research.entries[0]
  expect(entry.experiment.summary).toMatchObject({ trials: 8, exact: 6, early: 1, omissions: 1 })
  expect(entry.experiment.draft.interruptions).toBe(1)
  expect(entry.experiment.draft.block.trials[0]).toMatchObject({ onset_ms: null, frame_ms: null })
  expect(entry.experiment.draft.block.trials[1]).toMatchObject({ input: null })
  await resumed.goto('/#atlas?caracteristica=hirs162-sinal-unico-acionamento-e-tempo&perspectiva=comportamental')
  await resumed.getByRole('button', { name: 'Consultar evidências locais' }).click()
  await expect(resumed.getByRole('region', { name: 'Comportamental' }).getByText(/Experimento original/)).toBeVisible()
  expect((await request.delete('/api/personal/entries/' + entry.id, { headers })).status()).toBe(204)
})

test('salva, retoma e vincula ao Atlas a classificação da figura composta', async ({ page, request, baseURL }) => {
  test.setTimeout(70_000)
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#avaliacoes-modulares')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Foco do planejamento').selectOption('navon-estrutura-visual')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /Iniciar Distinguir a figura inteira/ }).click()
  let controlled: Page | undefined
  let experiment = page.getByRole('group', { name: 'Tarefa visual original', exact: true })
  await experiment.getByLabel('Contexto da tarefa').selectOption('estudo')
  await experiment.getByRole('checkbox').check()
  // Expected keys from the versioned sequence, with a deliberate local error.
  for (const [i, cross] of [true, false, false, false, false, true, true, false].entries()) {
    await experiment.getByRole('button', { name: 'Iniciar tentativa' }).click()
    if (controlled) {
      await controlled.clock.runFor(1_200)
      await controlled.clock.runFor(64)
    }
    await expect(experiment.getByRole('img', { name: 'Estímulo visual composto' })).toBeVisible()
    await experiment.getByRole('button', { name: cross ? 'É uma cruz' : 'É um quadrado', exact: true }).click()
    await experiment.getByRole('button', { name: i === 0 ? 'Média' : 'Prefiro pular' }).click()
    if (i === 0) {
      await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
      await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
      await page.getByRole('button', { name: 'Pausar investigação' }).click()
      await page.reload()
      await expect(experiment.getByText(/1 de 8 tentativas/)).toBeVisible()
      await page.getByRole('button', { name: 'Retomar investigação' }).click()
      await experiment.getByRole('checkbox').check()
      // The first trial and real reload remain on the browser clock.
      // Controlled time advances only the pending timers and frames in repeats.
      controlled = await openSavedMemoryWithControlledClock(page)
      experiment = controlled.getByRole('group', { name: 'Tarefa visual original', exact: true })
      await expect(experiment.getByText(/1 de 8 tentativas/)).toBeVisible()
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
  expect(entry.experiment.summary.structure).toEqual([
    { trials: 4, correct: 4, errors: 0, omissions: 0, confidence_responses: 1 },
    { trials: 4, correct: 3, errors: 1, omissions: 0, confidence_responses: 0 },
  ])
  await resultsPage.goto('/#atlas?caracteristica=hirs28-visual-global&perspectiva=comportamental')
  await resultsPage.getByRole('button', { name: 'Consultar evidências locais' }).click()
  await expect(resultsPage.getByRole('region', { name: 'Comportamental' }).getByText(/Experimento original/)).toBeVisible()
  expect((await request.delete('/api/personal/entries/' + entry.id, { headers })).status()).toBe(204)
  expect((await (await request.get('/api/personal/evidence/hirs28-visual-global')).json()).links).toEqual([])
})

test('busca visual original registra condições, recuperação do rascunho e exclusão', async ({ page, request, baseURL }) => {
  test.setTimeout(70_000)
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#avaliacoes-modulares')
  await page.getByLabel('Perfil de profundidade').selectOption('2')
  await page.getByLabel('Foco do planejamento').selectOption('wolfe-busca-visual')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /Iniciar Localizar um triângulo entre símbolos/ }).click()
  let controlled: Page | undefined
  let experiment = page.getByRole('group', { name: 'Tarefa visual original', exact: true })
  await experiment.getByLabel('Contexto da tarefa').selectOption('estudo')
  await experiment.getByRole('checkbox').check()
  for (const [i, present] of [true, false, true, false, true, false, true, false].entries()) {
    await experiment.getByRole('button', { name: 'Iniciar tentativa' }).click()
    if (controlled) {
      await controlled.clock.runFor(1_200)
      await controlled.clock.runFor(64)
    }
    await expect(experiment.getByRole('img', { name: 'Conjunto para busca visual' })).toBeVisible()
    await experiment.getByRole('button', { name: present ? 'Há um triângulo' : 'Não há triângulo', exact: true }).click()
    await experiment.getByRole('button', { name: i === 0 ? 'Média' : 'Prefiro pular' }).click()
    if (i === 0) {
      await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
      await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
      await page.getByRole('button', { name: 'Pausar investigação' }).click()
      await page.reload()
      await expect(experiment.getByText(/1 de 8 tentativas/)).toBeVisible()
      await page.getByRole('button', { name: 'Retomar investigação' }).click()
      await experiment.getByRole('checkbox').check()
      // The first trial and real reload remain on the browser clock.
      // Controlled time advances only the pending timers and frames in repeats.
      controlled = await openSavedMemoryWithControlledClock(page)
      experiment = controlled.getByRole('group', { name: 'Tarefa visual original', exact: true })
      await expect(experiment.getByText(/1 de 8 tentativas/)).toBeVisible()
      await experiment.getByRole('checkbox').check()
    }
  }
  const resultsPage = controlled!
  await resultsPage.clock.resume()
  await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await experiment.getByRole('button', { name: 'Concluir experimento salvo' }).click()
  await expect(experiment).toHaveCount(0)
  const entry = (await (await request.get('/api/export')).json()).personal_research.entries[0]
  expect(entry.experiment.summary.conditions).toEqual([
    { label: 'Seis símbolos', counts: { trials: 4, correct: 4, errors: 0, omissions: 0, confidence_responses: 1 } },
    { label: 'Doze símbolos', counts: { trials: 4, correct: 4, errors: 0, omissions: 0, confidence_responses: 0 } },
  ])
  await resultsPage.goto('/#atlas?caracteristica=hirs29-busca-alvo&perspectiva=comportamental')
  await resultsPage.getByRole('button', { name: 'Consultar evidências locais' }).click()
  await expect(resultsPage.getByRole('region', { name: 'Comportamental' }).getByText(/Experimento original/)).toBeVisible()
  expect((await request.delete('/api/personal/entries/' + entry.id, { headers })).status()).toBe(204)
  expect((await (await request.get('/api/personal/evidence/hirs29-busca-alvo')).json()).links).toEqual([])
})

test('continuação numérica mostra a sequência e salva uma resposta voluntária', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#avaliacoes-modulares')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Foco do planejamento').selectOption('chc21-gf')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /Iniciar Conferir a continuação de uma sequência/ }).click()
  const experiment = page.getByRole('group', { name: 'Tarefa visual original', exact: true })
  await experiment.getByLabel('Contexto da tarefa').selectOption('estudo')
  await experiment.getByRole('checkbox').check()
  await experiment.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await expect(experiment.getByText('2, 4, 6, 8 → 10', { exact: true })).toHaveText('2, 4, 6, 8 → 10')
  await experiment.getByRole('button', { name: 'Segue o padrão', exact: true }).click()
  await experiment.getByRole('button', { name: 'Prefiro pular' }).click()
  await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await expect(experiment.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('reconhecimento apresenta o par, oculta a exposição e retoma o registro cifrado', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#avaliacoes-modulares')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Foco do planejamento').selectOption('yonelinas-reconhecimento')
  await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await page.getByRole('button', { name: /Iniciar Reconhecer palavras de pares originais/ }).click()
  const experiment = page.getByRole('group', { name: 'Reconhecimento original de palavras', exact: true })
  await experiment.getByLabel('Contexto da tarefa').selectOption('estudo')
  await experiment.getByRole('checkbox').check()
  await experiment.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await expect(experiment.getByText('pera · figo', { exact: true })).toBeVisible()
  await expect(experiment.getByText('figo', { exact: true })).toBeVisible()
  await expect(experiment.getByText('pera · figo', { exact: true })).toHaveCount(0)
  await experiment.getByRole('button', { name: 'Apareceu', exact: true }).click()
  await experiment.getByRole('button', { name: 'Média', exact: true }).click()
  await experiment.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await page.reload()
  await expect(experiment.getByText(/1 de 8 tentativas/)).toBeVisible()
  await page.getByRole('button', { name: 'Retomar investigação' }).click()
  await expect(experiment.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('reconhecimento visual separa os dois padrões da consulta e conserva o rascunho', async ({ page, request, baseURL }) => {
  const binaryStimuli = JSON.parse(await readFile(new URL('../../catalog/hmaa-binary-stimuli.json', import.meta.url), 'utf8'))
  const { preview: [first, second], display } = binaryStimuli.reconhecimento_arranjos.trials[0]
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/#avaliacoes-modulares?escopo=chc21-gv&protocolo=reconhecimento_arranjos&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Reconhecer padrões visuais originais/ }).click()
  const task = page.getByRole('group', { name: 'Reconhecimento original de padrões visuais' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(task.getByRole('button', { name: 'Iniciar tentativa' })).toBeDisabled()
  await task.getByRole('checkbox').check()
  await task.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await expect(task.locator('.cognitive-cue[role=status]')).toHaveText(first)
  await expect(task.locator('.cognitive-cue[role=status]')).toHaveText(second)
  await expect(task.locator('.cognitive-cue')).toHaveText(display)
  await expect(task.locator('.cognitive-cue[role=status]')).toHaveCount(0)
  const stimulus = await task.locator('.cognitive-cue').evaluate((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    return { lines: range.getClientRects().length, overflow: element.scrollWidth > element.clientWidth }
  })
  expect(stimulus).toEqual({ lines: 1, overflow: false })
  await task.getByRole('button', { name: 'Apareceu', exact: true }).click()
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await page.reload()
  await expect(task.getByText(/1 de 8 tentativas/)).toBeVisible()
  await page.getByRole('button', { name: 'Retomar investigação' }).click()
  await expect(task.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('pares de figura e palavra conservam as exposições e a resposta a recombinações', async ({ page, request, baseURL }) => {
  const stimuli = JSON.parse(await readFile(new URL('../../catalog/hmaa-binary-stimuli.json', import.meta.url), 'utf8'))
  const trials = stimuli.pares_figura_palavra.trials.slice(0, 2)
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#avaliacoes-modulares?escopo=baddeley-sistemas&protocolo=pares_figura_palavra&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Reconhecer pares de figura e palavra/ }).click()
  const task = page.getByRole('group', { name: 'Reconhecimento original de pares de figura e palavra' })
  const preview = task.locator('.cognitive-cue[role=status]')
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  for (const trial of trials) {
    await start.click()
    await expect(preview).toHaveText(trial.preview[0])
    await expect(preview).toHaveText(trial.preview[1])
    await expect(task.locator('.cognitive-cue:not([role=status])')).toHaveText(trial.display)
    await expect(preview).toHaveCount(0)
    await task.getByRole('button', { name: trial.expected ? 'Estavam juntas' : 'Estavam separadas' }).click()
    await task.getByRole('button', { name: 'Média', exact: true }).click()
  }
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await page.reload()
  await expect(task.getByText(/2 de 16 tentativas/)).toBeVisible()
  await page.getByRole('button', { name: 'Retomar investigação' }).click()
  await expect(task.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('registra concordância escrita e retoma o rascunho em tela estreita', async ({ page, request, baseURL }) => {
  const stimuli = JSON.parse(await readFile(new URL('../../catalog/hmaa-binary-stimuli.json', import.meta.url), 'utf8'))
  const trials = stimuli.concordancia_gramatical.trials.slice(0, 3)
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=chc21-gc&protocolo=concordancia_gramatical&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Verificar a concordância em frases autorais/ }).click()
  const task = page.getByRole('group', { name: 'Decisões de concordância segundo a convenção escrita indicada' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  for (const trial of trials) {
    await start.click()
    await expect(task.locator('.cognitive-cue')).toHaveText(trial.display)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await task.getByRole('button', { name: trial.expected ? 'Sim, concorda' : 'Não concorda', exact: true }).click()
    await task.getByRole('button', { name: 'Média', exact: true }).click()
  }
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await page.reload()
  await expect(task.getByText(/3 de 16 tentativas/)).toBeVisible()
  await page.getByRole('button', { name: 'Retomar investigação' }).click()
  await expect(task.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('pista espacial precede o alvo e o rascunho mantém a escolha original', async ({ page, request, baseURL }) => {
  const stimuli = JSON.parse(await readFile(new URL('../../catalog/hmaa-binary-stimuli.json', import.meta.url), 'utf8'))
  const { preview: [cue], display } = stimuli.pista_espacial.trials[0]
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/#avaliacoes-modulares?escopo=atencao-redes&protocolo=pista_espacial&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Localizar um alvo após uma pista espacial/ }).click()
  const task = page.getByRole('group', { name: 'Orientação original por pista espacial' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await page.evaluate((step) => {
    const original = window.setTimeout.bind(window)
    Object.defineProperty(window, 'setTimeout', {
      configurable: true,
      writable: true,
      value: (callback: TimerHandler, delay?: number, ...args: unknown[]) => {
        if (delay === step) {
          window.setTimeout = original
          return original(callback, step + 1000, ...args)
        }
        return original(callback, delay, ...args)
      },
    })
  }, stimuli.pista_espacial.preview_step_ms as number)
  await start.click()
  await expect(task.getByText('O intervalo do navegador saiu da faixa desta tarefa. Você pode tentar novamente.')).toBeVisible()
  await expect(task.getByText(/0 de 16 tentativas/)).toBeVisible()
  await expect(task.getByRole('button', { name: 'Sim, à esquerda' })).toHaveCount(0)
  await start.click()
  await expect(task.locator('.cognitive-cue[role=status]')).toHaveText(cue)
  await expect(task.getByRole('button', { name: 'Sim, à esquerda' })).toHaveCount(0)
  await expect(task.locator('.cognitive-cue')).toHaveText(display)
  await expect(task.locator('.cognitive-cue[role=status]')).toHaveCount(0)
  const lines = await task.locator('.cognitive-cue').evaluate((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    return range.getClientRects().length
  })
  expect(lines).toBe(1)
  await task.getByRole('button', { name: 'Sim, à esquerda' }).click()
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  const saved = page.waitForRequest((call) => call.method() === 'POST' && call.url().endsWith('/api/personal/hmaa/operate')
    && call.postDataJSON().action === 'salvar_experimento')
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  expect((await saved).postDataJSON().observation.interruption_events)
    .toEqual([expect.objectContaining({ reason: 'temporizacao_irregular' })])
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await page.reload()
  await expect(task.getByText(/1 de 16 tentativas/)).toBeVisible()
  await page.getByRole('button', { name: 'Retomar investigação' }).click()
  await expect(task.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('aviso temporal mantém a espera silenciosa quando o aviso está ausente', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#avaliacoes-modulares?escopo=atencao-redes&protocolo=aviso_temporal&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Identificar formas com e sem aviso temporal/ }).click()
  const task = page.getByRole('group', { name: 'Resposta original com e sem aviso temporal' })
  const waiting = task.locator('.cognitive-cue[aria-hidden=true]')
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  await expect(waiting).toHaveText('+')
  const height = await waiting.evaluate((node) => node.getBoundingClientRect().height)
  await expect(task.locator('.cognitive-cue:not([aria-hidden=true])')).toHaveText('■')
  await task.getByRole('button', { name: 'Sim, preenchido' }).click()
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  await start.click()
  await expect(waiting).toHaveText('')
  const trace = await task.evaluate((scope) => new Promise<{ heights: number[]; silent: boolean }>((resolve, reject) => {
    const heights: number[] = []
    let silent = true
    const observer = new MutationObserver(sample)
    const deadline = window.setTimeout(() => {
      observer.disconnect()
      reject(new Error('O alvo da tentativa sem aviso não apareceu.'))
    }, 5000)
    function sample() {
      const windowNode = scope.querySelector('.cognitive-cue[aria-hidden=true]')
      if (windowNode) {
        heights.push(windowNode.getBoundingClientRect().height)
        silent = silent && !windowNode.textContent?.trim() && !scope.textContent?.includes('Aguarde o sinal.')
      }
      if (scope.querySelector('.cognitive-cue:not([aria-hidden=true])')?.textContent === '□') {
        clearTimeout(deadline)
        observer.disconnect()
        resolve({ heights, silent })
      }
    }
    observer.observe(scope, { childList: true, characterData: true, subtree: true })
    sample()
  }))
  expect(trace.silent).toBe(true)
  expect([...new Set(trace.heights)]).toEqual([height])
  await task.getByRole('button', { name: 'Não, contorno' }).click()
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/2 de 16 tentativas/)).toBeVisible()
  await expect(task.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('integração visual apresenta os quadros antes da resposta e retoma o rascunho', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#avaliacoes-modulares?escopo=chc21-gv&protocolo=integracao_regioes_visuais&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Identificar a figura formada/ }).click()
  const task = page.getByRole('group', { name: 'Integração de regiões visuais' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  const frame = task.locator('pre[aria-hidden=true]')
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  await expect(frame).toContainText('■')
  const first = await frame.textContent()
  const height = await frame.evaluate((node) => node.getBoundingClientRect().height)
  await expect(task.getByRole('button', { name: 'Figura 1' })).toHaveCount(0)
  await expect(frame).not.toHaveText(first!)
  expect(await frame.evaluate((node) => node.getBoundingClientRect().height)).toBe(height)
  await expect(task.getByRole('button', { name: /^Figura \d$/ })).toHaveCount(4)
  await task.getByRole('button', { name: 'Figura 1' }).click()
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/1 de 16 tentativas/)).toBeVisible()
  await expect(task.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('relata quando a resposta distingue duas regras na pesquisa sintética', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  const endpoint = '/api/personal/hmaa'
  const scope = 'miyake-funcoes'
  const { revision, settings } = await (await request.get(endpoint)).json()
  expect((await request.post(endpoint, {
    headers, data: { revision, settings: { ...settings, level: 4, focus: scope, minutes: 60 } },
  })).status()).toBe(204)
  const operate = async (data: object) => {
    expect((await request.post(endpoint + '/operate', { headers, data })).status()).toBe(204)
  }
  await operate({ revision: revision + 1, action: 'iniciar', scope, activity: 'responder_com_regra_variavel' })
  const expectedAnswers = [true, false, true, false, false, true, false, true, true, false, true, false]
  const trials = expectedAnswers.map((expected, index) => {
    const response = index === 10 ? null : index === 4 ? !expected : expected
    return { signal_present: expected, response, onset_ms: 650, frame_ms: 16,
      response_ms: response === null ? null : 900, input: response === null ? null : 'toque', confidence: null }
  })
  await operate({ revision: revision + 2, action: 'salvar_experimento', context: 'estudo', accepted: true,
    observation: { device: 'celular', duration_ms: 18000, interruptions: 0, block: { kind: 'troca_regra', trials } } })
  await operate({ revision: revision + 3, action: 'concluir_roteiro', accepted: true })
  await page.goto('/#historico')
  await page.getByText(/^Responder com regras numéricas que mudam · /).click()
  await expect(page.getByText('Trocas em que as duas regras dariam a mesma resposta 2.', { exact: false })).toBeVisible()
  await expect(page.getByText('Apenas regra atual 1 · Apenas regra anterior 1 · Omissões 1.', { exact: false })).toBeVisible()
  const exported = await (await request.get('/api/export')).json()
  expect(exported.personal_research.entries[0].experiment.summary.rule_switch).toEqual({
    same_expected_answer: 2, current_only: 1, prior_only: 1, omitted_when_distinct: 1,
  })
  const dossier = await (await request.get('/api/personal/evidence/hirs173-compatibilidade-com-regra-depois-da-troca')).json()
  expect(dossier.atlas_evidence.observations).toEqual([])
  for (const [indicator, field] of [
    ['hirs189-resposta-de-acordo-apenas-com-regra-atual', 'summary.rule_switch.current_only'],
    ['hirs189-resposta-de-acordo-apenas-com-regra-anterior', 'summary.rule_switch.prior_only'],
  ]) {
    const secondary = await (await request.get('/api/personal/evidence/' + indicator)).json()
    const protocol = secondary.study.protocols.find(({ id }: { id: string }) => id === 'responder_com_regra_variavel')
    expect(protocol?.matched_outputs).toEqual([expect.objectContaining({ indicator, field, revision: 1 })])
    expect(secondary.atlas_evidence.observations).toEqual([])
  }
})

test('atribuição de fonte oculta a origem antes da escolha e preserva o rascunho', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=johnson-monitoramento-fonte&protocolo=atribuicao_fonte_externa&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('4')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Indicar a fonte de um item já visto/ }).click()
  const task = page.getByRole('group', { name: 'Atribuição de fonte externa' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  await expect(task.getByText('Fonte A · caixa', { exact: true })).toBeVisible()
  await expect(task.getByRole('button', { name: 'Fonte A', exact: true })).toHaveCount(0)
  await expect(task.getByText('Fonte B · rampa', { exact: true })).toBeVisible()
  await expect(task.getByText('De qual fonte veio o item mostrado agora?', { exact: true })).toBeVisible()
  await expect(task.getByText('caixa', { exact: true })).toBeVisible()
  await expect(task.getByText('Fonte A · caixa', { exact: true })).toHaveCount(0)
  await task.getByRole('button', { name: 'Fonte A', exact: true }).click()
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/1 de 16 tentativas/)).toBeVisible()
  await expect(task.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})
