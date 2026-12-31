import { expect, test } from './helpers'

async function readDownload(download: import('@playwright/test').Download): Promise<string> {
  let text = ''
  for await (const chunk of (await download.createReadStream())!) text += chunk.toString('utf8')
  return text
}

test('Lote Accelerated 11: anexos de unified-matrix-summary/v1 e curriculum-matrix/v1 ao pacote arquivável e leitura no comparador de snapshots', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const post = (url: string, data: unknown) => page.request.post(url, { data, headers: { Origin: baseURL! } })

  await page.request.delete('/api/data', { headers: { Origin: baseURL! } })
  await post('/api/personal/revoke', {})
  const aliasSentinel = 'SENTINELA_LOTE11_APELIDO_3131'
  const narrativeSentinel = 'SENTINELA_LOTE11_NARRATIVA_4141'
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: '99999999-9999-4999-8999-999999999911',
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)

  const { mkdtempSync, readFileSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync, spawnSync } = await import('node:child_process')
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote11-'))
  try {
    const unifiedPath = join(tmpDir, 'unified-matrix-summary.json')
    const curriculumPath = join(tmpDir, 'curriculum-matrix.json')
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--json-out', unifiedPath])
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_curriculum_matrix.py'), '--output-json', curriculumPath])
    const unifiedBytes = readFileSync(unifiedPath)
    const curriculumBytes = readFileSync(curriculumPath)
    const unified = JSON.parse(unifiedBytes.toString('utf8'))
    const curriculum = JSON.parse(curriculumBytes.toString('utf8'))

    const manifestRes = await page.request.get('/api/personal/evidence/archival-dossier-manifest')
    expect(manifestRes.status()).toBe(200)
    const manifest = await manifestRes.json()

    await page.goto('/#analise?secao=pacote-arquivavel')
    const section = page.locator('#pacote-arquivavel')
    await expect(section).toBeVisible()
    const card = section.getByTestId('archival-catalog-attachments')
    await expect(card).toBeVisible()
    await expect(card.getByTestId('archival-catalog-attachment-export')).toBeDisabled()

    const input = card.getByTestId('archival-catalog-attachment-input')
    await input.setInputFiles({ name: 'unified-matrix-summary.json', mimeType: 'application/json', buffer: unifiedBytes })
    await expect(card.getByTestId('archival-catalog-attachment-status')).toContainText('unified_matrix_summary verificado via WebCrypto')
    await input.setInputFiles({ name: 'curriculum-matrix.json', mimeType: 'application/json', buffer: curriculumBytes })
    await expect(card.getByTestId('archival-catalog-attachment-status')).toContainText('curriculum_matrix verificado via WebCrypto')
    const table = card.getByTestId('archival-catalog-attachments-table')
    await expect(table).toContainText(unified.summary_sha256)
    await expect(table).toContainText(curriculum.matrix_sha256)

    // Adulteração rejeitada e anexo anterior preservado
    const tampered = { ...unified, summary: { ...unified.summary, protocol_count: 999 } }
    await input.setInputFiles({ name: 'unified-adulterado.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tampered), 'utf8') })
    await expect(card.getByTestId('archival-catalog-attachment-error')).toContainText('inválido')
    await expect(table).toContainText(unified.summary_sha256)

    const [envelopeDownload] = await Promise.all([
      page.waitForEvent('download'),
      card.getByTestId('archival-catalog-attachment-export').click(),
    ])
    expect(envelopeDownload.suggestedFilename()).toMatch(/^hirs-pacote-arquivavel-com-anexos-.*\.json$/)
    const envelopeText = await readDownload(envelopeDownload)
    const envelope = JSON.parse(envelopeText)
    expect(envelope.schema).toBe('hirs-ultra.analysis.archival-catalog-attachment-bundle/v1')
    expect(envelope.descriptive_only).toBe(true)
    expect(envelope.archival_bundle.schema).toBe('hirs-ultra.analysis.archival-dossier-bundle/v1')
    expect(envelope.archival_bundle.manifest.manifest_sha256).toBe(manifest.manifest_sha256)
    expect(envelope.catalog_attachments.map((a: { attachment_kind: string }) => a.attachment_kind)).toEqual(['curriculum_matrix', 'unified_matrix_summary'])
    expect(envelopeText).not.toContain(aliasSentinel)
    expect(envelopeText).not.toContain(narrativeSentinel)

    // Paridade CLI Python ↔ navegador e retrocompatibilidade do pacote v1
    const envelopePath = join(tmpDir, 'envelope.json')
    writeFileSync(envelopePath, envelopeText)
    const cli = spawnSync('python3', [join(repoRoot, 'scripts', 'verify_archival_catalog_attachments.py'), envelopePath, '--json'], { encoding: 'utf8' })
    expect(cli.status).toBe(0)
    const cliResult = JSON.parse(cli.stdout)
    expect(cliResult.valid).toBe(true)
    expect(cliResult.recomputed_index_sha256).toBe(envelope.attachment_index_sha256)
    expect(cliResult.archival_bundle_verification.self_integrity_valid).toBe(true)

    const [v1Download] = await Promise.all([
      page.waitForEvent('download'),
      section.getByRole('button', { name: 'Exportar pacote arquivável (JSON + manifesto SHA-256)', exact: true }).click(),
    ])
    const v1 = JSON.parse(await readDownload(v1Download))
    expect(v1.schema).toBe('hirs-ultra.analysis.archival-dossier-bundle/v1')
    expect(v1.catalog_attachments).toBeUndefined()

    // Comparador: envelope (A) contra pacote v1 atual (B); depois envelope adulterado
    await page.evaluate(() => { location.hash = '#analise?secao=comparador-snapshots' })
    const comparator = page.locator('#comparador-snapshots')
    await expect(comparator).toBeVisible()
    await comparator.locator('#snapshot-diff-input-a').setInputFiles({ name: 'envelope.json', mimeType: 'application/json', buffer: Buffer.from(envelopeText, 'utf8') })
    await comparator.getByRole('button', { name: 'Usar dossiê atual como Snapshot B', exact: true }).click()
    await expect(comparator.getByTestId('snapshot-diff-kpi-integrity')).toHaveText('A válido · B válido')
    const comparison = comparator.getByTestId('snapshot-attachment-comparison')
    await expect(comparison).toBeVisible()
    await expect(comparison.getByTestId('snapshot-attachment-envelope-a')).toContainText('envelope com anexos, íntegro (2 anexo(s))')
    await expect(comparison.getByTestId('snapshot-attachment-envelope-b')).toContainText('sem envelope de anexos')
    await expect(comparison.getByTestId('snapshot-attachment-row-unified_matrix_summary')).toContainText('ausente em B')
    await expect(comparison.getByTestId('snapshot-attachment-row-curriculum_matrix')).toContainText(curriculum.matrix_sha256)

    const tamperedEnvelope = JSON.parse(envelopeText)
    tamperedEnvelope.catalog_attachments[0].artifact.summary.curriculum_entries += 1
    await comparator.locator('#snapshot-diff-input-b').setInputFiles({ name: 'envelope-b.json', mimeType: 'application/json', buffer: Buffer.from(envelopeText, 'utf8') })
    await expect(comparison.getByTestId('snapshot-attachment-row-unified_matrix_summary')).toContainText('presente em A e B, digest idêntico')
    await comparator.locator('#snapshot-diff-input-b').setInputFiles({ name: 'envelope-b-adulterado.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tamperedEnvelope), 'utf8') })
    await expect(comparison.getByTestId('snapshot-attachment-envelope-b')).toContainText('com divergência')

    const comparatorText = await comparator.innerText()
    expect(comparatorText).not.toContain(aliasSentinel)
    expect(comparatorText).not.toContain(narrativeSentinel)

    await page.setViewportSize({ width: 320, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )
    await page.evaluate(() => { location.hash = '#analise?secao=pacote-arquivavel' })
    await expect(section).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )
    expect(errors).toEqual([])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
