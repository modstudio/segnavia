// Applies the block recognizers to a story and reports what each one found.
import { type EmptyParagraphPlan, planEmptyParagraphs, type SpacedBlock } from './empty-paragraphs.ts'
import { enabled } from './paragraph-box.ts'
import type { ReportCollector } from './report.ts'
import type { ParagraphBlock, StoryBlock } from './story-blocks.ts'
import { rangeAttributes, type StoryToken, showsNothing } from './story-tokens.ts'
import type { StyleMapper } from './styles.ts'
import { tabPatterns } from './tab-patterns.ts'
import { type TypedNumberSystem, typedNumber, typedNumberRuns } from './typed-numbers.ts'
import type { IdmlTextNode } from './types.ts'

export const LIST_CLASS = 'idml-list'

// The marker repeats the typed form: the number and a space, with no period.
const marker = (system: TypedNumberSystem, counter: string) => `.${LIST_CLASS}-${system}>li::marker{content:${counter} " "}`

export const LIST_CSS = [
  `.${LIST_CLASS}{margin:0;padding:0;list-style-position:inside}`,
  marker('decimal', 'counter(list-item)'),
  marker('hebrew', 'counter(list-item,hebrew)'),
].join('')

export interface PlannedList {
  kind: 'list'
  system: TypedNumberSystem
  items: ParagraphBlock[]
}
export type PlannedBlock = StoryBlock | PlannedList

export interface WorkaroundContext {
  styles: StyleMapper
  report: ReportCollector
  /** Whether the story's paragraphs may become list items; inline paragraphs cannot. */
  lists: boolean
}

function resolvedValues(block: ParagraphBlock, styles: StyleMapper): Record<string, string> {
  const paragraph = rangeAttributes(block.range)
  const character = rangeAttributes(block.end?.character ?? block.tokens[0]?.character)
  const characterStyle = character['AppliedCharacterStyle']
  return {
    ...styles.flattened(paragraph['AppliedParagraphStyle'], 'paragraph'),
    ...paragraph,
    ...(characterStyle && !characterStyle.includes('[No character style]') ? styles.flattened(characterStyle, 'character') : {}),
    ...character,
  }
}

const points = (value: string | undefined, fallback: number) => {
  const read = Number(value ?? fallback)
  return Number.isFinite(read) ? read : fallback
}

// InDesign's own defaults: 12 point type on automatic leading of 120 percent.
function height(values: Record<string, string>): number {
  const automatic = (points(values['PointSize'], 12) * points(values['AutoLeading'], 120)) / 100
  return points(values['SpaceBefore'], 0) + points(values['Leading'], automatic) + points(values['SpaceAfter'], 0)
}

const BOX_SETTINGS = ['ParagraphShadingOn', 'ParagraphBorderOn', 'RuleAbove', 'RuleBelow']

function doesMore(block: ParagraphBlock, values: Record<string, string>): boolean {
  const breaks = [values['StartParagraph'], rangeAttributes(block.end?.character)['ParagraphBreakType']]
  // A conditional paragraph's space goes with it when an edition leaves it out.
  if (values['AppliedConditions']) return true
  return breaks.some((value) => value !== undefined && value !== 'Anywhere') || BOX_SETTINGS.some((name) => enabled(values[name]))
}

const isEmpty = (block: ParagraphBlock) => !block.holdsItem && showsNothing(block.tokens)

function spaced(block: StoryBlock, styles: StyleMapper): SpacedBlock {
  if (block.kind === 'table') return { kind: 'table' }
  if (!isEmpty(block)) return { kind: 'content' }
  const values = resolvedValues(block, styles)
  return { kind: 'empty', height: height(values), fixed: doesMore(block, values) }
}

const locationOf = (block: StoryBlock): string =>
  block.kind === 'table' ? block.location : (block.tokens[0]?.location ?? block.end?.location ?? block.range.location)

// The margin a paragraph's space after renders as, which shading offsets reduce.
function endMargin(values: Record<string, string>): number {
  const offset = enabled(values['ParagraphShadingOn']) ? points(values['ParagraphShadingBottomOffset'], 0) : 0
  return points(values['SpaceAfter'], 0) - offset
}

/**
 * The spacing to write on paragraphs, by block index. Adjacent margins collapse to the larger, so the
 * space before holds the whole gap: the space after above it, the dropped paragraphs and its own.
 */
