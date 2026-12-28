import assert from 'node:assert/strict'
import { chromium, type Locator } from 'playwright-core'
import { createServer } from 'vite'

async function center(node: Locator) {
  const box = await node.boundingBox()
  assert.ok(box)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.goto(new URL('/', server.resolvedUrls?.local[0]).href)
  await page.locator('.flower[aria-busy=false]').waitFor()
  await page.evaluate(() => document.fonts.ready)
  const grip = page.locator('[data-shape=grip]')
  const disc = page.locator('[data-shape=disc]')
  await page.waitForFunction(
    (initial) => {
      const rect = document.querySelector('[data-shape=grip]')?.getBoundingClientRect()
      return rect && Math.abs(rect.y + rect.height / 2 - initial) > 0.4
    },
    (await center(grip)).y,
    { timeout: 3000 },
  )
  const start = await center(grip)
  const other = await center(disc)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x - 100, start.y + 30, { steps: 6 })
  const held = await center(grip)
  await page.waitForTimeout(340)
  assert.ok((await center(disc)).x < other.x - 5, 'the orange disc follows the grip')
  assert.deepEqual(await center(grip), held, 'the held grip stays under the pointer')
  assert.match(await page.locator('.hero-readout output').innerText(), /X -100\s+Y 30/)
  await page.mouse.up()
  await page.waitForTimeout(800)
  assert.ok(Math.abs((await center(disc)).x - other.x) < 1, 'the disc springs back')

  await page.locator('[data-reset=hero]').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(250)
  const mobile = await center(grip)
  await page.mouse.move(mobile.x, mobile.y)
  await page.mouse.down()
  const pressed = await center(grip)
  await page.waitForTimeout(450)
  assert.deepEqual(await center(grip), pressed, 'pressing a narrow-screen grip stops the drift')
  await page.mouse.up()
  await page.waitForTimeout(500)
  assert.notEqual((await center(grip)).y, pressed.y, 'releasing the grip resumes gentle drift')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(100)
  const still = await center(grip)
  await page.waitForTimeout(400)
  assert.deepEqual(await center(grip), still, 'reduced motion disables drift')
  await grip.press('ArrowLeft')
  assert.match(await page.locator('.hero-readout output').innerText(), /X -10/)
} finally {
  await browser.close()
  await server.close()
}
