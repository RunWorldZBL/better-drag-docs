import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { type Locale, release, type Translate, useSite } from '../app/context.tsx'
import { findEntries, itemKey, type SearchItem } from '../app/search-query.ts'
import { Icon } from './Icon.tsx'
import './search.css'

const SearchQuickList = lazy(() => import('./SearchQuickList.tsx'))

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
    link,
    navigate,
    saved,
    recent,
  } = useSite()
  const [index, setItems] = useState<SearchItem[] | null>()
  useEffect(() => {
    if (index !== undefined) return
    let current = true
    let resource = indexes.get(locale)
    if (!resource) {
      resource = fetchIndex(locale, t).catch(() => null)
      indexes.set(locale, resource)
    }
    void resource.then((items) => {
      if (current) setItems(items)
    })
    return () => {
      current = false
    }
  }, [locale, t, index])
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [selected, setSelected] = useState(0)
  const [count, setCount] = useState(48)
  const search = useRef<HTMLInputElement>(null)
  const results = useMemo(() => (index ? findEntries(index, query) : []), [index, query])
  const active = results[selected]
  const url = (item: SearchItem) =>
    link(item.page, item.id) + (item.anchor ? `#${item.anchor}` : '')
  const target = active && url(active)
  useEffect(() => {
    // A fast Enter can arrive before the first index download finishes.
    if (!submitted || index === undefined) return
    setSubmitted(false)
    if (target) navigate(target)
  }, [submitted, index, target, navigate])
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
          onBlur={() => setSubmitted(false)}
          onChange={(e) => {
            setSubmitted(false)
            setQuery(e.currentTarget.value)
            setSelected(0)
            setCount(48)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return
            if (e.key === 'Escape' && query) {
              e.preventDefault()
              e.stopPropagation()
              setSubmitted(false)
              setQuery('')
              return
            }
            if (e.key === 'Enter' && query.trim()) {
              e.preventDefault()
              setSubmitted(true)
              return
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const n = Math.min(count, results.length)
              if (n) setSelected((index) => (index + (e.key === 'ArrowDown' ? 1 : -1) + n) % n)
            }
          }}
          value={query}
        />
      </label>
      <p className="sr" id="search-help">
        {t('search.instructions')}
      </p>
      <div className="search-scroll">
        {index === undefined ? (
          <p role="status">{t('common.loading')}</p>
        ) : index === null ? (
          <>
            <p role="alert">{t('search.offline')}</p>
            <button
              type="button"
              className="button"
              onClick={() => {
                search.current?.focus()
                indexes.delete(locale)
                setItems(undefined)
              }}
            >
              {t('common.retry')}
            </button>
          </>
        ) : query.trim() ? (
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
          <Suspense fallback={<p role="status">{t('common.loading')}</p>}>
            <SearchQuickList index={index} keys={saved} saved />
            {recent.length ? <SearchQuickList index={index} keys={recent} /> : null}
          </Suspense>
        )}
      </div>
      <div className="search-keys">
        <kbd>
          <Icon name="arrow-up-line" />
          <Icon name="arrow-down-line" />
          <span className="sr">{t('tools.keyboard')}</span>
        </kbd>
        {t('search.navigate')}
        <kbd>
          <Icon name="corner-down-left-line" />
          <span className="sr">Enter</span>
        </kbd>
        {t('search.open')}
        <kbd>Esc</kbd>
        {t('search.dismiss')}
      </div>
    </div>
  )
}
