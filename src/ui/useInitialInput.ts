import { useEffectEvent, useLayoutEffect, useRef } from 'react'

const edits = new WeakMap<HTMLInputElement, string>()

// React can rewrite defaultValue during hydration. Compare first so clearing a
// prefilled search or returning a number to its default still counts as an edit.
export function captureInputEdits(root: HTMLElement) {
  for (const field of root.querySelectorAll('input')) {
    if (field.value !== field.defaultValue) edits.set(field, field.value)
  }
}

export function useInitialInput(adopt: (field: HTMLInputElement) => void) {
  const input = useRef<HTMLInputElement>(null)
  const accept = useEffectEvent(adopt)
  useLayoutEffect(() => {
    const field = input.current
    if (!field) return
    const value = edits.get(field)
    if (value === undefined) return
    edits.delete(field)
    if (field.value !== value) field.value = value
    accept(field)
  }, [])
  return input
}
