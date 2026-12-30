// A story as its sequence of paragraphs and tables.
import type { ReportCollector } from './report.ts'
import { type StoryToken, showsNothing, storyTokens } from './story-tokens.ts'
import type { IdmlTextNode } from './types.ts'

export interface ParagraphBlock {
  kind: 'paragraph'
  range: IdmlTextNode
  tokens: StoryToken[]
  /** The break that closes the paragraph, where the range states one. */
  end?: StoryToken | undefined
  /** Whether the paragraph holds something its tokens do not show: a table or an omitted object. */
  holdsItem: boolean
}

export interface TableBlock {
  kind: 'table'
  node: IdmlTextNode
  location: string
  /** The paragraph range and run the table sits in. */
  range: IdmlTextNode
  character?: IdmlTextNode | undefined
}

export type StoryBlock = ParagraphBlock | TableBlock

function paragraphRanges(node: IdmlTextNode): IdmlTextNode[] {
  if (node.name === 'ParagraphStyleRange') return [node]
  return node.name === 'Story' || node.name === 'XMLElement' ? node.children.flatMap(paragraphRanges) : []
}

function rangeBlocks(range: IdmlTextNode, report: ReportCollector): StoryBlock[] {
  const output: StoryBlock[] = []
  const all = storyTokens(range, report)
  let current: StoryToken[] = []
  let holdsItem = false
  let wroteTable = false
  const flush = (end?: StoryToken) => {
    // The paragraph takes the range that closes it, which hidden text nests inside another.
    const own = (end ?? current.at(-1))?.range ?? range
    output.push({ kind: 'paragraph', range: own, tokens: current, end, holdsItem })
    current = []
    holdsItem = false
  }
  for (const token of all) {
    if (token.kind === 'paragraph') flush(token)
    else if (token.kind === 'omitted') holdsItem = true
    else if (token.kind === 'table' && token.node) {
      if (!showsNothing(current)) flush()
      current = []
      output.push({ kind: 'table', node: token.node, location: token.location, range: token.range ?? range, character: token.character })
      // The break that follows closes the table's own paragraph.
      holdsItem = true
      wroteTable = true
    } else current.push(token)
  }
  const shown = all.filter((token) => token.kind !== 'omitted')
  if (!showsNothing(current) || (!wroteTable && (shown.length === 0 || shown.at(-1)?.kind !== 'paragraph'))) flush()
  return output
}

export function storyBlocks(root: IdmlTextNode, report: ReportCollector): StoryBlock[] {
  return paragraphRanges(root).flatMap((range) => rangeBlocks(range, report))
}
