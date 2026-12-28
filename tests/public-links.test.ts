import assert from 'node:assert/strict'
import test from 'node:test'
import { canonical, sitemap } from '../tools/public-links.ts'

test('public metadata resolves real pages and collapses the two index aliases', () => {
  const root = '/better-drag-site/v/1.0.0/zh-CN/'
  assert.equal(canonical(root + 'guide/'), canonical(root + 'guide/start/'))
  assert.equal(canonical(root + 'lab/'), canonical(root + 'lab/free/'))
  assert.equal(canonical(root + 'recipes/'), 'https://runworldzbl.github.io' + root + 'recipes/')
  const result = sitemap([root + 'lab/', root + 'lab/free/', root + 'showcase/'])
  assert.equal(result.split('<loc>').length - 1, 2)
  for (const foreign of [
    'https://example.org/',
    '/v/1.0.0/zh-CN/',
    '//example.org/',
    '/better-drag-site/../x/',
    root + '?test',
    root + '#nested',
  ])
    assert.throws(() => canonical(foreign))
})
