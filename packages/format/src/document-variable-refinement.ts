import type { z } from 'zod'
import { renderIssuePath } from './closed-object.ts'
import { contentHtml, dataAttributeValues, htmlValues } from './document-html.ts'
import { walkDocumentNodes } from './document-node-refinement.ts'
import type { DocumentNode } from './document-nodes.ts'
import type { HeadTemplateNode, TemplateNode, VariableNode } from './document-nodes-book.ts'
import { DOCUMENT_PROFILES, type DocumentKind } from './document-profile.ts'
import { type MotifFormIssue, motifFormIssues, slotPaths } from './document-variable-html.ts'
import { LIBRARY_HEAD_TEMPLATES } from './head-template.ts'
import { withLibraryEntries } from './library-names.ts'
import { metadataExtraKeyAllowed } from './metadata-extra-key.ts'
import { headTemplatePlacements, RECORD_CONTEXT } from './motif.ts'
import { AS_OF_SLOT_KEYS } from './slots.ts'
import { LIBRARY_VARIABLES, type Variable } from './variable.ts'
import { STANDARD_META_FIELD_READERS } from './variable-document-facts.ts'

function intlAcceptsLanguage(lang: string | undefined): boolean {
  if (lang === undefined) return true
  try {
    Intl.getCanonicalLocales(lang)
    return true
  } catch {
    return false
  }
}

function dataVariableNames(html: string): string[] {
  return dataAttributeValues(html, 'data-variable')
}

const RETIRED_SLOT_PATHS = new Map(
  ['printedPage.number', 'printedPage.total', 'printedPage.documentNumber', 'printedPage.documentTotal', 'printedPage.runningHead'].map(
    (path) => [
      path,
      'printed-page paths were replaced by folio and pages variables placed through head templates; ' +
        'declare a variable and place it to clear this refusal',
    ],
  ),
)
const AS_OF_SLOT_PATHS: ReadonlySet<string> = new Set(AS_OF_SLOT_KEYS)

interface SlotReferenceRefinement {
  path: string
  location: { path: PropertyKey[]; region?: boolean | undefined }
  renderedPath: string
  recordSlots: ReadonlySet<string>
  ctx: z.RefinementCtx
}

function refineSlotReference({ path, location, renderedPath, recordSlots, ctx }: SlotReferenceRefinement): void {
  const remedy = RETIRED_SLOT_PATHS.get(path)
  if (remedy !== undefined) {
    ctx.addIssue({
      code: 'custom',
      path: location.path,
      message: `${renderedPath}: data-slot-value names retired slot path ${JSON.stringify(path)}; ${remedy}`,
    })
    return
  }
  const recordKey = path.startsWith(`${RECORD_CONTEXT}.`) ? path.slice(RECORD_CONTEXT.length + 1) : undefined
  const definedRecord = recordKey !== undefined && recordSlots.has(recordKey)
  if ((recordKey === undefined || definedRecord) && (!location.region || definedRecord || AS_OF_SLOT_PATHS.has(path))) return
  ctx.addIssue({
    code: 'custom',
    path: location.path,
    message:
      `${renderedPath}: data-slot-value names undefined slot path ${JSON.stringify(path)}; ` +
      'declare that slot or remove data-slot-value to clear this refusal',
  })
}

function motifIssueMessage(issue: MotifFormIssue): string {
  const element = `<${issue.element}>`
  if (issue.kind === 'element')
    return `${element} is not a document HTML element; place a motif with data-motif or remove ${element} to clear this refusal`
  if (issue.kind === 'malformed-attribute')
    return (
      `${element} has malformed motif attribute ${JSON.stringify(issue.attribute)}; use data-motif="<key>" and ` +
      `data-motif-<field>, or remove ${JSON.stringify(issue.attribute)} to clear this refusal`
    )
  return (
    `${element} ${JSON.stringify(issue.attribute)} needs data-motif on the same element; ` +
    `add data-motif or remove ${JSON.stringify(issue.attribute)} to clear this refusal`
  )
}

