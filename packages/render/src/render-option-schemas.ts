import { DocumentMetadata, Imposition, Limits } from '@segnavia/format'
import { z } from 'zod'
import { RenderRefusedError } from './errors.ts'
import { parseComposedRenderOptions } from './options.ts'
import { parsePdfOptions } from './protection-options.ts'
import { renderOptionError, renderOptionRefusal } from './render-option-errors.ts'
import { refuseUnknownOptions } from './render-option-keys.ts'
import type { PagePdfOptions, PagesPdfOptions } from './renderer.ts'
import { parseWatermarkOption } from './watermark-options.ts'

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
  pageWidths: z.unknown().optional(),
  effects: z.union([z.literal(false), z.strictObject({ raster: z.strictObject({ dpi: z.number().optional(), quality: z.number().optional() }).optional() })]).optional(),
  moment: z.number().optional(),
  asOf: z.strictObject({ zone: z.string().optional() }).optional(),
  preflight: z.strictObject({ profile: z.unknown().optional() }).optional(),
}

const pagePdfShape = {
  ...serializableRenderShape,
  protection: z.unknown().optional(),
  watermark: z.unknown().optional(),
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
  .strictObject({ ...pagePdfShape, imposition: Imposition.optional(), skipRefused: z.literal(false).optional() }, { error: renderOptionError('pagesPdf') })
  .superRefine(refinePageOptions('pagesPdf'))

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

export function parseRenderCallOptions(call: 'pagePdf', value: PagePdfOptions): ReturnType<typeof parseComposedRenderOptions<PagePdfOptions>>
export function parseRenderCallOptions(call: 'pagesPdf', value: PagesPdfOptions): ReturnType<typeof parseComposedRenderOptions<PagesPdfOptions>>
export function parseRenderCallOptions(call: RenderOptionSchemaCall, value: PagePdfOptions | PagesPdfOptions) {
  refuseUnknownOptions(call, value)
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
    { ...parsed, ...(result.data.metadata === undefined ? {} : { metadata: result.data.metadata }), ...(call === 'pagesPdf' ? { imposition: result.data.imposition } : {}) },
    call,
  )
}

export function renderOptionJsonSchemas() {
  return Object.fromEntries(Object.entries(RENDER_OPTION_SCHEMAS).map(([call, schema]) => [call, z.toJSONSchema(schema, { io: 'input' })]))
}
