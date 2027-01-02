import { expect, test } from './helpers'

async function readDownload(download: import('@playwright/test').Download): Promise<string> {
  let text = ''
  for await (const chunk of (await download.createReadStream())!) text += chunk.toString('utf8')
  return text
}

test('Lote Accelerated 31: resumo unified-matrix-summary/v3 cruza currículo e ontologia (paridade CLI Python ↔ navegador, custódia, 320px e privacidade)', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const post = (url: string, data: unknown) => page.request.post(url, { data, headers: { Origin: baseURL! } })

  await page.request.delete('/api/data', { headers: { Origin: baseURL! } })
  await post('/api/personal/revoke', {})
  const aliasSentinel = 'SENTINELA_LOTE31_APELIDO_3131'
  const narrativeSentinel = 'SENTINELA_LOTE31_NARRATIVA_4141'
  expect((await post('/api/personal/profile', { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' })).status()).toBe(204)
  expect((await post('/api/personal/entries', {
    id: '99999999-9999-4999-8999-999999999931',
    activity_id: 'diario',
    activity_version: '1.0.0',
    narrative: narrativeSentinel,
  })).status()).toBe(200)

  const { mkdtempSync, readFileSync, rmSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync, spawnSync } = await import('node:child_process')
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote31-'))
  try {
    const v2Path = join(tmpDir, 'unified-v2.json')
    const v3Path = join(tmpDir, 'unified-v3.json')
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--include-curriculum', '--json-out', v2Path])
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--cross-curriculum-ontology', '--json-out', v3Path])
    const v2Bytes = readFileSync(v2Path)
    const v3Bytes = readFileSync(v3Path)
    const v2 = JSON.parse(v2Bytes.toString('utf8'))
    const v3 = JSON.parse(v3Bytes.toString('utf8'))
    expect(v3.schema).toBe('hirs-ultra.catalog.unified-matrix-summary/v3')
    expect(v3.version).toBe('3.0.0')
    expect(v3.matrices).toHaveLength(4)
    expect(v3.curriculum_ontology_crosswalk.summary.entries_with_declared_links).toBe(46)
    expect(v3.curriculum_ontology_crosswalk.summary.entries_without_declared_links).toBe(11)
    expect(v3.curriculum_ontology_crosswalk.summary.distinct_ontology_nodes_linked).toBe(136)

    const cliV3 = spawnSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--verify', v3Path], { encoding: 'utf8' })
    expect(cliV3.status).toBe(0)
    expect(JSON.parse(cliV3.stdout).recomputed_summary_sha256).toBe(v3.summary_sha256)

    await page.goto('/#analise?secao=auditoria-catalogos')
    const section = page.locator('#auditoria-catalogos')
    await expect(section).toBeVisible()
    const fileInput = section.getByTestId('catalog-audit-file-input')

    // v3 íntegro: paridade de digest WebCrypto ↔ CLI + contagens do cruzamento + distribuição sem linhas ignoradas
    await fileInput.setInputFiles({ name: 'unified-v3.json', mimeType: 'application/json', buffer: v3Bytes })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
    await expect(section.getByTestId('catalog-audit-sha256')).toHaveText(v3.summary_sha256)
    const details = section.getByTestId('catalog-unified-matrix-details')
    await expect(details.getByRole('heading', { level: 3 })).toContainText('unified-matrix-summary/v3')
    await expect(details.locator('tbody tr')).toHaveCount(4)
    const crosswalkCounts = details.getByTestId('catalog-unified-matrix-v3-curriculum-crosswalk-counts')
    await expect(crosswalkCounts).toBeVisible()
    await expect(crosswalkCounts.getByTestId('catalog-unified-v3-linked-entries')).toHaveText('46')
    await expect(crosswalkCounts.getByTestId('catalog-unified-v3-ontology-entries')).toHaveText('38')
    await expect(crosswalkCounts.getByTestId('catalog-unified-v3-unlinked-entries')).toContainText('11 (não declarado)')
    await expect(crosswalkCounts.getByTestId('catalog-unified-v3-ontology-refs')).toContainText('198 / 0')
    await expect(crosswalkCounts.getByTestId('catalog-unified-v3-ontology-nodes')).toContainText('136 (101 também no cruzamento principal, 35 apenas na matriz de currículo)')

    const distCheck = section.getByTestId('catalog-unified-distribution-check')
    await expect(distCheck).toBeVisible()
    await expect(distCheck).not.toContainText('não contadas')

    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      section.getByTestId('catalog-audit-export-csv-btn').click(),
    ])
    const csv = await readDownload(csvDownload)
    expect(csv).toContain('curriculum_ontology_crosswalk_counts')
    expect(csv).not.toContain(aliasSentinel)
    expect(csv).not.toContain(narrativeSentinel)

    // v3 adulterado: rejeitado pela CLI e pelo navegador
    const tampered = {
      ...v3,
      summary: {
        ...v3.summary,
        curriculum_ontology_crosswalk_counts: {
          ...v3.summary.curriculum_ontology_crosswalk_counts,
          entries_without_declared_links: 0,
        },
      },
    }
    const tamperedPath = join(tmpDir, 'unified-v3-adulterado.json')
    writeFileSync(tamperedPath, JSON.stringify(tampered))
    await fileInput.setInputFiles({ name: 'unified-v3-adulterado.json', mimeType: 'application/json', buffer: readFileSync(tamperedPath) })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('FALHA')
    expect(spawnSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--verify', tamperedPath], { encoding: 'utf8' }).status).toBe(1)

    // Retrocompatibilidade: v2 continua verificado e sem o bloco v3
    await fileInput.setInputFiles({ name: 'unified-v2.json', mimeType: 'application/json', buffer: v2Bytes })
    await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
    await expect(section.getByTestId('catalog-audit-sha256')).toHaveText(v2.summary_sha256)
    await expect(details.getByTestId('catalog-unified-matrix-v3-curriculum-crosswalk-counts')).toHaveCount(0)

    // Cadeia de custódia aceita v3 como unified_matrix_summary com paridade de digest
    await page.evaluate(() => { location.hash = '#analise?secao=cadeia-custodia' })
    const custody = page.locator('#cadeia-custodia')
    await expect(custody).toBeVisible()
    const multiInput = custody.getByLabel('Adicionar snapshots JSON à cadeia de custódia local')
    await multiInput.setInputFiles([{ name: 'unified-v3.json', mimeType: 'application/json', buffer: v3Bytes }])
    await expect(custody.getByTestId('custody-ledger-total')).toHaveText('1')
    const custodyTable = custody.getByTestId('custody-ledger-table')
    await expect(custodyTable.locator('tbody tr')).toHaveCount(1)
    await expect(custodyTable).toContainText('hirs-ultra.catalog.unified-matrix-summary/v3')
    await custody.getByTestId('custody-filter-kind').selectOption('unified_matrix_summary')
    await expect(custodyTable.locator('tbody tr')).toHaveCount(1)

    // Explorador #matriz-unificada menciona v3 e não transborda em 320px
    await page.goto('/#matriz-unificada')
    const panel = page.getByTestId('unified-matrix-curriculum-component')
    await expect(panel).toBeVisible()
    await expect(panel).toContainText('unified-matrix-summary/v3')
    await expect(panel).toContainText('--cross-curriculum-ontology')
    const bodyText = await page.locator('body').innerText()
    expect(bodyText).not.toContain(aliasSentinel)
    expect(bodyText).not.toContain(narrativeSentinel)

    await page.setViewportSize({ width: 320, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )
    await page.goto('/#analise?secao=auditoria-catalogos')
    await fileInput.setInputFiles({ name: 'unified-v3.json', mimeType: 'application/json', buffer: v3Bytes })
    await expect(details.getByTestId('catalog-unified-matrix-v3-curriculum-crosswalk-counts')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )
    expect(errors).toEqual([])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
