import { pinyin } from 'pinyin-pro'
import { recipes } from '../collections/catalog.ts'
import collections from '../content/collections.json'
import localPerformance from '../content/local-performance.json'
import metrics from '../content/performance.json'
import { catalog, ids } from '../examples/catalog.ts'
import {
  type Locale,
  type Page,
  pages,
  publicPreview,
  release,
  type Translate,
} from './context.tsx'
import { articles, snippet, stableInstall, topics } from './data.ts'
import { describe, exportName, notes, symbols } from './reference.ts'
import { releaseNotes } from './release-notes.ts'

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
        [
          ...section.text,
          section.code ? snippet(section.code)?.source : '',
          section.code === 'install' ? stableInstall : '',
        ].join(' '),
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
        ...Object.keys(demo.options).map((key) => `${key} ${t(`p.${key}`)}`),
      ].join(' '),
    )
  }
  for (const s of symbols) {
    add(
      'api',
      s.name,
      '',
      exportName(s) === 'useDrag'
        ? `useDrag · ${s.entry.endsWith('/vue') ? 'Vue' : 'React'}`
        : exportName(s),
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
  const { history, migration } = releaseNotes(locale, release.version, publicPreview)
  const version = `v${release.version}`
  add(
    'versions',
    '',
    'changes',
    t('versions.changes'),
    version,
    [t('versions.stable'), ...history].join(' '),
  )
  if (migration) add('versions', '', 'migration', t('versions.migration'), version, migration)
  const collection = collections[locale]
  for (const item of recipes) {
    const label = collection[`${item.id}Title`]
    add(
      'recipes',
      '',
      'recipe-' + item.id,
      label,
      t('nav.recipes'),
      [
        item.api,
        collection[`${item.id}Steps`],
        collection[`${item.id}Note`],
        t(`demo.${item.id}`),
      ].join(' '),
    )
  }
  add('recipes', '', 'starters', collection.starters, t('nav.recipes'), collection.starterSteps)
  add(
    'showcase',
    '',
    'community',
    collection.community,
    t('nav.showcase'),
    collection.submit + ' ' + collection.permission,
  )
  const stats = metrics[locale]
  const local = localPerformance[locale]
  add(
    'performance',
    '',
    'bundles',
    t('perf.size'),
    stats.installSize,
    [
      stats.installHint,
      stats.entrySize,
      stats.sizeHint,
      'npm gzip KiB core Web React Vue better-drag/core better-drag/react better-drag/vue',
    ].join(' '),
  )
  add(
    'performance',
    '',
    'compare',
    stats.compare,
    stats.intro,
    [
      'P50 P95 P99',
      stats.lead,
      stats.drag,
      stats.pan,
      stats.moveTime,
      stats.releaseTime,
      stats.mountMs,
      stats.startMs,
      stats.destroyMs,
      stats.phases,
      stats.phaseMethod,
      stats.releaseMethod,
      stats.list,
      stats.grid,
      stats.cross,
      stats.virtual,
      stats.definition,
    ].join(' '),
  )
  add(
    'performance',
    '',
    'display',
    stats.device,
    stats.deviceIntro,
    '60 Hz 120 Hz 144 Hz requestAnimationFrame',
  )
  add(
    'performance',
    '',
    'peers',
    stats.peers,
    stats.peersIntro,
    [
      'interactjs @use-gesture/vanilla',
      stats.reverse,
      stats.layout,
      stats.throttled,
      stats.pinch,
    ].join(' '),
  )
  add('performance', '', 'local', local.title, local.intro, 'benchmark')
  return items
}
