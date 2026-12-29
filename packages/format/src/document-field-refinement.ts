import type { z } from 'zod'
import { profileRefusal } from './document-profile.ts'
import type { NamedFieldsRefinement } from './document-refinement-types.ts'
import { renamedParentRulesFieldIssue } from './parent-rules.ts'

interface UnsupportedDocumentFields {
  rules?: unknown
  templates: readonly { parents?: unknown }[]
}

export function refineUnsupportedDocumentFields(document: UnsupportedDocumentFields, ctx: z.RefinementCtx): void {
  if (document.rules !== undefined) {
    ctx.addIssue({ code: 'custom', ...renamedParentRulesFieldIssue('document field rules', ['rules']) })
  }
  document.templates.forEach((template, index) => {
    if (template.parents !== undefined) {
      ctx.addIssue({ code: 'custom', ...renamedParentRulesFieldIssue('template field parents', ['templates', index, 'parents']) })
    }
  })
}

export function refineNamedFields(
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
