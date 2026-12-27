import { drag } from 'better-drag'
import {
  alignRect,
  createGestures,
  type GestureOptions,
  type GesturePoint,
  type GestureRect,
  type GestureTransform,
  gestures,
  inverseTransform,
  resizeRect,
  resizeSplit,
  rotatePoint,
  transformGroup,
  transformPoint,
} from 'better-drag/gestures'

type Options = Record<string, number | boolean | string>
type Tools = {
  t: (key: string) => string
  emit: (type: string, data: Options) => void
  onSettingChange?: (key: string, value: number) => void
}
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const rounded = (n: number) => Math.round(n * 100) / 100
function add<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  cls: string,
  text?: string,
) {
  const el = document.createElement(tag)
  el.className = cls
  if (text !== undefined) el.textContent = text
  parent.append(el)
  return el
}
function arrows(e: KeyboardEvent) {
  const step = e.shiftKey ? 25 : 5
  const delta: Record<string, GesturePoint> = {
    ArrowLeft: { x: -step, y: 0 },
    ArrowRight: { x: step, y: 0 },
    ArrowUp: { x: 0, y: -step },
    ArrowDown: { x: 0, y: step },
  }
  const point = delta[e.key]
  if (point) e.preventDefault()
  return point
}
const toolPaths = {
  zoomOut: 'M5 12h14',
  zoomIn: 'M5 12h14M12 5v14',
  counter: 'M4 5v6h6M4 11a8 8 0 1 1 2 7',
  clockwise: 'M20 5v6h-6M20 11a8 8 0 1 0 -2 7',
  fit: 'M5 12a7 7 0 1 0 14 0 7 7 0 1 0 -14 0M2 12h5m10 0h5M12 2v5m0 10v5',
}

const star = 'M0 -8V8M-8 0H8M-5.7 -5.7L5.7 5.7M5.7 -5.7L-5.7 5.7'

function poster() {
  const rings = Array.from(
    { length: 10 },
    (_, i) =>
      `<ellipse cx="99" cy="133" rx="${15 + i * 6}" ry="84" transform="rotate(${-38 + i * 7} 99 133)" fill="none" stroke="#e5f34a" stroke-width="1.4"/>`,
  ).join('')
  return `<svg viewBox="0 0 200 242" width="100%" height="100%" aria-hidden="true">
 <path fill="#3858fa" d="M0 0h200v242H0z"/>
 <g fill="#faf8ee" style="font-family:var(--display,sans-serif)" font-weight="900">
 <text x="9" y="40" font-size="42" letter-spacing="-3">ORBIT</text>
 <text x="190" y="20" text-anchor="end" font-size="11">06/26</text>
 <path transform="translate(184 32) scale(.75)" d="${star}" stroke="#faf8ee" stroke-width="2.5"/>
 </g>
 <circle cx="100" cy="133" r="52" fill="#111625"/>
 ${rings}
 <circle cx="146" cy="89" r="23" fill="#ff652e"/>
 <circle cx="59" cy="193" r="10" fill="#e5f34a"/>
 <path stroke="#f6f2ec" d="M10 225h180M10 230h180" stroke-width="1.5"/>
 </svg>`
}

