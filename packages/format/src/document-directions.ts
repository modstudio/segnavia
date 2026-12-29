import { z } from 'zod'
import { closedObject } from './closed-object.ts'
import type { DocumentShapeValue } from './document.ts'
import { editionHtml } from './document-edition-refinement.ts'
import { nextTagAttributes } from './document-variable-html.ts'
import { refineLibraryNames } from './library-names.ts'

const DirectionType = closedObject({
  name: z.string().trim().min(1),
  label: z.string().optional(),
  marker: z.string().optional(),
  style: z.string().optional(),
})

export const DirectionTypes = z.array(DirectionType).superRefine((types, ctx) => {
  refineLibraryNames('direction type', types, ctx)
})

export const DirectionLayout = closedObject({
  columns: z.number().int().min(2).max(6).default(3),
  centerWhenSingle: z.boolean().default(true),
  unevenLimit: z.number().gt(1).optional(),
})

export function refineDirections(document: DocumentShapeValue, ctx: z.RefinementCtx): void {
  const declared = new Set(document.directionTypes?.map(({ name }) => name))
  for (const { html, path } of editionHtml(document)) {
    if (!/data-segnavia-(role|type)\b/i.test(html)) continue
    for (let tag = nextTagAttributes(html, 0); tag; tag = nextTagAttributes(html, tag.next)) {
      const role = tag.attributes.find(({ name }) => name.toLowerCase() === 'data-segnavia-role')
      const type = tag.attributes.find(({ name }) => name.toLowerCase() === 'data-segnavia-type')
      if (!role && !type) continue
      let message: string
      if (role?.value !== 'direction') {
        message = role
          ? `Unknown role ${JSON.stringify(role.value)}. Use direction or remove data-segnavia-role to clear this refusal.`
          : 'A direction type needs data-segnavia-role="direction". Add the role or remove data-segnavia-type to clear this refusal.'
      } else if (!type?.value || !declared.has(type.value)) {
        message = `Undeclared direction type ${JSON.stringify(type?.value ?? '')}. Declare it in directionTypes or name a declared type to clear this refusal.`
      } else continue
      ctx.addIssue({ code: 'custom', path, message })
    }
  }
}
