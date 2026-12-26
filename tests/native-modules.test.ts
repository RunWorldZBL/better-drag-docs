import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import test from 'node:test'
import { checkNativeModules } from '../tools/native-modules.ts'

test('Metro checks the consumer package even when a parent directory is called better-drag', () => {
  const project = resolve('sandbox', 'better-drag')
  const app = resolve(project, 'validation', 'consumer')
  const entry = resolve(app, 'node_modules/better-drag/react-native/src/index.js')
  const bundle = [
    entry,
    resolve(app, 'examples/free/App.tsx'),
    resolve(app, 'node_modules/react/index.js'),
  ]
  checkNativeModules(app, entry, new Set(bundle))
  assert.throws(() => checkNativeModules(app, entry, new Set(bundle.slice(1))), /Missing installed/)
  for (const other of [
    resolve(project, 'packages/core/src/index.ts'),
    resolve(app, 'node_modules/duplicate/node_modules/better-drag/index.js'),
    resolve(app, 'local-copy/better-drag/index.js'),
    resolve(app, '../second-app/node_modules/better-drag/react-native/src/index.js'),
  ]) {
    assert.throws(
      () => checkNativeModules(app, entry, new Set([...bundle, other])),
      /Unexpected library/,
    )
  }
})
