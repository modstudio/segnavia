import { z } from 'zod'
import { AsOf } from './as-of.ts'
import { BookChapterEntry, BookItem, BookTemplate, StructureNumberingLevel } from './book-section.ts'
import { closedObject } from './closed-object.ts'
import { Direction, TextDirection } from './direction.ts'
import { refineDocumentVariables } from './document-variable-refinement.ts'
import { HeadTemplates } from './head-template.ts'
import { DocumentLimitsValue } from './limits.ts'
import { LineNumbers, SideNotes } from './line-numbers.ts'
import { RequiredLogicalMargin } from './margins.ts'
import { NoteNumbering, NoteSeriesEntries } from './note-series.ts'
import { divisionPrints, NoteMarker, NumberSystem } from './numbering.ts'
import { DefaultOutline, OutlineSource } from './outline.ts'
import { Orientation, Paper } from './paper.ts'
import { parentRules } from './parent-rules.ts'
import { PressGeometry } from './print.ts'
import { Fragmentation, ParentPage } from './printed-pages.ts'
import { Scripts } from './scripts.ts'
import { Slots } from './slots.ts'
import { Brand, StyleSheet } from './style-sheet.ts'
import { Variables } from './variable.ts'
import { VariableDocumentFacts } from './variable-document-facts.ts'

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
  style: StyleSheet.optional(),
  asOf: AsOf.optional(),
  print: PressGeometry.optional(),
  numbering: closedObject({
    frontMatter: NumberSystem.optional(),
    body: NumberSystem.optional(),
    printed: BookPrinted.optional(),
    parts: StructureNumberingLevel.omit({ restart: true }).optional(),
    chapters: StructureNumberingLevel.omit({ restart: true }).optional(),
  }).default({}),
  footnotes: closedObject({ marker: NoteMarker.optional(), restart: NoteNumbering.default('chapter') }).default({ restart: 'chapter' }),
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
  limits: true,
  asOf: true,
}).extend({
  brandName: BookShape.shape.brandName,
  title: BookShape.shape.title.optional(),
  html: z.string(),
  flow: z.string().optional(),
  pagination: BookViewPagination.optional(),
})
export type BookView = z.infer<typeof BookView>
export type BookViewInput = z.input<typeof BookView>
