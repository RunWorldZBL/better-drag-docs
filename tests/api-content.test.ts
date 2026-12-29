import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createDragSession } from 'better-drag/core'
import { createDevTools } from 'better-drag/devtools'
import { createGestures } from 'better-drag/gestures/model'
import languages from '../config/locales.json' with { type: 'json' }
import api from '../src/generated/api.json' with { type: 'json' }

type Note = { text: string[]; example: string; concise?: string; default?: string; range?: string }
const dir = new URL('../src/content/reference/', import.meta.url)
const files = readdirSync(dir)
  .filter((file) => file.endsWith('.json'))
  .map((file) => ({
    file,
    entries: JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as Record<string, Note>,
  }))
const notes = new Map(files.flatMap(({ entries }) => Object.entries(entries)))

test('each public symbol and own member has one ten-language entry in its module', () => {
  const expected = new Map<string, string>()
  for (const { name, entry, members } of api) {
    for (const key of [name, ...members.map((m) => `${name}.${m.name}`)]) {
      expected.set(key, `${entry.split('/')[1] ?? 'core'}.json`)
    }
  }
  const locales = Object.keys(languages.locales)
  assert.deepEqual(locales, ['en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR', 'ru'])
  for (const { file, entries } of files) {
    for (const [id, note] of Object.entries(entries)) {
      assert.equal(expected.get(id), file, id)
      assert.equal(note.text.length, locales.length, id)
      for (const [index, line] of note.text.entries()) {
        const label = `${id}/${locales[index]}`
        assert.ok(line.trim(), label)
        if (index) assert.notEqual(line, note.text[0], label)
        const script = [
          /\p{Script=Latin}/u,
          /\p{Script=Han}/u,
          /\p{Script=Han}/u,
          /[\p{Script=Katakana}\p{Script=Hiragana}]/u,
          /\p{Script=Hangul}/u,
          /\p{Script=Latin}/u,
          /\p{Script=Latin}/u,
          /\p{Script=Latin}/u,
          /\p{Script=Latin}/u,
          /\p{Script=Cyrillic}/u,
        ][index]
        assert.ok(script)
        assert.match(line, script, label)
      }
      assert.ok(note.example.trim(), id)
      expected.delete(id)
    }
  }
  assert.deepEqual([...expected.keys()], [])
})

