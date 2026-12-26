import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { build } from 'vite'

const result = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { entry: 'src/examples/sort/index.ts', formats: ['iife'], name: 'demo' },
  },
})
const chunk = (Array.isArray(result) ? result[0] : result).output.find((c) => c.type === 'chunk')
const css = await readFile('src/examples/sort/style.css', 'utf8')
const labels = JSON.parse(await readFile('src/examples/sort/labels.json', 'utf8'))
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
  const settled = () =>
    page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
  const drag = async (from, to, relative = 0.7) => {
    await settled()
    const a = await from.boundingBox(),
      b = await to.boundingBox()
    assert(a && b)
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width * 0.65, b.y + b.height * relative, { steps: 10 })
    await page.mouse.up()
    await settled()
  }
  await mount('board')
  const cols = page.locator('.bd-sort-column')
  const left = cols.first().locator('.bd-sort-card')
  const right = cols.last().locator('.bd-sort-card')
  await left.first().getByRole('checkbox').check()
  await left.nth(1).getByRole('checkbox').check()
  await drag(left.first(), right.first())
  assert.equal(await left.count(), 2)
  assert.equal(await right.count(), 4)
  await drag(left.first(), right.first())
  assert.equal((await read()).at(-1).type, 'cancel')
  assert.equal(await left.count(), 2)
  await mount('board', { copy: true, multiple: false })
  await drag(left.first(), right.first())
  assert.equal(await left.count(), 4)
  assert.equal(await right.count(), 3)

  // A finger on the card body scrolls an overflowing column without copying a card.
  await page.setViewportSize({ width: 390, height: 844 })
  await mount('board', { copy: true })
  for (let i = 0; i < 4; i++) await drag(right.first(), left.first())
  const library = page.getByRole('group', { name: 'Library' })
  assert.ok(await page.getByText(/Swipe.*scroll/).isVisible(), 'explain how to scroll and drag')
  const cdp = await page.context().newCDPSession(page)
  const swipe = async (from, to, beforeRelease) => {
    const a = await from.boundingBox()
    const b = await to.boundingBox()
    assert(a && b)
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    const x = a.x + a.width / 2
    const y = a.y + a.height / 2
    await touch('touchStart', [{ x, y }])
    for (let step = 1; step <= 10; step++) {
      await touch('touchMove', [
        {
          x: x + ((b.x + b.width / 2 - x) * step) / 10,
          y: y + ((b.y + b.height / 2 - y) * step) / 10,
        },
      ])
    }
    await beforeRelease?.()
    await touch('touchEnd', [])
  }
  const touchActions = (row) =>
    row.evaluate((item) => [
      getComputedStyle(item).touchAction,
      getComputedStyle(item.querySelector('.bd-sort-board-grip')).touchAction,
    ])
  assert.deepEqual(await touchActions(left.first()), ['auto', 'none'])
  assert.deepEqual(await touchActions(right.first()), ['none', 'auto'])
  const before = await left.allTextContents()
  await swipe(left.nth(3).getByText('Prism'), left.nth(1).getByText('Prism'))
  assert.deepEqual(await left.allTextContents(), before, 'scrolling must not copy a card')
  await page.waitForFunction((el) => el.scrollTop > 0, await library.elementHandle())
  await mount('board')
  await drag(right.first(), left.first())
  await drag(right.first(), left.first())
  const handle = left.nth(1).locator('.bd-sort-board-grip')
  assert.ok(await handle.isVisible(), 'overflowing cards need a visible drag handle')
  assert.doesNotMatch(await page.locator('main').innerText(), /⠿/, 'no Braille font required')
  assert.ok(await handle.locator('svg[aria-hidden="true"]').isVisible())
  const area = await handle.boundingBox()
  assert.ok(area && area.width >= 44 && area.height >= 44)
  // The parameters dialog on a 320px phone leaves the example about 244px.
  await page.setViewportSize({ width: 276, height: 740 })
  const title = left.getByText('Bloom')
  assert.ok(
    await title.evaluate((el) => el.scrollWidth <= el.clientWidth && el.clientWidth >= 44),
    'keep the title readable and wide enough to swipe next to the grip and checkbox',
  )
  await left.nth(1).getByRole('checkbox').tap()
  await left.nth(2).getByRole('checkbox').tap()
  await swipe(handle, cols.last().getByRole('group', { name: 'Edition' }))
  assert.equal(await right.count(), 2, 'dragging the handle transfers the selected cards')
  assert.equal(await left.count(), 4)
  assert.ok(await page.getByText(/Swipe.*scroll/).isHidden(), 'hide the hint when both columns fit')
  await page.setViewportSize({ width: 800, height: 570 })

  await mount('board', { gripOnly: true, copy: true })
  assert.ok(await handle.isVisible(), 'fixed grip mode works even when the column fits')
  assert.deepEqual(await touchActions(left.first()), ['auto', 'none'])
  await swipe(left.first().locator('.bd-sort-title'), right.first())
  assert.equal(await right.count(), 2, 'touching card text must leave the list intact')
  await swipe(handle, right.first(), async () => {
    const floating = page.locator('[data-bd-preview]')
    assert.ok(
      await floating.locator('.bd-sort-board-grip svg').isVisible(),
      'a lifted card keeps its grip',
    )
    assert.equal(await floating.locator('input').count(), 1)
    assert.equal((await floating.boundingBox()).width, (await left.nth(1).boundingBox()).width)
  })
  assert.equal(await right.count(), 3, 'the grip still starts a transfer')
  assert.equal(await page.locator('.bd-sort-moving').count(), 0, 'copies clear transient styles')
  await drag(left.first(), right.first())
  assert.equal(await right.count(), 4, 'mouse pickup still uses the whole card')
  // Some Android WebViews support touch but do not advertise a coarse pointer.
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false })
  assert.equal(await page.evaluate(() => matchMedia('(any-pointer: coarse)').matches), false)
  assert.ok(await page.getByText(/Swipe.*scroll/).isVisible(), 'always explain a visible grip')
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await mount('grid')
  const tiles = page.locator('.bd-sort-tile')
  const first = await tiles.first().textContent()
  await drag(tiles.first(), tiles.nth(2))
  assert.equal(await tiles.nth(2).textContent(), first)
  await mount('grid')
  await page.setViewportSize({ width: 390, height: 844 })
  const origin = await tiles.first().boundingBox()
  await swipe(tiles.first(), tiles.nth(2), async () => {
    assert.ok(
      await page.locator('main').evaluate((el) => el.getAnimations({ subtree: true }).length > 0),
      'neighbours ease into the gap',
    )
    await settled()
    const neighbour = await tiles.nth(1).boundingBox()
    assert.ok(
      Math.hypot(origin.x - neighbour.x, origin.y - neighbour.y) < 2,
      'a neighbouring tile takes the lifted tile’s place before release',
    )
  })
  assert.equal(await tiles.nth(2).textContent(), first)
  await settled()
  const reordered = await tiles.allTextContents()
  await swipe(tiles.first(), page.locator('.bd-sort-foot'))
  assert.equal((await read()).at(-1).type, 'cancel')
  assert.ok(
    await tiles.first().evaluate((el) => el.getAnimations().length > 0),
    'rejected tile returns smoothly',
  )
  await settled()
  assert.deepEqual(await tiles.allTextContents(), reordered)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const animations = () => page.evaluate(() => document.getAnimations().length)
  await swipe(tiles.first(), tiles.last(), async () => {
    assert.equal(await animations(), 0, 'reduced motion still gives immediate visual feedback')
    assert.ok(Math.abs((await tiles.nth(1).boundingBox()).x - origin.x) < 2)
  })
  assert.equal(await animations(), 0)
  assert.equal(await tiles.last().textContent(), reordered[0])
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const verifyShift = async (from, to, next, expected) => {
    const before = await expected.boundingBox()
    await swipe(from, to, async () => {
      await page.waitForFunction(
        ([row, y]) => Math.abs(row.getBoundingClientRect().top - y) < 1,
        [await next.elementHandle(), before.y],
        { timeout: 900 },
      )
    })
  }
  await mount('board')
  assert.ok(
    await page.locator('.bd-sort-keys').isHidden(),
    'phone instructions omit keyboard shortcuts',
  )
  assert.doesNotMatch(await page.locator('.bd-sort-foot').innerText(), /Ctrl/)
  await verifyShift(left.first(), right.first(), left.nth(1), left.first())
  assert.equal(await left.count(), 3)
  await mount('tree')
  const branches = page.locator('.bd-sort-branch')
  await verifyShift(branches.first(), branches.last(), branches.nth(3), branches.first())
  await mount('tree')
  const original = await branches.first().textContent()
  await branches.first().focus()
  await page.keyboard.press('Space')
  assert.ok(await page.locator('.bd-sort-keys').isVisible(), 'keyboard use reveals shortcuts')
  await page.keyboard.press('End')
  await page.keyboard.press('Space')
  assert.equal(await branches.nth(3).textContent(), original)
  assert.deepEqual(await branches.evaluateAll((nodes) => nodes.map((n) => n.dataset.depth)), [
    '0',
    '1',
    '1',
    '0',
    '1',
    '1',
  ])

  await mount('virtual')
  const viewport = page.locator('.bd-sort-window')
  const visible = page.locator('.bd-sort-row')
  await verifyShift(
    visible.first().locator('.bd-sort-grip'),
    visible.nth(3),
    visible.nth(1),
    visible.first(),
  )
  assert.equal(await page.locator('[data-index="3"]').getAttribute('data-code'), '1')
  await mount('virtual')
  await swipe(visible.first().locator('.bd-sort-grip'), visible.nth(5), async () => {
    await page.waitForFunction((el) => el.scrollTop > 96, await viewport.elementHandle())
  })
  assert.ok(
    Number(await page.locator('[data-code="1"]').getAttribute('data-index')) > 5,
    'release after scrolling uses an absolute index',
  )
  await mount('virtual')
  assert.ok((await visible.count()) < 20)
  await visible.first().locator('.bd-sort-grip').focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  assert.equal((await read()).at(-1).data.index, 1000)
  assert.equal(await page.locator('[data-index="999"]').getAttribute('data-code'), '1')
  await viewport.evaluate((el) => {
    el.scrollTop = 0
  })
  await page.locator('[data-index="0"]').waitFor()
  assert.equal(await page.locator('[data-index="0"]').getAttribute('data-code'), '2')
  await mount('drop')
  const stamp = page.locator('.bd-sort-stamp')
  const zones = page.locator('.bd-sort-target')
  await drag(stamp, zones.last())
  assert.equal((await read()).at(-1).type, 'cancel')
  await swipe(stamp, zones.last())
  assert.ok(
    await stamp.evaluate((el) => el.getAnimations().length > 0),
    'a rejected stamp glides home',
  )
  assert.equal((await read()).at(-1).type, 'cancel')
  await drag(stamp, zones.first())
  assert.equal(await zones.first().locator('.bd-sort-stamp').count(), 1)
  await mount('files', { imagesOnly: true })
  await page.locator('input[type=file]').setInputFiles([
    { name: 'private.png', mimeType: 'image/png', buffer: Buffer.from('demo') },
    { name: 'private.txt', mimeType: 'text/plain', buffer: Buffer.from('text') },
  ])
  assert.deepEqual((await read()).at(-1), { type: 'files', data: { accepted: 1, rejected: 1 } })
  assert.equal(JSON.stringify(await read()).includes('private'), false)

  await mount('files', { imagesOnly: true, multiple: false })
  await page.locator('.bd-sort-inbox').drop({
    files: [
      { name: 'private.txt', mimeType: 'text/plain', buffer: Buffer.from('demo') },
      { name: 'private.png', mimeType: 'image/png', buffer: Buffer.from('demo') },
      { name: 'another.png', mimeType: 'image/png', buffer: Buffer.from('demo') },
    ],
  })
  assert.deepEqual((await read()).at(-1), { type: 'files', data: { accepted: 1, rejected: 2 } })
  assert.equal(JSON.stringify(await read()).includes('private'), false)
  await mount('virtual')
  await viewport.evaluate((el) => {
    el.scrollTop = 4800
  })
  await page.locator('[data-index="100"]').waitFor()
  const grip = await page.locator('[data-index="100"] .bd-sort-grip').boundingBox()
  assert(grip)
  await page.mouse.move(grip.x + 12, grip.y + 14)
  await page.mouse.down()
  await page.mouse.move(grip.x + 12, grip.y + 30)
  assert(
    await page
      .locator('[data-bd-preview] .bd-sort-row')
      .evaluate((el) => el.getBoundingClientRect().top < innerHeight),
  )
  await page.mouse.up()
  for (const width of [312, 932]) {
    await page.setViewportSize({ width, height: 815 })
    for (const lang of Object.keys(labels)) {
      for (const id of ['board', 'grid', 'tree', 'virtual', 'drop', 'files']) {
        await mount(id, {}, lang)
        const fits = await page
          .locator('.bd-sort-frame')
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.clientHeight <= 460)
        assert(fits, [width, lang, id].join(' / '))
      }
    }
  }
  await page.evaluate(() => window.stopDemo())
  assert.equal(await page.locator('.bd-sort').count(), 0)
  assert.deepEqual(errors, [])
  console.log('Sort examples passed', browser.version())
} finally {
  await browser.close()
}
