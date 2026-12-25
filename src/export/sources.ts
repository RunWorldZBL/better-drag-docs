import { getDemo, type Module } from '../examples/catalog.ts'
import type { ExampleAssets } from './project.ts'

// Navigation and standalone downloads prepare only the requested family.
const cache: Record<string, ExampleAssets> = {}
const load = import.meta.glob<ExampleAssets>('../../.artifacts/examples/*.source.json', {
  import: 'default',
})
const file = (module: Module) => `../../.artifacts/examples/${module}.source.json`
export function sourceFor(module: Module) {
  return cache[file(module)]
}
export async function loadSource(id: string) {
  const path = file(getDemo(id).module)
  if (cache[path]) return
  const read = load[path]
  if (!read) throw new Error('Run node tools/prepare-examples.mjs')
  cache[path] = await read()
}
