import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, globSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, posix, relative, resolve, sep } from 'node:path'
import { test } from 'node:test'

const root = dirname(import.meta.dirname)
const read = (path: string) => readFileSync(join(root, path), 'utf8')

test('vendored skill names, directories and file contents match the upstream lock', () => {
  const lock: {
    source: string
    commit: string
    paths: Record<string, string>
    sha256: Record<string, string>
  } = JSON.parse(read('.agents/skills.lock.json'))
  assert.equal(lock.source, 'https://github.com/mattpocock/skills')
  assert.match(lock.commit, /^[0-9a-f]{40}$/)
  const upstream = `${lock.source}/tree/${lock.commit}`
  assert.ok(read('docs/agents/workflow.md').includes(upstream), upstream)
  const skills = join(root, '.agents/skills')
  const directories = new Set<string>()
  const hashes: Record<string, string> = {}
  for (const entry of readdirSync(skills, { recursive: true, withFileTypes: true })) {
    const file = join(entry.parentPath, entry.name)
    const path = relative(skills, file).split(sep).join('/')
    if (entry.isDirectory()) directories.add(path)
    else {
      assert.ok(entry.isFile(), path)
      hashes[path] = createHash('sha256').update(readFileSync(file)).digest('hex')
    }
  }
  assert.deepEqual(hashes, lock.sha256)
  const expected = new Set<string>()
  for (const path of Object.keys(lock.sha256)) {
    for (let dir = posix.dirname(path); dir !== '.'; dir = posix.dirname(dir)) {
      expected.add(dir)
    }
  }
  assert.deepEqual(directories, expected)
  assert.deepEqual(readdirSync(skills).sort(), ['LICENSE', ...Object.keys(lock.paths)].sort())
  assert.match(read('.agents/skills/LICENSE'), /^MIT License\r?\n/)
  for (const [name, path] of Object.entries(lock.paths)) {
    assert.match(path, /^skills\/[a-z-]+\/[a-z0-9-]+$/)
    assert.equal(posix.basename(path), name)
    const skill = read(`.agents/skills/${name}/SKILL.md`)
    assert.equal(/^name:\s*(\S+)\s*$/m.exec(skill)?.[1], name)
  }
})

test('repository guidance includes the domain, issue workflow and decision records', () => {
  for (const file of [
    'AGENTS.md',
    'README.md',
    'GLOSSARY.md',
    'docs/agents/domain.md',
    'docs/agents/issue-tracker.md',
  ]) {
    assert.ok(read(file).trim(), file)
  }
  assert.ok(statSync(join(root, 'docs/adr')).isDirectory())
})

test('each triage role maps to the same GitHub label', () => {
  const table = read('docs/agents/triage-labels.md').replaceAll('`', '')
  const rows = table.matchAll(/^\s*\|?\s*([a-z][a-z-]*)\s*\|\s*([a-z-]+)\s*\|/gm)
  const labels = new Map(Array.from(rows, ([, role, label]) => [role, label]))
  for (const role of [
    'needs-triage',
    'needs-info',
    'ready-for-agent',
    'ready-for-human',
    'wontfix',
  ]) {
    assert.equal(labels.get(role), role)
  }
})

test('relative links in project Markdown resolve on disk', () => {
  const pages = globSync(['**/*.md', '.github/**/*.md'], {
    cwd: root,
    exclude: [
      '**/{.agents,.local,node_modules,dist,coverage,build,.artifacts,Pods,DerivedData,test-results,playwright-report}/**',
    ],
  })
  // Inline links, images and reference definitions, excluding code examples.
  const links = /(?:\]\(\s*|^ {0,3}\[[^\]\n]+\]:\s*)(?:<([^>\n]+)>|((?:[^\s()]|\([^()\n]*\))+))/gm
  for (const page of pages) {
    const markdown = read(page)
      .replace(/^(```|~~~).*?^\1\s*$/gms, '')
      .replace(/`[^`\n]*`/g, '')
    for (const match of markdown.matchAll(links)) {
      const target = (match[1] ?? match[2])?.split(/[?#]/, 1)[0]
      if (!target || /^(?:[a-z][\w+.-]*:|\/)/i.test(target)) continue
      const file = resolve(root, dirname(page), decodeURIComponent(target))
      assert.ok(existsSync(file), `${page} → ${target}`)
    }
  }
})
