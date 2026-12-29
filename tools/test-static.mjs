import assert from 'node:assert/strict'
import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { normalize } from '../src/app/search-query.ts'
import { newestReleaseFirst } from '../src/app/version.ts'
import { fileHash } from './archives.mjs'
import { regions } from './font-text.mjs'
import { browserFiles, verifySlimPreview } from './promotion.mjs'
import { canonical, cover, sitemap } from './public-links.ts'
import { readComparisons } from './report-data.ts'

const output = process.argv[2] ?? 'dist'
const mount = process.argv[3] ?? ''

const read = (file) => readFileSync(file, 'utf8')
const json = (file) => JSON.parse(read(file))
const pin = json('vendor/artifact.json')
const library = 'https://github.com/RunWorldZBL/better-drag'
const docs = library + '-docs'
const packagePath = json('package.json').devDependencies['better-drag'].slice('file:'.length)
const publicArchive = 'https://registry.npmjs.org/better-drag/-/better-drag-1.0.0.tgz'
const publicPackage = 'https://www.npmjs.com/package/better-drag/v/1.0.0'
assert.equal(packagePath, `vendor/${pin.sha256.slice(0, 16)}/${pin.filename}`)
assert.equal(pin.version, json('package.json').version)
verifySlimPreview(pin, readFileSync(packagePath))
const { summary, hashes } = readComparisons('vendor', pin.version)
assert.deepEqual(hashes, pin.comparisons)
assert.deepEqual(summary, json('vendor/summary.json'))
const { versions: measured, previousGzip } = json('vendor/summary.json')
const communityLinks = new Set([
  `${library}/issues/new?template=showcase.yml`,
  `${library}/discussions/categories/q-a`,
  `${library}/releases/tag/v1.0.0`,
  `${library}/tree/main/examples/starters/typescript`,
  `${library}/tree/main/examples/starters/react`,
])
const starters = json('vendor/starters/index.json')
const basic = json('vendor/starters/basic.json')
assert.equal(basic.revision, pin.revision)
for (const id of Object.keys(basic.projects))
  communityLinks.add(`${library}/tree/${basic.revision}/examples/starters/${id}`)
