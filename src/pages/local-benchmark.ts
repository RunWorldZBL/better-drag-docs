import { drag } from 'better-drag'

export const batches = 60
export const moves = 64
const pointerId = 0x7ffffffe

function nextFrame(signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<number>((resolve, reject) => {
    const cancel = () => {
      cancelAnimationFrame(id)
      reject(signal.reason)
    }
    const id = requestAnimationFrame((time) => {
      signal.removeEventListener('abort', cancel)
      resolve(time)
    })
    signal.addEventListener('abort', cancel, { once: true })
  })
}

function bindNative(elements: HTMLElement[], draw: (x: number, y: number) => void) {
  const lifetime = new AbortController()
  const { signal } = lifetime
  for (const target of elements) {
    target.addEventListener(
      'pointerdown',
      (start) => {
        let captured = false
        window.addEventListener(
          'pointermove',
          (e) => {
            if (e.pointerId !== start.pointerId) return
            draw(e.clientX - start.clientX, e.clientY - start.clientY)
            e.preventDefault()
            // Match drag()'s capture attempt. Synthetic pointers normally cannot be captured.
            if (captured) return
            try {
              target.setPointerCapture(e.pointerId)
              captured = true
            } catch {
              // No physical pointer.
            }
          },
          { capture: true, signal },
        )
      },
      { signal },
    )
  }
  return () => lifetime.abort()
}

function quantiles(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = (sorted.length - 1) / 2
  const lower = sorted[Math.floor(middle)]
  const upper = sorted[Math.ceil(middle)]
  const p95 = sorted[Math.ceil(0.95 * sorted.length) - 1]
  if (lower === undefined || upper === undefined || p95 === undefined) throw Error('No samples')
  return { p50: (lower + upper) / 2, p95, trace: values }
}

async function sample(
  library: boolean,
  count: number,
  signal: AbortSignal,
  progress: (completed: number) => void,
) {
  const host = document.createElement('div')
  host.hidden = true
  const target = document.createElement('div')
  const elements = [
    target,
    ...Array.from({ length: count - 1 }, () => document.createElement('div')),
  ]
  host.append(...elements)
  document.body.append(host)
  let error = 0
  let updates = 0
  let step = 0
  // An integer path with alternating vertical direction. Both paths write exactly the same CSS.
  function draw(x: number, y: number) {
    target.style.translate = `${x}px ${y}px`
    updates++
    error = Math.max(error, Math.hypot(x - (step % 256), y - Math.abs((step % 128) - 64) + 64))
  }
  function send(type: string) {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId,
        pointerType: 'mouse',
        buttons: type === 'pointerup' ? 0 : 1,
        clientX: 32 + (step % 256),
        clientY: 96 + Math.abs((step % 128) - 64),
      }),
    )
  }
  let dispose: (() => void) | undefined
  try {
    dispose = library
      ? drag(elements, { mode: 'events', threshold: 0, onDragMove: ({ x, y }) => draw(x, y) })
          .destroy
      : bindNative(elements, draw)
    const frames: number[] = []
    const work: number[] = []
    send('pointerdown')
    let stamp = await nextFrame(signal)
    // Discard the first batch and the following interval, including cold setup costs.
    for (let i = 0; i <= batches; i++) {
      signal.throwIfAborted()
      const start = performance.now()
      for (let j = 0; j < moves; j++) {
        step++
        send('pointermove')
      }
      const elapsed = performance.now() - start
      if (updates !== step || !Number.isFinite(error)) throw Error('Invalid position sample')
      const next = await nextFrame(signal)
      if (i > 0) {
        frames.push(next - stamp)
        work.push(elapsed)
        if (i % 6 === 0) progress((library ? batches : 0) + i)
      }
      stamp = next
    }
    send('pointerup')
    return { samples: frames.length, frames: quantiles(frames), work: quantiles(work), error }
  } finally {
    try {
      dispose?.()
    } finally {
      host.remove()
    }
  }
}

export async function benchmark(
  count: number,
  signal: AbortSignal,
  progress: (completed: number) => void,
) {
  const viewport = `${window.innerWidth} × ${window.innerHeight}`
  const native = await sample(false, count, signal, progress)
  const library = await sample(true, count, signal, progress)
  return { viewport, native, library }
}
