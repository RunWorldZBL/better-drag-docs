import { globSync, readFileSync } from 'node:fs'

const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const locales = json('config/locales.json').locales
const reference = globSync('src/content/reference/*.json')
  .sort()
  .flatMap((file) => Object.values(json(file)))
export const regions = { 'zh-CN': 'SC', 'zh-TW': 'TC', ja: 'JP', ko: 'KR' }
export const languages = Object.keys(locales)
export const modules = ['motion', 'tools', 'transform', 'sort', 'studio']
export const characters = (value) => [...new Set(value)].sort().join('')
export const previewWords = /^(tools\.|demo\.|p\.(angle|progress)$|lab\.keyboard$|settings\.hue$)/
export const archiveWords =
  /^(hint\.|opt\.|p\.(inertia|bounce|snap|bounded)$|lab\.(resetAll|unbounded|reduced|stopOnRelease)$)/
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')
export const cjk = (value) =>
  characters(
    value.match(
      /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\u30fb\u30fc\uff01-\uff60]/gu,
    ) ?? [],
  )
const text = (object, match) =>
  Object.entries(object)
    .filter(([key]) => match.test(key))
    .map(([, value]) => value)
    .join('')

// Glyphs appearing in more than one group are assigned to the earliest group.
// Keep the shared navigation separate from topic-specific labels and reference text.
export function corpus(locale) {
  const words = json(`src/locales/${locale}.json`)
  const guide = json(`src/content/guide/${locale}.json`)
  const labels = Object.fromEntries(
    modules.map((module) => [
      module,
      ['motion', 'tools'].includes(module)
        ? ''
        : Object.values(json(`src/examples/${module}/labels.json`)[locale]).join(''),
    ]),
  )
  const index = languages.indexOf(locale)
  const notes = reference.map((note) => note.text[index]).join('')
  const demo = text(words, previewWords) + text(words, archiveWords)
  const groups = {
    shell: text(
      words,
      /^(nav\.(skip|guide|examples|recipes|showcase|lab|api|inspector|performance|versions|search)|footer\..*|common\.(copy|menu))$/,
    ),
    home: text(
      words,
      /^(nav\.performance$|guide\.frameworks$|home\.(?!grip|disc|flower)|demo\.(free|inertia|snap|board)$)/,
    ),
    start:
      JSON.stringify(guide.start) +
      guide.react.title +
      text(words, /^(guide\.|common\.(run|toc|next|bookmark|bookmarked|previous)$)/),
    lab: text(
      words,
      /^(lab\.|group\.|demo\.|common\.(reset|share|download)|p\.(axis|angle|sensitivity|inertia|bounce|snap|bounded|grid|snapThreshold)|hint\.(free|board)|opt\.(free|x|y|lock|dynamic|angle))/,
    ),
    sort:
      labels.sort +
      text(words, /^(p\.(multiple|copy|gripOnly|capacity)|hint\.(virtual|tree|drop|grid|files))/),
    motion: demo + text(words, /^p\./) + labels.studio + labels.transform,
    guide: JSON.stringify(guide),
    api: notes + text(words, /^(ref\.|common\.)/),
    ui:
      JSON.stringify(words) +
      JSON.stringify(json('src/content/versions.json')[locale]) +
      JSON.stringify(json('src/content/collections.json')[locale]) +
      JSON.stringify(json('src/content/local-performance.json')[locale]) +
      JSON.stringify(json('src/content/performance.json')[locale]),
  }
  const all = Object.values(groups).join('') + locales[locale]
  return {
    all: cjk(all),
    groups: Object.fromEntries(Object.entries(groups).map(([key, value]) => [key, cjk(value)])),
    menu: cjk(locales[locale]),
    native: characters(ascii + '…·' + text(words, /^demo\./)),
    downloads: Object.fromEntries(modules.map((module) => [module, cjk(demo + labels[module])])),
  }
}
if (import.meta.main) {
  console.log(JSON.stringify(Object.fromEntries(languages.map((l) => [l, corpus(l)]))))
}
