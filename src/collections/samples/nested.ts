import { drag } from 'better-drag'

export function connect(panel: HTMLElement, rows: HTMLElement, mode: 'continuous' | 'discrete') {
  const list = drag(rows, {
    axis: 'y',
    handle: () => false,
    keyboard: false,
    threshold: 0,
    bounds: () => ({
      left: 0,
      right: 0,
      bottom: 0,
      top: Math.min(0, (rows.parentElement?.clientHeight ?? 0) - rows.scrollHeight),
    }),
  })
  const sheet = drag(panel, {
    axis: 'y',
    bounds: { left: 0, right: 0, top: -90, bottom: 0 },
    handoff: { axis: 'y', target: list, mode },
  })
  return () => {
    sheet.destroy()
    list.destroy()
  }
}
