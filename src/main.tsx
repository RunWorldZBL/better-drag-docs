import '../.artifacts/fonts/web/site.css'
import 'remixicon/fonts/remixicon.css'
import './ui/base.css'
import './ui/loading.css'
import './ui/shared.css'
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './app/App.tsx'
import { href, interactivePages, parseRoute, versionRoot } from './app/context.tsx'
import { browserLocale, preferredLocale } from './app/language.ts'
import { readSetting, saveSetting } from './app/preferences.ts'
import { loadRoute } from './app/views.tsx'
import { captureInputEdits } from './ui/useInitialInput.ts'

const root = document.getElementById('root')
async function start() {
  if (!root) return
  const url = new URL(location.href)
  const route = parseRoute(url)
  const htmlLocale = route.locale
  // Migrate once. Visiting an archived version can still change the old key.
  if (!readSetting('language')) saveSetting('language', preferredLocale() ?? 'auto')
  // The dev server has no static home pages or early language script.
  if (
    import.meta.env.DEV &&
    ['/', versionRoot()].includes(url.pathname.replace(/index\.html$/, ''))
  ) {
    route.locale = preferredLocale() ?? browserLocale()
    if (route.locale !== 'en') history.replaceState(null, '', href(route))
  }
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
