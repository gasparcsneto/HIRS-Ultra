import { expect, test } from './helpers'

async function readDownload(download: import('@playwright/test').Download): Promise<string> {
  let text = ''
  for await (const chunk of (await download.createReadStream())!) text += chunk.toString('utf8')
  return text
}

type Category = 'protocolo_e_skae' | 'apenas_protocolo' | 'apenas_skae'
const CATEGORIES: Category[] = ['protocolo_e_skae', 'apenas_protocolo', 'apenas_skae']

type Derived = {
  distribution: Record<string, Record<Category | 'total', number> & { label: string }>
  totals: Record<Category, number>
  nodes: number
  protocol_count: number
  skae_records_total: number
  skae_canonical_families_total: number
  curriculum_entries: number
}

// Derivação independente, lida diretamente dos arquivos de catálogo (mesma regra de
// tests/test_catalog_view_parity.py): nós do cruzamento = nós com protocolo HMAA (scope ou
// protocol.atlas_node) ou com registro SKAE (construct_ids dos candidatos SKAE, OTA e expansão,
// dos instrumentos do registro principal e dos candidatos SIRE). Macrodomínio primário = primeiro
// ancestral "parte_de" com kind "macrodominio" em ordem de id, ou "sem_macrodominio".
const DERIVE_PY = String.raw`
import json, sys
from pathlib import Path
cat = Path(sys.argv[1])
load = lambda n: json.loads((cat / n).read_text(encoding="utf-8"))
ont = load("ontology.json")
latest = {}
for n in ont.get("nodes", []):
    p = latest.get(n["id"])
    if p is None or n.get("version", 0) > p.get("version", 0):
        latest[n["id"]] = n
parents = {}
for r in ont.get("relations", []):
    if r.get("predicate") == "parte_de":
        parents.setdefault(r["from"]["id"], set()).add(r["to"]["id"])
def macro(nid):
    seen, stack = set(), [nid]
    while stack:
        cur = stack.pop()
        if cur in seen:
            continue
        seen.add(cur)
        stack.extend(parents.get(cur, ()))
    ms = sorted(x for x in seen if latest.get(x, {}).get("kind") == "macrodominio")
    return ms[0] if ms else "sem_macrodominio"
pbn = {}
acts = load("hmaa-protocols.json").get("activities", [])
for a in acts:
    for nid in (a.get("scope"), (a.get("protocol") or {}).get("atlas_node")):
        if isinstance(nid, str) and nid:
            pbn.setdefault(nid, set()).add(a["id"])
index = {}
for name in ("skae-instruments.json", "skae-ota.json", "skae-expansion.json"):
    for it in load(name).get("candidates", []):
        index.setdefault(it["id"], it)
for it in load("registry.json").get("instruments", []):
    index.setdefault(it["id"], it)
for it in load("sire.json").get("candidates", []):
    index.setdefault(it["id"], it)
lin = load("skae-lineage.json")
sbn = {}
for rid, it in index.items():
    for nid in set(it.get("construct_ids") or []):
        if nid:
            sbn.setdefault(nid, set()).add(rid)
cats = ("protocolo_e_skae", "apenas_protocolo", "apenas_skae")
dist, totals, nodes = {}, {c: 0 for c in cats}, 0
for nid in sorted(set(pbn) | set(sbn)):
    hp, hs = bool(pbn.get(nid)), bool(sbn.get(nid))
    c = "protocolo_e_skae" if hp and hs else "apenas_protocolo" if hp else "apenas_skae"
    m = macro(nid)
    label = latest.get(m, {}).get("label") or ("Sem macrodomínio" if m == "sem_macrodominio" else m)
    d = dist.setdefault(m, {k: 0 for k in cats} | {"total": 0, "label": label})
    d[c] += 1
    d["total"] += 1
    totals[c] += 1
    nodes += 1
cur = load("curriculum.json")
print(json.dumps({
    "distribution": dist, "totals": totals, "nodes": nodes,
    "protocol_count": len(acts),
    "skae_records_total": len(set(index) | set(lin.get("records", {}).keys())),
    "skae_canonical_families_total": len(lin.get("identities", {})),
    "curriculum_entries": len(cur),
}))
`

