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

// A recorded tap or keyboard session does not exercise a two-touch, overflow or interruption case.
export async function checkSpecificActions({ page, stage, task, report, latest }) {
  await page.reload()
  for (const choice of ['takeover', 'continuous', 'keep']) {
    await task.selectOption(choice)
    await stage.press('ArrowRight')
  }
  await page.getByText('专项待测', { exact: true }).click()
  const list = page.getByRole('list', { name: '专项待测' })
  const pending = async () => list.innerText()
  for (const label of ['双指接管', '连续交接', '取消后保留'])
    assert.ok((await pending()).includes(label))

  // A previous scripted event must neither qualify by itself nor disqualify later gestures.
  await stage.dispatchEvent('wheel', { deltaY: 3 })
  // Feed two contacts through the isolated browser's touch emulator.
  const cdp = await page.context().newCDPSession(page)
  await task.selectOption('takeover')
  await stage.scrollIntoViewIfNeeded()
  let box = await stage.boundingBox()
  const touch = (type, offsets) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: offsets.map((x, id) => ({ x: box.x + x, y: box.y + box.height / 2, id })),
    })
  await touch('touchStart', [30])
  await touch('touchMove', [45])
  await touch('touchStart', [45, 85])
  await touch('touchMove', [45, 105])
  await touch('touchCancel', [])
  assert.match(await latest(), /双指 start.*cancel.*pointercancel/)
  assert.match(await pending(), /双指接管/)
  await page.getByRole('button', { name: '回到中心' }).click()
  await stage.scrollIntoViewIfNeeded()
  box = await stage.boundingBox()
  await touch('touchStart', [30])
  await touch('touchMove', [45])
  await touch('touchStart', [45, 85])
  await touch('touchMove', [45, 105])
  await touch('touchEnd', [])
  assert.match(await latest(), /双指 start.*end/)
  assert.doesNotMatch(await pending(), /双指接管/)
  await task.selectOption('keep')
  await stage.scrollIntoViewIfNeeded()
  box = await stage.boundingBox()
  await touch('touchStart', [30])
  await touch('touchMove', [55])
  await touch('touchCancel', [])
  assert.doesNotMatch(await pending(), /取消后保留 · 手指拖动中取消/)
  assert.match(await pending(), /取消后保留 · 松手后惯性中取消/)
  const lift = async (distance) => {
    await stage.scrollIntoViewIfNeeded()
    const hit = await stage.boundingBox()
    const x = hit.x + hit.width / 2,
      y = hit.y + hit.height / 2
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y - distance }],
    })
    await touch('touchEnd', [])
  }
  await task.selectOption('discrete')
  await lift(130)
  assert.match(await pending(), /分段交接/)
  await lift(25)
  assert.doesNotMatch(await pending(), /分段交接/)
  await task.selectOption('continuous')
  await page.getByLabel('空原因').check()
  await lift(130)
  assert.match(await pending(), /连续交接/)
  await cdp.detach()

  // Synchronous synthetic input must keep each recipient's own summary.
  await stage.evaluate((el) => {
    for (const [type, y] of [
      ['pointerdown', 150],
      ['pointermove', 20],
      ['pointerup', 20],
      ['pointerdown', 20],
      ['pointerup', 20],
    ]) {
      el.dispatchEvent(
        new PointerEvent(type, { pointerType: 'touch', pointerId: 10, clientY: y, bubbles: true }),
      )
    }
  })
  const markdown = await report()
  assert.match(markdown, /连续交接\n\ntouch · settled[^#]*内容 40 px · settled · 提交 1/)
  assert.match(markdown, /专项待测[^#]*连续交接/)
  assert.match(markdown, /专项待测[^#]*取消后保留/)
  assert.doesNotMatch(markdown, /专项待测[^#]*双指接管/)
}
