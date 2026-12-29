import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { preview } from 'vite'
import { newestReleaseFirst } from '../../../src/app/version.ts'

const serial = process.argv[2]
const work = '.local/mobile-web-android'
const site = process.argv[3] ?? 'dist'
const app = 'org.betterdrag.mobileweb'
const adb = (...args) =>
  execFileSync('adb', ['-s', serial, ...args.map(String)], {
    timeout: 30000,
    maxBuffer: 8_000_000,
  })
const shell = (...args) =>
  adb('shell', ...args)
    .toString()
    .trim()

async function inspect(port, resources) {
  const origin = `127.0.0.1:${port}`
  const targets = await fetch(`http://${origin}/json/list`, {
    signal: AbortSignal.timeout(5000),
  })
  const [page] = await targets.json()
  assert.ok(page, 'No debuggable WebView')
  const view = JSON.parse(page.description)
  assert.ok(view.visible && view.width < view.height)
  // Use CDP for navigation and observation only. All input comes from Android.
  const socket = new WebSocket(`ws://${origin}${new URL(page.webSocketDebuggerUrl).pathname}`)
  resources.defer(() => socket.close())
  await once(socket, 'open', { signal: AbortSignal.timeout(5000) })
  let id = 0
  const errors = []
  socket.addEventListener('message', ({ data }) => {
    const { method, params } = JSON.parse(data)
    if (method === 'Runtime.exceptionThrown')
      errors.push(params.exceptionDetails.exception?.description)
  })
  async function send(method, params = {}) {
    socket.send(JSON.stringify({ id: ++id, method, params }))
    const signal = AbortSignal.timeout(10000)
    while (true) {
      const [event] = await once(socket, 'message', { signal })
      const message = JSON.parse(event.data)
      if (message.id !== id) continue
      assert.ifError(message.error)
      assert.deepEqual(errors, [])
      assert.ifError(message.result.exceptionDetails)
      return message.result
    }
  }
  await send('Runtime.enable')
  const read = async (fn, arg) =>
    (
      await send('Runtime.evaluate', {
        expression: `(${fn})(${JSON.stringify(arg)})`,
        returnByValue: true,
      })
    ).result.value
  async function platformFonts(selector) {
    await send('DOM.enable')
    await send('CSS.enable')
    const { root } = await send('DOM.getDocument', { depth: 0 })
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector })
    return (await send('CSS.getPlatformFontsForNode', { nodeId })).fonts
  }
  return { read, view, platformFonts, navigate: (url) => send('Page.navigate', { url }) }
}

