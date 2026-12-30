// A paragraph range read as the flat run of text, breaks and objects it holds.
import type { ReportCollector } from './report.ts'
import type { IdmlTextNode } from './types.ts'

const OMITTED = new Set(['Rectangle', 'Group', 'Polygon', 'Footnote', 'Note'])
const WRAPPERS = new Set(['HyperlinkTextSource', 'XMLElement', 'Change'])
// `HiddenText` holds the paragraph ranges of text that conditions hide, which is read like any other.
const STRUCTURE = new Set(['Story', 'ParagraphStyleRange', 'CharacterStyleRange', 'HiddenText'])

export interface StoryToken {
  /** `omitted` marks content the import leaves out, so its paragraph is not taken for an empty one. */
  kind: 'text' | 'paragraph' | 'variable' | 'processing-instruction' | 'anchored' | 'table' | 'omitted'
  text?: string
  character?: IdmlTextNode | undefined
  location: string
  variable?: string | undefined
  node?: IdmlTextNode
  /** The innermost paragraph range around the token. */
  range?: IdmlTextNode | undefined
}

const holdsParagraphs = (node: IdmlTextNode): boolean => node.name === 'Story' || node.name === 'XMLElement'

/**
 * A story's paragraph ranges in reading order. By default those the story's text is made of;
 * `descends` widens the walk to say which other nodes are read into.
 */
export function paragraphRanges(node: IdmlTextNode, descends = holdsParagraphs): IdmlTextNode[] {
  const own = node.name === 'ParagraphStyleRange' ? [node] : []
  return descends(node) ? [...own, ...node.children.flatMap((child) => paragraphRanges(child, descends))] : own
}

export const showsNothing = (tokens: StoryToken[]): boolean => tokens.every((token) => token.kind === 'text' && !token.text)

export function rangeAttributes(node: IdmlTextNode | undefined): Record<string, string> {
  if (!node) return {}
  const result = { ...node.attributes }
  const holder = node.children.find((child) => child.name === 'Properties')
  for (const child of holder?.children ?? []) if (child.text) result[child.name] = child.text.trim()
  return result
}

function deletedChange(node: IdmlTextNode): boolean {
  return node.name === 'Change' && node.attributes['ChangeType'] !== undefined && !node.attributes['ChangeType'].includes('Inserted')
}

function leafToken(node: IdmlTextNode, character: IdmlTextNode | undefined): StoryToken | undefined {
  const { location } = node
  if (node.name === '#text') return { kind: 'text', text: node.text ?? '', character, location }
  if (node.name === 'Br') return { kind: 'paragraph', character, location }
  if (node.name === '#processing-instruction') return { kind: 'processing-instruction', text: node.text ?? '', character, location }
  if (node.name === 'Table') return { kind: 'table', node, character, location }
  if (node.name === 'TextVariableInstance')
    return { kind: 'variable', variable: node.attributes['AssociatedTextVariable'], character, location }
  if (node.name === 'TextFrame') return { kind: 'anchored', character, location }
  return undefined
}

// What an element leaves behind when it is not read as a token, and whether its children are read.
function reportElement(node: IdmlTextNode, report: ReportCollector): { omitted: boolean; descend: boolean } {
  const left = OMITTED.has(node.name)
  const dropped = left || deletedChange(node)
  if (dropped || !STRUCTURE.has(node.name)) report.add(report.unsupportedElements, node.name, node.location)
  return { omitted: left || (!dropped && !STRUCTURE.has(node.name) && !WRAPPERS.has(node.name)), descend: !dropped }
}

export function storyTokens(root: IdmlTextNode, report: ReportCollector): StoryToken[] {
  const result: StoryToken[] = []
  const walk = (node: IdmlTextNode, character?: IdmlTextNode, range?: IdmlTextNode) => {
    if (node.name === 'Content') {
      if (node.children.length === 0) result.push({ kind: 'text', text: node.text ?? '', character, location: node.location, range })
      else for (const child of node.children) walk(child, character, range)
      return
    }
    const leaf = leafToken(node, character)
    if (leaf) result.push({ ...leaf, range })
    if (leaf || node.name === 'Properties') return
    const { omitted, descend } = reportElement(node, report)
    if (omitted) result.push({ kind: 'omitted', location: node.location })
    const nextCharacter = node.name === 'CharacterStyleRange' ? node : character
    const nextRange = node.name === 'ParagraphStyleRange' ? node : range
    if (descend) for (const child of node.children) walk(child, nextCharacter, nextRange)
  }
  walk(root)
  return result
}
