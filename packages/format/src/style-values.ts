import { z } from 'zod'
import { closedObject } from './closed-object.ts'

export const STYLE_NAME = /^[a-z][a-z0-9-]*$/
export const StyleName = z
  .string()
  .regex(STYLE_NAME, 'names must start with a lowercase letter and contain only lowercase letters, digits and hyphens')

export const HexColor = z.string().regex(/^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i, 'colors must be #rgb, #rrggbb or #rrggbbaa')
export type HexColor = z.infer<typeof HexColor>

export const Dimension = closedObject({
  value: z.number(),
  unit: z.enum(['pt', 'px', 'mm', 'cm', 'in', 'em', 'rem']),
})
export type Dimension = z.infer<typeof Dimension>

export const TokenReference = closedObject({ token: StyleName })
export type TokenReference = z.infer<typeof TokenReference>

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

export const DirectionRule = closedObject({
  color: z.union([TokenReference, HexColor]),
  width: RuleSize,
  offset: RuleSize.optional(),
})

export const DirectionMarker = z.union([z.string(), PictureMarker])
