import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Script } from 'node:vm'
import ts from 'typescript'
import { checkNative } from './native-types.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (name) => JSON.parse(readFileSync(resolve(root, name), 'utf8'))
const blocks = read('src/content/guide/snippets.json')
const artifact = read('vendor/artifact.json')
const require = createRequire(import.meta.url)
const installed = read(require.resolve('better-drag/package.json'))
assert.equal(installed.version, artifact.version)
assert.equal(
  blocks.install.source.replace('{version}', artifact.version),
  `npm install better-drag@${artifact.version}`,
)
const web = new Map()
const native = new Map()
for (const [id, { source, language }] of Object.entries(blocks)) {
  if (id === 'install') continue
  let code = source
  if (language === 'html') {
    const url = source.replace('{version}', installed.version).match(/<script src="([^"]+)">/)?.[1]
    assert.equal(installed.unpkg, './dist/better-drag.min.js')
    assert.equal(installed.jsdelivr, installed.unpkg)
    assert.equal(url, `https://unpkg.com/better-drag@${installed.version}/dist/better-drag.min.js`)
    const browser = readFileSync(require.resolve('better-drag/dist/better-drag.min.js'), 'utf8')
    const global = new Script(`${browser}\n;BetterDrag`).runInNewContext({}, { timeout: 1000 })
    assert.equal(typeof global.drag, 'function')
    const fragment = source.match(/<script>([\s\S]+?)<\/script>/)?.[1]
    assert.ok(fragment)
    new Script(fragment)
    code = `declare const BetterDrag: typeof import('better-drag')\n${fragment}`
  } else assert.match(language, /^(ts|tsx|js)$/)
  for (const [, name] of code.matchAll(/(?:from |import\()['"]([^'"]+)['"]/g)) {
    assert.ok(name === 'better-drag' || name.startsWith('better-drag/'), name)
    assert.ok(Object.hasOwn(installed.exports, name.replace('better-drag', '.')), name)
  }
  const files = code.includes('better-drag/react-native') ? native : web
  files.set(resolve(root, `guide-${id}.${language === 'tsx' ? 'tsx' : 'ts'}`), code)
}
function check(files, isNative) {
  const options = {
    noEmit: true,
    strict: true,
    exactOptionalPropertyTypes: true,
    noUncheckedIndexedAccess: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    types: ['react'],
    lib: isNative
      ? ['lib.es2022.d.ts']
      : ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    customConditions: isNative ? ['react-native'] : [],
  }
  const host = ts.createCompilerHost(options)
  const load = host.getSourceFile.bind(host)
  host.getSourceFile = (name, ...rest) =>
    files.has(name)
      ? ts.createSourceFile(name, files.get(name), options.target, true)
      : load(name, ...rest)
  const program = ts.createProgram([...files.keys()], options, host)
  if (isNative) return checkNative(program)
  const diagnostics = ts.getPreEmitDiagnostics(program)
  if (diagnostics.length)
    throw new Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, host))
}
check(web, false)
check(native, true)
console.log(
  `Guide examples passed against better-drag ${artifact.version} (${web.size} web, ${native.size} native, local archive).`,
)
