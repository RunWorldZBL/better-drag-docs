import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

interface Chapter {
  title: string
  summary: string
  sections: { id: string; title: string; text: string[]; code?: string }[]
}
const read = <T>(name: string): T =>
  JSON.parse(readFileSync(new URL(`../src/content/guide/${name}.json`, import.meta.url), 'utf8'))
const ids = [
  'start',
  'frameworks',
  'react',
  'native',
  'movement',
  'lifecycle',
  'nesting',
  'gestures',
  'sorting',
  'extensions',
]
test('ten complete guides link to public, version-matched examples', () => {
  const chapters = read<Record<string, Chapter>>('en')
  const snippets = read<Record<string, { source: string; language: string }>>('snippets')
  const used = new Set<string>()
  assert.deepEqual(Object.keys(chapters), ids)
  for (const chapter of Object.values(chapters)) {
    assert.ok(chapter.title.trim() && chapter.summary.trim())
    assert.ok(chapter.sections.length >= 2)
    assert.equal(new Set(chapter.sections.map((s) => s.id)).size, chapter.sections.length)
    for (const section of chapter.sections) {
      assert.ok(section.title.trim() && section.text.length && section.text.every((p) => p.trim()))
      if (!section.code) continue
      used.add(section.code)
      const block = snippets[section.code]
      assert.ok(block, section.code)
      assert.match(block.language, /^(ts|tsx|js|sh|html)$/)
      assert.doesNotMatch(block.source, /\.\.\/|packages\/|better-drag\/[^'"]*\/src/)
    }
  }
  assert.deepEqual([...used].sort(), Object.keys(snippets).sort())
  assert.equal(snippets.install?.source, 'npm install better-drag@{version}')
  assert.ok(
    snippets.script?.source.includes(
      'https://unpkg.com/better-drag@{version}/dist/better-drag.min.js',
    ),
  )
})

test('setup explains browser module resolution and shows the adapter peer requirements', () => {
  const guides = read<Record<'start' | 'react' | 'native', Chapter>>('en')
  const esm = guides.start.sections.find((s) => s.id === 'esm')
  assert.ok(esm?.text.join(' ').includes('`import map`'))
  const { peerDependencies } = JSON.parse(
    readFileSync(new URL(import.meta.resolve('better-drag/package.json')), 'utf8'),
  )
  for (const [chapter, peer] of [
    ['react', 'react'],
    ['native', 'react-native'],
  ] as const) {
    const requirement = `\`${peer} ${peerDependencies[peer]}\``
    assert.ok(guides[chapter].sections[0]?.text.join(' ').includes(requirement), requirement)
  }
})

test('native gesture recognition and midpoint dragging each show the matching component', () => {
  const { native } = read<{ native: Chapter }>('en')
  const snippets = read<Record<string, { source: string }>>('snippets')
  for (const [event, component] of [
    ['onTransform', 'NativeDragView'],
    ['onGesture', 'NativeGestureView'],
  ] as const) {
    const section = native.sections.find((s) => s.text.join(' ').includes(`\`${event}\``))
    assert.ok(section?.code, event)
    const sample = snippets[section.code]
    assert.ok(sample, event)
    assert.match(sample.source, new RegExp(`<${component}\\b`), event)
    assert.ok(section.text.join(' ').includes(`\`${component}\``), event)
    assert.ok(sample.source.includes(event), event)
    if (event === 'onTransform') assert.match(sample.source, /secondPointer:\s*['"]transform['"]/)
  }
})

test('all ten guides preserve section anchors, examples and inline API names', () => {
  const languages = JSON.parse(
    readFileSync(new URL('../config/locales.json', import.meta.url), 'utf8'),
  )
  const en = read<Record<string, Chapter>>('en')
  assert.equal(Object.keys(languages.locales).length, 10)
  for (const locale of Object.keys(languages.locales)) {
    const translated = read<Record<string, Chapter>>(locale)
    assert.deepEqual(Object.keys(translated), ids)
    for (const [name, baseline] of Object.entries(en)) {
      const page = translated[name]
      assert.ok(page)
      assert.ok(page.title.trim() && page.summary.trim())
      assert.deepEqual(
        page.sections.map((s) => [s.id, s.code]),
        baseline.sections.map((s) => [s.id, s.code]),
      )
      for (const [i, expected] of baseline.sections.entries()) {
        const section: Chapter['sections'][number] | undefined = page.sections[i]
        const location = `${locale}/${name}/${expected.id}`
        assert.ok(section, location)
        assert.ok(section.title.trim(), location)
        assert.equal(section.text.length, expected.text.length, location)
        assert.ok(
          section.text.every((p) => p.trim() && p.split('`').length % 2 === 1),
          location,
        )
        if (locale !== 'en') assert.notDeepEqual(section.text, expected.text, location)
        const symbols = (lines: string[]) =>
          lines.flatMap((line) => line.match(/`[^`]+`/g) ?? []).sort()
        assert.deepEqual(symbols(section.text), symbols(expected.text), location)
      }
    }
  }
})