function scene(root: HTMLElement, id: string, options: Options, tools: Tools) {
  const shell = add(root, 'div', 'bd-transform')
  shell.dataset.example = id
  const t = (key: string) => tools.t(`transform.${key}`)
  const stage = add(shell, 'div', 'bdx-stage')
  const bar = add(shell, 'div', 'bdx-bar')
  const hint = add(bar, 'p', 'bdx-hint', t(id))
  const controls = add(bar, 'div', 'bdx-tools')
  const readout = add(id === 'resize' || id === 'group' ? bar : stage, 'output', 'bdx-readout')
  const lifetime = new AbortController()
  const { signal } = lifetime
  const clean: Array<() => void> = []
  const track = (binding: { destroy: () => void }) => clean.push(() => binding.destroy())
  const emit: Tools['emit'] = (type, values) => {
    if (!signal.aborted) tools.emit(type, values)
  }
  const num = (key: string, fallback: number) =>
    typeof options[key] === 'number' && Number.isFinite(options[key]) ? options[key] : fallback
  function button(key: keyof typeof toolPaths, action: () => void) {
    const el = add(controls, 'button', 'bdx-tool')
    el.innerHTML = `<svg aria-hidden="true" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${toolPaths[key]}"/></svg>`
    el.type = 'button'
    el.dataset.tool = key
    el.title = t(key)
    el.setAttribute('aria-label', el.title)
    el.addEventListener('click', action, { signal })
    return el
  }
  function focusable() {
    stage.setAttribute('role', 'group')
    stage.setAttribute('aria-label', hint.textContent ?? '')
    stage.tabIndex = 0
  }
  function dispose() {
    lifetime.abort()
    for (const fn of clean) fn()
    shell.remove()
  }
  return {
    stage,
    bar,
    controls,
    readout,
    hint,
    t,
    signal,
    track,
    emit,
    num,
    button,
    focusable,
    dispose,
    options,
  }
}
type Scene = ReturnType<typeof scene>
function center(stage: HTMLElement) {
  return { x: stage.clientWidth / 2, y: stage.clientHeight / 2 }
}
const identity = (): GestureTransform => ({ x: 0, y: 0, scale: 1, rotation: 0 })
function transformDemo(ui: Scene) {
  const { stage, options, num, readout, emit, track, button, focusable, signal } = ui
  focusable()
  const sheet = add(stage, 'div', 'bdx-print')
  sheet.innerHTML = poster()
  const rotation = options.rotation !== false
  const maxScale = num('maxScale', 3)
  let pose = identity(),
    start = identity(),
    previous = identity()
  function draw(next: GestureTransform, type?: string) {
    const half = center(stage)
    pose = {
      ...next,
      x: clamp(next.x, 24 - half.x, half.x - 24),
      y: clamp(next.y, 24 - half.y, half.y - 24),
    }
    const { x, y, scale, rotation } = pose
    sheet.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) rotate(${rotation}deg) scale(${scale})`
    readout.value = `${Math.round(scale * 100)}%   /   ${Math.round(rotation)}°`
    if (type)
      emit(type, {
        x: rounded(x),
        y: rounded(y),
        scale: rounded(scale),
        rotation: rounded(rotation),
      })
  }
  function adjust(factor: number, degrees: number, pivot = center(stage), type = 'transform') {
    const half = center(stage)
    const scale = clamp(pose.scale * factor, 0.35, maxScale)
    const ratio = scale / pose.scale
    const offset = rotatePoint(
      { x: half.x + pose.x - pivot.x, y: half.y + pose.y - pivot.y },
      degrees,
    )
    draw(
      {
        x: pivot.x - half.x + offset.x * ratio,
        y: pivot.y - half.y + offset.y * ratio,
        scale,
        rotation: pose.rotation + degrees,
      },
      type,
    )
  }
  track(
    gestures(stage, {
      recognizers: ['transform', 'wheel'],
      local: true,
      preventWheel: true,
      onGesture(e) {
        if (e.name === 'wheel') {
          adjust(Math.exp(-e.delta.y * num('sensitivity', 0.002)), 0, e.center, 'wheel')
          return
        }
        if (e.phase === 'start') {
          start = pose
          previous = identity()
        }
        if (e.phase === 'cancel') {
          draw(start, 'cancel')
          return
        }
        const half = center(stage)
        // Apply the change since the last sample to the visible position. A clamped zoom
        // or disabled rotation must not be reapplied around a new center after a finger lifts.
        const point = transformPoint(
          { x: half.x + pose.x, y: half.y + pose.y },
          inverseTransform(previous),
        )
        const anchor = transformPoint(point, e.transform)
        const angle = e.rotation - previous.rotation
        const proposed = pose.scale * (e.scale / previous.scale)
        const scale = clamp(proposed, 0.35, maxScale)
        previous = e.transform
        const correction = rotatePoint(
          { x: anchor.x - e.center.x, y: anchor.y - e.center.y },
          rotation ? 0 : -angle,
        )
        const ratio = scale / proposed
        draw(
          {
            x: e.center.x + correction.x * ratio - half.x,
            y: e.center.y + correction.y * ratio - half.y,
            scale,
            rotation: pose.rotation + (rotation ? angle : 0),
          },
          `transform.${e.phase}`,
        )
      },
    }),
  )
  stage.addEventListener(
    'keydown',
    (e) => {
      const delta = arrows(e)
      if (delta) draw({ ...pose, x: pose.x + delta.x, y: pose.y + delta.y }, 'pan')
    },
    { signal },
  )
  button('zoomOut', () => adjust(1 / 1.2, 0))
  button('zoomIn', () => adjust(1.2, 0))
  if (rotation) {
    button('counter', () => adjust(1, -15))
    button('clockwise', () => adjust(1, 15))
  }
  button('fit', () => draw(identity(), 'reset'))
  draw(pose)
  watchSize(ui, () => draw(pose))
}

export function mount(root: HTMLElement, id: string, options: Options, tools: Tools): () => void {
  const ui = scene(root, id, options, tools)
  if (id === 'resize') return Object.assign(ui.dispose, { update: resizeDemo(ui, tools) })
  if (id === 'group') groupDemo(ui)
  else if (id === 'split') splitDemo(ui)
  else if (id === 'recognizers') recognizersDemo(ui)
  else transformDemo(ui)
  const hints: Record<string, string | undefined> = {
    group: 'group',
    split: 'touchSplit',
    recognizers: options.mode === 'sequence' ? 'touchSequence' : undefined,
    transform: 'touchMove',
  }
  const touchHint = hints[id]
  if (touchHint) {
    ui.hint.classList.add('bdx-keys')
    const text = add(ui.bar, 'p', 'bdx-hint bdx-touch', ui.t(touchHint))
    ui.hint.after(text)
  }
  if (id !== 'group') return ui.dispose
  return Object.assign(ui.dispose, {
    update(next: Options) {
      Object.assign(options, next)
      const hint = ui.t(options.snap === false ? 'group' : 'keyboardAlign')
      ui.hint.textContent = hint
      for (const item of ui.stage.querySelectorAll('.bdx-piece'))
        item.setAttribute('aria-description', hint)
    },
  })
}

function watchSize(ui: Scene, refresh: () => void) {
  let width = ui.stage.clientWidth,
    height = ui.stage.clientHeight
  const observer = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = ui.stage
    if (width === clientWidth && height === clientHeight) return
    width = clientWidth
    height = clientHeight
    refresh()
  })
  observer.observe(ui.stage)
  ui.track({ destroy: () => observer.disconnect() })
}

function movable<T>(
  ui: Scene,
  el: HTMLElement,
  read: () => T,
  apply: (start: T, delta: GesturePoint, phase: string, accelerated?: boolean) => void,
) {
  let initial: T
  ui.track(
    drag(el, {
      mode: 'events',
      keyboard: false,
      onDown: () => {
        initial = read()
      },
      onDragMove: (e) => apply(initial, e.displacement, 'move'),
      onRelease: (e) => apply(initial, e.displacement, 'end'),
      onCancel: () => apply(initial, { x: 0, y: 0 }, 'cancel'),
    }),
  )
  el.addEventListener(
    'keydown',
    (e) => {
      const delta = arrows(e)
      if (delta) apply(read(), delta, 'keyboard', e.shiftKey)
    },
    { signal: ui.signal },
  )
}
function position(el: HTMLElement, box: GestureRect, angle = 0) {
  Object.assign(el.style, {
    left: `${box.x}px`,
    top: `${box.y}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    transform: `rotate(${angle}deg)`,
  })
}
function boxCenter(box: GestureRect) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

