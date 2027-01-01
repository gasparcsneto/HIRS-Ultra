import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { expect, openPage, openSavedMemoryWithControlledClock, test, verifyWidths, visit } from './helpers'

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