async function deriveFromCatalogs(): Promise<Derived> {
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync } = await import('node:child_process')
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  return JSON.parse(execFileSync('python3', ['-c', DERIVE_PY, join(repoRoot, 'catalog')], { encoding: 'utf-8' }))
}

async function readDistributionTable(table: import('@playwright/test').Locator) {
  const rows = table.locator('tbody tr')
  const n = await rows.count()
  const out: Record<string, Record<Category | 'total', number> & { label: string }> = {}
  const order: string[] = []
  for (let i = 0; i < n; i++) {
    const row = rows.nth(i)
    const id = ((await row.getAttribute('data-testid')) ?? '').replace(/^.*-row-/, '')
    const cells = row.locator('td')
    out[id] = {
      label: ((await row.locator('th').textContent()) ?? '').trim(),
      protocolo_e_skae: Number(await cells.nth(0).textContent()),
      apenas_protocolo: Number(await cells.nth(1).textContent()),
      apenas_skae: Number(await cells.nth(2).textContent()),
      total: Number(await cells.nth(3).textContent()),
    }
    order.push(id)
  }
  const footCells = table.locator('tfoot tr td')
  const foot = {
    protocolo_e_skae: Number(await footCells.nth(0).textContent()),
    apenas_protocolo: Number(await footCells.nth(1).textContent()),
    apenas_skae: Number(await footCells.nth(2).textContent()),
    total: Number(await footCells.nth(3).textContent()),
  }
  return { rows: out, order, foot }
}

function expectMatchesCatalogs(shown: Awaited<ReturnType<typeof readDistributionTable>>, d: Derived) {
  expect(Object.keys(shown.rows).sort()).toEqual(Object.keys(d.distribution).sort())
  for (const [id, exp] of Object.entries(d.distribution)) {
    const got = shown.rows[id]
    for (const c of CATEGORIES) expect(got[c], id + ' ' + c).toBe(exp[c])
    expect(got.total, id + ' total').toBe(exp.total)
    expect(got.label, id + ' rótulo').toBe(exp.label)
  }
  for (const c of CATEGORIES) expect(shown.foot[c], 'rodapé ' + c).toBe(d.totals[c])
  expect(shown.foot.total).toBe(d.nodes)
  expect(shown.order[shown.order.length - 1]).toBe('sem_macrodominio')
}

