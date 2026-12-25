import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import api from '../src/generated/api.json' with { type: 'json' }
import artifact from '../vendor/artifact.json' with { type: 'json' }

const root = resolve(import.meta.dirname, '..')
const installed = createRequire(import.meta.url)('better-drag/package.json')
assert.equal(installed.version, artifact.version)

// Stage the exact copied files inside this checkout so ordinary package resolution applies.
// Numeric prefixes keep Draggable and draggable distinct on case-insensitive volumes.
export async function withExamples(entries, run) {
  const parent = join(root, '.artifacts/reference-run')
  mkdirSync(parent, { recursive: true })
  const dir = mkdtempSync(join(parent, 'modules-'))
  const modules = []
  const content = new Map()
  try {
    for (const { name, entry, members } of api) {
      if (!entries.includes(entry)) continue
      const group = entry.split('/')[1]
      if (!content.has(group)) {
        const file = join(root, 'src/content/reference', `${group}.json`)
        content.set(group, JSON.parse(readFileSync(file, 'utf8')))
      }
      for (const id of [name, ...members.map((member) => `${name}.${member.name}`)]) {
        const source = content.get(group)[id]?.example
        assert.ok(source?.trim(), id)
        const file = `${modules.length}-${id}.${group === 'react' ? 'tsx' : 'ts'}`
        writeFileSync(join(dir, file), source)
        modules.push({ id, group, file })
      }
    }
    assert.ok(modules.length)
    return await run(dir, modules)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  const entries = [
    'better-drag/core',
    'better-drag/gestures/model',
    'better-drag/dnd/model',
    'better-drag/devtools',
    'better-drag/async',
  ]
  await withExamples(entries, (dir, modules) => {
    // Node 24 strips the types natively. A separate process lets queued timers,
    // unhandled rejections and other late failures surface before reporting success.
    const runner = join(dir, 'run.mjs')
    writeFileSync(runner, modules.map(({ file }) => `await import('./${file}')`).join('\n'))
    execFileSync(process.execPath, ['--unhandled-rejections=strict', runner], {
      timeout: 30000,
      stdio: ['ignore', 'ignore', 'inherit'],
    })
    console.log(
      `${modules.length} shared API modules loaded and executed in Node without DOM (better-drag ${artifact.version}).`,
    )
  })
}
