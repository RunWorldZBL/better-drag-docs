import assert from 'node:assert/strict'

// Deliberately unusual identifiers make privacy leaks in the downloaded report observable.
export async function checkContacts({ page, stage, task, report, latest }) {
  const fire = (type, id, x, pointerType = 'touch') =>
    stage.dispatchEvent(type, {
      pointerId: id,
      pointerType,
      clientX: x,
      clientY: 20,
      bubbles: true,
    })
  const first = 7841241
  const next = 7841242
  async function startPair() {
    await fire('pointerdown', first, 10)
    await fire('pointermove', first, 20)
    await fire('pointerdown', next, 60)
  }
  await page.reload()
  await task.selectOption('takeover')
  await startPair()
  await stage.press('ArrowRight')
  await fire('pointermove', next, 100)
  await fire('pointerup', next, 100)
  await fire('pointerup', first, 20)
  const markdown = await report()
  const [, touch, key] = markdown.split(/^## \d+ · /m)
  assert.match(touch, /touch · cancel · "takeover"[\s\S]*双指 start.*end.*2×/)
  assert.match(key, /keyboard · settled/)
  assert.doesNotMatch(key, /双指 start|第二指已加入/)
  assert.doesNotMatch(markdown, /7841241|7841242|pointerId/)
  assert.doesNotMatch(await latest(), /双指 start/)

  // Before activation the recognizer won't emit cancel or end.
  await startPair()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  assert.match(await latest(), /双指未激活 · blur/)
  await startPair()
  await fire('pointercancel', next, 60)
  assert.match(await latest(), /双指未激活 · pointercancel/)
  await startPair()
  await fire('pointerup', next, 60)
  await fire('pointerup', first, 20)
  assert.match(await latest(), /双指未激活 · pointerup/)
  await startPair()
  await fire('pointermove', next, 100)
  await fire('pointercancel', first, 20)
  assert.match(await latest(), /双指 start.*cancel.*pointercancel/)
  assert.doesNotMatch(await latest(), /未激活/)

  await task.selectOption('cancel')
  await fire('pointerdown', first, 10)
  await fire('pointerdown', next, 60)
  assert.match(await latest(), /cancel · "second-pointer"[\s\S]*第二指已加入.*pending/)
  await task.selectOption('ignore')
  await fire('pointerdown', first, 10, 'mouse')
  await fire('pointermove', first, 20, 'mouse')
  await fire('pointerdown', next, 60)
  await fire('pointerup', first, 20, 'mouse')
  assert.doesNotMatch(await latest(), /第二指已加入/)
  await fire('pointerdown', first, 10)
  await fire('pointermove', first, 20)
  await fire('pointerdown', first, 60)
  await fire('pointerup', first, 20)
  assert.doesNotMatch(await latest(), /第二指已加入/)
}
