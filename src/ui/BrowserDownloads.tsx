import { libraryRepo, release, useSite } from '../app/context.tsx'
import { Icon } from './Icon.tsx'
import './browser-downloads.css'

const directory = `${release.revision}/browser/${release.version}`
const raw = `${libraryRepo}/raw/${directory}`

export function BrowserDownloads() {
  const { t } = useSite()
  return (
    <div className="browser-downloads" data-browser-downloads="">
      {(['basic', 'full'] as const).map((kind) => {
        const base = kind === 'full' ? 'better-drag.full' : 'better-drag'
        return (
          <div key={kind}>
            <strong>{t(`guide.${kind}`)}</strong>
            {(['IIFE', 'ESM'] as const).map((format) => {
              const file = `${base}.${format === 'ESM' ? 'esm' : 'min'}.js`
              return (
                <a className="text-link" key={format} href={`${raw}/${file}`} rel="noreferrer">
                  <span>{format}</span>
                  <code>{file}</code>
                </a>
              )
            })}
          </div>
        )
      })}
      <div className="button-row">
        <a className="text-link" href={`${raw}/SHA256SUMS`} rel="noreferrer">
          <Icon name="download-line" /> SHA256SUMS
        </a>
        <a className="text-link" href={`${libraryRepo}/tree/${directory}`} rel="noreferrer">
          GitHub · v{release.version} <Icon name="arrow-right-up-line" />
        </a>
      </div>
    </div>
  )
}
