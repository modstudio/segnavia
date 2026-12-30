// The paragraph a chapter's title is read from, taken out of the text an opener prints its heading over.
import serialize from 'dom-serializer'
import { type AnyNode, type Document, type Element, isTag, isText } from 'domhandler'
import { parseDocument } from 'htmlparser2'

/** Set on each paragraph of the title style while a story that may open a chapter is mapped. */
export const TITLE_MARK = 'data-idml-title'

const PLAIN = new Set(['p', 'br', 'ol', 'li'])

function marked(nodes: AnyNode[]): Element[] {
  return nodes.filter(isTag).flatMap((node) => [...(TITLE_MARK in node.attribs ? [node] : []), ...marked(node.children)])
}

const says = (node: AnyNode): boolean => (isText(node) ? Boolean(node.data.trim()) : isTag(node) && node.children.some(says))

function remove(element: Element): void {
  const siblings = element.parent?.children
  if (siblings) siblings.splice(siblings.indexOf(element), 1)
}

const written = (document: Document) => serialize(document.children, { xmlMode: false, encodeEntities: 'utf8' })

const blank = (nodes: AnyNode[]): boolean =>
  nodes.every((node) => (isText(node) ? !node.data.trim() : isTag(node) && PLAIN.has(node.name) && blank(node.children)))

/** The markup without its marks. */
export function unmarked(html: string): string {
  if (!html.includes(TITLE_MARK)) return html
  const document = parseDocument(html)
  for (const element of marked(document.children))
    element.attribs = Object.fromEntries(Object.entries(element.attribs).filter(([name]) => name !== TITLE_MARK))
  return written(document)
}

// One piece without its first marked paragraph that says anything, where it has one.
function takenFrom(html: string): string | undefined {
  if (!html.includes(TITLE_MARK)) return undefined
  const document = parseDocument(html)
  const title = marked(document.children).find(says)
  if (!title) return undefined
  const list = title.parent
  remove(title)
  if (list && isTag(list) && list.name === 'ol' && blank(list.children)) remove(list)
  return blank(document.children) ? '' : unmarked(written(document))
}

/**
 * The pieces, in reading order, without the first marked paragraph that says anything,
 * a piece left with nothing to show emptied. Undefined where no piece has one.
 */
export function withoutTitle(pieces: readonly string[]): string[] | undefined {
  const left = pieces.map(unmarked)
  for (const [index, html] of pieces.entries()) {
    const taken = takenFrom(html)
    if (taken === undefined) continue
    left[index] = taken
    return left
  }
  return undefined
}
