import { z } from 'zod'
import { RenderRefusedError } from './errors.ts'
import { renderOptionRefusal, unknownFirstRenderObject } from './render-option-errors.ts'
import type { RenderCall } from './renderer.ts'

export type WatermarkPosition = 'start' | 'center' | 'end'
type WatermarkRenderCall = Exclude<RenderCall, 'bookPlan' | 'proofImage'>

function refusalMessage(field: string, need: string): string {
  return `The watermark ${field} ${need}; change watermark.${field} or omit the watermark to clear this refusal.`
}

function stringField(field: string) {
  return z.string({ error: refusalMessage(field, 'needs to be a string') }).optional()
}

function unitField(field: string) {
  const message = refusalMessage(field, 'needs to be greater than 0 and no greater than 1')
  return z.number({ error: message }).gt(0, { error: message }).lte(1, { error: message }).optional()
}

const watermarkPages = z
  .union(
    [
      z.literal('all'),
      z.array(
        z.number({ error: refusalMessage('pages', 'needs only integer physical page numbers of 1 or more') }).int({
          error: refusalMessage('pages', 'needs only integer physical page numbers of 1 or more'),
        }),
      ),
    ],
    { error: refusalMessage('pages', 'needs to be all or an array of physical page numbers') },
  )
  .refine((value) => value === 'all' || value.every((page) => page >= 1), {
    error: refusalMessage('pages', 'needs only integer physical page numbers of 1 or more'),
  })
  .optional()

function watermarkPositionSchema(call: WatermarkRenderCall) {
  const axis = (name: string) =>
    z.enum(['start', 'center', 'end'], { error: refusalMessage(`position.${name}`, 'needs to be start, center or end') }).optional()
  return unknownFirstRenderObject(
    call,
    ['watermark', 'position'],
    { inline: axis('inline'), block: axis('block') },
    refusalMessage('position', 'needs to be an object'),
  )
}

function watermarkFont() {
  return z
    .string({ error: refusalMessage('font', 'needs to be a string') })
    .refine((value) => !value.includes('"') && !value.includes("'"), {
      error:
        'The watermark.font field may not contain quotes; give family names without quotes; they are quoted for you. Change watermark.font or omit the watermark to clear this refusal.',
    })
    .refine((value) => value.split(',').every((family) => family.trim() !== ''), {
      error: refusalMessage('font', 'needs a non-empty family name on each side of a comma'),
    })
    .optional()
}

export function watermarkSchema(call: WatermarkRenderCall) {
  const rotationMessage = refusalMessage('rotation', 'needs to be a finite number of degrees or diagonal')
  return unknownFirstRenderObject(
    call,
    ['watermark'],
    {
      text: stringField('text'),
      image: stringField('image'),
      lang: stringField('lang'),
      dir: z.enum(['ltr', 'rtl', 'auto'], { error: refusalMessage('dir', 'needs to be ltr, rtl or auto') }).optional(),
      font: watermarkFont(),
      color: stringField('color'),
      opacity: unitField('opacity'),
      rotation: z.union([z.number({ error: rotationMessage }), z.literal('diagonal')], { error: rotationMessage }).optional(),
      size: unitField('size'),
      position: watermarkPositionSchema(call).optional(),
      pages: watermarkPages,
    },
    refusalMessage('option', 'needs to be an object'),
    (value) =>
      (value.text === undefined) === (value.image === undefined)
        ? 'The watermark needs exactly one of text or image; pass one and remove the other, or omit the watermark, to clear this refusal.'
        : undefined,
  )
}

export const Watermark = watermarkSchema('pagePdf')
export type Watermark = z.input<typeof Watermark>

export const WATERMARK_OPTION_KEYS = {
  text: true,
  image: true,
  lang: true,
  dir: true,
  font: true,
  color: true,
  opacity: true,
  rotation: true,
  size: true,
  position: true,
  pages: true,
} as const satisfies Record<keyof Watermark, true>

type WatermarkPositionOptions = NonNullable<Watermark['position']>
export const WATERMARK_POSITION_OPTION_KEYS = {
  inline: true,
  block: true,
} as const satisfies Record<keyof WatermarkPositionOptions, true>

export function parseWatermark(value: unknown, call: WatermarkRenderCall): Watermark | undefined {
  if (value === undefined) return undefined
  const result = watermarkSchema(call).safeParse(value)
  if (!result.success) throw renderOptionRefusal(result.error)
  return result.data
}

export function parseWatermarkOption<T extends { watermark?: Watermark }>(parsed: T, call: WatermarkRenderCall): T {
  const watermark = parseWatermark(parsed.watermark, call)
  return { ...parsed, ...(watermark === undefined ? {} : { watermark }) }
}

export function watermarkPageNumbers(watermark: Watermark, laidOutPageCount: number, validateRange = true): number[] {
  const pages = watermark.pages ?? 'all'
  if (pages === 'all') return Array.from({ length: laidOutPageCount }, (_, index) => index + 1)
  const beyond = pages.find((page) => page > laidOutPageCount)
  if (validateRange && beyond !== undefined) {
    throw new RenderRefusedError(
      `The watermark selects physical page ${beyond}, but the laid-out output has ${laidOutPageCount} pages; select a page from 1 through ${laidOutPageCount} to clear this refusal.`,
    )
  }
  return [...new Set(pages)]
}
