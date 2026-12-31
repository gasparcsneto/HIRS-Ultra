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


test('mantém Atlas, catálogo e Academy acessíveis em telas estreitas com textos longos', async ({ page }) => {
  await page.goto('/')
  await visit(page, 'Human Identity Atlas')
  const buscar = page.getByRole('searchbox', { name: 'Buscar macrodomínios' })
  const text = 'Característica de investigação longitudinal em contextos alternados '.repeat(5).trim()
  await buscar.fill(text)
  await verifyWidths(page, async () => { await expect(buscar).toHaveValue(text) })
  await visit(page, 'Registro de instrumentos')
  await verifyWidths(page, async () => {
    await expect(page.getByRole('heading', { name: 'Índice de Bem-Estar da OMS (WHO-5)' })).toBeVisible()
  })
  await visit(page, 'HIRS Academy')
  await verifyWidths(page, async () => {
    await expect(page.getByRole('heading', { level: 1, name: 'HIRS Academy' })).toBeVisible()
  })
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
