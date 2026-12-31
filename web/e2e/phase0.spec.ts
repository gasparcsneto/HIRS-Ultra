import { readFile } from 'node:fs/promises'
import { expect, test as anonymous, type Locator, type Page } from '@playwright/test'

const test = anonymous.extend({
  request: async ({ page }, use) => { await use(page.request) },
})

test.beforeEach(async ({ request, baseURL }) => {
  const response = await request.post('/api/auth/login', {
    headers: { Origin: baseURL! }, data: { secret: process.env.HIRS_E2E_ACCESS },
  })
  expect(response.status()).toBe(204)
})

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

async function openPage(page: Page, link: string) {
  const mobile = page.getByRole('navigation', { name: 'Navegação móvel' })
  const desktop = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(mobile.or(desktop)).toBeVisible()
  if (await mobile.isVisible()) {
    const labels: Record<string, string> = {
      'Visão geral': 'Início', 'Avaliações modulares': 'Investigar',
      'Human Identity Atlas': 'Atlas', 'Histórico e acompanhamento': 'Histórico',
    }
    if (labels[link]) {
      await mobile.getByRole('link', { name: labels[link], exact: true }).click()
      return
    }
    await mobile.getByRole('button', { name: 'Mais', exact: true }).click()
    await page.getByRole('dialog', { name: 'Mais áreas' }).getByRole('link', { name: link, exact: true }).click()
    return
  }
  await desktop.getByRole('link', { name: link, exact: true }).click()
}

async function visit(page: Page, link: string) {
  await openPage(page, link)
  await expect(page.getByRole('heading', { level: 1, name: link })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
}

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

async function verifyWidths(page: Page, check: () => Promise<void>) {
  const viewport = page.viewportSize()!
  for (const font of ['', 'DejaVu Sans, sans-serif']) {
    await page.evaluate((family) => {
      document.documentElement.style.fontFamily = family
      document.documentElement.style.setProperty('--serif', family)
    }, font)
    for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: viewport.height })
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth -
        document.documentElement.clientWidth), { message: `a página deve caber em ${width} px com ${font || 'a fonte padrão'}` }).toBeLessThanOrEqual(0)
      const exit = await page.getByRole('button', { name: 'Sair', exact: true }).boundingBox()
      expect(exit).not.toBeNull()
      expect(exit!.x + exit!.width).toBeLessThanOrEqual(width + 0.5)
      await check()
    }
  }
  await page.evaluate(() => {
    document.documentElement.style.removeProperty('font-family')
    document.documentElement.style.removeProperty('--serif')
  })
  await page.setViewportSize(viewport)
}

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

async function openSavedMemoryWithControlledClock(page: Page) {
  const resumed = await page.context().newPage()
  const now = Date.now()
  await resumed.clock.install({ time: now - 60_000 })
  await resumed.goto(page.url())
  // Let the deferred view finish rendering before freezing stimulus timers.
  await expect(resumed.getByRole('button', { name: 'Iniciar tentativa', exact: true })).toBeVisible()
  await resumed.clock.pauseAt(now)
  return resumed
}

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

test('mantém o contorno e a malha à mesma escala e retoma em largura de 320 px', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=chc21-gv&protocolo=contorno_embutido&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Encontrar um contorno em uma malha/ }).click()
  const task = page.getByRole('group', { name: 'Busca de contorno' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  const contour = task.getByRole('img', { name: 'Contorno de referência' })
  const board = task.getByRole('img', { name: 'Malha de busca' })
  await expect(contour).toBeVisible()
  await expect(board).toBeVisible()
  await expect(contour.locator('span')).toHaveCount(5)
  await expect(board.locator('span')).toHaveCount(18)
  expect((await contour.boundingBox())?.width).toBe((await board.boundingBox())?.width)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await task.getByRole('button', { name: 'Não está na malha', exact: true }).click()
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/1 de 16 tentativas/)).toBeVisible()
  await expect(task.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('mostra as operações na ordem e as duas grades na mesma escala a 320 px', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=chc21-gv&protocolo=transformacao_visual&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Julgar o resultado de duas transformações/ }).click()
  const task = page.getByRole('group', { name: 'Transformação da grade' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  await expect(task.locator('ol li')).toHaveText([
    'Gire a grade 90 graus no sentido horário.',
    'Troque esquerda e direita dentro de cada linha, como num espelho vertical.',
  ])
  const initial = task.getByRole('img', { name: 'Grade inicial' })
  const proposal = task.getByRole('img', { name: 'Grade proposta' })
  await expect(initial.locator('span')).toHaveCount(25)
  await expect(proposal.locator('span')).toHaveCount(25)
  await expect(initial).toBeVisible()
  await expect(proposal).toBeVisible()
  expect((await initial.boundingBox())?.width).toBe((await proposal.boundingBox())?.width)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await task.getByRole('button', { name: 'Não corresponde', exact: true }).click()
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/1 de 16 tentativas/)).toBeVisible()
  await expect(task.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('mostra cruzamentos sem junção e alterna a origem do trajeto a 320 px', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=chc21-gv&protocolo=rastreamento_espacial&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Seguir um trajeto entre linhas/ }).click()
  const task = page.getByRole('group', { name: 'Rastreamento de trajetos' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  const board = task.getByRole('img', { name: 'Malha de quatro trajetos com início e finais A e B' })
  await expect(board).toBeVisible()
  await expect(board.locator('text')).toHaveText(['Início', 'A', 'B'])
  await expect(board.locator('circle')).toHaveAttribute('cx', '36')
  await expect(board.locator('line')).toHaveCount(40)
  await expect(board.locator('line[data-route-gap]')).toHaveCount(16)
  const bounds = await board.boundingBox()
  expect(bounds?.width).toBeGreaterThan(200)
  expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(320)
  const checkLabels = async () => {
    const labels = await board.locator('text').evaluateAll((elements) => elements.map((label) => {
      const text = label.getBoundingClientRect()
      const chart = label.closest('svg')!.getBoundingClientRect()
      return { name: label.textContent ?? '', height: text.height, margin: Math.min(text.left - chart.left, chart.right - text.right) }
    }))
    expect(labels).toHaveLength(3)
    for (const label of labels) {
      expect(label.height, label.name).toBeGreaterThan(9)
      expect(label.margin, label.name).toBeGreaterThanOrEqual(0)
    }
  }
  await checkLabels()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await task.getByRole('button', { name: 'Final B', exact: true }).click()
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  await start.click()
  await expect(board.locator('circle')).toHaveAttribute('cx', '244')
  await checkLabels()
  await task.getByRole('button', { name: 'Final A', exact: true }).click()
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/2 de 16 tentativas/)).toBeVisible()
  await expect(task.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('confirma a escolha proporcional antes do procedimento opcional a 320 px', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=chc21-gf&protocolo=proporcoes_cartoes&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Comparar proporções de cartões marcados/ }).click()
  const task = page.getByRole('group', { name: 'Comparar proporções de cartões marcados' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  const table = task.getByRole('table', { name: 'Cartões marcados e no total' })
  await expect(table.getByRole('rowheader')).toHaveText(['Referência', 'Proposta A', 'Proposta B'])
  await expect(table.getByRole('row').nth(1).getByRole('cell')).toHaveText(['10', '22'])
  await expect(task.getByText('Registrar procedimento (opcional)', { exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await task.getByRole('button', { name: 'Proposta A', exact: true }).click()
  await expect(task.getByRole('button', { name: 'Proposta B', exact: true })).toHaveCount(0)
  await task.getByText('Registrar procedimento (opcional)', { exact: true }).click()
  await task.getByLabel('Como comparou os lotes?').selectOption('produtos')
  await task.getByLabel('Marcados da proposta × total da referência').fill('330')
  await task.getByLabel('Marcados da referência × total da proposta').fill('330')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  await start.click()
  await task.getByRole('button', { name: 'Proposta B', exact: true }).click()
  await task.getByRole('button', { name: 'Interromper tentativa' }).click()
  await expect(task.getByText(/2 de 16 tentativas registradas.*1 interrupção/)).toBeVisible()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/2 de 16 tentativas registradas.*1 interrupção/)).toBeVisible()
})

test('distingue informação insuficiente e recusa em um cenário a 320 px', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=rdoc21-processos-outros&protocolo=acesso_informacao_personagem&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Considerar a informação disponível para uma personagem/ }).click()
  const task = page.getByRole('group', { name: 'Informação disponível para uma personagem' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  await expect(task.getByText(/Aviso inicial/)).toBeVisible()
  await expect(task.getByRole('button', { name: 'Quiosque do pátio', exact: true })).toBeVisible()
  await expect(task.getByRole('button', { name: 'Balcão da janela', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  const insufficient = task.getByRole('button', { name: 'O cenário não permite determinar', exact: true })
  await insufficient.click()
  await expect(insufficient).toHaveCount(0)
  await task.getByLabel('Justificativa opcional').selectOption('acesso_indeterminado')
  await task.getByRole('button', { name: 'Média', exact: true }).click()
  await start.click()
  await task.getByRole('button', { name: 'Prefiro não responder', exact: true }).click()
  await expect(task.getByText(/2 de 18 tentativas/)).toBeVisible()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/2 de 18 tentativas/)).toBeVisible()
})

test('registra classificação e ação adiada em eventos separados a 320 px', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=einstein-prospectiva-evento&protocolo=classificacao_com_acao_adiada&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Classificar cartões e realizar uma ação combinada/ }).click()
  const task = page.getByRole('group', { name: 'Classificar cartões com contornos' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  const mark = task.getByRole('button', { name: 'Marcar cartão' })
  const dashed = task.getByRole('button', { name: 'Tracejada', exact: true })
  const acknowledge = task.getByLabel('Li a regra desta atividade.')
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByLabel(/Autorizo guardar no laboratório cifrado/).check()
  await expect(start).toBeDisabled()
  await acknowledge.check()
  await start.click()
  await expect(task.getByRole('img', { name: 'Quadrado, moldura tracejada' })).toBeVisible()
  await mark.click()
  await dashed.click()
  await expect(mark).toBeDisabled()
  await expect(task.getByRole('img', { name: 'Quadrado, moldura tracejada' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await expect(task.getByText(/1 de 12 tentativas/)).toBeVisible({ timeout: 7000 })
  await expect(acknowledge).toHaveCount(0)
  await start.click()
  await dashed.click()
  await mark.click()
  await task.getByRole('button', { name: 'Pular cartão' }).click()
  await expect(task.getByText(/2 de 12 tentativas/)).toBeVisible()
  await start.click()
  await expect(task.getByRole('img', { name: 'Losango, moldura contínua' })).toBeVisible()
  await mark.click()
  await task.getByRole('button', { name: 'Interromper tentativa' }).click()
  await expect(task.getByText(/3 de 12 tentativas.*1 interrupção/)).toBeVisible()
  const save = page.waitForRequest((request) => request.method() === 'POST' && request.postData()?.includes('salvar_experimento') === true)
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  const saved = (await save).postDataJSON().observation.block.trials
  expect(saved[0].prospective_window.end).toBe('completa')
  expect(saved[0].prospective_window.action.at_ms).toBeLessThanOrEqual(saved[0].response_ms)
  expect(saved[1].prospective_window.end).toBe('pulada')
  expect(saved[1].prospective_window.action.at_ms).toBeGreaterThanOrEqual(saved[1].response_ms)
  expect(saved[2].prospective_window.end).toBe('interrompida')
  expect(saved[2].prospective_window.action).not.toBeNull()
  expect(saved[2].response).toBeNull()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/3 de 12 tentativas.*1 interrupção/)).toBeVisible()
  await expect(acknowledge).toHaveCount(0)
})

test('mantém uma escala para segmentos com ou sem marcas periféricas a 320 px', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=chc21-gv&protocolo=comparacao_segmentos_em_contexto&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Comparar comprimentos com e sem contexto visual/ }).click()
  const task = page.getByRole('group', { name: 'Comparar segmentos em quadros visuais' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  const board = task.getByRole('img', { name: 'Segmentos horizontais A e B' })
  const geometry = () => board.locator('line').evaluateAll((lines) => lines.map((element) => {
    const line = element as SVGLineElement
    const matrix = line.getScreenCTM()!
    return { length: line.x2.baseVal.value - line.x1.baseVal.value, scale: matrix.a }
  }))
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  await expect(board).toBeVisible()
  await expect(board.locator('rect')).toHaveCount(0)
  const neutral = await geometry()
  expect(neutral.map((line) => line.length)).toEqual([56, 64])
  expect(neutral[0].scale).toBeCloseTo(neutral[1].scale, 5)
  await task.getByRole('button', { name: 'A é mais curto', exact: true }).click()
  await start.click()
  await expect(board.locator('rect')).toHaveCount(8)
  const contextual = await geometry()
  expect(contextual.map((line) => line.length)).toEqual([54, 54])
  expect(contextual[0].scale).toBeCloseTo(contextual[1].scale, 5)
  expect(contextual[0].scale).toBeCloseTo(neutral[0].scale, 2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await task.getByRole('button', { name: 'Não consigo determinar', exact: true }).click()
  await start.click()
  await task.getByRole('button', { name: 'Prefiro não responder', exact: true }).click()
  const save = page.waitForRequest((request) => request.method() === 'POST' && request.postData()?.includes('salvar_experimento') === true)
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  const trials = (await save).postDataJSON().observation.block.trials
  expect(trials[0].object_choice).toBe(1)
  expect(trials[1].length_disposition).toBe('indeterminacao')
  expect(trials[2].length_disposition).toBe('recusa')
  expect(trials[1].response_ms).toBeNull()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/3 de 12 tentativas/)).toBeVisible()
})

