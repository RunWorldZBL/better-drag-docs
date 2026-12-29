// The preview tarball is served locally. Registry links must stay on the
// published version until the new release actually exists on npm.
export const stableVersion = '1.0.0'
export const packageName = `better-drag@${stableVersion}`
export const npmPackage = {
  href: `https://www.npmjs.com/package/better-drag/v/${stableVersion}`,
  rel: 'noreferrer',
}

export const registryArchive = {
  href: `https://registry.npmjs.org/better-drag/-/better-drag-${stableVersion}.tgz`,
  rel: 'noreferrer',
}
