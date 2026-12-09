import { expect, test } from 'bun:test'
import { parseRenderCallOptions } from './render-call-options.ts'
import { RENDER_OPTION_SCHEMAS } from './render-option-schemas.ts'

const characterizationRows = [
  ['pageImage', { page: 2, format: 'png', quality: [90], scale: 2, width: 640 }, null],
  ['pageImage', { extra: true }, 'pageImage options.extra: unknown option "extra"; remove it to clear this refusal'],
  ['slideImage', { format: 'webp', omitBackground: true, quality: [80, 70] }, null],
  ['slideImage', { format: 'webp', quality: [] }, null],
  ['slideImage', { extra: true }, 'slideImage options.extra: unknown option "extra"; remove it to clear this refusal'],
  [
    'slideImage',
    { asOf: { zone: 'Bogus/Zone' } },
    'asOf.zone must be a time zone accepted by Intl.DateTimeFormat; change "Bogus/Zone" to an accepted zone.',
  ],
] as const

test.each(characterizationRows)('keeps current image option outcome for %s %#', (call, value, message) => {
  if (message === null) {
    expect(parseRenderCallOptions(call, value as never)).toMatchObject(value)
    return
  }
  const result = RENDER_OPTION_SCHEMAS[call].safeParse(value)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues[0]?.message).toBe(message)
  expect(() => parseRenderCallOptions(call, value as never)).toThrow(message)
})

test.each([0, -1, 1.5, '2', Number.NaN])('pageImage refuses invalid page selector %p', (page) => {
  expect(() => parseRenderCallOptions('pageImage', { page } as never)).toThrow(
    'pageImage options.page needs to be a positive integer; pass a 1-based page number to clear this refusal.',
  )
})

test('proofImage keeps profile bytes host-only', () => {
  const profile = Uint8Array.of(1, 2, 3)
  expect(parseRenderCallOptions('proofImage', { profile, format: 'png' })).toMatchObject({ profile, format: 'png' })
})

test('proofImage refuses a serialized profile', () => {
  const result = RENDER_OPTION_SCHEMAS.proofImage.safeParse({ profile: [1, 2, 3] })
  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error.issues[0]?.message).toBe('proofImage options.profile: unknown option "profile"; remove it to clear this refusal')
  }
  expect(() => parseRenderCallOptions('proofImage', { profile: [1, 2, 3] } as never)).toThrow(
    'proofImage profile needs to be a Uint8Array; pass profile bytes as a Uint8Array to clear this refusal.',
  )
})

test('pageImage accepts an absent or positive-integer page selector', () => {
  expect(parseRenderCallOptions('pageImage', {})).not.toHaveProperty('page')
  expect(parseRenderCallOptions('pageImage', { page: 2 })).toMatchObject({ page: 2 })
})

test.each([
  ['pageImage', () => parseRenderCallOptions('pageImage', { format: 'jpeg', omitBackground: true })],
  ['slideImage', () => parseRenderCallOptions('slideImage', { format: 'jpeg', omitBackground: true })],
  ['coverImage', () => parseRenderCallOptions('coverImage', { width: 200, format: 'jpeg', omitBackground: true } as never)],
])('%s refuses transparent JPEG output', (_call, parse) => {
  expect(parse).toThrow(
    "options.omitBackground: JPEG carries no alpha channel; pass format 'png' or 'webp', or remove omitBackground, to clear this refusal",
  )
})

test.each([
  ['pageImage png', () => parseRenderCallOptions('pageImage', { format: 'png', omitBackground: true })],
  ['pageImage webp', () => parseRenderCallOptions('pageImage', { format: 'webp', omitBackground: true })],
  ['slideImage png', () => parseRenderCallOptions('slideImage', { format: 'png', omitBackground: true })],
  ['coverImage webp', () => parseRenderCallOptions('coverImage', { width: 200, format: 'webp', omitBackground: true })],
])('%s accepts omitBackground', (_call, parse) => {
  expect(parse()).toMatchObject({ omitBackground: true })
})

test('image renders refuse a non-boolean omitBackground value', () => {
  expect(() => parseRenderCallOptions('pageImage', { omitBackground: 'yes' } as never)).toThrow(
    'pageImage options.omitBackground needs to be a boolean; pass true, false or omit omitBackground to clear this refusal.',
  )
})

