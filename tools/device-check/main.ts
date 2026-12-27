import { type DragEvent, drag } from 'better-drag'
import { trials } from './cases.ts'
import { panel } from './handoff.ts'
import { manual } from './manual.ts'
import { probes } from './probes.ts'
import { sample } from './sample.ts'
import { transform } from './transform.ts'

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
byId<HTMLAnchorElement>('snap').href = site + 'snap/?grid=40'
const notes = manual(byId('checks'))
const required = probes(byId('probes'))
let syntheticEvents = 0
const records: {
  title: string
  summary: string
  feedback: string
  clicks: number
  pair?: string
}[] = []
let latest: (typeof records)[number] | undefined
function detail(record: (typeof records)[number]) {
  return [`${record.summary} · 点击 ${record.clicks}`, record.pair].filter(Boolean).join('\n')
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
let dispose: (() => void) | undefined
function mount() {
  dispose?.()
  latest = undefined
  render()
  const key = task.value
  const trial = trials[key]
  if (!trial) throw Error('Unknown trial')
  byId('help').textContent = trial.help
  byId<HTMLAnchorElement>('demo').href = site + trial.path
  let current: ReturnType<typeof sample> | undefined
  let initial: Pick<PointerEvent, 'pressure' | 'pointerType' | 'isTrusted'> | undefined
  const target = byId('target')
  const empty = byId<HTMLInputElement>('empty')
  empty.checked = false
  target.hidden = byId('interrupt').hidden = !trial.transfer
  const nested = trial.transfer ? panel(target, trial.transfer) : undefined
  let startedAt = -1
  let afterDrag: number | undefined
  let owner: (typeof records)[number] | undefined
  handle.classList.toggle('wide', !!trial.options.secondPointer)
  const pair =
    trial.options.secondPointer === 'takeover'
      ? transform(handle, (summary, completed) => {
          if (!owner) return
          owner.pair = summary
          if (completed && afterDrag === syntheticEvents) required.observed(key)
          if (owner === latest) render()
          owner = undefined
        })
      : undefined
  const controller = drag(handle, {
    ...pair?.options,
    bounds: 'parent',
    ...trial.options,
    ...nested?.options,
    mapInput(input, event) {
      if (event.type === 'pointerdown') {
        current?.additional(input, controller.phase)
        initial = {
          isTrusted: event.isTrusted,
          pressure: event.pressure,
          pointerType: event.pointerType,
        }
      } else current?.observe(input, event)
      return input
    },
  })
  dispose = () => {
    controller.destroy()
    nested?.destroy()
    pair?.destroy()
  }
  controller.on('*', (e: DragEvent) => {
    if (e.type === 'down') {
      startedAt = initial?.isTrusted ? syntheticEvents : -1
      current = sample(e, e.pointerType === 'keyboard' ? undefined : initial)
    }
    if (!current) return
    if (e.type === 'dragStart' || e.type === 'inertiaStart') current.activate(e.type)
    if (e.type === 'dragMove' && e.pointerType === 'keyboard') current.observe(e.input)
    if (e.type === 'dragMove' && nested && empty.checked && e.remaining.y < 0) {
      empty.checked = false
      controller.cancel('')
      return
    }
    if (e.type === 'release') current.release(e)
    if (e.type !== 'settled' && e.type !== 'cancel' && e.type !== 'tap') return
    latest = { title: trial.label, summary: current.finish(e), feedback: '未评价', clicks: 0 }
    const second = current.addedWhileDragging()
    const touch = e.pointerType === 'touch' && startedAt === syntheticEvents
    if (touch) {
      if (
        second &&
        ((key === 'ignore' && e.type === 'settled') ||
          (key === 'cancel' && e.reason === 'second-pointer'))
      )
        required.observed(key)
      if (
        trial.options.cancelBehavior &&
        e.type === 'cancel' &&
        ['blur', 'hidden', 'pagehide', 'pointercancel', 'lostcapture', 'escape'].includes(
          e.reason ?? '',
        )
      ) {
        required.observed(key + '-' + current.phase())
      }
    }
    current = undefined
    if (pair && e.type === 'cancel' && e.reason === 'takeover') {
      // A keyboard gesture can finish while the same two touches still own the transform.
      afterDrag = second ? startedAt : undefined
      owner = latest
      owner.pair = '双指操作尚未结束'
    }
    records.push(latest)
    if (nested) {
      const record = latest
      nested.finish((summary, observed) => {
        record.summary += '\n' + summary
        if (touch && e.type === 'settled' && observed) required.observed(key)
        if (record === latest) render()
      })
    } else render()
  })
}
handle.onclick = (e) => {
  if (latest && e.isTrusted && e.detail > 0) {
    latest.clicks++
    render()
  }
}
// Browser automation can dispatch trusted events. An observed untrusted event is only a
// one-way signal, and no event contents or identifiers are retained for this audit.
const provenance = byId('provenance')
const synthetic = () => {
  if (++syntheticEvents > 1) return
  provenance.textContent = '本轮检测到合成事件。自动化也能生成可信事件，不能据此判定真机。'
}
for (const type of [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'lostpointercapture',
  'click',
  'keydown',
  'keyup',
  'wheel',
  'blur',
  'pagehide',
  'visibilitychange',
]) {
  window.addEventListener(
    type,
    (event) => {
      if (!event.isTrusted) synthetic()
    },
    { capture: true, passive: true },
  )
}
// Hardware provenance cannot be inferred from WheelEvent.
let turns = 0,
  modified = 0
byId('stage').addEventListener(
  'wheel',
  (event) => {
    turns++
    if (event.ctrlKey) modified++
    byId('wheel').textContent = `Q5 · Wheel ${turns} 次 · 含 Ctrl ${modified} 次（本轮测试区累计）`
  },
  { passive: true },
)
byId('reset').onclick = mount
task.onchange = mount
mount()
byId('save').onclick = () => {
  const lines = [
    `# Better Drag · ${version}`,
    byId('pin').textContent,
    '自动记录不代表人工验收。无记录的项目待测。',
    provenance.textContent,
  ]
  lines.push('## 人工核对', notes())
  if (turns) lines.push(byId('wheel').textContent)
  if (required.text()) lines.push('## 专项待测', required.text())
  const sampled = new Set(records.map((record) => record.title))
  const pending = Object.values(trials).filter((trial) => !sampled.has(trial.label))
  if (pending.length)
    lines.push('## 未记录操作', pending.map((trial) => `- 待测 · ${trial.label}`).join('\n'))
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
