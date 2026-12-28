import type { DragController } from 'better-drag'
import { showCall } from './home-code.ts'
import { relay } from './home-relay.ts'

function illustrate(card: HTMLElement) {
  const tile = card.querySelector<HTMLElement>('.mini-piece')
  const timing = { duration: 1760, easing: 'ease-in-out' }
  if (tile) {
    const grid = Number.parseFloat(getComputedStyle(tile).getPropertyValue('--grid'))
    const path =
      card.dataset.mini === 'snap'
        ? [
            [0, 0],
            [grid + 3, 0],
            [grid, 0],
            [grid, -grid],
            [0, -grid],
            [0, 0],
          ]
        : card.dataset.mini === 'inertia'
          ? [
              [0, 0],
              [-64, 14],
              [-73, 16],
              [8, -3],
              [22, -6],
              [26, -7],
              [0, 0],
            ]
          : [
              [0, 0],
              [-26, -17],
              [-50, -10],
              [-52, 8],
              [-30, 19],
              [0, 10],
              [29, -6],
              [46, -20],
              [52, -9],
              [33, 7],
              [0, 0],
            ]
    return [
      tile.animate(
        path.map(([x, y]) => ({ translate: `${x}px ${y}px` })),
        timing,
      ),
    ]
  }
  const rows = Array.from(card.querySelectorAll('li'))
  const [first, second] = rows
  if (!first || !second) return []
  const step = second.offsetTop - first.offsetTop
  return rows.map((row, index) => {
    const slots =
      index === 0 ? [0, 1, 2, 2, 1, 0] : index === 1 ? [0, -1, -1, -1, -1, 0] : [0, 0, -1, -1, 0, 0]
    return row.animate(
      slots.map((slot) => ({
        translate: `${index === 0 && slot ? 14 : 0}px ${step * slot}px`,
        zIndex: index === 0 ? 1 : 0,
        easing: 'cubic-bezier(.25,.7,.28,1)',
      })),
      timing,
    )
  })
}

export function start(
  list: HTMLElement,
  controllers: WeakMap<Element, DragController>,
  signal: AbortSignal,
) {
  const compact = matchMedia('(max-width: 1100px), (pointer: coarse)')
  const contrast = matchMedia('(forced-colors: active)')
  relay(list, compact, contrast, signal)
  showCall(list, compact, contrast, signal)
  const cards = Array.from(list.querySelectorAll<HTMLElement>('[data-mini]'))
  let cursor = 0
  let current: HTMLElement | undefined
  let animations: Animation[] = []
  let timer = 0
  let visible = false

  function stop() {
    clearTimeout(timer)
    timer = 0
    for (const animation of animations) animation.cancel()
    animations = []
    current = undefined
  }
  function schedule(delay = 950) {
    if (!visible || document.hidden || contrast.matches || compact.matches) return stop()
    if (timer) return
    const idle = cards.filter((card) => !card.hasAttribute('data-claimed'))
    if (!idle.length) return
    timer = window.setTimeout(() => {
      stop()
      current = idle[cursor++ % idle.length]
      if (current && !current.hasAttribute('data-claimed')) animations = illustrate(current)
      schedule(4350)
    }, delay)
  }
  function takeOver(event: Event) {
    if (!(event.target instanceof Element) || !current?.contains(event.target)) return
    const tile = current.querySelector('.mini-piece')
    const before = tile?.getBoundingClientRect()
    if (!tile && event instanceof PointerEvent && event.target.closest('li')) {
      // Hold the currently painted rows until sortable crosses its drag
      // threshold. A tap or an interrupted press must also release them.
      const paused = animations.splice(0)
      for (const animation of paused) {
        const now = animation.currentTime
        animation.pause()
        animation.currentTime = now
      }
      const cleanup = new AbortController()
      const release = (end: Event) => {
        if (end instanceof PointerEvent && end.pointerId !== event.pointerId) return
        for (const animation of paused) animation.cancel()
        cleanup.abort()
      }
      const options = { capture: true, signal: cleanup.signal }
      for (const type of ['pointerup', 'pointercancel'])
        window.addEventListener(type, release, options)
      window.addEventListener('blur', release, { signal: cleanup.signal })
      signal.addEventListener('abort', release, options)
    }
    stop()
    // Commit only the frame that the user actually grabbed, before drag starts.
    if (tile && before) {
      const after = tile.getBoundingClientRect()
      controllers.get(tile)?.moveBy({ x: before.x - after.x, y: before.y - after.y })
    }
    schedule(3300)
  }
  const observer = new IntersectionObserver(
    ([entry]) => {
      visible = (entry?.intersectionRatio ?? 0) >= 0.9
      schedule()
    },
    { threshold: 0.9 },
  )
  observer.observe(list)
  const refresh = () => schedule()
  for (const media of [compact, contrast]) media.addEventListener('change', refresh, { signal })
  document.addEventListener('visibilitychange', refresh, { signal })
  for (const type of ['pointerdown', 'focusin'])
    list.addEventListener(type, takeOver, { capture: true, signal })
  signal.addEventListener('abort', () => {
    observer.disconnect()
    stop()
  })
}
