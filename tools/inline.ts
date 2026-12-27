import { build } from 'vite'

export async function inlineScript(entry: string, base = '/') {
  const output = await build({
    base,
    configFile: false,
    publicDir: false,
    logLevel: 'silent',
    build: {
      write: false,
      lib: { entry, formats: ['iife'], name: 'firstPaint' },
    },
  })
  const bundle = Array.isArray(output) ? output[0] : output
  if (!bundle || !('output' in bundle)) throw Error('Missing inline script')
  return bundle.output[0].code
}
