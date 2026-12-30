// The one reading of what a story's paragraphs say and which style each takes.
import type { IdmlModel } from './model.ts'
import { ReportCollector } from './report.ts'
import { paragraphRanges, rangeAttributes, type StoryToken, storyTokens } from './story-tokens.ts'
import type { IdmlTextNode } from './types.ts'

const NO_STYLE = '$ID/[No paragraph style]'

/** A paragraph range: the id of its style, and the words of each paragraph in it. */
export interface StyledRange {
  style: string
  /** The ids of the character styles its runs take. */
  characterStyles: string[]
  paragraphs: string[]
}

function words(tokens: StoryToken[]): string {
  const text = tokens.map((token) => (token.kind === 'text' ? (token.text ?? '') : '')).join('')
  return text.replace(/\s+/g, ' ').trim()
}

// A break closes a paragraph, so the one that ends a range opens no other.
function paragraphsOf(tokens: StoryToken[]): string[] {
  const paragraphs: StoryToken[][] = [[]]
  for (const token of tokens) {
    if (token.kind === 'paragraph') paragraphs.push([])
    else paragraphs.at(-1)?.push(token)
  }
  if (paragraphs.length > 1 && paragraphs.at(-1)?.length === 0) paragraphs.pop()
  return paragraphs.map(words)
}

function styledRange(range: IdmlTextNode): StyledRange {
  // The story's own rendering reports what it leaves out, so this reading reports nothing.
  const tokens = storyTokens(range, new ReportCollector())
  return {
    style: rangeAttributes(range)['AppliedParagraphStyle'] ?? NO_STYLE,
    characterStyles: tokens.flatMap((token) => rangeAttributes(token.character)['AppliedCharacterStyle'] ?? []),
    paragraphs: paragraphsOf(tokens),
  }
}

export function styledRanges(node: IdmlTextNode | undefined): StyledRange[] {
  // Every range counts here, a table cell's and a nested one included.
  return node ? paragraphRanges(node, () => true).map(styledRange) : []
}

/** A style id as the name the file gives it, or the id where it gives none. */
export function paragraphStyleNamer(model: IdmlModel): (id: string) => string {
  const names = new Map((model.styles ?? []).filter((style) => style.kind === 'paragraph').map((style) => [style.id, style.name]))
  return (id) => names.get(id) ?? id
}

/** The words of the first paragraph in the named style that says anything. */
export function firstInStyle(paragraphs: { style: string; text: string }[], style: string): string | undefined {
  return paragraphs.find((paragraph) => paragraph.text && paragraph.style === style)?.text
}
