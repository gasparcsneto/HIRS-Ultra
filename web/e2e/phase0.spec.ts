import { readFile } from 'node:fs/promises'
import { expect, test as anonymous, type Page } from '@playwright/test'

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

async function visit(page: Page, link: string) {
  await page.getByRole('navigation').getByRole('link', { name: link, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: link })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
}

test('registra, persiste, exporta e exclui uma execução sintética', async ({ page, request, baseURL }) => {
  const reset = await request.delete('/api/data', { headers: { Origin: baseURL! } })
  expect(reset.status()).toBe(204)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Laboratório de\s*identidade humana/)
  await visit(page, 'Registro de instrumentos')
  await expect(page.getByRole('heading', { name: 'Índice de Bem-Estar da OMS (WHO-5)' })).toBeVisible()
  await expect(page.getByText('Aplicação bloqueada', { exact: false })).toHaveCount(2)
  await visit(page, 'Human Identity Atlas')
  await expect(page.getByText('50 de 50 macrodomínios', { exact: false })).toBeVisible()
  await page.getByRole('searchbox').fill('atencao')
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
  await page.goto('/')
  await visit(page, 'Comparação de modelos')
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
  await page.getByLabel('Atividade').selectOption('trajetoria')
  await page.getByRole('combobox', { name: 'Contexto', exact: true }).selectOption('estudo')
  await page.getByLabel('Meu registro').fill('Narrativa sintética para testar o diário.')
  await page.getByRole('button', { name: 'Salvar registro' }).click()
  await expect(page.getByText('1 registro local.', { exact: false })).toBeVisible()
  await page.locator('summary').filter({ hasText: 'Entrevista autobiográfica' }).click()
  await expect(page.getByText('Narrativa sintética para testar o diário.')).toBeVisible()

  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Revogar pesquisa pessoal' }).click()
  await expect(page.getByRole('heading', { name: 'Renovar consentimento' })).toBeVisible()
  const waitForDownload = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Exportar dados locais' }).click()
  const download = await waitForDownload
  const data = JSON.parse(await readFile(await download.path(), 'utf8'))
  expect(data.personal_research.entries).toHaveLength(1)
  expect(data.personal_research.sessions[0].status).toBe('aguarda_autorizacao')
  expect(data.personal_research.profile.active).toBe(false)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Excluir pesquisa pessoal' }).click()
  await expect(page.getByRole('heading', { name: 'Cadastro local' })).toBeVisible()
})

test('mostra a decisão dos agentes de curadoria', async ({ page }) => {
  await page.goto('/')
  await visit(page, 'Registro de instrumentos')
  await page.getByRole('button', { name: 'Consultar revisão de curadoria' }).click()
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
  expect(JSON.stringify(data)).not.toContain('Marca sintética isolada')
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
