import { trials } from './cases.ts'

// This is a checklist of actions observed, not a judgement on the resulting positions.
export function probes(list: HTMLElement) {
  const pending = new Map<string, string>()
  for (const [id, trial] of Object.entries(trials)) {
    const add = (action: string, key = id) => pending.set(key, `${trial.label} · ${action}`)
    if (trial.transfer) add(trial.transfer === 'off' ? '手指越界后松开' : '手指越界后内容发生位移')
    if (trial.options.secondPointer)
      add(id === 'takeover' ? '拖动后加入第二指，完成变换' : '拖动后加入第二指')
    if (trial.options.cancelBehavior) {
      add('手指拖动中取消', id + '-dragging')
      add('松手后惯性中取消', id + '-inertia')
    }
  }
  function paint() {
    list.replaceChildren(
      ...Array.from(pending.values(), (label) => {
        const row = document.createElement('li')
        row.textContent = label
        return row
      }),
    )
  }
  paint()
  return {
    observed(id: string) {
      if (pending.delete(id)) paint()
    },
    text: () => Array.from(pending.values(), (label) => `- 待测 · ${label}`).join('\n'),
  }
}
