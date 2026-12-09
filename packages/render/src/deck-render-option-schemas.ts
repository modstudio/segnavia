import { DEVICES, Imposition, Limits, LogicalMargin, OriginApproval, Orientation, Paper, PageWidths, PLAYER_STYLE_PROPERTIES, renderIssuePath } from '@segnavia/format'
import { z } from 'zod'
import { renderPreflightSchema } from './preflight.ts'
import { protectionSchema } from './protection-options.ts'
import { renderOptionError, unknownFirstRenderObject } from './render-option-errors.ts'
import { watermarkSchema } from './watermark-options.ts'
import type { HostPath } from './render-option-schemas.ts'

type DeckCall = 'deckPdf' | 'deckVideo'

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

export const DECK_VIDEO_HOST_PATHS = [
  ['newId'],
  ['assets'],
  ['fonts'],
  ['fontSource'],
  ['brandSource'],
  ['fontLoad'],
  ['localFonts'],
  ['slots'],
  ['placements'],
  ['anchors'],
  ['onProgress'],
  ['signal'],
  ['asOf', 'report'],
] as const satisfies readonly HostPath[]

function hostOptionKeys(paths: readonly HostPath[]): Record<string, true> {
  return Object.fromEntries(paths.filter((path) => path.length === 1).map(([key]) => [key, true]))
}

type DeckPdfHostKey = Extract<(typeof DECK_PDF_HOST_PATHS)[number], readonly [string]>[0]
type DeckVideoHostKey = Extract<(typeof DECK_VIDEO_HOST_PATHS)[number], readonly [string]>[0]
export const DECK_PDF_HOST_OPTION_KEYS = hostOptionKeys(DECK_PDF_HOST_PATHS) as Record<DeckPdfHostKey, true>
export const DECK_VIDEO_HOST_OPTION_KEYS = hostOptionKeys(DECK_VIDEO_HOST_PATHS) as Record<DeckVideoHostKey, true>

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
      dpi: z.number({ error: `${call} options.effects.raster.dpi needs to be a number; pass a number or omit effects.raster.dpi to clear this refusal.` }).optional(),
      quality: z.number({ error: `${call} options.effects.raster.quality needs to be a number; pass a number or omit effects.raster.quality to clear this refusal.` }).optional(),
    },
    `${call} options.effects.raster needs to be an object; pass an object or omit effects.raster to clear this refusal.`,
  )
  const object = unknownFirstRenderObject(
    call,
    ['effects'],
    { raster: raster.optional() },
    `${call} options.effects needs to be false or an object; pass false, an object or omit effects to clear this refusal.`,
  )
  return z.union([z.literal(false), object], { error: `${call} options.effects needs to be false or an object; pass false, an object or omit effects to clear this refusal.` }).optional()
}

