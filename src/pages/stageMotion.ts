import type { DragController } from 'better-drag'
import { animateTitle } from './stageTitle.ts'
import './stageMotion.css'

type Shift = { x: number; y: number }

// Better Drag owns translate. Keep the small, reversible visual displacement
// separate from the coordinates reported to the reader.
export function animateStage(
  root: HTMLElement,
  list: DragController[],
  shifts: Shift[],
  draw: () => void,
) {
  const stopTitle = animateTitle(root)
  const path = root.querySelector('path')
  const cursor = root.querySelector<HTMLElement>('.hero-cursor')
  const petals = root.querySelector('canvas')
  const shapes = list.map((api, i) => {
    let start = api.position
    const off = api.on('down', ({ position }) => {
      start = position
    })
    return { api, shift: shifts[i], vx: 0, vy: 0, time: 0, off, origin: () => start }
  })
  let previous = performance.now()
  let elapsed = 0
  let surpriseAt = 9 + Math.random() * 8
  let surprise: Animation | undefined
  function play() {
    surpriseAt = elapsed + 14 + Math.random() * 12
    if (cursor && root.dataset.touched !== 'true' && Math.random() < 0.5) {
      surprise = cursor.animate(
        [
          { translate: '0 0', scale: 1 },
          { translate: '-5px -6px', scale: 0.9, offset: 0.38 },
          { translate: '1px 1px', scale: 1.025, offset: 0.72 },
          { translate: '0 0', scale: 1 },
        ],
        { duration: 620, easing: 'ease-in-out' },
      )
    } else {
      surprise = petals?.animate(
        [
          { transform: 'rotate(0deg) scale(1)' },
          { transform: 'rotate(-6deg) scale(.94)', offset: 0.2 },
          { transform: 'rotate(70deg) scale(1.05)', offset: 0.72 },
          { transform: 'rotate(65.455deg) scale(1)' },
        ],
        { duration: 1050, easing: 'ease-in-out' },
      )
    }
  }

  let frame = 0
  function tick(now: number) {
    const dt = Math.max(0, Math.min((now - previous) / 1000, 0.033))
    previous = now
    elapsed += dt
    const held = shapes.find(({ api }) => api.phase !== 'idle')
    if (held && surprise?.playState === 'running') surprise.pause()
    else if (!held && surprise?.playState === 'paused') surprise.play()
    else if (!held && elapsed >= surpriseAt) play()

    const pull = (axis: keyof Shift) =>
      held ? 22 * Math.tanh((held.api.position[axis] - held.origin()[axis]) / 180) : 0
    const dx = pull('x')
    const dy = pull('y')
    for (const shape of shapes) {
      const { api, shift } = shape
      if (api.phase !== 'idle' || !shift) continue
      shape.time += dt
      const node = api.element
      const type = node.dataset.shape
      const lift = Math.sin(shape.time * 1.25)
      const target = dy + (type === 'grip' ? -4 * lift : 0)
      shape.vx += ((dx - shift.x) * 190 - shape.vx * 18) * dt
      shape.vy += ((target - shift.y) * 190 - shape.vy * 18) * dt
      shift.x += shape.vx * dt
      shift.y += shape.vy * dt
      let rotation = ''
      if (type === 'grip') {
        rotation = 'rotate(-12deg)'
        node.style.setProperty('--breath', String(0.46 + lift * 0.25))
      } else if (type === 'disc') {
        rotation = `rotate3d(1, .6, 0, ${10 * Math.sin(shape.time)}deg)`
        node.style.setProperty('--shine', `${40 + 30 * Math.sin(shape.time)}%`)
      } else if (petals) {
        petals.style.rotate = `${shape.time * 3.2}deg`
      }
      node.style.transform = `translate(-50%, -50%) translate(${shift.x}px, ${shift.y}px) ${rotation}`
    }
    path?.setAttribute('stroke-dashoffset', String(-elapsed * 8))
    draw()
    frame = requestAnimationFrame(tick)
  }
  root.dataset.floating = ''
  frame = requestAnimationFrame(tick)
  return () => {
    stopTitle?.()
    cancelAnimationFrame(frame)
    surprise?.cancel()
    delete root.dataset.floating
    path?.removeAttribute('stroke-dashoffset')
    if (petals) petals.style.rotate = ''
    for (const { api, shift, off } of shapes) {
      off()
      api.element.style.transform = ''
      api.element.style.removeProperty('--breath')
      api.element.style.removeProperty('--shine')
      if (shift) shift.x = shift.y = 0
    }
    draw()
  }
}
