import { expect, test } from 'bun:test'
import type { Deck } from '@segnavia/format'
import { parseRenderCallOptions } from './render-call-options.ts'
import { RENDER_OPTION_SCHEMAS } from './render-option-schemas.ts'
import { parseDeckVideoOptions } from './video-options.ts'

const deck = {
  title: 'Deck',
  size: { width: 1280, height: 720 },
  layout: 'responsive',
  fit: 'contain',
  frame: false,
  scripts: 'refuse',
  captions: 'off',
  slides: [],
} as Deck

const rows = [
  ['deckPdf', {}, null],
  ['deckPdf', { layout: 'notes', notesPaper: { paper: 'letter' }, labels: { noSpeakerNotes: 'None' }, forms: 'refuse' }, null],
  // Main's parseDeckPdfOptions accepted both malformed notesPaper values; the schema adds the authored refusals named in the changeset.
  [
    'deckPdf',
    { notesPaper: { paper: 'bogus' } },
    'deckPdf options.notesPaper.paper is invalid; pass a valid options.notesPaper.paper or omit notesPaper to clear this refusal.',
  ],
  [
    'deckPdf',
    { notesPaper: { paper: 'letter', margin: { blockStart: -1 } } },
    'deckPdf options.notesPaper.margin.blockStart is invalid; pass a valid options.notesPaper.margin.blockStart or omit notesPaper to clear this refusal.',
  ],
  ['deckPdf', { extra: true }, 'deckPdf options.extra: unknown option "extra"; remove it to clear this refusal'],
  [
    'deckPdf',
    { limits: { pages: -1 } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  ['deckPdf', { moment: Number.NaN }, 'moment must be finite epoch milliseconds.'],
  [
    'deckPdf',
    { limits: { pages: Number.MAX_SAFE_INTEGER + 1 } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  [
    'deckPdf',
    { limits: { pages: Number.POSITIVE_INFINITY } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  [
    'deckPdf',
    { watermark: { text: 'Draft', image: 'data:image/png;base64,' } },
    'The watermark needs exactly one of text or image; pass one and remove the other, or omit the watermark, to clear this refusal.',
  ],
  ['deckVideo', { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4', captions: false }, null],
  [
    'deckVideo',
    { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4', captions: false, limits: { pages: -1 } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  [
    'deckVideo',
    { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4', untimedHoldMs: Number.NaN },
    'deckVideo untimedHoldMs needs to be a nonnegative finite number; pass one to clear this refusal.',
  ],
  [
    'deckVideo',
    { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4', device: 'watch' },
    'deckVideo device needs to be desktop, tablet or phone; pass one of those devices or omit it to clear this refusal.',
  ],
  [
    'deckVideo',
    { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4', playerCss: '@import "theme.css"' },
    'deckVideo playerCss contains @import; the video chrome takes no external resources. Remove it, and pass fonts through the fonts option, to clear this refusal.',
  ],
] as const

test.each(rows)('records the current %s option outcome %#', (call, value, message) => {
  const parse = () => (call === 'deckPdf' ? parseRenderCallOptions('deckPdf', value as never) : parseDeckVideoOptions(deck, value as never))
  const schema = RENDER_OPTION_SCHEMAS[call]
  if (message === null) {
    expect(parse()).toMatchObject(value)
    const output = schema.parse(value)
    expect(schema.parse(output)).toEqual(output)
    return
  }
  const result = schema.safeParse(value)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues[0]?.message).toBe(message)
  expect(parse).toThrow(message)
})

test('keeps deck host-only values outside schemas and preserves them at the method edge', () => {
  const inline = (source: string) => source
  const progress = () => undefined
  expect(RENDER_OPTION_SCHEMAS.deckPdf.safeParse({ inline }).success).toBe(false)
  expect(parseRenderCallOptions('deckPdf', { inline }).inline).toBe(inline)
  const nonceResult = RENDER_OPTION_SCHEMAS.deckPdf.safeParse({ nonce: 'abc' })
  expect(nonceResult.success).toBe(false)
  if (!nonceResult.success) {
    expect(nonceResult.error.issues[0]?.message).toBe('deckPdf options.nonce: unknown option "nonce"; remove it to clear this refusal')
  }
  expect(parseRenderCallOptions('deckPdf', { nonce: 'abc' }).nonce).toBe('abc')
  const video = { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4', onProgress: progress }
  expect(RENDER_OPTION_SCHEMAS.deckVideo.safeParse(video).success).toBe(false)
  expect(parseRenderCallOptions('deckVideo', video).onProgress).toBe(progress)
})
