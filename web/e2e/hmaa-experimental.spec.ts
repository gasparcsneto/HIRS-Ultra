import { readFile } from 'node:fs/promises'
import { expect, openPage, test, visit } from './helpers'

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
