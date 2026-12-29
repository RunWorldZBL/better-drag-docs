import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { strFromU8, unzipSync } from 'fflate'
import release from '../vendor/artifact.json' with { type: 'json' }
import basic from '../vendor/starters/basic.json' with { type: 'json' }
import index from '../vendor/starters/index.json' with { type: 'json' }
import sources from '../vendor/starters/sources.json' with { type: 'json' }

test('Recipes and the framework guide list separate starters at the same revision', () => {
  assert.match(index.revision, /^[0-9a-f]{40}$/)
  assert.equal(index.revision, release.revision)
  assert.equal(basic.revision, release.revision)
  assert.deepEqual(Object.keys(index.projects), ['vue', 'angular', 'svelte', 'solid'])
  assert.deepEqual(Object.keys(sources), Object.keys(index.projects))
  assert.deepEqual(Object.keys(basic.projects), ['typescript', 'react'])
})

test('all six starters use the same pinned local package', () => {
  const dependencies = {
    vue: 'vue',
    angular: '@angular/core',
    svelte: 'svelte',
    solid: 'solid-js',
    typescript: 'typescript',
    react: 'react',
  }
  const projects = { ...index.projects, ...basic.projects }
  for (const id of Object.keys(dependencies) as (keyof typeof dependencies)[]) {
    const { filename, entry, sha256, version } = projects[id]
    const bytes = readFileSync(`vendor/starters/${filename}`)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256)
    const files = unzipSync(bytes)
    const text = (name: string) => {
      const data = files[name]
      assert.ok(data, name)
      return strFromU8(data)
    }
    if (id === 'react' || id === 'typescript') {
      assert.ok(text('README.md').includes(`/tree/${release.revision}/examples/starters/${id}`))
      assert.ok(
        text(entry).includes(id === 'react' ? "from 'better-drag/react'" : "from 'better-drag'"),
      )
    } else assert.equal(text(entry).trimEnd(), sources[id])
    const pkg = JSON.parse(text('package.json'))
    const lock = JSON.parse(text('package-lock.json')).packages
    assert.deepEqual(
      Object.keys(files).filter((name) => name.endsWith('.tgz')),
      [release.filename],
    )
    const local = files[release.filename]
    assert.ok(local)
    assert.equal(createHash('sha256').update(local).digest('hex'), release.sha256)
    assert.equal(pkg.dependencies['better-drag'], `file:./${release.filename}`)
    assert.deepEqual(lock[''].dependencies, pkg.dependencies)
    const pinned = lock['node_modules/better-drag']
    assert.equal(pinned.version, release.version)
    assert.equal(pinned.resolved, `file:${release.filename}`)
    assert.equal(pinned.integrity, `sha512-${createHash('sha512').update(local).digest('base64')}`)
    const deps = id === 'typescript' ? pkg.devDependencies : pkg.dependencies
    assert.equal(deps[dependencies[id]], version)
    assert.equal(lock[`node_modules/${dependencies[id]}`].version, version)
    assert.ok(text('README.md').includes(release.filename))
    assert.doesNotMatch(text('README.md'), /npm install better-drag@/)
    assert.equal(pkg.dependencies['@better-drag/vue'], undefined)
    assert.equal(lock['node_modules/@better-drag/vue'], undefined)
    if (id === 'vue') assert.match(sources[id], /from 'better-drag\/vue'/)
    else {
      assert.ok(text('README.md').includes(`npm install ./${release.filename}`))
      assert.equal(lock['node_modules/vue'], undefined)
    }
  }
})
