import assert from 'node:assert/strict'
import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

import { packageSource } from '../src/app/package-source.ts'
import { normalize } from '../src/app/search-query.ts'
import { regions } from './font-text.mjs'

const output = process.argv[2] ?? 'dist'
const mount = process.argv[3] ?? ''

const read = (file) => readFileSync(file, 'utf8')
const json = (file) => JSON.parse(read(file))
const pin = json('vendor/artifact.json')
const library = 'https://github.com/RunWorldZBL/better-drag'
const docs = library + '-docs'
const packagePath = json('package.json').devDependencies['better-drag'].slice('file:'.length)
const publicPackage = `${docs}/raw/${packageSource.revision}/${packagePath}`
const { versions: measured, previousGzip } = json('vendor/summary.json')
const sources = new Set([
  library,
  docs,
  `${library}/commit/${pin.revision}`,
  `${library}/tree/${pin.revision}`,
  ...Object.values(measured).map(({ revision }) => `${library}/commit/${revision}`),
])
const versions = json(join(output, 'versions.json'))
const simulatorChecks = json('src/content/simulator-checks.json')
const reports = json('src/content/performance.json')
const versionNotes = json('src/content/versions.json')
assert.equal(versions[0].version, pin.version)
assert.equal(versions[0].revision, pin.revision)
assert.equal(new Set(versions.map((v) => v.version)).size, versions.length)
if (!mount) {
  const previous = versions[1]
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
  assert.match(packageSource.revision, /^[0-9a-f]{40}$/)
  assert.equal(packageSource.sha256, pin.sha256, 'Pin the docs commit that contains this package')
  assert.equal(packagePath, `vendor/${pin.sha256.slice(0, 16)}/${pin.filename}`)
  for (const file of readdirSync(output, { recursive: true, withFileTypes: true })) {
    const path = relative(output, join(file.parentPath, file.name))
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
      assert.doesNotMatch(
        source.replace(publicPackage, ''),
        /\/vendor\/|\/src\/main|\/Users\/|<template data-(?:msg|dgst)=/,
      )
      assert.equal(source.includes('<title>'), true)
      if (!mount && page === 'guide/start/')
        assert.ok(source.includes(`better-drag-${version.version}.tgz`))
      if (version === versions[0] && ['guide/start/', 'versions/'].includes(page)) {
        const target = mount ? `href="${publicPackage}"` : `download="${pin.filename}"`
        assert.ok(source.includes(target), `${locale}/${page} → ${target}`)
        assert.ok(source.replace(/<[^>]+>/g, '').includes(`npm install ./${pin.filename}`), page)
      }
      if (mount && ['guide/react/', 'guide/native/', 'lab/free/'].includes(page))
        assert.ok(source.includes(`href="${base}${locale}/guide/start/#setup"`), page)
      if (version === versions[0] && page === 'versions/')
        assert.ok(source.includes(`href="${library}/commit/${pin.revision}"`), locale)
      if (version === versions[0] && page === 'performance/') {
        assert.ok(source.includes(`href="${library}/tree/${pin.revision}"`), locale)
        for (const { revision } of Object.values(measured))
          assert.ok(source.includes(`href="${library}/commit/${revision}"`), revision)
        if (pin.version === '1.0.0-dev.4')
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
        for (const name of ['scale', 'display', 'comparison', 'release-cost'])
          assert.ok(source.includes(`download="${name}-${pin.version}.json"`))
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
      const history = read(`${dir}/${locale}/versions/index.html`)
      const note = versionNotes[locale]
      const updates = results.find((item) => item.page === 'versions' && item.anchor === 'changes')
      const migration = results.find(
        (item) => item.page === 'versions' && item.anchor === 'migration',
      )
      assert.ok(
        history.includes('id="changes"') && updates?.content.includes(normalize(note.scaleChanges)),
        locale,
      )
      assert.equal(
        updates.content.includes(normalize(note.releaseChanges)),
        pin.version === '1.0.0-dev.4',
        locale,
      )
      assert.equal(Boolean(migration), !mount, locale)
      assert.equal(history.includes('id="migration"'), !mount, locale)
      const upgrade = pin.version === '1.0.0-dev.4' ? note.upgradeFromDev3 : note.upgradeFromDev2
      if (mount)
        assert.ok(!results.some((item) => item.content.includes(normalize(upgrade))), locale)
      else assert.ok(migration.content.includes(normalize(upgrade)), locale)
      for (const anchor of ['compare', 'local', 'peers', 'display']) {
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
  const installation = mount && /\/(guide(?:\/start)?|versions)\/index\.html$/.test(path)
  if (mount) {
    const checked = installation
      ? source.replace(publicPackage, '').replaceAll(pin.filename, '')
      : source
    assert.doesNotMatch(checked, /data-download=|\.tgz|\/vendor\/|\/Users\//, path)
  }
  const current = path.startsWith(`/v/${pin.version}/`)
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
      // External navigation is opt-in. A script, preload or stylesheet may never use these URLs.
      assert.ok(source.startsWith('<a ', source.lastIndexOf('<', match.index)), path)
      if (installation && target === publicPackage) continue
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
