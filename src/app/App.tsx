import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Dialog } from '../ui/controls.tsx'

import { Brand, Icon } from '../ui/Icon.tsx'
import { LanguageFlags } from '../ui/LanguageFlags.tsx'
import { PreferencesPreview } from '../ui/PreferencesPreview.tsx'
import Search, { prepareSearch } from '../ui/Search.tsx'
import { VersionLinks } from '../ui/VersionLinks.tsx'
import {
  docsRepo,
  href,
  type Locale,
  libraryRepo,
  locales,
  type Page,
  pages,
  type Route,
  release,
  SiteContext,
  usePrerenderedView,
  useSite,
  versionRoot,
} from './context.tsx'
import { browserLocale, preferredLocale } from './language.ts'
import { dictionary } from './locales.ts'
import { stopPageMotion } from './motion.ts'
import { useNavigation } from './navigation.ts'
import {
  applyPreferences,
  initial,
  isDark,
  type Preferences,
  parsePreferences,
  readSetting,
  saveSetting,
} from './preferences.ts'
import { Content } from './views.tsx'
import '../ui/controls.css'
import '../ui/motion.css'

// A missing optional decoration must never interrupt a live demo.
const Atmosphere = lazy(() =>
  import('../ui/Atmosphere.tsx').catch(() => ({ default: () => <></> })),
)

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

type Panel = 'versions' | 'language' | 'settings' | 'menu' | 'search'
type HeaderProps = { languageOpen: boolean; open: (p: Panel | null) => void }

