import { Limits, OriginApproval, PageWidths, renderIssuePath } from '@segnavia/format'
import { AsOfZone } from '@segnavia/html'
import { z } from 'zod'
import { unknownFirstRenderObject } from './render-option-errors.ts'

export type SchemaCall =
  | 'bookPdf'
  | 'bookPlan'
  | 'coverImage'
  | 'deckPdf'
  | 'deckVideo'
  | 'mergePdfs'
  | 'pageImage'
  | 'pagePdf'
  | 'pagesPdf'
  | 'pdfPageImage'
  | 'proofImage'
  | 'slideImage'
  | 'stampPdf'
export type HostPath = readonly [string] | readonly [string, string]

type TopLevelHostKey<Paths extends readonly HostPath[]> = Extract<Paths[number], readonly [string]>[0]

export function hostOptionKeys<const Paths extends readonly HostPath[]>(paths: Paths): Record<TopLevelHostKey<Paths>, true> {
  return Object.fromEntries(paths.filter((path) => path.length === 1).map(([key]) => [key, true])) as Record<TopLevelHostKey<Paths>, true>
}

interface UnionIssue {
  errors?: Array<Array<{ code: string; message: string; path: PropertyKey[] }>>
}

export function authoredSharedSchema<T extends z.ZodType>(call: SchemaCall, root: string, schema: T) {
  return z.union([schema, z.never()], {
    error: (issue) => {
      const first = (issue as UnionIssue).errors?.[0]?.[0]
      if (first === undefined) return `${call} options.${root} is invalid; pass a valid ${root} or omit it to clear this refusal.`
      if (first.code === 'custom' || first.code === 'unrecognized_keys') return first.message
      const path = renderIssuePath(['options', root, ...first.path])
      return `${call} ${path} is invalid; pass a valid ${path} or omit ${root} to clear this refusal.`
    },
  })
}

export function stringOption(call: SchemaCall, path: string) {
  return z
    .string({ error: `${call} options.${path} needs to be a string; pass a string or omit ${path} to clear this refusal.` })
    .optional()
}

export function booleanOption(call: SchemaCall, path: string) {
  return z
    .boolean({ error: `${call} options.${path} needs to be a boolean; pass true, false or omit ${path} to clear this refusal.` })
    .optional()
}

export function effectsSchema(call: SchemaCall) {
  const raster = unknownFirstRenderObject(
    call,
    ['effects', 'raster'],
    {
      dpi: z
        .number({
          error: `${call} options.effects.raster.dpi needs to be a number; pass a number or omit effects.raster.dpi to clear this refusal.`,
        })
        .optional(),
      quality: z
        .number({
          error: `${call} options.effects.raster.quality needs to be a number; pass a number or omit effects.raster.quality to clear this refusal.`,
        })
        .optional(),
    },
    `${call} options.effects.raster needs to be an object; pass an object or omit effects.raster to clear this refusal.`,
  )
  const object = unknownFirstRenderObject(
    call,
    ['effects'],
    { raster: raster.optional() },
    `${call} options.effects needs to be false or an object; pass false, an object or omit effects to clear this refusal.`,
  )
  return z
    .union([z.literal(false), object], {
      error: `${call} options.effects needs to be false or an object; pass false, an object or omit effects to clear this refusal.`,
    })
    .optional()
}

export function serializableRenderShape(call: SchemaCall) {
  return {
    edition: stringOption(call, 'edition'),
    origins: z
      .array(OriginApproval, {
        error: `${call} options.origins needs to be an array of origin approvals; pass an array or omit origins to clear this refusal.`,
      })
      .optional(),
    css: stringOption(call, 'css'),
    limits: Limits.optional(),
    boundMs: z
      .number({ error: `${call} options.boundMs needs to be a number; pass a number or omit boundMs to clear this refusal.` })
      .optional(),
    waitForPageReady: booleanOption(call, 'waitForPageReady'),
    preferCssPageSize: booleanOption(call, 'preferCssPageSize'),
    pageWidths: PageWidths.optional(),
    effects: effectsSchema(call),
  }
}

export function asOfShape(call: SchemaCall) {
  const asOf = unknownFirstRenderObject(
    call,
    ['asOf'],
    { zone: AsOfZone.optional() },
    `${call} options.asOf needs to be an object; pass an object or omit asOf to clear this refusal.`,
  )
  return { moment: z.number({ error: 'moment must be finite epoch milliseconds.' }).optional(), asOf: asOf.optional() }
}