const starterLinks = new Set(
  Object.keys(starters.projects).map(
    (id) => `${library}/tree/${starters.revision}/examples/starters/${id}`,
  ),
)
const releaseDirectory = `${pin.revision}/browser/${pin.version}`
const browserDownloads = new Set([
  `${library}/tree/${releaseDirectory}`,
  ...[...browserFiles, 'SHA256SUMS'].map((file) => `${library}/raw/${releaseDirectory}/${file}`),
])
const sources = new Set([
  library,
  docs,
  `${library}/commit/${pin.revision}`,
  `${library}/tree/${pin.revision}`,
  ...Object.values(measured).map(({ revision }) => `${library}/commit/${revision}`),
])
const catalog = json(join(output, 'versions.json'))
if (!mount) assert.equal(catalog[0].version, '1.0.0', 'Archive labels the first entry as stable')
const versions = catalog.toSorted(newestReleaseFirst)
const vueRevision = versions.find((entry) => entry.version === '1.1.0-dev.0')?.revision
const archivedStarters = new Set(
  ['react', 'typescript', 'vue', 'angular', 'svelte', 'solid'].map(
    (id) => `${library}/tree/${vueRevision}/examples/starters/${id}`,
  ),
)
const simulatorChecks = json('src/content/simulator-checks.json')
const reports = json('src/content/performance.json')
const versionNotes = json('src/content/versions.json')
assert.equal(versions[0].version, pin.version)
assert.equal(versions[0].revision, pin.revision)
assert.equal(new Set(versions.map((v) => v.version)).size, versions.length)
if (!mount) {
  assert.deepEqual(
    versions.map((entry) => entry.version),
    [
      '1.1.0-dev.1',
      '1.1.0-dev.0',
      '1.0.0',
      '1.0.0-dev.4',
      '1.0.0-dev.3',
      '1.0.0-dev.2',
      '1.0.0-dev.1',
      '1.0.0-dev.0',
    ],
  )
  assert.equal(versions[3].version, measured.after.version)
  const previous = versions.find((entry) => entry.version === measured.before.version)
  assert.ok(previous)
  assert.equal(previous.version, measured.before.version)
  assert.equal(previous.revision, measured.before.revision)
  const archive = json(join(output, 'v', previous.version, 'release.json'))
  assert.deepEqual(
    previousGzip,
    Object.fromEntries(Object.entries(archive.sizes).map(([name, entry]) => [name, entry.gzip])),
  )
}
if (mount) {
  assert.equal(versions.length, 1, 'Pages serves a single release')
  for (const file of readdirSync(output, { recursive: true, withFileTypes: true })) {
    const path = relative(output, join(file.parentPath, file.name))
    if (path === 'sitemap.xml' && file.isFile()) continue
    if (path === '.nojekyll' && file.isFile()) continue
    assert.ok(!file.name.startsWith('.'), path)
    if (file.isDirectory()) continue
    assert.ok(file.isFile() && /\.(html|js|css|woff2|png|json|txt)$/.test(file.name), file.name)
  }
  // The Pages build omits migration notes for the full multi-version site.
  const client = globSync(`${output}/v/${pin.version}/assets/*.js`).map(read).join('\n')
  for (const notes of Object.values(versionNotes))
    for (const [name, value] of Object.entries(notes))
      if (name.startsWith('upgrade'))
        assert.ok(!client.includes(value), `Private migration text leaked to public JS: ${name}`)
  assert.equal(read(join(output, '.nojekyll')), '')
  assert.equal(fileHash(join(output, 'cover.png')), fileHash('docs/brand/cover.png'))
  const paths = globSync(`${output}/v/${pin.version}/*/**/index.html`).map(
    (path) =>
      mount + '/' + relative(output, path).split(sep).join('/').slice(0, -'index.html'.length),
  )
  assert.equal(read(join(output, 'sitemap.xml')), sitemap(paths))
}
const count = json('src/generated/api.json').length
const locales = Object.keys(json('config/locales.json').locales)
for (const version of versions) {
  const dir = `${output}/v/${version.version}`
  const base = `${mount}/v/${version.version}/`
  if (version === versions[0]) {
    const assets = globSync(`${dir}/assets/*.css`).map(read).join('\n')
    assert.equal(
      globSync(`${dir}/assets/remixicon*.woff2`).length,
      0,
      'The complete icon font reached the client',
    )
    const icons = assets.match(/data:font\/woff2;base64,([a-zA-Z0-9+/=]+)/)?.[1]
    assert.ok(icons, 'Missing font subset')
    const bytes = Buffer.from(icons, 'base64')
    assert.equal(bytes.toString('ascii', 0, 4), 'wOF2')
    assert.ok(bytes.length < 24 * 1024, 'Icon subset exceeds 24 KiB')
    assert.match(assets, /\.ri-arrow-right-line:/)
    assert.doesNotMatch(assets, /\.ri-24-hours-fill:/)
    console.log('Local WOFF2 icon subset', bytes.length, 'bytes')
  }
  assert.ok(existsSync(join(dir, 'index.html')))
  for (const locale of locales) {
    for (const page of [
      '',
      'guide/start/',
      'guide/react/',
      'guide/native/',
      'api/DragOptions/',
      'examples/',
      ...(version === versions[0] ? ['recipes/', 'showcase/', 'guide/frameworks/'] : []),
      'lab/free/',
      'inspector/',
      'performance/',
      'versions/',
    ]) {
      const source = read(`${dir}/${locale}/${page}index.html`)
      assert.match(source, new RegExp(`<html lang="${locale}"`))
      assert.ok(source.includes(`href="${base}${locale}/guide/`))
      assert.ok(source.includes(`src="${base}assets/`))
      assert.ok(source.includes('<h1'))
      assert.doesNotMatch(source, /\/vendor\/|\/src\/main|\/Users\/|<template data-(?:msg|dgst)=/)
      assert.equal(source.includes('<title>'), true)
      if (page === 'guide/frameworks/') {
        for (const [id, project] of Object.entries(starters.projects)) {
          assert.ok(source.includes(`id="${id}"`) && source.includes(project.version))
          assert.ok(
            source.includes(`href="${library}/tree/${starters.revision}/examples/starters/${id}"`),
          )
          assert.equal(source.includes(`download="${project.filename}"`), !mount)
        }
      }
      if (page === 'recipes/') {
        for (const [id, project] of Object.entries(basic.projects)) {
          assert.ok(
            source.includes(`href="${library}/tree/${pin.revision}/examples/starters/${id}"`),
          )
          assert.equal(source.includes(`download="${project.filename}"`), !mount)
          if (!mount)
            assert.equal(fileHash(join(dir, 'starters', project.filename)), project.sha256)
        }
        assert.ok(source.includes('data-lab-layout="grip"'), 'Missing board scroll hint')
        assert.ok(source.includes('class="tool-swatches tool-paired"'), 'Missing paired preview')
        assert.equal(source.match(/class="skeleton tool-sample"/g)?.length, 3)
      }
      if (!mount && page === 'guide/start/')
        assert.ok(source.includes(`better-drag-${version.version}.tgz`))
      if (version === versions[0] && ['guide/start/', 'versions/'].includes(page)) {
        const text = source.replace(/<[^>]+>/g, '')
        assert.ok(
          source.includes(`href="${publicPackage}"`),
          `${locale}/${page} → ${publicPackage}`,
        )
        assert.ok(text.includes(`npm install better-drag@1.0.0`), page)
        if (mount) assert.ok(source.includes(`href="${publicArchive}"`), page)
        else assert.ok(source.includes(`download="${pin.filename}"`), page)
        if (page === 'guide/start/') assert.ok(text.includes(`/assets/better-drag.min.js`))
        if (page === 'guide/start/' || !mount) {
          for (const url of browserDownloads) {
            assert.ok(source.includes(`href="${url}"`), `${locale}/${page} → ${url}`)
          }
          assert.ok(!text.includes('node_modules/better-drag/dist'))
        }
        assert.equal(text.includes(`npm install ./${pin.filename}`), !mount, page)
      }
      if (mount && ['guide/react/', 'guide/native/', 'lab/free/'].includes(page))
        assert.ok(source.includes(`href="${base}${locale}/guide/start/#setup"`), page)
      if (version === versions[0] && page === 'versions/')
        assert.ok(source.includes(`href="${library}/commit/${pin.revision}"`), locale)
      if (version === versions[0] && page === 'performance/') {
        assert.ok(source.includes(`href="${library}/tree/${pin.revision}"`), locale)
        for (const { revision } of Object.values(measured))
          assert.ok(source.includes(`href="${library}/commit/${revision}"`), revision)
        assert.ok(source.includes(`data-package-bytes="${pin.packageBytes}"`), locale)
        for (const entry of ['./core', './web', './react', './vue', './full']) {
          assert.ok(source.includes(`data-entry-size="${entry}"`), locale)
          assert.ok(source.includes(`<dd title="${pin.sizes[entry].gzip} B"`), entry)
        }
        assert.ok(source.includes(reports[locale].lead), `${locale} measurement origin`)
        assert.ok(source.includes(reports[locale].repeatNote), `${locale} repeated measurements`)
        assert.equal(
          source.includes(reports[locale].simulators),
          simulatorChecks[pin.version] === pin.sha256,
          `${locale}: simulator results must match the installed package`,
        )
        for (const id of ['compare', 'display', 'peers', 'local']) {
          assert.ok(
            source.includes(`id="${id}"`) && source.includes(`href="#${id}"`),
            `${locale}: no ${id} section`,
          )
        }
        for (const kind of ['pan', 'list', 'cross', 'virtual', 'grid', 'drag'])
          assert.ok(
            source.includes(`data-case="${kind}"`),
            `${locale}: no static results for ${kind}`,
          )
        for (const name of [
          'performance',
          'soak',
          'scale',
          'display',
          'comparison',
          'release-cost',
        ])
          assert.ok(source.includes(`download="${name}-${measured.after.version}.json"`))
      }
      if (page === 'lab/free/') assert.ok(source.includes('class="sample-preview"'))
      if (page === 'api/DragOptions/')
        assert.ok(source.includes('id="DragOptions.axis"') && source.includes('class="signature"'))
    }
    assert.ok(read(`${dir}/${locale}/api/react-Draggable/index.html`).includes('>Draggable</'))
    assert.ok(read(`${dir}/${locale}/api/draggable/index.html`).includes('>draggable</'))
    const results = json(`${dir}/search/${locale}.json`)
    assert.ok(results.some((x) => x.anchor === 'DragOptions.axis'))
    assert.ok(results.some((x) => x.id === 'free'))
    if (version === versions[0]) {
      for (const id of Object.keys(starters.projects))
        assert.ok(
          results.some((item) => item.id === 'frameworks' && item.anchor === id),
          `${locale}/${id}`,
        )
      const history = read(`${dir}/${locale}/versions/index.html`)
      const labels = json(`src/locales/${locale}.json`)
      const previewLink = history.match(/<a[^>]*data-version="1\.1\.0-dev\.1"[^>]*>([\s\S]*?)<\/a>/)
      assert.ok(previewLink?.[1].includes(labels['versions.preview']), locale)
      const note = versionNotes[locale]
      const updates = results.find((item) => item.page === 'versions' && item.anchor === 'changes')
      const migration = results.find(
        (item) => item.page === 'versions' && item.anchor === 'migration',
      )
      assert.ok(
        history.includes('id="changes"') && updates?.content.includes(normalize(note.scaleChanges)),
        locale,
      )
      for (const value of [
        note.browserChanges,
        note.vueChanges,
        note.stableChanges,
        note.releaseChanges,
      ]) {
        assert.ok(updates.content.includes(normalize(value)), locale)
        assert.ok(history.includes(value), locale)
      }
      assert.ok(
        results.some(
          (item) =>
            item.anchor === 'setup' && item.content.includes(`npm install better-drag@1.0.0`),
        ),
        locale,
      )
      assert.ok(
        results.some(
          (item) =>
            item.anchor === 'compare' && item.content.includes(normalize(reports[locale].lead)),
        ),
        locale,
      )
      assert.equal(Boolean(migration), !mount, locale)
      assert.equal(history.includes('id="migration"'), !mount, locale)
      const upgrade = note.upgradeFromVue
      if (mount)
        assert.ok(!results.some((item) => item.content.includes(normalize(upgrade))), locale)
      else assert.ok(migration.content.includes(normalize(upgrade)), locale)
      for (const anchor of ['bundles', 'compare', 'local', 'peers', 'display']) {
        assert.ok(
          results.some((item) => item.page === 'performance' && item.anchor === anchor),
          `${locale} search: ${anchor}`,
        )
      }
    }
    if (version === versions[0])
      assert.equal(globSync(`${dir}/${locale}/api/*/index.html`).length, count)
  }
}
console.log(
  'Pre-rendered documents, examples, search indexes and version links checked.',
  versions.length,
  'versions.',
  locales.length,
  'languages.',
)

