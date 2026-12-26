import { createDragSession, type DragEvent, drag, type Point } from 'better-drag'
import {
  applyAction,
  createDevTools,
  type Inspection,
  type Recording,
  replay,
} from 'better-drag/devtools'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useSite } from '../app/context.tsx'
import { download, Toggle } from '../ui/controls.tsx'
import { Grip, Icon } from '../ui/Icon.tsx'
import { Log, type TraceRow } from '../ui/Trace.tsx'
import './inspector.css'

type Reading = {
  fps: number | null
  latency: number | null
  conflicts: number
  rows: TraceRow[]
  active: DragEvent | null
  direction: string
  reason: string
  targets: string[]
}
const empty: Reading = {
  fps: null,
  latency: null,
  conflicts: 0,
  rows: [],
  active: null,
  direction: '',
  reason: '',
  targets: [],
}
const round = (n: number) => Number(n.toFixed(1))
type State = 'ready' | 'recording' | 'playing' | 'match' | 'mismatch'
type Controls = { record: () => void; stop: () => void; play: () => void; clear: () => void }
export function Inspector() {
  const { t, link, reduced } = useSite()
  const reduceMotion = useEffectEvent(() => reduced)
  const tile = useRef<HTMLButtonElement>(null)
  const line = useRef<HTMLCanvasElement>(null)
  const [view, setView] = useState<Reading>(empty)
  const [mode, setMode] = useState<State>('ready')
  const [trace, saveTrace] = useState<Recording | null>(null)
  const [mirror, setMirror] = useState(false)
  const controls = useRef<Controls | null>(null)
  useEffect(() => {
    const canvas = line.current
    if (!tile.current || !canvas) return
    const node = tile.current
    let frame = 0
    let running = true
    let recording = false
    let playing = false
    let saved: Recording | null = null
    let target: Point = { x: 0, y: 0 }
    let first: number | undefined
    let sequence = 0
    let direction = ''
    let active: DragEvent | null = null
    let reason = ''
    let lag: number | null = null
    const rows: TraceRow[] = []
    const path: Point[] = []
    const targets = new Set<string>()
    const ctx = canvas.getContext('2d')
    const updateLine = () => {
      if (!ctx) return
      const ratio = Math.min(devicePixelRatio, 2)
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = w * ratio
        canvas.height = h * ratio
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.lineWidth = 3
      ctx.strokeStyle = '#dafa48'
      ctx.beginPath()
      for (const p of path) ctx.lineTo(w / 2 + p.x, h / 2 + p.y)
      ctx.stroke()
    }
    function inspect({ event, name, latency }: Inspection) {
      if (!running) return
      targets.add(name)
      if (name === 'A') {
        active = event
        if (event.type === 'down') direction = ''
        if (event.type === 'dragMove' && event.direction !== 'none') direction = event.direction
        if (!playing && latency !== null) lag = latency
      }
      if (event.reason) reason = event.reason
      first ??= event.time
      if (name === 'A' && (event.type === 'change' || event.type === 'down')) {
        path.push(event.position)
        if (path.length > 800) path.shift()
      }
      rows.push({
        type: event.type,
        time: Math.max(0, event.time - first),
        data: {
          target: name,
          x: round(event.x),
          y: round(event.y),
          speed: round(event.speed),
          ...(event.reason ? { reason: event.reason } : {}),
        },
        order: ++sequence,
      })
      if (rows.length > 120) rows.shift()
      request()
    }
    const inspector = createDevTools({ onEvent: inspect, limit: 6000 })
    const api = drag(node, { bounds: 'parent', plugins: [inspector.plugin('A')] })
    const second = createDragSession()
    if (mirror) {
      inspector.attach(second, 'B')
      api.session.observe((action) => applyAction(second, action))
    }
    const observer = new ResizeObserver(updateLine)
    observer.observe(canvas)
    function update() {
      if (!running) return
      updateLine()
      const snapshot = inspector.snapshot()

      setView({
        fps: snapshot.fps,
        latency: lag,
        conflicts: snapshot.conflicts.length,
        rows: rows.slice(),
        active,
        direction,
        reason,
        targets: [...targets],
      })
    }
    function request() {
      if (!frame && running && !playing)
        frame = requestAnimationFrame((time) => {
          frame = 0
          inspector.frame(time)
          update()
          if (recording || api.active) request()
        })
    }
    function reset() {
      recording = false
      playing = false
      node.inert = false
      api.reset()
      api.updateOptions({ bounds: 'parent' })
      inspector.clear()
      path.length = rows.length = 0
      first = undefined
      reason = ''
      active = null
      direction = ''
      lag = null
      targets.clear()
      cancelAnimationFrame(frame)
      frame = 0
      updateLine()
      setMode('ready')
      setView(empty)
    }
    function clear() {
      reset()
      saved = null
      saveTrace(null)
    }
    function record() {
      clear()
      inspector.record()
      recording = true
      setMode('recording')
      request()
    }
    function stop() {
      if (!recording) return
      if (api.active || api.phase === 'pending') api.cancel('stop')
      saved = inspector.stop()
      recording = false
      target = api.position
      saveTrace(saved)
      setMode('ready')
      update()
    }
    function play() {
      if (!saved?.actions.length || playing) return
      const result = replay(saved, {}, 'A')
      reset()
      setMode('playing')
      playing = true
      node.inert = true
      // A drives the visual surface and its observer drives B. Replaying both would duplicate B.
      const commands = saved.actions
        .filter((entry) => entry.name === 'A')
        .map((entry) => entry.action)
      const stamp = (action: (typeof commands)[number]) =>
        'input' in action ? action.input.time : action.type === 'tick' ? action.time : undefined
      const origin = commands.map(stamp).find((time) => time !== undefined) ?? 0
      const start = performance.now()
      let index = 0
      const render = (now: number) => {
        if (!running || !playing) return
        inspector.frame(now)
        const instant = reduceMotion()
        while (index < commands.length) {
          const command = commands[index]
          if (
            !command ||
            (!instant && now - start < Math.min((stamp(command) ?? origin) - origin, 10000))
          )
            break
          applyAction(api.session, command)
          index++
        }
        update()
        if (index < commands.length) {
          frame = requestAnimationFrame(render)
          return
        }
        playing = false
        frame = 0
        node.inert = false
        const same =
          api.position.x === target.x &&
          api.position.y === target.y &&
          result.position.x === target.x &&
          result.position.y === target.y
        if (api.active || api.phase === 'pending') api.cancel('truncated')
        api.updateOptions({ bounds: 'parent' })
        setMode(same ? 'match' : 'mismatch')
      }
      frame = requestAnimationFrame(render)
    }
    controls.current = { record, stop, play, clear }
    clear()
    return () => {
      running = false
      cancelAnimationFrame(frame)
      observer.disconnect()
      api.destroy()
      second.destroy()
      inspector.destroy()
      controls.current = null
    }
  }, [mirror])
  const active = view.active
  const stats = [
    ['common.position', active ? `${round(active.x)} , ${round(active.y)}` : '0 , 0'],
    ['common.speed', active ? `${round(active.speed)} px/s` : '—'],
    ['dev.frame', view.fps ? `${round(view.fps)} Hz` : '—'],
    ['dev.latency', view.latency === null ? '—' : `${round(view.latency)} ms`],
    ['dev.direction', view.direction || '—'],
    ['dev.component', view.targets.join(' + ') || '—'],
    ['dev.conflicts', String(view.conflicts)],
    ['dev.reason', view.reason || '—'],
  ] as const
  const recording = mode === 'recording'
  const mirrorLocked = recording || !!trace?.actions.length
  const disabled = recording || mode === 'playing' || !trace?.actions.length
  return (
    <div className="inspector-page">
      <div className="inspect-heading">
        <h1>{t('dev.title')}</h1>
        <p>{t('dev.lead')}</p>
      </div>
      <div className="inspector-grid">
        <section>
          <div className="inspect-actions button-row">
            <button
              type="button"
              className="button primary"
              data-inspect={recording ? 'stop' : 'record'}
              disabled={mode === 'playing'}
              onClick={() => (recording ? controls.current?.stop() : controls.current?.record())}
            >
              <Icon name={recording ? 'stop-fill' : 'record-circle-line'} />
              {t(recording ? 'dev.stop' : 'dev.record')}
            </button>
            <button
              type="button"
              className="button"
              data-inspect="play"
              disabled={disabled}
              onClick={() => controls.current?.play()}
            >
              <Icon name="play-line" />
              {t('dev.replay')}
            </button>
            <button
              type="button"
              className="button"
              data-inspect="export"
              disabled={disabled}
              onClick={() =>
                download(
                  'better-drag-recording.json',
                  new Blob([JSON.stringify(trace, null, 2)], { type: 'application/json' }),
                )
              }
            >
              <Icon name="download-line" />
              {t('dev.export')}
            </button>
            <button
              type="button"
              className="icon-button"
              data-inspect="clear"
              aria-label={t('dev.clear')}
              title={t('dev.clear')}
              onClick={() => controls.current?.clear()}
            >
              <Icon name="delete-bin-line" />
            </button>
          </div>
          <div className="inspect-stage">
            <canvas ref={line} aria-label={t('dev.trace')} />
            <button
              type="button"
              aria-label={t('tools.object')}
              className="inspector-handle"
              data-inspect="grip"
              ref={tile}
            >
              <Grip />
            </button>
            <strong>
              {recording ? `● ${t('dev.recording')}` : mode === 'playing' ? t('dev.playing') : ''}
            </strong>
          </div>
          <p className="inspect-state" role="status">
            {trace?.truncated
              ? t('dev.truncated')
              : mode === 'match'
                ? t('dev.match')
                : mode === 'mismatch'
                  ? t('dev.mismatch')
                  : t('dev.clean')}
          </p>
        </section>
        <aside>
          <h2>{t('lab.readout')}</h2>
          <dl className="inspect-values">
            {stats.map(([key, value]) => (
              <div key={key}>
                <dt>{t(key)}</dt>
                <dd data-inspect={key === 'dev.conflicts' ? 'conflicts' : undefined}>{value}</dd>
              </div>
            ))}
          </dl>
          <Toggle
            label={t('dev.mirror')}
            value={mirror}
            disabled={mirrorLocked}
            onChange={setMirror}
          />
          <p className="quiet">{t(mirrorLocked ? 'dev.mirrorLocked' : 'dev.contact')}</p>
          <p className="quiet">{t('dev.frameHelp')}</p>
        </aside>
      </div>
      <div className="trace-header">
        <h2>{t('dev.events')}</h2>
        <a className="text-link" href={link('api', 'createDevTools')}>
          createDevTools <Icon name="arrow-right-up-line" />
        </a>
      </div>
      <Log rows={view.rows} />
    </div>
  )
}
