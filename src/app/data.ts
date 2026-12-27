import english from '../content/guide/en.json'
import snippets from '../content/guide/snippets.json'
import { type Locale, publicPreview, release } from './context.tsx'
import { dictionary } from './locales.ts'
export type Topic = keyof typeof english
export type Guide = {
  title: string
  summary: string
  sections: { id: string; title: string; text: string[]; code?: string }[]
}
export const topics = Object.keys(english) as Topic[]
export const guideLinks: Record<Topic, { id: string; api: string; icon: string }> = {
  start: { id: 'free', api: 'drag', icon: 'rocket-2-line' },
  react: { id: 'controlled', api: 'useDrag', icon: 'reactjs-line' },
  native: { id: 'multi', api: 'NativeDragView', icon: 'smartphone-line' },
  movement: { id: 'inertia', api: 'DragOptions', icon: 'speed-line' },
  lifecycle: { id: 'controlled', api: 'DragSession', icon: 'restart-line' },
  nesting: { id: 'nested', api: 'HandoffOptions', icon: 'stack-line' },
  gestures: { id: 'transform', api: 'gestures', icon: 'fingerprint-line' },
  sorting: { id: 'board', api: 'sortable', icon: 'list-ordered-2' },
  extensions: { id: 'preview', api: 'DragPlugin', icon: 'plug-line' },
}
export function topic(id: string) {
  return Object.hasOwn(english, id) ? (id as Topic) : 'start'
}
const guides: Record<string, Record<Topic, Guide>> = import.meta.env.SSR || import.meta.env.DEV
  ? import.meta.glob<Record<Topic, Guide>>('../content/guide/*.json', {
      eager: true,
      import: 'default',
    })
  : {}
const load = import.meta.glob<Record<Topic, Guide>>(
  ['../content/guide/*.json', '!../content/guide/en.json', '!../content/guide/snippets.json'],
  { import: 'default' },
)
export async function loadArticle(locale: Locale) {
  if (locale === 'en') return
  const path = `../content/guide/${locale}.json`
  if (guides[path]) return
  const read = load[path]
  if (!read) throw new Error(`Missing guide ${locale}`)
  guides[path] = await read()
}
export function articles(locale: Locale): Record<Topic, Guide> {
  const docs = guides[`../content/guide/${locale}.json`] ?? english
  if (!publicPreview) return docs
  const t = dictionary(locale)
  const sections = docs.start.sections.map((section) =>
    section.id === 'setup'
      ? { id: 'setup', title: t('versions.preview'), text: [t('versions.online')] }
      : section,
  )
  return { ...docs, start: { ...docs.start, sections } }
}
export function snippet(id: string) {
  const item = snippets[id as keyof typeof snippets]
  return item
    ? { language: item.language, source: item.source.replaceAll('{version}', release.version) }
    : null
}
const packages: Record<string, string> = import.meta.env.SITE_MOUNT
  ? {}
  : import.meta.glob<string>('../../vendor/**/*.tgz', {
      query: '?url',
      eager: true,
      import: 'default',
    })
export const tarball =
  Object.entries(packages).find(([key]) => key.endsWith(`/${release.filename}`))?.[1] ?? ''
