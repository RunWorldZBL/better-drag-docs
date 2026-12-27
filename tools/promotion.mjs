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
        /^package\/(package\.json|README(\.zh-CN)?\.md)$/.test(name) ? null : entry.bytes(),
      )
    },
  })
  return { manifest, files }
}

export function verifyPromotion(pin, bytes) {
  assert.equal(pin.version, '1.0.0')
  assert.equal(sha(bytes), pin.sha256)
  const original = archivedPreview()
  for (const key of ['entries', 'sizes', 'measurement', 'soak', 'comparisons'])
    assert.deepEqual(pin[key], original.release[key], key)
  const candidate = unpack(bytes)
  verifyManifest(original.manifest, candidate.manifest)
  assert.deepEqual(candidate.files, original.files, 'Published files must match the tested package')
}
