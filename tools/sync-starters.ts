import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { strFromU8, unzipSync, zipSync } from 'fflate'
import release from '../vendor/artifact.json' with { type: 'json' }

const root = resolve(process.argv[2] ?? '../better-drag')
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
const revision = git('rev-parse', 'HEAD')
const destination = 'vendor/starters'
const basic = {
  typescript: ['TypeScript', 'typescript', 'main.ts'],
  react: ['React', 'react', 'main.tsx'],
} as const
const entries = {
  vue: ['Vue 3', 'vue', 'App.vue'],
  angular: ['Angular', '@angular/core', 'main.ts'],
  svelte: ['Svelte', 'svelte', 'App.svelte'],
  solid: ['SolidJS', 'solid-js', 'main.tsx'],
  ...basic,
} as const
assert.equal(git('status', '--porcelain'), '', 'Build from a clean library checkout')
assert.equal(revision, release.revision, 'Sync the library before updating starters')
assert.match(release.version, /^\d+\.\d+\.\d+[-.a-z0-9]*$/)
assert.equal(release.filename, `better-drag-${release.version}.tgz`)
const tarball = readFileSync(`vendor/${release.sha256.slice(0, 16)}/${release.filename}`)
assert.equal(createHash('sha256').update(tarball).digest('hex'), release.sha256)
const local = `file:./${release.filename}`
const integrity = `sha512-${createHash('sha512').update(tarball).digest('base64')}`
// Use the lock entry from the library starter, including optional peer metadata.
// The tarball digest is available only after the package build.
const vueLock = JSON.parse(
  readFileSync(join(root, 'examples/starters/vue/package-lock.json'), 'utf8'),
)
const pinned = vueLock.packages['node_modules/better-drag']
assert.equal(pinned.version, release.version)
assert.equal(pinned.resolved, `file:${release.filename}`)
pinned.integrity = integrity
const json = (value: unknown) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`)

const starters = Object.entries(entries).map(([id, [label, dependency, entry]]) => {
  const directory = `examples/starters/${id}`
  const files = git('ls-files', directory).split('\n')
  const sources = Object.fromEntries(
    files.map((file) => [file.slice(directory.length + 1), readFileSync(join(root, file))]),
  )
  const metadata = sources['package.json']
  const lockfile = sources['package-lock.json']
  const readme = sources['README.md']
  const source = sources[entry]
  assert.ok(metadata && lockfile && readme && source, `Missing ${id} package or source`)
  const manifest = JSON.parse(strFromU8(metadata))
  const version = manifest.dependencies[dependency] ?? manifest.devDependencies[dependency]
  assert.match(version, /^\d+\.\d+\.\d+$/)
  const lock = JSON.parse(strFromU8(lockfile))
  if (id === 'vue') {
    assert.equal(manifest.version, release.version)
    assert.equal(manifest.dependencies['better-drag'], local)
    assert.equal(lock.packages[''].dependencies['better-drag'], local)
  } else {
    // Upstream Web starters target npm. The preview ZIP must install from its
    // bundled package while keeping the framework sources and tools unchanged.
    const published = `better-drag@${manifest.dependencies['better-drag']}`
    const recipe = Object.hasOwn(basic, id)
    const install = recipe ? `\n\n    npm install ./${release.filename}` : ''
    let instructions = strFromU8(readme)
      .replaceAll(`npm install ${published}`, `npm install ./${release.filename}`)
      .replaceAll(published, release.filename)
      .replace(
        '\n\n',
        `\n\n本预览版随 ZIP 提供。接入已有项目时，先将 \`${release.filename}\` 复制到项目根目录。\n\nThe preview is bundled. For an existing project, copy \`${release.filename}\` to its root first.${install}\n\n`,
      )
    // The recipe starters also link to the public demo, which is still on the stable release.
    if (recipe) {
      instructions = instructions
        .replace('[try it online]', '[try the stable version online]')
        .replace('[在线体验]', '[在线体验稳定版]')
        .replace('[Gesture handoff]', '[Gesture handoff (stable)]')
        .replace('/tree/main/examples/starters/', `/tree/${revision}/examples/starters/`)
    }
    sources['README.md'] = Buffer.from(instructions)
    manifest.version = release.version
    manifest.dependencies['better-drag'] = local
    lock.version = release.version
    lock.packages[''].version = release.version
    lock.packages[''].dependencies['better-drag'] = local
    sources['package.json'] = json(manifest)
  }
  lock.packages['node_modules/better-drag'] = pinned
  sources['package-lock.json'] = json(lock)
  sources[release.filename] = tarball
  const filename = `better-drag-${id}-starter-${release.version}.zip`
  const bytes =
    id === 'vue'
      ? readFileSync(join(root, '.artifacts', filename))
      : zipSync(sources, { mtime: new Date(2020, 0, 1), level: 9 })
  const unpacked = unzipSync(bytes)
  const expected = Object.keys(sources)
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
const frameworks = starters.filter(({ id }) => !Object.hasOwn(basic, id))
const recipes = starters.filter(({ id }) => Object.hasOwn(basic, id))
const manifest = (group: typeof starters) => ({
  revision,
  projects: Object.fromEntries(group.map(({ id, info }) => [id, info])),
})
const sources = Object.fromEntries(frameworks.map(({ id, source }) => [id, source]))
for (const [name, data] of Object.entries({
  index: manifest(frameworks),
  basic: manifest(recipes),
  sources,
})) {
  writeFileSync(join(destination, `${name}.json`), json(data))
}
