import { release } from './context.tsx'

export const packageName = `better-drag@${release.version}`
export const npmPackage = {
  href: `https://www.npmjs.com/package/better-drag/v/${release.version}`,
  rel: 'noreferrer',
}
