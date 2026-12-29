import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { strFromU8, unzipSync } from 'fflate'
import release from '../vendor/artifact.json' with { type: 'json' }
import index from '../vendor/starters/index.json' with { type: 'json' }
import sources from '../vendor/starters/sources.json' with { type: 'json' }

test('guide code and downloads match the tested projects and the stable Web package', () => {
  assert.match(index.revision, /^[0-9a-f]{40}$/)
  const dependencies = { vue: 'vue', angular: '@angular/core', svelte: 'svelte', solid: 'solid-js' }
  assert.deepEqual(Object.keys(index.projects), Object.keys(dependencies))
  for (const id of Object.keys(dependencies) as (keyof typeof dependencies)[]) {
    const { filename, entry, sha256, version } = index.projects[id]
    const bytes = readFileSync(`vendor/starters/${filename}`)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256)
    const files = unzipSync(bytes)
    const text = (name: string) => {
      const data = files[name]
      assert.ok(data, name)
      return strFromU8(data)
    }
    assert.equal(text(entry).trimEnd(), sources[id])
    const pkg = JSON.parse(text('package.json'))
    const lock = JSON.parse(text('package-lock.json')).packages
    assert.equal(pkg.dependencies['better-drag'], release.version)
    assert.equal(lock['node_modules/better-drag'].version, release.version)
    assert.equal(pkg.dependencies[dependencies[id]], version)
    assert.equal(lock[`node_modules/${dependencies[id]}`].version, version)
    if (id === 'vue') {
      const local = pkg.dependencies['@better-drag/vue']
      assert.match(local, /^file:\.\/better-drag-vue-[\w.-]+\.tgz$/)
      const adapter = files[local.slice('file:./'.length)]
      assert.ok(adapter)
      const integrity = createHash('sha512').update(adapter).digest('base64')
      assert.equal(lock['node_modules/@better-drag/vue'].integrity, `sha512-${integrity}`)
    }
  }
})
