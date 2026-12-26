import { sortable, transfer } from 'better-drag/dnd'
import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { useSite } from '../app/context.tsx'
import { itemKey, type SearchItem } from '../app/search-query.ts'
import { Icon } from './Icon.tsx'
import './saved-sort.css'

export default function SearchQuickList({
  index,
  keys,
  saved = false,
}: {
  index: SearchItem[]
  keys: string[]
  saved?: boolean
}) {
  const { link, t, savePages, toggleSaved, clearRecent, reduced } = useSite()
  const list = useRef<HTMLOListElement>(null)
  const items = keys
    .map((key) => index.find((item) => itemKey(item) === key && !item.anchor))
    .filter((item): item is SearchItem => !!item)
  const reorder = (indices: readonly number[], index: number) => {
    const visible = items.map(itemKey)
    const moved = transfer(visible, indices, visible, index).target
    const known = new Set(visible)
    let cursor = 0
    savePages(keys.map((key) => (known.has(key) ? (moved[cursor++] ?? key) : key)))
  }
  const state = useRef(reorder)
  useEffect(() => {
    state.current = reorder
  })
  useEffect(() => {
    const el = list.current
    if (!saved || !el) return
    let rows: HTMLElement[] = []
    let slots: number[] = []
    let origin = 0
    let grip = 0
    let height = 0
    const stop = () => {
      for (const animation of el.getAnimations({ subtree: true })) animation.cancel()
    }
    const finish = (commit?: () => void) => {
      const positions = reduced ? [] : rows.map((row) => row.getBoundingClientRect().top)
      el.removeAttribute('data-sorting')
      el.style.removeProperty('--saved-slot')
      el.style.removeProperty('--saved-height')
      for (const row of rows) {
        row.style.removeProperty('translate')
        row.removeAttribute('data-lifted')
      }
      // Measure the keyed rows after React has applied the controlled order.
      if (commit) flushSync(commit)
      positions.forEach((top, index) => {
        const row = rows[index]
        if (!row) return
        const dy = top - row.getBoundingClientRect().top
        if (dy)
          row.animate([{ translate: `0 ${dy}px` }, { translate: '0 0' }], {
            duration: 190,
            easing: 'cubic-bezier(.2,.8,.2,1)',
          })
      })
      rows = []
    }
    const sort = sortable(el, {
      handle: '.drag-saved',
      mode: 'controlled',
      // Body overlays sit behind modal dialogs. Move the whole row in the dialog instead.
      preview: false,
      placeholder: false,
      onStart({ item, start }) {
        stop()
        rows = Array.from(el.querySelectorAll('li'))
        origin = rows.indexOf(item)
        // A long title wraps on a phone. Keep the original boundaries independent of transforms.
        const bounds = el.getBoundingClientRect()
        slots = rows.map((row) => row.getBoundingClientRect().top - bounds.top)
        slots.push(bounds.height)
        const rect = item.getBoundingClientRect()
        grip = start.y - rect.top
        height = rect.height
        el.dataset.sorting = reduced ? 'reduced' : 'active'
        el.style.setProperty('--saved-height', `${height}px`)
        item.setAttribute('data-lifted', '')
      },
      insert({ y }) {
        const top = y - el.getBoundingClientRect().top - grip
        // Compare with the midpoint of each neighbour after removing the lifted row.
        const gap = rows.findIndex((_, i) => {
          const middle = ((slots[i] ?? 0) + (slots[i + 1] ?? 0)) / 2
          return i !== origin && top < middle - (i > origin ? height : 0)
        })
        return gap < 0 ? rows.length : gap
      },
      onMove({ item, input, point }, drop) {
        const gap = drop?.index ?? origin
        const slot = (slots[gap] ?? 0) - (gap > origin ? height : 0)
        const bounds = el.getBoundingClientRect()
        const top = Math.max(0, Math.min(bounds.height - height, point.y - bounds.top - grip))
        el.style.setProperty('--saved-slot', `${slot}px`)
        rows.forEach((row, i) => {
          let offset = 0
          if (row === item) offset = (input === 'keyboard' ? slot : top) - (slots[i] ?? 0)
          else if (i >= gap && i < origin) offset = height
          else if (i > origin && i < gap) offset = -height
          row.style.translate = `0 ${offset}px`
        })
      },
      onDrop: ({ indices, index }) => finish(() => state.current(indices, index)),
      onCancel: () => finish(),
    })
    return () => {
      sort.destroy()
      stop()
    }
  }, [saved, reduced])
  return (
    <section className="quick-list">
      <div>
        <h3>{t(saved ? 'settings.saved' : 'settings.recent')}</h3>
        {!saved && items.length ? (
          <button type="button" onClick={clearRecent}>
            {t('settings.erase')}
          </button>
        ) : null}
      </div>
      <ol ref={list} data-saved={saved ? 'true' : undefined}>
        {items.map((item, i) => (
          <li key={itemKey(item)} data-page={itemKey(item)}>
            {saved ? (
              <button
                type="button"
                className="drag-saved"
                aria-label={`${t('tools.move')} ${item.label}`}
              >
                <Icon name="draggable" />
              </button>
            ) : (
              <Icon name="history-line" />
            )}
            <a href={link(item.page, item.id)}>
              <span>{item.label}</span>
              <small>{t(`nav.${item.page}`)}</small>
            </a>
            {saved ? (
              <div className="reorder">
                <button
                  type="button"
                  aria-label={t('settings.moveUp')}
                  disabled={!i}
                  onClick={() => reorder([i], i - 1)}
                >
                  <Icon name="arrow-up-line" />
                </button>
                <button
                  type="button"
                  aria-label={t('settings.moveDown')}
                  disabled={i === items.length - 1}
                  onClick={() => reorder([i], i + 2)}
                >
                  <Icon name="arrow-down-line" />
                </button>
                <button
                  type="button"
                  aria-label={t('common.remove')}
                  onClick={() => toggleSaved(itemKey(item))}
                >
                  <Icon name="close-line" />
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ol>
      {saved && !items.length ? <p className="quiet">{t('search.noSaved')}</p> : null}
    </section>
  )
}
