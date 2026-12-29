import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { build } from 'vite'
import snippets from '../src/content/guide/snippets.json' with { type: 'json' }
import { withExamples } from './test-reference-shared.mjs'

async function bundle(dir, modules) {
  const entry = join(dir, 'run.ts')
  writeFileSync(join(dir, 'chain.ts'), snippets.chain.source)
  writeFileSync(join(dir, 'rules.ts'), snippets.rules.source)
  const imports = modules.map(({ file }, i) => `import * as m${i} from './${file}'`)
  const exports = modules.map(({ id }, i) => `'${id}': m${i}`)
  writeFileSync(
    entry,
    `${imports.join('\n')}
    export const samples = { ${exports.join(',\n')} }
    export { connect } from './chain.ts'
    export { choose } from './rules.ts'
    export { drag } from 'better-drag/web'
    export { gestures } from 'better-drag/gestures'
    export { sortable, draggable, dropZone, fileDrop } from 'better-drag/dnd'
    export { Draggable } from 'better-drag/react'
    export { createElement } from 'react'
    export { createRoot } from 'react-dom/client'
    export { createApp } from 'vue'
    export { flushSync } from 'react-dom'
  `,
  )
  const result = await build({
    configFile: false,
    logLevel: 'error',
    resolve: { dedupe: ['react', 'react-dom', 'vue'] },
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
      write: false,
      target: 'es2022',
      lib: { entry, formats: ['iife'], name: 'reference' },
    },
  })
  const chunks = (Array.isArray(result) ? result[0] : result).output.filter(
    (item) => item.type === 'chunk',
  )
  assert.equal(chunks.length, 1)
  return chunks[0].code
}

