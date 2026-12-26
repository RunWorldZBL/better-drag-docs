import { build, defineConfig } from 'vite'
import { iconStyles } from './tools/icons.ts'

// Share the app's preference parser and contrast calculations with the first
// paint. A classic inline script runs even if the main module is still in flight.
async function firstPaintScript() {
  const output = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'silent',
    build: {
      write: false,
      lib: { entry: 'src/app/first-paint.ts', formats: ['iife'], name: 'firstPaint' },
    },
  })
  const bundle = Array.isArray(output) ? output[0] : output
  if (!bundle || !('output' in bundle)) throw Error('Missing initial preferences bundle')
  return bundle.output[0].code
}

export default defineConfig({
  publicDir: false,
  resolve: { dedupe: ['react', 'react-dom'] },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-dev-runtime',
      'qrcode',
      'pinyin-pro',
      'fflate',
      'better-drag',
      'better-drag/async',
      'better-drag/web',
      'better-drag/gestures',
      'better-drag/dnd',
      'better-drag/devtools',
    ],
  },
  plugins: [
    {
      name: 'first-paint-preferences',
      async transformIndexHtml(html) {
        const code = await firstPaintScript()
        return html.replace('<!-- initial-preferences -->', () => `<script>${code}</script>`)
      },
    },
    {
      name: 'local-icon-font',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/remixicon/fonts/remixicon.css')) return
        return iconStyles(code, id)
      },
    },
  ],
  build: { target: 'es2022', license: { fileName: 'licenses/dependencies.txt' } },
})
