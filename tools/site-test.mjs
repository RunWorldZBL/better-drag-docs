import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { strFromU8, unzipSync } from 'fflate'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { createServer } from 'vite'
import { browserScript } from './promotion.mjs'

const pin = JSON.parse(readFileSync('vendor/artifact.json', 'utf8'))
const route = (path) => `/v/${pin.version}/${path}`
let browser, server, origin
const errors = []
const shots = '.artifacts/review'
before(async () => {
  mkdirSync(shots, { recursive: true })
  server = await createServer({
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
    logLevel: 'error',
  })
  await server.listen()
  origin = server.resolvedUrls.local[0]
  browser = await chromium.launch({ channel: 'chrome', headless: true })
})
after(async () => {
  await browser?.close()
  await server?.close()
  assert.deepEqual(errors, [])
})
async function visit(t, path = '/', width = 1440, height = 920, hasTouch = width < 700) {
  const page = await browser.newPage({ locale: 'en-US', viewport: { width, height }, hasTouch })
  t.after(() => page.close())
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.url())
  })
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.protocol.startsWith('http') && url.origin !== new URL(origin).origin)
      errors.push(url.origin)
  })
  await page.goto(new URL(path, origin).href)
  await page.waitForSelector('main', { timeout: 4000 })
  await page.evaluate(() => document.fonts.ready)
  return page
}
async function shot(page, name) {
  await page.screenshot({ path: `${shots}/${name}.png`, animations: 'disabled' })
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
    `${name} fits`,
  )
}
// These two checks exercise the immediate transition. test-loading.mjs
// separately holds requests open to exercise the delayed skeleton transition.
async function readyExamples(page) {
  await page.evaluate(async () => {
    const { loadRoute } = await import('/src/app/views.tsx')
    await loadRoute({ locale: 'en', page: 'examples', id: '', query: '', hash: '' })
  })
}

test('the page never fades through a blank theme surface during navigation', async (t) => {
  const page = await visit(t, route('en/'), 1180, 760)
  await readyExamples(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  // A small stationary contrast target is present on both pages. Even a single
  // intermediate frame painted in the theme colour would wash it out.
  await page.addStyleTag({
    content:
      'body::after { content: ""; position: fixed; inset: 84px auto 0 32px; width: 12px; background: #264398; z-index: 5; }',
  })
  await page.locator('.main-header nav a[href*="/examples/"]').click()
  await page.waitForFunction(
    () => {
      const animations = document
        .getAnimations()
        .filter((a) => a.effect?.pseudoElement?.includes('view-transition'))
      if (!animations.length) return false
      for (const a of animations) a.pause()
      return true
    },
    null,
    { timeout: 1500 },
  )
  for (const time of [40, 75, 105, 160, 210, 260]) {
    await page.evaluate((ms) => {
      for (const a of document.getAnimations()) {
        if (a.effect?.pseudoElement?.includes('view-transition')) a.currentTime = ms
      }
    }, time)
    const { data } = PNG.sync.read(
      await page.screenshot({ clip: { x: 38, y: 100, width: 1, height: 600 } }),
    )
    for (let i = 0; i < data.length; i += 4) {
      assert.ok(Math.abs(data[i] - 38) <= 3, `unexpected surface colour at ${time}ms`)
    }
  }
})

test('the gallery and playground are populated on the first frame of a page change', async (t) => {
  const page = await visit(t, route('en/'))
  for (const [destination, link, content] of [
    ['examples', '.main-header nav a[href*="/examples/"]', '.example-art [data-runtime]'],
    ['lab', '[data-example-link=free]', '.lab-detail .sample-preview'],
  ]) {
    const painted = page.waitForFunction(
      ([ready, selector]) =>
        document.documentElement.dataset.ready === ready && {
          present: !!document.querySelector(selector),
        },
      [destination, content],
      { timeout: 3000 },
    )
    await page.locator(link).click()
    assert.equal((await (await painted).jsonValue()).present, true, destination)
  }
})

test('page reveals keep the live destination still and yield to the next input', async (t) => {
  const page = await visit(t, route('en/'))
  await readyExamples(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const motion = () => page.evaluate(() => document.documentElement.dataset.pageMotion)
  const transitioning = () =>
    page.waitForFunction(
      () =>
        document
          .getAnimations()
          .some((a) => a.effect?.pseudoElement === '::view-transition-old(root)'),
      null,
      { timeout: 1500 },
    )
  await page.locator('.main-header nav a[href*="/examples/"]').click()
  await page.locator('main .example-grid').waitFor()
  await transitioning()
  const departure = await page.evaluate(() => {
    const effect = document
      .getAnimations()
      .find((a) => a.effect?.pseudoElement === '::view-transition-old(root)').effect
    return { frames: effect.getKeyframes(), duration: effect.getTiming().duration }
  })
  assert.ok(departure.duration <= 400)
  assert.ok(departure.frames.every((frame) => !frame.transform && !frame.translate))
  assert.ok(
    departure.frames.every((frame) => frame.opacity === undefined || Number(frame.opacity) === 1),
  )
  assert.ok(await page.locator('main').evaluate((el) => el.matches(':focus')))
  await page.keyboard.press('Control+k')
  await page.locator('dialog input[type=search]:focus').waitFor({ timeout: 1500 })
  assert.equal(await motion(), undefined)
  await page.keyboard.press('Escape')
  await page.goBack()
  await page.locator('.hero').waitFor()
  await transitioning()
  assert.equal(await motion(), 'reveal')
  assert.equal(
    await page
      .locator('.hero')
      .evaluate((el) =>
        el.getAnimations({ subtree: true }).some((a) => a.animationName === 'hero-rise'),
      ),
    false,
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('html:not([data-page-motion])').waitFor({ timeout: 1000 })
  await page.locator('.hero .primary').click()
  await page.locator('.reading-pane').waitFor()
  assert.equal(await motion(), undefined)
})

test('another click reaches the visible navigation during a page reveal', async (t) => {
  for (const width of [1280, 390]) {
    const page = await visit(t, route('zh-CN/'), width, 750)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.locator('.hero .primary').click()
    const next = page.locator(
      width === 390 ? '.mobile-contents button:first-child' : 'header nav a[href*="/examples/"]',
    )
    await page.waitForFunction(() =>
      document
        .getAnimations()
        .some((a) => a.effect?.pseudoElement === '::view-transition-old(root)'),
    )
    const box = await next.boundingBox()
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await page
      .locator(width === 390 ? 'dialog.drawer[open]' : 'main .example-grid')
      .waitFor({ timeout: 1500 })
  }
})

test('history restores missing sections and works without browser view transitions', async (t) => {
  const page = await visit(t, route('en/api/DragOptions/#removed'))
  await page.locator('#missing-section:focus').waitFor({ timeout: 1500 })
  await page.evaluate(() =>
    Object.defineProperty(document, 'startViewTransition', { value: undefined }),
  )
  await page.locator('.main-header nav a[href*="/examples/"]').click()
  await page.locator('main .example-grid').waitFor()
  await page.goBack()
  await page.locator('#missing-section:focus').waitFor({ timeout: 1500 })
  await page.keyboard.press('Control+k')
  await page.locator('dialog input[type=search]:focus').waitFor({ timeout: 1500 })
})

test('the site motion preference disables page, language and drawer movement', async (t) => {
  const page = await visit(t)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.locator('[data-pref]').click()
  await page.getByRole('button', { name: 'Reduce motion' }).click()
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'detached' })
  await page.reload()
  await page.locator('html[data-reduce=true]').waitFor()
  const staticPanel = (selector) =>
    page.locator(selector).evaluate((el) => el.getAnimations({ subtree: true }).length === 0)
  assert.ok(await staticPanel('.hero'))
  await page.locator('[data-action=language]').click()
  assert.ok(await staticPanel('.language-list'))
  await page.locator('[data-pref]').click()
  assert.ok(await staticPanel('.drawer'))
  await page.keyboard.press('Escape')
  await page.locator('.hero .primary').click()
  await page.locator('.reading-pane').waitFor()
  assert.equal(await page.locator('html').getAttribute('data-page-motion'), null)
})

test('the search field keeps its dimensions while the dialog closes', async (t) => {
  const page = await visit(t)
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'no-preference' })
  await page.keyboard.press('Control+k')
  const input = page.locator('dialog.search input[type=search]')
  await input.waitFor()
  const geometry = (el) => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight]
  const before = await input.evaluate(geometry)
  await page.locator('dialog.search .dialog-title button').click()
  assert.deepEqual(await input.evaluate(geometry), before)
  await input.waitFor({ state: 'detached', timeout: 1000 })
})

test('drawers slide both ways while dismissing releases scrolling and focus immediately', async (t) => {
  const page = await visit(t)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const trigger = page.locator('[data-pref]')
  const drawer = page.locator('dialog.drawer')
  await trigger.click()
  const moving = () =>
    drawer.evaluate((el) =>
      el
        .getAnimations()
        .some((a) => a.transitionProperty === 'transform' && a.playState === 'running'),
    )
  await page.evaluate(() => new Promise(requestAnimationFrame))
  assert.ok(await moving())
  await drawer.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  assert.equal(await page.evaluate(() => document.body.style.overflow), '')
  assert.ok(await trigger.evaluate((el) => el.matches(':focus')))
  assert.ok(await moving())
  await trigger.click()
  await page.locator('dialog.drawer[open]').waitFor({ timeout: 1000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.keyboard.press('Escape')
  await drawer.waitFor({ state: 'detached', timeout: 1000 })
  await trigger.click()
  assert.equal(await moving(), false)
})

async function examplesInView(page) {
  await page.waitForFunction(
    () =>
      Math.abs(
        document.getElementById('examples').getBoundingClientRect().top -
          document.querySelector('.main-header').offsetHeight,
      ) <= 1,
    null,
    { timeout: 1800 },
  )
}

test('the homepage fills one viewport and the examples link reveals the next section', async (t) => {
  for (const [width, height] of [
    [1440, 900],
    [1024, 658],
    [390, 844],
    [375, 667],
  ]) {
    const page = await visit(t, route('zh-CN/'), width, height)
    const examples = page.locator('.home-demos')
    const top = (await examples.boundingBox()).y
    assert.ok(Math.abs(top - height) <= 1, `${width}×${height}: examples start at ${top}`)
    const reset = await page.locator('[data-reset=hero]').boundingBox()
    assert.ok(reset.y + reset.height <= height)
    await page.locator('.hero a[href$="#examples"]').click()
    await page.locator('#examples:focus').waitFor({ timeout: 1500 })
    await examplesInView(page)
    const header = await page.locator('.main-header').boundingBox()
    assert.ok(Math.abs((await examples.boundingBox()).y - header.height) <= 1)
  }
})

test('the homepage keeps its reset button in place as signed coordinates widen', async (t) => {
  const page = await visit(t, route('es/'), 320, 568)
  const disc = await page.locator('[data-shape=disc]').boundingBox()
  const reset = page.locator('[data-reset=hero]')
  const before = await reset.boundingBox()
  await page.mouse.move(disc.x + disc.width / 2, disc.y + disc.height / 2)
  await page.mouse.down()
  await page.mouse.move(0, 560, { steps: 6 })
  await page.mouse.up()
  assert.match(await page.locator('.hero-readout output').innerText(), /X -\d{3}/)
  assert.equal((await reset.boundingBox()).x, before.x)
  // Headless Chromium can hide the scrollbar but still reserve its gutter.
  const widths = await page.evaluate(() => ({
    viewport: innerWidth,
    content: Math.min(document.body.clientWidth, document.documentElement.clientWidth),
    scroll: document.documentElement.scrollWidth,
  }))
  assert.equal(widths.viewport, 320)
  assert.equal(widths.scroll, widths.content)
})

test('language names stay aligned with local flags and a single shared English link', async (t) => {
  const { locales } = JSON.parse(readFileSync('config/locales.json', 'utf8'))
  for (const width of [1440, 320]) {
    const page = await visit(t, route('zh-CN/'), width, 720)
    await page.context().setOffline(true)
    await page.locator('[data-action=language]').click()
    const items = page.locator('[data-language]')
    assert.equal(await items.count(), Object.keys(locales).length)
    const flag = (locale) => page.locator(`[data-language="${locale}"] svg`).innerHTML()
    assert.equal(
      await flag('zh-TW'),
      await flag('zh-CN'),
      'both Chinese scripts share the Chinese flag',
    )
    let labelX
    for (const [locale, label] of Object.entries(locales)) {
      const item = page.locator(`[data-language="${locale}"]`)
      assert.equal(await item.count(), 1)
      const flags = item.locator('[aria-hidden=true] svg')
      assert.equal(await flags.count(), locale === 'en' ? 2 : 1)
      const text = await item.getByText(label, { exact: true }).boundingBox()
      labelX ??= text.x
      assert.equal(text.x, labelX)
      for (const flag of await flags.all()) {
        const box = await flag.boundingBox()
        assert.ok(box.width >= 16 && box.height >= 10 && box.x + box.width < text.x)
      }
    }
    assert.ok(
      await page.locator('.language-list').evaluate((el) => el.scrollWidth <= el.clientWidth),
    )
  }
})

test('long German inspector headings fit the available width on a narrow phone', async (t) => {
  const page = await visit(t, route('de/inspector/'), 305, 600)
  const heading = page.locator('.inspect-heading h1')
  assert.equal(await heading.textContent(), 'Gesteninspektor')
  assert.ok(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth))
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth ===
        Math.min(document.body.clientWidth, document.documentElement.clientWidth),
    ),
  )
})

test('the phone language menu covers the full width of underlying hero links', async (t) => {
  const page = await visit(t, route('zh-CN/'), 375, 844)
  await page.locator('[data-action=language]').click()
  const panel = await page.locator('.language-list').boundingBox()
  for (const selector of ['.version-note', '.hero-actions .primary']) {
    const link = await page.locator(selector).boundingBox()
    assert.ok(panel.x <= link.x && panel.x + panel.width >= link.x + link.width, selector)
  }
})

