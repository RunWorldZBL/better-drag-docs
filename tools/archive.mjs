import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createSync } from 'tar'
import { entries, fileHash, json, treeDigest, validVersion } from './archives.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const pin = json('vendor/artifact.json')
const { version, revision, sha256 } = pin
validVersion(version)
const base = `archives/${version}`
assert.ok(
  !existsSync(`${base}.json`) && !existsSync(`${base}.tar.gz`),
  'Refusing to overwrite an archive',
)
const cwd = `dist/v/${version}`
const built = json('.artifacts/built.json')
assert.equal(built.clean, true, 'Commit the site before building an archive.')
assert.equal(git('status', '--porcelain'), '', 'Commit the site before archiving.')
const siteRevision = git('rev-parse', 'HEAD')
assert.equal(built.siteRevision, siteRevision)
assert.deepEqual(json(`${cwd}/release.json`), pin)
const treeSha256 = treeDigest(cwd)
assert.equal(treeSha256, built.treeSha256)
execFileSync(process.execPath, ['tools/test-static.mjs'], { stdio: 'inherit' })
const files = entries(cwd)
assert.ok(files.includes('release.json'))
mkdirSync('archives', { recursive: true })
const file = `${base}.tar.gz`
createSync({ gzip: { level: 9 }, cwd, file, portable: true, noMtime: true }, files)
const archiveSha256 = fileHash(file)
writeFileSync(
  `${base}.json`,
  `${JSON.stringify(
    { version, revision, sha256, siteRevision, treeSha256, files: files.length, archiveSha256 },
    null,
    2,
  )}\n`,
)
console.log({ version, revision, siteRevision, files: files.length, archiveSha256 })
