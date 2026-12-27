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
    for (const version of ['1.0.0-dev.3', '1.0.0-dev.4', '1.0.0'])
      assert.equal(reportAnchor(version, hash), hash)
    for (const version of ['1.0.0-dev.0', '1.0.0-dev.1', '1.0.0-dev.2'])
      assert.equal(reportAnchor(version, hash), '#actual')
  }
  assert.equal(reportAnchor('1.0.0-dev.0', '#soak'), '#memory')
  for (const hash of ['#actual', '#soak', '#browser', '#bundles', '', '#unknown'])
    assert.equal(reportAnchor('1.0.0-dev.2', hash), hash)
})

test('version history only falls back when that archive has no matching section', async () => {
  const { versionAnchor } = await import('../src/app/version.ts')
  for (const hash of ['#changes', '#migration']) {
    for (let i = 0; i <= 3; i++) {
      const version = '1.0.0-dev.' + i
      assert.equal(versionAnchor('versions', version, hash), '')
      assert.equal(versionAnchor('api', version, hash), hash)
    }
    assert.equal(versionAnchor('versions', '1.0.0-dev.4', hash), hash)
    assert.equal(versionAnchor('versions', '1.0.0', hash), hash)
  }
  for (const hash of ['#unknown', '', '#compare'])
    assert.equal(versionAnchor('versions', '1.0.0-dev.1', hash), hash)
})
