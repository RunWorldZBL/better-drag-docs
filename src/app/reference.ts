import { catalog, ids } from '../examples/catalog.ts'
import api from '../generated/api.json'
import { type Locale, locales, versionRoot } from './context.tsx'

export type SymbolNote = {
  text: string[]
  example: string
  concise?: string
  default?: string
  range?: string
}
const translations =
  import.meta.env.DEV || import.meta.env.SSR
    ? import.meta.glob<Record<string, SymbolNote>>('../content/reference/*.json', {
        eager: true,
        import: 'default',
      })
    : {}
export const notes: Record<string, SymbolNote> = Object.assign({}, ...Object.values(translations))
const localized = new Map<Locale, Record<string, SymbolNote>>()
const fetched = new Set<string>()
export async function loadReference(locale: Locale, id?: string) {
  if (import.meta.env.DEV || import.meta.env.SSR || fetched.has(locale)) return
  const item = id && symbolMap.get(id)
  const key = item ? `${locale}-${groupOf(item)}` : locale
  if (fetched.has(key)) return
  const response = await fetch(`${versionRoot()}reference/${key}.json`)
  if (!response.ok) throw Error('Reference unavailable')
  const data = await response.json()
  if (!data?.drag?.text?.length || (item && !data[item.name]?.example))
    throw Error('Invalid reference')
  // Other modules carry just a summary for the sidebar. Never let those
  // summaries replace examples already fetched for another module.
  const notes = localized.get(locale) ?? {}
  for (const [name, entry] of Object.entries(data as Record<string, SymbolNote>)) {
    if (entry.example || !Object.hasOwn(notes, name)) notes[name] = entry
  }
  localized.set(locale, notes)
  fetched.add(key)
}
export function notesFor(locale: Locale) {
  return localized.get(locale) ?? notes
}
export const groups = [
  'core',
  'web',
  'gestures',
  'dnd',
  'async',
  'react',
  'vue',
  'react-native',
  'devtools',
] as const
export type SymbolRecord = (typeof api)[number]
export const exportName = (item: SymbolRecord) => item.exportName ?? item.name
export const symbols = api.slice().sort((a, b) => exportName(a).localeCompare(exportName(b), 'en'))
export const symbolMap = new Map(symbols.map((s) => [s.name, s]))
export const kinds = ['function', 'constant', 'interface', 'type']
export const groupOf = (s: SymbolRecord) => s.entry.split('/')[1] ?? 'core'
export const relatedDemo = (s: SymbolRecord) =>
  ids.find((id) => catalog[id].entry === s.name) ??
  (
    {
      core: 'free',
      web: 'free',
      gestures: 'transform',
      dnd: 'board',
      async: 'preview',
      react: 'controlled',
      vue: 'free',
      'react-native': 'multi',
      devtools: 'free',
    } as Record<string, string>
  )[groupOf(s)] ??
  'free'
export function describe(name: string, locale: Locale, fallback = '') {
  return (
    localized.get(locale)?.[name]?.text[0] ??
    notes[name]?.text[Object.keys(locales).indexOf(locale)] ??
    fallback
  )
}
