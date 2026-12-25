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
  const drag = async (from, to, relative = 0.7) => {
    const a = await from.boundingBox(),
      b = await to.boundingBox()
    assert(a && b)
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width * 0.65, b.y + b.height * relative, { steps: 10 })
    await page.mouse.up()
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
  const swipe = async (from, to) => {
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
  const handle = left.nth(1).getByText('⠿')
  assert.ok(await handle.isVisible(), 'overflowing cards need a visible drag handle')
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
  await swipe(handle, right.first())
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
  await mount('tree')
  const branches = page.locator('.bd-sort-branch')
  const original = await branches.first().textContent()
  await branches.first().focus()
  await page.keyboard.press('Space')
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
