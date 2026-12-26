import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { parseRoute, type Route, release } from './context.tsx'
import { changePage, motionReduced, revealContent } from './motion.ts'
import { loadRoute } from './views.tsx'

type Offset = { top: number; id: string }
function nearTop(): Offset | undefined {
  const top = (document.querySelector('.main-header')?.clientHeight ?? 0) + 44
  const article = document.querySelectorAll<HTMLElement>(
    '.reading-pane [id], .report-main section[id], .home-demos[id]',
  )
  let last: Offset | undefined
  for (const node of article) {
    const y = node.getBoundingClientRect().top
    if (y > top) break
    last = { top: y, id: node.id }
  }
  return last
}
function focus(id: string, scroll: ScrollBehavior | false = 'instant') {
  const target = document.getElementById(id)
  if (!target) return
  if (!target.hasAttribute('tabindex') && target.tabIndex < 0) {
    target.setAttribute('tabindex', '-1')
    target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
  }
  if (scroll) target.scrollIntoView({ behavior: scroll })
  target.focus({ preventScroll: true })
}

type Navigation = {
  route: Route
  offset?: Offset | undefined
  y?: number | undefined
  focusPage?: boolean
  restore?: boolean
  returnTo?: string | undefined
}
export function useNavigation(initial: Route, close: () => void) {
  const [state, setState] = useState<Navigation>({ route: initial })
  const route = state.route
  const previous = useRef(route)
  const sequence = useRef(0)
  const navigate = useCallback(
    (target: string, replace = false) => {
      const url = new URL(target, location.href)
      const next = parseRoute(url)
      const same = next.page === route.page && next.id === route.id
      const translate = same && next.locale !== route.locale
      const ticket = ++sequence.current
      const commit = () => {
        if (ticket !== sequence.current) return
        const offset = translate ? nearTop() : undefined
        if (offset && next.hash) next.hash = url.hash = `#${offset.id}`
        const y = window.scrollY
        if (replace) history.replaceState({ y }, '', url)
        else if (url.href !== location.href) {
          const returnTo =
            document.activeElement instanceof HTMLAnchorElement
              ? document.activeElement.getAttribute('href')
              : null
          history.replaceState({ y, returnTo }, '', location.href)
          history.pushState(next.hash ? {} : { y: same ? y : 0 }, '', url)
        }
        close()
        setState({ route: next, offset, y: translate ? y : undefined, focusPage: !same })
      }
      if (same && next.locale === route.locale) commit()
      else
        void loadRoute(next)
          .then(() => {
            if (ticket === sequence.current) changePage(route.page, next.page, commit)
          })
          .catch(() => {
            if (ticket === sequence.current) location.assign(url.href)
          })
    },
    [close, route.page, route.id, route.locale],
  )
  useLayoutEffect(() => {
    const from = previous.current
    previous.current = route
    function position() {
      if (route.hash && !document.getElementById(route.hash.slice(1))) {
        focus('missing-section')
        return
      }
      if (state.restore && !route.hash && typeof state.y === 'number') {
        window.scrollTo(0, state.y)
        // A link in a closed drawer or an offscreen field cannot receive the reader back.
        const prior =
          state.returnTo &&
          Array.from(document.links).find((anchor) => {
            if (anchor.getAttribute('href') !== state.returnTo) return false
            const rect = anchor.getBoundingClientRect()
            return rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight
          })
        if (prior) prior.focus({ preventScroll: true })
        else focus(nearTop()?.id ?? 'content', false)
        return
      }
      if (state.offset) {
        const translated = document.getElementById(state.offset.id)
        if (translated) {
          window.scrollBy(0, translated.getBoundingClientRect().top - state.offset.top)
          return
        }
      }
      if (typeof state.y === 'number') window.scrollTo(0, state.y)
      else if (route.hash) {
        const jump = route.page === 'home' && state.focusPage === false && !motionReduced()
        focus(route.hash.slice(1), jump ? 'smooth' : 'instant')
      } else if (state.focusPage) {
        window.scrollTo(0, 0)
        focus('content', false)
      }
    }
    // A nested panel may still own focus. Let React close it or mount the
    // missing-anchor notice before focusing the destination.
    const missingAnchor = route.hash && !document.getElementById(route.hash.slice(1))
    if (!missingAnchor && !document.querySelector('dialog[open]')) {
      position()
      revealContent(from, route)
      return
    }
    const raf = requestAnimationFrame(() => {
      position()
      revealContent(from, route)
    })
    return () => cancelAnimationFrame(raf)
  }, [route, state])
  useEffect(() => {
    const prior = history.scrollRestoration
    history.scrollRestoration = 'manual'
    const pop = () => {
      const ticket = ++sequence.current
      const next = parseRoute(new URL(location.href))
      const y = next.hash ? undefined : history.state?.y
      const returnTo = history.state?.returnTo
      void loadRoute(next)
        .then(() => {
          if (ticket !== sequence.current) return
          changePage(route.page, next.page, () => {
            if (ticket !== sequence.current) return
            close()
            setState({ route: next, restore: true, y, returnTo })
          })
        })
        .catch(() => {
          if (ticket === sequence.current) location.reload()
        })
    }
    const follow = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.shiftKey || e.altKey || e.ctrlKey)
        return
      const anchor = e.target instanceof Element ? e.target.closest('a') : null
      if (!anchor || anchor.target || anchor.hasAttribute('download') || !anchor.href) return
      const url = new URL(anchor.href)
      if (url.origin !== location.origin) return
      if (anchor.classList.contains('skip')) {
        e.preventDefault()
        focus('content')
        return
      }
      if (!url.pathname.startsWith(`/v/${release.version}/`)) return
      e.preventDefault()
      navigate(anchor.href)
    }
    window.addEventListener('popstate', pop)
    document.addEventListener('click', follow)
    return () => {
      history.scrollRestoration = prior
      window.removeEventListener('popstate', pop)
      document.removeEventListener('click', follow)
    }
  }, [close, navigate, route.page])
  return { route, navigate }
}