test('the language picker opens by its button and leaves the page interactive', async (t) => {
  for (const [width, height] of [
    [1440, 900],
    [320, 420],
  ]) {
    const page = await visit(t, route('en/'), width, height)
    const trigger = page.locator('[data-action=language]')
    const items = page.locator('[data-language]')
    await trigger.click()
    assert.equal(await page.locator('dialog[open]').count(), 0)
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
    assert.equal(await items.count(), 10)
    const list = await page.locator('.language-list').boundingBox()
    const anchor = await trigger.boundingBox()
    assert.ok(list.x >= 0 && list.x + list.width <= width && list.y + list.height <= height)
    assert.ok(list.y >= anchor.y + anchor.height && list.y - anchor.y - anchor.height <= 32)
    assert.ok(list.x <= anchor.x && list.x + list.width >= anchor.x + anchor.width / 2)
    await trigger.click()
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
    await trigger.press('Enter')
    await page.keyboard.press('End')
    assert.ok(
      await items
        .last()
        .evaluate((el) => el.matches(':focus') && el.getBoundingClientRect().bottom <= innerHeight),
    )
    await page.keyboard.press('Escape')
    assert.ok(await trigger.evaluate((el) => el.matches(':focus')))
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
    await trigger.press('Enter')
    await page.keyboard.press('End')
    await page.keyboard.press('Tab')
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
    assert.ok(await page.locator('.header-actions :focus').count())
    await trigger.click()
    await page.locator('.search-trigger').click({ timeout: 1500 })
    await page.locator('dialog input[type=search]').waitFor({ timeout: 2000 })
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
    await page.keyboard.press('Escape')
    await trigger.press('Enter')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await page.waitForSelector('html[lang=zh-CN]', { timeout: 2000 })
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
  }
})

test('the source repositories are reachable from the desktop and mobile site', async (t) => {
  const library = 'https://github.com/RunWorldZBL/better-drag'
  const desktop = await visit(t, route('en/'))
  const phone = await visit(t, route('zh-CN/'), 390, 844)
  await phone.locator('.main-header .mobile').tap()
  await phone.locator('dialog .link-list').waitFor()
  assert.ok(await desktop.locator(`header a[href="${library}"]`).isVisible())
  for (const url of [library, library + '-docs']) {
    assert.ok(await phone.locator(`dialog a[href="${url}"]`).isVisible(), url)
    assert.ok(await desktop.locator(`footer a[href="${url}"]`).isVisible(), url)
  }
})

test('footer links align in two columns and return to the top on desktop and phone', async (t) => {
  for (const width of [1440, 390]) {
    const page = await visit(t, route('zh-CN/'), width, 844)
    const footer = page.locator('.page-footer')
    await footer.scrollIntoViewIfNeeded()
    const box = (name) => footer.getByRole('link', { name, exact: true }).boundingBox()
    const guide = await box('指南')
    const tools = await box('开发工具')
    const facts = await page.locator('.home-facts dt').all()
    const first = width === 390 ? 0 : 2
    assert.ok(Math.abs(guide.x - (await facts[first].boundingBox()).x) <= 1)
    assert.ok(Math.abs(tools.x - (await facts[first + 1].boundingBox()).x) <= 1)
    assert.equal(guide.y, tools.y)
    if (width === 390)
      for (const link of await footer.getByRole('link').all()) {
        const target = await link.boundingBox()
        assert.ok(target.height >= 44 && target.width >= 44)
      }
    await footer.getByRole('button', { name: '回到顶部' }).click()
    await page.waitForFunction(() => window.scrollY === 0, null, { timeout: 2000 })
    assert.equal(await page.evaluate(() => window.scrollY), 0)
    assert.ok(await page.locator('.home-link').evaluate((el) => el.matches(':focus')))
  }
})

test('closing search after switching from the language picker restores keyboard focus', async (t) => {
  const page = await visit(t)
  const trigger = page.locator('[data-action=language]')
  await trigger.press('Enter')
  await page.keyboard.press('Control+k')
  await page.locator('dialog input[type=search]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  assert.ok(await trigger.evaluate((el) => el.matches(':focus')))
})

test('short screens keep the examples section in place when switching languages', async (t) => {
  const page = await visit(t, route('zh-CN/'), 320, 420)
  await page.locator('.hero-more').click()
  const section = page.locator('#examples')
  await page.locator('#examples:focus').waitFor()
  await examplesInView(page)
  const before = await section.boundingBox()
  await page.locator('[data-action=language]').click()
  await page.locator('[data-language=ru]').click()
  await page.waitForSelector('html[lang=ru]')
  await page.evaluate(() => new Promise(requestAnimationFrame))
  assert.ok(Math.abs((await section.boundingBox()).y - before.y) <= 1)
})

test('the homepage offers a real free drag, keyboard movement and a local reset at desktop and phone widths', async (t) => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [1024, 658],
  ]) {
    const page = await visit(t, '/', width, height)
    assert.equal(await page.locator('html').getAttribute('lang'), 'en')
    assert.equal(await page.locator('h1').innerText(), 'Better Drag')
    await shot(page, `home-${width}`)
    const handle = page.locator('[data-shape="grip"]')
    const before = await handle.boundingBox()
    const x = before.x + before.width / 2,
      y = before.y + before.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 35, y + 25, { steps: 6 })
    await page.mouse.up()
    const moved = await handle.boundingBox()
    assert.ok(Math.abs(moved.x - before.x - 35) < 1 && Math.abs(moved.y - before.y - 25) < 1)
    await handle.focus()
    await page.keyboard.press('ArrowRight')
    assert.ok((await handle.boundingBox()).x > moved.x)
    await page.locator('[data-reset="hero"]').click()
    assert.ok(Math.abs((await handle.boundingBox()).x - before.x) < 1)
  }
})

test('homepage previews are functional and keyboard sortable', async (t) => {
  const page = await visit(t)
  await page.getByText('Try it out').scrollIntoViewIfNeeded()
  const tile = page.locator('[data-mini="free"] button')
  await tile.focus()
  const start = await tile.boundingBox()
  await page.keyboard.press('ArrowLeft')
  assert.ok((await tile.boundingBox()).x < start.x)
  const first = page.locator('[data-mini="board"] li').first()
  const id = await first.getAttribute('data-key')
  await first.focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  assert.notEqual(await first.getAttribute('data-key'), id)
  await shot(page, 'mini')
})

async function phoneSort(t) {
  const page = await visit(t, route('zh-CN/'), 390, 844)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const list = page.locator('[data-mini="board"] ol')
  await list.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const card = page.locator('[data-key="A"]').last()
  const start = await card.boundingBox()
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, dx = 0, dy = 0) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: start.x + 19 + dx, y: start.y + 9 + dy }],
    })
  return { page, list, card, start, touch }
}

