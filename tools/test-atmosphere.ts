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
  assert.deepEqual(await background.boundingBox(), { x: 0, y: 0, width: 1440, height: 900 })
  const drifting = background.locator('svg').first()
  const start = await drifting.boundingBox()
  await page.mouse.move(233, 135)
  await page.waitForTimeout(400)
  assert.notDeepEqual(await drifting.boundingBox(), start)
  await page.locator('.main-header nav a[href*="/guide/"]').click()
  await page.locator('.reading-pane').waitFor()
  await page.waitForFunction(() => !document.documentElement.dataset.pageMotion)
  assert.equal(await background.count(), 1)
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
