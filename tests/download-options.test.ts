import assert from 'node:assert/strict'
import test from 'node:test'
import { ids } from '../src/examples/catalog.ts'
import { nativeSource } from '../src/export/native.ts'
import { compactMotion, formats, motionSource, optionsFor } from '../src/export/options.ts'

test('all demos have web projects, only compatible demos have native examples', () => {
  assert.equal(ids.length, 27)
  for (const id of ids) assert.deepEqual(formats(id).slice(0, 4), ['js', 'ts', 'react', 'vue'])
  assert.deepEqual(
    ids.filter((id) => formats(id).includes('native')),
    [
      'free',
      'inertia',
      'snap',
      'bounce',
      'axis',
      'controlled',
      'multi',
      'transform',
      'recognizers',
    ],
  )
  assert.throws(() => optionsFor('files', {}, 'native'))
  assert.throws(() => optionsFor('../bogus' as 'files', {}, 'js'))
})
test('only catalog values appear in source, including angle zero and explicit false', () => {
  const settings = optionsFor(
    'free',
    {
      bounded: false,
      axis: 'angle',
      angle: 0,
      sensitivity: 1.3,
      penThreshold: 5,
      foo: '</script>',
    },
    'ts',
  )
  assert.deepEqual(compactMotion(settings), { axis: 0, sensitivity: 1.3, threshold: { pen: 5 } })
  const unsafe = optionsFor(
    'controlled',
    { mode: '</script>', sensitivity: Infinity, deadZone: 123, snap: 'true<script>' },
    'ts',
  )
  assert.deepEqual(compactMotion(unsafe), { bounds: 'parent', mode: 'controlled' })
  assert.equal(Object.hasOwn(unsafe, 'foo'), false)
})
test('motion snippets use compact options, show controlled rendering and preserve physics', () => {
  assert.deepEqual(compactMotion(optionsFor('snap', { grid: 20 }, 'js')), {
    bounds: 'parent',
    keyboard: { step: 20, accelerated: 100 },
    snap: { grid: 20, threshold: 64 },
  })
  assert.deepEqual(
    compactMotion(optionsFor('bounce', { damping: 18, friction: 5, stiffness: 150 }, 'js')),
    { bounds: 'parent', inertia: { friction: 5 }, bounce: { stiffness: 150, damping: 18 } },
  )
  const free = motionSource(optionsFor('free', {}, 'js'), 'js')
  assert.match(free, /drag\(element,/)
  assert.doesNotMatch(free, /threshold|inertia|sensitivity|cancelBehavior|undefined/)
  assert.match(motionSource(optionsFor('controlled', {}, 'react'), 'react'), /onChange/)
  assert.match(motionSource(optionsFor('controlled', { mode: 'events' }, 'ts'), 'ts'), /onChange/)
})
test('native options use logical bounds, transform handoff and appropriate recognizers', () => {
  const make = (id: 'free' | 'multi' | 'transform' | 'recognizers', settings = {}) =>
    nativeSource(id, optionsFor(id, settings, 'native'), 'Test')
  assert.match(make('free'), /NativeDragView/)
  assert.doesNotMatch(make('free'), /parent/)
  assert.match(make('multi', { secondPointer: 'takeover' }), /secondPointer: "transform"/)
  assert.match(make('transform', { maxScale: 4.5 }), /4\.5/)
  assert.match(make('recognizers', { mode: 'race', delay: 750 }), /750/)
  assert.doesNotMatch(make('recognizers', { mode: 'sequence' }), /flick/)
})

test('copied React and native handles work without a symbol font', () => {
  const react = motionSource(optionsFor('free', {}, 'react'), 'react')
  const native = nativeSource('free', optionsFor('free', {}, 'native'), 'Drag')
  for (const source of [react, native]) assert.doesNotMatch(source, /✥/)
  assert.match(react, /<button[^>]*>.*Move grip.*<\/button>/)
})

test('a native project uses the PostScript name shared with its font file', () => {
  const sample = nativeSource('free', optionsFor('free', {}, 'native'), '自由移动', 'zh-CN')
  assert.match(sample, /BetterDrag-zhCN/)
  assert.match(sample, /<Text style=\{\{[^}]*fontFamily/)
})

test('Vue motion components bind the selected axis and clean up on removal', () => {
  const make = (mode: string) =>
    motionSource(optionsFor('controlled', { mode, axis: 'angle', angle: 30 }, 'vue'), 'vue', '移动')
  const controlled = make('controlled')
  assert.match(controlled, /from 'vue'/)
  assert.match(controlled, /onMounted\(/)
  assert.match(controlled, /onBeforeUnmount\(/)
  assert.match(controlled, /\.destroy\(\)/)
  assert.match(controlled, /axis: 30/)
  assert.match(controlled, /移动/)
  assert.match(controlled, /translate/)
  assert.match(make('events'), /output/)
  assert.doesNotMatch(make('auto'), /onChange/)
})