test('the homepage keeps the entire sortable card under the finger on a phone', async (t) => {
  const { page, list, card, start, touch } = await phoneSort(t)
  const appearance = () =>
    card.evaluate((el) => ({
      background: getComputedStyle(el).backgroundColor,
      radius: getComputedStyle(el).borderRadius,
      badge: getComputedStyle(el.querySelector('b')).backgroundColor,
      bar: el.querySelector('span').getBoundingClientRect().width,
      grip: getComputedStyle(el.querySelector('i')).fontSize,
    }))
  const before = await appearance()
  await touch('touchStart')
  await touch('touchMove', 12, 37)
  const moved = await card.boundingBox()
  assert.ok(Math.abs(moved.x - start.x - 12) < 1 && Math.abs(moved.y - start.y - 37) < 1)
  assert.deepEqual(await appearance(), before, 'keep the original background, badge, bar and grip')
  const peer = list.locator('[data-key="B"]')
  await page.waitForFunction(
    ([el, y]) => Math.abs(el.getBoundingClientRect().top - y) < 1,
    [await peer.elementHandle(), start.y],
    { timeout: 1000 },
  )
  await touch('touchEnd')
  assert.deepEqual(await list.locator('li').allTextContents(), ['B', 'A', 'C'])
  assert.ok(await card.evaluate((el) => el.getAnimations().length > 0), 'settle into the new slot')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await page.evaluate(() => document.fonts.ready)
  await list.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await touch('touchStart')
  await touch('touchMove', 12, 37)
  assert.equal(await list.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  await touch('touchMove', 260, 180)
  await page.waitForFunction(
    ([el, y]) => el.getBoundingClientRect().top > y + 70,
    [await card.elementHandle(), start.y],
    { timeout: 1000 },
  )
  const edge = await page.locator('[data-mini="board"] .mini-picture').boundingBox()
  const limited = await card.boundingBox()
  assert.ok(limited.x + limited.width <= edge.x + edge.width)
  assert.ok(limited.y + limited.height <= edge.y + edge.height)
  await touch('touchEnd')
  assert.deepEqual(await list.locator('li').allTextContents(), ['A', 'B', 'C'])
  assert.equal(await list.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  assert.deepEqual(await card.boundingBox(), start)

  // A slight sideways drift from the grip leaves the row but stays inside the preview.
  await touch('touchStart')
  await touch('touchMove', -23, 100)
  await touch('touchEnd')
  assert.deepEqual(await list.locator('li').allTextContents(), ['B', 'C', 'A'])
})

test('switching to reduced motion during a sort stops the movement immediately', async (t) => {
  const { page, list, card, start, touch } = await phoneSort(t)
  await touch('touchStart')
  await touch('touchMove', 0, 37)
  assert.ok((await card.boundingBox()).y > start.y + 30)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Allow the media change to render, without waiting through a possible return animation.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  assert.equal(await list.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  assert.deepEqual(await card.boundingBox(), start)
  await touch('touchEnd')
})

test('preferences load on demand without delaying the drawer or stealing search focus', async (t) => {
  const page = await visit(t)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(
    await page.evaluate(() =>
      performance.getEntriesByType('resource').some((r) => r.name.includes('/ui/Preferences.tsx')),
    ),
    false,
  )
  const gate = Promise.withResolvers()
  await page.route('**/ui/Preferences.tsx*', async (request) => {
    await gate.promise
    await request.continue()
  })
  const trigger = page.getByRole('button', { name: 'Preferences' })
  const drawer = page.getByRole('dialog', { name: 'Preferences' })
  try {
    await trigger.press('Enter')
    assert.ok(await drawer.isVisible())
    assert.ok(await drawer.getByRole('status').isVisible())
    assert.ok(await drawer.locator('button:focus').count())
    await page.keyboard.press('Control+k')
    await page.keyboard.type('drag')
  } finally {
    gate.resolve()
  }
  const search = page.locator('dialog input[type=search]')
  await page.locator('[data-result]').first().waitFor({ timeout: 3000 })
  assert.equal(await search.inputValue(), 'drag')
  assert.ok(await search.evaluate((el) => el.matches(':focus')))
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await trigger.press('Enter')
  await drawer.getByLabel('Six-digit HEX color').waitFor({ timeout: 2000 })
  await page.keyboard.press('Escape')
  assert.ok(await trigger.evaluate((el) => el.matches(':focus')))
})

test('a failed preferences request can be retried inside the open drawer', async (t) => {
  const page = await visit(t)
  await page.route('**/ui/Preferences.tsx*', (request) => request.abort(), { times: 1 })
  await page.locator('[data-pref]').click()
  const drawer = page.getByRole('dialog', { name: 'Preferences' })
  await drawer.getByRole('button', { name: 'Retry' }).press('Enter', { timeout: 2000 })
  await drawer.getByLabel('Six-digit HEX color').waitFor({ timeout: 2000 })
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('[data-pref]:focus').count())
})

test('the settings drawer changes the page, supports keyboard dismissal and restores saved choices on reload', async (t) => {
  const page = await visit(t)
  await page.getByRole('button', { name: 'Preferences' }).click()
  const dark = page.getByRole('button', { name: 'Dark', exact: true })
  await dark.waitFor({ state: 'visible', timeout: 1200 })
  await dark.click({ timeout: 4000 })
  await page.getByLabel('Six-digit HEX color').fill('#fe4400')
  await page.getByRole('button', { name: 'High contrast' }).click()
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  assert.equal(await page.locator('html').getAttribute('data-mode'), 'dark')
  assert.equal(await page.locator('html').getAttribute('data-contrast'), 'true')
  await page.reload()
  await page.waitForSelector('html[data-mode="dark"]', { timeout: 2500 })
  await page.getByRole('button', { name: 'Preferences' }).click()
  assert.equal((await page.getByLabel('Six-digit HEX color').inputValue()).toLowerCase(), '#fe4400')
  await shot(page, 'settings-dark')
  await page.getByRole('button', { name: 'Restore defaults' }).click()
  assert.equal(await page.locator('html').getAttribute('data-mode'), 'light')
})

test('a reader can open a localized guide, copy the installation line, jump to an API and navigate back', async (t) => {
  const page = await visit(t)
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.locator('.hero-copy .primary').click()
  await page.getByRole('heading', { name: 'Drag your first element' }).waitFor({ timeout: 1400 })
  await page.locator('.code-sample button').first().click()
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    `npm install ./${pin.filename}`,
  )
  await page.locator('[data-action="language"]').click()
  await page.locator('[data-language="zh-CN"]').click()
  await page.waitForSelector('html[lang=zh-CN]', { timeout: 2000 })
  assert.match(page.url(), /zh-CN\/guide\/start/)
  await shot(page, 'guide-zh')
  await page.locator('.reading-pane a[href*="/api/drag/"]').first().click({ timeout: 2000 })
  await page.waitForSelector('h1:has-text("drag")', { timeout: 2000 })
  await page.goBack()
  await page.waitForSelector('.reading-pane', { timeout: 2000 })
  assert.match(page.url(), /zh-CN\/guide\/start/)
})

test('playground changes affect movement, logs and the read-only code and survive links', async (t) => {
  const page = await visit(t)
  await page.locator('.hero-copy a[href*="/lab/free/"]').click()
  await page.waitForSelector('.motion-handle', { timeout: 2200 })
  await page.locator('.param-axis').getByRole('button', { name: 'Horizontal' }).click()
  const tile = page.locator('.motion-handle'),
    start = await tile.boundingBox()
  await tile.focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  assert.equal((await tile.boundingBox()).y, start.y)
  assert.equal((await tile.boundingBox()).x, start.x + 10)
  assert.match(page.url(), /axis=x/)
  await page.locator('[data-tab="trace"]').click()
  await page.getByText('settled', { exact: true }).first().waitFor({ timeout: 1200 })
  await page.locator('[data-tab="code"]').click()
  assert.match(await page.locator('.sample-preview pre').first().textContent(), /axis.*['"]x['"]/)
  assert.equal(await page.locator('[contenteditable=true]').count(), 0)
  await page.locator('[data-action=share]').click()
  await page.waitForSelector('.share-image', { timeout: 2000 })
  assert.match(await page.locator('.share-url').innerText(), /axis=x/)
  await page.keyboard.press('Escape')
  await page.reload()
  await page.waitForSelector('.motion-handle')
  assert.equal(await page.locator('.param-axis [aria-pressed=true]').innerText(), 'Horizontal')
  assert.match(await page.locator('.lab-intro').innerText(), /Horizontal/)
  await page.locator('.sample-preview pre').first().waitFor()
  await shot(page, 'lab')
  await page.locator('[data-action=reset-demo]').click()
  assert.equal(new URL(page.url()).search, '')
})
test('Vue 3 follows phone settings through copy and download without preloading Vue', async (t) => {
  const page = await visit(t, route('en/lab/free/'), 320, 740)
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read'])
  const sample = page.locator('.sample-preview')
  const vue = sample.getByRole('button', { name: 'Vue 3' })
  await vue.tap({ timeout: 3000 })
  await page.locator('[data-action=adjust]').tap()
  await page.locator('dialog .param-axis').getByRole('button', { name: 'Horizontal' }).tap()
  await page.locator('.mobile-adjust .done').tap()
  assert.equal(await vue.getAttribute('aria-pressed'), 'true')
  const options = sample.locator('.choices button')
  assert.deepEqual(await options.allTextContents(), [
    'JavaScript',
    'TypeScript',
    'React',
    'Vue 3',
    'React Native',
  ])
  assert.ok(
    await options.evaluateAll((buttons) =>
      buttons.every((button) => {
        const { left, right } = button.getBoundingClientRect()
        return left >= 0 && right <= innerWidth && button.scrollWidth <= button.clientWidth
      }),
    ),
  )
  const snippet = await sample.locator('pre').first().textContent()
  assert.match(snippet, /from 'vue'/)
  assert.match(snippet, /from 'better-drag\/vue'/)
  assert.match(snippet, /axis: "x"/)
  await sample.locator('summary').tap()
  await sample.locator('.code-sample').nth(1).waitFor()
  for (const code of await sample.locator('.code-sample').all()) {
    await code.locator('button').tap()
    await page.waitForFunction(
      async (text) => (await navigator.clipboard.readText()) === text,
      await code.locator('pre').textContent(),
      { timeout: 2500 },
    )
  }
  const resources = await page.evaluate(() =>
    performance.getEntriesByType('resource').map((r) => r.name),
  )
  assert.ok(!resources.some((url) => /vue\.iife|node_modules\/.*vue/.test(url)))
  const file = page.waitForEvent('download')
  await sample.locator('[data-download=vue]').tap()
  const zip = await file
  assert.equal(zip.suggestedFilename(), `better-drag-free-vue-${pin.version}.zip`)
  const files = unzipSync(readFileSync(await zip.path()))
  assert.match(strFromU8(files['src/main.ts']), /axis: "x"/)
  assert.match(strFromU8(files['src/main.ts']), /from 'vue'/)
  assert.match(strFromU8(files['src/main.ts']), /from 'better-drag\/vue'/)
  await shot(page, 'lab-vue-phone')
})

test('the searchable gallery reaches a real example on a phone', async (t) => {
  const page = await visit(t, '/', 390, 844)
  await page.getByText('All examples').click()
  await page.getByPlaceholder('Find an example').fill('joystick', { timeout: 1600 })
  await page.locator('[data-example-link=joystick]').click()
  await page.waitForSelector('.tool-stick', { timeout: 1600 })
  await page.waitForURL(/\/lab\/joystick\//)
  await page.waitForSelector('.lab-page .tool-stick')
  await shot(page, 'lab-mobile')
})

test('search shortcuts accept typing from the first keystroke', async (t) => {
  const page = await visit(t, route('zh-CN/'))
  const trigger = page.getByRole('button', { name: '搜索文档', exact: true })
  assert.equal(await trigger.getAttribute('aria-keyshortcuts'), 'Control+k Meta+k')
  assert.doesNotMatch(await trigger.innerText(), /⌘/)
  for (const shortcut of ['Meta+k', 'Control+k']) {
    await page.keyboard.press(shortcut)
    await page.keyboard.type('drag')
    const field = page.locator('dialog input[type=search]')
    assert.equal(await field.inputValue({ timeout: 2000 }), 'drag', shortcut)
    assert.doesNotMatch(await page.locator('.search-keys').innerText(), /↵/)
    await page.locator('[data-result]').first().waitFor({ timeout: 3000 })
    assert.ok(await field.evaluate((el) => el.matches(':focus')))
    await page.keyboard.press('Escape')
    assert.equal(await field.inputValue(), '')
    await page.keyboard.press('Escape')
    await page.locator('dialog').waitFor({ state: 'hidden', timeout: 1500 })
  }
})

test('search accepts the first input when reopened at the end of its exit', async (t) => {
  const page = await visit(t, route('zh-CN/'))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.locator('.search-trigger').click()
  await page.locator('dialog.search').evaluate(async (dialog) => {
    await Promise.allSettled(dialog.getAnimations().map((a) => a.finished))
    dialog.requestClose()
    const exit = dialog.getAnimations().find((a) => a.transitionProperty === 'opacity')
    if (!exit) throw Error('Expected a search exit transition')
    // Deliver the shortcut at the transition boundary, before queued render work.
    // The dialog releases its surface on either completion or cancellation.
    await Promise.allSettled([exit.finished])
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'k', ctrlKey: true }),
    )
  })
  await page.keyboard.type('drag')
  const input = page.locator('dialog.search input[type=search]')
  assert.equal(await input.inputValue({ timeout: 2000 }), 'drag')
  assert.ok(await input.evaluate((el) => el === document.activeElement))
  await page.keyboard.press('Escape')
  assert.equal(await input.inputValue(), '')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  assert.equal(await page.evaluate(() => document.body.style.overflow), '')
})

test('search keeps a visible focus ring on a fresh mobile page and restores its trigger', async (t) => {
  const page = await visit(t, route('en/guide/start/'), 390, 750)
  const trigger = page.locator('.search-trigger')
  await trigger.tap()
  const input = page.locator('dialog input[type=search]')
  assert.ok(await input.evaluate((el) => el.matches(':focus')))
  assert.ok(
    await input.evaluate((el) => getComputedStyle(el.parentElement).outlineStyle !== 'none'),
  )
  await page.keyboard.insertText('拖动')
  assert.equal(await input.inputValue(), '拖动')
  await page.keyboard.press('Escape')
  assert.equal(await input.inputValue(), '')
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  assert.ok(await trigger.evaluate((el) => el.matches(':focus')))
})

test('search shortcut moves focus from a panel or result back into the query', async (t) => {
  const page = await visit(t, route('en/guide/start/'))
  const trigger = page.locator('[data-pref]')
  await trigger.click()
  await page.keyboard.press('Meta+k')
  const input = page.locator('dialog input[type=search]')
  assert.ok(await input.evaluate((el) => el.matches(':focus')))
  await page.keyboard.type('drag')
  await page.locator('[data-result]').first().focus({ timeout: 3000 })
  await page.keyboard.press('Control+k')
  assert.ok(await input.evaluate((el) => el.matches(':focus')))
  assert.equal(await input.inputValue(), 'drag')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  assert.ok(await trigger.evaluate((el) => el.matches(':focus')))
})

test('search navigation closes both dialogs and releases page scrolling', async (t) => {
  const page = await visit(t, route('en/lab/free/'), 390, 750)
  for (const [query, destination] of [
    ['Direction lock', 'lab/axis/'],
    ['DragOptions.axis', 'api/DragOptions/#DragOptions.axis'],
  ]) {
    await page.locator('[data-action=share]').click()
    await page.keyboard.press('Control+k')
    assert.equal(await page.locator('dialog[open]').count(), 2)
    await page.keyboard.insertText(query)
    await page.keyboard.press('Enter')
    await page.waitForURL(`**/${destination}`, { timeout: 3000 })
    await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, {
      timeout: 1500,
    })
    assert.equal(await page.locator('dialog[open]').count(), 0)
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).overflowY), 'hidden')
  }
  await page.locator('[id="DragOptions.axis"]:focus').waitFor({ timeout: 1500 })
  await page.goBack()
  await page.waitForURL('**/lab/axis/')
  await page.locator('main:focus').waitFor({ timeout: 1500 })
})

test('localized search covers pinyin, option anchors, recent pages and draggable favorites', async (t) => {
  const page = await visit(t, route('zh-CN/guide/start/'))
  await page.waitForSelector('.reading-pane')
  await page.locator('.page-section button').click()
  await page.keyboard.press('Control+k')
  const field = page.locator('dialog input[type=search]')
  await field.fill('tuodong', { timeout: 1500 })
  await page.locator('[data-result="guide/start"]').first().waitFor({ timeout: 3000 })
  await field.fill('GestureRule.minSpeed')
  const composing = await field.evaluate((input) =>
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        key: 'Enter',
        isComposing: true,
        cancelable: true,
      }),
    ),
  )
  assert.equal(composing, true, 'allow IME confirmation without search navigation')
  await page.keyboard.press('Enter')
  await page.waitForSelector('[id="GestureRule.minSpeed"]', { timeout: 1600 })
  assert.equal(new URL(page.url()).hash, '#GestureRule.minSpeed')
  await page.locator('.page-section button').click()
  await page.keyboard.press('Control+k')
  await page.locator('[data-saved] li').first().waitFor({ timeout: 1200 })
  const items = page.locator('[data-saved] li')
  assert.equal(await items.count(), 2)
  const firstName = await items.first().getAttribute('data-page')
  await items.first().locator('.drag-saved').focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await page.waitForFunction(
    (name) => document.querySelector('[data-saved] li')?.dataset.page !== name,
    firstName,
    { timeout: 1500 },
  )
  await shot(page, 'search-zh')
  await page.keyboard.press('Escape')
  await page.reload()
  await page.locator('.search-trigger').click()
  await page.waitForSelector('[data-saved]', { timeout: 2000 })
  assert.equal(await page.locator('[data-saved] li').count(), 2)
})

test('DevTools records, replays and exports only requested input and identifies shared contacts', async (t) => {
  const page = await visit(t, route('en/inspector/'))
  await page.getByRole('button', { name: 'Observe a second controller' }).click({ timeout: 1400 })
  await page.locator('[data-inspect=record]').click()
  const tile = page.locator('[data-inspect=grip]')
  const start = await tile.boundingBox()
  await page.mouse.move(start.x + 28, start.y + 28)
  await page.mouse.down()
  await page.mouse.move(start.x + 87, start.y + 84, { steps: 8 })
  await page.mouse.up()
  const finish = await tile.boundingBox()
  await page.locator('[data-inspect=stop]').click()
  assert.equal(await page.locator('[data-inspect=conflicts]').innerText(), '1')
  assert.equal(await page.locator('.inspect-values dd').nth(4).innerText(), 'right')
  await page.locator('[data-inspect=play]').click()
  await page.getByText('Final position matches.', { exact: true }).waitFor({ timeout: 3000 })
  assert.ok(Math.abs((await tile.boundingBox()).x - finish.x) < 1)
  assert.equal(await page.locator('[data-inspect=conflicts]').innerText(), '1')
  assert.equal(await page.locator('.inspect-values dd').nth(4).innerText(), 'right')
  await page
    .locator('.event-list strong')
    .getByText('release', { exact: true })
    .first()
    .waitFor({ timeout: 1000 })
  const pending = page.waitForEvent('download')
  await page.locator('[data-inspect=export]').click()
  const trace = await pending
  const recording = JSON.parse((await import('node:fs')).readFileSync(await trace.path(), 'utf8'))
  assert.equal(recording.version, 1)
  assert.ok(recording.actions.some((x) => x.action.type === 'down'))
  assert.ok(recording.actions.some((x) => x.action.type === 'up'))
  await shot(page, 'tools')
  await page.locator('[data-inspect=clear]').click()
  assert.equal(await page.locator('[data-inspect=play]').isDisabled(), true)
})

