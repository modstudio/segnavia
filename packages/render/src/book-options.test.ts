import { expect, test } from 'bun:test'
import type { Plan } from '@segnavia/format'
import { RenderRefusedError } from './errors.ts'
import { parseRenderCallOptions } from './render-call-options.ts'
import { RENDER_OPTION_SCHEMAS } from './render-option-schemas.ts'

const refusalRows = [
  ['bookPdf', { extra: true }, 'bookPdf options.extra: unknown option "extra"; remove it to clear this refusal'],
  ['bookPlan', { extra: true }, 'bookPlan options.extra: unknown option "extra"; remove it to clear this refusal'],
  ['bookPdf', { extra: true, limits: { pages: -1 } }, 'bookPdf options.extra: unknown option "extra"; remove it to clear this refusal'],
  [
    'bookPdf',
    { limits: { pages: -1 }, watermark: { text: 'Draft', image: 'data:image/png;base64,' } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  [
    'bookPdf',
    { limits: { pages: Number.MAX_SAFE_INTEGER + 1 } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  [
    'bookPlan',
    { limits: { pages: Number.POSITIVE_INFINITY } },
    'The host limits.pages limit must be a non-negative safe integer; pass a valid limits.pages limit to clear this refusal.',
  ],
  [
    'bookPdf',
    { watermark: { text: 'Draft', image: 'data:image/png;base64,' } },
    'The watermark needs exactly one of text or image; pass one and remove the other, or omit the watermark, to clear this refusal.',
  ],
  ['bookPlan', { moment: Number.NaN }, 'moment must be finite epoch milliseconds.'],
  [
    'bookPdf',
    { asOf: { zone: 'Europe/Berlin ' } },
    'asOf.zone must be a time zone accepted by Intl.DateTimeFormat; change "Europe/Berlin " to an accepted zone.',
  ],
  ['bookPlan', { asOf: { zone: 3 } }, 'asOf.zone must be a time zone accepted by Intl.DateTimeFormat; change 3 to an accepted zone.'],
  [
    'bookPdf',
    { pageWidths: { standard: -1 } },
    'options.pageWidths.standard needs to be a positive number; change pageWidths.standard or omit it to clear this refusal.',
  ],
  [
    'bookPdf',
    { protection: { ownerPassword: '' } },
    'The protection.ownerPassword field needs a non-empty string; pass a non-empty password, or omit protection.ownerPassword to clear this refusal.',
  ],
  ['bookPdf', { plan: { version: 8 } }, 'version: version must be 9; compute a new plan to clear this refusal'],
  ['bookPdf', { breaks: [1] }, 'bookPdf options.breaks needs to be a list of strings; pass a list of strings or omit breaks to clear this refusal.'],
] as const

test.each(refusalRows)('characterizes %s option refusal %#', (call, value, message) => {
  const result = RENDER_OPTION_SCHEMAS[call].safeParse(value)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues[0]?.message).toBe(message)
  expect(() => parseRenderCallOptions(call, value as never)).toThrow(message)
})

test('turns an invalid saved plan field into a render refusal', () => {
  expect(() => parseRenderCallOptions('bookPdf', { plan: { version: 3 } } as never)).toThrow(RenderRefusedError)
  expect(() => parseRenderCallOptions('bookPdf', { plan: { version: 8 } } as never)).toThrow('version: version must be 9')
})

test('parses a saved plan structure before the document page limit is known', () => {
  const page = {
    kind: 'body',
    number: 1,
    sequence: 'body',
    flow: 'one',
    role: 'body',
    windows: [],
    notes: [],
    variables: {},
    blank: false,
    sectionOpening: false,
    parent: 'segnavia:recto',
    face: 'recto',
    side: 'right',
    fingerprint: 'page',
  } satisfies Plan['pages'][number]
  const pages = Array.from({ length: 501 }, (_, index) => ({ ...page, number: index + 1 }))
  const plan = {
    version: 9,
    fingerprint: 'saved',
    breaks: [],
    pages,
    folios: pages.map(() => '1'),
    folioPrints: pages.map(() => true),
    numberingTotals: pages.map(() => '501'),
    total: '501',
    documentFolios: pages.map(() => '1'),
    documentTotal: '501',
    recordTotals: {},
    records: {},
  } satisfies Plan

  expect(parseRenderCallOptions('bookPdf', { plan }).plan).toEqual(plan)
})
