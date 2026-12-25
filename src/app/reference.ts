import { catalog, ids } from '../examples/catalog.ts'
import api from '../generated/api.json'
import { type Locale, locales, release } from './context.tsx'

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
export async function loadReference(locale: Locale) {
  if (import.meta.env.DEV || import.meta.env.SSR || localized.has(locale)) return
  const response = await fetch(`/v/${release.version}/reference/${locale}.json`)
  if (!response.ok) throw Error('Reference unavailable')
  const data = await response.json()
  if (!data?.drag?.text?.length) throw Error('Invalid reference')
  localized.set(locale, data)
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
  'react-native',
  'devtools',
] as const
export const symbols = api.slice().sort((a, b) => a.name.localeCompare(b.name, 'en'))
export type SymbolRecord = (typeof api)[number]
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
