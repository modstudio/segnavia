import { z } from 'zod'
import { AsOf } from './as-of.ts'
import { lineKeyedNoteSeriesIssues, resolvedLineNumberSystem } from './book-note-series.ts'
import { OpenerStyles, refineOpenerStyles } from './book-opener-styles.ts'
import { refineBookPolicies } from './book-policy-refinement.ts'
import { BookChapterEntry, BookItem, BookTemplate, bookSections, isPart, isPlacedSection, StructureNumberingLevel } from './book-section.ts'
import { partDepthIssues } from './book-structure-policy.ts'
import { closedObject, withoutFields } from './closed-object.ts'
import { Deliveries } from './delivery.ts'
import { Direction, TextDirection } from './direction.ts'
import { refineDocumentVariables } from './document-variable-refinement.ts'
import { HeadTemplates } from './head-template.ts'
import { DocumentLimitsValue } from './limits.ts'
import { LineNumbers, SideNotes } from './line-numbers.ts'
import { RequiredLogicalMargin } from './margins.ts'
import { NoteNumbering, NoteSeriesEntries, noteSeriesIssues, resolveNoteSeries } from './note-series.ts'
import { divisionNumbering, divisionPrints, NoteMarker, NumberSystem } from './numbering.ts'
import { DefaultOutline, OutlineSource } from './outline.ts'
import { Orientation, Paper } from './paper.ts'
import { parentRules } from './parent-rules.ts'
import { Placement } from './placement.ts'
import { PressGeometry } from './print.ts'
import { Fragmentation, ParentPage } from './printed-pages.ts'
import { Scripts } from './scripts.ts'
import { Slots } from './slots.ts'
import { Brand, StyleSheet } from './style-sheet.ts'
import { Variables } from './variable.ts'
import { VariableDocumentFacts } from './variable-document-facts.ts'

export {
  bookPageGeometries,
  bookPageName,
  type ResolvedBookPageGeometry,
  resolveBookPageGeometry,
  sectionPageGeometry,
} from './book-page-geometry.ts'
export { resolveBookPagination } from './book-pagination.ts'
export { refineBookPolicies } from './book-policy-refinement.ts'
export {
  BookChapterEntry,
  BookContents,
  type BookDivision,
  type BookDivisions,
  BookFrontMatterEntry,
  BookItem,
  BookOpens,
  BookSection,
  type BookSectionEntry,
  BookTemplate,
  bookSectionOpensFacts,
  bookSections,
  Chapter,
  DesignedPage,
  DesignedSection,
  flowingSection,
  isBookContents,
  isChapter,
  isDesignedSection,
  isPart,
  isPlacedSection,
  isTemplatedSection,
  MAX_PART_DEPTH,
  Part,
  PlacedSection,
  REGION_NAME,
  SECTION_BOUNDARY_CLASS,
  TemplatedPage,
  TemplatedSection,
} from './book-section.ts'
export { type StructureNumberSettings, type StructureNumberValue, structureNumbers } from './structure-numbers.ts'
export type { PageGeometry } from './style-sheet.ts'

export const BookMode = z.enum(['continuous', 'paginated'])
export type BookMode = z.infer<typeof BookMode>
const BookPrinted = closedObject({ frontMatter: z.boolean().optional(), body: z.boolean().optional() })

export const BookPage = closedObject({
  paper: Paper,
  orientation: Orientation.default('portrait'),
  margin: RequiredLogicalMargin,
  columnGap: z.number().nonnegative().default(4),
})
export type BookPage = z.infer<typeof BookPage>

