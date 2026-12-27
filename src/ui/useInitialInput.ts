import { useEffectEvent, useLayoutEffect, useRef } from 'react'

type Field = HTMLInputElement | HTMLSelectElement
const edits = new WeakMap<Field, string>()

// React can rewrite defaultValue during hydration. Compare first so clearing a
// prefilled search or returning a number to its default still counts as an edit.
export function captureInputEdits(root: HTMLElement) {
  for (const field of root.querySelectorAll('input')) {
    if (field.value !== field.defaultValue) edits.set(field, field.value)
  }
  for (const field of root.querySelectorAll('select')) {
    if (!field.multiple && !field.selectedOptions[0]?.defaultSelected) edits.set(field, field.value)
  }
}

export function useInitialInput<T extends Field = HTMLInputElement>(adopt: (field: T) => void) {
  const input = useRef<T>(null)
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
