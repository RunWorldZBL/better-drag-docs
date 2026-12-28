import type { ReactNode } from 'react'
import { useSite } from '../app/context.tsx'
import { catalog, type DemoId, type Group, ids } from '../examples/catalog.ts'
import { groups } from '../examples/ExampleNav.tsx'
import { Icon } from '../ui/Icon.tsx'
import { useInitialInput } from '../ui/useInitialInput.ts'
import './examples.css'
import './thumbnails.css'

const pieces: Partial<Record<DemoId, number>> = {
  nested: 4,
  multi: 2,
  preview: 3,
  path: 5,
  group: 4,
  split: 2,
  board: 6,
  grid: 6,
  tree: 6,
  virtual: 6,
  drop: 3,
  photo: 3,
  timeline: 3,
  orbit: 2,
}

export function Placeholder({ id }: { id: DemoId }) {
  return (
    <div className="thumbnail" data-shape={id} aria-hidden="true">
      {[1, 2, 3, 4, 5, 6].slice(0, pieces[id] ?? 1).map((slot) => (
        <span className="skeleton" key={slot} />
      ))}
    </div>
  )
}

export function Gallery({
  queryString,
  thumbnail,
}: {
  queryString: string
  thumbnail?: (id: DemoId) => ReactNode
}) {
  const { t, link, navigate } = useSite()
  const params = new URLSearchParams(queryString)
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
          <div className="button-row gallery-links">
            <a className="text-link" href={link('recipes')}>
              {t('nav.recipes')} <Icon name="arrow-right-line" />
            </a>
            <a className="text-link" href={link('showcase')}>
              {t('nav.showcase')} <Icon name="arrow-right-line" />
            </a>
          </div>
        </div>
        <label className="search-box">
          <Icon name="search-line" />
          <input
            ref={thumbnail ? search : undefined}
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
              {thumbnail ? (
                thumbnail(id)
              ) : (
                <div className="example-art">
                  <div>
                    <Placeholder id={id} />
                  </div>
                </div>
              )}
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