test('DevTools keeps the recording when reduced motion changes', async (t) => {
  const page = await visit(t, route('zh-CN/inspector/'), 1300, 800)
  const mirror = page.getByRole('button', { name: '观察第二个控制器' })
  assert.ok(await mirror.isEnabled())
  await page.locator('[data-inspect=record]').click()
  assert.ok(await mirror.isDisabled())
  assert.match(await page.locator('.inspector-grid aside').innerText(), /清除录制/)
  const grip = page.locator('[data-inspect=grip]')
  const start = await grip.boundingBox()
  await page.mouse.move(start.x + 24, start.y + 24)
  await page.mouse.down()
  await page.mouse.move(start.x + 98, start.y + 70, { steps: 8 })
  await page.mouse.up()
  await page.locator('[data-inspect=stop]').click()
  const play = page.locator('[data-inspect=play]')
  const save = page.locator('[data-inspect=export]')
  assert.ok((await play.isEnabled()) && (await save.isEnabled()))
  const exportTrace = async () => {
    const pending = page.waitForEvent('download')
    await save.click()
    return readFileSync(await (await pending).path(), 'utf8')
  }
  const trace = await exportTrace()
  const finish = await grip.boundingBox()
  await page.locator('[data-pref]').click()
  await page.getByRole('button', { name: '减少动画' }).click()
  await page.keyboard.press('Escape')
  assert.ok(await play.isEnabled())
  assert.ok(await save.isEnabled())
  assert.deepEqual(await grip.boundingBox(), finish)
  assert.equal(await exportTrace(), trace)
  assert.ok(await mirror.isDisabled())
  await play.evaluate((button) => {
    button.click()
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  assert.deepEqual(await grip.boundingBox(), finish, 'reduced motion jumps to the end')
  await page.getByText('最终位置一致。', { exact: true }).waitFor({ timeout: 3000 })
  assert.ok(await mirror.isDisabled())
  await page.locator('[data-inspect=clear]').click()
  await mirror.click({ timeout: 1200 })
  assert.equal(await mirror.getAttribute('aria-pressed'), 'true')
})

test('performance explains simulation and links to verifiable package details at two widths', async (t) => {
  const page = await visit(t, route('en/performance/'))
  assert.equal(await page.locator('h1').innerText(), 'Performance and compatibility')
  assert.equal(await page.locator('[data-bundle]').count(), Object.keys(pin.sizes).length)
  assert.equal(
    await page.locator('[data-package-bytes]').getAttribute('data-package-bytes'),
    String(pin.packageBytes),
  )
  for (const key of ['./core', './web', './react', './vue', './full']) {
    assert.equal(
      await page.locator(`[data-entry-size="${key}"] dd`).getAttribute('title'),
      `${pin.sizes[key].gzip} B`,
    )
  }
  assert.ok((await page.getByText('120 Hz', { exact: true }).count()) > 0)
  assert.match(await page.locator('main').innerText(), /physical 120 Hz display/)
  await shot(page, 'performance')
  await page.locator('main a[href*="/versions/"]').first().click()
  await page.locator('h1:has-text("Versions")').waitFor({ timeout: 2000 })
  assert.match(await page.locator('h1').innerText(), /Versions/)
  assert.ok((await page.locator('main').innerText()).includes(pin.revision.slice(0, 10)))
  const file = page.waitForEvent('download')
  await page.locator('main a[download]').first().click()
  const downloaded = await file
  const { createHash } = await import('node:crypto')
  assert.equal(
    createHash('sha256')
      .update(readFileSync(await downloaded.path()))
      .digest('hex'),
    pin.sha256,
  )
  await page.setViewportSize({ width: 350, height: 740 })
  await page.locator('[data-action=language]').click()
  await page.locator('[data-language=de]').click()
  await page.waitForSelector('html[lang=de]')
  await shot(page, 'versions-mobile')
  await page.goto(new URL(route('ru/performance/'), origin).href)
  await page.waitForSelector('[data-bundle]', { timeout: 2000 })
  await shot(page, 'perf-mobile')
})

test('unknown versions and broken API deep links show an explicit recovery page', async (t) => {
  const page = await visit(t, route('en/api/NotASymbol/'))
  await page.waitForSelector('[data-missing]', { timeout: 1000 })
  assert.ok(await page.locator('[data-missing] a[href*="/guide/"]').count())
  await page.goto(new URL('/v/0.0.0/ja/lab/free/', origin).href)
  await page.waitForSelector('[data-missing]', { timeout: 1000 })
  assert.equal(await page.locator('[data-runtime]').count(), 0)
})

test('keyboard access, section URLs and locale changes keep the reader on the same field', async (t) => {
  const page = await visit(t, route('en/api/DragOptions/'))
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.activeElement.id === 'content', null, { timeout: 1300 })
  await page.locator('.doc-toc a[href="#DragOptions.onRelease"]').click()
  await page.waitForURL('**/#DragOptions.onRelease')
  await page.waitForFunction(
    () =>
      Math.abs(document.getElementById('DragOptions.onRelease').getBoundingClientRect().top - 100) <
      30,
    null,
    { timeout: 1000 },
  )
  await page.evaluate(() => document.getElementById('DragOptions.threshold').scrollIntoView())
  const y = await page
    .locator('[id="DragOptions.threshold"]')
    .evaluate((el) => el.getBoundingClientRect().top)
  await page.locator('[data-action=language]').click()
  await page.locator('[data-language=ja]').click()
  await page.waitForSelector('html[lang=ja]')
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  )
  const newY = await page
    .locator('[id="DragOptions.threshold"]')
    .evaluate((el) => el.getBoundingClientRect().top)
  assert.ok(
    Math.abs(newY - y) < 14,
    'translation retains current field, even if hash is stale ' +
      JSON.stringify([y, newY, page.url()]),
  )
  assert.match(await page.title(), /DragOptions/)
  await page.locator('.doc-version').click()
  const selected = page.locator('dialog [data-version][aria-current]')
  assert.ok((await selected.getAttribute('href')).includes('/ja/api/DragOptions/'))
  await page.keyboard.press('Escape')
})

test('ten locales retain the same playground options, including phone adjust and reset', async (t) => {
  const page = await visit(t, route('en/lab/free/?axis=x&threshold=12'), 390, 844)
  const locales = Object.keys(JSON.parse(readFileSync('config/locales.json', 'utf8')).locales)
  for (const locale of [...locales.slice(1), 'en']) {
    await page.locator('[data-action=language]').click()
    await page.locator(`[data-language="${locale}"]`).click()
    await page.waitForSelector(`html[lang="${locale}"]`)
    assert.equal(new URL(page.url()).search, '?axis=x&threshold=12')
    await page.locator('[data-action=adjust]').click()
    const dialog = page.locator('dialog')
    assert.equal(await dialog.locator('.param-axis button[aria-pressed=true]').count(), 1, locale)
    await page.keyboard.press('Escape')
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      locale,
    )
  }
  await page.locator('[data-action=reset-demo]').click()
  await page.waitForFunction(() => location.search === '')
})

test('a grip dragged to its far corner leaves the full reset control and coordinates reachable', async (t) => {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    const page = await visit(t, route('zh-CN/'), width, height)
    const handle = page.locator('[data-shape=grip]')
    const center = await handle.boundingBox()
    const end = page.locator('[data-reset=hero]')
    const box = await end.boundingBox()
    await page.mouse.move(center.x + center.width / 2, center.y + center.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + 25, box.y + 25, { steps: 10 })
    await page.mouse.up()
    const corner = await handle.boundingBox()
    assert.ok(corner.x > center.x && corner.y > center.y)
    assert.ok(corner.y + corner.height <= box.y, 'readout below draggable bounds')
    assert.ok(box.width >= 44 && box.height >= 44)
    await end.click({ timeout: 1300 })
    assert.ok(Math.abs((await handle.boundingBox()).x - center.x) < 1)
  }
})

test('phone adjustment preserves a single live example, its coordinates and recorded changes', async (t) => {
  const page = await visit(t, route('en/lab/free/'), 390, 844)
  const primary = page.locator('.lab-stage .motion-handle')
  await primary.press('ArrowRight')
  await primary.press('ArrowDown')
  const where = () => page.locator('.motion-xy:visible').first().innerText()
  const from = await where()
  assert.match(from, /X 10\s+Y 10/)
  await page.locator('[data-action=adjust]').click()
  const dialog = page.locator('dialog')
  await dialog.locator('.motion-handle').waitFor({ timeout: 2000 })
  assert.equal(await dialog.locator('.motion-xy').innerText(), from)
  assert.equal(await page.locator('[data-runtime=free]').count(), 1)
  await dialog.locator('.param-axis button').getByText('Horizontal', { exact: true }).click()
  await dialog.locator('.motion-handle').press('ArrowRight')
  const to = await dialog.locator('.motion-xy').innerText()
  assert.match(to, /X 20\s+Y 10/)
  await dialog.locator('.done').click({ timeout: 1500 })
  assert.equal(await where(), to)
  await page.locator('[data-tab=trace]').click()
  assert.match(await page.locator('.event-list li').first().innerText(), /x 20 · y 10/)
})

test('static hosts may serve explicit index.html links at root and deep in a version', async (t) => {
  const page = await visit(t, '/index.html')
  assert.equal(await page.locator('main h1').innerText(), 'Better Drag')
  await page.goto(new URL(route('zh-CN/api/DragOptions/index.html#DragOptions.axis'), origin).href)
  await page.waitForSelector('html[data-ready=api]')
  await page.waitForSelector('[id="DragOptions.axis"]')
  assert.equal(await page.locator('main h1').innerText(), 'DragOptions')
})

test('every lab setting distinguishes demo limits from public API fields and links both ways', async (t) => {
  const page = await visit(t, route('en/lab/free/?axis=x&inertia=true&friction=7'))
  await page.locator('[data-tab=options]').click({ timeout: 1600 })
  const row = page.locator('[data-setting=friction]')
  await row.locator('[data-meaning]').waitFor({ timeout: 2500 })
  assert.match(await row.locator('[data-meaning]').innerText(), /friction|drag|resistance|slows/i)
  const mass = page.locator('[data-setting=mass] [data-meaning]')
  assert.match(await mass.innerText(), /spring/i)
  assert.match(await row.innerText(), /InertiaOptions.friction/)
  assert.match(await row.innerText(), /7/)
  await row.locator('a').first().click()
  await page.waitForURL('**/api/InertiaOptions/#InertiaOptions.friction')
  await page.locator('[id="InertiaOptions.friction"] [data-try-option]').click()
  await page.waitForURL('**/lab/inertia/')
  await page.locator('.param-friction input[type=range]').first().waitFor()
  await page.goto(new URL(route('zh-CN/lab/photo/'), origin).href)
  await page.locator('[data-tab=options]').click()
  assert.match(await page.locator('[data-setting=exposure]').innerText(), /示例/)
  assert.match(
    await page.locator('[data-setting=exposure] [data-meaning]').innerText(),
    /亮度|亮暗|明暗/,
  )
  assert.match(await page.locator('[data-setting=radius] [data-meaning]').innerText(), /高度/)
  assert.equal(await page.locator('[data-setting=exposure]').count(), 1)
  assert.equal(await page.locator('[data-setting=exposure] a').count(), 0)
  await page.goto(new URL(route('ja/lab/board/'), origin).href)
  await page.locator('[data-tab=options]').click()
  assert.match(await page.locator('[data-setting=gripOnly] [data-meaning]').innerText(), /ハンドル/)
  assert.match(await page.locator('[data-setting=copy] [data-meaning]').innerText(), /コピー|複製/)
})

test('an anchor survives forward navigation and a missing field has a working recovery link', async (t) => {
  const page = await visit(t, route('en/api/DragOptions/'))
  await page.locator('.doc-toc a[href="#DragOptions.axis"]').click()
  const y = () =>
    page.locator('[id="DragOptions.axis"]').evaluate((el) => el.getBoundingClientRect().top)
  await page.waitForFunction(() => window.scrollY > 200)
  const before = await y()
  await page.goBack()
  await page.waitForFunction(() => window.scrollY === 0)
  assert.ok(
    await page
      .locator('.doc-toc a[href="#DragOptions.axis"]')
      .evaluate((el) => el === document.activeElement),
  )
  await page.goForward()
  await page.waitForSelector('html[data-ready=api]')
  await page.waitForFunction(
    (y) =>
      Math.abs(document.getElementById('DragOptions.axis').getBoundingClientRect().top - y) < 3,
    before,
    { timeout: 1200 },
  )
  await page.goto(new URL(route('en/api/DragOptions/#DragOptions.removed'), origin).href)
  await page.locator('[data-missing-anchor] a').click({ timeout: 1600 })
  assert.equal(new URL(page.url()).hash, '')
  await page.locator('[id="DragOptions.axis"]').waitFor()
})
test('a saved row follows touch inside the search dialog and neighbours make room', async (t) => {
  const page = await visit(t, route('zh-CN/guide/start/'), 390, 844)
  await page.evaluate(() =>
    localStorage.setItem(
      'better-drag.saved',
      JSON.stringify(['lab/axis', 'lab/free', 'lab/board']),
    ),
  )
  await page.reload()
  await page.waitForSelector('html[data-ready]')
  await page.keyboard.press('Meta+k')
  const rows = page.locator('dialog [data-saved] li')
  await rows.first().waitFor({ timeout: 3900 })
  await page.evaluate(() => document.fonts.ready)
  const active = rows.first()
  const grip = await active.locator('.drag-saved').boundingBox()
  const start = await active.boundingBox()
  const next = await rows.nth(1).boundingBox()
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, ...touchPoints) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const x = grip.x + 14,
    y = grip.y + 18
  await touch('touchStart', { x, y })
  await touch('touchMove', { x, y: y + 12 })
  await touch('touchMove', { x, y: y + next.y - start.y })
  assert.ok(
    Math.abs((await active.boundingBox()).y - next.y) < 1,
    'the entire saved row follows the grip in the modal',
  )
  await page.waitForFunction(
    ([el, y]) => Math.abs(el.getBoundingClientRect().top - y) < 1,
    [await rows.nth(1).elementHandle(), start.y],
    { timeout: 1000 },
  )
  await touch('touchEnd')
  await page.waitForFunction(
    () => document.querySelector('[data-saved] li')?.dataset.page === 'lab/free',
    null,
    { timeout: 1200 },
  )
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem('better-drag.saved'))),
    ['lab/free', 'lab/axis', 'lab/board'],
  )
})