function resizeDemo(ui: Scene, tools: Tools) {
  const { stage, options, num, t, readout, controls, signal, emit } = ui
  const art = add(stage, 'div', 'bdx-art')
  const artboard = add(art, 'div', 'bdx-figure')
  const lines = Array.from(
    { length: 10 },
    (_, i) =>
      `<path d="M${-68 + i * 13} 150l100-100h100" fill="none" stroke="#14151b" stroke-width="6"/>`,
  ).join('')
  artboard.innerHTML = `<svg viewBox="0 0 240 150" preserveAspectRatio="none" aria-hidden="true"><path fill="#e5f34a" d="M0 0h240v150H0z"/><circle cx="165" cy="72" r="59" fill="#ff652e"/>${lines}<text x="10" y="28" style="font-family:var(--display,sans-serif)" font-weight="900" font-size="24" letter-spacing="-1.5">02</text><path transform="translate(48 19)" d="${star}" stroke="black" stroke-width="3"/></svg>`
  const w = Math.min(stage.clientWidth - 76, 270)
  let rect = {
    x: (stage.clientWidth - w) / 2,
    y: (stage.clientHeight - w * 0.625) / 2,
    width: w,
    height: w * 0.625,
  }
  // A temporary fit at one angle or screen size must not shrink the next rotation.
  let requested = rect
  let angle = num('angle', 0)
  const slider = add(controls, 'input', 'bdx-angle')
  slider.type = 'range'
  slider.min = '-90'
  slider.max = '90'
  slider.step = '5'
  slider.value = String(angle)
  slider.setAttribute('aria-label', t('angle'))
  function draw(proposal: GestureRect, phase?: string) {
    // Reserve touch targets along all four edges even when the artwork is rotated.
    const rad = (angle * Math.PI) / 180
    const c = Math.abs(Math.cos(rad)),
      s = Math.abs(Math.sin(rad))
    const boundW = proposal.width * c + proposal.height * s,
      boundH = proposal.width * s + proposal.height * c
    const scale = Math.max(
      0.1,
      Math.min(1, (stage.clientWidth - 48) / boundW, (stage.clientHeight - 48) / boundH),
    )
    const width = proposal.width * scale,
      height = proposal.height * scale
    const mid = boxCenter(proposal)
    const dx = (boundW * scale) / 2 + 24,
      dy = (boundH * scale) / 2 + 24
    rect = {
      x: clamp(mid.x, dx, stage.clientWidth - dx) - width / 2,
      y: clamp(mid.y, dy, stage.clientHeight - dy) - height / 2,
      width,
      height,
    }
    position(art, rect, angle)
    readout.value = `${Math.round(width)} × ${Math.round(height)}  /  ${angle}°`
    if (phase) emit('resize', { phase, width: rounded(width), height: rounded(height), angle })
  }
  slider.addEventListener(
    'input',
    () => {
      angle = slider.valueAsNumber
      draw(requested, 'rotate')
      tools.onSettingChange?.('angle', angle)
    },
    { signal },
  )
  for (const edge of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const) {
    const knob = add(art, 'button', 'bdx-knob')
    knob.type = 'button'
    knob.dataset.edge = edge
    knob.setAttribute('aria-label', `${t('handle')} · ${t(`edge.${edge}`)}`)
    knob.style.cursor = `${edge}-resize`
    knob.style.top = edge.includes('n') ? '0' : edge.includes('s') ? '100%' : '50%'
    knob.style.left = edge.includes('w') ? '0' : edge.includes('e') ? '100%' : '50%'
    movable(
      ui,
      knob,
      () => rect,
      (start, delta, phase) => {
        const next = resizeRect(start, edge, rotatePoint(delta, -angle), {
          minWidth: 68,
          minHeight: 48,
          aspectRatio: options.aspectRatio !== false,
          fromCenter: options.fromCenter === true,
        })
        const mid = rotatePoint(boxCenter(next), angle, boxCenter(start))
        draw({ ...next, x: mid.x - next.width / 2, y: mid.y - next.height / 2 }, phase)
        requested = rect
      },
    )
  }
  draw(requested)
  watchSize(ui, () => draw(requested))
  return (next: Options) => {
    Object.assign(options, next)
    const degrees = num('angle', 0)
    if (degrees === angle) return
    angle = degrees
    slider.value = String(angle)
    draw(requested)
  }
}

