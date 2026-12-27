import { useLayoutEffect, useState } from 'react'
import { type Locale, release, usePrerenderedView, useSite } from '../app/context.tsx'
import words from '../content/local-performance.json'
import { Icon } from '../ui/Icon.tsx'
import { useInitialInput } from '../ui/useInitialInput.ts'
import { batches, benchmark, moves } from './local-benchmark.ts'
import './soak.css'
import './local-performance.css'

export const localTitle = (locale: Locale) => words[locale].title
type Result = Awaited<ReturnType<typeof benchmark>>

function SampleTrace({ result }: { result: Result }) {
  const { t, route } = useSite()
  const labels = words[route.locale]
  const [metric, setMetric] = useState<'work' | 'frames'>('work')
  const [sample, setSample] = useState(batches)
  const format = new Intl.NumberFormat(route.locale, { maximumFractionDigits: 3 })
  const series = [
    { surface: 'control', name: 'Pointer Events', values: result.native[metric].trace },
    { surface: 'library', name: 'Better Drag', values: result.library[metric].trace },
  ]
  const ceiling = Math.max(0.1, Math.ceil(Math.max(...series.flatMap((s) => s.values)) * 10) / 10)
  const x = (index: number) => (100 * index) / (batches - 1)
  const y = (time: number) => 100 - (100 * time) / ceiling
  const position = `${sample} / ${batches}`
  const selected = (values: number[]) => {
    const time = values[sample - 1]
    if (time === undefined) throw Error('Missing timing sample')
    return time
  }
  const readings = series.map(({ name, values }) => `${name} ${format.format(selected(values))} ms`)
  return (
    <figure className="soak-figure local-trace">
      <figcaption>
        <select
          aria-label={t('perf.metrics')}
          value={metric}
          onChange={(event) => setMetric(event.target.value === 'work' ? 'work' : 'frames')}
        >
          <option value="work">{labels.work}</option>
          <option value="frames">{labels.interval}</option>
        </select>
        <span>{position}</span>
      </figcaption>
      <div className="soak-key">
        {series.map(({ surface }, i) => (
          <span key={surface} data-surface={surface}>
            {readings[i]}
          </span>
        ))}
      </div>
      <div className="soak-plot" aria-hidden="true">
        <span>{format.format(ceiling)} ms</span>
        <span>0 ms</span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {series.map(({ surface, values }) => (
            <polyline
              key={surface}
              data-surface={surface}
              points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
              vectorEffect="non-scaling-stroke"
              fill="none"
              strokeWidth="2"
            />
          ))}
          <line
            x1={x(sample - 1)}
            y1={0}
            x2={x(sample - 1)}
            y2={100}
            stroke="currentColor"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {series.map(({ surface, values }) => (
          <i
            key={surface}
            data-surface={surface}
            style={{ left: `${x(sample - 1)}%`, top: `${y(selected(values))}%` }}
          />
        ))}
      </div>
      <input
        type="range"
        min={1}
        max={batches}
        step={1}
        value={sample}
        aria-label={`${t('perf.samples')} · ${metric === 'work' ? labels.work : labels.interval}`}
        aria-valuetext={`${position}, ${readings.join(', ')}`}
        onChange={(e) => setSample(e.currentTarget.valueAsNumber)}
      />
    </figure>
  )
}

function Results({ result }: { result: Result }) {
  const { route, t } = useSite()
  const labels = words[route.locale]
  const number = new Intl.NumberFormat(route.locale, { maximumFractionDigits: 3 })
  const { native, library } = result
  const row = (label: string, a: number, b: number, unit?: string) => (
    <tr>
      <th scope="row">
        {label} {unit && <span>{unit}</span>}
      </th>
      <td>{number.format(a)}</td>
      <td>{number.format(b)}</td>
    </tr>
  )
  return (
    <>
      <SampleTrace result={result} />
      <table aria-label={labels.title}>
        <thead>
          <tr>
            <th scope="col">{t('perf.metrics')}</th>
            <th scope="col">Pointer Events</th>
            <th scope="col">Better Drag</th>
          </tr>
        </thead>
        <tbody>
          {row(t('perf.samples'), native.samples, library.samples)}
          {row(labels.work, native.work.p50, library.work.p50, 'P50 · ms')}
          {row(labels.work, native.work.p95, library.work.p95, 'P95 · ms')}
          {row(labels.interval, native.frames.p50, library.frames.p50, 'P50 · ms')}
          {row(labels.interval, native.frames.p95, library.frames.p95, 'P95 · ms')}
          {row(t('perf.error'), native.error, library.error, 'px')}
        </tbody>
      </table>
    </>
  )
}

