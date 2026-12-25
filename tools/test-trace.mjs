import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const { version } = JSON.parse(readFileSync('vendor/artifact.json', 'utf8'))
let browser, server, origin
before(async () => {
  server = await createServer({
    cacheDir: '.artifacts/trace-vite',
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
    logLevel: 'error',
  })
  await server.listen()
  origin = server.resolvedUrls.local[0]
  browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  )
})
after(async () => {
  await browser?.close()
  await server?.close()
})

async function lab(t, id, { width = 1280, colorScheme = 'light', locale = 'en', query = '' } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme })
  const errors = []
  page.setDefaultTimeout(4000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    if (route.request().url().startsWith(origin)) return route.continue()
    errors.push(route.request().url())
    return route.abort()
  })
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.goto(new URL(`/v/${version}/${locale}/lab/${id}/${query}`, origin).href)
  await page.locator('[data-tab=chart]').click()
  return page
}

test('the lab shows position and speed on separate scales and keeps the event values', async (t) => {
  const page = await lab(t, 'free')
  await page.locator('.motion-handle').press('ArrowRight')
  const graph = page.locator('.motion-chart')
  await graph.getByText('x', { exact: true }).waitFor()
  const text = await graph.innerText()
  assert.match(text, /x\s+10 px\b/)
  assert.match(text, /y\s+0 px\b/)
  assert.match(text, /speed\s+0 px\/s/)
  assert.match(text, /\+0 ms/)
  await page.locator('[data-tab=trace]').click()
  assert.match(await page.locator('.event-list li').first().innerText(), /x 10 · y 0 · speed 0/)
})

test('one and two ring samples show degrees and percentages with distinct scale labels', async (t) => {
  const page = await lab(t, 'ring', { width: 320, colorScheme: 'dark', locale: 'zh-CN' })
  const graph = page.locator('.motion-chart')
  const ring = page.locator('.tool-ring')
  await ring.press('ArrowRight')
  await graph.getByText('angle', { exact: true }).waitFor()
  assert.match(await graph.innerText(), /angle\s+238\s*°/)
  assert.match(await graph.innerText(), /progress\s+66\s*%/)
  assert.equal(await graph.locator('circle:visible').count(), 2)
  await ring.press('End')
  await graph.getByText(/360\s*°/).waitFor()
  assert.match(await graph.innerText(), /progress\s+100\s*%/)
  assert.match(await graph.ariaSnapshot(), /最小值 238/)
  assert.match(await graph.ariaSnapshot(), /最大值 360/)
  assert.equal(await graph.locator('circle:visible').count(), 4)
  // Both measurements traverse the full height despite the different numeric ranges.
  const spans = await graph.locator('polyline').evaluateAll((lines) =>
    lines.map((line) => {
      const box = line.getBoundingClientRect()
      const plot = line.ownerSVGElement.getBoundingClientRect()
      return [box.width / plot.width, box.height / plot.height]
    }),
  )
  assert.equal(spans.length, 2)
  for (const [width, height] of spans) assert.ok(width >= 0.98 && height >= 0.98)
  assert.equal(await page.locator('html').getAttribute('data-mode'), 'dark')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
})

const move = ['.motion-handle', 'ArrowRight', /speed\s+[\d,]+ px\/s/]
const examples = {
  inertia: move,
  bounce: move,
  snap: move,
  controlled: move,
  axis: move,
  knob: ['.tool-knob', 'ArrowRight', /angle\s+190\s*°\s+progress\s+70\s*%/],
  nested: ['.tool-sheet', 'ArrowUp', /panel\.y\s+-10 px/],
  path: ['.tool-marker', 'ArrowRight', /change\.x\s+\d+ px/],
  board: ['.bd-sort-card', 'Space Control+ArrowRight Enter', /count\s+1\s+index\s+\d+\s+depth/],
  grid: ['.bd-sort-tile', 'Space ArrowRight Enter', /index\s+\d+\s+depth/],
  tree: ['.bd-sort-branch', 'Space End Enter', /index\s+\d+\s+depth\s+0/],
  virtual: ['.bd-sort-grip', 'Space End Enter', /index\s+1,000\s+depth/],
  drop: ['.bd-sort-stamp', 'Space Enter', /count\s+1\s+index/],
  transform: ['.bdx-stage', 'ArrowRight', /scale\s+1\s*×\s+rotation\s+0\s*°/],
  group: ['.bdx-piece', 'ArrowRight', /rotation\s+0\s*°\s+scale\s+1\s*×/],
  split: ['.bdx-divider', 'ArrowRight', /left\s+[\d.]+ px\s+right\s+[\d.]+ px/],
  resize: ['[data-edge=nw]', 'ArrowRight', /width\s+[\d.]+ px\s+height\s+[\d.]+ px/],
  recognizers: ['.bdx-stage', 'Space', /speed\s+\d+ px\/s/],
  joystick: ['.tool-stick', 'ArrowRight', /x\s+0 normalized/],
  photo: [
    '.bd-studio-view',
    'ArrowRight',
    /y\s+0\.58 normalized\s+exposure\s+0 EV\s+warmth\s+12\s+revision/,
  ],
  timeline: ['.bd-studio-head', 'ArrowRight', /head\s+97 frames/],
  orbit: ['.bd-studio-view', 'ArrowRight', /pitch\s+-0\.27 rad\s+zoom\s+1\s*×/],
}
for (const [id, [selector, keys, expected]] of Object.entries(examples)) {
  test(`${id} reports the actual units of its numeric measurements`, async (t) => {
    const page = await lab(t, id)
    const target = page.locator(selector).first()
    await target.focus()
    for (const key of keys.split(' ')) await page.keyboard.press(key)
    const graph = page.locator('.motion-chart')
    if (keys.endsWith('Enter')) await graph.getByText('index', { exact: true }).waitFor()
    else await graph.waitFor()
    assert.match(await graph.innerText(), expected)
  })
}

