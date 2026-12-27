import '../.artifacts/fonts/web/site.css'
import 'remixicon/fonts/remixicon.css'
import './ui/base.css'
import './ui/loading.css'
import './ui/shared.css'
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './app/App.tsx'
import { interactivePages, type Locale, locales, parseRoute, siteMount } from './app/context.tsx'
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
  if (
    (url.pathname === `${siteMount}/` || url.pathname === `${siteMount}/index.html`) &&
    Object.hasOwn(locales, preferred)
  )
    route.locale = preferred as Locale
  // Native fragment handling can blur a field before the route module arrives.
  const editing = route.hash && root.querySelector<HTMLElement>('input:focus, select:focus')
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
    if (editing && document.activeElement === document.body) editing.focus({ preventScroll: true })
    captureInputEdits(root)
    hydrateRoot(root, app)
  } else createRoot(root).render(app)
}
void start()
