import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import ts from 'typescript'
import api from '../src/generated/api.json' with { type: 'json' }
import artifact from '../vendor/artifact.json' with { type: 'json' }
import { checkNative } from './native-types.mjs'

const root = resolve(import.meta.dirname, '..')
const dir = resolve(root, 'src/content/reference')
const installed = createRequire(import.meta.url)('better-drag/package.json')
assert.equal(installed.version, artifact.version)
const files = { web: new Map(), native: new Map(), shared: new Map() }
const remaining = new Map()
for (const symbol of api) {
  remaining.set(symbol.name, symbol)
  for (const member of symbol.members) remaining.set(`${symbol.name}.${member.name}`, symbol)
}

for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
  const notes = JSON.parse(readFileSync(resolve(dir, file), 'utf8'))
  for (const [id, { example }] of Object.entries(notes)) {
    const symbol = remaining.get(id)
    assert.ok(symbol, `Unknown or duplicate API note: ${id}`)
    remaining.delete(id)
    const platform =
      symbol.entry === 'better-drag/react-native'
        ? 'native'
        : /\/(core|async|devtools|model)$/.test(symbol.entry)
          ? 'shared'
          : 'web'
    const ext = symbol.entry.startsWith('better-drag/react') ? 'tsx' : 'ts'
    const path = resolve(root, `reference-${id}.${ext}`)
    const source = ts.createSourceFile(path, example, ts.ScriptTarget.ES2022, true)
    let importsSymbol = false
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement)) continue
      const specifier = statement.moduleSpecifier.text
      const entry = specifier.replace(/^better-drag(?=\/|$)/, '.')
      assert.ok(
        (platform === 'native' && specifier === 'react-native') ||
          (symbol.entry === 'better-drag/vue' && specifier === 'vue') ||
          (specifier.startsWith('better-drag/') && Object.hasOwn(installed.exports, entry)),
        `${id} uses a nonpublic import: ${specifier}`,
      )
      const bindings = statement.importClause?.namedBindings
      if (specifier === symbol.entry && bindings && ts.isNamedImports(bindings)) {
        importsSymbol ||= bindings.elements.some(
          (item) => (item.propertyName ?? item.name).text === (symbol.exportName ?? symbol.name),
        )
      }
    }
    assert.ok(
      importsSymbol,
      `${id} must import ${symbol.exportName ?? symbol.name} from ${symbol.entry}`,
    )
    files[platform].set(path, source)
  }
}
assert.deepEqual([...remaining.keys()], [], 'Missing reference examples')

function check(sources, platform) {
  const native = platform === 'native'
  const options = {
    noEmit: true,
    strict: true,
    noUnusedLocals: true,
    noUnusedParameters: true,
    exactOptionalPropertyTypes: true,
    noUncheckedIndexedAccess: true,
    noUncheckedSideEffectImports: true,
    verbatimModuleSyntax: true,
    isolatedModules: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    types: platform === 'shared' ? ['node'] : ['react'],
    lib:
      platform !== 'web'
        ? ['lib.es2022.d.ts']
        : ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    customConditions: native ? ['react-native'] : [],
  }
  const host = ts.createCompilerHost(options)
  const load = host.getSourceFile.bind(host)
  host.getSourceFile = (name, ...args) =>
    sources.has(name) ? sources.get(name) : load(name, ...args)
  const program = ts.createProgram([...sources.keys()], options, host)
  if (native) {
    checkNative(program, { report: true })
    return []
  }
  const diagnostics = ts.getPreEmitDiagnostics(program)
  return diagnostics.map((diagnostic) => ts.formatDiagnostics([diagnostic], host))
}
for (const platform of ['web', 'shared']) {
  const diagnostics = check(files[platform], platform)
  if (diagnostics.length) throw new Error(diagnostics.join(''))
}

check(files.native, 'native')
console.log(
  'API examples passed against better-drag',
  artifact.version,
  `(${files.shared.size} shared, ${files.web.size} web, ${files.native.size} native).`,
)
