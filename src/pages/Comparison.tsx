import { useState } from 'react'
import measures from '../../vendor/summary.json'
import { type Locale, useSite } from '../app/context.tsx'
import words from '../content/performance.json'
import { useInitialInput } from '../ui/useInitialInput.ts'
import { change } from './performance-values.ts'
import './comparison.css'

const levels = ['p50', 'p95', 'p99'] as const
type Level = (typeof levels)[number]
type Messages = typeof words.en
type Choice<T extends string> = {
  title: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  label: (value: T) => string
}

function Switch<T extends string>({ title, options, value, onChange, label }: Choice<T>) {
  return (
    <fieldset aria-label={title} className="compare-switch">
      {options.map((key) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
          {label(key)}
        </button>
      ))}
    </fieldset>
  )
}

function Percentiles({
  title,
  value,
  set,
}: {
  title: string
  value: Level
  set: (q: Level) => void
}) {
  return (
    <Switch
      title={title}
      options={levels}
      value={value}
      onChange={set}
      label={(p) => p.toUpperCase()}
    />
  )
}

function Bar({
  value,
  max,
  version,
  locale,
  current = false,
}: {
  value: number
  max: number
  version: string
  locale: Locale
  current?: boolean
}) {
  return (
    <div className="compare-bar" data-current={current}>
      <span className="compare-track" aria-hidden="true">
        <span style={{ width: `${max > 0 ? (value / max) * 100 : 0}%` }} />
      </span>
      <span className="compare-value">
        <span className="compare-readout">{version} </span>
        {value.toLocaleString(locale, { maximumFractionDigits: 3 })} ms
      </span>
    </div>
  )
}
const counts = ['1', '100', '1000', '10000'] as const
const kinds = ['drag', 'pan', 'list', 'grid', 'cross', 'virtual'] as const
const { before, after } = measures.versions

function Delta({
  oldValue,
  newValue,
  locale,
  w,
}: {
  oldValue: number
  newValue: number
  locale: Locale
  w: Messages
}) {
  const { distance, unit, direction } = change(oldValue, newValue)
  if (direction === 'flat') return <span className="compare-delta">{w.flat}</span>
  const diff =
    unit === 'ms'
      ? `${distance.toLocaleString(locale, { maximumFractionDigits: 2 })} ms`
      : distance.toLocaleString(locale, { style: 'percent', maximumFractionDigits: 1 })
  return (
    <span className="compare-delta" data-direction={direction}>
      <span className="compare-readout">{w[direction]} </span>
      <span aria-hidden="true">{direction === 'faster' ? '−' : '+'}</span>
      {diff}
    </span>
  )
}

export function PanLead() {
  const {
    route: { locale },
  } = useSite()
  const w = words[locale]
  const move = measures.scale.find((r) => r.kind === 'pan' && r.count === 1000)
  const release = measures.releases.find((r) => r.count === 1000)
  if (!move || !release) throw new Error('Missing pan measurements')
  return (
    <div className="compare-lead" data-pan-lead="">
      <span>{w.panThousand} · P95</span>
      <dl>
        {(
          [
            [w.moveTime, move],
            [w.releaseTime, release],
          ] as const
        ).map(([label, sample]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {sample.before.p95.toLocaleString(locale)} →{' '}
              <strong>
                {sample.after.p95.toLocaleString(locale)} <small>ms</small>
              </strong>
            </dd>
          </div>
        ))}
      </dl>
      <small>
        {before.version} → {after.version}
      </small>
    </div>
  )
}

const phases = ['mountMs', 'startMs', 'destroyMs'] as const
type Phase = (typeof phases)[number]
type ScaleRow = (typeof measures.scale)[number]

function Rows({ rows, metric }: { rows: ScaleRow[]; metric: Level | Phase }) {
  const {
    route: { locale },
  } = useSite()
  const w = words[locale]
  const max = Math.max(...rows.flatMap((r) => [r.before[metric], r.after[metric]]))
  const phase = phases.some((p) => p === metric)
  return (
    <div className={phase ? 'compare-phase' : undefined}>
      <div className="compare-legend">
        <span>
          <i />
          {w.before} · {before.version}
        </span>
        <span>
          <i />
          {w.after} · {after.version}
        </span>
      </div>
      <div aria-live="polite" aria-atomic="true" className="compare-results">
        <div className="compare-head">
          <span>{w.task}</span>
          <span>{phase ? w.median : metric.toUpperCase()} · ms</span>
          <span>{w.change}</span>
        </div>
        {rows.map((r) => {
          const key = kinds.find((k) => k === r.kind)
          if (!key) throw new Error('Unexpected workload')
          return (
            <div
              className="compare-row"
              key={key}
              data-case={phase ? undefined : key}
              data-phase-case={phase ? key : undefined}
            >
              <strong>{w[key]}</strong>
              <div>
                <Bar value={r.before[metric]} max={max} version={before.version} locale={locale} />
                <Bar
                  value={r.after[metric]}
                  max={max}
                  version={after.version}
                  locale={locale}
                  current
                />
              </div>
              <Delta oldValue={r.before[metric]} newValue={r.after[metric]} locale={locale} w={w} />
            </div>
          )
        })}
      </div>
    </div>
  )
}