export const BookShape = closedObject({
  brand: Brand.optional(),
  brandName: z.string().optional(),
  title: z.string(),
  authors: z.array(z.string()).optional(),
  subject: z.string().optional(),
  extra: z.record(z.string(), z.string()).optional(),
  mode: BookMode,
  outline: DefaultOutline,
  limits: DocumentLimitsValue.optional(),
  page: BookPage.optional(),
  scripts: Scripts.default('refuse'),
  dir: Direction.optional(),
  lang: z.string().optional(),
  lineNumbers: LineNumbers.optional(),
  sideNotes: SideNotes.optional(),
  frontMatter: z.array(BookItem).default([]),
  body: z.array(BookItem).optional(),
  endMatter: z.array(BookItem).default([]),
  chapters: z.array(BookChapterEntry).optional(),
  parentPages: z.array(ParentPage).default([]),
  parentRules: parentRules.optional(),
  templates: z.array(BookTemplate).default([]),
  variables: Variables,
  headTemplates: HeadTemplates,
  slots: Slots.optional(),
  openerStyles: OpenerStyles.optional(),
  style: StyleSheet.optional(),
  deliveries: Deliveries.optional(),
  asOf: AsOf.optional(),
  print: PressGeometry.optional(),
  numbering: closedObject({
    frontMatter: NumberSystem.optional(),
    body: NumberSystem.optional(),
    printed: BookPrinted.optional(),
    parts: StructureNumberingLevel.omit({ restart: true }).optional(),
    chapters: StructureNumberingLevel.omit({ restart: true }).optional(),
  }).default({}),
  footnotes: closedObject({
    marker: NoteMarker.optional(),
    restart: NoteNumbering.default('chapter'),
  }).default({ restart: 'chapter' }),
  endnotes: closedObject({
    marker: NoteMarker.optional(),
    placement: z.enum(['book', 'chapter']).default('book'),
    title: z.string().optional(),
  }).default({ placement: 'book' }),
  notes: NoteSeriesEntries.default([]),
  rectoOpenings: z.boolean().default(false),
  orphans: z.number().int().min(1).default(2),
  widows: z.number().int().min(1).default(2),
  fragmentation: Fragmentation.default('safe'),
  contents: closedObject({ pageNumbers: z.boolean().default(true), depth: z.number().int().min(1).max(6).default(2) }).default({
    pageNumbers: true,
    depth: 2,
  }),
})

export const LineNoteSeries = closedObject({ name: z.string(), system: NumberSystem })
export type LineNoteSeries = z.infer<typeof LineNoteSeries>
export const BookViewPagination = closedObject({
  paper: closedObject({ width: z.number().positive(), height: z.number().positive() }),
  margin: BookPage.shape.margin,
  columnGap: z.number().nonnegative(),
  geometries: z.array(
    closedObject({
      name: z.string().optional(),
      paper: closedObject({ width: z.number().positive(), height: z.number().positive() }),
      margin: BookPage.shape.margin,
      columns: closedObject({ count: z.number().int().positive(), gap: z.number().nonnegative() }),
      parents: z.array(ParentPage.pick({ name: true }).extend({ margin: BookPage.shape.margin })),
    }),
  ),
  direction: TextDirection,
  numbering: closedObject({
    frontMatter: NumberSystem,
    body: NumberSystem,
    printed: BookPrinted.default({}).transform((printed) => ({
      frontMatter: divisionPrints({ printed }, 'frontMatter'),
      body: divisionPrints({ printed }, 'body'),
    })),
  }),
  rectoOpenings: z.boolean(),
  orphans: z.number().int().min(1),
  widows: z.number().int().min(1),
  parents: z.array(ParentPage),
  endnotePlacement: z.enum(['book', 'chapter']),
  contents: closedObject({ pageNumbers: z.boolean(), depth: z.number().int().min(1).max(6) }),
  variables: Variables,
  headTemplates: HeadTemplates,
  recordSlotsByFlow: z.record(z.string(), z.record(z.string(), z.string())).optional(),
  outline: OutlineSource.optional(),
  document: VariableDocumentFacts.optional(),
  lineNumbers: LineNumbers.optional(),
  sideNotes: SideNotes.optional(),
  lineNoteSeries: z.array(LineNoteSeries).optional(),
}).superRefine((pagination, ctx) => {
  refineDocumentVariables(
    {
      variables: pagination.variables,
      headTemplates: pagination.headTemplates,
      parentPages: pagination.parents,
      recordSlotNames: Object.values(pagination.recordSlotsByFlow ?? {}).flatMap((slots) => Object.keys(slots)),
      metadata: pagination.document?.metadata,
      lang: pagination.document?.lang,
    },
    ctx,
  )
})
export type BookViewPagination = z.infer<typeof BookViewPagination>
export const BookView = BookShape.pick({
  title: true,
  brand: true,
  dir: true,
  lang: true,
  scripts: true,
  style: true,
  deliveries: true,
  limits: true,
  asOf: true,
}).extend({
  brandName: BookShape.shape.brandName,
  title: BookShape.shape.title.optional(),
  html: z.string(),
  flow: z.string().optional(),
  missingOpenerArtwork: z.array(z.string()).optional(),
  pagination: BookViewPagination.optional(),
})
export type BookView = z.infer<typeof BookView>
export type BookViewInput = z.input<typeof BookView>

