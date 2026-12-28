import { drag } from 'better-drag'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { release, useSite } from '../app/context.tsx'
import { saveSetting, sideWidth } from '../app/preferences.ts'
import { Dialog } from './controls.tsx'
import { Icon } from './Icon.tsx'
import './reading.css'

export function Reading({
  nav,
  children,
  contents,
  activeId,
}: {
  nav: ReactNode
  children: ReactNode
  contents?: ReactNode
  activeId?: string
}) {
  const { link, t, prefs, route, openVersions } = useSite()
  const [menu, setMenu] = useState(false)
  const bar = useRef<HTMLHRElement>(null)
  const shell = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = bar.current
    const host = shell.current
    if (!el || !host) return
    const initial = sideWidth()
    const change = ({ x }: { x: number }) => {
      host.style.setProperty('--side-width', `${x}px`)
      el.setAttribute('aria-valuenow', String(Math.round(x)))
    }
    change({ x: initial })
    const handle = drag(el, {
      mode: 'controlled',
      axis: 'x',
      position: { x: initial, y: 0 },
      bounds: { left: 212, top: 0, right: 390, bottom: 0 },
      onChange: change,
      onSettled: (e) => {
        saveSetting('side-width', String(e.x))
        document.documentElement.style.setProperty('--side-width', `${e.x}px`)
      },
    })
    return () => handle.destroy()
  }, [])
  const navigation = (
    <>
      <button
        type="button"
        className="doc-version"
        aria-label={`${t('versions.other')} v${release.version}`}
        onClick={openVersions}
      >
        <Icon name="git-branch-line" />v{release.version}
        <Icon name="arrow-down-s-line" />
      </button>
      {prefs.layout === 'side' ? (
        <nav className="doc-links">
          {(
            [
              'guide',
              'examples',
              'recipes',
              'showcase',
              'lab',
              'api',
              'inspector',
              'performance',
              'versions',
            ] as const
          ).map((p) => (
            <a key={p} href={link(p)} aria-current={route.page === p ? 'page' : undefined}>
              {t(`nav.${p}`)}
            </a>
          ))}
        </nav>
      ) : null}
      {nav}
    </>
  )
  return (
    <div className="reading-shell" ref={shell}>
      <div className="mobile-contents">
        <button type="button" className="button small" onClick={() => setMenu(true)}>
          <Icon name="menu-2-line" />
          {t('common.menu')}
        </button>
        <button
          type="button"
          onClick={() => {
            setMenu(false)
            openVersions()
          }}
        >
          v{release.version} <Icon name="arrow-down-s-line" />
        </button>
      </div>
      <aside className="doc-sidebar">{navigation}</aside>
      <hr
        className="resize-doc"
        ref={bar}
        aria-orientation="vertical"
        aria-label={t('settings.width')}
        aria-valuemin={212}
        aria-valuemax={390}
        aria-valuenow={262}
      />
      <article className="reading-pane" key={activeId}>
        {children}
      </article>
      <aside className="doc-toc">
        {contents}
        <div className="doc-more">
          {(['inspector', 'performance', 'versions'] as const).map((p) => (
            <a key={p} href={link(p)}>
              {t(`nav.${p}`)}
              <Icon name="arrow-right-up-line" />
            </a>
          ))}
        </div>
      </aside>
      {menu ? (
        <Dialog title={t('common.menu')} kind="drawer" close={() => setMenu(false)}>
          {navigation}
          {contents}
        </Dialog>
      ) : null}
    </div>
  )
}
export function PageTitle({
  section,
  title,
  summary,
  code = false,
}: {
  section: string
  title: string
  summary: string
  code?: boolean
}) {
  const { t, route, saved, toggleSaved } = useSite()
  const key = `${route.page}/${route.id}`
  const inList = saved.includes(key)
  return (
    <div className="page-title">
      <div className="page-section">
        <span>{section}</span>
        <button
          type="button"
          className="icon-button"
          aria-label={t(inList ? 'common.bookmarked' : 'common.bookmark')}
          title={t(inList ? 'common.bookmarked' : 'common.bookmark')}
          aria-pressed={inList}
          onClick={() => toggleSaved(key)}
        >
          <Icon name={inList ? 'bookmark-fill' : 'bookmark-line'} />
        </button>
      </div>
      <h1 className={code ? 'identifier' : ''}>{title}</h1>
      {summary ? <p>{summary}</p> : null}
    </div>
  )
}
