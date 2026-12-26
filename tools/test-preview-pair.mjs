import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { gunzipSync } from 'node:zlib'
import { treeDigest } from './archives.mjs'
import { startPreview } from './preview-pair.mjs'

const loopback = '127.0.0.1'
const lan = process.env.PREVIEW_TEST_LAN

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'better-drag-preview-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dist = join(root, 'dist')
  const manifest = join(root, '.artifacts/built.json')
  mkdirSync(join(root, '.artifacts'))
  function build(files) {
    rmSync(dist, { recursive: true, force: true })
    for (const [path, bytes] of Object.entries(files)) {
      mkdirSync(join(dist, path, '..'), { recursive: true })
      writeFileSync(join(dist, path), bytes)
    }
    const siteSha256 = treeDigest(dist)
    writeFileSync(manifest, JSON.stringify({ siteSha256 }))
    return siteSha256
  }
  async function listen(address) {
    const server = await startPreview({ root, lan: address, port: 0 })
    t.after(server.close)
    const get = (path = '/', options = {}) =>
      new Promise((resolve, reject) => {
        const req = request(
          { agent: false, host: loopback, port: server.port, path, ...options },
          (res) => {
            const chunks = []
            res.on('data', (chunk) => chunks.push(chunk))
            res.on('end', () => {
              const bytes = Buffer.concat(chunks)
              resolve({
                status: res.statusCode,
                headers: res.headers,
                bytes,
                body: bytes.toString(),
              })
            })
          },
        )
        req.on('error', reject)
        req.end()
      })
    return Object.assign(get, { port: server.port })
  }
  return { build, listen, dist, manifest, root }
}

test('only the full verified build is served, with a digest for comparison', async (t) => {
  const { build, listen, dist } = fixture(t)
  const hash = build({ 'index.html': 'home', 'v/1.0.0/en/index.html': 'guide' })
  writeFileSync(join(dist, 'extra.txt'), 'unbuilt')
  await assert.rejects(listen(), /digest/)
  rmSync(join(dist, 'extra.txt'))
  const get = await listen()
  const home = await get()
  assert.equal(home.status, 200)
  assert.equal(home.body, 'home')
  assert.equal(home.headers['x-preview-sha256'], hash)
  assert.equal(home.headers['cache-control'], 'no-store')
  assert.equal((await get('/v/1.0.0/en/?local')).body, 'guide')
  assert.equal((await get('/extra.txt')).status, 404)
})

test('missing pages use the verified HTML 404, without sending it for assets or unsafe paths', async (t) => {
  const { build, listen } = fixture(t)
  const recovery = '<a href="/v/1.0.0/en/guide/">Guide</a><button>Search</button>'
  const hash = build({ 'index.html': 'home', '404.html': recovery })
  const get = await listen()
  const headers = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }
  const path = '/v/1.0.0/en/guide/removed/?lang=en'
  const page = await get(path, { headers })
  assert.equal(page.status, 404)
  assert.equal(page.body, recovery)
  assert.equal(page.headers['content-type'], 'text/html; charset=utf-8')
  assert.equal(page.headers['cache-control'], 'no-store')
  assert.equal(page.headers['x-preview-sha256'], hash)
  const head = await get(path, { headers, method: 'HEAD' })
  assert.equal(head.status, 404)
  assert.equal(head.headers['content-length'], String(Buffer.byteLength(recovery)))
  assert.equal(head.body, '')
  for (const missing of ['/v/1.0.0/assets/missing.js', '/.env', '/x/../removed/']) {
    const response = await get(missing, { headers })
    assert.equal(response.status, 404)
    assert.equal(response.body, '')
  }
  assert.equal((await get(path, { headers: { accept: 'application/json' } })).body, '')
})

test('the preview accepts only read requests for public build paths on the bound host', async (t) => {
  const { build, listen } = fixture(t)
  build({
    'index.html': 'home',
    '.env': 'secret',
    '.private/index.html': 'secret',
    'main.js': 'js',
  })
  const get = await listen()
  assert.equal((await get('/', { headers: { host: 'untrusted.test' } })).status, 403)
  assert.equal((await get('/', { headers: { host: `localhost:${get.port}` } })).status, 200)
  assert.equal((await get('/', { method: 'POST' })).status, 405)
  const head = await get('/main.js', { method: 'HEAD' })
  assert.equal(head.status, 200)
  assert.equal(head.headers['content-length'], '2')
  assert.match(head.headers['content-type'], /javascript/)
  assert.equal(head.body, '')
  for (const path of [
    '/.env',
    '/.private/',
    '/%2Eenv',
    '/x/../index.html',
    '/%2e%2e/index.html',
    '//index.html',
    '/x%2f../index.html',
    '/x\\..\\index.html',
    '/%GG',
    '/.artifacts/built.json',
    '/tools/dev',
    'http://other/index.html',
  ]) {
    const response = await get(path)
    assert.ok([400, 404].includes(response.status), path)
    assert.equal(response.body, '')
  }
})

