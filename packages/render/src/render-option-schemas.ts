import { DocumentMetadata, Imposition, Limits, OriginApproval, PageWidths, Plan, renderIssuePath } from '@segnavia/format'
import { AsOfZone } from '@segnavia/html'
import { z } from 'zod'
import { DeckPdfOptionsSchema } from './deck-render-option-schemas.ts'
import { DeckVideoOptionsSchema } from './deck-video-option-schema.ts'
import { renderPreflightSchema } from './preflight.ts'
import { protectionSchema } from './protection-options.ts'
import { unknownFirstRenderObject } from './render-option-errors.ts'
import { watermarkSchema } from './watermark-options.ts'

type ImageCall = 'pageImage' | 'coverImage' | 'slideImage'
type SchemaCall = 'bookPdf' | 'bookPlan' | 'pagePdf' | 'pagesPdf' | ImageCall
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
const IMAGE_HOST_PATHS = [...PAGE_PDF_HOST_PATHS, ['proof'] as const] as const
export const PAGE_IMAGE_HOST_PATHS = IMAGE_HOST_PATHS
export const COVER_IMAGE_HOST_PATHS = PAGE_PDF_HOST_PATHS
export const SLIDE_IMAGE_HOST_PATHS = [...IMAGE_HOST_PATHS, ['inline'] as const] as const
type PagePdfHostKey = Extract<(typeof PAGE_PDF_HOST_PATHS)[number], readonly [string]>[0]
type BookPlanHostKey = Extract<(typeof BOOK_PLAN_HOST_PATHS)[number], readonly [string]>[0]
type PageImageHostKey = Extract<(typeof PAGE_IMAGE_HOST_PATHS)[number], readonly [string]>[0]
type CoverImageHostKey = Extract<(typeof COVER_IMAGE_HOST_PATHS)[number], readonly [string]>[0]
type SlideImageHostKey = Extract<(typeof SLIDE_IMAGE_HOST_PATHS)[number], readonly [string]>[0]

export const PAGE_PDF_HOST_OPTION_KEYS = Object.fromEntries(PAGE_PDF_HOST_PATHS.filter((path) => path.length === 1).map(([key]) => [key, true])) as Record<
  PagePdfHostKey,
  true
>
export const BOOK_PDF_HOST_OPTION_KEYS = PAGE_PDF_HOST_OPTION_KEYS
export const BOOK_PLAN_HOST_OPTION_KEYS = Object.fromEntries(BOOK_PLAN_HOST_PATHS.filter((path) => path.length === 1).map(([key]) => [key, true])) as Record<
  BookPlanHostKey,
  true
>
export const PAGE_IMAGE_HOST_OPTION_KEYS = Object.fromEntries(PAGE_IMAGE_HOST_PATHS.filter((path) => path.length === 1).map(([key]) => [key, true])) as Record<
  PageImageHostKey,
  true
>
export const COVER_IMAGE_HOST_OPTION_KEYS = Object.fromEntries(
  COVER_IMAGE_HOST_PATHS.filter((path) => path.length === 1).map(([key]) => [key, true]),
) as Record<CoverImageHostKey, true>
export const SLIDE_IMAGE_HOST_OPTION_KEYS = Object.fromEntries(
  SLIDE_IMAGE_HOST_PATHS.filter((path) => path.length === 1).map(([key]) => [key, true]),
) as Record<SlideImageHostKey, true>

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

function asOfShape(call: SchemaCall) {
  const asOf = unknownFirstRenderObject(
    call,
    ['asOf'],
    { zone: AsOfZone.optional() },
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
    ...asOfShape('bookPdf'),
    watermark: watermarkSchema('bookPdf').optional(),
    plan: planSchema().optional(),
    breaks: breaksSchema('bookPdf'),
  },
  'bookPdf options need to be an object; pass an options object to clear this refusal.',
)

export const BookPlanOptionsSchema = unknownFirstRenderObject(
  'bookPlan',
  [],
  { ...serializableRenderShape('bookPlan'), ...asOfShape('bookPlan'), breaks: breaksSchema('bookPlan') },
  'bookPlan options need to be an object; pass an options object to clear this refusal.',
)

function imageFormat(call: ImageCall) {
  const formats = call === 'coverImage' ? (['png', 'webp'] as const) : (['png', 'jpeg', 'webp'] as const)
  const choices = call === 'coverImage' ? 'png or webp' : 'png, jpeg or webp'
  return z.enum(formats, { error: `${call} options.format needs to be ${choices}; pass one of those formats or omit format to clear this refusal.` }).optional()
}

