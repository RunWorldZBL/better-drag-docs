import { flushSync } from 'react-dom'
import type { Route } from './context.tsx'

let interrupt: (() => void) | undefined

export function stopPageMotion() {
  interrupt?.()
}

export function motionReduced() {
  return (
    document.documentElement.dataset.reduce === 'true' ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

// A second gesture always acts on the live page, even mid-transition.
function untilInput(cancel: () => void, finished: Promise<unknown>) {
  const listeners = new AbortController()
  function clear() {
    listeners.abort()
    if (interrupt === stop) {
      interrupt = undefined
      delete document.documentElement.dataset.pageMotion
    }
  }
  function stop() {
    cancel()
    clear()
  }
  interrupt = stop
  for (const event of ['pointerdown', 'wheel', 'keydown']) {
    window.addEventListener(event, stop, { capture: true, passive: true, signal: listeners.signal })
  }
  void finished.then(clear, clear)
}

export function changePage(from: Route, to: Route, commit: () => void) {
  stopPageMotion()
  const preview = document.querySelector('.route-preview')
  if (
    (from.page === to.page && (!preview || from.id === to.id)) ||
    motionReduced() ||
    !canReveal()
  ) {
    commit()
    return
  }
  // Only snapshot the departing page. Capturing the destination would hide its
  // live hit targets from a second pointer press until the transition finished.
  let skipped = false
  const transition = document.startViewTransition(() => {
    if (!skipped) document.documentElement.dataset.pageMotion = preview ? 'loaded' : 'reveal'
    flushSync(commit)
  })
  // A second navigation can skip the snapshot before the browser paints it.
  // In that case ready rejects even though the live page still commits.
  void transition.ready.catch(() => {
    /* finished owns cleanup for both skipped and completed transitions. */
  })
  untilInput(() => {
    skipped = true
    transition.skipTransition()
  }, transition.finished)
}

function canReveal() {
  return (
    typeof document.startViewTransition === 'function' &&
    CSS.supports('mask-image', 'linear-gradient(black, transparent)')
  )
}

export function revealContent(from: Route, to: Route) {
  if (motionReduced() || document.documentElement.dataset.pageMotion) return
  const differentPage = from.page !== to.page
  if (differentPage && canReveal()) return
  if (to.hash || from.locale !== to.locale || (!differentPage && from.id === to.id)) return
  const target = document.querySelector(differentPage ? '#content' : '.reading-pane, .lab-main')
  if (!target?.animate) return
  const animation = target.animate([{ translate: '0 12px' }, { translate: '0 0' }], {
    duration: 260,
    easing: 'cubic-bezier(.2,.75,.25,1)',
  })
  untilInput(() => animation.cancel(), animation.finished)
}
