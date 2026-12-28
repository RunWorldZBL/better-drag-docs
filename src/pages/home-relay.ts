import './home-relay.css'

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

function paintShape(c: CanvasRenderingContext2D, name: string, size: number, morph: number) {
  c.save()
  c.scale(size / 100, size / 100)
  c.beginPath()
  const disc = name === 'inertia'
  const flower = name === 'snap'
  const square = name === 'board'
  c.fillStyle = disc ? '#ff672e' : flower ? '#dafa48' : '#405eff'
  if (flower) {
    for (let i = 0; i < 176; i++) {
      const angle = (2 * Math.PI * i) / 176
      const x = Math.cos(angle)
      const y = Math.sin(angle)
      const r = mix(44 + 6 * Math.sin(11 * angle + 0.7), 49 / (x ** 6 + y ** 6) ** (1 / 6), morph)
      c.lineTo(r * x, r * y)
    }
    c.closePath()
  } else c.roundRect(-50, -50, 100, 100, disc ? 50 : 24)
  if (disc || flower) {
    c.moveTo(12 * (1 - morph), 0)
    c.arc(0, 0, 12 * (1 - morph), 0, 2 * Math.PI)
  }
  c.shadowColor = disc ? '#cd461b' : flower ? '#a6be27' : '#2438cc'
  c.shadowOffsetY = size * 0.05
  c.fill('evenodd')
  c.shadowOffsetY = 0
  c.shadowColor = 'transparent'
  if (disc) {
    c.strokeStyle = '#ffffff3b'
    c.lineWidth = 1
    for (let r = 16; r < 50; r += 5) {
      c.beginPath()
      c.arc(0, 0, r, 0, Math.PI * 2)
      c.stroke()
    }
  } else if (!square) {
    c.globalAlpha *= flower ? morph : 1 - morph
    c.fillStyle = flower ? '#333610' : '#fff'
    for (const x of [-10, 10])
      for (const y of [-20, 0, 20]) {
        c.beginPath()
        c.arc(x, y, 6, 0, Math.PI * 2)
        c.fill()
      }
  }
  c.restore()
}

export function relay(
  list: HTMLElement,
  compact: MediaQueryList,
  contrast: MediaQueryList,
  signal: AbortSignal,
) {
  const stage = document.querySelector<HTMLElement>('.hero-stage')
  if (!stage) return
  const canvas = document.createElement('canvas')
  canvas.className = 'home-relay'
  canvas.inert = true
  canvas.hidden = true
  const context = canvas.getContext('2d')
  if (!context) return
  document.body.append(canvas)
  const art = ['grip', 'disc', 'flower', 'grip .grip-dots i:last-child']
  const shapes = Array.from(list.querySelectorAll<HTMLElement>('[data-mini]'), (card, index) => ({
    card,
    source: stage.querySelector(`.${art[index]}`),
    target: card.querySelector('.mini-piece, [data-key="A"] b'),
  }))
  const text = document.querySelectorAll(
    '.hero-copy > *, .hero-readout > *, .hero-more, .home-demos .section-heading :is(h2,a)',
  )
  let y = scrollY,
    last = 0,
    speed = 0,
    frame = 0
  function update(now: number) {
    frame = 0
    if (document.hidden || contrast.matches) {
      canvas.hidden = true
      stage?.style.removeProperty('--relay-drift')
      return
    }
    const height = innerHeight
    const width = innerWidth
    const bounds = list.getBoundingClientRect()
    if (bounds.bottom < 0 || bounds.top > 1.6 * height || scrollY <= 0) {
      canvas.hidden = true
      stage?.style.removeProperty('--relay-drift')
      return
    }
    const local = compact.matches
    const dt = Math.max(0, now - last)
    const spring = dt >= 360 ? 0 : speed * Math.sin(dt * 0.022) * Math.exp(-dt / 95)
    const travel = clamp(scrollY / (height * 0.69))
    if (!local && travel === 1) {
      canvas.hidden = true
      stage?.style.setProperty('--relay-drift', '36px')
      return
    }
    let visible = false
    const ratio = Math.min(devicePixelRatio, 1.5)
    if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio)
    if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio)
    if (!context) return
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.clearRect(0, 0, width, height)
    for (const [index, { source, target, card }] of shapes.entries()) {
      if (!source || !target || card.hasAttribute('data-claimed')) continue
      const end = target.getBoundingClientRect()
      const t = local
        ? clamp((height - end.y + 16) / 160)
        : clamp((travel - 0.03 - index * 0.035) / 0.84)
      if (t === 0 || t === 1) continue
      const start = source.getBoundingClientRect()
      const tx = end.x + end.width / 2
      const ty = end.y + end.height / 2
      const bend = Math.sin(Math.PI * t)
      const x = local
        ? tx
        : mix(start.x + start.width / 2, tx, t) +
          (index === 3 ? -172 : index === 1 ? 44 : -68) * bend
      const y = local
        ? ty - 26 * (1 - t)
        : mix(start.y + start.height / 2, ty, t) +
          (spring - (index === 1 ? 116 : 34) + index * 12) * bend
      const size = mix(local ? 28 : index === 3 ? 32 : Math.min(start.width, 128), end.width, t)
      context.save()
      context.translate(x, y)
      context.rotate((index % 2 ? 0.32 : -0.35) * bend - (index === 0 ? 0.16 : 0))
      context.globalAlpha = clamp(t * 5) * clamp((1 - t) * 6) * 0.94
      paintShape(context, card.dataset.mini ?? '', size, clamp((t - 0.53) * 2.35))
      context.restore()
      visible = true
    }
    canvas.hidden = !visible
    if (visible) {
      for (const item of text) {
        const rect = item.getBoundingClientRect()
        context.clearRect(rect.left - 6, rect.top - 6, rect.width + 12, rect.height + 12)
      }
      if (!local && dt < 360 && speed) frame = requestAnimationFrame(update)
    }
    stage?.style.setProperty('--relay-drift', local ? '0px' : `${travel * 36 + spring * 0.4}px`)
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(update)
  }
  window.addEventListener(
    'scroll',
    () => {
      const delta = scrollY - y
      speed = Math.abs(delta) > innerHeight / 4 ? 0 : Math.max(-14, Math.min(14, delta * 0.8))
      last = performance.now()
      y = scrollY
      request()
    },
    { passive: true, signal },
  )
  for (const media of [compact, contrast]) media.addEventListener('change', request, { signal })
  window.addEventListener('resize', request, { signal })
  document.addEventListener('visibilitychange', request, { signal })
  list.addEventListener('focusin', request, { signal })
  list.addEventListener('pointerdown', request, { signal, capture: true })
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame)
    stage.style.removeProperty('--relay-drift')
    canvas.remove()
  })
  request()
}
