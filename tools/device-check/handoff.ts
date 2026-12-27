import { type DragEvent, drag, type WebDragOptions } from 'better-drag'
import { round } from './sample.ts'

export type Transfer = 'off' | 'discrete' | 'continuous'

export function panel(display: HTMLElement, mode: Transfer) {
  let afterCancel: (() => void) | undefined
  let received = false
  let panelY = 0,
    recipient = '未接收',
    overflow = 0
  function paint() {
    display.textContent = `面板 ${round(-panelY)} px · 内容 ${round(-target.position.y)} px`
  }
  const target = drag(display, {
    mode: 'events',
    axis: 'y',
    keyboard: false,
    handle: () => false,
    threshold: 0,
    bounds: { top: -1000, bottom: 0, left: 0, right: 0 },
    onChange: paint,
    onSettled: (e) => {
      received = e.changed
      recipient = `settled · 提交 ${Number(e.commit)}`
    },
    onCancel: (e) => {
      recipient = `cancel · ${JSON.stringify(e.reason)} · 提交 ${Number(e.commit)}`
      afterCancel?.()
      afterCancel = undefined
    },
  })
  paint()
  const options: WebDragOptions = {
    axis: 'y',
    bounds: { top: -90, bottom: 0, left: 0, right: 0 },
    handoff: mode === 'off' ? false : { axis: 'y', target, mode },
    onDown() {
      recipient = '未接收'
      received = false
      overflow = 0
    },
    onChange(e) {
      panelY = e.y
      paint()
    },
    onDragMove(e: DragEvent) {
      overflow -= e.remaining.y
    },
  }
  return {
    options,

    destroy: () => target.destroy(),
    // Normal release already settled the recipient. Cancellation runs just after the
    // source callback, before another press can replace the current reading.
    finish(save: (summary: string, observed: boolean) => void) {
      const capture = () =>
        save(
          `${display.textContent} · ${recipient} · 上行净余量 ${round(overflow)} px`,
          overflow > 0 && (mode === 'off' || received),
        )
      if (target.active || target.phase === 'pending') afterCancel = capture
      else capture()
    },
  }
}
