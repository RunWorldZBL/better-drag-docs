import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSite } from '../app/context.tsx'
import { type DemoId, decode } from '../examples/catalog.ts'
import { Runtime } from '../examples/Runtime.tsx'
import { Gallery, Placeholder } from './Gallery.tsx'

function Thumbnail({ id }: { id: DemoId }) {
  const ref = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'waiting' | 'visible' | 'hidden'>('waiting')
  const visible = phase === 'visible'
  const options = useMemo(() => decode(id, ''), [id])
  useLayoutEffect(() => {
    const host = ref.current
    if (!host) return
    // Populate visible cards before paint. The observer handles subsequent scrolling.
    const rect = host.getBoundingClientRect()
    if (rect.bottom > 0 && rect.top < window.innerHeight) setPhase('visible')
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setPhase('visible')
        else setPhase((current) => (current === 'visible' ? 'hidden' : current))
      },
      { rootMargin: '120px 0px' },
    )
    observer.observe(host)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className="example-art" aria-busy={!visible} inert aria-hidden="true">
      {/* Keep the fade on the persistent frame so scrolling back never replays it. */}
      <div className={phase === 'waiting' ? undefined : 'load-in'}>
        {visible ? <Runtime id={id} settings={options} /> : <Placeholder id={id} />}
      </div>
    </div>
  )
}
export function ExamplesPage() {
  const { route } = useSite()
  return <Gallery queryString={route.query} thumbnail={(id) => <Thumbnail id={id} />} />
}
