import { strToU8, zipSync } from 'fflate'
import { type Locale, release } from '../app/context.tsx'
import { tarball } from '../app/data.ts'
import { type DemoId, getDemo } from '../examples/catalog.ts'
import { hint } from '../examples/hint.ts'
import { nativeFonts, webFonts } from './fonts.ts'
import { nativeFontName, nativeSource } from './native.ts'
import type { Format } from './options.ts'
import { type Dictionary, extensions, main, type Project } from './project.ts'
import { instructions } from './readme.ts'
import { boot, html } from './snapshot.ts'

interface ArchiveManifest {
  versions: Dictionary
  licenses: Dictionary
  ui: Record<Locale, Dictionary>
}

const metadata = import.meta.glob<ArchiveManifest>('../../.artifacts/examples/archive.json', {
  eager: true,
  import: 'default',
})
const manifest = Object.values(metadata)[0]
const styles = import.meta.glob<string>('../examples/*/style.css', {
  query: '?raw',
  import: 'default',
})
const bundles = import.meta.glob<string>('../../.artifacts/examples/*.iife.js', {
  query: '?raw',
  import: 'default',
})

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

function webRuntime(format: Format) {
  return format === 'react' ? ['react', 'react-dom'] : format === 'vue' ? ['vue'] : []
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
        ...(native ? deps('react', 'react-native') : deps(...webRuntime(format))),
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

function tsconfig(format: Format) {
  const native = format === 'native'
  return JSON.stringify(
    {
      compilerOptions: {
        strict: true,
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        ...(format === 'vue' ? {} : { jsx: 'react-jsx' }),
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

export async function pack(project: Project, format: Format): Promise<Blob> {
  const { id, locale, assets } = project
  if (!manifest) throw new Error('Missing package metadata')
  const bytes = await packageBytes()
  const files: Record<string, string | Uint8Array> = {
    'README.md': instructions(project, format, release),
    'package.json': packageJson(id, format, manifest.versions),
    'LICENSE.txt': ['better-drag', ...webRuntime(format)]
      .map((name) => `${name}\n${manifest.licenses[name]}`)
      .join('\n\n'),
  }
  if (format !== 'js') files['tsconfig.json'] = tsconfig(format)
  if (format === 'native') {
    const { data, license } = await nativeFonts(locale)
    files['LICENSE.txt'] += `\n\n${license}`
    files[`${nativeFontName(locale)}.ttf`] = data
    files['App.tsx'] = nativeSource(id, project.settings, project.title, locale)
  } else {
    const module = getDemo(id).module
    const style = styles[`../examples/${module}/style.css`]
    if (!style) throw new Error('Missing example styles')
    const [iife, renderer, { css, license }, demoCss] = await Promise.all([
      script(module),
      format === 'react' || format === 'vue' ? script(format) : undefined,
      webFonts(locale, module),
      style(),
    ])
    const ui = manifest.ui[locale]
    const page = {
      ...project,
      hint: hint(id, project.settings, (key) => ui[key] ?? key),
      reset: ui['lab.resetAll'] ?? 'Reset example',
    }
    files['LICENSE.txt'] += `\n\n${license}`
    files['index.html'] = html(page, release.version, format, {
      script: boot(project, iife, renderer),
      css: `${css}\n${demoCss}`,
    })
    files['src/fonts.css'] = css
    files['src/index.html'] = html(page, release.version, format)
    files['src/style.css'] = demoCss
    files['src/labels.json'] = JSON.stringify(project.labels, null, 2)
    files[`src/main.${extensions[format]}`] = main(project, format)
    files[format === 'js' ? 'src/demo.js' : 'src/demo.ts'] = format === 'js' ? assets.js : assets.ts
  }
  const entries = Object.fromEntries(
    Object.entries(files).map(([name, value]) => [
      name,
      typeof value === 'string' ? strToU8(value) : value,
    ]),
  )
  const zip = zipSync({ ...entries, [release.filename]: [bytes, { level: 0 }] }, { level: 6 })
  return new Blob([new Uint8Array(zip)], { type: 'application/zip' })
}
