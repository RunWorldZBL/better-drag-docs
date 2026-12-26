import {
  type DraggableOptions,
  type DragInfo,
  type DropInfo,
  draggable,
  dropZone,
  fileDrop,
  type SortableOptions,
  sortable,
  transfer,
} from 'better-drag/dnd'

let groupId = 0
type Value = number | boolean | string
type DemoTools = {
  reducedMotion?: boolean
  t: (key: string) => string
  emit: (type: string, data: Record<string, Value>) => void
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text?: string) {
  const element = document.createElement(tag)
  element.className = `bd-sort-${name}`
  if (text) element.textContent = text
  return element
}

function dragHandle(name: 'board-grip' | 'grip') {
  const handle = node('span', name)
  handle.innerHTML = `<svg aria-hidden="true" width=".75em" height="1em" viewBox="0 0 15 20" fill="currentColor">
    <circle cx="4" cy="3" r="1.8"/><circle cx="11" cy="3" r="1.8"/>
    <circle cx="4" cy="10" r="1.8"/><circle cx="11" cy="10" r="1.8"/>
    <circle cx="4" cy="17" r="1.8"/><circle cx="11" cy="17" r="1.8"/>
  </svg>`
  return handle
}

function art(index: number) {
  const print = node('span', 'art')
  print.dataset.print = String(index % 6)
  print.setAttribute('aria-hidden', 'true')
  print.append(node('i', 'shape'))
  return print
}

function number(value: number, width = 2) {
  return String(value).padStart(width, '0')
}

