import { z } from 'zod'
import { AsOf } from './as-of.ts'
import { BookMode, BookPage, BookShape } from './book.ts'
import { closedObject, includes } from './closed-object.ts'
import { DeckShape } from './deck.ts'
import { refineBookNodes } from './document-book-refinement.ts'
import { DirectionLayout, DirectionTypes, refineDirections } from './document-directions.ts'
import { refineDocumentEditions } from './document-edition-refinement.ts'
import { refineUnsupportedDocumentFields } from './document-field-refinement.ts'
import { definitionCollections, documentStructuralFields } from './document-fields.ts'
import { type DocumentParseOptions, type IdentifiedDocument, identifyDocument } from './document-identity.ts'
import { refineLoweredDocument } from './document-lowered-check.ts'
import { DocumentMetadata } from './document-metadata.ts'
import { refineDocumentNodes } from './document-node-refinement.ts'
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
import { normalizedDocument } from './document-normalization.ts'
import { documentPageGeometryIssues } from './document-page-geometry-policy.ts'
import { refineDocumentPrint, refinePrintedSectionNumbering } from './document-print-refinement.ts'
import {
  DOCUMENT_KINDS,
  DOCUMENT_PROFILES,
  type DocumentKind,
  matchesChildForms,
  profileRefusal,
  requiredFieldRefusal,
} from './document-profile.ts'
import type { NamedFieldsRefinement } from './document-refinement-types.ts'
import { refineDocumentVariables } from './document-variable-refinement.ts'
import { Imposition } from './imposition-schema.ts'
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
  imposition: Imposition.optional(),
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
  directionTypes: DirectionTypes.optional(),
  directionLayout: DirectionLayout.optional(),
  defaultEdition: z.string().optional(),
})

export { definitionCollections, documentStructuralFields } from './document-fields.ts'

const structuralFields: ReadonlySet<string> = new Set([...documentStructuralFields, ...definitionCollections])

function refineSettings(
  document: z.infer<typeof DocumentShape>,
  profile: (typeof DOCUMENT_PROFILES)[DocumentKind],
  ctx: z.RefinementCtx,
): void {
  if (document.settings?.dir !== undefined && !includes(profile.settingsDir, document.settings.dir)) {
    ctx.addIssue({
      code: 'custom',
      path: ['settings', 'dir'],
      message: profileRefusal(document.settings.dir, document.kind, profile.settingsDir, 'settings.dir value'),
    })
  }
  for (const [field, value] of Object.entries<unknown>(document.settings ?? {})) {
    if (value !== undefined && !includes(profile.settings, field)) {
      ctx.addIssue({
        code: 'custom',
        path: ['settings', field],
        message: profileRefusal(field, document.kind, profile.settings, 'settings field'),
      })
    }
  }
}

function refineNamedFields(
  value: Record<string, unknown> | undefined,
  allowed: readonly string[],
  { kind, subject, ctx }: NamedFieldsRefinement,
): void {
  for (const [field, held] of Object.entries(value ?? {})) {
    if (held !== undefined && !allowed.includes(field)) {
      ctx.addIssue({ code: 'custom', path: [subject, field], message: profileRefusal(field, kind, allowed, `${subject} field`) })
    }
  }
}

export type DocumentShapeValue = z.infer<typeof DocumentShape>
export type DocumentProfile = (typeof DOCUMENT_PROFILES)[DocumentKind]

function refineRootFields(document: DocumentShapeValue, profile: DocumentProfile, ctx: z.RefinementCtx): void {
  for (const [field, value] of Object.entries(document)) {
    if (value !== undefined && !structuralFields.has(field) && !includes(profile.fields, field)) {
      ctx.addIssue({ code: 'custom', path: [field], message: profileRefusal(field, document.kind, profile.fields, 'root field') })
    }
  }
}

function refineDefinitions(document: DocumentShapeValue, profile: DocumentProfile, ctx: z.RefinementCtx): void {
  for (const collection of definitionCollections) {
    const values = document[collection]
    if (values.length > 0 && !includes(profile.definitions, collection)) {
      ctx.addIssue({ code: 'custom', path: [collection], message: profileRefusal(collection, document.kind, profile.definitions) })
    }
  }
}

function requirementPresent(document: DocumentShapeValue, requirement: string): boolean {
  if (requirement === 'title') return document.metadata?.title !== undefined || document.title !== undefined
  if (requirement === 'mode') return document.mode !== undefined
  if (requirement === 'page.body') return document.children[0]?.type === 'page' && document.children[0].body !== undefined
  if (requirement === 'parentPages') return document.parentPages.length > 0
  if (requirement === 'parentRules') return document.parentRules !== undefined
  return document.settings?.dir !== undefined
}

function refineRequirements(document: DocumentShapeValue, profile: DocumentProfile, ctx: z.RefinementCtx): void {
  for (const requirement of profile.required) {
    if (!requirementPresent(document, requirement)) {
      ctx.addIssue({
        code: 'custom',
        path: requirement.split('.'),
        message: requiredFieldRefusal(requirement, document.kind),
      })
    }
  }
}