// Run in the page. The harness only supplies the consumer's DOM and surrounding
// public API calls. The snippet, callbacks and component code come from the docs.
function mount({ id, group }) {
  const api = window.reference
  const sample = api.samples[id]
  const name = id.split('.')[0]
  const main = document.querySelector('main')
  main.innerHTML =
    '<div class="list"><div class="card grip" data-index="0" data-row="0">A</div><div class="card" data-index="1" data-row="1">B</div></div><div class="tray"></div>'
  const list = main.firstElementChild
  const card = list.firstElementChild
  const tray = main.lastElementChild
  const cleanup = []
  const use = (handle) => {
    if (typeof handle === 'function') cleanup.push(handle)
    else cleanup.push(() => handle.destroy())
    return handle
  }
  let target = card
  let input
  let handle
  if (group === 'react') {
    const root = api.createRoot(tray)
    const tile = sample.Tile
      ? api.createElement(sample.Tile)
      : api.createElement(api.Draggable, sample.props, 'Tile')
    api.flushSync(() => root.render(tile))
    target = tray.firstElementChild
    cleanup.push(() => root.unmount())
    input = id === 'DraggableProps.options' ? 'ArrowDown' : 'ArrowRight'
  } else if (group === 'vue') {
    const app = api.createApp(sample.Tile)
    app.mount(tray)
    target = tray.firstElementChild
    cleanup.push(() => app.unmount())
    input = 'ArrowRight'
  } else if (group === 'web') {
    if (sample.bind) handle = use(sample.bind(name === 'DragGroup' ? list : card))
    else if (sample.watch) use(sample.watch(list))
    else {
      let options = sample.options
      if (name === 'DragPlugin') options = { plugins: [sample.plugin] }
      if (name === 'KeyboardOptions') options = { keyboard: sample.keys ?? sample.options }
      if (name === 'DragMode') options = { mode: sample.mode }
      if (id === 'WebDragOptions.mode') options = sample.configure(card)
      if (name === 'HandoffOptions' || id === 'WebDragOptions.handoff') {
        const receiver = use(api.drag(tray))
        const configured = sample.configure(receiver)
        options = name === 'HandoffOptions' ? { bounds: 'parent', handoff: configured } : configured
      }
      if (!options) throw new Error('Missing Web options')
      use(api.drag(card, options))
    }
    input = 'ArrowRight'
  } else if (group === 'gestures') {
    if (sample.bind) handle = use(sample.bind(card))
    else use(api.gestures(card, sample.gestures ?? sample.options))
    input = 'pointer'
  } else if (name === 'FileDropOptions' || name === 'fileDrop') {
    if (sample.bind) use(sample.bind(tray))
    else use(api.fileDrop(tray, sample.receiver ?? sample.options))
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(new File([], 'a.png', { type: 'image/png' }))
    dataTransfer.items.add(new File([], 'b.txt', { type: 'text/plain' }))
    for (const type of ['dragenter', 'drop']) {
      const accepted = !tray.dispatchEvent(
        new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }),
      )
      if (accepted === Boolean(sample.options?.disabled))
        throw new Error('File drop acceptance mismatch')
    }
    input = 'files'
  } else if (name === 'DropReason') {
    use(
      api.sortable(list, {
        onCancel: ({ reason }) => {
          list.dataset.cancel = reason
        },
      }),
    )
    input = 'stale'
  } else if (name === 'draggable' || name === 'dropZone') {
    // Combine the two published modules without supplying a group on either side.
    use(api.samples.draggable.bind(card))
    use(api.samples.dropZone.bind(tray))
    input = name === 'draggable' ? 'pointerDrop' : 'keyboardDrop'
  } else if (name === 'DraggableOptions' || name === 'ZoneOptions') {
    const source = sample.source ?? sample.options ?? {}
    if (name === 'ZoneOptions') {
      const options = sample.zone ?? sample.options ?? {}
      use(
        api.draggable(card, {
          ...(options.group ? { group: options.group } : {}),
          onEnd: (drop) => {
            drop.to.dataset.received = String(drop.items.length)
          },
          onCancel: (info) => {
            tray.dataset.received = info.reason
          },
        }),
      )
      use(api.dropZone(tray, options))
    } else {
      use(api.draggable(card, source))
      use(
        api.dropZone(tray, {
          ...(source.group ? { group: source.group } : {}),
          onDrop: (drop) => {
            tray.dataset.received = String(drop.items.length)
          },
        }),
      )
    }
    input =
      source.disabled && name === 'DraggableOptions'
        ? 'disabled'
        : id.endsWith('.onCancel')
          ? 'cancel'
          : 'drop'
  } else {
    const options = sample.windowed
      ? { mode: 'controlled', virtual: sample.windowed }
      : sample.options
    use(sample.bind ? sample.bind(list) : api.sortable(list, options))
    input = ['Binding.disable', 'Binding.update'].includes(id)
      ? 'disabled'
      : name === 'CancelInfo'
        ? 'cancel'
        : 'sort'
  }
  if (!target) throw new Error('No mounted target')
  target.focus()
  if (!['disabled', 'files', 'pointer'].includes(input) && document.activeElement !== target)
    throw new Error('Target cannot receive keyboard input')
  window.exercise = { target, card, list, tray, handle, cleanup }
  return input
}

// Count live listeners in Chrome without replacing EventTarget methods. The React
// document-level delegation installed during warmup is part of the baseline.
async function listeners(client) {
  const { result } = await client.send('Runtime.evaluate', {
    includeCommandLineAPI: true,
    returnByValue: true,
    expression: `[window,document].map(target =>
      Object.entries(getEventListeners(target)).map(([name,list])=>[name,list.length]).sort())`,
  })
  assert.ok(Array.isArray(result.value))
  return result.value
}

