import type { Locale } from '../app/context.tsx'
import type { Module } from '../examples/catalog.ts'

// Loaded only by archive(). Reading CSS as text keeps data URLs intact for
// standalone file:// previews and avoids installing download fonts on the site.
const textFiles = import.meta.glob<string>('../../.artifacts/fonts/export/*.{css,txt}', {
  query: '?raw',
  import: 'default',
})
const nativeFiles = import.meta.glob<string>('../../.artifacts/fonts/export/*.ttf', {
  query: '?url&no-inline',
  import: 'default',
})
const root = '../../.artifacts/fonts/export/'

async function text(file: string) {
  const read = textFiles[root + file]
  if (!read) throw new Error(`Missing font resource: ${file}`)
  return read()
}

export async function webFonts(locale: Locale, module: Module) {
  const [css, license] = await Promise.all([
    text(`${locale}-${module}.css`),
    text(`${locale}-license.txt`),
  ])
  return { css, license }
}

export async function nativeFonts(locale: Locale) {
  const url = nativeFiles[`${root}${locale}-native.ttf`]
  if (!url) throw new Error('Missing native font')
  const [response, license] = await Promise.all([url().then(fetch), text(`${locale}-license.txt`)])
  if (!response.ok) throw new Error('Missing native font')
  const data = await response.arrayBuffer()
  if (new DataView(data).getUint32(0) !== 0x00010000) throw new Error('Invalid native font')
  return { data: new Uint8Array(data), license }
}