function SetupTime({ rows, metric }: { rows: ScaleRow[]; metric: Level }) {
  const {
    route: { locale },
  } = useSite()
  const w = words[locale]
  const pan = rows.find((row) => row.kind === 'pan')
  const event = measures.releases.find((item) => item.count === pan?.count)
  if (!pan || !event) throw new Error('Missing pan data')
  const timings = [
    [w.releaseTime, metric.toUpperCase(), event.before[metric], event.after[metric]],
    [w.mountMs, w.median, pan.before.mountMs, pan.after.mountMs],
    [w.destroyMs, w.median, pan.before.destroyMs, pan.after.destroyMs],
  ] as const
  const ceiling = Math.max(event.before[metric], event.after[metric])
  const [phase, setPhase] = useState<Phase>('mountMs')
  const select = (field: HTMLSelectElement) => {
    const selected = phases.find((p) => p === field.value)
    if (selected) setPhase(selected)
  }
  const ref = useInitialInput(select)
  return (
    <details className="compare-method compare-phases">
      <summary>
        {w.phases}
        <span className="compare-subtitle">
          {w.pan} · {pan.count.toLocaleString(locale)}
        </span>
        {timings.map(([title, stat, oldValue, newValue]) => (
          <span className="compare-release" key={title}>
            <span>{title}</span>
            <span>
              {stat} · {oldValue.toLocaleString(locale)} → {newValue.toLocaleString(locale)} ms
            </span>
            <Delta oldValue={oldValue} newValue={newValue} locale={locale} w={w} />
          </span>
        ))}
      </summary>
      <p>{w.phaseMethod}</p>
      <div className="compare-tools">
        <label>
          <span>{w.metricLabel}</span>
          <select ref={ref} value={phase} onChange={(e) => select(e.currentTarget)}>
            {phases.map((p) => (
              <option key={p} value={p}>
                {w[p]}
              </option>
            ))}
          </select>
        </label>
        <span>
          {w.size} · {rows[0]?.count.toLocaleString(locale)}
        </span>
      </div>
      <Rows rows={rows} metric={phase} />
      <div data-release-cost="">
        <h3>
          {w.releaseTime} · {w.pan} · {metric.toUpperCase()}
        </h3>
        <p>{w.releaseMethod}</p>
        <div className="compare-row">
          <strong>{event.count.toLocaleString(locale)}</strong>
          <div>
            <Bar
              value={event.before[metric]}
              max={ceiling}
              version={before.version}
              locale={locale}
            />
            <Bar
              value={event.after[metric]}
              max={ceiling}
              version={after.version}
              locale={locale}
              current
            />
          </div>
          <Delta
            oldValue={event.before[metric]}
            newValue={event.after[metric]}
            locale={locale}
            w={w}
          />
        </div>
      </div>
    </details>
  )
}

export function VersionComparison() {
  const {
    route: { locale },
  } = useSite()
  const w = words[locale]
  const [count, setCount] = useState<(typeof counts)[number]>('1000')
  const [metric, setMetric] = useState<Level>('p95')
  const rows = measures.scale.filter((r) => r.count === Number(count))
  return (
    <section id="compare">
      <h2>{w.compare}</h2>
      <p>{w.intro}</p>
      <figure className="compare-panel">
        <figcaption className="compare-tools">
          <div>
            <span>{w.size}</span>
            <Switch
              title={w.size}
              options={counts}
              value={count}
              onChange={setCount}
              label={(n) => Number(n).toLocaleString(locale)}
            />
          </div>
          <div>
            <span>{w.metric}</span>
            <Percentiles title={w.metric} value={metric} set={setMetric} />
          </div>
        </figcaption>
        <Rows rows={rows} metric={metric} />
        <div className="compare-footer">
          <span>{w.scope}</span>
          <span>
            {w.samples} · {rows[0]?.after.samples}
          </span>
        </div>
      </figure>
      <SetupTime rows={rows} metric={metric} />
      <p>
        {w.scaleNote} {count === '10000' && w.boundary}
      </p>
      <p className="compare-explanation">
        {w.definition} {w.scaleMethod}
      </p>
      {after.version === '1.0.0-dev.4' && (
        <p className="compare-explanation" data-repeat-note="">
          {w.repeatNote}
        </p>
      )}
    </section>
  )
}

const modes = ['60', '120', '144'] as const
function taskName(key: string, w: Messages) {
  switch (key) {
    case 'pan':
      return w.panThousand
    case 'list':
      return w.listThousand
    case 'drag':
      return w.drag
    case 'native':
      return 'Pointer Events'
    case 'blank':
      return w.control
    default:
      throw new Error('Unknown display workload')
  }
}

