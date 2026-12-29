import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import ts from 'typescript'
import { build } from 'vite'
import { catalog, ids } from '../src/examples/catalog.ts'
import { helpKey, referencesFor } from '../src/examples/option-map.ts'
import { vueImport, vueRender } from '../src/export/vue.ts'
import { archiveWords, previewWords } from './font-text.mjs'
import { prepareFonts } from './fonts.mjs'
import { optionLength } from './option-length.mjs'

await prepareFonts()

const output = '.artifacts/examples'
const read = (path) => readFile(path, 'utf8')
const json = async (path) => JSON.parse(await read(path))
const emit = (file, data) =>
  writeFile(`${output}/${file}`, typeof data === 'string' ? data : JSON.stringify(data))
const release = await json('vendor/artifact.json')
const digest = createHash('sha256')
  .update(await readFile(`vendor/${release.sha256.slice(0, 16)}/${release.filename}`))
  .digest('hex')
assert.equal(digest, release.sha256, 'Package changed. Refresh vendor/artifact.json first.')
assert.equal((await json('node_modules/better-drag/package.json')).version, release.version)
const { devDependencies } = await json('package.json')
const { locales } = await json('config/locales.json')
const ui = {}
const archiveUI = {}
const versions = {}
const licenses = {}
for (const locale of Object.keys(locales)) {
  const dict = await json(`src/locales/${locale}.json`)
  const entries = Object.entries(dict)
  ui[locale] = Object.fromEntries(entries.filter(([key]) => previewWords.test(key)))
  archiveUI[locale] = Object.fromEntries(entries.filter(([key]) => archiveWords.test(key)))
}
for (const dep of [
  'react',
  'react-dom',
  'react-native',
  'vue',
  '@types/react',
  '@types/react-dom',
  'vite',
  'typescript',
]) {
  const version = (await json(`node_modules/${dep}/package.json`)).version
  assert.equal(version, devDependencies[dep])
  versions[dep] = version
}
for (const dep of ['better-drag', 'react', 'react-dom', 'vue'])
  licenses[dep] = await read(`node_modules/${dep}/LICENSE`)

await mkdir(output, { recursive: true })

// Reserve lines for the active locale without putting the reference text
// (or its network request) on the playground's initial path.
const fields = new Set(
  ids.flatMap((id) =>
    Object.keys(catalog[id].options).flatMap((key) =>
      helpKey(id, key) ? [] : referencesFor(id, key),
    ),
  ),
)
const references = {}
for (const name of (await readdir('src/content/reference')).sort()) {
  if (name.endsWith('.json')) Object.assign(references, await json(`src/content/reference/${name}`))
}
const lengths = Object.fromEntries(
  Object.keys(locales).map((locale, i) => [
    locale,
    Object.fromEntries(
      Array.from(fields, (field) => [field, optionLength(references[field].text[i])]),
    ),
  ]),
)
await emit('option-lengths.json', lengths)
// Compile trusted modules at build time. A browser never needs a TypeScript
// compiler, eval, a runtime bundler or a remote preview service.
async function bundle(entry, name, file) {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      target: 'es2022',
      write: false,
      minify: true,
      lib: { entry: resolve(entry), formats: ['iife'], name },
    },
  })
  const outputs = [result]
    .flatMap((part) => (Array.isArray(part) ? part : [part]))
    .flatMap((part) => part.output)
  assert.equal(outputs.length, 1, entry)
  assert.equal(outputs[0].type, 'chunk')
  const { code, imports, dynamicImports, modules } = outputs[0]
  assert.equal(imports.length + dynamicImports.length, 0)
  assert.equal(
    Object.keys(modules).some((path) => path.includes('/@vue/runtime-core/')),
    file === 'vue',
    `Only the Vue offline renderer should include the Vue runtime: ${entry}`,
  )
  assert.ok(!code.includes(process.cwd()))
  await emit(`${file}.iife.js`, code)
}
for (const module of new Set(Object.values(catalog).map((d) => d.module))) {
  const root = `src/examples/${module}`
  const source = await read(`${root}/index.ts`)
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText
  const labels = module === 'motion' || module === 'tools' ? {} : await json(`${root}/labels.json`)
  await emit(`${module}.source.json`, { ts: source, js, labels })
  await bundle(`${root}/index.ts`, 'BetterDragExample', module)
}
const react = `${output}/react-entry.js`
await writeFile(
  react,
  `import { createElement, useLayoutEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'

export function render(container, start) {
  function Example() {
    const host = useRef(null)
    useLayoutEffect(() => start(host.current), [])
    return createElement('div', { ref: host })
  }
  const root = createRoot(container)
  root.render(createElement(Example))
  return () => root.unmount()
}
`,
)
const vue = `${output}/vue-entry.ts`
await writeFile(vue, `${vueImport}\nexport ${vueRender}\n`)
await bundle(react, 'BetterDragRenderer', 'react')
await bundle(vue, 'BetterDragRenderer', 'vue')
await emit('manifest.json', { ui, digest })
await emit('archive.json', { ui: archiveUI, versions, licenses })
console.log(`Prepared offline modules and source for ${Object.keys(catalog).length} examples.`)
