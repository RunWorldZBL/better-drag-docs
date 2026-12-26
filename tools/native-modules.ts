import assert from 'node:assert/strict'
import { isAbsolute, relative, sep } from 'node:path'

export function checkNativeModules(app: string, entry: string, modules: Set<string>) {
  assert.ok(modules.has(entry), 'Missing installed native entry')
  for (const file of modules) {
    // Ignore the checkout name without hiding a second copy outside the consumer.
    const local = relative(app, file)
    const outside = isAbsolute(local) || local.startsWith(`..${sep}`)
    const parts = (outside ? file : local).split(sep)
    if (!parts.includes('better-drag')) continue
    assert.ok(
      !outside &&
        parts[0] === 'node_modules' &&
        parts[1] === 'better-drag' &&
        parts.lastIndexOf('better-drag') === 1,
      'Unexpected library path',
    )
  }
}