test('revela a regra depois da sequência espacial e conserva seleções parciais a 320 px', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=chc21-gwm&protocolo=reordenacao_espacial&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Reordenar posições após uma instrução/ }).click()
  const task = page.getByRole('group', { name: 'Reordenação de posições' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  const direct = task.getByText('Na ordem em que apareceram.', { exact: true })
  const inverse = task.getByText('Da última para a primeira.', { exact: true })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  const capture = await task.evaluateHandle((element) => {
    const phases: string[] = []
    const observer = new MutationObserver(() => {
      const grid = element.querySelector('.cognitive-grid')
      const instruction = grid?.previousElementSibling?.textContent?.trim()
      if (!instruction) return
      const position = grid?.querySelector('[aria-label^="Posição apresentada "]')?.getAttribute('aria-label')
      const phase = position ? `${instruction} ${position}` : instruction
      if (phases.at(-1) !== phase) phases.push(phase)
    })
    observer.observe(element, { childList: true, subtree: true, attributes: true, characterData: true })
    return { phases, observer }
  })
  await start.click()
  await expect(direct).toBeVisible()
  const phases = await capture.evaluate(({ phases, observer }) => {
    observer.disconnect()
    return phases
  })
  await capture.dispose()
  expect(phases).toEqual([
    'Observe as posições. Posição apresentada 1',
    'Observe as posições. Posição apresentada 6',
    'Observe as posições. Posição apresentada 5',
    'Aguarde a regra.',
    'Na ordem em que apareceram.',
  ])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await task.getByRole('button', { name: 'Posição 1', exact: true }).click()
  await expect(task.getByRole('button', { name: 'Posição 1', exact: true })).toBeDisabled()
  await task.getByRole('button', { name: 'Posição 6', exact: true }).click()
  await task.getByRole('button', { name: 'Posição 5', exact: true }).click()
  await start.click()
  await expect(task.locator('[aria-label="Posição apresentada 9"]')).toBeVisible()
  await expect(inverse).toHaveCount(0)
  await expect(inverse).toBeVisible()
  await task.getByRole('button', { name: 'Posição 7', exact: true }).click()
  await task.getByRole('button', { name: 'Prefiro não responder', exact: true }).click()
  await start.click()
  await expect(task.locator('[aria-label="Posição apresentada 6"]')).toBeVisible()
  await task.getByRole('button', { name: 'Interromper tentativa', exact: true }).click()
  const save = page.waitForRequest((request) => request.method() === 'POST' && request.postData()?.includes('salvar_experimento') === true)
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  const trials = (await save).postDataJSON().observation.block.trials
  expect(trials[0].choice).toEqual([0, 5, 4])
  expect(trials[0].end).toBe('completa')
  expect(trials[1].choice).toEqual([6])
  expect(trials[1].end).toBe('recusa')
  expect(trials[2].recall_ms).toBeNull()
  expect(trials[2].end).toBe('interrompida')
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/3 de 12 tentativas.*1 interrupção/)).toBeVisible()
})

test('a previsão guarda a escolha antes de exibir o retorno da caixa', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#avaliacoes-modulares?escopo=aprendizagem-retorno-sequencial&protocolo=previsao_com_retorno&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('4')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Prever o resultado de duas caixas/ }).click()
  const task = page.getByRole('group', { name: 'Prever figuras com retorno' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await task.getByRole('checkbox').check()
  await task.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await expect(task.getByText('Caixa A', { exact: true })).toBeVisible()
  await expect(task.getByText('Na tentativa anterior', { exact: false })).toHaveCount(0)
  await task.getByRole('button', { name: 'Quadrado', exact: true }).click()
  await expect(task.getByText('Na tentativa anterior', { exact: false })).toHaveCount(0)
  await task.getByRole('button', { name: 'Alta', exact: true }).click()
  await expect(task.getByText('Na tentativa anterior apareceu um círculo.')).toBeVisible()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await page.reload()
  await expect(task.getByText(/1 de 16 tentativas/)).toBeVisible()
  await expect(task.getByText('Na tentativa anterior apareceu um círculo.')).toBeVisible()
})

test('um julgamento condicional guarda resposta e condição em 320 px', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=wason-condicional&protocolo=contraexemplo_condicional&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Julgar contraexemplos em regras fictícias/ }).click()
  const task = page.getByRole('group', { name: 'Julgue cada caso com base na regra e nos dois fatos exibidos.' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await task.getByRole('checkbox').check()
  await task.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await expect(task.getByText(/Esta pasta não tem selo de revisão/)).toBeVisible()
  const widths = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, viewport: innerWidth }))
  expect(widths.page).toBeLessThanOrEqual(widths.viewport)
  await task.getByRole('button', { name: 'Não contradiz', exact: true }).click()
  await task.getByRole('button', { name: 'Alta', exact: true }).click()
  await task.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await expect(task.getByText(/Este cartão tem marca de verificação e não está na caixa laranja/)).toBeVisible()
  await task.getByRole('button', { name: 'Contradiz', exact: true }).click()
  await task.getByRole('button', { name: 'Prefiro pular' }).click()
  const save = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/api/personal/hmaa/operate')
    && request.postDataJSON().action === 'salvar_experimento')
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  const block = (await save).postDataJSON().observation.block
  expect(block.kind).toBe('contraexemplo_condicional')
  expect(block.trials).toHaveLength(2)
  expect(block.trials[0]).toMatchObject({ signal_present: false, response: false, confidence: 3 })
  expect(block.trials[1]).toMatchObject({ signal_present: true, response: true, confidence: null })
  expect(block.trials[0].response_ms).toBeGreaterThan(block.trials[0].onset_ms)
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/2 de 8 tentativas/)).toBeVisible()
  const persisted = await request.get('/api/personal/hmaa?scope=wason-condicional')
  expect(persisted.status()).toBe(200)
  const assessment = await persisted.json()
  expect(JSON.parse(assessment.running.draft.answers.observacao_experimental).block).toEqual(block)
})

test('pistas de direção conservam o formato e a escolha no rascunho', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', { headers, data: {
    alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0',
  } })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=rdoc-processos-sociais&protocolo=direcao_olhar_esquematico&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Indicar o lado sugerido por uma pista visual/ }).click()
  const task = page.getByRole('group', { name: 'Escolha o lado indicado na sua tela.', exact: false })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  const consent = task.getByRole('checkbox')
  await expect(consent).toHaveAccessibleDescription(/declaração de confiança é facultativa/)
  await expect(consent).toHaveAccessibleDescription(/método de entrada quando disponível e interrupções/)
  await consent.check()
  await task.getByRole('button', { name: 'Iniciar tentativa' }).click()
  const cue = task.getByRole('img', { name: 'Pista visual de direção' })
  await expect(cue).toHaveAttribute('data-cue', 'olhar')
  await expect(cue).toHaveAttribute('data-side', 'esquerda')
  await expect(cue.locator('.direction-eye')).toHaveCount(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await task.getByRole('button', { name: 'À esquerda', exact: true }).click()
  await task.getByRole('button', { name: 'Prefiro pular' }).click()
  await task.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await expect(cue).toHaveAttribute('data-cue', 'marcador')
  await expect(cue).toHaveAttribute('data-side', 'direita')
  await expect(cue.getByText('→', { exact: true })).toBeVisible()
  await task.getByRole('button', { name: 'À direita', exact: true }).click()
  await task.getByRole('button', { name: 'Prefiro pular' }).click()
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/2 de 8 tentativas/)).toBeVisible()
  const stored = await request.get('/api/personal/hmaa?scope=rdoc-processos-sociais')
  expect(stored.status()).toBe(200)
  const assessment = await stored.json()
  const block = JSON.parse(assessment.running.draft.answers.observacao_experimental).block
  expect(block.kind).toBe('direcao_olhar_esquematico')
  expect(block.trials).toHaveLength(2)
  expect(block.trials[0]).toMatchObject({ signal_present: false, response: false, confidence: null })
  expect(block.trials[1]).toMatchObject({ signal_present: true, response: true, confidence: null })
})

test('separa registro e explicação e retoma a tarefa em 320 px', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=schraw-moshman-formas-teoria&protocolo=classificacao_dado_e_explicacao&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Distinguir um registro de uma explicação proposta/ }).click()
  const task = page.getByRole('group', { name: /Registro descreve algo anotado na situação/ })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await task.getByRole('checkbox').check()
  await task.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await expect(task.getByText(/o resumo inicial tinha três tópicos/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await task.getByRole('button', { name: 'Registro da situação', exact: true }).click()
  await task.getByRole('button', { name: 'Alta', exact: true }).click()
  await task.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await expect(task.getByText(/os nomes parecidos competirem entre si/)).toBeVisible()
  await task.getByRole('button', { name: 'Explicação proposta', exact: true }).click()
  await task.getByRole('button', { name: 'Prefiro pular' }).click()
  const save = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/api/personal/hmaa/operate')
    && request.postDataJSON().action === 'salvar_experimento')
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  const block = (await save).postDataJSON().observation.block
  expect(block.kind).toBe('classificacao_dado_e_explicacao')
  expect(block.trials).toHaveLength(2)
  expect(block.trials[0]).toMatchObject({ response: false, confidence: 3 })
  expect(block.trials[1]).toMatchObject({ response: true, confidence: null })
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/2 de 8 tentativas/)).toBeVisible()
})

for (const design of [
  {
    id: 'comparar_padroes_pareados',
    scope: 'chc21-gs',
    title: 'Comparar dois padrões visuais apresentados juntos',
    legend: 'Compare os dois padrões ao mesmo tempo.',
    option: 'Iguais',
  },
  {
    id: 'detectar_alvo_com_distrator',
    scope: 'chc21-gwm',
    title: 'Identificar um alvo com e sem um elemento irrelevante',
    legend: 'Indique se encontrou o triângulo.',
    option: 'Triângulo presente',
  },
]) {
  test(`apresenta e retoma o contraste visual ${design.id} em 320 px`, async ({ page, request, baseURL }) => {
    const headers = { Origin: baseURL! }
    expect((await request.delete('/api/data', { headers })).status()).toBe(204)
    expect((await request.post('/api/personal/profile', {
      headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
    })).status()).toBe(204)
    await page.setViewportSize({ width: 320, height: 740 })
    const path = new URLSearchParams({ escopo: design.scope, protocolo: design.id, preparar: '1' })
    await page.goto('/#avaliacoes-modulares?' + path)
    await page.getByLabel('Perfil de profundidade').selectOption('3')
    await page.getByLabel('Tempo diário em minutos').fill('60')
    await page.getByRole('button', { name: /Salvar configuração/ }).click()
    await page.getByRole('button', { name: `Iniciar ${design.title} em `, exact: false }).click()
    const task = page.getByRole('group', { name: design.legend, exact: true })
    await task.getByLabel('Contexto da tarefa').selectOption('estudo')
    await task.getByRole('checkbox').check()
    await task.getByRole('button', { name: 'Iniciar tentativa' }).click()
    if (design.id === 'comparar_padroes_pareados') {
      await expect(task.getByRole('group', { name: 'Dois padrões simultâneos' }).locator('p')).toHaveText(['○ △ □', '○ △ □'])
    } else {
      await expect(task.getByRole('img', { name: 'Conjunto para busca visual' }).locator('span')).toHaveText(['△', '○', '○', '○', '○', '○'])
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    await task.getByRole('button', { name: design.option, exact: true }).click()
    await task.getByRole('button', { name: 'Prefiro pular' }).click()
    const saving = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/api/personal/hmaa/operate')
      && request.postDataJSON().action === 'salvar_experimento')
    await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
    const block = (await saving).postDataJSON().observation.block
    expect(block.kind).toBe(design.id)
    expect(block.trials).toHaveLength(1)
    expect(block.trials[0]).toMatchObject({ response: true, confidence: null })
    await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
    await page.reload()
    await expect(task.getByText(/1 de 8 tentativas/)).toBeVisible()
  })
}

test('a primeira série de detecção guarda tentativa e mantém o total na retomada', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=rdoc21-atencao&protocolo=detectar_alvo_em_duas_series&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Detectar um alvo em duas séries curtas/ }).click()
  const task = page.getByRole('group', { name: 'Detecção de alvo em duas séries curtas', exact: true })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await task.getByRole('checkbox').check()
  await task.getByRole('button', { name: 'Iniciar tentativa' }).click()
  await expect(task.getByText('Primeira série', { exact: true })).toBeVisible()
  await expect(task.getByText('○', { exact: true })).toBeVisible()
  await task.getByRole('button', { name: 'Alvo presente', exact: true }).click()
  await task.getByRole('button', { name: 'Prefiro pular' }).click()
  const saving = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/api/personal/hmaa/operate')
    && request.postDataJSON().action === 'salvar_experimento')
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  const block = (await saving).postDataJSON().observation.block
  expect(block.kind).toBe('detectar_alvo_em_duas_series')
  expect(block.trials).toHaveLength(1)
  expect(block.trials[0]).toMatchObject({ signal_present: true, response: true, confidence: null })
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/1 de 16 tentativas/)).toBeVisible()
})

test('reconhecimento com duas exposições separa intervalos e retoma o rascunho', async ({ page, request, baseURL }) => {
  const { reconhecer_arranjo_apos_exposicoes: fixture } = JSON.parse(await readFile(
    new URL('../../catalog/hmaa-binary-stimuli.json', import.meta.url), 'utf8'))
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=rdoc20-memoria-declarativa&protocolo=reconhecer_arranjo_apos_exposicoes&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Reconhecer arranjos após exposições breves/ }).click()
  const task = page.getByRole('group', { name: fixture.legend, exact: true })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  const preview = task.locator('.cognitive-cue[role=status]')
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  for (const trial of fixture.trials.slice(0, 2)) {
    await start.click()
    for (const screen of trial.preview) await expect(preview).toHaveText(screen)
    await expect(task.locator('.cognitive-cue:not([role=status])')).toHaveText(trial.display)
    await task.getByRole('button', { name: trial.expected ? 'Apareceu' : 'Não apareceu', exact: true }).click()
    await task.getByRole('button', { name: 'Prefiro pular' }).click()
  }
  const saving = page.waitForRequest((call) => call.method() === 'POST' && call.url().endsWith('/api/personal/hmaa/operate')
    && call.postDataJSON().action === 'salvar_experimento')
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  const block = (await saving).postDataJSON().observation.block
  expect(block.kind).toBe('reconhecer_arranjo_apos_exposicoes')
  expect(block.trials.map((trial: { response: boolean }) => trial.response)).toEqual([true, false])
  for (const trial of block.trials) {
    expect(trial.preview_ms).toBeGreaterThanOrEqual(2600)
    expect(trial.onset_ms - trial.preview_ms).toBeGreaterThanOrEqual(700)
  }
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await page.reload()
  await expect(task.getByText(/2 de 8 tentativas/)).toBeVisible()
  await page.getByRole('button', { name: 'Retomar investigação' }).click()
  await expect(task.getByRole('button', { name: 'Concluir experimento salvo' })).toBeDisabled()
})

test('localização visual conserva duas linhas e salva a escolha em tela estreita', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=rdoc-percepcao-modalidades&protocolo=localizar_alvo_em_duas_linhas&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Localizar um triângulo em duas linhas/ }).click()
  const task = page.getByRole('group', { name: 'Localização original em duas linhas', exact: true })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  const lines = task.getByRole('group', { name: 'Linhas de localização' }).locator('.cognitive-cue')
  await expect(lines).toHaveText(['△ ○', '◇ □'])
  const boxes = await lines.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().toJSON()))
  expect(boxes[0].bottom).toBeLessThanOrEqual(boxes[1].top)
  expect(boxes.every((box) => box.left >= 0 && box.right <= 320)).toBe(true)
  await task.getByRole('button', { name: 'Linha de cima', exact: true }).click()
  await task.getByRole('button', { name: 'Prefiro pular' }).click()
  const saving = page.waitForRequest((call) => call.method() === 'POST' && call.url().endsWith('/api/personal/hmaa/operate')
    && call.postDataJSON().action === 'salvar_experimento')
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  const block = (await saving).postDataJSON().observation.block
  expect(block.kind).toBe('localizar_alvo_em_duas_linhas')
  expect(block.trials).toHaveLength(1)
  expect(block.trials[0]).toMatchObject({ signal_present: true, response: true, confidence: null })
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/1 de 8 tentativas/)).toBeVisible()
})

