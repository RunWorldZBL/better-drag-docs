import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, globSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { extractSync, listSync } from 'tar'
import { isVersion } from '../src/app/version.ts'

export const sha = (buffer) => createHash('sha256').update(buffer).digest('hex')
export const fileHash = (path) => sha(readFileSync(path))
export const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
export function validVersion(version) {
  assert.ok(isVersion(version), 'Invalid release version')
  return version
}
export function entries(dir) {
  return globSync('**/*', { cwd: dir, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => relative(dir, join(file.parentPath, file.name)).split(sep).join('/'))
    .sort()
}
export function filesDigest(paths, read) {
  return sha(JSON.stringify(paths.map((path) => [path, sha(read(path))])))
}
export function treeDigest(dir) {
  return filesDigest(entries(dir), (path) => readFileSync(join(dir, path)))
}
export function restoreArchives(target, pin, source = 'archives') {
  const index = [{ version: validVersion(pin.version), revision: pin.revision, sha256: pin.sha256 }]
  if (!existsSync(source)) return index
  const versions = readdirSync(source)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -5))
  for (const file of readdirSync(source).filter((name) => name.endsWith('.tar.gz'))) {
    assert.ok(versions.includes(file.slice(0, -7)), `Missing archive metadata ${file}`)
  }
  for (const version of versions.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))) {
    validVersion(version)
    const record = json(join(source, `${version}.json`))
    assert.equal(record.version, version)
    assert.match(record.revision, /^[a-f0-9]{40}$/)
    assert.match(record.siteRevision, /^[a-f0-9]{40}$/)
    const file = join(source, `${version}.tar.gz`)
    assert.equal(fileHash(file), record.archiveSha256, `Changed archive ${version}`)
    if (version === pin.version) {
      assert.equal(record.revision, pin.revision, 'Archived version was reused')
      assert.equal(record.sha256, pin.sha256)
      continue
    }
    // Verify every name and file kind before extracting any entry. Archives carry regular files only.
    const names = new Set()
    let size = 0
    listSync({
      file,
      strict: true,
      onEntry: (entry) => {
        assert.equal(entry.type, 'File')
        assert.match(entry.path, /^[a-zA-Z0-9_./+-]+$/)
        assert.ok(entry.path.split('/').every((part) => part && part !== '.' && part !== '..'))
        assert.ok(!names.has(entry.path.toLowerCase()))
        names.add(entry.path.toLowerCase())
        size += entry.size
        assert.ok(size <= 512 * 1024 * 1024 && names.size < 20000)
      },
    })
    assert.equal(names.size, record.files)
    assert.ok(names.has('en/index.html') && names.has('release.json'))
    const cwd = join(target, 'v', version)
    mkdirSync(cwd, { recursive: true })
    extractSync({ file, cwd, strict: true, keep: true })
    assert.equal(treeDigest(cwd), record.treeSha256)
    const release = json(join(cwd, 'release.json'))
    assert.equal(release.version, version)
    assert.equal(release.revision, record.revision)
    assert.equal(release.sha256, record.sha256)
    index.push({ version, revision: record.revision, sha256: record.sha256 })
  }
  return index
}
