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

async function touchInput(page) {
  const cdp = await page.context().newCDPSession(page)
  return (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ id: id + 1, x, y })),
    })
}

test('second touch cancels, continues or hands off to a transform, with equivalent one-contact controls', async (t) => {
  const { page, mount } = await setup(t, 'tools')
  await page.setViewportSize({ width: 304, height: 640 })
  const touch = await touchInput(page)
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
      const zoom = await tile.boundingBox()
      assert.equal(Math.round(zoom.x + zoom.width / 2 - x), 15, 'takeover keeps the first drag')
      const controls = page.getByRole('button', { name: /A · / })
      assert.equal(await controls.count(), 4)
      await controls.nth(1).press('Enter')
      assert.ok(await page.evaluate(() => window.logbook.at(-1).scale > 1.5))
      await controls.last().tap()
      assert.equal(await page.evaluate(() => window.logbook.at(-1).rotation), 15)
    }
  }
})

test('each tile stays in bounds during takeover and follows the next touch without a jump', async (t) => {
  const { page, mount } = await setup(t, 'tools')
  await page.setViewportSize({ width: 320, height: 568 })
  await mount('multi', '?secondPointer=takeover')
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ id, x, y })),
    })
  const frame = page.locator('.tool-pair')
  const cards = page.locator('.tool-card')
  const inside = async (tile) => {
    const area = await frame.boundingBox()
    const box = await tile.boundingBox()
    assert.ok(box.x >= area.x - 0.1 && box.y >= area.y - 0.1)
    assert.ok(box.x + box.width <= area.x + area.width + 0.1)
    assert.ok(box.y + box.height <= area.y + area.height + 0.1)
  }
  for (const [index, sign] of [
    [0, 1],
    [1, -1],
  ]) {
    const tile = cards.nth(index)
    const start = await tile.boundingBox()
    await touch('touchStart', [start.x + 40, start.y + 40])
    await touch('touchMove', [start.x + 40 - sign * 75, start.y + 40 - sign * 125])
    await touch('touchEnd')
    const corner = await tile.boundingBox()
    const x = corner.x + corner.width / 2,
      y = corner.y + corner.height / 2
    await touch('touchStart', [x - 20, y], [x + 20, y])
    await touch('touchMove', [x - 40, y], [x + 40, y])
    await touch('touchEnd')
    const grown = await tile.boundingBox()
    assert.ok(Math.abs(grown.width - 2 * start.width) < 0.1)
    await inside(tile)
    await touch('touchStart', [x, y])
    await touch('touchMove', [x + sign * 8, y + sign * 8])
    await touch('touchEnd')
    const dragged = await tile.boundingBox()
    assert.ok(Math.abs(dragged.x - grown.x - sign * 8) < 0.1)
    assert.ok(Math.abs(dragged.y - grown.y - sign * 8) < 0.1)
  }
  for (const index of [0, 1]) {
    const rotate = page.locator('.tool-actions').nth(index).locator('button').last()
    for (let i = 0; i < 3; i++) await rotate.press('Enter')
    await inside(cards.nth(index))
  }
  for (const width of [700, 320]) {
    await page.setViewportSize({ width, height: 568 })
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
    await inside(cards.first())
    await inside(cards.last())
  }
})

