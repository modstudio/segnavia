import type { z } from 'zod'
import { includes } from './closed-object.ts'
import { deckTrim } from './deck.ts'
import { refineBookNodes } from './document-book-refinement.ts'
import { refineDocumentEditions } from './document-edition-refinement.ts'
import { refineUnsupportedDocumentFields } from './document-field-refinement.ts'
import { type DocumentParseOptions, type IdentifiedDocument, identifyDocument } from './document-identity.ts'
import { refineLoweredDocument } from './document-lowered-check.ts'
import { refineDocumentNodes } from './document-node-refinement.ts'
import type { DocumentNode as DocumentNodeValue } from './document-nodes.ts'
import { normalizedDocument } from './document-normalization.ts'
import { documentPageGeometryIssues } from './document-page-geometry-policy.ts'
import { DOCUMENT_PROFILES, type DocumentKind, matchesChildForms, profileRefusal, requiredFieldRefusal } from './document-profile.ts'
import type { NamedFieldsRefinement } from './document-refinement-types.ts'
import { DocumentShape } from './document-schema.ts'
import { refineDocumentVariables } from './document-variable-refinement.ts'
import { defaultPageNumbering } from './numbering.ts'
import { sheetMm } from './paper.ts'
import { Print, pressSafeAreaIssues } from './print.ts'
import { type SectionNumberingFact, sectionNumberingIssues } from './section-numbering-policy.ts'
import { plainText } from './text-run.ts'

export { DocumentShape } from './document-schema.ts'

export const definitionCollections = [
  'parentPages',
  'templates',
  'noteSeries',
  'variables',
  'headTemplates',
  'conditions',
  'editions',
] as const
export const documentStructuralFields = ['type', 'id', 'kind', 'children'] as const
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
  for (const field of Object.keys(document.settings ?? {})) {
    if (!includes(profile.settings, field)) {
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

function documentNumberedSections(document: DocumentShapeValue): SectionNumberingFact[] {
  const sections: SectionNumberingFact[] = []
  const collect = (nodes: DocumentNodeValue[], division: 'front' | 'body' | 'end', path: (string | number)[]): void => {
    nodes.forEach((node, index) => {
      const nodePath = [...path, index]
      const heldDivision = node.type === 'division' ? node.name : division
      if ((node.type === 'section' || node.type === 'contents') && node.numbering !== undefined) {
        const title = plainText(node.title)
        const id = node.id ?? title ?? nodePath.join('.')
        sections.push({ id, ...(title === undefined ? {} : { title }), division: heldDivision, path: nodePath, numbering: node.numbering })
      }
      if ('children' in node && node.children !== undefined) collect(node.children, heldDivision, [...nodePath, 'children'])
    })
  }
  collect(document.children, 'body', ['children'])
  return sections
}

// Page does not check printed section numbering restarts, so printed documents establish them here.
function refinePrintedSectionNumbering(document: DocumentShapeValue, ctx: z.RefinementCtx): void {
  if (document.kind !== 'printed') return
  const system = typeof document.numbering === 'string' ? document.numbering : defaultPageNumbering(document.settings?.lang)
  for (const issue of sectionNumberingIssues({
    mode: document.mode ?? 'paginated',
    systems: { frontMatter: system, body: system },
    sections: documentNumberedSections(document),
  })) {
    ctx.addIssue({ code: 'custom', ...issue })
  }
}

export type DocumentShapeValue = z.infer<typeof DocumentShape>
type DocumentProfile = (typeof DOCUMENT_PROFILES)[DocumentKind]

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

function pressTrim(document: DocumentShapeValue, profile: DocumentProfile): { width: number; height: number } | undefined {
  if (profile.printTrimSource === 'bookPage') return document.page ? sheetMm(document.page) : undefined
  if (profile.printTrimSource !== 'deckSize') return undefined
  return deckTrim(
    typeof document.size === 'object' && typeof document.size.width === 'number' && typeof document.size.height === 'number'
      ? document.size
      : undefined,
  )
}

function refinePrint(document: DocumentShapeValue, profile: DocumentProfile, ctx: z.RefinementCtx): void {
  const print = document.print
  if (!print) return
  if (profile.printShape === 'none') {
    ctx.addIssue({ code: 'custom', path: ['print'], message: `${profile.printTrim}; remove print to clear this refusal` })
    return
  }
  for (const field of ['paper', 'orientation', 'margin'] as const) {
    if (profile.printShape === 'press' && print[field] !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['print', field],
        message: `print.${field} is not accepted because ${profile.printTrim}; remove print.${field} to clear this refusal`,
      })
    }
  }
  const paper = profile.printShape === 'paper' ? Print.safeParse(print) : undefined
  if (paper && !paper.success) {
    for (const issue of paper.error.issues) ctx.addIssue({ code: 'custom', path: ['print', ...issue.path], message: issue.message })
    return
  }
  const trim = pressTrim(document, profile)
  if (trim) for (const message of pressSafeAreaIssues(print, trim)) ctx.addIssue({ code: 'custom', path: ['print', 'safe'], message })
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
  refineUnsupportedDocumentFields(document, ctx)
  refineDocumentVariables({ ...document, lang: document.settings?.lang }, ctx)
  refineProfileShape(document, profile, ctx)
  refinePrint(document, profile, ctx)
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
