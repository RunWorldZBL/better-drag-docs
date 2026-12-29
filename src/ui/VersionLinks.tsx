import { useEffect, useState } from 'react'
import {
  libraryRepo,
  publicPreview,
  release,
  siteMount,
  useSite,
  versionTarget,
} from '../app/context.tsx'
import { stableVersion } from '../app/package-source.ts'
import { isVersion, newestVersionFirst } from '../app/version.ts'
import { Icon } from './Icon.tsx'

type Version = { version: string; revision: string }
const current = { version: release.version, revision: release.revision }
// The verified archive list is known at build time, while /versions.json
// remains authoritative for ordering and for updates to older deployments.
const archives =
  publicPreview || (import.meta.env.DEV && !import.meta.env.SSR)
    ? []
    : Object.values(import.meta.glob<Version>('../../archives/*.json', { eager: true }))
        .filter((item) => item.version !== current.version)
        .sort((a, b) => newestVersionFirst(a.version, b.version))
let request: Promise<Version[]> | undefined
function getVersions() {
  if (import.meta.env.DEV) return Promise.resolve([current])
  request ??= fetch(`${siteMount}/versions.json`, { cache: 'no-cache' })
    .then(async (response) => {
      if (!response.ok) throw Error('versions')
      const data: unknown = await response.json()
      if (!Array.isArray(data)) throw Error('schema')
      const versions: Version[] = data.filter(
        (item) =>
          item &&
          isVersion(item.version) &&
          typeof item.revision === 'string' &&
          /^[a-f0-9]{40}$/.test(item.revision),
      )
      if (
        !versions.some(
          (item) => item.version === current.version && item.revision === current.revision,
        )
      )
        throw Error('revision')
      return versions
    })
    .catch(() => {
      request = undefined
      return [current, ...archives]
    })
  return request
}

export function Revision({ view }: { view: 'tree' | 'commit' }) {
  const label = release.revision.slice(0, 10)
  return (
    <a className="text-link" href={`${libraryRepo}/${view}/${release.revision}`} rel="noreferrer">
      {label} <Icon name="arrow-right-up-line" />
    </a>
  )
}

export function VersionLinks({ index = false }: { index?: boolean }) {
  const { t, route, link } = useSite()
  const [list, setList] = useState<Version[]>()
  useEffect(() => {
    let mounted = true
    getVersions().then((data) => {
      if (mounted) setList(data)
    })
    return () => {
      mounted = false
    }
  }, [])
  return (
    <div className="version-list" aria-busy={!list && archives.length > 0}>
      {(list ?? [current]).map(({ version, revision }) => {
        const active = version === release.version
        const { url, hash, fallback } = versionTarget(
          index ? { page: 'guide', id: 'start', locale: route.locale } : route,
          version,
        )
        return (
          <a
            key={version}
            className={active ? undefined : 'load-in'}
            href={url}
            data-version={version}
            aria-current={active ? 'true' : undefined}
          >
            <span>
              <strong>v{version}</strong>
              <small>
                {t(
                  version === stableVersion
                    ? 'versions.latest'
                    : active
                      ? 'versions.preview'
                      : 'versions.archive',
                )}{' '}
                · {revision.substring(0, 8)}
              </small>
              {!index && fallback && (
                <small>
                  {t('versions.sectionMissing')} → {t(`nav.${fallback}`)}
                </small>
              )}
              {!index && !fallback && hash !== route.hash && (
                <small>
                  {t('versions.sectionMissing')} →{' '}
                  {t(
                    hash === ''
                      ? 'versions.history'
                      : hash === '#memory'
                        ? 'perf.lifecycle'
                        : 'perf.actual',
                  )}
                </small>
              )}
            </span>
            <Icon name={active ? 'check-line' : 'arrow-right-line'} />
          </a>
        )
      })}
      {!list &&
        archives.map(({ version, revision }) => (
          <div className="version-slot" key={version} aria-hidden="true">
            <span>
              <strong className="skeleton">v{version}</strong>
              <small className="skeleton">
                {t('versions.archive')} · {revision.substring(0, 8)}
              </small>
            </span>
            <span className="skeleton" />
          </div>
        ))}
      {!index ? (
        <a href={link('versions')}>
          {t('versions.history')} <Icon name="arrow-right-line" />
        </a>
      ) : null}
    </div>
  )
}
