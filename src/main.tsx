import '../.artifacts/fonts/web/site.css'
import 'remixicon/fonts/remixicon.css'
import './ui/base.css'
import './ui/reading.css'
import './pages/reports.css'
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './app/App.tsx'
import { type Locale, locales, parseRoute } from './app/context.tsx'
import { readSetting } from './app/preferences.ts'
import { loadRoute } from './app/views.tsx'

const root = document.getElementById('root')
async function start() {
  if (!root) return
  const url = new URL(location.href)
  const route = parseRoute(url)
  const preferred = readSetting('locale')
  if ((url.pathname === '/' || url.pathname === '/index.html') && Object.hasOwn(locales, preferred))
    route.locale = preferred as Locale
  await loadRoute(route)
  const app = (
    <StrictMode>
      <App initialRoute={route} />
    </StrictMode>
  )
  // The static homepage has no personalized markup. Preserve its first paint
  // while attaching gestures. A saved language can override the root document.
  if (
    root.querySelector('.hero') &&
    route.page === 'home' &&
    !route.missing &&
    route.locale === document.documentElement.lang
  )
    hydrateRoot(root, app)
  else createRoot(root).render(app)
}
void start()
