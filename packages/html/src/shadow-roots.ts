import { Parser } from 'htmlparser2'

interface Span {
  start: number
  end: number
}

/** The first `shadowrootmode` attribute of each template start tag, where it asks for a closed root. */
function closedRootModes(html: string): Span[] {
  const found: Span[] = []
  let template = false
  const parser: Parser = new Parser({
    onopentagname(name) {
      template = name === 'template'
    },
    onattribute(name, value) {
      if (!template || name !== 'shadowrootmode') return
      template = false
      if (value.toLowerCase() === 'closed') found.push({ start: parser.startIndex, end: parser.endIndex })
    },
  })
  parser.end(html)
  return found
}

/** Opens every closed declarative shadow root, leaving the rest of the markup as written. */
export function openShadowRoots(html: string): string {
  let opened = ''
  let from = 0
  for (const { start, end } of closedRootModes(html)) {
    opened += html.slice(from, start) + html.slice(start, end).replace(/(=\s*)(["']?)[^"']*\2$/, '$1$2open$2')
    from = end
  }
  return opened + html.slice(from)
}
