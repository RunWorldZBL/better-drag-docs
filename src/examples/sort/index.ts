import {
  type DraggableOptions,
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
  t: (key: string) => string
  emit: (type: string, data: Record<string, Value>) => void
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text?: string) {
  const element = document.createElement(tag)
  element.className = `bd-sort-${name}`
  if (text) element.textContent = text
  return element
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
  const instruction = node('span', 'help', t(hint))
  foot.append(status, instruction)
  const keys = id === 'drop' ? t('keys').replace('↑ ↓', 'Ctrl + ← / →') : t('keys')
  if (id !== 'files') foot.append(node('kbd', 'keys', keys))
  function describe(el: HTMLElement, role = 'button') {
    el.setAttribute('role', role)
    el.setAttribute('aria-description', `${t(hint)} ${keys}`)
  }
  host.append(stage, foot)
  root.replaceChildren(host)
  const announce = (text: string) => {
    if (status.textContent !== text) status.textContent = text
  }
  let active = true
  let afterDrop = () => {}
  let current: HTMLElement | undefined
  const shared: DraggableOptions = {
    preview: ({ item }) => {
      const ghost = node('div', 'ghost')
      ghost.classList.add('bd-sort')
      const sample = item.cloneNode(true) as HTMLElement
      sample.style.removeProperty('top')
      sample.style.removeProperty('--inset')
      ghost.append(sample)
      return ghost
    },
    onStart: ({ item, indices, input }) => {
      current = item
      item.classList.add('bd-sort-moving')
      tools.emit('start', { input, count: indices.length })
    },
    onMove: (_, proposal) => {
      const target = proposal?.to
      for (const el of stage.querySelectorAll<HTMLElement>('[data-zone]'))
        el.toggleAttribute('data-over', el === target)
      if (proposal) announce(`${target?.dataset.zone ?? ''} → ${number(proposal.index + 1)}`)
      else announce(t('blocked'))
    },
    onEnd: ({ index, depth, copy, indices }) => {
      cleanup()
      afterDrop()
      announce(t(copy ? 'copied' : 'placed'))
      tools.emit('drop', { index, depth, copy, count: indices.length })
    },
    onCancel: ({ reason }) => {
      cleanup()
      if (!active) return
      announce(t(reason === 'rejected' ? 'blocked' : 'cancelled'))
      tools.emit('cancel', { reason })
    },
  }
  function cleanup() {
    current?.classList.remove('bd-sort-moving')
    current = undefined
    for (const el of stage.querySelectorAll('[data-over]')) el.removeAttribute('data-over')
  }
  const sort: SortableOptions = {
    ...shared,
    placeholder: () => {
      const mark = node('div', 'mark')
      mark.classList.add('bd-sort')
      return mark
    },
  }
  if (id === 'board') {
    instruction.prepend(node('span', 'scroll-tip', `${t('scroll')} `))
    const multiple = options.multiple !== false
    const capacity = range('capacity', 4, 1, 6)
    const group = `prints-${++groupId}`
    const counts: (() => void)[] = []
    const amount = Math.min(2, capacity - 1)
    const checkOverflow = (list: Element) => {
      list.toggleAttribute('data-scrollable', list.scrollHeight > list.clientHeight)
    }
    const resize = new ResizeObserver((entries) => {
      for (const entry of entries) checkOverflow(entry.target)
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
      resize.observe(list)
      counts.push(() => {
        count.textContent = number(list.childElementCount) + (side ? ` / ${number(capacity)}` : '')
        checkOverflow(list)
      })
      for (let i = side ? 4 : 0; i < (side ? 4 + amount : 4); i++) {
        const row = node('div', 'card')
        // Keep focus while the two sortable bindings exchange ownership of this row.
        row.tabIndex = 0
        describe(row, multiple ? 'group' : 'button')
        row.setAttribute('aria-label', name(i))
        const grip = node('span', 'board-grip', '⠿')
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
      // A touch scroll must not start a sort. Keep full-card mouse and keyboard operation.
      column.addEventListener(
        'pointerdown',
        (event) => {
          if (
            event.pointerType === 'touch' &&
            list.hasAttribute('data-scrollable') &&
            event.target instanceof Element &&
            event.target.closest('.bd-sort-card') &&
            !event.target.closest('.bd-sort-board-grip, input')
          )
            event.stopPropagation()
        },
        { ...events, capture: true },
      )
      bindings.push(
        sortable(list, {
          ...sort,
          group,
          copy: options.copy === true,
          selected: (item) => Boolean(item.querySelector('input:checked')),
          accept: ({ from, to, items, copy }) =>
            !side || (from === to && !copy) || to.childElementCount + items.length <= capacity,
          clone: (item) => {
            const clone = item.cloneNode(true) as HTMLElement
            clone.classList.remove('bd-sort-moving')
            clone.style.removeProperty('touch-action')
            clone.style.removeProperty('user-select')
            return clone
          },
        }),
      )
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
      for (const update of counts) update()
      for (const input of stage.querySelectorAll<HTMLInputElement>('input')) input.checked = false
    }
    afterDrop()
  }

  if (id === 'grid') {
    const columns = range('columns', 3, 2, 4)
    stage.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`
    stage.style.gridAutoRows = columns === 2 ? '108px' : '157px'
    for (let i = 0; i < (columns === 4 ? 8 : 6); i++) {
      const tile = node('div', 'tile')
      describe(tile)
      tile.append(art(i), node('span', 'number', number(i + 1)))
      tile.setAttribute('aria-label', `${number(i + 1)} ${name(i)}`)
      stage.append(tile)
    }
    bindings.push(
      sortable(stage, { ...sort, layout: 'grid', threshold: range('threshold', 4, 0, 24) }),
    )
  }
  if (id === 'tree') {
    const indent = range('indent', 24, 12, 32)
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
    bindings.push(sortable(stage, { ...sort, layout: 'tree', indent }))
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
          const handle = node('span', 'grip', '⠿')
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
      for (const row of rows.values()) if (row !== current) row.remove()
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
        autoScroll: { speed: range('speed', 720, 0, 1500) },
        onDrop: ({ indices, index }) => {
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
      zone.append(node('span', 'target-label', zone.dataset.zone))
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
