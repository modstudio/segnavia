import type { z } from 'zod'
import { includes } from './closed-object.ts'
import type { DocumentProfile } from './document.ts'
import type { DocumentNode } from './document-nodes.ts'
import { type DocumentKind, matchesChildForms, profileRefusal } from './document-profile.ts'
import { renamedParentRulesFieldIssue } from './parent-rules.ts'
import { refineRecords } from './record-refinement.ts'
import { plainText } from './text-run.ts'

type Path = (string | number)[]

export function walkDocumentNodes(nodes: DocumentNode[], visit: (node: DocumentNode, path: Path) => void, path: Path = ['children']): void {
  nodes.forEach((node, index) => {
    const nodePath = [...path, index]
    visit(node, nodePath)
    if ('children' in node && node.children !== undefined) walkDocumentNodes(node.children, visit, [...nodePath, 'children'])
  })
}

interface PageRefinement {
  node: Extract<DocumentNode, { type: 'page' }>
  path: Path
  kind: DocumentKind
  profile: DocumentProfile
  ctx: z.RefinementCtx
}

function refinePage({ node, path, kind, profile, ctx }: PageRefinement): void {
  for (const field of ['body', 'template', 'regions'] as const) {
    if (node[field] !== undefined && !includes(profile.pageFields, field)) {
      ctx.addIssue({ code: 'custom', path: [...path, field], message: profileRefusal(field, kind, profile.pageFields, 'page field') })
    }
  }
}

export const PROFILED_SECTION_FIELDS = [
  'styleSet',
  'opener',
  'title',
  'contentsLabel',
  'subtitle',
  'contents',
  'contentsDepth',
  'opens',
  'numbering',
  'number',
  'parentRules',
  'pageGeometry',
  'template',
  'orientation',
] as const
export const UNRESTRICTED_SECTION_FIELDS = ['dir', 'lang'] as const

function refineSection(node: Extract<DocumentNode, { type: 'section' }>, path: Path, profile: DocumentProfile, ctx: z.RefinementCtx): void {
  if (node.opener) {
    if (!plainText(node.title)?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: [...path, 'title'],
        message: 'an opener needs a section title; provide a non-blank section.title or remove opener to clear this refusal',
      })
    }
    if (node.children[0]?.type !== 'flow' || !includes(profile.sectionFields, 'opener')) {
      ctx.addIssue({
        code: 'custom',
        path: [...path, 'opener'],
        message: 'an opener needs a flowing book section; use a book section with one flow child or remove opener to clear this refusal',
      })
    }
  }
  if (node.parents !== undefined) {
    ctx.addIssue({ code: 'custom', ...renamedParentRulesFieldIssue('section field parents', [...path, 'parents']) })
  }
  for (const field of PROFILED_SECTION_FIELDS) {
    if (node[field] === undefined || includes(profile.sectionFields, field)) continue
    const remedy = Object.entries(profile.sectionFieldRemedies).find(([key]) => key === field)?.[1]
    const message = remedy ?? `section field ${field} is not yet supported; remove it to clear this refusal`
    ctx.addIssue({ code: 'custom', path: [...path, field], message })
  }
  if (profile.sectionChildren) {
    const matches = matchesChildForms(node.children, profile.sectionChildren.forms)
    if (!matches) ctx.addIssue({ code: 'custom', path: [...path, 'children'], message: profile.sectionChildren.message })
  }
}

function refineContents(node: Extract<DocumentNode, { type: 'contents' }>, path: Path, ctx: z.RefinementCtx): void {
  if (node.parents !== undefined) {
    ctx.addIssue({ code: 'custom', ...renamedParentRulesFieldIssue('contents field parents', [...path, 'parents']) })
  }
}

function refinePart(node: Extract<DocumentNode, { type: 'part' }>, path: Path, ctx: z.RefinementCtx): void {
  if (node.parents !== undefined) {
    ctx.addIssue({ code: 'custom', ...renamedParentRulesFieldIssue('part field parents', [...path, 'parents']) })
  }
}

export function refineDocumentNodes(
  document: Parameters<typeof refineRecords>[0] & { kind: DocumentKind },
  profile: DocumentProfile,
  ctx: z.RefinementCtx,
): void {
  walkDocumentNodes(document.children, (node, path) => {
    if (!includes(profile.children, node.type)) {
      ctx.addIssue({ code: 'custom', path: [...path, 'type'], message: profileRefusal(node.type, document.kind, profile.children) })
    }
    if (node.type === 'page') refinePage({ node, path, kind: document.kind, profile, ctx })
    if (node.type === 'section') refineSection(node, path, profile, ctx)
    if (node.type === 'part') refinePart(node, path, ctx)
    if (node.type === 'contents') refineContents(node, path, ctx)
  })
  refineRecords(document, ctx)
}
