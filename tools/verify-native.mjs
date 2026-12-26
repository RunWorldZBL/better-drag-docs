import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { basename, join, resolve } from 'node:path'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const json = async (file) => JSON.parse(await readFile(file, 'utf8'))
const release = await json('vendor/artifact.json')
const template = resolve(process.argv[2] ?? '')
const host = await json(join(template, 'package.json'))
assert.equal(host.name, 'BetterDragNative', 'Pass an unmodified BetterDragNative CLI template')
const work = resolve('.local/verify-native', release.sha256.slice(0, 16))
const app = join(work, 'consumer')
await mkdir(app, { recursive: true })
const server = await createServer({
  configFile: false,
  cacheDir: join(work, 'vite'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  plugins: [
    {
      name: 'native-download-check',
      configureServer(server) {
        server.middlewares.use('/export-test', (_req, res) => {
          res.setHeader('Content-Type', 'text/html')
          res.end('<!doctype html><title>Verify native downloads</title>')
        })
      },
    },
  ],
})
const browser = await chromium.launch({ channel: 'chrome' })
const titles = {}
let manifest
try {
  await server.listen()
  const page = await browser.newPage()
  await page.goto(`${server.resolvedUrls.local[0]}export-test`)
  const ids = await page.evaluate(async () => {
    const { ids } = await import('/src/examples/catalog.ts')
    const { formats } = await import('/src/export/index.ts')
    return ids.filter((id) => formats(id).includes('native'))
  })
  assert.equal(ids.length, 9)
  for (const id of ids) {
    assert.match(id, /^[a-z]+$/)
    const data = await page.evaluate(async (id) => {
      const { archive } = await import('/src/export/index.ts')
      const { decode } = await import('/src/examples/catalog.ts')
      const zip = await archive(id, decode(id, ''), 'native', 'en')
      return await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = reject
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.readAsDataURL(zip)
      })
    }, id)
    const zip = Buffer.from(data, 'base64')
    const files = unzipSync(zip)
    assert.deepEqual(
      Object.keys(files).sort(),
      [
        'App.tsx',
        'BetterDrag-en.ttf',
        'package.json',
        'README.md',
        'LICENSE.txt',
        'tsconfig.json',
        release.filename,
      ].sort(),
    )
    assert.equal(createHash('sha256').update(files[release.filename]).digest('hex'), release.sha256)
    const text = (file) => Buffer.from(files[file]).toString('utf8')
    const meta = JSON.parse(text('package.json'))
    assert.equal(meta.dependencies['better-drag'], `file:./${release.filename}`)
    manifest ??= meta
    assert.deepEqual(meta.dependencies, manifest.dependencies)
    assert.match(text('App.tsx'), /from 'better-drag\/react-native'/)
    assert.doesNotMatch(
      text('App.tsx'),
      /\bkeyboard\s*:/,
      'Do not pass Web keyboard options to NativeDragView',
    )
    if (id === 'snap') assert.match(text('App.tsx'), /accessibilityStep:\s*40\b/)
    titles[id] = JSON.parse(/^const title = (.+)$/m.exec(text('App.tsx'))[1])
    await writeFile(join(work, `${id}.zip`), zip)
    const folder = join(app, 'examples', id)
    await mkdir(folder, { recursive: true })
    for (const [name, bytes] of Object.entries(files)) await writeFile(join(folder, name), bytes)
  }
} finally {
  await browser.close()
  await server.close()
}
console.log(release.revision, release.sha256, Object.keys(titles).join(', '))
await cp(join(app, 'examples/free', release.filename), join(app, release.filename))
for (const file of [
  'index.js',
  'app.json',
  'babel.config.js',
  'metro.config.js',
  'package-lock.json',
]) {
  await cp(join(template, file), join(app, file))
}
const deps = { ...host.dependencies, ...manifest.dependencies }
const dev = {
  ...host.devDependencies,
  ...manifest.devDependencies,
  'react-test-renderer': deps.react,
}
await writeFile(
  join(app, 'package.json'),
  JSON.stringify(
    { name: host.name, private: true, version: '0.0.1', dependencies: deps, devDependencies: dev },
    null,
    2,
  ),
)
const run = (cmd, args, cwd = app) =>
  execFileSync(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, CI: '1' } })
