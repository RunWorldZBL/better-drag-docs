import { publicPreview, release, useSite } from '../app/context.tsx'
import {
  articles,
  guideLinks,
  localPackage,
  snippet,
  stableInstall,
  topic,
  topics,
} from '../app/data.ts'
import { npmPackage, packageName, registryArchive } from '../app/package-source.ts'
import entries from '../generated/links.json'
import { BrowserDownloads } from '../ui/BrowserDownloads.tsx'
import { Code } from '../ui/Code.tsx'
import { Icon } from '../ui/Icon.tsx'
import { PageTitle, Reading } from '../ui/Reading.tsx'
import { FrameworkSection } from './Frameworks.tsx'

export const hasTopic = (id: string) => topic(id) === id
const symbols: Record<string, string[]> = entries
const topicsForLinks: Record<string, string[]> = {
  start: ['DragControls'],
  react: ['DragBinding', 'DraggableProps'],
  native: ['NativeDragOptions', 'GestureOptions'],
  movement: ['motionPresets', 'DragOptions'],
  lifecycle: ['DragOptions', 'DragEvent', 'DragControls'],
  nesting: ['HandoffOptions', 'WebDragOptions'],
  gestures: ['WebGestureOptions', 'GestureRule'],
  sorting: ['SortableOptions', 'DraggableOptions', 'DropInfo'],
  extensions: ['DragPlugin', 'PreviewQueue', 'PreviewOptions'],
}
function Text({ value }: { value: string }) {
  const { link, route } = useSite()
  const targets = topicsForLinks[topic(route.id)] ?? []
  return (
    <p>
      {Array.from(value.matchAll(/`([^`]+)`|[^`]+/g), (match) => {
        const piece = match[1]
        if (!piece) return match[0]
        const token =
          piece
            .replace(/\([^)]*\)$/, '')
            .split('.')
            .at(-1) ?? piece
        const name =
          route.id === 'frameworks' && token === 'useDrag'
            ? 'vue-useDrag'
            : token === 'v-drag'
              ? 'vDrag'
              : token
        const type = targets.find((target) => symbols[target]?.includes(name))
        const url =
          piece === 'better-drag/vue'
            ? `${link('api')}#module-vue`
            : Object.hasOwn(symbols, name)
              ? link('api', name)
              : type
                ? `${link('api', type)}#${type}.${name}`
                : undefined
        return url ? (
          <a key={match.index} href={url}>
            <code>{piece}</code>
          </a>
        ) : (
          <code key={match.index}>{piece}</code>
        )
      })}
    </p>
  )
}
function Installation({ text }: { text: string[] }) {
  const { t } = useSite()
  const [preview, stable] = text
  const local = snippet('install')
  return (
    <>
      {preview && <Text value={preview} />}
      {local && (
        <>
          <a className="text-link" {...localPackage}>
            <Icon name="download-line" /> {release.filename}
          </a>
          <Code {...local} title={t('versions.preview')} />
        </>
      )}
      {stable && <Text value={stable} />}
      <div className="button-row">
        <a className="text-link" {...npmPackage}>
          npm · {packageName} <Icon name="arrow-right-up-line" />
        </a>
        {publicPreview && (
          <a className="text-link" {...registryArchive}>
            <Icon name="download-line" /> {t('versions.package')}
          </a>
        )}
      </div>
      <Code title={t('versions.stable')} source={stableInstall} language="sh" />
    </>
  )
}
export function GuidePage() {
  const { route, t, link } = useSite()
  const docs = articles(route.locale)
  const current = topic(route.id)
  const article = docs[current]
  const index = topics.indexOf(current)
  const next = topics[index + 1]
  const previous = topics[index - 1]
  const related = guideLinks[current]
  const nav = (
    <nav className="doc-links">
      <strong>{t('nav.guide')}</strong>
      {topics.map((id) => (
        <a key={id} href={link('guide', id)} aria-current={current === id ? 'page' : undefined}>
          <Icon name={guideLinks[id].icon} />
          {t(`guide.${id}`)}
        </a>
      ))}
    </nav>
  )
  const toc = (
    <nav className="toc-links">
      <strong>{t('common.toc')}</strong>
      {article.sections.map((s) => (
        <a
          key={s.id}
          href={`#${s.id}`}
          aria-current={route.hash === `#${s.id}` ? 'location' : undefined}
        >
          {s.title}
        </a>
      ))}
    </nav>
  )
  return (
    <Reading nav={nav} contents={toc} activeId={current}>
      <PageTitle section={t('nav.guide')} title={article.title} summary={article.summary} />
      {(current === 'react' || current === 'native' || current === 'frameworks') && (
        <a className="text-link" href={`${link('guide', 'start')}#setup`}>
          {t('guide.start')} · v{release.version} <Icon name="arrow-right-line" />
        </a>
      )}
      <div className="button-row guide-next">
        {current === 'start' && (
          <a className="button small" href={link('guide', 'frameworks')}>
            <Icon name="code-s-slash-line" />
            {t('guide.frameworks')}
          </a>
        )}
        <a className="button small" href={link('lab', related.id)}>
          <Icon name="play-circle-line" />
          {t('common.run')}
        </a>
        <a className="button small" href={link('api', related.api)}>
          <Icon name="braces-line" />
          {related.api}
        </a>
      </div>
      {article.sections.map((s) => {
        const sample = s.code && s.code !== 'install' ? snippet(s.code) : null
        return (
          <section key={s.id} id={s.id} className="guide-section">
            <h2>
              <a href={`#${s.id}`}>{s.title}</a>
            </h2>
            {s.code === 'install' ? (
              <Installation text={s.text} />
            ) : (
              <>
                {s.text.map((line) => (
                  <Text value={line} key={line} />
                ))}
                {s.code === 'script' && <BrowserDownloads />}
                {current === 'frameworks' && <FrameworkSection id={s.id} />}
                {sample ? <Code {...sample} /> : null}
              </>
            )}
          </section>
        )
      })}
      <div className="doc-turn">
        {previous ? (
          <a href={link('guide', previous)}>
            <small>← {t('common.previous')}</small>
            <span>{docs[previous].title}</span>
          </a>
        ) : (
          <span />
        )}
        {next ? (
          <a href={link('guide', next)}>
            <small>{t('common.next')} →</small>
            <span>{docs[next].title}</span>
          </a>
        ) : (
          <a href={link('examples')}>
            <small>{t('common.next')} →</small>
            <span>{t('nav.examples')}</span>
          </a>
        )}
      </div>
    </Reading>
  )
}
