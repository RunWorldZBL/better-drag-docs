import { useSite } from '../app/context.tsx'
import {
  type Control,
  catalog,
  type DemoId,
  isRange,
  type Settings,
  type Value,
} from '../examples/catalog.ts'
import { enabled } from '../examples/option-map.ts'
import { Choices, Slider, Toggle } from './controls.tsx'
import { Icon } from './Icon.tsx'
export function Parameters({
  id,
  options,
  change,
}: {
  id: DemoId
  options: Settings
  change: (key: string, value: Value) => void
}) {
  const { t } = useSite()
  const spec = catalog[id]
  const rows = Object.entries(spec.options).filter(([name]) => enabled(id, name, options))
  const advanced = new Set([
    'threshold',
    'touchThreshold',
    'penThreshold',
    'deadZone',
    'resistance',
    'cancelBehavior',
    'interruptible',
  ])
  const row = ([key, control]: [string, Control]) => {
    const value = options[key] ?? control.value
    const label = t(`p.${key}`)
    const patch = (next: Value) => change(key, next)
    return (
      <div
        key={key}
        className={`param param-${key}`}
        data-range-key={isRange(control) ? key : undefined}
      >
        {isRange(control) ? (
          <Slider {...control} label={label} value={Number(value)} onChange={patch} />
        ) : 'choices' in control ? (
          <Choices
            label={label}
            values={control.choices}
            value={String(value)}
            name={(v) => t(`opt.${v}`)}
            onChange={patch}
          />
        ) : (
          <Toggle label={label} value={Boolean(value)} onChange={patch} />
        )}
      </div>
    )
  }
  const hide = (key: string) => spec.module === 'motion' && advanced.has(key)
  return (
    <div className="parameters">
      {rows.filter(([key]) => !hide(key)).map(row)}
      {spec.module === 'motion' ? (
        <details>
          <summary>
            {t('lab.advanced')} <Icon name="arrow-down-s-line" />
          </summary>
          {rows.filter(([key]) => hide(key)).map(row)}
        </details>
      ) : null}
    </div>
  )
}
