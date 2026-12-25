import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const subsetFont = createRequire(import.meta.url)('subset-font') as (
  input: Buffer,
  characters: string,
  options: { targetFormat: 'woff2'; preserveNameIds: number[] },
) => Promise<Buffer>

/** Keep literal names co-located with components, including conditional icons and the demo catalog. */
export async function iconStyles(css: string, file: string) {
  const source = globSync(['src/**/*.tsx', 'src/**/*.ts'])
    .sort()
    .map((path) => readFileSync(path, 'utf8'))
    .join('\n')
  const names = new Set(Array.from(source.matchAll(/['"]([a-z0-9-]+)['"]/g), (m) => m[1]))
  const used = new Map<string, string>()
  const styles = css.replace(
    /^\.ri-([\w-]+):before[^\n]*\bcontent:\s*"\\([a-f0-9]+)"[^\n]*/gm,
    (rule, name, hex) => {
      if (!names.has(name)) return ''
      used.set(name, String.fromCodePoint(Number.parseInt(hex, 16)))
      return rule
    },
  )
  for (const [, name] of source.matchAll(/<Icon\s+name="([\w-]+)"/g))
    assert.ok(name && used.has(name), `Missing icon: ${name}`)
  assert.ok(used.size > 0, 'No icon rules found')
  const font = await subsetFont(
    readFileSync(join(dirname(file), 'remixicon.ttf')),
    [...used.values()].join(''),
    {
      targetFormat: 'woff2',
      preserveNameIds: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    },
  )
  const url = `data:font/woff2;base64,${font.toString('base64')}`
  return styles.replace(
    /src:[\s\S]*?font-display:/,
    `src: url("${url}") format("woff2");\n  font-display:`,
  )
}
