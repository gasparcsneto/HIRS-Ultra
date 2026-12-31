import { readFile } from 'node:fs/promises'
import type { Locator, Page } from '@playwright/test'
import { anonymous, expect, openPage, openSavedMemoryWithControlledClock, test, verifyWidths, visit } from './helpers'

anonymous('protege leituras e encerra a sessão local', async ({ page }) => {
  expect((await page.request.get('/api/export')).status()).toBe(401)
  await page.goto('/')
  await page.getByLabel('Chave de acesso local').fill(process.env.HIRS_E2E_ACCESS!)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('navigation')).toBeVisible()
  expect((await page.request.get('/api/export')).status()).toBe(200)
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Acesso ao HIRS Ultra' })).toBeVisible()
  expect((await page.request.get('/api/export')).status()).toBe(401)
})

test('registra, persiste, exporta e exclui uma execução sintética', async ({ page, request, baseURL }) => {
  const reset = await request.delete('/api/data', { headers: { Origin: baseURL! } })
  expect(reset.status()).toBe(204)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Minha investigação/)
  await visit(page, 'Registro de instrumentos')
  await expect(page.getByRole('heading', { name: 'Índice de Bem-Estar da OMS (WHO-5)' })).toBeVisible()
  await expect(page.getByText('Aplicação bloqueada', { exact: false })).toHaveCount(2)
  await visit(page, 'Human Identity Atlas')
  await expect(page.getByText('50 de 50 macrodomínios', { exact: false })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Buscar macrodomínios' }).fill('atencao')
  await expect(page.getByRole('listitem')).toHaveText('Atenção')
  await visit(page, 'HIRS Academy')
  await expect(page.getByRole('heading', { name: 'Ética em pesquisa' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'WHOQOL-BREF · estudo de campo brasileiro' })).toBeVisible()
  await page.getByRole('radio', { name: 'Os pares elegíveis do treino' }).check()
  await page.getByRole('button', { name: 'Conferir resposta' }).click()
  await expect(page.getByText('Correto. A escala calculada no treino', { exact: false })).toBeVisible()
  await visit(page, 'Laboratório')
  await expect(page.getByRole('button', { name: 'Registrar consentimento' })).toBeDisabled()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Registrar consentimento' }).click()
  await page.getByRole('button', { name: 'Iniciar tarefa' }).click()
  await expect(page.getByRole('button', { name: 'Registrar respostas' })).toBeDisabled()

  for (const [index, answer] of [2, 3, 1, 4].entries()) {
    await page.getByRole('group', { name: 'Sequência ' + (index + 1) })
      .getByRole('radio', { name: String(answer), exact: true }).check()
  }
  await page.getByRole('button', { name: 'Registrar respostas' }).click()
  await expect(page.getByText('4 de 4 respostas exatas')).toBeVisible()
  await page.reload()
  await page.getByText('4 de 4 respostas exatas').click()
  await expect(page.getByText('Observação descritiva em demonstração sintética')).toBeVisible()
  await page.getByText('Conferir a pontuação por sequência', { exact: true }).click()
  await expect(page.getByText('Resposta 2 · Esperado 2 · Exata')).toBeVisible()
  await expect(page.getByText('Sem estimativa de erro de medida.', { exact: false })).toBeVisible()

  await visit(page, 'Privacidade')
  await page.getByRole('button', { name: 'Revogar consentimento' }).click()
  await expect(page.getByText('Sem consentimento ativo.')).toBeVisible()
  const saved = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Exportar JSON' }).click()
  const download = await saved
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'))
  expect(exported.runs).toHaveLength(1)
  expect(exported.runs[0].exact_count).toBe(4)
  expect(exported.consent_events.map((entry: { action: string }) => entry.action)).toEqual(['aceito', 'revogado'])
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Excluir registros locais' }).click()
  await expect(page.getByText('Registros locais excluídos.')).toBeVisible()
  await visit(page, 'Laboratório')
  await expect(page.getByText('As execuções concluídas aparecerão aqui.')).toBeVisible()
})