test('every example is a complete module with the documented API, including its inline excerpt', () => {
  for (const { name, exportName, entry, members } of api) {
    for (const field of ['', ...members.map((member) => member.name)]) {
      const id = field ? `${name}.${field}` : name
      const note = notes.get(id)
      assert.ok(note, id)
      assert.ok(note.example.includes(`from '${entry}'`), id)
      assert.match(note.example, new RegExp(`\\b${exportName ?? name}\\b`), id)
      assert.doesNotMatch(note.example, /@ts-|\bany\b|\bas unknown\b/, id)
      if (field) {
        assert.ok(note.concise?.trim(), id)
        assert.doesNotMatch(note.concise ?? '', /\n|\{\s*$/, id)
        assert.match(note.concise ?? '', new RegExp(`\\b${field}\\b`), id)
        assert.ok(note.example.includes(note.concise ?? ''), id)
      }
    }
  }
})

test('configurable fields explain what happens when omitted and which values they admit', () => {
  for (const { name, members } of api) {
    if (!name.endsWith('Options') && !['GestureRule', 'DragPlugin', 'VirtualList'].includes(name))
      continue
    for (const member of members) {
      const id = `${name}.${member.name}`
      const note = notes.get(id)
      assert.ok(note?.range?.trim(), `${id} range`)
      if (member.optional) assert.ok(note?.default?.trim(), `${id} default`)
    }
  }
})

test('translated guidance keeps the identifiers needed to configure related options', () => {
  const interruption = ['down', 'moveTo', 'reset', 'onCancel']
  const related = {
    Axis: ['lock', 'dynamic'],
    'DragOptions.switchThreshold': ['dynamic'],
    'DragOptions.deadZone': ['threshold'],
    'DragOptions.velocity': ['100', '16'],
    'DragOptions.cancelBehavior': ['restore', 'keep', 'commit', 'cancel()', 'interruptible'],
    'DragOptions.onRelease': ['onSettled'],
    'DragEvent.direction': ['delta', 'none'],
    'GestureFrame.pairRotation': ['0°'],
    'GestureFrame.direction': ['wheel', 'delta', 'translation', 'flick', 'null'],
    'GestureRule.threshold': ['pinch', 'rotate', 'transform', 'tap', 'doubleTap', 'longPress'],
    'GestureRule.direction': ['pan', 'swipe', 'edge', 'pinch', 'rotate', 'transform', 'flick'],
    'GestureOptions.mode': ['simultaneous', 'race', 'exclusive', 'sequence'],
    'VirtualList.size': ['count'],
    'ZoneOptions.onDrop': ['false', 'Promise'],
    'DraggableOptions.preview': ['cloneNode(true)', 'id', 'name', 'inert', 'false'],
    'DraggableOptions.touchHandle': ['handle', 'CSS', 'touch-action', 'null'],
    'DraggableOptions.handle': ['touchHandle'],
    'PreviewQueue.flush': ['key'],
    'PreviewQueue.whenIdle': ['key'],
    'PreviewQueue.schedule': ['superseded', 'signal'],
    NativeDragOptions: ['useNativeDrag', 'createNativeDrag', 'reducedMotion'],
    'WebDragOptions.onTakeover': ['takeover'],
    'WebDragOptions.handoff': ['target', 'axis', 'mode', 'when'],
    'createDevTools.attach': ['idle', 'release', ...interruption, 'stop()', 'clear()', 'record()'],
    'createDevTools.plugin': [
      'install',
      'attach',
      'idle',
      'release',
      ...interruption,
      'stop()',
      'clear()',
      'record()',
    ],
    'createDevTools.record': ['idle', 'release', ...interruption, 'cancel()', 'settled'],
    'createDevTools.stop': ['truncated', 'replay', 'onCancel'],
    'InspectorSnapshot.truncated': ['limit', 'stop()', 'pause()', 'onCancel', 'replay'],
    'Recording.truncated': ['limit', 'stop()', 'pause()', 'onCancel', 'replay'],
    'DragSession.updateOptions': ['inertia'],
  }
  for (const [id, names] of Object.entries(related)) {
    const note = notes.get(id)
    assert.ok(note, id)
    for (const [i, text] of note.text.entries())
      for (const name of names) {
        assert.ok(text.includes(name), `${id}/${Object.keys(languages.locales)[i]} omits ${name}`)
      }
  }
})

test('each upgrade note identifies interruption callbacks and incomplete recordings', () => {
  const file = new URL('../src/content/versions.json', import.meta.url)
  const changes = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual(Object.keys(changes).sort(), Object.keys(languages.locales).sort())
  for (const locale of Object.keys(languages.locales)) {
    const words = changes[locale]
    for (const term of ['attach', 'idle', 'record()', 'release', 'onCancel', 'truncated']) {
      assert.ok(words.upgradeFromDev1.includes(term), `${locale} omits ${term}`)
    }
  }
})

async function runModule(id: string): Promise<Record<string, unknown>> {
  const note = notes.get(id)
  assert.ok(note, id)
  const { default: ts } = await import('typescript')
  const compiled = ts.transpileModule(note.example, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  })
  // A data URL has no package resolution base. Keep the original public imports.
  const source = compiled.outputText.replace(/from ['"]([^'"]+)['"]/g, (_, name: string) => {
    assert.match(name, /^better-drag\/(core|async|gestures\/model|dnd\/model|devtools)$/)
    return `from ${JSON.stringify(import.meta.resolve(name))}`
  })
  return import(`data:text/javascript,${encodeURIComponent(source)}`)
}

test('copying the preview recipe produces one superseded and one applied request', async () => {
  const example = await runModule('PreviewQueue.schedule')
  assert.deepEqual(example.statuses, ['superseded', 'applied'])
})

