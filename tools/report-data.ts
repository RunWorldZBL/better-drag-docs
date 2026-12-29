import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

type Quantiles = { samples: number; p50: number; p95: number; p99: number }

// Keep event traces in downloadable files. Only a compact, checked projection
// is part of the performance page's JavaScript and server-rendered document.
export function timing(summary: Quantiles, times: number[]) {
  const { samples, p50, p95, p99 } = summary
  assert.ok(times.length > 0 && times.every((n) => Number.isFinite(n) && n >= 0))
  const sorted = [...times].sort((a, b) => a - b)
  const rank = (q: number) => sorted[Math.ceil(q * sorted.length) - 1]
  const values = { samples, p50, p95, p99 }
  assert.deepEqual(values, {
    samples: sorted.length,
    p50: rank(0.5),
    p95: rank(0.95),
    p99: rank(0.99),
  })
  return values
}

export function observed(intervals: number[]) {
  assert.ok(intervals.length > 0 && intervals.every((n) => Number.isFinite(n) && n > 0))
  return Number(((1000 * intervals.length) / intervals.reduce((a, b) => a + b)).toFixed(2))
}

type Version = { version: string; revision: string }
type Pair = { before: Version; after: Version }
type Run = { work: number[] }
type ScaleSide = Quantiles & {
  rounds: (Run & { mountMs: number; startMs: number; destroyMs: number })[]
}
type ScreenRow = {
  task: string
  version: string
  frames: Quantiles & { hz: number; late: number }
  processing: Quantiles
  age: Quantiles
  runs: (Run & { age: number[]; intervalsMs: number[] })[]
}
type Native = { modeHz: number; intervalsMs: number[]; pixelsWide: number; pixelsHigh: number }
type Labels = { scenario: string; implementation: string }
type ReleaseSide = Quantiles & {
  rounds: { ms: number; duringRelease: boolean; mouseup: boolean; end: number[] }[][]
}
type Evidence = {
  releases: { sources: Pair; results: { count: number; before: ReleaseSide; after: ReleaseSide }[] }
  scale: {
    mode: string
    rounds: number
    steps: number
    recordedAt: string
    sources: Pair
    scenarios: { kind: string; count: number; before: ScaleSide; after: ScaleSide }[]
  }
  display: {
    hz: number
    sources: Pair
    screen: { before: Native; after: Native }
    scenarios: ScreenRow[]
  }[]
  comparison: {
    quick: boolean
    status: string
    subjects: {
      baseline: Version
      candidate: Version
      interactjs: { version: string }
      '@use-gesture/vanilla': { version: string }
    }
    summary: (Quantiles & Labels)[]
    runs: (Labels & { samples: { ms: number }[] })[]
  }
}
function displayRow(r: ScreenRow, hz: number) {
  const intervals = r.runs.flatMap((run) => run.intervalsMs)
  const frames = timing(r.frames, intervals)
  assert.equal(frames.samples, 240)
  assert.equal(r.frames.hz, observed(intervals))
  assert.equal(r.frames.late, intervals.filter((ms) => ms > 1500 / hz).length)
  const work = timing(
    r.processing,
    r.runs.flatMap((run) => run.work),
  )
  const age = timing(
    r.age,
    r.runs.flatMap((run) => run.age),
  )
  assert.equal(work.samples, 120)
  assert.equal(age.samples, 120)
  return {
    task: r.task,
    version: r.version,
    hz: r.frames.hz,
    interval: frames.p95,
    late: r.frames.late,
    work: work.p95,
    age: age.p95,
  }
}
export function phaseMedian(values: number[]) {
  assert.equal(values.length, 4)
  assert.ok(values.every((t) => Number.isFinite(t) && t >= 0))
  const [, left = 0, right = 0] = [...values].sort((a, b) => a - b)
  return Number(((left + right) / 2).toFixed(3))
}

function single(side: ScaleSide) {
  const data = timing(
    side,
    side.rounds.flatMap((r) => r.work),
  )
  assert.equal(data.samples, 384)
  return {
    ...data,
    mountMs: phaseMedian(side.rounds.map((r) => r.mountMs)),
    startMs: phaseMedian(side.rounds.map((r) => r.startMs)),
    destroyMs: phaseMedian(side.rounds.map((r) => r.destroyMs)),
  }
}

function releaseTime(side: ReleaseSide) {
  assert.equal(side.rounds.length, 4)
  const times = side.rounds.flatMap((round) => {
    assert.equal(round.length, 20)
    return round.map((s) => {
      assert.ok(s.duringRelease && s.mouseup)
      assert.deepEqual(s.end, [120])
      return s.ms
    })
  })
  return timing(side, times)
}

