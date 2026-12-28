function trail(section: HTMLElement, list: HTMLElement, call: Element) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  const path = document.createElementNS(ns, 'path')
  const bounds = section.getBoundingClientRect()
  const previews = list.getBoundingClientRect()
  const target = call.getBoundingClientRect()
  const right = previews.right - bounds.left
  const gutter = right + Math.min(36, (bounds.width - right) * 0.6)
  const start = previews.bottom - bounds.top + 6
  const end = target.bottom - bounds.top + 2
  // Keep the path in the margin until the baseline of the function call.
  path.setAttribute(
    'd',
    `M ${right - 114} ${start}
    C ${right - 114} ${start + 72} ${gutter} ${start + 16} ${gutter} ${start + 142}
    L ${gutter} ${end - 52} Q ${gutter} ${end} ${right - 48} ${end}
    H ${target.left - bounds.left}`,
  )
  path.setAttribute('pathLength', '1')
  path.setAttribute('stroke-dasharray', '1')
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('home-code-trail')
  svg.append(path)
  section.append(svg)
  const trace = path.animate(
    [
      { strokeDashoffset: 1, opacity: 0 },
      { strokeDashoffset: 0.85, opacity: 0.75, offset: 0.14 },
      { strokeDashoffset: 0, opacity: 0.85, offset: 0.58 },
      { strokeDashoffset: 0, opacity: 0 },
    ],
    { duration: 1230, fill: 'forwards' },
  )
  trace.onfinish = trace.oncancel = () => svg.remove()
  return trace
}

export function showCall(
  list: HTMLElement,
  compact: MediaQueryList,
  contrast: MediaQueryList,
  signal: AbortSignal,
) {
  const section = document.querySelector<HTMLElement>('.home-start')
  if (!section) return
  const tokens = Array.from(section.querySelectorAll('code > span'))
  const call = tokens.find(
    (token) => token.textContent === 'drag' && token.matches('.token-function'),
  )
  if (!call) return
  const animations: Animation[] = []
  const stop = () => {
    for (const animation of animations) animation.cancel()
    animations.length = 0
  }
  let played = false
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting || document.hidden || contrast.matches) return stop()
    if (played) return
    played = true
    const small = compact.matches
    if (!small) {
      animations.push(trail(section, list, call))
      // Only change the emphasis of the existing text. The source and selection stay intact.
      let line = 0
      for (const token of tokens) {
        animations.push(
          token.animate([{ opacity: 0.8 }, { opacity: 1 }], {
            duration: 310,
            delay: line * 75,
            fill: 'backwards',
          }),
        )
        line += token.textContent.split('\n').length - 1
      }
    }
    animations.push(
      call.animate(
        [
          { backgroundColor: 'transparent' },
          { backgroundColor: '#3e58bd', color: 'white', offset: 0.2 },
          { backgroundColor: '#3e58bd', color: 'white', offset: 0.54 },
          { backgroundColor: 'transparent' },
        ],
        { delay: small ? 0 : 610, duration: 1090 },
      ),
    )
  })
  observer.observe(call)
  document.addEventListener('visibilitychange', stop, { signal })
  contrast.addEventListener('change', stop, { signal })
  window.addEventListener('resize', stop, { signal })
  section.querySelector('pre')?.addEventListener('scroll', stop, { signal, passive: true })
  signal.addEventListener('abort', () => {
    observer.disconnect()
    stop()
  })
}