async function interact(page, client, id, input) {
  if (input.startsWith('Arrow')) {
    if (id.startsWith('HandoffOptions') || id === 'WebDragOptions.handoff') {
      // At the top boundary the card cannot consume the upward movement.
      await page.keyboard.press('ArrowUp')
      if (id === 'HandoffOptions.mode') {
        assert.equal(await page.evaluate(() => window.exercise.tray.style.translate), '', id)
        await page.keyboard.press('ArrowUp')
      }
      assert.ok(await page.evaluate(() => window.exercise.tray.style.translate), id)
    }
    if (id === 'WebDragOptions.mapInput') {
      const rect = await page.locator('.card').first().boundingBox()
      await page.mouse.move(rect.x + 8, rect.y + 8)
      await page.mouse.down()
      await page.mouse.move(rect.x + 48, rect.y + 8)
      await page.mouse.up()
      assert.equal(await page.evaluate(() => window.exercise.card.style.translate), '20px', id)
    }
    if (id === 'WebDragOptions.onTakeover' || id === 'WebDragOptions.secondPointer') {
      const finger = { id: 1, x: 36, y: 24 }
      const second = { id: 2, x: 88, y: 24 }
      const send = (type, touchPoints) =>
        client.send('Input.dispatchTouchEvent', { type, touchPoints })
      const callback = id.endsWith('onTakeover')
        ? page.waitForEvent('console', (message) => message.type() === 'log')
        : null
      await send('touchStart', [finger])
      await send('touchStart', [finger, second])
      await send('touchEnd', [])
      if (callback) assert.equal((await callback).args().length, 3, id)
    }
    await page.keyboard.press(id === 'KeyboardOptions.accelerated' ? 'Shift+ArrowRight' : input)
    const shifted = await page.evaluate(() => Boolean(window.exercise.target.style.translate))
    assert.equal(shifted, id !== 'DragMode', id)
    if (id === 'KeyboardOptions.accelerated')
      assert.equal(await page.evaluate(() => window.exercise.target.style.translate), '24px', id)
    if (id === 'vue-useDrag') {
      await page.locator('.tray > div').dblclick()
      assert.equal(await page.evaluate(() => window.exercise.target.style.translate), '', id)
    }
    if (id === 'DragOptionsSource') {
      assert.equal(await page.evaluate(() => window.exercise.target.style.translate), '10px', id)
      await page.locator('.tray > div').dblclick()
      await page.keyboard.press('ArrowRight')
      assert.equal(await page.evaluate(() => window.exercise.target.style.translate), '30px', id)
    }
    if (id === 'DragBinding.current') {
      await page.getByRole('button', { name: 'Reset' }).click()
      assert.equal(await page.evaluate(() => window.exercise.target.style.translate), '', id)
    }
  } else if (input === 'pointerDrop' || input === 'keyboardDrop') {
    if (input === 'pointerDrop') {
      await page.locator('.card').first().dragTo(page.locator('.tray'))
    } else {
      await page.keyboard.press('Space')
      await page.keyboard.press('Enter')
    }
    assert.equal(await page.locator('.tray').textContent(), 'A', id)
    assert.equal(await page.locator('.list').textContent(), 'B', id)
  } else if (['sort', 'drop', 'cancel', 'stale'].includes(input)) {
    if (id === 'DraggableOptions' || id === 'DraggableOptions.preview') {
      const card = page.locator('.list .card').first()
      await card.evaluate((el) => {
        el.id = 'card'
        el.setAttribute('name', 'card')
        el.innerHTML = '<span id="label" name="label">A</span>'
      })
      const rect = await page.locator('.card').first().boundingBox()
      await page.mouse.move(rect.x + 8, rect.y + 8)
      await page.mouse.down()
      await page.mouse.move(rect.x + 8, rect.y + 140)
      const preview = page.locator('body > [inert]')
      assert.equal(await preview.textContent(), 'A', id)
      if (id === 'DraggableOptions') {
        assert.equal(await preview.locator('span').textContent(), 'A', id)
        assert.equal(await preview.evaluate((el) => el.matches('[id], [name]')), false, id)
        assert.equal(await preview.locator('[id], [name]').count(), 0, id)
        assert.equal(await page.locator('#card[name=card] > #label[name=label]').count(), 1, id)
      }
      await page.mouse.up()
    }
    await page.keyboard.press('Space')
    await page.keyboard.press('End')
    if (input === 'stale')
      await page.evaluate(() => window.exercise.list.append(document.createElement('div')))
    await page.keyboard.press(input === 'cancel' ? 'Escape' : 'Enter')
    if (input === 'stale') {
      const matches = await page.evaluate(
        () => window.exercise.list.dataset.cancel === window.reference.samples.DropReason.reason,
      )
      assert.equal(matches, true, id)
    }
    if (input === 'drop')
      assert.equal(
        await page.locator('.tray').getAttribute('data-received'),
        id === 'ZoneOptions.disabled' ? 'outside' : '1',
        id,
      )
    if (input === 'sort' || input === 'cancel') {
      const controlled =
        id.startsWith('VirtualList') ||
        ['SortableOptions.mode', 'SortableOptions.virtual'].includes(id)
      const expected =
        input === 'cancel' || controlled ? 'AB' : id === 'SortableOptions.clone' ? 'ABA' : 'BA'
      assert.equal(await page.locator('.list').textContent(), expected, id)
    }
  } else if (input === 'pointer') {
    const rect = await page.locator('.card').first().boundingBox()
    await page.mouse.move(rect.x + 8, rect.y + 8)
    await page.mouse.down()
    await page.mouse.move(rect.x + 48, rect.y + 10)
    if (id === 'GestureBinding.cancel') await page.evaluate(() => window.exercise.handle.cancel())
    await page.mouse.up()
    // mouse.wheel resolves after dispatch is scheduled. Observe delivery before teardown.
    await page.evaluate(() => {
      window.exercise.card.addEventListener(
        'wheel',
        (event) => {
          window.exercise.wheelPrevented = event.defaultPrevented
        },
        { once: true },
      )
    })
    await page.mouse.wheel(0, 24)
    await page.waitForFunction(() => typeof window.exercise.wheelPrevented === 'boolean')
    const prevented = await page.evaluate(() => window.exercise.wheelPrevented)
    assert.equal(prevented, id === 'WebGestureOptions.preventWheel', id)
    if (id === 'WebGestureOptions.accept') await page.touchscreen.tap(rect.x + 8, rect.y + 8)
  } else if (input === 'disabled') {
    assert.equal(await page.evaluate(() => window.exercise.card.tabIndex), -1, id)
  } else assert.equal(input, 'files', id)
}

