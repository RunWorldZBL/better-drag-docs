import { browserLocale, preferredLocale } from './language.ts'

// Select the localized static document before paint. A host may also serve
// this HTML for missing paths, which must still reach the normal 404 handler.
const base = import.meta.env.BASE_URL
const path = location.pathname.replace(/index\.html$/, '')
if (path === base || path === base.replace(/v\/[^/]+\/$/, '')) {
  const locale = preferredLocale() ?? browserLocale()
  if (locale !== 'en') location.replace(base + locale + '/' + location.search + location.hash)
}
