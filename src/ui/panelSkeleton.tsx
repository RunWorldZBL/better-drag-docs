// Used inside aria-hidden, non-interactive previews of the panel contents.
export function bar(width: number | string, height: number | string = 12, borderRadius?: number) {
  return <span className="skeleton" style={{ width, height, borderRadius }} />
}
