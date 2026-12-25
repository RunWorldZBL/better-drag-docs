import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { json } from './archives.mjs'

const previous = json('.artifacts/built.json')
const run = (...args) => {
  execFileSync(process.execPath, ['tools/build.mjs', ...args], { stdio: 'inherit' })
  return json('.artifacts/built.json')
}
const unchanged = run()
assert.equal(unchanged.rendered, 0, 'An unchanged build should reuse its HTML')
assert.equal(unchanged.searchRendered, 0, 'An unchanged build should reuse its search indexes')
assert.equal(
  unchanged.treeSha256,
  previous.treeSha256,
  'Stale incremental result or changed source',
)
const fresh = run('--full')
assert.equal(fresh.reused, 0)
assert.equal(fresh.searchReused, 0)
assert.equal(fresh.rendered, unchanged.reused)
assert.equal(fresh.searchRendered, unchanged.searchReused)
assert.equal(fresh.treeSha256, unchanged.treeSha256, 'Cold and warm builds must agree')
assert.equal(unchanged.siteSha256, previous.siteSha256, 'Whole site changed during a no-op build')
assert.equal(
  fresh.siteSha256,
  unchanged.siteSha256,
  'Current and historical sites must both be reproducible',
)
console.log(
  'Verified',
  fresh.rendered,
  'pages and',
  fresh.searchRendered,
  'search indexes against a full build',
)
