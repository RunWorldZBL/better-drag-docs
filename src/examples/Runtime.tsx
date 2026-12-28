import { memo, useLayoutEffect, useRef } from 'react'
import { useSite } from '../app/context.tsx'
import { catalog, type DemoId, getDemo, type Module, type Settings, type Value } from './catalog.ts'

export type Report = (type: string, data: Settings) => void
type Instance = (() => void) & { update?: (settings: Settings) => void; reset?: () => void }
type Tools = {
  t: (key: string) => string
  emit: Report
  reducedMotion: boolean
  onSettingChange: (key: string, value: Value) => void
}
type Mount = (root: HTMLElement, id: string, settings: Settings, tools: Tools) => Instance
type Labels = Record<string, Record<string, string>>
const mounts = import.meta.glob<Mount>('./*/index.ts', { import: 'mount' })
const translations = import.meta.glob<Labels>('./*/labels.json', { import: 'default' })
const styles = import.meta.glob('./*/style.css')
const loaded = new Map<Module, Mount>()
const words = new Map<Module, Labels>()

export function exampleLabels(module: Module, locale: string) {
  return words.get(module)?.[locale]
}

// The skeleton and the live example share one dictionary. Static rendering
// must not depend on which lab pages happened to populate the export cache.
async function loadLabels(module: Module) {
  if (words.has(module)) return
  const read = translations[`./${module}/labels.json`]
  if (read) words.set(module, await read())
}

async function prepare(module: Module) {
  if (loaded.has(module)) return
  const install = mounts[`./${module}/index.ts`]
  const style = styles[`./${module}/style.css`]
  if (!install || !style) throw new Error(`Missing example module: ${module}`)
  const [mount] = await Promise.all([install(), loadLabels(module), style()])
  loaded.set(module, mount)
}

// Navigation commits only once the target can mount synchronously. The gallery
// needs every family ready because switching filters does not reload the route.
export async function loadRuntime(id?: string) {
  if (import.meta.env.SSR) return id === undefined ? undefined : loadLabels(getDemo(id).module)
  if (id !== undefined) return prepare(getDemo(id).module)
  const modules = new Set(Object.values(catalog).map((item) => item.module))
  await Promise.all([...modules].map(prepare))
}

function noop() {}

export const Runtime = memo(function Runtime({
  id,
  settings,
  emit = noop,
  onSettingChange = noop,
  reset = 0,
}: {
  id: DemoId
  settings: Settings
  emit?: Report
  onSettingChange?: Tools['onSettingChange']
  reset?: number
}) {
  const slot = useRef<HTMLDivElement>(null)
  const { t, route, reduced } = useSite()
  const instance = useRef<Instance | null>(null)
  const last = useRef<Settings | null>(null)
  const current = useRef({ settings, emit, onSettingChange })
  useLayoutEffect(() => {
    current.current = { settings, emit, onSettingChange }
  })
  const locale = route.locale
  const module = catalog[id].module
  const version = [id, locale, reset, reduced].join('/')
  useLayoutEffect(() => {
    const host = slot.current
    if (!host || !version) return
    const mount = loaded.get(module)
    if (!mount) throw new Error(`Example module not loaded: ${module}`)
    const labels = exampleLabels(module, locale)
    const context = {
      t: (key: string) => labels?.[key] ?? t(key),
      emit: (key: string, data: Settings) => current.current.emit(key, data),
      reducedMotion: reduced,
      onSettingChange: (key: string, value: Value) => {
        if (current.current.settings[key] !== value) current.current.onSettingChange(key, value)
      },
    }
    const start = () => {
      if (!host) return
      const opts = { ...current.current.settings }
      if (reduced && id === 'orbit') opts.inertia = false
      last.current = current.current.settings
      instance.current = mount(host, id, opts, context)
    }
    start()
    const refresh = () => {
      instance.current?.()
      start()
    }
    host.addEventListener('refresh-example', refresh)
    return () => {
      host.removeEventListener('refresh-example', refresh)
      instance.current?.()
      instance.current = null
      last.current = null
    }
  }, [version, module, id, locale, t, reduced])
  useLayoutEffect(() => {
    if (last.current === settings) return
    const active = instance.current
    if (active?.update) active.update(settings)
    else slot.current?.dispatchEvent(new Event('refresh-example'))
    last.current = settings
  }, [settings])
  return <div className="runtime" data-runtime={id} ref={slot} />
})