type State =
  | { phase: 'idle' | 'failed' | 'stopped' }
  | { phase: 'busy'; controller: AbortController }
  | { phase: 'done'; result: Result }

export function LocalPerformance() {
  const { t, route } = useSite()
  const labels = words[route.locale]
  const prerendered = usePrerenderedView()
  const [count, setCount] = useState(1)
  const countField = useInitialInput<HTMLSelectElement>((field) => setCount(Number(field.value)))
  const [state, setState] = useState<State>({ phase: 'idle' })
  const [completed, setCompleted] = useState(0)
  const run = state.phase === 'busy' ? state.controller : undefined
  // Slow navigation covers the current page before unmounting it. Cancel in
  // the same commit that makes the form inert, before another replay frame.
  useLayoutEffect(() => {
    if (run && countField.current?.closest('[inert]')) run.abort()
  })
  useLayoutEffect(() => () => run?.abort(), [run])
  async function start() {
    if (run) {
      run.abort()
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    const stop = () => controller.abort()
    const options = { signal, capture: true }
    window.addEventListener('pagehide', stop, options)
    window.addEventListener(
      'blur',
      (event) => {
        if (event.target === window) stop()
      },
      options,
    )
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') stop()
      },
      options,
    )
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) stop()
      },
      options,
    )
    setState({ phase: 'busy', controller })
    setCompleted(0)
    try {
      if (document.hidden) stop()
      const result = await benchmark(count, signal, setCompleted)
      setState({ phase: 'done', result })
    } catch {
      setState({ phase: signal.aborted ? 'stopped' : 'failed' })
    } finally {
      stop()
    }
  }
  const done = state.phase === 'done'
  return (
    <section id="local">
      <h2>{labels.title}</h2>
      <p>{labels.intro}</p>
      <div className="local-panel">
        <div className="local-form">
          <label>
            {t('perf.bound')}
            <select
              ref={countField}
              value={count}
              disabled={!!run}
              onChange={(event) => {
                setCount(Number(event.target.value))
                setState({ phase: 'idle' })
              }}
            >
              {[1, 100, 1000].map((n) => (
                <option key={n} value={n}>
                  {n.toLocaleString(route.locale)}
                </option>
              ))}
            </select>
          </label>
          <button className="button primary" type="button" disabled={prerendered} onClick={start}>
            <Icon name={run ? 'stop-fill' : done ? 'restart-line' : 'play-fill'} />
            {run ? labels.stop : done ? labels.again : labels.start}
          </button>
        </div>
        <div className="local-summary">
          <div className="local-status" role="status">
            {state.phase === 'idle' && (
              <>
                <Icon name="pulse-line" /> {t('perf.samples')} · 2 × {batches}
              </>
            )}
            {done && <Icon name="checkbox-circle-line" />}
            {state.phase !== 'idle' && labels[state.phase]}
            {run && (completed < batches ? ' · Pointer Events' : ' · Better Drag')}
          </div>
          <span className="mono">
            {run
              ? `${completed} / ${2 * batches}`
              : state.phase === 'done'
                ? `v${release.version} · ${state.result.viewport} CSS px`
                : `v${release.version}`}
          </span>
        </div>
        {run && <progress aria-label={labels.busy} value={completed} max={2 * batches} />}
        {state.phase === 'done' && <Results result={state.result} />}
      </div>
      <p className="local-method">
        {labels.method.replace('{moves}', String(moves))} {labels.limits}
      </p>
    </section>
  )
}
