import { publicPreview, release, useSite } from '../app/context.tsx'
import { localPackage } from '../app/data.ts'
import { npmPackage, packageName, registryArchive } from '../app/package-source.ts'
import { releaseNotes } from '../app/release-notes.ts'
import { optionExample } from '../examples/option-map.ts'
import { BrowserDownloads } from '../ui/BrowserDownloads.tsx'
import { Code } from '../ui/Code.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Revision, VersionLinks } from '../ui/VersionLinks.tsx'
import './reports.css'

export function Versions() {
  const { t, link, route } = useSite()
  const { notes, preview, browserPreview, includesStableHistory, dev4, dev3, dev2, migration } =
    releaseNotes(route.locale, release.version, publicPreview)
  return (
    <article className="report-page versions-page">
      <div className="report-lead">
        <span className="report-kicker">
          Better Drag / {t(preview ? 'versions.preview' : 'versions.stable')}
        </span>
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
            <p>{browserPreview ? notes.browserChanges : notes.vueChanges}</p>
            <a className="text-link" href={`${link('performance')}#bundles`}>
              {t('perf.size')} <Icon name="arrow-right-line" />
            </a>
            {!publicPreview && (
              <>
                <p>{t('versions.local')}</p>
                <a className="text-link" {...localPackage}>
                  <Icon name="download-line" /> {t('versions.package')}
                </a>
                <Code source={`npm install ./${release.filename}`} language="sh" />
              </>
            )}
            <p>
              {t('versions.source')} <Revision view="commit" />
            </p>
            <p>SHA-256</p>
            <code className="report-sha">{release.sha256}</code>
          </section>
          <section>
            <h2>
              {t('versions.stable')} · {packageName}
            </h2>
            <p>{t('versions.online')}</p>
            <Code source={`npm install ${packageName}`} language="sh" />
            <div className="button-row">
              <a className="button primary" {...npmPackage}>
                npm · {packageName} <Icon name="arrow-right-up-line" />
              </a>
              <a className="button" href={link('performance')}>
                {t('nav.performance')} <Icon name="arrow-right-line" />
              </a>
            </div>
            {publicPreview && (
              <a className="text-link" {...registryArchive}>
                <Icon name="download-line" /> {t('versions.package')}
              </a>
            )}
          </section>
          <section id="changes">
            <h2>{t('versions.changes')}</h2>
            {browserPreview && (
              <>
                <h3>v{release.version}</h3>
                <p>{notes.browserChanges}</p>
                <a className="text-link" href={`${link('guide', 'start')}#script`}>
                  {t('guide.start')} · IIFE / ESM <Icon name="arrow-right-line" />
                </a>
              </>
            )}
            {preview && (
              <>
                <h3>v1.1.0-dev.0</h3>
                <p>{notes.vueChanges}</p>
                <a className="text-link" href={link('guide', 'frameworks') + '#vue'}>
                  better-drag/vue <Icon name="arrow-right-line" />
                </a>
              </>
            )}
            {includesStableHistory && (
              <>
                <h3>v1.0.0</h3>
                <p>{notes.stableChanges}</p>
              </>
            )}
            {dev3 && (
              <>
                <h3>v{dev4 ? '1.0.0-dev.4' : '1.0.0-dev.3'}</h3>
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
          <section id={migration ? 'migration' : undefined}>
            <h2>{t(publicPreview ? 'nav.guide' : 'versions.migration')}</h2>
            {migration && <p>{migration}</p>}
            {migration && browserPreview && <BrowserDownloads />}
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