test('rejects wildcard, loopback, public and unassigned LAN interfaces', async (t) => {
  const { build, listen } = fixture(t)
  build({ 'index.html': 'home' })
  for (const address of ['0.0.0.0', '127.0.0.1', '8.8.8.8', 'localhost', '::', '192.168.100.255']) {
    await assert.rejects(listen(address), /private IPv4/)
  }
})

test('one port on two specific interfaces, each restricted to its own host and subnet', {
  skip: !lan,
}, async (t) => {
  const { build, listen } = fixture(t)
  const digest = build({ 'index.html': 'hello' })
  const get = await listen(lan)
  const phone = await get('/', { host: lan })
  assert.equal(phone.status, 200)
  assert.equal(phone.headers['x-preview-sha256'], digest)
  assert.deepEqual(phone.body, (await get()).body)
  assert.equal(
    (await get('/', { host: lan, headers: { host: `localhost:${get.port}` } })).status,
    403,
  )
  assert.equal((await get('/', { headers: { host: `${lan}:${get.port}` } })).status, 403)
  assert.equal((await get('/', { host: lan, method: 'DELETE' })).status, 405)
})

test('both views keep the last good snapshot until every new file matches the manifest', async (t) => {
  const { build, listen, manifest, dist } = fixture(t)
  const first = build({
    'index.html': 'one',
    'v/1.0.0/assets/app-B77Qm_Ek.js': 'old js'.repeat(500),
    'data.txt': 'one'.repeat(500),
    'deleted.json': 'old data',
  })
  const get = await listen(lan)
  const hosts = lan ? [loopback, lan] : [loopback]
  const headers = { 'accept-encoding': 'gzip' }
  async function check(body, digest) {
    for (const host of hosts) {
      const page = await get('/', { host })
      assert.equal(page.body, body)
      assert.equal(page.headers['x-preview-sha256'], digest)
      const data = await get('/data.txt', { host, headers })
      assert.equal(gunzipSync(data.bytes).toString(), body.repeat(500))
    }
  }
  await check('one', first)
  writeFileSync(manifest, '{')
  rmSync(dist, { recursive: true })
  await delay(600)
  await check('one', first)
  const second = build({
    'index.html': 'two',
    'v/1.0.0/assets/app-New00001.js': 'new js',
    'data.txt': 'two'.repeat(500),
  })
  writeFileSync(join(dist, 'index.html'), 'damaged')
  await delay(600)
  await check('one', first)
  writeFileSync(join(dist, 'index.html'), 'two')
  for (let i = 0; i < 40 && (await get()).body !== 'two'; i++) await delay(50)
  await check('two', second)
  for (const host of hosts) {
    assert.equal((await get('/v/1.0.0/assets/app-New00001.js', { host })).body, 'new js')
    assert.equal((await get('/deleted.json', { host })).status, 404)
    const old = await get('/v/1.0.0/assets/app-B77Qm_Ek.js', { host, headers })
    assert.equal(gunzipSync(old.bytes).toString(), 'old js'.repeat(500))
    assert.equal(old.headers['x-preview-sha256'], first)
  }
})

test('CLI verifies a build without listening and refuses a redirected dist or invalid port', (t) => {
  const { root, dist, build } = fixture(t)
  const hash = build({ 'index.html': 'hello' })
  const run = (...args) =>
    spawnSync(
      process.execPath,
      [join(import.meta.dirname, 'preview-pair.mjs'), '--verify', ...args],
      { cwd: root, encoding: 'utf8', timeout: 4000 },
    )
  const result = run()
  assert.equal(result.status, 0)
  assert.match(result.stdout, new RegExp(hash))
  assert.equal(run('--port', '65536').status, 1)
  const moved = join(root, 'moved')
  renameSync(dist, moved)
  symlinkSync(moved, dist, 'dir')
  assert.equal(run().status, 1)
})

