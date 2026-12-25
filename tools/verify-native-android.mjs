import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

const serial = process.argv[2]
assert.match(serial ?? '', /^emulator-\d+$/, 'Pass a dedicated BetterDrag emulator')
const adb = (...args) =>
  execFileSync('adb', ['-s', serial, ...args.map(String)], {
    maxBuffer: 32_000_000,
    timeout: 90000,
  })
assert.match(adb('emu', 'avd', 'name').toString(), /^BetterDrag[_-]/)
const digest = JSON.parse(readFileSync('vendor/artifact.json', 'utf8')).sha256
const work = resolve('.local/verify-native', digest.slice(0, 16))
const host = join(work, 'consumer')
const titles = JSON.parse(readFileSync(join(host, 'titles.json'), 'utf8'))
const app = 'com.betterdragnative'
adb('install', '-r', join(host, 'android/app/build/outputs/apk/release/app-release.apk'))
adb('shell', 'am', 'start', '-S', '-W', '-n', `${app}/.MainActivity`)
function screen() {
  const xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty').toString()
  assert.ok(xml.includes(app) && xml.includes('select-transform'), 'Test gallery not visible')
  return xml
}
function bounds(xml, token) {
  const node = xml.match(/<node\s[^>]*>/g).find((n) => n.includes(token))
  assert.ok(node, `Missing ${token}`)
  const [l, t, r, b] = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node).slice(1).map(Number)
  return { x: Math.round((l + r) / 2), y: Math.round((t + b) / 2), bottom: b }
}
await wait(900)
const menu = screen()
const top = bounds(menu, 'select-transform').bottom
const size = adb('shell', 'wm', 'size').toString()
assert.ok(!size.includes('Override size'))
const [, w, h] = /Physical size: (\d+)x(\d+)/.exec(size).map(Number)
assert.ok(w < h)
function tile(leftOnly = false) {
  // Android screencap's 16-byte header precedes RGBA pixels on the test AVD.
  const frame = adb('exec-out', 'screencap')
  assert.equal(frame.readUInt32LE(0), w)
  assert.equal(frame.readUInt32LE(4), h)
  assert.equal(frame.readUInt32LE(8), 1)
  assert.equal(frame.length, 16 + w * h * 4)
  let totalX = 0,
    totalY = 0
  const pixels = []
  let left = w,
    right = 0
  for (let y = top; y < h; y++) {
    for (let x = 0; x < (leftOnly ? w / 2 : w); x++) {
      const offset = 16 + 4 * (y * w + x)
      if (
        Math.abs(frame[offset] - 56) > 5 ||
        Math.abs(frame[offset + 1] - 88) > 5 ||
        Math.abs(frame[offset + 2] - 250) > 5
      )
        continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      totalX += x
      totalY += y
      pixels.push(y * w + x)
    }
  }
  const area = pixels.length
  assert.ok(area > 1000, 'Missing blue tile')
  const cx = totalX / area,
    cy = totalY / area
  // For a rounded square the fourth complex moment turns four times as fast
  // as its edges. Unlike a bounding rectangle, this also detects rotation.
  let real = 0,
    imag = 0
  for (const pixel of pixels) {
    const x = (pixel % w) - cx,
      y = Math.floor(pixel / w) - cy
    real += x ** 4 - 6 * x * x * y * y + y ** 4
    imag += 4 * x * y * (x * x - y * y)
  }
  return {
    x: Math.round(cx),
    y: Math.round(cy),
    area,
    width: right - left + 1,
    angle: (Math.atan2(-imag, -real) * 45) / Math.PI,
  }
}
async function pinch({ x, y }, unit) {
  const axes = adb('shell', 'getevent', '-lp').toString()
  function limit(axis) {
    return Number(new RegExp(`ABS_MT_POSITION_${axis}[^\\n]*min 0, max (\\d+)`).exec(axes)[1])
  }
  const sx = limit('X') / w,
    sy = limit('Y') / h
  const at = (x, y) => [`3:53:${Math.round(x * sx)}`, `3:54:${Math.round(y * sy)}`]
  const send = (...args) =>
    assert.match(adb('emu', 'event', 'send', ...args, '0:0:0').toString(), /^OK/)
  const radius = unit * 0.66
  try {
    send('3:47:0', '3:57:17', ...at(x - radius, y), '3:58:512', '1:330:1')
    await wait(70)
    send('3:47:1', '3:57:18', ...at(x + radius, y), '3:58:512')
    await wait(70)
    for (let i = 1; i <= 8; i++) {
      const dx = radius * (1 + i / 16),
        dy = (radius * i) / 10
      send('3:47:0', ...at(x - dx, y - dy), '3:47:1', ...at(x + dx, y + dy))
      await wait(38)
    }
  } finally {
    send('3:47:1', '3:57:-1')
    await wait(80)
    send('3:47:0', '3:57:-1', '1:330:0')
  }
}
for (const [id, title] of Object.entries(titles)) {
  const button = bounds(menu, `resource-id="select-${id}"`)
  adb('shell', 'input', 'tap', button.x, button.y)
  await wait(450)
  const xml = screen()
  assert.ok(xml.includes(`text="${title}"`), id)
  if (id === 'recognizers') {
    adb('shell', 'input', 'tap', Math.round(w / 2), Math.round(0.65 * h))
    await wait(550)
    assert.match(screen(), /tap · end/)
    console.log(id, 'tap ended')
  } else {
    const before = tile(id === 'multi')
    const unit = Math.sqrt(before.area)
    const dx = Math.round(unit * (id === 'multi' ? 0.3 : 0.88)),
      dy = Math.round(unit * 0.42)
    if (id === 'transform') await pinch(before, unit)
    else adb('shell', 'input', 'swipe', before.x, before.y, before.x + dx, before.y + dy, '510')
    await wait(1200)
    const after = tile(id === 'multi')
    const movedX = after.x - before.x,
      movedY = after.y - before.y
    if (id === 'transform') {
      const scale = Math.sqrt(after.area / before.area)
      const rotation = after.angle - before.angle
      console.log(id, 'scale', scale.toFixed(2), 'rotation', rotation.toFixed(1))
      assert.ok(Math.abs(scale - 1.7) < 0.1 && Math.abs(rotation - 28) < 3)
    } else {
      console.log(id, 'movement', movedX, movedY)
      assert.ok(movedX > dx * 0.65, `${id} horizontal movement`)
      if (id === 'axis') assert.ok(Math.abs(movedY) < 3)
      else assert.ok(movedY > dy * 0.6, `${id} vertical movement`)
      if (id === 'snap') {
        const grid = (40 * before.width) / 78
        assert.ok(
          Math.abs(movedX - 2 * grid) < 4 && Math.abs(movedY - grid) < 4,
          'snapped by two columns and one row',
        )
      }
      if (id === 'free' || id === 'controlled')
        assert.ok(Math.abs(movedX - dx) < 10 && Math.abs(movedY - dy) < 10)
    }
  }
  writeFileSync(join(work, `${id}.png`), adb('exec-out', 'screencap', '-p'))
}
