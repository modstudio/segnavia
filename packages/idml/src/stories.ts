import type { HeadTemplate, TextDirection, TextVariable } from '@segnavia/format'
import { resolveDirection } from '@segnavia/format'
import { BOOK_COLUMN_MAX, BOOK_COLUMN_MIN } from '@segnavia/html'
import serialize from 'dom-serializer'
import { Element, Text } from 'domhandler'
import { parseDocument } from 'htmlparser2'
import type { ConditionMapper } from './conditions.ts'
import type { DirectionMarks } from './directions.ts'
import { TITLE_MARK } from './opener-title.ts'
import { textWidthBox } from './paragraph-border.ts'
import type { ReportCollector } from './report.ts'
import { type ParagraphBlock, storyBlocks } from './story-blocks.ts'
import { conditioned, paragraphConditions, type TokenConditions, tokenConditions } from './story-conditions.ts'
import { storyFacts } from './story-facts.ts'
import { contentNodes, furnitureNode, matchedVariable } from './story-inline.ts'
import { rangeAttributes, type StoryToken, storyTokens } from './story-tokens.ts'
import { LIST_CLASS, type PlannedBlock, recognizeWorkarounds } from './story-workarounds.ts'
import type { StyleMapper } from './styles.ts'
import { tableNode } from './table-html.ts'
import type { TableStyleMapper } from './table-styles.ts'
import type { IdmlFramePreference, IdmlTextNode, IdmlTextVariable } from './types.ts'

export interface StoryHtmlInput {
  id: string
  root?: IdmlTextNode
  direction?: TextDirection
  frame?: IdmlFramePreference
  textVariables?: IdmlTextVariable[]
  master?: boolean
}

export interface StoryHtmlResult {
  html: string
  gutter?: number
  variables: TextVariable[]
  headTemplates: HeadTemplate[]
  /** Whether the HTML holds a page number or a numbered list. */
  folio: boolean
  list: boolean
}

export interface StoryHtmlOptions {
  anchored?: (location: string, direction: TextDirection) => string | undefined
  inlineParagraphs?: boolean
  tableStyles?: TableStyleMapper
  conditions?: ConditionMapper
  /** The styles whose paragraphs and runs are directions. */
  directions?: DirectionMarks | undefined
  /** Whether a paragraph of this style is marked as one a title may be read from. */
  title?: ((style: string | undefined) => boolean) | undefined
}

function classes(...values: (string | undefined)[]): string | undefined {
  const joined = values.filter(Boolean).join(' ')
  return joined || undefined
}

function paragraphChildren(
  paragraphTokens: StoryToken[],
  styles: StyleMapper,
  report: ReportCollector,
  direction: TextDirection,
  variables: IdmlTextVariable[],
  master: boolean,
  options: StoryHtmlOptions & { conditionsOf: TokenConditions },
): (Text | Element)[] {
  const { conditionsOf } = options
  const children: (Text | Element)[] = []
  let marked: { variable: IdmlTextVariable; node: Element } | undefined
  for (const token of paragraphTokens) {
    if (token.kind === 'text') {
      const variable = master ? undefined : matchedVariable(token.character, variables)
      if (variable) {
        if (marked?.variable.id !== variable.id) {
          marked = { variable, node: new Element('span', { 'data-variable': variable.name }, []) }
          children.push(marked.node)
        }
        marked.node.children.push(...conditioned(contentNodes(token, styles, direction, options.directions), conditionsOf(token)))
      } else {
        marked = undefined
        children.push(...conditioned(contentNodes(token, styles, direction, options.directions), conditionsOf(token)))
      }
      continue
    }
    marked = undefined
    if (token.kind === 'anchored') {
      const html = options.anchored?.(token.location, direction)
      if (html) {
        const parsed = parseDocument(html, { xmlMode: false }).children.filter(
          (child): child is Text | Element => child instanceof Text || child instanceof Element,
        )
        children.push(...conditioned(parsed, conditionsOf(token)))
      } else if (!options.anchored) report.add(report.unsupportedElements, 'TextFrame', token.location)
      continue
    }
    const furniture = furnitureNode(token, variables, master, styles, direction, report)
    if (furniture) children.push(...conditioned([furniture], conditionsOf(token)))
  }
  return children
}

