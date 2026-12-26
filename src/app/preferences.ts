export interface Preferences {
  theme: 'light' | 'dark' | 'system'
  accent: string
  layout: 'top' | 'side' | 'mixed'
  width: 'reading' | 'wide'
  density: 'compact' | 'comfortable'
  scale: number
  contrast: boolean
  reduce: boolean
}
export const initial: Preferences = {
  theme: 'system',
  accent: '#314bde',
  layout: 'mixed',
  width: 'reading',
  density: 'comfortable',
  scale: 100,
  contrast: false,
  reduce: false,
}
export const validHex = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
export function parsePreferences(raw: string): Preferences {
  let data: Partial<Preferences>
  try {
    data = JSON.parse(raw)
  } catch {
    return { ...initial }
  }
  const result = { ...initial }
  if (!data || typeof data !== 'object') return result
  if (validHex(data.accent)) result.accent = data.accent
  if (data.theme && ['light', 'dark', 'system'].includes(data.theme)) result.theme = data.theme
  if (data.layout && ['top', 'side', 'mixed'].includes(data.layout)) result.layout = data.layout
  if (data.width === 'wide') result.width = 'wide'
  if (data.density === 'compact') result.density = 'compact'
  if (data.scale && [90, 100, 110, 120, 130].includes(data.scale)) result.scale = data.scale
  result.contrast = data.contrast === true
  result.reduce = data.reduce === true
  return result
}
const channels = (value: string) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16))
export const toHex = (values: number[]) =>
  '#' +
  values
    .map((n) =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
export function blend(hex: string, channel: number, amount: number) {
  return toHex(channels(hex).map((value) => value + (channel - value) * amount))
}
function luminance(hex: string) {
  const weights = [0.2126, 0.7152, 0.0722]
  return channels(hex).reduce((sum, c, i) => {
    const x = c / 255
    return sum + (weights[i] ?? 0) * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
  }, 0)
}
export function contrastRatio(a: string, b: string) {
  const first = luminance(a),
    second = luminance(b)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}
export function accentFor(value: string, dark: boolean, high = false) {
  const text = dark ? '#111218' : '#ffffff'
  const surface = dark ? '#202125' : '#fafaf8'
  const target = high ? 7 : 4.7
  const background = (color: string) => blend(color, dark ? 23 : 255, dark ? 0.82 : 0.9)
  let color = value
  for (let i = 1; i <= 100; i++) {
    if (
      Math.min(
        contrastRatio(color, surface),
        contrastRatio(color, background(color)),
        contrastRatio(color, text),
      ) >= target
    )
      break
    color = blend(value, dark ? 255 : 0, i / 100)
  }
  return { color, text, ratio: contrastRatio(color, surface), tint: background(color) }
}
export function isDark(theme: Preferences['theme'], systemDark: boolean) {
  return theme === 'dark' || (theme === 'system' && systemDark)
}
export function applyPreferences(prefs: Preferences, dark: boolean) {
  const r = document.documentElement
  const { color, text, tint } = accentFor(prefs.accent, dark, prefs.contrast)
  r.dataset.mode = dark ? 'dark' : 'light'
  r.dataset.contrast = String(prefs.contrast)
  r.dataset.reduce = String(prefs.reduce)
  r.dataset.layout = prefs.layout
  r.dataset.width = prefs.width
  r.dataset.density = prefs.density
  r.style.setProperty('--accent', color)
  r.style.setProperty('--on-accent', text)
  r.style.setProperty('--tint', tint)
  r.style.setProperty('--font-scale', String(prefs.scale / 100))
}
export function readSetting(key: string) {
  if (typeof window === 'undefined') return ''
  try {
    return localStorage.getItem(`better-drag.${key}`) ?? ''
  } catch {
    return ''
  }
}
export function sideWidth() {
  return Math.max(212, Math.min(390, Number(readSetting('side-width')) || 262))
}
export function saveSetting(key: string, text: string) {
  try {
    localStorage.setItem(`better-drag.${key}`, text)
  } catch {
    /* private mode can still use in-memory preferences */
  }
}