for (const audio of [
  { protocol: 'classificar_contorno_sonoro', title: 'Comparar a altura de dois tons',
    legend: 'Classificação original de dois tons', answer: 'Mais agudo', expected: true },
  { protocol: 'comparar_se_a_altura_sonora_mudou', title: 'Distinguir tons de altura igual ou diferente',
    legend: 'Comparação original de igualdade de altura', answer: 'Mesma altura', expected: false },
  { protocol: 'comparar_direcao_com_final_pareado', title: 'Comparar se o segundo tom subiu ou desceu',
    legend: 'Direção de altura com tons finais pareados', answer: 'Mais agudo', expected: true, trials: 16 },
]) {
  test(`comparação sonora ${audio.protocol} mantém rascunho e interrupção`, async ({ page, request, baseURL }) => {
    test.setTimeout(60_000)
    const headers = { Origin: baseURL! }
    expect((await request.delete('/api/data', { headers })).status()).toBe(204)
    expect((await request.post('/api/personal/profile', {
      headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
    })).status()).toBe(204)
    await page.setViewportSize({ width: 320, height: 740 })
    await page.goto(`/#avaliacoes-modulares?escopo=rdoc-percepcao-modalidades&protocolo=${audio.protocol}&preparar=1`)
    await page.getByLabel('Perfil de profundidade').selectOption('3')
    await page.getByLabel('Tempo diário em minutos').fill('60')
    await page.getByRole('button', { name: /Salvar configuração/ }).click()
    await page.getByRole('button', { name: `Iniciar ${audio.title}` }).click()
    const task = page.getByRole('group', { name: audio.legend, exact: true })
    const start = task.getByRole('button', { name: 'Iniciar tentativa' })
    const answer = task.getByRole('button', { name: audio.answer, exact: true })
    await task.getByLabel('Contexto da tarefa').selectOption('estudo')
    await expect(start).toBeDisabled()
    await task.getByRole('checkbox').check()
    await start.click()
    await expect(answer).not.toBeVisible()
    // Sob carga, o navegador pode marcar a temporização dos tons fora da faixa e interromper a tentativa;
    // nesse caso a tentativa é reiniciada (até 8 vezes) antes de responder.
    for (let attempt = 0; ; attempt++) {
      try {
        await answer.waitFor({ state: 'visible', timeout: 8000 })
        break
      } catch (error) {
        const status = await task.getByRole('status').innerText()
        if (attempt >= 7 || !status.includes('saiu da faixa desta tarefa')) throw error
        await start.click()
        await expect(answer).not.toBeVisible()
      }
    }
    await answer.click()
    await task.getByRole('button', { name: 'Prefiro pular' }).click()
    const saving = page.waitForRequest((call) => call.method() === 'POST' && call.url().endsWith('/api/personal/hmaa/operate')
      && call.postDataJSON().action === 'salvar_experimento')
    await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
    const block = (await saving).postDataJSON().observation.block
    expect(block.kind).toBe(audio.protocol)
    expect(block.trials).toHaveLength(1)
    const trial = block.trials[0]
    expect(trial).toMatchObject({ signal_present: audio.expected, response: audio.expected, confidence: null })
    expect(trial.preview_ms).toBeGreaterThanOrEqual(600)
    expect(trial.onset_ms - trial.preview_ms).toBeGreaterThanOrEqual(500)
    await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
    await page.evaluate(() => {
      Object.defineProperty(window, 'AudioContext', {
        configurable: true,
        value: class UnavailableAudioContext {
          constructor() { throw new Error('Áudio sintético indisponível') }
        },
      })
    })
    await start.click()
    await expect(task.getByRole('status')).toContainText('Áudio indisponível para esta tentativa.')
    const savedTrials = `1 de ${audio.trials ?? 8} tentativas`
    await expect(task.getByText(`${savedTrials} registradas`, { exact: false })).toBeVisible()
    await page.reload()
    await expect(task.getByText(savedTrials, { exact: false })).toBeVisible()
  })
}

test('previsão em três trechos revela o resultado depois da escolha', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=rdoc-valencia-positiva&protocolo=prever_simbolos_em_tres_trechos&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Prever símbolos ao longo de três trechos/ }).click()
  const task = page.getByRole('group', { name: 'Previsão original em três trechos' })
  const feedback = task.getByText('Na tentativa anterior apareceu um círculo.', { exact: true })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  await task.getByLabel('Contexto da tarefa').selectOption('estudo')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  await expect(feedback).toHaveCount(0)
  await task.getByRole('button', { name: 'Quadrado', exact: true }).click()
  await task.getByRole('button', { name: 'Prefiro pular' }).click()
  await expect(feedback).toBeVisible()
  const saving = page.waitForRequest((call) => call.method() === 'POST' && call.url().endsWith('/api/personal/hmaa/operate')
    && call.postDataJSON().action === 'salvar_experimento')
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  const block = (await saving).postDataJSON().observation.block
  expect(block.kind).toBe('prever_simbolos_em_tres_trechos')
  expect(block.trials).toHaveLength(1)
  expect(block.trials[0]).toMatchObject({ signal_present: true, response: false, confidence: null })
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/1 de 24 tentativas/)).toBeVisible()
  await expect(feedback).toBeVisible()
})

test('comparação de formas só abre resposta após a sequência e retoma o registro', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=rdoc20-memoria-trabalho&protocolo=conferir_ordem_de_formas&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Comparar ordem de formas/ }).click()
  const task = page.getByRole('group', { name: 'Comparação original da ordem de formas' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  const affirm = task.getByRole('button', { name: 'Mesmas formas e ordem', exact: true })
  await task.getByLabel('Contexto da tarefa').selectOption('cotidiano')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await start.click()
  await expect(affirm).toHaveCount(0)
  await affirm.click()
  await task.getByRole('button', { name: 'Prefiro pular' }).click()
  const saving = page.waitForRequest((call) => call.method() === 'POST' && call.url().endsWith('/api/personal/hmaa/operate')
    && call.postDataJSON().action === 'salvar_experimento')
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  const block = (await saving).postDataJSON().observation.block
  expect(block.kind).toBe('conferir_ordem_de_formas')
  expect(block.trials).toHaveLength(1)
  expect(block.trials[0]).toMatchObject({ signal_present: true, response: true, confidence: null })
  expect(block.trials[0].preview_ms).toBeGreaterThanOrEqual(1400)
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/1 de 12 tentativas/)).toBeVisible()
})

test('busca no Atlas amplia resultados do catálogo sem consultar registros pessoais', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const dossierCalls: string[] = []
  page.on('request', (call) => {
    const path = new URL(call.url()).pathname
    if (path.startsWith('/api/personal/evidence/')) dossierCalls.push(path)
  })
  await page.goto('/#atlas')
  const select = page.getByRole('combobox', { name: 'Característica', exact: true })
  const search = page.getByLabel('Buscar característica ou identificador')
  const more = page.getByRole('button', { name: 'Mostrar mais resultados da busca' })
  await expect(select.locator('option')).toHaveCount(31)
  await expect(page.getByText(/^30 de \d+ resultados da busca no catálogo\.$/)).toBeVisible()
  await more.click()
  await expect(select.locator('option')).toHaveCount(61)
  await expect(page.getByText(/^60 de \d+ resultados da busca no catálogo\.$/)).toBeVisible()
  await search.fill('hirs132-comparacao-de-ordem-de-formas-em-duas-extensoes')
  await expect(select.locator('option')).toHaveCount(2)
  await expect(more).toHaveCount(0)
  await search.fill('nenhuma correspondência xj19zz')
  await expect(page.getByText('Nenhum resultado no catálogo.')).toBeVisible()
  await expect(select.locator('option')).toHaveCount(1)
  expect(dossierCalls).toEqual([])
})

for (const experimental of [
  {
    scope: 'piaac-c2-numeracia', kind: 'comparar_medidas_de_regua',
    title: 'Comparar o comprimento de uma régua', legend: 'Comparação original de medidas',
    choice: 'Cabe no espaço', expected: true, preview: null, presented: 'Régua 129 cm · espaço 200 cm',
  },
  {
    scope: 'piaac-c2-metacognicao', kind: 'julgar_rota_apos_aviso',
    title: 'Julgar se a rota do plano', legend: 'Julgamento original após aviso de rota',
    choice: 'A rota do plano está aberta', expected: true, preview: 'Plano pela rota A · inicialmente aberta',
    presented: 'Aviso · rota B fechada',
  },
  {
    scope: 'piaac-c2-numeracia', kind: 'comparar_frequencia_por_condicao',
    title: 'Comparar maiorias quando muda', legend: 'Comparação original de maiorias condicionais',
    choice: 'Sim, há maioria', expected: true, preview: null,
    presented: 'Entre os círculos, a maioria das peças tem marca?',
  },
  {
    scope: 'piaac-c2-leitura', kind: 'detectar_conflito_entre_avisos',
    title: 'Verificar conflito de horário', legend: 'Comparação original de dois avisos',
    choice: 'Os avisos não entram em conflito', expected: false, preview: null,
    presented: 'Os dois avisos entram em conflito sobre o horário de abertura do mesmo dia?',
  },
  {
    scope: 'rdoc20-memoria-trabalho', kind: 'identificar_ultimo_simbolo_de_um_grupo',
    title: 'Identificar o último símbolo de cada grupo', legend: 'Atualização original em dois grupos',
    choice: 'Foi a última desse grupo', expected: true, preview: 'Grupo A · círculo', minimumPreview: 3300,
    presented: 'Grupo A · quadrado',
  },
  {
    scope: 'piaac-c2-leitura', kind: 'escolher_documento_que_contem_um_dado',
    title: 'Escolher o documento que contém uma informação', legend: 'Localização original de informação em dois documentos',
    choice: 'Documento A', expected: true, preview: null,
    presented: 'Qual documento informa o campo “Data de revisão”?',
  },
  {
    scope: 'piaac-c2-problema', kind: 'verificar_meta_com_acoes_limitadas',
    title: 'Verificar se uma meta pode ser alcançada', legend: 'Planejamento original com ações limitadas',
    choice: 'A meta é possível', expected: true, preview: null,
    presented: 'É possível atingir exatamente as duas metas com esse limite?',
  },
]) {
  test(`coleta uma tentativa do protocolo original ${experimental.kind} em 320 px`, async ({ page, request, baseURL }) => {
    const headers = { Origin: baseURL! }
    expect((await request.delete('/api/data', { headers })).status()).toBe(204)
    expect((await request.post('/api/personal/profile', {
      headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
    })).status()).toBe(204)
    await page.setViewportSize({ width: 320, height: 740 })
    await page.goto('/#avaliacoes-modulares?' + new URLSearchParams({
      escopo: experimental.scope, protocolo: experimental.kind, preparar: '1',
    }))
    await page.getByLabel('Perfil de profundidade').selectOption('3')
    await page.getByLabel('Tempo diário em minutos').fill('60')
    await page.getByRole('button', { name: /Salvar configuração/ }).click()
    await page.getByRole('button', { name: new RegExp('Iniciar ' + experimental.title) }).click()
    const task = page.getByRole('group', { name: experimental.legend })
    const start = task.getByRole('button', { name: 'Iniciar tentativa' })
    const answer = task.getByRole('button', { name: experimental.choice, exact: true })
    await task.getByLabel('Contexto da tarefa').selectOption('cotidiano')
    await expect(start).toBeDisabled()
    await task.getByRole('checkbox').check()
    await start.click()
    if (experimental.preview) {
      await expect(task.getByText(experimental.preview, { exact: true })).toBeVisible()
      await expect(answer).toHaveCount(0)
    }
    await expect(task.getByText(experimental.presented, { exact: true })).toBeVisible()
    if (experimental.kind === 'comparar_frequencia_por_condicao') {
      await expect(task.getByRole('table', { name: 'Contagem de peças' })).toBeVisible()
    }
    if (experimental.kind === 'detectar_conflito_entre_avisos') {
      await expect(task.getByText('Abertura na segunda-feira às 9h.', { exact: true })).toHaveCount(2)
    }
    expect(await page.locator('body').evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(320)
    await answer.click()
    await task.getByRole('button', { name: 'Prefiro pular' }).click()
    const saved = page.waitForRequest((call) => call.method() === 'POST' && call.url().endsWith('/api/personal/hmaa/operate')
      && call.postDataJSON().action === 'salvar_experimento')
    await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
    const block = (await saved).postDataJSON().observation.block
    expect(block.kind).toBe(experimental.kind)
    expect(block.trials).toHaveLength(1)
    expect(block.trials[0]).toMatchObject({ signal_present: experimental.expected, response: experimental.expected, confidence: null })
    if (experimental.preview) expect(block.trials[0].preview_ms).toBeGreaterThanOrEqual(experimental.minimumPreview ?? 2100)
    await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
    await page.reload()
    await expect(task.getByText(/1 de 12 tentativas/)).toBeVisible()
  })
}

test('compara janelas do navegador e registra desvios como interrupção', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#avaliacoes-modulares?escopo=grondin2010-percepcao-temporal&protocolo=comparar_duracao_de_formas&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  await page.getByRole('button', { name: /Iniciar Comparar a duração de duas formas/ }).click()
  const task = page.getByRole('group', { name: 'Comparação original de duração visual' })
  const start = task.getByRole('button', { name: 'Iniciar tentativa' })
  const first = task.getByRole('button', { name: 'A primeira forma', exact: true })
  await task.getByLabel('Contexto da tarefa').selectOption('cotidiano')
  await expect(start).toBeDisabled()
  await task.getByRole('checkbox').check()
  await page.evaluate(() => {
    const original = window.setTimeout.bind(window)
    Object.defineProperty(window, 'setTimeout', {
      configurable: true,
      writable: true,
      value: (callback: TimerHandler, delay?: number, ...args: unknown[]) => {
        if (delay === 800) {
          window.setTimeout = original
          return original(callback, 1100, ...args)
        }
        return original(callback, delay, ...args)
      },
    })
  })
  await start.click()
  await expect(task.getByText('O intervalo do navegador saiu da faixa desta tarefa. Você pode tentar novamente.')).toBeVisible()
  await expect(first).toHaveCount(0)
  await expect(task.getByText(/0 de 12 tentativas registradas/)).toBeVisible()
  await start.click()
  await first.click()
  await task.getByRole('button', { name: 'Prefiro pular' }).click()
  const saved = page.waitForRequest((call) => call.method() === 'POST' && call.url().endsWith('/api/personal/hmaa/operate')
    && call.postDataJSON().action === 'salvar_experimento')
  await task.getByRole('button', { name: 'Salvar tentativa(s)' }).click()
  const observation = (await saved).postDataJSON().observation
  expect(observation.interruption_events).toEqual([expect.objectContaining({ reason: 'temporizacao_irregular' })])
  expect(observation.block.trials).toHaveLength(1)
  const record = observation.block.trials[0]
  expect(record).toMatchObject({ signal_present: true, response: true, confidence: null })
  expect(record.preview_slots_ms).toHaveLength(2)
  expect(Math.abs(record.preview_slots_ms[0] - 800)).toBeLessThanOrEqual(120)
  expect(Math.abs(record.preview_slots_ms[1] - 520)).toBeLessThanOrEqual(120)
  await expect(page.getByText('Rascunho salvo neste laboratório.')).toBeVisible()
  await page.reload()
  await expect(task.getByText(/1 de 12 tentativas registradas/)).toBeVisible()
})

