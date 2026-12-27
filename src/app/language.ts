import languages from '../../config/locales.json' with { type: 'json' }
import { readSetting } from './preferences.ts'

type Locale = keyof typeof languages.locales
const supported = (value: string): value is Locale => Object.hasOwn(languages.locales, value)

export function matchLocale(tags: readonly string[]): Locale {
  for (const tag of tags) {
    try {
      const locale = new Intl.Locale(tag)
      if (locale.language === 'zh') {
        const traditional = locale.script
          ? locale.script === 'Hant'
          : /^(TW|HK|MO)$/.test(locale.region ?? '')
        return traditional ? 'zh-TW' : 'zh-CN'
      }
      if (locale.language === 'pt') return 'pt-BR'
      if (supported(locale.language)) return locale.language
    } catch {
      // A malformed tag should not hide a later supported preference.
    }
  }
  return 'en'
}

export function browserLocale() {
  return matchLocale(navigator.languages?.length ? navigator.languages : [navigator.language])
}

export function preferredLocale(): Locale | undefined {
  const choice = readSetting('language')
  if (choice) return supported(choice) ? choice : undefined
  // Older builds wrote every visit, including the implicit English welcome page.
  const legacy = readSetting('locale')
  return legacy !== 'en' && supported(legacy) ? legacy : undefined
}
