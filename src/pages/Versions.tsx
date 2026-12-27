import { publicPreview, release, useSite } from '../app/context.tsx'
import { tarball } from '../app/data.ts'
import changes from '../content/versions.json'
import { optionExample } from '../examples/option-map.ts'
import { Code } from '../ui/Code.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Revision, VersionLinks } from '../ui/VersionLinks.tsx'
import './reports.css'

export function Versions() {
  const { t, link, route } = useSite()
  const notes = changes[route.locale]
  const dev4 = release.version === '1.0.0-dev.4'
  const dev3 = release.version === '1.0.0-dev.3' || dev4
  const dev2 = release.version === '1.0.0-dev.2' || dev3
  const migration = dev4
    ? notes.upgradeFromDev3
    : dev3
      ? notes.upgradeFromDev2
      : dev2
        ? notes.upgradeFromDev1
        : notes.upgrade
  return (
    <article className="report-page versions-page">
      <div className="report-lead">
        <span className="report-kicker">Better Drag / {t('versions.preview')}</span>
        <h1>{t('versions.title')}</h1>
        <p>
          {t('versions.current')} <strong>v{release.version}</strong>
        </p>
      </div>
      <div className="report-grid">
        <aside>
          <h2>{t('versions.history')}</h2>
          <VersionLinks index />
        </aside>
        <div className="report-main">
          <section>
            <h2>v{release.version}</h2>
            <p>{t(publicPreview ? 'versions.online' : 'versions.local')}</p>
            <div className="button-row">
              {!publicPreview ? (
                <a className="button primary" href={tarball} download={release.filename}>
                  <Icon name="download-line" />
                  {t('versions.package')}
                </a>
              ) : null}
              <a className="button" href={link('performance')}>
                {t('nav.performance')} <Icon name="arrow-right-line" />
              </a>
            </div>
            {!publicPreview ? (
              <Code source={`npm install ./${release.filename}`} language="sh" />
            ) : null}
            <p>
              {t('versions.source')} <Revision view="commit" />
            </p>
            <p>SHA-256</p>
            <code className="report-sha">{release.sha256}</code>
          </section>
          <section>
            <h2>{t('versions.changes')}</h2>
            {dev3 && (
              <>
                <h3>v{release.version}</h3>
                <p>{dev4 ? notes.releaseChanges : notes.scaleChanges}</p>
                <a className="text-link" href={`${link('performance')}#compare`}>
                  {t('nav.performance')} <Icon name="arrow-right-line" />
                </a>
              </>
            )}
            {dev4 && (
              <>
                <h3>v1.0.0-dev.3</h3>
                <p>{notes.scaleChanges}</p>
              </>
            )}
            {dev2 && (
              <>
                <h3>v1.0.0-dev.2</h3>
                <p>{notes.motionFixes}</p>
                <p>{notes.gestureFixes}</p>
                <div className="button-row">
                  {['axis', 'bounce', 'transform', 'nested'].map((id) => (
                    <a key={id} className="button small" href={link('lab', id)}>
                      {t(`demo.${id}`)} <Icon name="arrow-right-line" />
                    </a>
                  ))}
                </div>
                <p>{notes.checks}</p>
                <h3>v1.0.0-dev.1</h3>
              </>
            )}
            <p>{notes.features}</p>
            <ul>
              {['DraggableOptions.touchHandle', 'PreviewQueue.flush', 'PreviewQueue.whenIdle'].map(
                (field) => (
                  <li key={field}>
                    <a className="text-link" href={`${link('api', field.split('.')[0])}#${field}`}>
                      <code>{field}</code>
                    </a>
                  </li>
                ),
              )}
            </ul>
            <div className="button-row">
              {['DraggableOptions.touchHandle', 'PreviewQueue.flush'].map((key) => {
                const example = optionExample(key)
                if (!example) throw new Error('Missing demo for ' + key)
                return (
                  <a
                    key={key}
                    href={link('lab', example.id, example.query)}
                    className="button small"
                  >
                    {t(`demo.${example.id}`)} <Icon name="arrow-right-line" />
                  </a>
                )
              })}
            </div>
            <div className="button-row">
              <a href={link('api')} className="text-link">
                {t('nav.api')} <Icon name="arrow-right-line" />
              </a>
              <a href={link('examples')} className="text-link">
                {t('nav.examples')} <Icon name="arrow-right-line" />
              </a>
            </div>
          </section>
          <section>
            <h2>{t(publicPreview ? 'nav.guide' : 'versions.migration')}</h2>
            {!publicPreview && <p>{migration}</p>}
            {dev2 && (
              <a className="text-link" href={link('inspector')}>
                {t('nav.inspector')} <Icon name="arrow-right-line" />
              </a>
            )}
            <a className="text-link" href={link('guide', 'start')}>
              {t('home.start')} <Icon name="arrow-right-line" />
            </a>
          </section>
        </div>
      </div>
    </article>
  )
}
