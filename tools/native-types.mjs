import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import ts from 'typescript'

// React Native 0.89.1 ships generated declarations. Accept a disappearing peer
// error on upgrade, but never a new file, diagnostic code, or duplicate.
export function validatePeer(diagnostics) {
  const known = new Set([
    'Libraries/Animated/nodes/AnimatedProps.d.ts:2411',
    'Libraries/Lists/VirtualizedList.d.ts:2344',
    'src/private/webapis/dom/nodes/ReactNativeDocument.d.ts:2416',
  ])
  for (const { file, code } of diagnostics) {
    const id = file?.fileName.replaceAll('\\', '/').split('/react-native/types_generated/')[1]
    assert.ok(
      id && known.delete(`${id}:${code}`),
      `Unexpected React Native peer diagnostic in ${file?.fileName} (TS${code})`,
    )
  }
}

export function checkNative(program, { report = false } = {}) {
  const options = program.getCompilerOptions()
  assert.ok(options.strict && !options.skipLibCheck)
  const host = ts.createCompilerHost(options)
  const file = resolve('native-peer.ts')
  const src = ts.createSourceFile(file, "import 'react-native'", options.target, true)
  const load = host.getSourceFile.bind(host)
  host.getSourceFile = (name, ...args) => (name === file ? src : load(name, ...args))
  const peer = ts.createProgram([file], options, host)
  const nativeIndex = (p) =>
    p
      .getSourceFiles()
      .find((source) => source.fileName.endsWith('/react-native/types_generated/index.d.ts'))
      ?.fileName
  assert.ok(nativeIndex(peer), 'React Native types must be installed')
  assert.equal(
    nativeIndex(program),
    nativeIndex(peer),
    'The application and the control must use the same declarations',
  )
  const reference = ts.getPreEmitDiagnostics(peer)
  validatePeer(reference)
  const actual = ts.getPreEmitDiagnostics(program)
  const format = (items) => ts.formatDiagnostics(items, host)
  assert.equal(
    format(actual),
    format(reference),
    `Native example diagnostics differ from a bare peer import\n${format(actual)}`,
  )
  if (report)
    for (const { file, code } of reference)
      console.warn(`React Native peer only: ${file.fileName.split('/').at(-1)} TS${code}`)
}
