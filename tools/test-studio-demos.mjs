import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { build } from 'vite'

const result = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { entry: 'src/examples/studio/index.ts', formats: ['iife'], name: 'demo' },
  },
})
const chunk = (Array.isArray(result) ? result[0] : result).output.find((c) => c.type === 'chunk')
const css = await readFile('src/examples/studio/style.css', 'utf8')
const labels = JSON.parse(await readFile('src/examples/studio/labels.json', 'utf8'))
const { locales } = JSON.parse(await readFile('config/locales.json', 'utf8'))
assert.deepEqual(Object.keys(labels).sort(), Object.keys(locales).sort())
for (const messages of Object.values(labels))
  assert.deepEqual(Object.keys(messages).sort(), Object.keys(labels.en).sort())
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
)
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 570 }, hasTouch: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(3000)
  await page.setContent(
    '<!doctype html><style>body{margin:16px;background:#faf9f5}main{max-width:900px}</style><main></main>',
  )
  await page.addStyleTag({ content: css })
  await page.addScriptTag({ content: chunk.code })
  const mount = async (id, options = {}, lang = 'en') =>
    page.evaluate(
      ({ id, options, dict }) => {
        window.stopDemo?.()
        window.events = []
        window.stopDemo = window.demo.mount(document.querySelector('main'), id, options, {
          t: (key) => {
            if (!dict[key]) throw new Error(key)
            return dict[key]
          },
          emit: (type, data) => window.events.push({ type, data }),
        })
      },
      { id, options, dict: labels[lang] },
    )
  const read = () => page.evaluate(() => window.events)
  const drag = async (target, dx, dy) => {
    const box = await target.boundingBox()
    assert(box)
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 6 })
    await page.mouse.up()
  }
  const frame = () =>
    page.locator('.bd-studio-view canvas').evaluate((canvas) => {
      const buffer = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      let sum = 0
      for (let i = 0; i < buffer.length; i += 64) sum = (sum + buffer[i] * (i + 1)) % 1000000007
      return sum
    })
  await mount('photo')
  await page.waitForFunction(() => window.events.some((e) => e.type === 'preview'))
  const original = await frame()
  const exposure = page.getByRole('slider', { name: 'Exposure' })
  await drag(exposure, 100, 0)
  await page.waitForFunction(() => window.events.at(-1).data.exposure > 0)
  assert.notEqual(await frame(), original)
  await exposure.press('Home')
  await exposure.press('ArrowUp')
  assert.equal(await exposure.getAttribute('aria-valuenow'), '-1.9')
  await exposure.press('End')
  await exposure.press('Home')
  await page.waitForFunction(() => window.events.at(-1).data.exposure === -2)
  await page.waitForTimeout(120)
  assert.equal((await read()).at(-1).data.exposure, -2)
  await drag(page.locator('.bd-studio-view'), 90, 25)
  await page.waitForFunction(() => window.events.at(-1).data.x > 0.52)
  await page.getByRole('button', { name: 'Original' }).click()
  const unmodified = await frame()
  assert.notEqual(unmodified, original)
  await page.getByRole('button', { name: 'Original' }).click()
  await page.waitForFunction(() => !document.querySelector('[aria-busy=true]'))
  assert.notEqual(await frame(), unmodified)

  await mount('timeline')
  const head = page.getByRole('slider', { name: 'Playhead' })
  const low = page.getByRole('slider', { name: 'In point' })
  const high = page.getByRole('slider', { name: 'Out point' })
  const before = await frame()
  await drag(head, 120, 0)
  assert.notEqual(await frame(), before)
  const value = async (locator) => Number(await locator.getAttribute('aria-valuenow'))
  await drag(low, 64, 0)
  assert.equal(await value(low), 48)
  await drag(high, -64, 0)
  assert.equal(await value(high), 240)
  await low.press('ArrowRight')
  assert.equal(await value(low), 49)
  await head.press('ArrowDown')
  const beforeFine = await value(head)
  await head.press('ArrowUp')
  assert.equal(await value(head), beforeFine + 1)
  await head.press('End')
  assert.equal(await value(head), 240)
  await page.getByRole('button', { name: 'Play' }).click()
  await page.waitForFunction(
    () => Number(document.querySelector('.bd-studio-head').getAttribute('aria-valuenow')) < 100,
  )
  await page.getByRole('button', { name: 'Pause' }).click()
  const stopped = await frame()
  await page.waitForTimeout(130)
  assert.equal(await frame(), stopped)
  await page.getByRole('button', { name: 'Play' }).click()
  await page.evaluate(() => {
    document.querySelector('main').style.marginTop = '1400px'
  })
  await page.waitForTimeout(150)
  const hidden = await frame()
  await page.waitForTimeout(180)
  assert.equal(await frame(), hidden)
  await page.evaluate(() => {
    document.querySelector('main').style.marginTop = '0'
  })
  await page.waitForTimeout(180)
  assert.notEqual(await frame(), hidden)

  for (const snap of [false, true]) {
    await mount('timeline', { snap })
    const width = (await page.locator('.bd-studio-track').boundingBox()).width
    await drag(head, (26 * width) / 288, 0)
    assert.equal(await value(head), snap ? 120 : 122)
  }

  await mount('orbit', { inertia: false })
  const globe = page.locator('.bd-studio-view')
  const front = await frame()
  await drag(globe, 96, 39)
  const turned = await frame()
  assert.notEqual(turned, front)
  assert.equal((await read()).at(-1).type, 'rotate')
  await globe.press('ArrowRight')
  assert.notEqual(await frame(), turned)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  assert.ok((await read()).at(-1).data.zoom > 1)
  await page.getByRole('button', { name: 'Reset view' }).click()
  assert.equal(await frame(), front)
  await mount('orbit')
  await drag(globe, 138, -15)
  const released = await frame()
  await page.waitForTimeout(150)
  assert.notEqual(await frame(), released)
  await page.evaluate(() => window.stopDemo())
  const count = (await read()).length
  await page.waitForTimeout(120)
  assert.equal((await read()).length, count)

  await mount('timeline', { loop: false, speed: 2 })
  await head.press('End')
  await head.press('ArrowLeft')
  await page.getByRole('button', { name: 'Play' }).click()
  await page.getByRole('button', { name: 'Play' }).waitFor()
  assert.equal(await value(head), 264)
  await mount('photo')
  const cdp = await page.context().newCDPSession(page)
  const touch = async (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
    })
  await touch('touchStart', 290, 185)
  await touch('touchMove', 254, 172)
  await touch('touchMove', 222, 171)
  await touch('touchEnd')
  await page.waitForFunction(() => window.events.at(-1)?.data.x < 0.4)
  for (const width of [312, 932]) {
    await page.setViewportSize({ width, height: 815 })
    for (const lang of Object.keys(labels))
      for (const id of ['photo', 'timeline', 'orbit']) {
        await mount(id, {}, lang)
        const fits = await page
          .locator('.bd-studio')
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.clientHeight <= 465)
        assert(fits, [width, lang, id].join(' / '))
      }
  }

  assert.deepEqual(errors, [])
  console.log('Studio examples passed', browser.version())
} finally {
  await browser.close()
}
