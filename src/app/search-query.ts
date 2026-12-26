import type { Page } from './context.tsx'
export type SearchItem = {
  page: Page
  id: string
  anchor: string
  label: string
  detail: string
  content: string
  aliases: string
}
export function itemKey(item: SearchItem) {
  return `${item.page}/${item.id}`
}
export const normalize = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
export function findEntries(index: SearchItem[], raw: string) {
  const search = normalize(raw)
  if (!search) return []
  const terms = search.split(/\s+/)
  const list: { item: SearchItem; weight: number }[] = []
  for (const item of index) {
    if (!terms.every((term) => item.content.includes(term))) continue
    const label = normalize(item.label)
    const score =
      label === search
        ? 0
        : label.startsWith(search)
          ? 1
          : label.split('.').at(-1) === search
            ? 2
            : label.includes(search)
              ? 3
              : item.aliases.includes(search)
                ? 4
                : item.content.startsWith(search)
                  ? 5
                  : 6
    list.push({ item, weight: score })
  }
  return list.sort((a, b) => a.weight - b.weight).map((x) => x.item)
}
