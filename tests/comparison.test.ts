import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { observed, timing } from '../tools/report-data.ts'

test('the page only publishes percentiles recoverable from the timed events', () => {
  const stats = { samples: 4, p50: 0.1, p95: 0.4, p99: 0.4 }
  const times = [0.3, 0.4, 0, 0.1]
  assert.deepEqual(timing(stats, times), stats)
  for (const wrong of [{ samples: 2 }, { p95: 0.1 }, { p99: 0 }, { p50: 0.2 }])
    assert.throws(() => timing({ ...stats, ...wrong }, times))
  assert.throws(() => timing(stats, [-1, 0.1, 0.3, 0.4]))
})

test('native frequency is calculated from total time, including late intervals', () => {
  assert.equal(observed([10, 30]), 50)
  assert.throws(() => observed([0]))
})

test('development and public previews keep short, complete controls in all ten locales', () => {
  const langs = JSON.parse(readFileSync('src/content/performance.json', 'utf8'))
  const locales = JSON.parse(readFileSync('config/locales.json', 'utf8')).locales
  assert.deepEqual(Object.keys(langs), Object.keys(locales))
  for (const [locale, fields] of Object.entries(langs) as [string, Record<string, string>][]) {
    assert.deepEqual(Object.keys(fields), Object.keys(langs.en), locale)
    for (const value of Object.values(fields)) assert.ok(value.trim(), locale)
    assert.match(fields.definition ?? '', /P95/)
    for (const name of ['dev.2', 'pointermove', 'window', 'gestures()', 'accept'])
      assert.ok(fields.upgrade?.includes(name), locale)
  }
})

test('offline type includes the words revealed by measurement controls', () => {
  const cover = JSON.parse(readFileSync('vendor/fonts/coverage.json', 'utf8'))
  const words = JSON.parse(readFileSync('src/content/performance.json', 'utf8'))
  const regions: Record<string, string> = { 'zh-CN': 'SC', 'zh-TW': 'TC', ja: 'JP', ko: 'KR' }
  for (const [locale, labels] of Object.entries(words) as [string, Record<string, string>][]) {
    const fonts = ['sans', 'display', 'mono', 'math', 'indices', 'cyrillic', regions[locale]]
    const glyphs = new Set(fonts.map((name) => cover[`${name}.woff2`]).join(''))
    assert.deepEqual(
      [...new Set(Object.values(labels).join(''))].filter((c) => !glyphs.has(c)),
      [],
      locale,
    )
  }
})
