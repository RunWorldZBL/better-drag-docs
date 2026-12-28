import { flushSync } from 'react-dom'
import { useSite } from '../app/context.tsx'
import { motionReduced, stopPageMotion } from '../app/motion.ts'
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

export function ThemeShortcut() {
  const { dark, t, updatePrefs } = useSite()
  const theme = dark ? 'light' : 'dark'
  const label = `${t('settings.theme')} · ${t('settings.' + theme)}`
  return (
    <button
      className="icon-button"
      type="button"
      data-action="theme"
      aria-label={label}
      title={label}
      onClick={(event) => {
        const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
        revealTheme(left + width / 2, top + height / 2, () => updatePrefs({ theme }))
      }}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {dark ? (
          <path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
          </>
        )}
      </svg>
    </button>
  )
}

function revealTheme(x: number, y: number, commit: () => void) {
  stopPageMotion()
  if (
    !document.startViewTransition ||
    motionReduced() ||
    matchMedia('(forced-colors:active)').matches
  )
    return commit()
  const root = document.documentElement
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  root.style.setProperty('--theme-center', `${x}px ${y}px`)
  root.style.setProperty('--theme-radius', `${radius}px`)
  root.toggleAttribute('data-theme-motion', true)
  const transition = document.startViewTransition(() => flushSync(commit))
  const controller = new AbortController()
  const clear = () => {
    if (controller.signal.aborted) return
    controller.abort()
    root.removeAttribute('data-theme-motion')
    root.style.removeProperty('--theme-center')
    root.style.removeProperty('--theme-radius')
  }
  const interrupt = () => {
    transition.skipTransition()
    clear()
  }
  for (const event of ['wheel', 'pointerdown', 'keydown', 'resize']) {
    window.addEventListener(event, interrupt, {
      capture: true,
      passive: true,
      signal: controller.signal,
    })
  }
  void transition.ready.catch(() => {
    /* An intervening gesture can skip the snapshot. */
  })
  void transition.finished.then(clear, clear)
}