/** A paragraph's tokens and the break that closes it, where the range states one. */
interface ParagraphContent {
  tokens: StoryToken[]
  end?: StoryToken | undefined
}

function titleMark({ title }: StoryHtmlOptions, style: string | undefined): Record<string, string> {
  return title?.(style) ? { [TITLE_MARK]: '' } : {}
}

// A paragraph in a frame of several columns states how many, unless it spans them.
function applyColumns(
  attributes: Record<string, string>,
  { span = 'SingleColumn', frame, location }: { span: string | undefined; frame: IdmlFramePreference | undefined; location: string },
  report: ReportCollector,
): void {
  if (span === 'SplitColumns') report.add(report.unsupportedStyleProperties, 'SpanColumnType:SplitColumns', location)
  if (!frame || frame.columns < 2 || span !== 'SingleColumn') return
  if (Number.isInteger(frame.columns) && frame.columns >= BOOK_COLUMN_MIN && frame.columns <= BOOK_COLUMN_MAX) {
    attributes['data-columns'] = String(frame.columns)
  } else {
    report.addOnce(report.unsupportedElements, `TextColumnCount:${String(frame.columns)}`, frame.location ?? location)
  }
}

// Marks the paragraph where it is a direction, then gives an empty one its line.
function closeParagraph(
  attributes: Record<string, string>,
  children: (Text | Element)[],
  { styleId, direction, directions }: { styleId: string | undefined; direction: TextDirection; directions: DirectionMarks | undefined },
): void {
  Object.assign(attributes, directions?.attributes(styleId, 'paragraph', children, direction))
  if (children.length === 0) children.push(new Element('br', {}, []))
}

function paragraphNode(
  paragraph: IdmlTextNode,
  { tokens: paragraphTokens, end }: ParagraphContent,
  styles: StyleMapper,
  report: ReportCollector,
  bookDirection: TextDirection,
  bookLanguage: string | undefined,
  storyDirection: TextDirection | undefined,
  frame: IdmlFramePreference | undefined,
  variables: IdmlTextVariable[],
  master: boolean,
  options: StoryHtmlOptions,
): Element {
  const attributes = rangeAttributes(paragraph)
  const styleId = attributes.AppliedParagraphStyle
  const flattened = styles.flattened(styleId, 'paragraph')
  const rawText = paragraphTokens
    .filter((token) => token.kind === 'text')
    .map((token) => token.text ?? '')
    .join('')
  const overriddenDirection = styles.paragraphDirection(attributes)
  const resolvedDirection =
    overriddenDirection ?? styles.paragraphDirection(flattened) ?? storyDirection ?? resolveDirection(undefined, undefined, rawText)
  const languageName = attributes.AppliedLanguage ?? flattened.AppliedLanguage
  const language = styles.language(languageName, paragraph.location)
  const shared = paragraphConditions(paragraphTokens, end, tokenConditions(paragraph, options.conditions))
  const htmlAttributes: Record<string, string> = { ...shared.attributes, ...titleMark(options, styleId) }
  const paragraphClass = styles.styleClass(styleId, 'paragraph')
  const overrideClass = styles.overrideClass(
    attributes,
    flattened,
    resolvedDirection,
    paragraph.location,
    styles.paragraphStyleDirection(flattened),
  )
  const className = classes(paragraphClass, overrideClass)
  if (className) htmlAttributes.class = className
  // A box that fits its text reads the direction off the paragraph itself.
  if (resolvedDirection !== bookDirection || textWidthBox({ ...flattened, ...attributes })) htmlAttributes['dir'] = resolvedDirection
  if (language && language !== bookLanguage) htmlAttributes.lang = language
  applyColumns(
    htmlAttributes,
    { span: attributes['SpanColumnType'] ?? flattened['SpanColumnType'], frame, location: paragraph.location },
    report,
  )

  const content = { ...options, conditionsOf: shared.own }
  const children = paragraphChildren(paragraphTokens, styles, report, resolvedDirection, variables, master, content)
  closeParagraph(htmlAttributes, children, { styleId, direction: resolvedDirection, directions: options.directions })
  return new Element(
    options.inlineParagraphs ? 'span' : 'p',
    options.inlineParagraphs ? { ...htmlAttributes, style: 'display:block' } : htmlAttributes,
    children,
  )
}