const outputFiles = new Set(
  globSync('v/**/*', { cwd: output, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((file) => `/${relative(output, join(file.parentPath, file.name)).split(sep).join('/')}`),
)
// Device fonts cannot be assumed, including locale-sensitive spaces and math.
const coverage = json('vendor/fonts/coverage.json')
const alphabets = new Map(
  locales.map((locale) => {
    const keys = ['sans', 'display', 'mono', 'math', 'indices', 'cyrillic', regions[locale]]
    return [locale, new Set(keys.map((key) => coverage[key + '.woff2'] ?? '').join(''))]
  }),
)
const anchors = new Map()
let links = 0
const targets = new Map()
for (const path of outputFiles) {
  if (!path.endsWith('/index.html')) continue
  const source = read(`${output}${path}`)
  const current = path.startsWith(`/v/${pin.version}/`)
  const publicPage =
    mount && path !== '/index.html'
      ? canonical(
          mount +
            (path === `/v/${pin.version}/index.html`
              ? `/v/${pin.version}/en/`
              : path.slice(0, -'index.html'.length)),
        )
      : ''
  if (publicPage) {
    assert.ok(source.includes(`<link rel="canonical" href="${publicPage}">`), path)
    assert.ok(source.includes(`<meta property="og:image" content="${cover}">`), path)
  }
  const stableArchive = path.startsWith('/v/1.0.0/')
  const vueArchive = path.startsWith('/v/1.1.0-dev.0/')
  const installation =
    (current || stableArchive || vueArchive) &&
    /\/(guide(?:\/start)?|versions)\/index\.html$/.test(path)
  if (mount) {
    const checked = installation ? source.replace(`href="${publicArchive}"`, '') : source
    assert.doesNotMatch(checked, /data-download=|\.tgz|\/vendor\/|\/Users\//, path)
  }
  if (current) {
    assert.ok(source.includes(`href="${library}"`) && source.includes(`href="${docs}"`), path)
    const alphabet = alphabets.get(source.match(/<html lang="([^"]+)"/)?.[1])
    const text = source.split('<body>')[1].replace(/<[^>]+>/g, '')
    const missing = [...new Set(text)].filter((c) => c.codePointAt(0) >= 32 && !alphabet.has(c))
    assert.ok(
      !missing.length,
      `${path}: missing glyphs ${missing.map((c) => 'U+' + c.codePointAt(0).toString(16)).join(' ')}`,
    )
  }
  const ids = Array.from(source.matchAll(/\sid="([^"]+)"/g), (m) => m[1])
  const unique = new Set(ids)
  assert.equal(unique.size, ids.length, `Repeated HTML id on ${path}`)
  anchors.set(path, unique)
  const prefix = `${path.split('/').slice(0, 3).join('/')}/`
  for (const match of source.matchAll(/\s(href|src)="([^"]+)"/g)) {
    const [, attr, target] = match
    links++
    if (attr === 'href' && target.startsWith('https://')) {
      if (
        mount &&
        source.startsWith('<link rel="canonical" ', source.lastIndexOf('<', match.index))
      ) {
        assert.equal(target, publicPage || canonical(`${mount}/v/${pin.version}/en/`))
        continue
      }
      // External navigation is opt-in. A script, preload or stylesheet may never use these URLs.
      assert.ok(source.startsWith('<a ', source.lastIndexOf('<', match.index)), path)
      if (current && installation && browserDownloads.has(target)) continue
      if (
        vueArchive &&
        /\/(recipes|guide\/frameworks)\/index\.html$/.test(path) &&
        archivedStarters.has(target)
      )
        continue
      if (installation && (target === publicPackage || (mount && target === publicArchive)))
        continue
      if (
        (current || stableArchive || vueArchive) &&
        /\/(recipes|showcase)\/index\.html$/.test(path) &&
        communityLinks.has(target)
      )
        continue
      if (current && path.endsWith('/guide/frameworks/index.html') && starterLinks.has(target))
        continue
      if (
        stableArchive &&
        path.endsWith('/guide/frameworks/index.html') &&
        /^https:\/\/github\.com\/RunWorldZBL\/better-drag\/tree\/[a-f0-9]{40}\/examples\/starters\/(vue|angular|svelte|solid)$/.test(
          target,
        )
      )
        continue
      const archived =
        !mount &&
        !current &&
        /^https:\/\/github\.com\/RunWorldZBL\/better-drag\/(commit|tree)\/[a-f0-9]{40}$/.test(
          target,
        )
      assert.ok(sources.has(target) || archived, `${path} → ${target}`)
      continue
    }
    if (target.startsWith('#')) {
      assert.ok(unique.has(target.slice(1)), `${path} → ${target}`)
      continue
    }
    assert.ok(target.startsWith(mount + prefix), `${path} → ${target}`)
    targets.set(target.slice(mount.length), path)
  }
}
for (const [target, origin] of targets) {
  const [address, anchor] = target.split('#')
  const base = address.split('?')[0]
  const path = base.endsWith('/') ? `${base}index.html` : base
  assert.ok(outputFiles.has(path), `${origin} → ${target}`)
  if (anchor) assert.ok(anchors.get(path)?.has(anchor), `${origin} → ${target}`)
}
console.log('Checked', links, 'local and repository links in', anchors.size, 'pages')