for (const input of ['pinch', 'buttons']) {
  test(`multi keeps an edge card in bounds after ${input} without jumping on the next press`, async (t) => {
    const { page, mount } = await setup(t, 'tools')
    await page.setViewportSize({ width: input === 'pinch' ? 390 : 430, height: 844 })
    await mount('multi', '?secondPointer=takeover')
    const touch = await touchInput(page)
    const frame = await page.locator('.tool-pair').boundingBox()
    const tile = page.locator('.tool-card').first()
    const measure = () =>
      tile.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width, height: r.height }
      })
    const near = (actual, expected) =>
      assert.ok(Math.abs(actual - expected) < 0.5, `${actual} ≠ ${expected}`)
    const start = await measure()
    await touch('touchStart', [start.x, start.y])
    await touch('touchMove', [frame.x + 12, start.y])
    // Hold the card still before lifting. A single fast move followed by an
    // immediate lift can make Chromium consume the next tap to stop a fling.
    await page.waitForTimeout(200)
    await touch('touchEnd')
    const edge = await measure()
    near(edge.x - edge.width / 2, frame.x)
    if (input === 'pinch') {
      const { x, y } = edge
      for (const end of ['touchCancel', 'touchEnd']) {
        await touch('touchStart', [x - 12, y])
        await touch('touchStart', [x - 12, y], [x + 12, y])
        await touch('touchMove', [x - 24, y], [x + 24, y])
        await page.waitForFunction(() => logbook.at(-1)?.scale === 2)
        await touch(end)
        if (end === 'touchCancel') {
          const restored = await measure()
          near(restored.width, edge.width)
          near(restored.x, edge.x)
        }
      }
    } else {
      const controls = page.getByRole('button', { name: /A · / })
      for (let i = 0; i < 8; i++) {
        await controls.nth(1).tap()
        await page.waitForFunction(
          (count) => window.logbook.filter((e) => e.type === 'transform').length === count,
          i + 1,
        )
      }
      near((await measure()).width, 2 * edge.width)
      for (let i = 0; i < 3; i++) await controls.last().tap()
    }
    const zoom = await measure()
    near(zoom.width, input === 'pinch' ? 2 * edge.width : frame.height)
    near(zoom.x - zoom.width / 2, frame.x)
    assert.ok(zoom.y - zoom.height / 2 >= frame.y - 0.5)
    assert.ok(zoom.y + zoom.height / 2 <= frame.y + frame.height + 0.5)
    for (const dx of [0, 10]) {
      await touch('touchStart', [zoom.x, zoom.y])
      const press = await measure()
      near(press.x, zoom.x)
      near(press.y, zoom.y)
      if (dx) await touch('touchMove', [zoom.x + dx, zoom.y])
      await touch('touchEnd')
      near((await measure()).x, zoom.x + dx)
    }
  })
}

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

test('releasing a hue preview can bypass only the final debounce and throttle delays', async (t) => {
  const { page, mount, move } = await setup(t, 'tools')
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:00:05Z'))
  for (const flush of [false, true]) {
    await mount('preview', `?latency=20&debounce=500&throttle=500&flushOnRelease=${flush}`)
    await move('.tool-thumb', 46, 0)
    await page.clock.runFor(50)
    const applied = () =>
      page.evaluate(() => window.logbook.filter((item) => item.type === 'applied').length)
    assert.equal(await applied(), Number(flush))
    await page.clock.runFor(600)
    assert.equal(await applied(), 1)
    assert.equal(
      await page.evaluate(() => window.logbook.at(-1).value),
      Number(await page.locator('.tool-thumb').getAttribute('aria-valuenow')),
    )
  }
})

test('all six keyboard paths use the same preview release policy', async (t) => {
  const { page, mount } = await setup(t, 'tools')
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:00:05Z'))
  const hue = page.locator('.tool-thumb')
  await mount('preview', '?flushOnRelease=true&latency=20&debounce=500&throttle=500')
  for (const key of ['ArrowRight', 'ArrowUp', 'Home', 'End', 'ArrowLeft', 'ArrowDown']) {
    await hue.press(key)
    await page.clock.runFor(50)
    const request = Number(await hue.getAttribute('aria-valuenow'))
    const shown = await page.evaluate(
      () => window.logbook.findLast((e) => e.type === 'applied')?.value,
    )
    assert.equal(shown, request, key)
  }
})