function movedSpacing(blocks: StoryBlock[], plan: EmptyParagraphPlan, styles: StyleMapper): Map<number, Record<string, string>> {
  const spacing = new Map<number, Record<string, string>>()
  const set = (index: number, name: string, value: number) => {
    spacing.set(index, { ...spacing.get(index), [name]: String(Math.round(value * 1000) / 1000) })
  }
  for (const [index, { height: moved, after }] of plan.moved) {
    const block = blocks[index]
    if (block?.kind !== 'paragraph') continue
    const previous = after === undefined ? undefined : blocks[after]
    const above = previous?.kind === 'paragraph' ? resolvedValues(previous, styles) : undefined
    const own = points(resolvedValues(block, styles)['SpaceBefore'], 0)
    set(index, 'SpaceBefore', own + moved + Math.max(0, above ? endMargin(above) : 0))
    // Unstated, the browser's own paragraph margin would apply where the file has none.
    if (after !== undefined && above && above['SpaceAfter'] === undefined) set(after, 'SpaceAfter', 0)
  }
  return spacing
}

// `<Properties>` outranks attributes when a range is read, so a written setting replaces both.
function withSettings(range: IdmlTextNode, written: Record<string, string>): IdmlTextNode {
  const children = range.children.map((child) =>
    child.name === 'Properties' ? { ...child, children: child.children.filter((setting) => !(setting.name in written)) } : child,
  )
  return { ...range, attributes: { ...range.attributes, ...written }, children }
}

function withoutEmpty(blocks: StoryBlock[], { styles, report }: WorkaroundContext): StoryBlock[] {
  const plan = planEmptyParagraphs(blocks.map((block) => spaced(block, styles)))
  const spacing = movedSpacing(blocks, plan, styles)
  return blocks.flatMap((block, index) => {
    if (plan.dropped.has(index)) {
      report.workaround('emptyParagraph', 'spaceBefore', locationOf(block))
      return []
    }
    if (plan.kept.includes(index)) report.workaround('emptyParagraph', 'unmodeled', locationOf(block))
    const written = spacing.get(index)
    if (!written || block.kind === 'table') return [block]
    // The moved space is formatting local to this paragraph.
    return [{ ...block, range: withSettings(block.range, written) }]
  })
}

/** The text a paragraph opens with, before anything that is not text. */
function leadingText(tokens: StoryToken[]): string {
  const end = tokens.findIndex((token) => token.kind !== 'text')
  return tokens
    .slice(0, end < 0 ? tokens.length : end)
    .map((token) => token.text ?? '')
    .join('')
}

function withoutPrefix(tokens: StoryToken[], length: number): StoryToken[] {
  let left = length
  return tokens.flatMap((token) => {
    if (left === 0 || token.kind !== 'text') return [token]
    const text = token.text ?? ''
    const taken = Math.min(left, text.length)
    left -= taken
    return taken < text.length ? [{ ...token, text: text.slice(taken) }] : []
  })
}

function withLists(blocks: StoryBlock[], { report, lists }: WorkaroundContext): PlannedBlock[] {
  const numbers = blocks.map((block) => (block.kind === 'table' ? undefined : typedNumber(leadingText(block.tokens))))
  const output: PlannedBlock[] = [...blocks]
  const absorbed = new Set<number>()
  for (const run of typedNumberRuns(numbers)) {
    const became = run.list && lists ? 'orderedList' : 'unmodeled'
    const items: ParagraphBlock[] = []
    for (const index of run.indexes) {
      const block = blocks[index]
      if (!block || block.kind === 'table') continue
      report.workaround('typedNumber', became, locationOf(block))
      items.push({ ...block, tokens: withoutPrefix(block.tokens, numbers[index]?.length ?? 0) })
    }
    const [first, ...rest] = run.indexes
    if (became === 'unmodeled' || first === undefined) continue
    output[first] = { kind: 'list', system: run.system, items }
    for (const index of rest) absorbed.add(index)
  }
  return output.filter((_, index) => !absorbed.has(index))
}

function paragraphText(block: StoryBlock): string | undefined {
  if (block.kind === 'table') return undefined
  return block.tokens.map((token) => (token.kind === 'text' ? (token.text ?? '') : '')).join('')
}

function reportTabPatterns(blocks: StoryBlock[], report: ReportCollector): void {
  for (const { pattern, index } of tabPatterns(blocks.map(paragraphText))) {
    const block = blocks[index]
    if (block) report.workaround(pattern, 'unmodeled', locationOf(block))
  }
}

export function recognizeWorkarounds(blocks: StoryBlock[], context: WorkaroundContext): PlannedBlock[] {
  const spacedBlocks = withoutEmpty(blocks, context)
  reportTabPatterns(spacedBlocks, context.report)
  return withLists(spacedBlocks, context)
}
