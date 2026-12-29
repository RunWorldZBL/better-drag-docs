import { projects, revision } from '../../vendor/starters/index.json'
import sources from '../../vendor/starters/sources.json'
import { libraryRepo, publicPreview, useSite, versionRoot } from '../app/context.tsx'
import { Code } from '../ui/Code.tsx'
import { Icon } from '../ui/Icon.tsx'
import './frameworks.css'

type Project = keyof typeof projects

function Compatibility() {
  const { t, link } = useSite()
  const builtin = t('frameworks.builtin')
  const rows = [
    ['JavaScript / TypeScript', 'ESM · TS 6.0.3', 'Web API', link('guide', 'start')],
    ['React', '19.3.1', builtin, link('guide', 'react')],
    ...Object.entries(projects).map(([id, project]) => [
      project.label,
      id === 'vue' ? `3.5.0 · ${project.version}` : project.version,
      id === 'vue' ? t('frameworks.optional') : 'Web API',
      `#${id}`,
    ]),
    ['React Native', '0.89.1', t('frameworks.types'), link('guide', 'native')],
  ]
  return (
    <ul className="framework-list">
      {rows.map(([name, version, kind, href]) => (
        <li key={name}>
          <a href={href}>
            <strong>{name}</strong>
            <code>{version}</code>
            <span>{kind}</span>
            <Icon name="arrow-right-line" />
          </a>
        </li>
      ))}
    </ul>
  )
}

export function FrameworkSection({ id }: { id: string }) {
  const { t } = useSite()
  if (id === 'compatibility') return <Compatibility />
  if (!Object.hasOwn(projects, id)) return null
  const key = id as Project
  const { label, filename, entry } = projects[key]
  const base = import.meta.env.DEV && !import.meta.env.SSR ? '/vendor/' : versionRoot()
  return (
    <>
      <div className="button-row">
        {!publicPreview && (
          <a
            className="button small primary"
            href={`${base}starters/${filename}`}
            download={filename}
          >
            <Icon name="download-line" /> {t('common.download')} · {label}
          </a>
        )}
        <a
          className="text-link"
          href={`${libraryRepo}/tree/${revision}/examples/starters/${id}`}
          rel="noreferrer"
        >
          GitHub <Icon name="arrow-right-up-line" />
        </a>
      </div>
      <details className="framework-code">
        <summary>
          {t('lab.source')} · {entry}
        </summary>
        <Code title={entry} source={sources[key]} />
      </details>
    </>
  )
}