type Piece = GestureRect & { rotation: number }
function extent(items: Piece[]): GestureRect {
  const margins = items.map((item) => {
    const radians = (item.rotation * Math.PI) / 180
    const half = (item.width * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians)))) / 2
    return { ...boxCenter(item), half }
  })
  const x = Math.min(...margins.map((p) => p.x - p.half)),
    y = Math.min(...margins.map((p) => p.y - p.half))
  return {
    x,
    y,
    width: Math.max(...margins.map((p) => p.x + p.half)) - x,
    height: Math.max(...margins.map((p) => p.y + p.half)) - y,
  }
}
function groupDemo(ui: Scene) {
  const { stage, readout, options, t, button, signal, emit, num } = ui
  if (options.snap !== false) ui.hint.textContent = t('keyboardAlign')
  const selected = new Set([0, 1])
  const outline = add(stage, 'div', 'bdx-selection')
  const guideX = add(stage, 'div', 'bdx-guide bdx-vertical')
  const guideY = add(stage, 'div', 'bdx-guide bdx-horizontal')
  const unit = () =>
    Math.max(1, Math.min(98, stage.clientWidth / 4.6, (stage.clientHeight - 28) / 2.5))
  let mid = center(stage)
  let size = unit()
  function initial() {
    return [
      [-1.68, -1.08],
      [-0.39, -1.08],
      [-1.03, 0.26],
      [0.85, -0.12],
    ].map(([x = 0, y = 0]) => ({
      x: mid.x + x * size,
      y: mid.y + y * size,
      width: size,
      height: size,
      rotation: 0,
    }))
  }
  let pieces = initial()
  const buttons = pieces.map((_, id) => {
    const node = add(stage, 'button', 'bdx-piece')
    node.type = 'button'
    node.setAttribute('aria-label', `${t('shape')} ${id + 1}`)
    node.setAttribute('aria-description', ui.hint.textContent ?? '')
    add(node, 'span', 'bdx-check').setAttribute('aria-hidden', 'true')
    node.dataset.index = String(id)
    node.addEventListener(
      'click',
      () => {
        if (selected.has(id)) selected.delete(id)
        else selected.add(id)
        render()
        emit('select', { count: selected.size })
      },
      { signal },
    )
    movable(
      ui,
      node,
      () => pieces,
      (before, delta, phase, accelerated) => {
        if (!selected.has(id)) {
          selected.clear()
          selected.add(id)
        }
        move(before, { ...identity(), ...delta }, phase, accelerated)
      },
    )
    return node
  })
  const active = (list: Piece[]) => list.filter((_, id) => selected.has(id))
  function render() {
    buttons.forEach((btn, id) => {
      const piece = pieces[id]
      if (piece) position(btn, piece, piece.rotation)
      btn.setAttribute('aria-pressed', String(selected.has(id)))
    })
    readout.value = `${t('selected')}   ${selected.size} / ${pieces.length}`
    outline.hidden = !selected.size
    if (selected.size) position(outline, extent(active(pieces)))
    for (const control of actions) control.disabled = !selected.size
    guideX.hidden = guideY.hidden = true
  }
  function move(before: Piece[], delta: GestureTransform, phase: string, accelerated = false) {
    if (!selected.size) return
    if (phase === 'cancel') {
      pieces = before
      render()
      return
    }
    const transformed = transformGroup(before, delta)
    const box = extent(active(transformed))
    if (
      box.width > stage.clientWidth - 28 ||
      box.height > stage.clientHeight - 28 ||
      (delta.scale < 1 && active(transformed).some((p) => p.width < 36))
    )
      return
    const others = before.filter((_, id) => !selected.has(id)).map((p) => extent([p]))
    const snap = options.snap !== false && (phase === 'move' || phase === 'end' || accelerated)
    const aligned = snap
      ? alignRect(box, others, { threshold: num('threshold', 8), gap: num('gap', 12) })
      : box
    const x = clamp(aligned.x, 14, stage.clientWidth - 14 - box.width),
      y = clamp(aligned.y, 14, stage.clientHeight - 14 - box.height)
    const shift = { x: x - box.x, y: y - box.y }
    pieces = before.map((piece, id) => {
      const next = transformed[id]
      return selected.has(id) && next
        ? { ...next, x: next.x + shift.x, y: next.y + shift.y }
        : piece
    })
    render()
    if (snap && phase === 'move') {
      guideX.hidden = aligned.x === box.x
      guideY.hidden = aligned.y === box.y
      guideX.style.left = `${x}px`
      guideY.style.top = `${y}px`
    }
    emit('group', {
      phase,
      count: selected.size,
      x: rounded(x),
      y: rounded(y),
      rotation: delta.rotation,
      scale: delta.scale,
      snapped: aligned.x !== box.x || aligned.y !== box.y,
    })
  }
  function adjust(scale: number, rotation: number) {
    if (!selected.size) return
    const pivot = boxCenter(extent(active(pieces)))
    const offset = rotatePoint(pivot, rotation)
    move(
      pieces,
      { x: pivot.x - offset.x * scale, y: pivot.y - offset.y * scale, scale, rotation },
      'transform',
    )
  }
  const actions = [
    button('zoomOut', () => adjust(1 / 1.1, 0)),
    button('zoomIn', () => adjust(1.1, 0)),
    button('counter', () => adjust(1, -15)),
    button('clockwise', () => adjust(1, 15)),
  ]
  render()
  watchSize(ui, () => {
    if (!stage.clientWidth || !stage.clientHeight) return
    // The same stage moves into the parameter sheet. Keep edits relative to its center.
    const next = center(stage)
    const ratio = unit() / size
    pieces = pieces.map((piece) => {
      const side = piece.width * ratio
      const half = (extent([piece]).width * ratio) / 2
      const p = boxCenter(piece)
      return {
        ...piece,
        x: clamp(next.x + (p.x - mid.x) * ratio, half, 2 * next.x - half) - side / 2,
        y: clamp(next.y + (p.y - mid.y) * ratio, half, 2 * next.y - half) - side / 2,
        width: side,
        height: side,
      }
    })
    mid = next
    size = unit()
    render()
  })
}

