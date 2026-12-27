import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import languages from '../config/locales.json' with { type: 'json' }
import { catalog, decode, ids } from '../src/examples/catalog.ts'
import { enabled, helpKey, optionExample, referencesFor } from '../src/examples/option-map.ts'
import api from '../src/generated/api.json' with { type: 'json' }

test('every setting maps to a real exported symbol, named member or an explicit demo-only control', () => {
  const all = new Set(api.flatMap((s) => [s.name, ...s.members.map((m) => `${s.name}.${m.name}`)]))
  for (const id of ids)
    for (const name of Object.keys(catalog[id].options)) {
      for (const field of referencesFor(id, name)) {
        assert.ok(all.has(field), `${id} ${name} ${field}`)
        assert.ok(optionExample(field), `Missing destination ${field}`)
      }
    }
  assert.deepEqual(optionExample('InertiaOptions.friction'), { id: 'inertia', query: '' })
  assert.deepEqual(optionExample('DragOptions.switchThreshold'), {
    id: 'free',
    query: '?axis=dynamic',
  })
  assert.deepEqual(optionExample('DraggableOptions.touchHandle'), {
    id: 'board',
    query: '?gripOnly=true',
  })
  assert.deepEqual(optionExample('PreviewQueue.flush'), {
    id: 'preview',
    query: '?flushOnRelease=true&compareKeys=true&debounce=500&latency=120',
  })
  assert.deepEqual(optionExample('PreviewQueue.whenIdle'), optionExample('PreviewQueue.flush'))
  assert.deepEqual(referencesFor('photo', 'exposure'), [])
  assert.deepEqual(referencesFor('free', 'mass'), ['InertiaOptions.mass', 'SpringOptions.mass'])
})
test('unavailable motion and alignment controls stay out of the active editor', () => {
  const drag = decode('bounce', '?inertia=false')
  assert.equal(enabled('bounce', 'restitution', drag), false)
  assert.equal(enabled('bounce', 'elasticity', drag), true)
  assert.equal(enabled('bounce', 'restitution', { ...drag, inertia: true }), true)
  for (const name of ['gap', 'threshold']) {
    assert.equal(enabled('group', name, decode('group', '?snap=false')), false)
    assert.equal(enabled('group', name, decode('group', '')), true)
  }
  assert.equal(enabled('drop', 'threshold', decode('drop', '')), true)
  assert.equal(enabled('free', 'threshold', decode('free', '')), true)
  assert.equal(enabled('recognizers', 'minSpeed', decode('recognizers', '?mode=sequence')), false)
})

test('each example control has either a localized explanation or a public API description', () => {
  const keys = new Set<string>()
  for (const id of ids) {
    for (const key of Object.keys(catalog[id].options)) {
      const add = helpKey(id, key)
      if (add) keys.add(add)
      else assert.ok(referencesFor(id, key).length, `${id}.${key}`)
    }
  }
  for (const locale of Object.keys(languages.locales)) {
    const words: Record<string, string> = JSON.parse(
      readFileSync(`src/locales/${locale}.json`, 'utf8'),
    )
    assert.deepEqual(new Set(Object.keys(words).filter((k) => k.startsWith('help.'))), keys)
    for (const key of keys) assert.ok(words[key]?.trim(), `${locale}/${key}`)
  }
})

test('the lab and exported readme explain which preview waits for its own release', async () => {
  const { hint } = await import('../src/examples/hint.ts')
  const message = (s: string) => hint('preview', decode('preview', s), (key) => key)
  assert.equal(message(''), 'hint.preview')
  assert.equal(message('?compareKeys=true'), 'hint.previewWait')
  assert.equal(message('?compareKeys=true&flushOnRelease=true'), 'hint.previewPair')
})

test('the two-key preview describes skipping timers without promising immediate work', () => {
  for (const locale of Object.keys(languages.locales)) {
    const words = JSON.parse(readFileSync(`src/locales/${locale}.json`, 'utf8'))
    const help = words['help.preview.compareKeys']
    for (const term of ['A', 'B', 'whenIdle(key)', '500']) assert.ok(help.includes(term), locale)
    for (const key of ['p.flushOnRelease', 'help.preview.compareKeys', 'hint.previewWait'])
      assert.doesNotMatch(
        words[key],
        /immediate|立即|即時|즉시|바로 실행|sofort|immédiat|inmediat|imediat|немедлен/iu,
        `${locale} ${key}`,
      )
  }
})
