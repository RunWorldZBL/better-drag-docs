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

test('the relay follows native scroll in both directions and clears for the anchor and reduced motion', async (t) => {
  const page = await visit(t)
  const relay = page.locator('canvas.home-relay')
  const progress = async (offset: number) => {
    await page.evaluate((y) => scrollTo(0, y), offset)
    await page.waitForTimeout(430)
    return relay.evaluate(
      (canvas: HTMLCanvasElement) => {
        const context = canvas.getContext('2d')
        if (!context) return []
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
        const x = [0, 0, 0],
          count = [0, 0, 0]
        for (let index = 0; index < pixels.length; index += 4) {
          const r = pixels[index] ?? 0,
            g = pixels[index + 1] ?? 0,
            b = pixels[index + 2] ?? 0
          if ((pixels[index + 3] ?? 0) < 110) continue
          const color =
            b > 210 && r < 130 ? 0 : r > 235 && g < 175 ? 1 : g > 220 && b < 130 ? 2 : -1
          if (color < 0) continue
          x[color] = (x[color] ?? 0) + ((index / 4) % canvas.width)
          count[color] = (count[color] ?? 0) + 1
        }
        return x.map((sum, i) => Math.round(sum / (count[i] || 1)))
      },
      undefined,
      { timeout: 1200 },
    )
  }
  const middle = await progress(350)
  assert.ok(middle.length === 3 && middle.every((x) => x > 0), JSON.stringify(middle))
  const late = await progress(510)
  assert.ok((late[0] ?? 0) < (middle[0] ?? 0))
  const returned = await progress(350)
  assert.ok(
    returned.every((x, i) => Math.abs(x - (middle[i] ?? 0)) <= 3),
    JSON.stringify(returned),
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await relay.waitFor({ state: 'hidden', timeout: 1200 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await relay.waitFor({ state: 'visible', timeout: 1200 })
  await page.emulateMedia({ forcedColors: 'active' })
  await relay.waitFor({ state: 'hidden', timeout: 1200 })
})
