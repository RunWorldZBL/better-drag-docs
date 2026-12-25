import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { build } from 'vite'
import { catalog, decode, ids } from '../src/examples/catalog.ts'

async function setup(t, module) {
  const source = `src/examples/${module}/`
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, lib: { entry: `${source}index.ts`, formats: ['iife'], name: 'demo' } },
  })
  const chunk = (Array.isArray(result) ? result[0] : result).output.find(
    (item) => item.type === 'chunk',
  )
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  )
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 700, height: 600 }, hasTouch: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  t.after(() => assert.deepEqual(errors, []))
  page.setDefaultTimeout(1800)
  await page.setContent(
    '<!doctype html><style>body{margin:12px}button{font:inherit;color:inherit}</style><main></main>',
  )
  await page.addStyleTag({ content: readFileSync(`${source}style.css`, 'utf8') })
  await page.addScriptTag({ content: chunk.code })
  const english = JSON.parse(readFileSync('src/locales/en.json', 'utf8'))
  const mount = (id, query = '') =>
    page.evaluate(
      ({ id, settings, english }) => {
        window.cleanup?.()
        window.logbook = []
        window.demoOptions = settings
        window.cleanup = window.demo.mount(document.querySelector('main'), id, settings, {
          t: (key) => {
            if (!(key in english)) throw Error(key)
            return english[key]
          },
          emit: (type, data) => logbook.push({ type, ...data }),
        })
      },
      { id, settings: decode(id, query), english },
    )
  const move = async (selector, x, y) => {
    const target = page.locator(selector).first()
    const box = await target.boundingBox()
    assert.ok(box)
    const start = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(...start)
    await page.mouse.down()
    await page.mouse.move(start[0] + x, start[1] + y, { steps: 8 })
    await page.mouse.up()
  }
  return { page, mount, move }
}
test('all motion examples respond to direct input, emit actual positions and support keyboard alternatives', async (t) => {
  const { page, mount, move } = await setup(t, 'motion')
  for (const name of ids.filter((id) => catalog[id].module === 'motion')) {
    await mount(name)
    await move('.motion-handle', 77, -37)
    await page.waitForFunction(() => logbook.some((e) => e.type === 'settled'), undefined, {
      timeout: 5000,
    })
    const change = await page.evaluate(() => logbook.findLast((e) => e.type === 'settled'))
    if (name === 'free' || name === 'controlled') assert.deepEqual([change.x, change.y], [77, -37])
    if (name === 'axis') assert.equal(change.y, 0)
    if (name === 'snap') assert.deepEqual([change.x, change.y], [80, -40])
    const n = await page.evaluate(() => logbook.length)
    await page.locator('.motion-handle').focus()
    await page.keyboard.press('ArrowDown')
    assert.ok((await page.evaluate(() => logbook.length)) > n)
  }
})

test('custom controls and coordinated input expose real values and clean up after switching examples', async (t) => {
  const { page, mount, move } = await setup(t, 'tools')
  for (const id of ['knob', 'ring', 'joystick', 'path', 'multi', 'nested', 'preview']) {
    await mount(id)
    const el = page.locator('.bd-tools button, .bd-tools [tabindex="0"]').first()
    await el.focus()
    await page.keyboard.press(id === 'nested' ? 'ArrowUp' : 'ArrowRight')
    assert.ok(await page.evaluate(() => logbook.length > 0), id)
    if (id === 'joystick')
      assert.deepEqual(
        await page.evaluate(() => {
          const { x, y } = logbook.at(-1)
          return [x, y]
        }),
        [0, 0],
      )
  }
  await mount('nested', '?distance=90')
  await move('.tool-sheet', 0, -130)
  assert.equal(await page.evaluate(() => logbook.findLast((e) => e.type === 'content')?.y), -40)
  await mount('nested', '?distance=90&handoff=discrete')
  await move('.tool-sheet', 0, -130)
  assert.equal(await page.evaluate(() => logbook.some((e) => e.type === 'content')), false)
  await move('.tool-sheet', 0, -25)
  assert.equal(await page.evaluate(() => logbook.findLast((e) => e.type === 'content')?.y), -25)
  await mount('preview', '?debounce=0&throttle=0&latency=40')
  await move('.tool-thumb', 75, 0)
  await page.waitForFunction(
    () =>
      logbook.findLast((e) => e.type === 'applied')?.value ===
      logbook.findLast((e) => e.type === 'request')?.value,
  )
  await page.waitForFunction(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
        ),
      ),
  )
  assert.equal(
    await page.evaluate(() => logbook.findLast((e) => e.type === 'applied').value),
    await page.evaluate(() => logbook.findLast((e) => e.type === 'request').value),
  )
  for (const name of ids.filter((id) => catalog[id].module === 'tools')) {
    await page.setViewportSize({ width: 304, height: 540 })
    await mount(name)
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth), name)
  }
})

test('each arrow reaches the next grid stop, even when the grid changes', async (t) => {
  const { page, mount } = await setup(t, 'motion')
  await mount('snap')
  for (const [size, x] of [
    [40, 40],
    [20, 60],
  ]) {
    if (size === 20)
      await page.evaluate(() => window.cleanup.update({ ...window.demoOptions, grid: 20 }))
    await page.evaluate(() => {
      window.logbook = []
    })
    await page.locator('.motion-handle').press('ArrowRight')
    await page.waitForFunction(() => window.logbook.some((e) => e.type === 'settled'))
    assert.equal(await page.evaluate(() => window.logbook.at(-1).x), x)
  }
})

