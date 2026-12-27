import type { Locale } from '../app/context.tsx'
import type { DemoId, Settings } from '../examples/catalog.ts'
import { compactMotion, fields, indent, literal } from './options.ts'

const tile =
  "{ width: 78, height: 78, borderRadius: 22, backgroundColor: '#3858fa', alignItems: 'center', justifyContent: 'center' }"
const face = `<View style={{ width: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {[0, 1, 2, 3, 4, 5].map(i => (
            <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: 'white' }} />
          ))}
        </View>`

function drag(settings: Settings) {
  const { bounds, keyboard, ...options } = compactMotion(settings)
  // The native responder accepts increment/decrement actions, with no accelerated key.
  if (keyboard && typeof keyboard === 'object' && 'step' in keyboard)
    options.accessibilityStep = keyboard.step
  const controlled = settings.mode === 'controlled',
    events = settings.mode === 'events'
  const extra = controlled || events
  // Read the actual host on mount, even if the first onLayout event is lost.
  // Once onLayout reports a width (including zero), it takes precedence.
  const setup = [
    bounds
      ? `const stage = useRef<ComponentRef<typeof View>>(null)
const [width = 0, setWidth] = useState<number>()
useLayoutEffect(() => {
  stage.current?.measure((_x, _y, measured) => {
    if (measured > 0) setWidth(current => current ?? measured)
  })
}, [])`
      : '',
    extra ? 'const [point, setPoint] = useState({ x: 0, y: 0 })' : '',
    bounds ? 'const half = Math.max(0, width - 78) / 2' : '',
    'const options: NativeDragOptions = {',
    indent(fields(options)),
    bounds ? '  bounds: { left: -half, top: -121, right: half, bottom: 121 },' : '',
    extra ? '  onChange({ x, y }) { setPoint({ x, y }) },' : '',
    '}',
  ]
    .filter(Boolean)
    .join('\n')
  // A bounded example cannot accept a press until its parent has a real
  // width. Otherwise the initial horizontal range collapses to a single point.
  const handle = `      <NativeDragView accessibilityLabel={title} options={options}
        style={${controlled ? `[${tile}, { transform: [{ translateX: point.x }, { translateY: point.y }] }]` : tile}}>
        ${face}
      </NativeDragView>`
  const ready = bounds
    ? `      {width > 0 && (
${indent(handle)}
      )}`
    : handle
  return `function Example() {
${indent(setup)}
  return (
    <View style={{ height: 320, alignItems: 'center', justifyContent: 'center' }}${bounds ? ' ref={stage} collapsable={false} onLayout={e => setWidth(e.nativeEvent.layout.width)}' : ''}>
${ready}${events ? '\n      <Text style={{ fontFamily, position: "absolute", bottom: 10 }}>X {Math.round(point.x)}   Y {Math.round(point.y)}</Text>' : ''}
    </View>
  )
}`
}

function multi(settings: Settings) {
  const takeover = settings.secondPointer === 'takeover'
  const options = {
    sensitivity: settings.sensitivity,
    secondPointer: takeover ? 'transform' : settings.secondPointer,
  }
  return `function Tile({ label }: { label: string }) {
  const [pose, setPose] = useState({ scale: 1, rotation: 0 })
  const base = useRef(pose)
  const options: NativeDragOptions = {
${indent(fields(options), 4)}
    onTransform(e) {
      const next = e.phase === 'cancel' ? base.current : {
        scale: Math.max(0.5, Math.min(2.4, base.current.scale * e.scale)),
        rotation: base.current.rotation + e.rotation,
      }
      if (e.phase === 'end') base.current = next
      setPose(next)
    },
  }
  return (
    <NativeDragView accessibilityLabel={title + ' ' + label} options={options}>
      <View style={[${tile}, {
        transform: [{ scale: pose.scale }, { rotate: pose.rotation + 'deg' }],
      }]}>
        <Text style={{ fontFamily, fontSize: 28, color: 'white' }}>{label}</Text>
      </View>
    </NativeDragView>
  )
}

function Example() {
  return (
    <View style={{ height: 320, flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'center' }}>
      <Tile label="A" />
      <Tile label="B" />
    </View>
  )
}`
}

