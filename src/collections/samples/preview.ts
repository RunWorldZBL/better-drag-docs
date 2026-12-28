import { drag } from 'better-drag'
import { createPreviewQueue } from 'better-drag/async'

export function preview(
  thumb: HTMLElement,
  render: (x: number, signal: AbortSignal) => Promise<string>,
  show: (key: string, text: string) => void,
) {
  const queue = createPreviewQueue((x: number, { signal }) => render(x, signal), {
    debounce: 50,
    throttle: 80,
    concurrency: 2,
    apply: (text, { key }) => show(key, text),
  })
  const slider = drag(thumb, {
    axis: 'x',
    onChange: ({ x }) => {
      void queue.schedule(x, 'A')
      void queue.schedule(x, 'B')
    },
    onRelease: () => void queue.flush('A'),
    onCancel: ({ reason }) => {
      if (reason === 'destroyed' || reason === 'detached') queue.cancel()
      else void queue.flush()
    },
  })
  return () => {
    slider.destroy()
    queue.destroy()
  }
}
