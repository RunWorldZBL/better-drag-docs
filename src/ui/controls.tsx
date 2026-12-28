import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { useSite } from '../app/context.tsx'
import { Icon } from './Icon.tsx'
import { useInitialInput } from './useInitialInput.ts'

export function Dialog({
  title,
  close,
  closeLabel,
  children,
  kind = 'modal',
}: {
  title: string
  close: () => void
  closeLabel?: string
  children: ReactNode
  kind?: string
}) {
  const el = useRef<HTMLDialogElement>(null)
  const release = useRef<() => void>(null)
  const leaving = useRef<AbortController>(null)
  const { t, route } = useSite()
  const openedAt = useRef(route)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = el.current
    if (!dialog) return
    const prior = document.activeElement
    const search = dialog.querySelector<HTMLInputElement>(':scope.search input[type=search]')
    if (search) search.autofocus = true
    dialog.showModal()
    // Drawer links run from section to page to heading. Prefer the most specific match.
    const current = Array.from(
      dialog.querySelectorAll<HTMLAnchorElement>(':scope.drawer a[aria-current]'),
    ).at(-1)
    if (current) {
      current.focus({ preventScroll: true })
      current.scrollIntoView({ block: 'center', behavior: 'instant' })
    }
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const outside = (event: PointerEvent) => {
      if (event.target !== dialog) return
      const rect = dialog.getBoundingClientRect()
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      ) {
        // Do not let the same press move focus again after dismissal.
        event.preventDefault()
        if (typeof dialog.requestClose === 'function') dialog.requestClose()
        else dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
      }
    }
    dialog.addEventListener('pointerdown', outside)
    release.current = () => {
      dialog.removeEventListener('pointerdown', outside)
      dialog.close()
      document.body.style.overflow = before
      if (prior instanceof HTMLElement && prior.isConnected) prior.focus({ preventScroll: true })
      release.current = null
    }
    return () => {
      leaving.current?.abort()
      release.current?.()
    }
  }, [])
  function dismiss() {
    const dialog = el.current
    if (!dialog?.open) return
    // The preview must return to the page at its original size on this frame.
    if (kind === 'mobile-adjust') return close()
    release.current?.()
    // Native close ends modality now. Keep only the inert surface for the CSS exit.
    const exit = dialog
      .getAnimations()
      .find((a) => a instanceof CSSTransition && a.transitionProperty === 'opacity')
    if (!exit) return close()
    dialog.inert = true
    const controller = new AbortController()
    leaving.current = controller
    const finish = () => {
      if (controller.signal.aborted) return
      controller.abort()
      // Retire the inert dialog before a shortcut can reopen the same panel.
      // A pending close would otherwise let React reuse it and lose the input.
      flushSync(close)
    }
    // A second click or shortcut may reopen the very same panel.
    const options = { capture: true, signal: controller.signal }
    window.addEventListener('pointerdown', finish, options)
    window.addEventListener('keydown', finish, options)
    void exit.finished.then(finish, finish)
  }
  // Release the sheet even when search stays on the same page. Its visual
  // exit may continue while the reader is already interacting with the page.
  const dismissSheet = useEffectEvent(dismiss)
  useLayoutEffect(() => {
    if (
      (kind === 'drawer' || kind === 'share' || kind === 'collection-focus') &&
      openedAt.current !== route
    )
      dismissSheet()
  }, [kind, route])
  return (
    <dialog
      ref={el}
      className={`dialog ${kind}`}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
    >
      <div className="dialog-title">
        <h2 id={id}>{title}</h2>
        <button
          type="button"
          className={closeLabel ? 'button primary small done' : 'icon-button'}
          onClick={dismiss}
          aria-label={closeLabel ?? t('common.close')}
        >
          {closeLabel ?? <Icon name="close-line" />}
        </button>
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>
  )
}

export function Choices<T extends string | number>({
  label,
  value,
  values,
  onChange,
  name = (v) => String(v),
  small = false,
}: {
  label: string
  value: T
  values: readonly T[]
  onChange: (value: T) => void
  name?: (value: T) => string
  small?: boolean
}) {
  return (
    <fieldset className={`choices${small ? ' small' : ''}`}>
      <legend className={small ? 'sr' : ''}>{label}</legend>
      <div>
        {values.map((v) => (
          <button type="button" aria-pressed={v === value} onClick={() => onChange(v)} key={v}>
            {name(v)}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
export function Toggle({
  value,
  label,
  disabled,
  onChange,
}: {
  value: boolean
  label: string
  disabled?: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <button
      type="button"
      className="toggle"
      aria-pressed={value}
      disabled={disabled}
      onClick={() => onChange(!value)}
    >
      <span>{label}</span>
      <i aria-hidden="true" />
    </button>
  )
}
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
  styleName = '',
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  onChange: (v: number) => void
  styleName?: string
}) {
  const id = useId()
  const { t } = useSite()
  const [draft, setDraft] = useState<string>()
  const number = useInitialInput((field) => {
    if (field === document.activeElement) setDraft(field.value)
    else accept(field.value)
  })
  const range = useInitialInput((field) => onChange(field.valueAsNumber))
  function accept(next: string) {
    const n = Number(next)
    setDraft(undefined)
    if (!Number.isFinite(n) || next.trim() === '') return
    const clamped = Math.max(min, Math.min(n, max))
    onChange(Number((min + Math.round((clamped - min) / step) * step).toFixed(5)))
  }
  return (
    <div className={`range-control ${styleName}`}>
      <div>
        <label htmlFor={id}>{label}</label>
        <span className="range-value">
          <input
            ref={number}
            type="number"
            value={draft ?? value}
            min={min}
            max={max}
            step={step}
            aria-label={`${label} (${unit || `${t('ref.range')} ${min} – ${max}`})`}
            onChange={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
              if (event.key === 'Escape' && draft !== undefined) {
                event.preventDefault()
                event.stopPropagation()
                setDraft(undefined)
              }
            }}
            onBlur={(event) => accept(event.currentTarget.value)}
          />
          {unit && <small>{unit}</small>}
        </span>
      </div>
      <input
        ref={range}
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        style={
          styleName === 'hue'
            ? undefined
            : { backgroundSize: `${((value - min) / (max - min)) * 100}% 100%` }
        }
        aria-valuetext={value + unit}
      />
    </div>
  )
}
export async function copyText(content: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(content)
      return true
    } catch {
      /* use local selection fallback */
    }
  }
  const parent = document.querySelector('dialog[open]') ?? document.body
  const area = document.createElement('textarea')
  area.style.cssText = 'position:fixed;opacity:0;left:-200px;top:0'
  parent.append(area)
  const before = document.activeElement
  try {
    area.value = content
    area.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    area.remove()
    if (before instanceof HTMLElement) before.focus({ preventScroll: true })
  }
}
export function Copy({
  value,
  compact = false,
  label,
}: {
  value: string
  compact?: boolean
  label?: string
}) {
  const { t } = useSite()
  const [status, set] = useState('')
  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => set(''), 2200)
    return () => clearTimeout(timer)
  }, [status])
  const text = status ? t(status) : (label ?? t('common.copy'))
  return (
    <button
      type="button"
      className={compact ? 'icon-button' : 'button small'}
      aria-label={text}
      title={text}
      onClick={async () => set((await copyText(value)) ? 'common.copied' : 'common.copyError')}
    >
      <Icon name={status === 'common.copied' ? 'check-line' : 'file-copy-line'} />
      <span className={compact ? 'sr' : ''} aria-live="polite">
        {text}
      </span>
    </button>
  )
}
export function download(file: string, blob: Blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = file
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 15000)
}