test('Lote Accelerated 16: paridade das contagens por macrodomínio e categoria das visões de catálogo com os catálogos de origem', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const d = await deriveFromCatalogs()

  // A auditoria de catálogos exige consentimento ativo; perfil sintético com apelido sentinela.
  const aliasSentinel = 'SENTINELA_LOTE16_ALIAS'
  const profileRes = await page.request.post('/api/personal/profile', {
    headers: { Origin: baseURL! },
    data: { alias: aliasSentinel, accepted: true, consent_version: '1.0.0' },
  })
  expect([204, 409]).toContain(profileRes.status())
  expect(d.nodes).toBe(1120)
  expect(Object.keys(d.distribution).length).toBe(51)

  // Explorador #matriz-unificada: KPIs, filtros e distribuição por macrodomínio
  await page.goto('/#matriz-unificada')
  await expect(page.getByRole('heading', { name: 'Matriz unificada de catálogos' })).toBeVisible()
  await expect(page.getByTestId('unified-kpi-nodes')).toHaveText(String(d.nodes))
  await expect(page.getByTestId('unified-kpi-protocols')).toHaveText(String(d.protocol_count))
  await expect(page.getByTestId('unified-kpi-skae')).toHaveText(String(d.skae_records_total))
  await expect(page.getByTestId('unified-kpi-skae').locator('xpath=following-sibling::p')).toHaveText(
    d.skae_canonical_families_total + ' famílias canônicas de linhagem',
  )
  await expect(page.getByTestId('unified-matrix-curriculum-entries')).toHaveText(String(d.curriculum_entries))
  const explorer = await readDistributionTable(page.getByTestId('unified-explorer-table'))
  expectMatchesCatalogs(explorer, d)
  for (const c of CATEGORIES) {
    await expect(page.getByTestId('unified-explorer-count-sem_macrodominio')).toHaveText(String(d.distribution.sem_macrodominio.total))
    await expect(page.getByTestId('unified-explorer-total-' + c)).toHaveText(String(d.totals[c]))
  }

  // Exportação JSON do explorador: distribuição recalculada a partir das linhas exportadas
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('unified-export-json').click()])
  const exported = JSON.parse(await readDownload(download))
  const fromExport: Record<string, Record<string, number>> = {}
  for (const r of exported.rows as Array<{ macrodominio_id: string; coverage_category: Category }>) {
    const g = (fromExport[r.macrodominio_id] ??= { protocolo_e_skae: 0, apenas_protocolo: 0, apenas_skae: 0, total: 0 })
    g[r.coverage_category] += 1
    g.total += 1
  }
  for (const [id, exp] of Object.entries(d.distribution)) {
    for (const c of [...CATEGORIES, 'total'] as const) expect(fromExport[id][c], 'exportação ' + id + ' ' + c).toBe(exp[c])
  }
  expect(Object.keys(fromExport).length).toBe(Object.keys(d.distribution).length)

  // Catálogo #catalogo: linhagem SKAE exibe as mesmas contagens de fichas e famílias canônicas
  await page.goto('/#catalogo')
  const lineage = page.locator('.skae-lineage-explorer')
  await expect(lineage).toBeVisible()
  await expect(lineage.locator('.skae-lineage-kpi').nth(0).locator('.skae-lineage-kpi-value')).toHaveText(String(d.skae_records_total))
  await expect(lineage.locator('.skae-lineage-kpi').nth(1).locator('.skae-lineage-kpi-value')).toHaveText(String(d.skae_canonical_families_total))
  await expect(lineage).toContainText(
    'Agrupamento determinístico de ' + d.skae_canonical_families_total + ' famílias canônicas e ' + d.skae_records_total + ' fichas',
  )

  // Auditoria de catálogos: resumos v1 e v2 gerados pela CLI, distribuição por macrodomínio
  const { mkdtempSync, readFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const { execFileSync } = await import('node:child_process')
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const script = join(repoRoot, 'scripts', 'build_unified_catalog_matrix.py')
  const tmpDir = mkdtempSync(join(tmpdir(), 'hirs-lote16-'))
  try {
    await page.goto('/#analise?secao=auditoria-catalogos')
    const section = page.locator('#auditoria-catalogos')
    await expect(section).toBeVisible()
    const input = section.getByTestId('catalog-audit-file-input')
    for (const [name, args] of [
      ['v1.json', []],
      ['v2.json', ['--include-curriculum']],
    ] as const) {
      const path = join(tmpDir, name)
      execFileSync('python3', [script, ...args, '--json-out', path], { encoding: 'utf-8' })
      await input.setInputFiles({ name, mimeType: 'application/json', buffer: readFileSync(path) })
      await expect(section.getByTestId('catalog-audit-status')).toContainText('Auditoria íntegra (WebCrypto OK)')
      await expect(section.getByTestId('catalog-unified-distribution-panel')).toBeVisible()
      const audit = await readDistributionTable(section.getByTestId('catalog-unified-table'))
      expectMatchesCatalogs(audit, d)
      await expect(section.getByTestId('catalog-unified-distribution-check')).toContainText('nós declarados no resumo: ' + d.nodes)
      expect(await page.content()).not.toContain(aliasSentinel)
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }

  await page.setViewportSize({ width: 320, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  expect(errors).toEqual([])
})
