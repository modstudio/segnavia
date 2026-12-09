import { DocumentMetadata, Imposition, Limits, OriginApproval, PageWidths, Plan, renderIssuePath, Zone } from '@segnavia/format'
import { z } from 'zod'
import { renderPreflightSchema } from './preflight.ts'
import { protectionSchema } from './protection-options.ts'
import { unknownFirstRenderObject } from './render-option-errors.ts'
import { watermarkSchema } from './watermark-options.ts'

type SchemaCall = 'bookPdf' | 'bookPlan' | 'pagePdf' | 'pagesPdf'
export type HostPath = readonly [string] | readonly [string, string]

export const PAGE_PDF_HOST_PATHS = [
  ['newId'],
  ['assets'],
  ['assetBudget'],
  ['fonts'],
  ['fontSource'],
  ['brandSource'],
  ['fontLoad'],
  ['progress'],
  ['localFonts'],
  ['beforeOutput'],
  ['slots'],
  ['placements'],
  ['overflow'],
  ['marks'],
  ['press'],
  ['anchors'],
  ['motifs'],
  ['asOf', 'report'],
  ['effects', 'report'],
  ['preflight', 'report'],
] as const satisfies readonly HostPath[]

export const PAGES_PDF_HOST_PATHS = [...PAGE_PDF_HOST_PATHS, ['skipRefused', 'report'] as const] as const
export const BOOK_PDF_HOST_PATHS = PAGE_PDF_HOST_PATHS
export const BOOK_PLAN_HOST_PATHS = PAGE_PDF_HOST_PATHS.filter(([key]) => key !== 'preflight')
type PagePdfHostKey = Extract<(typeof PAGE_PDF_HOST_PATHS)[number], readonly [string]>[0]
type BookPlanHostKey = Extract<(typeof BOOK_PLAN_HOST_PATHS)[number], readonly [string]>[0]

export const PAGE_PDF_HOST_OPTION_KEYS = Object.fromEntries(PAGE_PDF_HOST_PATHS.filter((path) => path.length === 1).map(([key]) => [key, true])) as Record<
  PagePdfHostKey,
  true
>
export const BOOK_PDF_HOST_OPTION_KEYS = PAGE_PDF_HOST_OPTION_KEYS
export const BOOK_PLAN_HOST_OPTION_KEYS = Object.fromEntries(BOOK_PLAN_HOST_PATHS.filter((path) => path.length === 1).map(([key]) => [key, true])) as Record<
  BookPlanHostKey,
  true
>

interface UnionIssue {
  errors?: Array<Array<{ code: string; message: string; path: PropertyKey[] }>>
}

