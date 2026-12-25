import { sortable, transfer } from 'better-drag/dnd'
import { use, useEffect, useMemo, useRef, useState } from 'react'
import { type Locale, release, type Translate, useSite } from '../app/context.tsx'
import { findEntries, type SearchItem } from '../app/search-query.ts'
import { Icon } from './Icon.tsx'
import './search.css'

function itemKey(item: SearchItem) {
  return `${item.page}/${item.id}`
}
function Results({
  index,
  keys,
  saved = false,
}: {
  index: SearchItem[]
  keys: string[]
  saved?: boolean
}) {
  const { link, t, savePages, toggleSaved, clearRecent } = useSite()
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
    const sort = sortable(el, {
      handle: '.drag-saved',
      mode: 'controlled',
      onDrop: (drop) => {
        state.current(drop.indices, drop.index)
      },
    })
    return () => sort.destroy()
  }, [saved])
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
const indexes = new Map<Locale, Promise<SearchItem[] | null>>()
async function fetchIndex(locale: Locale, t: Translate) {
  if (import.meta.env.DEV) {
    const { createIndex } = await import('../app/search.ts')
    return createIndex(locale, t)
  }
  const response = await fetch(`/v/${release.version}/search/${locale}.json`)
  if (!response.ok) throw Error('Search unavailable')
  const data = await response.json()
  if (!Array.isArray(data) || !data.length) throw Error('Invalid index')
  return data as SearchItem[]
}
export default function Search() {
  const {
    route: { locale },
    t,
  } = useSite()
  const [, retry] = useState(0)
  let resource = indexes.get(locale)
  if (!resource) {
    resource = fetchIndex(locale, t).catch(() => null)
    indexes.set(locale, resource)
  }
  const index = use(resource)
  if (!index)
    return (
      <div className="search-view">
        <p role="alert">{t('search.offline')}</p>
        <button
          type="button"
          className="button"
          onClick={() => {
            indexes.delete(locale)
            retry((i) => i + 1)
          }}
        >
          {t('common.retry')}
        </button>
      </div>
    )
  return <SearchResults index={index} />
}
function SearchResults({ index }: { index: SearchItem[] }) {
  const { t, link, navigate, saved, recent } = useSite()
  const [query, setQuery] = useState('')
  const [selected, setIndex] = useState(0)
  const [count, setCount] = useState(48)
  const search = useRef<HTMLInputElement>(null)
  const results = useMemo(() => findEntries(index, query), [index, query])
  const active = results[selected]
  const url = (item: SearchItem) =>
    link(item.page, item.id) + (item.anchor ? `#${item.anchor}` : '')
  useEffect(() => {
    search.current?.focus()
  }, [])
  useEffect(() => {
    if (query) document.getElementById(`hit-${selected}`)?.scrollIntoView({ block: 'nearest' })
  }, [query, selected])
  return (
    <div className="search-view">
      <label className="search-box">
        <Icon name="search-line" />
        <input
          ref={search}
          type="search"
          autoComplete="off"
          maxLength={120}
          placeholder={t('search.hint')}
          aria-label={t('nav.search')}
          aria-describedby="search-help"
          onChange={(e) => {
            setQuery(e.currentTarget.value)
            setIndex(0)
            setCount(48)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return
            if (e.key === 'Escape' && query) {
              e.preventDefault()
              e.stopPropagation()
              setQuery('')
              return
            }
            if (e.key === 'Enter' && active) {
              e.preventDefault()
              navigate(url(active))
              return
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const n = Math.min(count, results.length)
              if (n) setIndex((index) => (index + (e.key === 'ArrowDown' ? 1 : -1) + n) % n)
            }
          }}
          value={query}
        />
      </label>
      <p className="sr" id="search-help">
        {t('search.instructions')}
      </p>
      <div className="search-scroll">
        {query.trim() ? (
          <>
            <ol className="search-results" aria-label={t('search.results')}>
              {results.slice(0, count).map((item, i) => (
                <li key={url(item)} id={`hit-${i}`}>
                  <a href={url(item)} data-result={itemKey(item)} data-picked={i === selected}>
                    <Icon
                      name={
                        item.page === 'guide'
                          ? 'book-open-line'
                          : item.page === 'lab'
                            ? 'play-circle-line'
                            : 'braces-line'
                      }
                    />
                    <div>
                      <b>{item.label}</b>
                      <span>{item.detail}</span>
                    </div>
                    <small>{t(`nav.${item.page}`)}</small>
                  </a>
                </li>
              ))}
            </ol>
            {!results.length ? (
              <p className="quiet">
                {t('common.empty')} · {t('search.empty')}
              </p>
            ) : null}
            {results.length > count ? (
              <button
                className="button small"
                type="button"
                onClick={() => setCount((n) => n + 48)}
              >
                {t('search.more')}
              </button>
            ) : null}
          </>
        ) : (
          <>
            <Results index={index} keys={saved} saved />
            {recent.length ? <Results index={index} keys={recent} /> : null}
          </>
        )}
      </div>
      <div className="search-keys">
        <kbd>↑ ↓</kbd>
        {t('search.navigate')}
        <kbd>↵</kbd>
        {t('search.open')}
        <kbd>Esc</kbd>
        {t('search.dismiss')}
      </div>
    </div>
  )
}
