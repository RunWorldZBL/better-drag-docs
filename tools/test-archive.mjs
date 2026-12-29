import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createSync } from 'tar'
import { fileHash, restoreArchives, treeDigest } from './archives.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'better-drag-archive-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const source = join(root, 'archives')
  const cwd = join(root, 'input')
  const output = join(root, 'output')
  mkdirSync(source)
  mkdirSync(join(cwd, 'en'), { recursive: true })
  const release = { version: '1.0.0-dev.0', revision: '1'.repeat(40), sha256: '2'.repeat(64) }
  const current = { version: '1.0.0-dev.1', revision: 'a'.repeat(40), sha256: 'b'.repeat(64) }
  writeFileSync(join(cwd, 'en/index.html'), 'Historical guide')
  writeFileSync(join(cwd, 'release.json'), JSON.stringify(release))
  const file = join(source, `${release.version}.tar.gz`)
  createSync({ file, cwd, gzip: true, noMtime: true, portable: true }, [
    'en/index.html',
    'release.json',
  ])
  const record = {
    ...release,
    siteRevision: '3'.repeat(40),
    treeSha256: treeDigest(cwd),
    archiveSha256: fileHash(file),
    files: 2,
  }
  const meta = join(source, `${release.version}.json`)
  writeFileSync(meta, JSON.stringify(record))
  return { source, output, current, release, file, record, meta }
}
test('a real compressed release resolves to the correct older directory, never to the current entry', (t) => {
  const { source, output, current, release } = fixture(t)
  assert.deepEqual(restoreArchives(output, current, source), [current, release])
  assert.equal(
    readFileSync(join(output, 'v', release.version, 'en/index.html'), 'utf8'),
    'Historical guide',
  )
})
test('archive metadata, bytes and extracted content must all agree', (t) => {
  const { source, output, current, release, file, record, meta } = fixture(t)
  assert.throws(
    () => restoreArchives(output, { ...current, version: release.version }, source),
    /Archived version was reused/,
  )
  writeFileSync(meta, JSON.stringify({ ...record, treeSha256: '0'.repeat(64) }))
  assert.throws(() => restoreArchives(output, current, source), /strictly equal/)
  writeFileSync(file, 'corrupt')
  assert.throws(() => restoreArchives(output, current, source), /Changed archive/)
})
test('a backup missing its manifest is never silently excluded from the version chooser', (t) => {
  const { source, output, current, meta } = fixture(t)
  rmSync(meta)
  assert.throws(() => restoreArchives(output, current, source), /Missing archive metadata/)
})
test('imports, paths and the browser agree on a version identifier', async () => {
  const { isVersion } = await import('../src/app/version.ts')
  const { validVersion } = await import('./archives.mjs')
  for (const value of ['1.0.0', '10.0.0-dev.10', '1.2.3-rc.17+web.1', '2.1.3+build.3']) {
    assert.equal(isVersion(value), true)
    assert.equal(validVersion(value), value)
  }
  for (const value of [
    null,
    42,
    '',
    '01.2.3',
    '0.1',
    '1.0.0-',
    '1.0.0-dev.01',
    '0.1.0-dev..1',
    '../1.0.1',
    '2.0.0-rc/a',
    '1.0.0+id+log',
  ]) {
    assert.equal(isVersion(value), false)
    assert.throws(() => validVersion(value))
  }
})

test('portable site includes historical and current files, rejects stale or extra content', async (t) => {
  const { zipSite } = await import('./package-site.mjs')
  const { unzipSync } = await import('fflate')
  const dir = mkdtempSync(join(tmpdir(), 'bd-portable-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const files = {
    'index.html': 'Home',
    'versions.json': '[]',
    'v/1.0.0-dev.0/zh-CN/index.html': '历史',
    'v/1.0.0-dev.1/en/index.html': 'Today',
    'v/1.0.0-dev.1/pkg.tgz': Buffer.from([0, 5, 250]),
  }
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true })
    writeFileSync(join(dir, name), body)
  }
  const digest = treeDigest(dir)
  const zip = zipSite(dir, digest)
  const copy = unzipSync(zip)
  assert.deepEqual(Object.keys(copy).sort(), Object.keys(files).sort())
  for (const [name, body] of Object.entries(files))
    assert.deepEqual(Buffer.from(copy[name]), Buffer.from(body))
  writeFileSync(join(dir, 'index.html'), 'Modified')
  assert.throws(() => zipSite(dir, digest), /changed after build/)
  writeFileSync(join(dir, 'index.html'), files['index.html'])
  assert.deepEqual(zipSite(dir, digest), zip)
  writeFileSync(join(dir, 'notes.txt'), 'not a site asset')
  assert.throws(() => zipSite(dir, digest), /changed after build/)
})

test('promoting dev.4 permits only the release version and the project homepage', async () => {
  const { verifyManifest } = await import('./promotion.mjs')
  const preview = { name: 'better-drag', version: '1.0.0-dev.4', exports: { '.': './index.js' } }
  const stable = {
    ...preview,
    version: '1.0.0',
    homepage: 'https://runworldzbl.github.io/better-drag-site/',
  }
  verifyManifest(preview, stable)
  for (const change of [
    { version: '1.0.1' },
    { homepage: 'https://example.org' },
    { exports: { '.': './other.js' } },
    { scripts: { install: 'exit' } },
  ])
    assert.throws(() => verifyManifest(preview, { ...stable, ...change }))
  assert.throws(() => verifyManifest({ ...preview, version: '1.0.0-dev.3' }, stable))
})

test('a stable package must preserve every tested file, size and raw report', async () => {
  const { verifyPromotion, stablePackage } = await import('./promotion.mjs')
  const { pin, bytes } = stablePackage()
  verifyPromotion(pin, bytes)
  assert.throws(() => verifyPromotion({ ...pin, dirty: true }, bytes))
})

test('compact preview preserves every module and type from the Vue archive', async () => {
  const { verifySlimPreview, browserFiles, browserScript } = await import('./promotion.mjs')
  assert.equal(browserFiles.length, 4)
  for (const name of browserFiles) assert.ok(browserScript(name).length > 20_000)
  assert.throws(() => browserScript('package.json'))
  const { json } = await import('./archives.mjs')
  const pin = json('vendor/artifact.json')
  const bytes = readFileSync(json('package.json').devDependencies['better-drag'].slice(5))
  verifySlimPreview(pin, bytes)
  for (const change of [
    { entries: {} },
    { version: '1.1.0-dev.0' },
    { packageBytes: 139041 },
    { revision: 'a'.repeat(40) },
    { revision: 'invalid' },
    { name: 'different-project' },
    { filename: 'better-drag-1.0.1.tgz' },
    { dirty: true },
    { sizes: {} },
    { measurement: 'f'.repeat(64) },
    { soak: 'f'.repeat(64) },
    { comparisons: { ...pin.comparisons, display: 'f'.repeat(64) } },
  ])
    assert.throws(() => verifySlimPreview({ ...pin, ...change }, bytes))
})