function refineChildCount(document: DocumentShapeValue, profile: DocumentProfile, ctx: z.RefinementCtx): void {
  if (profile.childForms) {
    const matches = matchesChildForms(document.children, profile.childForms.forms)
    if (!matches) ctx.addIssue({ code: 'custom', path: ['children'], message: profile.childForms.message })
  }
  if (
    profile.childCount &&
    'exact' in profile.childCount &&
    (document.children.length !== profile.childCount.exact || document.children[0]?.type !== profile.childCount.node)
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['children'],
      message:
        `a ${document.kind} document needs exactly ${String(profile.childCount.exact)} ${profile.childCount.node} node; provide it to ` +
        `clear this refusal`,
    })
  }
  if (profile.childCount && 'min' in profile.childCount && document.children.length < profile.childCount.min) {
    ctx.addIssue({
      code: 'custom',
      path: ['children'],
      message:
        `a ${document.kind} document needs at least ${String(profile.childCount.min)} ${profile.childCount.node}; add one to clear ` +
        `this refusal`,
    })
  }
}

function refineProfileShape(document: DocumentShapeValue, profile: DocumentProfile, ctx: z.RefinementCtx): void {
  refineSettings(document, profile, ctx)
  refineNamedFields(document.metadata, profile.metadata, { kind: document.kind, subject: 'metadata', ctx })
  refineNamedFields(document.style, profile.style, { kind: document.kind, subject: 'style', ctx })
  if (document.limits !== undefined && (document.kind === 'deck' || document.kind === 'board')) {
    ctx.addIssue({
      code: 'custom',
      path: ['limits'],
      message: 'document field limits is not yet supported; remove it to clear this refusal',
    })
  }
  if (document.title !== undefined && document.metadata?.title !== undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['title'],
      message: 'root title and metadata.title were both given; keep metadata.title and remove root title to clear this refusal',
    })
  }
  refineRequirements(document, profile, ctx)
  refineChildCount(document, profile, ctx)
  if (includes(profile.required, 'page.body') && document.children[0]?.type === 'page' && document.children[0].body === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['children', 0, 'body'],
      message: `a ${document.kind} document needs a page body; provide body to clear this refusal`,
    })
  }
  if (profile.numbering === 'book' && typeof document.numbering === 'string') {
    ctx.addIssue({
      code: 'custom',
      path: ['numbering'],
      message: profileRefusal(document.numbering, document.kind, ['frontMatter/body numbering'], 'numbering value'),
    })
  }
  if (profile.numbering === 'printed' && typeof document.numbering === 'object') {
    ctx.addIssue({
      code: 'custom',
      path: ['numbering'],
      message: profileRefusal('book numbering', document.kind, ['a number system'], 'numbering value'),
    })
  }
  if (profile.topology === 'book') refineBookNodes(document, ctx)
}

export { defaultSectionContents } from './document-normalization.ts'

const DocumentSchema = DocumentShape.superRefine((document, ctx) => {
  const profile = DOCUMENT_PROFILES[document.kind]
  refinePrintedSectionNumbering(document, ctx)
  for (const issue of documentPageGeometryIssues(document)) ctx.addIssue({ code: 'custom', ...issue })
  refineRootFields(document, profile, ctx)
  refineDocumentNodes(document, profile, ctx)
  refineDefinitions(document, profile, ctx)
  refineDocumentEditions(document, ctx)
  refineDirections(document, ctx)
  refineUnsupportedDocumentFields(document, ctx)
  refineDocumentVariables({ ...document, lang: document.settings?.lang }, ctx)
  refineProfileShape(document, profile, ctx)
  refineDocumentPrint(document, profile, ctx)
  refineLoweredDocument(normalizedDocument(document), ctx)
}).transform(normalizedDocument)

export type DocumentInput = z.input<typeof DocumentSchema>
export type Document = IdentifiedDocument<z.infer<typeof DocumentSchema>>
export type { DocumentParseOptions }

export const DocumentField = DocumentSchema.transform((document) => identifyDocument(document))

const schemaParse = DocumentSchema.parse.bind(DocumentSchema)
const schemaSafeParse = DocumentSchema.safeParse.bind(DocumentSchema)

type DocumentSchemaWithIds = Omit<typeof DocumentSchema, 'parse' | 'safeParse'> & {
  parse(input: unknown, options?: DocumentParseOptions): Document
  safeParse(input: unknown, options?: DocumentParseOptions): { success: true; data: Document } | { success: false; error: unknown }
}

export const Document: DocumentSchemaWithIds = Object.assign(DocumentSchema, {
  parse(input: unknown, options?: DocumentParseOptions): Document {
    return identifyDocument(schemaParse(input), options)
  },
  safeParse(input: unknown, options?: DocumentParseOptions) {
    const result = schemaSafeParse(input)
    if (!result.success) return result
    try {
      return { success: true as const, data: identifyDocument(result.data, options) }
    } catch (error) {
      return { success: false as const, error }
    }
  },
})
export type { DocumentKind }
