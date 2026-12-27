import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { chromium } from 'playwright-core'
import { build } from 'vite'

const root = 'src/examples/transform'
const artifacts = 'tests/transform-demos/.artifacts'
const result = await build({
  configFile: false,
  logLevel: 'error',
  build: { write: false, lib: { entry: `${root}/index.ts`, name: 'demo', formats: ['iife'] } },
})
const chunk = (Array.isArray(result) ? result[0] : result).output.find((c) => c.type === 'chunk')
const labels = JSON.parse(await readFile(`${root}/labels.json`, 'utf8'))
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
)
try {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 800, height: 530 },
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(3000)
  await page.setContent(await readFile('tests/transform-demos/fixture.html', 'utf8'))
  await page.addStyleTag({ content: await readFile(`${root}/style.css`, 'utf8') })
  await page.addScriptTag({ content: chunk.code })
  const mount = (id, options = {}, lang = 'en') =>
    page.evaluate(
      ({ id, options, dict, lang }) => {
        window.stopDemo?.()
        window.events = []
        document.documentElement.lang = lang
        window.stopDemo = window.demo.mount(document.querySelector('main'), id, options, {
          t(key) {
            if (!dict[key]) throw new Error(key)
            return dict[key]
          },
          emit(type, data) {
            window.events.push({ type, ...data })
          },
        })
      },
      { id, options, dict: labels[lang], lang },
    )
  const events = () => page.evaluate(() => window.events)
  const drag = async (selector, dx, dy) => {
    const rect = await page.locator(selector).first().boundingBox()
    assert.ok(rect)
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 6 })
    await page.mouse.up()
  }
  await mkdir(artifacts, { recursive: true })
  const shot = (name) => page.screenshot({ path: `${artifacts}/${name}.png`, fullPage: true })
  await mount('transform')
  await shot('transform')
  await drag('.bdx-stage', 30, 10)
  assert.equal((await events()).at(-1).x, 30)
  await page.mouse.wheel(0, -120)
  await page.waitForFunction(() => window.events.at(-1)?.type === 'wheel')
  assert.ok((await events()).at(-1).scale > 1)
  await page.locator('[data-tool="clockwise"]').click()
  assert.equal((await events()).at(-1).rotation, 15)
  await mount('transform', { maxScale: 1.1, rotation: false })
  await page.locator('[data-tool="zoomIn"]').click()
  assert.equal((await events()).at(-1).scale, 1.1)
  assert.equal(await page.locator('[data-tool="clockwise"]').count(), 0)
  await mount('transform')
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([id, x, y]) => ({ id, x, y })),
    })
  await touch('touchStart', [1, 360, 180], [2, 440, 180])
  await touch('touchMove', [1, 360, 180], [2, 360, 300])
  await touch('touchEnd')
  assert.ok(Math.abs((await events()).at(-1).rotation - 90) < 1)
  assert.ok(Math.abs((await events()).at(-1).scale - 1.5) < 0.02)
  await mount('transform', { maxScale: 1.1, rotation: false })
  await touch('touchStart', [1, 360, 180], [2, 440, 180])
  await touch('touchMove', [1, 360, 180], [2, 360, 300])
  await touch('touchEnd', [1, 360, 180])
  const capped = (await events()).at(-1)
  await touch('touchMove', [2, 380, 300])
  await touch('touchEnd')
  const continued = (await events()).at(-1)
  assert.equal(continued.scale, 1.1)
  assert.equal(continued.rotation, 0)
  assert.ok(Math.abs(continued.x - capped.x - 20) < 0.1)
  assert.ok(Math.abs(continued.y - capped.y) < 0.1)
  const stage = page.locator('.bdx-stage')
  await mount('transform')
  for (let n = 0; n < 18; n++) await stage.press('Shift+ArrowRight')
  await page.setViewportSize({ width: 304, height: 615 })
  await page.waitForFunction(() => document.querySelector('.bdx-stage').clientWidth < 300)
  const poster = page.locator('.bdx-print')
  const surfaceBox = await stage.boundingBox()
  await page.waitForFunction(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
      ),
  )
  const moved = await poster.boundingBox()
  assert.ok(
    moved.x + moved.width / 2 < surfaceBox.x + surfaceBox.width,
    'panned poster center stays reachable on resize',
  )
  await page.setViewportSize({ width: 800, height: 530 })
  await mount('resize')
  await shot('resize')
  const measure = () => page.locator('.bdx-art').boundingBox()
  const before = await measure()
  await drag('[data-edge=se]', 32, 20)
  const after = await measure()
  assert.ok(after.width > before.width)
  assert.ok(Math.abs(after.width / after.height - before.width / before.height) < 0.01)
  await mount('resize', { aspectRatio: false, fromCenter: true })
  await page.locator('[data-edge=e]').press('ArrowRight')
  assert.ok(Math.abs((await measure()).width - before.width - 10) < 1)
  assert.equal((await measure()).height, before.height)
  await page.locator('input').press('ArrowRight')
  assert.ok((await events()).at(-1).angle > 0)
  await mount('group', { snap: false })
  await shot('group')
  const tiles = page.locator('.bdx-piece')
  const origins = await Promise.all([0, 1, 2].map((i) => tiles.nth(i).boundingBox()))
  await drag('.bdx-piece', 20, 12)
  for (const i of [0, 1, 2])
    assert.ok(Math.abs((await tiles.nth(i).boundingBox()).x - origins[i].x - (i < 2 ? 20 : 0)) < 1)
  assert.equal(await page.locator('.bdx-piece[aria-pressed=true]').count(), 2)
  await tiles.nth(2).press('Space')
  assert.equal(await page.locator('.bdx-piece[aria-pressed=true]').count(), 3)
  await page.locator('[data-tool=clockwise]').click()
  assert.equal((await events()).at(-1).rotation, 15)
  await mount('group', { threshold: 8, gap: 12 })
  const unselected = await tiles.nth(2).boundingBox()
  const moving = await tiles.nth(0).boundingBox()
  await drag('.bdx-piece', unselected.x - moving.x + 3, 0)
  assert.ok(Math.abs((await tiles.nth(0).boundingBox()).x - unselected.x) < 1)
  await mount('group', { threshold: 16, gap: 12 })
  await tiles.first().press('Shift+ArrowRight')
  assert.equal((await events()).at(-1).snapped, true)
  const snapped = (await tiles.first().boundingBox()).x
  await tiles.first().press('ArrowRight')
  assert.equal((await tiles.first().boundingBox()).x, snapped + 5)
  await mount('split', { start: 50, min: 80 })
  await shot('split')
  const divider = page.getByRole('separator')
  assert.equal(await divider.getAttribute('aria-valuenow'), '50')
  await divider.press('ArrowRight')
  assert.ok(Number(await divider.getAttribute('aria-valuenow')) > 50)
  await drag('.bdx-divider', -400, 0)
  assert.equal((await events()).at(-1).left, 80)
  await divider.press('End')
  assert.equal((await events()).at(-1).right, 80)
  await mount('recognizers', { delay: 200 })
  await shot('recognizers')
  const pad = page.locator('.bdx-stage')
  await pad.dblclick()
  assert.ok((await events()).some((e) => e.type === 'doubleTap'))
  const surface = await pad.boundingBox()
  await page.mouse.move(surface.x + 8, surface.y + 135)
  await page.mouse.down()
  await page.mouse.move(surface.x + 200, surface.y + 140, { steps: 4 })
  await page.mouse.up()
  for (const type of ['edge', 'swipe', 'flick'])
    assert.ok(
      (await events()).some((e) => e.type === type),
      type,
    )
  await mount('recognizers', { mode: 'sequence', delay: 200 })
  await pad.focus()
  await page.keyboard.down('Space')
  await page.waitForFunction(() => window.events.some((e) => e.type === 'longPress'))
  await page.keyboard.press('ArrowRight')
  await page.keyboard.up('Space')
  assert.equal((await events()).at(-1).type, 'pan')
  await mount('recognizers', { mode: 'race' })
  await drag('.bdx-stage', 100, 0)
  assert.deepEqual([...new Set((await events()).map((event) => event.type))], ['pan'])
  const { locales } = JSON.parse(await readFile('config/locales.json', 'utf8'))
  assert.deepEqual(Object.keys(labels).sort(), Object.keys(locales).sort())
  const ids = ['transform', 'resize', 'split', 'group', 'recognizers']
  await page.setViewportSize({ width: 312, height: 675 })
  for (const lang of Object.keys(labels)) {
    assert.deepEqual(Object.keys(labels[lang]).sort(), Object.keys(labels.en).sort())
    for (const id of ids) {
      await mount(id, {}, lang)
      const layout = await page.locator('.bd-transform').evaluate((el) => ({
        width: el.clientWidth,
        content: el.scrollWidth,
        height: el.clientHeight,
        tools: [...el.querySelectorAll('button,input')].every((btn) => {
          // The keyboard shortcut is only displayed after keyboard focus on touch screens.
          if (btn.matches('.bdx-kbd') && !btn.getClientRects().length)
            return !!el.querySelector('.bdx-stage[tabindex="0"]')
          const { left, right } = btn.getBoundingClientRect()
          return (
            left >= el.getBoundingClientRect().left - 1 &&
            right <= el.getBoundingClientRect().right + 1
          )
        }),
      }))
      assert.ok(
        layout.content <= layout.width + 1 && layout.height < 500 && layout.tools,
        lang + id + JSON.stringify(layout),
      )
      if (lang === 'ko') {
        // A keyboard hint used to tell readers to switch the shape off instead of dragging it.
        if (id === 'group')
          assert.match(
            await page.locator('.bdx-piece').first().getAttribute('aria-description'),
            /드래그.*Shift.*방향키만/,
          )
        if (id === 'resize')
          assert.match(await page.locator('.bdx-hint').textContent(), /변.*모서리.*회전/)
        if (id === 'transform') {
          for (const hint of ['.bdx-touch', '.bdx-keys'])
            assert.match(await page.locator(hint).textContent(), /확대.*축소/)
        }
      }
      if (id === 'resize') {
        const names = await page
          .locator('button[data-edge]')
          .evaluateAll((buttons) => buttons.map((btn) => btn.getAttribute('aria-label')))
        assert.equal(new Set(names).size, 8, lang)
        for (const name of names) {
          assert.ok(name?.includes(labels[lang]['transform.handle']), lang)
          assert.doesNotMatch(name, /\b(?:N|NE|E|SE|S|SW|W|NW)$/, lang)
          assert.equal(await page.getByRole('button', { name, exact: true }).count(), 1, lang)
        }
        if (lang === 'zh-CN') {
          for (const [edge, direction] of Object.entries({
            nw: '左上角',
            n: '上边',
            ne: '右上角',
            e: '右边',
            se: '右下角',
            s: '下边',
            sw: '左下角',
            w: '左边',
          }))
            assert.ok(
              (await page.locator(`[data-edge=${edge}]`).getAttribute('aria-label')).includes(
                direction,
              ),
            )
        }
      }
      if (lang === 'zh-CN') await shot(`${id}-portrait`)
    }
  }
  await page.evaluate(() => document.body.classList.add('dark'))
  await mount('group', {}, 'de')
  await shot('group-dark')
  await mount('recognizers', { delay: 180, mode: 'exclusive' }, 'fr')
  await pad.focus()
  await page.keyboard.down('Space')
  await page.evaluate(() => window.stopDemo())
  await page.keyboard.up('Space')
  await page.waitForTimeout(250)
  assert.equal((await events()).length, 0)
  assert.equal(await page.locator('.bd-transform').count(), 0)
  for (const dark of [false, true])
    for (const id of ids) {
      await page.evaluate((value) => document.body.classList.toggle('dark', value), dark)
      await mount(id)
      const audit = await new AxeBuilder({ page })
        .include('.bd-transform')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      const blocked = audit.violations.map((v) => [
        v.id,
        v.nodes.map((node) => node.failureSummary),
      ])
      assert.deepEqual(blocked, [], `${id} ${JSON.stringify(blocked)}`)
    }
  assert.deepEqual(errors, [])
  console.log('Transform demos passed', browser.version())
} finally {
  await browser.close()
}
