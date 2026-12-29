import type { WebFormat } from './options.ts'
import { extensions, type Project } from './project.ts'

const frame = `:root { --paper: #faf9f5; --panel: #fff; --ink: #1a1c25; --muted: #555866; --line: #dcddd7; --accent: #3858fa; --tint: #eef0ff; }
* { box-sizing: border-box; }
body { margin: 0; color: var(--ink); background: var(--paper); font: 500 16px/1.5 var(--body); }
button, input, select { font: inherit; color: inherit; }
main { max-width: 900px; margin: auto; padding: clamp(18px, 8vh, 94px) clamp(10px, 4vw, 36px); }
header, footer { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
header > strong, h1 { font-family: var(--display); }
header > strong { font-size: 18px; letter-spacing: -.6px; }
header > strong::before { content: ""; display: inline-block; width: 14px; height: 14px; margin-right: 9px; border-radius: 4px; background: var(--accent); transform: rotate(-16deg); }
h1 { font-size: clamp(26px, 5vw, 46px); line-height: 1.1; margin: 32px 0 12px; letter-spacing: -.03em; }
#reset { border: 1px solid var(--line); background: var(--panel); padding: 8px 14px; border-radius: 10px; cursor: pointer; font-size: 14px; }
#reset:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
main > p { margin: 0 0 28px; color: var(--muted); }
footer { font: 13px var(--mono); color: var(--muted); margin-top: 16px; }
`

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}
export function html(
  project: Project & { hint: string; reset: string },
  version: string,
  format: WebFormat,
  snapshot?: { script: string; css: string },
) {
  const { locale, title, hint, reset, id } = project
  const css = snapshot
    ? `<style>${snapshot.css}</style>`
    : '<link rel="stylesheet" href="./fonts.css">\n  <link rel="stylesheet" href="./style.css">'
  const entry = snapshot
    ? `<script>\n${snapshot.script.replace(/<\/script/gi, '<\\/script')}\n</script>`
    : `<script type="module" src="./main.${extensions[format]}"></script>`
  return `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} · Better Drag</title>
  <style>${frame}</style>
  ${css}
</head>
<body>
  <main>
    <header><strong>Better Drag</strong><button id="reset" type="button">${escapeHtml(reset)}</button></header>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(hint)}</p>
    <div id="app"></div>
    <footer><span>${id} · v${version}</span><output id="status" aria-live="off"></output></footer>
  </main>
  ${entry}
</body>
</html>
`
}

export function boot(project: Project, iife: string, renderer?: string) {
  const render = renderer
    ? 'BetterDragRenderer.render(document.getElementById("app"), start)'
    : 'start(document.getElementById("app"))'
  return `${iife}
;${renderer ?? ''}
;(() => {
  const labels = ${JSON.stringify(project.labels)}
  const settings = ${JSON.stringify(project.settings)}
  const status = document.getElementById('status')
  const start = root => BetterDragExample.mount(root, '${project.id}', settings, {
    t: key => labels[key] ?? key,
    emit(type) { if (status.textContent !== type) status.textContent = type }
  })
  const dispose = ${render}
  window.addEventListener('pagehide', event => { if (!event.persisted) dispose() })
  document.getElementById('reset').addEventListener('click', () => location.reload())
})()`
}