const newlyValidatedRows = [
  [
    'proofImage',
    { format: 'gif' },
    'proofImage options.format needs to be png, jpeg or webp; pass one of those formats or omit format to clear this refusal.',
  ],
  [
    'pageImage',
    { format: 'gif' },
    'pageImage options.format needs to be png, jpeg or webp; pass one of those formats or omit format to clear this refusal.',
  ],
  [
    'pageImage',
    { quality: [101] },
    'pageImage options.quality needs to be an array of integer qualities from 0 through 100; pass valid qualities or omit quality to clear this refusal.',
  ],
  [
    'pageImage',
    { scale: 0 },
    'pageImage options.scale needs to be a positive number; pass a positive number or omit scale to clear this refusal.',
  ],
  [
    'pageImage',
    { width: Number.NaN },
    'pageImage options.width needs to be a positive number; pass a positive number or omit width to clear this refusal.',
  ],
  [
    'slideImage',
    { format: 'gif' },
    'slideImage options.format needs to be png, jpeg or webp; pass one of those formats or omit format to clear this refusal.',
  ],
  [
    'slideImage',
    { quality: [-1] },
    'slideImage options.quality needs to be an array of integer qualities from 0 through 100; pass valid qualities or omit quality to clear this refusal.',
  ],
  [
    'slideImage',
    { scale: 0 },
    'slideImage options.scale needs to be a positive number; pass a positive number or omit scale to clear this refusal.',
  ],
  [
    'slideImage',
    { width: 0 },
    'slideImage options.width needs to be a positive number; pass a positive number or omit width to clear this refusal.',
  ],
  [
    'coverImage',
    { width: 200, format: 'jpeg' },
    'coverImage options.format needs to be png or webp; pass one of those formats or omit format to clear this refusal.',
  ],
  [
    'coverImage',
    { width: 200, quality: [101] },
    'coverImage options.quality needs to be an array of integer qualities from 0 through 100; pass valid qualities or omit quality to clear this refusal.',
  ],
  ['coverImage', { width: 0 }, 'Cover image width is 0; use a positive integer pixel width to clear this refusal.'],
  ['pageImage', { edition: 1 }, 'pageImage options.edition needs to be a string; pass a string or omit edition to clear this refusal.'],
  [
    'coverImage',
    { width: 200, origins: true },
    'coverImage options.origins needs to be an array of origin approvals; pass an array or omit origins to clear this refusal.',
  ],
  ['slideImage', { css: 1 }, 'slideImage options.css needs to be a string; pass a string or omit css to clear this refusal.'],
  [
    'pageImage',
    { boundMs: 'slow' },
    'pageImage options.boundMs needs to be a number; pass a number or omit boundMs to clear this refusal.',
  ],
  [
    'coverImage',
    { width: 200, waitForPageReady: 'yes' },
    'coverImage options.waitForPageReady needs to be a boolean; pass true, false or omit waitForPageReady to clear this refusal.',
  ],
  [
    'slideImage',
    { preferCssPageSize: 'yes' },
    'slideImage options.preferCssPageSize needs to be a boolean; pass true, false or omit preferCssPageSize to clear this refusal.',
  ],
  [
    'pageImage',
    { effects: true },
    'pageImage options.effects needs to be false or an object; pass false, an object or omit effects to clear this refusal.',
  ],
  ['coverImage', { width: 200, moment: 'now' }, 'moment must be finite epoch milliseconds.'],
  ['pageImage', { asOf: 'UTC' }, 'pageImage options.asOf needs to be an object; pass an object or omit asOf to clear this refusal.'],
  [
    'pageImage',
    { asOf: { zone: 'Bogus/Zone' } },
    'asOf.zone must be a time zone accepted by Intl.DateTimeFormat; change "Bogus/Zone" to an accepted zone.',
  ],
  [
    'coverImage',
    { width: 200, asOf: { zone: 'Bogus/Zone' } },
    'asOf.zone must be a time zone accepted by Intl.DateTimeFormat; change "Bogus/Zone" to an accepted zone.',
  ],
] as const

test.each(newlyValidatedRows)('refuses an image option shape that main accepted for %s %#', (call, value, message) => {
  const result = RENDER_OPTION_SCHEMAS[call].safeParse(value)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues[0]?.message).toBe(message)
  expect(() => parseRenderCallOptions(call, value as never)).toThrow(message)
})

test.each([
  [
    'pageImage',
    { page: 0, omitBackground: 'yes' },
    'pageImage options.page needs to be a positive integer; pass a 1-based page number to clear this refusal.',
  ],
  [
    'slideImage',
    { omitBackground: 'yes', limits: { pages: -1 } },
    'slideImage options.omitBackground needs to be a boolean; pass true, false or omit omitBackground to clear this refusal.',
  ],
  [
    'coverImage',
    { width: 0, format: 'jpeg', omitBackground: true },
    "options.omitBackground: JPEG carries no alpha channel; pass format 'png' or 'webp', or remove omitBackground, to clear this refusal",
  ],
] as const)('pins the new first image refusal for %s %#', (call, value, message) => {
  const result = RENDER_OPTION_SCHEMAS[call].safeParse(value)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues[0]?.message).toBe(message)
  expect(() => parseRenderCallOptions(call, value as never)).toThrow(message)
})
