import { useLayoutEffect, useRef, useState } from 'react'

// The host moves between the page and the dialog. React keeps one mounted example and event stream.
export function useLiveSurface(adjusting: boolean) {
  const stage = useRef<HTMLDivElement>(null)
  const preview = useRef<HTMLElement>(null)
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    const el = document.createElement('div')
    stage.current?.append(el)
    setHost(el)
    return () => el.remove()
  }, [])
  useLayoutEffect(() => {
    const parent = stage.current
    if (!parent || !host || !adjusting || !preview.current) return
    parent.style.minHeight = `${parent.offsetHeight}px`
    preview.current.append(host)
    return () => {
      parent.append(host)
      parent.style.minHeight = ''
    }
  }, [adjusting, host])
  return { host, stage, preview }
}