const ValidatedBookShape = BookShape.superRefine((book, ctx) => {
  refineOpenerStyles(book, ctx)
  for (const { entry, path } of bookSections({ ...book, body: book.body ?? book.chapters ?? [] })) {
    if (!isPlacedSection(entry)) continue
    try {
      Placement.parse(entry.placement, 'book')
    } catch (error) {
      ctx.addIssue({ code: 'custom', path: [...path, 'placement'], message: error instanceof Error ? error.message : String(error) })
    }
  }
  for (const issue of lineKeyedNoteSeriesIssues({ lang: book.lang, mode: book.mode, lineNumbers: book.lineNumbers, notes: book.notes })) {
    ctx.addIssue({ code: 'custom', ...issue })
  }
  const seen = new Set<string>()
  book.notes.forEach(({ name }, index) => {
    if (seen.has(name)) {
      ctx.addIssue({
        code: 'custom',
        path: ['notes', index, 'name'],
        message: `note series ${name} is duplicated; give every series a unique name`,
      })
    }
    seen.add(name)
    if (name !== 'footnote' && name !== 'endnote') {
      if (book.notes[index]?.placement === undefined) {
        ctx.addIssue({ code: 'custom', path: ['notes', index, 'placement'], message: `note series ${name} needs placement` })
      }
      if (book.notes[index]?.numbering === undefined) {
        ctx.addIssue({ code: 'custom', path: ['notes', index, 'numbering'], message: `note series ${name} needs numbering` })
      }
    }
  })
})

export const ResolvedBook = ValidatedBookShape.transform((book, ctx) => {
  const { chapters, ...fields } = book
  if (book.body !== undefined && chapters !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['body'], message: 'body and chapters were both given; keep body and remove chapters' })
    ctx.addIssue({ code: 'custom', path: ['chapters'], message: 'chapters and body were both given; keep body and remove chapters' })
  }
  const notes = resolveNoteSeries({
    lang: book.lang,
    lineNumberSystem: resolvedLineNumberSystem(book.lineNumbers, book.numbering.body, book.lang),
    footnotes: book.footnotes,
    endnotes: book.endnotes,
    notes: book.notes,
  })
  const footnote = notes[0]
  const endnote = notes[1]
  if (!footnote || !endnote) throw new Error('note series resolution did not produce the two default series')
  for (const issue of noteSeriesIssues(notes, book.mode, book.notes)) ctx.addIssue({ code: 'custom', ...issue })
  return {
    ...fields,
    body: book.body ?? chapters ?? [],
    bodyKey: book.body === undefined && chapters !== undefined ? ('chapters' as const) : ('body' as const),
    numbering: divisionNumbering(book.lang, book.numbering),
    footnotes: { ...book.footnotes, marker: footnote.marker },
    endnotes: { ...book.endnotes, marker: endnote.marker, title: endnote.title },
    notes,
  }
})

type ResolvedBookValue = z.infer<typeof ResolvedBook>

function declaredPartNames(items: ResolvedBookValue['body']): string[] {
  return items.flatMap((item) => (isPart(item) ? [item.name, ...declaredPartNames(item.children)] : []))
}

function refineBookVariables(book: ResolvedBookValue, ctx: z.RefinementCtx): void {
  refineDocumentVariables(
    {
      variables: book.variables,
      headTemplates: book.headTemplates,
      parentPages: book.parentPages,
      templates: book.templates,
      partNames: declaredPartNames([...book.frontMatter, ...book.body, ...book.endMatter]),
      recordSlotNames: bookSections(book).flatMap(({ entry }) => ('values' in entry && entry.values ? Object.keys(entry.values) : [])),
      metadata: { extra: book.extra },
      kind: 'book',
      lang: book.lang,
    },
    ctx,
  )
}

const RefinedBook = ResolvedBook.superRefine((book, ctx) => {
  refineBookVariables(book, ctx)
  refineBookPolicies(book, ctx)
})

const DepthCheckedBook = z.preprocess((value, ctx) => {
  for (const issue of partDepthIssues(value)) ctx.addIssue({ code: 'custom', ...issue })
  return value
}, RefinedBook)

export const Book = DepthCheckedBook.transform((book) => withoutFields(book, ['bodyKey']))
export type Book = z.infer<typeof Book>
