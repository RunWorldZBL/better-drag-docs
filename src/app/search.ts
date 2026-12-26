import { pinyin } from 'pinyin-pro'
import { catalog, ids, parameterLabelKey } from '../examples/catalog.ts'
import { type Locale, type Page, pages, type Translate } from './context.tsx'
import { articles, snippet, topics } from './data.ts'
import { describe, notes, symbols } from './reference.ts'

import { normalize, type SearchItem } from './search-query.ts'

function romanize(input: string) {
  const chunks = input.match(/[\u3400-\u9fff]+/g)
  if (!chunks) return ''
  return chunks
    .map((chunk) => {
      const output = pinyin(chunk, { toneType: 'none', type: 'array' })
      return `${output.join('')} ${output.map((word) => word[0]).join('')}`
    })
    .join(' ')
}

export function createIndex(locale: Locale, t: Translate) {
  const items: SearchItem[] = []
  const add = (
    page: Page,
    id: string,
    anchor: string,
    label: string,
    detail: string,
    body = '',
  ) => {
    const aliases = locale.startsWith('zh') ? romanize(`${label} ${detail.slice(0, 62)}`) : ''
    items.push({
      page,
      id,
      anchor,
      label,
      detail,
      content: normalize([page, id, label, detail, body, anchor, aliases].join(' ')),
      aliases,
    })
  }
  const docs = articles(locale)
  for (const key of topics) {
    const doc = docs[key]
    add('guide', key, '', doc.title, doc.summary, t(`guide.${key}`))
    for (const section of doc.sections)
      add(
        'guide',
        key,
        section.id,
        section.title,
        doc.title,
        [...section.text, section.code ? snippet(section.code)?.source : ''].join(' '),
      )
  }
  for (const id of ids) {
    const demo = catalog[id]
    add(
      'lab',
      id,
      '',
      t(`demo.${id}`),
      t(`hint.${id}`),
      [
        t(`group.${demo.group}`),
        demo.entry,
        ...Object.keys(demo.options).map((key) => `${key} ${t(parameterLabelKey(id, key))}`),
      ].join(' '),
    )
  }
  for (const s of symbols) {
    add(
      'api',
      s.name,
      '',
      s.name,
      describe(s.name, locale, s.description),
      [s.entry, s.definition, notes[s.name]?.example].join(' '),
    )
    for (const field of s.members) {
      const key = `${s.name}.${field.name}`
      add(
        'api',
        s.name,
        key,
        key,
        describe(key, locale, field.description),
        [field.signature, notes[key]?.example, s.entry].join(' '),
      )
    }
  }
  for (const page of pages) add(page, '', '', t(`nav.${page}`), 'Better Drag', page)
  return items
}