function splitDemo(ui: Scene) {
  const { stage, readout, num, t, signal, emit, controls } = ui
  const left = add(stage, 'div', 'bdx-pane bdx-sky')
  const right = add(stage, 'div', 'bdx-pane bdx-sun')
  const divider = add(stage, 'div', 'bdx-divider')
  const dimensions = add(controls, 'output', 'bdx-units')
  const arcs = Array.from(
    { length: 12 },
    (_, i) =>
      `<ellipse cx="140" cy="256" rx="${15 + i * 14}" ry="122" stroke="#f7f5ec" fill="none" stroke-width="1.5"/>`,
  ).join('')
  left.innerHTML = `<svg viewBox="0 0 280 290" aria-hidden="true"><circle cx="140" cy="105" r="53" fill="#e5f34a"/><path d="M0 152h280v138H0z" fill="#3858fa"/>${arcs}</svg>`
  const rays = Array.from(
    { length: 26 },
    (_, i) =>
      `<path d="M140 145l-8 -115h16z" fill="#16171c" transform="rotate(${(i * 360) / 26} 140 145)"/>`,
  ).join('')
  right.innerHTML = `<svg viewBox="0 0 280 290" aria-hidden="true">${rays}<circle cx="140" cy="145" r="44" fill="#f9f6ed"/></svg>`
  add(left, 'span', 'bdx-num', '01')
  add(right, 'span', 'bdx-num', '02')
  divider.setAttribute('role', 'separator')
  divider.tabIndex = 0
  divider.setAttribute('aria-label', t('divider'))
  divider.setAttribute('aria-orientation', 'vertical')
  let ratio = num('start', 42) / 100
  function update(start: number, delta: number, phase?: string) {
    const width = stage.clientWidth
    if (!width) return
    const min = Math.min(num('min', 64), width / 2)
    const [a = 0, b = 0] = resizeSplit([width * start, width * (1 - start)], 0, delta, { min })
    ratio = a / width
    left.style.width = `${a}px`
    right.style.width = `${b}px`
    divider.style.left = `${a}px`
    divider.setAttribute('aria-valuenow', String(Math.round(ratio * 100)))
    divider.setAttribute('aria-valuemin', String(Math.round((min / width) * 100)))
    divider.setAttribute('aria-valuemax', String(Math.round(((width - min) / width) * 100)))
    readout.value = `${Math.round(ratio * 100)}% / ${100 - Math.round(ratio * 100)}%`
    dimensions.value = `${Math.round(a)} px  /  ${Math.round(b)} px`
    if (phase) emit('split', { phase, left: rounded(a), right: rounded(b) })
  }
  movable(
    ui,
    divider,
    () => ratio,
    (base, delta, phase) => update(base, delta.x, phase),
  )
  divider.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Home' && e.key !== 'End') return
      e.preventDefault()
      update(ratio, e.key === 'Home' ? -stage.clientWidth : stage.clientWidth, 'keyboard')
    },
    { signal },
  )
  watchSize(ui, () => update(ratio, 0))
  update(ratio, 0)
}

