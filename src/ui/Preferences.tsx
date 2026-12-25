import { drag } from 'better-drag'
import { useEffect, useRef, useState } from 'react'
import { useSite } from '../app/context.tsx'
import {
  accentFor,
  initial,
  type Preferences,
  parsePreferences,
  toHex,
  validHex,
} from '../app/preferences.ts'
import { Choices, download, Slider, Toggle } from './controls.tsx'
import { Icon } from './Icon.tsx'

const colors = [
  '#314bde',
  '#4e3187',
  '#ad316b',
  '#d24230',
  '#b74913',
  '#008378',
  '#297641',
  '#303339',
]
const bound = (value: number) => Math.max(0, Math.min(1, value))
function fromHex(hex: string) {
  const channel = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255
  const r = channel(1),
    g = channel(3),
    b = channel(5)
  const hi = Math.max(r, g, b),
    diff = hi - Math.min(r, g, b)
  const hue = diff
    ? ((hi === r ? (g - b) / diff : hi === g ? 2 + (b - r) / diff : 4 + (r - g) / diff) + 6) % 6
    : 0
  return { h: Math.round(hue * 60), s: hi ? diff / hi : 0, v: hi }
}
function fromHSV(h: number, s: number, v: number) {
  return toHex(
    [5, 3, 1].map((n) => {
      const k = (n + h / 60) % 6
      return v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))) * 255
    }),
  )
}
function Picker({ value, update }: { value: string; update: (v: string) => void }) {
  const { t, dark, prefs } = useSite()
  const [draft, setDraft] = useState(value)
  const [hsv, setHSV] = useState(() => fromHex(value))
  const area = useRef<HTMLButtonElement>(null)
  const pending = useRef(value)
  const current = useRef(hsv)
  const act = useRef(update)
  const pair = accentFor(value, dark, prefs.contrast)
  useEffect(() => {
    act.current = update
  }, [update])
  useEffect(() => {
    if (pending.current !== value) {
      pending.current = value
      setDraft(value)
      setHSV(fromHex(value))
      current.current = fromHex(value)
    }
  }, [value])
  function change(h: number, s: number, v: number) {
    current.current = { h, s, v }
    setHSV(current.current)
    const hex = fromHSV(h, s, v)
    pending.current = hex
    setDraft(hex)
    act.current(hex)
  }
  const apply = useRef(change)
  useEffect(() => {
    const node = area.current
    if (!node) return
    const place = ({ input }: { input: { x: number; y: number } }) => {
      const box = node.getBoundingClientRect()
      apply.current(
        current.current.h,
        bound((input.x - box.left) / box.width),
        bound(1 - (input.y - box.top) / box.height),
      )
    }
    const handle = drag(node, {
      mode: 'controlled',
      keyboard: false,
      threshold: 0,
      onDown: place,
      onDragMove: place,
    })
    return () => handle.destroy()
  }, [])
  return (
    <section className="picker">
      <div className="color-head">
        <strong>{t('settings.color')}</strong>
        <input
          aria-label={t('settings.hex')}
          spellCheck={false}
          maxLength={7}
          value={draft}
          aria-invalid={!validHex(draft)}
          onBlur={() => setDraft(value)}
          onChange={(e) => {
            const raw = e.currentTarget.value
            setDraft(raw)
            if (validHex(raw)) update(raw)
          }}
        />
      </div>
      <div className="swatches">
        {colors.map((color) => (
          <button
            type="button"
            key={color}
            style={{ background: color }}
            aria-label={color}
            title={color}
            aria-pressed={color === value}
            onClick={() => update(color)}
          >
            {color === value ? <Icon name="check-line" /> : null}
          </button>
        ))}
      </div>
      <button
        type="button"
        ref={area}
        className="palette"
        style={{ backgroundColor: `hsl(${hsv.h} 100% 50%)` }}
        aria-label={t('settings.saturation')}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 0.1 : 0.015
          const x = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
          const y = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0
          if (x || y) {
            e.preventDefault()
            change(hsv.h, bound(hsv.s + x), bound(hsv.v + y))
          }
        }}
      >
        <span
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: value }}
        />
      </button>
      <Slider
        label={t('settings.hue')}
        min={0}
        max={360}
        value={hsv.h}
        unit="°"
        onChange={(n) => change(n, hsv.s, hsv.v)}
        styleName="hue"
      />
      <div className="pair-preview">
        <span style={{ backgroundColor: pair.color, color: pair.text }}>Aa</span>
        <div>
          {t('settings.ratio')} <b>{pair.ratio.toFixed(1)}∶1</b>
          {pair.color.toLowerCase() !== value.toLowerCase() ? (
            <small>
              {t('settings.adjust')} · {pair.color}
            </small>
          ) : null}
        </div>
      </div>
    </section>
  )
}
export function PreferencesPanel() {
  const { t, prefs, updatePrefs } = useSite()
  const file = useRef<HTMLInputElement>(null)
  const [failure, setFailure] = useState(false)
  function choices<K extends 'theme' | 'layout' | 'width' | 'density'>(
    key: K,
    values: Preferences[K][],
  ) {
    return (
      <Choices
        label={t(`settings.${key}`)}
        value={prefs[key]}
        values={values}
        name={(v) => t(`settings.${v}`)}
        onChange={(v) => updatePrefs({ [key]: v })}
      />
    )
  }
  return (
    <div className="preferences">
      {choices('theme', ['system', 'light', 'dark'])}
      <Picker value={prefs.accent} update={(accent) => updatePrefs({ accent })} />
      {choices('layout', ['top', 'side', 'mixed'])}
      {choices('width', ['reading', 'wide'])}
      {choices('density', ['comfortable', 'compact'])}
      <Choices
        label={t('settings.text')}
        values={[90, 100, 110, 120, 130]}
        value={prefs.scale}
        name={(v) => `${v}%`}
        onChange={(scale) => updatePrefs({ scale })}
      />
      <Toggle
        label={t('settings.contrast')}
        value={prefs.contrast}
        onChange={(contrast) => updatePrefs({ contrast })}
      />
      <Toggle
        label={t('settings.reduce')}
        value={prefs.reduce}
        onChange={(reduce) => updatePrefs({ reduce })}
      />
      <div className="button-row">
        <button type="button" className="button small" onClick={() => updatePrefs(initial)}>
          <Icon name="restart-line" />
          {t('common.resetAll')}
        </button>
        <button type="button" className="button small" onClick={() => file.current?.click()}>
          {t('common.upload')}
        </button>
        <button
          type="button"
          className="button small"
          onClick={() =>
            download(
              'better-drag-preferences.json',
              new Blob([JSON.stringify(prefs, null, 2)], { type: 'application/json' }),
            )
          }
        >
          {t('common.download')}
        </button>
        <input
          hidden
          ref={file}
          type="file"
          accept=".json"
          onChange={async (e) => {
            const selected = e.target.files?.[0]
            e.target.value = ''
            if (!selected) return
            try {
              if (selected.size > 10000) throw new Error('file size')
              const raw = await selected.text()
              const parsed = JSON.parse(raw)
              if (!parsed || typeof parsed !== 'object' || !validHex(parsed.accent))
                throw new Error('format')
              setFailure(false)
              updatePrefs(parsePreferences(raw))
            } catch {
              setFailure(true)
            }
          }}
        />
      </div>
      {failure ? <p role="alert">{t('settings.invalid')}</p> : null}
      <p>{t('settings.local')}</p>
    </div>
  )
}
