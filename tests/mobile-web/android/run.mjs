import assert from 'node:assert/strict'
import { open } from './webview.mjs'

await open(async (webview) => {
  await freeDrag(webview)
  await board(webview)
  await transform(webview)
})

async function freeDrag({ visit, read, swipe, screenshot }) {
  await visit('free', '.motion-handle')
  const grip = () =>
    read(() => {
      const { x, y, width, height } = document
        .querySelector('.motion-handle')
        .getBoundingClientRect()
      return {
        x: x + width / 2,
        y: y + height / 2,
        text: document.querySelector('.motion-xy').value,
        scrollY,
      }
    })
  screenshot('free-before')
  const start = await grip()
  assert.match(start.text, /X 0\s+Y 0/)
  await swipe(start, { x: start.x + 64, y: start.y + 32 })
  const end = await grip()
  screenshot('free-after')
  console.log('Free', start, end)
  assert.equal(end.scrollY, start.scrollY)
  assert.ok(Math.abs(end.x - start.x - 64) < 2 && Math.abs(end.y - start.y - 32) < 2)
  assert.match(end.text, /X 64\s+Y 32/)

  await swipe({ x: start.x / 2, y: start.y }, { x: start.x / 2, y: start.y - 154 })
  const scrolled = await grip()
  console.log('Page scroll', scrolled.scrollY)
  assert.ok(scrolled.scrollY > 80)
  assert.equal(scrolled.text, end.text)
}

async function board({ visit, read, swipe, tap, center, screenshot }) {
  async function checkHint(expectGrips) {
    const { grips, hint } = await read(() => {
      const visible = (el) =>
        el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible'
      const text = document.querySelector('.bd-sort-scroll-tip')
      return {
        grips: Array.from(document.querySelectorAll('.bd-sort-board-grip')).filter(visible).length,
        hint: visible(text) ? text.textContent.trim() : '',
      }
    })
    console.log('Grips', grips, 'Hint', hint)
    assert.equal(grips > 0, expectGrips)
    if (expectGrips) assert.match(hint, /Swipe.*scroll.*Drag.*card/)
    else assert.equal(hint, '')
  }
  await visit('board', '.bd-sort-card')
  console.log(
    'Board CSS',
    await read(() => document.querySelector('link[rel=stylesheet]').getAttribute('href')),
  )
  await checkHint(false)
  const lists = () =>
    read(() =>
      Array.from(document.querySelectorAll('.bd-sort-list'), (list) =>
        Array.from(list.querySelectorAll('.bd-sort-title'), (t) => t.textContent),
      ),
    )
  const initial = await lists()
  assert.deepEqual(
    initial.map((list) => list.length),
    [4, 2],
  )
  const left = '.bd-sort-column:first-child '
  const right = '.bd-sort-column:last-child '
  for (const name of initial[1]) {
    await swipe(await center(`${right}.bd-sort-title`), await center(`${left}.bd-sort-title`))
    const [library, edition] = await lists()
    console.log('Move', name, library, edition)
    assert.ok(library.includes(name) && !edition.includes(name))
  }
  screenshot('board-overflow')
  await checkHint(true)
  const state = () =>
    read(() => ({ page: scrollY, list: document.querySelector('.bd-sort-list').scrollTop }))
  const filled = await lists()
  assert.equal(filled[0].length, 6)
  assert.deepEqual(filled[1], [])
  const beforeScroll = await state()
  const row = (n, part) => center(`${left}.bd-sort-card:nth-child(${n}) .bd-sort-${part}`)
  await swipe(await row(4, 'title'), await row(2, 'title'))
  const afterScroll = await state()
  console.log('Column scroll', beforeScroll, afterScroll)
  assert.ok(afterScroll.list > beforeScroll.list + 20)
  assert.equal(afterScroll.page, beforeScroll.page)
  assert.deepEqual(await lists(), filled, 'swiping a title must preserve both columns')
  screenshot('board-scroll')
  for (const i of [3, 4]) await tap(await row(i, 'check'))
  assert.equal(await read(() => document.querySelectorAll('.bd-sort-check:checked').length), 2)
  await swipe(await row(3, 'board-grip'), await center(`${right}.bd-sort-list`))
  screenshot('board-transfer')
  const final = await lists()
  console.log('Handle transfer', final)
  assert.deepEqual(final, [filled[0].filter((_, i) => i !== 2 && i !== 3), filled[0].slice(2, 4)])
  assert.equal(await read(() => document.querySelector('.bd-sort-status').textContent), 'Moved')

  await checkHint(false)
  await visit('board', '.bd-sort-card', '?gripOnly=true')
  await checkHint(true)
  assert.deepEqual(await lists(), initial)
  await swipe(await row(1, 'title'), await center(`${right}.bd-sort-title`))
  assert.deepEqual(await lists(), initial, 'fixed grips leave the title available for scrolling')
  await swipe(await row(1, 'board-grip'), await center(`${right}.bd-sort-title`))
  const [library, edition] = await lists()
  assert.deepEqual(library, initial[0].slice(1))
  assert.ok(edition.includes(initial[0][0]) && edition.length === 3)
  screenshot('board-fixed')
  await checkHint(true)
}

async function transform({ visit, read, center, pinch, screenshot }) {
  await visit('transform', '.bdx-print')
  const poster = () =>
    read(() => {
      const node = document.querySelector('.bdx-print')
      const matrix = new DOMMatrixReadOnly(getComputedStyle(node).transform)
      return {
        scale: Math.hypot(matrix.a, matrix.b),
        degrees: (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI,
        label: document.querySelector('.bdx-readout').value,
        zoom: visualViewport.scale,
      }
    })
  const original = await poster()
  assert.match(original.label, /100%\s*\/\s*0°/)
  await pinch(await center('.bdx-stage'))
  screenshot('transform')
  const result = await poster()
  console.log('Transform', original, result)
  assert.equal(result.zoom, original.zoom)
  assert.ok(Math.abs(result.scale - 1.7) < 0.02 && Math.abs(result.degrees - 28.07) < 1)
  assert.equal(
    result.label.replaceAll(' ', ''),
    `${Math.round(result.scale * 100)}%/${Math.round(result.degrees)}°`,
  )
}
