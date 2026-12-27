import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

test('the site targets the ten approved languages with English as the fallback', () => {
  const { defaultLocale, locales } = JSON.parse(
    readFileSync(new URL('../config/locales.json', import.meta.url), 'utf8'),
  )
  assert.equal(defaultLocale, 'en')
  assert.deepEqual(
    Object.keys(locales).sort(),
    ['en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'fr', 'de', 'pt-BR', 'es', 'ru'].sort(),
  )
  for (const [id, name] of Object.entries(locales)) {
    assert.equal(Intl.getCanonicalLocales(id)[0], id)
    assert(typeof name === 'string' && name.trim().length > 0)
  }
})

test('neutral entry follows the first supported browser language, including regional variants', async () => {
  const { matchLocale } = await import('../src/app/language.ts')
  for (const [tag, expected] of Object.entries({
    'en-GB': 'en',
    'zh-CN': 'zh-CN',
    'zh-SG': 'zh-CN',
    'zh-US': 'zh-CN',
    zh: 'zh-CN',
    'zh-HK': 'zh-TW',
    'zh-MO': 'zh-TW',
    'zh-TW': 'zh-TW',
    'zh-Hant': 'zh-TW',
    'zh-Hans-HK': 'zh-CN',
    'zh-Hant-CN': 'zh-TW',
    'ja-JP': 'ja',
    'ko-KR': 'ko',
    'fr-CA': 'fr',
    'de-AT': 'de',
    'es-MX': 'es',
    'pt-PT': 'pt-BR',
    'ru-RU': 'ru',
  }))
    assert.equal(matchLocale([tag, 'en']), expected, tag)
  assert.equal(matchLocale(['', 'not a tag', 'ar-EG', 'FR-ca', 'de']), 'fr')
  assert.equal(matchLocale(['ar', 'it']), 'en')
  assert.equal(matchLocale([]), 'en')
})
