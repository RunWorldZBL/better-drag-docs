import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { validVersion } from './archives.mjs'
import { previewRevision, verifyManifest, verifyPromotion } from './promotion.mjs'
import { readComparisons } from './report-data.ts'

const library = resolve(process.argv[2] ?? '../better-drag')
const source = (path) => readFileSync(join(library, path))
const project = (...args) => execFileSync('git', args, { cwd: library, encoding: 'utf8' }).trim()
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const write = (file, content) => writeFileSync(file, `${JSON.stringify(content, null, 2)}\n`)

assert.equal(
  project('status', '--porcelain'),
  '',
  'Commit library changes and rebuild before syncing.',
)
const pin = JSON.parse(source('.artifacts/artifact.json'))
const descriptor = JSON.parse(source('publish.json'))
assert.equal(pin.name, 'better-drag')
validVersion(pin.version)
assert.equal(pin.version, descriptor.version)
assert.equal(pin.dirty, false, 'Run a clean library build.')
assert.equal(pin.revision, project('rev-parse', 'HEAD'), 'Rebuild from this library commit.')
assert.equal(pin.filename, `better-drag-${pin.version}.tgz`)
const bytes = source(`.artifacts/${pin.filename}`)
assert.equal(hash(bytes), pin.sha256)
const published = JSON.parse(
  execFileSync('tar', ['-xOf', join(library, '.artifacts', pin.filename), 'package/package.json'], {
    encoding: 'utf8',
  }),
)
assert.equal(published.name, pin.name)
assert.equal(published.version, pin.version)
const performance = source('reports/performance.json')
assert.equal(JSON.parse(performance).mode, 'full')
execFileSync(process.execPath, ['--test', 'tests/performance/report.test.mjs'], {
  cwd: library,
  stdio: 'inherit',
})
pin.measurement = hash(performance)
const soak = source('reports/soak.json')
const longTest = JSON.parse(soak)
assert.equal(longTest.mode, 'full')
assert.equal(longTest.completed, true)
execFileSync(
  process.execPath,
  ['--test', '--test-name-pattern=full evidence', 'tests/performance/soak.test.mjs'],
  {
    cwd: library,
    env: { ...process.env, CHECK_SOAK_REPORT: '1' },
    stdio: 'inherit',
  },
)
pin.soak = hash(soak)
// The library validates the measured code, workload fingerprints and both
// control paths before this site copies any part of the candidate.
execFileSync(process.execPath, ['tools/performance/evidence.mjs'], {
  cwd: library,
  stdio: 'inherit',
})
const { summary, hashes } = readComparisons(join(library, 'reports'), pin.version)
const recorded = summary.versions.after.revision
assert.match(recorded, /^[0-9a-f]{40}$/)
project('merge-base', '--is-ancestor', recorded, pin.revision)
pin.comparisons = hashes
if (pin.version === '1.0.0') {
  project('merge-base', '--is-ancestor', recorded, previewRevision)
  project('merge-base', '--is-ancestor', previewRevision, pin.revision)
  project(
    'diff',
    '--exit-code',
    recorded,
    previewRevision,
    '--',
    'packages',
    'publish.json',
    'pnpm-lock.yaml',
  )
  project('diff', '--exit-code', previewRevision, pin.revision, '--', 'packages', 'pnpm-lock.yaml')
  verifyManifest(JSON.parse(project('show', recorded + ':publish.json')), descriptor)
  verifyPromotion(pin, bytes)
} else {
  project(
    'diff',
    '--exit-code',
    recorded,
    pin.revision,
    '--',
    'packages',
    'publish.json',
    'pnpm-lock.yaml',
  )
}
const reports = Object.entries(hashes).map(([name, expected]) => {
  const data = source(`reports/${name}.json`)
  assert.equal(hash(data), expected)
  return { name, data }
})

if (existsSync(`archives/${pin.version}.json`))
  throw Error('Archived previews are immutable. Choose a new package version.')
const dest = `vendor/${pin.sha256.slice(0, 16)}/${pin.filename}`
const pkg = read('package.json')
const previous = pkg.devDependencies['better-drag']?.replace(/^file:/, '')
const old = existsSync('vendor/artifact.json') ? read('vendor/artifact.json') : null
if (previous && previous !== dest && existsSync(previous)) {
  assert.match(previous, /^vendor\/(?:[a-f0-9]{16}\/)?better-drag-[\w.+-]+\.tgz$/)
  assert.equal(
    hash(readFileSync(previous)),
    old?.sha256,
    'Keep local modifications to the old package.',
  )
}
mkdirSync(dirname(dest), { recursive: true })
writeFileSync(dest, bytes)
writeFileSync('vendor/performance.json', performance)
writeFileSync('vendor/soak.json', soak)
for (const { name, data } of reports) writeFileSync(`vendor/${name}.json`, data)
write('vendor/summary.json', summary)
write('vendor/artifact.json', pin)
pkg.devDependencies['better-drag'] = `file:${dest}`
pkg.version = pin.version
write('package.json', pkg)
if (previous && previous !== dest && existsSync(previous)) rmSync(previous)
console.log('Pinned', pin.version, pin.revision, pin.sha256)
console.log('Run pnpm install, pnpm reference, then pnpm check:all.')
