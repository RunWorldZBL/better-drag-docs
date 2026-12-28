import { sortable } from 'better-drag/dnd'

export function board(source: HTMLElement, destination: HTMLElement) {
  const lists = [source, destination].map((list) =>
    sortable(list, {
      group: 'tasks',
      touchHandle: '.grip',
      selected: (item) => Boolean(item.querySelector('input:checked')),
      accept: ({ from, to, items }) =>
        from === to || to !== destination || to.childElementCount + items.length <= 4,
    }),
  )
  return () => {
    for (const list of lists) list.destroy()
  }
}
