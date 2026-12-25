import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { test } from 'node:test'
import ts from 'typescript'
import { checkNative, validatePeer } from './native-types.mjs'

test('only known upstream React Native declaration diagnostics are eligible for comparison', () => {
  const issue = (path, code) => ({
    file: { fileName: `/node_modules/react-native/types_generated/${path}` },
    code,
  })
  const known = issue('Libraries/Animated/nodes/AnimatedProps.d.ts', 2411)
  assert.doesNotThrow(() => validatePeer([known]))
  assert.doesNotThrow(() => validatePeer([]))
  assert.throws(() => validatePeer([known, known]))
  assert.throws(() => validatePeer([issue('Libraries/Animated/nodes/AnimatedProps.d.ts', 9999)]))
  assert.throws(() => validatePeer([issue('Other/AnimatedProps.d.ts', 2411)]))
  assert.throws(() => validatePeer([{ code: 2411 }]))
})
test('native examples reject invalid application code and declaration errors', () => {
  const options = {
    noEmit: true,
    strict: true,
    jsx: ts.JsxEmit.ReactJSX,
    types: ['react'],
    lib: ['lib.es2022.d.ts'],
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    customConditions: ['react-native'],
  }
  const host = ts.createCompilerHost(options)
  const files = new Map([
    [
      resolve('bad.tsx'),
      "import {NativeDragView} from 'better-drag/react-native'\nexport const view=<NativeDragView options={{ mode:'free' }}/>",
    ],
    [resolve('bad.d.ts'), 'interface Broken extends Typo {}'],
  ])
  const load = host.getSourceFile.bind(host)
  host.getSourceFile = (name, ...args) =>
    files.has(name)
      ? ts.createSourceFile(name, files.get(name), options.target, true)
      : load(name, ...args)
  const program = ts.createProgram([...files.keys()], options, host)
  assert.throws(
    () => checkNative(program),
    (error) => {
      assert.match(error.message, /TS2322/)
      assert.match(error.message, /TS2304/)
      return true
    },
  )
})