test('the keyboard can reveal the last nested row without clipping it', async (t) => {
  const { page, mount } = await setup(t, 'tools')
  await mount('nested', '?distance=140')
  const panel = page.locator('.tool-sheet')
  for (let i = 0; i < 10; i++) await panel.press('Shift+ArrowUp')
  const last = await page.locator('.tool-row').last().boundingBox()
  const frame = await page.locator('.tool-device').boundingBox()
  assert.ok(last.y + last.height <= frame.y + frame.height)
})

test('ring and knob sliders include the end stop even when their step does not divide the sweep', async (t) => {
  const { page, mount } = await setup(t, 'tools')
  for (const [id, query, end, previous] of [
    ['ring', '?step=12&progress=100', '100', '96'],
    ['knob', '?step=29&sweep=270', '270', '261'],
  ]) {
    await mount(id, query)
    const dial = page.locator(`.tool-${id}`)
    if (id === 'ring') assert.equal(await dial.textContent(), '100%')
    await dial.press('End')
    assert.equal(await dial.getAttribute('aria-valuenow'), end)
    await dial.press('ArrowLeft')
    assert.equal(await dial.getAttribute('aria-valuenow'), previous)
    await dial.press('ArrowUp')
    assert.equal(await dial.getAttribute('aria-valuenow'), end)
    await dial.press('Home')
    assert.equal(await dial.getAttribute('aria-valuenow'), '0')
  }
})

test('second touch cancels, continues or hands off to a transform, with equivalent one-contact controls', async (t) => {
  const { page, mount } = await setup(t, 'tools')
  await page.setViewportSize({ width: 304, height: 640 })
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ id: id + 1, x, y })),
    })
  for (const mode of ['ignore', 'cancel', 'takeover']) {
    await mount('multi', `?sensitivity=1.5&secondPointer=${mode}`)
    const tile = page.locator('.tool-card').first()
    const box = await tile.boundingBox()
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    await touch('touchStart', [x - 15, y])
    await touch('touchMove', [x - 5, y])
    await touch('touchStart', [x - 5, y], [x + 25, y])
    await touch('touchMove', [x - 15, y], [x + 30, y])
    await touch('touchEnd')
    const events = await page.evaluate(() => window.logbook)
    assert.equal(events.find((e) => e.type === 'change').x, 15)
    if (mode === 'ignore') assert.equal(events.at(-1).type, 'change')
    else if (mode === 'cancel') assert.ok(events.some((e) => e.reason === 'second-pointer'))
    else {
      assert.ok(Math.abs(events.at(-1).scale - 1.5) < 0.01)
      const controls = page.getByRole('button', { name: /A · / })
      assert.equal(await controls.count(), 4)
      await controls.nth(1).press('Enter')
      assert.ok(await page.evaluate(() => window.logbook.at(-1).scale > 1.5))
      await controls.last().tap()
      assert.equal(await page.evaluate(() => window.logbook.at(-1).rotation), 15)
    }
  }
})

test('preview controls expose the submitted hue, support endpoints and keep the same result after resize', async (t) => {
  const { page, mount } = await setup(t, 'tools')
  await mount('preview', '?latency=20&debounce=0&throttle=0')
  const hue = page.getByRole('slider')
  assert.equal(await hue.count(), 1)
  await hue.press('End')
  assert.equal(await hue.getAttribute('aria-valuenow'), '360')
  await page.waitForFunction(
    () => window.logbook.at(-1)?.value === 360 && window.logbook.at(-1)?.type === 'applied',
  )
  await page.setViewportSize({ width: 300, height: 610 })
  await page.waitForFunction(
    () =>
      Math.abs(
        document.querySelector('.tool-thumb').getBoundingClientRect().right -
          document.querySelector('.tool-rail').getBoundingClientRect().right,
      ) < 1,
  )
  assert.equal(await hue.getAttribute('aria-valuenow'), '360')
  await hue.press('Home')
  assert.equal(await hue.getAttribute('aria-valuenow'), '80')
  await hue.press('ArrowUp')
  assert.ok(Number(await hue.getAttribute('aria-valuenow')) > 80)
})

test('switching away from event-only mode returns the reference outline to the origin', async (t) => {
  const { page, mount, move } = await setup(t, 'motion')
  await mount('controlled', '?mode=events')
  const ghost = page.locator('.motion-ghost')
  const handle = page.locator('.motion-handle')
  const start = (await handle.boundingBox()).x
  await move('.motion-handle', 52, 24)
  assert.equal((await handle.boundingBox()).x, start)
  assert.equal((await ghost.boundingBox()).x, start + 52)
  await page.evaluate(() => window.cleanup.update({ ...window.demoOptions, mode: 'controlled' }))
  assert.equal((await handle.boundingBox()).x, start + 52)
  assert.equal((await ghost.boundingBox()).x, start)
  await page.evaluate(() => window.cleanup.update({ ...window.demoOptions, mode: 'auto' }))
  assert.equal((await handle.boundingBox()).x, start + 52)
})

test('editing a waypoint reports that point and keeps its relative position on resize', async (t) => {
  const { page, mount } = await setup(t, 'tools')
  await mount('path', '?closed=true')
  const point = page.locator('.tool-waypoint').first()
  const read = () =>
    point.evaluate((el) => ({ x: parseFloat(el.style.left), width: el.parentElement.clientWidth }))
  const start = await read()
  await point.press('Shift+ArrowRight')
  const edited = await read()
  assert.ok(edited.x > start.x + 40)
  assert.equal(await page.evaluate(() => window.logbook.at(-1).x), Math.round(edited.x))
  await page.setViewportSize({ width: 310, height: 640 })
  await page.waitForFunction(
    () => parseFloat(document.querySelector('.tool-waypoint').style.left) < 90,
  )
  const moved = await read()
  assert.ok(Math.abs(moved.x / moved.width - edited.x / edited.width) < 0.001)
  await mount('path', '?edit=false')
  assert.equal(await page.locator('button.tool-waypoint').count(), 0)
})
