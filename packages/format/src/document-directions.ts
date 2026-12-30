import { z } from 'zod'
import { closedObject } from './closed-object.ts'
import type { DocumentShapeValue } from './document.ts'
import { documentHtmlLocations } from './document-html.ts'
import { nextTagAttributes } from './document-variable-html.ts'
import { refineLibraryNames } from './library-names.ts'
import { Dimension, HexColor, TokenReference } from './style-sheet.ts'

const PictureMarker = closedObject({
  baselineShift: Dimension.optional(),
  src: z.string().trim().min(1),
  alt: z.string().trim().min(1),
  height: Dimension.refine(({ value }) => value > 0, {
    error: 'a marker height must be above zero; use a positive value or leave it out to clear this refusal',
  }).optional(),
})

const RuleSize = Dimension.refine(({ value }) => value >= 0, {
  error: 'rule sizes cannot be negative; use zero or a positive value to clear this refusal',
})

const DirectionRule = closedObject({
  color: z.union([TokenReference, HexColor]),
  width: RuleSize,
  offset: RuleSize.optional(),
})

const DirectionType = closedObject({
  name: z.string().trim().min(1),
  label: z.string().optional(),
  marker: z.union([z.string(), PictureMarker]).optional(),
  style: z.string().optional(),
})

const DirectionTypes = z.array(DirectionType).superRefine((types, ctx) => {
  refineLibraryNames('direction type', types, ctx)
})

export const DIRECTION_COLUMN_MIN = 2
export const DIRECTION_COLUMN_MAX = 6

const DirectionLayout = closedObject({
  // `flow` leaves each marked direction where it is in the text: no columns, table or centering.
  arrangement: z.enum(['columns', 'flow']).default('columns'),
  columns: z.number().int().min(DIRECTION_COLUMN_MIN).max(DIRECTION_COLUMN_MAX).default(3),
  centerWhenSingle: z.boolean().default(true),
  unevenLimit: z.number().gt(1).optional(),
  ruleAbove: DirectionRule.optional(),
  ruleBelow: DirectionRule.optional(),
})

export const defaultDirectionLayout = DirectionLayout.parse({})

export const directionFields = {
  directionTypes: DirectionTypes.optional(),
  directionLayout: DirectionLayout.optional(),
}

function roleIssue(tag: NonNullable<ReturnType<typeof nextTagAttributes>>, declared: Set<string>): string | undefined {
  const role = tag.attributes.find(({ name }) => name.toLowerCase() === 'data-segnavia-role')
  const type = tag.attributes.find(({ name }) => name.toLowerCase() === 'data-segnavia-type')
  if (!role && !type) return undefined
  if (!role)
    return 'A direction type needs data-segnavia-role="direction". Add the role or remove data-segnavia-type to clear this refusal.'
  if (role.value !== 'direction') {
    return `Unknown role ${JSON.stringify(role.value)}. Use direction or remove data-segnavia-role to clear this refusal.`
  }
  if (!type?.value || !declared.has(type.value)) {
    return (
      `Undeclared direction type ${JSON.stringify(type?.value ?? '')}. ` +
      'Declare it in directionTypes or name a declared type to clear this refusal.'
    )
  }
  return undefined
}

export function refinePassages(document: DocumentShapeValue, ctx: z.RefinementCtx): void {
  const declared = new Set(document.directionTypes?.map(({ name }) => name))
  for (const { html, path, fieldPath, region } of documentHtmlLocations(document)) {
    if (region || fieldPath.at(-1) === 'notes') continue
    if (!/data-segnavia-(role|type)\b/i.test(html)) continue
    for (let tag = nextTagAttributes(html, 0); tag; tag = nextTagAttributes(html, tag.next)) {
      const message = roleIssue(tag, declared)
      if (message) ctx.addIssue({ code: 'custom', path, message })
    }
  }
}