test('saved entries from a different version do not change the visible reorder indexes', async (t) => {
  const page = await visit(t, '/')
  await page.evaluate(() =>
    localStorage.setItem(
      'better-drag.saved',
      JSON.stringify(['lab/removed', 'lab/free', 'lab/axis']),
    ),
  )
  await page.reload()
  await page.locator('.search-trigger').click()
  const rows = page.locator('[data-saved] li')
  await rows.first().locator('.reorder button').nth(1).click()
  assert.equal(await rows.first().getAttribute('data-page'), 'lab/axis')
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem('better-drag.saved'))),
    ['lab/removed', 'lab/axis', 'lab/free'],
  )
  const grip = rows.first().locator('.drag-saved')
  await grip.focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await page.waitForFunction(
    () => document.querySelector('[data-saved] li')?.dataset.page === 'lab/free',
    null,
    { timeout: 1200 },
  )
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem('better-drag.saved'))),
    ['lab/removed', 'lab/free', 'lab/axis'],
  )
})
test('short landscape sheets scroll every control into view without the preview covering the buttons', async (t) => {
  for (const id of ['photo', 'board', 'orbit', 'transform', 'free']) {
    const page = await visit(t, route(`en/lab/${id}/`), 844, 390)
    await page.locator('[data-action=adjust]').click()
    const dialog = page.locator('dialog[open]')
    const param = dialog.locator('.param button,.param input[type=range]').first()
    await param.click({ timeout: 1300 })
    await dialog.locator('.done').click({ timeout: 1300 })
    await dialog.waitFor({ state: 'hidden', timeout: 1000 })
  }
})
test('phone grid previews keep the whole handle in view and settle on a reachable intersection', async (t) => {
  for (const [path, stage, handle] of [
    ['', '[data-mini=snap] .mini-picture', '.mini-piece'],
    ['lab/snap/', '.bd-motion', '.motion-handle'],
  ]) {
    const page = await visit(t, route(`zh-CN/${path}`), 390, 844)
    const frame = page.locator(stage)
    const tile = frame.locator(handle)
    await tile.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const area = await frame.boundingBox()
    const start = await tile.boundingBox()
    const x = start.x + start.width / 2
    const y = start.y + start.height / 2
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, ...touchPoints) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    await touch('touchStart', { x, y })
    await touch('touchMove', { x: x + 56, y: y + 32 })
    // A classic scrollbar consumes part of the viewport. Drag past the
    // stage, then require the last reachable grid stop, including on Linux.
    const travel = await tile.evaluate((el) => (el.parentElement.clientWidth - el.offsetWidth) / 2)
    assert.ok(travel >= 80 && travel % 40 === 0)
    await touch('touchMove', { x: area.x + area.width + 4, y: y + 170 })
    await page.waitForFunction(
      ([el, target]) => Math.abs(el.getBoundingClientRect().x - target) < 0.1,
      [await tile.elementHandle(), start.x + travel],
      { timeout: 1000 },
    )
    const edge = await tile.boundingBox()
    assert.ok(area.x + area.width - edge.x - edge.width >= 9, `${stage}: right clearance`)
    assert.ok(area.y + area.height - edge.y - edge.height >= 9, `${stage}: bottom clearance`)
    await touch('touchEnd')
    await page.waitForFunction(
      ([el, start]) => {
        const rect = el.getBoundingClientRect()
        const aligned = (d) => Math.abs(d - Math.round(d / 40) * 40) < 0.1 && d > 35
        return aligned(rect.x - start.x) && aligned(rect.y - start.y)
      },
      [await tile.elementHandle(), start],
      { timeout: 1500 },
    )
    if (path) {
      const label = await frame.locator('output').boundingBox()
      assert.ok(label.y + label.height < edge.y || label.x + label.width < edge.x)
      await page.setViewportSize({ width: 320, height: 568 })
      await page.waitForFunction(
        () => document.querySelector('.motion-xy').value.match(/^X 80\s+Y 40$/),
        undefined,
        { timeout: 1200 },
      )
    }
  }
})

test('homepage previews respect explicit reduced motion and match playground defaults', async (t) => {
  const page = await visit(t)
  await page.evaluate(() =>
    localStorage.setItem('better-drag.preferences', JSON.stringify({ reduce: true })),
  )
  await page.reload()
  await page.waitForSelector('html[data-reduce=true]')
  const snap = page.locator('[data-mini=snap] .mini-piece')
  const initial = await snap.boundingBox()
  await snap.press('ArrowRight')
  assert.ok(Math.abs((await snap.boundingBox()).x - initial.x - 40) < 0.2)
  const circle = page.locator('[data-mini=inertia] .mini-piece')
  const rect = await circle.boundingBox()
  await page.mouse.move(rect.x + 20, rect.y + 30)
  await page.mouse.down()
  await page.mouse.move(rect.x + 55, rect.y + 30, { steps: 4 })
  await page.mouse.up()
  const release = await circle.boundingBox()
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  assert.ok(Math.abs((await circle.boundingBox()).x - release.x) < 0.2)
})

test('resize keeps the edited shape and shares the angle from either control', async (t) => {
  const page = await visit(t, route('en/lab/resize/'))
  const preview = page.locator('.bdx-angle')
  const panel = page.locator('.param-angle input[type=range]')
  const shape = page.locator('.bdx-art')
  const size = () => shape.evaluate((el) => [el.offsetWidth, el.offsetHeight])
  const original = await size()
  await preview.fill('60')
  await preview.fill('0')
  assert.deepEqual(await size(), original)
  // Pick a shape that fits at both angles, including the touch targets.
  for (let i = 0; i < 3; i++) await page.locator('[data-edge=e]').press('Shift+ArrowLeft')
  const edited = await size()
  assert.notDeepEqual(edited, original)
  await preview.fill('65')
  await preview.press('ArrowRight')
  assert.equal(await preview.inputValue(), '70')
  assert.ok(await preview.evaluate((el) => el === document.activeElement))
  assert.equal(await panel.inputValue(), '70')
  await page.locator('.param-aspectRatio button').click()
  assert.equal(await preview.inputValue(), '70')
  assert.deepEqual(await size(), edited)
  assert.match(await page.locator('.sample-preview pre').first().textContent(), /angle.*70/)
  await page.locator('[data-action=share]').click()
  assert.match(await page.locator('.share-url').innerText(), /angle=70/)
  await page.keyboard.press('Escape')
  await panel.press('ArrowLeft')
  assert.equal(await preview.inputValue(), '65')
  assert.deepEqual(await size(), edited)
  await page.reload()
  assert.equal(await preview.inputValue(), '65')
  await page.locator('[data-action=reset-demo]').click()
  assert.equal(await preview.inputValue(), '0')
})

test('ring progress stays editable from both controls when its step changes', async (t) => {
  const page = await visit(t, route('en/lab/ring/'))
  const ring = page.locator('.tool-ring')
  const panel = page.locator('.param-progress input[type=range]')
  await ring.press('ArrowRight')
  assert.equal(await panel.inputValue(), '66')
  assert.ok(await ring.evaluate((el) => el === document.activeElement))
  await page.locator('.param-step input[type=range]').fill('5')
  assert.equal(await ring.getAttribute('aria-valuenow'), '66')
  await ring.press('ArrowRight')
  assert.match(page.url(), /progress=70/)
  await panel.press('ArrowLeft')
  assert.equal(await ring.getAttribute('aria-valuenow'), '69')
})

test('photo rulers, preview and settings agree without losing the light position', async (t) => {
  const page = await visit(t, route('en/lab/photo/'))
  const view = page.locator('.bd-studio-view')
  const focus = page.locator('.bd-studio-focus')
  const position = () => focus.evaluate((el) => [el.style.left, el.style.top])
  const start = await position()
  await view.press('Shift+ArrowRight')
  const moved = await position()
  assert.notDeepEqual(moved, start)
  for (const [key, value] of [
    ['exposure', '0.1'],
    ['warmth', '13'],
  ]) {
    const ruler = page.locator('.bd-studio-ruler').nth(key === 'exposure' ? 0 : 1)
    await ruler.press('ArrowRight')
    assert.equal(await page.locator(`.param-${key} input[type=range]`).inputValue(), value)
    assert.ok(await ruler.evaluate((el) => el === document.activeElement))
  }
  await page.locator('.param-radius input[type=range]').fill('50')
  await page.locator('.param-exposure input[type=range]').fill('1.2')
  await page.locator('.bd-studio-view[aria-busy=false]').waitFor({ timeout: 2000 })
  assert.equal(await page.locator('.bd-studio-ruler').first().getAttribute('aria-valuenow'), '1.2')
  assert.deepEqual(await position(), moved)
  assert.match(page.url(), /exposure=1.2&warmth=13&radius=50/)
  await page.locator('[data-action=reset-demo]').click()
  assert.deepEqual(await position(), start)
  assert.equal(new URL(page.url()).search, '')
})

test('multi restores both tiles after fitting the smaller phone settings preview', async (t) => {
  for (const [width, height] of [
    [568, 320],
    [390, 844],
    [844, 390],
  ]) {
    const page = await visit(t, route('en/lab/multi/?secondPointer=takeover'), width, height)
    const buttons = page.locator('.tool-actions').first().locator('button')
    for (let i = 0; i < 8; i++) await buttons.nth(1).press('Enter')
    for (let i = 0; i < 3; i++) await buttons.last().press('Enter')
    const other = page.locator('.tool-card').last()
    await other.press('Shift+ArrowRight')
    await other.press('Shift+ArrowDown')
    await other.press('Shift+ArrowDown')
    const measure = async () => {
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      )
      const area = await page.locator('.tool-pair').boundingBox()
      const boxes = []
      for (const card of await page.locator('.tool-card').all()) {
        const box = await card.boundingBox()
        const x = box.x - area.x
        const y = box.y - area.y
        assert.ok(x >= -0.5 && y >= -0.5)
        assert.ok(x + box.width <= area.width + 0.5 && y + box.height <= area.height + 0.5)
        boxes.push([x, y, box.width, box.height])
      }
      return boxes
    }
    const original = await measure()
    await page.locator('[data-action=adjust]').click()
    const fitted = await measure()
    assert.ok(fitted[0][2] < original[0][2])
    await page.locator('.mobile-adjust .done').click()
    await page.locator('.lab-stage .tool-pair').waitFor({ timeout: 1500 })
    const restored = await measure()
    for (const [index, box] of original.entries()) {
      assert.ok(
        box.every((v, i) => Math.abs(v - restored[index][i]) < 0.1),
        `${width}×${height}`,
      )
    }
  }
})

test('the default playground keeps keyboard focus through consecutive changes', async (t) => {
  const page = await visit(t, route('en/lab/'))
  const range = page.locator('.param-sensitivity input[type=range]').first()
  await range.focus()
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('ArrowRight')
    await page.evaluate(
      () => new Promise((raf) => requestAnimationFrame(() => requestAnimationFrame(raf))),
    )
  }
  assert.equal(await range.inputValue(), '1.3')
  assert.ok(await range.evaluate((el) => el === document.activeElement))
})

test('mobile navigation reopens on the chosen page without moving the reader', async (t) => {
  for (const [from, to, trigger] of [
    ['api/', 'api/DragOptions/', '.mobile-contents button:first-child'],
    ['guide/start/', 'guide/sorting/', '.mobile-contents button:first-child'],
    ['lab/free/', 'lab/photo/', '.lab-crumb button'],
  ]) {
    const page = await visit(t, route(`zh-CN/${from}`), 375, 480)
    const menu = page.locator(trigger)
    const drawer = page.getByRole('dialog')
    const link = drawer.locator(`a[href="${route(`zh-CN/${to}`)}"]`)
    await menu.tap()
    await link.tap()
    await drawer.waitFor({ state: 'hidden' })
    await page.waitForURL(`**/${to}`)
    await menu.tap()
    await drawer.waitFor()
    const title = await drawer.locator('.dialog-title').boundingBox()
    const current = await link.boundingBox()
    assert.ok(current.y >= title.y + title.height && current.y + current.height <= 480, to)
    assert.ok(current.height >= 44, to)
    assert.ok(await link.evaluate((el) => el.matches('[aria-current=page]:focus')), to)
    await page.keyboard.press('Escape')
    await drawer.waitFor({ state: 'hidden' })
    assert.ok(await menu.evaluate((el) => el === document.activeElement))
    assert.equal(await page.evaluate(() => window.scrollY), 0)
  }
})

test('mobile contents follows the selected heading and falls back to the page on Back', async (t) => {
  for (const [path, id] of [
    ['api/DragOptions/', 'DragOptions.onChange'],
    ['guide/start/', 'script'],
  ]) {
    const page = await visit(t, route(`zh-CN/${path}`), 375, 480)
    const menu = page.getByRole('button', { name: '目录', exact: true })
    const drawer = page.getByRole('dialog')
    const link = drawer.locator(`a[href="#${id}"]`)
    await menu.tap()
    await link.tap()
    await drawer.waitFor({ state: 'hidden' })
    await page.waitForFunction(() => window.scrollY > 200)
    assert.equal(await page.evaluate(() => document.activeElement.id), id)
    await page.evaluate(() => window.scrollTo(0, 0))
    await menu.tap()
    await drawer.waitFor()
    const title = await drawer.locator('.dialog-title').boundingBox()
    const current = await link.boundingBox()
    assert.ok(current.y >= title.y + title.height && current.y + current.height <= 480, id)
    assert.ok(current.height >= 44, id)
    assert.ok(await link.evaluate((el) => el.matches('[aria-current=location]:focus')), id)
    await page.keyboard.press('Escape')
    await page.goBack()
    await page.waitForURL(`**/${path}`)
    await menu.tap()
    await drawer.waitFor()
    assert.ok(await drawer.locator('a[aria-current=page]').evaluate((el) => el.matches(':focus')))
  }
})

test('mobile menu dismissal and history preserve a scrolled API page', async (t) => {
  const page = await visit(t, route('zh-CN/api/DragOptions/'), 375, 480)
  const menu = page.getByRole('button', { name: '菜单', exact: true })
  const drawer = page.getByRole('dialog')
  await page.evaluate(() => window.scrollTo(0, 800))
  await menu.tap()
  await drawer.waitFor()
  assert.ok(await drawer.locator('a[aria-current=page]').evaluate((el) => el.matches(':focus')))
  assert.equal(await page.evaluate(() => window.scrollY), 800)
  await drawer.getByRole('button', { name: '关闭' }).tap()
  await drawer.waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate(() => window.scrollY), 800)
  await menu.tap()
  await drawer.locator('a[href$="/guide/"]').tap()
  await page.waitForURL('**/guide/')
  await page.goBack()
  await page.waitForURL('**/api/DragOptions/')
  await page.waitForFunction(() => window.scrollY === 800, null, { timeout: 2000 })
})

