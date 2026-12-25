import { useMemo } from 'react'
import { Copy } from './controls.tsx'

type Piece = { text: string; type: string; offset: number }
function tokenize(source: string): Piece[] {
  const pattern =
    /(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(?:new|const|let|export|default|true|false|import|from|type|interface|extends|class|number|boolean|string|unknown|void|async|await|return|function|if|else|for|null|undefined)\b|\b\d+\.?\d*\b|[a-zA-Z_$][\w$]*(?=\s*\()|[\s\S]/g
  const parts: Piece[] = []
  for (const m of source.matchAll(pattern)) {
    const token = m[0]
    const type =
      token.length < 2 && !/^\d/.test(token)
        ? ''
        : token.startsWith('/') || token.startsWith('<!--')
          ? 'comment'
          : /^['"`]/.test(token)
            ? 'string'
            : /^\d/.test(token)
              ? 'number'
              : /^(?:new|const|let|export|default|true|false|import|from|type|interface|extends|class|number|boolean|string|unknown|void|async|await|return|function|if|else|for|null|undefined)$/.test(
                    token,
                  )
                ? 'keyword'
                : 'function'
    const previous = parts.at(-1)
    if (previous?.type === type) previous.text += token
    else parts.push({ text: token, type, offset: m.index })
  }
  return parts
}
export function Code({
  source,
  language = 'ts',
  title,
}: {
  source: string
  language?: string
  title?: string
}) {
  const parts = useMemo(() => tokenize(source), [source])
  return (
    <div className="code-sample">
      <div>
        <span>{title ?? language.toUpperCase()}</span>
        <Copy value={source} compact />
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: code can scroll horizontally and must remain keyboard reachable. */}
      <pre tabIndex={0}>
        <code>
          {parts.map((part) => (
            <span className={part.type ? `token-${part.type}` : ''} key={part.offset}>
              {part.text}
            </span>
          ))}
        </code>
      </pre>
    </div>
  )
}
