import { expect, test } from './helpers'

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

