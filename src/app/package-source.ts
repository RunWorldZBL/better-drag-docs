import { release } from './context.tsx'

export const packageName = `better-drag@${release.version}`
export const npmPackage = {
  href: `https://www.npmjs.com/package/better-drag/v/${release.version}`,
  rel: 'noreferrer',
}

// A fixed official tarball remains available without loading the npm web UI.
export const registryArchive = {
  href: `https://registry.npmjs.org/better-drag/-/${release.filename}`,
  rel: 'noreferrer',
}
