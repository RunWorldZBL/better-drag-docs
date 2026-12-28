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

test('code stays readable and copies the complete source during the drag() highlight', async (t) => {
  const page = await visit(t)
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  const snippet = page.locator('.home-start .code-sample')
  const source = await snippet.locator('code').innerText()
  assert.match(source, /const control = drag\(tile\)/)
  await snippet.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await page.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('.home-start .token-function')).some(
        (el) =>
          el.textContent === 'drag' && getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)',
      ),
    undefined,
    { timeout: 2100 },
  )
  assert.equal(await snippet.locator('code').innerText(), source)
  await snippet.locator('button').click()
  await page.waitForFunction(
    (value) => navigator.clipboard.readText().then((result) => result === value),
    source,
    { timeout: 1200 },
  )
})

test('only one example moves at once, and sorting shows a gap without changing the real order', async (t) => {
  const page = await visit(t)
  await page
    .locator('#examples')
    .evaluate((section) => section.scrollIntoView({ behavior: 'instant' }))
  const observed = await page.evaluate(async () => {
    const targets = Array.from(document.querySelectorAll('.mini-piece, .mini-picture li'))
    const initial = targets.map((target) => target.getBoundingClientRect())
    const seen = new Set<string>()
    const end = performance.now() + 18000
    let overlap = false
    let shifted = false
    while (performance.now() < end && (!shifted || seen.size < 4)) {
      await new Promise((resolve) => setTimeout(resolve, 50))
      const moving = new Set<string>()
      const delta = targets.map((target, index) => {
        const rect = target.getBoundingClientRect()
        const origin = initial[index]
        if (!origin) return 0
        if (Math.hypot(rect.x - origin.x, rect.y - origin.y) > 9) {
          const name = target.closest('article')?.dataset.mini ?? ''
          moving.add(name)
          seen.add(name)
        }
        return rect.y - origin.y
      })
      if (moving.size > 1) overlap = true
      if ((delta[3] ?? 0) > 72 && (delta[4] ?? 0) < -30 && (delta[5] ?? 0) < -30) shifted = true
    }
    return { seen: [...seen], overlap, shifted }
  })
  assert.deepEqual(observed, {
    seen: ['free', 'inertia', 'snap', 'board'],
    overlap: false,
    shifted: true,
  })
  assert.deepEqual(await page.locator('.mini-picture li').allTextContents(), ['A', 'B', 'C'])
})

test('compact previews stay still after an anchor jump and keep keyboard dragging', async (t) => {
  const page = await visit(t, 390)
  await page.locator('.hero-more').click()
  await page.waitForSelector('#examples:focus')
  await page.waitForFunction(
    () => {
      const section = document.getElementById('examples')
      const header = document.querySelector('header')
      return (
        section &&
        header &&
        Math.abs(section.getBoundingClientRect().top - header.getBoundingClientRect().bottom) < 1
      )
    },
    undefined,
    { timeout: 2000 },
  )
  const tile = page.locator('[data-mini=free] button')
  const initial = await tile.boundingBox()
  assert.ok(initial)
  await page.waitForTimeout(1500)
  assert.deepEqual(await tile.boundingBox(), initial)
  await tile.press('ArrowRight')
  assert.equal((await tile.boundingBox())?.x, initial.x + 10)
})

test('changing motion preferences keeps a dragged tile where the user left it', async (t) => {
  const page = await visit(t)
  const tile = page.locator('[data-mini=free] button')
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const box = await tile.boundingBox()
  assert.ok(box)
  await page.mouse.move(box.x + 40, box.y + 40)
  await page.mouse.down()
  await page.mouse.move(box.x + 74, box.y + 55, { steps: 4 })
  await page.mouse.up()
  const moved = await tile.boundingBox()
  assert.ok(moved && moved.x > box.x + 30)
  for (const reducedMotion of ['reduce', 'no-preference'] as const) {
    await page.emulateMedia({ reducedMotion })
    await page.waitForTimeout(250)
    const result = await tile.boundingBox()
    assert.ok(result && Math.abs(result.x - moved.x) < 1 && Math.abs(result.y - moved.y) < 1)
  }
})

test('grabbing a travelling sort row keeps it under the pointer through the first move', async (t) => {
  const page = await visit(t)
  await page.locator('.mini-piece').evaluateAll((tiles) => {
    for (const tile of tiles) (tile as HTMLElement).focus({ preventScroll: true })
  })
  await page.locator('#examples').evaluate((node) => node.scrollIntoView({ behavior: 'instant' }))
  const row = page.locator('[data-mini=board] li[data-key=A]')
  const start = await row.boundingBox()
  assert.ok(start)
  await page.waitForFunction(
    (y) => {
      const top = document
        .querySelector('[data-mini=board] li[data-key=A]')
        ?.getBoundingClientRect().y
      return top && top > y + 79
    },
    start.y,
    { timeout: 3500 },
  )
  await row.evaluate((node) => {
    node.addEventListener(
      'pointerdown',
      () => {
        node.dataset.pickup = String(node.getBoundingClientRect().y)
      },
      { once: true },
    )
  })
  const seen = await row.boundingBox()
  assert.ok(seen)
  const x = seen.x + seen.width / 2
  const y = seen.y + seen.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.waitForTimeout(80)
  const held = await row.boundingBox()
  const pickup = Number(await row.getAttribute('data-pickup'))
  assert.ok(
    held && pickup > start.y + 72 && Math.abs(held.y - pickup) < 1,
    'pointerdown must keep the row in its visible slot',
  )
  await page.mouse.move(x - 8, y + 11, { steps: 3 })
  const moved = await row.boundingBox()
  assert.ok(moved && Math.abs(moved.y - held.y - 11) < 2 && Math.abs(moved.x - held.x + 8) < 2)
  await page.mouse.up()
  assert.deepEqual(await page.locator('.mini-picture li').allTextContents(), ['B', 'C', 'A'])
})