interface ParagraphRenderContext {
  story: StoryHtmlInput
  styles: StyleMapper
  report: ReportCollector
  bookDirection: TextDirection
  bookLanguage: string | undefined
  options: StoryHtmlOptions
}

function mappedParagraph(
  paragraph: IdmlTextNode,
  content: ParagraphContent,
  context: ParagraphRenderContext,
  frame = context.story.frame,
): Element {
  return paragraphNode(
    paragraph,
    content,
    context.styles,
    context.report,
    context.bookDirection,
    context.bookLanguage,
    context.story.direction,
    frame,
    context.story.textVariables ?? [],
    context.story.master ?? false,
    context.options,
  )
}

function tableContent(cell: IdmlTextNode, context: ParagraphRenderContext): Element[] {
  const output: Element[] = []
  for (const paragraph of cell.children.filter((child) => child.name === 'ParagraphStyleRange')) {
    let current: StoryToken[] = []
    const flush = (end?: StoryToken) => {
      const range = (end ?? current.at(-1))?.range ?? paragraph
      output.push(mappedParagraph(range, { tokens: current, end }, context, undefined))
      current = []
    }
    for (const token of storyTokens(paragraph, context.report)) {
      if (token.kind === 'omitted') continue
      if (token.kind === 'paragraph') flush(token)
      else if (token.kind === 'table') context.report.add(context.report.unsupportedElements, 'Table', token.location)
      else current.push(token)
    }
    flush()
  }
  return output
}

function renderTable(node: IdmlTextNode, location: string, context: ParagraphRenderContext): Element[] {
  if (context.options.tableStyles) return [tableNode(node, context.options.tableStyles, (cell) => tableContent(cell, context))]
  context.report.add(context.report.unsupportedElements, 'Table', location)
  return []
}

function renderItem(item: ParagraphBlock, context: ParagraphRenderContext): Element {
  return mappedParagraph(item.range, item, context)
}

function renderBlock(block: PlannedBlock, context: ParagraphRenderContext): Element[] {
  if (block.kind === 'table') {
    const applied = tokenConditions(block.range, context.options.conditions)(block)
    return renderTable(block.node, block.location, context).flatMap((table) => conditioned([table], applied))
  }
  if (block.kind === 'paragraph') return [renderItem(block, context)]
  const items = block.items.map((item) => {
    const paragraph = renderItem(item, context)
    paragraph.name = 'li'
    return paragraph
  })
  return [new Element('ol', { class: `${LIST_CLASS} ${LIST_CLASS}-${block.system}` }, items)]
}

export function storyHtml(
  story: StoryHtmlInput,
  styles: StyleMapper,
  report: ReportCollector,
  bookDirection: TextDirection,
  bookLanguage: string | undefined,
  options: StoryHtmlOptions = {},
): StoryHtmlResult {
  if (!story.root) {
    const empty = new Element(options.inlineParagraphs ? 'span' : 'p', options.inlineParagraphs ? { style: 'display:block' } : {}, [
      new Element('br', {}, []),
    ])
    const html = serialize(empty, { xmlMode: false, encodeEntities: 'utf8' })
    return { html, variables: [], headTemplates: [], folio: false, list: false }
  }
  const context = { story, styles, report, bookDirection, bookLanguage, options }
  const blocks = storyBlocks(story.root, report)
  // Master stories are page furniture, which the block recognizers do not read.
  const planned = story.master ? blocks : recognizeWorkarounds(blocks, { styles, report, lists: !options.inlineParagraphs })
  const paragraphs = planned.flatMap((block) => renderBlock(block, context))
  if (paragraphs.length === 0) {
    paragraphs.push(
      new Element(options.inlineParagraphs ? 'span' : 'p', options.inlineParagraphs ? { style: 'display:block' } : {}, [
        new Element('br', {}, []),
      ]),
    )
  }
  return {
    html: serialize(paragraphs, { xmlMode: false, encodeEntities: 'utf8' }),
    list: planned.some((block) => block.kind === 'list'),
    ...(story.frame ? { gutter: story.frame.gutter } : {}),
    ...storyFacts(paragraphs, story.textVariables ?? [], story.master ?? false),
  }
}
