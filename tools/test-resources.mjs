import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { startBrowser } from './preview-fixture.mjs'

const { create, visit, close, version } = await startBrowser()
const report = {
  browser: version,
  method: 'cold navigation, gzip level 6 for text, original bytes for binary, no HTTP headers',
  viewport: [390, 844],
  routes: {},
}
try {
  for (const [route, budget] of [
    ['/', 240],
    ['zh-CN/', 222],
    ['zh-TW/', 222],
    ['ja/', 223],
    ['ko/', 222],
    ['zh-CN/guide/start/', 260],
    ['zh-CN/guide/frameworks/', 260],
    ['zh-CN/api/DragOptions/', 271],
    ['zh-CN/lab/free/', 309],
    ['zh-CN/lab/board/', 322],
    ['en/api/DragOptions/', 300],
    ['en/lab/free/', 335],
    ['en/examples/', 280],
    // The performance route includes a localized dashboard. Fetch the large
    // traces only if the reader chooses a download.
    ...['en', 'fr', 'de', 'es', 'pt-BR', 'ru'].map((locale) => [`${locale}/performance/`, 244]),
    ...['zh-CN', 'zh-TW', 'ja', 'ko'].map((locale) => [`${locale}/performance/`, 306]),
  ]) {
    const page = await create({ locale: 'en-US', viewport: { width: 390, height: 844 } })
    const resources = []
    page.on('response', (response) => {
      if (response.status() !== 200 || !response.url().startsWith('http')) return
      resources.push({
        kind: response.request().resourceType(),
        url: new URL(response.url()).pathname,
        bin: response.body(),
      })
    })
    await visit(page, route)
    if (route.endsWith('/performance/')) {
      assert.equal(await page.locator('#compare [data-case]').count(), 6)
      assert.equal(await page.locator('#local [role=status]').count(), 1)
    }
    if (route.includes('lab/')) await page.locator('.sample-preview').waitFor()
    await page.waitForLoadState('networkidle')
    const totals = {}
    for (const { kind, url, bin } of resources) {
      assert.doesNotMatch(
        url,
        /\.(tgz|ttf|zip)$|\.iife[-.]|\/search\/|native-.*\.js$/,
        'Do not preload downloads or search indexes',
      )
      assert.doesNotMatch(
        url,
        /\/(?:scale|display|comparison|release-cost|performance|soak)-[^/]+\.json$/,
        'Raw benchmark traces must remain on demand',
      )
      const bytes = await bin
      const size = /\.(js|css|html|json)$|\/$/.test(url)
        ? gzipSync(bytes, { level: 6 }).length
        : bytes.length
      totals[kind] = (totals[kind] ?? 0) + size
    }
    await page.context().close()
    const bytes = Object.values(totals).reduce((a, b) => a + b, 0)
    report.routes[route] = { bytes, totals, requests: resources.length, budgetKiB: budget }
    console.log(route, Math.ceil(bytes / 1024), 'KiB of', budget)
  }
} finally {
  await close()
}
writeFileSync('.artifacts/resource-budgets.json', `${JSON.stringify(report, null, 2)}\n`)
for (const [route, { bytes, budgetKiB }] of Object.entries(report.routes))
  assert.ok(bytes <= budgetKiB * 1024, `Initial requests for ${route} exceed ${budgetKiB} KiB`)
