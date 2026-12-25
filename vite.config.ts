import { defineConfig } from 'vite'
import { iconStyles } from './tools/icons.ts'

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
