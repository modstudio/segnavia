import { DocumentMetadata, Imposition, Limits, PAGE_BOXES, PageList, Plan } from '@segnavia/format'
import { z } from 'zod'
import { DeckPdfOptionsSchema } from './deck-render-option-schemas.ts'
import { DeckVideoOptionsSchema } from './deck-video-option-schema.ts'
import { renderPreflightSchema } from './preflight.ts'
import { protectionSchema } from './protection-options.ts'
import { unknownFirstRenderObject } from './render-option-errors.ts'
import {
  asOfShape,
  authoredSharedSchema,
  booleanOption,
  type HostPath,
  hostOptionKeys,
  type SchemaCall,
  serializableRenderShape,
} from './render-option-schema-shared.ts'
import type { RenderCall } from './renderer.ts'
import { watermarkSchema } from './watermark-options.ts'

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
export const PROOF_IMAGE_HOST_PATHS = [['profile']] as const satisfies readonly HostPath[]
export const PDF_PAGE_IMAGE_HOST_PATHS = [] as const satisfies readonly HostPath[]
export const STAMP_PDF_HOST_PATHS = [['assets'], ['assetBudget'], ['fonts']] as const satisfies readonly HostPath[]
export const MERGE_PDFS_HOST_PATHS = [] as const satisfies readonly HostPath[]
export const PAGE_PDF_HOST_OPTION_KEYS = hostOptionKeys(PAGE_PDF_HOST_PATHS)
export const BOOK_PDF_HOST_OPTION_KEYS = PAGE_PDF_HOST_OPTION_KEYS
export const BOOK_PLAN_HOST_OPTION_KEYS = hostOptionKeys(BOOK_PLAN_HOST_PATHS)
export const PAGE_IMAGE_HOST_OPTION_KEYS = hostOptionKeys(PAGE_IMAGE_HOST_PATHS)
export const COVER_IMAGE_HOST_OPTION_KEYS = hostOptionKeys(COVER_IMAGE_HOST_PATHS)
export const SLIDE_IMAGE_HOST_OPTION_KEYS = hostOptionKeys(SLIDE_IMAGE_HOST_PATHS)
export const PROOF_IMAGE_HOST_OPTION_KEYS = hostOptionKeys(PROOF_IMAGE_HOST_PATHS)
export const PDF_PAGE_IMAGE_HOST_OPTION_KEYS = hostOptionKeys(PDF_PAGE_IMAGE_HOST_PATHS)
export const STAMP_PDF_HOST_OPTION_KEYS = hostOptionKeys(STAMP_PDF_HOST_PATHS)
export const MERGE_PDFS_HOST_OPTION_KEYS = hostOptionKeys(MERGE_PDFS_HOST_PATHS)

type ImageCall = Extract<SchemaCall, 'pageImage' | 'coverImage' | 'slideImage'>

function breaksSchema(call: Extract<SchemaCall, 'bookPdf' | 'bookPlan'>) {
  const message = `${call} options.breaks needs to be a list of strings; pass a list of strings or omit breaks to clear this refusal.`
  return z.array(z.string({ error: message }), { error: message }).optional()
}

interface UnionIssue {
  errors?: { message: string; path: PropertyKey[] }[][]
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
  { ...pagePdfShape('pagePdf'), pageList: PageList.optional() },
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
        error:
          'pagesPdf options.skipRefused needs a report function; pass skipRefused: { report(refused) {} }, or omit it to clear this refusal.',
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
    chunks: z
      .literal('parts', {
        error: "bookPdf options.chunks needs to be 'parts'; pass 'parts' or omit chunks to clear this refusal.",
      })
      .optional(),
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
  return z
    .enum(formats, {
      error: `${call} options.format needs to be ${choices}; pass one of those formats or omit format to clear this refusal.`,
    })
    .optional()
}

