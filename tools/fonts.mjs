import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import subsetFont from 'subset-font'
import { cjk as cjkText, corpus, languages, modules, regions } from './font-text.mjs'

const input = 'vendor/fonts'
const output = '.artifacts/fonts'
const coverage = JSON.parse(readFileSync(`${input}/coverage.json`, 'utf8'))
const read = (file) => readFileSync(`${input}/${file}`)
const write = (file, value) => writeFileSync(`${output}/${file}`, value)
const digest = (value) => createHash('sha256').update(value).digest('hex')
const web = [
  ['sans', 'BD Sans', '200 800'],
  ['display', 'BD Display', '300 700'],
  ['mono', 'BD Mono', '400'],
  ['cyrillic', 'BD Cyrillic', '200 800'],
  ['math', 'BD Math', '400'],
  ['indices', 'BD Indices', '400'],
]
const latin = ['spacegrotesk', 'manrope', 'ibmplexmono']
export const notices = [...latin, 'notosanssc', 'notosans', 'notosansmath'].map(
  (name) => `${input}/${name}-OFL.txt`,
)

function range(text) {
  const points = [...text].map((c) => c.codePointAt(0)).sort((a, b) => a - b)
  const parts = []
  for (let i = 0; i < points.length; i++) {
    const start = points[i]
    while (points[i + 1] === points[i] + 1) i++
    parts.push(
      'U+' + start.toString(16) + (start === points[i] ? '' : '-' + points[i].toString(16)),
    )
  }
  return parts.join(',')
}
function face(family, weight, url, text) {
  return `@font-face{font-family:"${family}";font-style:normal;font-display:swap;font-weight:${weight};src:url("${url}") format("woff2");unicode-range:${range(text)}}`
}

// Reuse the same tokens for exported examples (file://) and the live website.
const tokens = `:root {
  --support: "BD Math","BD Indices";
  --body: "BD Sans","BD Cyrillic",var(--cjk,var(--support)),system-ui,sans-serif;
  --display: "BD Display",var(--body);
  --mono: "BD Mono","BD Sans","BD Cyrillic",var(--cjk,var(--support)),monospace;
}`
const data = (buffer) => 'data:font/woff2;base64,' + buffer.toString('base64')
function check(file, text) {
  const missing = [...text].filter((c) => !coverage[file]?.includes(c))
  if (missing.length)
    throw Error(
      `${file} needs ${missing.join('')}. Refresh vendor/fonts with tools/refresh-fonts.py`,
    )
}
async function cut(buffer, text) {
  const path = `${output}/cache/450-${digest(buffer)}-${digest(text)}.woff2`
  if (existsSync(path)) return readFileSync(path)
  const result = await subsetFont(buffer, text, {
    targetFormat: 'woff2',
    noHinting: true,
    variationAxes: { wght: 450 },
    preserveNameIds: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  })
  writeFileSync(path, result)
  return result
}

// An article mixes vocabulary from many UI shards. For a direct visit, put
// one face with exactly the rendered characters after the shared declarations.
// Native unicode-range selection still handles subsequent pages and dialogs.
const sources = new Map()
export async function articleFont(locale, html, emit) {
  const region = regions[locale]
  if (!region) return ''
  const chars = cjkText(html.replace(/<[^>]+>/g, ''))
  if (!chars) return ''
  check(region + '.woff2', chars)
  if (!sources.has(region)) sources.set(region, read(region + '.woff2'))
  const bytes = await cut(sources.get(region), chars)
  const path = emit(`article-${region}-${digest(bytes).slice(0, 8)}.woff2`, bytes)
  return '<style>' + face('BD ' + region, '400', path, chars) + '</style>'
}

export async function prepareFonts() {
  for (const dir of ['web', 'export', 'cache']) mkdirSync(`${output}/${dir}`, { recursive: true })
  const rules = [tokens]
  const embedded = new Map()
  for (const [key, family, weight] of web) {
    const name = key + '.woff2'
    const bytes = read(name)
    write('web/' + name, bytes)
    rules.push(face(family, weight, './' + name, coverage[name]))
    embedded.set(key, face(family, weight, data(bytes), coverage[name]))
  }
  const licenses = latin.map((name) => read(name + '-OFL.txt').toString())
  for (const locale of languages) {
    const words = corpus(locale)
    const region = regions[locale]
    const cjk = region && read(region + '.woff2')
    const local = region ? `--cjk:"BD ${region}",var(--support)` : ''
    if (cjk) {
      check(region + '.woff2', words.all)
      const regional = [`:root[lang="${locale}"]{${local}}`]
      // Navigation names use their own tiny faces so opening the language menu
      // never downloads an entire script or relies on the current page language.
      const label = `menu-${region}.woff2`
      write('web/' + label, await cut(cjk, words.menu))
      rules.push(face('BD Menu ' + region, '400', './' + label, words.menu))
      rules.push(`.language-list [lang="${locale}"]{font-family:"BD Menu ${region}",var(--body)}`)
      const seen = new Set()
      for (const [group, chars] of Object.entries({ ...words.groups, other: words.all })) {
        const text = [...chars].filter((c) => !seen.has(c)).join('')
        if (!text) continue
        for (const c of text) seen.add(c)
        const name = `cjk-${region}-${group}.woff2`
        write('web/' + name, await cut(cjk, text))
        regional.push(face('BD ' + region, '400', './' + name, text))
      }
      write('web/lang-' + locale + '.css', regional.join('\n'))
    }
    const native = locale + '-native.ttf'
    check(native, words.native)
    write('export/' + native, read(native))
    const license = [
      'Better Drag subsets of Space Grotesk, Manrope and IBM Plex Mono.',
      ...licenses,
    ]
    if (cjk) license.push('Noto Sans ' + region, read('notosanssc-OFL.txt').toString())
    write(`export/${locale}-license.txt`, license.join('\n\n'))
    const common = ['sans', 'display', 'mono', ...(locale === 'ru' ? ['cyrillic'] : [])].map(
      (key) => embedded.get(key),
    )
    for (const module of modules) {
      const css = [tokens, ...common]
      if (cjk) {
        const chars = words.downloads[module]
        css.push(`:root{${local}}`, face('BD ' + region, '400', data(await cut(cjk, chars)), chars))
      }
      write(`export/${locale}-${module}.css`, css.join('\n'))
    }
  }
  write('web/site.css', rules.join('\n'))
}
if (import.meta.main) await prepareFonts()
