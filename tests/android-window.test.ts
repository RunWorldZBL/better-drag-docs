import assert from 'node:assert/strict'
import { test } from 'node:test'
import { galleryWindow, verifyMotion } from '../tools/android-window.ts'

const start = { x: 539, y: 1542, width: 204, area: 37472, angle: 0 }
const restored = { ...start, y: 1541, area: 37300 }
const moved = { ...start, x: 709, y: 1623 }
function windowDump(id: string) {
  return `  mCurrentFocus=Window{${id} u0 com.betterdragnative/com.betterdragnative.MainActivity}`
}

test('a recreated gallery must not be diagnosed as a horizontal movement failure', () => {
  const previous = galleryWindow(windowDump('ab1'))
  const next = galleryWindow(windowDump('cd2'))
  assert.throws(
    () =>
      verifyMotion('free', { ...start, window: previous }, { ...restored, window: next }, 170, 81),
    /window changed.*0.*-1/,
  )
})

test('missing focus or a different app cannot certify the gallery window', () => {
  for (const snapshot of [
    'mCurrentFocus=null',
    'mCurrentFocus=Window{ab1 u0 example.app/example.app.MainActivity}',
    'mFocusedApp=ActivityRecord{ab1 u0 com.betterdragnative/.MainActivity}',
  ]) {
    assert.throws(() => galleryWindow(snapshot), /window unavailable/)
  }
})

test('valid motion is accepted only in the same focused window', () => {
  const window = galleryWindow(windowDump('ab1'))
  const from = { ...start, window }
  const to = { ...moved, window }
  verifyMotion('free', from, to, 170, 81)
  assert.throws(
    () => verifyMotion('free', from, { ...restored, window }, 170, 81),
    /free horizontal movement/,
  )
  assert.throws(() => verifyMotion('free', from, { ...to, x: 699 }, 170, 81))
  assert.throws(
    () => verifyMotion('free', from, { ...to, window: galleryWindow(windowDump('cd2')) }, 170, 81),
    /window changed/,
  )
})

test('a focus dump with multiple displays cannot silently pick one host', () => {
  assert.throws(
    () => galleryWindow(windowDump('ab1') + '\n' + windowDump('cd2')),
    /window unavailable/,
  )
})

test('unrelated display fields do not change the window identity', () => {
  const full = windowDump('a53')
  const short = full.replace('com.betterdragnative.MainActivity', '.MainActivity')
  assert.equal(galleryWindow(full), galleryWindow('Display 0\r\n' + short + '\r\n Other=true'))
  assert.throws(
    () => galleryWindow(full.replace('MainActivity', 'OtherActivity')),
    /window unavailable/,
  )
})