function imageQuality(call: ImageCall) {
  const message = `${call} options.quality needs to be an array of integer qualities from 0 through 100; pass valid qualities or omit quality to clear this refusal.`
  return z
    .array(z.number({ error: message }).int({ error: message }).min(0, { error: message }).max(100, { error: message }), { error: message })
    .optional()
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

const coverWidthRefusal = (value: unknown) =>
  `Cover image width is ${String(value)}; use a positive integer pixel width to clear this refusal.`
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

const proofFormatMessage =
  'proofImage options.format needs to be png, jpeg or webp; pass one of those formats or omit format to clear this refusal.'
export const ProofImageOptionsSchema = unknownFirstRenderObject(
  'proofImage',
  [],
  { format: z.enum(['png', 'jpeg', 'webp'], { error: proofFormatMessage }).optional() },
  'proofImage options need to be an object; pass an options object to clear this refusal.',
)

const pdfPageMessage = 'pdfPageImage page needs to be a positive integer; pass a 1-based page number to clear this refusal.'
const pdfPageWidthMessage = 'pdfPageImage width needs to be a positive integer; pass a width in whole CSS pixels to clear this refusal.'
const pdfPageBoxMessage =
  'pdfPageImage box needs to be media, crop, bleed, trim or art; pass a supported PDF page box or omit box to clear this refusal.'
export const PdfPageImageOptionsSchema = unknownFirstRenderObject(
  'pdfPageImage',
  [],
  {
    page: z.number({ error: pdfPageMessage }).int({ error: pdfPageMessage }).positive({ error: pdfPageMessage }).optional(),
    box: z.enum(PAGE_BOXES, { error: pdfPageBoxMessage }).optional(),
    width: z.number({ error: pdfPageWidthMessage }).int({ error: pdfPageWidthMessage }).positive({ error: pdfPageWidthMessage }),
    limits: Limits.optional(),
  },
  'pdfPageImage options need to be an object; pass an options object to clear this refusal.',
)

function nonNegativeBound(call: Extract<SchemaCall, 'mergePdfs' | 'stampPdf'>) {
  const message = `${call} boundMs needs to be a non-negative finite number; pass a valid boundMs to clear this refusal.`
  return z.number({ error: message }).nonnegative({ error: message }).optional()
}

const stampSerializable = serializableRenderShape('stampPdf')
export const StampPdfOptionsSchema = unknownFirstRenderObject(
  'stampPdf',
  [],
  {
    origins: stampSerializable.origins,
    watermark: watermarkSchema('stampPdf').optional(),
    protection: protectionSchema('stampPdf').optional(),
    limits: Limits.optional(),
    boundMs: nonNegativeBound('stampPdf'),
  },
  'stampPdf options need to be an object; pass an options object to clear this refusal.',
  (value) =>
    value.watermark === undefined && value.protection === undefined
      ? 'stampPdf needs watermark or protection; pass at least one of options.watermark and options.protection to clear this refusal.'
      : undefined,
)

export const MergePdfsOptionsSchema = unknownFirstRenderObject(
  'mergePdfs',
  [],
  {
    metadata: authoredSharedSchema('mergePdfs', 'metadata', DocumentMetadata),
    limits: Limits.optional(),
    boundMs: nonNegativeBound('mergePdfs'),
    skipRefused: z
      .boolean({ error: 'mergePdfs skipRefused needs to be a boolean; pass true, false, or omit it to clear this refusal.' })
      .optional(),
  },
  'mergePdfs metadata is required; pass options.metadata to clear this refusal.',
  (value) => (value.metadata === undefined ? 'mergePdfs metadata is required; pass options.metadata to clear this refusal.' : undefined),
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
  proofImage: ProofImageOptionsSchema,
  pdfPageImage: PdfPageImageOptionsSchema,
  stampPdf: StampPdfOptionsSchema,
  mergePdfs: MergePdfsOptionsSchema,
} as const satisfies Record<RenderCall, unknown>

export type RenderOptionSchemaCall = keyof typeof RENDER_OPTION_SCHEMAS
export type BookPdfDataOptions = z.output<typeof BookPdfOptionsSchema>
export type BookPlanDataOptions = z.output<typeof BookPlanOptionsSchema>
export type PagePdfDataOptions = z.output<typeof PagePdfOptionsSchema>
export type PagesPdfDataOptions = z.output<typeof PagesPdfOptionsSchema>
export type PageImageDataOptions = z.output<typeof PageImageOptionsSchema>
export type CoverImageDataOptions = z.output<typeof CoverImageOptionsSchema>
export type SlideImageDataOptions = z.output<typeof SlideImageOptionsSchema>
export type ProofImageDataOptions = z.output<typeof ProofImageOptionsSchema>
export type PdfPageImageDataOptions = z.output<typeof PdfPageImageOptionsSchema>
export type StampPdfDataOptions = z.output<typeof StampPdfOptionsSchema>
export type MergePdfsDataOptions = z.output<typeof MergePdfsOptionsSchema>

export function renderOptionJsonSchemas() {
  return Object.fromEntries(Object.entries(RENDER_OPTION_SCHEMAS).map(([call, schema]) => [call, z.toJSONSchema(schema, { io: 'input' })]))
}