export function mount(
  root: HTMLElement,
  id: string,
  options: Record<string, Value>,
  tools: DemoTools,
): () => void {
  const t = (key: string) => tools.t(`sort.${key}`)
  const name = (i: number) => t(`art${i % 6}`)
  const range = (field: string, fallback: number, min: number, max: number) => {
    const value = Number(options[field])
    return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback
  }
  const controller = new AbortController()
  const events = { signal: controller.signal }
  const bindings: { destroy: () => void }[] = []
  const host = node('div', 'frame')
  host.classList.add('bd-sort')
  const stage = node('div', id)
  stage.dataset.demo = id
  const foot = node('div', 'foot')
  const status = node('span', 'status')
  status.setAttribute('role', 'status')
  const hint =
    id === 'board' && options.multiple === false
      ? 'single'
      : id === 'drop' && options.allow === false
        ? 'locked'
        : id
  const instruction = node('span', 'help')
  if (id === 'tree')
    instruction.append(node('span', 'touch', t('treeTouch')), node('span', 'keyboard', t('tree')))
  else instruction.textContent = t(hint)
  if (id === 'board') instruction.append(node('span', 'keyboard', ` ${t('columns')}`))
  foot.append(status, instruction)
  const keys = id === 'drop' ? t('keys').replace('↑ ↓', 'Ctrl + ← / →') : t('keys')
  if (id !== 'files') foot.append(node('kbd', 'keys', keys))
  function describe(el: HTMLElement, role = 'button') {
    el.setAttribute('role', role)
    el.setAttribute('aria-description', `${t(hint)} ${id === 'board' ? t('columns') : ''} ${keys}`)
  }
  host.append(stage, foot)
  root.replaceChildren(host)
  const announce = (text: string) => {
    if (status.textContent !== text) status.textContent = text
  }
  let active = true
  let afterDrop = () => {}
  let current: DragInfo | undefined
  const reduce = () => tools.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches
  const cards = () =>
    stage.querySelectorAll<HTMLElement>(
      '.bd-sort-card, .bd-sort-tile, .bd-sort-branch, .bd-sort-row, .bd-sort-stamp',
    )
  const positions = new Map<HTMLElement, DOMRect>()
  let ghost: HTMLElement | undefined
  let origin: DOMRect
  let mark: HTMLElement | undefined
  const lists: HTMLElement[] = []
  const indent = range('indent', 24, 12, 32)
  function destination(drop: DropInfo) {
    return (
      drop.index -
      (drop.from === drop.to && !drop.copy ? drop.indices.filter((i) => i < drop.index).length : 0)
    )
  }
  function metrics(list: HTMLElement, item: HTMLElement) {
    const style = getComputedStyle(list)
    const pad = Number.parseFloat(style.paddingTop)
    const height = item.offsetHeight
    return { pad, height, pitch: height + (Number.parseFloat(style.rowGap) || 0) }
  }
  // Layout offsets ignore transforms. Neither scrolling nor a moving neighbour changes the slot boundaries.
  function vertical(list: HTMLElement, count?: number) {
    lists.push(list)
    return ({ y }: { y: number }) => {
      if (!current) return 0
      const { pad, pitch } = metrics(list, current.item)
      const distance = y - list.getBoundingClientRect().top - list.clientTop + list.scrollTop - pad
      const length = count ?? list.childElementCount
      if (current.from !== list || current.copy)
        return Math.max(0, Math.min(length, Math.round(distance / pitch)))
      const index = Math.max(0, Math.min(length - 1, Math.floor(distance / pitch)))
      const start = current.indices[0] ?? 0
      if (id === 'tree' && current.indices.includes(index)) return start
      return index + Number(index > start)
    }
  }
  let previewOrder = (drag: DragInfo, drop: DropInfo | null) => {
    for (const list of lists) {
      const { pad, height, pitch } = metrics(list, drag.item)
      const removing = drop && drag.from === list && !drag.copy
      const inserting = drop?.to === list
      const rows = list.querySelectorAll<HTMLElement>(
        '.bd-sort-card, .bd-sort-branch, .bd-sort-row',
      )
      if (drag.input !== 'keyboard')
        rows.forEach((row, i) => {
          const index = Number(row.dataset.index ?? i)
          const removed = removing ? drag.indices.filter((n) => n < index).length : 0
          const added = inserting && index >= drop.index ? drag.items.length : 0
          row.style.translate =
            removing && drag.items.includes(row) ? '' : `0 ${(added - removed) * pitch}px`
        })
      if (inserting) {
        const inset = Math.min(drop.depth * indent, list.clientWidth * 0.48)
        slot(
          list,
          pad + inset,
          pad + destination(drop) * pitch,
          list.clientWidth - 2 * pad - inset,
          height + (drag.items.length - 1) * pitch,
        )
      }
    }
  }

  function slot(list: HTMLElement, left: number, top: number, width: number, height: number) {
    mark = list
    list.setAttribute('data-slot', '')
    list.style.setProperty('--slot-x', `${left}px`)
    list.style.setProperty('--slot-y', `${top}px`)
    list.style.setProperty('--slot-w', `${width}px`)
    list.style.setProperty('--slot-h', `${height}px`)
  }
  function capture() {
    positions.clear()
    if (reduce()) return
    for (const card of cards()) positions.set(card, card.getBoundingClientRect())
  }
  function settle(drag: DragInfo | DropInfo) {
    const drop = 'to' in drag ? drag : undefined
    current = undefined
    mark?.removeAttribute('data-slot')
    stage.removeAttribute('data-sliding')
    stage.removeAttribute('data-keyboard')
    for (const el of stage.querySelectorAll('[data-over]')) el.removeAttribute('data-over')
    for (const card of cards()) {
      card.style.removeProperty('translate')
      card.classList.remove('bd-sort-moving')
    }
    if (drop) afterDrop()
    if (active && ghost && !reduce()) {
      const target = drop?.copy
        ? drop.to.children[drop.index + drag.items.indexOf(drag.item)]
        : drag.item
      if (target instanceof HTMLElement) {
        origin.x += drag.point.x - drag.start.x
        origin.y += drag.point.y - drag.start.y
        positions.set(target, origin)
      }
    }
    ghost = undefined
    if (active && !reduce()) {
      // Resume from the visible positions, including an interrupted neighbour transition.
      for (const [card, before] of positions) {
        if (!card.isConnected) continue
        const rect = card.getBoundingClientRect()
        const x = before.x - rect.x,
          y = before.y - rect.y
        if (id === 'virtual' && Math.abs(y) > stage.clientHeight) continue
        if (x || y)
          card.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], {
            duration: 190,
            easing: 'cubic-bezier(.2,.8,.2,1)',
          })
      }
    }
    positions.clear()
  }
  const shared: DraggableOptions = {
    preview: ({ item, items }) => {
      ghost = node('div', 'overlay')
      ghost.classList.add('bd-sort')
      const frame = node('div', 'ghost')
      frame.style.width = `${host.clientWidth}px`
      ghost.append(frame)
      const sample = item.cloneNode(true) as HTMLElement
      sample.style.removeProperty('top')
      sample.style.removeProperty('--inset')
      sample.style.width = `${item.offsetWidth}px`
      sample.style.height = `${item.offsetHeight}px`
      frame.toggleAttribute('data-grip', !!item.closest('[data-grip]'))
      frame.append(sample)
      if (items.length > 1) ghost.append(node('span', 'badge', String(items.length)))
      return ghost
    },
    onStart: (drag) => {
      const { item, items, copy, input } = drag
      for (const animation of stage.getAnimations({ subtree: true })) animation.cancel()
      current = drag
      origin = item.getBoundingClientRect()
      if (ghost) {
        // Container queries and the modal top layer must match the original card.
        if (host.closest('dialog')) root.append(ghost)
        if (id === 'drop') {
          // The stamp is rotated, so its bounding box includes extra space around the artwork.
          ghost.style.translate = `${(origin.width - item.offsetWidth) / 2}px ${(origin.height - item.offsetHeight) / 2}px`
        }
      }
      stage.toggleAttribute('data-keyboard', input === 'keyboard')
      if (input !== 'keyboard' && !reduce()) stage.setAttribute('data-sliding', '')
      if (!copy && input !== 'keyboard')
        for (const row of items) row.classList.add('bd-sort-moving')
      tools.emit('start', { input, count: items.length })
    },
    onMove: (drag, proposal) => {
      const target = proposal?.to
      for (const el of stage.querySelectorAll<HTMLElement>('[data-zone]'))
        el.toggleAttribute('data-over', el === target)
      mark?.removeAttribute('data-slot')
      if (proposal) {
        const index = destination(proposal)
        announce(`${target?.dataset.zone ?? ''} → ${number(index + 1)}`)
      } else announce(t('blocked'))
      previewOrder(drag, proposal)
    },
    onEnd: (drop) => {
      settle(drop)
      const { index, depth, copy, indices } = drop
      announce(t(copy ? 'copied' : 'placed'))
      tools.emit('drop', { index, depth, copy, count: indices.length })
    },
    onCancel: (drag) => {
      if (active) capture()
      settle(drag)
      if (!active) return
      announce(t(drag.reason === 'rejected' ? 'blocked' : 'cancelled'))
      tools.emit('cancel', { reason: drag.reason })
    },
  }
  const sort: SortableOptions = { ...shared, placeholder: false, onDrop: capture }
  if (id === 'board') {
    const scrollTip = node('span', 'scroll-tip', `${t('scroll')} `)
    scrollTip.hidden = true
    instruction.prepend(scrollTip)
    const multiple = options.multiple !== false
    const capacity = range('capacity', 4, 1, 6)
    const group = `prints-${++groupId}`
    const columnUpdates: (() => void)[] = []
    const amount = Math.min(2, capacity - 1)
    const resize = new ResizeObserver(() => {
      for (const update of columnUpdates) update()
    })
    bindings.push({ destroy: () => resize.disconnect() })
    for (const side of [0, 1]) {
      const column = node('div', 'column')
      const title = t(side ? 'edition' : 'library')
      const head = node('div', 'heading', title)
      const count = node('span', 'count')
      head.append(count)
      const list = node('div', 'list')
      list.dataset.zone = title
      list.setAttribute('role', 'group')
      list.setAttribute('aria-label', title)
      for (let i = side ? 4 : 0; i < (side ? 4 + amount : 4); i++) {
        const row = node('div', 'card')
        // Keep focus while the two sortable bindings exchange ownership of this row.
        row.tabIndex = 0
        describe(row, multiple ? 'group' : 'button')
        row.setAttribute('aria-label', name(i))
        const grip = dragHandle('board-grip')
        grip.setAttribute('aria-hidden', 'true')
        row.append(grip, art(i), node('span', 'title', name(i)))
        if (multiple) {
          const box = node('input', 'check')
          box.type = 'checkbox'
          box.setAttribute('aria-label', name(i))
          row.append(box)
        } else row.append(node('span', 'serial', number(i + 1)))
        list.append(row)
      }
      column.append(head, list)
      stage.append(column)
      const binding = sortable(list, {
        ...sort,
        insert: vertical(list),
        group,
        copy: options.copy === true,
        selected: (item) => Boolean(item.querySelector('input:checked')),
        accept: ({ from, to, items, copy }) =>
          !side || (from === to && !copy) || to.childElementCount + items.length <= capacity,
      })
      bindings.push(binding)
      columnUpdates.push(() => {
        count.textContent = number(list.childElementCount) + (side ? ` / ${number(capacity)}` : '')
        // Leave the card body available for native scrolling as soon as the column fills.
        // Animated overflow is temporary. Measure the settled layout of the last card.
        const last = list.lastElementChild
        const grip =
          options.gripOnly === true ||
          (last instanceof HTMLElement &&
            last.offsetTop +
              last.offsetHeight +
              Number.parseFloat(getComputedStyle(list).paddingBottom) >
              list.clientHeight)
        if (grip === list.hasAttribute('data-grip')) return
        list.toggleAttribute('data-grip', grip)
        scrollTip.hidden = !stage.querySelector('[data-grip]')
        binding.update({ touchHandle: grip ? '.bd-sort-board-grip' : null })
      })
      resize.observe(list)
    }
    stage.addEventListener(
      'change',
      () => {
        const count = stage.querySelectorAll('input:checked').length
        announce(`${t('selected')} ${number(count)}`)
        tools.emit('selection', { count })
      },
      events,
    )
    afterDrop = () => {
      for (const update of columnUpdates) update()
      for (const input of stage.querySelectorAll<HTMLInputElement>('input')) input.checked = false
    }
    afterDrop()
  }

  if (id === 'grid') {
    const columns = range('columns', 3, 2, 4)
    stage.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`
    stage.style.gridAutoRows =
      columns === 2 ? 'var(--sort-short-row, 108px)' : 'var(--sort-tall-row, 157px)'
    for (let i = 0; i < (columns === 4 ? 8 : 6); i++) {
      const tile = node('div', 'tile')
      describe(tile)
      tile.append(art(i), node('span', 'number', number(i + 1)))
      tile.setAttribute('aria-label', `${number(i + 1)} ${name(i)}`)
      stage.append(tile)
    }
    // The hit areas stay put as the pictures slide past one another.
    previewOrder = ({ item, indices, input }, drop) => {
      const tiles = Array.from(cards())
      const order = drop ? transfer(tiles, indices, tiles, drop.index).target : tiles
      for (const tile of tiles) {
        const next = tiles[order.indexOf(tile)] ?? tile
        if (tile === item)
          slot(stage, next.offsetLeft, next.offsetTop, next.offsetWidth, next.offsetHeight)
        else if (input !== 'keyboard')
          tile.style.translate = `${next.offsetLeft - tile.offsetLeft}px ${next.offsetTop - tile.offsetTop}px`
      }
    }
    bindings.push(
      sortable(stage, {
        ...sort,
        layout: 'grid',
        threshold: range('threshold', 4, 0, 24),
        insert({ x, y }) {
          const tiles = Array.from(cards())
          const rect = stage.getBoundingClientRect()
          const column = Math.min(columns - 1, Math.floor(((x - rect.left) * columns) / rect.width))
          const row = Math.floor(((y - rect.top) * (tiles.length / columns)) / rect.height)
          const index = Math.min(tiles.length - 1, row * columns + column)
          return index + Number(!!current && index > tiles.indexOf(current.item))
        },
      }),
    )
  }
  if (id === 'tree') {
    for (let i = 0; i < 6; i++) {
      const row = node('div', 'branch')
      describe(row)
      row.dataset.depth = String(i % 3 ? 1 : 0)
      row.append(
        node('span', 'fork'),
        art(i),
        node('span', 'title', name(i)),
        node('span', 'serial', number(i + 1)),
      )
      stage.append(row)
    }
    afterDrop = () => {
      for (const row of stage.querySelectorAll<HTMLElement>('.bd-sort-branch')) {
        const depth = Number(row.dataset.depth)
        row.style.setProperty('--inset', `${depth * indent}px`)
        row.setAttribute('aria-description', `${t('level')} ${depth + 1} · ${t(hint)} ${keys}`)
      }
    }
    afterDrop()
    bindings.push(sortable(stage, { ...sort, layout: 'tree', indent, insert: vertical(stage) }))
  }

  if (id === 'virtual') {
    const count = range('count', 1000, 100, 10000)
    const size = 48
    let records = Array.from({ length: count }, (_, i) => i + 1)
    const header = node('div', 'heading', t('library'))
    const counter = node('span', 'count')
    header.append(counter)
    const viewport = node('div', 'window')
    const spacer = node('div', 'spacer')
    spacer.style.height = `${count * size}px`
    viewport.append(spacer)
    stage.append(header, viewport)
    function render() {
      const start = Math.max(0, Math.min(count - 1, Math.floor(viewport.scrollTop / size)))
      const end = Math.min(count, start + Math.ceil((viewport.clientHeight || 288) / size))
      counter.textContent = `${start + 1}–${end} / ${count}`
      const rows = new Map<number, HTMLElement>()
      for (const row of viewport.querySelectorAll<HTMLElement>('.bd-sort-row'))
        rows.set(Number(row.dataset.code), row)
      for (let i = Math.max(0, start - 1); i < Math.min(end + 2, count); i++) {
        const code = records[i] ?? 0
        const row = rows.get(code) ?? node('div', 'row')
        rows.delete(code)
        if (!row.parentElement) {
          row.dataset.code = String(code)
          const handle = dragHandle('grip')
          describe(handle)
          handle.setAttribute('aria-label', `${name(code - 1)} ${number(code, 4)}`)
          row.append(
            node('span', 'serial'),
            art(code - 1),
            node('span', 'title', name(code - 1)),
            node('span', 'serial', `#${number(code, 4)}`),
            handle,
          )
          viewport.append(row)
        }
        row.dataset.index = String(i)
        row.style.top = `${i * size}px`
        const label = row.firstElementChild
        if (label) label.textContent = number(i + 1, 4)
      }
      for (const row of rows.values()) if (row !== current?.item) row.remove()
    }
    render()
    viewport.addEventListener('scroll', render, events)
    afterDrop = render
    bindings.push(
      sortable(viewport, {
        ...sort,
        items: '.bd-sort-row',
        handle: '.bd-sort-grip',
        virtual: { count, size },
        insert: vertical(viewport, count),
        autoScroll: { speed: range('speed', 720, 0, 1500) },
        onDrop: ({ indices, index }) => {
          capture()
          records = transfer(records, indices, records, index).target
        },
        onCancel: (event) => {
          sort.onCancel?.(event)
          render()
        },
      }),
    )
  }
  if (id === 'drop') {
    const group = `stamp-${++groupId}`
    const home = node('div', 'home')
    home.dataset.zone = t('tray')
    const stamp = node('div', 'stamp')
    describe(stamp)
    stamp.append(art(2), node('strong', 'title', name(2)))
    home.append(stamp)
    const targets = node('div', 'targets')
    stage.append(home, targets)
    bindings.push(draggable(stamp, { ...shared, group, threshold: range('threshold', 4, 0, 24) }))
    for (const allowed of [options.allow !== false, false]) {
      const zone = node('div', 'target')
      zone.dataset.zone = t(allowed ? 'open' : 'closed')
      zone.dataset.allowed = String(allowed)
      const label = node('span', 'target-label', zone.dataset.zone)
      const mark = node('span', 'target-mark')
      mark.setAttribute('aria-hidden', 'true')
      label.prepend(mark)
      zone.append(label)
      targets.append(zone)
      bindings.push(
        dropZone(zone, { group, accept: () => allowed, onDrop: ({ item }) => zone.append(item) }),
      )
    }
    bindings.push(dropZone(home, { group, onDrop: ({ item }) => home.append(item) }))
  }
  if (id === 'files') {
    const zone = node('div', 'inbox')
    const file = node('input', 'picker')
    file.type = 'file'
    file.multiple = options.multiple !== false
    if (options.imagesOnly === true) file.accept = 'image/*'
    file.hidden = true
    const button = node('button', 'choose', t('choose'))
    button.type = 'button'
    button.addEventListener('click', () => file.click(), events)
    const summary = node('div', 'summary', t('local'))
    summary.setAttribute('role', 'status')
    zone.append(art(0), node('strong', 'prompt', t('dragFiles')), button, summary, file)
    stage.append(zone)
    function accept(files: File[]) {
      const matching = files.filter((item) => !file.accept || item.type.startsWith('image/'))
      const accepted = file.multiple ? matching.length : Math.min(1, matching.length)
      const rejected = files.length - accepted
      summary.textContent = `${t('accepted')} ${accepted} · ${t('rejected')} ${rejected}`

      tools.emit('files', { accepted, rejected })
    }
    file.addEventListener(
      'change',
      () => {
        accept(Array.from(file.files ?? []))
        file.value = ''
      },
      events,
    )
    bindings.push(
      fileDrop(zone, {
        onActive: (over) => zone.toggleAttribute('data-over', over),
        onFiles: accept,
      }),
    )
  }

  return () => {
    active = false
    controller.abort()
    for (const control of bindings) control.destroy()
    host.remove()
  }
}
