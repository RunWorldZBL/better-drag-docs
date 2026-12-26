import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { chromium } from 'playwright-core'
import { build } from 'vite'
import { catalog, decode, ids } from '../src/examples/catalog.ts'

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
)
try {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 304, height: 670 },
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(3000)
  await page.setContent(await readFile('tests/transform-demos/fixture.html', 'utf8'))
  const words = JSON.parse(await readFile('src/locales/en.json', 'utf8'))
  for (const module of new Set(ids.map((id) => catalog[id].module))) {
    const dir = `src/examples/${module}`
    const result = await build({
      configFile: false,
      logLevel: 'error',
      build: {
        write: false,
        lib: { entry: `${dir}/index.ts`, formats: ['iife'], name: `${module}Demo` },
      },
    })
    const chunk = (Array.isArray(result) ? result[0] : result).output.find(
      (c) => c.type === 'chunk',
    )
    await page.addScriptTag({ content: chunk.code })
    await page.addStyleTag({ content: await readFile(`${dir}/style.css`, 'utf8') })
    if (['sort', 'transform', 'studio'].includes(module))
      Object.assign(words, JSON.parse(await readFile(`${dir}/labels.json`, 'utf8')).en)
  }
  const mount = (id, query = '') =>
    page.evaluate(
      ({ id, module, settings, words }) => {
        window.dispose?.()
        window.events = []
        window.dispose = window[`${module}Demo`].mount(
          document.querySelector('main'),
          id,
          settings,
          {
            t: (key) => {
              if (!words[key]) throw Error(key)
              return words[key]
            },
            emit: (type, data) => window.events.push({ type, ...data }),
          },
        )
      },
      { id, module: catalog[id].module, settings: decode(id, query), words },
    )
  // Exercise the widest and most constrained settings before testing default behavior.
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' })
  const compact = []
  for (const id of ids) {
    const query = new URLSearchParams()
    for (const [key, control] of Object.entries(catalog[id].options)) {
      query.set(
        key,
        String(
          'max' in control
            ? control.max
            : 'choices' in control
              ? control.choices.at(-1)
              : !control.value,
        ),
      )
    }
    for (const setting of ['', query.toString()]) {
      await mount(id, setting)
      // The standalone demo must work without a symbol font, including in forced colors.
      assert.doesNotMatch(await page.locator('main').textContent(), /[⠿↶↷⌖✳−]/, id)
      if (id === 'recognizers') {
        // Check the shortcut at its real size after switching from touch to keyboard.
        await page.keyboard.press('Tab')
        assert.ok(await page.locator('.bdx-kbd').isVisible())
      }
      const metrics = await page.evaluate(() => {
        const frame = document.querySelector('main').firstElementChild
        const controls = [...frame.querySelectorAll('button, input:not([hidden]), [tabindex="0"]')]
        return {
          fits:
            frame.scrollWidth <= frame.clientWidth + 1 &&
            frame.getBoundingClientRect().right <= innerWidth,
          small: controls
            .filter((el) => {
              const box = el.getBoundingClientRect()
              return box.width < 44 || box.height < 44
            })
            .map((el) => el.className),
        }
      })
      if (!metrics.fits || metrics.small.length)
        compact.push([id, metrics.fits, ...new Set(metrics.small)])
    }
  }
  assert.deepEqual(compact, [])
  await mount('transform')
  for (const [label, angle] of [
    ['Rotate left', -15],
    ['Reset view', 0],
    ['Rotate right', 15],
  ]) {
    const button = page.getByRole('button', { name: label })
    assert.ok(await button.locator('svg[aria-hidden="true"]').isVisible(), label)
    await button.press('Enter')
    assert.equal(await page.evaluate(() => window.events.at(-1).rotation), angle)
  }
  await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'no-preference' })
  const targets = {
    nested: ['.tool-sheet', 'ArrowUp', 'panel'],
    multi: ['.tool-card', 'ArrowRight', 'change'],
    preview: ['.tool-thumb', 'ArrowRight', 'request'],
    knob: ['.tool-knob', 'ArrowRight', 'change'],
    joystick: ['.tool-stick', 'ArrowRight', 'change'],
    ring: ['.tool-ring', 'ArrowRight', 'change'],
    path: ['.tool-marker', 'ArrowRight', 'change'],
    transform: ['.bdx-stage', 'ArrowRight', 'pan'],
    resize: ['[data-edge=nw]', 'ArrowRight', 'resize'],
    group: ['.bdx-piece', 'ArrowRight', 'group'],
    split: ['.bdx-divider', 'ArrowRight', 'split'],
    recognizers: ['.bdx-stage', 'Space', 'tap'],
    board: ['.bd-sort-card', 'Space Control+ArrowRight Enter', 'drop'],
    grid: ['.bd-sort-tile', 'Space ArrowRight Enter', 'drop'],
    tree: ['.bd-sort-branch', 'Space End Enter', 'drop'],
    virtual: ['.bd-sort-grip', 'Space End Enter', 'drop'],
    drop: ['.bd-sort-stamp', 'Space Enter', 'drop'],
    files: ['.bd-sort-choose', 'Enter', 'files'],
    photo: ['.bd-studio-view', 'ArrowRight', 'preview'],
    timeline: ['.bd-studio-head', 'ArrowRight', 'seek'],
    orbit: ['.bd-studio-view', 'ArrowRight', 'rotate'],
  }
  // Keep file chooser interception active before either input, including a
  // keyboard press that can reach Chromium as soon as the listener is added.
  let choosers = 0
  page.on('filechooser', () => {
    choosers++
  })
  const choose = async (action) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), action()])
    await chooser.setFiles({
      name: 'example.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('local'),
    })
  }
  for (const id of ids) {
    await mount(id)
    const [selector, keys, expected] = targets[id] ?? ['.motion-handle', 'ArrowRight', 'change']
    const target = page.locator(selector).first()
    if (id === 'photo') await page.locator('[aria-busy=false]').waitFor()
    await page.evaluate(() => {
      window.events = []
    })
    for (let i = 0; i < 8 && !(await target.evaluate((el) => el === document.activeElement)); i++)
      await page.keyboard.press('Tab')
    assert.ok(
      await target.evaluate(
        (el) => el === document.activeElement && getComputedStyle(el).outlineStyle !== 'none',
      ),
      `${id} keyboard focus`,
    )
    if (id === 'files') await choose(() => page.keyboard.press(keys))
    else for (const key of keys.split(' ')) await page.keyboard.press(key)
    await page
      .waitForFunction((type) => window.events.some((e) => e.type === type), expected)
      .catch(async () => {
        throw Error(`${id} keyboard ${JSON.stringify(await page.evaluate(() => window.events))}`)
      })
    if (catalog[id].module === 'sort' && id !== 'files')
      assert.ok(
        await page.evaluate((selector) => document.activeElement.matches(selector), selector),
        `${id} retains focus after keyboard drop`,
      )
  }
  const cdp = await context.newCDPSession(page)
  const touch = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ id: id + 1, x, y })),
    })
  const center = async (locator) => {
    const { x, y, width, height } = await locator.boundingBox()
    return [x + width / 2, y + height / 2]
  }
  // Chromium can consume the next tap to stop a fling. Exercise the native
  // button before sending any synthetic drag on this page.
  for (const id of ['files', ...ids.filter((id) => id !== 'files')]) {
    await mount(id, id === 'orbit' ? '?inertia=false' : '')
    const [selector, , expected] = targets[id] ?? ['.motion-handle', '', 'change']
    const target = page.locator(selector).first()
    if (id === 'photo') await page.locator('[aria-busy=false]').waitFor()
    await page.evaluate(() => {
      window.events = []
    })
    const [x, y] = await center(target)
    const [endX, endY] =
      id === 'drop'
        ? await center(page.locator('.bd-sort-target').first())
        : id === 'board'
          ? await center(page.locator('.bd-sort-list').last().locator(selector).first())
          : id === 'tree'
            ? await center(page.locator(selector).last())
            : id === 'grid'
              ? await center(page.locator(selector).nth(1))
              : [
                  x + (id === 'virtual' ? 0 : 42),
                  y + (id === 'nested' ? -120 : id === 'virtual' ? 90 : 8),
                ]
    if (id === 'files') await choose(() => target.tap())
    else {
      await touch('touchStart', [x, y])
      if (id !== 'recognizers')
        for (let n = 1; n <= 4; n++)
          await touch('touchMove', [x + ((endX - x) * n) / 4, y + ((endY - y) * n) / 4])
      await touch('touchEnd')
    }
    const result = id === 'transform' ? 'transform.end' : expected
    await page
      .waitForFunction((type) => window.events.some((e) => e.type === type), result)
      .catch(async () => {
        throw Error(`${id} touch ${JSON.stringify(await page.evaluate(() => window.events))}`)
      })
  }
  assert.equal(choosers, 2, 'one file chooser each for Enter and touch')
  for (const dark of [false, true]) {
    await page.evaluate((value) => document.body.classList.toggle('dark', value), dark)
    for (const [id, query] of [
      ...ids.map((id) => [id, '']),
      ['multi', '?secondPointer=takeover'],
    ]) {
      await mount(id, query)
      const { violations } = await new AxeBuilder({ page }).include('main').analyze()
      for (const v of violations)
        errors.push([id, query, dark, v.id, v.nodes[0].target, v.nodes[0].failureSummary])
    }
  }
  assert.deepEqual(errors, [])
  console.log(ids.length, 'demos passed', browser.version())
} finally {
  await browser.close()
}
