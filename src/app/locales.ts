import { type Locale, type Translate, tEn } from './context.tsx'

type Words = Record<string, string>
const sources = import.meta.glob<Words>(['../locales/*.json', '!../locales/en.json'], {
  import: 'default',
})
const cache = new Map<Locale, Words>()
export async function loadLocale(locale: Locale) {
  if (locale === 'en' || cache.has(locale)) return
  const loader = sources[`../locales/${locale}.json`]
  if (!loader) throw Error(`Missing locale ${locale}`)
  cache.set(locale, await loader())
}
export function dictionary(locale: Locale): Translate {
  const data = cache.get(locale)
  return (key) => (data && Object.hasOwn(data, key) ? (data[key] ?? key) : tEn(key))
}
