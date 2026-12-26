import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { useSite } from '../app/context.tsx'
import { catalog, decode, encode, isDemo, type Settings, type Value } from '../examples/catalog.ts'
import { hint } from '../examples/hint.ts'
import { Runtime } from '../examples/Runtime.tsx'
import { Dialog } from '../ui/controls.tsx'
import { Icon } from '../ui/Icon.tsx'
import { OptionGuide } from '../ui/OptionGuide.tsx'
import { Parameters } from '../ui/Parameters.tsx'
import { Share } from '../ui/Share.tsx'
import { Chart, Log, type TraceRow } from '../ui/Trace.tsx'
import { ExampleNav } from './Examples.tsx'
import './adjust.css'

export const hasDemo = (id: string) => isDemo(id)
const Samples = import.meta.env.SSR
  ? (await import('../ui/Samples.tsx')).default
  : lazy(() => import('../ui/Samples.tsx'))
const tabs = ['code', 'options', 'trace', 'chart', 'compare'] as const
type Tab = (typeof tabs)[number]

// The host moves between the page and the dialog. React keeps one mounted example and event stream.
function useLiveSurface(adjusting: boolean) {
  const stage = useRef<HTMLDivElement>(null)
  const preview = useRef<HTMLElement>(null)
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    const el = document.createElement('div')
    stage.current?.append(el)
    setHost(el)
    return () => el.remove()
  }, [])
  useLayoutEffect(() => {
    const parent = stage.current
    if (!parent || !host || !adjusting || !preview.current) return
    parent.style.minHeight = `${parent.offsetHeight}px`
    preview.current.append(host)
    return () => {
      parent.append(host)
      parent.style.minHeight = ''
    }
  }, [adjusting, host])
  return { host, stage, preview }
}
export function Lab() {
  const { route, link, navigate, t, saved, toggleSaved, reduced } = useSite()
  const id = isDemo(route.id) ? route.id : 'free'
  const demo = catalog[id]
  const settings = useMemo(() => decode(id, route.query), [id, route.query])
  const [share, setShare] = useState(false)
  const [menu, setMenu] = useState(false)
  const [focused, focus] = useState(false)
  const [phone, setPhone] = useState(false)
  const desktopOptions = useRef<HTMLElement>(null)
  const dismissOptions = () => {
    setPhone(false)
    const options = desktopOptions.current
    if (options?.getClientRects().length) {
      requestAnimationFrame(() =>
        options.querySelector<HTMLElement>('.param :is(button,input)')?.focus(),
      )
    }
  }
  const { host, stage, preview } = useLiveSurface(phone)
  const [tab, setTab] = useState<Tab>('code')
  const [reset, bump] = useState(0)
  const [rows, setRows] = useState<TraceRow[]>([])
  const entries = useRef<TraceRow[]>([])
  const frame = useRef<number | undefined>(undefined)
  const start = useRef(0)
  const order = useRef(0)
  const emit = useCallback((type: string, data: Settings) => {
    const now = performance.now()
    if (!start.current) start.current = now
    entries.current.push({ type, data, time: now - start.current, order: ++order.current })
    if (entries.current.length > 480) entries.current.splice(0, 60)
    if (frame.current === undefined)
      frame.current = requestAnimationFrame(() => {
        setRows(entries.current.slice())
        frame.current = undefined
      })
  }, [])
  const clear = useCallback(() => {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current)
    frame.current = undefined
    entries.current = []
    start.current = 0
    setRows([])
  }, [])
  useEffect(() => {
    if (route) setMenu(false)
  }, [route])
  useEffect(() => {
    setShare(false)
    setPhone(false)
    if (id) clear()
    return () => {
      if (frame.current !== undefined) cancelAnimationFrame(frame.current)
    }
  }, [id, clear])
  useEffect(() => {
    if (!focused) return
    const onEscape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.querySelector('dialog[open]')
      )
        focus(false)
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [focused])
  const key = `lab/${id}`
  const bookmarked = saved.includes(key)
  const changes = Object.entries(settings).filter(
    ([key, value]) => demo.options[key]?.value !== value,
  )
  const change = (key: string, value: Value) =>
    navigate(link('lab', id, encode(id, { ...settings, [key]: value })), true)
  const restore = () => {
    clear()
    bump((v) => v + 1)
    navigate(link('lab', id), true)
  }
  const params = (
    <>
      <div className="param-caption">
        <h2>{t('lab.settings')}</h2>
        <button type="button" onClick={restore}>
          <Icon name="restart-line" />
          {t('common.reset')}
        </button>
      </div>
      <Parameters id={id} options={settings} change={change} />
    </>
  )
  const summary = hint(id, settings, t, reduced)
  const currentUrl =
    typeof location === 'undefined'
      ? ''
      : new URL(link('lab', id, encode(id, settings)), location.origin).href
  return (
    <div className={`lab-page${focused ? ' is-focus' : ''}`}>
      <aside className="lab-sidebar">
        <a href={link('examples')}>
          <Icon name="arrow-left-line" />
          {t('nav.examples')}
        </a>
        <ExampleNav active={id} />
      </aside>
      <div className="lab-main">
        <div className="lab-bar">
          <div className="lab-crumb">
            <button className="button small" type="button" onClick={() => setMenu(true)}>
              <Icon name="menu-2-line" />
              {t('lab.choose')}
            </button>
            <span>
              {t('nav.lab')} <Icon name="arrow-right-s-line" /> {t(`group.${demo.group}`)}
            </span>
          </div>
          <div className="lab-actions">
            <button
              type="button"
              className="icon-button"
              aria-label={t(bookmarked ? 'common.bookmarked' : 'common.bookmark')}
              title={t('common.bookmark')}
              aria-pressed={bookmarked}
              onClick={() => toggleSaved(key)}
            >
              <Icon name={bookmarked ? 'bookmark-fill' : 'bookmark-line'} />
            </button>
            <button
              type="button"
              className="icon-button"
              data-action="reset-demo"
              aria-label={t('lab.resetAll')}
              title={t('lab.resetAll')}
              onClick={restore}
            >
              <Icon name="restart-line" />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={t(focused ? 'lab.exit' : 'lab.focus')}
              title={t(focused ? 'lab.exit' : 'lab.focus')}
              onClick={() => focus(!focused)}
            >
              <Icon name={focused ? 'fullscreen-exit-line' : 'fullscreen-line'} />
            </button>
            <button
              type="button"
              className="button small"
              data-action="share"
              aria-label={t('common.share')}
              onClick={() => setShare(true)}
            >
              <Icon name="share-line" />
              <span>{t('common.share')}</span>
            </button>
          </div>
        </div>
        <h1>{t(`demo.${id}`)}</h1>
        <p className="lab-intro">{summary}</p>
        <div className="lab-stage" ref={stage} />
        {host
          ? createPortal(
              <Runtime
                id={id}
                settings={settings}
                reset={reset}
                emit={emit}
                onSettingChange={change}
              />,
              host,
            )
          : null}
        <div className="preview-foot">
          <button
            type="button"
            className="button small"
            data-action="adjust"
            onClick={() => setPhone(true)}
          >
            <Icon name="equalizer-line" />
            {t('lab.settings')}
            {changes.length ? ` (${changes.length})` : ''}
          </button>
          <span>
            {demo.module === 'motion'
              ? t(settings.bounded ? 'lab.keyboard' : 'lab.resetHelp')
              : t('lab.maintain')}
          </span>
          <a href={link('api', demo.entry)}>
            <code>{demo.entry}</code>
            <Icon name="arrow-right-up-line" />
          </a>
        </div>
        <div className="lab-tabs">
          {tabs.map((key) => (
            <button
              key={key}
              type="button"
              data-tab={key}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
            >
              {t(`lab.${key}`)}
              {key === 'compare' && changes.length ? ` (${changes.length})` : ''}
            </button>
          ))}
        </div>
        <div className="lab-detail">
          {tab === 'code' ? (
            <Suspense fallback={<p>{t('common.loading')}</p>}>
              <Samples id={id} settings={settings} />
            </Suspense>
          ) : null}
          {tab === 'options' ? <OptionGuide id={id} settings={settings} /> : null}
          {tab === 'trace' ? (
            <>
              <div className="trace-head">
                {t('lab.latest')}
                <button type="button" onClick={clear}>
                  {t('common.clear')}
                </button>
              </div>
              <Log rows={rows} />
            </>
          ) : null}
          {tab === 'chart' ? <Chart rows={rows} demo={id} /> : null}
          {tab === 'compare' ? (
            changes.length ? (
              <dl className="changed">
                {changes.map(([key, value]) => (
                  <div key={key}>
                    <dt>{t(`p.${key}`)}</dt>
                    <dd>
                      <code>
                        {String(demo.options[key]?.value)} → {String(value)}
                      </code>
                      <button
                        type="button"
                        className="icon-button"
                        title={t('lab.restore')}
                        aria-label={`${t('lab.restore')} ${t(`p.${key}`)}`}
                        onClick={() => change(key, demo.options[key]?.value ?? value)}
                      >
                        <Icon name="restart-line" />
                      </button>
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="quiet">{t('lab.noChanges')}</p>
            )
          ) : null}
        </div>
      </div>
      <aside className="lab-options" ref={desktopOptions}>
        {params}
      </aside>
      {menu ? (
        <Dialog title={t('lab.choose')} close={() => setMenu(false)} kind="drawer">
          <ExampleNav active={id} />
        </Dialog>
      ) : null}
      {phone ? (
        <Dialog
          title={t(`demo.${id}`)}
          close={dismissOptions}
          closeLabel={t('common.done')}
          kind="mobile-adjust"
        >
          <section className="adjust-preview" ref={preview} aria-label={t('lab.preview')} />
          <section className="adjust-settings" aria-label={t('lab.settings')}>
            {params}
          </section>
        </Dialog>
      ) : null}
      {share ? <Share url={currentUrl} close={() => setShare(false)} /> : null}
    </div>
  )
}