function recognizersDemo(ui: Scene) {
  const { focusable, stage, hint, controls, readout, t, track, emit, options, num, signal } = ui
  const mode =
    options.mode === 'race' || options.mode === 'sequence' || options.mode === 'exclusive'
      ? options.mode
      : 'simultaneous'
  if (mode === 'sequence') hint.textContent = t('sequence')
  focusable()
  if (mode !== 'sequence') add(stage, 'div', 'bdx-edge', '›')
  const radar = add(stage, 'div', 'bdx-radar')
  radar.setAttribute('aria-hidden', 'true')
  const dial = Array.from(
    { length: 32 },
    (_, index) =>
      `<path d="M100 8v${index % 4 ? 5 : 13}" transform="rotate(${index * 11.25} 100 100)" stroke="${index % 4 ? '#898d99' : '#f7f6eb'}" stroke-width="2"/>`,
  ).join('')
  radar.innerHTML = `<svg viewBox="0 0 200 200">${dial}<circle cx="100" cy="100" r="68" fill="none" stroke="#525764"/><circle cx="100" cy="100" r="52" fill="#e5f34a"/><path d="M77 123l45-45m-42 0h42v42" fill="none" stroke="#17191f" stroke-width="12"/></svg>`
  const status = add(stage, 'div', 'bdx-signal', t('ready'))
  status.setAttribute('role', 'status')
  const key = add(controls, 'button', 'bdx-kbd', t('keys'))
  key.type = 'button'
  key.addEventListener('click', () => stage.focus(), { signal })
  readout.value = '0 px/s'
  const matches = new Set<string>()
  const begin = () => {
    matches.clear()
    status.textContent = '…'
    readout.value = '0 px/s'
  }
  stage.addEventListener('pointerdown', begin, { signal })
  const hold = { name: 'longPress' as const, delay: num('delay', 450) }
  const config: GestureOptions = {
    mode,
    recognizers:
      mode === 'sequence'
        ? [hold, 'pan']
        : [
            { name: 'edge', inset: 30, priority: 4 },
            { name: 'flick', minSpeed: num('minSpeed', 500), priority: 3 },
            { name: 'swipe', priority: 2 },
            hold,
            'doubleTap',
            'tap',
            'pan',
          ],
    onGesture(e) {
      if (signal.aborted) return
      if (e.phase === 'cancel') matches.delete(e.name)
      else matches.add(e.name)
      status.textContent = [...matches].map(t).join(' · ') || t('cancel')
      const speed = Math.round(e.speed)
      readout.value = `${speed} px/s`
      const { x, y } = e.translation
      radar.style.transform = `translate(${clamp(x / 4, -40, 40)}px,${clamp(y / 4, -25, 25)}px)`
      const angle = speed ? (Math.atan2(e.velocity.y, e.velocity.x) * 180) / Math.PI + 45 : 0
      const arrow = radar.querySelector('svg')
      if (arrow && speed) arrow.style.transform = `rotate(${angle}deg)`
      emit(e.name, { phase: e.phase, speed, x: rounded(x), y: rounded(y), mode })
    },
  }
  track(gestures(stage, { ...config, local: true }))
  // A keyboard contact uses real key timing and the same recognizers as pointer input.
  const keys = createGestures(config)
  let cursor: GesturePoint | undefined
  let timer: number | undefined
  function schedule() {
    window.clearTimeout(timer)
    const due = keys.nextDeadline()
    if (due !== undefined)
      timer = window.setTimeout(
        () => {
          keys.advance(performance.now())
          schedule()
        },
        Math.max(0, due - performance.now()),
      )
  }
  function send(type: 'down' | 'move' | 'up') {
    if (!cursor) return
    keys.input({ type, id: 1, pointerType: 'keyboard', ...cursor, time: performance.now() })
    schedule()
  }
  function cancel() {
    if (!cursor) return
    cursor = undefined
    window.clearTimeout(timer)
    keys.cancel('keyboard')
  }
  stage.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') {
        cancel()
        return
      }
      if (event.code === 'Space') {
        event.preventDefault()
        if (cursor) return
        begin()
        cursor = event.shiftKey ? { x: 0, y: stage.clientHeight / 2 } : center(stage)
        send('down')
      } else if (cursor) {
        const delta = arrows(event)
        if (!delta) return
        cursor = { x: cursor.x + delta.x * 10, y: cursor.y + delta.y * 10 }
        send('move')
      }
    },
    { signal },
  )
  stage.addEventListener(
    'keyup',
    (event) => {
      if (event.code !== 'Space') return
      event.preventDefault()
      send('up')
      cursor = undefined
    },
    { signal },
  )
  stage.addEventListener('blur', cancel, { signal })
  track({
    destroy() {
      window.clearTimeout(timer)
      keys.destroy()
    },
  })
}
