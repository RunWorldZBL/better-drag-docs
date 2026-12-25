import { useEffect, useState } from 'react'
import { href, release, useSite } from '../app/context.tsx'
import { isVersion } from '../app/version.ts'
import { Icon } from './Icon.tsx'

type Version = { version: string; revision: string }
const current = { version: release.version, revision: release.revision }
let request: Promise<Version[]> | undefined
function getVersions() {
  if (import.meta.env.DEV) return Promise.resolve([current])
  request ??= fetch('/versions.json', { cache: 'no-cache' })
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
      return [current]
    })
  return request
}

export function VersionLinks({ index = false }: { index?: boolean }) {
  const { t, route, link } = useSite()
  const [list, setList] = useState<Version[]>([current])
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
    <div className="version-list">
      {list.map(({ version, revision }, i) => {
        const active = version === release.version
        const url = href(
          index ? { page: 'guide', id: 'start', locale: route.locale } : route,
          version,
        )
        return (
          <a
            key={version}
            href={url}
            data-version={version}
            aria-current={active ? 'true' : undefined}
          >
            <span>
              <strong>v{version}</strong>
              <small>
                {t(i === 0 ? 'versions.latest' : 'versions.archive')} · {revision.substring(0, 8)}
              </small>
            </span>
            <Icon name={active ? 'check-line' : 'arrow-right-line'} />
          </a>
        )
      })}
      {!index ? (
        <a href={link('versions')}>
          {t('versions.history')} <Icon name="arrow-right-line" />
        </a>
      ) : null}
    </div>
  )
}
