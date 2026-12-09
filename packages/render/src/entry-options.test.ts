import { expect, test } from 'bun:test'
import { parseRenderCallOptions } from './render-call-options.ts'
import { RENDER_OPTION_SCHEMAS } from './render-option-schemas.ts'

const characterizationRows = [
  ['pageImage', {}, null],
  ['pageImage', { page: 2, format: 'png', quality: [90], scale: 2, width: 640 }, null],
  ['pageImage', { extra: true }, 'pageImage options.extra: unknown option "extra"; remove it to clear this refusal'],
  ['pageImage', { page: 0 }, 'pageImage options.page needs to be a positive integer; pass a 1-based page number to clear this refusal.'],
  [
    'pageImage',
    { omitBackground: 'yes' },
    'pageImage options.omitBackground needs to be a boolean; pass true, false or omit omitBackground to clear this refusal.',
  ],
  [
    'pageImage',
    { format: 'jpeg', omitBackground: true },
    "options.omitBackground: JPEG carries no alpha channel; pass format 'png' or 'webp', or remove omitBackground, to clear this refusal",
  ],
  ['slideImage', { format: 'webp', omitBackground: true, quality: [80, 70] }, null],
  ['slideImage', { format: 'webp', quality: [] }, null],
  ['slideImage', { extra: true }, 'slideImage options.extra: unknown option "extra"; remove it to clear this refusal'],
  ['slideImage', { asOf: { zone: 'Bogus/Zone' } }, 'asOf.zone must be a time zone accepted by Intl.DateTimeFormat; change "Bogus/Zone" to an accepted zone.'],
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

test('pageImage accepts an absent or positive-integer page selector', () => {
  expect(parseRenderCallOptions('pageImage', {})).not.toHaveProperty('page')
  expect(parseRenderCallOptions('pageImage', { page: 2 })).toMatchObject({ page: 2 })
})

test.each([
  ['pageImage', () => parseRenderCallOptions('pageImage', { format: 'jpeg', omitBackground: true })],
  ['slideImage', () => parseRenderCallOptions('slideImage', { format: 'jpeg', omitBackground: true })],
  ['coverImage', () => parseRenderCallOptions('coverImage', { width: 200, format: 'jpeg', omitBackground: true } as never)],
])('%s refuses transparent JPEG output', (_call, parse) => {
  expect(parse).toThrow("options.omitBackground: JPEG carries no alpha channel; pass format 'png' or 'webp', or remove omitBackground, to clear this refusal")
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
    'pageImage',
    { format: 'gif' },
    null,
    'pageImage options.format needs to be png, jpeg or webp; pass one of those formats or omit format to clear this refusal.',
  ],
  [
    'pageImage',
    { quality: [101] },
    null,
    'pageImage options.quality needs to be an array of integer qualities from 0 through 100; pass valid qualities or omit quality to clear this refusal.',
  ],
  ['pageImage', { scale: 0 }, null, 'pageImage options.scale needs to be a positive number; pass a positive number or omit scale to clear this refusal.'],
  [
    'pageImage',
    { width: Number.NaN },
    null,
    'pageImage options.width needs to be a positive number; pass a positive number or omit width to clear this refusal.',
  ],
  [
    'slideImage',
    { format: 'gif' },
    null,
    'slideImage options.format needs to be png, jpeg or webp; pass one of those formats or omit format to clear this refusal.',
  ],
  [
    'slideImage',
    { quality: [-1] },
    null,
    'slideImage options.quality needs to be an array of integer qualities from 0 through 100; pass valid qualities or omit quality to clear this refusal.',
  ],
  ['slideImage', { scale: 0 }, null, 'slideImage options.scale needs to be a positive number; pass a positive number or omit scale to clear this refusal.'],
  ['slideImage', { width: 0 }, null, 'slideImage options.width needs to be a positive number; pass a positive number or omit width to clear this refusal.'],
  [
    'coverImage',
    { width: 200, format: 'jpeg' },
    null,
    'coverImage options.format needs to be png or webp; pass one of those formats or omit format to clear this refusal.',
  ],
  [
    'coverImage',
    { width: 200, quality: [101] },
    null,
    'coverImage options.quality needs to be an array of integer qualities from 0 through 100; pass valid qualities or omit quality to clear this refusal.',
  ],
  ['coverImage', { width: 0 }, null, 'Cover image width is 0; use a positive integer pixel width to clear this refusal.'],
] as const

test.each(newlyValidatedRows)('records main acceptance and the new concrete image refusal for %s %#', (call, value, mainMessage, message) => {
  expect(mainMessage).toBeNull()
  const result = RENDER_OPTION_SCHEMAS[call].safeParse(value)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues[0]?.message).toBe(message)
  expect(() => parseRenderCallOptions(call, value as never)).toThrow(message)
})

test.each([
  [
    'pageImage',
    { page: 0, omitBackground: 'yes' },
    'pageImage options.omitBackground needs to be a boolean; pass true, false or omit omitBackground to clear this refusal.',
  ],
  [
    'slideImage',
    { omitBackground: 'yes', limits: { pages: -1 } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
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
