import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const root = realpathSync('node_modules/better-drag')
const info = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const modules = [
  'core',
  'web',
  'gestures/model',
  'gestures',
  'dnd/model',
  'dnd',
  'async',
  'devtools',
  'react',
  'vue',
  'react-native',
  '',
  'full',
]
const paths = modules.map((key) => join(root, info.exports[key ? `./${key}` : '.'].types))
const compiler = ts.createProgram(paths, {
  allowJs: false,
  skipLibCheck: true,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  types: [],
  noEmit: true,
})
const check = compiler.getTypeChecker()
const symbols = new Map()
const plain = (node) =>
  node
    ?.getText()
    .replaceAll(/\/\*\*[\s\S]*?\*\//g, '')
    .replaceAll(/import\("\.\.[^"]+"\)\./g, '')
    .replace(/^(export )?(declare )?/, '')
    .replace(/;$/, '')
    .replaceAll(/[\t\n ]+/g, ' ')
    .trim() ?? ''
const description = (s) =>
  s ? ts.displayPartsToString(s.getDocumentationComment(check)).replaceAll(/\s+/g, ' ').trim() : ''
for (const [idx, path] of paths.entries()) {
  const entry = `better-drag${modules[idx] ? `/${modules[idx]}` : ''}`
  const file = compiler.getSourceFile(path)
  if (!file) throw Error(`Missing entry ${entry}`)
  for (const exp of check.getExportsOfModule(check.getSymbolAtLocation(file))) {
    const symbol = exp.flags & ts.SymbolFlags.Alias ? check.getAliasedSymbol(exp) : exp
    // Keep the published React URL. Only the Vue route needs a prefix.
    const name = entry === 'better-drag/vue' && exp.name === 'useDrag' ? 'vue-useDrag' : exp.name
    if (symbols.has(name)) {
      const item = symbols.get(name)
      if (item.symbol !== symbol) throw Error(`Conflicting export ${name}`)
      item.via.push(entry)
      continue
    }
    const decl = symbol.declarations?.[0]
    if (!decl) throw Error(`No declaration for ${name}`)
    const kind = ts.isFunctionDeclaration(decl)
      ? 'function'
      : ts.isInterfaceDeclaration(decl)
        ? 'interface'
        : ts.isTypeAliasDeclaration(decl)
          ? 'type'
          : 'constant'
    const fields =
      decl.members ?? (decl.type && ts.isTypeLiteralNode(decl.type) ? decl.type.members : [])
    const members = fields
      .filter((p) => p.name)
      .map((member) => ({
        name: member.name.getText(),
        signature: plain(member),
        description: description(check.getSymbolAtLocation(member.name)),
        optional: Boolean(member.questionToken),
        method: ts.isMethodSignature(member),
      }))
    const parent = (decl.heritageClauses ?? []).flatMap((group) => group.types.map(plain))
    const definition =
      kind === 'interface'
        ? `interface ${name}${parent.length ? ` extends ${parent.join(', ')}` : ''}`
        : symbol.declarations.map(plain).join('\n')
    symbols.set(name, {
      name,
      ...(name === exp.name ? {} : { exportName: exp.name }),
      kind,
      entry,
      via: [entry],
      definition,
      description: description(symbol),
      parent,
      members,
      symbol,
    })
  }
}
const api = Array.from(symbols.values(), ({ symbol: _, ...item }) => item).sort((a, b) =>
  a.name < b.name ? -1 : 1,
)
// Guide links need only public names, not the complete reference or type signatures.
const links = Object.fromEntries(api.map((s) => [s.name, s.members.map((m) => m.name)]))
for (const [name, value] of Object.entries({ api, links })) {
  const output = `src/generated/${name}.json`
  const data = `${JSON.stringify(value, null, 2)}\n`
  if (process.argv.includes('--check')) {
    if (data !== readFileSync(output, 'utf8'))
      throw new Error('Run pnpm reference to sync the API with the package')
  } else {
    mkdirSync('src/generated', { recursive: true })
    writeFileSync(output, data)
  }
}
console.log(
  api.length,
  'public symbols with',
  api.flatMap((item) => item.members).length,
  'members from',
  modules.length,
  'public entries',
)
