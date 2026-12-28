import assert from 'node:assert/strict'
import { chromium, type Locator } from 'playwright-core'
import { createServer } from 'vite'

async function center(node: Locator) {
  const box = await node.boundingBox()
  assert.ok(box)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.goto(new URL('/', server.resolvedUrls?.local[0]).href)
  await page.locator('.flower[aria-busy=false]').waitFor()
  await page.evaluate(() => document.fonts.ready)
  const grip = page.locator('[data-shape=grip]')
  const disc = page.locator('[data-shape=disc]')
  await page.waitForFunction(
    (initial) => {
      const rect = document.querySelector('[data-shape=grip]')?.getBoundingClientRect()
      return rect && Math.abs(rect.y + rect.height / 2 - initial) > 0.4
    },
    (await center(grip)).y,
    { timeout: 3000 },
  )
  const start = await center(grip)
  const other = await center(disc)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x - 100, start.y + 30, { steps: 6 })
  const held = await center(grip)
  await page.waitForTimeout(340)
  assert.ok((await center(disc)).x < other.x - 5, 'the orange disc follows the grip')
  assert.deepEqual(await center(grip), held, 'the held grip stays under the pointer')
  assert.match(await page.locator('.hero-readout output').innerText(), /X -100\s+Y 30/)
  await page.mouse.up()
  await page.waitForTimeout(800)
  assert.ok(Math.abs((await center(disc)).x - other.x) < 1, 'the disc springs back')

  await page.locator('[data-reset=hero]').click()
  const origin = await center(grip)
  await page.mouse.move(origin.x, origin.y)
  await page.mouse.down()
  await page.mouse.move(other.x - 64, other.y + 33, { steps: 7 })
  await page.waitForTimeout(320)
  assert.ok(
    (await center(disc)).x > other.x + 21,
    'a close pass locally pushes the disc farther than the tether alone',
  )
  await page.mouse.up()
  await page.locator('[data-reset=hero]').click()
  const heading = page.getByRole('heading', { name: 'Better Drag', exact: true })
  assert.equal(await heading.innerText(), 'Better Drag')
  const title = await heading.boundingBox()
  assert.ok(title)
  const at = (ratio: number) =>
    page.evaluateHandle(({ x, y }) => document.elementFromPoint(x, y), {
      x: title.x + ratio * title.width,
      y: title.y + title.height / 2,
    })
  const first = (await at(0.06)).asElement()
  const second = (await at(0.17)).asElement()
  assert.ok(first && second)
  const initial = await first.boundingBox()
  const neighbor = await second.boundingBox()
  assert.ok(initial && neighbor)
  const x = initial.x + initial.width / 2
  const y = initial.y + initial.height / 2
  await page.mouse.move(x, y)
  await page.waitForTimeout(140)
  const hover = await first.boundingBox()
  assert.ok(hover && hover.y < initial.y - 2, 'the pointer lifts a letter')
  await page.mouse.down()
  const grabbed = await first.boundingBox()
  await page.mouse.move(x + 12, y + 40, { steps: 5 })
  await page.waitForTimeout(160)
  const moved = await first.boundingBox()
  const pulled = await second.boundingBox()
  assert.ok(
    grabbed && moved && Math.abs(moved.y - grabbed.y - 40) < 1,
    'drag the raised letter without a jump',
  )
  assert.ok(
    pulled && pulled.y > neighbor.y + 4 && pulled.y < moved.y,
    'the next letter follows less',
  )
  await page.mouse.up()
  await page.mouse.move(0, 0)
  await page.waitForTimeout(850)
  assert.deepEqual(await first.boundingBox(), initial, 'letter returns to its typeset position')
  assert.deepEqual(await heading.boundingBox(), title, 'letter movement never changes layout')
  await page.locator('.version-note').focus()
  await page.keyboard.press('Tab')
  const keys = heading.getByRole('button')
  assert.equal(await keys.count(), 1, 'one keyboard control for the whole title')
  assert.ok(await keys.evaluate((node) => node.matches(':focus-visible')))
  await page.keyboard.press('ArrowRight')
  await page.keyboard.down('ArrowDown')
  await page.waitForTimeout(300)
  const selected = await second.boundingBox()
  const nearby = await first.boundingBox()
  assert.ok(
    selected &&
      nearby &&
      selected.y > neighbor.y + 20 &&
      nearby.y > initial.y + 4 &&
      nearby.y < selected.y,
    'the keyboard pulls the selected letter and its neighbor',
  )
  await page.keyboard.up('ArrowDown')
  await page.waitForTimeout(520)
  assert.deepEqual(await second.boundingBox(), neighbor)
  await page.keyboard.press('Tab')
  assert.ok(await page.locator('.hero-actions .primary').evaluate((node) => node.matches(':focus')))
  await page.emulateMedia({ forcedColors: 'active' })
  await page.waitForTimeout(120)
  const forced = await center(grip)
  await page.mouse.move(x, y)
  await page.waitForTimeout(240)
  assert.deepEqual(await center(grip), forced, 'forced colors disable decoration')
  assert.equal(await heading.innerText(), 'Better Drag')
  await page.emulateMedia({ forcedColors: 'none' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(250)
  const mobile = await center(grip)
  await page.mouse.move(mobile.x, mobile.y)
  await page.mouse.down()
  const pressed = await center(grip)
  await page.waitForTimeout(450)
  assert.deepEqual(await center(grip), pressed, 'pressing a narrow-screen grip stops the drift')
  await page.mouse.up()
  await page.waitForTimeout(500)
  assert.notEqual((await center(grip)).y, pressed.y, 'releasing the grip resumes gentle drift')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(100)
  const still = await center(grip)
  await page.waitForTimeout(400)
  assert.deepEqual(await center(grip), still, 'reduced motion disables drift')
  await grip.press('ArrowLeft')
  assert.match(await page.locator('.hero-readout output').innerText(), /X -10/)
} finally {
  await browser.close()
  await server.close()
}
