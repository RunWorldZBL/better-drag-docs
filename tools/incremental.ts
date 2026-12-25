type Article = { title: string; sections: Array<{ text: string[]; code?: string }> }
type SymbolItem = { name: string; members: Array<{ name: string }> }
type Note = { text: string[]; example: string }

export function articleInput(
  id: string,
  articles: Record<string, Article>,
  snippets: Record<string, unknown>,
) {
  const doc = articles[id]
  if (!doc) throw new Error(`Unknown article ${id}`)
  const topics = Object.keys(articles)
  const i = topics.indexOf(id)
  const title = (n: number) => articles[topics[n] ?? '']?.title
  return {
    doc,
    topics,
    neighbors: [title(i - 1), title(i + 1)],
    snippets: doc.sections.flatMap((section) => (section.code ? [snippets[section.code]] : [])),
  }
}

export function referenceInput(item: SymbolItem, notes: Record<string, Note>, language: number) {
  const keys = [item.name, ...item.members.map((field) => `${item.name}.${field.name}`)]
  return {
    item,
    notes: keys.map((key) => {
      const note = notes[key]
      if (!note) throw new Error(`Missing API note ${key}`)
      return { ...note, text: note.text[language] }
    }),
  }
}
