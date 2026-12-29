// Compile this same TypeScript helper into the offline snapshot and include it
// in the editable source. The site itself never needs the Vue runtime.
export const vueImport = `import { createApp, h, ref } from 'vue'
import { useDragEffect } from 'better-drag/vue'`
export const vueRender = `function render(container: HTMLElement, start: (host: HTMLElement) => () => void) {
  const app = createApp({
    setup() {
      const host = ref<HTMLDivElement | null>(null)
      useDragEffect(host, start)
      return () => h('div', { ref: host })
    },
  })
  app.mount(container)
  return () => app.unmount()
}`
