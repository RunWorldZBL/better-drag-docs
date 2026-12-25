import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/manrope'
import '@fontsource/ibm-plex-mono/latin-400.css'
import 'remixicon/fonts/remixicon.css'
import './ui/base.css'
import './ui/reading.css'
import './pages/reports.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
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
  createRoot(root).render(
    <StrictMode>
      <App initialRoute={route} />
    </StrictMode>,
  )
}
void start()