test('carrega os estímulos ao abrir a atividade e isola falha sem interromper o plano', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  let attempts = 0
  await page.route('**/assets/cognitive-activity-*.js', (route) => {
    attempts += 1
    return route.abort()
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Minha investigação' })).toBeVisible()
  expect(attempts).toBe(0)
  await page.goto('/#avaliacoes-modulares?escopo=baddeley-manutencao-verbal&protocolo=reconstituir_ordem_palavras&preparar=1')
  await page.getByLabel('Perfil de profundidade').selectOption('3')
  await page.getByLabel('Tempo diário em minutos').fill('60')
  await page.getByRole('button', { name: /Salvar configuração/ }).click()
  const start = page.getByRole('button', { name: /Iniciar Recuperar três palavras em ordem/ })
  await expect(start).toBeVisible()
  expect(attempts).toBe(0)
  await start.click()
  const failure = page.getByRole('alert').filter({ hasText: 'Não foi possível carregar o experimento.' })
  await expect(failure).toBeVisible()
  expect(attempts).toBeGreaterThan(0)
  await expect(page.getByRole('heading', { name: /Em andamento · Recuperar três palavras/ })).toBeVisible()
  await page.getByRole('button', { name: 'Pausar investigação' }).click()
  await expect(page.getByRole('button', { name: 'Retomar investigação' })).toBeVisible()
  await openPage(page, 'Visão geral')
  await expect(page.getByRole('heading', { name: 'Minha investigação' })).toBeVisible()
  await expect(failure).toHaveCount(0)
})

test('distingue lacunas investigáveis de conceitos sem indicador no Atlas', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  await page.goto('/#atlas')
  const filter = page.getByLabel('Filtrar cobertura')
  const search = page.getByLabel('Buscar característica ou identificador')
  const results = page.getByRole('combobox', { name: 'Característica', exact: true })
  await page.getByRole('button', { name: 'Ver cobertura local' }).click()
  await filter.selectOption('lacunas-indicadores')
  await search.fill('obo-mf-0000055')
  await expect(results.locator('option[value="obo-mf-0000055"]')).toHaveCount(1)
  await search.fill('obo-mf-0000069')
  await expect(results.locator('option[value="obo-mf-0000069"]')).toHaveCount(0)
  await filter.selectOption('lacunas')
  await expect(results.locator('option[value="obo-mf-0000069"]')).toHaveCount(1)
  const source = 'd0dd1ab3-5bf8-4f87-a486-1b02db401685'
  expect((await request.post('/api/dpe/import', { headers, data: {
    id: source, channel: 'texto_colado', context: 'cotidiano', accepted: true, consent_version: '1.0.0',
    content: { kind: 'texto', text: 'Observação fictícia de odor leve em uma atividade habitual.' },
  } })).status()).toBe(201)
  expect((await request.post('/api/personal/evidence', { headers, data: {
    node_id: 'hirs140-odor-percebido-e-fonte-na-rotina', node_version: 1, source_id: source,
    method: 'dpe', direction: 'inconclusiva', accepted: true,
  } })).status()).toBe(204)
  await page.getByRole('button', { name: 'Atualizar cobertura' }).click()
  await filter.selectOption('lacunas-indicadores')
  await search.fill('obo-mf-0000055')
  await expect(results.locator('option[value="obo-mf-0000055"]')).toHaveCount(0)
  await expect(page.getByText('Nenhum resultado no catálogo.')).toBeVisible()
  expect((await request.delete('/api/dpe/sources/' + source, { headers })).status()).toBe(204)
  await page.getByRole('button', { name: 'Atualizar cobertura' }).click()
  await expect(results.locator('option[value="obo-mf-0000055"]')).toHaveCount(1)
})

test('visão geral distingue consulta em curso, indisponibilidade e ausência de vínculos', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL! }
  expect((await request.delete('/api/data', { headers })).status()).toBe(204)
  expect((await request.post('/api/personal/profile', {
    headers, data: { alias: 'Perfil sintético', accepted: true, consent_version: '1.0.0' },
  })).status()).toBe(204)
  const endpoint = '**/api/personal/evidence/coverage'
  let release = () => {}
  const responseGate = new Promise<void>((resolve) => { release = resolve })
  await page.route(endpoint, async (route) => {
    await responseGate
    await route.fulfill({ status: 503, json: { error: 'Consulta sintética indisponível.' } })
  })
  const recent = page.getByRole('heading', { name: 'Evidências recentes' }).locator('..')
  const empty = recent.getByText('Ainda não há vínculos à revisão atual do Atlas.')
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(recent.getByRole('status')).toHaveText('Consultando vínculos no Atlas…')
    await expect(empty).toHaveCount(0)
  } finally {
    release()
  }
  await expect(recent.getByRole('status')).toHaveText('A consulta aos vínculos de evidência está indisponível.')
  await expect(empty).toHaveCount(0)
  await page.unroute(endpoint)
  await page.reload()
  await expect(empty).toBeVisible()
  await expect(recent.getByRole('status')).toHaveCount(0)
})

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

test('cadeia de custódia criptográfica & auditoria em lote (HIAG) encadeia artefatos via WebCrypto, exporta JSON/HTML sem PII, verifica livro-razão válido/adulterado e respeita 320px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = async (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })

  // 1) Estado limpo + consentimento + dados sintéticos com sentinelas PII
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})

  const aliasSentinel = 'SENTINELA_HIAG_E2E_APELIDO_9901'
  const narrativeSentinel = 'SENTINELA_HIAG_E2E_NARRATIVA_9902'
  const entryId = '99999999-9999-4999-8999-999999999901'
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

  // Captura um manifesto arquivável HIAE para enviar como segundo artefato local
  const manifestRes = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
  expect(manifestRes.status()).toBe(200)
  const manifestPayload = await manifestRes.json()

  // 2) Navega para #analise?secao=cadeia-custodia
  await page.evaluate(() => { location.hash = '#analise?secao=cadeia-custodia' })
  const section = page.locator('#cadeia-custodia')
  await expect(section).toBeVisible()
  await expect(section.getByTestId('custody-ledger-abstention')).toContainText('Abstenção científica explícita')

  // 3) Adiciona pacote HIAB atual + envia manifesto HIAE local => cadeia íntegra de 2 entradas
  await section.getByRole('button', { name: 'Adicionar pacote atual à cadeia', exact: true }).click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('1')

  const multiInput = section.getByLabel('Adicionar snapshots JSON à cadeia de custódia local')
  await multiInput.setInputFiles({
    name: 'manifesto-hiae-sintetico.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(manifestPayload), 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('2')
  await expect(section.getByTestId('custody-ledger-sha256')).toContainText(/[0-9a-f]{64}/)
  await expect(section.getByTestId('custody-ledger-svg').locator('svg rect')).toHaveCount(2)
  await expect(section.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(2)

  // Verifica ausência de sentinelas PII no DOM
  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel)

  // 4) Exportar JSON da cadeia de custódia (zero PII)
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar cadeia de custódia (JSON)', exact: true }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-cadeia-custodia-.*\.json$/)
  let exportedJsonText = ''
  for await (const chunk of (await jsonDownload.createReadStream())!) exportedJsonText += chunk.toString('utf-8')
  const exportedLedger = JSON.parse(exportedJsonText)
  expect(exportedLedger.schema).toBe('hirs-ultra.analysis.custody-ledger/v1')
  expect(exportedLedger.version).toBe(1)
  expect(exportedLedger.summary.total_artifacts).toBe(2)
  expect(exportedLedger.summary.valid_artifacts).toBe(2)
  expect(exportedLedger.summary.all_artifacts_valid).toBe(true)
  expect(exportedLedger.entries[0].prev_entry_sha256).toBe('0'.repeat(64))
  expect(exportedLedger.entries[1].prev_entry_sha256).toBe(exportedLedger.entries[0].entry_sha256)
  expect(exportedJsonText).not.toContain(aliasSentinel)
  expect(exportedJsonText).not.toContain(narrativeSentinel)

  // 5) Exportar relatório HTML offline (zero <script>, zero PII)
  const [htmlDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar relatório da cadeia (HTML)', exact: true }).click(),
  ])
  expect(htmlDownload.suggestedFilename()).toMatch(/^hirs-cadeia-custodia-.*\.html$/)
  let exportedHtmlText = ''
  for await (const chunk of (await htmlDownload.createReadStream())!) exportedHtmlText += chunk.toString('utf-8')
  expect(exportedHtmlText).toContain('<!DOCTYPE html>')
  expect(exportedHtmlText).toContain('@media print')
  expect(exportedHtmlText).toContain('<svg ')
  expect(exportedHtmlText.toLowerCase()).not.toContain('<script')
  expect(exportedHtmlText).not.toContain(aliasSentinel)
  expect(exportedHtmlText).not.toContain(narrativeSentinel)

  // 6) Verificador Local de Livro-Razão: aceita válido e sinaliza adulterado
  const verifyInput = section.getByLabel('Selecionar arquivo JSON de livro-razão de custódia para verificação local')
  await verifyInput.setInputFiles({
    name: 'custody-ledger-valido.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedJsonText, 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-verify-result')).toContainText('Livro-razão íntegro (WebCrypto OK)')

  await section.getByRole('button', { name: 'Limpar verificação de livro-razão', exact: true }).click()
  await expect(section.getByTestId('custody-ledger-verify-result')).toHaveCount(0)

  const tamperedLedger = JSON.parse(exportedJsonText)
  tamperedLedger.entries[1].prev_entry_sha256 = 'f'.repeat(64)
  await verifyInput.setInputFiles({
    name: 'custody-ledger-adulterado.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedLedger), 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-verify-result')).toContainText('Livro-razão adulterado ou inválido (WebCrypto FALHA)')

  // 7) Limpar cadeia e verificar viewport 320px sem overflow horizontal
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  await section.getByRole('button', { name: 'Limpar cadeia de custódia', exact: true }).click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveCount(0)
  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})

test('atestado descritivo de conformidade científica (HIAT) exibe 7 invariantes, exporta JSON/HTML sem PII, verifica WebCrypto válido/adulterado e respeita 320px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = async (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })

  // 1) Estado limpo + consentimento + dados sintéticos com sentinelas PII
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})

  const aliasSentinel = 'SENTINELA_HIAT_E2E_APELIDO_7201'
  const narrativeSentinel = 'SENTINELA_HIAT_E2E_NARRATIVA_7202'
  const entryId = '77777777-7777-4777-8777-777777777701'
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

  // 2) Navega para #analise?secao=conformidade-cientifica
  await page.evaluate(() => { location.hash = '#analise?secao=conformidade-cientifica' })
  const section = page.locator('#conformidade-cientifica')
  await expect(section).toBeVisible()
  await expect(section.getByTestId('compliance-attestation-abstention')).toContainText('Abstenção científica explícita')
  await expect(section.getByTestId('compliance-attestation-sha256')).toContainText(/[0-9a-f]{64}/)
  await expect(section.getByTestId('compliance-attestation-summary')).toHaveText('7 / 0 / 0')
  await expect(section.getByTestId('compliance-attestation-svg').locator('svg rect')).toHaveCount(7)
  await expect(section.getByTestId('compliance-attestation-table').locator('tbody tr')).toHaveCount(7)

  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel)

  // 3) Exportar JSON do atestado (zero PII)
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Baixar atestado de conformidade (JSON)', exact: true }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toMatch(/^hirs-atestado-conformidade-.*\.json$/)
  let exportedJsonText = ''
  for await (const chunk of (await jsonDownload.createReadStream())!) exportedJsonText += chunk.toString('utf-8')
  const exportedAtt = JSON.parse(exportedJsonText)
  expect(exportedAtt.schema).toBe('hirs-ultra.analysis.compliance-attestation/v1')
  expect(exportedAtt.version).toBe('1.0.0')
  expect(exportedAtt.summary.total_invariants).toBe(7)
  expect(exportedAtt.summary.met_count).toBe(7)
  expect(exportedAtt.summary.all_required_invariants_met).toBe(true)
  expect(exportedJsonText).not.toContain(aliasSentinel)
  expect(exportedJsonText).not.toContain(narrativeSentinel)

  // 4) Exportar HTML imprimível offline (zero <script>, zero PII, SVG inline)
  const [htmlDownload] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'Exportar relatório de conformidade (HTML)', exact: true }).click(),
  ])
  expect(htmlDownload.suggestedFilename()).toMatch(/^hirs-atestado-conformidade-.*\.html$/)
  let exportedHtmlText = ''
  for await (const chunk of (await htmlDownload.createReadStream())!) exportedHtmlText += chunk.toString('utf-8')
  expect(exportedHtmlText).toContain('<!DOCTYPE html>')
  expect(exportedHtmlText).toContain('@media print')
  expect(exportedHtmlText).toContain('<svg ')
  expect(exportedHtmlText.toLowerCase()).not.toContain('<script')
  expect(exportedHtmlText).not.toContain(aliasSentinel)
  expect(exportedHtmlText).not.toContain(narrativeSentinel)

  // 5) Verificador Local WebCrypto: aceita válido e rejeita adulterado
  const verifyInput = section.getByLabel('Selecionar arquivo JSON de atestado de conformidade para verificação local')
  await verifyInput.setInputFiles({
    name: 'atestado-valido.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedJsonText, 'utf-8'),
  })
  await expect(section.getByTestId('compliance-attestation-verify-result')).toContainText('Atestado íntegro (WebCrypto OK)')

  await section.getByRole('button', { name: 'Limpar verificação de atestado', exact: true }).click()
  await expect(section.getByTestId('compliance-attestation-verify-result')).toHaveCount(0)

  const tamperedAtt = JSON.parse(exportedJsonText)
  tamperedAtt.summary.met_count = 6
  await verifyInput.setInputFiles({
    name: 'atestado-adulterado.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedAtt), 'utf-8'),
  })
  await expect(section.getByTestId('compliance-attestation-verify-result')).toContainText('Atestado adulterado ou inválido (WebCrypto FALHA)')

  // 6) Viewport 320px sem overflow horizontal
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})


