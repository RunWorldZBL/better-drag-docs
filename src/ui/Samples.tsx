import { useMemo, useState } from 'react'
import { publicPreview, release, useSite } from '../app/context.tsx'
import type { DemoId, Settings } from '../examples/catalog.ts'
import { archive, type Format, formats, sample } from '../export/index.ts'
import { Code } from './Code.tsx'
import { Choices, download } from './controls.tsx'
import { Icon } from './Icon.tsx'

const labels: Record<Format, string> = {
  js: 'JavaScript',
  ts: 'TypeScript',
  react: 'React',
  vue: 'Vue 3',
  native: 'React Native',
}
export default function Samples({ id, settings }: { id: DemoId; settings: Settings }) {
  const { route, t, link } = useSite()
  const [view, setView] = useState<Format>('js')
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const available = formats(id)
  const format = available.includes(view) ? view : 'js'
  const data = useMemo(
    () => sample(id, settings, format, route.locale),
    [id, settings, format, route.locale],
  )
  async function save() {
    setBusy(true)
    setError(false)
    try {
      const blob = await archive(id, settings, format, route.locale)
      download(`better-drag-${id}-${format}-${release.version}.zip`, blob)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="sample-preview">
      <div className="sample-tools">
        <Choices
          small
          label={t('lab.codeMode')}
          values={available}
          value={format}
          onChange={setView}
          name={(v) => labels[v]}
        />
        {!publicPreview ? (
          <button
            type="button"
            className="button small"
            disabled={busy}
            aria-busy={busy}
            aria-label={busy ? t('common.loading') : undefined}
            onClick={save}
            data-download={format}
          >
            <Icon name="download-line" />
            <span className={busy ? 'skeleton' : undefined}>{t('lab.download')}</span>
          </button>
        ) : null}
      </div>
      {error ? <p role="alert">{t('lab.downloadFailed')}</p> : null}
      {format === 'native' ? <p className="quiet">{t('lab.native')}</p> : null}
      <Code source={data.source} language={data.language} />
      {data.full && data.full !== data.source ? (
        <details onToggle={(e) => setExpanded(e.currentTarget.open)}>
          <summary>{t('lab.source')}</summary>
          {expanded ? <Code source={data.full} language={data.language} /> : null}
        </details>
      ) : null}
      {publicPreview ? (
        <a className="text-link" href={`${link('guide', 'start')}#setup`}>
          {t('guide.start')} · v{release.version} <Icon name="arrow-right-line" />
        </a>
      ) : (
        <p className="quiet">{t('lab.explain')}</p>
      )}
      {!available.includes('native') ? (
        <a href={link('guide', 'native')} className="quiet native-note">
          {t('lab.noNative')} <Icon name="arrow-right-up-line" />
        </a>
      ) : null}
    </div>
  )
}
