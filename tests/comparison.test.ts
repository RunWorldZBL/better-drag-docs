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
    assert.match(fields.releaseMethod ?? '', /pointerup/, locale)
    assert.match(fields.repeatNote ?? '', /9[,.]30/, locale)
    assert.match(fields.repeatNote ?? '', /9[,.]2625/, locale)
    const caption = fields.panThousand ?? ''
    assert.match(caption, /1[.,\s]?000/, locale)
    assert.match(caption.replace(/1[.,\s]?000/, ''), /(?:^|\D)1(?:$|\D)/, locale)
    assert.ok(fields.panThousand?.startsWith(fields.pan ?? ''), locale)
    for (const name of ['dev.2', 'pointermove', 'window', 'gestures()', 'accept'])
      assert.ok(
        JSON.parse(readFileSync('src/content/versions.json', 'utf8'))[
          locale
        ].upgradeFromDev2.includes(name),
        locale,
      )
  }
})

test('every migration guide covers a new press during release and listener ordering', () => {
  const notes = JSON.parse(readFileSync('src/content/versions.json', 'utf8'))
  const locales = JSON.parse(readFileSync('config/locales.json', 'utf8')).locales
  assert.deepEqual(Object.keys(notes), Object.keys(locales))
  // Distinguish the order of participating bindings from the order of external listeners.
  const order: Record<string, RegExp> = {
    en: /creation order.*microtasks/,
    'zh-CN': /按创建顺序.*微任务/,
    'zh-TW': /依建立順序.*微任務/,
    ja: /作成順.*マイクロタスク/,
    ko: /생성된 순서.*마이크로태스크/,
    de: /Reihenfolge ihrer Erstellung.*Microtasks/,
    fr: /ordre de création.*microtâches/,
    es: /orden de creación.*microtareas/,
    'pt-BR': /ordem de criação.*microtarefas/,
    ru: /порядке создания.*микрозадачи/,
  }
  const translations = new Set()
  for (const locale of Object.keys(locales)) {
    const { releaseChanges, upgradeFromDev3 } = notes[locale]
    for (const term of ['gestures()', 'pointerup', 'pointercancel', 'A', 'B', 'pointerId'])
      assert.ok(releaseChanges?.includes(term), locale + ' ' + term)
    for (const term of [
      'dev.3',
      'gestures()',
      'pointermove',
      'pointerup',
      'pointercancel',
      'window',
      'visibilitychange',
      'document',
    ])
      assert.ok(upgradeFromDev3?.includes(term), locale + ' ' + term)
    const pattern = order[locale]
    assert.ok(pattern, locale)
    assert.match(upgradeFromDev3, pattern, locale)
    // The previous event cannot end B. A later release or cancellation of B still can.
    for (const event of ['pointerup', 'pointercancel'])
      assert.ok(
        releaseChanges.indexOf(event) < releaseChanges.lastIndexOf(event),
        locale + ' ' + event,
      )
    translations.add(upgradeFromDev3)
  }
  assert.equal(translations.size, 10)
})

test('release timing and both pointer intervals end at the bubbling phase', () => {
  const labels = JSON.parse(readFileSync('src/content/performance.json', 'utf8'))
  for (const [locale, phase] of Object.entries({
    es: /fase de burbujeo/,
    'pt-BR': /fase de propagação ascendente/,
  })) {
    for (const field of ['releaseMethod', 'reading'])
      assert.match(labels[locale][field], phase, `${locale} ${field}`)
  }
})

test('the German performance report and migration guide address readers informally', () => {
  const { de } = JSON.parse(readFileSync('src/content/performance.json', 'utf8'))
  const { upgradeFromDev3 } = JSON.parse(readFileSync('src/content/versions.json', 'utf8')).de
  for (const entry of [de.peerMethod, de.notes, de.boundary, upgradeFromDev3])
    assert.doesNotMatch(entry, /\b(?:Sie|Ihnen|Ihre)\b/)
})

test('offline fonts cover the measurement controls and migration guides', () => {
  const cover = JSON.parse(readFileSync('vendor/fonts/coverage.json', 'utf8'))
  const words = JSON.parse(readFileSync('src/content/performance.json', 'utf8'))
  const versions = JSON.parse(readFileSync('src/content/versions.json', 'utf8'))
  const regions: Record<string, string> = { 'zh-CN': 'SC', 'zh-TW': 'TC', ja: 'JP', ko: 'KR' }
  for (const [locale, labels] of Object.entries(words) as [string, Record<string, string>][]) {
    const fonts = ['sans', 'display', 'mono', 'math', 'indices', 'cyrillic', regions[locale]]
    const glyphs = new Set(fonts.map((name) => cover[`${name}.woff2`]).join(''))
    assert.deepEqual(
      [...new Set(Object.values({ ...labels, ...versions[locale] }).join(''))].filter(
        (c) => !glyphs.has(c),
      ),
      [],
      locale,
    )
  }
})

