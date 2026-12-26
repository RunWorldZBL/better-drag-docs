import { alignExample } from '../examples/alignExample.ts'
import { linkedNumber } from '../examples/linkedNumber.ts'
import {
  applyPreferences,
  isDark,
  parsePreferences,
  readSetting,
  sideWidth,
} from './preferences.ts'

// Run in the document head, before stylesheets, native controls and React.
const prefs = parsePreferences(readSetting('preferences'))
applyPreferences(prefs, isDark(prefs.theme, matchMedia('(prefers-color-scheme: dark)').matches))
document.documentElement.style.setProperty('--side-width', `${sideWidth()}px`)
if (location.pathname.includes('/lab/'))
  document.addEventListener(
    'readystatechange',
    // The parser can finish before the blocking stylesheets. Measure at paint.
    () => requestAnimationFrame(() => alignExample(document.querySelector('.lab-sidebar'))),
    { once: true },
  )

// Static pages contain the default controls. Seed the linked values once the
// HTML has been parsed, before the deferred application modules execute.
if (location.search) {
  const params = new URLSearchParams(location.search)
  // Select the matching static layout before paint. Lab clears this hint on mount.
  if (location.pathname.includes('/lab/')) {
    const root = document.documentElement
    if (params.get('columns') === '2') root.dataset.labLayout = 'two-columns'
    else if (params.get('gripOnly') === 'true') root.dataset.labLayout = 'grip'
    else if (params.get('mode') === 'sequence') root.dataset.labLayout = 'sequence'
  }
  document.addEventListener(
    'readystatechange',
    () => {
      const search = document.querySelector<HTMLInputElement>('.gallery-heading input')
      if (search) search.defaultValue = params.get('q') ?? ''
      for (const row of document.querySelectorAll<HTMLElement>('[data-range-key]')) {
        const raw = params.get(row.dataset.rangeKey ?? '')
        if (!raw) continue
        const number = row.querySelector<HTMLInputElement>('input[type=number]')
        const range = row.querySelector<HTMLInputElement>('input[type=range]')
        if (!number || !range) continue
        const min = Number(range.min)
        const max = Number(range.max)
        const value = linkedNumber(raw, min, max, Number(range.step))
        if (value === undefined) continue
        number.defaultValue = range.defaultValue = String(value)
        range.style.backgroundSize = `${((value - min) / (max - min)) * 100}% 100%`
      }
    },
    { once: true },
  )
}