test('a busy LAN port leaves no loopback-only server behind', { skip: !lan }, async (t) => {
  const { build, root } = fixture(t)
  build({ 'index.html': 'home' })
  const busy = createServer((socket) => socket.destroy())
  busy.listen(0, lan)
  await once(busy, 'listening')
  t.after(() => busy.close())
  const port = busy.address().port
  await assert.rejects(startPreview({ root, lan, port }), { code: 'EADDRINUSE' })
  const local = await startPreview({ root, port })
  t.after(local.close)
  assert.equal(local.port, port)
})

test('both views negotiate gzip for large text and HEAD describes the requested representation', async (t) => {
  const { build, listen } = fixture(t)
  const text = '<p>移动预览</p>'.repeat(800)
  const hash = build({ 'index.html': text, 'short.txt': 'small' })
  const get = await listen(lan)
  for (const host of lan ? [loopback, lan] : [loopback]) {
    const headers = { 'accept-encoding': 'br, GZip; q=0.7' }
    const compressed = await get('/', { host, headers })
    assert.equal(compressed.headers['content-encoding'], 'gzip')
    assert.equal(compressed.headers.vary, 'Accept-Encoding')
    assert.equal(compressed.headers['x-preview-sha256'], hash)
    assert.equal(compressed.headers['cache-control'], 'no-store')
    assert.equal(compressed.headers['content-length'], String(compressed.bytes.length))
    assert.ok(compressed.bytes.length < Buffer.byteLength(text))
    assert.equal(gunzipSync(compressed.bytes).toString(), text)
    const head = await get('/', { host, headers, method: 'HEAD' })
    assert.equal(head.headers['content-encoding'], 'gzip')
    assert.equal(head.headers['content-length'], String(compressed.bytes.length))
    assert.equal(head.body, '')
    for (const encoding of ['gzip;q=0, *;q=1', 'br', 'gzip;q=0.2,identity;q=1']) {
      const raw = await get('/', { host, headers: { 'accept-encoding': encoding } })
      assert.equal(raw.headers['content-encoding'], undefined)
      assert.equal(raw.headers.vary, 'Accept-Encoding')
      assert.equal(raw.body, text)
    }
    assert.equal(
      (await get('/short.txt', { host, headers })).headers['content-encoding'],
      undefined,
    )
    assert.equal(
      (await get('/', { host, headers: { 'accept-encoding': 'gzip;q=0, identity;q=0' } })).status,
      406,
    )
  }
})

test('only fingerprinted scripts, styles and fonts are privately cacheable, binaries stay raw', async (t) => {
  const { build, listen } = fixture(t)
  const content = 'x'.repeat(4096)
  const base = 'v/1.0.0/assets/'
  const fresh = [
    'index.html',
    'versions.json',
    'v/1.0.0/index.html',
    'v/1.0.0/release.json',
    `${base}app.js`,
    `${base}style.css`,
    `${base}font.woff2`,
  ]
  const assets = [
    'app-B77Qm_Ek.js',
    'style-Ee7B_zKz.css',
    'font-T7eNr4-Q.woff2',
    'zh-CN-native-BqvSqfqF.ttf',
  ]
  const binaries = ['file-D7eN44-Q.tgz', 'icon-87eN33-Q.png']
  build(
    Object.fromEntries(
      [...fresh, ...[...assets, ...binaries].map((name) => base + name)].map((path) => [
        path,
        content,
      ]),
    ),
  )
  const get = await listen(lan)
  for (const host of lan ? [loopback, lan] : [loopback]) {
    const options = { host, headers: { 'accept-encoding': 'gzip' } }
    for (const name of fresh)
      assert.equal((await get(`/${name}`, options)).headers['cache-control'], 'no-store')
    for (const name of [...assets, ...binaries]) {
      const { headers, bytes } = await get(`/${base}${name}`, options)
      if (assets.includes(name))
        assert.equal(headers['cache-control'], 'private, max-age=31536000, immutable')
      if (name.endsWith('.ttf')) assert.equal(headers['content-type'], 'font/ttf')
      if (name.endsWith('.js') || name.endsWith('.css'))
        assert.equal(gunzipSync(bytes).toString(), content)
      else {
        assert.equal(headers['content-encoding'], undefined)
        assert.equal(bytes.toString(), content)
      }
    }
  }
})
