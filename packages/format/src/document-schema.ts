import { z } from 'zod'
import { AsOf } from './as-of.ts'
import { BookMode, BookPage, BookShape } from './book.ts'
import { closedObject } from './closed-object.ts'
import { DeckShape } from './deck.ts'
import { DocumentMetadata } from './document-metadata.ts'
import { DocumentNode } from './document-nodes.ts'
import {
  ConditionNode,
  EditionNode,
  HeadTemplateNode,
  NoteSeriesNode,
  ParentPageNode,
  TemplateNode,
  VariableNode,
} from './document-nodes-book.ts'
import { DOCUMENT_KINDS } from './document-profile.ts'
import { refineLibraryNames } from './library-names.ts'
import { DocumentLimitsValue } from './limits.ts'
import { LineNumbers, SideNotes } from './line-numbers.ts'
import { LogicalMargin } from './margins.ts'
import { NumberSystem } from './numbering.ts'
import { Outline } from './outline.ts'
import { PageSize } from './page.ts'
import { Orientation, Paper } from './paper.ts'
import { parentRules } from './parent-rules.ts'
import { pressGeometryFields, refinePressGeometry } from './print.ts'
import { Scripts } from './scripts.ts'
import { Slots } from './slots.ts'
import { StyleSheet } from './style-sheet.ts'

const DocumentSettings = closedObject({
  scripts: Scripts.optional(),
  dir: DeckShape.shape.dir,
  lang: z.string().optional(),
  lineNumbers: LineNumbers.optional(),
  sideNotes: SideNotes.optional(),
})
const DocumentData = closedObject({ slots: Slots.optional() })
const DocumentPrint = closedObject({
  ...pressGeometryFields,
  paper: Paper.optional(),
  orientation: Orientation.optional(),
  margin: LogicalMargin.optional(),
}).superRefine(refinePressGeometry)

export const DocumentShape = closedObject({
  type: z.literal('document'),
  id: z.string().optional(),
  kind: z.enum(DOCUMENT_KINDS),
  metadata: DocumentMetadata.optional(),
  title: z.string().optional(),
  brand: z.string().optional(),
  limits: DocumentLimitsValue.optional(),
  settings: DocumentSettings.optional(),
  style: StyleSheet.optional(),
  data: DocumentData.optional(),
  size: PageSize.optional(),
  asOf: AsOf.optional(),
  print: DocumentPrint.optional(),
  layout: DeckShape.shape.layout.unwrap().optional(),
  fit: DeckShape.shape.fit.unwrap().optional(),
  frame: DeckShape.shape.frame.unwrap().optional(),
  transition: DeckShape.shape.transition,
  playback: DeckShape.shape.playback,
  captions: DeckShape.shape.captions,
  readingSpeed: DeckShape.shape.readingSpeed,
  mode: BookMode.optional(),
  outline: Outline.optional(),
  page: BookPage.optional(),
  numbering: z.union([BookShape.shape.numbering.unwrap(), NumberSystem]).optional(),
  footnotes: BookShape.shape.footnotes.unwrap().optional(),
  endnotes: BookShape.shape.endnotes.unwrap().optional(),
  rectoOpenings: BookShape.shape.rectoOpenings.unwrap().optional(),
  orphans: BookShape.shape.orphans.unwrap().optional(),
  widows: BookShape.shape.widows.unwrap().optional(),
  fragmentation: BookShape.shape.fragmentation.unwrap().optional(),
  parentRules: parentRules.optional(),
  rules: z.unknown().optional(),
  children: z.array(DocumentNode),
  parentPages: z.array(ParentPageNode).default([]),
  templates: z.array(TemplateNode).default([]),
  noteSeries: z.array(NoteSeriesNode).default([]),
  variables: z.array(VariableNode).default([]),
  headTemplates: z.array(HeadTemplateNode).default([]),
  conditions: z
    .array(ConditionNode)
    .default([])
    .superRefine((conditions, ctx) => {
      refineLibraryNames('condition', conditions, ctx)
    }),
  editions: z
    .array(EditionNode)
    .default([])
    .superRefine((editions, ctx) => {
      refineLibraryNames('edition', editions, ctx)
    }),
  defaultEdition: z.string().optional(),
})