function composedDataShape(call: DeckCall) {
  return {
    edition: stringOption(call, 'edition'),
    origins: z.array(OriginApproval, { error: `${call} options.origins needs to be an array of origin approvals; pass an array or omit origins to clear this refusal.` }).optional(),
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
    layout: z.enum(['slides', 'notes'], { error: 'deckPdf options.layout needs to be slides or notes; pass one of those layouts or omit it to clear this refusal.' }).optional(),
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

function playerStyleValue(name: string) {
  const message = `deckVideo playerStyle entry ${JSON.stringify(name)} has an invalid value; pass a non-empty string of at most 256 characters without ;, {, }, <, >, !, url( or var( to clear this refusal.`
  return z.string({ error: message }).min(1, message).max(256, message).refine((value) => !/[;{}<>!]|url\(|var\(/i.test(value), message).optional()
}

const PlayerStyle = z.strictObject(
  Object.fromEntries(PLAYER_STYLE_PROPERTIES.map((name) => [name, playerStyleValue(name)])) as Record<(typeof PLAYER_STYLE_PROPERTIES)[number], ReturnType<typeof playerStyleValue>>,
  {
    error: (issue) =>
      issue.code === 'unrecognized_keys'
        ? `deckVideo playerStyle entry ${JSON.stringify(issue.keys[0])} is not a geometry property; use one of ${PLAYER_STYLE_PROPERTIES.join(', ')}, or move appearance to playerCss to clear this refusal.`
        : 'deckVideo playerStyle needs to be a plain object; pass an object of PLAYER_STYLE_PROPERTIES names to string values to clear this refusal.',
  },
)

const VideoSize = unknownFirstRenderObject(
  'deckVideo',
  ['size'],
  {
    width: z.number().int(),
    height: z.number().int(),
  },
  'deckVideo options.size needs integer width and height; pass even integers from 16 through 4096 to clear this refusal.',
  (value) => {
    for (const name of ['width', 'height'] as const) {
      const side = value[name]
      if (!Number.isInteger(side)) return 'deckVideo options.size needs integer width and height; pass even integers from 16 through 4096 to clear this refusal.'
      if ((side as number) < 16 || (side as number) > 4096) return `deckVideo size ${name} is ${side as number}; pass a value from 16 through 4096 to clear this refusal.`
      if ((side as number) % 2 !== 0) return `deckVideo size ${name} is odd; pass an even ${name} for H.264 yuv420p to clear this refusal.`
    }
    return undefined
  },
)

function videoPrecheck(value: Record<string, unknown>): string | undefined {
  const fps = value.fps ?? 30
  if (!Number.isInteger(fps) || (fps as number) < 1 || (fps as number) > 60) return `deckVideo fps is ${String(fps)}; pass an integer from 1 through 60 to clear this refusal.`
  const hold = value.untimedHoldMs ?? 5000
  if (typeof hold !== 'number' || !Number.isFinite(hold) || hold < 0) return 'deckVideo untimedHoldMs needs to be a nonnegative finite number; pass one to clear this refusal.'
  if (typeof value.outputPath !== 'string' || value.outputPath.length === 0) return 'deckVideo outputPath is missing; pass the MP4 output file path to clear this refusal.'
  if (value.device !== undefined && !DEVICES.includes(value.device as never)) return 'deckVideo device needs to be desktop, tablet or phone; pass one of those devices or omit it to clear this refusal.'
  return undefined
}

const PlayerCss = z
  .string({ error: 'deckVideo playerCss needs to be a string; pass CSS text or omit it to clear this refusal.' })
  .refine((value) => !/url\(/i.test(value), 'deckVideo playerCss contains url(); the video chrome takes no external resources. Remove it, and pass fonts through the fonts option, to clear this refusal.')
  .refine((value) => !/@import/i.test(value), 'deckVideo playerCss contains @import; the video chrome takes no external resources. Remove it, and pass fonts through the fonts option, to clear this refusal.')

const DeckVideoOptionsObject = unknownFirstRenderObject(
  'deckVideo',
  [],
  {
    edition: stringOption('deckVideo', 'edition'),
    origins: z.array(OriginApproval, { error: 'deckVideo options.origins needs to be an array of origin approvals; pass an array or omit origins to clear this refusal.' }).optional(),
    css: stringOption('deckVideo', 'css'),
    limits: Limits.optional(),
    boundMs: z.number({ error: 'deckVideo options.boundMs needs to be a number; pass a number or omit boundMs to clear this refusal.' }).optional(),
    moment: z.number({ error: 'moment must be finite epoch milliseconds.' }).optional(),
    asOf: asOfSchema('deckVideo').optional(),
    size: VideoSize,
    playerStyle: PlayerStyle.optional(),
    playerCss: PlayerCss.optional(),
    fps: z.number().int().min(1).max(60).optional(),
    captions: z.boolean().optional(),
    untimedHoldMs: z.number().nonnegative().optional(),
    device: z.enum(DEVICES).optional(),
    outputPath: z.string().min(1),
  },
  'deckVideo options need to be an object; pass an options object to clear this refusal.',
  videoPrecheck,
)

export const DeckVideoOptionsSchema = Object.assign(
  DeckVideoOptionsObject.superRefine((options, ctx) => {
  if (options.captions && !options.playerCss) {
    ctx.addIssue({ code: 'custom', path: ['captions'], message: "Captions need playerCss: deckVideo paints captions only with the host's stylesheet. Pass playerCss, or set captions: false." })
  }
  }),
  { shape: DeckVideoOptionsObject.shape },
) as typeof DeckVideoOptionsObject

export type DeckPdfDataOptions = z.output<typeof DeckPdfOptionsSchema>
export type DeckVideoDataOptions = z.output<typeof DeckVideoOptionsSchema>
