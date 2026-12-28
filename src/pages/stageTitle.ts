import { drag } from 'better-drag'

const introduced = new WeakSet<HTMLElement>()

// The original text continues to own layout, font shaping and the accessible
// name. The optional visual layer follows its actual glyph positions.
export function animateTitle(root: HTMLElement) {
  const title = root.closest('.hero')?.querySelector<HTMLElement>('[data-lettering]')
  const text = title?.firstChild
  if (!title || !(text instanceof Text)) return
  const layer = document.createElement('button')
  layer.type = 'button'
  layer.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown Space Enter')
  title.setAttribute('aria-label', text.data)
  const letters = Array.from(text.data, (char, index) => ({ char, index }))
    .filter(({ char }) => char !== ' ')
    .map(({ char, index }) => {
      const node = document.createElement('span')
      node.dataset.letter = char
      layer.append(node)
      const range = new Range()
      range.setStart(text, index)
      range.setEnd(text, index + 1)
      return { node, range, index }
    })
  function measure() {
    const left = layer.getBoundingClientRect().left
    const rects = letters.map(({ range }) => range.getBoundingClientRect())
    letters.forEach(({ node }, i) => {
      const rect = rects[i]
      if (!rect) return
      node.style.left = `${rect.left - left}px`
      node.style.width = `${rect.width}px`
    })
  }
  title.append(layer)
  title.dataset.playful = ''
  measure()
  const size = new ResizeObserver(measure)
  size.observe(title)
  let held = -1
  const wave = (active: number, x = 0, y = -9) => {
    for (const { node, index } of letters) {
      const distance = Math.abs(active - index)
      const weight = active < 0 || distance > 2 ? 0 : 0.36 ** distance
      node.style.transform = `translate(${x * weight}px, ${y * weight}px)`
    }
  }
  // One tab stop for all letters. Keep the heading name independent of selection.
  let selected = 0
  const select = (position: number) => {
    selected = (position + letters.length) % letters.length
    const current = letters[selected]
    if (!current) return
    for (const { node } of letters) node.toggleAttribute('data-selected', node === current.node)
    const dragLabel = root.querySelector('.hero-cursor b')?.textContent ?? text.data
    layer.setAttribute(
      'aria-label',
      `${dragLabel} · ${text.data} · ${current.node.dataset.letter} (${selected + 1}/${letters.length})`,
    )
  }
  select(0)
  let pressed = ''
  const releaseKey = () => {
    if (!pressed) return
    pressed = ''
    wave(-1)
  }
  layer.onkeydown = (event) => {
    if (held !== -1 || event.altKey || event.ctrlKey || event.metaKey) return
    const key = event.key
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      releaseKey()
      select(selected + (key === 'ArrowLeft' ? -1 : 1))
    } else if (key === 'ArrowUp' || key === 'ArrowDown' || key === ' ' || key === 'Enter') {
      pressed = key
      wave(letters[selected]?.index ?? -1, 0, key === 'ArrowDown' ? 36 : -36)
    } else if (key === 'Escape') releaseKey()
    else return
    event.preventDefault()
  }
  layer.onkeyup = (event) => {
    if (event.key === pressed) releaseKey()
  }
  layer.onblur = releaseKey
  const intro = !introduced.has(title) && root.closest('[data-intro]') && performance.now() < 1200
  introduced.add(title)
  const controls = letters.map(({ node, index }, position) => {
    let grabX = 0
    let grabY = 0
    const drop = intro
      ? node.animate(
          [
            { translate: '0 -0.15em' },
            { translate: '0 0.025em', offset: 0.72 },
            { translate: '0 0' },
          ],
          { duration: 370, delay: 28 * index, fill: 'backwards', easing: 'ease-out' },
        )
      : null
    node.onpointerenter = (event) => {
      if (!pressed && held === -1 && event.pointerType !== 'touch') wave(index)
    }
    const release = () => {
      if (held !== index) return
      held = -1
      delete node.dataset.held
      wave(-1)
    }
    return drag(node, {
      mode: 'events',
      handle: (event) => event.pointerType !== 'touch' && held === -1,
      onDown: () => {
        releaseKey()
        select(position)
        const box = node.getBoundingClientRect()
        const line = layer.getBoundingClientRect()
        grabX = box.x - line.x - parseFloat(node.style.left)
        grabY = box.y - line.y
        drop?.cancel()
        held = index
        node.dataset.held = ''
        wave(index, grabX, grabY)
      },
      onDragMove: ({ displacement }) => {
        wave(
          index,
          Math.max(-42, Math.min(42, grabX + displacement.x)),
          Math.max(-56, Math.min(56, grabY + displacement.y)),
        )
      },
      onTap: release,
      onCancel: release,
      onRelease: release,
    })
  })
  layer.onpointerleave = () => {
    if (!pressed && held === -1) wave(-1)
  }
  return () => {
    size.disconnect()
    for (const api of controls) api.destroy()
    layer.remove()
    title.removeAttribute('aria-label')
    delete title.dataset.playful
  }
}
