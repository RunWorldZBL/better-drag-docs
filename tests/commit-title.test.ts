import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { type TestContext, test } from 'node:test'
import { validTitle } from '../tools/commit-title.ts'

test('a title needs a known type and a nonempty subject', () => {
  for (const type of 'feat fix perf refactor docs test build ci chore style revert'.split(' ')) {
    assert.ok(validTitle(`${type}: update examples`), type)
  }
  for (const title of ['fix(core): 修复拖动', 'feat!: change API', 'refactor(web)!: 调整接口']) {
    assert.ok(validTitle(title), title)
  }
  for (const title of ['', 'update', 'other: update', 'fix:   ', 'fix(): update', 'fix:update']) {
    assert.equal(validTitle(title), false, title)
  }
})

function repository(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), 'commit title-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const env = {
    HOME: cwd,
    PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH}`,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(cwd, '.gitconfig'),
  }
  const run = (file: string, ...args: string[]) =>
    execFileSync(file, args, { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim()
  const git = (...args: string[]) => run('git', ...args)
  git('init', '-b', 'main')
  git('config', 'user.name', 'Test')
  git('config', 'user.email', 'test@example.com')
  for (const path of [
    '.githooks',
    '.nvmrc',
    'package.json',
    'tools/commit-title.ts',
    'tools/install-hooks.ts',
  ]) {
    cpSync(join(import.meta.dirname, '..', path), join(cwd, path), { recursive: true })
  }
  const check = (event: object) => {
    const file = join(cwd, 'event.json')
    writeFileSync(file, JSON.stringify(event))
    run(process.execPath, 'tools/commit-title.ts', '--event', file)
  }
  const install = (extra: Record<string, string> = {}) =>
    execFileSync(process.execPath, ['tools/install-hooks.ts'], {
      cwd,
      env: { ...env, ...extra },
      stdio: 'pipe',
    })
  return { cwd, git, check, install }
}

test('installing twice enforces the first line of every Git commit', (t) => {
  const { git, install } = repository(t)
  install()
  install()
  assert.equal(git('config', '--local', 'core.hooksPath'), '.githooks')
  const commit = (message: string) =>
    git('commit', '--allow-empty', '--allow-empty-message', '-m', message)
  commit('fix(core)!: 修复拖动\n\nDetails without a prefix')
  for (const message of ['', 'update', 'update\nfix: second line']) {
    assert.throws(() => commit(message), { status: 1 })
  }
  assert.equal(git('rev-list', '--count', 'HEAD'), '1')
})

test('Git rejects its untyped merge title and accepts an explicitly typed merge', (t) => {
  const { git, install } = repository(t)
  install()
  git('commit', '--allow-empty', '-m', 'chore: start')
  git('switch', '-c', 'topic')
  git('commit', '--allow-empty', '-m', 'feat: support drag')
  git('switch', 'main')
  assert.throws(() => git('merge', '--no-ff', '--no-edit', 'topic'), { status: 1 })
  git('merge', '--abort')
  git('merge', '--no-ff', '-m', 'feat: 合并拖动支持', 'topic')
  assert.equal(git('log', '-1', '--merges', '--format=%s'), 'feat: 合并拖动支持')
})

test('installation preserves an existing hooks directory, including inherited settings', (t) => {
  for (const scope of ['--global', '--local']) {
    const { git, install } = repository(t)
    git('config', scope, 'core.hooksPath', '.custom-hooks')
    install()
    assert.equal(git('config', 'core.hooksPath'), '.custom-hooks')
  }
})

test('installation keeps active hooks in the default Git directory', (t) => {
  const { cwd, git, install } = repository(t)
  mkdirSync(join(cwd, '.git/hooks'), { recursive: true })
  writeFileSync(join(cwd, '.git/hooks/pre-commit'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
  install()
  assert.throws(() => git('commit', '--allow-empty', '-m', 'fix: valid title'), { status: 1 })
})

test('PR checks the title and every new commit, including a merge below the tip', (t) => {
  const { git, check } = repository(t)
  git('commit', '--allow-empty', '-m', 'old untyped history')
  const base = { sha: git('rev-parse', 'HEAD') }
  git('switch', '-c', 'topic')
  git('commit', '--allow-empty', '-m', 'feat: support drag')
  const pr = (title: string) =>
    check({ pull_request: { title, base, head: { sha: git('rev-parse', 'topic') } } })
  pr('feat: support drag')
  assert.throws(() => pr('support drag'), { status: 1 })

  git('switch', '-c', 'nested')
  git('commit', '--allow-empty', '-m', 'test: cover drag')
  git('switch', 'topic')
  git('merge', '--no-ff', '--no-edit', 'nested')
  git('commit', '--allow-empty', '-m', 'docs: describe drag')
  git('switch', 'main')
  assert.throws(() => pr('feat: support drag'), { status: 1 })
})

test('push checks the actual merge title and ignores earlier history', (t) => {
  const { git, check } = repository(t)
  git('commit', '--allow-empty', '-m', 'old untyped history')
  const before = git('rev-parse', 'HEAD')
  const push = () => check({ before, after: git('rev-parse', 'HEAD') })
  git('switch', '-c', 'topic')
  git('commit', '--allow-empty', '-m', 'feat: support drag')
  git('switch', 'main')
  git('merge', '--no-ff', '-m', 'manually edited merge title', 'topic')
  assert.throws(push, { status: 1 })
  git('commit', '--amend', '--allow-empty', '-m', 'feat: support drag (#1)')
  push()
})

test('installation does not follow a Git environment into a different repository', (t) => {
  const root = repository(t)
  const other = repository(t)
  root.install({ GIT_DIR: join(other.cwd, '.git'), GIT_WORK_TREE: other.cwd })
  assert.throws(() => other.git('config', '--local', '--get', 'core.hooksPath'), { status: 1 })
})
