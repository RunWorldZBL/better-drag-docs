import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accentFor, contrastRatio, initial, parsePreferences } from '../src/app/preferences.ts'

test('custom colors remain legible in both color schemes, malformed preference imports are ignored', () => {
  for (const color of [
    '#ffffff',
    '#000000',
    '#010101',
    '#e5f34a',
    '#3450ff',
    '#222222',
    '#f60f0f',
  ]) {
    for (const dark of [true, false]) {
      const pair = accentFor(color, dark)
      assert.ok(contrastRatio(pair.color, pair.text) >= 4.5)
      for (const surface of dark ? ['#151619', '#202125'] : ['#fafaf8', '#ffffff'])
        assert.ok(contrastRatio(pair.color, surface) >= 4.5)
    }
  }
  assert.equal(
    parsePreferences('{"accent":"url(x)","theme":"x","scale":21,"contrast":0}').accent,
    initial.accent,
  )
  assert.equal(parsePreferences('{"scale":21}').scale, initial.scale)
  assert.equal(parsePreferences('{"theme":"dark"}').theme, 'dark')
  assert.deepEqual(parsePreferences('['), initial)
})

test('text on selected language, version and navigation tints follows the requested contrast', () => {
  for (const high of [true, false])
    for (const dark of [true, false]) {
      for (const r of ['00', '31', '96', 'cc', 'ff'])
        for (const g of ['00', '4b', '99', 'ff'])
          for (const b of ['00', '4f', 'de', 'ff']) {
            const { color, text, tint } = accentFor(`#${r}${g}${b}`, dark, high)
            for (const ground of [text, tint])
              assert.ok(
                contrastRatio(color, ground) >= (high ? 7 : 4.5),
                [r, g, b, dark, high, color, ground].join(' '),
              )
          }
    }
})
