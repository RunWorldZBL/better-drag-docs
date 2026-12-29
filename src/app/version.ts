/** The same SemVer identifier is used as a release label and a directory name. */
export function isVersion(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 128) return false
  const parsed =
    /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-([A-Za-z\d-]+(?:\.[A-Za-z\d-]+)*))?(?:\+[A-Za-z\d-]+(?:\.[A-Za-z\d-]+)*)?$/.exec(
      value,
    )
  return !!parsed && !parsed[1]?.split('.').some((part) => /^0\d+$/.test(part))
}

/** Route newer performance sections to measurements present in the immutable archives. */
export function reportAnchor(version: string, hash: string) {
  if (version === '1.0.0-dev.0' && hash === '#soak') return '#memory'
  if (
    /^1\.0\.0-dev\.[012]$/.test(version) &&
    ['#compare', '#display', '#peers', '#local'].includes(hash)
  )
    return '#actual'
  return hash
}

/** Keep the requested section whenever it exists in the destination archive. */
export function versionAnchor(page: string, version: string, hash: string) {
  if (page === 'performance') return reportAnchor(version, hash)
  if (
    page === 'versions' &&
    /^1\.0\.0-dev\.[0-3]$/.test(version) &&
    (hash === '#changes' || hash === '#migration')
  )
    return ''
  return hash
}

/** These standalone pages first shipped with the 1.0.0 website. */
export function collectionFallback(
  page: string | undefined,
  version: string,
  id?: string,
  hash?: string,
) {
  if (
    page === 'api' &&
    /^1\.0\.0(?:-dev\.[0-4])?$/.test(version) &&
    (hash === '#module-vue' ||
      (id && ['vue-useDrag', 'vDrag', 'DragOptionsSource', 'useDragEffect'].includes(id)))
  )
    return 'api' as const
  if (page === 'guide' && id === 'frameworks' && /^1\.0\.0-dev\.[0-4]$/.test(version))
    return 'guide' as const
  if ((page === 'recipes' || page === 'showcase') && /^1\.0\.0-dev\.[0-4]$/.test(version))
    return 'examples' as const
}

// Keep an archived stable release ahead of prereleases with the same base.
export function newestVersionFirst(a: string, b: string) {
  const [baseA = '', preA] = a.replace(/\+.*/, '').split(/-(.*)/)
  const [baseB = '', preB] = b.replace(/\+.*/, '').split(/-(.*)/)
  const compare = (x: string, y: string) => y.localeCompare(x, 'en', { numeric: true })
  return (
    compare(baseA, baseB) || (preA && preB ? compare(preA, preB) : Number(!!preA) - Number(!!preB))
  )
}

export function newestReleaseFirst(a: { version: string }, b: { version: string }) {
  return newestVersionFirst(a.version, b.version)
}
