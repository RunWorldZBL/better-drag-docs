// Independent audit of the production UI. Read the raw traces, never the
// summary or rounding helpers used to render the page.
import assert from 'node:assert/strict'
import { fileHash, json } from './archives.mjs'
import { current, startBrowser } from './preview-fixture.mjs'

const sides = ['before', 'after']
const percentiles = [50, 95, 99]

function rank(values, percentile) {
  assert.ok(values.length > 0 && values.every(Number.isFinite))
  return values.toSorted((a, b) => a - b)[Math.ceil((values.length * percentile) / 100) - 1]
}
function median(values) {
  assert.equal(values.length, 4)
  const [, a, b] = values.toSorted((x, y) => x - y)
  return (a + b) / 2
}

function inputs() {
  const pin = json('vendor/artifact.json')
  assert.equal(current.version, pin.version)
  assert.deepEqual(
    json(`dist/v/${pin.version}/release.json`),
    pin,
    'Rebuild the site before auditing',
  )
  function read(name) {
    const path = `vendor/${name}.json`
    assert.equal(fileHash(path), pin.comparisons[name], path)
    return json(path)
  }
  return {
    scale: read('scale'),
    releases: read('release-cost').results,
    displays: read('display'),
    peers: read('comparison').runs,
  }
}

async function checkLocale(page, locale, data) {
  let total = 0
  function check(actual, expected, context) {
    assert.equal(actual, expected, `${locale} ${context} expected ${expected}, got ${actual}`)
    total++
  }
  const format = (n, precision = 3) =>
    n.toLocaleString(locale, { maximumFractionDigits: precision })
  const audit = { format, check, locale }
  await checkScale(page, data, audit)
  await checkDisplay(page, data.displays, audit)
  await checkPeers(page, data.peers, audit)
  return total
}

