import { catalog, type DemoId, decode, ids } from './catalog.ts'

// This relates controls to the public surface they exercise. null marks an application detail.
type Mapping = Record<string, string | null>
const motion: Mapping = {
  axis: 'DragOptions.axis',
  angle: 'DragOptions.axis',
  switchThreshold: 'DragOptions.switchThreshold',
  sensitivity: 'DragOptions.sensitivity',
  inertia: 'DragOptions.inertia',
  snap: 'DragOptions.snap',
  bounce: 'DragOptions.bounce',
  bounded: 'WebDragOptions.bounds',
  friction: 'InertiaOptions.friction',
  deceleration: 'InertiaOptions.deceleration',
  minSpeed: 'InertiaOptions.minSpeed',
  maxSpeed: 'InertiaOptions.maxSpeed',
  mass: 'InertiaOptions.mass',
  grid: 'SnapOptions.grid',
  snapThreshold: 'SnapOptions.threshold',
  stiffness: 'SpringOptions.stiffness',
  damping: 'SpringOptions.damping',
  elasticity: 'BounceOptions.elasticity',
  restitution: 'BounceOptions.restitution',
  threshold: 'DragOptions.threshold',
  touchThreshold: 'DragOptions.threshold',
  penThreshold: 'DragOptions.threshold',
  deadZone: 'DragOptions.deadZone',
  resistance: 'DragOptions.resistance',
  cancelBehavior: 'DragOptions.cancelBehavior',
  interruptible: 'DragOptions.interruptible',
}
const fields: Record<DemoId, Mapping> = {
  free: motion,
  inertia: motion,
  snap: motion,
  bounce: motion,
  axis: motion,
  controlled: { ...motion, mode: 'WebDragOptions.mode' },
  nested: { handoff: 'HandoffOptions.mode', distance: 'DragOptions.bounds' },
  multi: { secondPointer: 'WebDragOptions.secondPointer', sensitivity: 'DragOptions.sensitivity' },
  preview: {
    flushOnRelease: 'PreviewQueue.flush',
    compareKeys: 'PreviewQueue.whenIdle',
    abortable: 'PreviewContext.signal',
    debounce: 'PreviewOptions.debounce',
    throttle: 'PreviewOptions.throttle',
    concurrency: 'PreviewOptions.concurrency',
    latency: null,
  },
  knob: { step: null, sweep: null },
  joystick: { radius: 'constrainToCircle', returnCenter: null },
  ring: { progress: null, step: null },
  path: { closed: 'constrainToPath', edit: null },
  transform: { sensitivity: null, maxScale: null, rotation: null },
  resize: {
    aspectRatio: 'ResizeOptions.aspectRatio',
    fromCenter: 'ResizeOptions.fromCenter',
    angle: null,
  },
  group: {
    threshold: 'AlignmentOptions.threshold',
    gap: 'AlignmentOptions.gap',
    snap: 'alignRect',
  },
  split: { start: null, min: 'SplitOptions.min' },
  recognizers: {
    mode: 'GestureOptions.mode',
    delay: 'GestureRule.delay',
    minSpeed: 'GestureRule.minSpeed',
  },
  board: {
    gripOnly: 'DraggableOptions.touchHandle',
    copy: 'DraggableOptions.copy',
    multiple: 'SortableOptions.selected',
    capacity: 'ZoneOptions.accept',
  },
  grid: { columns: null, threshold: 'DraggableOptions.threshold' },
  tree: { indent: 'SortableOptions.indent' },
  virtual: { count: 'VirtualList.count', speed: 'DraggableOptions.autoScroll' },
  drop: { allow: 'ZoneOptions.accept', threshold: 'DraggableOptions.threshold' },
  files: { imagesOnly: null, multiple: null },
  photo: { exposure: null, warmth: null, radius: null },
  timeline: { snap: 'snapPoint', speed: null, loop: null },
  orbit: { zoom: null, inertia: 'DragOptions.inertia', sensitivity: 'DragOptions.sensitivity' },
}
export function referencesFor(id: DemoId, control: string) {
  const field = fields[id][control]
  if (field === undefined) throw new Error(`Unknown option ${id}.${control}`)
  if (control === 'mass' && catalog[id].module === 'motion')
    return [field as string, 'SpringOptions.mass']
  return field ? [field] : []
}
// Where a control wraps a public field, explain its effect in this demo.
const contextual = new Set([
  'motion.angle',
  'motion.bounded',
  'motion.threshold',
  'motion.touchThreshold',
  'motion.penThreshold',
  'nested.distance',
  'preview.abortable',
  'preview.compareKeys',
  'board.gripOnly',
  'board.capacity',
  'drop.allow',
  'timeline.snap',
])
export function helpKey(id: DemoId, name: string) {
  const family = catalog[id].module === 'motion' ? 'motion' : id
  const key = `${family}.${name}`
  return fields[id][name] === null || contextual.has(key) ? `help.${key}` : null
}

const comparePreviews = '?flushOnRelease=true&compareKeys=true&debounce=500&latency=120'
const demoQueries: Record<string, string> = {
  switchThreshold: '?axis=dynamic',
  gripOnly: '?gripOnly=true',
  flushOnRelease: comparePreviews,
  compareKeys: comparePreviews,
}
const examples = new Map<string, { id: DemoId; query: string }>()
for (const id of ids) {
  const settings = decode(id, '')
  for (const name of Object.keys(settings)) {
    const query = demoQueries[name] ?? ''
    if (!enabled(id, name, query ? decode(id, query) : settings)) continue
    for (const key of referencesFor(id, name)) {
      if (key === 'InertiaOptions.mass' && !settings.inertia) continue
      if (key === 'SpringOptions.mass' && !(settings.bounce || settings.snap)) continue
      if (!examples.has(key)) examples.set(key, { id, query })
    }
  }
}
export function optionExample(key: string) {
  return examples.get(key)
}

export function enabled(
  id: DemoId,
  name: string,
  settings: Record<string, string | number | boolean>,
) {
  if (id === 'group' && (name === 'gap' || name === 'threshold')) return settings.snap
  switch (name) {
    case 'angle':
      return !settings.axis || settings.axis === 'angle'
    case 'switchThreshold':
      return settings.axis === 'dynamic'
    case 'mass':
      return settings.inertia || (settings.bounded && settings.bounce) || settings.snap
    case 'friction':
    case 'deceleration':
    case 'maxSpeed':
      return settings.inertia
    case 'minSpeed':
      return settings.mode !== 'sequence' && (!('inertia' in settings) || settings.inertia)
    case 'snapThreshold':
    case 'grid':
      return settings.snap
    case 'restitution':
      return settings.inertia && settings.bounded && settings.bounce
    case 'elasticity':
      return settings.bounded && settings.bounce
    case 'bounce':
      return settings.bounded
    case 'stiffness':
    case 'damping':
      return settings.snap || (settings.bounded && settings.bounce)
    default:
      return true
  }
}
