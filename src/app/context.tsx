import { createContext, useContext, useSyncExternalStore } from 'react'
import languages from '../../config/locales.json'
import {
  filename,
  packageBytes,
  revision,
  sha256,
  sizes,
  version,
} from '../../vendor/artifact.json'
import { initial, type Preferences } from './preferences.ts'
import { slug, symbolId } from './slugs.ts'
import { collectionFallback, versionAnchor } from './version.ts'

// Raw report digests and package entry maps belong to build verification.
export const release = { filename, packageBytes, revision, sha256, sizes, version }
export const libraryRepo = 'https://github.com/RunWorldZBL/better-drag'
export const docsRepo = libraryRepo + '-docs'
// Vite's BASE_URL also contains the version. The version index and home are above it.
export const siteMount: string = import.meta.env.SITE_MOUNT ?? ''
export const publicPreview = siteMount !== ''
export const versionRoot = (version = release.version) => `${siteMount}/v/${version}/`
export const locales = languages.locales
export type Locale = keyof typeof locales
export const pages = [
  'home',
  'guide',
  'examples',
  'recipes',
  'lab',
  'api',
  'inspector',
  'showcase',
  'performance',
  'versions',
] as const
export type Page = (typeof pages)[number]
export const interactivePages = new Set<Page>([
  'home',
  'examples',
  'recipes',
  'showcase',
  'api',
  'lab',
  'performance',
  'versions',
])

// The server and the first client render must agree before applying URL or
// device-specific content. This stays false on later client-side navigations.
const subscribe = () => () => {}
export function usePrerenderedView() {
  return useSyncExternalStore(
    subscribe,
    () => false,
    () => true,
  )
}
export type Route = {
  locale: Locale
  page: Page
  id: string
  query: string
  hash: string
  missing?: boolean
}
export type Translate = (key: string) => string
export function parseRoute(url: URL): Route {
  const pathname = url.pathname.startsWith(`${siteMount}/`)
    ? url.pathname.slice(siteMount.length)
    : url.pathname
  const parts = pathname.split('/').filter(Boolean)
  if (parts.at(-1) === 'index.html') parts.pop()
  const invalidVersion = parts[0] === 'v' && parts[1] !== release.version
  if (parts[0] === 'v') parts.splice(0, 2)
  const [locale, path, segment] = parts
  const id = symbolId(path, segment) ?? (path === 'lab' ? 'free' : path === 'guide' ? 'start' : '')
  const missing =
    invalidVersion ||
    parts.length > 3 ||
    Boolean(
      (locale && !Object.hasOwn(locales, locale)) ||
        (path && !pages.includes(path as Page)) ||
        (id && !/^[a-zA-Z0-9._-]+$/.test(id)),
    )
  return {
    missing,
    locale: locale && Object.hasOwn(locales, locale) ? (locale as Locale) : 'en',
    page: path && pages.includes(path as Page) ? (path as Page) : 'home',
    id: id && /^[a-zA-Z0-9._-]+$/.test(id) ? id : '',
    query: url.search,
    hash: url.hash,
  }
}
export function versionTarget(route: Partial<Route>, version: string) {
  const fallback = collectionFallback(route.page, version, route.id, route.hash)
  if (fallback) {
    return {
      fallback,
      hash: '',
      url: `${versionRoot(version)}${route.locale ?? 'en'}/${fallback}/`,
    }
  }
  const requested = route.hash ?? ''
  const hash =
    version === release.version || !route.page
      ? requested
      : versionAnchor(route.page, version, requested)
  const parts = [
    route.locale ?? 'en',
    route.page !== 'home' ? route.page : undefined,
    slug(route.page, route.id),
  ].filter(Boolean)
  return {
    hash,
    url: `${versionRoot(version)}${parts.join('/')}/${route.query ?? ''}${hash}`,
  }
}
export function href(route: Partial<Route> = {}, version = release.version) {
  return versionTarget(route, version).url
}
export type ContextValue = {
  prefs: Preferences
  updatePrefs: (options: Partial<Preferences>) => void
  dark: boolean
  reduced: boolean
  navigate: (target: string, replace?: boolean) => void
  currentVersion: string
  openSearch: () => void
  openVersions: () => void
  saved: string[]
  recent: string[]
  savePages: (pages: string[]) => void
  toggleSaved: (key: string) => void
  clearRecent: () => void
  route: Route
  t: Translate
  link: (page: Page, id?: string, query?: string) => string
}
export const SiteContext = createContext<ContextValue>({
  saved: [],
  recent: [],
  toggleSaved() {},
  savePages() {},
  clearRecent() {},
  prefs: initial,
  dark: false,
  reduced: false,
  updatePrefs() {},
  navigate() {},
  currentVersion: release.version,
  openSearch() {},
  openVersions() {},
  route: { locale: 'en', page: 'home', id: '', query: '', hash: '' },
  t: (key) => key,
  link: (page, id = '', query = '') => href({ page, id, query }),
})
export function useSite() {
  return useContext(SiteContext)
}