test('the performance page always reflects the measured release and exact downloadable files', async () => {
  const { createSummary, readComparisons } = await import('../tools/report-data.ts')
  const pin = JSON.parse(readFileSync('vendor/artifact.json', 'utf8'))
  const { summary, hashes } = readComparisons('vendor', pin.version)
  assert.deepEqual(hashes, pin.comparisons)
  assert.deepEqual(summary, JSON.parse(readFileSync('vendor/summary.json', 'utf8')))
  assert.equal(summary.versions.after.version, '1.0.0-dev.4')
  const baseline = '1.0.0-dev.3'
  assert.equal(summary.versions.before.version, baseline)
  const archive = JSON.parse(readFileSync(`archives/${baseline}.json`, 'utf8'))
  assert.equal(summary.versions.before.revision, archive.revision)
  assert.equal(summary.scale.length, 15)
  assert.equal(summary.tasks.length, 18)
  assert.deepEqual(
    summary.panels.map((p) => p.hz),
    [60, 120, 144],
  )
  const read = (file: string) => JSON.parse(readFileSync(`vendor/${file}.json`, 'utf8'))
  const data = {
    scale: read('scale'),
    display: read('display'),
    comparison: read('comparison'),
    releases: read('release-cost'),
  }
  assert.throws(() => createSummary(data, baseline))
  for (const mutate of [
    () => {
      const p = structuredClone(data)
      // Even if all four files agree, the baseline must be the preceding preview.
      for (const report of [p.scale, p.releases, ...p.display])
        report.sources.before.version = '1.0.0-dev.1'
      p.comparison.subjects.baseline.version = '1.0.0-dev.1'
      return p
    },
    () => {
      const p = structuredClone(data)
      p.releases.results[0].before.rounds[1][0].duringRelease = false
      return p
    },
    () => {
      const p = structuredClone(data)
      // A duplicated row must not hide a missing scale from the selector.
      const first = p.scale.scenarios.find((r: { kind: string }) => r.kind === 'pan')
      first.count = 10000
      return p
    },
    () => {
      const p = structuredClone(data)
      p.scale.scenarios[0].after.p95 = 80
      return p
    },
    () => {
      const p = structuredClone(data)
      p.display[0].scenarios[0].frames.hz = 144
      return p
    },
    () => {
      const p = structuredClone(data)
      p.comparison.subjects.candidate.revision = 'wrong'
      return p
    },
    () => {
      const p = structuredClone(data)
      p.comparison.runs[0].samples.shift()
      return p
    },
  ])
    assert.throws(() => createSummary(mutate(), pin.version))
})

test('the old gzip figures come from the archive matched by source and version', async () => {
  const { archivedSizes } = await import('../tools/report-data.ts')
  const { before } = JSON.parse(readFileSync('vendor/scale.json', 'utf8')).sources
  const gzip = archivedSizes(before)
  const pin = JSON.parse(readFileSync('vendor/artifact.json', 'utf8'))
  // No Vue entry existed at the time of the archived measurements.
  assert.ok(!Object.hasOwn(gzip, './vue'))
  assert.deepEqual([...Object.keys(gzip), './vue'].sort(), Object.keys(pin.sizes).sort())
  assert.throws(() => archivedSizes({ ...before, version: pin.version }))
  assert.throws(() => archivedSizes({ ...before, revision: 'a'.repeat(40) }))
})

test('setup and teardown show the median of four trials rather than the move percentile', async () => {
  const { phaseMedian } = await import('../tools/report-data.ts')
  assert.equal(phaseMedian([1, 8, 5, 3]), 4)
  assert.equal(phaseMedian([0, 0.1, 0.2, 0.4]), 0.15)
  for (const samples of [[], [1, 2, 3], [1, 2, 3, Number.NaN], [-1, 0, 1, 2]])
    assert.throws(() => phaseMedian(samples))
})

test('1.0.0 reuses the original dev.3 → dev.4 comparison without relabelling either side', async () => {
  const { createSummary, readComparisons } = await import('../tools/report-data.ts')
  const { summary } = readComparisons('vendor', '1.0.0')
  assert.equal(summary.versions.before.version, '1.0.0-dev.3')
  assert.equal(summary.versions.before.revision, 'd137f3b7ad88811d8c305665723cc8940c6c00f7')
  assert.equal(summary.versions.after.version, '1.0.0-dev.4')
  assert.equal(summary.versions.after.revision, '26f545c4ae2a96da646c486cb78a448e5ad3a916')
  const read = (name: string) => JSON.parse(readFileSync(`vendor/${name}.json`, 'utf8'))
  const inputs = {
    scale: read('scale'),
    display: read('display'),
    comparison: read('comparison'),
    releases: read('release-cost'),
  }
  for (const change of [{ version: '1.0.0' }, { revision: 'a'.repeat(40) }]) {
    const data = structuredClone(inputs)
    for (const report of [data.scale, data.releases, ...data.display])
      Object.assign(report.sources.after, change)
    Object.assign(data.comparison.subjects.candidate, change)
    assert.throws(() => createSummary(data, '1.0.0'))
  }
  assert.throws(() => readComparisons('vendor', '1.0.1'))
})

test('ten locales distinguish the first stable release from the original performance runs', () => {
  const read = (path: string) => JSON.parse(readFileSync(`src/${path}.json`, 'utf8'))
  const releases = read('content/versions')
  const reports = read('content/performance')
  const messages = new Set()
  for (const locale of Object.keys(releases)) {
    const copy = releases[locale]
    const labels = read(`locales/${locale}`)
    for (const value of [copy.stableChanges, reports[locale].lead]) {
      assert.ok(value?.includes('1.0.0') && value.includes('dev.4'), locale)
      messages.add(value)
    }
    assert.ok(copy.upgradeFromDev4.includes('dev.4') && copy.upgradeFromDev4.includes('npm'))
    assert.ok(labels['versions.stable'] && labels['versions.online'].includes('npm'), locale)
    assert.ok(read(`content/guide/${locale}`).start.sections[0].title.includes('npm'), locale)
  }
  assert.equal(messages.size, 20)
})
