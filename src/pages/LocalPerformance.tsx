import { useEffect, useState } from 'react'
import { type Locale, release, useSite } from '../app/context.tsx'
import words from '../content/local-performance.json'
import { Icon } from '../ui/Icon.tsx'
import { batches, benchmark, moves } from './local-benchmark.ts'
import './local-performance.css'

const copy = (locale: Locale) => words[locale]
export const localTitle = (locale: Locale) => copy(locale).title
type Result = Awaited<ReturnType<typeof benchmark>>

function Results({ result }: { result: Result }) {
  const { route, t } = useSite()
  const labels = copy(route.locale)
  const number = new Intl.NumberFormat(route.locale, { maximumFractionDigits: 3 })
  const { native, library } = result
  const row = (label: string, a: number, b: number) => (
    <tr>
      <th scope="row">{label}</th>
      <td>{number.format(a)}</td>
      <td>{number.format(b)}</td>
    </tr>
  )
  return (
    <>
      <div className="report-meta">
        v{release.version} · {result.viewport} CSS px
      </div>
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
          {row(`${labels.work} P50 · ms`, native.work.p50, library.work.p50)}
          {row(`${labels.work} P95 · ms`, native.work.p95, library.work.p95)}
          {row(`${labels.interval} P50 · ms`, native.frames.p50, library.frames.p50)}
          {row(`${labels.interval} P95 · ms`, native.frames.p95, library.frames.p95)}
          {row(`${t('perf.error')} · px`, native.error, library.error)}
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
  const labels = copy(route.locale)
  const [count, setCount] = useState(1)
  const [state, setState] = useState<State>({ phase: 'idle' })
  const [completed, setCompleted] = useState(0)
  const run = state.phase === 'busy' ? state.controller : undefined
  useEffect(() => () => run?.abort(), [run])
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
          <button className="button primary" type="button" onClick={start}>
            <Icon name={run ? 'stop-fill' : done ? 'restart-line' : 'play-fill'} />
            {run ? labels.stop : done ? labels.again : labels.start}
          </button>
        </div>
        <div className="local-status" role="status">
          {state.phase !== 'idle' && labels[state.phase]}
          {run && (completed < batches ? ' · Pointer Events' : ' · Better Drag')}
        </div>
        {run && <progress aria-label={labels.busy} value={completed} max={2 * batches} />}
        {state.phase === 'done' && <Results result={state.result} />}
      </div>
      <p>
        {labels.method.replace('{moves}', String(moves))} {labels.limits}
      </p>
    </section>
  )
}
