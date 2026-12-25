import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalog, decode, ids } from '../src/examples/catalog.ts'
import { enabled, optionExample, referencesFor } from '../src/examples/option-map.ts'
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
