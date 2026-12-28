import { type DragController, drag } from 'better-drag'
import { useEffect, useRef, useState } from 'react'
import { useSite } from '../app/context.tsx'
import { Grip, Icon } from '../ui/Icon.tsx'

function pattern(node: HTMLCanvasElement) {
  const size = 640
  const ctx = node.getContext('2d')
  if (!ctx) return
  node.width = node.height = size
  ctx.translate(size / 2, size / 2)
  ctx.fillStyle = '#dafa48'
  ctx.beginPath()
  for (let i = 0; i < 960; i++) {
    const a = (i * Math.PI) / 480
    const r = 272 + 42 * Math.sin(11 * a + 0.7)
    ctx.lineTo(r * Math.cos(a), r * Math.sin(a))
  }
  ctx.closePath()
  ctx.moveTo(69, 0)
  ctx.arc(0, 0, 69, 0, Math.PI * 2, true)
  ctx.fill('evenodd')
}
export function HeroArt() {
  const { t, link } = useSite()
  const [painted, setPainted] = useState(false)
  const scene = useRef<HTMLDivElement>(null)
  const output = useRef<HTMLOutputElement>(null)
  const reset = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const root = scene.current
    const button = reset.current
    if (!root || !button) return
    const path = root.querySelector('path')
    const flower = root.querySelector<HTMLCanvasElement>('.flower canvas')
    if (!path || !flower) return
    pattern(flower)
    setPainted(true)
    const nodes = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-shape]'))
    const list: DragController[] = []
    let width = 0
    let height = 0
    let active = 0
    let direction = ''
    const arrows = { left: '←', right: '→', up: '↑', down: '↓', none: '' }
    let top = 4
    const offsets = nodes.map(() => ({ x: 0, y: 0 }))
    const origins = nodes.map(() => ({ x: 0, y: 0, radius: 0 }))
    function draw() {
      const [center, circle, star] = origins.map((origin, index) => {
        const pos = list[index]?.position
        const shift = offsets[index]
        if (!pos || !shift) return undefined
        return { x: origin.x + pos.x + shift.x, y: origin.y + pos.y + shift.y }
      })
      if (!center || !circle || !star) return
      path?.setAttribute(
        'd',
        `M${star.x} ${star.y}
        C${star.x - 0.42 * width} ${star.y - 0.42 * height}
        ${center.x - 0.15 * width} ${center.y - 0.68 * height} ${center.x} ${center.y}
        C${center.x + 0.13 * width} ${center.y + 0.57 * height}
        ${circle.x + 0.27 * width} ${circle.y + 0.43 * height} ${circle.x} ${circle.y}`,
      )
    }
    function report() {
      const pos = list[active]?.position
      if (pos && output.current)
        output.current.value = `${direction ? `${direction}  ` : ''}X ${Math.round(pos.x)}  Y ${Math.round(pos.y)}`
      draw()
    }
    function measure() {
      if (!root) return
      width = root.clientWidth
      height = root.clientHeight
      nodes.forEach((node, index) => {
        origins[index] = { x: node.offsetLeft, y: node.offsetTop, radius: node.offsetWidth / 2 }
      })
      draw()
    }
    for (const [index, node] of nodes.entries()) {
      list.push(
        drag(node, {
          bounds: 'parent',
          onDown: () => {
            active = index
            node.style.zIndex = String(++top)
          },
          onDragStart: () => {
            root.dataset.touched = 'true'
          },
          onChange: (event) => {
            if (event.direction !== 'none') direction = arrows[event.direction]
            active = index
            report()
          },
        }),
      )
    }
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    const desktop = matchMedia('(min-width: 841px) and (hover: hover) and (pointer: fine)')
    const quiet = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)')
    let visible = false
    let stop: (() => void) | undefined
    let generation = 0
    const update = async () => {
      const version = ++generation
      stop?.()
      stop = undefined
      if (
        !visible ||
        document.hidden ||
        quiet.matches ||
        document.documentElement.dataset.reduce === 'true'
      )
        return
      if (!desktop.matches) {
        const drift = nodes[0]?.animate(
          [
            { transform: 'translate(-50%, -50%) rotate(-12deg)' },
            { transform: 'translate(-50%, calc(-50% - 2px)) rotate(-12deg)' },
          ],
          { duration: 3200, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' },
        )
        const off = list[0]?.on('*', () => {
          if (drift) drift.playbackRate = list[0]?.phase === 'idle' ? 1 : 0
        })
        stop = () => {
          off?.()
          drift?.cancel()
        }
        return
      }
      const motion = await import('./stageMotion.ts').catch(() => null)
      if (motion && version === generation)
        stop = motion.animateStage(root, list, offsets, origins, draw)
    }
    const view = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting
      void update()
    })
    view.observe(root)
    const preferences = new MutationObserver(update)
    preferences.observe(document.documentElement, { attributeFilter: ['data-reduce'] })
    desktop.addEventListener('change', update)
    quiet.addEventListener('change', update)
    document.addEventListener('visibilitychange', update)
    const restore = () => {
      for (const api of list) api.reset()
      active = 0
      direction = ''
      root.dataset.touched = 'false'
      nodes.forEach((node) => {
        node.style.zIndex = ''
      })
      report()
    }
    button.addEventListener('click', restore)
    measure()
    return () => {
      observer.disconnect()
      generation++
      stop?.()
      view.disconnect()
      preferences.disconnect()
      desktop.removeEventListener('change', update)
      quiet.removeEventListener('change', update)
      document.removeEventListener('visibilitychange', update)
      button.removeEventListener('click', restore)
      for (const api of list) api.destroy()
    }
  }, [])
  return (
    <>
      <p className="sr" id="drag-help">
        {t('home.keyboard')}
      </p>
      <div className="hero-art">
        <div className="hero-stage" ref={scene}>
          <svg className="hero-links" aria-hidden="true">
            <path stroke="var(--ink)" fill="none" strokeWidth="1.7" strokeDasharray="5 6" />
          </svg>
          <button
            type="button"
            aria-label={`${t('home.drag')} · ${t('home.grip')}`}
            aria-describedby="drag-help"
            className="hero-shape grip"
            data-shape="grip"
          >
            <Grip />
            <span className="hero-cursor" aria-hidden="true">
              <Icon name="cursor-fill" />
              <b>{t('home.drag')}</b>
            </span>
          </button>
          <button
            type="button"
            aria-label={t('home.disc')}
            aria-describedby="drag-help"
            className="hero-shape disc"
            data-shape="disc"
          >
            <span />
          </button>
          <button
            type="button"
            aria-label={t('home.flower')}
            aria-describedby="drag-help"
            className="hero-shape flower"
            data-shape="flower"
            aria-busy={!painted}
          >
            <canvas inert className={painted ? 'load-in' : undefined} />
            {!painted && <span className="skeleton" aria-hidden="true" />}
          </button>
        </div>
      </div>
      <a className="hero-more" href={`${link('home')}#examples`}>
        <Icon name="arrow-down-line" />
        {t('nav.examples')}
      </a>
      <div className="hero-readout">
        <output ref={output} aria-live="off">
          {'X 0  Y 0'}
        </output>
        <button
          type="button"
          ref={reset}
          className="icon-button"
          data-reset="hero"
          aria-label={t('common.reset')}
          title={t('common.reset')}
        >
          <Icon name="restart-line" />
        </button>
      </div>
    </>
  )
}
