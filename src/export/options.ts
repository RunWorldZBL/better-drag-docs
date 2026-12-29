import { type DemoId, decode, encode, getDemo, isDemo, type Settings } from '../examples/catalog.ts'
import { configuration } from '../examples/motion/index.ts'

export type Format = 'js' | 'ts' | 'react' | 'vue' | 'native'
export type WebFormat = Exclude<Format, 'native'>
export function formats(id: DemoId): Format[] {
  const formats: Format[] = ['js', 'ts', 'react', 'vue']
  if (
    getDemo(id).module === 'motion' ||
    id === 'multi' ||
    id === 'transform' ||
    id === 'recognizers'
  )
    formats.push('native')
  return formats
}

// Use the same whitelist as share links. Unknown keys, arbitrary text, invalid
// numbers and unsupported format/demo pairs never enter a generated program.
export function optionsFor(id: DemoId, settings: Settings, format: Format) {
  if (!isDemo(id) || !formats(id).includes(format))
    throw new RangeError('Unsupported demo or format')
  return decode(id, encode(id, settings))
}

function changes(options: object, defaults: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(options).filter(([key, value]) => defaults[key] !== value),
  )
}

// Keep options with meaning even at their initial value (bounds, snap distance,
// grid). Hide only defaults that are also defaults of the underlying session.
export function compactMotion(settings: Settings) {
  const value = configuration(settings)
  const defaults = configuration({ ...decode('free', ''), bounded: false })
  const output = changes(value, { ...defaults, switchThreshold: 6 })
  const spring = { mass: 1, stiffness: 260, damping: 30 }
  if (typeof value.threshold === 'object') {
    const threshold = changes(value.threshold, { ...(defaults.threshold as object) })
    if (Object.keys(threshold).length) output.threshold = threshold
    else delete output.threshold
  }
  if (typeof value.inertia === 'object') {
    const options = changes(value.inertia, {
      mass: 1,
      friction: 6,
      minSpeed: 10,
      maxSpeed: 5000,
      deceleration: 0,
    })
    output.inertia = Object.keys(options).length ? options : true
  }
  if (typeof value.snap === 'object') output.snap = changes(value.snap, spring)
  if (typeof value.bounce === 'object') {
    const options = changes(value.bounce, { ...spring, elasticity: 0.3, restitution: 0.4 })
    output.bounce = Object.keys(options).length ? options : true
  }
  return output
}

export function literal(value: unknown) {
  return JSON.stringify(value, null, 2).replace(/^(\s*)"([A-Za-z_$][\w$]*)":/gm, '$1$2:')
}
export function indent(value: string, n = 2) {
  return value.replace(/^./gm, (s) => ' '.repeat(n) + s)
}
export function fields(value: object) {
  return Object.entries(value)
    .map(([key, entry]) => `${key}: ${literal(entry)},`)
    .join('\n')
}

export function motionSource(settings: Settings, format: WebFormat, grip = 'Move grip') {
  const controlled = settings.mode === 'controlled',
    events = settings.mode === 'events'
  const extra = controlled || events
  const react = format === 'react'
  const vue = format === 'vue'
  const updatePoint = vue
    ? 'point.value = { x, y }'
    : react
      ? 'setPoint({ x, y })'
      : events
        ? 'console.log(x, y)'
        : "element.style.translate = x + 'px ' + y + 'px'"
  const callback = extra
    ? `onChange({ x, y }) {
  ${updatePoint}
},`
    : ''
  const lines = [fields(compactMotion(settings)), callback].filter(Boolean).join('\n')
  const options = lines ? `{\n${indent(lines)}\n}` : '{}'
  if (vue) {
    return `import { defineComponent, h, onBeforeUnmount, onMounted, ref } from 'vue'
import { drag, type DragController } from 'better-drag'

export default defineComponent({
  setup() {
    const handle = ref<HTMLButtonElement | null>(null)
${extra ? '    const point = ref({ x: 0, y: 0 })\n' : ''}    let binding: DragController | undefined
    onMounted(() => {
      binding = drag(handle.value!, ${options.replaceAll('\n', '\n      ')})
    })
    onBeforeUnmount(() => binding?.destroy())

    return () => h('div', { style: { height: '300px' } }, [
      h('button', {
        type: 'button',
        ref: handle,${controlled ? "\n        style: { translate: point.value.x + 'px ' + point.value.y + 'px' }," : ''}
      }, ${literal(grip)}),${events ? "\n      h('output', point.value.x + ', ' + point.value.y)," : ''}
    ])
  },
})`
  }
  if (react) {
    return `${extra ? "import { useState } from 'react'\n" : ''}import { useDrag } from 'better-drag/react'

export function Tile() {
${extra ? '  const [point, setPoint] = useState({ x: 0, y: 0 })\n' : ''}  const { ref } = useDrag<HTMLButtonElement>(${options.replaceAll('\n', '\n  ')})
  return (
    <div style={{ height: 300 }}>
      <button ref={ref}${controlled ? " style={{ translate: point.x + 'px ' + point.y + 'px' }}" : ''}>{${literal(grip)}}</button>${events ? '\n      <output>{point.x}, {point.y}</output>' : ''}
    </div>
  )
}`
  }
  return `import { drag } from 'better-drag'

export function attach(element${format === 'ts' ? ': HTMLElement' : ''}) {
  const binding = drag(element, ${options.replaceAll('\n', '\n  ')})
  return () => binding.destroy()
}`
}
