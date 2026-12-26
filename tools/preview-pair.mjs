import assert from 'node:assert/strict'
import { once } from 'node:events'
import { constants, lstatSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { isIPv4 } from 'node:net'
import { networkInterfaces } from 'node:os'
import { extname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { gzipSync } from 'node:zlib'
import { entries, filesDigest, json } from './archives.mjs'

const loopback = '127.0.0.1'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.tgz': 'application/gzip',
  '.png': 'image/png',
}

const fingerprinted = /^v\/[^/]+\/assets\/[^/]+-[\w-]{8}\.(js|css|woff2|ttf|png|tgz|json)$/
function snapshot(root, current) {
  const dist = join(root, 'dist')
  const manifest = join(root, '.artifacts/built.json')
  const { siteSha256 } = json(manifest)
  assert.match(siteSha256, /^[a-f0-9]{64}$/)
  if (siteSha256 === current?.siteSha256) return current
  assert.ok(lstatSync(dist).isDirectory(), 'Expected a real dist directory')
  const paths = entries(dist)
  const files = new Map(
    paths.map((path) => [
      path,
      readFileSync(join(dist, path), { flag: constants.O_RDONLY | constants.O_NOFOLLOW }),
    ]),
  )
  assert.equal(
    filesDigest(paths, (path) => files.get(path)),
    siteSha256,
    'Site digest mismatch',
  )
  assert.ok(files.has('index.html'), 'Missing index.html')
  // A second build may have replaced dist while this one was loading.
  assert.equal(json(manifest).siteSha256, siteSha256, 'Build changed during verification')
  // Old tabs may still lazy-load chunks. Keep only the previous build's
  // fingerprinted assets, never its pages or unversioned data.
  const previous = new Map()
  for (const [path, data] of current?.files ?? []) {
    if (!files.has(path) && fingerprinted.test(path)) {
      previous.set(path, data)
    }
  }
  return { files, siteSha256, previous, previousHash: current?.siteSha256 }
}

function isPrivate(ip) {
  return isIPv4(ip) && /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(ip)
}

function lanAccess(address) {
  const local = Object.values(networkInterfaces())
    .flat()
    .find((item) => item.address === address && !item.internal)
  assert.ok(isPrivate(address) && local, 'Specify a local private IPv4 address for --lan')
  const mask = local.netmask.split('.').map(Number)
  const subnet = address.split('.').map((part, i) => part & mask[i])
  return (remote) =>
    isPrivate(remote) && remote.split('.').every((part, i) => (part & mask[i]) === subnet[i])
}

// Cache only requested variants, keyed by the exact verified bytes. When the
// current and retained snapshots release a buffer its gzip variant can go too.
const compressed = new WeakMap()
function gzip(data) {
  if (!compressed.has(data)) compressed.set(data, gzipSync(data, { level: 4 }))
  return compressed.get(data)
}

function negotiate(header = '', compressible) {
  const weights = new Map()
  for (const item of header.toLowerCase().split(',')) {
    const match = /^(gzip|identity|\*)(?:\s*;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/.exec(
      item.trim(),
    )
    if (match) weights.set(match[1], Number(match[2] ?? 1))
  }
  const wildcard = weights.get('*')
  const gz = weights.get('gzip') ?? wildcard ?? 0
  const raw = weights.get('identity')
  if (compressible && gz > 0 && gz >= (raw ?? 0)) return 'gzip'
  if (raw === 0 || (raw === undefined && wildcard === 0)) return null
  return 'identity'
}

function serve(req, res, site) {
  function reject(status) {
    res.writeHead(status)
    res.end()
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return reject(405)
  // Inspect the raw path first. URL normalization would erase traversal attempts.
  const raw = req.url.split('?', 1)[0]
  if (!raw.startsWith('/') || /%2f|%5c/i.test(raw)) return reject(400)
  let path
  try {
    path = decodeURIComponent(raw.slice(1))
  } catch {
    return reject(400)
  }
  if (!path || path.endsWith('/')) path += 'index.html'
  if (path.includes('\\') || path.split('/').some((part) => !part || part.startsWith('.')))
    return reject(404)
  let data = site.files.get(path) ?? site.previous.get(path)
  let status = 200
  if (!data) {
    // Only a page navigation may use the current build's recovery document.
    const acceptsHtml = req.headers.accept
      ?.split(',')
      .some(
        (type) =>
          /^text\/html(?:\s*;|$)/i.test(type.trim()) &&
          !/;\s*q\s*=\s*0(?:\.0*)?\s*(?:;|$)/i.test(type),
      )
    if (!acceptsHtml || !['', '.html'].includes(extname(path))) return reject(404)
    path = '404.html'
    data = site.files.get(path)
    if (!data) return reject(404)
    status = 404
  }
  const compressible = data.length >= 1024 && /\.(html|css|js|json|txt)$/.test(path)
  const coding = negotiate(req.headers['accept-encoding'], compressible)
  if (compressible || !coding) res.setHeader('Vary', 'Accept-Encoding')
  if (!coding) return reject(406)
  if (coding === 'gzip') res.setHeader('Content-Encoding', 'gzip')
  const body = coding === 'gzip' ? gzip(data) : data
  res.writeHead(status, {
    'Content-Type': types[extname(path)] ?? 'application/octet-stream',
    'Content-Length': body.length,
    'X-Preview-SHA256': site.files.has(path) ? site.siteSha256 : site.previousHash,
    'Cache-Control':
      fingerprinted.test(path) && /\.(js|css|woff2|ttf)$/.test(path)
        ? 'private, max-age=31536000, immutable'
        : 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
  })
  res.end(body)
}

export async function startPreview({ root, port, lan }) {
  const bindings = [{ address: loopback, allow: (remote) => remote === loopback }]
  if (lan !== undefined) bindings.push({ address: lan, allow: lanAccess(lan) })
  let site = snapshot(root)
  let timer
  const servers = []
  function close() {
    clearInterval(timer)
    for (const server of servers) {
      server.close()
      server.closeAllConnections()
    }
  }
  try {
    for (const { address, allow } of bindings) {
      const server = createServer((req, res) => {
        const host = req.headers.host
        const suffix = port === 80 ? '' : `:${port}`
        const match =
          host === address + suffix || (address === loopback && host === `localhost${suffix}`)
        if (!match || !allow(req.socket.remoteAddress)) {
          res.writeHead(403)
          return res.end()
        }
        serve(req, res, site)
      })
      server.listen(port, address)
      await once(server, 'listening')
      servers.push(server)
      port = server.address().port
    }
    // One synchronous read/verify/swap for both listeners. Poll the small
    // manifest so a directory rename or an incomplete write cannot lose a build.
    let failure
    timer = setInterval(() => {
      try {
        const next = snapshot(root, site)
        if (site !== next) {
          site = next
          console.log('Preview updated:', site.siteSha256)
        }
        failure = undefined
      } catch (error) {
        if (failure !== error.message) console.warn('Keeping verified preview:', error.message)
        failure = error.message
      }
    }, 500)
    return { port, close, siteSha256: site.siteSha256 }
  } catch (error) {
    close()
    throw error
  }
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      lan: { type: 'string' },
      port: { type: 'string', default: '4173' },
      verify: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  })
  if (values.help) {
    console.log(
      'node tools/preview-pair.mjs --lan <private IPv4> [--port 4173] [--verify]\nRun from the docs root after building. --verify checks without listening. Stop with Ctrl+C.',
    )
  } else {
    const root = process.cwd()
    const port = Number(values.port)
    assert.ok(/^\d+$/.test(values.port) && port >= 1 && port <= 65535, 'Expected --port 1..65535')
    const lan = values.lan
    if (values.verify) {
      if (lan !== undefined) lanAccess(lan)
      console.log('Verified preview:', snapshot(root).siteSha256)
    } else {
      assert.ok(lan, 'Specify --lan <private IPv4> to start both listeners')
      const server = await startPreview({ root, port, lan })
      process.once('SIGINT', server.close)
      process.once('SIGTERM', server.close)
      console.log('Preview:', server.siteSha256)
      for (const host of [loopback, lan]) console.log(`http://${host}:${server.port}/`)
    }
  }
}