test('mobile example actions keep settings, close old sheets and offer full-size controls', async (t) => {
  const page = await visit(t, route('en/lab/free/?axis=x'), 390, 750)
  await page.locator('.lab-crumb button').click()
  await page.locator('dialog [data-demo-id=free]').click()
  await page.locator('dialog[open]').waitFor({ state: 'hidden', timeout: 1200 })
  assert.equal(new URL(page.url()).search, '?axis=x')
  await page.locator('[data-action=adjust]').click()
  await page.locator('dialog .param-sensitivity').waitFor()
  const targets = await page
    .locator('.lab-actions button,dialog .param button,dialog .param input')
    .evaluateAll((nodes) =>
      nodes.map((el) => [el.className, el.type, el.offsetWidth, el.offsetHeight]),
    )
  assert.ok(targets.length > 12)
  assert.deepEqual(
    targets.filter(([, , w, h]) => w < 44 || h < 44),
    [],
  )
  await page.keyboard.press('Escape')
  await page.locator('[data-action=share]').click()
  await page.keyboard.press('Control+k')
  await page.locator('dialog input[type=search]').fill('Direction lock')
  await page.keyboard.press('Enter')
  await page.waitForURL('**/lab/axis/', { timeout: 1500 })
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 1500 })
  assert.equal(await page.locator('dialog[open]').count(), 0)
  assert.equal(await page.evaluate(() => document.body.style.overflow), '')
})
test('hero reports the last direction from the active shape and clears on reset', async (t) => {
  const page = await visit(t)
  const output = page.locator('.hero-readout output')
  const shape = page.locator('[data-shape=disc]')
  await shape.press('ArrowRight')
  assert.match(await output.innerText(), /→.*X 10/)
  await shape.press('ArrowUp')
  assert.match(await output.innerText(), /↑.*Y -10/)
  await page.locator('[data-reset=hero]').click()
  assert.equal((await output.innerText()).replace(/ +/g, ' '), 'X 0 Y 0')
})

test('the copied async guide restores the original preview on Escape', async (t) => {
  const page = await browser.newPage()
  t.after(() => page.close())
  const { default: ts } = await import('typescript')
  const { queue } = JSON.parse(readFileSync('src/content/guide/snippets.json', 'utf8'))
  const { outputText } = ts.transpileModule(queue.source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  await page.setContent('<button style="width:60px;height:60px">Move</button><output>0</output>')
  await page.addScriptTag({ content: browserScript('better-drag.full.min.js').toString() })
  await page.addScriptTag({
    content: `(() => {
      const exports = {}, require = () => window.BetterDrag
      ${outputText}
      const api = exports.previews(new Map([['test', document.querySelector('output')]]))
      window.binding = api.bind(document.querySelector('button'), 'test', x => 'data:text/plain,' + x)
      window.queue = api.queue
    })()`,
  })
  await page.mouse.move(30, 30)
  await page.mouse.down()
  await page.mouse.move(110, 30)
  await page.waitForFunction(() => document.querySelector('output').value === '80', null, {
    timeout: 3000,
  })
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.queue.whenIdle())
  assert.equal(await page.locator('output').innerText(), '0')
  await page.mouse.up()
  await page.evaluate(() => {
    window.binding.destroy()
    window.queue.destroy()
  })
})

test('phone parameters scroll independently while the live preview and Done stay available', async (t) => {
  for (const [width, height, id] of [
    [320, 568, 'group'],
    [568, 320, 'resize'],
    [480, 320, 'free'],
    [390, 844, 'free'],
    [844, 390, 'transform'],
  ]) {
    const page = await visit(t, route(`zh-CN/lab/${id}/`), width, height, true)
    const trigger = page.locator('[data-action=adjust]')
    await trigger.tap()
    const panel = page.getByRole('dialog')
    const preview = panel.locator('.runtime')
    const params = panel.locator('.parameters')
    const first = panel.locator('.param button,.param input').first()
    await first.waitFor()
    const frame = await preview.boundingBox()
    const done = panel.locator('.done')
    const visible = async (control) =>
      control.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return (
          r.top >= 0 &&
          r.bottom <= innerHeight &&
          el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        )
      })
    assert.ok(await visible(first), `${id}: first setting must be reachable on open`)
    assert.ok(await visible(done), `${id}: Done must be visible on open`)
    if (width > height) assert.ok(frame.x + frame.width <= (await params.boundingBox()).x)
    else assert.ok(frame.y + frame.height <= (await params.boundingBox()).y + 1)
    if (id === 'free') {
      const advanced = params.locator('summary')
      await advanced.tap()
      const last = params.locator('.param button').last()
      await last.scrollIntoViewIfNeeded()
      assert.ok(await visible(last))
      assert.deepEqual(await preview.boundingBox(), frame)
    }
    await first.tap()
    assert.ok(await visible(done))
    await done.tap()
    await panel.waitFor({ state: 'hidden' })
    assert.equal(await page.locator('[data-runtime]').count(), 1)
  }
})

test('touch examples explain gestures first and retain keyboard help on focus', async (t) => {
  for (const [id, query, expected] of [
    ['group', '', '点选'],
    ['split', '', '拖动'],
    ['recognizers', '?mode=sequence', '长按'],
    ['orbit', '', '拖动'],
  ]) {
    const page = await visit(t, route(`zh-CN/lab/${id}/${query}`), 390, 844)
    const demo = page.locator('.lab-stage .runtime')
    await demo.locator('button,[tabindex="0"]').first().waitFor()
    assert.match(await demo.innerText(), new RegExp(expected))
    assert.doesNotMatch(await demo.innerText(), /Shift|方向键|空格/)
    if (id === 'group') {
      await page.keyboard.press('Tab')
      await demo.locator('.bdx-piece').first().focus()
      assert.match(await demo.innerText(), /Shift/)
    }
  }
})

test('short phone previews keep readouts clear of the handles and preserve adjusted groups', async (t) => {
  for (const id of ['group', 'resize']) {
    const page = await visit(t, route(`zh-CN/lab/${id}/`), 568, 320)
    const items = page.locator('.bdx-knob,.bdx-piece')
    const piece = items.first()
    if (id === 'group') {
      await page.locator('[data-tool=clockwise]').tap()
      assert.match(await piece.getAttribute('style'), /rotate\(15deg\)/)
    }
    await page.locator('[data-action=adjust]').tap()
    await page.locator('dialog[open] .bdx-stage').waitFor()
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    )
    const label = await page.locator('.bdx-readout').boundingBox()
    const blocked = await items.evaluateAll(
      (items, label) =>
        items.some((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.right > label.x &&
            r.left < label.x + label.width &&
            r.top < label.y + label.height &&
            r.bottom > label.y
          )
        }),
      label,
    )
    assert.equal(blocked, false, id)
    if (id === 'group') {
      await page.locator('dialog .param-snap button').tap()
      await page.locator('dialog .done').tap()
      assert.match(await piece.getAttribute('style'), /rotate\(15deg\)/)
    }
  }
})

test('changing orientation or searching from the parameter panel leaves a visible focus target', async (t) => {
  const page = await visit(t, route('en/lab/free/'), 320, 568)
  const open = page.locator('[data-action=adjust]')
  await open.tap()
  await page.setViewportSize({ width: 932, height: 430 })
  await page.keyboard.press('Escape')
  await page.locator('dialog[open]').waitFor({ state: 'hidden' })
  await page.locator('.lab-options :focus').waitFor({ timeout: 1500 })
  await page.setViewportSize({ width: 320, height: 568 })
  await open.tap()
  await page.keyboard.press('Meta+k')
  await page.keyboard.insertText('Direction lock')
  await page.keyboard.press('Enter')
  await page.waitForURL('**/lab/axis/')
  await page.locator('main:focus').waitFor({ timeout: 1500 })
  assert.equal(await page.locator('dialog[open]').count(), 0)
})

test('a small group can still be enlarged in the shorter parameter preview', async (t) => {
  const page = await visit(t, route('en/lab/group/'), 568, 320)
  const minus = page.locator('[data-tool=zoomOut]')
  for (let i = 0; i < 10; i++) await minus.tap()
  await page.locator('[data-action=adjust]').tap()
  const first = page.locator('dialog .bdx-piece').first()
  const plus = page.locator('dialog [data-tool=zoomIn]')
  await plus.waitFor()
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  const before = await first.boundingBox()
  await plus.tap()
  assert.ok((await first.boundingBox()).width > before.width)
})

test('phone search keeps its input visible and saved actions large enough to tap', async (t) => {
  const page = await visit(t, route('zh-CN/guide/start/'), 320, 568)
  await page.evaluate(() => {
    localStorage.setItem(
      'better-drag.saved',
      JSON.stringify(['api/DragOptions', 'lab/transform', 'lab/board', 'lab/free']),
    )
  })
  await page.reload()
  await page.locator('.search-trigger').tap()
  const dialog = page.locator('dialog[open]')
  const saved = dialog.locator('[data-saved=true] li')
  await saved.first().waitFor()
  const buttons = await saved
    .first()
    .locator('button')
    .evaluateAll((nodes) => nodes.map((node) => [node.offsetWidth, node.offsetHeight]))
  assert.ok(buttons.length === 4 && buttons.every(([w, h]) => w >= 44 && h >= 44))
  await page.setViewportSize({ width: 568, height: 320 })
  const input = dialog.locator('input[type=search]')
  await input.fill('drag')
  await dialog.locator('[data-result]').first().waitFor()
  for (let i = 0; i < 6; i++) await input.press('ArrowDown')
  assert.ok(
    await input.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return document.elementFromPoint(r.x + 10, r.y + r.height / 2) === el
    }),
  )
  assert.ok(await dialog.evaluate((el) => el.clientHeight >= el.scrollHeight - 1))
})

test('tapping the backdrop dismisses settings in a WebView without requestClose', async (t) => {
  const page = await visit(t, route('en/lab/free/'), 390, 844)
  await page.evaluate(() => {
    HTMLDialogElement.prototype.requestClose = undefined
  })
  const button = page.locator('[data-action=adjust]')
  await button.tap()
  const modal = page.locator('dialog[open]')
  await modal.waitFor()
  await page.touchscreen.tap(20, 6)
  await modal.waitFor({ state: 'hidden', timeout: 800 })
  assert.ok(await button.evaluate((el) => el.matches(':focus')))
})

test('landscape touch reaches the first setting and the live preview without scrolling', async (t) => {
  for (const [id, width, height] of [
    ['transform', 844, 390],
    ['resize', 844, 390],
    ['photo', 844, 390],
    ['orbit', 844, 390],
    ['resize', 480, 320],
  ]) {
    const page = await visit(t, route(`zh-CN/lab/${id}/`), width, height, true)
    const adjust = page.locator('[data-action=adjust]')
    await adjust.tap()
    const dialog = page.locator('dialog[open]')
    const control = dialog.locator('.param button,.param input[type=range]').first()
    await control.waitFor()
    // A locator click would scroll an off-screen control into view before testing it.
    const box = await control.boundingBox()
    const sheet = await dialog.boundingBox()
    assert.ok(box.y + box.height <= sheet.y + sheet.height, `${id} at ${width}px`)
    await page.touchscreen.tap(box.x + box.width * 0.75, box.y + box.height / 2)
    await page.waitForFunction(() => location.search !== '', null, { timeout: 1500 })
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth), id)
    if (id === 'transform') {
      const cdp = await page.context().newCDPSession(page)
      const poster = dialog.locator('.bdx-print')
      const start = await poster.boundingBox()
      const x = start.x + start.width / 2
      const y = start.y + start.height / 2
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + 32, y }],
      })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      assert.ok(Math.abs((await poster.boundingBox()).x - start.x - 32) < 1)
    }
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.body.style.overflow), '')
    assert.ok(await adjust.evaluate((el) => document.activeElement === el))
  }
})

test('system and site reduced motion stop control and gallery transitions', async (t) => {
  const page = await visit(t, route('en/examples/'))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByRole('button', { name: 'Preferences' }).click()
  const toggle = page.getByRole('button', { name: 'Reduce motion' })
  await toggle.waitFor()
  const transitions = () =>
    page.evaluate(() => {
      const active = (selector, pseudo = null) =>
        getComputedStyle(document.querySelector(selector), pseudo)
          .transitionDuration.split(',')
          .some((duration) => parseFloat(duration) > 0)
      return {
        button: active('dialog .button'),
        switch: active('dialog .toggle i', '::before'),
        card: active('[data-example-link=free]'),
      }
    })
  const normal = { button: true, switch: true, card: true }
  const reduced = { button: false, switch: false, card: false }
  assert.deepEqual(await transitions(), normal)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.deepEqual(await transitions(), reduced, 'system preference')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  assert.deepEqual(await transitions(), normal)
  await toggle.click()
  assert.deepEqual(await transitions(), reduced, 'site preference')
  await toggle.click()
  assert.deepEqual(await transitions(), normal)
})

for (const supported of [true, false]) {
  test(`shortcut search closes the share sheet on same-page navigation when requestClose is ${supported ? 'available' : 'missing'}`, async (t) => {
    const page = await visit(t, route('en/lab/free/?axis=x'), 390, 750)
    if (!supported)
      await page.evaluate(() => {
        HTMLDialogElement.prototype.requestClose = undefined
      })
    await page.locator('[data-action=share]').click()
    await page.getByRole('dialog', { name: 'Share these settings' }).waitFor()
    await page.keyboard.press('Control+k')
    await page.locator('dialog input[type=search]').fill('Free drag')
    assert.equal(await page.locator('dialog[open]').count(), 2)
    assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden')
    await page.keyboard.press('Enter')
    await page.waitForURL('**/lab/free/', { timeout: 1500 })
    await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, {
      timeout: 1500,
    })
    assert.equal(await page.locator('dialog[open]').count(), 0)
    assert.equal(await page.evaluate(() => document.body.style.overflow), '')
  })
}

