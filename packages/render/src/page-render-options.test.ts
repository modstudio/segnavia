import { expect, test } from 'bun:test'
import { type ImpositionInput, Limits } from '@segnavia/format'
import { z } from 'zod'
import { RenderRefusedError } from './errors.ts'
import { parseRenderCallOptions } from './render-call-options.ts'
import { RENDER_OPTION_SCHEMAS, renderOptionJsonSchemas } from './render-option-schemas.ts'

const imposition: ImpositionInput = {
  paper: 'letter',
  orientation: 'portrait',
  unit: 'in',
  columns: 3,
  rows: 10,
  cell: { width: 2.625, height: 1 },
  margin: { top: 0.5, right: 0, bottom: 0, left: 0.1875 },
  gap: { column: 0.125, row: 0 },
}

test('accepts imposition for pagesPdf and refuses it for pagePdf', () => {
  expect(parseRenderCallOptions('pagesPdf', { imposition } as never)).toMatchObject({ imposition })
  expect(() => parseRenderCallOptions('pagePdf', { imposition } as never)).toThrow(
    'pagePdf options.imposition: unknown option "imposition"; remove it to clear this refusal',
  )
})

test('pagesPdf skipping requires a refusal report', () => {
  const report = () => {}
  expect(parseRenderCallOptions('pagesPdf', { skipRefused: { report } }).skipRefused?.report).toBe(report)
  expect(parseRenderCallOptions('pagesPdf', { skipRefused: false } as never).skipRefused).toBeUndefined()
  expect(() => parseRenderCallOptions('pagesPdf', { skipRefused: true } as never)).toThrow('options.skipRefused needs a report function')
})

const refusalRows = [
  ['pagePdf', { extra: true }, 'pagePdf options.extra: unknown option "extra"; remove it to clear this refusal'],
  ['pagePdf', { boundMs: -1 }, null],
  ['pagePdf', { extra: true, limits: { pages: -1 } }, 'pagePdf options.extra: unknown option "extra"; remove it to clear this refusal'],
  [
    'pagePdf',
    { limits: { pages: -1 }, watermark: { text: 'Draft', image: 'data:image/png;base64,' } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  [
    'pagePdf',
    { limits: { pages: -1 } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  [
    'pagePdf',
    { limits: { pages: Number.MAX_SAFE_INTEGER + 1 } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  [
    'pagePdf',
    { limits: { pages: Number.NaN } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  [
    'pagePdf',
    { limits: { pages: Number.POSITIVE_INFINITY } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  [
    'pagePdf',
    { watermark: { text: 'Draft', image: 'data:image/png;base64,' } },
    'The watermark needs exactly one of text or image; pass one and remove the other, or omit the watermark, to clear this refusal.',
  ],
  ['pagePdf', { moment: Number.NaN }, 'moment must be finite epoch milliseconds.'],
] as const

test.each(refusalRows)('keeps schema and method outcomes equal for %s %#', (call, value, message) => {
  if (message === null) {
    expect(parseRenderCallOptions(call, value as never)).toMatchObject(value)
    return
  }
  const result = RENDER_OPTION_SCHEMAS[call].safeParse(value)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues[0]?.message).toBe(message)
  expect(() => parseRenderCallOptions(call, value as never)).toThrow(message)
})

test('emits input JSON Schema for render options and host limits', () => {
  const schemas = renderOptionJsonSchemas()
  expect(schemas).toMatchObject({
    pagePdf: {
      type: 'object',
      properties: {
        protection: { properties: { ownerPassword: { type: 'string' } } },
        watermark: { properties: { opacity: { type: 'number', exclusiveMinimum: 0, maximum: 1 } } },
        preflight: { properties: { profile: { anyOf: expect.any(Array) } } },
      },
    },
    pagesPdf: { type: 'object' },
  })
  expect(z.toJSONSchema(Limits, { io: 'input' })).toMatchObject({ type: 'object' })
})

test.each([
  ['pagePdf', { protection: { extra: true } }, 'pagePdf options.protection.extra: unknown option "extra"; remove it to clear this refusal'],
  [
    'pagePdf',
    { protection: { permissions: { extra: true } } },
    'pagePdf options.protection.permissions.extra: unknown option "extra"; remove it to clear this refusal',
  ],
  [
    'pagePdf',
    { watermark: { text: 'Draft', position: { extra: true } } },
    'pagePdf options.watermark.position.extra: unknown option "extra"; remove it to clear this refusal',
  ],
] as const)('renders nested unknown paths once for %s %#', (call, value, message) => {
  const result = RENDER_OPTION_SCHEMAS[call].safeParse(value)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues[0]?.message).toBe(message)
  expect(() => parseRenderCallOptions(call, value as never)).toThrow(message)
})

test('keeps host-only options out of the schema while the method parser preserves them', () => {
  const assets = async () => undefined
  const result = RENDER_OPTION_SCHEMAS.pagePdf.safeParse({ assets })
  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error.issues[0]?.message).toBe('pagePdf options.assets: unknown option "assets"; remove it to clear this refusal')
  }
  expect(parseRenderCallOptions('pagePdf', { assets }).assets).toBe(assets)
})

test.each([
  ['pagePdf', { metadata: { title: ' ' } }],
  ['pagesPdf', { imposition: {} }],
] as const)('maps malformed nested format values to the schema first issue for %s', (call, value) => {
  const result = RENDER_OPTION_SCHEMAS[call].safeParse(value)
  expect(result.success).toBe(false)
  if (result.success) return
  try {
    parseRenderCallOptions(call, value as never)
    throw new Error('expected refusal')
  } catch (error) {
    expect(error).toBeInstanceOf(RenderRefusedError)
    expect((error as Error).message).toBe(result.error.issues[0]?.message ?? '')
  }
})
