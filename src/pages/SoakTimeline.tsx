import { useState } from 'react'
import report from '../../vendor/soak.json'
import { useSite } from '../app/context.tsx'
import { useInitialInput } from '../ui/useInitialInput.ts'
import './soak.css'

const series = ['library', 'control'] as const
const { samples } = report
const last = samples.length - 1
const start = samples[0]
const end = samples[last]
if (!start || !end || end.elapsedMs === 0) throw Error('Missing soak measurements')

const duration = end.elapsedMs
const values = samples.map((point) => ({
  time: point.elapsedMs,
  x: (point.elapsedMs * 100) / duration,
  library: (point.library.heapBytes - start.library.heapBytes) / 1024,
  control: (point.control.heapBytes - start.control.heapBytes) / 1024,
}))
const heaps = values.flatMap((v) => [v.library, v.control])
const floor = Math.floor(Math.min(...heaps) / 10) * 10
const ceiling = Math.max(10, Math.ceil(Math.max(...heaps) / 10) * 10)
const y = (kb: number) => 100 - (100 * (kb - floor)) / (ceiling - floor)
const points = series.map((key) => values.map((v) => `${v.x},${y(v[key])}`).join(' '))

export function SoakTimeline() {
  const { route, t } = useSite()
  const [index, setIndex] = useState(last)
  const slider = useInitialInput((field) => setIndex(field.valueAsNumber))
  const active = values[index]
  if (!active) return null
  const format = (n: number) => n.toLocaleString(route.locale, { maximumFractionDigits: 1 })
  const minutes = (ms: number) => `${format(ms / 60000)} min`
  const labels = { control: t('perf.base'), library: 'Better Drag' }
  const readout = series.map((key) => `${labels[key]} ${format(active[key])} KiB`)
  return (
    <figure className="soak-figure">
      <figcaption>
        <strong>{t('perf.memory')}</strong>
        <span>{minutes(active.time)}</span>
      </figcaption>
      <div className="soak-plot" aria-hidden="true">
        <span>{format(ceiling)} KiB</span>
        <span>{format(floor)} KiB</span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line
            x1="0"
            x2="100"
            y1={y(0)}
            y2={y(0)}
            stroke="var(--muted)"
            vectorEffect="non-scaling-stroke"
          />
          {series.map((key, i) => (
            <polyline
              key={key}
              points={points[i]}
              data-surface={key}
              vectorEffect="non-scaling-stroke"
              fill="none"
              strokeWidth="2"
            />
          ))}
          <line
            x1={active.x}
            x2={active.x}
            y1="0"
            y2="100"
            stroke="currentColor"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {series.map((key) => (
          <i
            key={key}
            data-surface={key}
            style={{ left: `${active.x}%`, top: `${y(active[key])}%` }}
          />
        ))}
      </div>
      <input
        ref={slider}
        type="range"
        min={0}
        max={last}
        value={index}
        step={1}
        aria-label={t('perf.pickSample')}
        aria-valuetext={`${minutes(active.time)}, ${readout.join(', ')}`}
        onChange={(event) => setIndex(event.currentTarget.valueAsNumber)}
      />
      <div className="soak-scale" aria-hidden="true">
        <span>0 min</span>
        <span>{minutes(duration)}</span>
      </div>
      <div className="soak-key">
        {series.map((key, i) => (
          <span key={key} data-surface={key}>
            {readout[i]}
          </span>
        ))}
      </div>
    </figure>
  )
}
