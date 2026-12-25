import { useMemo, useState } from 'react'
import { type Translate, useSite } from '../app/context.tsx'
import type { DemoId, Settings } from '../examples/catalog.ts'
import './trace.css'

export type TraceRow = { type: string; time: number; order: number; data: Settings }
export function Log({ rows }: { rows: TraceRow[] }) {
  const { t } = useSite()
  if (!rows.length) return <p className="quiet">{t('lab.wait')}</p>
  return (
    <ol className="event-list">
      {rows
        .slice(-100)
        .reverse()
        .map((row) => (
          <li key={row.order}>
            <time>+{Math.round(row.time)} ms</time>
            <strong>{row.type}</strong>
            <code>
              {Object.entries(row.data)
                .map(
                  ([name, value]) =>
                    `${name} ${typeof value === 'number' ? Number(value.toFixed(2)) : value}`,
                )
                .join(' · ')}
            </code>
          </li>
        ))}
    </ol>
  )
}

const units: Record<string, string> = {
  x: 'px',
  y: 'px',
  width: 'px',
  height: 'px',
  left: 'px',
  right: 'px',
  speed: 'px/s',
  angle: '°',
  rotation: '°',
  progress: '%',
  scale: '×',
  zoom: '×',
  yaw: 'rad',
  pitch: 'rad',
  exposure: 'EV',
}

function unit(demo: DemoId | undefined, key: string, t: Translate) {
  if ((demo === 'joystick' || demo === 'photo') && (key === 'x' || key === 'y'))
    return t('lab.chartNormalized')
  if (demo === 'preview' && key === 'value') return '°'
  if (demo === 'timeline') return t('lab.chartFrames')
  return units[key] ?? ''
}

type Sample = { order: number; time: number; value: number }
type Series = { key: string; samples: Sample[] }
type Reading = (key: string, value: number) => string

// Keep independent objects and async preview stages from sharing a line.
function source(demo: DemoId | undefined, row: TraceRow) {
  if (demo === 'multi') return row.data.component
  if (demo === 'path' && row.type === 'waypoint') return `waypoint[${row.data.index}]`
  if (demo === 'preview' && row.data.key) return `${row.data.key}.${row.type}`
  if (demo === 'path' || demo === 'nested' || demo === 'preview') return row.type
  return undefined
}

function collect(rows: TraceRow[], demo: DemoId | undefined, reading?: Reading) {
  const series = new Map<string, Series>()
  const records: { order: number; time: number; text: string }[] = []
  for (const row of rows) {
    const fields: string[] = []
    const prefix = source(demo, row)
    for (const [key, value] of Object.entries(row.data)) {
      if (typeof value !== 'number' || !Number.isFinite(value)) continue
      if (demo === 'path' && key === 'index') continue // identifies the handle
      const name = prefix ? `${prefix}.${key}` : key
      const channel: Series = series.get(name) ?? { key, samples: [] }
      channel.samples.push({ order: row.order, time: row.time, value })
      series.set(name, channel)
      if (reading) fields.push(`${name} ${reading(key, value)}`)
    }
    if (fields.length) records.push({ order: row.order, time: row.time, text: fields.join(' · ') })
  }
  return { series, records }
}

function Plot({
  samples,
  start,
  end,
  format,
}: {
  samples: Sample[]
  start: number
  end: number
  format: (value: number) => string
}) {
  const { t } = useSite()
  const last = samples.at(-1)
  if (!last) return null
  const values = samples.map((sample) => sample.value)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const x = (time: number) => (end === start ? 0 : (100 * (time - start)) / (end - start))
  const y = (value: number) => (high === low ? 50 : (100 * (high - value)) / (high - low))
  return (
    <>
      <svg className="trace-plot" aria-hidden="true">
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline
            points={samples.map(({ time, value }) => `${x(time)},${y(value)}`).join(' ')}
            stroke="currentColor"
            vectorEffect="non-scaling-stroke"
            strokeWidth="2"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
        {(samples.length > 12 ? [last] : samples).map(({ order, time, value }) => (
          <circle
            key={order}
            cx={`${x(time)}%`}
            cy={`${y(value)}%`}
            r={order === last.order ? 3.5 : 2.5}
            fill="currentColor"
          />
        ))}
      </svg>
      {high !== low && (
        <div className="trace-scale">
          <span>
            <span className="sr">{t('lab.chartMax')} </span>
            {format(high)}
          </span>
          <span>
            <span className="sr">{t('lab.chartMin')} </span>
            {format(low)}
          </span>
        </div>
      )}
    </>
  )
}

export function Chart({ rows, demo }: { rows: TraceRow[]; demo?: DemoId }) {
  const { t, route } = useSite()
  const [expanded, setExpanded] = useState(false)
  const format = useMemo(
    () => new Intl.NumberFormat(route.locale, { maximumFractionDigits: 2 }).format,
    [route.locale],
  )
  const reading: Reading = (key, value) => {
    const suffix = unit(demo, key, t)
    return format(value) + (suffix && !['°', '×', '%'].includes(suffix) ? ' ' : '') + suffix
  }
  const { series, records } = collect(rows, demo, expanded ? reading : undefined)
  if (!series.size) return <p className="quiet">{t('lab.wait')}</p>
  const start = rows[0]?.time ?? 0
  const end = rows.at(-1)?.time ?? start
  return (
    <figure className="motion-chart" aria-label={t('lab.chart')}>
      <figcaption className="quiet">{t('lab.chartHint')}</figcaption>
      <dl>
        {[...series].map(([name, { key, samples }]) => (
          <div key={name} className="trace-series">
            <dt>{name}</dt>
            <dd>{reading(key, samples.at(-1)?.value ?? 0)}</dd>
            <dd className="trace-graph">
              <Plot samples={samples} start={start} end={end} format={format} />
            </dd>
          </div>
        ))}
      </dl>
      <div className="trace-axis">
        <span>+{format(start)} ms</span>
        {end > start && <span>+{format(end)} ms</span>}
      </div>
      <details
        className="trace-values"
        open={expanded}
        onToggle={(event) => setExpanded(event.currentTarget.open)}
      >
        <summary>{t('lab.chartSamples')}</summary>
        {expanded && (
          // biome-ignore lint/a11y/noNoninteractiveTabindex: allow keyboard scrolling in browsers without automatic scroll focus.
          <ol tabIndex={0} aria-label={t('lab.chartSamples')}>
            {records.reverse().map(({ order, time, text }) => (
              <li key={order}>
                <time>+{format(time)} ms</time>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        )}
      </details>
    </figure>
  )
}
