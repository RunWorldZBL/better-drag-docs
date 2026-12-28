import { useEffect, useRef } from 'react'

const grip =
  '[data-shape],.hero-copy h1,.mini-piece,.mini-picture li,.collection-surface [data-handle]'
const playground = '.hero,.mini-picture,.showcase-page,.example-grid,.collection-surface'
const reading = 'p,pre,code,input,textarea,select,dialog,[contenteditable],.hero-readout'

export function GestureRing() {
  const ring = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const node = ring.current
    if (!node) return
    const events = new AbortController()
    const options = { passive: true, capture: true, signal: events.signal }
    function hide() {
      node?.removeAttribute('data-over')
    }
    const track = (event: PointerEvent) => {
      const { clientX: x, clientY: y, target } = event
      if (
        event.pointerType !== 'mouse' ||
        !(target instanceof Element) ||
        !target.closest(playground) ||
        target.closest(reading)
      )
        return hide()
      const state = target.closest(grip) ? (event.buttons ? 'held' : 'grip') : 'space'
      if (node.dataset.over !== state) node.dataset.over = state
      node.style.translate = `${x}px ${y}px`
    }
    window.addEventListener('pointermove', track, options)
    window.addEventListener('pointerdown', track, options)
    window.addEventListener('pointerup', track, options)
    for (const event of ['scroll', 'blur', 'pointercancel', 'keydown'])
      window.addEventListener(event, hide, options)
    document.documentElement.addEventListener('pointerleave', hide, options)
    return () => events.abort()
  }, [])
  return (
    <span className="gesture-ring" aria-hidden="true" ref={ring}>
      <svg viewBox="0 0 40 40" role="presentation">
        <path
          d="M17 5l3-3 3 3M35 17l3 3-3 3M23 35l-3 3-3-3M5 23l-3-3 3-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}