test('release precedes snapping and the committed point is only read after settling', async () => {
  const example = await runModule('DragOptions.onRelease')
  assert.deepEqual(example.history, [
    ['release', 17],
    ['settled', 20],
  ])
  assert.equal((await runModule('DragSession.tick')).needsFrame, true)
})

test('explicit cancellation honors commit during inertia and a new press keeps without saving', async () => {
  const { cancelled } = await runModule('DragOptions.cancelBehavior')
  assert.deepEqual(cancelled, [
    ['cancel', true],
    ['interrupted', false],
  ])
})

test('advancing the gesture clock recognizes a stationary hold at its deadline', async () => {
  assert.deepEqual((await runModule('GestureController.advance')).events, [
    ['longPress', 'start', 500],
  ])
})

test('the threshold recipe recognizes a hold below 8 pixels and a pan at 8 pixels', async () => {
  const { rules } = await runModule('GestureRule.threshold')
  assert.ok(Array.isArray(rules))
  for (const [distance, expected] of [
    [7, 'longPress'],
    [8, 'pan'],
  ] as const) {
    const started: string[] = []
    const gestures = createGestures({
      recognizers: rules,
      onGesture: (e) => {
        if (e.phase === 'start') started.push(e.name)
      },
    })
    gestures.input({ type: 'down', x: 0, y: 0, id: 1, time: 0, pointerType: 'mouse' })
    gestures.input({ type: 'move', x: distance, y: 0, id: 1, time: 100 })
    gestures.advance(500)
    assert.deepEqual(started, [expected])
    gestures.destroy()
  }
})

test('model examples preserve tree order and absolute virtual gaps', async () => {
  assert.deepEqual((await runModule('treeRange')).branch, [1, 2])
  assert.equal((await runModule('virtualIndex')).gap, 12)
  assert.deepEqual((await runModule('transfer.target')).reordered, ['b', 'c', 'a', 'd', 'e'])
})

test('the replay example reconstructs the recorded move', async () => {
  assert.deepEqual((await runModule('replay')).position, { x: 20, y: 0 })
})

test('the rejection example actually filters files and keeps both result paths available', async () => {
  const { options } = await runModule('FileDropOptions.onReject')
  assert.ok(options && typeof options === 'object')
  assert.ok('accept' in options && typeof options.accept === 'function')
  assert.equal(options.accept(new File([], 'portrait.png', { type: 'image/png' })), true)
  assert.equal(options.accept(new File([], 'notes.txt', { type: 'text/plain' })), false)
  assert.ok('onReject' in options && 'onFiles' in options)
})

test('the direction recipe shows Ctrl-wheel direction even without translation', async () => {
  const { readings } = await runModule('GestureFrame.direction')
  assert.deepEqual(readings, [
    { direction: 'up', delta: { x: 0, y: -40 }, translation: { x: 0, y: 0 } },
  ])
})

test('the default drag preview strips identifiers unlike a plain deep clone', () => {
  assert.equal(notes.get('DraggableOptions.preview')?.default, 'cloneNode(true) − id, name')
})

test('recording reserves detached names until the recording ends or restarts', () => {
  for (const reset of ['stop', 'clear', 'record'] as const) {
    const tools = createDevTools()
    const first = createDragSession()
    const second = createDragSession()
    const detach = tools.attach(first, 'tile')
    const plugin = tools.plugin('tile')
    assert.throws(() => tools.attach(second, ''))
    assert.throws(() => tools.plugin('').install({ session: second }))
    assert.throws(() => plugin.install({ session: second }))
    tools.record()
    detach()
    assert.throws(() => tools.attach(second, 'tile'))
    assert.throws(() => plugin.install({ session: second }))
    tools[reset]()
    plugin.install({ session: second })()
    tools.destroy()
  }
})

