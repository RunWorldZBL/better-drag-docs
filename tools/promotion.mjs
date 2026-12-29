import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { listSync } from 'tar'
import { sha } from './archives.mjs'

export function verifyManifest(preview, stable) {
  assert.equal(preview.version, '1.0.0-dev.4')
  assert.ok(!Object.hasOwn(preview, 'homepage'))
  assert.deepEqual(stable, {
    ...preview,
    version: '1.0.0',
    homepage: 'https://runworldzbl.github.io/better-drag-site/',
  })
}

// Use the immutable docs snapshot as an independent witness, even on a Pages-only build.
export const previewRevision = 'bbc750a49a5e5b1abfa0b5c9f56e50921c086c50'
let snapshot
function archivedPreview() {
  if (snapshot) return snapshot
  const input = readFileSync('archives/1.0.0-dev.4.tar.gz')
  assert.equal(sha(input), 'bd26454d2dfb0bf4d9163975c8a7e585b9e8fa924680580d01d9309a1479fd48')
  let release, bytes
  listSync({
    input,
    strict: true,
    onEntry(entry) {
      if (entry.path === 'release.json') release = JSON.parse(entry.text())
      if (entry.path.endsWith('.tgz')) bytes = entry.bytes()
    },
  })
  assert.equal(release.revision, previewRevision)
  assert.equal(sha(bytes), release.sha256)
  snapshot = { release, ...unpack(bytes) }
  return snapshot
}

function unpack(input) {
  const files = new Map()
  let manifest
  listSync({
    input,
    strict: true,
    onEntry(entry) {
      const name = entry.path
      assert.equal(entry.type, 'File')
      assert.ok(!files.has(name), name)
      if (name === 'package/package.json') manifest = JSON.parse(entry.text())
      files.set(
        name,
        /^package\/(package\.json|README(\.zh-CN|\.en)?\.md)$/.test(name) ? null : entry.bytes(),
      )
    },
  })
  return { manifest, files }
}

export function verifyPromotion(pin, bytes) {
  assert.equal(pin.version, '1.0.0')
  // v1.0.0 and the tarball downloaded from the public registry are immutable.
  assert.equal(pin.name, 'better-drag')
  assert.equal(pin.dirty, false)
  assert.equal(pin.revision, '3a83b4722330d94fd7d9d54d7e7fe478898e961d')
  assert.equal(pin.filename, 'better-drag-1.0.0.tgz')
  assert.equal(pin.sha256, 'e450ee0bdd4485d7fa2dc14521d57f8485f8077e8950fa7e821023030510ca3e')
  assert.equal(pin.packageBytes, bytes.length)
  assert.equal(sha(bytes), pin.sha256)
  const original = archivedPreview()
  for (const key of ['entries', 'sizes', 'measurement', 'soak', 'comparisons'])
    assert.deepEqual(pin[key], original.release[key], key)
  const candidate = unpack(bytes)
  verifyManifest(original.manifest, candidate.manifest)
  assert.deepEqual(candidate.files, original.files, 'Published files must match the tested package')
}

// Keep the original 1.0.0 witness when the current site targets a preview.
export function stablePackage() {
  let pin, bytes
  listSync({
    file: 'archives/1.0.0.tar.gz',
    strict: true,
    onEntry(entry) {
      if (entry.path === 'release.json') pin = JSON.parse(entry.text())
      if (entry.path.endsWith('.tgz')) bytes = entry.bytes()
    },
  })
  verifyPromotion(pin, bytes)
  return { pin, bytes }
}

export function verifyVuePreview(pin, bytes) {
  assert.equal(pin.name, 'better-drag')
  assert.equal(pin.version, '1.1.0-dev.0')
  assert.equal(pin.dirty, false)
  assert.match(pin.revision, /^[a-f0-9]{40}$/)
  assert.equal(pin.filename, 'better-drag-1.1.0-dev.0.tgz')
  assert.equal(pin.packageBytes, bytes.length)
  assert.equal(sha(bytes), pin.sha256)
  const original = archivedPreview()
  for (const key of ['measurement', 'soak', 'comparisons'])
    assert.deepEqual(pin[key], original.release[key], key)
  assert.deepEqual(pin.entries, { ...original.release.entries, './vue': 'vue/index' })
  const { './vue': vue, ...sizes } = pin.sizes
  assert.deepEqual(sizes, original.release.sizes)
  assert.ok(vue.gzip > 0 && vue.gzip <= 10240 && vue.bytes >= vue.gzip)
  const { files, manifest } = unpack(bytes)
  const previous = original.manifest
  assert.deepEqual(manifest, {
    ...previous,
    version: pin.version,
    homepage: 'https://runworldzbl.github.io/better-drag-site/',
    description:
      'Framework-agnostic drag, drop, gestures and motion for the web. Optional React, React Native and Vue bindings.',
    keywords: [
      'drag',
      'drop',
      'gesture',
      'sortable',
      'touch',
      'pointer',
      'react',
      'react-native',
      'javascript',
      'typescript',
      'vue',
      'angular',
      'svelte',
      'solid-js',
    ],
    peerDependencies: { ...previous.peerDependencies, vue: '*' },
    peerDependenciesMeta: { ...previous.peerDependenciesMeta, vue: { optional: true } },
    exports: {
      ...previous.exports,
      './vue': { types: './vue/index.d.ts', import: './vue/index.js', default: './vue/index.js' },
    },
  })
  for (const name of ['package/vue/index.js', 'package/vue/index.d.ts']) {
    assert.ok(files.get(name)?.length, name)
    files.delete(name)
  }
  // The source repository moved the Chinese README to the default filename.
  assert.ok(files.delete('package/README.en.md'))
  files.set('package/README.zh-CN.md', null)
  assert.deepEqual(files, original.files, 'Existing JS, declarations and browser scripts changed')
}
