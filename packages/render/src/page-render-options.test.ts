import { expect, test } from 'bun:test'
import { type ImpositionInput, Limits, type OriginApproval, type Plan } from '@segnavia/format'
import { z } from 'zod'
import { parseRenderCallOptions } from './render-call-options.ts'
import { RENDER_OPTION_SCHEMAS, renderOptionJsonSchemas } from './render-option-schemas.ts'
import type {
  BookPdfOptions,
  BookPlanOptions,
  CoverImageOptions,
  DeckPdfOptions,
  DeckVideoOptions,
  PageImageOptions,
  PagePdfOptions,
  PagesPdfOptions,
  SlideImageOptions,
} from './renderer.ts'

const imposition: ImpositionInput = {
  paper: 'letter',
  orientation: 'portrait',
  unit: 'in',
  columns: 3,
  rows: 10,
  cell: { width: 2.625, height: 1 },
  margin: { top: 0.5, right: 0, bottom: 0, left: 0.1875 },
  gap: { column: 0.125, row: 0 },
  sides: 'one',
  flip: 'long',
  fill: 'sequence',
  fit: 'contain',
  skip: 0,
  dir: 'ltr',
  marks: false,
  cornerMarks: false,
  markColor: 'black',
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
  expect(parseRenderCallOptions('pagesPdf', { skipRefused: undefined }).skipRefused).toBeUndefined()
  expect(() => parseRenderCallOptions('pagesPdf', { skipRefused: {} } as never)).toThrow(
    'pagesPdf options.skipRefused needs a report function; pass skipRefused: { report(refused) {} }, or omit it to clear this refusal.',
  )
  expect(() => parseRenderCallOptions('pagesPdf', { skipRefused: { report: undefined } } as never)).toThrow(
    'pagesPdf options.skipRefused needs a report function; pass skipRefused: { report(refused) {} }, or omit it to clear this refusal.',
  )
  expect(() => parseRenderCallOptions('pagesPdf', { skipRefused: true } as never)).toThrow('options.skipRefused needs a report function')
})

test('treats an explicitly undefined host callback as absent', () => {
  expect(parseRenderCallOptions('pagePdf', { preflight: { profile: 'strict', report: undefined } }).preflight).toMatchObject({ seed: [] })
})

const sharedRenderDataSample = {
  edition: 'proof',
  origins: [{ origin: 'https://assets.example', kinds: ['image', 'font'] }],
  css: 'html { color: black }',
  limits: { pages: 3 },
  boundMs: 1_000,
  waitForPageReady: true,
  preferCssPageSize: true,
  pageWidths: { standard: 640 },
  effects: { raster: { dpi: 144, quality: 80 } },
  moment: 0,
  asOf: { zone: 'UTC' },
} as const

const pagePdfDataSample = {
  ...sharedRenderDataSample,
  preflight: { profile: 'strict' },
  protection: { ownerPassword: 'owner', permissions: { print: 'low' } },
  watermark: { text: 'Draft', opacity: 0.5 },
  metadata: { title: 'Title' },
} as const

const plan: Plan = {
  version: 9,
  fingerprint: 'saved',
  breaks: [],
  pages: [],
  folios: [],
  folioPrints: [],
  numberingTotals: [],
  total: '0',
  documentFolios: [],
  documentTotal: '0',
  recordTotals: {},
  records: {},
}

const renderOptionSamples = {
  bookPdf: {
    ...sharedRenderDataSample,
    preflight: { profile: 'strict' },
    protection: { ownerPassword: 'owner', permissions: { print: 'low' } },
    watermark: { text: 'Draft', opacity: 0.5 },
    plan,
    breaks: ['chapter-2'],
  },
  bookPlan: { ...sharedRenderDataSample, breaks: ['chapter-2'] },
  pagePdf: pagePdfDataSample,
  pagesPdf: { ...pagePdfDataSample, imposition, skipRefused: undefined },
  pageImage: {
    ...sharedRenderDataSample,
    preflight: { profile: 'strict' },
    format: 'jpeg',
    omitBackground: false,
    quality: [90, 80],
    scale: 2,
    width: 640,
    watermark: { text: 'Draft', opacity: 0.5 },
    page: 2,
  },
  coverImage: {
    ...sharedRenderDataSample,
    preflight: { profile: 'strict' },
    format: 'webp',
    omitBackground: true,
    quality: [90, 80],
    width: 640,
    watermark: { text: 'Draft', opacity: 0.5 },
  },
  slideImage: {
    ...sharedRenderDataSample,
    preflight: { profile: 'strict' },
    format: 'png',
    omitBackground: true,
    quality: [90, 80],
    scale: 2,
    width: 640,
    watermark: { text: 'Draft', opacity: 0.5 },
  },
  deckPdf: {
    edition: 'proof',
    origins: [{ origin: 'https://assets.example', kinds: ['image', 'font'] }],
    css: 'html { color: black }',
    limits: { pages: 3 },
    boundMs: 1_000,
    waitForPageReady: true,
    preferCssPageSize: true,
    pageWidths: { standard: 640 },
    effects: { raster: { dpi: 144, quality: 80 } },
    moment: 0,
    asOf: { zone: 'UTC' },
    preflight: { profile: 'strict' },
    protection: { ownerPassword: 'owner' },
    layout: 'notes',
    notesPaper: { paper: 'letter', orientation: 'portrait', margin: { blockStart: 10 }, bleed: 3, safe: 4, marks: true, markColor: 'registration' },
    imposition,
    title: 'Deck',
    labels: { noSpeakerNotes: 'None' },
    notesFont: 'Body',
    baseCss: 'body { margin: 0 }',
    forms: 'refuse',
    omitHtmlSlideFrames: false,
    watermark: { text: 'Draft', opacity: 0.5 },
  },
  deckVideo: {
    edition: 'proof',
    origins: [{ origin: 'https://assets.example', kinds: ['image', 'font'] }],
    css: 'html { color: black }',
    limits: { pages: 3 },
    boundMs: 1_000,
    moment: 0,
    asOf: { zone: 'UTC' },
    size: { width: 1920, height: 1080 },
    playerStyle: { '--segnavia-caption-size': '18px' },
    playerCss: 'segnavia-player::part(caption) { color: white }',
    fps: 30,
    captions: true,
    untimedHoldMs: 5_000,
    device: 'desktop',
    outputPath: 'video.mp4',
  },
} as const satisfies Record<keyof typeof RENDER_OPTION_SCHEMAS, unknown>

