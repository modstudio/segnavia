import { expect, test } from 'bun:test'
import type { Deck } from '@segnavia/format'
import { parseRenderCallOptions } from './render-call-options.ts'
import { RENDER_OPTION_SCHEMAS } from './render-option-schemas.ts'
import { prepareDeckVideoOptions } from './video-options.ts'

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
  [
    'deckPdf',
    {
      layout: 'notes',
      notesPaper: { paper: 'letter', bleed: 3, safe: 4, marks: true, markColor: 'registration' },
      labels: { noSpeakerNotes: 'None' },
      forms: 'refuse',
    },
    null,
  ],
  [
    'deckPdf',
    { notesPaper: { paper: 'bogus' } },
    'The notesPaper setting is invalid: paper Invalid input. Correct notesPaper.paper, or remove notesPaper, to clear this refusal.',
  ],
  [
    'deckPdf',
    { notesPaper: { paper: 'letter', margin: { blockStart: -1 } } },
    'The notesPaper setting is invalid: blockStart Too small: expected number to be >=0. Correct notesPaper.blockStart, or remove notesPaper, to clear this refusal.',
  ],
  ['deckPdf', { extra: true }, 'deckPdf options.extra: unknown option "extra"; remove it to clear this refusal'],
  ['deckVideo', { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4', captions: false }, null],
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
    { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4', playerStyle: { '--segnavia-accent': 'red' } },
    'deckVideo playerStyle entry "--segnavia-accent" is not a geometry property; use one of --segnavia-rail-size, --segnavia-stage-gutter, --segnavia-fit-reserve, --segnavia-bar-height, --segnavia-control-size, --segnavia-play-size, --segnavia-caption-size, or move appearance to playerCss to clear this refusal.',
  ],
  [
    'deckVideo',
    { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4', playerStyle: null },
    'deckVideo playerStyle needs to be a plain object; pass an object of PLAYER_STYLE_PROPERTIES names to string values to clear this refusal.',
  ],
  [
    'deckVideo',
    { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4', captions: 'true' },
    'deckVideo options.captions needs to be a boolean; pass true, false or omit captions to clear this refusal.',
  ],
] as const

test.each(rows)('records the current %s option outcome %#', (call, value, message) => {
  const parse = () =>
    call === 'deckPdf'
      ? parseRenderCallOptions('deckPdf', value as never)
      : prepareDeckVideoOptions(deck, parseRenderCallOptions('deckVideo', value as never))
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

test.each([
  ['nonce', 'abc'],
  ['layoutScripts', []],
] as const)('keeps deckPdf host-only %s outside the data schema', (key, value) => {
  const result = RENDER_OPTION_SCHEMAS.deckPdf.safeParse({ [key]: value })
  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error.issues[0]?.message).toBe(`deckPdf options.${key}: unknown option "${key}"; remove it to clear this refusal`)
  }
})

test.each([
  ['', 'empty'],
  ['x'.repeat(257), 'overlong'],
  ['red;', 'semicolon'],
  ['{red', 'opening brace'],
  ['red}', 'closing brace'],
  ['<red', 'opening angle'],
  ['red>', 'closing angle'],
  ['red!important', 'bang'],
  ['URL(image.png)', 'URL'],
  ['Var(--host-color)', 'variable'],
  [12, 'non-string'],
] as const)('refuses a deckVideo playerStyle %s value (%s)', (value) => {
  const options = { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4', playerStyle: { '--segnavia-caption-size': value } }
  const message =
    'deckVideo playerStyle entry "--segnavia-caption-size" has an invalid value; pass a non-empty string of at most 256 characters without ;, {, }, <, >, !, url( or var( to clear this refusal.'
  const result = RENDER_OPTION_SCHEMAS.deckVideo.safeParse(options)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues[0]?.message).toBe(message)
  expect(() => parseRenderCallOptions('deckVideo', options as never)).toThrow(message)
})
