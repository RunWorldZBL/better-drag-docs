import { memo, useLayoutEffect, useRef } from 'react'
import { useSite } from '../app/context.tsx'
import { catalog, type DemoId, type Module, type Settings, type Value } from './catalog.ts'
import { mount as motion } from './motion/index.ts'
import { mount as sort } from './sort/index.ts'
import sortLabels from './sort/labels.json'
import { mount as studio } from './studio/index.ts'
import studioLabels from './studio/labels.json'
import { mount as tools } from './tools/index.ts'
import { mount as transform } from './transform/index.ts'
import transformLabels from './transform/labels.json'
import './motion/style.css'
import './tools/style.css'
import './sort/style.css'
import './transform/style.css'
import './studio/style.css'

export type Report = (type: string, data: Settings) => void
type Instance = (() => void) & { update?: (settings: Settings) => void; reset?: () => void }
type Tools = {
  t: (key: string) => string
  emit: Report
  reducedMotion: boolean
  onSettingChange: (key: string, value: Value) => void
}
type Mount = (root: HTMLElement, id: string, settings: Settings, tools: Tools) => Instance
const installers: Record<Module, Mount> = { motion, tools, sort, studio, transform }
const dictionaries: Record<string, Record<string, Record<string, string>>> = {
  sort: sortLabels,
  studio: studioLabels,
  transform: transformLabels,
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
    const words = dictionaries[module]?.[locale] ?? {}
    const context = {
      t: (key: string) => words[key] ?? t(key),
      emit: (key: string, data: Settings) => current.current.emit(key, data),
      reducedMotion: reduced,
      onSettingChange: (key: string, value: Value) => {
        if (current.current.settings[key] !== value) current.current.onSettingChange(key, value)
      },
    }
    function start() {
      if (!host) return
      const opts = { ...current.current.settings }
      if (reduced && id === 'orbit') opts.inertia = false
      last.current = current.current.settings
      instance.current = installers[module](host, id, opts, context)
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
