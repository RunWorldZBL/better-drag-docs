import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname } from 'node:path'
import { build, createServer } from 'vite'
import { stableVersion } from '../src/app/package-source.ts'
import {
  entries,
  fileHash,
  filesDigest,
  json,
  restoreArchives,
  sha,
  treeDigest,
  validVersion,
} from './archives.mjs'
import { articleFont, notices as fontNotices } from './fonts.mjs'
import { inlineScript } from './inline.ts'
import { canonical, cover, sitemap } from './public-links.ts'

const read = (file) => readFileSync(file, 'utf8')
const write = (file, body) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, body)
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const pin = json('vendor/artifact.json')
const siteRevision = existsSync('.git') ? git('rev-parse', 'HEAD') : null
const clean = !!siteRevision && !git('status', '--porcelain')
const full = process.argv.includes('--full')
const version = validVersion(pin.version)
const pages = process.argv.includes('--pages')
const mount = pages ? '/better-drag-site' : ''
const define = { 'import.meta.env.SITE_MOUNT': JSON.stringify(mount) }
const versionPath = `/v/${version}/`
const base = mount + versionPath
const output = pages ? '.artifacts/pages' : 'dist'
const cache = pages ? '.artifacts/pages-cache' : '.artifacts/page-cache'
mkdirSync(cache, { recursive: true })
const stage = mkdtempSync('.artifacts/site-')
const dir = stage + versionPath
const renderCount = { rendered: 0, reused: 0, searchRendered: 0, searchReused: 0 }
const retained = new Set()
async function cached(key, compute, kind = 'html') {
  const file = `${cache}/${sha(JSON.stringify(key))}.${kind}`
  retained.add(file)
  const hit = !full && existsSync(file)
  const value = hit ? read(file) : await compute()
  if (!hit) write(file, value)
  if (kind === 'html') renderCount[hit ? 'reused' : 'rendered']++
  else renderCount[hit ? 'searchReused' : 'searchRendered']++
  return value
}
const hashFiles = (...patterns) =>
  sha(
    JSON.stringify(
      globSync(patterns)
        .sort()
        .map((file) => [file, fileHash(file)]),
    ),
  )
const textOnly = (html) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
const attribute = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')

