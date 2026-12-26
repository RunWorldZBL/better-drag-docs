export type Value = number | string | boolean
export type Settings = Record<string, Value>
export type Range = { value: number; min: number; max: number; step: number; unit: string }
export type Control = Range | { value: boolean } | { value: string; choices: string[] }
export type Module = 'motion' | 'tools' | 'sort' | 'transform' | 'studio'
export type Group = 'basics' | 'advanced' | 'geometry' | 'gestures' | 'sorting' | 'studio'
export interface Example {
  module: Module
  group: Group
  icon: string
  options: Record<string, Control>
  entry: string
}
const range = (value: number, min: number, max: number, step = 1, unit = ''): Range => ({
  value,
  min,
  max,
  step,
  unit,
})
const choice = (value: string, ...choices: string[]) => ({ value, choices })
const yes = (value: boolean) => ({ value })
function example(
  module: Module,
  group: Group,
  icon: string,
  entry: string,
  options: Example['options'],
): Example {
  return { module, group, icon, entry, options }
}
function movement(id: string, icon: string, extra: Example['options'] = {}): Example {
  return example('motion', 'basics', icon, 'drag', {
    axis: choice(id === 'axis' ? 'lock' : 'free', 'free', 'x', 'y', 'lock', 'dynamic', 'angle'),
    angle: range(45, -180, 180, 5, '°'),
    switchThreshold: range(6, 0, 32, 1, 'px'),
    sensitivity: range(1, 0.1, 3, 0.1, '×'),
    inertia: yes(id === 'inertia' || id === 'bounce'),
    snap: yes(id === 'snap'),
    bounce: yes(id === 'bounce'),
    bounded: yes(true),
    friction: range(6, 0, 20, 0.5),
    mass: range(1, 0.1, 5, 0.1),
    deceleration: range(0, 0, 5000, 50, 'px/s²'),
    minSpeed: range(10, 0, 100, 1, 'px/s'),
    maxSpeed: range(5000, 100, 6000, 100, 'px/s'),
    grid: range(40, 8, 96, 4, 'px'),
    snapThreshold: range(64, 0, 128, 2, 'px'),
    stiffness: range(260, 10, 800, 10),
    damping: range(30, 1, 80),
    elasticity: range(0.3, 0, 1, 0.05),
    restitution: range(0.4, 0, 1, 0.05),
    threshold: range(3, 0, 28, 1, 'px'),
    touchThreshold: range(6, 0, 28, 1, 'px'),
    penThreshold: range(2, 0, 28, 1, 'px'),
    deadZone: range(0, 0, 48, 1, 'px'),
    resistance: range(0, 0, 4, 0.1),
    cancelBehavior: choice('restore', 'restore', 'keep', 'commit'),
    interruptible: yes(true),
    ...extra,
  })
}
const threshold = range(4, 0, 24, 1, 'px')
const sensitivity = range(1, 0.25, 2, 0.05, '×')
const examples = {
  free: movement('free', 'drag-move-2-line'),
  inertia: movement('inertia', 'speed-up-line'),
  snap: movement('snap', 'grid-line'),
  bounce: movement('bounce', 'basketball-line'),
  axis: movement('axis', 'compass-3-line'),
  controlled: movement('controlled', 'code-s-slash-line', {
    mode: choice('controlled', 'auto', 'controlled', 'events'),
  }),
  nested: example('tools', 'advanced', 'stack-line', 'HandoffOptions', {
    handoff: choice('continuous', 'continuous', 'discrete', 'off'),
    distance: range(90, 40, 140, 5, 'px'),
  }),
  multi: example('tools', 'advanced', 'fingerprint-line', 'WebDragOptions', {
    secondPointer: choice('ignore', 'ignore', 'cancel', 'takeover'),
    sensitivity,
  }),
  preview: example('tools', 'advanced', 'time-line', 'createPreviewQueue', {
    flushOnRelease: yes(false),
    compareKeys: yes(false),
    abortable: yes(true),
    debounce: range(50, 0, 500, 10, 'ms'),
    throttle: range(80, 0, 500, 10, 'ms'),
    concurrency: range(2, 1, 5),
    latency: range(250, 20, 800, 10, 'ms'),
  }),
  knob: example('tools', 'geometry', 'equalizer-line', 'angleBetween', {
    step: range(1, 1, 30, 1, '°'),
    sweep: range(270, 90, 360, 15, '°'),
  }),
  joystick: example('tools', 'geometry', 'gamepad-line', 'constrainToCircle', {
    radius: range(80, 40, 100, 4, 'px'),
    returnCenter: yes(true),
  }),
  ring: example('tools', 'geometry', 'donut-chart-line', 'pointAtAngle', {
    progress: range(65, 0, 100, 1, '%'),
    step: range(1, 1, 20, 1, '%'),
  }),
  path: example('tools', 'geometry', 'route-line', 'constrainToPath', {
    closed: yes(false),
    edit: yes(true),
  }),
  transform: example('transform', 'gestures', 'zoom-in-line', 'gestures', {
    sensitivity: range(0.002, 0.001, 0.01, 0.001),
    maxScale: range(3, 1, 5, 0.25, '×'),
    rotation: yes(true),
  }),
  resize: example('transform', 'gestures', 'drag-drop-line', 'resizeRect', {
    aspectRatio: yes(true),
    fromCenter: yes(false),
    angle: range(0, -90, 90, 5, '°'),
  }),
  group: example('transform', 'gestures', 'shapes-line', 'transformGroup', {
    threshold: range(8, 0, 24, 1, 'px'),
    gap: range(12, 0, 32, 2, 'px'),
    snap: yes(true),
  }),
  split: example('transform', 'gestures', 'layout-column-line', 'resizeSplit', {
    start: range(42, 25, 75, 1, '%'),
    min: range(64, 32, 100, 4, 'px'),
  }),
  recognizers: example('transform', 'gestures', 'hand-heart-line', 'GestureRule', {
    mode: choice('simultaneous', 'simultaneous', 'race', 'exclusive', 'sequence'),
    delay: range(450, 200, 1000, 50, 'ms'),
    minSpeed: range(500, 100, 1500, 50, 'px/s'),
  }),
  board: example('sort', 'sorting', 'kanban-view-2', 'sortable', {
    gripOnly: yes(false),
    copy: yes(false),
    multiple: yes(true),
    capacity: range(4, 1, 6),
  }),
  grid: example('sort', 'sorting', 'grid-fill', 'SortableOptions', {
    columns: range(3, 2, 4),
    threshold,
  }),
  tree: example('sort', 'sorting', 'node-tree', 'treeDepth', {
    indent: range(24, 12, 32, 1, 'px'),
  }),
  virtual: example('sort', 'sorting', 'list-check-2', 'virtualIndex', {
    count: range(1000, 100, 10000, 100),
    speed: range(720, 0, 1500, 10, 'px/s'),
  }),
  drop: example('sort', 'sorting', 'folder-transfer-line', 'dropZone', {
    allow: yes(true),
    threshold,
  }),
  files: example('sort', 'sorting', 'file-upload-line', 'fileDrop', {
    imagesOnly: yes(false),
    multiple: yes(true),
  }),
  photo: example('studio', 'studio', 'image-2-line', 'createPreviewQueue', {
    exposure: range(0, -2, 2, 0.1, 'EV'),
    warmth: range(12, -100, 100),
    radius: range(36, 10, 80, 1, '%'),
  }),
  timeline: example('studio', 'studio', 'film-line', 'SnapOptions', {
    snap: yes(true),
    speed: range(1, 0.25, 2, 0.25, '×'),
    loop: yes(true),
  }),
  orbit: example('studio', 'studio', 'box-3-line', 'InertiaOptions', {
    zoom: range(1, 0.65, 1.6, 0.05, '×'),
    inertia: yes(true),
    sensitivity,
  }),
}
export type DemoId = keyof typeof examples
export const catalog: Record<DemoId, Example> = examples
export const ids = Object.keys(catalog) as DemoId[]
export function parameterLabelKey(id: DemoId, key: string) {
  return id === 'resize' && key === 'angle' ? 'p.initialAngle' : `p.${key}`
}
export function isDemo(id: string): id is DemoId {
  return Object.hasOwn(catalog, id)
}
export function getDemo(id: string) {
  return isDemo(id) ? catalog[id] : catalog.free
}
export function isRange(control: Control): control is Range {
  return 'min' in control
}
export function decode(id: string, query: string): Settings {
  const params = new URLSearchParams(query)
  const settings: Settings = {}
  for (const [key, control] of Object.entries(getDemo(id).options)) {
    const raw = params.get(key)
    let value = control.value
    if (raw !== null && raw.length > 0 && raw.length < 64) {
      if (isRange(control)) {
        const n = Number(raw)
        const ticks = (n - control.min) / control.step
        if (n >= control.min && n <= control.max && Math.abs(ticks - Math.round(ticks)) < 1e-6)
          value = n
      } else if ('choices' in control) {
        if (control.choices.includes(raw)) value = raw
      } else if (['true', 'false'].includes(raw)) value = raw === 'true'
    }
    settings[key] = value
  }
  return settings
}
export function encode(id: string, settings: Settings) {
  const params = new URLSearchParams()
  for (const [key, control] of Object.entries(getDemo(id).options)) {
    if (settings[key] !== undefined && settings[key] !== control.value)
      params.set(key, String(settings[key]))
  }
  const validated = decode(id, params.toString())
  for (const [key, value] of [...params]) if (String(validated[key]) !== value) params.delete(key)
  return params.size ? `?${params.toString()}` : ''
}
