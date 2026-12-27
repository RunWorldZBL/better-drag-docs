import type { DragEvent, DragInput, DragPhase, Point } from 'better-drag'

export const round = (n: number) => +n.toFixed(2)
export const point = ({ x, y }: Point) => `(${round(x)}, ${round(y)})`

// Only aggregates survive a session. Browser callbacks are not display refresh measurements.
function cadence() {
  let count = 0,
    previous = 0,
    sum = 0,
    max = 0
  function frame(now: number) {
    if (previous && now > previous) {
      const elapsed = now - previous
      sum += elapsed
      max = Math.max(max, elapsed)
      count++
    }
    previous = now
    id = requestAnimationFrame(frame)
  }
  let id = requestAnimationFrame(frame)
  return () => {
    cancelAnimationFrame(id)
    return count
      ? `帧间隔 ${count} 次 · 平均 ${round(sum / count)} / 最长 ${round(max)} ms`
      : '帧间隔样本不足'
  }
}

type Raw = Pick<PointerEvent, 'pressure' | 'pointerType'>
export function sample(start: DragEvent, initial?: Raw) {
  const stop = cadence()
  let phase: DragPhase = 'pending'
  let second: 'pending' | 'dragging' | undefined
  let peak = 0,
    count = 0,
    up: number | undefined,
    min = Infinity,
    max = -Infinity,
    mismatch = 0,
    release = '—'
  function observe(input: DragInput, event?: Raw & { type?: string }) {
    peak = Math.max(peak, Math.hypot(input.x - start.input.x, input.y - start.input.y))
    if (event?.type === 'pointerup') up = input.pressure
    else if (input.pressure !== undefined) {
      count++
      min = Math.min(min, input.pressure)
      max = Math.max(max, input.pressure)
    }
    if (event && (input.pressure !== event.pressure || input.pointerType !== event.pointerType))
      mismatch++
  }
  observe(start.input, initial)
  return {
    observe,
    phase: () => phase,
    activate(type: 'dragStart' | 'inertiaStart') {
      phase = type === 'dragStart' ? 'dragging' : 'inertia'
    },
    addedWhileDragging: () => second === 'dragging',
    additional(input: DragInput, phase: DragPhase) {
      if (
        start.pointerType === 'touch' &&
        input.pointerType === 'touch' &&
        input.id !== start.input.id &&
        (phase === 'pending' || phase === 'dragging')
      )
        second ??= phase
    },
    release(e: DragEvent) {
      release = `${point(e)} · ${round(e.speed)} px/s`
    },
    finish(e: DragEvent) {
      const reason = e.type === 'cancel' ? ` · ${JSON.stringify(e.reason) ?? '未提供'}` : ''
      const pressure = !count
        ? '未提供'
        : min === max
          ? `${min}（${count === 1 ? '单次' : '恒定'}）`
          : `${min}–${max}`
      return [
        `${e.pointerType} · ${e.type}${reason}`,
        `起点 ${point(e.initial)} · 松手 ${release}`,
        `停点 ${point(e)} · 提交 ${Number(e.commit)}`,
        `最大偏移 ${round(peak)} px · 接触压力 ${pressure} · 抬起压力 ${up ?? '—'} · 映射差异 ${initial ? mismatch : '不适用'}`,
        stop(),
        ...(second ? [`第二指已加入 · ${second}`] : []),
      ].join('\n')
    },
  }
}