export async function open(test, { screenshots = work } = {}) {
  assert.match(serial ?? '', /^emulator-\d+$/, 'Pass a dedicated BetterDrag emulator')
  assert.match(adb('emu', 'avd', 'name').toString(), /^BetterDrag[_-]/)
  assert.equal(shell('getprop', 'sys.boot_completed'), '1')
  assert.equal(shell('pm', 'list', 'packages', app), '', 'Use a clean dedicated emulator')
  const [release] = JSON.parse(readFileSync(`${site}/versions.json`, 'utf8')).sort(
    newestReleaseFirst,
  )
  const { version, revision, sha256 } = JSON.parse(
    readFileSync(`${site}/v/${release.version}/release.json`, 'utf8'),
  )
  assert.deepEqual({ version, revision, sha256 }, release, 'Mismatched site snapshot')
  console.log(release, 'Android', shell('getprop', 'ro.build.version.release'), shell('wm', 'size'))
  console.log(
    shell('dumpsys', 'webviewupdate')
      .split('\n')
      .find((s) => s.includes('Current WebView package')),
  )
  await using resources = new AsyncDisposableStack()
  const server = await preview({
    configFile: false,
    logLevel: 'error',
    appType: 'mpa',
    build: { outDir: site },
    preview: { host: '127.0.0.1', port: 0 },
  })
  resources.defer(() => server.close())
  const host = server.httpServer.address().port
  const port = adb('reverse', 'tcp:0', `tcp:${host}`).toString().trim()
  assert.match(port, /^\d+$/)
  resources.defer(() => adb('reverse', '--remove', `tcp:${port}`))
  adb('install', '-t', `${work}/test.apk`)
  resources.defer(() => adb('uninstall', app))
  shell('am', 'start', '-W', '-n', `${app}/.MainActivity`)
  const pid = shell('pidof', app)
  assert.match(pid, /^\d+$/)
  const debug = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`)
    .toString()
    .trim()
  assert.match(debug, /^\d+$/)
  resources.defer(() => adb('forward', '--remove', `tcp:${debug}`))
  const { read, view, navigate, platformFonts } = await inspect(debug, resources)
  console.log(
    'Touch capability',
    await read(() => ({
      maxTouchPoints: navigator.maxTouchPoints,
      coarse: matchMedia('(any-pointer: coarse)').matches,
    })),
  )
  const base = `http://127.0.0.1:${port}/v/${release.version}/`
  function visit(path, selector, query = '', locale = 'en') {
    return visitPage(`${locale}/lab/${path}/${query}`, selector)
  }
  async function visitPage(path, selector) {
    const url = base + path
    await navigate(url)
    for (let i = 0; i < 100; i++) {
      await wait(100)
      if (
        await read(
          ([s, expected]) =>
            location.href === expected &&
            document.querySelector('html[data-ready]') &&
            !!document.querySelector(s) &&
            document.fonts.status === 'loaded',
          [selector, url],
        )
      )
        return
    }
    assert.fail(`Not ready: ${path} ${await read(() => document.body.textContent.slice(0, 200))}`)
  }
  async function center(selector) {
    const point = await read((s) => {
      const node = document.querySelector(s)
      const { x, y, width, height } = node.getBoundingClientRect()
      const cx = x + width / 2
      const cy = y + height / 2
      if (width && height && node.contains(document.elementFromPoint(cx, cy)))
        return { x: cx, y: cy }
    }, selector)
    assert.ok(point, `Touch target must be visible: ${selector}`)
    return point
  }
  // CDP reports the actual WebView origin, including display cutouts and system insets.
  const ratio = await read(() => devicePixelRatio)
  function physical({ x, y }) {
    assert.ok(x > 0 && x * ratio < view.width && y > 0 && y * ratio < view.height)
    return [view.screenX + Math.round(x * ratio), view.screenY + Math.round(y * ratio)]
  }
  async function tap(point) {
    shell('input', 'tap', ...physical(point))
    await wait(150)
  }
  async function swipe(start, end) {
    shell('input', 'swipe', ...physical(start), ...physical(end), 500)
    await wait(400)
  }
  async function pinch({ x, y }) {
    const [, width, height] = /^Physical size: (\d+)x(\d+)$/.exec(shell('wm', 'size'))
    const axes = shell('getevent', '-lp')
    const maxX = Number(/ABS_MT_POSITION_X.*min 0, max (\d+)/.exec(axes)[1])
    const maxY = Number(/ABS_MT_POSITION_Y.*min 0, max (\d+)/.exec(axes)[1])
    function position(dx, dy) {
      const [px, py] = physical({ x: x + dx, y: y + dy })
      return [`3:53:${Math.round((px * maxX) / width)}`, `3:54:${Math.round((py * maxY) / height)}`]
    }
    const send = (...args) =>
      assert.match(adb('emu', 'event', 'send', ...args, '0:0:0').toString(), /^OK/)
    // Linux MT slots 0 and 1, mirrored around the stage center.
    // Half-vector (40,0) -> (60,32) CSS pixels, ratio 1.7 and clockwise 28.07°.
    try {
      send('3:47:0', '3:57:17', ...position(-40, 0), '3:58:512', '1:330:1')
      await wait(70)
      send('3:47:1', '3:57:18', ...position(40, 0), '3:58:512')
      await wait(70)
      for (let i = 1; i <= 8; i++) {
        const dx = 40 + 2.5 * i,
          dy = 4 * i
        send('3:47:0', ...position(-dx, -dy), '3:47:1', ...position(dx, dy))
        await wait(45)
      }
    } finally {
      send('3:47:1', '3:57:-1')
      await wait(80)
      send('3:47:0', '3:57:-1', '1:330:0')
    }
    await wait(400)
  }
  function screenshot(name) {
    const png = adb('exec-out', 'screencap', '-p')
    writeFileSync(`${screenshots}/${name}.png`, png)
    return png
  }
  await test({
    visit,
    visitPage,
    read,
    swipe,
    tap,
    pinch,
    center,
    screenshot,
    platformFonts,
    physical,
  })
}
