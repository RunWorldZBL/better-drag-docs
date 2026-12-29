import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { strFromU8, unzipSync, zipSync } from 'fflate'

const root = resolve(process.argv[2] ?? '../better-drag')
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
const revision = git('rev-parse', 'HEAD')
const destination = 'vendor/starters'
const entries = {
  vue: ['Vue 3', 'vue', 'App.vue'],
  angular: ['Angular', '@angular/core', 'main.ts'],
  svelte: ['Svelte', 'svelte', 'App.svelte'],
  solid: ['SolidJS', 'solid-js', 'main.tsx'],
} as const
assert.equal(git('status', '--porcelain'), '', 'Build from a clean library checkout')
const starters = Object.entries(entries).map(([id, [label, dependency, entry]]) => {
  const directory = `examples/starters/${id}`
  const files = git('ls-files', directory).split('\n')
  const sources = Object.fromEntries(
    files.map((file) => [file.slice(directory.length + 1), readFileSync(join(root, file))]),
  )
  const metadata = sources['package.json']
  const source = sources[entry]
  assert.ok(metadata && source, `Missing ${id} package or source`)
  const manifest = JSON.parse(strFromU8(metadata))
  const version = manifest.dependencies[dependency]
  assert.match(version, /^\d+\.\d+\.\d+$/)
  assert.match(manifest.version, /^\d+\.\d+\.\d+[-.a-z0-9]*$/)
  const filename = `better-drag-${id}-starter-${manifest.version}.zip`
  const bytes =
    id === 'vue'
      ? readFileSync(join(root, '.artifacts', filename))
      : zipSync(sources, { mtime: new Date(2020, 0, 1), level: 9 })
  const unpacked = unzipSync(bytes)
  const expected = Object.keys(sources)
  if (id === 'vue') {
    const adapter = manifest.dependencies['@better-drag/vue']
    assert.match(adapter, /^file:\.\/better-drag-vue-[\w.-]+\.tgz$/)
    expected.push(adapter.slice('file:./'.length))
  }
  assert.deepEqual(Object.keys(unpacked).sort(), expected.sort(), `Unexpected files in ${id}`)
  for (const [name, data] of Object.entries(sources)) {
    assert.ok(unpacked[name] && data.equals(unpacked[name]), `Stale starter file ${id}/${name}`)
  }
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const info = { label, version, entry, filename, sha256 }
  return { id, bytes, info, source: strFromU8(source).trimEnd() }
})
mkdirSync(destination, { recursive: true })
for (const { bytes, info } of starters) writeFileSync(join(destination, info.filename), bytes)
const projects = Object.fromEntries(starters.map(({ id, info }) => [id, info]))
const sources = Object.fromEntries(starters.map(({ id, source }) => [id, source]))
for (const [name, data] of Object.entries({ index: { revision, projects }, sources })) {
  writeFileSync(join(destination, `${name}.json`), `${JSON.stringify(data, null, 2)}\n`)
}
