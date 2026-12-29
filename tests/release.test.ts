import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const pin = read('vendor/artifact.json')
const pkg = read('package.json')
const path = pkg.devDependencies['better-drag'].replace(/^file:/, '')
test('single immutable pin for the installed library, guide, reference and downloads', () => {
  assert.equal(pin.dirty, false)
  assert.equal(pin.name, 'better-drag')
  assert.match(pin.revision, /^[a-f0-9]{40}$/)
  assert.ok(read('vendor/performance.json').mode === 'full')
  assert.equal(
    pin.measurement,
    createHash('sha256').update(readFileSync('vendor/performance.json')).digest('hex'),
  )
  const soak = read('vendor/soak.json')
  assert.equal(soak.mode, 'full')
  assert.equal(soak.completed, true)
  assert.equal(soak.sourcesStable, true)
  assert.equal(soak.cycles, 240)
  assert.ok(soak.elapsedMs >= 7200000)
  assert.equal(soak.samples.length, 25)
  assert.equal(soak.errors, 0)
  assert.equal(
    pin.soak,
    createHash('sha256').update(readFileSync('vendor/soak.json')).digest('hex'),
  )
  assert.equal(path, `vendor/${pin.sha256.slice(0, 16)}/${pin.filename}`)
  const data = readFileSync(path)
  assert.deepEqual(globSync('vendor/**/*.tgz'), [path])
  assert.equal(createHash('sha256').update(data).digest('hex'), pin.sha256)
  assert.ok(
    readFileSync('pnpm-lock.yaml', 'utf8').includes(
      `sha512-${createHash('sha512').update(data).digest('base64')}`,
    ),
  )
  const installed = read('node_modules/better-drag/package.json')
  assert.equal(installed.version, pin.version)
  for (const [key, entry] of Object.entries(pin.entries)) {
    assert.equal(installed.exports[key].types, `./${entry}.d.ts`)
    assert.equal(installed.exports[key].import, `./${entry}.js`)
  }
})

test('installed declarations and JavaScript match the files within the archive byte for byte', () => {
  const files = execFileSync('tar', ['-tf', path], { encoding: 'utf8' }).trim().split('\n')
  const seen = new Set<string>()
  const deployed = createHash('sha256')
  for (const file of files) {
    assert.match(file, /^package\/[\w./-]+$/)
    assert.ok(!file.includes('..') && !seen.has(file))
    seen.add(file)
    if (!file.endsWith('/'))
      deployed.update(readFileSync(`node_modules/better-drag/${file.slice(8)}`))
  }
  const bytes = execFileSync('tar', ['-xOf', path], { maxBuffer: 10 * 1024 * 1024 })
  assert.equal(deployed.digest('hex'), createHash('sha256').update(bytes).digest('hex'))
})

test('slim preview serves standalone scripts only through the pinned repository', () => {
  assert.equal(pin.version, '1.1.0-dev.1')
  assert.ok(pin.packageBytes > 0 && pin.packageBytes <= 70_000)
  const installed = read('node_modules/better-drag/package.json')
  assert.deepEqual(installed.dependencies ?? {}, {})
  assert.ok(!installed.unpkg && !installed.jsdelivr)
  assert.deepEqual(
    Object.keys(installed.exports).sort(),
    [...Object.keys(pin.entries), './package.json'].sort(),
  )
  assert.equal(globSync('node_modules/better-drag/dist/**').length, 0)
  assert.equal(Object.keys(pin.entries).length, 13)
  for (const peer of ['vue', 'react', 'react-native'])
    assert.equal(installed.peerDependenciesMeta[peer].optional, true)
})