function refineHtmlReferences(
  location: { html: string; path: PropertyKey[]; region?: boolean | undefined },
  declared: ReadonlySet<string>,
  recordSlots: ReadonlySet<string>,
  ctx: z.RefinementCtx,
): void {
  const renderedPath = renderIssuePath(location.path)
  for (const name of dataVariableNames(location.html)) {
    if (declared.has(name)) continue
    ctx.addIssue({
      code: 'custom',
      path: location.path,
      message:
        `${renderedPath}: data-variable names undeclared variable ${JSON.stringify(name)}; ` +
        'declare that variable or remove data-variable to clear this refusal',
    })
  }
  for (const path of slotPaths(location.html)) {
    refineSlotReference({ path, location, renderedPath, recordSlots, ctx })
  }
  for (const issue of motifFormIssues(location.html)) {
    ctx.addIssue({ code: 'custom', path: location.path, message: `${renderedPath}: ${motifIssueMessage(issue)}` })
  }
}

function refineHeadTemplatePlacements(
  locations: { html: string; path: PropertyKey[] }[],
  heads: ReadonlySet<string>,
  ctx: z.RefinementCtx,
): void {
  for (const location of locations) {
    const renderedPath = renderIssuePath(location.path)
    for (const placement of headTemplatePlacements(location.html)) {
      if (!placement.name) {
        ctx.addIssue({
          code: 'custom',
          path: location.path,
          message:
            `${renderedPath}: segnavia:head-template placement has no data-motif-name; ` +
            'add data-motif-name or remove the placement to clear this refusal',
        })
      } else if (!heads.has(placement.name)) {
        ctx.addIssue({
          code: 'custom',
          path: location.path,
          message:
            `${renderedPath}: segnavia:head-template placement names undeclared template ${JSON.stringify(placement.name)}; ` +
            'declare that head template or remove the placement to clear this refusal',
        })
      }
      if (!placement.bounded) {
        ctx.addIssue({
          code: 'custom',
          path: location.path,
          message:
            `${renderedPath}: segnavia:head-template placement for ${JSON.stringify(placement.name)} is unclosed; ` +
            'close the element to clear this refusal',
        })
      }
    }
  }
}

interface DocumentVariableSource {
  variables: (Variable | VariableNode)[]
  headTemplates: (Omit<HeadTemplateNode, 'type'> | HeadTemplateNode)[]
  parentPages: { regions: Record<string, { html: string }> }[]
  children?: DocumentNode[] | undefined
  partNames?: string[] | undefined
  templates?: (Omit<TemplateNode, 'type'> | TemplateNode)[] | undefined
  recordSlotNames?: string[] | undefined
  metadata?: { extra?: Record<string, string> | undefined } | undefined
  kind?: DocumentKind | undefined
  lang?: string | undefined
}

interface VariableRefinement {
  variable: Variable | VariableNode
  index: number
  document: DocumentVariableSource
  parts: ReadonlySet<string>
  ctx: z.RefinementCtx
}

function refineVariable({ variable, index, document, parts, ctx }: VariableRefinement): void {
  const textVariable = variable.kind === 'text' ? variable : undefined
  if (
    (textVariable?.from === 'part-title' || textVariable?.from === 'part-number') &&
    (document.children !== undefined || document.partNames !== undefined) &&
    !parts.has(textVariable.part)
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['variables', index, 'part'],
      message:
        `${textVariable.from} variable ${JSON.stringify(variable.name)} names unknown part ${JSON.stringify(textVariable.part)}; ` +
        'name an existing part or remove the variable to clear this refusal',
    })
  }
  if (variable.kind !== 'meta') return
  if (document.kind && DOCUMENT_PROFILES[document.kind].metadata.length === 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['variables', index],
      message:
        `meta variable ${JSON.stringify(variable.name)} cannot read metadata because a ${document.kind} document has no metadata; ` +
        'remove the variable or use a book document to clear this refusal',
    })
    return
  }
  if (Object.hasOwn(STANDARD_META_FIELD_READERS, variable.field) || Object.hasOwn(document.metadata?.extra ?? {}, variable.field)) return
  const remedy = metadataExtraKeyAllowed(variable.field)
    ? `declare metadata.extra.${variable.field}`
    : 'use title, subject, or authors, choose a metadata.extra key accepted by DocumentMetadata, or remove the variable'
  ctx.addIssue({
    code: 'custom',
    path: ['variables', index, 'field'],
    message:
      `meta variable ${JSON.stringify(variable.name)} names unknown metadata field ${JSON.stringify(variable.field)}; ` +
      `${remedy} to clear this refusal`,
  })
}

