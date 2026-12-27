import { useEffect, useMemo, useRef, useState } from 'react'
import { type Locale, type Translate, useSite, versionRoot } from '../app/context.tsx'
import { findEntries, itemKey, type SearchItem } from '../app/search-query.ts'
import { Icon } from './Icon.tsx'
import { bar } from './panelSkeleton.tsx'
import './search.css'

type Lists = typeof import('./SearchQuickList.tsx')
const indexes = new Map<Locale, Promise<SearchItem[] | null>>()
let lists: Promise<Lists | null> | undefined

// Start both requests on press, without putting either on the page-load path.
export function prepareSearch(locale: Locale, t: Translate, withLists: boolean) {
  let index = indexes.get(locale)
  if (!index) {
    index = fetchIndex(locale, t).catch(() => null)
    indexes.set(locale, index)
  }
  if (withLists) lists ??= import('./SearchQuickList.tsx').catch(() => null)
  return { index, lists }
}

async function fetchIndex(locale: Locale, t: Translate) {
  if (import.meta.env.DEV) {
    const { createIndex } = await import('../app/search.ts')
    return createIndex(locale, t)
  }
  const response = await fetch(`${versionRoot()}search/${locale}.json`)
  if (!response.ok) throw Error('Search unavailable')
  const data = await response.json()
  if (!Array.isArray(data) || !data.length) throw Error('Invalid index')
  return data as SearchItem[]
}
function SearchPreview({ typing }: { typing: boolean }) {
  const { t, saved, recent } = useSite()
  function list(keys: string[], pinned: boolean) {
    return (
      <section className="quick-list">
        <div>
          <h3>{t(pinned ? 'settings.saved' : 'settings.recent')}</h3>
          {!pinned && bar(56, 21)}
        </div>
        <ol>
          {keys.map((key, i) => (
            <li key={key}>
              {pinned ? <span className="reorder">{bar(18, 18)}</span> : bar(18, 18)}
              {bar(i % 2 ? '32%' : '45%')}
              <small>{bar(48, 10)}</small>
              {pinned && (
                <span className="reorder">
                  {bar(18, 18)}
                  {bar(18, 18)}
                  {bar(18, 18)}
                </span>
              )}
            </li>
          ))}
        </ol>
        {!keys.length && <p className="quiet">{t('search.noSaved')}</p>}
      </section>
    )
  }
  return (
    <div inert aria-hidden="true">
      {typing ? (
        <ol className="search-results">
          {[35, 55, 42, 38, 50, 30, 47, 45].map((width, i) => (
            <li key={width} className="search-hit">
              {bar(18, 18)}
              <div>
                {bar(`${width}%`)}
                {bar(i % 2 ? '82%' : '68%', 10)}
              </div>
              <small>{bar(48, 10)}</small>
            </li>
          ))}
        </ol>
      ) : (
        <>
          {list(saved, true)}
          {!!recent.length && list(recent, false)}
        </>
      )}
    </div>
  )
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
  const withLists = saved.length > 0 || recent.length > 0
  const [index, setItems] = useState<SearchItem[] | null>()
  const [quick, setQuick] = useState<Lists | null>()
  useEffect(() => {
    if (index !== undefined && (!withLists || quick !== undefined)) return
    let current = true
    const resource = prepareSearch(locale, t, withLists)
    if (index === undefined)
      void resource.index.then((items) => {
        if (current) setItems(items)
      })
    if (withLists && quick === undefined)
      void resource.lists?.then((module) => {
        if (current) setQuick(module)
      })
    return () => {
      current = false
    }
  }, [locale, t, withLists, index, quick])
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [selected, setSelected] = useState(0)
  const [count, setCount] = useState(48)
  const search = useRef<HTMLInputElement>(null)
  // Tab can move to a result, the close button or the retry action while the query remains.
  useEffect(() => {
    const input = search.current
    const dialog = input?.closest('dialog')
    if (!input || !dialog) return
    const clear = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        !input.value ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.defaultPrevented
      )
        return
      event.preventDefault()
      event.stopPropagation()
      setSubmitted(false)
      setQuery('')
      input.focus()
    }
    dialog.addEventListener('keydown', clear)
    return () => dialog.removeEventListener('keydown', clear)
  }, [])
  const SearchQuickList = quick?.default
  const typing = !!query.trim()
  // Keep space for each row, the saved heading (and empty hint), and the
  // recent heading with its divider. CSS caps this at the available height.
  const rows = Math.max(1, saved.length) + 1 + (recent.length ? 2 + recent.length : 0)
  const failed = index === null || (!typing && withLists && quick === null)
  const loading = !failed && (typing ? !index : withLists && (!index || !SearchQuickList))
  const results = useMemo(() => (index ? findEntries(index, query) : []), [index, query])
  const active = results[selected]
  const escapeAction = t(query ? 'common.clear' : 'search.dismiss')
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
        {t('search.instructions')} Esc {escapeAction}
      </p>
      {/* Keep native links available for Tab and announce arrow navigation while typing. */}
      <p className="sr" role="status" aria-atomic="true">
        {loading
          ? t('common.loading')
          : active
            ? `${active.label} · ${t(`nav.${active.page}`)} · ${selected + 1} / ${results.length}`
            : typing && !failed
              ? t('common.empty')
              : ''}
      </p>
      <div
        className={loading ? 'search-scroll' : 'search-scroll load-in'}
        aria-busy={loading}
        style={
          typing
            ? { height: 'min(480px, 50dvh)' }
            : withLists
              ? { height: `calc(var(--search-row) * ${rows})` }
              : undefined
        }
      >
        {failed ? (
          <>
            <p role="alert">{t('search.offline')}</p>
            <button
              type="button"
              className="button"
              onClick={() => {
                search.current?.focus()
                if (index === null) {
                  indexes.delete(locale)
                  setItems(undefined)
                }
                if (quick === null) {
                  lists = undefined
                  setQuick(undefined)
                }
              }}
            >
              {t('common.retry')}
            </button>
          </>
        ) : !withLists && !typing ? (
          <section className="quick-list">
            <div>
              <h3>{t('settings.saved')}</h3>
            </div>
            <p className="quiet">{t('search.noSaved')}</p>
          </section>
        ) : !index || (!typing && !SearchQuickList) ? (
          <SearchPreview typing={typing} />
        ) : typing ? (
          <>
            <ol className="search-results" aria-label={t('search.results')}>
              {results.slice(0, count).map((item, i) => (
                <li key={url(item)} id={`hit-${i}`}>
                  <a
                    className="search-hit"
                    href={url(item)}
                    data-result={itemKey(item)}
                    aria-current={i === selected ? 'true' : undefined}
                    data-picked={i === selected}
                  >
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
        ) : SearchQuickList ? (
          <>
            <SearchQuickList index={index} keys={saved} saved />
            {recent.length ? <SearchQuickList index={index} keys={recent} /> : null}
          </>
        ) : null}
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
        {escapeAction}
      </div>
    </div>
  )
}
