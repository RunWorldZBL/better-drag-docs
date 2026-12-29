import type { Locale } from '../app/context.tsx'
import type { DemoId, Settings } from '../examples/catalog.ts'
import { literal, type WebFormat } from './options.ts'
import { vueImport, vueRender } from './vue.ts'

export type Dictionary = Record<string, string>
export interface ExampleAssets {
  js: string
  ts: string
  labels: Partial<Record<Locale, Dictionary>>
}
export interface Project {
  locale: Locale
  id: DemoId
  settings: Settings
  title: string
  labels: Dictionary
  assets: ExampleAssets
}

export const extensions = { js: 'js', ts: 'ts', react: 'tsx', vue: 'ts', native: 'tsx' }
export function main(project: Project, format: WebFormat, inline = false) {
  const { id, settings, labels, assets } = project
  const ts = format !== 'js'
  const react = format === 'react'
  const imports = react
    ? `import { useLayoutEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
`
    : format === 'vue'
      ? `${vueImport}\n`
      : ''
  const module = inline
    ? ts
      ? assets.ts
      : assets.js
    : `import { mount } from './demo.js'
import labels from './labels.json'`
  const dictionary = inline ? `const labels = ${JSON.stringify(labels, null, 2)}\n` : ''
  const host = ts ? "document.getElementById('app')!" : "document.getElementById('app')"
  const key = ts ? 'key: string' : 'key'
  const message = ts ? 'type: string' : 'type'
  const start =
    format === 'vue'
      ? `${vueRender}

const dispose = render(${host}, host => mount(host, '${id}', settings, tools))`
      : `const dispose = mount(${host}, '${id}', settings, tools)`
  const render = react
    ? `function Example() {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => mount(ref.current!, '${id}', settings, tools), [])
  return <div ref={ref} />
}

const root = createRoot(${host})
root.render(<Example />)
window.addEventListener('pagehide', event => {
  if (!event.persisted) root.unmount()
})`
    : `${start}
window.addEventListener('pagehide', event => {
  if (!event.persisted) dispose()
})`
  return `${imports}${module.trim()}

${dictionary}const settings = ${literal(settings)}
const tools = {
  t: (${key}) => ${ts ? '(labels as Record<string, string>)' : 'labels'}[key] ?? key,
  emit(${message}) {
    const status = document.getElementById('status')
    if (status && status.textContent !== type) status.textContent = type
  },
}

${render}
document.getElementById('reset')?.addEventListener('click', () => location.reload())
`
}
