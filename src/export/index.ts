import { type Locale, locales, release } from '../app/context.tsx'
import { tarball } from '../app/data.ts'
import { type DemoId, getDemo, type Settings } from '../examples/catalog.ts'
import { hint } from '../examples/hint.ts'
import { nativeSource } from './native.ts'
import { type Format, motionSource, optionsFor } from './options.ts'
import { boot, type Dictionary, extensions, html, main, type Project } from './project.ts'
import { instructions } from './readme.ts'
import { loadSource, sourceFor } from './sources.ts'

export { type Format, formats } from './options.ts'

interface Manifest {
  digest: string
  versions: Dictionary
  licenses: Dictionary
  ui: Record<Locale, Dictionary>
}

const bundles = import.meta.glob<string>('../../.artifacts/examples/*.iife.js', {
  query: '?raw',
  import: 'default',
})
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
    hint: hint(id, settings, (key) => ui[key] ?? key),
    reset: ui['lab.resetAll'] ?? '↺',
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
    return { language, source: nativeSource(id, project.settings, project.title) }
  const source =
    getDemo(id).module === 'motion' ? motionSource(project.settings, format) : main(project, format)
  return { language, source, full: main(project, format, true) }
}

async function packageBytes() {
  if (!tarball) throw new Error('Missing package')
  const response = await fetch(tarball)
  if (!response.ok) throw new Error('Missing package')
  const buffer = await response.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  if (bytes[0] !== 31 || bytes[1] !== 139) throw new Error('Invalid tarball')
  const hash = globalThis.crypto?.subtle
    ? new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))
    : (await import('@noble/hashes/sha2.js')).sha256(bytes)
  const hex = Array.from(hash, (x) => x.toString(16).padStart(2, '0')).join('')
  if (hex !== release.sha256) throw new Error('Package checksum mismatch')
  return bytes
}
async function script(module: string) {
  const read = bundles[`../../.artifacts/examples/${module}.iife.js`]
  if (!read) throw new Error('Missing offline bundle')
  return read()
}

function packageJson(id: DemoId, format: Format, versions: Dictionary) {
  const deps = (...names: string[]) =>
    Object.fromEntries(names.map((name) => [name, versions[name]]))
  const native = format === 'native'
  const react = format === 'react'
  const typed = format !== 'js'
  return JSON.stringify(
    {
      name: `better-drag-${id}-${format}`,
      private: true,
      version: '1.0.0',
      ...(!native
        ? {
            type: 'module',
            scripts: {
              dev: 'vite src',
              build: 'vite build src',
              ...(typed ? { typecheck: 'tsc --noEmit' } : {}),
            },
          }
        : {}),
      dependencies: {
        'better-drag': `file:./${release.filename}`,
        ...(native ? deps('react', 'react-native') : react ? deps('react', 'react-dom') : {}),
      },
      devDependencies: {
        ...(!native ? deps('vite') : {}),
        ...(typed ? deps('typescript') : {}),
        ...(native ? deps('@types/react') : react ? deps('@types/react', '@types/react-dom') : {}),
      },
    },
    null,
    2,
  )
}

function tsconfig(native: boolean) {
  return JSON.stringify(
    {
      compilerOptions: {
        strict: true,
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        jsx: 'react-jsx',
        resolveJsonModule: true,
        lib: native ? ['ES2022'] : ['ES2022', 'DOM', 'DOM.Iterable'],
        noEmit: true,
        skipLibCheck: true,
      },
      include: native ? ['App.tsx'] : ['src'],
    },
    null,
    2,
  )
}

/** A self-contained browser snapshot plus editable source, or a native app component. */
export async function archive(
  id: DemoId,
  settings: Settings,
  format: Format,
  locale: Locale,
): Promise<Blob> {
  await loadSource(id)
  const project = projectFor(id, settings, format, locale)
  if (!manifest) throw new Error('Missing package metadata')
  const [{ zipSync, strToU8 }, bytes] = await Promise.all([import('fflate'), packageBytes()])
  const files: Record<string, string> = {
    'README.md': instructions(project, format, release),
    'package.json': packageJson(id, format, manifest.versions),
    'LICENSE.txt': (format === 'react' ? ['better-drag', 'react', 'react-dom'] : ['better-drag'])
      .map((name) => `${name}\n${manifest.licenses[name]}`)
      .join('\n\n'),
  }
  if (format !== 'js') files['tsconfig.json'] = tsconfig(format === 'native')
  if (format === 'native') {
    files['App.tsx'] = nativeSource(id, project.settings, project.title)
  } else {
    const [iife, react] = await Promise.all([
      script(getDemo(id).module),
      format === 'react' ? script('react') : undefined,
    ])
    const { assets } = project
    files['index.html'] = html(project, release.version, format, boot(project, iife, react))
    files['src/index.html'] = html(project, release.version, format)
    files['src/style.css'] = assets.css
    files['src/labels.json'] = JSON.stringify(project.labels, null, 2)
    files[`src/main.${extensions[format]}`] = main(project, format)
    files[format === 'js' ? 'src/demo.js' : 'src/demo.ts'] = format === 'js' ? assets.js : assets.ts
  }
  const entries = Object.fromEntries(
    Object.entries(files).map(([name, value]) => [name, strToU8(value)]),
  )
  const zip = zipSync({ ...entries, [release.filename]: [bytes, { level: 0 }] }, { level: 6 })
  return new Blob([new Uint8Array(zip)], { type: 'application/zip' })
}
