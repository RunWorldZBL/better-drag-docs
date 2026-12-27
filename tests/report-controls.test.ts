import assert from 'node:assert/strict'
import test from 'node:test'
import { change } from '../src/pages/performance-values.ts'

test('version deltas retain slower results and avoid ratios from a sub-resolution value', () => {
  assert.deepEqual(change(0.8, 0.2), { distance: 0.75, unit: 'percent', direction: 'faster' })
  assert.deepEqual(change(1, 1.25), { distance: 0.25, unit: 'percent', direction: 'slower' })
  assert.deepEqual(change(0, 0.1), { distance: 0.1, unit: 'ms', direction: 'slower' })
  assert.deepEqual(change(0.1, 0), { distance: 0.1, unit: 'ms', direction: 'faster' })
  assert.equal(change(0.5, 0.5).direction, 'flat')
})

test('switching to an older report finds a measured section while keeping supported anchors', async () => {
  const { reportAnchor } = await import('../src/app/version.ts')
  for (const hash of ['#compare', '#display', '#peers', '#local']) {
    for (const version of ['1.0.0-dev.3', '1.0.0-dev.4'])
      assert.equal(reportAnchor(version, hash), hash)
    for (const version of ['1.0.0-dev.0', '1.0.0-dev.1', '1.0.0-dev.2'])
      assert.equal(reportAnchor(version, hash), '#actual')
  }
  assert.equal(reportAnchor('1.0.0-dev.0', '#soak'), '#memory')
  for (const hash of ['#actual', '#soak', '#browser', '#bundles', '', '#unknown'])
    assert.equal(reportAnchor('1.0.0-dev.2', hash), hash)
})
