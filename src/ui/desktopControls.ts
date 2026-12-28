import { motionReduced } from '../app/motion.ts'
import './desktop-controls.css'

export function attachDesktopControls(signal: AbortSignal, home: boolean) {
  if (home) magnet(signal)
  const header = document.querySelector('.main-header')
  if (!header) return
  const update = () => header.toggleAttribute('data-scrolled', window.scrollY > 36)
  update()
  window.addEventListener('scroll', update, { passive: true, signal })
  signal.addEventListener('abort', () => header.removeAttribute('data-scrolled'), { once: true })
}

function magnet(signal: AbortSignal) {
  const link = document.querySelector<HTMLElement>('.hero-actions .primary')
  if (!link) return
  const pointer = matchMedia('(hover: hover) and (pointer: fine) and (forced-colors: none)')
  let frame = 0
  function clear() {
    cancelAnimationFrame(frame)
    frame = 0
    link?.style.removeProperty('--pull-x')
    link?.style.removeProperty('--pull-y')
    link?.style.removeProperty('--light')
  }
  link.addEventListener(
    'pointermove',
    (event) => {
      if (!pointer.matches || motionReduced() || event.pointerType === 'touch') return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const { left, top, width, height } = link.getBoundingClientRect()
        const x = event.clientX - left
        const y = event.clientY - top
        link.style.setProperty('--pull-x', `${(x / width - 0.5) * 6}px`)
        link.style.setProperty('--pull-y', `${(y / height - 0.5) * 4}px`)
        link.style.setProperty('--light', `${x}px ${y}px`)
      })
    },
    { signal },
  )
  link.addEventListener('pointerleave', clear, { signal })
  signal.addEventListener('abort', clear, { once: true })
}
