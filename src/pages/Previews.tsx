import { type DragController, drag } from 'better-drag'
import { type DragInfo, sortable, transfer } from 'better-drag/dnd'
import { useEffect, useRef } from 'react'
import { useSite } from '../app/context.tsx'
import { decode } from '../examples/catalog.ts'

import { configuration, fitGrid } from '../examples/motion/index.ts'
import { Grip, Icon } from '../ui/Icon.tsx'

function sortPreview(list: HTMLOListElement, reduced: boolean) {
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))
  let cards: HTMLElement[] = []
  let pitch = 0
  let origin = 0
  let startY = 0
  let startX = 0
  let gap = -1
  let bounds: DOMRect
  let source: DOMRect
  let positions: DOMRect[] = []
  const capture = () => {
    positions = cards.map((card) => card.getBoundingClientRect())
  }
  function stopMotion() {
    for (const animation of list.getAnimations({ subtree: true })) animation.cancel()
  }
  function settle({ item }: DragInfo, animate = !reduced) {
    list.removeAttribute('data-sorting')
    list.style.removeProperty('--slot')
    item.removeAttribute('data-lifted')
    for (const card of cards) card.style.removeProperty('translate')
    if (!animate) return
    // Continue from the visible positions even if a neighbour was still sliding at release.
    cards.forEach((card, index) => {
      const previous = positions[index]
      if (!previous) return
      const rect = card.getBoundingClientRect()
      const x = previous.x - rect.x
      const y = previous.y - rect.y
      if (x || y)
        card.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], {
          duration: 190,
          easing: 'cubic-bezier(.2,.8,.2,1)',
        })
    })
  }
  const binding = sortable(list, {
    preview: false,
    placeholder: false,
    autoScroll: false,
    onStart({ item, start, input }) {
      cards = Array.from(list.querySelectorAll('li'))
      const visible = item.getBoundingClientRect()
      stopMotion()
      bounds = (list.parentElement ?? list).getBoundingClientRect()
      source = item.getBoundingClientRect()
      origin = cards.indexOf(item)
      // Use the on-screen grab point even mid-demo or mid-settle. Keep
      // insertion indices anchored to the unanimated list slots.
      startX = start.x - (visible.left - source.left)
      startY = start.y - (visible.top - source.top)
      pitch = source.height + Number.parseFloat(getComputedStyle(list).rowGap)
      gap = -1
      item.toggleAttribute('data-lifted', true)
      list.dataset.sorting = reduced ? 'reduced' : input === 'keyboard' ? 'keyboard' : 'pointer'
    },
    // Include the gutters without turning them into drag handles that block page scrolling.
    collision({ point: { x, y } }) {
      return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom
        ? 1
        : null
    },
    // Compare against fixed slots, so sliding neighbours cannot move the hit thresholds.
    insert(point) {
      const next = clamp(origin + Math.round((point.y - startY) / pitch), 0, cards.length - 1)
      return next > origin ? next + 1 : next
    },
    onMove({ item, indices, input, point }, drop) {
      const next = drop?.index ?? origin
      if (next !== gap) {
        gap = next
        const order = transfer(cards, indices, cards, gap).target
        list.style.setProperty('--slot', `${order.indexOf(item) * pitch}px`)
        cards.forEach((card, index) => {
          if (card !== item || input === 'keyboard') {
            card.style.translate = `0 ${(order.indexOf(card) - index) * pitch}px`
          }
        })
      }
      if (input !== 'keyboard') {
        const x = clamp(point.x - startX, bounds.left - source.left, bounds.right - source.right)
        const y = clamp(point.y - startY, bounds.top - source.top, bounds.bottom - source.bottom)
        item.style.translate = `${x}px ${y}px`
      }
    },
    onDrop: capture,
    onEnd: settle,
    onCancel(info) {
      const animate = !reduced && info.reason !== 'destroy'
      if (animate) capture()
      settle(info, animate)
    },
  })
  return () => {
    binding.destroy()
    stopMotion()
  }
}

const controllers = new WeakMap<Element, DragController>()
function claim({ currentTarget }: { currentTarget: HTMLElement }) {
  currentTarget.dataset.claimed = ''
}

function Preview({ id }: { id: 'inertia' | 'free' | 'snap' | 'board' }) {
  const { link, t, reduced } = useSite()
  const button = useRef<HTMLButtonElement>(null)
  const rows = useRef<HTMLOListElement>(null)
  const position = useRef({ x: 0, y: 0 })
  useEffect(() => {
    if (id === 'board') {
      if (!rows.current) return
      return sortPreview(rows.current, reduced)
    }
    if (!button.current) return
    const settings = decode(id, '')
    const releaseGrid = settings.snap ? fitGrid(button.current, Number(settings.grid)) : undefined
    const controller = drag(button.current, {
      ...configuration(settings),
      reducedMotion: reduced,
    })
    if (position.current.x || position.current.y) controller.moveTo(position.current)
    controllers.set(button.current, controller)
    return () => {
      position.current = controller.position
      controllers.delete(controller.element)
      controller.destroy()
      releaseGrid?.()
    }
  }, [id, reduced])
  return (
    <article
      className="mini-demo"
      data-mini={id}
      onPointerDownCapture={claim}
      onFocusCapture={claim}
    >
      <div className="mini-picture">
        {id === 'board' ? (
          <ol ref={rows} aria-label={t('demo.board')}>
            {['A', 'B', 'C'].map((key, index) => (
              <li key={key} data-key={key}>
                <Icon name="draggable" />
                <b>{key}</b>
                <span style={{ width: `${46 - index * 7}%` }} />
              </li>
            ))}
          </ol>
        ) : (
          <div className="motion-track">
            <button ref={button} type="button" aria-label={t(`demo.${id}`)} className="mini-piece">
              {id === 'inertia' ? (
                <span />
              ) : id === 'snap' ? (
                <Grip />
              ) : (
                <Icon name="drag-move-2-line" />
              )}
            </button>
          </div>
        )}
      </div>
      <a className="mini-link" href={link('lab', id)}>
        <span>{t(`demo.${id}`)}</span>
        <Icon name="arrow-right-up-line" />
      </a>
    </article>
  )
}
export function Previews() {
  const list = useRef<HTMLDivElement>(null)
  const { reduced } = useSite()
  useEffect(() => {
    const root = list.current
    if (!root || reduced) return
    const abort = new AbortController()
    const { signal } = abort
    const load = () => {
      void import('./home-motion.ts')
        .then(({ start }) => {
          if (!signal.aborted) start(root, controllers, signal)
        })
        .catch(() => {}) // Interaction still works if decorative assets are unavailable.
    }
    if (scrollY) load()
    else window.addEventListener('scroll', load, { once: true, passive: true, signal })
    return () => abort.abort()
  }, [reduced])
  return (
    <div className="mini-list" ref={list}>
      <Preview id="free" />
      <Preview id="inertia" />
      <Preview id="snap" />
      <Preview id="board" />
    </div>
  )
}