test('livro-razão vivo de custódia (HIAL) e extensão incremental offline na cadeia', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })
  const getApi = (path: string) =>
    page.request.get(path, { headers: { Origin: origin } })

  // 1) Estado limpo + sem consentimento => 403
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})
  expect((await getApi('/api/personal/evidence/custody-ledger')).status()).toBe(403)

  // 2) Consentimento + dados sintéticos com sentinelas PII
  const aliasSentinel = 'SENTINELA_HIAL_E2E_APELIDO_8101'
  const narrativeSentinel = 'SENTINELA_HIAL_E2E_NARRATIVA_8102'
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

  const liveLedgerResp = await getApi('/api/personal/evidence/custody-ledger')
  expect(liveLedgerResp.status()).toBe(200)
  const liveLedgerJson = await liveLedgerResp.json()
  expect(liveLedgerJson.schema).toBe('hirs-ultra.analysis.custody-ledger/v1')
  expect(liveLedgerJson.summary.total_artifacts).toBe(4)
  expect(liveLedgerJson.summary.all_artifacts_valid).toBe(true)
  expect(JSON.stringify(liveLedgerJson)).not.toContain(aliasSentinel)
  expect(JSON.stringify(liveLedgerJson)).not.toContain(narrativeSentinel)

  const attResp = await getApi('/api/personal/evidence/compliance-attestation')
  expect(attResp.status()).toBe(200)
  const liveAttJson = await attResp.json()

  // 3) Interface #cadeia-custodia exibe livro-razão vivo (4 entradas) e verifica via WebCrypto
  await page.evaluate(() => { location.hash = '#analise?secao=cadeia-custodia' })
  const section = page.locator('#cadeia-custodia')
  const liveCard = section.getByTestId('live-custody-ledger-card')
  await expect(liveCard).toBeVisible()
  await expect(liveCard.getByTestId('live-custody-total')).toContainText('4 / 4 válidos')
  await expect(liveCard.getByTestId('live-custody-sha256')).toContainText(/[0-9a-f]{64}/)
  await expect(liveCard.getByTestId('live-custody-table').locator('tbody tr')).toHaveCount(4)

  await liveCard.getByRole('button', { name: 'Verificar livro-razão vivo (WebCrypto)' }).click()
  await expect(liveCard.getByTestId('live-custody-verify-result')).toContainText('Livro-razão vivo íntegro (WebCrypto OK)')

  // 4) Exportação JSON e HTML do livro-razão vivo (zero PII, zero <script>)
  const [jsonDl] = await Promise.all([
    page.waitForEvent('download'),
    liveCard.getByRole('button', { name: 'Exportar livro-razão vivo (JSON)' }).click(),
  ])
  let exportedLedgerText = ''
  for await (const chunk of (await jsonDl.createReadStream())!) exportedLedgerText += chunk.toString('utf-8')
  const exportedLedger = JSON.parse(exportedLedgerText)
  expect(exportedLedger.summary.total_artifacts).toBe(4)
  expect(exportedLedgerText).not.toContain(aliasSentinel)
  expect(exportedLedgerText).not.toContain(narrativeSentinel)

  const [htmlDl] = await Promise.all([
    page.waitForEvent('download'),
    liveCard.getByRole('button', { name: 'Exportar relatório vivo (HTML)' }).click(),
  ])
  let exportedHtml = ''
  for await (const chunk of (await htmlDl.createReadStream())!) exportedHtml += chunk.toString('utf-8')
  expect(exportedHtml).toContain('<!DOCTYPE html>')
  expect(exportedHtml.toLowerCase()).not.toContain('<script')
  expect(exportedHtml).not.toContain(aliasSentinel)
  expect(exportedHtml).not.toContain(narrativeSentinel)

  // 5) Extensão incremental offline: anexa o atestado HIAT ao livro-razão vivo (4 -> 5 entradas)
  const appendCard = section.getByTestId('custody-append-card')
  await appendCard.getByTestId('custody-append-base-input').setInputFiles({
    name: 'hirs-livro-razao-vivo.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedLedgerText, 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-artifacts-input').setInputFiles({
    name: 'extra-atestado-hiat.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(liveAttJson), 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-btn').click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('5')
  await expect(section.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(5)

  // Rejeita livro-razão base adulterado
  const tamperedBase = JSON.parse(exportedLedgerText)
  tamperedBase.entries[0].artifact_label = 'adulterado.json'
  await appendCard.getByTestId('custody-append-base-input').setInputFiles({
    name: 'base-adulterada.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedBase), 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-btn').click()
  await expect(appendCard.getByTestId('custody-append-error')).toContainText('falhou na verificação WebCrypto')

  // 6) 320px sem overflow horizontal
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})


test('anexação unificada da cadeia de custódia (HIUA) preserva cadeia estendida ao usar controles HIAG, rejeita adulteração e respeita 320px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })
  const getApi = (path: string) =>
    page.request.get(path, { headers: { Origin: origin } })

  // 1) Estado limpo + consentimento + dados sintéticos com sentinelas PII
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})
  const aliasSentinel = 'SENTINELA_HIUA_E2E_APELIDO_8201'
  const narrativeSentinel = 'SENTINELA_HIUA_E2E_NARRATIVA_8202'
  const entryId = '88888888-8888-4888-8888-888888888802'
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

  const liveLedgerResp = await getApi('/api/personal/evidence/custody-ledger')
  expect(liveLedgerResp.status()).toBe(200)
  const liveLedgerText = await liveLedgerResp.text()
  const attResp = await getApi('/api/personal/evidence/compliance-attestation')
  expect(attResp.status()).toBe(200)
  const liveAttText = await attResp.text()
  const manifestResp = await getApi('/api/personal/evidence/archival-dossier-manifest')
  expect(manifestResp.status()).toBe(200)
  const manifestText = await manifestResp.text()

  await page.evaluate(() => { location.hash = '#analise?secao=cadeia-custodia' })
  const section = page.locator('#cadeia-custodia')
  await expect(section).toBeVisible()
  await expect(section.getByTestId('custody-unified-append-note')).toContainText('Anexação unificada (HIUA)')

  type ChainRow = { label: string; canonical: string; prev: string; entry: string }
  const readChain = async (): Promise<ChainRow[]> => {
    const rows = section.getByTestId('custody-ledger-table').locator('tbody tr')
    const count = await rows.count()
    const out: ChainRow[] = []
    for (let i = 0; i < count; i += 1) {
      const cells = rows.nth(i).locator('td')
      out.push({
        label: (await cells.nth(1).innerText()).trim(),
        canonical: (await cells.nth(4).innerText()).trim(),
        prev: (await cells.nth(5).innerText()).trim(),
        entry: (await cells.nth(6).innerText()).trim(),
      })
    }
    return out
  }
  const expectPrefixPreserved = (before: ChainRow[], after: ChainRow[]) => {
    expect(after.length).toBeGreaterThan(before.length)
    for (let i = 0; i < before.length; i += 1) {
      expect(after[i]).toEqual(before[i])
    }
    for (let i = 1; i < after.length; i += 1) {
      expect(after[i].prev).toBe(after[i - 1].entry)
    }
    expect(after[0].prev).toBe('0'.repeat(64))
  }
  const downloadLedgerText = async () => {
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      section.getByRole('button', { name: 'Exportar cadeia de custódia (JSON)', exact: true }).click(),
    ])
    let text = ''
    for await (const chunk of (await dl.createReadStream())!) text += chunk.toString('utf-8')
    return text
  }

  // 2) Extensão incremental (HIAL): livro-razão vivo (4) + atestado HIAT => 5 entradas
  const appendCard = section.getByTestId('custody-append-card')
  await appendCard.getByTestId('custody-append-base-input').setInputFiles({
    name: 'hirs-livro-razao-vivo.json',
    mimeType: 'application/json',
    buffer: Buffer.from(liveLedgerText, 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-artifacts-input').setInputFiles({
    name: 'extra-atestado-hiat.json',
    mimeType: 'application/json',
    buffer: Buffer.from(liveAttText, 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-btn').click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('5')
  const extendedChain = await readChain()
  expect(extendedChain).toHaveLength(5)
  const extendedLedgerSha = (await section.getByTestId('custody-ledger-sha256').innerText()).trim()

  // 3) Controle HIAG "Adicionar pacote atual à cadeia" anexa à cadeia em tela (5 -> 6)
  await section.getByRole('button', { name: 'Adicionar pacote atual à cadeia', exact: true }).click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('6')
  await expect(section.getByRole('status').filter({ hasText: 'anexado à cadeia de custódia em tela (HIUA)' })).toBeVisible()
  const afterBundleChain = await readChain()
  expect(afterBundleChain).toHaveLength(6)
  expectPrefixPreserved(extendedChain, afterBundleChain)
  expect((await section.getByTestId('custody-ledger-sha256').innerText()).trim()).not.toBe(extendedLedgerSha)

  // 4) Controle HIAG de upload local anexa à cadeia em tela (6 -> 7)
  const multiInput = section.getByLabel('Adicionar snapshots JSON à cadeia de custódia local')
  await multiInput.setInputFiles({
    name: 'manifesto-hiae-sintetico-hiua.json',
    mimeType: 'application/json',
    buffer: Buffer.from(manifestText, 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('7')
  const afterUploadChain = await readChain()
  expect(afterUploadChain).toHaveLength(7)
  expectPrefixPreserved(afterBundleChain, afterUploadChain)
  expect(afterUploadChain[6].label).toBe('manifesto-hiae-sintetico-hiua.json')

  // 5) Exportação da cadeia unificada: contrato custody-ledger/v1, continuidade e zero PII
  const unifiedText = await downloadLedgerText()
  const unifiedLedger = JSON.parse(unifiedText)
  expect(unifiedLedger.schema).toBe('hirs-ultra.analysis.custody-ledger/v1')
  expect(unifiedLedger.version).toBe(1)
  expect(unifiedLedger.summary.total_artifacts).toBe(7)
  expect(unifiedLedger.entries.map((e: { entry_sha256: string }) => e.entry_sha256)).toEqual(afterUploadChain.map((r) => r.entry))
  expect(unifiedLedger.entries.map((e: { prev_entry_sha256: string }) => e.prev_entry_sha256)).toEqual(afterUploadChain.map((r) => r.prev))
  expect(unifiedText).not.toContain(aliasSentinel)
  expect(unifiedText).not.toContain(narrativeSentinel)
  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel)

  // 6) Verificação WebCrypto da cadeia unificada exportada: válida
  const verifyInput = section.getByLabel('Selecionar arquivo JSON de livro-razão de custódia para verificação local')
  await verifyInput.setInputFiles({
    name: 'cadeia-hiua-valida.json',
    mimeType: 'application/json',
    buffer: Buffer.from(unifiedText, 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-verify-result')).toContainText('Livro-razão íntegro (WebCrypto OK)')

  // 7) Rejeição de adulteração: livro-razão unificado adulterado é sinalizado pelo verificador
  const tamperedUnified = JSON.parse(unifiedText)
  tamperedUnified.entries[5].prev_entry_sha256 = 'f'.repeat(64)
  await verifyInput.setInputFiles({
    name: 'cadeia-hiua-adulterada.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedUnified), 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-verify-result')).toContainText('Livro-razão adulterado ou inválido (WebCrypto FALHA)')

  // Rejeição de adulteração na extensão incremental: base adulterada bloqueia e não altera a cadeia em tela
  const tamperedBase = JSON.parse(unifiedText)
  tamperedBase.entries[0].artifact_label = 'adulterado-hiua.json'
  await appendCard.getByTestId('custody-append-base-input').setInputFiles({
    name: 'base-adulterada-hiua.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tamperedBase), 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-artifacts-input').setInputFiles({
    name: 'extra-atestado-hiat.json',
    mimeType: 'application/json',
    buffer: Buffer.from(liveAttText, 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-btn').click()
  await expect(appendCard.getByTestId('custody-append-error')).toContainText('falhou na verificação WebCrypto')
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('7')
  expect(await readChain()).toEqual(afterUploadChain)

  // 8) "Iniciar nova cadeia" descarta a cadeia em tela; o próximo controle HIAG forma nova gênesis
  await section.getByTestId('custody-start-new-chain-btn').click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveCount(0)
  await expect(section.getByRole('status').filter({ hasText: 'Nova cadeia de custódia iniciada (HIUA)' })).toBeVisible()
  await section.getByRole('button', { name: 'Adicionar pacote atual à cadeia', exact: true }).click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('1')
  const freshChain = await readChain()
  expect(freshChain).toHaveLength(1)
  expect(freshChain[0].prev).toBe('0'.repeat(64))

  // 9) 320px sem overflow horizontal
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})

test('carregamento de livro-razão exportado como cadeia em tela (HILC) retoma a cadeia após verificação WebCrypto, preserva hashes, rejeita adulteração e respeita 320px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })
  const getApi = (path: string) =>
    page.request.get(path, { headers: { Origin: origin } })

  // 1) Estado limpo + consentimento + dados sintéticos com sentinelas PII
  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})
  const aliasSentinel = 'SENTINELA_HILC_E2E_APELIDO_8301'
  const narrativeSentinel = 'SENTINELA_HILC_E2E_NARRATIVA_8302'
  const entryId = '88888888-8888-4888-8888-888888888803'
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

  const liveLedgerResp = await getApi('/api/personal/evidence/custody-ledger')
  expect(liveLedgerResp.status()).toBe(200)
  const liveLedgerText = await liveLedgerResp.text()
  const attResp = await getApi('/api/personal/evidence/compliance-attestation')
  expect(attResp.status()).toBe(200)
  const liveAttText = await attResp.text()
  const manifestResp = await getApi('/api/personal/evidence/archival-dossier-manifest')
  expect(manifestResp.status()).toBe(200)
  const manifestText = await manifestResp.text()

  await page.evaluate(() => { location.hash = '#analise?secao=cadeia-custodia' })
  const section = page.locator('#cadeia-custodia')
  await expect(section).toBeVisible()
  const loadCard = section.getByTestId('custody-load-card')
  await expect(loadCard.getByTestId('custody-load-note')).toContainText('Carregue um livro-razão de custódia previamente exportado')
  await expect(loadCard.getByTestId('custody-load-btn')).toBeDisabled()

  type ChainRow = { label: string; canonical: string; prev: string; entry: string }
  const readChain = async (): Promise<ChainRow[]> => {
    const rows = section.getByTestId('custody-ledger-table').locator('tbody tr')
    const count = await rows.count()
    const out: ChainRow[] = []
    for (let i = 0; i < count; i += 1) {
      const cells = rows.nth(i).locator('td')
      out.push({
        label: (await cells.nth(1).innerText()).trim(),
        canonical: (await cells.nth(4).innerText()).trim(),
        prev: (await cells.nth(5).innerText()).trim(),
        entry: (await cells.nth(6).innerText()).trim(),
      })
    }
    return out
  }
  const downloadLedgerText = async () => {
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      section.getByRole('button', { name: 'Exportar cadeia de custódia (JSON)', exact: true }).click(),
    ])
    let text = ''
    for await (const chunk of (await dl.createReadStream())!) text += chunk.toString('utf-8')
    return text
  }

  // 2) Monta e exporta uma cadeia estendida (HIAL): livro-razão vivo (4) + atestado HIAT => 5
  const appendCard = section.getByTestId('custody-append-card')
  await appendCard.getByTestId('custody-append-base-input').setInputFiles({
    name: 'hirs-livro-razao-vivo.json',
    mimeType: 'application/json',
    buffer: Buffer.from(liveLedgerText, 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-artifacts-input').setInputFiles({
    name: 'extra-atestado-hiat.json',
    mimeType: 'application/json',
    buffer: Buffer.from(liveAttText, 'utf-8'),
  })
  await appendCard.getByTestId('custody-append-btn').click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('5')
  const exportedText = await downloadLedgerText()
  const exportedLedger = JSON.parse(exportedText)
  expect(exportedLedger.summary.total_artifacts).toBe(5)
  const exportedChain = await readChain()
  const exportedSha = (await section.getByTestId('custody-ledger-sha256').innerText()).trim()
  expect(exportedSha).toBe(exportedLedger.ledger_sha256)

  // 3) Limpa a cadeia em tela e carrega o livro-razão exportado sem anexar artefato
  await section.getByRole('button', { name: 'Limpar cadeia de custódia', exact: true }).click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveCount(0)
  await loadCard.getByTestId('custody-load-input').setInputFiles({
    name: 'cadeia-exportada-hilc.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedText, 'utf-8'),
  })
  await expect(loadCard.getByTestId('custody-load-selected')).toContainText('cadeia-exportada-hilc.json')
  await loadCard.getByTestId('custody-load-btn').click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('5')
  await expect(section.getByRole('status').filter({ hasText: 'carregado como cadeia em tela (HILC)' })).toBeVisible()
  await expect(loadCard.getByTestId('custody-loaded-source')).toContainText('cadeia-exportada-hilc.json')
  expect((await section.getByTestId('custody-ledger-sha256').innerText()).trim()).toBe(exportedSha)
  const loadedChain = await readChain()
  expect(loadedChain).toEqual(exportedChain)
  expect(loadedChain.map((r) => r.entry)).toEqual(exportedLedger.entries.map((e: { entry_sha256: string }) => e.entry_sha256))
  expect(loadedChain.map((r) => r.prev)).toEqual(exportedLedger.entries.map((e: { prev_entry_sha256: string }) => e.prev_entry_sha256))
  expect(loadedChain[0].prev).toBe('0'.repeat(64))

  // 4) Controle HIAG anexa à cauda da cadeia carregada (5 -> 6), preservando o prefixo
  const multiInput = section.getByLabel('Adicionar snapshots JSON à cadeia de custódia local')
  await multiInput.setInputFiles({
    name: 'manifesto-hiae-sintetico-hilc.json',
    mimeType: 'application/json',
    buffer: Buffer.from(manifestText, 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('6')
  const afterAppendChain = await readChain()
  expect(afterAppendChain).toHaveLength(6)
  expect(afterAppendChain.slice(0, 5)).toEqual(loadedChain)
  for (let i = 1; i < afterAppendChain.length; i += 1) {
    expect(afterAppendChain[i].prev).toBe(afterAppendChain[i - 1].entry)
  }
  expect(afterAppendChain[5].label).toBe('manifesto-hiae-sintetico-hilc.json')

  // 5) Reexportação: contrato, continuidade e zero PII; verificação WebCrypto aprovada
  const reexportedText = await downloadLedgerText()
  const reexported = JSON.parse(reexportedText)
  expect(reexported.schema).toBe('hirs-ultra.analysis.custody-ledger/v1')
  expect(reexported.summary.total_artifacts).toBe(6)
  expect(reexported.entries.slice(0, 5).map((e: { entry_sha256: string }) => e.entry_sha256)).toEqual(exportedLedger.entries.map((e: { entry_sha256: string }) => e.entry_sha256))
  expect(reexportedText).not.toContain(aliasSentinel)
  expect(reexportedText).not.toContain(narrativeSentinel)
  const sectionText = await section.innerText()
  expect(sectionText).not.toContain(aliasSentinel)
  expect(sectionText).not.toContain(narrativeSentinel)
  const verifyInput = section.getByLabel('Selecionar arquivo JSON de livro-razão de custódia para verificação local')
  await verifyInput.setInputFiles({
    name: 'cadeia-hilc-reexportada.json',
    mimeType: 'application/json',
    buffer: Buffer.from(reexportedText, 'utf-8'),
  })
  await expect(section.getByTestId('custody-ledger-verify-result')).toContainText('Livro-razão íntegro (WebCrypto OK)')
  const continuedSha = (await section.getByTestId('custody-ledger-sha256').innerText()).trim()

  // 6) Livro-razão adulterado é rejeitado e a cadeia em tela permanece inalterada
  const tampered = JSON.parse(exportedText)
  tampered.entries[2].artifact_label = 'adulterado-hilc.json'
  await loadCard.getByTestId('custody-load-input').setInputFiles({
    name: 'cadeia-adulterada-hilc.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tampered), 'utf-8'),
  })
  await loadCard.getByTestId('custody-load-btn').click()
  await expect(loadCard.getByTestId('custody-load-error')).toContainText('falhou na verificação WebCrypto')
  await expect(loadCard.getByTestId('custody-load-error')).toContainText('a cadeia em tela permanece inalterada')
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('6')
  expect((await section.getByTestId('custody-ledger-sha256').innerText()).trim()).toBe(continuedSha)
  expect(await readChain()).toEqual(afterAppendChain)

  // 7) JSON malformado é rejeitado sem alterar a cadeia em tela
  await loadCard.getByTestId('custody-load-input').setInputFiles({
    name: 'malformado-hilc.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{ isto não é json', 'utf-8'),
  })
  await expect(loadCard.getByTestId('custody-load-error')).toContainText('não contém um JSON válido')
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('6')
  expect(await readChain()).toEqual(afterAppendChain)

  // 8) Esquema incompatível (artefato que não é livro-razão) é rejeitado
  await loadCard.getByTestId('custody-load-input').setInputFiles({
    name: 'manifesto-nao-e-livro-razao.json',
    mimeType: 'application/json',
    buffer: Buffer.from(manifestText, 'utf-8'),
  })
  await loadCard.getByTestId('custody-load-btn').click()
  await expect(loadCard.getByTestId('custody-load-error')).toContainText('Esquema inválido')
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('6')
  expect(await readChain()).toEqual(afterAppendChain)

  // 9) Recarregar um livro-razão válido substitui a cadeia em tela somente após verificação aprovada
  await loadCard.getByTestId('custody-load-input').setInputFiles({
    name: 'cadeia-exportada-hilc.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedText, 'utf-8'),
  })
  await loadCard.getByTestId('custody-load-btn').click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('5')
  expect((await section.getByTestId('custody-ledger-sha256').innerText()).trim()).toBe(exportedSha)
  expect(await readChain()).toEqual(exportedChain)

  // 10) 320px sem overflow horizontal
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})


test('comparação offline de livros-razão de custódia (HICL) verifica ambos via WebCrypto, relata prefixo, divergência e extensão, rejeita adulteração e respeita 320px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })
  const getApi = (path: string) =>
    page.request.get(path, { headers: { Origin: origin } })

  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})
  const aliasSentinel = 'SENTINELA_HICL_E2E_APELIDO_8401'
  const narrativeSentinel = 'SENTINELA_HICL_E2E_NARRATIVA_8402'
  const entryId = '88888888-8888-4888-8888-888888888804'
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

  const liveLedgerResp = await getApi('/api/personal/evidence/custody-ledger')
  expect(liveLedgerResp.status()).toBe(200)
  const liveLedgerText = await liveLedgerResp.text()
  const liveLedger = JSON.parse(liveLedgerText)
  expect(liveLedger.summary.total_artifacts).toBe(4)
  const attResp = await getApi('/api/personal/evidence/compliance-attestation')
  expect(attResp.status()).toBe(200)
  const liveAttText = await attResp.text()
  const manifestResp = await getApi('/api/personal/evidence/archival-dossier-manifest')
  expect(manifestResp.status()).toBe(200)
  const manifestText = await manifestResp.text()

  await page.evaluate(() => { location.hash = '#analise?secao=cadeia-custodia' })
  const section = page.locator('#cadeia-custodia')
  await expect(section).toBeVisible()
  const compareCard = section.getByTestId('custody-compare-card')
  await expect(compareCard.getByTestId('custody-compare-note')).toContainText('Compare dois livros-razão de custódia')
  await expect(compareCard.getByTestId('custody-compare-use-screen-a')).toBeDisabled()

  const downloadText = async (button: ReturnType<typeof section.getByRole> | ReturnType<typeof section.getByTestId>) => {
    const [dl] = await Promise.all([page.waitForEvent('download'), button.click()])
    let text = ''
    for await (const chunk of (await dl.createReadStream())!) text += chunk.toString('utf-8')
    return text
  }
  const jsonFile = (name: string, text: string) => ({ name, mimeType: 'application/json', buffer: Buffer.from(text, 'utf-8') })

  // Monta duas extensões distintas do livro-razão vivo (4 -> 5) pelo painel HIAL
  const appendCard = section.getByTestId('custody-append-card')
  const extendLive = async (artifactName: string, artifactText: string) => {
    await appendCard.getByTestId('custody-append-base-input').setInputFiles(jsonFile('hirs-livro-razao-vivo.json', liveLedgerText))
    await appendCard.getByTestId('custody-append-artifacts-input').setInputFiles(jsonFile(artifactName, artifactText))
    await appendCard.getByTestId('custody-append-btn').click()
    await expect(section.getByTestId('custody-ledger-total')).toHaveText('5')
    const text = await downloadText(section.getByRole('button', { name: 'Exportar cadeia de custódia (JSON)', exact: true }))
    await section.getByRole('button', { name: 'Limpar cadeia de custódia', exact: true }).click()
    await expect(section.getByTestId('custody-ledger-total')).toHaveCount(0)
    return text
  }
  const extAttText = await extendLive('extra-atestado-hicl.json', liveAttText)
  const extManifestText = await extendLive('extra-manifesto-hicl.json', manifestText)
  const extAtt = JSON.parse(extAttText)
  const extManifest = JSON.parse(extManifestText)
  expect(extAtt.entries.slice(0, 4).map((e: { entry_sha256: string }) => e.entry_sha256)).toEqual(liveLedger.entries.map((e: { entry_sha256: string }) => e.entry_sha256))

  const setSides = async (aName: string, aText: string, bName: string, bText: string) => {
    await compareCard.getByTestId('custody-compare-a-input').setInputFiles(jsonFile(aName, aText))
    await compareCard.getByTestId('custody-compare-b-input').setInputFiles(jsonFile(bName, bText))
    await compareCard.getByTestId('custody-compare-btn').click()
    await expect(compareCard.getByTestId('custody-compare-result')).toBeVisible()
  }

  // 1) Livros-razão idênticos
  await setSides('vivo-a-hicl.json', liveLedgerText, 'vivo-b-hicl.json', liveLedgerText)
  await expect(compareCard.getByTestId('custody-compare-valid-a')).toContainText('VÁLIDO')
  await expect(compareCard.getByTestId('custody-compare-valid-b')).toContainText('VÁLIDO')
  await expect(compareCard.getByTestId('custody-compare-relationship')).toHaveAttribute('data-relationship', 'identical')
  await expect(compareCard.getByTestId('custody-compare-prefix')).toHaveText('4')
  await expect(compareCard.getByTestId('custody-compare-divergence-index')).toHaveText('Nenhuma')
  await expect(compareCard.getByTestId('custody-compare-divergence')).toHaveCount(0)
  await expect(compareCard.getByTestId('custody-compare-only-a')).toHaveText('0')
  await expect(compareCard.getByTestId('custody-compare-only-b')).toHaveText('0')

  // 2) Extensão estrita: vivo (4) vs vivo + atestado (5)
  await setSides('vivo-a-hicl.json', liveLedgerText, 'extensao-atestado-hicl.json', extAttText)
  await expect(compareCard.getByTestId('custody-compare-relationship')).toHaveAttribute('data-relationship', 'a_strict_prefix_of_b')
  await expect(compareCard.getByTestId('custody-compare-prefix')).toHaveText('4')
  await expect(compareCard.getByTestId('custody-compare-divergence-index')).toHaveText('5')
  await expect(compareCard.getByTestId('custody-compare-count-a')).toHaveText('4')
  await expect(compareCard.getByTestId('custody-compare-count-b')).toHaveText('5')
  await expect(compareCard.getByTestId('custody-compare-only-a')).toHaveText('0')
  await expect(compareCard.getByTestId('custody-compare-only-b')).toHaveText('1')
  await expect(compareCard.getByTestId('custody-compare-divergence-a')).toContainText('Sem entrada neste índice')
  await expect(compareCard.getByTestId('custody-compare-divergence-b')).toContainText('extra-atestado-hicl.json')
  await expect(compareCard.getByTestId('custody-compare-divergence-b')).toContainText('compliance_attestation')
  await expect(compareCard.getByTestId('custody-compare-divergence-b')).toContainText(extAtt.entries[4].entry_sha256)

  // 3) Divergência: duas extensões distintas do mesmo prefixo
  await setSides('extensao-atestado-hicl.json', extAttText, 'extensao-manifesto-hicl.json', extManifestText)
  await expect(compareCard.getByTestId('custody-compare-relationship')).toHaveAttribute('data-relationship', 'divergent')
  await expect(compareCard.getByTestId('custody-compare-prefix')).toHaveText('4')
  await expect(compareCard.getByTestId('custody-compare-divergence-index')).toHaveText('5')
  await expect(compareCard.getByTestId('custody-compare-only-a')).toHaveText('1')
  await expect(compareCard.getByTestId('custody-compare-only-b')).toHaveText('1')
  const divA = compareCard.getByTestId('custody-compare-divergence-a')
  const divB = compareCard.getByTestId('custody-compare-divergence-b')
  await expect(divA).toContainText(extAtt.entries[4].artifact_label)
  await expect(divA).toContainText(extAtt.entries[4].artifact_kind)
  await expect(divA).toContainText(extAtt.entries[4].entry_sha256)
  await expect(divB).toContainText(extManifest.entries[4].artifact_label)
  await expect(divB).toContainText(extManifest.entries[4].artifact_kind)
  await expect(divB).toContainText(extManifest.entries[4].entry_sha256)
  expect(extAtt.entries[4].entry_sha256).not.toBe(extManifest.entries[4].entry_sha256)

  // Exportações JSON e HTML offline do resultado, com zero PII
  const cmpJsonText = await downloadText(compareCard.getByTestId('custody-compare-export-json'))
  const cmpJson = JSON.parse(cmpJsonText)
  expect(cmpJson.schema).toBe('hirs-ultra.analysis.custody-ledger-comparison/v1')
  expect(cmpJson.relationship).toBe('divergent')
  expect(cmpJson.shared_prefix_length).toBe(4)
  expect(cmpJson.first_divergence.index).toBe(5)
  expect(cmpJson.first_divergence.side_a.entry_sha256).toBe(extAtt.entries[4].entry_sha256)
  expect(cmpJson.first_divergence.side_b.artifact_kind).toBe(extManifest.entries[4].artifact_kind)
  const cmpHtmlText = await downloadText(compareCard.getByTestId('custody-compare-export-html'))
  expect(cmpHtmlText).toContain('Comparação Offline de Livros-Razão de Custódia (HICL)')
  expect(cmpHtmlText).toContain(extManifest.entries[4].entry_sha256)
  expect(cmpHtmlText.toLowerCase()).not.toContain('<script')
  for (const text of [cmpJsonText, cmpHtmlText, await compareCard.innerText()]) {
    expect(text).not.toContain(aliasSentinel)
    expect(text).not.toContain(narrativeSentinel)
  }

  // 4) Cadeia em tela como lado A vs extensão estrita como lado B
  const loadCard = section.getByTestId('custody-load-card')
  await loadCard.getByTestId('custody-load-input').setInputFiles(jsonFile('vivo-hicl.json', liveLedgerText))
  await loadCard.getByTestId('custody-load-btn').click()
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('4')
  await compareCard.getByTestId('custody-compare-use-screen-a').check()
  await expect(compareCard.getByTestId('custody-compare-a-input')).toBeDisabled()
  await expect(compareCard.getByTestId('custody-compare-selected')).toContainText('cadeia em tela')
  await compareCard.getByTestId('custody-compare-b-input').setInputFiles(jsonFile('extensao-manifesto-hicl.json', extManifestText))
  await compareCard.getByTestId('custody-compare-btn').click()
  await expect(compareCard.getByTestId('custody-compare-relationship')).toHaveAttribute('data-relationship', 'a_strict_prefix_of_b')
  await expect(compareCard.getByTestId('custody-compare-sides')).toContainText('cadeia-de-custodia-em-tela.json')
  await expect(compareCard.getByTestId('custody-compare-prefix')).toHaveText('4')
  await expect(section.getByTestId('custody-ledger-total')).toHaveText('4')
  await compareCard.getByTestId('custody-compare-use-screen-a').uncheck()

  // 5) Livro-razão adulterado é rejeitado: comparação bloqueada, só a validade é relatada
  const tampered = JSON.parse(extAttText)
  tampered.entries[2].artifact_label = 'adulterado-hicl.json'
  await setSides('vivo-a-hicl.json', liveLedgerText, 'adulterado-hicl.json', JSON.stringify(tampered))
  await expect(compareCard.getByTestId('custody-compare-error')).toContainText('Comparação bloqueada (HICL)')
  await expect(compareCard.getByTestId('custody-compare-valid-a')).toContainText('VÁLIDO')
  await expect(compareCard.getByTestId('custody-compare-valid-b')).toContainText('REPROVADO')
  await expect(compareCard.getByTestId('custody-compare-relationship')).toHaveAttribute('data-relationship', 'not_compared')
  await expect(compareCard.getByTestId('custody-compare-prefix')).toHaveCount(0)
  await expect(compareCard.getByTestId('custody-compare-divergence')).toHaveCount(0)

  // JSON malformado é rejeitado
  await compareCard.getByTestId('custody-compare-b-input').setInputFiles(jsonFile('malformado-hicl.json', '{ isto não é json'))
  await expect(compareCard.getByTestId('custody-compare-error')).toContainText('não contém um JSON válido')
  await expect(compareCard.getByTestId('custody-compare-result')).toHaveCount(0)

  // 6) 320px sem overflow horizontal
  await compareCard.getByTestId('custody-compare-b-input').setInputFiles(jsonFile('extensao-manifesto-hicl.json', extManifestText))
  await compareCard.getByTestId('custody-compare-a-input').setInputFiles(jsonFile('extensao-atestado-hicl.json', extAttText))
  await compareCard.getByTestId('custody-compare-btn').click()
  await expect(compareCard.getByTestId('custody-compare-relationship')).toHaveAttribute('data-relationship', 'divergent')
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})


test('Lote Accelerated 01: navegação agrupada/buscável, atalhos do painel, inclusão HIAT→HIUA, filtros descritivos, cópia de digests, CSV de invariantes e 320px', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })

  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})
  const aliasSentinel = 'SENTINELA_ACC01_APELIDO_9101'
  const narrativeSentinel = 'SENTINELA_ACC01_NARRATIVA_9102'
  const entryId = '99999999-9999-4999-8999-999999999901'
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

  // 1) Atalhos diretos no Painel (#painel) para Custódia e Conformidade
  await page.reload({ waitUntil: 'networkidle' })
  await page.evaluate(() => { location.hash = '#painel' })
  const shortcuts = page.locator('.analysis-shortcut')
  await expect(shortcuts.getByRole('link', { name: 'Abrir dossiê consolidado' })).toBeVisible()
  await expect(shortcuts.getByRole('link', { name: 'Abrir cadeia de custódia' })).toBeVisible()
  await expect(shortcuts.getByRole('link', { name: 'Abrir conformidade científica' })).toBeVisible()

  await shortcuts.getByRole('link', { name: 'Abrir conformidade científica' }).click()
  const compSection = page.locator('#conformidade-cientifica')
  await expect(compSection).toBeVisible()

  // 2) Navegação agrupada, busca de seções, indicador aria-current e sincronização de hash
  const toolbar = page.getByTestId('analysis-section-toolbar')
  await expect(toolbar).toBeVisible()
  await toolbar.getByTestId('analysis-section-group-integridade').click()
  await expect(toolbar.getByTestId('analysis-section-group-integridade')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('a.section-jump-link', { hasText: 'Cadeia de custódia' })).toHaveCount(1)
  await expect(page.locator('a.section-jump-link', { hasText: 'Auditoria longitudinal' })).toHaveCount(0)

  await toolbar.getByTestId('analysis-section-search').fill('custódia')
  await expect(page.locator('a.section-jump-link')).toHaveCount(1)
  await page.locator('a.section-jump-link', { hasText: 'Cadeia de custódia' }).click()
  await expect(page.locator('a.section-jump-link', { hasText: 'Cadeia de custódia' })).toHaveAttribute('aria-current', 'location')
  expect(await page.evaluate(() => location.hash)).toBe('#analise?secao=cadeia-custodia')
  await toolbar.getByTestId('analysis-section-clear').click()
  await expect(toolbar.getByTestId('analysis-section-group-todas')).toHaveAttribute('aria-pressed', 'true')

  // Botão Voltar ao topo
  const custodySection = page.locator('#cadeia-custodia')
  await custodySection.getByTestId('custody-back-to-top').click()
  expect(await page.evaluate(() => location.hash)).toBe('#analise')

  // 3) Integração HIAT → HIAG/HIUA (1 clique): adicionar pacote HIAB e atestado HIAT à cadeia em tela
  await custodySection.getByRole('button', { name: 'Adicionar pacote atual à cadeia' }).click()
  await expect(custodySection.getByTestId('custody-ledger-total')).toHaveText('1')
  await custodySection.getByTestId('custody-add-live-attestation-btn').click()
  await expect(custodySection.getByTestId('custody-ledger-total')).toHaveText('2')
  await expect(custodySection.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(2)

  // 4) Filtros descritivos na tabela da cadeia de custódia (preservando a cadeia completa)
  await custodySection.getByTestId('custody-filter-kind').selectOption('compliance_attestation')
  await expect(custodySection.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(1)
  await expect(custodySection.getByTestId('custody-filter-count')).toContainText('Exibindo 1 de 2')
  await custodySection.getByTestId('custody-filter-search').fill('inexistente-xyz')
  await expect(custodySection.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(0)
  await custodySection.getByTestId('custody-filter-clear').click()
  await expect(custodySection.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(2)

  // 5) Cópia acessível de digests SHA-256 (com feedback role="status")
  await custodySection.getByTestId('copy-custody-sha256').click()
  await expect(custodySection.locator('[role="status"]').filter({ hasText: 'ledger_sha256' }).first()).toBeVisible()

  // 6) Filtros descritivos de invariantes, exportação CSV sem PII e botão Anexar HIAT a partir da seção HIAT
  await expect(compSection.getByTestId('compliance-attestation-table').locator('tbody tr')).toHaveCount(7)
  await compSection.getByTestId('compliance-filter-required').check()
  await expect(compSection.getByTestId('compliance-attestation-table').locator('tbody tr')).toHaveCount(6)
  await expect(compSection.getByTestId('compliance-filter-count')).toContainText('Exibindo 6 de 7')
  await compSection.getByTestId('compliance-filter-clear').click()
  await expect(compSection.getByTestId('compliance-attestation-table').locator('tbody tr')).toHaveCount(7)

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    compSection.getByTestId('compliance-export-csv-btn').click(),
  ])
  let csvText = ''
  for await (const chunk of (await csvDownload.createReadStream())!) csvText += chunk.toString('utf-8')
  expect(csvText).toContain('invariant_id,title_pt,required,status,evidence_summary_pt,observed_counts,attestation_sha256')
  expect(csvText).toContain('zero_pii_exposure_contract')
  expect(csvText).not.toContain(aliasSentinel)
  expect(csvText).not.toContain(narrativeSentinel)

  await compSection.getByTestId('copy-attestation-sha256').click()
  await expect(compSection.locator('[role="status"]').filter({ hasText: 'attestation_sha256' }).first()).toBeVisible()

  // Anexar HIAT via botão na seção HIAT (HIUA preserva as 2 entradas anteriores → 3)
  await compSection.getByTestId('compliance-append-to-custody-btn').click()
  await expect(custodySection.getByTestId('custody-ledger-total')).toHaveText('3')

  // 7) Layout seguro a 320px (sem overflow horizontal) e sem inline style= nos controles adicionados
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})

test('Lote Accelerated 02: HIAC na cadeia de custódia e reconciliação determinística de proveniência (HIRP) com paridade WebCrypto ↔ CLI Python', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/', { waitUntil: 'networkidle' })

  const origin = new URL(page.url()).origin
  const post = (path: string, body: unknown) =>
    page.request.post(path, { data: body, headers: { Origin: origin } })

  await page.request.delete('/api/data', { headers: { Origin: origin } })
  await post('/api/personal/revoke', {})
  const aliasSentinel = 'SENTINELA_ACC02_APELIDO_9201'
  const narrativeSentinel = 'SENTINELA_ACC02_NARRATIVA_9202'
  const entryId = '99999999-9999-4999-8999-999999999902'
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

  await page.reload({ waitUntil: 'networkidle' })
  await page.evaluate(() => { location.hash = '#analise?secao=reconciliacao-proveniencia' })

  const recSection = page.locator('#reconciliacao-proveniencia')
  await expect(recSection).toBeVisible()
  await expect(recSection.getByTestId('reconciliation-abstention')).toContainText('Abstenção científica explícita')

  // 1) HIAC 1-clique na cadeia de custódia e filtro descritivo por atlas_domain_coverage
  const custodySection = page.locator('#cadeia-custodia')
  await custodySection.getByTestId('custody-add-live-hiac-btn').click()
  await expect(custodySection.getByTestId('custody-ledger-total')).toHaveText('1')
  await custodySection.getByTestId('custody-filter-kind').selectOption('atlas_domain_coverage')
  await expect(custodySection.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(1)
  await custodySection.getByTestId('custody-filter-clear').click()

  // 2) Reconciliação determinística 1-clique do kit vivo completo (HICP + HIAE + HIAB + HIAT + HIAC + HIAG)
  await recSection.getByTestId('reconciliation-run-live-btn').click()
  await expect(recSection.getByTestId('reconciliation-valid-state')).toContainText('CONCILIADO')
  await expect(recSection.getByTestId('reconciliation-artifact-count')).toHaveText('8 / 8')
  await expect(recSection.getByTestId('reconciliation-anchors-count')).toContainText('6 conciliadas / 0 divergentes')
  const browserReconciliationSha = (await recSection.getByTestId('reconciliation-sha256').innerText()).trim()
  expect(browserReconciliationSha).toMatch(/^[0-9a-f]{64}$/)

  await recSection.getByTestId('copy-reconciliation-sha256').click()
  await expect(recSection.locator('[role="status"]').filter({ hasText: 'reconciliation_sha256' }).first()).toBeVisible()

  // 3) Exportação JSON e HTML sem exposição de alias/narrative
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    recSection.getByTestId('reconciliation-export-json-btn').click(),
  ])
  let jsonText = ''
  for await (const chunk of (await jsonDownload.createReadStream())!) jsonText += chunk.toString('utf-8')
  const exportedRec = JSON.parse(jsonText)
  expect(exportedRec.schema).toBe('hirs-ultra.analysis.provenance-reconciliation/v1')
  expect(exportedRec.reconciliation_valid).toBe(true)
  expect(exportedRec.reconciliation_sha256).toBe(browserReconciliationSha)
  expect(jsonText).not.toContain(aliasSentinel)
  expect(jsonText).not.toContain(narrativeSentinel)

  const [htmlDownload] = await Promise.all([
    page.waitForEvent('download'),
    recSection.getByTestId('reconciliation-export-html-btn').click(),
  ])
  let htmlText = ''
  for await (const chunk of (await htmlDownload.createReadStream())!) htmlText += chunk.toString('utf-8')
  expect(htmlText).toContain('CONCILIADO')
  expect(htmlText).toContain(browserReconciliationSha)
  expect(htmlText).not.toContain(aliasSentinel)
  expect(htmlText).not.toContain(narrativeSentinel)

  // 4) Paridade byte a byte Rust ↔ WebCrypto ↔ CLI Python para HIAC e HIRP
  const liveBundle = await (await page.request.get('/api/personal/evidence/reproducibility-bundle')).json()
  const liveHiac = await (await page.request.get('/api/personal/evidence/atlas-domain-coverage')).json()
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs')
  const osMod = await import('node:os')
  const pathMod = await import('node:path')
  const { execFileSync } = await import('node:child_process')
  const tmpDir = mkdtempSync(pathMod.join(osMod.tmpdir(), 'hirs-hirp-parity-'))
  try {
    const dp = pathMod.join(tmpDir, 'dossie-hicp-vivo.json')
    const mp = pathMod.join(tmpDir, 'manifesto-hiae-vivo.json')
    const bp = pathMod.join(tmpDir, 'pacote-hiab-vivo.json')
    const ap = pathMod.join(tmpDir, 'atestado-hiat-vivo.json')
    const hp = pathMod.join(tmpDir, 'cobertura-hiac-vivo.json')
    const lp = pathMod.join(tmpDir, 'cadeia-hiag-viva.json')
    writeFileSync(dp, JSON.stringify(liveBundle.consolidated_dossier), 'utf-8')
    writeFileSync(mp, JSON.stringify(liveBundle.manifest), 'utf-8')
    writeFileSync(bp, JSON.stringify(liveBundle), 'utf-8')
    writeFileSync(ap, JSON.stringify(liveBundle.compliance_attestation), 'utf-8')
    writeFileSync(hp, JSON.stringify(liveHiac), 'utf-8')

    const pyScript = pathMod.resolve(process.cwd(), '../scripts/verify_consolidated_dossier.py')
    const hiacCli = execFileSync('python3', [pyScript, '--verify-atlas-coverage', hp, '--json'], { encoding: 'utf-8' })
    const hiacVer = JSON.parse(hiacCli)
    expect(hiacVer.atlas_coverage_valid).toBe(true)
    expect(hiacVer.recomputed_atlas_coverage_sha256).toBe(liveHiac.atlas_coverage_sha256)

    const ledgerCli = execFileSync('python3', [pyScript, '--batch-audit', dp, mp, bp, ap, hp, '--json'], { encoding: 'utf-8' })
    writeFileSync(lp, ledgerCli, 'utf-8')

    const recCli = execFileSync(
      'python3',
      [pyScript, '--reconcile-artifacts', dp, mp, bp, ap, hp, lp, '--json'],
      { encoding: 'utf-8' },
    )
    const pyRec = JSON.parse(recCli)
    expect(pyRec.reconciliation_valid).toBe(true)

    // Enviar os mesmos 6 arquivos exatos ao seletor local do navegador para comprovar paridade byte a byte WebCrypto ↔ CLI Python
    await recSection.getByTestId('reconciliation-files-input').setInputFiles([dp, mp, bp, ap, hp, lp])
    await expect(recSection.getByTestId('reconciliation-status')).toContainText('Reconciliação local concluída')
    await expect(recSection.getByTestId('reconciliation-valid-state')).toContainText('CONCILIADO')
    const browserFileSha = (await recSection.getByTestId('reconciliation-sha256').innerText()).trim()
    expect(browserFileSha).toBe(pyRec.reconciliation_sha256)
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }

  // 5) Layout seguro a 320px e zero style= inline em #reconciliacao-proveniencia
  const inlineStyles = await recSection.locator('[style]').count()
  expect(inlineStyles).toBe(0)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})

test('Lote Accelerated 03: paridade canônica HICG + HISI Rust ↔ Python CLI ↔ WebCrypto, custódia e reconciliação de 8 artefatos', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/', { waitUntil: 'networkidle' })
  const origin = new URL(page.url()).origin
  const post = (url: string, data: unknown) =>
    page.request.post(url, { data, headers: { Origin: origin } })

  const aliasSentinel = 'AliasPrivadoBatch03NaoExpor'
  const narrativeSentinel = 'NarrativaPrivadaBatch03NaoExpor'
  const entryId = '99999999-9999-4999-8999-999999999903'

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

  await page.reload({ waitUntil: 'networkidle' })
  await page.evaluate(() => { location.hash = '#analise?secao=cadeia-custodia' })

  // 1) Anexar HICG e HISI vivos em 1 clique à cadeia de custódia e filtrar por ambos os tipos
  const custodySection = page.locator('#cadeia-custodia')
  await expect(custodySection).toBeVisible()
  await custodySection.getByTestId('custody-add-live-hicg-btn').click()
  await expect(custodySection.getByTestId('custody-ledger-total')).toHaveText('1')
  await custodySection.getByTestId('custody-add-live-hisi-btn').click()
  await expect(custodySection.getByTestId('custody-ledger-total')).toHaveText('2')

  await custodySection.getByTestId('custody-filter-kind').selectOption('consent_governance_audit')
  await expect(custodySection.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(1)
  await custodySection.getByTestId('custody-filter-kind').selectOption('structural_integrity_audit')
  await expect(custodySection.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(1)
  await custodySection.getByTestId('custody-filter-clear').click()
  await expect(custodySection.getByTestId('custody-ledger-table').locator('tbody tr')).toHaveCount(2)

  // 2) Paridade canônica byte a byte Rust ↔ Python CLI ↔ WebCrypto para HICG, HISI e kit completo de 8 artefatos
  const liveBundle = await (await page.request.get('/api/personal/evidence/reproducibility-bundle')).json()
  const liveHiac = await (await page.request.get('/api/personal/evidence/atlas-domain-coverage')).json()
  const liveHicg = await (await page.request.get('/api/personal/evidence/consent-governance-audit')).json()
  const liveHisi = await (await page.request.get('/api/personal/evidence/structural-integrity-audit')).json()

  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs')
  const osMod = await import('node:os')
  const pathMod = await import('node:path')
  const { execFileSync } = await import('node:child_process')
  const tmpDir = mkdtempSync(pathMod.join(osMod.tmpdir(), 'hirs-batch03-parity-'))
  try {
    const dp = pathMod.join(tmpDir, 'dossie-hicp-vivo.json')
    const mp = pathMod.join(tmpDir, 'manifesto-hiae-vivo.json')
    const bp = pathMod.join(tmpDir, 'pacote-hiab-vivo.json')
    const ap = pathMod.join(tmpDir, 'atestado-hiat-vivo.json')
    const hp = pathMod.join(tmpDir, 'cobertura-hiac-vivo.json')
    const gp = pathMod.join(tmpDir, 'governanca-hicg-viva.json')
    const sp = pathMod.join(tmpDir, 'integridade-hisi-viva.json')
    const lp = pathMod.join(tmpDir, 'cadeia-hiag-viva.json')
    writeFileSync(dp, JSON.stringify(liveBundle.consolidated_dossier), 'utf-8')
    writeFileSync(mp, JSON.stringify(liveBundle.manifest), 'utf-8')
    writeFileSync(bp, JSON.stringify(liveBundle), 'utf-8')
    writeFileSync(ap, JSON.stringify(liveBundle.compliance_attestation), 'utf-8')
    writeFileSync(hp, JSON.stringify(liveHiac), 'utf-8')
    writeFileSync(gp, JSON.stringify(liveHicg), 'utf-8')
    writeFileSync(sp, JSON.stringify(liveHisi), 'utf-8')

    const pyScript = pathMod.resolve(process.cwd(), '../scripts/verify_consolidated_dossier.py')
    const hicgCli = JSON.parse(execFileSync('python3', [pyScript, '--verify-consent-governance', gp, '--json'], { encoding: 'utf-8' }))
    expect(hicgCli.governance_valid).toBe(true)
    expect(hicgCli.recomputed_governance_sha256).toBe(liveHicg.governance_sha256)

    const hisiCli = JSON.parse(execFileSync('python3', [pyScript, '--verify-structural-integrity', sp, '--json'], { encoding: 'utf-8' }))
    expect(hisiCli.structural_integrity_valid).toBe(true)
    expect(hisiCli.recomputed_structural_integrity_sha256).toBe(liveHisi.structural_integrity_sha256)

    const ledgerCli = execFileSync('python3', [pyScript, '--batch-audit', dp, mp, bp, ap, hp, gp, sp, '--json'], { encoding: 'utf-8' })
    writeFileSync(lp, ledgerCli, 'utf-8')

    const pyRec = JSON.parse(
      execFileSync('python3', [pyScript, '--reconcile-artifacts', dp, mp, bp, ap, hp, gp, sp, lp, '--json'], { encoding: 'utf-8' }),
    )
    expect(pyRec.reconciliation_valid).toBe(true)
    expect(pyRec.summary.total_artifacts).toBe(8)
    expect(pyRec.summary.reconciled_anchors).toBe(6)
    const pyCheckIds = pyRec.coverage_checks.map((c: { check_id: string }) => c.check_id)
    expect(pyCheckIds).toContain('hicg_vs_hicp_counts')
    expect(pyCheckIds).toContain('hicg_vs_hiat_consent_invariant')
    expect(pyCheckIds).toContain('hisi_vs_hicp_counts')
    expect(pyCheckIds).toContain('hisi_vs_hiat_structural_invariant')

    const recSection = page.locator('#reconciliacao-proveniencia')
    await page.evaluate(() => { location.hash = '#analise?secao=reconciliacao-proveniencia' })
    await expect(recSection).toBeVisible()
    await recSection.getByTestId('reconciliation-files-input').setInputFiles([dp, mp, bp, ap, hp, gp, sp, lp])
    await expect(recSection.getByTestId('reconciliation-status')).toContainText('Reconciliação local concluída')
    await expect(recSection.getByTestId('reconciliation-valid-state')).toContainText('CONCILIADO')
    await expect(recSection.getByTestId('reconciliation-artifact-count')).toHaveText('8 / 8')
    const browserFileSha = (await recSection.getByTestId('reconciliation-sha256').innerText()).trim()
    expect(browserFileSha).toBe(pyRec.reconciliation_sha256)
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }

  // 3) Zero style= inline em #cadeia-custodia e layout seguro a 320px
  expect(await custodySection.locator('[style]').count()).toBe(0)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(150)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

  expect((await post('/api/personal/revoke', {})).status()).toBe(204)
  expect(errors).toEqual([])
})


test('Lote Accelerated 04: verificação offline WebCrypto de auditorias de catálogos (referências e protocolos)', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE04_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())

  await page.goto('/#analise?secao=auditoria-catalogos')
  const section = page.locator('#auditoria-catalogos')
  await expect(section).toBeVisible()

  const validAudit = await page.evaluate(async () => {
    const base = {
      abstention_statement: 'Auditoria estritamente descritiva de metadados sintéticos. Sem inferência.',
      private_fields_excluded: ['personal_entries.narrative', 'personal_profile.alias'],
      schema: 'hirs-ultra.analysis.scientific-reference-audit/v1',
      structural_errors: [],
      summary: {
        ontology_sources_total: 201,
        shared_normalized_locators_count: 6,
        structural_errors_count: 0,
        structural_integrity_valid: true,
      },
      version: '1.0.0',
    }
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(base)))
    const sha = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
    return { ...base, audit_sha256: sha }
  })

  const fileInput = section.getByTestId('catalog-audit-file-input')
  await fileInput.setInputFiles({
    name: 'auditoria-referencias-sintetica.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(validAudit), 'utf-8'),
  })

  await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
  await expect(section.getByTestId('catalog-audit-sha256')).toHaveText(validAudit.audit_sha256)
  await expect(section.getByTestId('catalog-audit-export-json-btn')).toBeVisible()
  await expect(section.getByTestId('catalog-audit-export-html-btn')).toBeVisible()

  const tampered = { ...validAudit, summary: { ...validAudit.summary, ontology_sources_total: 999 } }
  await fileInput.setInputFiles({
    name: 'auditoria-referencias-adulterada.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tampered), 'utf-8'),
  })
  await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria adulterada ou inválida (WebCrypto FALHA)')

  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )

  expect(errors).toEqual([])
})


