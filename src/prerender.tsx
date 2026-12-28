import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { articleInput, referenceInput } from '../tools/incremental.ts'
import comparisonUrl from '../vendor/comparison.json?url'
import displayUrl from '../vendor/display.json?url'
import performanceUrl from '../vendor/performance.json?url'
import releaseCostUrl from '../vendor/release-cost.json?url'
import scaleUrl from '../vendor/scale.json?url'
import soakUrl from '../vendor/soak.json?url'
import { App } from './app/App.tsx'
import {
  href,
  interactivePages,
  type Locale,
  locales,
  type Page,
  pages,
  type Route,
  release,
} from './app/context.tsx'
import { articles, tarball, topic, topics } from './app/data.ts'
import { dictionary, loadLocale } from './app/locales.ts'
import { groupOf, notes, symbolMap, symbols } from './app/reference.ts'
import { createIndex } from './app/search.ts'
import { loadRoute } from './app/views.tsx'
import { collectionModules } from './collections/catalog.ts'
import snippets from './content/guide/snippets.json'
import { catalog, ids, isDemo } from './examples/catalog.ts'

export const sourceAssets = {
  tarball,
  performanceUrl,
  soakUrl,
  releaseCostUrl,
  scaleUrl,
  displayUrl,
  comparisonUrl,
}
const nav = symbols.map((s) => [s.name, s.kind, groupOf(s)])
const fields = symbols.map((s) => [s.name, s.members.map((m) => m.name)])
export const structure = { nav, fields }
export const languages = Object.keys(locales) as Locale[]
export function routes(locale: Locale) {
  const routes: Route[] = []
  const add = (page: Page, id = '') => routes.push({ page, locale, id, query: '', hash: '' })
  for (const page of pages) add(page)
  for (const id of topics) add('guide', id)
  for (const id of ids) add('lab', id)
  for (const { name } of symbols) add('api', name)
  return routes
}
export function translation(locale: Locale) {
  const i = languages.indexOf(locale)
  return Object.fromEntries(
    Object.entries(notes).map(([key, note]) => [key, { ...note, text: [note.text[i]] }]),
  )
}
export async function index(locale: Locale) {
  await loadLocale(locale)
  return createIndex(locale, dictionary(locale))
}
export function dependencies({ locale, page, id }: Route) {
  if (page === 'recipes' || page === 'showcase')
    return { families: [...collectionModules(page).keys()] }
  if (page === 'guide') return articleInput(topic(id), articles(locale), snippets)
  if (page === 'lab') {
    const demo = catalog[isDemo(id) ? id : 'free']
    return { demo, module: demo.module }
  }
  if (page === 'api') {
    const symbol = symbolMap.get(id)
    return symbol ? referenceInput(symbol, notes, languages.indexOf(locale)) : null
  }
  return null
}
export function link(route: Route) {
  return href(route, release.version)
}
export async function markup(route: Route) {
  await loadRoute(route)
  const render = interactivePages.has(route.page) ? renderToString : renderToStaticMarkup
  return render(<App initialRoute={route} />)
}
