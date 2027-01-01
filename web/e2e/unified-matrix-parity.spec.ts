import { expect, test } from './helpers'

async function readDownload(download: import('@playwright/test').Download): Promise<string> {
  let text = ''
  for await (const chunk of (await download.createReadStream())!) text += chunk.toString('utf8')
  return text
}

type CliRow = {
  node_id: string
  coverage_category: string
  protocol_count: number
  skae_record_count: number
  skae_canonical_family_count: number
  macrodominio_id: string
}

test('Lote Accelerated 15: paridade de contagem entre o explorador #matriz-unificada e o resumo unified-matrix-summary/v1 da CLI', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const { mkdtempSync, readFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync } = await import('node:child_process')
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote15-'))
  try {
    const v1Path = join(tmpDir, 'v1.json')
    execFileSync('python3', [join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py'), '--json-out', v1Path], { encoding: 'utf-8' })
    const cli = JSON.parse(readFileSync(v1Path, 'utf-8'))
    const s = cli.summary
    const cliRows: CliRow[] = cli.construct_crosswalk

    // Contagens derivadas dos catálogos e declaradas pela CLI nesta edição
    expect(s.ontology_nodes_in_crosswalk).toBe(1120)
    expect(s.nodes_skae_only).toBe(152)
    expect(cliRows.length).toBe(s.ontology_nodes_in_crosswalk)

    await page.goto('/#matriz-unificada')
    await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
    await expect(page.getByTestId('unified-kpi-nodes')).toHaveText(String(s.ontology_nodes_in_crosswalk))
    await expect(page.getByTestId('unified-kpi-skae')).toHaveText(String(s.skae_records_total))
    await expect(page.getByTestId('unified-kpi-protocols')).toHaveText(String(s.protocol_count))

    const option = (value: string) => page.getByTestId('unified-filter-coverage').locator(`option[value="${value}"]`)
    await expect(option('todos')).toHaveText(`Todas as categorias (${s.ontology_nodes_in_crosswalk})`)
    await expect(option('protocolo_e_skae')).toHaveText(`Protocolo HMAA + SKAE (${s.nodes_with_protocol_and_skae})`)
    await expect(option('apenas_protocolo')).toHaveText(`Apenas protocolo HMAA (${s.nodes_protocol_only})`)
    await expect(option('apenas_skae')).toHaveText(`Apenas registro SKAE (${s.nodes_skae_only})`)

    // Exportação JSON do recorte completo: comparação nó a nó com o cruzamento da CLI
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('unified-export-json').click()])
    const exported = JSON.parse(await readDownload(download))
    expect(exported.total_crosswalk_nodes).toBe(s.ontology_nodes_in_crosswalk)
    expect(exported.total_skae_records_catalog).toBe(s.skae_records_total)
    expect(exported.nodes_skae_only).toBe(s.nodes_skae_only)
    const pick = (r: CliRow) => [r.node_id, r.coverage_category, r.protocol_count, r.skae_record_count, r.skae_canonical_family_count, r.macrodominio_id]
    const byId = (a: CliRow, b: CliRow) => (a.node_id < b.node_id ? -1 : a.node_id > b.node_id ? 1 : 0)
    expect((exported.rows as CliRow[]).map(pick).sort()).toEqual([...cliRows].sort(byId).map(pick).sort())

    // O nó vinculado apenas pelo WHO-5 do registro principal aparece como "apenas registro SKAE"
    const bemEstar = (exported.rows as CliRow[]).find((r) => r.node_id === 'bem-estar-mental')
    expect(bemEstar?.coverage_category).toBe('apenas_skae')
    expect(bemEstar?.skae_record_count).toBe(1)
    expect(cliRows.find((r) => r.node_id === 'bem-estar-mental')?.coverage_category).toBe('apenas_skae')

    await page.setViewportSize({ width: 320, height: 740 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    )
    expect(errors).toEqual([])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
