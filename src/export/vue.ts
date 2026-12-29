// Compile this same TypeScript helper into the offline snapshot and include it
// in the editable source. The site itself never needs the Vue runtime.
export const vueImport = "import { createApp, h, onBeforeUnmount, onMounted, ref } from 'vue'"
export const vueRender = `function render(container: HTMLElement, start: (host: HTMLElement) => () => void) {
  const app = createApp({
    setup() {
      const host = ref<HTMLDivElement | null>(null)
      let dispose: (() => void) | undefined
      onMounted(() => {
        dispose = start(host.value!)
      })
      onBeforeUnmount(() => dispose?.())
      return () => h('div', { ref: host })
    },
  })
  app.mount(container)
  return () => app.unmount()
}`
