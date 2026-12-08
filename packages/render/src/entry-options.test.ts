import { expect, test } from 'bun:test'
import { coverImagePlan } from './cover-image.ts'
import { parsePageImageOptions, parseSlideImageOptions } from './entry-options.ts'
import { parseImageRenderOptions } from './options.ts'

const characterizationRows = [
  ['pageImage', {}, null],
  ['pageImage', { page: 2, format: 'png', quality: [90], scale: 2, width: 640 }, null],
  ['pageImage', { extra: true }, 'pageImage options.extra: unknown option "extra"; remove it to clear this refusal'],
  [
    'pageImage',
    { page: 0 },
    'pageImage options.page needs to be a positive integer; pass a 1-based page number to clear this refusal.',
  ],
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
  ['slideImage', { extra: true }, 'slideImage options.extra: unknown option "extra"; remove it to clear this refusal'],
] as const

test.each(characterizationRows)('keeps current image option outcome for %s %#', (call, value, message) => {
  const parse = call === 'pageImage' ? parsePageImageOptions : parseSlideImageOptions
  if (message === null) {
    expect(parse(value as never)).toMatchObject(value)
    return
  }
  expect(() => parse(value as never)).toThrow(message)
})

test.each([
  [160, null],
  [0, 'Cover image width is 0; use a positive integer pixel width to clear this refusal.'],
  [10.5, 'Cover image width is 10.5; use a positive integer pixel width to clear this refusal.'],
] as const)('keeps current coverImage width outcome for %p', (width, message) => {
  const cover = { page: { type: 'document', kind: 'page', children: [], size: { width: 800, height: 1_000 } } } as never
  if (message === null) {
    expect(coverImagePlan(cover, { width })).toMatchObject({ height: 200, options: { format: 'webp', scale: 0.2 } })
    return
  }
  expect(() => coverImagePlan(cover, { width })).toThrow(message)
})

test.each([0, -1, 1.5, '2', Number.NaN])('pageImage refuses invalid page selector %p', (page) => {
  expect(() => parsePageImageOptions({ page } as never)).toThrow(
    'pageImage options.page needs to be a positive integer; pass a 1-based page number to clear this refusal.',
  )
})

test('pageImage accepts an absent or positive-integer page selector', () => {
  expect(parsePageImageOptions({})).not.toHaveProperty('page')
  expect(parsePageImageOptions({ page: 2 })).toMatchObject({ page: 2 })
})

test.each([
  ['pageImage', () => parsePageImageOptions({ format: 'jpeg', omitBackground: true })],
  ['slideImage', () => parseSlideImageOptions({ format: 'jpeg', omitBackground: true })],
  ['coverImage', () => parseImageRenderOptions({ format: 'jpeg', omitBackground: true }, 'coverImage')],
])('%s refuses transparent JPEG output', (_call, parse) => {
  expect(parse).toThrow("options.omitBackground: JPEG carries no alpha channel; pass format 'png' or 'webp', or remove omitBackground, to clear this refusal")
})

test.each([
  ['pageImage png', () => parsePageImageOptions({ format: 'png', omitBackground: true })],
  ['pageImage webp', () => parsePageImageOptions({ format: 'webp', omitBackground: true })],
  ['slideImage png', () => parseSlideImageOptions({ format: 'png', omitBackground: true })],
  ['coverImage webp', () => parseImageRenderOptions({ format: 'webp', omitBackground: true }, 'coverImage')],
])('%s accepts omitBackground', (_call, parse) => {
  expect(parse()).toMatchObject({ omitBackground: true })
})

test('image renders refuse a non-boolean omitBackground value', () => {
  expect(() => parsePageImageOptions({ omitBackground: 'yes' } as never)).toThrow(
    'pageImage options.omitBackground needs to be a boolean; pass true, false or omit omitBackground to clear this refusal.',
  )
})