run('npm', [
  'install',
  '--no-fund',
  '--no-audit',
  '--prefer-offline',
  '--ignore-scripts',
  '--cache',
  process.env.NATIVE_NPM_CACHE || join(work, 'npm-cache'),
])
const require = createRequire(join(app, 'index.js'))
const entry = require.resolve('better-drag/react-native')
assert.equal(
  await realpath(entry),
  join(app, 'node_modules/better-drag', `${release.entries['./react-native']}.js`),
)
const lock = await json(join(app, 'package-lock.json'))
const installed = lock.packages['node_modules/better-drag']
assert.ok(installed.resolved?.startsWith('file:'))
assert.equal(
  installed.integrity,
  `sha512-${createHash('sha512')
    .update(await readFile(join(app, release.filename)))
    .digest('base64')}`,
)
for (const name of ['react', 'react-native', 'react-test-renderer', 'better-drag']) {
  const version = (await json(join(app, 'node_modules', name, 'package.json'))).version
  assert.equal(version, name === 'better-drag' ? release.version : (deps[name] ?? dev[name]))
  console.log(name, version)
}
await writeFile(join(app, 'titles.json'), JSON.stringify(titles))
const entries = Object.keys(titles).map((id) => `${id}: require('./examples/${id}/App').default`)
await writeFile(join(app, 'examples.js'), `module.exports = { ${entries.join(', ')} }\n`)
if (process.argv.includes('--android')) {
  await cp(join(template, 'android'), join(app, 'android'), {
    recursive: true,
    filter: (file) => !['build', '.gradle', '.cxx', 'local.properties'].includes(basename(file)),
  })
  // All nine fixtures use the same English font in this consumer app.
  const fonts = join(app, 'android/app/src/main/assets/fonts')
  await mkdir(fonts, { recursive: true })
  await cp(join(app, 'examples/free/BetterDrag-en.ttf'), join(fonts, 'BetterDrag-en.ttf'))
}
await cp('tests/export-native', app, { recursive: true })
const bin = (tool) => join(app, 'node_modules/.bin', tool)
const typeConfig = await json(join(app, 'examples/free/tsconfig.json'))
await writeFile(
  join(app, 'tsconfig.json'),
  JSON.stringify({ ...typeConfig, include: ['examples/*/App.tsx'] }),
)
run(bin('tsc'), ['-p', 'tsconfig.json'])
await writeFile(
  join(app, 'tsconfig.probe.json'),
  JSON.stringify({
    extends: './tsconfig.json',
    compilerOptions: { allowJs: true, types: ['jest', 'react'] },
    include: ['consumer.test.tsx', 'App.jsx'],
  }),
)
run(bin('tsc'), ['-p', 'tsconfig.probe.json'])
run(bin('jest'), ['--runInBand', '--runTestsByPath', 'consumer.test.tsx'])
function sources(map) {
  return map.sources ?? map.sections.flatMap((section) => sources(section.map))
}
for (const platform of ['android', 'ios']) {
  const map = join(work, `${platform}.map`)
  run(bin('react-native'), [
    'bundle',
    '--entry-file',
    'index.js',
    '--platform',
    platform,
    '--dev',
    'false',
    '--max-workers',
    '3',
    '--bundle-output',
    join(work, `${platform}.bundle`),
    '--sourcemap-output',
    map,
    '--assets-dest',
    join(work, `${platform}-assets`),
  ])
  const modules = new Set(sources(await json(map)).map((path) => resolve(app, path)))
  for (const id of Object.keys(titles))
    assert.ok(modules.has(join(app, 'examples', id, 'App.tsx')), id)
  assert.ok(modules.has(entry), 'Missing installed native entry')
  for (const file of modules) {
    if (file.includes('/better-drag/'))
      assert.ok(file.startsWith(join(app, 'node_modules/better-drag/')), 'Unexpected library path')
  }
  console.log(platform, 'Metro included all nine apps and the installed npm package')
}
if (process.argv.includes('--android'))
  run(
    './gradlew',
    [
      '--no-daemon',
      '--max-workers',
      '4',
      `-PreactNativeArchitectures=${process.env.BETTER_DRAG_ABI ?? 'arm64-v8a'}`,
      ':app:assembleRelease',
    ],
    join(app, 'android'),
  )
