import assert from 'node:assert/strict'
import { after, before, type TestContext, test } from 'node:test'
import { type Browser, chromium } from 'playwright-core'
import { createServer, type ViteDevServer } from 'vite'
import pin from '../vendor/artifact.json' with { type: 'json' }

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
async function visit(t: TestContext, route = 'en/') {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
  })
  t.after(() => page.close())
  page.setDefaultTimeout(4000)
  await page.goto(new URL(`/v/${pin.version}/${route}`, server.resolvedUrls?.local[0]).href)
  await page.locator('html[data-ready]').waitFor()
  await page.evaluate(() => document.fonts.ready)
  return page
}

test('home link keeps its hit box as the arrow follows the pointer', async (t) => {
  const page = await visit(t)
  const link = page.locator('.hero-actions .primary')
  await link.evaluate(async (node) =>
    Promise.all(node.parentElement?.getAnimations().map((a) => a.finished) ?? []).then(() => {}),
  )
  const before = await link.boundingBox()
  assert.ok(before)
  const arrow = link.locator('i')
  await link.hover({ position: { x: 8, y: 20 } })
  await arrow.evaluate(async (node) => {
    await Promise.all(node.getAnimations().map((a) => a.finished))
  })
  const left = await arrow.evaluate((node) => node.getBoundingClientRect().x)
  await link.hover({ position: { x: before.width - 8, y: 20 } })
  await page.waitForFunction(
    (x) =>
      (document.querySelector('.hero-actions .primary i')?.getBoundingClientRect().x ?? 0) > x + 4,
    left,
  )
  assert.deepEqual(await link.boundingBox(), before)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await link.hover({ position: { x: 8, y: 20 } })
  assert.deepEqual(await link.boundingBox(), before)
})

test('the sticky header tightens without reflowing content and the current underline settles', async (t) => {
  const page = await visit(t)
  const top = await page
    .locator('#examples')
    .evaluate((node) => node.getBoundingClientRect().top + scrollY)
  const header = page.locator('.main-header')
  await page.evaluate(() => scrollTo({ top: 420, behavior: 'instant' }))
  await page.waitForFunction(() => {
    const bar = document.querySelector('.main-header')
    return (
      bar && getComputedStyle(bar).backdropFilter !== 'none' && bar.getBoundingClientRect().top < 0
    )
  })
  assert.equal(
    await page.locator('#examples').evaluate((node) => node.getBoundingClientRect().top + scrollY),
    top,
  )
  await header.locator('nav a[href$="/examples/"]').click()
  const mark = header.locator('nav [aria-current] .nav-mark')
  await mark.waitFor()
  assert.ok(await mark.evaluate((node) => node.getAnimations().length > 0))
  await mark.evaluate(async (node) => {
    await Promise.all(node.getAnimations().map((a) => a.finished))
  })
  assert.equal(
    (await mark.boundingBox())?.width,
    (await header.locator('nav [aria-current]').boundingBox())?.width,
  )
})