async function unmount(id) {
  const { target, card, list, tray, handle, cleanup } = window.exercise
  handle?.run?.()
  if (id === 'DragControls.reset' && card.style.translate)
    throw new Error('Reset did not restore origin')
  if (id === 'DragControls.moveBy' && card.style.translate !== '18px')
    throw new Error('Unexpected relative movement')
  if (id === 'DragControls.moveTo' && card.style.translate !== '80px 24px')
    throw new Error('Unexpected absolute position')
  for (const release of cleanup.reverse()) release()
  const late = document.createElement('div')
  late.className = 'card'
  list.append(late)
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  for (const node of new Set([target, card, tray, ...list.children])) {
    if (node.style.touchAction || node.style.userSelect || node.hasAttribute('tabindex'))
      throw new Error(`Input overrides survived disposal: ${node.outerHTML}`)
    // In controlled mode the snippet itself writes the style and owns it.
    if (node.style.translate && id !== 'WebDragOptions.mode')
      throw new Error(`Translation survived disposal: ${node.outerHTML}`)
  }
  if (document.body.children.length !== 1 || document.querySelector('main').children.length !== 2)
    throw new Error('Leaked overlay or marker')
  document.querySelector('main').replaceChildren()
  delete window.exercise
}

async function checkNestedGuide(page) {
  await page.evaluate(() => {
    const panel = document.createElement('div')
    panel.style.marginTop = '250px'
    const list = document.createElement('div')
    list.textContent = 'Drag here'
    panel.append(list)
    document.querySelector('main').append(panel)
    window.disconnect = window.reference.connect(panel, list)
  })
  const panel = page.locator('main > div')
  const list = panel.locator('div')
  const { x, y } = await list.boundingBox()
  await page.mouse.move(x + 12, y + 5)
  await page.mouse.down()
  await page.mouse.move(x + 12, y - 195, { steps: 10 })
  await page.mouse.up()
  assert.equal(await panel.evaluate((el) => el.style.translate), '0px -160px', 'panel travel')
  assert.equal(await list.evaluate((el) => el.style.translate), '0px -40px', 'list overflow')
  await page.evaluate(() => {
    window.disconnect()
    delete window.disconnect
    document.querySelector('main').replaceChildren()
  })
}

