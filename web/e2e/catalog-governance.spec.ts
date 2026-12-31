import { expect, test } from './helpers'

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


test('Lote Accelerated 06: verificação WebCrypto de catalog-governance-summary/v1, auditoria de catálogos auxiliares (A3), HIRP 5 artefatos, exportações e 320 px', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE06_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())

  const { mkdtempSync, readFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync } = await import('node:child_process')
  const currentDir = dirname(fileURLToPath(import.meta.url))
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote06-'))
  try {
    const repoRoot = join(currentDir, '..', '..')
    const govScript = join(repoRoot, 'scripts', 'audit_catalog_governance.py')
    execFileSync('python3', [govScript, '--include-auxiliary', '--write-bundle-dir', tmpDir, '--json'], { encoding: 'utf-8' })

    const ontPath = join(tmpDir, 'ontology-integrity-audit.json')
    const refPath = join(tmpDir, 'scientific-reference-audit.json')
    const protPath = join(tmpDir, 'protocol-indicator-audit.json')
    const auxPath = join(tmpDir, 'auxiliary-catalog-audit.json')
    const ledgerPath = join(tmpDir, 'catalog-custody-ledger.json')
    const pyRecPath = join(tmpDir, 'catalog-provenance-reconciliation.json')
    const summaryPath = join(tmpDir, 'catalog-governance-summary.json')

    const summaryJson = JSON.parse(readFileSync(summaryPath, 'utf-8'))
    const auxJson = JSON.parse(readFileSync(auxPath, 'utf-8'))
    const pyRec = JSON.parse(readFileSync(pyRecPath, 'utf-8'))
    expect(pyRec.reconciliation_valid).toBe(true)

    // 1) Verificação WebCrypto de catalog-governance-summary/v1 em #auditoria-catalogos
    await page.goto('/#analise?secao=auditoria-catalogos')
    const catSection = page.locator('#auditoria-catalogos')
    await expect(catSection).toBeVisible()
    const fileInput = catSection.getByTestId('catalog-audit-file-input')
    await fileInput.setInputFiles(summaryPath)

    await expect(catSection.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
    await expect(catSection.getByTestId('catalog-audit-sha256')).toHaveText(summaryJson.summary_sha256)
    await expect(catSection.getByTestId('catalog-governance-details')).toBeVisible()
    await expect(catSection.getByTestId('catalog-gov-custody-sha')).toHaveText(summaryJson.custody_ledger_sha256)
    await expect(catSection.getByTestId('catalog-gov-reconciliation-sha')).toHaveText(summaryJson.reconciliation_sha256)
    await expect(catSection.getByTestId('catalog-audit-export-json-btn')).toBeVisible()
    await expect(catSection.getByTestId('catalog-audit-export-html-btn')).toBeVisible()
    await expect(catSection.getByTestId('catalog-audit-export-csv-btn')).toBeVisible()

    // 2) Rejeição de catalog-governance-summary/v1 adulterado
    const tamperedSummary = {
      ...summaryJson,
      summary: { ...summaryJson.summary, auxiliary_modules_total: 999 },
    }
    await fileInput.setInputFiles({
      name: 'catalog-governance-summary-adulterado.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(tamperedSummary), 'utf-8'),
    })
    await expect(catSection.getByTestId('catalog-audit-status')).toContainText('Auditoria adulterada ou inválida (WebCrypto FALHA)')

    // 3) Verificação WebCrypto de auxiliary-catalog-audit/v1
    await fileInput.setInputFiles(auxPath)
    await expect(catSection.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
    await expect(catSection.getByTestId('catalog-audit-sha256')).toHaveText(auxJson.audit_sha256)

    // 4) Reconciliação HIRP de 5 artefatos (ont + ref + prot + aux + ledger) com paridade byte a byte CLI ↔ WebCrypto
    const recSection = page.locator('#reconciliacao-proveniencia')
    await page.evaluate(() => { location.hash = '#analise?secao=reconciliacao-proveniencia' })
    await expect(recSection).toBeVisible()
    await recSection.getByTestId('reconciliation-files-input').setInputFiles([ontPath, refPath, protPath, auxPath, ledgerPath])
    await expect(recSection.getByTestId('reconciliation-status')).toContainText('Reconciliação local concluída')
    await expect(recSection.getByTestId('reconciliation-valid-state')).toContainText('CONCILIADO')
    await expect(recSection.getByTestId('reconciliation-artifact-count')).toHaveText('5 / 5')
    const browserRecSha = (await recSection.getByTestId('reconciliation-sha256').innerText()).trim()
    expect(browserRecSha).toBe(pyRec.reconciliation_sha256)

    // 5) Zero style= inline e responsividade 320 px em #auditoria-catalogos e #reconciliacao-proveniencia
    await page.evaluate(() => { location.hash = '#analise?secao=auditoria-catalogos' })
    await fileInput.setInputFiles(summaryPath)
    await expect(catSection.getByTestId('catalog-governance-details')).toBeVisible()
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

test('Lote Accelerated 07: verificação offline WebCrypto de auditoria dos catálogos operacionais (operational-catalogs-audit/v1)', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: 'SENTINELA_LOTE07_ALIAS', accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())

  await page.goto('/#analise?secao=auditoria-catalogos')
  const section = page.locator('#auditoria-catalogos')
  await expect(section).toBeVisible()

  const validOperationalAudit = await page.evaluate(async () => {
    const base = {
      abstention_statement: 'Auditoria determinística estritamente descritiva dos 14 catálogos operacionais sintéticos. Sem inferência.',
      private_fields_excluded: ['personal_entries.narrative', 'personal_profile.alias'],
      schema: 'hirs-ultra.analysis.operational-catalogs-audit/v1',
      structural_errors: [],
      summary: {
        catalogs_audited_total: 14,
        catalogs_present_total: 14,
        curation_candidates_total: 45,
        dangling_indicator_refs_count: 0,
        dangling_lineage_refs_count: 0,
        dangling_ontology_refs_count: 0,
        duplicate_ids_count: 0,
        hmaa_binary_tasks_total: 44,
        hmaa_guide_variants_total: 540,
        ontology_nodes_indexed: 1200,
        skae_candidates_total: 267,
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
    name: 'auditoria-operacionais-sintetica.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(validOperationalAudit), 'utf-8'),
  })

  await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
  await expect(section.getByTestId('catalog-audit-sha256')).toHaveText(validOperationalAudit.audit_sha256)
  await expect(section.getByTestId('catalog-audit-export-json-btn')).toBeVisible()
  await expect(section.getByTestId('catalog-audit-export-html-btn')).toBeVisible()

  const tampered = {
    ...validOperationalAudit,
    summary: { ...validOperationalAudit.summary, skae_candidates_total: 9999 },
  }
  await fileInput.setInputFiles({
    name: 'auditoria-operacionais-adulterada.json',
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
