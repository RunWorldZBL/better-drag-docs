import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useSite } from '../app/context.tsx'
import { type DemoId, decode, encode } from '../examples/catalog.ts'
import { Runtime } from '../examples/Runtime.tsx'
import { LabSkeleton } from '../pages/LabSkeleton.tsx'
import { Dialog } from '../ui/controls.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Share } from '../ui/Share.tsx'
import { useLiveSurface } from '../ui/useLiveSurface.ts'

export function Stage({
  id,
  query,
  sharePage = false,
}: {
  id: DemoId
  query: string
  sharePage?: boolean
}) {
  const { link, t } = useSite()
  const [expanded, expand] = useState(false)
  const { stage, host, preview } = useLiveSurface(expanded)
  const [reset, setReset] = useState(0)
  const [sharing, setSharing] = useState(false)
  const [settings, update] = useState(() => decode(id, query))
  const params = encode(id, settings)
  const target = link('lab', id, params)
  const shareTarget = sharePage
    ? link('showcase', '', `?demo=${id}${params.replace(/^\?/, '&')}`)
    : target
  return (
    <section className="collection-stage" data-stage={id} aria-label={t(`demo.${id}`)}>
      <div
        className="collection-surface"
        aria-busy={!host}
        ref={stage}
        data-lab-layout={settings.gripOnly ? 'grip' : undefined}
      >
        {!host && <LabSkeleton id={id} paired={!!settings.compareKeys} />}
      </div>
      {host &&
        createPortal(
          <Runtime
            id={id}
            settings={settings}
            reset={reset}
            onSettingChange={(key, value) => update((old) => ({ ...old, [key]: value }))}
          />,
          host,
        )}
      {expanded && (
        <Dialog kind="collection-focus" title={t(`demo.${id}`)} close={() => expand(false)}>
          <section className="collection-surface" ref={preview} aria-label={t('lab.focus')} />
        </Dialog>
      )}
      <div className="collection-actions">
        <a className="text-link" href={target}>
          {t('nav.lab')} <Icon name="arrow-right-up-line" />
        </a>
        <div className="button-row">
          <button
            type="button"
            className="icon-button"
            data-enlarge=""
            aria-label={t('lab.focus')}
            title={t('lab.focus')}
            onClick={() => expand(true)}
          >
            <Icon name="fullscreen-line" />
          </button>
          <button
            type="button"
            className="icon-button"
            title={t('common.reset')}
            aria-label={t('common.reset')}
            onClick={() => {
              update(decode(id, query))
              setReset((n) => n + 1)
            }}
          >
            <Icon name="restart-line" />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t('common.share')}
            title={t('common.share')}
            onClick={() => setSharing(true)}
          >
            <Icon name="share-line" />
          </button>
        </div>
      </div>
      {sharing && (
        <Share url={new URL(shareTarget, location.origin).href} close={() => setSharing(false)} />
      )}
    </section>
  )
}
