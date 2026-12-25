import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

test('the site targets the ten approved languages with English as the default', () => {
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
