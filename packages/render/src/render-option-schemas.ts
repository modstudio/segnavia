import { DocumentMetadata, Imposition, Limits, PageWidths, resolvePreflightProfile } from '@segnavia/format'
import { z } from 'zod'
import { RenderRefusedError } from './errors.ts'
import { parseComposedRenderOptions } from './options.ts'
import { parsePdfOptions, protectionSchema } from './protection-options.ts'
import { refuseUnknownRenderOptions, renderOptionError, renderOptionRefusal } from './render-option-errors.ts'
import type { PagePdfOptions, PagesPdfOptions, ParsedPagePdfOptions, ParsedPagesPdfOptions } from './renderer.ts'
import { parseWatermarkOption, watermarkSchema } from './watermark-options.ts'

const serializableRenderShape = {
  edition: z.string().optional(),
  origins: z
    .array(z.strictObject({ origin: z.string(), kinds: z.array(z.enum(['script', 'style', 'font', 'image', 'media'])), pathname: z.string().optional() }))
    .optional(),
  css: z.string().optional(),
  limits: Limits.optional(),
  boundMs: z.number().optional(),
  waitForPageReady: z.boolean().optional(),
  preferCssPageSize: z.boolean().optional(),
  pageWidths: PageWidths.optional(),
  effects: z
    .union([z.literal(false), z.strictObject({ raster: z.strictObject({ dpi: z.number().optional(), quality: z.number().optional() }).optional() })])
    .optional(),
  moment: z.number().optional(),
  asOf: z.strictObject({ zone: z.string().optional() }).optional(),
  preflight: z
    .strictObject({ profile: z.unknown().optional() })
    .superRefine((value, ctx) => {
      try {
        resolvePreflightProfile(value.profile as never)
      } catch (error) {
        ctx.addIssue({ code: 'custom', path: ['profile'], message: error instanceof Error ? error.message : String(error) })
      }
    })
    .optional(),
}

const pagePdfShape = {
  ...serializableRenderShape,
  protection: protectionSchema('pagePdf').optional(),
  watermark: watermarkSchema('pagePdf').optional(),
  metadata: DocumentMetadata.optional(),
}

function refinePageOptions(call: 'pagePdf' | 'pagesPdf') {
  return (value: Record<string, unknown>, ctx: z.RefinementCtx): void => {
    try {
      parseWatermarkOption(parsePdfOptions(value, call), call)
    } catch (error) {
      ctx.addIssue({ code: 'custom', message: error instanceof Error ? error.message : String(error) })
    }
  }
}

export const PagePdfOptionsSchema = z.strictObject(pagePdfShape, { error: renderOptionError('pagePdf') }).superRefine(refinePageOptions('pagePdf'))
export const PagesPdfOptionsSchema = z
  .strictObject(
    {
      ...pagePdfShape,
      protection: protectionSchema('pagesPdf').optional(),
      watermark: watermarkSchema('pagesPdf').optional(),
      imposition: Imposition.optional(),
      skipRefused: z.literal(false).optional(),
    },
    { error: renderOptionError('pagesPdf') },
  )
  .superRefine(refinePageOptions('pagesPdf'))

export const PAGE_PDF_HOST_OPTION_KEYS = {
  newId: true,
  assets: true,
  assetBudget: true,
  fonts: true,
  fontSource: true,
  brandSource: true,
  fontLoad: true,
  progress: true,
  localFonts: true,
  beforeOutput: true,
  slots: true,
  placements: true,
  overflow: true,
  marks: true,
  press: true,
  anchors: true,
  motifs: true,
} as const

const PAGE_PDF_METHOD_KEYS = { ...Object.fromEntries(Object.keys(PagePdfOptionsSchema.shape).map((key) => [key, true] as const)), ...PAGE_PDF_HOST_OPTION_KEYS }
const PAGES_PDF_METHOD_KEYS = {
  ...Object.fromEntries(Object.keys(PagesPdfOptionsSchema.shape).map((key) => [key, true] as const)),
  ...PAGE_PDF_HOST_OPTION_KEYS,
}

export const RENDER_OPTION_SCHEMAS = {
  pagePdf: PagePdfOptionsSchema,
  pagesPdf: PagesPdfOptionsSchema,
} as const

export type RenderOptionSchemaCall = keyof typeof RENDER_OPTION_SCHEMAS
export type PagePdfDataOptions = z.input<typeof PagePdfOptionsSchema>
export type PagesPdfDataOptions = z.input<typeof PagesPdfOptionsSchema>

const DATA_KEYS = new Set([
  'edition',
  'origins',
  'css',
  'limits',
  'boundMs',
  'waitForPageReady',
  'preferCssPageSize',
  'pageWidths',
  'effects',
  'moment',
  'asOf',
  'preflight',
  'protection',
  'watermark',
  'metadata',
])

function dataOptions(call: RenderOptionSchemaCall, value: Record<string, unknown>): Record<string, unknown> {
  const keys = call === 'pagesPdf' ? new Set([...DATA_KEYS, 'imposition', 'skipRefused']) : DATA_KEYS
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => keys.has(key))
      .map(([key, held]) => {
        if (key === 'skipRefused' && held !== false) return [key, undefined]
        if ((key === 'asOf' || key === 'preflight' || key === 'effects') && held && typeof held === 'object' && !Array.isArray(held)) {
          return [key, Object.fromEntries(Object.entries(held).filter(([nested]) => nested !== 'report'))]
        }
        return [key, held]
      }),
  )
}

export function parseRenderCallOptions(call: 'pagePdf', value: PagePdfOptions): ParsedPagePdfOptions
export function parseRenderCallOptions(call: 'pagesPdf', value: PagesPdfOptions): ParsedPagesPdfOptions
export function parseRenderCallOptions(call: RenderOptionSchemaCall, value: PagePdfOptions | PagesPdfOptions): ParsedPagePdfOptions | ParsedPagesPdfOptions
export function parseRenderCallOptions(call: RenderOptionSchemaCall, value: PagePdfOptions | PagesPdfOptions) {
  refuseUnknownRenderOptions(call, value, call === 'pagePdf' ? PAGE_PDF_METHOD_KEYS : PAGES_PDF_METHOD_KEYS)
  const source = value as Record<string, unknown>
  const schema = RENDER_OPTION_SCHEMAS[call]
  const result = schema.safeParse(dataOptions(call, source))
  if (!result.success) throw renderOptionRefusal(result.error)
  const skipRefused = call === 'pagesPdf' ? (value as PagesPdfOptions).skipRefused : undefined
  if (call === 'pagesPdf' && skipRefused !== undefined && skipRefused !== false && typeof skipRefused.report !== 'function') {
    throw new RenderRefusedError(
      'pagesPdf options.skipRefused needs a report function; pass skipRefused: { report(refused) {} }, or omit it to clear this refusal.',
    )
  }
  const normalized = call === 'pagesPdf' && skipRefused === false ? { ...value, skipRefused: undefined } : value
  const parsed = parsePdfOptions(parseComposedRenderOptions(normalized, true), call)
  return parseWatermarkOption(
    {
      ...parsed,
      ...(result.data.metadata === undefined ? {} : { metadata: result.data.metadata }),
      ...(call === 'pagesPdf' ? { imposition: (result.data as z.input<typeof PagesPdfOptionsSchema>).imposition } : {}),
    },
    call,
  ) as ParsedPagePdfOptions | ParsedPagesPdfOptions
}

export function renderOptionJsonSchemas() {
  return Object.fromEntries(Object.entries(RENDER_OPTION_SCHEMAS).map(([call, schema]) => [call, z.toJSONSchema(schema, { io: 'input' })]))
}
