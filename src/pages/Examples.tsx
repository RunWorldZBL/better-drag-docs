import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSite } from '../app/context.tsx'
import { catalog, type DemoId, decode, type Group, ids } from '../examples/catalog.ts'
import { Runtime } from '../examples/Runtime.tsx'
import { Icon } from '../ui/Icon.tsx'
import './examples.css'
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
function Thumbnail({ id }: { id: DemoId }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const options = useMemo(() => decode(id, ''), [id])
  useLayoutEffect(() => {
    const host = ref.current
    if (!host) return
    // Populate visible cards before paint. The observer handles subsequent scrolling.
    const rect = host.getBoundingClientRect()
    if (rect.bottom > 0 && rect.top < window.innerHeight) setVisible(true)
    const observer = new IntersectionObserver(
      (entries) => setVisible(!!entries[0]?.isIntersecting),
      { rootMargin: '120px 0px' },
    )
    observer.observe(host)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className="example-art" inert aria-hidden="true">
      <div>{visible ? <Runtime id={id} settings={options} /> : null}</div>
    </div>
  )
}
export function ExamplesPage() {
  const { route, t, link, navigate } = useSite()
  const params = new URLSearchParams(route.query)
  const filter = params.get('filter') ?? ''
  const query = params.get('q') ?? ''
  function update(next: string, q: string) {
    const values = new URLSearchParams()
    if (next) values.set('filter', next)
    if (q) values.set('q', q)
    navigate(link('examples', '', values.size ? `?${values.toString()}` : ''), true)
  }
  const display = ids.filter(
    (id) =>
      (!filter || filter === catalog[id].group) &&
      [t(`demo.${id}`), t(`hint.${id}`), id, catalog[id].entry]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  return (
    <div className="examples-page">
      <div className="gallery-heading">
        <div>
          <h1>{t('examples.title')}</h1>
          <p>{t('examples.lead')}</p>
        </div>
        <label className="search-box">
          <Icon name="search-line" />
          <input
            type="search"
            value={query}
            maxLength={90}
            placeholder={t('examples.search')}
            aria-label={t('examples.search')}
            onChange={(event) => update(filter, event.currentTarget.value)}
          />
        </label>
      </div>
      <div className="filters">
        {(['', ...groups] as (Group | '')[]).map((group) => (
          <button
            key={group}
            type="button"
            aria-pressed={filter === group}
            onClick={() => update(group, query)}
          >
            {t(group ? `group.${group}` : 'common.all')}{' '}
            <span>
              {group ? ids.filter((id) => catalog[id].group === group).length : ids.length}
            </span>
          </button>
        ))}
      </div>
      {display.length ? (
        <div className="example-grid">
          {display.map((id) => (
            <a key={id} data-example-link={id} href={link('lab', id)}>
              <Thumbnail id={id} />
              <div className="example-info">
                <div>
                  <h2>{t(`demo.${id}`)}</h2>
                  <Icon name="arrow-right-up-line" />
                </div>
                <p>{t(`hint.${id}`)}</p>
              </div>
            </a>
          ))}
        </div>
      ) : (
        <div className="empty-block">
          <span>{t('common.empty')}</span>
          <button className="button small" type="button" onClick={() => update('', '')}>
            {t('examples.reset')}
          </button>
        </div>
      )}
    </div>
  )
}
