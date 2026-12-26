import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSite } from '../app/context.tsx'
import { catalog, type DemoId, decode, type Group, ids } from '../examples/catalog.ts'
import { groups } from '../examples/ExampleNav.tsx'
import { Runtime } from '../examples/Runtime.tsx'
import { Icon } from '../ui/Icon.tsx'
import { useInitialInput } from '../ui/useInitialInput.ts'
import './examples.css'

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
  const search = useInitialInput((field) =>
    update(new URLSearchParams(location.search).get('filter') ?? '', field.value),
  )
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
            ref={search}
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
