import { useSite } from '../app/context.tsx'
import { Icon } from './Icon.tsx'
import { bar } from './panelSkeleton.tsx'
import { colors, options } from './preferenceOptions.ts'
import './preferences-preview.css'

// Let the same localized labels, wrapping rules and touch targets determine
// the layout while the picker and its drag support are still downloading.
export function PreferencesPreview() {
  const { t } = useSite()
  const label = (key: string) => t(`settings.${key}`)
  const choices = (key: keyof typeof options) => (
    <fieldset className="choices">
      <legend>{label(key)}</legend>
      <div>
        {options[key].map((value) => (
          <button key={value} type="button">
            <span className="skeleton">
              {typeof value === 'number' ? `${value}%` : label(value)}
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  )
  return (
    <>
      <p className="sr" role="status">
        {t('common.loading')}
      </p>
      <div aria-busy="true">
        <div className="preferences" inert aria-hidden="true">
          {choices('theme')}
          <section className="picker">
            <div className="color-head">
              {label('color')}
              {bar(92, 27)}
            </div>
            <div className="swatches">
              {colors.map((color) => (
                <button key={color} type="button">
                  {bar('100%', '100%', 50)}
                </button>
              ))}
            </div>
            {bar('100%', 112, 10)}
            <div className="range-control">
              <div>
                {label('hue')}
                {bar(90, 27)}
              </div>
              {bar('100%', 6)}
            </div>
            <div className="pair-preview">
              {bar(39, 39)}
              <div>{bar(135)}</div>
            </div>
          </section>
          {choices('layout')}
          {choices('width')}
          {choices('density')}
          {choices('text')}
          {['contrast', 'reduce'].map((key) => (
            <div key={key} className="toggle">
              {label(key)}
              {bar(38, 22, 14)}
            </div>
          ))}
          <div className="button-row">
            {['resetAll', 'upload', 'download'].map((key) => (
              <span key={key} className="button small skeleton">
                {key === 'resetAll' && <Icon name="restart-line" />}
                {t(`common.${key}`)}
              </span>
            ))}
          </div>
          <p className="skeleton">{t('settings.local')}</p>
        </div>
      </div>
    </>
  )
}