test('compara baselines do DCHIM em uma série sintética', async ({ page }) => {
  test.setTimeout(65_000)
  let requested = false
  let release!: () => void
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/assets/dchim-*.js', async (route) => {
    requested = true
    await held
    await route.continue()
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Minha investigação' })).toBeVisible()
  expect(requested).toBe(false)
  try {
    await openPage(page, 'Comparação de modelos')
    await expect(page.getByRole('status').filter({ hasText: 'Carregando a comparação de modelos' })).toBeVisible()
    await expect.poll(() => requested).toBe(true)
  } finally {
    release()
  }
  await expect(page.getByRole('heading', { name: 'Comparação de modelos', level: 1 })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  await expect(page.getByRole('heading', { name: 'Série sintética' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Média gaussiana' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Contexto gaussiano' })).toBeVisible()
  const lag = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Contexto e defasagem' }) })
  await expect(lag.getByText('Log densidade média')).toBeVisible()
  await lag.getByText('Parâmetros e diagnóstico').click()
  await expect(lag.getByText('Defasagem padronizada')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Estabilidade preditiva' })).toBeVisible()
  await page.getByText('Instantes 120 a 159', { exact: false }).click()
  await expect(page.getByText(/RMSE.*Cobertura/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Consultar experimento de estados' }).click()
  await expect(page.getByText('Filtro de estados', { exact: true })).toBeVisible()
  await expect(page.getByText('Erro do estado simulado')).toBeVisible()
  await page.getByRole('button', { name: 'Consultar ajuste bayesiano' }).click()
  await expect(page.getByText('Modelo com dinâmica estimada')).toBeVisible()
  await page.getByRole('button', { name: 'Executar demonstração psicométrica' }).click()
  await expect(page.getByText('IRT de dois parâmetros e análise de itens', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('O banco sintético sem variação gerou abstenção por falta de suporte.')).toBeVisible()
  await page.getByRole('button', { name: 'Executar ensaio politômico' }).click()
  await page.getByText('Modelo de respostas graduadas (GRM) · Semente 47', { exact: true }).click()
  await expect(page.getByRole('img', { name: /Probabilidade das categorias/ })).toBeVisible()
  const viewport = page.viewportSize()!
  await page.setViewportSize({ width: 320, height: viewport.height })
  const probabilities = page.getByRole('table', { name: 'Probabilidades e informação do item em três pontos' })
  expect(await probabilities.evaluate((table) => {
    const panel = table.closest('.panel')!
    return table.scrollWidth <= table.clientWidth &&
      table.getBoundingClientRect().right <= panel.getBoundingClientRect().right
  })).toBe(true)
  await page.setViewportSize(viewport)
  await page.getByRole('button', { name: 'Consultar modelo integrado' }).click()
  await page.getByText('Sem suporte contextual', { exact: true }).click()
  await expect(page.getByText('Semente 19 · Abstenção', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
})

test('consulta as revisões temporais das anotações do Atlas', async ({ page }) => {
  await page.goto('/')
  await visit(page, 'Human Identity Atlas')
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

test('mostra a revisão vigente de UM e preserva o histórico do Atlas', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  const response = await request.get('/api/foundation')
  expect(response.ok()).toBeTruthy()
  const foundation: import('../src/api').Foundation = await response.json()
  const revisions = foundation.ontology.nodes.filter((node) => node.id === 'chc21-ga-um')
  expect(revisions.map((node: { version: number }) => node.version)).toEqual([1, 2])
  const withdrawn = { ...revisions[1], id: 'exemplo-sintetico-retirado', label: 'Revisão sintética retirada', status: 'descontinuado' }
  const coverage = { revision: 1, active_revision: false, links: 1, contrary: 0, inconclusive: 0,
    methods: ['caderno'], contexts: ['estudo'], first_observed: '2026-01-01', last_observed: '2026-01-01' }
  let label = withdrawn.label
  await page.route('**/api/foundation', (route) => route.fulfill({ json: {
    ...foundation,
    ontology: { ...foundation.ontology, nodes: [...foundation.ontology.nodes,
      { ...withdrawn, version: 1, status: 'candidato' },
      { ...withdrawn, label, version: label === withdrawn.label ? withdrawn.version : withdrawn.version + 1 }] },
  } }))
  await page.route('**/api/personal/evidence/coverage', (route) => route.fulfill({ json: [
    { ...coverage, node_id: 'chc21-ga-um', active_revision: true },
    { ...coverage, node_id: 'rdoc-agencia', active_revision: true },
    { ...coverage, node_id: withdrawn.id, active_revision: true, contrary: 1 },
    { ...coverage, node_id: 'exemplo-sintetico-ausente' },
  ] }))
  await page.goto('/')
  await visit(page, 'Human Identity Atlas')
  const query = page.getByLabel('Buscar característica ou identificador')
  const candidate = page.getByRole('combobox', { name: 'Característica', exact: true })
  const options = candidate.locator('option')
  const current = new Map<string, typeof revisions[number]>()
  for (const row of foundation.ontology.nodes) {
    if ((current.get(row.id)?.version ?? 0) < row.version) current.set(row.id, row)
  }
  const eligible = [...current.values()].filter((row) => row.status !== 'descontinuado')
  await expect(options).toHaveText(['Selecione um resultado', ...eligible.slice(0, 30).map((row) => row.label)])
  await query.fill('  RETENCAO BREVE DE PADROES SONOROS  ')
  await expect(options).toHaveText(['Selecione um resultado', revisions[1].label])
  await query.fill('CHC21-GA-UM')
  await expect(options).toHaveText(['Selecione um resultado', revisions[1].label])
  await query.fill('sem correspondência sintética')
  await expect(options).toHaveCount(1)

  await page.getByRole('button', { name: 'Ver cobertura local' }).click()
  const filter = page.getByLabel('Filtrar cobertura')
  const investigable = eligible.filter((row) => row.kind !== 'macrodominio')
  await expect(page.getByText(/vínculos na edição atual ·/)).toHaveText(
    new RegExp(`^1 (?:característica|elemento) com vínculos na edição atual · ${investigable.length - 1} lacunas de registro$`),
  )
  await query.fill('chc21-ga-um')
  await expect(page.getByText('Revisão 1 · histórica · 1 vínculo(s) · 0 discordância(s) · 0 inconclusivo(s)', {
    exact: true,
  })).toBeVisible()
  await filter.selectOption('discordancias')
  await query.fill('REVISAO SINTETICA RETIRADA')
  await expect(page.getByRole('button', { name: withdrawn.label, exact: true })).toBeDisabled()
  await expect(options).toHaveCount(1)
  await filter.selectOption('todas')
  await query.fill('EXEMPLO-SINTETICO-AUSENTE')
  await expect(page.getByRole('button', { name: 'exemplo-sintetico-ausente', exact: true })).toBeDisabled()
  await filter.selectOption('lacunas')
  await query.fill('chc21-ga-um')
  await expect(options).toHaveText(['Selecione um resultado', revisions[1].label])
  await query.fill('rdoc-agencia')
  await expect(options.filter({ hasText: 'Selecione um resultado' })).toHaveCount(1)
  await expect(candidate.locator('option[value="rdoc-agencia"]')).toHaveCount(0)
  await expect(candidate.locator('option[value="rdoc-agencia-atribuida-ao-proprio-pensamento"]')).toHaveCount(1)
  await query.fill('')
  await expect(options).toHaveText(['Selecione um resultado', ...investigable
    .filter((row) => row.id !== 'rdoc-agencia').slice(0, 30).map((row) => row.label)])

  label = 'Nomenclatura sintética atualizada'
  await page.reload()
  await page.getByRole('button', { name: 'Ver cobertura local' }).click()
  await query.fill('NOMENCLATURA SINTETICA ATUALIZADA')
  await expect(page.getByRole('button', { name: label, exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: withdrawn.label, exact: true })).toHaveCount(0)
  const catalog = page.locator('details').filter({ hasText: 'Subdomínios, construtos, facetas e nuances candidatos' })
  const summary = catalog.locator('summary')
  const catalogLinks = catalog.locator('ul a')
  await expect(catalogLinks).toHaveCount(0)
  await summary.focus()
  await expect(summary).toBeFocused()
  await summary.press('Enter')
  await expect(catalogLinks).toHaveCount(investigable.length)
  expect(await catalogLinks.evaluateAll((links) => links.map((link) => [link.textContent, link.getAttribute('href')])))
    .toEqual(investigable.map((item) => [item.label, '#atlas?caracteristica=' + encodeURIComponent(item.id)]))
  await page.getByRole('searchbox', { name: 'Buscar macrodomínios' }).fill('  ATENCAO  ')
  await expect(page.getByText('1 de 50 macrodomínios', { exact: false })).toBeVisible()
  await expect(catalogLinks).toHaveCount(investigable.length)
  await summary.focus()
  await summary.press('Space')
  await expect(catalogLinks).toHaveCount(0)
  await summary.press('Enter')
  await expect(catalogLinks).toHaveCount(investigable.length)
  await expect(catalog.getByRole('link', { name: 'Discriminação sonora geral (CHC)', exact: true })).toHaveCount(0)
  const active = catalog.getByRole('link', { name: 'Retenção breve de padrões sonoros (CHC)', exact: true })
  await expect(active).toHaveCount(1)
  await active.click()
  await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
  await expect(page.getByRole('heading', { name: 'Retenção breve de padrões sonoros (CHC)', exact: true })).toBeVisible()
  await expect(page.getByText('Revisão 2 · chc21-ga-um', { exact: true })).toBeVisible()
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

test('registra, revisa e exclui uma investigação pessoal sintética', async ({ page, request, baseURL }) => {
  const reset = await request.delete('/api/data', { headers: { Origin: baseURL! } })
  expect(reset.status()).toBe(204)
  await page.goto('/')
  await visit(page, 'Pesquisa pessoal')
  await page.getByLabel('Apelido').fill('Perfil de teste')
  const consent = page.getByRole('button', { name: 'Confirmar cadastro e consentimento' })
  await expect(consent).toBeDisabled()
  await page.getByRole('checkbox', { name: 'Aceito o registro local da pesquisa pessoal' }).check()
  await consent.click()
  await page.getByLabel('Título da sessão').fill('Avaliação planejada de teste')
  await page.getByRole('combobox', { name: 'Tipo de sessão' }).selectOption('avaliacao')
  await page.getByRole('button', { name: 'Planejar sessão' }).click()
  await expect(page.getByText('Aguarda autorização de aplicação', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Encerrar sessão' })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Atividade', exact: true }).selectOption('trajetoria')
  await page.getByRole('combobox', { name: 'Contexto', exact: true }).selectOption('estudo')
  await page.getByLabel('Meu registro').fill('Narrativa sintética para testar o diário.')
  await page.getByRole('button', { name: 'Salvar registro' }).click()
  await expect(page.getByText('1 registro local.', { exact: false })).toBeVisible()
  await page.locator('summary').filter({ hasText: 'Entrevista autobiográfica' }).click()
  await expect(page.getByText('Narrativa sintética para testar o diário.')).toBeVisible()

  await visit(page, 'Human Identity Atlas')
  await page.getByLabel('Buscar característica ou identificador').fill('rdoc-agencia')
  await page.getByRole('combobox', { name: 'Característica', exact: true }).selectOption('rdoc-agencia')
  await page.getByRole('button', { name: 'Consultar evidências locais' }).click()
  await page.getByRole('combobox', { name: 'Registro local', exact: true }).selectOption('0')
  await page.getByRole('combobox', { name: 'Interpretação declarada' }).selectOption('contraria')
  await page.getByRole('checkbox', { name: 'Autorizo este vínculo local' }).check()
  await page.getByRole('button', { name: 'Vincular registro' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Contrária na opinião do participante' })).toBeVisible()
  await page.getByRole('button', { name: 'Ver cobertura local' }).click()
  await expect(page.getByText('1 vínculo(s) · 1 discordância(s)', { exact: false })).toBeVisible()
  await page.getByText('Planejar pelo dossiê', { exact: true }).click()
  await page.getByRole('button', { name: 'Propor etapa' }).click()
  await expect(page.getByText('Vínculos contrários 1 · Vínculos inconclusivos 0.', { exact: false })).toBeVisible()
  await expect(page.getByText('Há registros contrários ou inconclusivos', { exact: false })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: /^Autorreflexão.*1 registro de caderno$/ })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: /^Experimento.*0 registros de caderno$/ })).toBeVisible()
  await visit(page, 'Pesquisa pessoal')

  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Revogar pesquisa pessoal' }).click()
  await expect(page.getByRole('heading', { name: 'Renovar consentimento' })).toBeVisible()
  const waitForDownload = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Exportar dados locais' }).click()
  const download = await waitForDownload
  const data = JSON.parse(await readFile(await download.path(), 'utf8'))
  expect(data.personal_research.entries).toHaveLength(1)
  expect(data.evidence_links).toHaveLength(1)
  expect(data.personal_research.sessions[0].status).toBe('aguarda_autorizacao')
  expect(data.personal_research.profile.active).toBe(false)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Excluir pesquisa pessoal' }).click()
  await expect(page.getByRole('heading', { name: 'Cadastro local' })).toBeVisible()
})

test('propõe e permite interromper uma etapa sem inferir características', async ({ page, request, baseURL }) => {
  expect((await request.delete('/api/data', { headers: { Origin: baseURL! } })).status()).toBe(204)
  await page.goto('/')
  await visit(page, 'Pesquisa pessoal')
  await page.getByLabel('Apelido').fill('Planejamento sintético')
  await page.getByRole('checkbox', { name: 'Aceito o registro local da pesquisa pessoal' }).check()
  await page.getByRole('button', { name: 'Confirmar cadastro e consentimento' }).click()
  await page.getByText('Planejamento individual pelo histórico', { exact: true }).click()
  await page.getByLabel('Prioridade declarada').selectOption('experimento')
  await page.getByRole('button', { name: 'Propor etapa' }).click()
  await expect(page.getByText('Proposta · Experimento', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Recusar proposta' }).click()
  await expect(page.getByText('Proposta recusada.')).toBeVisible()
  await page.getByRole('button', { name: 'Propor etapa' }).click()
  await page.getByRole('button', { name: 'Preparar sessão' }).click()
  await expect(page.getByLabel('Tipo de sessão')).toHaveValue('experimento')
  await page.getByLabel('Título da sessão').fill('Experimento sintético')
  await page.getByRole('button', { name: 'Planejar sessão' }).click()
  await page.getByRole('button', { name: 'Interromper sessão' }).click()
  await expect(page.getByRole('button', { name: 'Interromper sessão' })).toHaveCount(0)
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
