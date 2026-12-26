import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Dialog, requestDialogClose } from '../ui/controls.tsx'

import { Brand, Icon } from '../ui/Icon.tsx'
import { VersionLinks } from '../ui/VersionLinks.tsx'
import {
  href,
  type Locale,
  locales,
  type Page,
  pages,
  type Route,
  release,
  SiteContext,
  useSite,
} from './context.tsx'
import { dictionary } from './locales.ts'
import { useNavigation } from './navigation.ts'
import {
  applyPreferences,
  type Preferences,
  parsePreferences,
  readSetting,
  saveSetting,
} from './preferences.ts'
import { Content } from './views.tsx'
import '../ui/controls.css'

const PreferencesPanel = lazy(() =>
  import('../ui/Preferences.tsx').then((m) => ({ default: m.PreferencesPanel })),
)
const Search = lazy(() => import('../ui/Search.tsx'))
function useMedia(query: string) {
  const [matched, setMatched] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  )
  useEffect(() => {
    const media = window.matchMedia(query)
    const listener = () => setMatched(media.matches)
    media.addEventListener('change', listener)
    listener()
    return () => media.removeEventListener('change', listener)
  }, [query])
  return matched
}

function LanguageList() {
  const { route } = useSite()
  return (
    <div className="language-list">
      {Object.entries(locales).map(([locale, label]) => (
        <a
          key={locale}
          lang={locale}
          href={href({ ...route, locale: locale as Locale })}
          data-language={locale}
          aria-current={locale === route.locale ? 'page' : undefined}
        >
          <span>{label}</span>
          {locale === route.locale ? <Icon name="check-line" /> : <small>{locale}</small>}
        </a>
      ))}
    </div>
  )
}
type Panel = 'versions' | 'language' | 'settings' | 'menu' | 'search'
function Header({ open }: { open: (p: Panel) => void }) {
  const { t, link, route } = useSite()
  const nav = ['guide', 'examples', 'lab', 'api'] as const
  return (
    <header className="main-header">
      <a href={link('home')} className="home-link">
        <Brand />
      </a>
      <nav>
        {nav.map((page) => (
          <a key={page} href={link(page)} aria-current={route.page === page ? 'page' : undefined}>
            {t(`nav.${page}`)}
          </a>
        ))}
      </nav>
      <div className="header-actions">
        <button
          type="button"
          hidden={route.page === 'api' || route.page === 'guide'}
          className="header-version"
          data-action="versions"
          title={t('nav.versions')}
          aria-label={`v${release.version} · ${t('nav.versions')}`}
          onClick={() => open('versions')}
        >
          v{release.version}
          <Icon name="arrow-down-s-line" />
        </button>
        <button
          type="button"
          className="search-trigger"
          aria-label={`${t('nav.search')} ⌘ K`}
          aria-keyshortcuts="Control+k Meta+k"
          onClick={() => open('search')}
        >
          <Icon name="search-line" />
          <span>{t('nav.search')}</span>
          <kbd>⌘ K</kbd>
        </button>
        <button
          type="button"
          className="icon-button"
          data-action="language"
          aria-label={t('nav.language')}
          title={t('nav.language')}
          onClick={() => open('language')}
        >
          <Icon name="translate-2" />
        </button>
        <button
          type="button"
          className="icon-button"
          data-pref
          aria-label={t('nav.settings')}
          title={t('nav.settings')}
          onClick={() => open('settings')}
        >
          <Icon name="equalizer-2-line" />
        </button>
        <a
          className="icon-button github"
          href="https://github.com/RunWorldZBL/better-drag"
          target="_blank"
          rel="noreferrer"
          aria-label={t('nav.github')}
        >
          <Icon name="github-fill" />
        </a>
        <button
          type="button"
          className="icon-button mobile"
          aria-label={t('nav.menu')}
          onClick={() => open('menu')}
        >
          <Icon name="menu-line" />
        </button>
      </div>
    </header>
  )
}
function Menu({ open }: { open: (p: Panel) => void }) {
  const { link, t, route } = useSite()
  return (
    <div className="link-list">
      {pages.map((page) => (
        <a key={page} aria-current={route.page === page ? 'page' : undefined} href={link(page)}>
          {t(`nav.${page}`)}
          <Icon name="arrow-right-s-line" />
        </a>
      ))}
      <button type="button" data-action="switch-version" onClick={() => open('versions')}>
        {t('versions.other')}
        <Icon name="git-branch-line" />
      </button>
      <button type="button" onClick={() => open('settings')}>
        {t('nav.settings')}
        <Icon name="equalizer-2-line" />
      </button>
      <a href="https://github.com/RunWorldZBL/better-drag" rel="noreferrer">
        {t('nav.github')}
        <Icon name="github-fill" />
      </a>
    </div>
  )
}
function Footer() {
  const { link, t } = useSite()
  return (
    <footer className="page-footer">
      <div>
        <a href={link('home')}>
          <Brand />
        </a>
        <p>{t('footer.about')}</p>
        <p className="mono">MIT · {t('footer.privacy')}</p>
        {import.meta.env.PROD ? (
          <a href={`/v/${release.version}/licenses/notice.txt`} target="_blank" rel="noreferrer">
            {t('footer.licenses')}
          </a>
        ) : null}
      </div>
      <div>
        {(['guide', 'examples', 'lab', 'api'] as const).map((page) => (
          <a href={link(page)} key={page}>
            {t(`nav.${page}`)}
          </a>
        ))}
      </div>
      <div>
        {(['inspector', 'performance', 'versions'] as const).map((page) => (
          <a href={link(page)} key={page}>
            {t(`nav.${page}`)}
          </a>
        ))}
        <a href="https://github.com/RunWorldZBL/better-drag" rel="noreferrer">
          {t('footer.source')} <Icon name="arrow-right-up-line" />
        </a>
      </div>
      <button
        type="button"
        className="icon-button"
        onClick={() => {
          window.scrollTo(0, 0)
          document.querySelector<HTMLElement>('.home-link')?.focus()
        }}
        aria-label={t('footer.up')}
      >
        <Icon name="arrow-up-line" />
      </button>
    </footer>
  )
}
function storedList(key: string) {
  try {
    const value = JSON.parse(readSetting(key))
    if (Array.isArray(value))
      return Array.from(
        new Set(
          value.filter(
            (item: unknown): item is string =>
              typeof item === 'string' && /^[a-z]+\/[\w.-]*$/.test(item) && item.length <= 90,
          ),
        ),
      )
  } catch {
    /* empty storage */
  }
  return []
}
export function App({ initialRoute }: { initialRoute: Route }) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const closePanels = useCallback(() => setPanel(null), [])
  const { route, navigate } = useNavigation(initialRoute, closePanels)
  const [prefs, setPrefs] = useState(() => parsePreferences(readSetting('preferences')))
  const [saved, setSaved] = useState<string[]>(() => storedList('saved'))
  const [recent, setRecent] = useState<string[]>(() => storedList('recent'))
  const savePages = (items: string[]) => {
    setSaved(items)
    saveSetting('saved', JSON.stringify(items))
  }
  const toggleSaved = (key: string) =>
    savePages(saved.includes(key) ? saved.filter((item) => item !== key) : [key, ...saved])
  const clearRecent = () => {
    setRecent([])
    saveSetting('recent', '[]')
  }
  useEffect(() => {
    if (route.page === 'home') return
    const key = `${route.page}/${route.id}`
    setRecent((prev) => [key, ...prev.filter((item) => item !== key)].slice(0, 12))
  }, [route.page, route.id])
  useEffect(() => {
    saveSetting('recent', JSON.stringify(recent))
  }, [recent])
  const prefersDark = useMedia('(prefers-color-scheme: dark)')
  const reduced = useMedia('(prefers-reduced-motion: reduce)') || prefs.reduce
  const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && prefersDark)
  const t = useMemo(() => dictionary(route.locale), [route.locale])
  const updatePrefs = useCallback(
    (patch: Partial<Preferences>) => setPrefs((prev) => ({ ...prev, ...patch })),
    [],
  )
  const link = useCallback(
    (page: Page, id = '', query = '') => href({ page, id, query, locale: route.locale }),
    [route.locale],
  )

  useLayoutEffect(() => {
    applyPreferences(prefs, dark)
    saveSetting('preferences', JSON.stringify(prefs))
  }, [prefs, dark])
  useLayoutEffect(() => {
    document.documentElement.lang = route.locale
    document.documentElement.dataset.ready = route.page
    saveSetting('locale', route.locale)
    const heading = document.querySelector('main h1')?.textContent
    document.title =
      heading && heading !== 'Better Drag' ? `${heading} · Better Drag` : 'Better Drag'
  }, [route])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.isComposing) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        // Page dialogs own their scroll lock even when search leads back to the same route.
        const current = document.querySelector<HTMLDialogElement>('dialog[open]')
        if (!panel && current) requestDialogClose(current)
        setPanel('search')
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [panel])
  return (
    <SiteContext
      value={{
        route,
        link,
        t,
        saved,
        recent,
        savePages,
        toggleSaved,
        clearRecent,
        prefs,
        updatePrefs,
        reduced,
        dark,
        navigate,
        currentVersion: release.version,
        openSearch: () => setPanel('search'),
        openVersions: () => setPanel('versions'),
      }}
    >
      <a className="skip" href="#content">
        {t('nav.skip')}
      </a>
      <Header open={setPanel} />
      <main id="content" tabIndex={-1}>
        <Content />
      </main>
      <Footer />
      {panel ? (
        <Dialog
          title={t(`nav.${panel}`)}
          kind={panel === 'settings' || panel === 'menu' ? 'drawer' : panel}
          close={() => setPanel(null)}
        >
          {panel === 'versions' ? (
            <VersionLinks />
          ) : panel === 'settings' ? (
            <Suspense fallback={<p>{t('common.loading')}</p>}>
              <PreferencesPanel />
            </Suspense>
          ) : panel === 'language' ? (
            <LanguageList />
          ) : panel === 'search' ? (
            <Suspense fallback={<p>{t('common.loading')}</p>}>
              <Search />
            </Suspense>
          ) : (
            <Menu open={setPanel} />
          )}
        </Dialog>
      ) : null}
    </SiteContext>
  )
}
