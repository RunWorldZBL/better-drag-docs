import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { collectionFallback, newestVersionFirst } from '../src/app/version.ts'

test('archives without recipes or showcase offer the examples landing page', () => {
  for (const page of ['recipes', 'showcase']) {
    for (let i = 0; i <= 4; i++)
      assert.equal(collectionFallback(page, `1.0.0-dev.${i}`), 'examples')
    assert.equal(collectionFallback(page, '1.0.0'), undefined)
    assert.equal(collectionFallback(page, '1.1.0'), undefined)
  }
  assert.equal(collectionFallback('guide', '1.0.0-dev.1'), undefined)
  assert.equal(collectionFallback('guide', '1.0.0-dev.1', 'frameworks'), 'guide')
  assert.equal(collectionFallback('guide', '1.0.0', 'frameworks'), undefined)
})

test('archived API links never confuse the Vue composable with the React hook', () => {
  for (const version of ['1.0.0-dev.0', '1.0.0-dev.4', '1.0.0']) {
    for (const id of ['vue-useDrag', 'vDrag', 'DragOptionsSource', 'useDragEffect']) {
      assert.equal(collectionFallback('api', version, id), 'api')
      assert.equal(collectionFallback('api', '1.1.0-dev.0', id), undefined)
    }
    assert.equal(collectionFallback('api', version, undefined, '#module-vue'), 'api')
    assert.equal(collectionFallback('api', version, 'useDrag'), undefined)
  }
})

test('recipe links select the settings promised in their instructions', async () => {
  const { recipes } = await import('../src/collections/catalog.ts')
  const { decode } = await import('../src/examples/catalog.ts')
  assert.deepEqual(
    recipes.map(({ id }) => id),
    ['nested', 'preview', 'board'],
  )
  const [nested, preview, board] = recipes
  for (const mode of ['continuous', 'discrete'] as const) {
    const settings = decode(nested.id, mode === 'continuous' ? nested.query : nested.alternative)
    assert.equal(settings.handoff, mode)
    assert.equal(settings.distance, 90)
  }
  const queue = decode(preview.id, preview.query)
  assert.equal(queue.compareKeys, true)
  assert.equal(queue.flushOnRelease, true)
  const options = decode(board.id, board.query)
  assert.equal(options.multiple, true)
  assert.equal(options.gripOnly, true)
  assert.equal(options.capacity, 4)
})

test('unknown showcase queries fall back to the featured demo, never a private link', async () => {
  const { spotlight, showcases } = await import('../src/collections/catalog.ts')
  for (const id of showcases) assert.equal(spotlight(`?demo=${id}`), id)
  assert.equal(spotlight('?demo=https://example.org'), 'transform')
  assert.equal(spotlight('?demo=__proto__'), 'transform')
})

test('community entries require complete, localized, safe public listings', async () => {
  const { checkProjects, projects } = await import('../src/collections/projects.ts')
  const { locales } = JSON.parse(readFileSync('config/locales.json', 'utf8'))
  const description = Object.fromEntries(Object.keys(locales).map((l) => [l, 'Example']))
  const example = {
    name: 'Example',
    url: 'https://example.org/project',
    version: '1.0.0',
    description,
  }
  checkProjects(projects)
  checkProjects([example])
  for (const url of [
    'javascript:alert(1)',
    'https://secret@example.org/',
    '/relative',
    'http://example.org/',
    'https://127.0.0.1/',
  ]) {
    assert.throws(() => checkProjects([{ ...example, url }]))
  }
  assert.throws(() => checkProjects([example, example]))
  assert.throws(() => checkProjects([{ ...example, description: {} }]))
  assert.throws(() => checkProjects([{ ...example, version: 'latest' }]))
})

test('each locale has its own navigation, recipe instructions and submission guidance', () => {
  const copy = JSON.parse(readFileSync('src/content/collections.json', 'utf8'))
  const { locales } = JSON.parse(readFileSync('config/locales.json', 'utf8'))
  assert.deepEqual(Object.keys(copy).sort(), Object.keys(locales).sort())
  for (const key of Object.keys(locales)) {
    const nav = JSON.parse(readFileSync(`src/locales/${key}.json`, 'utf8'))
    assert.ok(nav['nav.recipes'] && nav['nav.showcase'])
    assert.deepEqual(Object.keys(copy[key]).sort(), Object.keys(copy.en).sort())
    for (const text of Object.values(copy[key])) assert.ok(typeof text === 'string' && text.trim())
    if (key !== 'en') assert.notEqual(copy[key].recipesLead, copy.en.recipesLead)
    assert.match(copy[key].nestedSteps, /130/)
    assert.match(copy[key].starterSteps, /npm ci.*npm run dev/)
  }
})

test('the stable archive precedes previews of the same release', () => {
  assert.deepEqual(
    ['1.0.0-dev.2', '1.0.0', '1.0.0-dev.10', '1.1.0-dev.0'].sort(newestVersionFirst),
    ['1.1.0-dev.0', '1.0.0', '1.0.0-dev.10', '1.0.0-dev.2'],
  )
})