test('Lote Accelerated 05: custódia HIAG, reconciliação HIRP de auditorias de catálogos (CLI ↔ WebCrypto) e responsividade 320 px', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE05_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())

  const { mkdtempSync, readFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync } = await import('node:child_process')
  const currentDir = dirname(fileURLToPath(import.meta.url))
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote05-'))
  try {
    const repoRoot = join(currentDir, '..', '..')
    const govScript = join(repoRoot, 'scripts', 'audit_catalog_governance.py')
    execFileSync('python3', [govScript, '--write-bundle-dir', tmpDir, '--json'], { encoding: 'utf-8' })

    const ontPath = join(tmpDir, 'ontology-integrity-audit.json')
    const refPath = join(tmpDir, 'scientific-reference-audit.json')
    const protPath = join(tmpDir, 'protocol-indicator-audit.json')
    const ledgerPath = join(tmpDir, 'catalog-custody-ledger.json')
    const pyRecPath = join(tmpDir, 'catalog-provenance-reconciliation.json')

    const ontJson = JSON.parse(readFileSync(ontPath, 'utf-8'))
    const pyRec = JSON.parse(readFileSync(pyRecPath, 'utf-8'))
    expect(pyRec.reconciliation_valid).toBe(true)

    // 1) Verifica auditoria viva da ontologia offline via WebCrypto e anexa em 1 clique à cadeia HIAG
    await page.goto('/#analise?secao=auditoria-catalogos')
    const catSection = page.locator('#auditoria-catalogos')
    await expect(catSection).toBeVisible()
    await catSection.getByTestId('catalog-audit-file-input').setInputFiles(ontPath)
    await expect(catSection.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
    await expect(catSection.getByTestId('catalog-audit-sha256')).toHaveText(ontJson.audit_sha256)

    const appendBtn = catSection.getByTestId('catalog-audit-append-custody-btn')
    await expect(appendBtn).toBeVisible()
    await appendBtn.click()

    const custodySection = page.locator('#cadeia-custodia')
    await expect(custodySection).toBeVisible()
    await custodySection.getByTestId('custody-filter-kind').selectOption('ontology_integrity_audit')
    await expect(custodySection).toContainText('ontology-integrity-audit.json')
    expect(await custodySection.locator('[style]').count()).toBe(0)

    // 2) Reconciliação HIRP offline (3 auditorias de catálogos + livro-razão HIAG) com paridade byte a byte CLI ↔ WebCrypto
    const recSection = page.locator('#reconciliacao-proveniencia')
    await page.evaluate(() => { location.hash = '#analise?secao=reconciliacao-proveniencia' })
    await expect(recSection).toBeVisible()
    await recSection.getByTestId('reconciliation-files-input').setInputFiles([ontPath, refPath, protPath, ledgerPath])
    await expect(recSection.getByTestId('reconciliation-status')).toContainText('Reconciliação local concluída')
    await expect(recSection.getByTestId('reconciliation-valid-state')).toContainText('CONCILIADO')
    await expect(recSection.getByTestId('reconciliation-artifact-count')).toHaveText('4 / 4')
    const browserRecSha = (await recSection.getByTestId('reconciliation-sha256').innerText()).trim()
    expect(browserRecSha).toBe(pyRec.reconciliation_sha256)

    // 3) Zero style= inline e responsividade 320px
    expect(await catSection.locator('[style]').count()).toBe(0)
    expect(await recSection.locator('[style]').count()).toBe(0)
    await page.setViewportSize({ width: 320, height: 740 })
    await page.waitForTimeout(120)
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }

  expect((await page.request.post('/api/personal/revoke', { headers: { Origin: baseURL! }, data: {} })).status()).toBe(204)
  expect(errors).toEqual([])
})
