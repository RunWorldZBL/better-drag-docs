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
    const canvas = root.querySelector<HTMLCanvasElement>('.hero-links')
    const flower = root.querySelector<HTMLCanvasElement>('.flower canvas')
    if (!canvas || !flower) return
    pattern(flower)
    setPainted(true)
    const context = canvas.getContext('2d')
    if (!context) return
    const nodes = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-shape]'))
    const list: DragController[] = []
    let width = 0
    let height = 0
    let active = 0
    let direction = ''
    const arrows = { left: '←', right: '→', up: '↑', down: '↓', none: '' }
    let top = 4
    let origins: { x: number; y: number }[] = []
    function draw() {
      if (!context || origins.length < 3) return
      const [center, circle, star] = origins.map((origin, index) => {
        const pos = list[index]?.position ?? { x: 0, y: 0 }
        return { x: origin.x + pos.x, y: origin.y + pos.y }
      })
      if (!center || !circle || !star) return
      context.clearRect(0, 0, width, height)
      context.lineWidth = 1.7
      context.strokeStyle = getComputedStyle(root as HTMLElement).color
      context.setLineDash([5, 6])
      context.beginPath()
      context.moveTo(star.x, star.y)
      context.bezierCurveTo(
        star.x - 0.42 * width,
        star.y - 0.42 * height,
        center.x - 0.15 * width,
        center.y - 0.68 * height,
        center.x,
        center.y,
      )
      context.bezierCurveTo(
        center.x + 0.13 * width,
        center.y + 0.57 * height,
        circle.x + 0.27 * width,
        circle.y + 0.43 * height,
        circle.x,
        circle.y,
      )
      context.stroke()
      const pos = list[active]?.position
      if (pos && output.current)
        output.current.value = `${direction ? `${direction}  ` : ''}X ${Math.round(pos.x)}  Y ${Math.round(pos.y)}`
    }
    function measure() {
      if (!canvas || !root || !context) return
      width = root.clientWidth
      height = root.clientHeight
      const d = Math.min(window.devicePixelRatio, 3)
      canvas.width = Math.round(width * d)
      canvas.height = Math.round(height * d)
      context.setTransform(d, 0, 0, d, 0, 0)
      origins = nodes.map((node) => ({ x: node.offsetLeft, y: node.offsetTop }))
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
            draw()
          },
        }),
      )
    }
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    const colors = new MutationObserver(draw)
    colors.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-mode', 'style'],
    })
    const restore = () => {
      for (const api of list) api.reset()
      active = 0
      direction = ''
      root.dataset.touched = 'false'
      nodes.forEach((node) => {
        node.style.zIndex = ''
      })
      draw()
    }
    button.addEventListener('click', restore)
    measure()
    return () => {
      observer.disconnect()
      colors.disconnect()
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
          <canvas className="hero-links" inert />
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
