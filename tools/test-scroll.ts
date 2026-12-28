import assert from 'node:assert/strict'
import { after, before, type TestContext, test } from 'node:test'
import { type Browser, chromium } from 'playwright-core'
import { createServer, type ViteDevServer } from 'vite'

let browser: Browser
let server: ViteDevServer
before(async () => {
  server = await createServer({
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
    logLevel: 'error',
  })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
})
after(async () => {
  await browser?.close()
  await server?.close()
})
async function visit(t: TestContext, width = 1440) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, locale: 'en-US' })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.goto(server.resolvedUrls?.local[0] ?? '')
  await page.waitForSelector('.mini-list')
  await page.evaluate(() => document.fonts.ready)
  return page
}

test('examples take turns and the first keyboard gesture keeps control of the tile', async (t) => {
  const page = await visit(t)
  const free = page.locator('[data-mini=free] button')
  const initial = await free.boundingBox()
  assert.ok(initial)
  await page.locator('.hero-more').click()
  await page.waitForSelector('#examples:focus')
  await page.waitForFunction(
    (x) => {
      const tile = document.querySelector('[data-mini=free] button')
      return tile && Math.abs(tile.getBoundingClientRect().x - x) > 10
    },
    initial.x,
    { timeout: 3400 },
  )
  await free.focus()
  const held = await free.boundingBox()
  assert.ok(held)
  await free.press('ArrowRight')
  await page.waitForTimeout(500)
  const moved = await free.boundingBox()
  assert.ok(moved && Math.abs(moved.x - held.x - 10) < 1)
  await page.evaluate(() => scrollTo(0, 0))
  await page.locator('.hero-more').click()
  await page.waitForSelector('#examples:focus')
  await page.waitForTimeout(1800)
  assert.equal((await free.boundingBox())?.x, moved.x)
})
