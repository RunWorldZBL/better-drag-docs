// Private, self-contained hardware check. Never read or write the public site build.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { x } from 'tar'
import { build } from 'vite'

const read = (path) => readFile(path, 'utf8')
const { version, revision, sha256, filename, dirty } = JSON.parse(
  await read('vendor/artifact.json'),
)
assert.equal(dirty, false)
assert.match(revision, /^[0-9a-f]{40}$/)
assert.match(version, /^[0-9a-z.-]+$/i)
assert.equal(filename, `better-drag-${version}.tgz`)
const file = `vendor/${sha256.slice(0, 16)}/${filename}`
assert.equal(
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex'),
  sha256,
)
const cwd = await mkdtemp(join(tmpdir(), 'bd-check-'))
try {
  await x({ file, cwd, strip: 1 })
  const pkg = JSON.parse(await read(join(cwd, 'package.json')))
  assert.equal(pkg.version, version)
  assert.equal(pkg.name, 'better-drag')
  const result = await build({
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    resolve: {
      alias: [
        { find: /^better-drag$/, replacement: join(cwd, pkg.exports['.'].import) },
        {
          find: /^better-drag\/gestures$/,
          replacement: join(cwd, pkg.exports['./gestures'].import),
        },
      ],
    },
    define: { __PIN__: JSON.stringify({ version, revision, sha256 }) },
    build: {
      write: false,
      lib: { entry: 'tools/device-check/main.ts', formats: ['iife'], name: 'deviceCheck' },
    },
  })
  const { output } = Array.isArray(result) ? result[0] : result
  assert.equal(output.length, 1)
  assert.equal(output[0].type, 'chunk')
  const code = output[0].code
  assert.doesNotMatch(code, /<\/script/i)
  const css = await read('tools/device-check/style.css')
  const html = (await read('tools/device-check/index.html'))
    .replace('/*css*/', () => css)
    .replace('/*js*/', () => code)
  const license = await read(join(cwd, 'LICENSE'))
  await mkdir('.artifacts/device-check', { recursive: true })
  await writeFile('.artifacts/device-check/index.html', `${html}\n<!-- ${license} -->\n`)
  console.log('Private check · .artifacts/device-check/index.html', version, revision, sha256)
} finally {
  await rm(cwd, { recursive: true, force: true })
}
