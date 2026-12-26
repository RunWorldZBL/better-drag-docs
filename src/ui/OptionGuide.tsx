import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { type Locale, useSite } from '../app/context.tsx'
import { type Control, catalog, type DemoId, isRange, type Settings } from '../examples/catalog.ts'
import { enabled, helpKey, referencesFor } from '../examples/option-map.ts'
import { Icon } from './Icon.tsx'

const lengths = Object.values(
  import.meta.glob<Record<string, Record<string, number>>>(
    '../../.artifacts/examples/option-lengths.json',
    { eager: true, import: 'default' },
  ),
)[0]

function meaningLines(fields: string[], locale: Locale, loading: boolean) {
  const width = fields.reduce((total, field) => total + (lengths?.[locale]?.[field] ?? 32), 0)
  // In space-separated languages a whole word may move to the next line.
  const wordGap = /^(zh|ja)/.test(locale) ? 0 : locale === 'ko' ? 0.65 : 2
  // Allow enough lines for narrow columns. The browser subtracts one actual
  // column per line, collapsing unused ones without measuring the DOM.
  const lines = []
  for (let line = 0; line * 12 < width; line++) {
    const run = width + (line === 1 ? 0.25 : line * wordGap)
    const remaining = `calc(${run}em - ${line * 100}cqi)`
    lines.push(
      <span
        key={remaining}
        className={loading ? 'skeleton' : undefined}
        style={{ '--remaining': remaining } as CSSProperties}
      />,
    )
  }
  return lines
}

function limits(control: Control) {
  if (isRange(control)) return [control.min, '–', control.max, control.unit].join('')
  if ('choices' in control) return control.choices.join(' · ')
  return 'true · false'
}
type Explanations = { locale: Locale; describe: typeof import('../app/reference.ts').describe }

function useExplanations(locale: Locale, needed: boolean) {
  const [data, setData] = useState<Explanations | null>(null)
  const [failed, setFailed] = useState<Locale | null>(null)
  const [retrying, setRetrying] = useState(false)
  const retryButton = useRef<HTMLButtonElement>(null)
  const hint = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (!needed || (failed === locale && !retrying) || data?.locale === locale) return
    let stale = false
    import('../app/reference.ts')
      .then(async ({ describe, loadReference }) => {
        await loadReference(locale)
        if (stale) return
        if (retryButton.current && document.activeElement === retryButton.current)
          hint.current?.focus()
        setData({ locale, describe })
        setFailed(null)
        setRetrying(false)
      })
      .catch(() => {
        if (stale) return
        setFailed(locale)
        setRetrying(false)
      })
    return () => {
      stale = true
    }
  }, [locale, needed, failed, retrying, data?.locale])
  return {
    describe: data?.locale === locale ? data.describe : undefined,
    failed: needed && failed === locale,
    retry: () => setRetrying(true),
    retrying,
    retryButton,
    hint,
  }
}
export function OptionGuide({ id, settings }: { id: DemoId; settings: Settings }) {
  const {
    t,
    link,
    route: { locale },
  } = useSite()
  const rows = Object.entries(catalog[id].options)
  const needed = rows.some(([name]) => !helpKey(id, name))
  const notes = useExplanations(locale, needed)
  const loading = needed && !notes.describe && (!notes.failed || notes.retrying)
  return (
    <section className="setting-list" aria-busy={loading}>
      <p className="quiet" tabIndex={-1} ref={notes.hint}>
        {t('lab.rangeHint')}
      </p>
      {notes.failed ? (
        <button
          type="button"
          data-retry-help
          ref={notes.retryButton}
          aria-disabled={notes.retrying}
          className="button small"
          onClick={notes.retry}
        >
          {t('lab.retryHelp')} <Icon name="refresh-line" />
        </button>
      ) : null}
      {rows.map(([key, control]) => {
        const fields = referencesFor(id, key)
        const custom = helpKey(id, key)
        const meaning = custom
          ? t(custom)
          : fields
              .map((field) => notes.describe?.(field, locale))
              .filter(Boolean)
              .join(' ')
        const value = settings[key]
        const unit = isRange(control) ? control.unit : ''
        return (
          <div key={key} data-setting={key}>
            <div className="setting-title">
              <h3>{t(`p.${key}`)}</h3>
              <code>
                {String(value)}
                {unit}
              </code>
            </div>
            {custom ? (
              <p data-meaning>{meaning}</p>
            ) : (
              <div className="meaning-space">
                {loading || meaning ? (
                  <div aria-hidden="true">{meaningLines(fields, locale, loading)}</div>
                ) : null}
                {meaning ? (
                  <p data-meaning className="load-in">
                    {meaning}
                  </p>
                ) : null}
              </div>
            )}
            <div className="setting-details">
              <span>
                {t('common.defaultValue')}{' '}
                <code>
                  {String(control.value)}
                  {unit}
                </code>
              </span>
              <span>
                {t('ref.range')} <code>{limits(control)}</code>
              </span>
              {!enabled(id, key, settings) ? <small>{t('lab.inactive')}</small> : null}
            </div>
            <div className="button-row">
              {fields.length ? (
                fields.map((field) => {
                  const symbol = field.split('.')[0]
                  return (
                    <a
                      className="text-link"
                      key={field}
                      href={link('api', symbol) + (field.includes('.') ? `#${field}` : '')}
                    >
                      <code>{field}</code>
                      <Icon name="arrow-right-up-line" />
                    </a>
                  )
                })
              ) : (
                <span className="quiet">
                  {t('lab.demoOnly')} · <code>{key}</code>
                </span>
              )}
            </div>
          </div>
        )
      })}
    </section>
  )
}