async function checkScale(page, { scale, releases }, { check, format }) {
  const versioned = (side, n) => `${scale.sources[side].version} ${format(n)} ms`
  const moves = (entry) => entry.rounds.flatMap((r) => r.work)
  const strokes = (entry) => {
    const samples = entry.rounds.flat().map((event) => event.ms)
    assert.equal(samples.length, 80)
    return samples
  }

  const lead = await page.locator('[data-pan-lead] dd:visible').allTextContents()
  assert.equal(lead.length, 2)
  for (const [index, name, row, get] of [
    [0, 'move', scale.scenarios.find((r) => r.kind === 'pan' && r.count === 1000), moves],
    [1, 'release', releases.find((r) => r.count === 1000), strokes],
  ]) {
    const pair = sides.map((side) => format(rank(get(row[side]), 95)))
    check(lead[index].replace(/\s+/g, ' ').trim(), `${pair.join(' → ')} ms`, `lead ${name} P95`)
  }

  const chart = page.locator('#compare')
  async function table(attribute, rows, name, get) {
    const values = await chart.locator(`[${attribute}]:visible`).evaluateAll(
      (nodes, key) =>
        nodes.map((el) => [
          el.getAttribute(key),
          Array.from(el.querySelectorAll('.compare-value'))
            .filter((v) => v.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
            .map((v) => v.textContent.trim()),
        ]),
      attribute,
    )
    const seen = new Map(values)
    assert.equal(values.length, rows.length)
    assert.equal(seen.size, rows.length)
    for (const row of rows) {
      const pair = seen.get(row.kind)
      assert.equal(pair?.length, 2, row.kind)
      for (const [i, side] of sides.entries())
        check(
          pair[i],
          versioned(side, get(row[side])),
          `${row.kind} × ${row.count} ${name} ${side}`,
        )
    }
  }

  await chart.locator('summary').tap()
  for (const release of releases) {
    const count = release.count
    const rows = scale.scenarios.filter((r) => r.count === count)
    await chart
      .locator('fieldset')
      .first()
      .getByRole('button', { name: format(count), exact: true })
      .tap()
    for (const q of percentiles) {
      await chart
        .locator('fieldset')
        .last()
        .getByRole('button', { name: `P${q}` })
        .tap()
      await table('data-case', rows, `P${q}`, (side) => rank(moves(side), q))
      const pair = await chart
        .locator('[data-release-cost] .compare-value:visible')
        .allTextContents()
      assert.equal(pair.length, 2)
      for (const [i, side] of sides.entries())
        check(
          pair[i],
          versioned(side, rank(strokes(release[side]), q)),
          `release × ${count} P${q} ${side}`,
        )
    }
    for (const key of ['mountMs', 'startMs', 'destroyMs']) {
      await chart.locator('details select').selectOption(key)
      await table('data-phase-case', rows, key, (side) => median(side.rounds.map((r) => r[key])))
    }
  }
}

async function checkDisplay(page, displays, { locale, format, check }) {
  // Only the selected column is visible on a phone. Reading all hidden
  // cells would pass even if the picker stopped changing the visible metric.
  const display = page.locator('#display')
  for (const { hz, scenarios } of displays) {
    await display.getByRole('button', { name: `${hz} Hz`, exact: true }).tap()
    const columns = ['hz', 'interval', 'late', 'work', 'age']
    for (const [index, metric] of columns.entries()) {
      await display.locator('select:visible').selectOption(metric)
      const header = display.locator('thead th[data-active]:visible')
      assert.equal(await header.count(), 1)
      assert.equal(
        await header.evaluate((c) => c.cellIndex),
        index + 1,
        `${locale} ${metric} visible column`,
      )
      const actual = await display.locator('tbody td:visible').evaluateAll((cells) =>
        cells.map((cell) => ({
          task: cell.parentElement.dataset.readout,
          version: cell.parentElement.dataset.release,
          column: cell.cellIndex,
          text: cell.textContent.trim(),
        })),
      )
      assert.equal(actual.length, scenarios.length)
      for (const { task, version, runs } of scenarios) {
        const cell = actual.find((x) => x.task === task && x.version === version)
        const label = `${hz} Hz ${task} ${version} ${metric}`
        assert.equal(cell?.column, index + 1, label)
        const intervals = runs.flatMap((r) => r.intervalsMs)
        let expected
        if (metric === 'hz') {
          const observed = (1000 * intervals.length) / intervals.reduce((a, b) => a + b, 0)
          expected = `${format(observed, 2)} Hz`
        } else if (metric === 'late') {
          expected = `${intervals.filter((v) => v * hz > 1500).length} / ${intervals.length}`
        } else {
          const samples = metric === 'interval' ? intervals : runs.flatMap((r) => r[metric])
          expected = format(rank(samples, 95), 2)
        }
        check(cell.text, expected, label)
      }
    }
  }
}

async function checkPeers(page, peers, { format, check }) {
  const other = page.locator('#peers')
  for (const scenario of new Set(peers.map((r) => r.scenario))) {
    await other.locator('select').selectOption(scenario)
    const group = peers.filter((r) => r.scenario === scenario)
    const names = new Set(group.map((r) => r.implementation))
    for (const q of percentiles) {
      await other
        .locator('fieldset')
        .getByRole('button', { name: `P${q}` })
        .tap()
      const entries = await other
        .locator('[data-implementation] .compare-value:visible')
        .evaluateAll((nodes) =>
          nodes.map((value) => [
            value.closest('[data-implementation]').dataset.implementation,
            value.textContent.trim(),
          ]),
        )
      assert.equal(entries.length, names.size)
      const actual = new Map(entries)
      assert.deepEqual(new Set(actual.keys()), names)
      for (const name of names) {
        const times = group
          .filter((r) => r.implementation === name)
          .flatMap((r) => r.samples.map((s) => s.ms))
        check(actual.get(name), `${format(rank(times, q))} ms`, `${scenario} ${name} P${q}`)
      }
    }
  }
}

const data = inputs()
const locales = Object.keys(json('config/locales.json').locales)
assert.equal(locales.length, 10)
const { create, visit, close } = await startBrowser()
let total = 0
try {
  for (const locale of locales) {
    const page = await create({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
      locale,
    })
    try {
      await visit(page, `${locale}/performance/`)
      const count = await checkLocale(page, locale, data)
      assert.equal(count, 380, locale)
      total += count
    } finally {
      await page.context().close()
    }
  }
  console.log(
    'Verified',
    total,
    'displayed values against raw measurements across',
    locales.length,
    'locales.',
  )
} finally {
  await close()
}
