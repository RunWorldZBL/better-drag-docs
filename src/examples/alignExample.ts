// Use the same scroll origin in static HTML and when switching examples.
export function alignExample(container: HTMLElement | null) {
  const current = container?.querySelector<HTMLElement>('[data-demo-id][aria-current]')
  if (container && current && container.scrollHeight > container.clientHeight)
    container.scrollTop = Math.max(0, current.offsetTop - container.clientHeight * 0.4)
}
