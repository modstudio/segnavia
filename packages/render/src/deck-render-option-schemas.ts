import { Imposition, Limits, LogicalMargin, Orientation, OriginApproval, PageWidths, Paper } from '@segnavia/format'
import { z } from 'zod'
import { renderPreflightSchema } from './preflight.ts'
import { protectionSchema } from './protection-options.ts'
import { renderOptionError, unknownFirstRenderObject } from './render-option-errors.ts'
import { asOfShape, authoredSharedSchema, booleanOption, effectsSchema, type HostPath, stringOption } from './render-option-schema-shared.ts'
import { watermarkSchema } from './watermark-options.ts'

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
  ['nonce'],
  ['asOf', 'report'],
  ['effects', 'report'],
  ['preflight', 'report'],
] as const satisfies readonly HostPath[]

function hostOptionKeys(paths: readonly HostPath[]): Record<string, true> {
  return Object.fromEntries(paths.filter((path) => path.length === 1).map(([key]) => [key, true]))
}

type DeckPdfHostKey = Extract<(typeof DECK_PDF_HOST_PATHS)[number], readonly [string]>[0]
export const DECK_PDF_HOST_OPTION_KEYS = hostOptionKeys(DECK_PDF_HOST_PATHS) as Record<DeckPdfHostKey, true>

function composedDataShape(call: 'deckPdf') {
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
    ...asOfShape(call, true),
  }
}

const NotesPaperMargin = z.strictObject(
  {
    blockStart: LogicalMargin.shape.blockStart.removeDefault().optional(),
    blockEnd: LogicalMargin.shape.blockEnd.removeDefault().optional(),
    inlineStart: LogicalMargin.shape.inlineStart.removeDefault().optional(),
    inlineEnd: LogicalMargin.shape.inlineEnd.removeDefault().optional(),
  },
  { error: renderOptionError('deckPdf', ['notesPaper', 'margin']) },
)

function notesPaperRefusal(path: readonly PropertyKey[]): string {
  const optionPath = ['options', 'notesPaper', ...path].map(String).join('.')
  return `deckPdf ${optionPath} is invalid; pass a valid ${optionPath} or omit notesPaper to clear this refusal.`
}

function notesPaperPrecheck(value: Record<string, unknown>): string | undefined {
  for (const [field, schema] of [
    ['paper', Paper],
    ['orientation', Orientation.optional()],
    ['margin', NotesPaperMargin.optional()],
  ] as const) {
    const result = schema.safeParse(value[field])
    if (!result.success) {
      const issue = result.error.issues[0]
      if (issue?.code === 'unrecognized_keys') return undefined
      return notesPaperRefusal([field, ...(issue?.path ?? [])])
    }
  }
  return undefined
}

const NotesPaper = unknownFirstRenderObject(
  'deckPdf',
  ['notesPaper'],
  { paper: Paper, orientation: Orientation.optional(), margin: NotesPaperMargin.optional() },
  notesPaperRefusal([]),
  notesPaperPrecheck,
).optional()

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
    omitHtmlSlideFrames: booleanOption('deckPdf', 'omitHtmlSlideFrames'),
    watermark: watermarkSchema('deckPdf').optional(),
  },
  'deckPdf options need to be an object; pass an options object to clear this refusal.',
)

export type DeckPdfDataOptions = z.output<typeof DeckPdfOptionsSchema>