test('local benchmark runs offline from the keyboard and compares equal samples', async (t) => {
  const page = await visit(t, route('en/performance/#local'))
  const lab = page.locator('#local')
  await lab.waitFor({ timeout: 2000 })
  const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
  const counts = await page.evaluateHandle(() => {
    const totals = []
    window.addEventListener(
      'pointerdown',
      (event) => {
        if (!event.isTrusted) totals.push(0)
      },
      true,
    )
    window.addEventListener(
      'pointermove',
      (event) => {
        if (!event.isTrusted) totals[totals.length - 1]++
      },
      true,
    )
    return totals
  })
  await page.waitForLoadState('networkidle')
  assert.equal(await lab.getByRole('table').count(), 0)
  assert.deepEqual(await counts.jsonValue(), [])
  const before = await storage()
  const requests = []
  page.on('request', (r) => requests.push(r.url()))
  await page.context().setOffline(true)
  await lab.getByLabel('Bound elements').selectOption('100')
  const run = lab.getByRole('button', { name: 'Run test' })
  await run.press('Enter')
  await lab.getByRole('button', { name: 'Run again' }).waitFor({ timeout: 10000 })
  const table = lab.getByRole('table')
  assert.deepEqual(await table.locator('thead th').allInnerTexts(), [
    'Metric',
    'Pointer Events',
    'Better Drag',
  ])
  for (const column of [2, 3]) {
    const [samples, work50, work95, frame50, frame95, error] = await table
      .locator(`td:nth-child(${column})`)
      .allInnerTexts()
    assert.equal(samples, '60')
    assert.ok(Number(work50) >= 0 && Number(work95) >= Number(work50))
    assert.ok(Number(frame50) > 0 && Number(frame95) >= Number(frame50))
    assert.equal(error, '0')
  }
  const cursor = lab.getByRole('slider')
  await cursor.waitFor({ timeout: 1500 })
  await cursor.press('Home')
  assert.match(
    await cursor.getAttribute('aria-valuetext'),
    /1 \/ 60.*Pointer Events .* ms.*Better Drag .* ms/,
  )
  await lab.getByLabel('Metric', { exact: true }).selectOption({ label: 'Frame interval' })
  await cursor.press('End')
  assert.match(
    await cursor.getAttribute('aria-valuetext'),
    /60 \/ 60.*Pointer Events .* ms.*Better Drag .* ms/,
  )
  assert.deepEqual(requests, [])
  assert.equal(await storage(), before)
  // One warm-up batch and 60 measured batches of 64 synthetic moves per run.
  assert.deepEqual(await counts.jsonValue(), [3904, 3904])
  await shot(page, 'local-benchmark')
})

test('local benchmark discards interrupted samples and stops replay when leaving', async (t) => {
  const page = await visit(t, route('en/performance/#local'), 390, 844)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const lab = page.locator('#local')
  const button = lab.getByRole('button')
  await button.tap()
  await lab.getByRole('button', { name: 'Stop test' }).waitFor({ timeout: 1000 })
  await button.tap()
  const stopped = lab.getByText('Test stopped.', { exact: true })
  await stopped.waitFor({ timeout: 1000 })
  assert.equal(await lab.getByRole('table').count(), 0)
  await button.press('Enter')
  await page.keyboard.press('Escape')
  await stopped.waitFor({ timeout: 1000 })
  assert.equal(await button.evaluate((element) => element === document.activeElement), true)
  await button.tap()
  await page.evaluate(() => {
    // Headless tabs can remain visible when another tab opens.
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Reflect.deleteProperty(document, 'hidden')
  })
  await stopped.waitFor({ timeout: 1000 })
  await button.tap()
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await stopped.waitFor({ timeout: 1000 })
  await button.tap()
  await lab.getByRole('table').waitFor({ timeout: 10000 })
  await shot(page, 'local-benchmark-mobile')
  await button.tap()
  await lab.getByRole('progressbar').waitFor({ timeout: 1000 })
  await page.locator('.report-kicker').tap()
  await page.locator('h1:has-text("Versions")').waitFor({ timeout: 2000 })
  const moves = await page.evaluate(async () => {
    let replayed = 0
    const count = (e) => {
      if (!e.isTrusted) replayed++
    }
    window.addEventListener('pointermove', count, true)
    for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame)
    window.removeEventListener('pointermove', count, true)
    return replayed
  })
  assert.equal(moves, 0)
})

test('local benchmark explains each phase in every locale on narrow screens', async (t) => {
  const page = await visit(t, route('zh-CN/performance/#local'), 320, 780)
  const titles = new Set()
  const actions = new Set()
  for (const locale of Object.keys(
    JSON.parse(readFileSync('config/locales.json', 'utf8')).locales,
  )) {
    await page.goto(new URL(route(`${locale}/performance/#local`), origin).href)
    const lab = page.locator('#local')
    await lab.waitFor({ timeout: 2000 })
    const title = await lab.getByRole('heading').innerText()
    assert.equal(await page.locator('a[href="#local"]').innerText(), title)
    titles.add(title)
    const button = lab.getByRole('button')
    actions.add(await button.innerText())
    assert.doesNotMatch(await lab.innerText(), /undefined|\{\w+\}/)
    await button.tap()
    await lab.getByRole('progressbar').waitFor({ timeout: 1000 })
    assert.match(await lab.getByRole('status').innerText(), /Pointer Events/)
    assert.ok(
      await lab.evaluate((section) => section.scrollWidth <= section.clientWidth + 1),
      locale,
    )
    if (locale === 'zh-CN') {
      await lab.getByRole('table').waitFor({ timeout: 10000 })
      await shot(page, 'local-benchmark-chinese')
    } else {
      await button.tap()
    }
  }
  assert.equal(titles.size, 10)
  assert.equal(actions.size, 10)
})

test('the first screen separates move and release P95 for one active pan at the same scale', async (t) => {
  const page = await visit(t, route('en/performance/'), 320, 740)
  const words = JSON.parse(readFileSync('src/content/performance.json', 'utf8'))
  const scale = JSON.parse(readFileSync('vendor/scale.json', 'utf8'))
  const stroke = JSON.parse(readFileSync('vendor/release-cost.json', 'utf8'))
  const move = scale.scenarios.find((s) => s.kind === 'pan' && s.count === 1000)
  const release = stroke.results.find((s) => s.count === 1000)
  for (const [locale, labels] of Object.entries(words)) {
    await page.goto(new URL(route(`${locale}/performance/`), origin).href)
    const lead = page.locator('[data-pan-lead]')
    await lead.waitFor()
    await page.evaluate(() => document.fonts.ready)
    const title = await lead.innerText()
    assert.ok(title.includes(labels.panThousand) && title.includes('P95'), locale)
    assert.ok(title.includes(`${scale.sources.before.version} → ${scale.sources.after.version}`))
    assert.equal(await lead.locator('dt').count(), 2)
    assert.deepEqual(await lead.locator('dt').allInnerTexts(), [
      labels.moveTime,
      labels.releaseTime,
    ])
    const values = await lead.locator('dd').allTextContents()
    for (const [index, sample] of [move, release].entries()) {
      const expected = ['before', 'after'].map((side) => sample[side].p95.toLocaleString(locale))
      assert.equal(values[index], expected.join(' → ') + ' ms', locale)
    }
    assert.ok(await lead.evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight), locale)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), locale)
    if (locale === 'zh-CN') await shot(page, 'release-p95-mobile')
  }
})

test('performance shows the measured pan change at entry and narrows the display table by metric', async (t) => {
  const page = await visit(t, route('zh-CN/performance/'), 390, 844)
  const measured = JSON.parse(readFileSync('vendor/summary.json', 'utf8'))
  const pan = measured.scale.find((item) => item.kind === 'pan' && item.count === 1000)
  const lead = page.locator('[data-pan-lead]')
  assert.equal(await lead.count(), 1)
  const text = await lead.innerText()
  for (const name of ['before', 'after']) assert.ok(text.includes(String(pan[name].p95)))
  assert.ok((await lead.boundingBox()).y < 400)
  const panel = page.locator('#display')
  const first = panel.locator('[data-readout=drag][data-release=after]')
  for (const hz of [60, 120, 144]) {
    await panel.getByRole('button', { name: hz + ' Hz', exact: true }).click()
    const records = measured.panels.find((p) => p.hz === hz).results
    const row = records.find((r) => r.task === 'drag' && r.version === 'after')
    for (const field of ['hz', 'age', 'work', 'late', 'interval']) {
      await panel.locator('select').selectOption(field)
      const cell = first.locator('td:visible')
      assert.equal(await cell.count(), 1)
      assert.ok((await cell.innerText()).includes(String(row[field])))
      assert.ok(
        await panel.locator('table').evaluate((t) => t.getBoundingClientRect().right <= innerWidth),
      )
    }
  }
  await page.setViewportSize({ width: 1440, height: 920 })
  assert.equal(await first.locator('td:visible').count(), 5)
  assert.equal(await panel.locator('select').isVisible(), false)
})

