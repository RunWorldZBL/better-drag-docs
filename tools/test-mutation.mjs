import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { json, treeDigest } from './archives.mjs'

// Change a real guide in a disposable copy. Never edit a developer's active checkout.
const copy = mkdtempSync('.artifacts/mutation-')
const path = (...names) => join(copy, ...names)
const run = (...args) => {
  execFileSync(process.execPath, ['tools/build.mjs', ...args], { cwd: copy, stdio: 'pipe' })
  return json(path('.artifacts/built.json'))
}
try {
  for (const file of [
    'index.html',
    'LICENSE',
    'docs/brand',
    'src',
    'pnpm-lock.yaml',
    'package.json',
    'config',
    'vendor',
    'vite.config.ts',
    'tsconfig.json',
    'tools',
    '.artifacts/page-cache',
    '.artifacts/fonts',
    'archives',
  ]) {
    if (existsSync(file)) cpSync(file, path(file), { recursive: true })
  }
  symlinkSync(resolve('node_modules'), path('node_modules'), 'junction')
  mkdirSync(path('.artifacts/examples'), { recursive: true })
  for (const file of globSync('.artifacts/examples/*.{json,js}')) cpSync(file, path(file))
  mkdirSync(path('public'))
  writeFileSync(path('public/local-only.txt'), 'must stay private')
  const article = path('src/content/guide/fr.json')
  const changed = json(article)
  const marker = 'Modification ciblée.'
  changed.movement.sections[0].text.push(marker)
  writeFileSync(article, JSON.stringify(changed))
  const warm = run()
  assert.equal(warm.rendered, 1)
  assert.equal(warm.searchRendered, 1)
  const dir = path('dist/v', warm.version)
  assert.ok(!existsSync(join(dir, 'local-only.txt')))
  assert.ok(readFileSync(join(dir, 'fr/guide/movement/index.html'), 'utf8').includes(marker))
  // Localized performance copy is shared by this one report and its search index.
  const labels = path('src/content/performance.json')
  const reportText = json(labels)
  const reportMarker = 'Mesures locales'
  reportText.fr.compare = reportMarker
  writeFileSync(labels, JSON.stringify(reportText))
  const comparison = run()
  assert.equal(comparison.rendered, 1)
  assert.equal(comparison.searchRendered, 1)
  assert.ok(readFileSync(join(dir, 'fr/performance/index.html'), 'utf8').includes(reportMarker))
  assert.ok(
    json(join(dir, 'search/fr.json')).some(
      (i) => i.label === reportMarker && i.anchor === 'compare',
    ),
  )
  // A migration edit refreshes only the affected page and its localized search index.
  const history = path('src/content/versions.json')
  const notes = json(history)
  const revision = 'Mise à jour locale.'
  const upgrade = warm.version === '1.0.0-dev.4' ? 'upgradeFromDev3' : 'upgradeFromDev2'
  notes.fr[upgrade] += ' ' + revision
  writeFileSync(history, JSON.stringify(notes))
  const migrated = run()
  assert.equal(migrated.rendered, 1, 'Only the French migration guide changed')
  assert.equal(migrated.searchRendered, 1)
  assert.ok(
    json(join(dir, 'search/fr.json')).some(
      (i) =>
        i.page === 'versions' &&
        i.anchor === 'migration' &&
        i.content.includes('mise a jour locale.'),
    ),
  )
  assert.ok(readFileSync(join(dir, 'fr/versions/index.html'), 'utf8').includes(revision))
  // Without a matching package, simulator results must not carry forward.
  const checks = path('src/content/simulator-checks.json')
  const verified = json(checks)
  if (verified[warm.version]) {
    delete verified[warm.version]
    writeFileSync(checks, JSON.stringify(verified))
    const unchecked = run()
    assert.equal(unchecked.rendered, Object.keys(reportText).length)
    assert.equal(unchecked.searchRendered, 0)
  }
  // A change to the shared placeholder must invalidate the static gallery too.
  const gallery = path('src/pages/Gallery.tsx')
  writeFileSync(
    gallery,
    readFileSync(gallery, 'utf8').replace('className="thumbnail"', 'className="thumbnail probe"'),
  )
  const edited = run()
  const locales = Object.keys(json(path('config/locales.json')).locales)
  assert.equal(edited.rendered, locales.length)
  assert.equal(edited.searchRendered, 0)
  for (const locale of locales)
    assert.ok(
      readFileSync(join(dir, locale, 'examples/index.html'), 'utf8').includes('thumbnail probe'),
    )
  const full = run('--full')
  assert.equal(full.treeSha256, edited.treeSha256, 'An edit rebuilt the wrong set of pages')
  const good = treeDigest(path('dist'))
  const entry = path('index.html')
  writeFileSync(
    entry,
    readFileSync(entry, 'utf8').replace('</body>', '<a href="/missing-file">Broken</a></body>'),
  )
  const bad = spawnSync(process.execPath, ['tools/build.mjs'], { cwd: copy, encoding: 'utf8' })
  assert.notEqual(bad.status, 0, 'broken link reached dist')
  assert.match(bad.stderr, /missing-file/)
  assert.equal(treeDigest(path('dist')), good, 'The last good version must survive a broken link')
  assert.deepEqual(json(path('.artifacts/built.json')), full)
  console.log(
    'Guide, report, migration and gallery edits updated only their pages and affected indexes. A broken link preserved the previous build.',
  )
} finally {
  rmSync(copy, { force: true, recursive: true })
}