export function createSummary({ scale, display, comparison, releases }: Evidence, version: string) {
  const versions = scale.sources
  assert.deepEqual(releases.sources, versions)
  assert.deepEqual(
    releases.results.map((r) => r.count),
    [1, 100, 1000, 10000],
  )
  assert.equal(scale.mode, 'full')
  assert.equal(scale.rounds, 4)
  assert.equal(scale.steps, 96)
  // Show the original comparison for the unchanged Web runtime. Vue was not measured.
  if (['1.0.0', '1.1.0-dev.0', '1.1.0-dev.1'].includes(version)) {
    version = '1.0.0-dev.4'
    assert.equal(versions.before.revision, 'd137f3b7ad88811d8c305665723cc8940c6c00f7')
    assert.equal(versions.after.revision, '26f545c4ae2a96da646c486cb78a448e5ad3a916')
  }
  assert.equal(versions.after.version, version)
  assert.notEqual(versions.before.version, version)
  const preview = /^(.+-dev\.)([1-9]\d*)$/.exec(version)
  if (preview) assert.equal(versions.before.version, preview[1] + String(Number(preview[2]) - 1))
  assert.equal(comparison.quick, false)
  assert.equal(comparison.status, 'passed')
  const peers = comparison.subjects
  for (const [a, b] of [
    [versions.before, peers.baseline],
    [versions.after, peers.candidate],
  ] as const) {
    assert.equal(a.version, b.version)
    assert.equal(a.revision, b.revision)
  }
  assert.deepEqual(
    display.map((p) => p.hz),
    [60, 120, 144],
  )
  const panels = display.map(({ hz, screen, scenarios, sources }) => {
    assert.deepEqual(sources, versions)
    assert.equal(screen.before.modeHz, hz)
    assert.equal(screen.after.modeHz, hz)
    assert.equal(scenarios.length, 8)
    return {
      hz,
      resolution: [screen.before.pixelsWide, screen.before.pixelsHigh],
      start: observed(screen.before.intervalsMs),
      end: observed(screen.after.intervalsMs),
      results: scenarios.map((row) => displayRow(row, hz)),
    }
  })
  const tasks = comparison.summary.map((group) => {
    const { scenario, implementation } = group
    const times = comparison.runs
      .filter((r) => r.scenario === scenario && r.implementation === implementation)
      .flatMap((r) => r.samples.map((s) => s.ms))
    assert.equal(times.length, scenario === 'pinch' ? 120 : 480)
    return { scenario, implementation, ...timing(group, times) }
  })
  assert.equal(tasks.length, 18)
  const expected = {
    drag: [1, 100, 1000, 10000],
    pan: [1, 100, 1000, 10000],
    list: [100, 1000, 10000],
    grid: [1000],
    cross: [1000],
    virtual: [1000, 10000],
  }
  assert.deepEqual(
    scale.scenarios.map(({ kind, count }) => `${kind}/${count}`).sort(),
    Object.entries(expected)
      .flatMap(([kind, sizes]) => sizes.map((count) => `${kind}/${count}`))
      .sort(),
    'Each scale comparison needs exactly one row per workload and size.',
  )
  return {
    versions,
    releases: releases.results.map((row) => ({
      count: row.count,
      before: releaseTime(row.before),
      after: releaseTime(row.after),
    })),
    panels,
    tasks,
    date: scale.recordedAt,
    libraries: {
      interactjs: peers.interactjs.version,
      '@use-gesture/vanilla': peers['@use-gesture/vanilla'].version,
    },
    scale: scale.scenarios.map(({ kind, count, before, after }) => ({
      kind,
      count,
      before: single(before),
      after: single(after),
    })),
  }
}

export function archivedSizes({ version, revision }: Version) {
  assert.match(version, /^\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/)
  const path = join('archives', version)
  const meta = JSON.parse(readFileSync(`${path}.json`, 'utf8'))
  const file = `${path}.tar.gz`
  assert.equal(meta.version, version)
  assert.equal(meta.revision, revision)
  assert.equal(meta.archiveSha256, createHash('sha256').update(readFileSync(file)).digest('hex'))
  const release = JSON.parse(
    execFileSync('tar', ['-xOf', file, 'release.json'], { encoding: 'utf8' }),
  )
  assert.equal(release.version, version)
  assert.equal(release.revision, revision)
  assert.equal(release.sha256, meta.sha256)
  const result: Record<string, number> = {}
  for (const [name, item] of Object.entries(release.sizes) as [string, { gzip: number }][]) {
    assert.ok(Number.isSafeInteger(item.gzip) && item.gzip > 0)
    result[name] = item.gzip
  }
  return result
}

export function readComparisons(directory: string, version: string) {
  const hashes: Record<string, string> = {}
  function load(name: string) {
    const buffer = readFileSync(join(directory, `${name}.json`))
    hashes[name] = createHash('sha256').update(buffer).digest('hex')
    return JSON.parse(buffer.toString('utf8'))
  }
  const summary = createSummary(
    {
      scale: load('scale'),
      display: load('display'),
      comparison: load('comparison'),
      releases: load('release-cost'),
    },
    version,
  )
  return { summary: { ...summary, previousGzip: archivedSizes(summary.versions.before) }, hashes }
}
