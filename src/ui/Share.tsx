import { useEffect, useState } from 'react'
import { useSite } from '../app/context.tsx'
import { Copy, Dialog } from './controls.tsx'
export function Share({ url, close }: { url: string; close: () => void }) {
  const { t } = useSite()
  const [image, setImage] = useState('')
  useEffect(() => {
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
      .then((src) => {
        if (active) setImage(src)
      })
    return () => {
      active = false
    }
  }, [url])
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)
  return (
    <Dialog title={t('lab.share')} close={close} kind="share">
      <div className="share-body">
        {image ? (
          <img className="share-image" src={image} width={216} height={216} alt={t('lab.link')} />
        ) : null}
        <p>{t(local ? 'lab.local' : 'lab.scan')}</p>
        <code className="share-url">{url}</code>
        <Copy value={url} label={t('lab.copyLink')} />
      </div>
    </Dialog>
  )
}