test('the home page names its performance link and opens the package and entry sizes', async (t) => {
  const page = await visit(t, route('zh-CN/'), 390, 844)
  const note = page.locator('.version-note')
  assert.match(await note.innerText(), /性能/)
  await note.tap()
  await page.locator('#compare [data-case=pan]').waitFor()
  await page.locator('#bundles [data-package-bytes]').waitFor()
  assert.match(page.url(), /zh-CN\/performance\/#bundles$/)
})

test('all paired charts follow the chosen percentile, scale and workload', async (t) => {
  const page = await visit(t, route('en/performance/'))
  const summary = JSON.parse(readFileSync('vendor/summary.json', 'utf8'))
  const chart = page.locator('#compare')
  const formatter = new Intl.NumberFormat('en', { maximumFractionDigits: 3 })
  for (const size of [1, 100, 1000, 10000]) {
    const button = chart.getByRole('button', { name: formatter.format(size), exact: true })
    await button.press('Enter')
    assert.equal(await button.getAttribute('aria-pressed'), 'true')
    const rows = summary.scale.filter((r) => r.count === size)
    assert.equal(await chart.locator('[data-case]').count(), rows.length)
    for (const metric of ['p50', 'p95', 'p99']) {
      await chart.getByRole('button', { name: metric.toUpperCase(), exact: true }).press('Space')
      for (const row of rows) {
        const entry = chart.locator(`[data-case=${row.kind}]`)
        const texts = await entry.locator('.compare-value').allTextContents()
        assert.deepEqual(
          texts.map((x) => x.trim()),
          ['before', 'after'].map(
            (key) => `${summary.versions[key].version} ${formatter.format(row[key][metric])} ms`,
          ),
        )
      }
    }
  }
  const peers = page.locator('#peers')
  for (const scenario of new Set(summary.tasks.map((x) => x.scenario))) {
    await peers.locator('select').selectOption(scenario)
    const group = summary.tasks.filter((x) => x.scenario === scenario)
    assert.equal(await peers.locator('[data-implementation]').count(), group.length)
    for (const metric of ['p50', 'p95', 'p99']) {
      await peers.getByRole('button', { name: metric.toUpperCase(), exact: true }).click()
      const texts = await peers.locator('.compare-value').allTextContents()
      assert.deepEqual(
        texts.map((t) => t.trim()),
        group.map((r) => formatter.format(r[metric]) + ' ms'),
      )
    }
    if (scenario === 'pinch')
      assert.doesNotMatch(await peers.innerText(), /interactjs|use-gesture/i)
  }
})

test('bundle comparison includes the size cost of the two changes', async (t) => {
  const page = await visit(t, route('en/performance/#bundles'), 390, 844)
  const data = JSON.parse(readFileSync('vendor/summary.json', 'utf8'))
  const panel = page.locator('#bundles details')
  assert.equal(await panel.count(), 1)
  await panel.locator('summary').tap()
  assert.match(await panel.innerText(), /1\.1\.0-dev\.1/)
  const vue = panel
    .locator('tr')
    .filter({ has: page.getByRole('rowheader', { name: './vue', exact: true }) })
  assert.deepEqual(await vue.locator('td').allTextContents(), [
    '—',
    pin.sizes['./vue'].gzip.toLocaleString('en'),
    '—',
  ])
  for (const name of ['./gestures', './dnd', './core']) {
    const cells = await panel
      .locator('tr')
      .filter({ has: page.getByRole('rowheader', { name, exact: true }) })
      .locator('td')
      .allTextContents()
    const before = data.previousGzip[name],
      after = pin.sizes[name].gzip
    assert.deepEqual(
      cells.map((cell) => Number(cell.replace(/[,+]/g, ''))),
      [before, after, after - before],
    )
  }
})

test('the comparison traces point to the exact two tested sources', async (t) => {
  const page = await visit(t, route('en/performance/#method'))
  const versions = JSON.parse(readFileSync('vendor/scale.json', 'utf8')).sources
  const references = page.locator('#method [data-measured-source]')
  assert.equal(await references.count(), 2)
  for (const key of ['before', 'after']) {
    const cell = page.locator(`[data-measured-source="${key}"]`)
    assert.ok((await cell.innerText()).includes(versions[key].version))
    assert.equal(
      await cell.locator('a').getAttribute('href'),
      `https://github.com/RunWorldZBL/better-drag/commit/${versions[key].revision}`,
    )
  }
})

test('all four comparison commands use the original baseline and measured checkout', async (t) => {
  const page = await visit(t, route('en/performance/#method'))
  const baseline = JSON.parse(readFileSync('vendor/scale.json', 'utf8')).sources.before
  const commands = (await page.locator('#method details pre code').allTextContents()).join('\n')
  assert.ok(commands.includes(`git worktree add --detach ../bd-baseline ${baseline.revision}`))
  assert.equal(commands.match(/git worktree add/g)?.length, 1)
  const after = JSON.parse(readFileSync('vendor/scale.json', 'utf8')).sources.after
  assert.equal(commands.split(`test "$(git rev-parse HEAD)" = "${after.revision}" &&`).length, 3)
  assert.ok(commands.includes('release-run.mjs ../bd-baseline . releases-local.json'))
  assert.equal(commands.match(/--baseline \.\.\/bd-baseline/g)?.length, 3)
})

test('switching language keeps the migration guide and archived versions open at a valid URL', async (t) => {
  const page = await visit(t, route('en/versions/#migration'), 1280, 820)
  for (const [width, height, locale] of [
    [1280, 820, 'ja'],
    [390, 844, 'de'],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForSelector('html[data-ready=versions]')
    await page.locator('#migration').evaluate((el) => el.scrollIntoView())
    await page.locator('[data-action=language]').click()
    await page.locator(`[data-language="${locale}"]`).click()
    await page.waitForSelector(`html[lang="${locale}"]`)
    assert.equal(new URL(page.url()).hash, '#migration')
    assert.ok(
      await page
        .locator('#migration')
        .evaluate((el) => el.getBoundingClientRect().top < innerHeight),
    )
  }
  // The immutable archives predate changelog anchors. URL generation is shared
  // by the version picker and the static site, even when dev mode has only one version.
  const history = await page.evaluate(async () => {
    const { href } = await import('/src/app/context.tsx')
    return ['#changes', '#migration'].map((hash) =>
      href({ locale: 'ja', page: 'versions', hash }, '1.0.0-dev.2'),
    )
  })
  assert.deepEqual(history, Array(2).fill('/v/1.0.0-dev.2/ja/versions/'))
  const links = await page.evaluate(async () => {
    const { href, versionTarget } = await import('/src/app/context.tsx')
    const route = { page: 'performance', locale: 'ja', query: '?source=history', hash: '#local' }
    const version = '1.0.0-dev.2'
    return [href(route, version), versionTarget(route, version)]
  })
  const url = '/v/1.0.0-dev.2/ja/performance/?source=history#actual'
  assert.deepEqual(links, [url, { hash: '#actual', url }])
})

test('localized version searches open the matching changes and private migration sections', async (t) => {
  const page = await visit(t, route('en/guide/start/'), 390, 844)
  const notes = JSON.parse(readFileSync('src/content/versions.json', 'utf8'))
  for (const [locale, copy] of Object.entries(notes)) {
    await page.goto(new URL(route(`${locale}/guide/start/`), origin).href)
    await page.waitForSelector('html[data-ready=guide]', { timeout: 3000 })
    const labels = JSON.parse(readFileSync(`src/locales/${locale}.json`, 'utf8'))
    for (const [section, term, expected] of [
      ['changes', 'pointercancel', copy.releaseChanges],
      ['changes', labels['versions.stable'], copy.stableChanges],
      ['migration', labels['versions.migration'], copy.upgradeFromVue],
    ]) {
      await page.keyboard.press('Control+k')
      await page.locator('dialog.search input[type=search]').fill(term)
      await page.locator(`dialog.search a[href$="/versions/#${section}"]`).click({ timeout: 3000 })
      await page.waitForURL(`**/versions/#${section}`)
      assert.ok((await page.locator(`#${section}`).textContent()).includes(expected), locale)
      assert.equal(await page.locator('[data-missing-anchor]').count(), 0)
    }
  }
})

test('search can take a reader straight to the measured evidence or the local test', async (t) => {
  const page = await visit(t, route('zh-CN/guide/start/'), 390, 844)
  for (const [term, section] of [
    ['P95', 'compare'],
    ['手势松手', 'compare'],
    ['绑定整组', 'compare'],
    ['销毁整组', 'compare'],
    ['120 Hz', 'display'],
    ['interactjs', 'peers'],
    ['本机测试', 'local'],
  ]) {
    await page.keyboard.press('Control+k')
    await page.locator('dialog.search input[type=search]').fill(term)
    await page.locator(`dialog.search a[href$="/performance/#${section}"]`).click({ timeout: 3000 })
    await page.waitForURL(`**/performance/#${section}`)
    await page.locator('dialog[open]').waitFor({ state: 'hidden' })
    await page.waitForFunction((id) => document.activeElement?.id === id, section, {
      timeout: 2500,
    })
  }
})

test('setup medians and individual press timing use the selected scale on a narrow screen', async (t) => {
  const page = await visit(t, route('en/performance/'), 360, 790)
  const card = page.locator('#compare')
  const detail = card.locator('details')
  assert.equal(await detail.count(), 1)
  await card.getByRole('button', { name: '10,000', exact: true }).tap()
  await detail.locator('summary').tap()
  const series = JSON.parse(readFileSync('vendor/scale.json', 'utf8')).scenarios.find(
    (s) => s.kind === 'pan' && s.count === 10000,
  )
  for (const metric of ['mountMs', 'startMs', 'destroyMs']) {
    await detail.locator('select').selectOption(metric)
    const values = await detail.locator('[data-phase-case=pan] .compare-value').allInnerTexts()
    for (const [i, tag] of ['before', 'after'].entries()) {
      const timings = series[tag].rounds.map((r) => r[metric]).sort((a, b) => a - b)
      const expected = ((timings[1] + timings[2]) / 2).toLocaleString('en', {
        maximumFractionDigits: 3,
      })
      assert.ok(values[i].includes(expected), expected)
    }
  }
  await card.getByRole('button', { name: '100', exact: true }).click()
  assert.equal(await detail.locator('[data-phase-case]').count(), 3)
})

test('the pan summary keeps whole-group medians separate from release percentiles', async (t) => {
  const page = await visit(t, route('en/performance/#compare'), 320, 740)
  const card = page.locator('#compare')
  const summary = card.locator('details summary')
  const raw = JSON.parse(readFileSync('vendor/scale.json', 'utf8')).scenarios
  const strokes = JSON.parse(readFileSync('vendor/release-cost.json', 'utf8')).results
  for (const row of raw.filter((r) => r.kind === 'pan')) {
    await card.getByRole('button', { name: row.count.toLocaleString('en'), exact: true }).tap()
    const stroke = strokes.find((sample) => sample.count === row.count)
    for (const p of ['p95', 'p99']) {
      await card.getByRole('button', { name: p.toUpperCase(), exact: true }).tap()
      const text = await summary.innerText()
      assert.ok(text.includes('Pan gesture'), text)
      assert.ok(
        text.includes(`${p.toUpperCase()} · ${stroke.before[p]} → ${stroke.after[p]} ms`),
        text,
      )
      for (const field of ['mountMs', 'destroyMs']) {
        const pair = ['before', 'after'].map((side) => {
          const runs = row[side].rounds.map((r) => r[field]).sort((a, b) => a - b)
          return ((runs[1] + runs[2]) / 2).toLocaleString('en')
        })
        assert.ok(text.includes(`Median · ${pair.join(' → ')} ms`), text)
      }
      assert.ok(await summary.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
      // A lone percentage below a timing row can look like the next metric's change.
      const separated = await summary.locator('.compare-release').evaluateAll(
        (rows) =>
          rows.filter((metric) => {
            const title = metric.firstElementChild.getBoundingClientRect()
            const change = metric.lastElementChild.getBoundingClientRect()
            return change.top >= title.bottom
          }).length,
      )
      assert.equal(separated, 0, text)
    }
  }
})

test('the closed disclosure shows release timings even when movement improves', async (t) => {
  const page = await visit(t, route('en/performance/#compare'), 320, 740)
  const card = page.locator('#compare')
  const detail = card.locator('details')
  const raw = JSON.parse(readFileSync('vendor/release-cost.json', 'utf8')).results
  for (const count of [1000, 10000, 100, 1]) {
    await card.getByRole('button', { name: count.toLocaleString('en'), exact: true }).tap()
    const row = raw.find((r) => r.count === count)
    assert.equal(await detail.getAttribute('open'), null)
    const caption = await detail.locator('summary').innerText()
    assert.ok(caption.includes(`P95 · ${row.before.p95} → ${row.after.p95} ms`), caption)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
})

test('release figures are separate from the move trace and use all eighty completed strokes', async (t) => {
  const page = await visit(t, route('en/performance/#compare'), 390, 844)
  const card = page.locator('#compare')
  await card.locator('details summary').tap()
  const sample = card.locator('[data-release-cost]')
  assert.equal(await sample.count(), 1)
  const report = JSON.parse(readFileSync('vendor/release-cost.json', 'utf8'))
  for (const row of report.results) {
    await card.getByRole('button', { name: row.count.toLocaleString('en'), exact: true }).click()
    for (const field of ['p50', 'p95', 'p99']) {
      await card.getByRole('button', { name: field.toUpperCase(), exact: true }).click()
      const vals = await sample.locator('.compare-value').allTextContents()
      for (const [i, key] of ['before', 'after'].entries()) {
        const data = row[key].rounds
          .flat()
          .map((v) => v.ms)
          .sort((a, b) => a - b)
        assert.equal(data.length, 80)
        assert.ok(vals[i].endsWith(data[Math.ceil(Number(field.slice(1)) * 0.8) - 1] + ' ms'))
      }
    }
  }
})

test('number fields distinguish their actual limits from the associated sliders', async (t) => {
  for (const [demo, key, label, limits, value] of [
    ['virtual', 'count', 'Items', '100 – 10000', '10000'],
    ['photo', 'warmth', 'Warmth', '-100 – 100', '-40'],
    ['transform', 'sensitivity', 'Sensitivity', '0.001 – 0.01', '0.006'],
  ]) {
    const page = await visit(t, route(`en/lab/${demo}/`))
    const row = page.locator(`.param-${key}`)
    await row.waitFor({ timeout: 3000 })
    const number = row.getByRole('spinbutton', { name: `${label} (Range ${limits})`, exact: true })
    assert.equal(await number.count(), 1, await row.ariaSnapshot())
    const slider = row.getByRole('slider', { name: label, exact: true })
    await number.fill(value)
    await number.press('Enter')
    assert.equal(await slider.inputValue(), value)
    if (demo === 'virtual')
      assert.equal(
        await page.getByRole('spinbutton', { name: 'Speed (px/s)', exact: true }).count(),
        1,
      )
  }
})

test('search announces the active link and the current Escape action without taking IME keys', async (t) => {
  const page = await visit(t, route('zh-CN/'))
  await page.keyboard.press('Control+k')
  const dialog = page.locator('dialog.search')
  const field = dialog.getByRole('searchbox')
  const picked = dialog.getByRole('link').and(dialog.locator('[aria-current=true]'))
  await field.fill('drag')
  await dialog.locator('[data-result]').first().waitFor({ timeout: 3000 })
  const check = async (position) => {
    assert.equal(await picked.count(), 1)
    const label = await picked.locator('b').innerText()
    assert.equal(await picked.getAttribute('data-picked'), 'true')
    const status = await dialog.getByRole('status').innerText()
    assert.ok(status.includes(label) && status.includes(`${position} /`), status)
    assert.ok(await field.evaluate((el) => el === document.activeElement))
  }
  await check(1)
  await field.press('ArrowDown')
  await check(2)
  const target = await picked.getAttribute('href')
  for (const key of ['ArrowDown', 'ArrowUp', 'Enter', 'Escape']) {
    assert.equal(
      await field.evaluate(
        (el, key) =>
          el.dispatchEvent(
            new KeyboardEvent('keydown', {
              key,
              isComposing: true,
              bubbles: true,
              cancelable: true,
            }),
          ),
        key,
      ),
      true,
    )
  }
  await check(2)
  assert.equal(await field.inputValue(), 'drag')
  await field.press('ArrowUp')
  await check(1)
  const hint = async (label) => {
    assert.ok((await dialog.locator('.search-keys').innerText()).includes(label))
    assert.ok(
      (
        await field.evaluate(
          (el) => document.getElementById(el.getAttribute('aria-describedby')).textContent,
        )
      ).includes('Esc ' + label),
    )
  }
  await hint('清空')
  await field.press('Escape')
  assert.equal(await field.inputValue(), '')
  await hint('关闭')
  assert.equal(await picked.count(), 0)
  await field.fill('no-match-987654321')
  assert.equal(await picked.count(), 0)
  assert.ok((await dialog.getByRole('status').innerText()).includes('没有'))
  await field.fill('drag')
  await field.press('ArrowDown')
  await field.press('Enter')
  await page.waitForURL(new URL(target, origin).href, { timeout: 3000 })
})

test('Escape clears a non-empty search when focus has moved to its results', async (t) => {
  const page = await visit(t, route('de/'))
  await page.keyboard.press('Control+k')
  const dialog = page.locator('dialog.search')
  const field = dialog.getByRole('searchbox')
  await field.fill('drag')
  await dialog.locator('[data-result]').first().waitFor({ timeout: 3000 })
  await field.press('Tab')
  assert.ok(await page.locator('dialog.search a:focus').count())
  await page.keyboard.press('Escape')
  assert.ok(await dialog.isVisible())
  assert.equal(await field.inputValue({ timeout: 1000 }), '')
  assert.ok(await field.evaluate((el) => document.activeElement === el))
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden', timeout: 2000 })
})

test('cancelling the copied preview recipe restores both outputs', async (t) => {
  const { recipeCancellation } = await import('./recipe-behavior.ts')
  const page = await visit(t, route('en/recipes/'))
  await recipeCancellation(page)
})
test('recipe focus closes on search and the selected section survives translation', async (t) => {
  const { checkCollectionNavigation } = await import('./recipe-behavior.ts')
  const page = await visit(t, route('en/recipes/'), 390, 844)
  await checkCollectionNavigation(page)
})
