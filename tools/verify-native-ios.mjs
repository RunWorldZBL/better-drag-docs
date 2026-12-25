import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { unzipSync } from 'fflate'
import { verifyTiles } from './verify-native-ios-tiles.mjs'

const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const release = json('vendor/artifact.json')
const work = resolve('.local/verify-native', release.sha256.slice(0, 16))
const app = join(work, 'consumer')
const template = realpathSync(process.argv[2] ?? '')
const device = process.argv[3]
assert.match(device ?? '', /^[a-f\d-]{36}$/i)
assert.match(
  template,
  /\/\.local\/native\/BetterDragNative$/,
  'Use the isolated native smoke-test template',
)
const devices = JSON.parse(
  execFileSync('xcrun', ['simctl', 'list', 'devices', 'booted', '-j']),
).devices
const target = Object.values(devices)
  .flat()
  .find((item) => item.udid === device)
assert.ok(target && /^BetterDrag[_-]/.test(target.name), 'Expected a booted BetterDrag simulator')
const ios = join(template, 'ios')
const suite = join(ios, 'NativeSmoke.swift')
const scene = join(ios, 'BetterDragNative/SceneDelegate.swift')
const savedSuite = readFileSync(suite, 'utf8'),
  savedScene = readFileSync(scene, 'utf8')
assert.ok(
  savedSuite.includes('final class NativeSmoke') && savedScene.includes('class SceneDelegate:'),
)
const ids = Object.keys(json(join(app, 'titles.json')))
assert.equal(ids.length, 9)
for (const id of ids) {
  const archive = unzipSync(readFileSync(join(work, `${id}.zip`)))
  assert.ok(readFileSync(join(app, 'examples', id, 'App.tsx')).equals(archive['App.tsx']))
  assert.equal(createHash('sha256').update(archive[release.filename]).digest('hex'), release.sha256)
}
const installed = json(join(app, 'package-lock.json')).packages['node_modules/better-drag']
const packed = readFileSync(join(app, release.filename))
assert.equal(createHash('sha256').update(packed).digest('hex'), release.sha256)
assert.equal(installed.integrity, `sha512-${createHash('sha512').update(packed).digest('base64')}`)
const key = '      connectionOptions: connectionOptions\n    )'
assert.ok(savedScene.includes(key))
const map = join(work, `native-ios-${Date.now()}.map`)
const result = join(work, `downloads-${Date.now()}.xcresult`)
let finished = false
function restore() {
  if (finished) return
  writeFileSync(scene, savedScene)
  writeFileSync(suite, savedSuite)
  finished = true
}
process.once('exit', restore)
try {
  writeFileSync(suite, readFileSync('tests/export-native/ios-gallery.swift'))
  writeFileSync(
    scene,
    `${savedScene.replace(key, `${key}\n    installDownloadChecks(in: window)`)}\n${readFileSync('tests/export-native/ios-actions.swift', 'utf8')}`,
  )
  execFileSync(
    'xcodebuild',
    [
      '-workspace',
      'BetterDragNative.xcworkspace',
      '-scheme',
      'NativeSmoke',
      '-configuration',
      'Release',
      '-sdk',
      'iphonesimulator',
      '-destination',
      `platform=iOS Simulator,id=${device}`,
      '-derivedDataPath',
      resolve(template, '../DerivedData'),
      '-resultBundlePath',
      result,
      '-parallel-testing-enabled',
      'NO',
      '-jobs',
      '2',
      'CODE_SIGNING_ALLOWED=NO',
      'CODE_SIGNING_REQUIRED=NO',
      'ONLY_ACTIVE_ARCH=YES',
      'COMPILER_INDEX_STORE_ENABLE=NO',
      `PROJECT_ROOT=${app}`,
      `BUNDLE_CONFIG=${join(app, 'metro.config.js')}`,
      `CLI_PATH=${join(app, 'node_modules/react-native/scripts/bundle.js')}`,
      'EXTRA_PACKAGER_ARGS=--max-workers 2',
      `SOURCEMAP_FILE=${map}`,
      'test',
    ],
    { cwd: ios, stdio: 'inherit', env: { ...process.env, CI: '1', COCOAPODS_DISABLE_STATS: '1' } },
  )
} finally {
  restore()
}
assert.ok(existsSync(map))
const output = json(map)
const files = output.sources.map((f) => resolve(app, f))
for (const id of ids) {
  const file = join(app, 'examples', id, 'App.tsx')
  assert.ok(files.includes(file), id)
  assert.equal(output.sourcesContent[files.indexOf(file)], readFileSync(file, 'utf8'), id)
}
for (const path of [
  'react-native/src/drag.js',
  'react-native/src/input.js',
  'react-native/src/gestures.js',
  'core/src/session.js',
  'gestures/src/recognition.js',
]) {
  const file = join(app, 'node_modules/better-drag', path)
  assert.ok(files.includes(file), path)
  assert.equal(output.sourcesContent[files.indexOf(file)], readFileSync(file, 'utf8'), path)
}
console.log('Verified iOS build contains 9 downloaded components and the installed native package')
await verifyTiles(result)