async function bundle() {
  await build({
    base,
    define,
    plugins: [
      pages && {
        name: 'public-release-notes',
        enforce: 'pre',
        transform(source, id) {
          if (!id.endsWith('/src/content/versions.json')) return
          const notes = JSON.parse(source)
          for (const locale of Object.values(notes))
            for (const field of Object.keys(locale))
              if (field.startsWith('upgrade')) delete locale[field]
          return JSON.stringify(notes)
        },
      },
    ],
    logLevel: 'warn',
    build: {
      outDir: dir,
      emptyOutDir: true,
      assetsInlineLimit: 0,
      cssCodeSplit: true,
      manifest: true,
    },
  })
  const manifest = json(`${dir}.vite/manifest.json`)
  function asset(extension) {
    const match = Object.values(manifest).find((item) => item.file.endsWith(extension))
    assert.ok(match, `Missing bundled asset ${extension}`)
    return base + match.file
  }
  // Vite can emit a globbed asset even when the download UI is tree-shaken.
  if (pages) {
    for (const file of globSync(`${dir}assets/*.tgz`)) {
      assert.equal(fileHash(file), pin.sha256)
      rmSync(file)
    }
  }
  if (!pages) {
    const starters = ['index', 'basic'].flatMap((name) =>
      Object.values(json(`vendor/starters/${name}.json`).projects),
    )
    for (const { filename, sha256 } of starters) {
      const input = `vendor/starters/${filename}`
      assert.equal(fileHash(input), sha256, filename)
      write(`${dir}starters/${filename}`, readFileSync(input))
    }
  }
  const tarball = pages ? undefined : asset('.tgz')
  function evidence(name, digest) {
    const entry = Object.values(manifest).find(
      (item) => item.file.includes(`/${name}-`) && item.file.endsWith('.json'),
    )
    assert.ok(entry, `Missing ${name} evidence`)
    const url = base + entry.file
    assert.equal(fileHash(dir + entry.file), digest, `Mismatched ${name} data`)
    return url
  }
  const performanceUrl = evidence('performance', pin.measurement)
  const soakUrl = evidence('soak', pin.soak)
  const releaseCostUrl = evidence('release-cost', pin.comparisons['release-cost'])
  const scaleUrl = evidence('scale', pin.comparisons.scale)
  const displayUrl = evidence('display', pin.comparisons.display)
  const comparisonUrl = evidence('comparison', pin.comparisons.comparison)
  if (tarball) assert.equal(fileHash(stage + tarball.slice(mount.length)), pin.sha256)
  const template = read(`${dir}index.html`)
  // Vite imports styles on navigation. The initial pre-render must have the
  // same styles before the browser paints, even if JavaScript is disabled.
  function templateFor(page, locale, families) {
    const name = page === 'api' ? 'Reference' : page[0].toUpperCase() + page.slice(1)
    const visited = new Set()
    const styles = new Set()
    function collect(key) {
      if (visited.has(key)) return
      visited.add(key)
      const chunk = manifest[key]
      assert.ok(chunk, `Missing build entry: ${key}`)
      for (const child of chunk.imports ?? []) collect(child)
      for (const file of chunk.css ?? []) {
        if (!template.includes(base + file)) styles.add(file)
      }
    }
    collect(`src/pages/${name}.tsx`)
    for (const family of families) {
      // The server-rendered stage uses the same responsive dimensions as its runtime.
      const style = manifest[`src/examples/${family}/style.css`]
      assert.ok(style?.file, `Missing stylesheet for ${family}`)
      styles.add(style.file)
    }
    const fonts = manifest[`.artifacts/fonts/web/lang-${locale}.css`]
    if (fonts) styles.add(fonts.file)
    const links = [...styles]
      .map((file) => `<link rel="stylesheet" crossorigin href="${base}${file}">`)
      .join('\n')
    // Let render-blocking styles take the first connections. The browser
    // discovers fonts by unicode-range. Fetch only this view and dictionary
    // early, without waiting for the app's import() chain.
    const pageScripts =
      page === 'home'
        ? [...visited].map((key) => manifest[key])
        : [manifest[`src/pages/${name}.tsx`]]
    const early = [manifest[`src/locales/${locale}.json`], ...pageScripts]
      .filter(
        (entry) => entry && entry.file.endsWith('.js') && !template.includes(base + entry.file),
      )
      .map((entry) => `<link rel="modulepreload" crossorigin href="${base}${entry.file}">`)
      .join('\n')
    const entry = template.match(/<script type="module"[^>]*><\/script>/)?.[0]
    assert.ok(entry, 'Missing entry script')
    return template.replace(entry, '').replace('</head>', links + entry + early + '</head>')
  }
  rmSync(`${dir}.vite`, { recursive: true })
  const notices = [
    'LICENSE',
    'node_modules/remixicon/License',
    ...fontNotices,
    `${dir}licenses/dependencies.txt`,
  ]
  const credits = notices
    .map((file) =>
      [
        file === `${dir}licenses/dependencies.txt`
          ? 'Bundled dependencies'
          : file === 'LICENSE'
            ? 'Better Drag'
            : file.startsWith('vendor/fonts/')
              ? file.split('/').at(-1)
              : file.split('/').slice(1, -1).join('/'),
        read(file),
      ].join('\n\n'),
    )
    .join('\n\n----\n\n')
  assert.ok(!credits.includes(process.cwd()))
  write(`${dir}licenses/notice.txt`, credits)
  rmSync(`${dir}licenses/dependencies.txt`)
  write(`${dir}release.json`, read('vendor/artifact.json'))
  return {
    template,
    templateFor,
    assets: {
      tarball,
      performanceUrl,
      soakUrl,
      scaleUrl,
      displayUrl,
      comparisonUrl,
      releaseCostUrl,
    },
  }
}

