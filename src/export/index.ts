import { type Locale, locales, release } from '../app/context.tsx'
import { type DemoId, getDemo, type Settings } from '../examples/catalog.ts'
import { nativeSource } from './native.ts'
import { type Format, motionSource, optionsFor } from './options.ts'
import { type Dictionary, extensions, main, type Project } from './project.ts'
import { loadSource, sourceFor } from './sources.ts'

export { type Format, formats } from './options.ts'

interface Manifest {
  digest: string
  ui: Record<Locale, Dictionary>
}

const metadata = import.meta.glob<Manifest>('../../.artifacts/examples/manifest.json', {
  eager: true,
  import: 'default',
})
const manifest = Object.values(metadata)[0]

function projectFor(id: DemoId, values: Settings, format: Format, locale: Locale): Project {
  const settings = optionsFor(id, values, format)
  if (!Object.hasOwn(locales, locale)) throw new RangeError('Unsupported locale')
  const module = getDemo(id).module
  const assets = sourceFor(module)
  if (!assets || manifest?.digest !== release.sha256)
    throw new Error('Run node tools/prepare-examples.mjs')
  const ui = manifest.ui[locale]
  const labels =
    assets.labels[locale] ??
    Object.fromEntries(
      Object.entries(ui).filter(([key]) =>
        module === 'motion'
          ? key === 'tools.object' || key === 'lab.keyboard'
          : key.startsWith('tools.') ||
            ['lab.keyboard', 'p.angle', 'p.progress', 'settings.hue', 'demo.multi'].includes(key),
      ),
    )
  return {
    id,
    locale,
    settings,
    assets,
    labels,
    title: ui[`demo.${id}`] ?? id,
  }
}

/** Read-only code generated from the same validated controls as the live example. */
export function sample(
  id: DemoId,
  settings: Settings,
  format: Format,
  locale: Locale,
): { source: string; language: string; full?: string } {
  const project = projectFor(id, settings, format, locale)
  const language = extensions[format]
  if (format === 'native')
    return { language, source: nativeSource(id, project.settings, project.title, locale) }
  const source =
    getDemo(id).module === 'motion'
      ? motionSource(project.settings, format, project.labels['tools.object'])
      : main(project, format)
  return { language, source, full: main(project, format, true) }
}

/** A self-contained browser snapshot plus editable source, or a native app component. */
export async function archive(
  id: DemoId,
  settings: Settings,
  format: Format,
  locale: Locale,
): Promise<Blob> {
  if (import.meta.env.SITE_MOUNT) throw Error('Downloads are unavailable in the public preview')
  await loadSource(id)
  const project = projectFor(id, settings, format, locale)
  const { pack } = await import('./archive.ts')
  return pack(project, format)
}