test('recording cannot start or add a target inside its release callback', () => {
  const session = createDragSession({ snap: 50 })
  const current = createDevTools()
  const other = createDevTools()
  current.attach(session)
  other.record()
  const attempts: string[] = []
  session.on('release', () => {
    attempts.push('release')
    assert.throws(() => current.record())
    assert.throws(() => other.attach(session))
    assert.throws(() => other.plugin('tile').install({ session }))
  })
  session.down({ x: 0, y: 0, time: 0 })
  session.up({ x: 32, y: 0, time: 20 })
  assert.deepEqual(attempts, ['release'])
  session.tick(4000)
  current.record()
  other.attach(session)
  assert.deepEqual(other.stop().initial.drag, { x: 50, y: 0 })
  current.destroy()
  other.destroy()
})

test('stop and detach flag unfinished input, including a paused drag, and retain the saved part', async () => {
  const { truncated, position } = await runModule('Recording.truncated')
  assert.equal(truncated, true)
  assert.deepEqual(position, { x: 18, y: 0 })
  assert.equal((await runModule('InspectorSnapshot.truncated')).incomplete, true)
})

test('a cancelled session is complete, but detaching or stopping mid-motion is not', () => {
  for (const finish of ['disable', 'destroy', 'detach', 'stop'] as const) {
    const tools = createDevTools()
    const session = createDragSession({ snap: 50 })
    const detach = tools.attach(session)
    tools.record()
    session.down({ x: 0, y: 0, time: 0 })
    session.up({ x: 30, y: 0, time: 10 })
    assert.equal(session.animating, true)
    if (finish === 'disable' || finish === 'destroy') session[finish]()
    if (finish === 'detach') detach()
    const trace = tools.stop()
    assert.equal(trace.truncated, finish === 'detach' || finish === 'stop', finish)
    assert.equal(tools.snapshot().truncated, trace.truncated)
    tools.destroy()
  }
})

test('only a command beyond the limit marks an otherwise complete recording as truncated', () => {
  const tools = createDevTools({ limit: 1 })
  const session = createDragSession()
  tools.attach(session)
  tools.record()
  session.moveBy({ x: 4, y: 0 })
  assert.equal(tools.snapshot().truncated, false)
  session.moveBy({ x: 4, y: 0 })
  assert.equal(tools.stop().truncated, true)
  tools.destroy()
})

test('interrupting motion delays recording until the command finishes', () => {
  for (const action of ['down', 'moveTo', 'reset'] as const) {
    const tools = createDevTools()
    const late = createDevTools()
    const phases: string[] = []
    const session = createDragSession({
      snap: 50,
      onCancel(event) {
        phases.push(event.phase)
        assert.throws(() => tools.record())
        assert.throws(() => late.attach(session))
        assert.throws(() => late.plugin('tile').install({ session }))
        assert.equal(tools.stop().truncated, true)
      },
    })
    tools.attach(session)
    tools.record()
    late.record()
    session.down({ x: 0, y: 0, time: 0 })
    session.up({ x: 32, y: 0, time: 20 })
    assert.equal(session.animating, true)
    if (action === 'down') {
      session.down({ x: 32, y: 0, time: 30 })
      session.up({ x: 60, y: 0, time: 40 })
      session.tick(4000)
    } else if (action === 'moveTo') session.moveTo({ x: 80, y: 0 })
    else session.reset()
    assert.deepEqual(phases, ['idle'], action)
    late.attach(session)
    assert.deepEqual(late.stop().initial.drag, session.position)
    tools.destroy()
    late.destroy()
  }
})

test('an explicit cancel or settled event allows a new recording immediately', () => {
  for (const finish of ['cancel', 'settled'] as const) {
    const tools = createDevTools()
    const session = createDragSession({ snap: 50 })
    tools.attach(session)
    session.on(finish, () => tools.record())
    session.down({ x: 0, y: 0, time: 0 })
    session.up({ x: 32, y: 0, time: 20 })
    if (finish === 'cancel') session.cancel()
    else session.tick(4000)
    assert.equal(tools.snapshot().recording, true)
    assert.deepEqual(tools.stop().initial.drag, session.position)
    tools.destroy()
  }
})