async function prerender({ template, templateFor, assets }) {
  const server = await createServer({
    appType: 'custom',
    define,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null },
  })
  try {
    const ssr = await server.ssrLoadModule('/src/prerender.tsx')
    const common = hashFiles(
      'src/app/*.{ts,tsx}',
      'src/ui/*.{ts,tsx}',
      'src/prerender.tsx',
      'config/locales.json',
      'vendor/artifact.json',
      'tools/incremental.ts',
      'tools/build.mjs',
      'pnpm-lock.yaml',
    )
    const shape = sha(JSON.stringify(ssr.structure))
    const dependencies = {
      home: hashFiles(
        'src/pages/{Home,Hero,Previews}.tsx',
        'src/content/guide/snippets.json',
        'src/examples/catalog.ts',
        'src/examples/motion/index.ts',
      ),
      lab: hashFiles(
        'src/pages/{Examples,Lab,LabSkeleton}.tsx',
        'src/examples/*.{ts,tsx}',
        'src/export/*.ts',
      ),
      examples: hashFiles('src/pages/{Examples,Gallery}.tsx', 'src/examples/*.{ts,tsx}'),
      api:
        shape +
        hashFiles(
          'src/pages/Reference.tsx',
          'src/examples/catalog.ts',
          'src/examples/option-map.ts',
        ),
      guide: shape + hashFiles('src/pages/{Guide,Frameworks}.tsx', 'vendor/starters/*.json'),
      recipes: hashFiles(
        'vendor/starters/{index,basic}.json',
        'src/pages/{Recipes,LabSkeleton}.tsx',
        'src/examples/Runtime.tsx',
        'src/examples/*/labels.json',
        'src/collections/**/*.ts',
        'src/collections/*.tsx',
        'src/examples/catalog.ts',
      ),
      showcase: hashFiles(
        'src/pages/{Showcase,LabSkeleton}.tsx',
        'src/examples/Runtime.tsx',
        'src/examples/*/labels.json',
        'src/collections/*.{ts,tsx}',
        'src/examples/catalog.ts',
      ),
      inspector: hashFiles('src/pages/Inspector.tsx'),
      versions: hashFiles(
        'archives/*.json',
        'src/pages/Versions.tsx',
        'src/examples/catalog.ts',
        'src/examples/option-map.ts',
      ),
      performance: hashFiles(
        'src/pages/{Performance,SoakTimeline,LocalPerformance}.tsx',
        'src/pages/local-benchmark.ts',
        'src/pages/Comparison.tsx',
        'src/pages/performance-values.ts',
        'src/content/simulator-checks.json',
        'vendor/*.json',
      ),
    }
    const searchShape = hashFiles(
      'src/generated/api.json',
      'src/examples/catalog.ts',
      'src/content/guide/snippets.json',
    )
    const collections = json('src/content/collections.json')
    const changeNotes = json('src/content/versions.json')
    const comparisons = json('src/content/performance.json')
    const localTests = json('src/content/local-performance.json')
    const modules = new Map()
    const uiKeys = Object.keys(json('src/locales/en.json')).sort()
    const paths = []
    const routes = new Set()
    for (const locale of ssr.languages) {
      const dictionary = json(`src/locales/${locale}.json`)
      assert.deepEqual(Object.keys(dictionary).sort(), uiKeys, `Incomplete UI for ${locale}`)
      assert.ok(
        Object.values(dictionary).every((value) => typeof value === 'string' && value.trim()),
        `Missing text for ${locale}`,
      )
      const labels = sha(JSON.stringify(dictionary))
      const translation = ssr.translation(locale)
      const localized = JSON.stringify(translation)
      const reportCopy = [comparisons[locale], localTests[locale]]
      const searchKeys = [
        changeNotes[locale],
        reportCopy,
        common,
        locale,
        labels,
        searchShape,
        collections[locale],
        fileHash('src/collections/catalog.ts'),
        sha(localized),
        fileHash(`src/content/guide/${locale}.json`),
      ]
      const index = await cached(
        searchKeys,
        async () => JSON.stringify(await ssr.index(locale)),
        'json',
      )
      write(`${dir}search/${locale}.json`, index)
      write(`${dir}reference/${locale}.json`, localized)
      const groups = new Map(ssr.structure.nav.map(([name, , group]) => [name, group]))
      for (const group of new Set(groups.values())) {
        const entries = {}
        for (const [name, note] of Object.entries(translation)) {
          if (groups.get(name.split('.')[0]) === group) entries[name] = note
          else if (groups.has(name)) entries[name] = { text: note.text }
        }
        write(`${dir}reference/${locale}-${group}.json`, JSON.stringify(entries))
      }
      for (const route of ssr.routes(locale)) {
        const target = ssr.link(route)
        assert.ok(target.startsWith(base) && !routes.has(target.toLowerCase()), target)
        routes.add(target.toLowerCase())
        if (pages) paths.push(target)
        const data = ssr.dependencies(route)
        const module = data?.module
        if (module && !modules.has(module))
          modules.set(module, hashFiles(`src/examples/${module}/*.{json,ts}`))
        const group =
          route.page === 'performance'
            ? [dependencies.performance, reportCopy]
            : route.page === 'recipes' || route.page === 'showcase'
              ? [dependencies[route.page], collections[locale]]
              : route.page === 'versions'
                ? [dependencies.versions, changeNotes[locale]]
                : dependencies[route.page]
        assert.ok(group, route.page)
        const key = [common, labels, group, route, data, modules.get(module)]
        let markup = await cached(key, () => ssr.markup(route))
        assert.ok(
          markup.includes('<h1') &&
            !markup.includes('<template data-') &&
            !markup.includes('data-missing'),
          target,
        )
        for (const [key, url] of Object.entries(assets))
          if (url) markup = markup.replaceAll(ssr.sourceAssets[key], () => url)
        const title = textOnly(markup.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? 'Better Drag')
        const description = textOnly(markup.match(/<h1[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '')
        const alternates = ssr.languages.map(
          (lang) =>
            '<link rel="alternate" hreflang="' +
            lang +
            '" href="' +
            ssr.link({ ...route, locale: lang }) +
            '">',
        )
        // Include the local test's progress and results before the user goes offline.
        const extraText =
          route.page === 'performance'
            ? reportCopy.flatMap((values) => Object.values(values)).join('')
            : ''
        const initial = ['api', 'guide', 'performance', 'versions', 'recipes', 'showcase'].includes(
          route.page,
        )
          ? await articleFont(locale, markup + extraText, (name, bytes) => {
              write(dir + 'assets/' + name, bytes)
              return base + 'assets/' + name
            })
          : ''
        const headline = title + (title === 'Better Drag' ? '' : ' · Better Drag')
        const summary =
          route.page === 'lab'
            ? attribute(dictionary[`hint.${route.id || 'free'}`])
            : description.length > 20
              ? description.slice(0, 180)
              : attribute(dictionary['home.description'])
        const sharing = pages
          ? [
              `<link rel="canonical" href="${canonical(target)}">`,
              '<meta property="og:type" content="website">',
              `<meta property="og:title" content="${headline}">`,
              `<meta property="og:description" content="${summary}">`,
              `<meta property="og:url" content="${canonical(target)}">`,
              `<meta property="og:image" content="${cover}">`,
              '<meta name="twitter:card" content="summary_large_image">',
            ].join('\n  ')
          : ''
        const html = templateFor(route.page, locale, module ? [module] : (data?.families ?? []))
          .replace('</head>', () => sharing + initial + '</head>')
          .replace('lang="en"', `lang="${locale}"`)
          .replace(
            '<title>Better Drag</title>',
            () => '<title>' + headline + '</title>\n  ' + alternates.join('\n  '),
          )
          .replace(
            /<meta name="description"[^>]*>/,
            () => '<meta name="description" content="' + summary + '">',
          )
          .replace('<div id="root"></div>', () => `<div id="root">${markup}</div>`)
        write(`${stage + target.slice(mount.length)}index.html`, html)
      }
    }
    if (pages) {
      write(`${stage}/sitemap.xml`, sitemap(paths))
      write(`${stage}/cover.png`, readFileSync('docs/brand/cover.png'))
    }
    const language = await inlineScript('src/app/entry-language.ts', base)
    const home = read(`${dir}en/index.html`).replace(
      '<meta charset="utf-8">',
      (charset) => `${charset}<script>${language}</script>`,
    )
    assert.ok(
      language && home.includes(`<script>${language}</script>`),
      'Missing language selector',
    )
    write(`${dir}index.html`, home)
    write(`${stage}/index.html`, home)
    write(
      `${stage}/404.html`,
      template.replace('<title>', '<meta name="robots" content="noindex"><title>404 · '),
    )
  } finally {
    await server.close()
  }
}

try {
  await prerender(await bundle())
  const versions = pages
    ? [{ version, revision: pin.revision, sha256: pin.sha256 }]
    : restoreArchives(stage, pin)
  // The immutable 1.0.0 client labels index zero as the latest stable release.
  const stable = versions.findIndex((entry) => entry.version === stableVersion)
  if (stable > 0) versions.unshift(...versions.splice(stable, 1))
  if (pages) write(`${stage}/.nojekyll`, '')
  write(`${stage}/versions.json`, `${JSON.stringify(versions, null, 2)}\n`)
  execFileSync(process.execPath, ['tools/test-static.mjs', stage, mount], { stdio: 'inherit' })
  const treeSha256 = treeDigest(dir.slice(0, -1))
  const summary = {
    version,
    siteRevision,
    clean,
    treeSha256,
    siteSha256: pages
      ? filesDigest(['.nojekyll', ...entries(stage)], (file) => readFileSync(`${stage}/${file}`))
      : treeDigest(stage),
    ...renderCount,
    versions: versions.length,
  }
  if (clean) assert.equal(git('status', '--porcelain'), '', 'Source changed during build')
  if (existsSync(output)) renameSync(output, `${stage}-old`)
  try {
    renameSync(stage, output)
  } catch (error) {
    if (existsSync(`${stage}-old`)) renameSync(`${stage}-old`, output)
    throw error
  }
  rmSync(`${stage}-old`, { recursive: true, force: true })
  write(
    pages ? '.artifacts/pages.json' : '.artifacts/built.json',
    `${JSON.stringify(summary, null, 2)}\n`,
  )
  for (const file of globSync(`${cache}/*.{html,json}`)) {
    if (!retained.has(file)) rmSync(file, { force: true })
  }
  console.log(summary)
} finally {
  rmSync(stage, { recursive: true, force: true })
}