test('schema output survives render-call parsing for every render option schema', () => {
  for (const call of Object.keys(RENDER_OPTION_SCHEMAS) as Array<keyof typeof RENDER_OPTION_SCHEMAS>) {
    const sample = renderOptionSamples[call]
    expect(Object.keys(sample).sort()).toEqual(Object.keys(RENDER_OPTION_SCHEMAS[call].shape).sort())
    const output = RENDER_OPTION_SCHEMAS[call].parse(sample)
    expect(output as unknown).toEqual(sample)
    const direct = parseRenderCallOptions(call, sample as never)
    expect(parseRenderCallOptions(call, output as never)).toEqual(direct)
  }
})

test.each(['pagePdf', 'pagesPdf'] as const)('%s refuses an unaccepted asOf zone', (call) => {
  const value = { asOf: { zone: 'Bogus/Zone' } }
  const message = 'asOf.zone must be a time zone accepted by Intl.DateTimeFormat; change "Bogus/Zone" to an accepted zone.'
  const result = RENDER_OPTION_SCHEMAS[call].safeParse(value)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues[0]?.message).toBe(message)
  expect(() => parseRenderCallOptions(call, value)).toThrow(message)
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
  [
    'pagePdf',
    { pageWidths: { standard: -1 } },
    'options.pageWidths.standard needs to be a positive number; change pageWidths.standard or omit it to clear this refusal.',
  ],
  [
    'pagePdf',
    { metadata: { title: 1 } },
    'pagePdf options.metadata.title is invalid; pass a valid options.metadata.title or omit metadata to clear this refusal.',
  ],
  ['pagePdf', { metadata: { title: ' ' } }, 'title must contain visible text; give a title with visible text or omit the metadata'],
  [
    'pagesPdf',
    { imposition: {} },
    'pagesPdf options.imposition.paper is invalid; pass a valid options.imposition.paper or omit imposition to clear this refusal.',
  ],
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
  const plainSchemas = JSON.parse(JSON.stringify(schemas)) as Record<string, { properties?: Record<string, unknown>; type?: string }>
  const planSchema = plainSchemas.bookPdf?.properties?.plan
  if (planSchema === undefined) throw new Error('bookPdf JSON Schema needs a plan property')
  const planBranches = (planSchema as { anyOf?: unknown }).anyOf
  if (!Array.isArray(planBranches)) throw new Error('bookPdf plan JSON Schema needs an anyOf branch list')
  const planObjectBranch = planBranches.find(
    (branch): branch is { properties?: Record<string, unknown>; type: 'object' } =>
      typeof branch === 'object' && branch !== null && 'type' in branch && branch.type === 'object',
  )
  if (planObjectBranch === undefined) throw new Error('bookPdf plan JSON Schema needs an object branch')
  expect(planObjectBranch.properties?.version).toBeDefined()
  expect(plainSchemas).toMatchObject({
    pagePdf: {
      type: 'object',
      properties: {
        protection: { properties: { ownerPassword: { type: 'string' } } },
        watermark: { properties: { opacity: { type: 'number', exclusiveMinimum: 0, maximum: 1 } } },
        preflight: { properties: { profile: { anyOf: expect.any(Array) } } },
      },
    },
    bookPdf: {
      type: 'object',
      properties: {
        breaks: { type: 'array', items: { type: 'string' } },
      },
    },
    bookPlan: { type: 'object', properties: { breaks: { type: 'array', items: { type: 'string' } } } },
    pagesPdf: { type: 'object' },
    pageImage: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['png', 'jpeg', 'webp'] },
        omitBackground: { type: 'boolean' },
        quality: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 100 } },
        scale: { type: 'number', exclusiveMinimum: 0 },
        width: { type: 'number', exclusiveMinimum: 0 },
        page: { type: 'integer', exclusiveMinimum: 0 },
      },
    },
    coverImage: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['png', 'webp'] },
        omitBackground: { type: 'boolean' },
        quality: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 100 } },
        width: { type: 'integer', exclusiveMinimum: 0 },
      },
    },
    slideImage: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['png', 'jpeg', 'webp'] },
        omitBackground: { type: 'boolean' },
        quality: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 100 } },
        scale: { type: 'number', exclusiveMinimum: 0 },
        width: { type: 'number', exclusiveMinimum: 0 },
      },
    },
    deckPdf: {
      type: 'object',
      properties: {
        layout: { type: 'string' },
        notesPaper: { type: 'object', properties: { paper: expect.any(Object) } },
        labels: { type: 'object', properties: { noSpeakerNotes: { type: 'string' } } },
        forms: { type: 'string' },
      },
    },
    deckVideo: {
      type: 'object',
      properties: {
        size: {
          type: 'object',
          properties: {
            width: { type: 'integer', minimum: 16, maximum: 4096, multipleOf: 2 },
            height: { type: 'integer', minimum: 16, maximum: 4096, multipleOf: 2 },
          },
        },
        fps: { type: 'integer', minimum: 1, maximum: 60 },
        captions: { type: 'boolean' },
        untimedHoldMs: { type: 'number', minimum: 0 },
        device: { type: 'string' },
        playerStyle: { type: 'object' },
        playerCss: { type: 'string' },
        outputPath: { type: 'string' },
      },
    },
  })
  expect(schemas.deckPdf?.properties).not.toHaveProperty('nonce')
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

