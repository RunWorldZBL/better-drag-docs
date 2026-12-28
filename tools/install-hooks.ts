import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')

function install() {
  // Skip CI, packaged sources and copies nested in another repository.
  if (process.env.CI || !existsSync(resolve(root, '.git'))) return
  // Git can export repository paths to tools invoked from another hook.
  if (
    process.env.GIT_DIR ||
    process.env.GIT_COMMON_DIR ||
    process.env.GIT_WORK_TREE ||
    process.env.GIT_CONFIG
  ) {
    console.warn(
      'Git environment overrides detected. Run node tools/install-hooks.ts from a clean shell.',
    )
    return
  }
  const options = { cwd: root, encoding: 'utf8' } as const
  const current = spawnSync('git', ['config', '--get', 'core.hooksPath'], options)
  if (current.error) throw current.error
  if (current.status === 0) {
    if (current.stdout.trim() !== '.githooks')
      console.warn('Keeping existing core.hooksPath. See docs/agents/git-commits.md.')
    return
  }
  if (current.status !== 1) throw Error(current.stderr)
  const hooks = resolve(
    root,
    execFileSync('git', ['rev-parse', '--git-path', 'hooks'], options).trim(),
  )
  if (existsSync(hooks) && readdirSync(hooks).some((name) => !name.endsWith('.sample'))) {
    console.warn('Keeping existing Git hooks. See docs/agents/git-commits.md.')
    return
  }
  execFileSync('git', ['config', '--local', 'core.hooksPath', '.githooks'], options)
}

install()
