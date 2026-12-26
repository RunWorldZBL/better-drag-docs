import { useEffect, useState } from 'react'
import { useSite } from '../app/context.tsx'
import { Copy, Dialog } from './controls.tsx'
export function Share({ url, close }: { url: string; close: () => void }) {
  const { t } = useSite()
  const [result, setResult] = useState<{ url: string; image: string | null }>()
  const image = result?.url === url ? result.image : undefined
  useEffect(() => {
    if (image !== undefined) return
    let active = true
    void import('qrcode')
      .then((code) =>
        code.toDataURL(url, {
          width: 480,
          margin: 3,
          color: { dark: '#101114', light: '#ffffff' },
          errorCorrectionLevel: 'M',
        }),
      )
      .then(async (src) => {
        const qr = new Image()
        qr.src = src
        await qr.decode()
        if (active) setResult({ url, image: src })
      })
      .catch(() => {
        if (active) setResult({ url, image: null })
      })
    return () => {
      active = false
    }
  }, [url, image])
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)
  return (
    <Dialog title={t('lab.share')} close={close} kind="share">
      <div className="share-body">
        <div className="share-code" aria-busy={image === undefined}>
          {image === null ? (
            <button type="button" className="button" onClick={() => setResult(undefined)}>
              {t('common.retry')}
            </button>
          ) : image ? (
            <img
              className="share-image load-in"
              src={image}
              width={216}
              height={216}
              alt={t('lab.link')}
            />
          ) : (
            <span className="skeleton" aria-hidden="true" />
          )}
        </div>
        <p>{t(local ? 'lab.local' : 'lab.scan')}</p>
        <code className="share-url">{url}</code>
        <Copy value={url} label={t('lab.copyLink')} />
      </div>
    </Dialog>
  )
}