export function RefreshComparison() {
  const {
    route: { locale },
  } = useSite()
  const w = words[locale]
  const [mode, set] = useState<(typeof modes)[number]>('120')
  const [field, setField] = useState('hz')
  const ref = useInitialInput<HTMLSelectElement>((el) => setField(el.value))
  const columns = [
    ['hz', w.observed],
    ['interval', w.interval],
    ['late', w.late],
    ['work', w.timing],
    ['age', w.age],
  ] as const
  const data = measures.panels.find((p) => p.hz === Number(mode))
  if (!data) throw new Error('Missing display mode')
  const number = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 2 })
  const hz = (value: number) => `${number(value)} Hz`
  const version = (label: string) => (label === 'before' ? before.version : after.version)
  return (
    <section id="display">
      <h2>{w.device}</h2>
      <p>{w.deviceIntro}</p>
      <div className="compare-panel">
        <div className="compare-tools">
          <div>
            <span>{w.setting}</span>
            <Switch
              title={w.setting}
              options={modes}
              value={mode}
              onChange={set}
              label={(s) => s + ' Hz'}
            />
          </div>
          <span className="compare-meta">
            {data.resolution.join(' × ')} · {w.realWindow}
          </span>
        </div>
        <div aria-live="polite" className="compare-frequency">
          <span>{w.native}</span>
          <strong>
            {hz(data.start)} → {hz(data.end)}
          </strong>
        </div>
        <label className="compare-field">
          <span>{w.metricLabel}</span>
          <select ref={ref} value={field} onChange={(e) => setField(e.target.value)}>
            {columns.map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: intermediate viewport sizes can still require horizontal scrolling. */}
        <section className="report-table compare-table" tabIndex={0} aria-label={w.device}>
          <table aria-label={`${w.device} · ${mode} Hz`}>
            <thead>
              <tr>
                <th scope="col">{w.task}</th>
                {columns.map(([key, name]) => (
                  <th scope="col" key={key} data-active={field === key}>
                    {name}
                    {key !== 'hz' && key !== 'late' && <small>P95 · ms</small>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.results.map((row) => (
                <tr key={row.task + row.version} data-readout={row.task} data-release={row.version}>
                  <th scope="row">
                    {taskName(row.task, w)}
                    {row.version !== 'control' && <small>{version(row.version)}</small>}
                  </th>
                  {columns.map(([key]) => (
                    <td key={key} data-active={key === field}>
                      {key === 'hz'
                        ? hz(row.hz)
                        : key === 'late'
                          ? `${row.late} / 240`
                          : number(row[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <p>{w.rateMethod}</p>
      <p className="report-aside">{w.caution}</p>
    </section>
  )
}

const scenarios = ['continuous', 'reverse', 'grid', 'throttled', 'pinch'] as const
type Scenario = (typeof scenarios)[number]
function nameOf(implementation: string) {
  if (implementation === 'candidate') return 'Better Drag ' + after.version
  if (implementation === 'baseline') return 'Better Drag ' + before.version
  if (implementation === 'interactjs' || implementation === '@use-gesture/vanilla')
    return implementation + ' ' + measures.libraries[implementation]
  throw new Error('Unknown implementation')
}

export function PeerComparison() {
  const {
    route: { locale },
  } = useSite()
  const w = words[locale]
  const [scenario, set] = useState<Scenario>('continuous')
  const [metric, setMetric] = useState<Level>('p95')
  const select = (field: HTMLSelectElement) => {
    const match = scenarios.find((s) => s === field.value)
    if (match) set(match)
  }
  const ref = useInitialInput(select)
  const group = measures.tasks.filter((r) => r.scenario === scenario)
  const max = Math.max(...group.map((r) => r[metric]))
  return (
    <section id="peers">
      <h2>{w.peers}</h2>
      <p>{scenario === 'pinch' ? w.pinchNote : w.peersIntro}</p>
      <figure className="compare-panel">
        <figcaption className="compare-tools">
          <label>
            <span>{w.task}</span>
            <select ref={ref} value={scenario} onChange={(e) => select(e.currentTarget)}>
              {scenarios.map((key) => (
                <option key={key} value={key}>
                  {key === 'grid' ? w.layout : w[key]}
                </option>
              ))}
            </select>
          </label>
          <div>
            <span>{w.metric}</span>
            <Percentiles title={w.metric} value={metric} set={setMetric} />
          </div>
        </figcaption>
        <div className="compare-peers" aria-live="polite">
          {group.map((item) => (
            <div key={item.implementation} data-implementation={item.implementation}>
              <strong>{nameOf(item.implementation)}</strong>
              <Bar
                value={item[metric]}
                max={max}
                version=""
                locale={locale}
                current={item.implementation === 'candidate'}
              />
            </div>
          ))}
        </div>
        <div className="compare-footer">
          <span>{w.scope}</span>
          <span>
            {w.points} · {group[0]?.samples}
          </span>
        </div>
      </figure>
      {(scenario === 'grid' || scenario === 'throttled') && <p>{w.layoutNote}</p>}
      <p className="compare-explanation">{w.peerMethod}</p>
    </section>
  )
}
