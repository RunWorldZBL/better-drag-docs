import { useEffect, useRef } from 'react'
import { useSite } from '../app/context.tsx'
import { GestureRing } from './GestureRing.tsx'
import './atmosphere.css'

// Leave open space for the introduction and for the real gesture targets.
const motifs = [
  [10, 20, 16, 'spark', 'orange'],
  [28, 15, 24, 'arc', 'blue'],
  [43, 25, 25, 'grip', 'blue'],
  [63, 15, 17, 'cross', 'green'],
  [91, 17, 12, 'ring', 'blue'],
  [97, 52, 18, 'star', 'orange'],
  [89, 83, 34, 'arc', 'blue'],
  [71, 89, 14, 'spark', 'orange'],
  [48, 78, 15, 'ring', 'orange'],
  [33, 89, 21, 'target', 'blue'],
  [13, 81, 22, 'star', 'green'],
  [2.3, 62, 12, 'cross', 'blue'],
  [52, 37, 10, 'cross', 'orange'],
  [56, 86, 8, 'ring', 'blue'],
] as const

function Motif({ kind }: { kind: (typeof motifs)[number][3] }) {
  switch (kind) {
    case 'grip':
      return (
        <>
          <rect x="3" y="3" width="26" height="26" rx="7" />
          <path
            stroke="var(--paper)"
            strokeWidth="3"
            strokeLinecap="round"
            d="M13 10h.1M19 10h.1M13 16h.1M19 16h.1M13 22h.1M19 22h.1"
          />
        </>
      )
    case 'target':
      return (
        <path d="M6 2h5v3H6v6H3V5Q3 2 6 2M26 2h-5v3h5v6h3V5Q29 2 26 2M6 30h5v-3H6v-6H3v6Q3 30 6 30M26 30h-5v-3h5v-6h3v6Q29 30 26 30M13 13h6v6h-6z" />
      )
    case 'spark':
      return (
        <path d="M16 0C18 12 20 14 32 16C20 18 18 20 16 32C14 20 12 18 0 16C12 14 14 12 16 0Z" />
      )
    case 'star':
      return <path d="M16 3v26M3 16h26M7 7l18 18M7 25L25 7" stroke="currentColor" strokeWidth="5" />
    case 'cross':
      return <path d="M16 1v30M1 16h30" stroke="currentColor" strokeWidth="4" />
    case 'ring':
      return <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="4" />
    case 'arc':
      return (
        <>
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeDasharray="3 3"
            d="M1 26Q4 4 28 6"
          />
          <circle cx="28" cy="6" r="3.5" />
        </>
      )
  }
}

function respond(field: HTMLElement, gallery: boolean) {
  const shapes = Array.from(field.querySelectorAll<HTMLElement>('.motif'))
  let frame = 0
  let dragging = false
  let cursor: PointerEvent | undefined
  function update() {
    frame = 0
    const point = cursor
    if (!point) return
    const { clientX: x, clientY: y } = point
    const width = window.innerWidth
    const height = window.innerHeight
    const reach = dragging ? 360 : 180
    for (const [i, node] of shapes.entries()) {
      const seed = motifs[i]
      if (!seed) continue
      const dx = (width * (seed[0] + (gallery ? (i % 2 ? 4 : -5) : 0))) / 100 - x
      const dy = (height * (seed[1] + (gallery ? (i % 2 ? -5 : 6) : 0))) / 100 - y
      const distance = Math.hypot(dx, dy)
      const force = Math.max(0, 1 - distance / reach) ** 2
      const strength = (force * (dragging ? 99 : 43)) / Math.max(12, distance)
      const depth = 9 + (i % 4) * 6
      const tx = dx * strength + (x / width - 0.5) * depth
      const ty = dy * strength + (y / height - 0.5) * depth
      node.style.transform = `translate3d(${tx}px,${ty}px,0) rotate(${force * (dragging ? 130 : 54)}deg)`
    }
  }
  function reset() {
    dragging = false
    cursor = undefined
    for (const node of shapes) node.style.removeProperty('transform')
  }
  function move(e: PointerEvent) {
    if (e.pointerType !== 'mouse') return
    cursor = e
    if (!frame) frame = requestAnimationFrame(update)
  }
  const hero = document.querySelector('.hero')
  const visible = new IntersectionObserver(
    ([entry]) => {
      field.toggleAttribute('data-below', (entry?.intersectionRatio ?? 0) < 0.8)
    },
    { threshold: 0.8 },
  )
  if (hero) visible.observe(hero)
  const events = new AbortController()
  const options = { passive: true, capture: true, signal: events.signal }
  window.addEventListener(
    'pointerdown',
    (e) => {
      dragging =
        e.target instanceof Element &&
        !!e.target.closest('[data-shape], .mini-picture, .hero-copy h1')
      move(e)
    },
    options,
  )
  window.addEventListener('pointermove', move, options)
  window.addEventListener(
    'pointerup',
    (e) => {
      dragging = false
      move(e)
    },
    options,
  )
  window.addEventListener('pointercancel', reset, options)
  document.documentElement.addEventListener('pointerleave', reset, options)
  window.addEventListener('blur', reset, options)
  return () => {
    visible.disconnect()
    field.removeAttribute('data-below')
    events.abort()
    cancelAnimationFrame(frame)
    reset()
  }
}

export default function Atmosphere() {
  const { route } = useSite()
  const field = useRef<HTMLDivElement>(null)
  const mode =
    route.page === 'home'
      ? 'home'
      : ['showcase', 'examples', 'recipes'].includes(route.page)
        ? 'gallery'
        : 'quiet'
  useEffect(() => {
    if (field.current && mode !== 'quiet') return respond(field.current, mode === 'gallery')
  }, [mode])
  useEffect(() => {
    const logo = document.querySelector('.footer-intro .brand-square')
    if (!logo || mode !== 'home') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          logo.setAttribute('data-gather', '')
          observer.disconnect()
        }
      },
      { threshold: 0.9 },
    )
    observer.observe(logo)
    return () => {
      observer.disconnect()
      logo.removeAttribute('data-gather')
    }
  }, [mode])
  return (
    <>
      {mode !== 'quiet' && <GestureRing key={route.page} />}
      <div className="atmosphere" data-scene={mode} aria-hidden="true" inert ref={field}>
        {motifs.map(([x, y, size, kind, color], i) => (
          <span
            className={`motif motif-${color}`}
            key={kind + x}
            style={{ left: `${x}%`, top: `${y}%`, width: size, height: size }}
          >
            <svg
              viewBox="0 0 32 32"
              role="presentation"
              style={{
                animationDuration: `${6 + (i % 7)}s`,
                animationDelay: `${-i * 1.7}s`,
                rotate: `${i % 2 ? 16 : -18}deg`,
              }}
            >
              <Motif kind={kind} />
            </svg>
          </span>
        ))}
      </div>
    </>
  )
}
