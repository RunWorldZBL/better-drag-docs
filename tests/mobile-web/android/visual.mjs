import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { PNG } from 'pngjs'
import { open } from './webview.mjs'

const cases = [
  {
    locale: 'en',
    title: 'Pinch and rotate',
    buttons: ['Zoom out', 'Zoom in', 'Rotate left', 'Rotate right', 'Reset view'],
    hint: 'Drag to move. Pinch to zoom.',
    grip: 'Swipe a title to scroll. Drag the six dots to move a card.',
    card: 'Orbit',
  },
  {
    locale: 'zh-CN',
    title: '双指缩放与旋转',
    buttons: ['缩小', '放大', '向左旋转', '向右旋转', '还原视图'],
    hint: '单指拖动，双指缩放。',
    grip: '上下滑动标题可滚动列表，拖动六点手柄可移动卡片。',
    card: '轨道',
  },
]

const screenshots = mkdtempSync('.local/mobile-web-android/visual-')
console.log('Screenshots', screenshots)
await open(
  async ({ visit, read, center, tap, screenshot, platformFonts, physical }) => {
    async function checkText(selector, expected, family) {
      const rendered = await read((s) => {
        const node = document.querySelector(s)
        const { left, top, right, bottom, width, height } = node.getBoundingClientRect()
        const style = getComputedStyle(node)
        return {
          text: node.textContent.trim(),
          visible:
            style.visibility === 'visible' &&
            Number(style.opacity) > 0 &&
            width > 0 &&
            height > 0 &&
            left >= 0 &&
            top >= 0 &&
            right <= innerWidth &&
            bottom <= innerHeight,
        }
      }, selector)
      assert.ok(rendered.visible, selector)
      assert.equal(rendered.text, expected)
      const fonts = await platformFonts(selector)
      console.log(selector, rendered.text, fonts)
      assert.ok(
        fonts.some((font) => font.familyName === family),
        `Expected ${family} for ${selector}`,
      )
      assert.ok(
        fonts.every((font) => font.isCustomFont && font.glyphCount > 0),
        `Expected web fonts for ${selector}`,
      )
    }

    for (const { locale, title, buttons, hint, grip, card } of cases) {
      const body = locale === 'en' ? 'BD Sans' : 'BD SC'
      await visit('transform', '.bdx-tool', '', locale)
      assert.equal(await read(() => document.documentElement.lang), locale)
      await checkText('h1', title, locale === 'en' ? 'BD Display' : 'BD SC')
      await checkText('.bdx-touch', hint, body)
      await checkText('.bdx-readout', '100%   /   0°', 'BD Mono')
      assert.deepEqual(
        await read(() =>
          Array.from(document.querySelectorAll('.bdx-tool'), (node) =>
            node.getAttribute('aria-label'),
          ),
        ),
        buttons,
      )
      const controls = () => checkIcons(read, '.bdx-tool', 'path', 1, 5)
      await capture(read, () => screenshot(`${locale}-transform`), controls, physical)
      for (const [index, degrees] of [
        [2, -15],
        [4, 0],
        [3, 15],
        [4, 0],
      ]) {
        await tap(await center(`.bdx-tool[aria-label="${buttons[index]}"]`))
        const expected = `100%   /   ${degrees}°`
        let actual
        for (let i = 0; i < 20; i++) {
          actual = await read(() => document.querySelector('.bdx-readout').value)
          if (actual === expected) break
          await wait(100)
        }
        assert.equal(actual, expected, buttons[index])
      }

      await visit('board', '.bd-sort-card', '?gripOnly=true', locale)
      await checkText('.bd-sort-scroll-tip', grip, body)
      await checkText('.bd-sort-title', card, body)
      const handles = () => checkIcons(read, '.bd-sort-board-grip', 'circle', 6, 6)
      await capture(read, () => screenshot(`${locale}-board`), handles, physical)
    }
  },
  { screenshots },
)

async function checkIcons(read, selector, shape, count, expected) {
  const visible = await read(
    ([s, tag, n]) =>
      Array.from(document.querySelectorAll(s)).flatMap((node) => {
        const svg = node.querySelector('svg[aria-hidden=true]')
        if (!svg || node.textContent.trim() || svg.querySelectorAll(tag).length !== n) return []
        const { x, y, width, height } = svg.getBoundingClientRect()
        if (
          !width ||
          !height ||
          !node.contains(document.elementFromPoint(x + width / 2, y + height / 2))
        )
          return []
        return [{ x, y, width, height }]
      }),
    [selector, shape, count],
  )
  assert.equal(visible.length, expected, `Visible SVGs for ${selector}`)
  return visible
}

// Text can be opaque while the entire demo is fading in. Sample the stage
// and its SVGs across two polls before taking fresh hit-test coordinates.
function stageLayout() {
  const stage = document.querySelector('.lab-stage[aria-busy=false]')
  if (!stage) return null
  for (let node = stage; node; node = node.parentElement) {
    const style = getComputedStyle(node)
    if (style.visibility !== 'visible' || style.opacity !== '1') return null
    if (node.getAnimations().some((a) => a.pending || a.playState === 'running')) return null
  }
  const boxes = [stage, ...stage.querySelectorAll('svg')].map((node) =>
    node.getBoundingClientRect(),
  )
  if (!boxes[0].width || !boxes[0].height || document.fonts.status !== 'loaded') return null
  return JSON.stringify(boxes)
}

// A cold WebView can report loaded fonts and hit targets before the compositor
// presents its first frame. Require visible ink in each icon on the device.
async function capture(read, screenshot, getIcons, physical) {
  let previous
  for (let attempt = 0; attempt < 10; attempt++) {
    const layout = await read(stageLayout)
    if (!layout || layout !== previous) {
      previous = layout
      await wait(200)
      continue
    }
    const icons = await getIcons()
    const png = PNG.sync.read(screenshot())
    const painted = icons.every(({ x, y, width, height }) => {
      const [left, top] = physical({ x, y })
      const [right, bottom] = physical({ x: x + width, y: y + height })
      let min = 255,
        max = 0
      for (let row = top; row < bottom; row++) {
        for (let col = left; col < right; col++) {
          const value = png.data[(row * png.width + col) * 4 + 1]
          min = Math.min(min, value)
          max = Math.max(max, value)
        }
      }
      return max - min > 60
    })
    if (painted) return
    await wait(200)
  }
  assert.fail('Demo did not settle or device screenshot has blank icon regions')
}
