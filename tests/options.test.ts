import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalog, decode, encode, parameterLabelKey } from '../src/examples/catalog.ts'

test('the share URL round trips only known valid settings for the selected demo', () => {
  const settings = decode(
    'free',
    '?x=10&axis=dynamic&threshold=12&inertia=true&url=bad&grid=oops&constructor=0&__proto__=pollution',
  )
  assert.equal(settings.axis, 'dynamic')
  assert.equal(settings.inertia, true)
  assert.equal(settings.threshold, 12)
  assert.equal(settings.url, undefined)
  assert.equal(settings.x, undefined)
  assert.equal(settings.grid, catalog.free.options.grid?.value)
  assert.equal(encode('free', settings), '?axis=dynamic&inertia=true&threshold=12')
  assert.deepEqual(decode('free', encode('free', settings)), settings)
  assert.equal(decode('virtual', '?count=1e80').count, 1000)
  assert.equal(decode('transform', '?sensitivity=0.004').sensitivity, 0.004)
  assert.equal(decode('photo', '?exposure=0.003').exposure, 0)
  for (const id of Object.keys(catalog)) assert.equal(encode(id, decode(id, '')), '')
})

test('share links drop consecutive invalid settings and preserve valid non-default values', () => {
  const query = encode('free', {
    axis: 'invalid',
    angle: 'invalid',
    switchThreshold: -1,
    sensitivity: 1.5,
    bounded: true,
  })
  assert.equal(query, '?sensitivity=1.5')
  assert.deepEqual(decode('free', query), { ...decode('free', ''), sensitivity: 1.5 })
})

test('sharing a resize preserves its initial angle and describes it separately from the live slider', () => {
  const initial = decode('resize', '?angle=15')
  assert.equal(initial.angle, 15)
  assert.equal(encode('resize', initial), '?angle=15')
  assert.equal(parameterLabelKey('resize', 'angle'), 'p.initialAngle')
  assert.equal(parameterLabelKey('axis', 'angle'), 'p.angle')
})