test('an uncancellable preview can finish late without overwriting the latest hue', async (t) => {
  const { page, mount } = await setup(t, 'tools')
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:00:05Z'))
  const observed = () =>
    page.evaluate(() =>
      window.logbook.filter((e) => e.type !== 'request').map((e) => [e.type, e.value]),
    )
  for (const [abortable, concurrency] of [
    [false, 2],
    [false, 1],
    [true, 1],
  ]) {
    await mount(
      'preview',
      `?abortable=${abortable}&concurrency=${concurrency}&latency=200&debounce=0&throttle=0`,
    )
    const thumb = page.locator('.tool-thumb')
    await thumb.press('Home')
    await page.clock.runFor(10)
    await thumb.press('End')
    await page.clock.runFor(150)
    if (abortable)
      assert.deepEqual(await observed(), [
        ['discarded', 80],
        ['applied', 360],
      ])
    else if (concurrency === 1) assert.deepEqual(await observed(), [])
    else assert.deepEqual(await observed(), [['applied', 360]])
    await page.clock.runFor(300)
    assert.deepEqual(
      await observed(),
      !abortable && concurrency === 2
        ? [
            ['applied', 360],
            ['discarded', 80],
          ]
        : [
            ['discarded', 80],
            ['applied', 360],
          ],
    )
    assert.match(await page.locator('.tool-sample').last().innerText(), /360°/)
  }
  await mount('preview', '?abortable=false&debounce=0')
  await page.locator('.tool-thumb').press('Home')
  await mount('knob')
  await page.clock.runFor(500)
  assert.deepEqual(await observed(), [], 'a disposed job cannot leak into the next demo')
})

test('two equal hue requests share actual scheduling but release only settles A early', async (t) => {
  const { page, mount } = await setup(t, 'tools')
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:00:05Z'))
  await mount(
    'preview',
    '?compareKeys=true&latency=20&debounce=80&throttle=140&concurrency=2&flushOnRelease=true',
  )
  const read = () =>
    page
      .locator('[data-preview-key]')
      .evaluateAll((nodes) =>
        nodes.map((el) => [
          el.dataset.previewKey,
          Number(el.textContent.match(/(\d+)°/)[1]),
          el.ariaBusy,
        ]),
      )
  await page.locator('.tool-thumb').press('End')
  await page.clock.runFor(100)
  assert.deepEqual(await read(), [
    ['A', 360, 'false'],
    ['B', 220, 'true'],
  ])
  await page.clock.runFor(70)
  assert.deepEqual(await read(), [
    ['A', 360, 'false'],
    ['B', 360, 'false'],
  ])
  assert.deepEqual(
    await page.evaluate(() => window.logbook.filter((e) => e.type === 'applied').map((e) => e.key)),
    ['A', 'B'],
  )
  await page.locator('.tool-thumb').press('Home')
  await page.clock.runFor(35)
  assert.deepEqual(await read(), [
    ['A', 80, 'false'],
    ['B', 360, 'true'],
  ])
  await page.locator('.tool-thumb').press('ArrowUp')
  await page.clock.runFor(180)
  assert.deepEqual(await read(), [
    ['A', 81, 'false'],
    ['B', 81, 'false'],
  ])
})

test('both previews run equal work and wait for superseded workers to leave', async (t) => {
  const { page, mount } = await setup(t, 'tools')
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:00:05Z'))
  await mount(
    'preview',
    '?compareKeys=true&latency=200&debounce=0&throttle=0&concurrency=4&abortable=false',
  )
  const hue = page.locator('.tool-thumb')
  const applied = () =>
    page.evaluate(() => window.logbook.filter((e) => e.type === 'applied').map((e) => e.key))
  const busy = () => page.locator('[data-preview-key][aria-busy=true]').count()
  await hue.press('End')
  await page.clock.runFor(160)
  assert.deepEqual(await applied(), [])
  await page.clock.runFor(45)
  assert.deepEqual(await applied(), ['A', 'B'])
  await hue.press('Home')
  await page.clock.runFor(205)
  await hue.press('ArrowRight')
  await page.clock.runFor(10)
  await hue.press('ArrowUp')
  await page.clock.runFor(150)
  assert.deepEqual(
    await page.evaluate(() =>
      window.logbook.filter((e) => e.type === 'applied' && e.value === 82).map((e) => e.key),
    ),
    ['A', 'B'],
  )
  assert.equal(await busy(), 2)
  await page.clock.runFor(45)
  assert.equal(await busy(), 0)
})
