import assert from 'node:assert/strict'
import { after, before, type TestContext, test } from 'node:test'
import { type Browser, chromium } from 'playwright-core'
import { createServer, type ViteDevServer } from 'vite'
import languages from '../config/locales.json' with { type: 'json' }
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
      bar &&
      getComputedStyle(bar).backdropFilter !== 'none' &&
      bar.getBoundingClientRect().top === 0 &&
      Number(getComputedStyle(bar.querySelector('.brand') as Element).scale) < 1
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

test('the current underline travels from the last selected link and stretches between links', async (t) => {
  const page = await visit(t, 'en/examples/')
  const current = page.locator('.main-header nav [aria-current]')
  const start = await current.boundingBox()
  assert.ok(start)
  await page.locator('.main-header nav a[href*="/api/"]').click()
  await page.locator('.main-header nav [aria-current][href*="/api/"]').waitFor()
  const positions = await current.locator('.nav-mark').evaluate((node) => {
    const movement = node.getAnimations()[0]
    if (!movement) return null
    movement.pause()
    const measure = (progress: number) => {
      movement.currentTime = Number(movement.effect?.getTiming().duration) * progress
      const { x, width } = node.getBoundingClientRect()
      return { x, width }
    }
    return { from: measure(0), middle: measure(0.4), end: measure(1) }
  })
  assert.ok(positions)
  assert.ok(Math.abs(positions.from.x - start.x) < 1)
  assert.ok(positions.middle.x > start.x && positions.middle.x < positions.end.x)
  assert.ok(positions.middle.width > Math.max(start.width, positions.end.width))
})

test('theme reveal expands from its trigger, survives reload and allows returning to system', async (t) => {
  const page = await visit(t)
  const action = page.locator('.main-header [data-action=theme]')
  await action.click()
  await page.locator('html[data-mode=dark]').waitFor()
  const box = await action.boundingBox()
  assert.ok(box)
  await page.waitForFunction(
    ({ x, y }) => {
      const shape = getComputedStyle(
        document.documentElement,
        '::view-transition-new(root)',
      ).clipPath
      const at = /^circle\(.+ at ([.\d]+)px ([.\d]+)px/.exec(shape)
      return at && Math.abs(Number(at[1]) - x) < 1 && Math.abs(Number(at[2]) - y) < 1
    },
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  )
  await page.reload()
  await action.waitFor()
  assert.equal(await page.locator('html').getAttribute('data-mode'), 'dark')
  await page.locator('[data-pref]').click()
  await page.locator('.preferences:not([inert])').getByRole('button', { name: 'System' }).click()
  await page.keyboard.press('Escape')
  await page.locator('html[data-mode=light]').waitFor()
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.locator('html[data-mode=dark]').waitFor()
  await action.press('Enter')
  assert.equal(await page.locator('html').getAttribute('data-mode'), 'light')
  assert.equal(await page.evaluate(() => !!document.activeViewTransition), false)
  await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'active' })
  await action.click()
  assert.equal(await page.locator('html').getAttribute('data-mode'), 'dark')
  assert.equal(await page.evaluate(() => !!document.activeViewTransition), false)
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await action.isVisible(), false)
})

test('desktop actions stay inside the viewport in each locale at header breakpoints', async (t) => {
  const overflow: string[] = []
  const page = await visit(t)
  for (const locale of Object.keys(languages.locales)) {
    await page.locator('[data-action=language]').click()
    await page.locator(`[data-language="${locale}"]`).click()
    await page.locator(`html[lang="${locale}"]`).waitFor()
    await page.evaluate(() => document.fonts.ready)
    for (const width of [941, 1301, 1350, 1580]) {
      await page.setViewportSize({ width, height: 900 })
      const gap = await page
        .locator('.main-header .github')
        .evaluate((node) => window.innerWidth - node.getBoundingClientRect().right)
      if (gap < 8) overflow.push(`${locale} ${width}: ${gap}px`)
    }
  }
  assert.deepEqual(overflow, [])
})

test('lab controls give feedback without losing keyboard focus and reset returns the value', async (t) => {
  const page = await visit(t, 'en/lab/free/')
  const slider = page.locator('.param-sensitivity input[type=range]')
  const number = page.locator('.param-sensitivity input[type=number]')
  await slider.press('ArrowRight')
  await page.locator('.param-sensitivity input[type=number][value="1.1"]').waitFor()
  assert.ok(await slider.evaluate((node) => document.activeElement === node))
  assert.ok(await number.evaluate((node) => node.getAnimations().length > 0))
  const reset = page.locator('[data-action=reset-demo]')
  await reset.click()
  assert.ok(await reset.locator('i').evaluate((node) => node.getAnimations().length > 0))
  assert.equal(await number.inputValue(), '1')
  const save = page.locator('.lab-actions [aria-pressed]')
  await save.click()
  assert.equal(await save.getAttribute('aria-pressed'), 'true')
  assert.ok(
    await save
      .locator('i')
      .evaluate((node) => getComputedStyle(node, '::after').content !== 'none'),
  )
  const details = page.locator('.parameters summary')
  await details.click()
  assert.ok(await details.locator('i').evaluate((node) => node.getAnimations().length > 0))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await slider.press('ArrowRight')
  assert.equal(await number.evaluate((node) => node.getAnimations().length), 0)
  await reset.click()
  assert.equal(await reset.locator('i').evaluate((node) => node.getAnimations().length), 0)
})

test('a system motion preference change immediately stops an active theme reveal', async (t) => {
  const page = await visit(t)
  await page.locator('[data-action=theme]').click()
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .some((a) => a instanceof CSSAnimation && a.animationName === 'theme-reveal'),
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(95)
  assert.equal(await page.locator('html').getAttribute('data-mode'), 'dark')
  assert.equal(
    await page.evaluate(() =>
      document
        .getAnimations()
        .some(
          (a) =>
            a instanceof CSSAnimation &&
            a.animationName.startsWith('theme-') &&
            a.playState === 'running',
        ),
    ),
    false,
  )
})
