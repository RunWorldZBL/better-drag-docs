import '../ui/reading.css'
import { useEffect, useRef } from 'react'
import { useSite } from '../app/context.tsx'
import { Icon } from '../ui/Icon.tsx'
import { catalog, type DemoId, ids } from './catalog.ts'

export const groups = Array.from(new Set(ids.map((id) => catalog[id].group)))
export function ExampleNav({ active }: { active: DemoId }) {
  const { link, t, route } = useSite()
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = nav.current?.querySelector<HTMLElement>(`[data-demo-id="${active}"]`)
    const parent = nav.current?.parentElement
    if (el && parent && parent.scrollHeight > parent.clientHeight)
      parent.scrollTop = Math.max(0, el.offsetTop - parent.clientHeight * 0.4)
  }, [active])
  return (
    <nav className="doc-links" ref={nav}>
      {groups.map((group) => (
        <div key={group}>
          <strong>{t(`group.${group}`)}</strong>
          {ids
            .filter((id) => catalog[id].group === group)
            .map((id) => (
              <a
                key={id}
                data-demo-id={id}
                aria-current={active === id ? 'page' : undefined}
                href={link('lab', id, active === id ? route.query : '')}
              >
                <Icon name={catalog[id].icon} />
                {t(`demo.${id}`)}
              </a>
            ))}
        </div>
      ))}
    </nav>
  )
}
