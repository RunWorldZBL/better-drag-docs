import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import {
  copyFileSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { preview } from 'vite'

const performanceOnly = process.argv[3] === '--performance'
const output = resolve('.local/mobile-web-ios')
const site = resolve(process.argv[2] ?? join(output, 'site'))
const release = JSON.parse(readFileSync('vendor/artifact.json'))
const base = `v/${release.version}/`
assert.deepEqual(JSON.parse(readFileSync(join(site, base, 'release.json'))), release)
const archives = globSync(join(site, base, 'assets/*.tgz'))
assert.equal(archives.length, 1)
assert.equal(createHash('sha256').update(readFileSync(archives[0])).digest('hex'), release.sha256)
console.log('Testing', base, release.revision, release.sha256)

const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8' }).trim()
const source = import.meta.dirname
mkdirSync(output, { recursive: true })
const work = mkdtempSync(join(output, 'run-'))
const result = join(work, `smoke-${Date.now()}.xcresult`)
const server = await preview({
  configFile: false,
  appType: 'mpa',
  logLevel: 'error',
  build: { outDir: site },
  preview: { host: '127.0.0.1', port: 0 },
})
let device, child
const stop = () => child?.kill('SIGINT')
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
try {
  const url = new URL(base, server.resolvedUrls.local[0])
  const host = readFileSync(join(source, 'Host.swift'), 'utf8')
  writeFileSync(join(work, 'Host.swift'), `${host}\nlet playground = ${JSON.stringify(url.href)}\n`)
  copyFileSync(join(source, 'Smoke.swift'), join(work, 'Smoke.swift'))
  execFileSync(process.env.BETTER_DRAG_RUBY ?? 'ruby', [join(source, 'project.rb')], { cwd: work })
  device = simctl(
    'create',
    `BetterDrag-Web-${process.pid}`,
    'com.apple.CoreSimulator.SimDeviceType.iPhone-17',
    'com.apple.CoreSimulator.SimRuntime.iOS-27-0',
  )
  simctl('boot', device)
  console.log('Result', result)
  child = spawn(
    'xcodebuild',
    [
      '-quiet',
      '-project',
      'WebSmoke.xcodeproj',
      '-scheme',
      'WebSmoke',
      '-sdk',
      'iphonesimulator',
      '-destination',
      `platform=iOS Simulator,id=${device}`,
      '-derivedDataPath',
      join(work, 'DerivedData'),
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
      ...(performanceOnly ? ['-only-testing:Smoke/Smoke/testLocalPerformance'] : []),
      'test',
    ],
    { cwd: work, stdio: 'inherit' },
  )
  const [code] = await once(child, 'exit')
  assert.equal(code, 0, 'XCUITest failed')
  const summary = JSON.parse(
    execFileSync('xcrun', ['xcresulttool', 'get', 'test-results', 'summary', '--path', result]),
  )
  assert.equal(summary.passedTests, performanceOnly ? 1 : 9)
  assert.equal(summary.skippedTests, 0)
  console.log(`${summary.passedTests} WKWebView tests passed`)
} finally {
  await server.close()
  if (device) {
    try {
      simctl('shutdown', device)
    } finally {
      simctl('delete', device)
    }
  }
}