function authoredSharedSchema<T extends z.ZodType>(call: SchemaCall, root: string, schema: T) {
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

function stringOption(call: SchemaCall, path: string) {
  return z.string({ error: `${call} options.${path} needs to be a string; pass a string or omit ${path} to clear this refusal.` }).optional()
}

function booleanOption(call: SchemaCall, path: string) {
  return z.boolean({ error: `${call} options.${path} needs to be a boolean; pass true, false or omit ${path} to clear this refusal.` }).optional()
}

function effectsSchema(call: SchemaCall) {
  const raster = unknownFirstRenderObject(
    call,
    ['effects', 'raster'],
    {
      dpi: z
        .number({ error: `${call} options.effects.raster.dpi needs to be a number; pass a number or omit effects.raster.dpi to clear this refusal.` })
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

function serializableRenderShape(call: SchemaCall) {
  return {
    edition: stringOption(call, 'edition'),
    origins: z
      .array(OriginApproval, {
        error: `${call} options.origins needs to be an array of origin approvals; pass an array or omit origins to clear this refusal.`,
      })
      .optional(),
    css: stringOption(call, 'css'),
    limits: Limits.optional(),
    boundMs: z.number({ error: `${call} options.boundMs needs to be a number; pass a number or omit boundMs to clear this refusal.` }).optional(),
    waitForPageReady: booleanOption(call, 'waitForPageReady'),
    preferCssPageSize: booleanOption(call, 'preferCssPageSize'),
    pageWidths: PageWidths.optional(),
    effects: effectsSchema(call),
  }
}

function asOfShape(call: SchemaCall, validateZone = false) {
  const zoneRefusal = (input: unknown) => `asOf.zone must be a time zone accepted by Intl.DateTimeFormat; change ${JSON.stringify(input)} to an accepted zone.`
  const stringZone = validateZone ? z.string({ error: (issue) => zoneRefusal(issue.input) }).optional() : stringOption(call, 'asOf.zone')
  const zone = validateZone
    ? stringZone.refine((value) => value === undefined || Zone.safeParse(value).success, {
        error: (issue) => zoneRefusal(issue.input),
      })
    : stringZone
  const asOf = unknownFirstRenderObject(
    call,
    ['asOf'],
    { zone },
    `${call} options.asOf needs to be an object; pass an object or omit asOf to clear this refusal.`,
  )
  return { moment: z.number({ error: 'moment must be finite epoch milliseconds.' }).optional(), asOf: asOf.optional() }
}

function breaksSchema(call: Extract<SchemaCall, 'bookPdf' | 'bookPlan'>) {
  const message = `${call} options.breaks needs to be a list of strings; pass a list of strings or omit breaks to clear this refusal.`
  return z.array(z.string({ error: message }), { error: message }).optional()
}

function planSchema() {
  return z.union([Plan, z.never()], {
    error: (issue) => {
      const first = (issue as UnionIssue).errors?.[0]?.[0]
      if (first === undefined) return 'plan: the saved plan is invalid; compute a new plan to clear this refusal'
      return `${first.path.join('.') || 'plan'}: ${first.message}`
    },
  })
}

function pagePdfShape(call: Extract<SchemaCall, 'pagePdf' | 'pagesPdf'>) {
  return {
    ...serializableRenderShape(call),
    ...asOfShape(call),
    preflight: renderPreflightSchema(call).optional(),
    protection: protectionSchema(call).optional(),
    watermark: watermarkSchema(call).optional(),
    metadata: authoredSharedSchema(call, 'metadata', DocumentMetadata).optional(),
  }
}

export const PagePdfOptionsSchema = unknownFirstRenderObject(
  'pagePdf',
  [],
  pagePdfShape('pagePdf'),
  'pagePdf options need to be an object; pass an options object to clear this refusal.',
)

export const PagesPdfOptionsSchema = unknownFirstRenderObject(
  'pagesPdf',
  [],
  {
    ...pagePdfShape('pagesPdf'),
    imposition: authoredSharedSchema('pagesPdf', 'imposition', Imposition).optional(),
    skipRefused: z
      .literal(false, {
        error: 'pagesPdf options.skipRefused needs a report function; pass skipRefused: { report(refused) {} }, or omit it to clear this refusal.',
      })
      .transform(() => undefined)
      .optional(),
  },
  'pagesPdf options need to be an object; pass an options object to clear this refusal.',
)

export const BookPdfOptionsSchema = unknownFirstRenderObject(
  'bookPdf',
  [],
  {
    ...serializableRenderShape('bookPdf'),
    preflight: renderPreflightSchema('bookPdf').optional(),
    protection: protectionSchema('bookPdf').optional(),
    ...asOfShape('bookPdf', true),
    watermark: watermarkSchema('bookPdf').optional(),
    plan: planSchema().optional(),
    breaks: breaksSchema('bookPdf'),
  },
  'bookPdf options need to be an object; pass an options object to clear this refusal.',
)

export const BookPlanOptionsSchema = unknownFirstRenderObject(
  'bookPlan',
  [],
  { ...serializableRenderShape('bookPlan'), ...asOfShape('bookPlan', true), breaks: breaksSchema('bookPlan') },
  'bookPlan options need to be an object; pass an options object to clear this refusal.',
)

export const RENDER_OPTION_SCHEMAS = {
  bookPdf: BookPdfOptionsSchema,
  bookPlan: BookPlanOptionsSchema,
  pagePdf: PagePdfOptionsSchema,
  pagesPdf: PagesPdfOptionsSchema,
} as const

export type RenderOptionSchemaCall = keyof typeof RENDER_OPTION_SCHEMAS
export type BookPdfDataOptions = z.output<typeof BookPdfOptionsSchema>
export type BookPlanDataOptions = z.output<typeof BookPlanOptionsSchema>
export type PagePdfDataOptions = z.output<typeof PagePdfOptionsSchema>
export type PagesPdfDataOptions = z.output<typeof PagesPdfOptionsSchema>

export function renderOptionJsonSchemas() {
  return Object.fromEntries(Object.entries(RENDER_OPTION_SCHEMAS).map(([call, schema]) => [call, z.toJSONSchema(schema, { io: 'input' })]))
}
