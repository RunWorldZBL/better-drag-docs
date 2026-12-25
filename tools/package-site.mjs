import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { zipSync } from 'fflate'
import { entries, filesDigest, json, sha, validVersion } from './archives.mjs'

// Hash the exact bytes being shipped, including the root documents and every older version.
export function zipSite(dir, digest) {
  const paths = entries(dir)
  const files = Object.fromEntries(paths.map((path) => [path, readFileSync(join(dir, path))]))
  assert.equal(
    filesDigest(paths, (path) => files[path]),
    digest,
    'Site changed after build. Rebuild before packaging.',
  )
  return zipSync(files, { level: 6, mtime: new Date(2000, 0, 1) })
}

if (import.meta.main) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
  const built = json('.artifacts/built.json')
  assert.ok(
    built.clean && !git('status', '--porcelain'),
    'Commit the site and build from a clean checkout.',
  )
  assert.equal(built.siteRevision, git('rev-parse', 'HEAD'))
  const version = validVersion(built.version)
  assert.deepEqual(json('dist/v/' + version + '/release.json'), json('vendor/artifact.json'))
  const archive = zipSite('dist', built.siteSha256)
  const name = 'better-drag-docs-' + version + '.zip'
  const file = join('.artifacts', name)
  const digest = sha(archive)
  writeFileSync(file, archive)
  writeFileSync(file + '.sha256', digest + '  ' + name + '\n')
  console.log({ file, sha256: digest, versions: built.versions, siteRevision: built.siteRevision })
}
