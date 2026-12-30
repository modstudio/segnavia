// The paragraph a chapter's title is read from, taken out of the text an opener prints its heading over.
import serialize from 'dom-serializer'
import { type AnyNode, type Document, type Element, isTag, isText } from 'domhandler'
import { parseDocument } from 'htmlparser2'
import type { IdmlModel } from './model.ts'
import { paragraphStyleNamer } from './paragraph-text.ts'
import type { StoryHtmlResult } from './stories.ts'
import type { IdmlPage } from './types.ts'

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

/** Says, for a story that may give up its title, which paragraph styles are the title's. */
export function titleMarks(
  model: IdmlModel,
  plan: { flows: ReadonlyMap<IdmlPage, string>; claimed: ReadonlySet<string> } | undefined,
  { pages, titleStyle }: { pages: ReadonlySet<string>; titleStyle: string | undefined },
): (story: string) => ((style: string | undefined) => boolean) | undefined {
  const stories = new Set<string>()
  for (const [page, flow] of plan?.flows ?? []) {
    if (!pages.has(page.name)) continue
    stories.add(flow)
    for (const frame of page.bodyFrames ?? []) if (plan?.claimed.has(frame.story)) stories.add(frame.story)
  }
  const styleName = paragraphStyleNamer(model)
  const titles = (style: string | undefined) => style !== undefined && styleName(style) === titleStyle
  return (story) => (titleStyle !== undefined && stories.has(story) ? titles : undefined)
}

/**
 * A mapped story as everything reads it, without marks, beside the marked markup
 * that only the taking of a title reads.
 */
export function bothForms(mapped: StoryHtmlResult): { mapped: StoryHtmlResult; marked: string } {
  return { mapped: { ...mapped, html: unmarked(mapped.html) }, marked: mapped.html }
}

function unmarked(html: string): string {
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
