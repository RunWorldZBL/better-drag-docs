import { useSite } from '../app/context.tsx'
import { type Control, catalog, type DemoId, isRange, type Settings } from '../examples/catalog.ts'
import { enabled, referencesFor } from '../examples/option-map.ts'
import { Icon } from './Icon.tsx'

function limits(control: Control) {
  if (isRange(control)) return [control.min, '–', control.max, control.unit].join('')
  if ('choices' in control) return control.choices.join(' · ')
  return 'true · false'
}
export function OptionGuide({ id, settings }: { id: DemoId; settings: Settings }) {
  const { t, link } = useSite()
  const rows = Object.entries(catalog[id].options)
  return (
    <section className="setting-list">
      <p className="quiet">{t('lab.rangeHint')}</p>
      {rows.map(([key, control]) => {
        const fields = referencesFor(id, key)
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