function imageQuality(call: ImageCall) {
  const message = `${call} options.quality needs to be an array of integer qualities from 0 through 100; pass valid qualities or omit quality to clear this refusal.`
  return z.array(z.number({ error: message }).int({ error: message }).min(0, { error: message }).max(100, { error: message }), { error: message }).optional()
}

function positiveNumber(call: ImageCall, field: 'scale' | 'width') {
  const message = `${call} options.${field} needs to be a positive number; pass a positive number or omit ${field} to clear this refusal.`
  return z.number({ error: message }).positive({ error: message }).optional()
}

function imageShape(call: ImageCall) {
  return {
    format: imageFormat(call),
    omitBackground: booleanOption(call, 'omitBackground'),
    quality: imageQuality(call),
    scale: positiveNumber(call, 'scale'),
    width: positiveNumber(call, 'width'),
    ...serializableRenderShape(call),
    ...asOfShape(call),
    preflight: renderPreflightSchema(call).optional(),
    watermark: watermarkSchema(call).optional(),
  }
}

function imageRefusal(value: Record<string, unknown>): string | undefined {
  return value.omitBackground && value.format === 'jpeg'
    ? "options.omitBackground: JPEG carries no alpha channel; pass format 'png' or 'webp', or remove omitBackground, to clear this refusal"
    : undefined
}

const pageMessage = 'pageImage options.page needs to be a positive integer; pass a 1-based page number to clear this refusal.'
const page = z.number({ error: pageMessage }).int({ error: pageMessage }).positive({ error: pageMessage }).optional()

export const PageImageOptionsSchema = unknownFirstRenderObject(
  'pageImage',
  [],
  { page, ...imageShape('pageImage') },
  'pageImage options need to be an object; pass an options object to clear this refusal.',
  (value) => imageRefusal(value),
)

const coverWidthRefusal = (value: unknown) => `Cover image width is ${String(value)}; use a positive integer pixel width to clear this refusal.`
export const CoverImageWidthSchema = z
  .number({ error: (issue) => coverWidthRefusal(issue.input) })
  .int({ error: (issue) => coverWidthRefusal(issue.input) })
  .positive({ error: (issue) => coverWidthRefusal(issue.input) })

const { scale: _coverScale, width: _coverWidth, ...coverShape } = imageShape('coverImage')
const { format: coverFormat, omitBackground: coverOmitBackground, quality: coverQuality, ...coverSharedShape } = coverShape
export const CoverImageOptionsSchema = unknownFirstRenderObject(
  'coverImage',
  [],
  {
    format: coverFormat,
    omitBackground: coverOmitBackground,
    quality: coverQuality,
    width: CoverImageWidthSchema,
    ...coverSharedShape,
  },
  'coverImage options need to be an object; pass an options object to clear this refusal.',
  (value) => imageRefusal(value),
)

export const SlideImageOptionsSchema = unknownFirstRenderObject(
  'slideImage',
  [],
  imageShape('slideImage'),
  'slideImage options need to be an object; pass an options object to clear this refusal.',
  (value) => imageRefusal(value),
)

export const RENDER_OPTION_SCHEMAS = {
  bookPdf: BookPdfOptionsSchema,
  bookPlan: BookPlanOptionsSchema,
  pagePdf: PagePdfOptionsSchema,
  pagesPdf: PagesPdfOptionsSchema,
  pageImage: PageImageOptionsSchema,
  coverImage: CoverImageOptionsSchema,
  slideImage: SlideImageOptionsSchema,
  deckPdf: DeckPdfOptionsSchema,
  deckVideo: DeckVideoOptionsSchema,
} as const

export type RenderOptionSchemaCall = keyof typeof RENDER_OPTION_SCHEMAS
export type BookPdfDataOptions = z.output<typeof BookPdfOptionsSchema>
export type BookPlanDataOptions = z.output<typeof BookPlanOptionsSchema>
export type PagePdfDataOptions = z.output<typeof PagePdfOptionsSchema>
export type PagesPdfDataOptions = z.output<typeof PagesPdfOptionsSchema>
export type PageImageDataOptions = z.output<typeof PageImageOptionsSchema>
export type CoverImageDataOptions = z.output<typeof CoverImageOptionsSchema>
export type SlideImageDataOptions = z.output<typeof SlideImageOptionsSchema>

export function renderOptionJsonSchemas() {
  return Object.fromEntries(Object.entries(RENDER_OPTION_SCHEMAS).map(([call, schema]) => [call, z.toJSONSchema(schema, { io: 'input' })]))
}
