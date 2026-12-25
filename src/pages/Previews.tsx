import { drag } from 'better-drag'
import { sortable } from 'better-drag/dnd'
import { useEffect, useRef } from 'react'
import { useSite } from '../app/context.tsx'
import { decode } from '../examples/catalog.ts'

import { configuration } from '../examples/motion/index.ts'
import { Grip, Icon } from '../ui/Icon.tsx'

function Preview({ id }: { id: 'inertia' | 'free' | 'snap' | 'board' }) {
  const { link, t, reduced } = useSite()
  const button = useRef<HTMLButtonElement>(null)
  const rows = useRef<HTMLOListElement>(null)
  useEffect(() => {
    if (id === 'board') {
      if (!rows.current) return
      const list = sortable(rows.current)
      return () => list.destroy()
    }
    if (!button.current) return
    const controller = drag(button.current, {
      ...configuration(decode(id, '')),
      reducedMotion: reduced,
    })
    return () => controller.destroy()
  }, [id, reduced])
  return (
    <article className="mini-demo" data-mini={id}>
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
          <button ref={button} type="button" aria-label={t(`demo.${id}`)} className="mini-piece">
            {id === 'inertia' ? (
              <span />
            ) : id === 'snap' ? (
              <Grip />
            ) : (
              <Icon name="drag-move-2-line" />
            )}
          </button>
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
  return (
    <div className="mini-list">
      <Preview id="free" />
      <Preview id="inertia" />
      <Preview id="snap" />
      <Preview id="board" />
    </div>
  )
}