function LanguagePicker({ languageOpen, open }: HeaderProps) {
  const { route, t, navigate } = useSite()
  const trigger = useRef<HTMLButtonElement>(null)
  const attachList = useCallback(
    (choices: HTMLUListElement | null) => {
      const button = trigger.current
      if (!button || !choices) return
      const links = Array.from(choices.querySelectorAll<HTMLElement>('a,button'))
      const current = choices.querySelector<HTMLAnchorElement>('[aria-current]')
      current?.focus({ preventScroll: true })
      current?.scrollIntoView({ block: 'nearest' })
      const dismiss = (event: Event) => {
        if (
          event.target instanceof Node &&
          !choices.contains(event.target) &&
          !button.contains(event.target)
        )
          open(null)
      }
      const keydown = (event: KeyboardEvent) => {
        if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
        if (event.key === 'Escape') {
          event.preventDefault()
          open(null)
          return
        }
        const index = links.findIndex((link) => link === event.target)
        if (index < 0) return
        let next: number
        if (event.key === 'ArrowDown') next = (index + 1) % links.length
        else if (event.key === 'ArrowUp') next = (index + links.length - 1) % links.length
        else if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = links.length - 1
        else return
        event.preventDefault()
        links[next]?.focus({ preventScroll: true })
        links[next]?.scrollIntoView({ block: 'nearest' })
      }
      document.addEventListener('pointerdown', dismiss)
      document.addEventListener('focusin', dismiss)
      document.addEventListener('keydown', keydown)
      return () => {
        document.removeEventListener('pointerdown', dismiss)
        document.removeEventListener('focusin', dismiss)
        document.removeEventListener('keydown', keydown)
        if (choices.contains(document.activeElement)) button.focus({ preventScroll: true })
      }
    },
    [open],
  )
  return (
    <div className="language-picker">
      <button
        type="button"
        ref={trigger}
        className="icon-button"
        data-action="language"
        aria-label={t('nav.language')}
        title={t('nav.language')}
        aria-expanded={languageOpen}
        aria-controls={languageOpen ? 'languages' : undefined}
        onClick={() => open(languageOpen ? null : 'language')}
      >
        <Icon name="translate-2" />
      </button>
      {languageOpen ? (
        <ul
          ref={attachList}
          className="language-list"
          id="languages"
          aria-label={t('nav.language')}
        >
          <li>
            <button
              type="button"
              data-language-auto
              aria-pressed={!preferredLocale() && route.locale === browserLocale()}
              onClick={() => {
                saveSetting('language', 'auto')
                navigate(href({ ...route, locale: browserLocale() }))
              }}
            >
              <Icon name="translate-2" />
              <span>{t('nav.autoLanguage')}</span>
            </button>
          </li>
          {(Object.keys(locales) as Locale[]).map((locale) => (
            <li key={locale}>
              <a
                lang={locale}
                href={href({ ...route, locale })}
                data-language={locale}
                onClick={(event) => {
                  if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey)
                    saveSetting('language', locale)
                }}
                aria-current={locale === route.locale ? 'page' : undefined}
              >
                <LanguageFlags locale={locale} />
                <span>{locales[locale]}</span>
                {locale === route.locale ? <Icon name="check-line" /> : <small>{locale}</small>}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
function Header({ languageOpen, open }: HeaderProps) {
  const { t, link, route, saved, recent } = useSite()
  const [controls, setControls] = useState<typeof import('../ui/desktopControls.tsx')>()
  const desktop = useMedia('(min-width: 941px)')
  useEffect(() => {
    if (desktop && !controls)
      void import('../ui/desktopControls.tsx').then(setControls, () => {
        /* Navigation and settings remain functional when offline. */
      })
  }, [desktop, controls])
  const nav = ['guide', 'examples', 'lab', 'api', 'recipes', 'showcase'] as const
  return (
    <header className="main-header">
      <a href={link('home')} className="home-link">
        <Brand />
      </a>
      <nav>
        {nav.map((page) => (
          <a
            key={page}
            className={page === 'recipes' || page === 'showcase' ? 'collection-link' : undefined}
            href={link(page)}
            aria-current={route.page === page ? 'page' : undefined}
          >
            {t(`nav.${page}`)}
            {route.page === page ? <span className="nav-mark" aria-hidden="true" /> : null}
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
          aria-label={t('nav.search')}
          aria-keyshortcuts="Control+k Meta+k"
          onPointerDown={(event) => {
            if (event.button === 0)
              prepareSearch(route.locale, t, !!(saved.length || recent.length))
          }}
          onClick={() => open('search')}
        >
          <Icon name="search-line" />
          <span>{t('nav.search')}</span>
          <kbd data-key="K">
            <Icon name="command-line" />
          </kbd>
        </button>
        <LanguagePicker languageOpen={languageOpen} open={open} />
        <div className="theme-action">{desktop && controls && <controls.DesktopControls />}</div>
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
          href={libraryRepo}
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
// Keep the drawer and its focus management synchronous, even on a cold connection.
function PreferencesContent() {
  const { t } = useSite()
  const [settings, setSettings] = useState<typeof import('../ui/Preferences.tsx') | null>()
  useEffect(() => {
    if (settings !== undefined) return
    void import('../ui/Preferences.tsx').then(setSettings, () => setSettings(null))
  }, [settings])
  if (settings) return <settings.PreferencesPanel />
  if (settings === null)
    return (
      <button type="button" className="button" onClick={() => setSettings(undefined)}>
        {t('common.retry')}
      </button>
    )
  return <PreferencesPreview />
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
      <a href={libraryRepo} rel="noreferrer">
        better-drag
        <Icon name="github-fill" />
      </a>
      <a href={docsRepo} rel="noreferrer">
        better-drag-docs
        <Icon name="github-fill" />
      </a>
    </div>
  )
}
function Footer({ pending }: { pending: boolean }) {
  const { link, t, reduced } = useSite()
  return (
    <footer className="page-footer" inert={pending}>
      <div className="footer-intro">
        <a href={link('home')}>
          <Brand />
        </a>
        <p>{t('footer.about')}</p>
      </div>
      <nav className="footer-links" aria-label={t('nav.menu')}>
        {pages
          .filter((page) => page !== 'home')
          .map((page) => (
            <a href={link(page)} key={page}>
              {t(`nav.${page}`)}
            </a>
          ))}
        <a href={libraryRepo} rel="noreferrer">
          {t('footer.source')} <Icon name="arrow-right-up-line" />
        </a>
      </nav>
      <div className="footer-bottom">
        <div className="footer-notices">
          <span>MIT · {t('footer.privacy')}</span>
          <a href={docsRepo} rel="noreferrer">
            better-drag-docs <Icon name="arrow-right-up-line" />
          </a>
          {import.meta.env.PROD ? (
            <a href={`${versionRoot()}licenses/notice.txt`} target="_blank" rel="noreferrer">
              {t('footer.licenses')} <Icon name="arrow-right-up-line" />
            </a>
          ) : null}
        </div>
        <button
          type="button"
          className="footer-top"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' })
            document.querySelector<HTMLElement>('.home-link')?.focus({ preventScroll: true })
          }}
          aria-label={t('footer.up')}
        >
          <span>{t('footer.up')}</span>
          <Icon name="arrow-up-line" />
        </button>
      </div>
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
export function App({
  initialRoute,
  htmlLocale = initialRoute.locale,
}: {
  initialRoute: Route
  htmlLocale?: Locale
}) {
  const prerendered = usePrerenderedView()
  const [panel, setPanel] = useState<Panel | null>(null)
  const closePanels = useCallback(() => setPanel(null), [])
  const { route: current, navigate, preview } = useNavigation(initialRoute, closePanels)
  // Match the static document once, then localize and personalize it in place.
  const route = useMemo(
    () => (prerendered ? { ...current, locale: htmlLocale, query: '', hash: '' } : current),
    [current, htmlLocale, prerendered],
  )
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
  useLayoutEffect(() => {
    if (reduced) stopPageMotion()
    return stopPageMotion
  }, [reduced])
  const wide = useMedia(
    '(min-width: 901px) and (hover: hover) and (pointer: fine) and (forced-colors: none)',
  )
  const dark = isDark(prefs.theme, prefersDark)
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
    if (prerendered) return
    document.documentElement.lang = route.locale
    document.documentElement.dataset.ready = route.page
    const heading = document.querySelector('main h1')?.textContent
    document.title =
      heading && heading !== 'Better Drag' ? `${heading} · Better Drag` : 'Better Drag'
  }, [prerendered, route])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        const input = document.querySelector<HTMLInputElement>(
          'dialog.search[open] input[type=search]',
        )
        if (input) input.focus()
        else setPanel('search')
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [])
  return (
    <SiteContext
      value={{
        route,
        link,
        t,
        saved: prerendered ? [] : saved,
        recent,
        savePages,
        toggleSaved,
        clearRecent,
        prefs: prerendered ? initial : prefs,
        updatePrefs,
        reduced: !prerendered && reduced,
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
      {wide && !reduced && !prefs.contrast && !prerendered ? (
        <Suspense fallback={null}>
          <Atmosphere />
        </Suspense>
      ) : null}
      <Header open={setPanel} languageOpen={panel === 'language'} />
      <main
        id="content"
        tabIndex={-1}
        aria-busy={preview ? true : undefined}
        inert={!!preview}
        data-intro={current === initialRoute ? '' : undefined}
      >
        <Content />
      </main>
      <Footer pending={!!preview} />
      {preview}
      {panel && panel !== 'language' ? (
        <Dialog
          key={panel}
          title={t(`nav.${panel}`)}
          kind={panel === 'settings' || panel === 'menu' ? 'drawer' : panel}
          close={() => setPanel(null)}
        >
          {panel === 'versions' ? (
            <VersionLinks />
          ) : panel === 'settings' ? (
            <PreferencesContent />
          ) : panel === 'search' ? (
            <Search />
          ) : (
            <Menu open={setPanel} />
          )}
        </Dialog>
      ) : null}
    </SiteContext>
  )
}
