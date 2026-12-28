import { catalog, type DemoId, type Module } from '../examples/catalog.ts'

type Recipe = {
  id: DemoId
  guide: string
  api: string
  query: string
  alternative?: string
}

export const recipes = [
  {
    id: 'nested',
    guide: 'nesting',
    api: 'HandoffOptions',
    query: '?distance=90&handoff=continuous',
    alternative: '?distance=90&handoff=discrete',
  },
  {
    id: 'preview',
    guide: 'extensions',
    api: 'createPreviewQueue',
    query: '?compareKeys=true&flushOnRelease=true',
  },
  {
    id: 'board',
    guide: 'sorting',
    api: 'sortable',
    query: '?gripOnly=true&multiple=true&capacity=4',
  },
] as const satisfies readonly Recipe[]

export const showcases = [
  'transform',
  'photo',
  'timeline',
  'orbit',
] as const satisfies readonly DemoId[]
export type Spotlight = (typeof showcases)[number]
export function spotlight(query: string): Spotlight {
  const demo = new URLSearchParams(query).get('demo')
  return showcases.find((id) => id === demo) ?? showcases[0]
}

// One representative loads each family once. The static renderer uses
// the same keys for the initial skeleton styles before hydration.
export function collectionModules(page: 'recipes' | 'showcase') {
  const ids = page === 'recipes' ? recipes.map((r) => r.id) : showcases
  const modules = new Map<Module, DemoId>()
  for (const id of ids) modules.set(catalog[id].module, id)
  return modules
}
