import assert from 'node:assert/strict'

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
