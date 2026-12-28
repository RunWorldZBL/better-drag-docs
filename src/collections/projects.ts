import languages from '../../config/locales.json' with { type: 'json' }
import { isVersion } from '../app/version.ts'

export type Project = {
  name: string
  url: string
  version: string
  credit?: string
  description: Record<string, string>
}

// Curated in pull requests only. Verify consent and add the exact reviewed
// project URL to the static link allowlist before publishing a listing.
export const projects: readonly Project[] = []

export function checkProjects(entries: readonly Project[]) {
  const urls = new Set<string>()
  for (const entry of entries) {
    const url = new URL(entry.url)
    const invalid =
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      !url.hostname.includes('.') ||
      /^[\d.]+$/.test(url.hostname) ||
      url.hostname.endsWith('.local')
    if (invalid || urls.has(url.href) || !entry.name.trim() || !isVersion(entry.version))
      throw new Error('Invalid or duplicate project')
    for (const locale of Object.keys(languages.locales)) {
      if (!entry.description[locale]?.trim()) throw new Error(`Missing project language ${locale}`)
    }
    urls.add(url.href)
  }
}