function transform(settings: Settings) {
  return `function Example() {
  const [pose, setPose] = useState({ x: 0, y: 0, scale: 1, rotation: 0 })
  const base = useRef(pose)
  const options: NativeGestureOptions = {
    recognizers: ['transform'],
    onGesture(e) {
      const next = e.phase === 'cancel' ? base.current : {
        x: base.current.x + e.translation.x,
        y: base.current.y + e.translation.y,
        scale: Math.max(0.35, Math.min(${settings.maxScale}, base.current.scale * e.scale)),
        rotation: ${settings.rotation ? 'base.current.rotation + e.rotation' : '0'},
      }
      if (e.phase === 'end') base.current = next
      setPose(next)
    },
  }
  return (
    <NativeGestureView accessibilityLabel={title} options={options}
      style={{ height: 320, alignItems: 'center', justifyContent: 'center' }}>
      <View pointerEvents="none" style={[${tile}, {
        transform: [{ translateX: pose.x }, { translateY: pose.y },
          { scale: pose.scale }, { rotate: pose.rotation + 'deg' }],
      }]}>
        ${face}
      </View>
    </NativeGestureView>
  )
}`
}

function recognizers(settings: Settings) {
  const hold = { name: 'longPress', delay: settings.delay }
  const rules =
    settings.mode === 'sequence'
      ? [hold, 'pan']
      : [
          { name: 'edge', inset: 30, priority: 4 },
          { name: 'flick', minSpeed: settings.minSpeed, priority: 3 },
          { name: 'swipe', priority: 2 },
          hold,
          'doubleTap',
          'tap',
          'pan',
        ]
  return `function Example() {
  const [status, setStatus] = useState('…')
  const options: NativeGestureOptions = {
${indent(fields({ mode: settings.mode, recognizers: rules }), 4)}
    onGesture(e) {
      setStatus(e.name + ' · ' + e.phase + ' · ' + Math.round(e.speed) + ' px/s')
    },
  }
  return (
    <NativeGestureView accessibilityLabel={title} options={options}
      style={{ height: 320, alignItems: 'center', justifyContent: 'center' }}>
      <Text accessibilityLiveRegion="polite" style={{ fontFamily, color: '#3858fa', fontSize: 20 }}>{status}</Text>
    </NativeGestureView>
  )
}`
}

export function nativeFontName(locale: Locale) {
  return `BetterDrag-${locale.replaceAll('-', '')}`
}

export function nativeSource(id: DemoId, settings: Settings, title: string, locale: Locale = 'en') {
  const gesture = id === 'transform' || id === 'recognizers'
  const body =
    id === 'multi'
      ? multi(settings)
      : id === 'transform'
        ? transform(settings)
        : id === 'recognizers'
          ? recognizers(settings)
          : drag(settings)
  const hooks = ['useLayoutEffect', 'useRef', 'useState'].filter((name) => body.includes(name))
  if (body.includes('ComponentRef<')) hooks.unshift('type ComponentRef')
  return `${hooks.length ? `import { ${hooks.join(', ')} } from 'react'\n` : ''}import { Text, View } from 'react-native'
import { ${gesture ? 'NativeGestureView, type NativeGestureOptions' : 'NativeDragView, type NativeDragOptions'} } from 'better-drag/react-native'

const title = ${literal(title)}
const fontFamily = ${literal(nativeFontName(locale))}

${body}

export default function App() {
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: '#ebefff' }}>
      <Text style={{ fontFamily, padding: 24, fontSize: 26, color: '#1a1d25' }}>{title}</Text>
      <View style={{ backgroundColor: 'white' }}><Example /></View>
    </View>
  )
}
`
}
