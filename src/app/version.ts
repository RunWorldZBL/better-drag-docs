/** The same SemVer identifier is used as a release label and a directory name. */
export function isVersion(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 128) return false
  const parsed =
    /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-([A-Za-z\d-]+(?:\.[A-Za-z\d-]+)*))?(?:\+[A-Za-z\d-]+(?:\.[A-Za-z\d-]+)*)?$/.exec(
      value,
    )
  return !!parsed && !parsed[1]?.split('.').some((part) => /^0\d+$/.test(part))
}
