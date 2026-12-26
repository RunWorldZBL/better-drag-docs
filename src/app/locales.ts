import { type Locale, type Translate, tEn } from './context.tsx'

type Words = Record<string, string>
const sources = import.meta.glob<Words>(['../locales/*.json', '!../locales/en.json'], {
  import: 'default',
})
const fonts = import.meta.glob('../../.artifacts/fonts/web/lang-*.css')
const cache = new Map<Locale, Words>()
export async function loadLocale(locale: Locale) {
  if (locale === 'en' || cache.has(locale)) return
  const loader = sources[`../locales/${locale}.json`]
  if (!loader) throw Error(`Missing locale ${locale}`)
  // Navigation can switch languages without loading another HTML document.
  // A failed font request must never block the translation itself.
  const style = fonts[`../../.artifacts/fonts/web/lang-${locale}.css`]
  const [data] = await Promise.all([loader(), !import.meta.env.SSR && style?.().catch(() => {})])
  cache.set(locale, data)
}
export function dictionary(locale: Locale): Translate {
  const data = cache.get(locale)
  return (key) => (data && Object.hasOwn(data, key) ? (data[key] ?? key) : tEn(key))
}