test('measurements from separate cards keep independent labels and values', async (t) => {
  const page = await lab(t, 'multi')
  const cards = page.locator('.tool-card')
  await cards.first().press('ArrowRight')
  await cards.last().press('ArrowLeft')
  const graph = page.locator('.motion-chart')
  await graph.getByText('B.x', { exact: true }).waitFor()
  assert.match(await graph.innerText(), /A\.x\s+10 px/)
  assert.match(await graph.innerText(), /B\.x\s+-10 px/)
})

test('the preview separates a requested hue from the applied hue', async (t) => {
  const page = await lab(t, 'preview')
  await page.locator('.tool-thumb').press('ArrowRight')
  const graph = page.locator('.motion-chart')
  await graph.getByText('applied.value', { exact: true }).waitFor()
  assert.match(await graph.innerText(), /request\.value\s+221\s*°/)
  assert.match(await graph.innerText(), /applied\.value\s+221\s*°/)
})

test('files show integer counts without exposing file names', async (t) => {
  const page = await lab(t, 'files')
  await page.locator('input[type=file]').setInputFiles({
    name: 'sample.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('sample'),
  })
  const graph = page.locator('.motion-chart')
  await graph.waitFor()
  const text = await graph.innerText()
  assert.match(text, /accepted\s+1\s+rejected\s+0\s+\+0 ms/)
  assert.doesNotMatch(text, /sample|px/)
})

test('narrow screens retain localized graph text, labels and time marks in every language', async (t) => {
  const { locales } = JSON.parse(readFileSync('config/locales.json', 'utf8'))
  for (const locale of Object.keys(locales)) {
    const page = await lab(t, 'joystick', { width: 320, locale })
    const dictionary = JSON.parse(readFileSync(`src/locales/${locale}.json`, 'utf8'))
    await page.locator('.tool-stick').press('ArrowRight')
    const graph = page.getByRole('figure', { name: dictionary['lab.chart'] })
    await graph.waitFor()
    await page.evaluate(() => document.fonts.ready)
    const snapshot = await graph.ariaSnapshot()
    for (const label of ['Hint', 'Normalized', 'Max', 'Min', 'Samples'])
      assert.ok(snapshot.includes(dictionary[`lab.chart${label}`]), locale)
    assert.ok(await graph.evaluate((el) => el.scrollWidth <= el.clientWidth), locale)
    assert.doesNotMatch(await graph.innerText(), /px|lab\.chart/)
    await page.close()
  }
})

test('the elapsed axis uses the event clock even when old samples leave the window', async (t) => {
  const page = await lab(t, 'knob')
  await page.locator('.tool-knob').focus()
  for (let i = 0; i < 481; i++) await page.keyboard.press(i % 2 ? 'ArrowLeft' : 'ArrowRight')
  const axis = page.locator('.motion-chart .trace-axis')
  await page.waitForFunction(
    () => !document.querySelector('.trace-axis')?.textContent.startsWith('+0 ms'),
  )
  const times = (await axis.innerText()).match(/\+[\d.,]+ ms/g)
  assert.equal(times?.length, 2)
  assert.ok(parseFloat(times[1].replaceAll(',', '')) > parseFloat(times[0].replaceAll(',', '')))
  await page.getByText('Data points', { exact: true }).press('Enter')
  const records = page.locator('.motion-chart details li')
  await records.first().waitFor()
  assert.ok((await records.count()) > 100)
  assert.match(await records.first().innerText(), /angle 190\s*° · progress 70\s*%/)
  assert.ok((await records.last().innerText()).includes(times[0]))
  await page.keyboard.press('Tab')
  assert.equal(await page.locator('.motion-chart details ol:focus').count(), 1)
  await page.keyboard.press('End')
  await records.last().waitFor({ state: 'attached' })
  await page.waitForFunction(() => document.querySelector('.motion-chart details ol').scrollTop > 0)
  await page.locator('[data-action=reset-demo]').click()
  assert.equal(await page.locator('.motion-chart').count(), 0)
})

test('the two preview keys retain separate applied curves in a narrow viewport', async (t) => {
  const page = await lab(t, 'preview', {
    width: 320,
    locale: 'zh-CN',
    query: '?compareKeys=true&flushOnRelease=true&debounce=250&latency=20',
  })
  await page.locator('.tool-thumb').press('ArrowRight')
  const graph = page.locator('.motion-chart')
  for (const key of ['A', 'B']) {
    await graph.getByText(key + '.applied.value', { exact: true }).waitFor()
    assert.match(await graph.innerText(), new RegExp(key + '\\.applied\\.value\\s+221\\s*°'))
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
})
