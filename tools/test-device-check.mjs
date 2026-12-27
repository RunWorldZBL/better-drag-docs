import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import './device-check.mjs'

const pin = JSON.parse(await readFile('vendor/artifact.json', 'utf8'))
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
)
try {
  const context = await browser.newContext({
    offline: true,
    hasTouch: true,
    viewport: { width: 304, height: 680 },
  })
  const page = await context.newPage()
  const failures = []
  page.on('pageerror', (e) => failures.push(e.message))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) failures.push('Network request')
  })
  page.setDefaultTimeout(3000)
  await page.goto(pathToFileURL('.artifacts/device-check/index.html').href)
  const stage = page.getByRole('button', { name: '拖动手柄' })
  const latest = () => page.getByRole('status').textContent()
  const report = async () => {
    const pending = page.waitForEvent('download')
    await page.getByRole('button', { name: '下载记录' }).click()
    return readFile(await (await pending).path(), 'utf8')
  }
  // Work offline with a keyboard. Explicit user feedback stays distinct from observed events.
  await stage.press('ArrowRight')
  const text = await report()
  for (const value of [
    pin.version,
    pin.revision,
    pin.sha256,
    'precise',
    'keyboard',
    '松手 (5, 0)',
    '停点 (5, 0)',
    '提交 1',
    '人工 · 未评价',
  ])
    assert.ok(text.includes(value), value)
  assert.doesNotMatch(text, /file:|https?:|userAgent|pointerId|通过/)
  const task = page.getByLabel('测试项')
  await page.getByLabel('人工感受').selectOption({ label: '符合预期' })
  await task.selectOption('default')
  const slide = async (distance) => {
    const box = await stage.boundingBox()
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + distance, y, { steps: 4 })
    await page.mouse.up()
  }
  await slide(2)
  await slide(4)
  await stage.tap()
  const threshold = await report()
  assert.match(threshold, /人工 · 符合预期/)
  assert.match(threshold, /mouse · tap[^#]*最大偏移 2 px[^#]*点击 1/)
  assert.match(threshold, /mouse · settled[^#]*最大偏移 4 px[^#]*点击 0/)
  assert.match(threshold, /帧间隔 [1-9]/)
  assert.match(threshold, /touch · tap/)
  await stage.evaluate((el) => {
    for (const [type, x, pressure] of [
      ['pointerdown', 0, 0.25],
      ['pointermove', 15, 0.75],
      ['pointerup', 15, 0],
    ]) {
      el.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 35,
          pointerType: 'pen',
          bubbles: true,
          clientX: x,
          pressure,
        }),
      )
    }
  })
  assert.match(await latest(), /pen · settled[^#]*压力 0–0.75[^#]*映射差异 0/)
  await task.selectOption('commit')
  await stage.focus()
  await page.keyboard.down('ArrowRight')
  await page.keyboard.press('Escape')
  await page.keyboard.up('ArrowRight')
  assert.match(await latest(), /cancel · "escape"[^#]*提交 1/)
  // One upward drag exceeds a 90 px panel limit by 40. Discrete handoff acts only on a new press.
  const lift = async (distance) => {
    const box = await stage.boundingBox()
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - distance)
    await page.mouse.up()
  }
  await task.selectOption('off')
  await lift(130)
  assert.match(await latest(), /面板 90 px · 内容 0 px/)
  await task.selectOption('discrete')
  await lift(130)
  await lift(25)
  assert.match(await report(), /分段交接[^#]*面板 90 px · 内容 0 px[^#]*#.*分段交接[^#]*内容 25 px/)
  await task.selectOption('continuous')
  await lift(130)
  assert.match(await latest(), /面板 90 px · 内容 40 px[^#]*提交 1/)
  await page.getByRole('button', { name: '回到中心' }).click()
  await page.getByLabel('空原因').check()
  await lift(130)
  assert.match(
    await latest(),
    /cancel · ""[^#]*停点 \(0, 0\) · 提交 0[^#]*内容 0 px · cancel · "" · 提交 0/,
  )
  await task.selectOption('keep')
  await stage.focus()
  await page.keyboard.down('ArrowRight')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.keyboard.up('ArrowRight')
  assert.match(await latest(), /cancel · "blur"[^#]*停点 \(10, 0\) · 提交 0/)
  const addFinger = async () => {
    await stage.evaluate((el) => {
      const fire = (type, id, x, y = 30) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            pointerType: 'touch',
            pointerId: id,
            bubbles: true,
            clientX: x,
            clientY: y,
          }),
        )
      fire('pointerdown', 1, 10)
      fire('pointermove', 1, 20)
      fire('pointerdown', 2, 60)
      fire('pointermove', 2, 90)
      fire('pointermove', 2, 100)
      fire('pointerup', 2, 100)
      fire('pointerup', 1, 20)
    })
  }
  await task.selectOption('ignore')
  await addFinger()
  assert.match(await latest(), /settled[^#]*第二指已加入/)
  await task.selectOption('cancel')
  await addFinger()
  assert.match(await latest(), /cancel · "second-pointer"[^#]*停点 \(0, 0\)/)
  await task.selectOption('takeover')
  await addFinger()
  assert.match(await latest(), /cancel · "takeover"[^#]*停点 \(10, 0\)[^#]*start.*end[^#]*2×/)
  await task.selectOption('default')
  await stage.dispatchEvent('wheel', { deltaY: 20, deltaMode: 0 })
  await stage.dispatchEvent('wheel', { deltaY: -10, deltaMode: 0, ctrlKey: true })
  assert.match(await report(), /Wheel 2 次 · 含 Ctrl 1 次/)
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
}
