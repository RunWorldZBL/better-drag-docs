import { type DragController, type DragEvent, drag } from 'better-drag'
import { trials } from './cases.ts'
import { sample } from './sample.ts'

declare const __PIN__: { version: string; revision: string; sha256: string }
const { version, revision, sha256 } = __PIN__
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const task = byId<HTMLSelectElement>('task')
const feel = byId<HTMLSelectElement>('feel')
const handle = byId('handle')
byId('version').textContent = `${version} · ${revision.slice(0, 8)} · 版本详情`
byId('pin').textContent = `库提交 ${revision}\nSHA-256 ${sha256}`
for (const [key, trial] of Object.entries(trials)) task.add(new Option(trial.label, key))
const host = location.protocol === 'file:' ? '127.0.0.1' : location.hostname
const site = `http://${host}:4173/v/${version}/zh-CN/lab/`
const records: { title: string; summary: string; feedback: string; clicks: number }[] = []
let latest: (typeof records)[number] | undefined
function detail(record: (typeof records)[number]) {
  return `${record.summary} · 点击 ${record.clicks}`
}
function render() {
  byId('result').textContent = latest ? detail(latest) : '待测'
  feel.disabled = !latest
  feel.value = latest?.feedback ?? '未评价'
  byId('total').textContent = `本轮已记录 ${records.length} 次`
}
feel.onchange = () => {
  if (latest) latest.feedback = feel.value
}
let controller: DragController | undefined
function mount() {
  controller?.destroy()
  latest = undefined
  render()
  const trial = trials[task.value]
  if (!trial) throw Error('Unknown trial')
  byId('help').textContent = trial.help
  byId<HTMLAnchorElement>('demo').href = site + trial.path
  let current: ReturnType<typeof sample> | undefined
  let initial: Pick<PointerEvent, 'pressure' | 'pointerType'> | undefined
  controller = drag(handle, {
    bounds: 'parent',
    ...trial.options,
    mapInput(input, event) {
      if (event.type === 'pointerdown')
        initial = { pressure: event.pressure, pointerType: event.pointerType }
      else current?.observe(input, event)
      return input
    },
  })
  controller.on('*', (e: DragEvent) => {
    if (e.type === 'down') current = sample(e, e.pointerType === 'keyboard' ? undefined : initial)
    if (!current) return
    if (e.type === 'dragMove' && e.pointerType === 'keyboard') current.observe(e.input)
    if (e.type === 'release') current.release(e)
    if (e.type !== 'settled' && e.type !== 'cancel' && e.type !== 'tap') return
    latest = { title: trial.label, summary: current.finish(e), feedback: '未评价', clicks: 0 }
    current = undefined
    records.push(latest)
    render()
  })
}
handle.onclick = (e) => {
  if (latest && e.detail > 0) {
    latest.clicks++
    render()
  }
}
byId('reset').onclick = mount
task.onchange = mount
mount()
byId('save').onclick = () => {
  const lines = [
    `# Better Drag · ${version}`,
    byId('pin').textContent,
    '自动记录不代表人工验收。无记录的项目待测。',
  ]
  for (const [index, record] of records.entries())
    lines.push(`## ${index + 1} · ${record.title}`, detail(record), `人工 · ${record.feedback}`)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([lines.join('\n\n')], { type: 'text/markdown;charset=utf-8' }),
  )
  link.download = `better-drag-${version}.md`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