function refineHeadTemplates(
  document: DocumentVariableSource,
  declared: ReadonlySet<string>,
  slots: ReadonlySet<string>,
  ctx: z.RefinementCtx,
): ReadonlySet<string> {
  const heads = new Set(withLibraryEntries(LIBRARY_HEAD_TEMPLATES, document.headTemplates).map((template) => template.name))
  document.headTemplates.forEach((template, index) => {
    template.parts.forEach((part, partIndex) => {
      if ('variable' in part && !declared.has(part.variable))
        ctx.addIssue({
          code: 'custom',
          path: ['headTemplates', index, 'parts', partIndex],
          message:
            `head template names undeclared variable ${JSON.stringify(part.variable)}; ` +
            'declare that variable or remove the part to clear this refusal',
        })
      if ('record' in part && !slots.has(part.record))
        ctx.addIssue({
          code: 'custom',
          path: ['headTemplates', index, 'parts', partIndex],
          message:
            `head template names undeclared record slot ${JSON.stringify(part.record)}; ` +
            'declare that slot on a record template or remove the part to clear this refusal',
        })
    })
  })
  return heads
}

function sectionDeclarations(document: DocumentVariableSource, declared: Set<string>, ctx: z.RefinementCtx): Set<string> {
  const parts = new Set(document.partNames ?? [])
  const kavanas: string[] = []
  if (document.children)
    walkDocumentNodes(document.children, (node) => {
      if (node.type === 'part') parts.add(node.name)
      if (node.type === 'section' && node.opener?.kavana?.trim()) kavanas.push(node.opener.kavana)
    })
  if (kavanas.length) {
    const index = document.variables.findIndex((variable) => variable.name === 'kavana')
    if (index >= 0)
      ctx.addIssue({
        code: 'custom',
        path: ['variables', index, 'name'],
        message: 'opener.kavana supplies the kavana variable; rename or remove the declared variable to clear this refusal',
      })
    declared.add('kavana')
  }
  return parts
}

export function refineDocumentVariables(document: DocumentVariableSource, ctx: z.RefinementCtx): void {
  const declared = new Set(withLibraryEntries(LIBRARY_VARIABLES, document.variables).map((variable) => variable.name))
  const parts = sectionDeclarations(document, declared, ctx)
  const readsDocumentFacts = document.variables.some((variable) => variable.kind === 'meta')
  if (readsDocumentFacts && !intlAcceptsLanguage(document.lang))
    ctx.addIssue({
      code: 'custom',
      path: ['settings', 'lang'],
      message:
        `document language tag ${JSON.stringify(document.lang)} is not accepted by Intl; ` +
        'set a valid BCP 47 lang to clear this refusal',
    })
  document.variables.forEach((variable, index) => {
    refineVariable({ variable, index, document, parts, ctx })
  })
  const templates = document.templates ?? []
  const regionHtml = document.parentPages.flatMap((parent, parentIndex) =>
    Object.entries(parent.regions).map(([name, region]) => ({
      html: region.html,
      path: ['parentPages', parentIndex, 'regions', name],
      region: true,
    })),
  )
  const html = [
    ...contentHtml(document.children ?? []),
    ...templates.flatMap((template, index) =>
      htmlValues({ ...template, type: 'template' }).map((value) => ({ html: value, path: ['templates', index] })),
    ),
    ...regionHtml,
  ]
  const slots = new Set([
    ...templates.flatMap((template) => template.slots?.map((slot) => slot.key) ?? []),
    ...(document.recordSlotNames ?? []),
  ])
  for (const location of html) refineHtmlReferences(location, declared, slots, ctx)
  const heads = refineHeadTemplates(document, declared, slots, ctx)
  refineHeadTemplatePlacements(regionHtml, heads, ctx)
}
