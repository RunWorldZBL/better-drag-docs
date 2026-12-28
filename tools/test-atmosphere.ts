import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.setDefaultTimeout(5500)
  const origin = server.resolvedUrls?.local[0]
  assert.ok(origin)
  await page.goto(new URL('/zh-CN/', origin).href)
  await page.locator('.hero').waitFor()
  const background = page.locator('.atmosphere')
  await background.waitFor()
  // Match the full-width header. On Linux a stable gutter can be included
  // in documentElement.clientWidth even though it cannot paint content.
  const viewport = await page.evaluate(() => ({
    x: 0,
    y: 0,
    width: document.querySelector('header')?.getBoundingClientRect().width,
    height: document.documentElement.clientHeight,
  }))
  assert.deepEqual(await background.boundingBox(), viewport)
  const drifting = background.locator('svg').first()
  const start = await drifting.boundingBox()
  await page.mouse.move(233, 135)
  await page.waitForTimeout(400)
  assert.notDeepEqual(await drifting.boundingBox(), start)
  const ring = page.locator('.gesture-ring')
  const grip = page.locator('[data-shape="grip"]')
  await grip.hover({ force: true })
  await page.waitForFunction(
    () => (document.querySelector('.gesture-ring')?.getBoundingClientRect().width ?? 0) > 34,
    null,
    { timeout: 1600 },
  )
  assert.equal(await ring.evaluate((n) => getComputedStyle(n).pointerEvents), 'none')
  await page.mouse.down()
  await page.mouse.move(790, 465, { steps: 6 })
  await page.mouse.up()
  assert.match(await page.locator('.hero-readout output').innerText(), /X -\d{2,}/)
  await page.locator('.page-footer').scrollIntoViewIfNeeded()
  await page.waitForFunction(
    () =>
      document.querySelector('.footer-intro .grip-dots')?.getAnimations({ subtree: true }).length,
  )
  await page.locator('.footer-intro .brand').hover()
  await page.waitForTimeout(450)
  const spots = page.locator('.footer-intro .grip-dots i')
  const scattered = await spots.evaluateAll((nodes) =>
    nodes.map((n) => n.getBoundingClientRect().y),
  )
  assert.ok(Math.max(...scattered) - Math.min(...scattered) > 20)
  await page.locator('.main-header nav a[href*="/guide/"]').click()
  await page.locator('.reading-pane').waitFor()
  await page.waitForFunction(() => !document.documentElement.dataset.pageMotion)
  assert.equal(await background.count(), 1)
  await ring.waitFor({ state: 'hidden' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await background.waitFor({ state: 'hidden' })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await background.waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await background.waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
  console.log('Full viewport, motion, route continuity, reduced motion and phone fallback OK')
} finally {
  await browser.close()
  await server.close()
}