async function checkGestureGuide(page) {
  await page.evaluate(() => {
    const surface = document.querySelector('main')
    surface.textContent = 'Hold here'
    window.gesture = window.reference.choose(surface)
  })
  const { x, y } = await page.locator('main').boundingBox()
  for (const [distance, winner] of [
    [7, 'longPress'],
    [8, 'pan'],
  ]) {
    await page.mouse.move(x + 5, y + 5)
    const started = page.waitForEvent('console', (message) => message.text().endsWith(' start'))
    await page.mouse.down()
    await page.mouse.move(x + 5 + distance, y + 5)
    assert.equal((await started).text(), `${winner} start`)
    await page.mouse.up()
  }
  await page.evaluate(() => {
    window.gesture.destroy()
    delete window.gesture
    document.querySelector('main').replaceChildren()
  })
}

async function verify(dir, modules) {
  const code = await bundle(dir, modules)
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  )
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce', hasTouch: true })
    page.setDefaultTimeout(3000)
    const errors = []
    let current = 'import'
    page.on('pageerror', (error) => errors.push([current, error.message]))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push([current, message.text()])
    })
    await page.route('**/*', (route) => {
      errors.push([current, 'unexpected request'])
      return route.abort()
    })
    await page.setContent(
      '<!doctype html><style>.list,.tray{width:400px;height:120px}.card{width:100px;height:40px}</style><main></main>',
    )
    const client = await page.context().newCDPSession(page)
    // Warm Playwright's own event delegation before taking the import baseline.
    await page.addScriptTag({ content: 'void 0' })
    const beforeImport = await listeners(client)
    await page.addScriptTag({ content: code })
    assert.deepEqual(await listeners(client), beforeImport, 'Module imports added global listeners')
    const count = await page.evaluate(() => {
      const api = window.reference
      const root = api.createRoot(document.createElement('div'))
      root.unmount()
      return Object.keys(api.samples).length
    })
    assert.equal(count, modules.length)
    const baseline = await listeners(client)
    assert.ok(
      baseline[1].some(([event]) => event === 'selectionchange'),
      'Expected React document delegation',
    )
    const counts = {}
    current = 'nesting/handoff'
    await checkNestedGuide(page)
    current = 'gestures/arbitrate'
    await checkGestureGuide(page)
    assert.deepEqual(await listeners(client), baseline, 'Guide left global listeners')
    for (const { id, group } of modules) {
      current = id
      try {
        const input = await page.evaluate(mount, { id, group })
        await interact(page, client, id, input)
        await page.evaluate(unmount, id)
        assert.deepEqual(await listeners(client), baseline, 'Global listeners changed')
        assert.deepEqual(errors, [])
        counts[input] = (counts[input] ?? 0) + 1
      } catch (error) {
        throw new Error(`Reference example failed: ${id}`, { cause: error })
      }
    }
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)))
    assert.deepEqual(errors, [])
    console.log(
      `${modules.length} Web API modules exercised serially in Chrome, including ${modules.filter((m) => m.group === 'react').length} React and ${modules.filter((m) => m.group === 'vue').length} Vue mounts.`,
      counts,
    )
  } finally {
    await browser.close()
  }
}

await withExamples(
  [
    'better-drag/web',
    'better-drag/react',
    'better-drag/vue',
    'better-drag/gestures',
    'better-drag/dnd',
  ],
  verify,
)
