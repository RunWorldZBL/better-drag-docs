import '../.artifacts/fonts/web/site.css'
import 'remixicon/fonts/remixicon.css'
import './ui/base.css'
import './ui/reading.css'
import './pages/reports.css'
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './app/App.tsx'
import { interactivePages, type Locale, locales, parseRoute } from './app/context.tsx'
import { readSetting } from './app/preferences.ts'
import { loadRoute } from './app/views.tsx'
import { captureInputEdits } from './ui/useInitialInput.ts'

const root = document.getElementById('root')
async function start() {
  if (!root) return
  const url = new URL(location.href)
  const route = parseRoute(url)
  const htmlLocale = route.locale
  const preferred = readSetting('locale')
  if ((url.pathname === '/' || url.pathname === '/index.html') && Object.hasOwn(locales, preferred))
    route.locale = preferred as Locale
  await loadRoute(route)
  const app = (
    <StrictMode>
      <App initialRoute={route} htmlLocale={htmlLocale} />
    </StrictMode>
  )
  // Keep the actual controls the visitor may already be typing in.
  if (
    root.hasChildNodes() &&
    interactivePages.has(route.page) &&
    !route.missing &&
    htmlLocale === document.documentElement.lang
  ) {
    captureInputEdits(root)
    hydrateRoot(root, app)
  } else createRoot(root).render(app)
}
void start()
