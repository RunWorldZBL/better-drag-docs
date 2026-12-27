import type { WebDragOptions } from 'better-drag'
import { createGestures } from 'better-drag/gestures'
import { round } from './sample.ts'

// Contact identities are needed only while routing the current two-finger interaction.
export function transform(
  handle: HTMLElement,
  report: (summary: string, completed: boolean) => void,
) {
  const ids = new Set<number>()
  const abort = new AbortController()
  const options = { capture: true, signal: abort.signal }
  const phases = new Set<string>()
  let baseScale = 1,
    baseRotation = 0,
    scale = 1,
    rotation = 0
  const model = createGestures({
    recognizers: ['transform'],
    onGesture: (e) => {
      phases.add(e.phase)
      scale = e.phase === 'cancel' ? baseScale : baseScale * e.scale
      rotation = e.phase === 'cancel' ? baseRotation : baseRotation + e.rotation
      handle.style.transform = `scale(${Math.max(0.65, Math.min(scale, 1.6))}) rotate(${rotation}deg)`
      if (e.phase === 'end' || e.phase === 'cancel')
        report(
          `双指 ${[...phases].join(' → ')} · ${round(e.scale)}× · ${round(e.rotation)}° · 中心位移 ${round(e.translation.x)}, ${round(e.translation.y)} px${e.reason ? ` · ${e.reason}` : ''}`,
          e.phase === 'end',
        )
    },
  })
  const take: NonNullable<WebDragOptions['onTakeover']> = (contacts) => {
    phases.clear()
    baseScale = scale
    baseRotation = rotation
    for (const input of contacts)
      if (input.id !== undefined) {
        ids.add(input.id)
        model.input({ ...input, id: input.id, type: 'down' })
      }
  }
  // Reset before recognition has no active rule, so the model sends no terminal callback.
  function finishPending(reason: string) {
    if (!phases.size) report(`双指未激活 · ${reason}`, false)
  }
  function cancel(reason: string) {
    if (!ids.size) return
    model.cancel(reason)
    finishPending(reason)
    ids.clear()
  }
  for (const type of ['pointermove', 'pointerup', 'pointercancel'] as const)
    window.addEventListener(
      type,
      (e) => {
        if (!ids.has(e.pointerId)) return
        if (type === 'pointercancel') return cancel(type)
        model.input({
          type: type === 'pointerup' ? 'up' : 'move',
          x: e.clientX,
          y: e.clientY,
          id: e.pointerId,
          time: e.timeStamp,
          pointerType: 'touch',
        })
        if (type === 'pointerup') {
          ids.delete(e.pointerId)
          if (!ids.size) finishPending(type)
        }
      },
      options,
    )
  window.addEventListener(
    'blur',
    (e) => {
      if (e.target === window) cancel('blur')
    },
    options,
  )
  window.addEventListener('pagehide', () => cancel('pagehide'), options)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) cancel('hidden')
    },
    options,
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') cancel('escape')
    },
    options,
  )
  return {
    options: { onTakeover: take, handle: () => !ids.size },
    destroy() {
      abort.abort()
      cancel('destroyed')
      model.destroy()
      handle.style.transform = ''
    },
  }
}
