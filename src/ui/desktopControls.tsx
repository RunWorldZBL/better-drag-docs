import { useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { useSite } from '../app/context.tsx'
import { motionReduced, stopPageMotion } from '../app/motion.ts'
import './desktop-controls.css'

// The marker lives on the new link, so the departing page snapshot cannot cover it.
function moveMarker(previous: Element | null) {
  const current = document.querySelector('.main-header nav [aria-current]')
  const mark = current?.querySelector<HTMLElement>('.nav-mark')
  if (previous && current && previous !== current && mark) {
    const start = previous.getBoundingClientRect()
    const end = current.getBoundingClientRect()
    if (start.width && end.width) {
      const dx = start.left - end.left + (start.width - end.width) / 2
      const width = Math.max(start.width, end.width) + Math.min(42, Math.abs(dx) * 0.3)
      mark.style.setProperty(
        '--mark-from',
        `translateX(${dx}px) scaleX(${start.width / end.width})`,
      )
      mark.style.setProperty(
        '--mark-between',
        `translateX(${dx * 0.5}px) scaleX(${width / end.width})`,
      )
    }
  }
  return current
}

function attachDesktopControls(signal: AbortSignal, home: boolean) {
  if (home) magnet(signal)
  feedback(signal)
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

export function DesktopControls() {
  const { dark, t, updatePrefs, route, reduced } = useSite()
  const last = useRef<Element | null>(null)
  useLayoutEffect(() => {
    last.current = moveMarker(last.current)
    if (reduced) return
    const controller = new AbortController()
    attachDesktopControls(controller.signal, route.page === 'home')
    return () => controller.abort()
  }, [route.page, reduced])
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
  matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').addEventListener(
    'change',
    interrupt,
    { signal: controller.signal },
  )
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

function feedback(signal: AbortSignal) {
  const colors = matchMedia('(forced-colors: active)')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const playing = new Set<Animation>()
  function stop() {
    for (const effect of playing) effect.cancel()
    playing.clear()
  }
  for (const media of [still, colors]) media.addEventListener('change', stop, { signal })
  signal.addEventListener('abort', stop, { once: true })
  function play(node: Element, frames: Keyframe[], duration: number) {
    if (motionReduced() || colors.matches || node.getAnimations().some((a) => playing.has(a)))
      return
    const effect = node.animate(frames, { duration, easing: 'cubic-bezier(.22,.8,.22,1)' })
    playing.add(effect)
    const clear = () => playing.delete(effect)
    void effect.finished.then(clear, clear)
  }
  document.addEventListener(
    'click',
    ({ target }) => {
      if (!(target instanceof Element)) return
      const icon = target.closest('button')?.querySelector('.ri-restart-line')
      if (icon) play(icon, [{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], 420)
    },
    { signal, capture: true },
  )
  // Capture the old readout before React applies the slider's new value.
  document.addEventListener(
    'input',
    ({ target }) => {
      if (!(target instanceof HTMLInputElement) || target.type !== 'range') return
      const number = target
        .closest('.range-control')
        ?.querySelector<HTMLInputElement>('input[type=number]')
      if (number)
        play(
          number,
          [
            { translate: target.valueAsNumber > number.valueAsNumber ? '0 4px' : '0 -4px' },
            { translate: '0 0' },
          ],
          170,
        )
    },
    { signal, capture: true },
  )
}
