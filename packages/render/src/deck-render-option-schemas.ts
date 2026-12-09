import { Imposition, Limits, LogicalMargin, Orientation, OriginApproval, PageWidths, Paper, renderIssuePath } from '@segnavia/format'
import { z } from 'zod'
import { renderPreflightSchema } from './preflight.ts'
import { protectionSchema } from './protection-options.ts'
import { renderOptionError, unknownFirstRenderObject } from './render-option-errors.ts'
import type { HostPath } from './render-option-schemas.ts'
import { watermarkSchema } from './watermark-options.ts'

type DeckCall = 'deckPdf'

export const DECK_PDF_HOST_PATHS = [
  ['newId'],
  ['assets'],
  ['assetBudget'],
  ['fonts'],
  ['fontSource'],
  ['brandSource'],
  ['fontLoad'],
  ['progress'],
  ['localFonts'],
  ['beforeOutput'],
  ['slots'],
  ['placements'],
  ['overflow'],
  ['marks'],
  ['press'],
  ['anchors'],
  ['inline'],
  ['layoutScripts'],
  ['asOf', 'report'],
  ['effects', 'report'],
  ['preflight', 'report'],
] as const satisfies readonly HostPath[]

function hostOptionKeys(paths: readonly HostPath[]): Record<string, true> {
  return Object.fromEntries(paths.filter((path) => path.length === 1).map(([key]) => [key, true]))
}

type DeckPdfHostKey = Extract<(typeof DECK_PDF_HOST_PATHS)[number], readonly [string]>[0]
export const DECK_PDF_HOST_OPTION_KEYS = hostOptionKeys(DECK_PDF_HOST_PATHS) as Record<DeckPdfHostKey, true>

interface UnionIssue {
  errors?: Array<Array<{ code: string; message: string; path: PropertyKey[] }>>
}

function authoredSharedSchema<T extends z.ZodType>(call: DeckCall, root: string, schema: T) {
  return z.union([schema, z.never()], {
    error: (issue) => {
      const first = (issue as UnionIssue).errors?.[0]?.[0]
      if (first === undefined) return `${call} options.${root} is invalid; pass a valid ${root} or omit it to clear this refusal.`
      if (first.code === 'custom' || first.code === 'unrecognized_keys') return first.message
      const path = renderIssuePath(['options', root, ...first.path])
      return `${call} ${path} is invalid; pass a valid ${path} or omit ${root} to clear this refusal.`
    },
  })
}

function stringOption(call: DeckCall, path: string) {
  return z.string({ error: `${call} options.${path} needs to be a string; pass a string or omit ${path} to clear this refusal.` }).optional()
}

function booleanOption(call: DeckCall, path: string) {
  return z.boolean({ error: `${call} options.${path} needs to be a boolean; pass true, false or omit ${path} to clear this refusal.` }).optional()
}

function asOfSchema(call: DeckCall) {
  return unknownFirstRenderObject(
    call,
    ['asOf'],
    { zone: stringOption(call, 'asOf.zone') },
    `${call} options.asOf needs to be an object; pass an object or omit asOf to clear this refusal.`,
  )
}

function effectsSchema(call: DeckCall) {
  const raster = unknownFirstRenderObject(
    call,
    ['effects', 'raster'],
    {
      dpi: z
        .number({ error: `${call} options.effects.raster.dpi needs to be a number; pass a number or omit effects.raster.dpi to clear this refusal.` })
        .optional(),
      quality: z
        .number({ error: `${call} options.effects.raster.quality needs to be a number; pass a number or omit effects.raster.quality to clear this refusal.` })
        .optional(),
    },
    `${call} options.effects.raster needs to be an object; pass an object or omit effects.raster to clear this refusal.`,
  )
  const object = unknownFirstRenderObject(
    call,
    ['effects'],
    { raster: raster.optional() },
    `${call} options.effects needs to be false or an object; pass false, an object or omit effects to clear this refusal.`,
  )
  return z
    .union([z.literal(false), object], {
      error: `${call} options.effects needs to be false or an object; pass false, an object or omit effects to clear this refusal.`,
    })
    .optional()
}

function composedDataShape(call: DeckCall) {
  return {
    edition: stringOption(call, 'edition'),
    origins: z
      .array(OriginApproval, {
        error: `${call} options.origins needs to be an array of origin approvals; pass an array or omit origins to clear this refusal.`,
      })
      .optional(),
    css: stringOption(call, 'css'),
    limits: Limits.optional(),
    boundMs: z.number({ error: `${call} options.boundMs needs to be a number; pass a number or omit boundMs to clear this refusal.` }).optional(),
    waitForPageReady: booleanOption(call, 'waitForPageReady'),
    preferCssPageSize: booleanOption(call, 'preferCssPageSize'),
    pageWidths: PageWidths.optional(),
    effects: effectsSchema(call),
    moment: z.number({ error: 'moment must be finite epoch milliseconds.' }).optional(),
    asOf: asOfSchema(call).optional(),
  }
}

const NotesPaper = z
  .strictObject(
    {
      paper: Paper,
      orientation: Orientation.optional(),
      margin: z
        .strictObject({
          blockStart: LogicalMargin.shape.blockStart.removeDefault().optional(),
          blockEnd: LogicalMargin.shape.blockEnd.removeDefault().optional(),
          inlineStart: LogicalMargin.shape.inlineStart.removeDefault().optional(),
          inlineEnd: LogicalMargin.shape.inlineEnd.removeDefault().optional(),
        })
        .optional(),
    },
    { error: renderOptionError('deckPdf', ['notesPaper']) },
  )
  .optional()

export const DeckPdfOptionsSchema = unknownFirstRenderObject(
  'deckPdf',
  [],
  {
    ...composedDataShape('deckPdf'),
    preflight: renderPreflightSchema('deckPdf').optional(),
    protection: protectionSchema('deckPdf').optional(),
    layout: z
      .enum(['slides', 'notes'], { error: 'deckPdf options.layout needs to be slides or notes; pass one of those layouts or omit it to clear this refusal.' })
      .optional(),
    notesPaper: NotesPaper,
    imposition: authoredSharedSchema('deckPdf', 'imposition', Imposition).optional(),
    title: stringOption('deckPdf', 'title'),
    labels: unknownFirstRenderObject(
      'deckPdf',
      ['labels'],
      { noSpeakerNotes: stringOption('deckPdf', 'labels.noSpeakerNotes') },
      'deckPdf options.labels needs to be an object; pass an object or omit labels to clear this refusal.',
    ).optional(),
    notesFont: stringOption('deckPdf', 'notesFont'),
    baseCss: stringOption('deckPdf', 'baseCss'),
    forms: z.literal('refuse', { error: 'deckPdf options.forms needs to be refuse; pass refuse or omit forms to clear this refusal.' }).optional(),
    nonce: stringOption('deckPdf', 'nonce'),
    omitHtmlSlideFrames: booleanOption('deckPdf', 'omitHtmlSlideFrames'),
    watermark: watermarkSchema('deckPdf').optional(),
  },
  'deckPdf options need to be an object; pass an options object to clear this refusal.',
)

export type DeckPdfDataOptions = z.output<typeof DeckPdfOptionsSchema>