// The derived option types must still accept what typed callers pass: readonly arrays, any iterable of origins and host callbacks beside data.
test('derived option types accept readonly, iterable and callback values typed callers pass', () => {
  const approvals: readonly OriginApproval[] = [{ origin: 'https://assets.example', kinds: ['image', 'font'] as const }]
  const page: PagePdfOptions = {
    asOf: undefined,
    origins: new Set(approvals),
    limits: { pages: 3 },
    pageWidths: { standard: 640 },
    preflight: { profile: 'strict', report: () => undefined },
    protection: { ownerPassword: 'owner' },
    watermark: { text: 'Draft', opacity: 0.5 },
    metadata: { title: 'Title' },
  }
  const pages: PagesPdfOptions = { origins: approvals, imposition, skipRefused: { report: () => undefined } }
  const bookPdf: BookPdfOptions = {
    origins: new Set(approvals),
    preflight: { profile: 'strict', report: () => undefined },
    plan,
    breaks: ['chapter-2'],
  }
  const bookPlan: BookPlanOptions = { asOf: undefined, origins: approvals, breaks: ['chapter-2'] }
  const pageImage: PageImageOptions = {
    origins: new Set(approvals),
    proof: { profile: Uint8Array.of(1) },
    preflight: { profile: 'strict', report: () => undefined },
  }
  const coverImage: CoverImageOptions = { width: 640, origins: approvals, preflight: { report: () => undefined } }
  const slideImage: SlideImageOptions = { origins: approvals, inline: (src) => src, preflight: { report: () => undefined } }
  const deck: DeckPdfOptions = {
    origins: new Set(approvals),
    inline: (source) => source,
    layoutScripts: [],
    nonce: 'typed-host-nonce',
    preflight: { profile: 'strict', report: () => undefined },
    imposition,
  }
  const video: DeckVideoOptions = {
    origins: new Set(approvals),
    size: { width: 1920, height: 1080 },
    outputPath: 'video.mp4',
    onProgress: () => undefined,
    signal: new AbortController().signal,
    asOf: { zone: 'UTC', report: () => undefined },
  }
  expect(parseRenderCallOptions('pagePdf', page).origins).toEqual([...approvals])
  expect(parseRenderCallOptions('pagesPdf', pages).origins).toEqual([...approvals])
  expect(parseRenderCallOptions('pageImage', pageImage).proof?.profile).toEqual(Uint8Array.of(1))
  expect(parseRenderCallOptions('coverImage', coverImage).origins).toEqual([...approvals])
  expect(parseRenderCallOptions('slideImage', slideImage).inline).toBe(slideImage.inline)
  expect(parseRenderCallOptions('bookPdf', bookPdf).origins).toEqual([...approvals])
  expect(parseRenderCallOptions('bookPlan', bookPlan).origins).toEqual([...approvals])
  expect(parseRenderCallOptions('deckPdf', deck).inline?.('asset')).toBe('asset')
  expect(parseRenderCallOptions('deckPdf', deck).nonce).toBe('typed-host-nonce')
  expect(parseRenderCallOptions('deckVideo', video).origins).toEqual([...approvals])
})
