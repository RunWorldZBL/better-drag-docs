import type { CSSProperties } from 'react'
import { type Route, useSite } from '../app/context.tsx'
import { Gallery } from '../pages/Gallery.tsx'
import './reading.css'
import '../pages/home.css'
import '../pages/examples.css'
import '../pages/inspector.css'
import '../pages/reports.css'
import './route-preview.css'

function shape(width: CSSProperties['width'], height: CSSProperties['height'], borderRadius = 6) {
  return <span className="skeleton" style={{ width, height, borderRadius }} />
}
function Lines({ count = 3 }: { count?: number }) {
  const sizes = ['91%', '98%', '75%', '86%', '68%']
  return (
    <div className="preview-lines">
      {Array.from(Array(count).keys(), (i) => (
        <span className="skeleton" key={`line-${i}`} style={{ width: sizes[i % sizes.length] }} />
      ))}
    </div>
  )
}
function ReadingPreview({ api }: { api: boolean }) {
  return (
    <div className="reading-shell">
      <div className="mobile-contents">
        {shape(85, 38, 10)}
        {shape(112, 13)}
      </div>
      <div className="doc-sidebar">
        {shape('100%', 42, 9)}
        {api && shape('100%', 44, 9)}
        <Lines count={api ? 14 : 10} />
      </div>
      <div className="resize-doc" />
      <div className="reading-pane">
        <div className="page-section">
          {shape('25%', 14)}
          {shape(40, 40, 10)}
        </div>
        {shape(api ? '54%' : '78%', '2.3em', 9)}
        <Lines count={2} />
        <div className="button-row">
          {shape(126, 38, 9)}
          {shape(108, 38, 9)}
        </div>
        {api && shape('100%', 142, 14)}
        {shape('46%', 26)}
        <Lines count={3} />
        {shape('100%', api ? 110 : 218, 14)}
      </div>
      <div className="doc-toc">
        <Lines count={6} />
      </div>
    </div>
  )
}
function Layout({ page, query }: Route) {
  const { t } = useSite()
  switch (page) {
    case 'home':
      return (
        <div className="hero">
          <div className="hero-copy">
            {shape(200, 28, 18)}
            <h1 className="skeleton">Better Drag</h1>
            <p className="skeleton">{t('home.description')}</p>
            <div className="hero-actions">
              {shape(128, 48, 12)}
              {shape(148, 48, 12)}
            </div>
          </div>
          <div className="hero-art">
            <div className="hero-stage">
              <span className="hero-shape grip skeleton" />
              <span className="hero-shape disc skeleton" />
              <span className="hero-shape flower">
                <span className="skeleton" />
              </span>
            </div>
          </div>
          {shape(44, 44, 22)}
          <div className="hero-readout">
            {shape(110, 14)}
            {shape(44, 44, 22)}
          </div>
        </div>
      )
    case 'guide':
    case 'api':
      return <ReadingPreview api={page === 'api'} />
    case 'examples':
      return <Gallery queryString={query} />
    case 'lab':
      return (
        <div className="lab-page">
          <div className="lab-sidebar">
            {shape('68%', 18)}
            <Lines count={13} />
          </div>
          <div className="lab-main">
            <div className="lab-bar">
              {shape('30%', 16)}
              {shape('40%', 40, 10)}
            </div>
            {shape('53%', 34)}
            <Lines count={1} />
            {shape('100%', 'clamp(244px,45dvh,510px)', 18)}
            <Lines count={3} />
          </div>
          <div className="lab-options">
            {shape('43%', 22)}
            <Lines count={8} />
          </div>
        </div>
      )
    case 'inspector':
      return (
        <div className="inspector-page">
          {shape('45%', 48)}
          <Lines count={1} />
          <div className="inspector-grid">
            <div>
              {shape('65%', 44, 12)}
              {shape('100%', 'clamp(360px,35vw,570px)', 20)}
            </div>
            <Lines count={12} />
          </div>
        </div>
      )
    case 'recipes':
    case 'showcase':
      return (
        <div className="collection-placeholder">
          {shape('42%', 48, 10)}
          <Lines count={2} />
          {page === 'recipes' && shape('74%', 44, 10)}
          <div className="collection-placeholder-grid">
            <div>
              {shape('40%', 20)}
              {shape('74%', 36, 9)}
              <Lines count={3} />
              {shape('65%', 42, 10)}
            </div>
            {shape('100%', page === 'recipes' ? 430 : 380, 20)}
          </div>
        </div>
      )
    case 'performance':
    case 'versions':
      return (
        <div className={page === 'versions' ? 'report-page versions-page' : 'report-page'}>
          <div className="report-lead">
            {shape(144, 15)}
            {shape('64%', 48)}
            <Lines count={2} />
          </div>
          <div className="report-grid">
            <div>
              {shape('50%', 28)}
              <Lines count={3} />
              {shape('100%', 180, 14)}
            </div>
            <Lines count={6} />
          </div>
        </div>
      )
  }
}

export function RoutePreview({ destination }: { destination: Route }) {
  const { t } = useSite()
  return (
    <>
      <span className="sr" role="status">
        {t('common.loading')} {t(`nav.${destination.page}`)}
      </span>
      <div className="route-preview" inert aria-hidden="true" data-destination={destination.page}>
        <Layout {...destination} />
      </div>
    </>
  )
}
